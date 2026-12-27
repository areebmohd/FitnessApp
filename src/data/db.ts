import Dexie, { type EntityTable } from 'dexie';
import type {
  AppSettings,
  ReadinessLog,
  WorkoutSession,
  WorkoutSet,
} from '../types/fitness';

class PulseIQDatabase extends Dexie {
  workouts!: EntityTable<WorkoutSession, 'id'>;
  sets!: EntityTable<WorkoutSet, 'id'>;
  readiness!: EntityTable<ReadinessLog, 'id'>;
  settings!: EntityTable<AppSettings, 'id'>;

  constructor() {
    super('pulseiq_db');
    this.version(1).stores({
      workouts: '++id, date, startedAt, name',
      sets: '++id, workoutId, exerciseId, date, completedAt',
      readiness: '++id, &date',
      settings: 'id',
    });
  }
}

export const db = new PulseIQDatabase();

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'default',
  unit: 'kg',
  restTimerSeconds: 90,
  defaultGoalBenchKg: 90,
  defaultGoalSquatKg: 130,
  defaultGoalDeadliftKg: 150,
};

export async function getSettings(): Promise<AppSettings> {
  const existing = await db.settings.get('default');
  if (existing) return existing;
  await db.settings.put(DEFAULT_SETTINGS);
  return DEFAULT_SETTINGS;
}

export async function clearAllData(): Promise<void> {
  await db.transaction('rw', db.workouts, db.sets, db.readiness, async () => {
    await db.workouts.clear();
    await db.sets.clear();
    await db.readiness.clear();
  });
}

export interface BackupPayload {
  version: number;
  exportedAt: string;
  workouts: WorkoutSession[];
  sets: WorkoutSet[];
  readiness: ReadinessLog[];
  settings?: AppSettings;
}

export async function exportBackup(): Promise<string> {
  const [workouts, sets, readiness, settings] = await Promise.all([
    db.workouts.toArray(),
    db.sets.toArray(),
    db.readiness.toArray(),
    getSettings(),
  ]);
  const payload: BackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    workouts,
    sets,
    readiness,
    settings,
  };
  return JSON.stringify(payload, null, 2);
}

export async function importBackup(jsonText: string): Promise<{ workouts: number; sets: number }> {
  const payload = JSON.parse(jsonText) as BackupPayload;
  if (!Array.isArray(payload.workouts) || !Array.isArray(payload.sets)) {
    throw new Error('Invalid backup file format.');
  }

  await db.transaction('rw', db.workouts, db.sets, db.readiness, db.settings, async () => {
    await db.workouts.clear();
    await db.sets.clear();
    await db.readiness.clear();
    if (payload.workouts.length) await db.workouts.bulkPut(payload.workouts);
    if (payload.sets.length) await db.sets.bulkPut(payload.sets);
    if (Array.isArray(payload.readiness) && payload.readiness.length) {
      await db.readiness.bulkPut(payload.readiness);
    }
    if (payload.settings) {
      await db.settings.put({ ...DEFAULT_SETTINGS, ...payload.settings, id: 'default' });
    }
  });

  return { workouts: payload.workouts.length, sets: payload.sets.length };
}
