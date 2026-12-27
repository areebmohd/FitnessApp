import { clearAllData, db } from './db';
import type { ReadinessLog, WorkoutSet } from '../types/fitness';

function formatDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function roundTo(val: number, step: number): number {
  return Math.round(val / step) * step;
}

// Deterministic pseudo-random so seeded demos are always clean & reproducible
function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Seeds ~26 weeks (6 months) of realistic PPL workout history:
 * - Progressive overload on Squat, Deadlift, Row, OHP
 * - Deliberate recent plateau on Bench Press (last ~5 weeks flat at ~72.5kg)
 * - Realistic sleep-performance correlation (low sleep = lower reps/weight)
 * - Slight acute volume ramp in the last 10 days to showcase ACWR sweet-spot/fatigue zone
 */
export async function seedDemoData(): Promise<{ workouts: number; sets: number; readiness: number }> {
  await clearAllData();
  const rand = seededRandom(42);

  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const totalDays = 180;

  let workoutCount = 0;
  let setCount = 0;
  let readinessCount = 0;

  // Pattern cycle: Push (0), Pull (1), Legs (2), Rest (3), Push (4), Pull (5), Legs (6)
  // with occasional skipped days for realism
  let cycleIdx = 0;
  let bodyWeight = 76.4;

  const readinessBatch: ReadinessLog[] = [];

  for (let daysAgo = totalDays; daysAgo >= 1; daysAgo--) {
    const d = new Date(today);
    d.setDate(today.getDate() - daysAgo);
    const dateStr = formatDate(d);
    const progress = (totalDays - daysAgo) / totalDays; // 0 -> 1

    // Generate daily readiness log (~85% adherence)
    const sleepBase = 7.1 + (rand() - 0.5) * 2.4;
    const sleepHours = Math.max(4.5, Math.min(9.5, Math.round(sleepBase * 2) / 2));
    const fatigueBoost = daysAgo <= 10 ? 1.4 : 0; // recent hard block
    const soreness = Math.max(1, Math.min(10, Math.round(3.5 + (8 - sleepHours) * 0.7 + fatigueBoost + (rand() - 0.5) * 2)));
    const energy = Math.max(2, Math.min(10, Math.round(4.2 + (sleepHours - 5) * 1.1 - fatigueBoost * 0.5 + (rand() - 0.5) * 1.8)));
    bodyWeight += (rand() - 0.46) * 0.14;

    if (rand() < 0.88 || daysAgo <= 14) {
      readinessBatch.push({
        date: dateStr,
        sleepHours,
        energy,
        soreness,
        bodyWeightKg: Math.round(bodyWeight * 10) / 10,
        updatedAt: d.getTime(),
      });
      readinessCount++;
    }

    // Decide if training day
    const isRestInCycle = cycleIdx % 4 === 3;
    const randomSkip = daysAgo > 12 && rand() < 0.12;
    const workoutType = cycleIdx % 3; // 0 push, 1 pull, 2 legs
    cycleIdx++;

    if (isRestInCycle || randomSkip) continue;

    // Sleep directly impacts session performance factor (creates real correlation!)
    const sleepPerfFactor = sleepHours < 6 ? 0.92 : sleepHours < 7 ? 0.97 : 1.02;
    const extraSet = daysAgo <= 9; // slight recent overreaching spike

    const name =
      workoutType === 0 ? 'Push Day' : workoutType === 1 ? 'Pull Day' : 'Legs & Core';
    const startedAt = d.getTime() + 6 * 3600 * 1000;
    const workoutId = (await db.workouts.add({
      date: dateStr,
      startedAt,
      completedAt: startedAt + 55 * 60 * 1000,
      name,
    })) as number;
    workoutCount++;

    const setsToAdd: WorkoutSet[] = [];
    let order = 1;

    const pushSet = (
      exerciseId: string,
      weightKg: number,
      reps: number,
      rpe: number,
      source: WorkoutSet['source'] = 'manual'
    ) => {
      setsToAdd.push({
        workoutId,
        exerciseId,
        date: dateStr,
        setOrder: order++,
        weightKg: Math.max(0, weightKg),
        reps: Math.max(1, reps),
        rpe: Math.max(6, Math.min(10, Math.round(rpe * 2) / 2)),
        source,
        completedAt: startedAt + order * 150 * 1000,
      });
    };

    if (workoutType === 0) {
      // Bench Press: progresses early, deliberately plateaus in the last 35 days!
      const benchProgress = daysAgo <= 35 ? (totalDays - 35) / totalDays : progress;
      const benchBase = (57.5 + benchProgress * 18) * sleepPerfFactor;
      const benchW = roundTo(benchBase, 2.5);
      const numSets = extraSet ? 4 : 3;
      for (let s = 0; s < numSets; s++) {
        const repDrop = sleepHours < 6 ? -1 : 0;
        pushSet('bench_press', benchW, 8 - (s === 3 ? 1 : 0) + repDrop + (rand() > 0.65 ? 1 : 0), 8 + s * 0.3);
      }

      // Incline DB Press
      const incW = roundTo((20 + progress * 10) * sleepPerfFactor, 2);
      for (let s = 0; s < 3; s++) pushSet('incline_db_press', incW, 10 - (sleepHours < 6 ? 1 : 0), 7.5 + s * 0.5);

      // OHP
      const ohpW = roundTo((35 + progress * 15) * sleepPerfFactor, 2.5);
      for (let s = 0; s < 3; s++) pushSet('overhead_press', ohpW, 8, 8);

      // Lateral Raise
      const latW = roundTo(8 + progress * 6, 1);
      for (let s = 0; s < 3; s++) pushSet('lateral_raise', latW, 12 + (rand() > 0.5 ? 2 : 0), 8.5);

      // Tricep Pushdown
      const triW = roundTo(20 + progress * 12.5, 2.5);
      for (let s = 0; s < 3; s++) pushSet('tricep_pushdown', triW, 12, 8);
    } else if (workoutType === 1) {
      // Barbell Row (slightly lower volume than push to show realistic Push > Pull ratio insight)
      const rowW = roundTo((52.5 + progress * 22.5) * sleepPerfFactor, 2.5);
      const numSets = extraSet ? 4 : 3;
      for (let s = 0; s < numSets; s++) pushSet('barbell_row', rowW, 8 - (sleepHours < 6 ? 1 : 0), 8);

      // Lat Pulldown
      const lpW = roundTo((45 + progress * 20) * sleepPerfFactor, 2.5);
      for (let s = 0; s < 3; s++) pushSet('lat_pulldown', lpW, 10, 7.5);

      // Bicep Curl (occasionally via camera mode)
      const curlW = roundTo(10 + progress * 6, 1);
      for (let s = 0; s < 3; s++) {
        pushSet('bicep_curl', curlW, 10 + (rand() > 0.5 ? 2 : 0), 8.5, s === 0 && daysAgo < 20 ? 'camera' : 'manual');
      }
    } else {
      // Squat (strong steady progression)
      const squatW = roundTo((75 + progress * 37.5) * sleepPerfFactor, 2.5);
      const numSets = extraSet ? 4 : 3;
      for (let s = 0; s < numSets; s++) {
        pushSet('squat', squatW, 6 + (sleepHours >= 7.5 ? 1 : 0), 8 + s * 0.25, s === 0 && daysAgo < 15 ? 'camera' : 'manual');
      }

      // Romanian Deadlift
      const rdlW = roundTo((60 + progress * 30) * sleepPerfFactor, 2.5);
      for (let s = 0; s < 3; s++) pushSet('romanian_deadlift', rdlW, 8, 8);

      // Leg Press
      const legW = roundTo((110 + progress * 55) * sleepPerfFactor, 5);
      for (let s = 0; s < 3; s++) pushSet('leg_press', legW, 10, 8.5);

      // Calf Raise
      const calfW = roundTo(45 + progress * 25, 5);
      for (let s = 0; s < 3; s++) pushSet('calf_raise', calfW, 15, 8);
    }

    await db.sets.bulkAdd(setsToAdd);
    setCount += setsToAdd.length;
  }

  if (readinessBatch.length) {
    await db.readiness.bulkPut(readinessBatch);
  }

  return { workouts: workoutCount, sets: setCount, readiness: readinessCount };
}
