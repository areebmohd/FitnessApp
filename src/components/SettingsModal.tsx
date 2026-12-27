import { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { clearAllData, db, exportBackup, importBackup } from '../data/db';
import { seedDemoData } from '../data/demoSeeder';
import type { AppSettings } from '../types/fitness';
import { loadLocalAIConfig, saveLocalAIConfig, type LocalAIConfig } from '../utils/aiCoachClient';
import { SegmentedControl } from './ui/SegmentedControl';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onSettingsChange: (next: AppSettings) => void;
}

export function SettingsModal({ open, onClose, settings, onSettingsChange }: SettingsModalProps) {
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [aiCfg, setAiCfg] = useState<LocalAIConfig>(() => loadLocalAIConfig());
  const fileRef = useRef<HTMLInputElement | null>(null);

  const updateAI = <K extends keyof LocalAIConfig>(key: K, val: LocalAIConfig[K]) => {
    const next = { ...aiCfg, [key]: val };
    setAiCfg(next);
    saveLocalAIConfig(next);
  };

  if (!open) return null;

  const updateSetting = async <K extends keyof AppSettings>(key: K, val: AppSettings[K]) => {
    const next = { ...settings, [key]: val };
    await db.settings.put(next);
    onSettingsChange(next);
  };

  const handleSeed = async () => {
    setBusy(true);
    setStatus('Generating sample history…');
    try {
      const res = await seedDemoData();
      setStatus(`Loaded ${res.workouts} workouts and ${res.sets} sets.`);
    } finally {
      setBusy(false);
    }
  };

  const handleClear = async () => {
    setBusy(true);
    await clearAllData();
    setStatus('All local data cleared.');
    setBusy(false);
  };

  const handleExport = async () => {
    const json = await exportBackup();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pulseiq-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus('Backup downloaded.');
  };

  const handleImport = async (file: File) => {
    try {
      const text = await file.text();
      const res = await importBackup(text);
      setStatus(`Imported ${res.workouts} workouts and ${res.sets} sets.`);
    } catch {
      setStatus('Invalid backup file.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="animate-popover w-full max-w-md rounded-2xl bg-[#121214] border border-[#26262b] shadow-2xl shadow-black/80 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1f1f23]">
          <h2 className="text-sm font-semibold text-[#f5f5f7]">Settings</h2>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-500 hover:text-[#f5f5f7] hover:bg-[#1f1f23] transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-6">
          {/* Units */}
          <div className="flex items-center justify-between gap-4">
            <span className="text-[13px] text-zinc-300">Weight unit</span>
            <SegmentedControl<'kg' | 'lbs'>
              size="sm"
              className="w-28"
              value={settings.unit}
              onChange={(u) => updateSetting('unit', u)}
              options={[
                { value: 'kg', label: 'KG' },
                { value: 'lbs', label: 'LBS' },
              ]}
            />
          </div>

          {/* Goal Weights */}
          <div className="space-y-2.5 pt-4 border-t border-[#1f1f23]">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Strength goals (kg)
            </p>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { key: 'defaultGoalBenchKg' as const, label: 'Bench' },
                { key: 'defaultGoalSquatKg' as const, label: 'Squat' },
                { key: 'defaultGoalDeadliftKg' as const, label: 'Deadlift' },
              ].map((g) => (
                <label key={g.key} className="text-xs text-zinc-500 space-y-1 block">
                  <span>{g.label}</span>
                  <input
                    type="number"
                    value={settings[g.key]}
                    onChange={(e) => updateSetting(g.key, Number(e.target.value) || 100)}
                    className="field w-full px-2.5 py-2 text-[13px] tabular-nums"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* Local Fine-Tuned AI */}
          <div className="space-y-2.5 pt-4 border-t border-[#1f1f23]">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                Fine-tuned AI (Ollama)
              </p>
              <button
                type="button"
                onClick={() => updateAI('enabled', !aiCfg.enabled)}
                className={`w-9 h-5 rounded-full transition relative cursor-pointer ${
                  aiCfg.enabled ? 'bg-[#30d158]' : 'bg-[#26262b]'
                }`}
                aria-label="Toggle local AI"
              >
                <span
                  className={`absolute top-0.5 w-4 h-4 rounded-full bg-[#f5f5f7] transition-all ${
                    aiCfg.enabled ? 'left-4.5' : 'left-0.5'
                  }`}
                />
              </button>
            </div>
            {aiCfg.enabled && (
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={aiCfg.endpoint}
                  onChange={(e) => updateAI('endpoint', e.target.value)}
                  placeholder="http://localhost:11434"
                  className="field px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={aiCfg.model}
                  onChange={(e) => updateAI('model', e.target.value)}
                  placeholder="pulseiq-coach"
                  className="field px-2.5 py-1.5 text-xs"
                />
              </div>
            )}
          </div>

          {/* Data Controls */}
          <div className="space-y-2.5 pt-4 border-t border-[#1f1f23]">
            <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Local data
            </p>
            <button
              disabled={busy}
              onClick={handleSeed}
              className="w-full py-2.5 rounded-[10px] bg-[#f5f5f7] hover:bg-white text-[#0a0a0b] text-[13px] font-semibold transition cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Working…' : 'Load 6-month sample dataset'}
            </button>

            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={handleExport}
                className="py-2 rounded-[10px] bg-[#1a1a1e] hover:bg-[#232328] text-zinc-300 text-xs font-medium transition cursor-pointer"
              >
                Export
              </button>
              <button
                onClick={() => fileRef.current?.click()}
                className="py-2 rounded-[10px] bg-[#1a1a1e] hover:bg-[#232328] text-zinc-300 text-xs font-medium transition cursor-pointer"
              >
                Import
              </button>
              <button
                onClick={handleClear}
                disabled={busy}
                className="py-2 rounded-[10px] bg-[#1a1a1e] hover:bg-[#ff453a]/15 text-[#ff453a] text-xs font-medium transition cursor-pointer"
              >
                Clear
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImport(f);
                }}
              />
            </div>
          </div>

          {status && <p className="text-xs text-center text-zinc-400">{status}</p>}
        </div>
      </div>
    </div>
  );
}
