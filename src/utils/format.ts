export function todayISO(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatWeight(kg: number, unit: 'kg' | 'lbs'): string {
  if (unit === 'lbs') {
    return `${Math.round(kg * 2.20462 * 2) / 2} lbs`;
  }
  return `${Math.round(kg * 10) / 10} kg`;
}

export function convertWeightValue(kg: number, unit: 'kg' | 'lbs'): number {
  return unit === 'lbs' ? Math.round(kg * 2.20462 * 2) / 2 : Math.round(kg * 10) / 10;
}

export function toKg(val: number, unit: 'kg' | 'lbs'): number {
  return unit === 'lbs' ? Math.round((val / 2.20462) * 2) / 2 : val;
}

export function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatVolume(vol: number, unit: 'kg' | 'lbs'): string {
  const converted = unit === 'lbs' ? vol * 2.20462 : vol;
  if (converted >= 1000) return `${(converted / 1000).toFixed(1)}k ${unit}`;
  return `${Math.round(converted)} ${unit}`;
}

export function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
