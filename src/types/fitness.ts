export type MuscleGroup =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'core';

export type MovementPattern = 'push' | 'pull' | 'legs' | 'core';

export type CameraExerciseId = 'squat' | 'pushup' | 'bicep_curl';

export interface Exercise {
  id: string;
  name: string;
  aliases: string[];
  primaryMuscles: MuscleGroup[];
  secondaryMuscles: MuscleGroup[];
  pattern: MovementPattern;
  equipment: 'barbell' | 'dumbbell' | 'bodyweight' | 'cable' | 'machine';
  isCompound: boolean;
  defaultIncrementKg: number;
  cameraMode?: CameraExerciseId;
}

export interface WorkoutSession {
  id?: number;
  date: string; // YYYY-MM-DD
  startedAt: number;
  completedAt?: number;
  name: string;
  notes?: string;
}

export interface WorkoutSet {
  id?: number;
  workoutId: number;
  exerciseId: string;
  date: string; // YYYY-MM-DD
  setOrder: number;
  weightKg: number;
  reps: number;
  rpe?: number; // 1 - 10
  source: 'manual' | 'voice' | 'camera';
  completedAt: number;
}

export interface ReadinessLog {
  id?: number;
  date: string; // YYYY-MM-DD (unique)
  sleepHours: number; // 3 - 12
  energy: number; // 1 - 10
  soreness: number; // 1 - 10 (10 = very sore)
  bodyWeightKg?: number;
  updatedAt: number;
}

export interface AppSettings {
  id: string; // 'default'
  unit: 'kg' | 'lbs';
  restTimerSeconds: number;
  defaultGoalBenchKg: number;
  defaultGoalSquatKg: number;
  defaultGoalDeadliftKg: number;
}

export interface WorkoutWithSets extends WorkoutSession {
  sets: WorkoutSet[];
}

export interface ParsedSetDraft {
  exerciseId: string;
  exerciseName: string;
  weightKg: number;
  reps: number;
  rpe?: number;
  raw: string;
}

export type ActiveTab = 'today' | 'log' | 'analytics' | 'recovery';
