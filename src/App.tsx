import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Activity,
  BarChart3,
  Download,
  Dumbbell,
  Home,
  Settings,
} from 'lucide-react';
import { SettingsModal } from './components/SettingsModal';
import { DEFAULT_SETTINGS, db, getSettings } from './data/db';
import type { ActiveTab, AppSettings } from './types/fitness';
import { todayISO } from './utils/format';
import {
  analyzeExercise,
  computeACWRSeries,
  computeBalanceRatios,
  computeConsistencyScore,
  computeMuscleRecovery,
  generateAdaptiveCoach,
} from './utils/stats';
import { AnalyticsView } from './views/AnalyticsView';
import { LogView } from './views/LogView';
import { RecoveryView } from './views/RecoveryView';
import { TodayView } from './views/TodayView';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const NAV_ITEMS: { id: ActiveTab; label: string; icon: typeof Home }[] = [
  { id: 'today', label: 'Overview', icon: Home },
  { id: 'log', label: 'Workout', icon: Dumbbell },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'recovery', label: 'Recovery', icon: Activity },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('today');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [pendingTemplateId, setPendingTemplateId] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    getSettings().then(setSettings);
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    setInstallPrompt(null);
  };

  const workouts = useLiveQuery(() => db.workouts.toArray(), []) ?? [];
  const allSets = useLiveQuery(() => db.sets.toArray(), []) ?? [];
  const readinessLogs = useLiveQuery(() => db.readiness.toArray(), []) ?? [];

  const today = todayISO();
  const todayReadiness = useMemo(
    () => readinessLogs.find((r) => r.date === today),
    [readinessLogs, today]
  );

  const acwrSeries = useMemo(() => computeACWRSeries(allSets, today, 42), [allSets, today]);
  const latestACWR = acwrSeries[acwrSeries.length - 1];

  const recovery = useMemo(() => computeMuscleRecovery(allSets), [allSets]);
  const avgRecoveryPct = useMemo(
    () =>
      recovery.length
        ? Math.round(recovery.reduce((a, b) => a + b.recoveryPct, 0) / recovery.length)
        : 100,
    [recovery]
  );

  const consistencyScore = useMemo(
    () =>
      computeConsistencyScore(
        workouts.map((w) => w.date),
        today
      ),
    [workouts, today]
  );

  const plateaus = useMemo(() => {
    const keyLifts = ['bench_press', 'squat', 'barbell_row', 'overhead_press', 'deadlift'];
    return keyLifts
      .map((id) => analyzeExercise(allSets, id))
      .filter((a) => a.points.length >= 4 && a.isPlateau);
  }, [allSets]);

  const balanceRatios = useMemo(() => computeBalanceRatios(allSets, today), [allSets, today]);

  const coach = useMemo(
    () => generateAdaptiveCoach(latestACWR, todayReadiness, recovery, plateaus),
    [latestACWR, todayReadiness, recovery, plateaus]
  );

  const handleStartTemplate = (templateId: string) => {
    setPendingTemplateId(templateId);
    setActiveTab('log');
  };

  return (
    <div className="min-h-screen bg-[#0a0a0b] text-[#f5f5f7] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-56 shrink-0 border-r border-[#1f1f23] bg-[#0a0a0b] px-3 py-5 sticky top-0 h-screen">
        <div className="flex items-center gap-2 px-3 pb-7">
          <span className="w-2 h-2 rounded-full bg-[#30d158]" />
          <span className="font-semibold text-[15px] tracking-[-0.02em] text-[#f5f5f7]">
            PulseIQ
          </span>
        </div>

        <nav className="space-y-0.5 flex-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition cursor-pointer ${
                  active
                    ? 'bg-[#1a1a1e] text-[#f5f5f7]'
                    : 'text-zinc-500 hover:text-zinc-200 hover:bg-[#141417]'
                }`}
              >
                <Icon className="w-4 h-4 stroke-[1.75]" />
                {label}
              </button>
            );
          })}
        </nav>

        <div className="pt-4 border-t border-[#1f1f23] space-y-1">
          <button
            onClick={() => setSettingsOpen(true)}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium text-zinc-500 hover:text-zinc-200 hover:bg-[#141417] transition cursor-pointer"
          >
            <Settings className="w-4 h-4 stroke-[1.75]" />
            Settings
          </button>
          <p className="px-3 pt-1 text-[11px] text-zinc-600">Stored locally on device</p>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between px-4 py-3.5 bg-[#0a0a0b]/90 backdrop-blur-md border-b border-[#1f1f23] md:hidden">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#30d158]" />
            <span className="font-semibold text-[15px] tracking-[-0.02em]">PulseIQ</span>
          </div>
          <button
            onClick={() => setSettingsOpen(true)}
            className="p-2 rounded-lg text-zinc-400 hover:text-[#f5f5f7] hover:bg-[#161619] transition cursor-pointer"
            aria-label="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </header>

        {/* Optional Install Banner */}
        {installPrompt && (
          <div className="mx-4 mt-4 md:mx-10 flex items-center justify-between gap-3 rounded-xl bg-[#141417] border border-[#26262b] px-4 py-2.5 text-xs">
            <span className="text-zinc-300">Install PulseIQ for offline gym use.</span>
            <button
              onClick={handleInstall}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#f5f5f7] text-[#0a0a0b] font-semibold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Install
            </button>
          </div>
        )}

        <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 md:px-10 py-6 md:py-10 pb-24 md:pb-12">
          {activeTab === 'today' && (
            <TodayView
              totalWorkouts={workouts.length}
              consistencyScore={consistencyScore}
              latestACWR={latestACWR}
              avgRecoveryPct={avgRecoveryPct}
              todayReadiness={todayReadiness}
              coach={coach}
              plateaus={plateaus}
              balanceRatios={balanceRatios}
              onStartTemplate={handleStartTemplate}
              onOpenAnalytics={() => setActiveTab('analytics')}
            />
          )}

          {activeTab === 'log' && (
            <LogView
              allSets={allSets}
              unit={settings.unit}
              restTimerDefault={settings.restTimerSeconds}
              initialTemplateId={pendingTemplateId}
              onConsumeTemplate={() => setPendingTemplateId(null)}
            />
          )}

          {activeTab === 'analytics' && (
            <AnalyticsView
              allSets={allSets}
              readinessLogs={readinessLogs}
              settings={settings}
            />
          )}

          {activeTab === 'recovery' && <RecoveryView recovery={recovery} />}
        </main>

        {/* Mobile Bottom Tab Bar */}
        <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 grid grid-cols-4 bg-[#0a0a0b]/95 backdrop-blur-md border-t border-[#1f1f23] px-1 py-2">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => setActiveTab(id)}
                className={`flex flex-col items-center gap-1 py-1 text-[10px] font-medium cursor-pointer transition ${
                  active ? 'text-[#f5f5f7]' : 'text-zinc-500'
                }`}
              >
                <Icon className="w-[18px] h-[18px] stroke-[1.75]" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onSettingsChange={setSettings}
      />
    </div>
  );
}
