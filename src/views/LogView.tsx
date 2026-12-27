import { useEffect, useMemo, useState } from 'react';
import { Camera, Mic, MicOff, Minus, Plus, Timer, Trash2 } from 'lucide-react';
import { CameraPoseTracker } from '../components/CameraPoseTracker';
import { CustomSelect, type SelectOption } from '../components/ui/CustomSelect';
import { RangeSlider } from '../components/ui/RangeSlider';
import { SegmentedControl } from '../components/ui/SegmentedControl';
import { db } from '../data/db';
import { EXERCISE_MAP, EXERCISES, MUSCLE_LABELS, WORKOUT_TEMPLATES } from '../data/exercises';
import type { ParsedSetDraft, WorkoutSet } from '../types/fitness';
import {
  convertWeightValue,
  formatTimer,
  formatWeight,
  todayISO,
  toKg,
} from '../utils/format';
import { parseNaturalWorkoutInput } from '../utils/voiceParser';

interface LogViewProps {
  allSets: WorkoutSet[];
  unit: 'kg' | 'lbs';
  restTimerDefault: number;
  initialTemplateId: string | null;
  onConsumeTemplate: () => void;
}

type LogMode = 'manual' | 'voice' | 'camera';

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function LogView({
  allSets,
  unit,
  restTimerDefault,
  initialTemplateId,
  onConsumeTemplate,
}: LogViewProps) {
  const [mode, setMode] = useState<LogMode>('manual');
  const [selectedExerciseId, setSelectedExerciseId] = useState<string>('bench_press');
  const [activeWorkoutId, setActiveWorkoutId] = useState<number | null>(null);
  const [workoutName, setWorkoutName] = useState<string>('Workout');
  const [sessionSets, setSessionSets] = useState<WorkoutSet[]>([]);

  const [weightDisplay, setWeightDisplay] = useState<number>(60);
  const [reps, setReps] = useState<number>(8);
  const [rpe, setRpe] = useState<number>(8);
  const [restRemaining, setRestRemaining] = useState<number>(0);

  const [voiceText, setVoiceText] = useState('');
  const [listening, setListening] = useState(false);
  const [parsedDrafts, setParsedDrafts] = useState<ParsedSetDraft[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  };

  const lastSetForExercise = useMemo(() => {
    const filtered = allSets
      .filter((s) => s.exerciseId === selectedExerciseId)
      .sort((a, b) => b.completedAt - a.completedAt);
    return filtered[0];
  }, [allSets, selectedExerciseId]);

  useEffect(() => {
    if (lastSetForExercise) {
      setWeightDisplay(convertWeightValue(lastSetForExercise.weightKg, unit));
      setReps(lastSetForExercise.reps);
    }
  }, [selectedExerciseId, unit, lastSetForExercise?.id]);

  useEffect(() => {
    if (!initialTemplateId) return;
    const tpl = WORKOUT_TEMPLATES.find((t) => t.id === initialTemplateId);
    if (tpl) {
      setWorkoutName(tpl.name);
      setSelectedExerciseId(tpl.exerciseIds[0]);
      showToast(`Started ${tpl.name}`);
    }
    onConsumeTemplate();
  }, [initialTemplateId, onConsumeTemplate]);

  useEffect(() => {
    const loadToday = async () => {
      const today = todayISO();
      const existing = await db.workouts.where('date').equals(today).last();
      if (existing?.id) {
        setActiveWorkoutId(existing.id);
        setWorkoutName(existing.name);
        const sets = await db.sets.where('workoutId').equals(existing.id).toArray();
        setSessionSets(sets.sort((a, b) => a.completedAt - b.completedAt));
      }
    };
    loadToday();
  }, []);

  useEffect(() => {
    if (restRemaining <= 0) return;
    const id = setInterval(() => {
      setRestRemaining((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [restRemaining]);

  const ensureWorkout = async (nameOverride?: string): Promise<number> => {
    if (activeWorkoutId) return activeWorkoutId;
    const id = (await db.workouts.add({
      date: todayISO(),
      startedAt: Date.now(),
      name: nameOverride ?? workoutName,
    })) as number;
    setActiveWorkoutId(id);
    return id;
  };

  const addSetRecord = async (
    exerciseId: string,
    weightKg: number,
    setReps: number,
    setRpe: number | undefined,
    source: WorkoutSet['source']
  ) => {
    const workoutId = await ensureWorkout();
    const record: WorkoutSet = {
      workoutId,
      exerciseId,
      date: todayISO(),
      setOrder: sessionSets.length + 1,
      weightKg,
      reps: setReps,
      rpe: setRpe,
      source,
      completedAt: Date.now(),
    };
    const id = await db.sets.add(record);
    setSessionSets((prev) => [...prev, { ...record, id }]);
    if (source === 'manual') {
      setRestRemaining(restTimerDefault);
    }
    showToast(`Logged ${EXERCISE_MAP[exerciseId]?.name ?? exerciseId}`);
  };

  const handleDeleteSet = async (id?: number) => {
    if (!id) return;
    await db.sets.delete(id);
    setSessionSets((prev) => prev.filter((s) => s.id !== id));
  };

  useEffect(() => {
    if (!voiceText.trim()) {
      setParsedDrafts([]);
      return;
    }
    setParsedDrafts(parseNaturalWorkoutInput(voiceText, unit));
  }, [voiceText, unit]);

  const startVoiceRecognition = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Speech API unavailable — type instead.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setListening(true);
    rec.onresult = (e) => {
      setVoiceText(e.results[0]?.[0]?.transcript ?? '');
    };
    rec.onerror = () => {
      setListening(false);
      showToast('Could not capture voice.');
    };
    rec.onend = () => setListening(false);
    rec.start();
  };

  const handleConfirmDrafts = async () => {
    for (const d of parsedDrafts) {
      await addSetRecord(d.exerciseId, d.weightKg, d.reps, d.rpe, 'voice');
    }
    setVoiceText('');
    setParsedDrafts([]);
  };

  const exerciseOptions = useMemo<SelectOption[]>(
    () =>
      EXERCISES.map((ex) => ({
        value: ex.id,
        label: ex.name,
        subtitle: ex.primaryMuscles.map((m) => MUSCLE_LABELS[m]).join(', '),
        badge: ex.cameraMode ? 'Camera' : undefined,
        badgeTone: 'cyan',
      })),
    []
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs text-zinc-500 font-medium mb-1">{todayISO()}</p>
          <h1 className="text-2xl font-semibold tracking-[-0.03em] text-[#f5f5f7]">
            {workoutName}
          </h1>
        </div>

        {restRemaining > 0 && (
          <button
            onClick={() => setRestRemaining(0)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#19191d] border border-[#2c2c31] text-zinc-200 text-xs font-semibold tabular-nums cursor-pointer"
          >
            <Timer className="w-3.5 h-3.5 text-zinc-400" /> {formatTimer(restRemaining)}
          </button>
        )}
      </header>

      {/* Mode Switcher */}
      <SegmentedControl<LogMode>
        value={mode}
        onChange={setMode}
        options={[
          { value: 'manual', label: 'Manual', icon: Plus },
          { value: 'voice', label: 'Voice / Text', icon: Mic },
          { value: 'camera', label: 'Camera', icon: Camera },
        ]}
      />

      {/* MODE 1: MANUAL */}
      {mode === 'manual' && (
        <section className="card p-5 sm:p-6 space-y-6">
          <div className="space-y-1.5">
            <CustomSelect
              label="Exercise"
              value={selectedExerciseId}
              onChange={setSelectedExerciseId}
              options={exerciseOptions}
            />
            {lastSetForExercise && (
              <p className="text-xs text-zinc-500 pt-1">
                Previous: {formatWeight(lastSetForExercise.weightKg, unit)} ×{' '}
                {lastSetForExercise.reps}
                {lastSetForExercise.rpe ? ` at RPE ${lastSetForExercise.rpe}` : ''}
              </p>
            )}
          </div>

          <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#1f1f23] border-y border-[#1f1f23]">
            {/* Weight */}
            <div className="py-4 sm:pr-6 flex items-center justify-between">
              <span className="text-[13px] text-zinc-400">Weight ({unit})</span>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setWeightDisplay((w) => Math.max(0, w - 2.5))}
                  className="w-8 h-8 rounded-lg bg-[#1a1a1e] hover:bg-[#242429] flex items-center justify-center text-zinc-300 transition active:scale-95 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <input
                  type="number"
                  step="0.5"
                  value={weightDisplay}
                  onChange={(e) => setWeightDisplay(parseFloat(e.target.value) || 0)}
                  className="w-16 text-center bg-transparent text-xl font-semibold text-[#f5f5f7] tabular-nums focus:outline-none"
                />
                <button
                  onClick={() => setWeightDisplay((w) => w + 2.5)}
                  className="w-8 h-8 rounded-lg bg-[#1a1a1e] hover:bg-[#242429] flex items-center justify-center text-zinc-300 transition active:scale-95 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Reps */}
            <div className="py-4 sm:pl-6 flex items-center justify-between">
              <span className="text-[13px] text-zinc-400">Reps</span>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setReps((r) => Math.max(1, r - 1))}
                  className="w-8 h-8 rounded-lg bg-[#1a1a1e] hover:bg-[#242429] flex items-center justify-center text-zinc-300 transition active:scale-95 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-12 text-center text-xl font-semibold text-[#f5f5f7] tabular-nums">
                  {reps}
                </span>
                <button
                  onClick={() => setReps((r) => r + 1)}
                  className="w-8 h-8 rounded-lg bg-[#1a1a1e] hover:bg-[#242429] flex items-center justify-center text-zinc-300 transition active:scale-95 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          <RangeSlider
            label="RPE"
            valueLabel={`${rpe}`}
            value={rpe}
            min={6}
            max={10}
            step={0.5}
            accent={rpe >= 9.5 ? 'rose' : 'emerald'}
            onChange={setRpe}
          />

          <button
            onClick={() =>
              addSetRecord(selectedExerciseId, toKg(weightDisplay, unit), reps, rpe, 'manual')
            }
            className="w-full py-3 rounded-[10px] bg-[#f5f5f7] hover:bg-white active:scale-[0.99] text-[#0a0a0b] text-sm font-semibold transition cursor-pointer"
          >
            Log set
          </button>
        </section>
      )}

      {/* MODE 2: VOICE / TEXT */}
      {mode === 'voice' && (
        <section className="card p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-medium text-[#f5f5f7]">Quick text or voice entry</h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Parsed locally — no API key required.
              </p>
            </div>
            <button
              onClick={startVoiceRecognition}
              className={`p-2.5 rounded-lg border transition cursor-pointer ${
                listening
                  ? 'bg-[#ff453a]/15 border-[#ff453a]/40 text-[#ff453a]'
                  : 'bg-[#1a1a1e] border-[#26262b] text-zinc-300 hover:text-[#f5f5f7]'
              }`}
              aria-label="Voice input"
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          </div>

          <input
            type="text"
            placeholder="bench 60kg 8 8 7 rpe 8"
            value={voiceText}
            onChange={(e) => setVoiceText(e.target.value)}
            className="field w-full px-3.5 py-3 text-sm"
          />

          <div className="flex flex-wrap gap-1.5">
            {['bench 60kg 8 8 7 rpe 8', 'squat 100 for 3x5', 'curl 12.5 12 10 10'].map(
              (sample) => (
                <button
                  key={sample}
                  onClick={() => setVoiceText(sample)}
                  className="text-[11px] px-2.5 py-1 rounded-md bg-[#18181c] text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
                >
                  {sample}
                </button>
              )
            )}
          </div>

          {parsedDrafts.length > 0 && (
            <div className="pt-4 border-t border-[#1f1f23] space-y-3">
              <div className="divide-y divide-[#1f1f23]">
                {parsedDrafts.map((d, i) => (
                  <div key={i} className="py-2 flex justify-between text-[13px]">
                    <span className="text-zinc-200 font-medium">
                      {d.exerciseName}{' '}
                      <span className="text-zinc-500 font-normal">· Set {i + 1}</span>
                    </span>
                    <span className="tabular-nums text-zinc-400">
                      {d.weightKg > 0 ? formatWeight(d.weightKg, unit) : 'BW'} × {d.reps}
                      {d.rpe ? ` @ ${d.rpe}` : ''}
                    </span>
                  </div>
                ))}
              </div>
              <button
                onClick={handleConfirmDrafts}
                className="w-full py-2.5 rounded-[10px] bg-[#f5f5f7] hover:bg-white text-[#0a0a0b] text-xs font-semibold transition cursor-pointer"
              >
                Add {parsedDrafts.length} {parsedDrafts.length === 1 ? 'set' : 'sets'}
              </button>
            </div>
          )}
        </section>
      )}

      {/* MODE 3: CAMERA */}
      {mode === 'camera' && (
        <section className="card p-4 sm:p-5">
          <CameraPoseTracker
            unit={unit}
            onSaveSet={(exerciseId, weightKg, setReps) =>
              addSetRecord(exerciseId, weightKg, setReps, undefined, 'camera')
            }
          />
        </section>
      )}

      {toast && <p className="text-xs text-center text-zinc-400">{toast}</p>}

      {/* Session Log */}
      <section className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            Session log ({sessionSets.length})
          </h3>
        </div>

        <div className="card px-4 divide-y divide-[#1f1f23]">
          {sessionSets.length === 0 ? (
            <p className="text-xs text-zinc-600 py-8 text-center">No sets recorded yet today.</p>
          ) : (
            [...sessionSets].reverse().map((s) => (
              <div
                key={s.id}
                className="py-3 flex items-center justify-between gap-3 text-[13px]"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-[#f5f5f7] truncate">
                      {EXERCISE_MAP[s.exerciseId]?.name ?? s.exerciseId}
                    </span>
                    {s.source !== 'manual' && (
                      <span className="text-[10px] uppercase tracking-wider text-zinc-500">
                        {s.source}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500 tabular-nums mt-0.5">
                    {s.weightKg > 0 ? formatWeight(s.weightKg, unit) : 'BW'} × {s.reps}
                    {s.rpe ? ` · RPE ${s.rpe}` : ''}
                  </p>
                </div>
                <button
                  onClick={() => handleDeleteSet(s.id)}
                  className="p-1.5 rounded-lg text-zinc-600 hover:text-[#ff453a] transition cursor-pointer"
                  aria-label="Delete set"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
