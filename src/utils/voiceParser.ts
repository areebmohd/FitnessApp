import { EXERCISES } from '../data/exercises';
import type { ParsedSetDraft } from '../types/fitness';

/**
 * Lightweight local NLP parser for voice or quick-text workout logs.
 * Examples supported:
 *  - "bench 60kg 8 8 7 rpe 8"
 *  - "squat 100 for 5x5"
 *  - "curl 12.5 lbs 12 10 10"
 *  - "pushups 20 18 15"
 */
export function parseNaturalWorkoutInput(rawInput: string, defaultUnit: 'kg' | 'lbs' = 'kg'): ParsedSetDraft[] {
  const text = rawInput.trim().toLowerCase();
  if (!text) return [];

  // Match exercise by longest alias first
  let matchedExercise = null as (typeof EXERCISES)[number] | null;
  let longestAliasLen = 0;

  for (const ex of EXERCISES) {
    const candidates = [ex.name.toLowerCase(), ...ex.aliases];
    for (const alias of candidates) {
      if (text.includes(alias) && alias.length > longestAliasLen) {
        matchedExercise = ex;
        longestAliasLen = alias.length;
      }
    }
  }

  if (!matchedExercise) return [];

  // Extract RPE if mentioned
  let rpe: number | undefined;
  const rpeMatch = text.match(/rpe\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
  if (rpeMatch) {
    rpe = Math.max(1, Math.min(10, parseFloat(rpeMatch[1])));
  }
  const cleaned = text.replace(/rpe\s*[:=]?\s*\d+(?:\.\d+)?/gi, ' ');

  // Detect unit override
  const isLbs = /\b(lb|lbs|pound|pounds)\b/i.test(cleaned);
  const isKg = /\b(kg|kgs|kilo|kilos)\b/i.test(cleaned);
  const useLbs = isLbs ? true : isKg ? false : defaultUnit === 'lbs';

  // Pattern: "<weight> (for)? <sets>x<reps>" e.g., "squat 100 for 3x8"
  const sxrMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*(?:kg|kgs|lb|lbs)?\s*(?:for|at|with)?\s*(\d+)\s*[x×]\s*(\d+)/i);
  if (sxrMatch) {
    const wRaw = parseFloat(sxrMatch[1]);
    const setsCount = Math.min(10, Math.max(1, parseInt(sxrMatch[2], 10)));
    const reps = Math.max(1, parseInt(sxrMatch[3], 10));
    const weightKg = useLbs ? Math.round((wRaw / 2.20462) * 2) / 2 : wRaw;
    return Array.from({ length: setsCount }, () => ({
      exerciseId: matchedExercise!.id,
      exerciseName: matchedExercise!.name,
      weightKg,
      reps,
      rpe,
      raw: rawInput,
    }));
  }

  // Extract all remaining numbers
  const nums = [...cleaned.matchAll(/\d+(?:\.\d+)?/g)].map((m) => parseFloat(m[0]));
  if (nums.length === 0) return [];

  // For bodyweight exercises with no unit word, treat all numbers as reps
  if (matchedExercise.equipment === 'bodyweight' && !isKg && !isLbs) {
    return nums.slice(0, 8).map((r) => ({
      exerciseId: matchedExercise!.id,
      exerciseName: matchedExercise!.name,
      weightKg: 0,
      reps: Math.max(1, Math.round(r)),
      rpe,
      raw: rawInput,
    }));
  }

  const wRaw = nums[0];
  const weightKg = useLbs ? Math.round((wRaw / 2.20462) * 2) / 2 : wRaw;
  const repList = nums.length > 1 ? nums.slice(1) : [10];

  return repList.slice(0, 8).map((r) => ({
    exerciseId: matchedExercise!.id,
    exerciseName: matchedExercise!.name,
    weightKg,
    reps: Math.max(1, Math.round(r)),
    rpe,
    raw: rawInput,
  }));
}
