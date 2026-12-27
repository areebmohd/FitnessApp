import { EXERCISE_MAP, MUSCLE_LABELS } from '../data/exercises';
import type { MuscleGroup, ReadinessLog, WorkoutSet } from '../types/fitness';

/** Epley formula for estimated 1-rep max (1RM) */
export function estimateE1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

/** Volume load = weight × reps (bodyweight exercises count small baseline load for fatigue math) */
export function setVolume(set: WorkoutSet): number {
  const effectiveWeight = set.weightKg > 0 ? set.weightKg : 35;
  return effectiveWeight * set.reps;
}

export interface LinearRegressionResult {
  slope: number; // change per day
  intercept: number;
  r2: number;
}

export function linearRegression(points: { x: number; y: number }[]): LinearRegressionResult {
  const n = points.length;
  if (n < 2) return { slope: 0, intercept: points[0]?.y ?? 0, r2: 0 };

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumX2 = 0;
  for (const p of points) {
    sumX += p.x;
    sumY += p.y;
    sumXY += p.x * p.y;
    sumX2 += p.x * p.x;
  }

  const denom = n * sumX2 - sumX * sumX;
  if (denom === 0) return { slope: 0, intercept: sumY / n, r2: 0 };

  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;

  const meanY = sumY / n;
  let ssTot = 0;
  let ssRes = 0;
  for (const p of points) {
    const pred = slope * p.x + intercept;
    ssTot += (p.y - meanY) ** 2;
    ssRes += (p.y - pred) ** 2;
  }
  const r2 = ssTot === 0 ? 0 : Math.max(0, 1 - ssRes / ssTot);

  return { slope, intercept, r2 };
}

/** Pearson correlation coefficient r ∈ [-1, 1] */
export function pearsonCorrelation(xs: number[], ys: number[]): number | null {
  const n = Math.min(xs.length, ys.length);
  if (n < 4) return null;

  const meanX = xs.slice(0, n).reduce((a, b) => a + b, 0) / n;
  const meanY = ys.slice(0, n).reduce((a, b) => a + b, 0) / n;

  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const denom = Math.sqrt(denX * denY);
  if (denom === 0) return null;
  return Math.max(-1, Math.min(1, num / denom));
}

function daysBetween(fromISO: string, toISO: string): number {
  const a = new Date(fromISO + 'T12:00:00').getTime();
  const b = new Date(toISO + 'T12:00:00').getTime();
  return Math.round((b - a) / (24 * 3600 * 1000));
}

function dateShiftISO(baseISO: string, deltaDays: number): string {
  const d = new Date(baseISO + 'T12:00:00');
  d.setDate(d.getDate() + deltaDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export interface ACWRPoint {
  date: string;
  acuteLoad: number;
  chronicLoad: number;
  ratio: number;
  zone: 'low' | 'optimal' | 'caution' | 'high';
}

export function classifyACWR(ratio: number): ACWRPoint['zone'] {
  if (ratio < 0.8) return 'low';
  if (ratio <= 1.3) return 'optimal';
  if (ratio <= 1.5) return 'caution';
  return 'high';
}

/**
 * Computes rolling Acute (7d average) : Chronic (28d average) Workload Ratio
 * over the last `windowDays` days.
 */
export function computeACWRSeries(sets: WorkoutSet[], refDateISO: string, windowDays = 42): ACWRPoint[] {
  const dailyVol = new Map<string, number>();
  for (const s of sets) {
    dailyVol.set(s.date, (dailyVol.get(s.date) ?? 0) + setVolume(s));
  }

  const series: ACWRPoint[] = [];
  for (let i = windowDays - 1; i >= 0; i--) {
    const date = dateShiftISO(refDateISO, -i);
    let acuteSum = 0;
    for (let k = 0; k < 7; k++) {
      acuteSum += dailyVol.get(dateShiftISO(date, -k)) ?? 0;
    }
    let chronicSum = 0;
    for (let k = 0; k < 28; k++) {
      chronicSum += dailyVol.get(dateShiftISO(date, -k)) ?? 0;
    }
    const acuteAvg = acuteSum / 7;
    const chronicAvg = chronicSum / 28;
    const ratio = chronicAvg > 50 ? Math.round((acuteAvg / chronicAvg) * 100) / 100 : 1;
    series.push({
      date,
      acuteLoad: Math.round(acuteAvg),
      chronicLoad: Math.round(chronicAvg),
      ratio,
      zone: classifyACWR(ratio),
    });
  }
  return series;
}

export interface E1RMPoint {
  date: string;
  e1rm: number;
  trend: number;
  topWeight: number;
  topReps: number;
}

export interface ExerciseAnalysis {
  exerciseId: string;
  exerciseName: string;
  points: E1RMPoint[];
  currentE1RM: number;
  bestE1RM: number;
  weeklyGainKg: number;
  isPlateau: boolean;
  r2: number;
  etaWeeksToGoal: number | null;
  goalKg: number | null;
}

export function analyzeExercise(
  sets: WorkoutSet[],
  exerciseId: string,
  goalKg: number | null = null
): ExerciseAnalysis {
  const exSets = sets.filter((s) => s.exerciseId === exerciseId && s.weightKg > 0);
  const byDate = new Map<string, { e1rm: number; topWeight: number; topReps: number }>();

  for (const s of exSets) {
    const e1rm = estimateE1RM(s.weightKg, s.reps);
    const prev = byDate.get(s.date);
    if (!prev || e1rm > prev.e1rm) {
      byDate.set(s.date, { e1rm, topWeight: s.weightKg, topReps: s.reps });
    }
  }

  const dates = [...byDate.keys()].sort();
  if (dates.length === 0) {
    return {
      exerciseId,
      exerciseName: EXERCISE_MAP[exerciseId]?.name ?? exerciseId,
      points: [],
      currentE1RM: 0,
      bestE1RM: 0,
      weeklyGainKg: 0,
      isPlateau: false,
      r2: 0,
      etaWeeksToGoal: null,
      goalKg,
    };
  }

  const baseDate = dates[0];
  const regPoints = dates.map((d) => ({
    x: daysBetween(baseDate, d),
    y: byDate.get(d)!.e1rm,
  }));

  const fullReg = linearRegression(regPoints);

  const points: E1RMPoint[] = dates.map((d, idx) => {
    const entry = byDate.get(d)!;
    const x = regPoints[idx].x;
    return {
      date: d,
      e1rm: Math.round(entry.e1rm * 10) / 10,
      trend: Math.round((fullReg.slope * x + fullReg.intercept) * 10) / 10,
      topWeight: entry.topWeight,
      topReps: entry.topReps,
    };
  });

  const bestE1RM = Math.max(...points.map((p) => p.e1rm));
  const currentE1RM = points[points.length - 1].e1rm;

  // Plateau detection: look at the last 35 days (needs >= 4 sessions)
  const latestDate = dates[dates.length - 1];
  const recentRegPts = dates
    .filter((d) => daysBetween(d, latestDate) <= 35)
    .map((d) => ({ x: daysBetween(baseDate, d), y: byDate.get(d)!.e1rm }));

  const recentReg = linearRegression(recentRegPts);
  const recentWeeklyGain = recentReg.slope * 7;
  const isPlateau = recentRegPts.length >= 4 && recentWeeklyGain < 0.25;

  const overallWeeklyGain = fullReg.slope * 7;
  let etaWeeksToGoal: number | null = null;
  if (goalKg && goalKg > currentE1RM && overallWeeklyGain > 0.1) {
    etaWeeksToGoal = Math.round(((goalKg - currentE1RM) / overallWeeklyGain) * 10) / 10;
  }

  return {
    exerciseId,
    exerciseName: EXERCISE_MAP[exerciseId]?.name ?? exerciseId,
    points,
    currentE1RM,
    bestE1RM,
    weeklyGainKg: Math.round(overallWeeklyGain * 100) / 100,
    isPlateau,
    r2: Math.round(fullReg.r2 * 100) / 100,
    etaWeeksToGoal,
    goalKg,
  };
}

export interface CorrelationInsight {
  metric: 'sleep' | 'energy' | 'soreness';
  label: string;
  r: number | null;
  strengthLabel: string;
  summary: string;
}

export function computeReadinessCorrelations(
  sets: WorkoutSet[],
  readinessLogs: ReadinessLog[]
): CorrelationInsight[] {
  const dailyVol = new Map<string, number>();
  for (const s of sets) {
    dailyVol.set(s.date, (dailyVol.get(s.date) ?? 0) + setVolume(s));
  }

  const sleepXs: number[] = [];
  const energyXs: number[] = [];
  const sorenessXs: number[] = [];
  const perfYs: number[] = [];

  for (const log of readinessLogs) {
    const vol = dailyVol.get(log.date);
    if (!vol) continue;
    sleepXs.push(log.sleepHours);
    energyXs.push(log.energy);
    sorenessXs.push(log.soreness);
    perfYs.push(vol);
  }

  const describe = (r: number | null, posWord: string, negWord: string) => {
    if (r === null) return { strengthLabel: 'Need more data', summary: 'Log at least 4 paired workout + check-in days.' };
    const abs = Math.abs(r);
    const strength = abs >= 0.5 ? 'Strong' : abs >= 0.25 ? 'Moderate' : 'Weak';
    const dir = r >= 0 ? 'positive' : 'negative';
    return {
      strengthLabel: `${strength} ${dir} (r = ${r.toFixed(2)})`,
      summary:
        abs < 0.15
          ? 'Minimal direct link detected so far in your logs.'
          : r > 0
            ? posWord
            : negWord,
    };
  };

  const sleepR = pearsonCorrelation(sleepXs, perfYs);
  const energyR = pearsonCorrelation(energyXs, perfYs);
  const sorenessR = pearsonCorrelation(sorenessXs, perfYs);

  // Average volume drop when sleep < 6 vs >= 7
  const lowSleepVols = sleepXs.map((s, i) => (s < 6 ? perfYs[i] : null)).filter((v): v is number => v !== null);
  const goodSleepVols = sleepXs.map((s, i) => (s >= 7 ? perfYs[i] : null)).filter((v): v is number => v !== null);
  let sleepExtra = 'Higher sleep duration is strongly linked to higher training volume.';
  if (lowSleepVols.length >= 2 && goodSleepVols.length >= 2) {
    const lowAvg = lowSleepVols.reduce((a, b) => a + b, 0) / lowSleepVols.length;
    const goodAvg = goodSleepVols.reduce((a, b) => a + b, 0) / goodSleepVols.length;
    const pct = Math.round(((goodAvg - lowAvg) / goodAvg) * 100);
    if (pct > 0) {
      sleepExtra = `Your session volume averages ~${pct}% lower when you sleep under 6 hours.`;
    }
  }

  return [
    {
      metric: 'sleep',
      label: 'Sleep vs. Volume',
      r: sleepR,
      ...describe(sleepR, sleepExtra, 'Unexpectedly lower volume on longer-sleep days (possible rest/deload bias).'),
    },
    {
      metric: 'energy',
      label: 'Energy vs. Volume',
      r: energyR,
      ...describe(energyR, 'Higher pre-workout energy tracks with stronger total volume output.', 'You often push through high volume despite lower energy.'),
    },
    {
      metric: 'soreness',
      label: 'Soreness vs. Volume',
      r: sorenessR,
      ...describe(sorenessR, 'Volume tends to stay high alongside elevated soreness (watch recovery).', 'Higher soreness tends to reduce your total session output.'),
    },
  ];
}

export interface MuscleRecoveryItem {
  muscle: MuscleGroup;
  label: string;
  recoveryPct: number; // 0 (fatigued) -> 100 (fresh)
  hoursSinceTrained: number | null;
  last7dSets: number;
  status: 'fresh' | 'recovering' | 'fatigued';
}

export function computeMuscleRecovery(sets: WorkoutSet[], nowMs = Date.now()): MuscleRecoveryItem[] {
  const muscles: MuscleGroup[] = [
    'chest',
    'back',
    'shoulders',
    'biceps',
    'triceps',
    'quads',
    'hamstrings',
    'glutes',
    'calves',
    'core',
  ];

  const sevenDaysMs = 7 * 24 * 3600 * 1000;
  // Exponential fatigue decay: ~72h to recover from heavy primary stimulus
  return muscles.map((muscle) => {
    let fatigue = 0;
    let lastTrainedAt: number | null = null;
    let last7dSets = 0;

    for (const s of sets) {
      const ex = EXERCISE_MAP[s.exerciseId];
      if (!ex) continue;
      const isPrimary = ex.primaryMuscles.includes(muscle);
      const isSecondary = ex.secondaryMuscles.includes(muscle);
      if (!isPrimary && !isSecondary) continue;

      const ageMs = nowMs - s.completedAt;
      if (ageMs < 0) continue;
      const ageHours = ageMs / 3600000;

      if (ageMs <= sevenDaysMs) last7dSets += isPrimary ? 1 : 0.5;
      if (lastTrainedAt === null || s.completedAt > lastTrainedAt) {
        lastTrainedAt = s.completedAt;
      }

      if (ageHours <= 120) {
        const stimulus = isPrimary ? 14 : 6;
        const decay = Math.exp(-ageHours / 32);
        fatigue += stimulus * decay;
      }
    }

    const recoveryPct = Math.round(Math.max(5, Math.min(100, 100 - fatigue)));
    const status: MuscleRecoveryItem['status'] =
      recoveryPct >= 80 ? 'fresh' : recoveryPct >= 50 ? 'recovering' : 'fatigued';

    return {
      muscle,
      label: MUSCLE_LABELS[muscle],
      recoveryPct,
      hoursSinceTrained: lastTrainedAt ? Math.round((nowMs - lastTrainedAt) / 3600000) : null,
      last7dSets: Math.round(last7dSets * 10) / 10,
      status,
    };
  });
}

export interface MuscleBalanceReport {
  pushVolume: number;
  pullVolume: number;
  pushPullRatio: number; // ideal ~ 0.85 - 1.15
  quadVolume: number;
  hamstringVolume: number;
  quadHamRatio: number; // ideal ~ 1.0 - 1.6
  imbalanceAlerts: string[];
}

export function computeBalanceRatios(sets: WorkoutSet[], refDateISO: string): MuscleBalanceReport {
  let pushVolume = 0;
  let pullVolume = 0;
  let quadVolume = 0;
  let hamstringVolume = 0;

  for (const s of sets) {
    if (daysBetween(s.date, refDateISO) > 30) continue;
    const ex = EXERCISE_MAP[s.exerciseId];
    if (!ex) continue;
    const vol = setVolume(s);
    if (ex.pattern === 'push') pushVolume += vol;
    if (ex.pattern === 'pull') pullVolume += vol;
    if (ex.primaryMuscles.includes('quads')) quadVolume += vol;
    if (ex.primaryMuscles.includes('hamstrings')) hamstringVolume += vol;
  }

  const pushPullRatio = pullVolume > 0 ? Math.round((pushVolume / pullVolume) * 100) / 100 : 1;
  const quadHamRatio = hamstringVolume > 0 ? Math.round((quadVolume / hamstringVolume) * 100) / 100 : 1;

  const imbalanceAlerts: string[] = [];
  if (pushVolume > 0 && pullVolume > 0) {
    if (pushPullRatio > 1.25) {
      imbalanceAlerts.push(
        `Push:Pull ratio is ${pushPullRatio}:1 — add extra rowing/pull-up sets for shoulder health.`
      );
    } else if (pushPullRatio < 0.75) {
      imbalanceAlerts.push(`Pull volume dominates (${pushPullRatio}:1) — consider balancing with pressing work.`);
    }
  }
  if (quadVolume > 0 && hamstringVolume > 0 && quadHamRatio > 1.75) {
    imbalanceAlerts.push(
      `Quad:Hamstring ratio is ${quadHamRatio}:1 — add RDLs or posterior-chain work.`
    );
  }

  return {
    pushVolume: Math.round(pushVolume),
    pullVolume: Math.round(pullVolume),
    pushPullRatio,
    quadVolume: Math.round(quadVolume),
    hamstringVolume: Math.round(hamstringVolume),
    quadHamRatio,
    imbalanceAlerts,
  };
}

/** EWMA Consistency score (0-100) over last 30 days */
export function computeConsistencyScore(workoutDates: string[], refDateISO: string): number {
  const dateSet = new Set(workoutDates);
  // Target ~4 workouts per week (0.57/day)
  let ewma = 0.5;
  const alpha = 0.14;
  for (let i = 29; i >= 0; i--) {
    const d = dateShiftISO(refDateISO, -i);
    const trained = dateSet.has(d) ? 1 : 0;
    ewma = alpha * trained + (1 - alpha) * ewma;
  }
  // Normalize so ~4.5x/week ≈ 95-100
  return Math.min(100, Math.round((ewma / 0.62) * 100));
}

export interface AdaptiveRecommendation {
  headline: string;
  badge: string;
  badgeTone: 'emerald' | 'amber' | 'rose' | 'cyan';
  recommendedTemplateId: 'push' | 'pull' | 'legs';
  reasoning: string[];
  intensityMultiplier: number; // e.g. 0.8 deload, 1.0 normal, 1.025 overload
}

export function generateAdaptiveCoach(
  acwr: ACWRPoint | undefined,
  readiness: ReadinessLog | undefined,
  recovery: MuscleRecoveryItem[],
  plateaus: ExerciseAnalysis[]
): AdaptiveRecommendation {
  const reasoning: string[] = [];
  let intensityMultiplier = 1;
  let badge = 'Optimal Day';
  let badgeTone: AdaptiveRecommendation['badgeTone'] = 'emerald';

  const latestRatio = acwr?.ratio ?? 1;
  const lowSleep = readiness && readiness.sleepHours < 6;
  const highSoreness = readiness && readiness.soreness >= 7;

  if (latestRatio > 1.5) {
    intensityMultiplier = 0.8;
    badge = 'Deload Suggested';
    badgeTone = 'rose';
    reasoning.push(`ACWR is ${latestRatio} (> 1.5 injury-risk zone) — cut total volume by ~20% today.`);
  } else if (latestRatio > 1.3) {
    intensityMultiplier = 0.92;
    badge = 'Manage Fatigue';
    badgeTone = 'amber';
    reasoning.push(`ACWR is ${latestRatio} (caution zone) — keep 2 reps in reserve and avoid maxing out.`);
  } else if (latestRatio < 0.8) {
    intensityMultiplier = 1.025;
    badge = 'Ramp Up';
    badgeTone = 'cyan';
    reasoning.push(`ACWR is ${latestRatio} — you're well-rested and ready to build momentum.`);
  } else {
    reasoning.push(`ACWR is ${latestRatio} — right inside the optimal 0.8–1.3 adaptation zone.`);
  }

  if (lowSleep) {
    intensityMultiplier = Math.min(intensityMultiplier, 0.9);
    reasoning.push(`Logged ${readiness.sleepHours}h sleep — prioritize crisp technique over PR attempts.`);
  }
  if (highSoreness) {
    intensityMultiplier = Math.min(intensityMultiplier, 0.9);
    reasoning.push(`Soreness is ${readiness.soreness}/10 — extended warm-up recommended.`);
  }

  // Pick freshest split
  const score = (muscles: MuscleGroup[]) => {
    const items = recovery.filter((r) => muscles.includes(r.muscle));
    return items.reduce((a, b) => a + b.recoveryPct, 0) / Math.max(1, items.length);
  };
  const pushScore = score(['chest', 'shoulders', 'triceps']);
  const pullScore = score(['back', 'biceps']);
  const legsScore = score(['quads', 'hamstrings', 'glutes']);

  let recommendedTemplateId: 'push' | 'pull' | 'legs' = 'push';
  let bestLabel = 'Push Day';
  let bestScore = pushScore;
  if (pullScore > bestScore) {
    recommendedTemplateId = 'pull';
    bestLabel = 'Pull Day';
    bestScore = pullScore;
  }
  if (legsScore > bestScore) {
    recommendedTemplateId = 'legs';
    bestLabel = 'Legs & Core';
    bestScore = legsScore;
  }

  reasoning.push(`${bestLabel} muscles are freshest (${Math.round(bestScore)}% recovered).`);

  if (plateaus.length > 0) {
    reasoning.push(
      `Plateau alert on ${plateaus[0].exerciseName} — try switching to 3×5 heavier or a 10–12 rep hypertrophy block.`
    );
  }

  const headline =
    badgeTone === 'rose'
      ? `Light ${bestLabel} (Recovery Deload)`
      : badgeTone === 'amber'
        ? `Controlled ${bestLabel}`
        : `Ready for ${bestLabel}`;

  return {
    headline,
    badge,
    badgeTone,
    recommendedTemplateId,
    reasoning,
    intensityMultiplier,
  };
}
