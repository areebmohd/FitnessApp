import { useState } from 'react';
import { MuscleHeatmap } from '../components/MuscleHeatmap';
import type { MuscleGroup } from '../types/fitness';
import type { MuscleRecoveryItem } from '../utils/stats';

interface RecoveryViewProps {
  recovery: MuscleRecoveryItem[];
}

export function RecoveryView({ recovery }: RecoveryViewProps) {
  const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroup | null>(null);
  const selectedItem = recovery.find((r) => r.muscle === selectedMuscle) ?? recovery[0];
  const sorted = [...recovery].sort((a, b) => a.recoveryPct - b.recoveryPct);

  return (
    <div className="space-y-8">
      <header>
        <p className="text-xs text-zinc-500 font-medium mb-1">Readiness</p>
        <h1 className="text-2xl font-semibold tracking-[-0.03em] text-[#f5f5f7]">Recovery</h1>
      </header>

      <div className="grid lg:grid-cols-2 gap-5">
        {/* SVG Map */}
        <section className="card p-5 sm:p-6 space-y-4">
          <MuscleHeatmap
            recovery={recovery}
            selectedMuscle={selectedMuscle}
            onSelectMuscle={setSelectedMuscle}
          />
          <div className="flex items-center justify-center gap-5 text-[11px] text-zinc-500 pt-2 border-t border-[#1f1f23]">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#30d158]" /> Fresh
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#ffd60a]" /> Recovering
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#ff453a]" /> Fatigued
            </span>
          </div>
        </section>

        {/* Detail & Ranked List */}
        <div className="space-y-5">
          {selectedItem && (
            <section className="card p-5 space-y-4">
              <div className="flex items-baseline justify-between">
                <h2 className="text-base font-semibold text-[#f5f5f7]">{selectedItem.label}</h2>
                <span className="text-xs text-zinc-400 capitalize">{selectedItem.status}</span>
              </div>
              <div className="grid grid-cols-3 border-t border-[#1f1f23] divide-x divide-[#1f1f23] pt-3">
                <div>
                  <span className="text-[11px] text-zinc-500">Recovery</span>
                  <p className="text-lg font-semibold tabular-nums mt-0.5">
                    {selectedItem.recoveryPct}%
                  </p>
                </div>
                <div className="pl-4">
                  <span className="text-[11px] text-zinc-500">Last hit</span>
                  <p className="text-lg font-semibold tabular-nums mt-0.5">
                    {selectedItem.hoursSinceTrained !== null
                      ? selectedItem.hoursSinceTrained >= 24
                        ? `${Math.round(selectedItem.hoursSinceTrained / 24)}d`
                        : `${selectedItem.hoursSinceTrained}h`
                      : '—'}
                  </p>
                </div>
                <div className="pl-4">
                  <span className="text-[11px] text-zinc-500">7d sets</span>
                  <p className="text-lg font-semibold tabular-nums mt-0.5">
                    {selectedItem.last7dSets}
                  </p>
                </div>
              </div>
            </section>
          )}

          <section className="card px-5 py-3 divide-y divide-[#1f1f23]">
            {sorted.map((item) => (
              <button
                key={item.muscle}
                onClick={() => setSelectedMuscle(item.muscle)}
                className="w-full py-2.5 flex items-center gap-4 text-left group cursor-pointer"
              >
                <span
                  className={`text-[13px] w-24 shrink-0 transition ${
                    selectedMuscle === item.muscle
                      ? 'text-[#f5f5f7] font-semibold'
                      : 'text-zinc-400 group-hover:text-zinc-200'
                  }`}
                >
                  {item.label}
                </span>
                <div className="flex-1 h-1.5 rounded-full bg-[#222226] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${item.recoveryPct}%`,
                      backgroundColor:
                        item.recoveryPct >= 80
                          ? '#30d158'
                          : item.recoveryPct >= 50
                            ? '#ffd60a'
                            : '#ff453a',
                    }}
                  />
                </div>
                <span className="text-xs tabular-nums text-zinc-400 w-9 text-right">
                  {item.recoveryPct}%
                </span>
              </button>
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}
