export type WorkoutType = 'Push' | 'Pull' | 'Legs' | 'Rest' | 'Своя';

export interface Exercise {
  id: string;
  name: string;
  defaultSets: number;
  isSystem?: boolean; // Cannot be deleted
  isDisabled?: boolean; // Hidden from selection
}

export interface WorkoutSet {
  weight: number;
  reps: number;
}

export interface ExerciseLog {
  exerciseId: string;
  exerciseName: string; // Denormalized for easier display
  sets: WorkoutSet[];
  notes?: string;
}

export interface WorkoutSession {
  id: string;
  userId: string;
  date: number; // Timestamp
  type: string; // Changed from WorkoutType to string to support custom template names or types
  templateId?: string; // Reference to the template used
  exercises: ExerciseLog[];
  totalVolume: number;
  durationMinutes?: number;
}

export interface WeeklySchedule {
  userId: string;
  // Map day (Mon, Tue, etc.) to Template ID or "Rest"
  schedule: Record<string, string>; 
}

export interface TemplateExerciseConfig {
  exerciseId: string;
  targetSets: number;
}

export interface WorkoutTemplate {
  id: string;
  userId: string;
  name: string; // e.g. "Push Day A"
  exerciseIds: string[]; // Deprecated, kept for migration if needed, or sync with exercises
  exercises: TemplateExerciseConfig[]; // New structure
}

export interface ActivityFeedItem {
  id: string;
  userId: string;
  workoutId?: string; // Link to source workout
  nickname: string;
  templateName: string;
  totalVolume: number;
  timestamp: number;
  photoURL?: string;
  exercises?: {
    name: string;
    sets: number;            // count of sets
    bestSet: string;         // e.g. "100kg x 5"
    setsDetail?: WorkoutSet[]; // full sets for in-feed expansion
  }[];
}

export interface UserProfile {
  userId: string;
  email: string;
  displayName: string;
  photoURL?: string;
  weight?: number; // kg
  height?: number; // cm
  bodyFat?: number; // %
  muscleMass?: number; // %
  createdAt: number;
}

export interface PublicStat {
  userId: string;
  displayName: string;
  photoURL?: string;
  totalWorkouts: number;
  totalVolume: number;
  lastActivity: number;
  maxWeight?: number; // Global max weight (legacy or overall)
  maxWeightExercise?: string;
  // Map of exerciseId -> maxWeight for specific standard exercises
  exerciseStats?: Record<string, number>;
}
