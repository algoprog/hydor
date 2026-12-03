// The numbers behind the packing list: how many of an item for a number of days, which items the chosen weather and
// activities bring in, the weight of the lot against a luggage limit, and the list as text.

export interface PackItem {
  name: string;
  /** A fixed number, or what is added to the per-day amount (a spare pair). */
  qty: number;
  /** How many per day: 1 is one a day, 0.5 one for two days; 0 for a fixed number. */
  perDay: number;
  /** The most to pack, however many days; null for no limit. */
  max: number | null;
  /** Grams for one; null when not given. */
  grams: number | null;
}

/** How many to pack for a number of days: the per-day amount rounded up, plus the fixed one, to the limit; at least 1 for what is packed at all. */
export function quantityFor(item: Pick<PackItem, 'qty' | 'perDay' | 'max'>, days: number): number {
  const d = Math.max(0, days);
  const n = Math.ceil(item.perDay * d - 1e-9) + item.qty;
  const capped = item.max !== null ? Math.min(item.max, n) : n;
  return Math.max(item.perDay > 0 || item.qty > 0 ? 1 : 0, Math.round(capped));
}

/** "250 g", "1.2 kg", "8 oz", "2 lb" or a number of grams, as grams; null when it is not a weight. */
export function gramsOf(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : null;
  if (typeof v !== 'string') return null;
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(g|gr|grams?|kg|kilos?|kilograms?|oz|ounces?|lbs?|pounds?)?\s*$/i.exec(v);
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  const u = (m[2] ?? 'g').toLowerCase();
  if (/^k/.test(u)) return n * 1000;
  if (/^(oz|ounce)/.test(u)) return n * 28.349523125;
  if (/^(lb|pound)/.test(u)) return n * 453.59237;
  return n;
}

/** A luggage limit "23 kg", "50 lb", 23 (kilograms): in grams and the unit it was written in. */
export function limitOf(v: unknown): { grams: number; unit: 'kg' | 'lb' } | null {
  if (typeof v === 'number') return v > 0 ? { grams: v * 1000, unit: 'kg' } : null;
  if (typeof v !== 'string') return null;
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(kg|kilos?|kilograms?|lbs?|pounds?)?\s*$/i.exec(v);
  if (!m) return null;
  const n = Number(m[1].replace(',', '.'));
  const lb = !!m[2] && /^(lb|pound)/i.test(m[2]);
  return n > 0 ? { grams: lb ? n * 453.59237 : n * 1000, unit: lb ? 'lb' : 'kg' } : null;
}

/** Grams in a luggage unit, to one decimal. */
export const inUnit = (grams: number, unit: 'kg' | 'lb'): number => Math.round((unit === 'lb' ? grams / 453.59237 : grams / 1000) * 10) / 10;

/** Does an item show for the options that are on: it shows when it names no option, or any of its options is on. */
export function shows(forOptions: string[], on: Set<string>): boolean {
  return !forOptions.length || forOptions.some((o) => on.has(o));
}

export interface Line {
  name: string;
  qty: number;
  grams: number | null;
  packed: boolean;
}

/** Totals of the lines that show: how many things, how many packed, and the weight with how many lines have no weight. */
export function totalsOf(lines: Line[]): { count: number; packed: number; grams: number; unweighed: number } {
  let count = 0;
  let packed = 0;
  let grams = 0;
  let unweighed = 0;
  for (const l of lines) {
    count++;
    if (l.packed) packed++;
    if (l.grams === null) unweighed++;
    else grams += l.grams * l.qty;
  }
  return { count, packed, grams, unweighed };
}

/** The list as text to copy: groups with "- [x] 3 × socks (note)" lines. */
export function packingText(title: string, days: number, groups: { name: string; lines: (Line & { note?: string })[] }[], done: (l: Line) => boolean): string {
  const head = [title, days > 0 ? `${days} days` : ''].filter(Boolean).join(' · ');
  const body = groups
    .filter((g) => g.lines.length)
    .map((g) => [g.name, ...g.lines.map((l) => `- [${done(l) ? 'x' : ' '}] ${l.qty > 1 ? `${l.qty} × ` : ''}${l.name}${l.note ? ` (${l.note})` : ''}`)].filter(Boolean).join('\n'));
  return [head, ...body].filter(Boolean).join('\n\n');
}
