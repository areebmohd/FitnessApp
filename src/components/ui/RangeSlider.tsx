import type { CSSProperties } from 'react';

interface RangeSliderProps {
  label: string;
  valueLabel: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  accent?: 'emerald' | 'cyan' | 'amber' | 'rose';
  onChange: (value: number) => void;
}

const ACCENT_HEX: Record<NonNullable<RangeSliderProps['accent']>, string> = {
  emerald: '#f5f5f7',
  cyan: '#f5f5f7',
  amber: '#ffd60a',
  rose: '#ff453a',
};

export function RangeSlider({
  label,
  valueLabel,
  value,
  min,
  max,
  step = 1,
  accent = 'emerald',
  onChange,
}: RangeSliderProps) {
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));
  const color = ACCENT_HEX[accent];

  const style = {
    background: `linear-gradient(to right, ${color} 0%, ${color} ${pct}%, #27272c ${pct}%, #27272c 100%)`,
  } as CSSProperties;

  return (
    <div className="space-y-2.5">
      <div className="flex items-baseline justify-between">
        <span className="text-[13px] text-zinc-400">{label}</span>
        <span className="text-[13px] font-semibold text-[#f5f5f7] tabular-nums">{valueLabel}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        style={style}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="pulse-slider w-full"
      />
    </div>
  );
}
