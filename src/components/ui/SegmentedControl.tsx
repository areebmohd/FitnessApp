import type { LucideIcon } from 'lucide-react';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  size?: 'sm' | 'md';
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  className = '',
}: SegmentedControlProps<T>) {
  return (
    <div
      className={`flex p-1 rounded-[11px] bg-[#141417] border border-[#222226] ${className}`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        const Icon = opt.icon;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-[8px] font-medium transition-all duration-150 cursor-pointer select-none ${
              size === 'sm' ? 'py-1.5 px-2.5 text-xs' : 'py-2 px-3 text-[13px]'
            } ${
              active
                ? 'bg-[#252529] text-[#f5f5f7] shadow-sm shadow-black/40'
                : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            {Icon && <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#f5f5f7]' : 'text-zinc-500'}`} />}
            <span className="truncate">{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
