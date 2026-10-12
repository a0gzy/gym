import { db } from "./fire_config";
import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  addDoc,
  deleteDoc, 
  query, 
  where, 
  orderBy, 
  limit, 
  writeBatch,
  increment
} from "firebase/firestore";
import { 
  ActivityFeedItem,
  Exercise, 
  WeeklySchedule, 
  WorkoutSession, 
  WorkoutTemplate, 
  UserProfile,
  PublicStat
} from "@/types/db";

// Collections
const USERS = "users";
const WORKOUTS = "workouts";
const EXERCISES = "exercises";
const TEMPLATES = "templates";
const PUBLIC_STATS = "public_stats";
const ACTIVITY_FEED = "activity_feed";
const SYSTEM_EXERCISES = "system_exercises";

// --- Activity Feed ---
export const getActivityFeed = async (limitCount = 30): Promise<ActivityFeedItem[]> => {
  const q = query(
    collection(db, ACTIVITY_FEED), 
    orderBy("timestamp", "desc"), 
    limit(limitCount)
  );
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ActivityFeedItem));
};

export const addActivityFeedItem = async (item: Omit<ActivityFeedItem, 'id'>) => {
  // Check if there is already an item for this workout
  if (item.workoutId) {
      const q = query(collection(db, ACTIVITY_FEED), where("workoutId", "==", item.workoutId), limit(1));
      const snapshot = await getDocs(q);
      
      if (!snapshot.empty) {
          const docId = snapshot.docs[0].id;
          await setDoc(doc(db, ACTIVITY_FEED, docId), item, { merge: true });
          return;
      }
  }
  
  await addDoc(collection(db, ACTIVITY_FEED), item);
};

export const deleteActivityFeedItem = async (itemId: string) => {
  await deleteDoc(doc(db, ACTIVITY_FEED, itemId));
};

// --- User Profile ---
export const getUserProfile = async (userId: string): Promise<UserProfile | null> => {
    const docRef = doc(db, USERS, userId);
    const snapshot = await getDoc(docRef);
    if (snapshot.exists()) {
        return snapshot.data() as UserProfile;
    }
    return null;
};

export const saveUserProfile = async (userId: string, profile: Partial<UserProfile>) => {
    const batch = writeBatch(db);
    batch.set(doc(db, USERS, userId), profile, { merge: true });
    
    // Also update public stats if name/photo changes
    if (profile.displayName || profile.photoURL) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const statUpdate: any = {};
        if (profile.displayName) statUpdate.displayName = profile.displayName;
        if (profile.photoURL) statUpdate.photoURL = profile.photoURL;
        batch.set(doc(db, PUBLIC_STATS, userId), statUpdate, { merge: true });
    }
    
    await batch.commit();
};

// --- Exercises ---

import { STANDARD_EXERCISES } from "./constants";

export { STANDARD_EXERCISES }; // Re-export for Admin page

export const getSystemExercises = async (): Promise<Exercise[]> => {
    try {
        const snapshot = await getDocs(collection(db, SYSTEM_EXERCISES));
        if (snapshot.empty) return [];
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Exercise));
    } catch (e) {
        console.error("Failed to fetch system exercises", e);
        return [];
    }
};

export const saveSystemExercise = async (exercise: Exercise) => {
    await setDoc(doc(db, SYSTEM_EXERCISES, exercise.id), exercise);
};

export const deleteSystemExercise = async (id: string) => {
    await deleteDoc(doc(db, SYSTEM_EXERCISES, id));
};

export const getExercises = async (userId: string): Promise<Exercise[]> => {
    const q = query(collection(db, USERS, userId, EXERCISES));
    
    // Fetch user and system exercises in parallel
    const [userSnap, systemExs] = await Promise.all([
        getDocs(q),
        getSystemExercises()
    ]);
    
    const userExercises = userSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Exercise));
    
    // Merge: User exercises + System exercises (from DB)
    // If system exercise is in DB, use it. 
    // We NO LONGER fallback to hardcoded list automatically to force DB usage
    // (unless DB is empty? No, user requested removal).
    
    const combined = [...userExercises];
    
    systemExs.forEach(std => {
        const existing = combined.find(e => e.id === std.id);
        if (!existing) {
            combined.push(std as Exercise);
        }
    });
    
    return combined.filter(e => !e.isDisabled);
};

export const addExercise = async (userId: string, exercise: Omit<Exercise, 'id'>) => {
    const docRef = await addDoc(collection(db, USERS, userId, EXERCISES), exercise);
    return { id: docRef.id, ...exercise };
};

export const updateExercise = async (userId: string, exerciseId: string, data: Partial<Exercise>) => {
    // If it's a standard exercise, we must save it to user's collection first if it doesn't exist
    // But simplified: we just write to user's collection. 
    // Firestore will create the document if ID matches standard ID.
    await setDoc(doc(db, USERS, userId, EXERCISES, exerciseId), data, { merge: true });
};

export const deleteExercise = async (userId: string, exerciseId: string) => {
    // Check if system
    const isSystem = STANDARD_EXERCISES.some(e => e.id === exerciseId);
    if (isSystem) {
        // Soft delete (disable)
        await setDoc(doc(db, USERS, userId, EXERCISES, exerciseId), { isDisabled: true }, { merge: true });
    } else {
        await deleteDoc(doc(db, USERS, userId, EXERCISES, exerciseId));
    }
};

// --- Templates ---
export const getTemplates = async (userId: string): Promise<WorkoutTemplate[]> => {
    const q = query(collection(db, USERS, userId, TEMPLATES));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as WorkoutTemplate));
};

export const getTemplate = async (userId: string, templateId: string): Promise<WorkoutTemplate | null> => {
    const docRef = doc(db, USERS, userId, TEMPLATES, templateId);
    const snapshot = await getDoc(docRef);
    if (snapshot.exists()) {
        return { id: snapshot.id, ...snapshot.data() } as WorkoutTemplate;
    }
    return null;
};

export const addTemplate = async (userId: string, template: Omit<WorkoutTemplate, 'id'>) => {
    await addDoc(collection(db, USERS, userId, TEMPLATES), template);
};

export const updateTemplate = async (userId: string, templateId: string, data: Partial<WorkoutTemplate>) => {
    await setDoc(doc(db, USERS, userId, TEMPLATES, templateId), data, { merge: true });
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const saveTemplate = async (userId: string, template: any) => {
  const isUpdate = !!template.id;
  const ref = isUpdate 
      ? doc(db, USERS, userId, TEMPLATES, template.id) 
      : doc(collection(db, USERS, userId, TEMPLATES));
  
  const data = { ...template };
  if (!isUpdate) {
      data.id = ref.id;
      data.userId = userId;
  }
  
  await setDoc(ref, data, { merge: true });
  return data.id;
};

export const deleteTemplate = async (userId: string, templateId: string) => {
    await deleteDoc(doc(db, USERS, userId, TEMPLATES, templateId));
};

// --- Schedules ---
export const getSchedule = async (userId: string): Promise<WeeklySchedule | null> => {
    const docRef = doc(db, USERS, userId, "settings", "schedule");
    const snapshot = await getDoc(docRef);
    if (snapshot.exists()) {
        return snapshot.data() as WeeklySchedule;
    }
    return null;
};

export const saveSchedule = async (userId: string, schedule: WeeklySchedule) => {
    await setDoc(doc(db, USERS, userId, "settings", "schedule"), schedule);
};

// --- Exercise Notes (per user, per exercise) ---
// Single doc per user with map { [exerciseId]: noteString }
export const getExerciseNotes = async (userId: string): Promise<Record<string, string>> => {
    const ref = doc(db, USERS, userId, "settings", "exerciseNotes");
    const snap = await getDoc(ref);
    if (snap.exists()) {
        const data = snap.data() as { notes?: Record<string, string> };
        return data.notes || {};
    }
    return {};
};

export const saveExerciseNote = async (userId: string, exerciseId: string, note: string) => {
    const ref = doc(db, USERS, userId, "settings", "exerciseNotes");
    // Merge into nested map; empty string is fine, will be ignored by UI
    await setDoc(ref, { notes: { [exerciseId]: note } }, { merge: true });
};

// --- Workouts ---
export const getWorkoutByDate = async (userId: string, date: Date): Promise<WorkoutSession | null> => {
    const start = new Date(date);
    start.setHours(0,0,0,0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    
    const q = query(
        collection(db, USERS, userId, WORKOUTS), 
        where("date", ">=", start.getTime()),
        where("date", "<", end.getTime()),
        limit(1)
    );
    
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
        return { id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as WorkoutSession;
    }
    return null;
};

export const getTodayWorkout = async (userId: string): Promise<WorkoutSession | null> => {
    return getWorkoutByDate(userId, new Date());
};

export const saveWorkout = async (userId: string, session: WorkoutSession, userProfile?: { displayName?: string, photoURL?: string }) => {
  const batch = writeBatch(db);
  
  // 1. Save Workout Session
  const isUpdate = !!session.id;
  const workoutRef = isUpdate 
      ? doc(db, USERS, userId, WORKOUTS, session.id!) 
      : doc(collection(db, USERS, userId, WORKOUTS)); // Auto ID if new
  
  if (!isUpdate) {
      session.id = workoutRef.id;
  }
  
  batch.set(workoutRef, session, { merge: true });

  // 2. Update Latest Logs for each exercise
  session.exercises.forEach(exercise => {
    const logRef = doc(db, USERS, userId, "latestLogs", exercise.exerciseId);
    batch.set(logRef, { 
      exerciseId: exercise.exerciseId,
      exerciseName: exercise.exerciseName,
      sets: exercise.sets,
      date: session.date 
    });
  });

  // 3. Update Public Stats
  // Calculate session max weight
  let sessionMaxWeight = 0;
  let sessionMaxExercise = "";
  
  // Track best lifts for specific exercises
  const sessionExerciseStats: Record<string, number> = {};

  session.exercises.forEach(e => {
    e.sets.forEach(s => {
      if (s.weight > sessionMaxWeight) {
        sessionMaxWeight = s.weight;
        sessionMaxExercise = e.exerciseName;
      }
      
      // Update specific exercise stat
      if (s.weight > (sessionExerciseStats[e.exerciseId] || 0)) {
          sessionExerciseStats[e.exerciseId] = s.weight;
      }
    });
  });

  const publicStatRef = doc(db, PUBLIC_STATS, userId);

  // Need to check if this is a new personal best; for updates also need the old
  // volume to compute the diff. Both reads go in parallel.
  const [pStatSnap, oldWorkoutSnap] = await Promise.all([
      getDoc(publicStatRef),
      isUpdate ? getDoc(workoutRef) : Promise.resolve(null),
  ]);
  const currentData = pStatSnap.exists() ? pStatSnap.data() as PublicStat : null;
  
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const statUpdate: any = {
      userId,
      lastActivity: session.date
  };

  let updateMax = false;
  // Prepare to update exercise stats map directly - fetch current map or empty
  const finalExerciseStats = { ...(currentData?.exerciseStats || {}) };
  let hasNewStats = false;

  if (sessionMaxWeight > 0) {
      // Global max check
      const currMax = currentData?.maxWeight || 0;
      if (sessionMaxWeight > currMax) {
          updateMax = true;
      }
      
      // Per-exercise max check
      Object.entries(sessionExerciseStats).forEach(([exId, weight]) => {
          // If new weight is greater than current best for this exercise
          if (weight > (finalExerciseStats[exId] || 0)) {
              finalExerciseStats[exId] = weight;
              hasNewStats = true;
          }
      });
  }

  if (userProfile?.displayName) statUpdate.displayName = userProfile.displayName;
  if (userProfile?.photoURL) statUpdate.photoURL = userProfile.photoURL;

  // Handle Volume and Workout Count
  if (!isUpdate) {
      statUpdate.totalVolume = increment(session.totalVolume);
      statUpdate.totalWorkouts = increment(1);
  } else {
      // If update, we must calculate the difference in volume
      if (oldWorkoutSnap?.exists()) {
          const oldWorkout = oldWorkoutSnap.data() as WorkoutSession;
          const volumeDiff = session.totalVolume - (oldWorkout.totalVolume || 0);
          if (volumeDiff !== 0) {
              statUpdate.totalVolume = increment(volumeDiff);
          }
      } else {
          // Should not happen if isUpdate is true, but fallback
          statUpdate.totalVolume = increment(session.totalVolume);
      }
  }
  
  if (updateMax) {
      statUpdate.maxWeight = sessionMaxWeight;
      statUpdate.maxWeightExercise = sessionMaxExercise;
  }
  
  // Update exercise stats if any changes
  if (hasNewStats) {
      statUpdate.exerciseStats = finalExerciseStats;
  }

  batch.set(publicStatRef, statUpdate, { merge: true });

  await batch.commit();
  return session.id || workoutRef.id;
};

export const getLastSession = async (userId: string, exerciseId: string): Promise<{ sets: import("@/types/db").WorkoutSet[] } | null> => {
  const docRef = doc(db, USERS, userId, "latestLogs", exerciseId);
  const snapshot = await getDoc(docRef);
  if (snapshot.exists()) {
    return snapshot.data() as { sets: import("@/types/db").WorkoutSet[] }; 
  }
  return null;
};

// All latest logs in one query: { [exerciseId]: sets }. Used to prefill sets
// without a separate round trip per exercise.
export const getLatestLogs = async (userId: string): Promise<Record<string, import("@/types/db").WorkoutSet[]>> => {
  const snapshot = await getDocs(collection(db, USERS, userId, "latestLogs"));
  const result: Record<string, import("@/types/db").WorkoutSet[]> = {};
  snapshot.docs.forEach(d => {
    const data = d.data() as { sets?: import("@/types/db").WorkoutSet[] };
    if (data.sets && data.sets.length > 0) result[d.id] = data.sets;
  });
  return result;
};

export const getWorkoutHistory = async (userId: string): Promise<WorkoutSession[]> => {
  const q = query(collection(db, USERS, userId, WORKOUTS), orderBy("date", "desc"));
  const snapshot = await getDocs(q);
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as WorkoutSession));
};

export const deleteWorkout = async (userId: string, workoutId: string) => {
  const workoutRef = doc(db, USERS, userId, WORKOUTS, workoutId);
  const workoutSnap = await getDoc(workoutRef);

  if (!workoutSnap.exists()) return;

  const workoutData = workoutSnap.data() as WorkoutSession;
  const batch = writeBatch(db);

  // Delete workout
  batch.delete(workoutRef);

  // Decrement stats
  const publicStatRef = doc(db, PUBLIC_STATS, userId);
  batch.set(publicStatRef, {
    totalVolume: increment(-workoutData.totalVolume),
    totalWorkouts: increment(-1)
  }, { merge: true });

  await batch.commit();
};

export const getAllUsers = async (): Promise<PublicStat[]> => {
    // We use PublicStats because it lists all active users
    const snapshot = await getDocs(collection(db, PUBLIC_STATS));
    return snapshot.docs.map(doc => ({ userId: doc.id, ...doc.data() } as PublicStat));
};

export const getPublicStats = async (): Promise<PublicStat[]> => {
    return getAllUsers();
};

export const getPublicStat = async (userId: string): Promise<PublicStat | null> => {
    const docRef = doc(db, PUBLIC_STATS, userId);
    const snapshot = await getDoc(docRef);
    if (snapshot.exists()) {
        return snapshot.data() as PublicStat;
    }
    return null;
};

export const deletePublicStat = async (userId: string) => {
  await deleteDoc(doc(db, PUBLIC_STATS, userId));
};

export const updatePublicStat = async (userId: string, data: Partial<PublicStat>) => {
  await setDoc(doc(db, PUBLIC_STATS, userId), data, { merge: true });
};
