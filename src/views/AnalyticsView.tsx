import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CustomSelect, type SelectOption } from '../components/ui/CustomSelect';
import { EXERCISE_MAP } from '../data/exercises';
import type { AppSettings, ReadinessLog, WorkoutSet } from '../types/fitness';
import { convertWeightValue, formatShortDate, formatWeight, todayISO } from '../utils/format';
import {
  analyzeExercise,
  computeACWRSeries,
  computeBalanceRatios,
  computeReadinessCorrelations,
} from '../utils/stats';

interface AnalyticsViewProps {
  allSets: WorkoutSet[];
  readinessLogs: ReadinessLog[];
  settings: AppSettings;
}

const KEY_LIFTS = ['bench_press', 'squat', 'barbell_row', 'overhead_press', 'deadlift'];

export function AnalyticsView({ allSets, readinessLogs, settings }: AnalyticsViewProps) {
  const [selectedLift, setSelectedLift] = useState<string>('bench_press');
  const today = todayISO();

  const goalForLift = (id: string) => {
    if (id === 'bench_press') return settings.defaultGoalBenchKg;
    if (id === 'squat') return settings.defaultGoalSquatKg;
    if (id === 'deadlift') return settings.defaultGoalDeadliftKg;
    return null;
  };

  const liftAnalysis = useMemo(
    () => analyzeExercise(allSets, selectedLift, goalForLift(selectedLift)),
    [allSets, selectedLift, settings]
  );

  const acwrSeries = useMemo(() => computeACWRSeries(allSets, today, 42), [allSets, today]);
  const correlations = useMemo(
    () => computeReadinessCorrelations(allSets, readinessLogs),
    [allSets, readinessLogs]
  );
  const balance = useMemo(() => computeBalanceRatios(allSets, today), [allSets, today]);
  const latestACWR = acwrSeries[acwrSeries.length - 1];

  const chartPoints = useMemo(
    () =>
      liftAnalysis.points.map((p) => ({
        ...p,
        dateLabel: formatShortDate(p.date),
        e1rmDisplay: convertWeightValue(p.e1rm, settings.unit),
        trendDisplay: convertWeightValue(p.trend, settings.unit),
      })),
    [liftAnalysis.points, settings.unit]
  );

  const acwrChartPoints = useMemo(
    () => acwrSeries.map((p) => ({ ...p, dateLabel: formatShortDate(p.date) })),
    [acwrSeries]
  );

  const liftOptions = useMemo<SelectOption[]>(
    () =>
      KEY_LIFTS.map((id) => {
        const analysis = analyzeExercise(allSets, id, goalForLift(id));
        const hasPlateau = analysis.points.length >= 4 && analysis.isPlateau;
        return {
          value: id,
          label: EXERCISE_MAP[id]?.name ?? id,
          subtitle:
            analysis.currentE1RM > 0
              ? `${formatWeight(analysis.currentE1RM, settings.unit)} e1RM`
              : 'No data',
          badge: hasPlateau ? 'Plateau' : undefined,
          badgeTone: hasPlateau ? 'rose' : undefined,
        };
      }),
    [allSets, settings]
  );

  if (allSets.length === 0) {
    return (
      <div className="space-y-6">
        <header>
          <p className="text-xs text-zinc-500 font-medium mb-1">Performance</p>
          <h1 className="text-2xl font-semibold tracking-[-0.03em]">Analytics</h1>
        </header>
        <div className="card p-10 text-center space-y-1.5">
          <p className="text-sm font-medium text-zinc-200">No training data yet</p>
          <p className="text-xs text-zinc-500 max-w-sm mx-auto">
            Log workouts or load the sample dataset in Settings to view strength regressions, ACWR load ratio, and correlations.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <header>
        <p className="text-xs text-zinc-500 font-medium mb-1">Performance</p>
        <h1 className="text-2xl font-semibold tracking-[-0.03em] text-[#f5f5f7]">Analytics</h1>
      </header>

      {/* Strength Progression */}
      <section className="card p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#f5f5f7]">Estimated 1RM</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Epley formula with linear trend (R² {liftAnalysis.r2})
            </p>
          </div>
          <CustomSelect
            value={selectedLift}
            onChange={setSelectedLift}
            options={liftOptions}
            align="right"
            className="w-48"
          />
        </div>

        {/* Hairline metric row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 border-y border-[#1f1f23] divide-y sm:divide-y-0 sm:divide-x divide-[#1f1f23]">
          <div className="py-3 sm:pr-4">
            <span className="text-[11px] text-zinc-500">Current</span>
            <p className="text-lg font-semibold tabular-nums mt-0.5">
              {formatWeight(liftAnalysis.currentE1RM, settings.unit)}
            </p>
          </div>
          <div className="py-3 sm:px-4 pl-4 border-l sm:border-l-0 border-[#1f1f23]">
            <span className="text-[11px] text-zinc-500">Best</span>
            <p className="text-lg font-semibold tabular-nums mt-0.5 text-[#30d158]">
              {formatWeight(liftAnalysis.bestE1RM, settings.unit)}
            </p>
          </div>
          <div className="py-3 sm:px-4">
            <span className="text-[11px] text-zinc-500">Rate</span>
            <p className="text-lg font-semibold tabular-nums mt-0.5">
              {liftAnalysis.weeklyGainKg >= 0 ? '+' : ''}
              {liftAnalysis.weeklyGainKg} kg/wk
            </p>
          </div>
          <div className="py-3 sm:pl-4 pl-4 border-l sm:border-l-0 border-[#1f1f23]">
            <span className="text-[11px] text-zinc-500">Goal ETA</span>
            <p className="text-lg font-semibold tabular-nums mt-0.5">
              {liftAnalysis.etaWeeksToGoal !== null
                ? `${liftAnalysis.etaWeeksToGoal} wks`
                : liftAnalysis.goalKg && liftAnalysis.currentE1RM >= liftAnalysis.goalKg
                  ? 'Reached'
                  : '—'}
            </p>
          </div>
        </div>

        {liftAnalysis.isPlateau && (
          <p className="text-xs text-[#ff453a] bg-[#ff453a]/8 border border-[#ff453a]/20 rounded-lg px-3 py-2">
            Plateau detected over the last 5 weeks. Consider a deload or changing rep range.
          </p>
        )}

        <div className="h-64 w-full">
          {chartPoints.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartPoints} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#1f1f23" />
                <XAxis
                  dataKey="dateLabel"
                  tick={{ fill: '#71717a', fontSize: 11 }}
                  axisLine={{ stroke: '#1f1f23' }}
                  tickLine={false}
                  minTickGap={26}
                />
                <YAxis
                  domain={['auto', 'auto']}
                  tick={{ fill: '#71717a', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#161619',
                    borderColor: '#2c2c31',
                    borderRadius: 10,
                    fontSize: 12,
                    color: '#f5f5f7',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="e1rmDisplay"
                  name={`e1RM (${settings.unit})`}
                  stroke="#f5f5f7"
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, fill: '#f5f5f7' }}
                />
                <Line
                  type="monotone"
                  dataKey="trendDisplay"
                  name="Trend"
                  stroke="#30d158"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-zinc-600">
              No sets recorded for this lift.
            </div>
          )}
        </div>
      </section>

      {/* ACWR */}
      <section className="card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#f5f5f7]">Workload ratio (ACWR)</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              7-day acute vs. 28-day chronic volume · Optimal band 0.8–1.3
            </p>
          </div>
          {latestACWR && (
            <span className="text-xs text-zinc-400 tabular-nums capitalize">
              {latestACWR.ratio.toFixed(2)} · {latestACWR.zone}
            </span>
          )}
        </div>

        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={acwrChartPoints} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <defs>
                <linearGradient id="acwrMono" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#f5f5f7" stopOpacity={0.14} />
                  <stop offset="100%" stopColor="#f5f5f7" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#1f1f23" />
              <ReferenceArea y1={0.8} y2={1.3} fill="#30d158" fillOpacity={0.07} />
              <XAxis
                dataKey="dateLabel"
                tick={{ fill: '#71717a', fontSize: 11 }}
                axisLine={{ stroke: '#1f1f23' }}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                domain={[0.4, 2]}
                tick={{ fill: '#71717a', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#161619',
                  borderColor: '#2c2c31',
                  borderRadius: 10,
                  fontSize: 12,
                  color: '#f5f5f7',
                }}
              />
              <Area
                type="monotone"
                dataKey="ratio"
                name="ACWR"
                stroke="#f5f5f7"
                strokeWidth={1.75}
                fill="url(#acwrMono)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Correlations + Balance */}
      <div className="grid lg:grid-cols-2 gap-5">
        <section className="card p-5 sm:p-6">
          <h2 className="text-xs font-medium uppercase tracking-wider text-zinc-500 mb-3">
            Correlations (Pearson r)
          </h2>
          <div className="divide-y divide-[#1f1f23]">
            {correlations.map((c) => (
              <div key={c.metric} className="py-3.5 first:pt-1 last:pb-1 space-y-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[13px] font-medium text-[#f5f5f7]">{c.label}</span>
                  <span className="text-xs font-mono text-zinc-400">
                    {c.r !== null ? `r = ${c.r.toFixed(2)}` : '—'}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 leading-relaxed">{c.summary}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="card p-5 sm:p-6 space-y-5">
          <h2 className="text-xs font-medium uppercase tracking-wider text-zinc-500">
            30-day muscle balance
          </h2>

          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex justify-between text-[13px]">
                <span className="text-zinc-300">Push / Pull</span>
                <span className="font-mono text-zinc-400">{balance.pushPullRatio}:1</span>
              </div>
              <div className="h-2 rounded-full bg-[#222226] overflow-hidden flex">
                <div
                  className="bg-[#f5f5f7] h-full"
                  style={{
                    width: `${
                      (balance.pushVolume / Math.max(1, balance.pushVolume + balance.pullVolume)) *
                      100
                    }%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-zinc-500 tabular-nums">
                <span>Push {Math.round(balance.pushVolume).toLocaleString()}</span>
                <span>Pull {Math.round(balance.pullVolume).toLocaleString()}</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-[13px]">
                <span className="text-zinc-300">Quad / Hamstring</span>
                <span className="font-mono text-zinc-400">{balance.quadHamRatio}:1</span>
              </div>
              <div className="h-2 rounded-full bg-[#222226] overflow-hidden flex">
                <div
                  className="bg-[#30d158] h-full"
                  style={{
                    width: `${
                      (balance.quadVolume /
                        Math.max(1, balance.quadVolume + balance.hamstringVolume)) *
                      100
                    }%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-[11px] text-zinc-500 tabular-nums">
                <span>Quads {Math.round(balance.quadVolume).toLocaleString()}</span>
                <span>Hams {Math.round(balance.hamstringVolume).toLocaleString()}</span>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#1f1f23] space-y-2">
            {balance.imbalanceAlerts.length > 0 ? (
              balance.imbalanceAlerts.map((msg, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2.5 rounded-[10px] bg-[#161619] border border-[#222226] px-3.5 py-2.5"
                >
                  <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#e5b80b] shrink-0" />
                  <p className="text-xs text-zinc-300 leading-relaxed">{msg}</p>
                </div>
              ))
            ) : (
              <p className="text-xs text-zinc-500">Ratios are well-balanced over the last 30 days.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
