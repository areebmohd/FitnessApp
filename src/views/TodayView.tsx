import { useEffect, useState } from 'react';
import { ArrowRight, Check, Loader2 } from 'lucide-react';
import { RangeSlider } from '../components/ui/RangeSlider';
import { db } from '../data/db';
import { seedDemoData } from '../data/demoSeeder';
import { WORKOUT_TEMPLATES } from '../data/exercises';
import type { ReadinessLog } from '../types/fitness';
import { loadLocalAIConfig, queryFineTunedCoach, type CoachStatsPayload } from '../utils/aiCoachClient';
import { todayISO } from '../utils/format';
import type {
  ACWRPoint,
  AdaptiveRecommendation,
  ExerciseAnalysis,
} from '../utils/stats';

interface TodayViewProps {
  totalWorkouts: number;
  consistencyScore: number;
  latestACWR: ACWRPoint | undefined;
  avgRecoveryPct: number;
  todayReadiness: ReadinessLog | undefined;
  coach: AdaptiveRecommendation;
  plateaus: ExerciseAnalysis[];
  balanceRatios: { pushPullRatio: number; quadHamRatio: number };
  onStartTemplate: (templateId: string) => void;
  onOpenAnalytics: () => void;
}

const STATUS_DOT: Record<AdaptiveRecommendation['badgeTone'], string> = {
  emerald: 'bg-[#30d158]',
  amber: 'bg-[#ffd60a]',
  rose: 'bg-[#ff453a]',
  cyan: 'bg-[#f5f5f7]',
};

function parseAIBrief(raw: string): {
  headline?: string;
  intensity?: string;
  bullets: string[];
  fallback?: string;
} {
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  let headline: string | undefined;
  let intensity: string | undefined;
  const bullets: string[] = [];

  for (const line of lines) {
    if (/^headline\s*:/i.test(line)) {
      headline = line.replace(/^headline\s*:/i, '').trim();
    } else if (/^intensity\s*:/i.test(line)) {
      intensity = line.replace(/^intensity\s*:/i, '').trim();
    } else if (/^[-•*]\s+/.test(line)) {
      bullets.push(line.replace(/^[-•*]\s+/, '').trim());
    } else {
      bullets.push(line);
    }
  }

  if (!headline && !intensity && bullets.length === 0) {
    return { bullets: [], fallback: raw };
  }
  return { headline, intensity, bullets };
}

export function TodayView({
  totalWorkouts,
  consistencyScore,
  latestACWR,
  avgRecoveryPct,
  todayReadiness,
  coach,
  plateaus,
  balanceRatios,
  onStartTemplate,
  onOpenAnalytics,
}: TodayViewProps) {
  const [sleepHours, setSleepHours] = useState(todayReadiness?.sleepHours ?? 7.5);
  const [energy, setEnergy] = useState(todayReadiness?.energy ?? 7);
  const [soreness, setSoreness] = useState(todayReadiness?.soreness ?? 3);
  const [bodyWeight, setBodyWeight] = useState(
    todayReadiness?.bodyWeightKg ? String(todayReadiness.bodyWeightKg) : ''
  );
  const [savedBanner, setSavedBanner] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [aiBrief, setAiBrief] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const handleAskAI = async () => {
    const cfg = loadLocalAIConfig();
    if (!cfg.enabled) {
      setAiError('Enable Fine-tuned AI (Ollama) in Settings first.');
      return;
    }
    setAiBusy(true);
    setAiError(null);
    try {
      const splitName =
        WORKOUT_TEMPLATES.find((t) => t.id === coach.recommendedTemplateId)?.name ?? 'Push Day';
      const payload: CoachStatsPayload = {
        acwr: latestACWR?.ratio ?? 1,
        acwrZone: latestACWR?.zone ?? 'optimal',
        sleepHours,
        energy,
        soreness,
        avgRecoveryPct,
        freshestSplit: splitName,
        pushPullRatio: balanceRatios.pushPullRatio,
        quadHamRatio: balanceRatios.quadHamRatio,
        consistencyPct: consistencyScore,
        plateauLift: plateaus[0]?.exerciseName ?? null,
      };
      const reply = await queryFineTunedCoach(payload, cfg);
      setAiBrief(reply);
    } catch {
      setAiError('Could not reach Ollama. Showing built-in brief instead.');
    } finally {
      setAiBusy(false);
    }
  };

  useEffect(() => {
    if (todayReadiness) {
      setSleepHours(todayReadiness.sleepHours);
      setEnergy(todayReadiness.energy);
      setSoreness(todayReadiness.soreness);
      setBodyWeight(todayReadiness.bodyWeightKg ? String(todayReadiness.bodyWeightKg) : '');
    }
  }, [todayReadiness]);

  const handleSaveReadiness = async () => {
    const date = todayISO();
    const existing = await db.readiness.where('date').equals(date).first();
    await db.readiness.put({
      id: existing?.id,
      date,
      sleepHours,
      energy,
      soreness,
      bodyWeightKg: bodyWeight ? parseFloat(bodyWeight) : undefined,
      updatedAt: Date.now(),
    });
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2000);
  };

  const handleQuickSeed = async () => {
    setSeeding(true);
    await seedDemoData();
    setSeeding(false);
  };

  const todayFormatted = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs text-zinc-500 font-medium mb-1">{todayFormatted}</p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-[#f5f5f7]">
            {coach.headline}
          </h1>
        </div>

        <div className="flex items-center gap-2 text-xs text-zinc-400">
          <span className={`w-2 h-2 rounded-full ${STATUS_DOT[coach.badgeTone]}`} />
          <span>{coach.badge}</span>
        </div>
      </header>

      {/* Clean Empty State */}
      {totalWorkouts === 0 && (
        <div className="card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-medium text-[#f5f5f7]">No training history yet</p>
            <p className="text-xs text-zinc-500">
              Load 6 months of realistic sample workouts to preview charts, fatigue ratio, and plateau detection.
            </p>
          </div>
          <button
            onClick={handleQuickSeed}
            disabled={seeding}
            className="shrink-0 px-4 py-2 rounded-[10px] bg-[#f5f5f7] hover:bg-white text-[#0a0a0b] text-xs font-semibold transition cursor-pointer disabled:opacity-50"
          >
            {seeding ? 'Loading…' : 'Load sample data'}
          </button>
        </div>
      )}

      {/* Flat Hairline KPI Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-4 border-y border-[#1f1f23] divide-y sm:divide-y-0 sm:divide-x divide-[#1f1f23]">
        <div className="py-4 sm:pr-5">
          <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium">
            Consistency
          </p>
          <p className="text-2xl font-semibold tracking-[-0.02em] tabular-nums mt-1">
            {consistencyScore}%
          </p>
          <p className="text-[11px] text-zinc-500 mt-0.5">{totalWorkouts} sessions</p>
        </div>

        <div className="py-4 sm:px-5 pl-4 sm:pl-5 border-l sm:border-l-0 border-[#1f1f23]">
          <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium">ACWR</p>
          <p className="text-2xl font-semibold tracking-[-0.02em] tabular-nums mt-1">
            {latestACWR ? latestACWR.ratio.toFixed(2) : '1.00'}
          </p>
          <p className="text-[11px] text-zinc-500 mt-0.5 capitalize">
            {latestACWR?.zone ?? 'optimal'} zone
          </p>
        </div>

        <div className="py-4 sm:px-5">
          <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium">Recovery</p>
          <p className="text-2xl font-semibold tracking-[-0.02em] tabular-nums mt-1">
            {avgRecoveryPct}%
          </p>
          <p className="text-[11px] text-zinc-500 mt-0.5">Avg readiness</p>
        </div>

        <div className="py-4 sm:pl-5 pl-4 border-l sm:border-l-0 border-[#1f1f23]">
          <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-medium">Plateaus</p>
          <p className="text-2xl font-semibold tracking-[-0.02em] tabular-nums mt-1">
            {plateaus.length}
          </p>
          <p className="text-[11px] text-zinc-500 mt-0.5 truncate">
            {plateaus.length > 0 ? plateaus[0].exerciseName : 'None active'}
          </p>
        </div>
      </section>

      {/* Brief + Primary Action */}
      <section className="card p-5 sm:p-6 space-y-5">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              {aiBrief ? 'Fine-tuned AI brief' : "Today's brief"}
            </h2>
            <button
              onClick={handleAskAI}
              disabled={aiBusy}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-400 hover:text-[#f5f5f7] transition cursor-pointer disabled:opacity-50"
            >
              {aiBusy && <Loader2 className="w-3 h-3 animate-spin" />}
              {aiBusy ? 'Generating…' : aiBrief ? 'Regenerate' : 'Ask AI coach'}
            </button>
          </div>
          {aiBrief ? (
            (() => {
              const parsed = parseAIBrief(aiBrief);
              if (parsed.fallback) {
                return (
                  <p className="text-sm text-zinc-300 leading-relaxed">{parsed.fallback}</p>
                );
              }
              return (
                <div className="space-y-3">
                  {(parsed.headline || parsed.intensity) && (
                    <div className="space-y-1">
                      {parsed.headline && (
                        <p className="text-[15px] font-semibold text-[#f5f5f7]">
                          {parsed.headline}
                        </p>
                      )}
                      {parsed.intensity && (
                        <p className="text-xs text-zinc-400">{parsed.intensity}</p>
                      )}
                    </div>
                  )}
                  {parsed.bullets.length > 0 && (
                    <ul className="space-y-1.5 text-sm text-zinc-300 leading-relaxed">
                      {parsed.bullets.map((b, i) => (
                        <li key={i} className="flex items-start gap-2.5">
                          <span className="mt-2 w-1 h-1 rounded-full bg-zinc-500 shrink-0" />
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })()
          ) : (
            <div className="space-y-1.5 text-sm text-zinc-300 leading-relaxed">
              {coach.reasoning.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </div>
          )}
          {aiError && <p className="text-xs text-zinc-500">{aiError}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            onClick={() => onStartTemplate(coach.recommendedTemplateId)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[10px] bg-[#f5f5f7] hover:bg-white text-[#0a0a0b] text-[13px] font-semibold transition cursor-pointer"
          >
            Start session <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={onOpenAnalytics}
            className="px-4 py-2.5 rounded-[10px] text-[13px] font-medium text-zinc-400 hover:text-[#f5f5f7] hover:bg-[#1a1a1e] transition cursor-pointer"
          >
            Open analytics
          </button>
        </div>
      </section>

      {/* Readiness & Splits */}
      <div className="grid lg:grid-cols-2 gap-5">
        {/* Readiness Check-in */}
        <section className="card p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              Daily check-in
            </h2>
            {savedBanner && (
              <span className="inline-flex items-center gap-1 text-xs text-[#30d158]">
                <Check className="w-3.5 h-3.5" /> Saved
              </span>
            )}
          </div>

          <div className="space-y-5">
            <RangeSlider
              label="Sleep"
              valueLabel={`${sleepHours} h`}
              value={sleepHours}
              min={3}
              max={11}
              step={0.5}
              onChange={setSleepHours}
            />
            <RangeSlider
              label="Energy"
              valueLabel={`${energy} / 10`}
              value={energy}
              min={1}
              max={10}
              step={1}
              onChange={setEnergy}
            />
            <RangeSlider
              label="Soreness"
              valueLabel={`${soreness} / 10`}
              value={soreness}
              min={1}
              max={10}
              step={1}
              accent={soreness >= 7 ? 'rose' : 'emerald'}
              onChange={setSoreness}
            />
          </div>

          <div className="flex items-center gap-2.5 pt-2 border-t border-[#1f1f23]">
            <input
              type="number"
              step="0.1"
              placeholder="Body weight (kg)"
              value={bodyWeight}
              onChange={(e) => setBodyWeight(e.target.value)}
              className="field flex-1 px-3 py-2 text-[13px]"
            />
            <button
              onClick={handleSaveReadiness}
              className="px-4 py-2 rounded-[10px] bg-[#222226] hover:bg-[#2c2c31] text-[#f5f5f7] text-[13px] font-medium transition cursor-pointer"
            >
              Save
            </button>
          </div>
        </section>

        {/* Session Templates */}
        <section className="card p-5 sm:p-6">
          <h2 className="text-xs font-medium uppercase tracking-wider text-zinc-500 mb-3">
            Splits
          </h2>
          <div className="divide-y divide-[#1f1f23]">
            {WORKOUT_TEMPLATES.map((tpl) => {
              const isRec = tpl.id === coach.recommendedTemplateId;
              return (
                <button
                  key={tpl.id}
                  onClick={() => onStartTemplate(tpl.id)}
                  className="w-full py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-left group cursor-pointer"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-[#f5f5f7] group-hover:underline underline-offset-4 decoration-zinc-600">
                        {tpl.name}
                      </span>
                      {isRec && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#30d158]" title="Suggested" />
                      )}
                    </div>
                    <p className="text-xs text-zinc-500 mt-0.5">{tpl.description}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-zinc-600 group-hover:text-zinc-200 transition shrink-0" />
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
