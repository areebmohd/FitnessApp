import type { MuscleGroup } from '../types/fitness';
import type { MuscleRecoveryItem } from '../utils/stats';

interface MuscleHeatmapProps {
  recovery: MuscleRecoveryItem[];
  selectedMuscle: MuscleGroup | null;
  onSelectMuscle: (muscle: MuscleGroup) => void;
}

function getRecoveryColor(pct: number): string {
  if (pct >= 80) return '#30d158';
  if (pct >= 60) return '#8ee09a';
  if (pct >= 45) return '#ffd60a';
  return '#ff453a';
}

export function MuscleHeatmap({ recovery, selectedMuscle, onSelectMuscle }: MuscleHeatmapProps) {
  const byMuscle = Object.fromEntries(recovery.map((r) => [r.muscle, r])) as Record<
    MuscleGroup,
    MuscleRecoveryItem
  >;

  const fill = (m: MuscleGroup) => getRecoveryColor(byMuscle[m]?.recoveryPct ?? 100);
  const opacity = (m: MuscleGroup) =>
    selectedMuscle && selectedMuscle !== m ? 0.35 : 0.88;
  const stroke = (m: MuscleGroup) =>
    selectedMuscle === m ? '#ffffff' : 'rgba(9,9,11,0.75)';
  const strokeWidth = (m: MuscleGroup) => (selectedMuscle === m ? 2.5 : 1.2);

  const partProps = (m: MuscleGroup) => ({
    fill: fill(m),
    fillOpacity: opacity(m),
    stroke: stroke(m),
    strokeWidth: strokeWidth(m),
    className: 'cursor-pointer transition-all duration-200 hover:brightness-110',
    onClick: () => onSelectMuscle(m),
  });

  return (
    <div className="grid grid-cols-2 gap-4 sm:gap-8 items-center justify-items-center py-2">
      {/* FRONT VIEW */}
      <div className="flex flex-col items-center">
        <span className="text-xs font-medium tracking-wider uppercase text-zinc-400 mb-2">Front</span>
        <svg viewBox="0 0 180 340" className="w-36 sm:w-44 h-auto select-none">
          {/* Head & Neck silhouette */}
          <circle cx="90" cy="30" r="18" fill="#27272a" stroke="#3f3f46" strokeWidth="1.5" />
          <rect x="82" y="48" width="16" height="12" rx="4" fill="#27272a" />

          {/* Shoulders */}
          <ellipse cx="52" cy="76" rx="14" ry="16" {...partProps('shoulders')} />
          <ellipse cx="128" cy="76" rx="14" ry="16" {...partProps('shoulders')} />

          {/* Chest */}
          <path d="M62 64 Q90 58 118 64 L116 98 Q90 106 64 98 Z" {...partProps('chest')} />

          {/* Biceps */}
          <rect x="35" y="92" width="16" height="44" rx="8" {...partProps('biceps')} />
          <rect x="129" y="92" width="16" height="44" rx="8" {...partProps('biceps')} />

          {/* Forearms (neutral) */}
          <rect x="31" y="139" width="14" height="42" rx="7" fill="#27272a" />
          <rect x="135" y="139" width="14" height="42" rx="7" fill="#27272a" />

          {/* Core / Abs */}
          <rect x="68" y="104" width="44" height="58" rx="10" {...partProps('core')} />
          <line x1="90" y1="106" x2="90" y2="160" stroke="#09090b" strokeOpacity="0.4" strokeWidth="1.5" />
          <line x1="70" y1="124" x2="110" y2="124" stroke="#09090b" strokeOpacity="0.4" strokeWidth="1.2" />
          <line x1="70" y1="142" x2="110" y2="142" stroke="#09090b" strokeOpacity="0.4" strokeWidth="1.2" />

          {/* Pelvis neutral */}
          <path d="M65 164 L115 164 L120 184 L90 194 L60 184 Z" fill="#27272a" />

          {/* Quads */}
          <path d="M60 186 L87 194 L83 256 L62 256 Z" {...partProps('quads')} />
          <path d="M120 186 L93 194 L97 256 L118 256 Z" {...partProps('quads')} />

          {/* Calves front subtle */}
          <rect x="63" y="264" width="18" height="54" rx="8" {...partProps('calves')} />
          <rect x="99" y="264" width="18" height="54" rx="8" {...partProps('calves')} />
        </svg>
      </div>

      {/* BACK VIEW */}
      <div className="flex flex-col items-center">
        <span className="text-xs font-medium tracking-wider uppercase text-zinc-400 mb-2">Back</span>
        <svg viewBox="0 0 180 340" className="w-36 sm:w-44 h-auto select-none">
          {/* Head & Neck silhouette */}
          <circle cx="90" cy="30" r="18" fill="#27272a" stroke="#3f3f46" strokeWidth="1.5" />
          <rect x="82" y="48" width="16" height="12" rx="4" fill="#27272a" />

          {/* Rear Shoulders */}
          <ellipse cx="52" cy="76" rx="14" ry="16" {...partProps('shoulders')} />
          <ellipse cx="128" cy="76" rx="14" ry="16" {...partProps('shoulders')} />

          {/* Back (Lats / Upper Back) */}
          <path d="M62 62 Q90 56 118 62 L112 146 Q90 156 68 146 Z" {...partProps('back')} />
          <line x1="90" y1="62" x2="90" y2="148" stroke="#09090b" strokeOpacity="0.4" strokeWidth="1.5" />

          {/* Triceps */}
          <rect x="35" y="92" width="16" height="44" rx="8" {...partProps('triceps')} />
          <rect x="129" y="92" width="16" height="44" rx="8" {...partProps('triceps')} />

          {/* Forearms neutral */}
          <rect x="31" y="139" width="14" height="42" rx="7" fill="#27272a" />
          <rect x="135" y="139" width="14" height="42" rx="7" fill="#27272a" />

          {/* Glutes */}
          <path d="M62 152 Q90 148 118 152 L120 192 Q90 202 60 192 Z" {...partProps('glutes')} />
          <line x1="90" y1="152" x2="90" y2="195" stroke="#09090b" strokeOpacity="0.45" strokeWidth="1.5" />

          {/* Hamstrings */}
          <path d="M61 195 L87 199 L83 256 L63 256 Z" {...partProps('hamstrings')} />
          <path d="M119 195 L93 199 L97 256 L117 256 Z" {...partProps('hamstrings')} />

          {/* Calves */}
          <rect x="63" y="264" width="18" height="54" rx="8" {...partProps('calves')} />
          <rect x="99" y="264" width="18" height="54" rx="8" {...partProps('calves')} />
        </svg>
      </div>
    </div>
  );
}
