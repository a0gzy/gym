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
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { photoURL, ...cleanItem } = item;
  await addDoc(collection(db, ACTIVITY_FEED), cleanItem);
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
export const getExercises = async (userId: string): Promise<Exercise[]> => {
    const q = query(collection(db, USERS, userId, EXERCISES));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Exercise));
};

export const addExercise = async (userId: string, exercise: Omit<Exercise, 'id'>) => {
    const docRef = await addDoc(collection(db, USERS, userId, EXERCISES), exercise);
    return { id: docRef.id, ...exercise };
};

export const updateExercise = async (userId: string, exerciseId: string, data: Partial<Exercise>) => {
    await setDoc(doc(db, USERS, userId, EXERCISES, exerciseId), data, { merge: true });
};

export const deleteExercise = async (userId: string, exerciseId: string) => {
    await deleteDoc(doc(db, USERS, userId, EXERCISES, exerciseId));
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

// --- Workouts ---
export const getTodayWorkout = async (userId: string): Promise<WorkoutSession | null> => {
    const today = new Date();
    today.setHours(0,0,0,0);
    const start = today.getTime();
    const end = start + 86400000;
    
    const q = query(
        collection(db, USERS, userId, WORKOUTS), 
        where("date", ">=", start),
        where("date", "<", end),
        limit(1)
    );
    
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
        return { id: snapshot.docs[0].id, ...snapshot.docs[0].data() } as WorkoutSession;
    }
    return null;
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
  session.exercises.forEach(e => {
    e.sets.forEach(s => {
      if (s.weight > sessionMaxWeight) {
        sessionMaxWeight = s.weight;
        sessionMaxExercise = e.exerciseName;
      }
    });
  });

  const publicStatRef = doc(db, PUBLIC_STATS, userId);
  
  // Need to check if this is a new personal best
  // We can do this optimistically or read first. Reading is safer.
  // Note: This adds a read operation.
  let updateMax = false;
  if (sessionMaxWeight > 0) {
      const pStatSnap = await getDoc(publicStatRef);
      if (pStatSnap.exists()) {
          const currMax = pStatSnap.data().maxWeight || 0;
          if (sessionMaxWeight > currMax) {
              updateMax = true;
          }
      } else {
          updateMax = true; // First workout
      }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const statUpdate: any = {
      userId,
      lastActivity: session.date
  };

  if (userProfile?.displayName) statUpdate.displayName = userProfile.displayName;
  if (userProfile?.photoURL) statUpdate.photoURL = userProfile.photoURL;

  if (!isUpdate) {
      statUpdate.totalVolume = increment(session.totalVolume);
      statUpdate.totalWorkouts = increment(1);
  }
  
  if (updateMax) {
      statUpdate.maxWeight = sessionMaxWeight;
      statUpdate.maxWeightExercise = sessionMaxExercise;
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

export const getPublicStats = async (): Promise<PublicStat[]> => {
    const q = query(collection(db, PUBLIC_STATS), orderBy("totalVolume", "desc"), limit(50));
    const snapshot = await getDocs(q);
    return snapshot.docs.map(doc => doc.data() as PublicStat);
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
