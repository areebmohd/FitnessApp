import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  subtitle?: string;
  badge?: string;
  badgeTone?: 'emerald' | 'cyan' | 'amber' | 'rose' | 'zinc';
}

interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  label?: string;
  className?: string;
  align?: 'left' | 'right';
}

const BADGE_CLASSES: Record<NonNullable<SelectOption['badgeTone']>, string> = {
  emerald: 'text-[#30d158] bg-[#30d158]/10',
  cyan: 'text-zinc-200 bg-zinc-800',
  amber: 'text-[#ffd60a] bg-[#ffd60a]/10',
  rose: 'text-[#ff453a] bg-[#ff453a]/10',
  zinc: 'text-zinc-400 bg-zinc-800/70',
};

export function CustomSelect({
  value,
  onChange,
  options,
  placeholder = 'Select',
  label,
  className = '',
  align = 'left',
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const activeOption = options.find((o) => o.value === value);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      {label && (
        <span className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 mb-1.5">
          {label}
        </span>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-[10px] text-sm transition cursor-pointer border ${
          open
            ? 'bg-[#19191d] border-zinc-600 text-[#f5f5f7]'
            : 'bg-[#0d0d0f] border-[#26262b] hover:border-zinc-700 text-[#f5f5f7]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-medium truncate">{activeOption?.label ?? placeholder}</span>
          {activeOption?.badge && (
            <span
              className={`shrink-0 text-[10px] font-medium uppercase tracking-wider px-1.5 py-0.5 rounded ${
                BADGE_CLASSES[activeOption.badgeTone ?? 'zinc']
              }`}
            >
              {activeOption.badge}
            </span>
          )}
        </div>
        <ChevronDown
          className={`w-4 h-4 text-zinc-500 shrink-0 transition-transform duration-150 ${
            open ? 'rotate-180 text-zinc-300' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`animate-popover absolute z-40 mt-1.5 min-w-full w-max max-w-[min(20rem,90vw)] max-h-64 overflow-y-auto rounded-xl bg-[#161619] border border-[#2c2c31] shadow-2xl shadow-black/75 p-1 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {options.map((opt) => {
            const selected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-left transition cursor-pointer ${
                  selected
                    ? 'bg-zinc-800/80 text-[#f5f5f7]'
                    : 'text-zinc-300 hover:bg-zinc-800/45 hover:text-[#f5f5f7]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-medium truncate">{opt.label}</span>
                    {opt.badge && (
                      <span
                        className={`shrink-0 text-[9px] font-medium uppercase tracking-wider px-1.5 py-0.5 rounded ${
                          BADGE_CLASSES[opt.badgeTone ?? 'zinc']
                        }`}
                      >
                        {opt.badge}
                      </span>
                    )}
                  </div>
                  {opt.subtitle && (
                    <p className="text-[11px] text-zinc-500 mt-0.5 truncate">{opt.subtitle}</p>
                  )}
                </div>
                {selected && <Check className="w-3.5 h-3.5 text-[#f5f5f7] shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
