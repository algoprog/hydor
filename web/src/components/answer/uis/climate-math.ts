// The numbers behind the climate UI: temperature and rain units, a year's summary, and the best months worked out from
// the numbers when the agent names none.

export const cToF = (c: number) => (c * 9) / 5 + 32;
export const mmToIn = (mm: number) => mm / 25.4;

/** Twelve numbers from a list (shorter is padded with nulls, longer cut), each a number or text that is one; null where missing. */
export function twelve(v: unknown): (number | null)[] | null {
  if (!Array.isArray(v) || !v.length) return null;
  const out = Array.from({ length: 12 }, (_, i) => {
    const x = v[i];
    const n = typeof x === 'number' ? x : typeof x === 'string' ? Number(x.replace(',', '.').replace(/[^\d.+-]/g, '')) : NaN;
    return Number.isFinite(n) && (typeof x === 'number' || (typeof x === 'string' && /\d/.test(x))) ? n : null;
  });
  return out.some((x) => x !== null) ? out : null;
}

/** The temperature in the unit shown (the data's own unit is `from`). */
export const temp = (v: number | null, from: 'C' | 'F', to: 'C' | 'F'): number | null => (v === null || from === to ? v : to === 'F' ? cToF(v) : ((v - 32) * 5) / 9);
/** Rainfall in the unit shown (the data's own is `from`). */
export const rainIn = (v: number | null, from: 'mm' | 'in', to: 'mm' | 'in'): number | null => (v === null || from === to ? v : to === 'in' ? mmToIn(v) : v * 25.4);

/** A month from its number, name or abbreviation ("Apr", "April", 4, "04"): 0 to 11, null when it is none. */
export function monthIndex(v: unknown): number | null {
  if (typeof v === 'number') return Number.isInteger(v) && v >= 1 && v <= 12 ? v - 1 : null;
  if (typeof v !== 'string') return null;
  const t = v.trim().toLowerCase();
  if (/^\d{1,2}$/.test(t)) return monthIndex(Number(t));
  const i = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(t.slice(0, 3));
  return i >= 0 ? i : null;
}

/** A run of months written as "May–Sep", "Jun to Aug" or "Apr, May" as a list of month indexes (a run may wrap past December). */
export function monthsOf(v: unknown): number[] {
  if (Array.isArray(v)) return [...new Set(v.map(monthIndex).filter((x): x is number => x !== null))];
  if (typeof v === 'number') return monthIndex(v) !== null ? [v - 1] : [];
  if (typeof v !== 'string') return [];
  const out = new Set<number>();
  for (const part of v.split(/\s*[,;&]\s*|\s+and\s+/i)) {
    const m = /^(.+?)\s*(?:–|—|-|to|through|until)\s*(.+)$/i.exec(part.trim());
    const a = m ? monthIndex(m[1]) : monthIndex(part);
    const b = m ? monthIndex(m[2]) : a;
    if (a === null || b === null) continue;
    for (let i = a, n = 0; n < 12; n++, i = (i + 1) % 12) {
      out.add(i);
      if (i === b) break;
    }
  }
  return [...out];
}

export interface Year {
  hottest: number | null;
  coolest: number | null;
  wettest: number | null;
  driest: number | null;
  rainTotal: number | null;
  sunniest: number | null;
}

const argmax = (a: (number | null)[]) => a.reduce<number | null>((b, x, i) => (x !== null && (b === null || x > a[b]!) ? i : b), null);
const argmin = (a: (number | null)[]) => a.reduce<number | null>((b, x, i) => (x !== null && (b === null || x < a[b]!) ? i : b), null);

/** The year at a glance: the hottest, coolest, wettest, driest and sunniest months and the year's rain. */
export function yearOf(high: (number | null)[] | null, low: (number | null)[] | null, rain: (number | null)[] | null, sun: (number | null)[] | null): Year {
  const mean = high && low ? high.map((h, i) => (h !== null && low[i] !== null ? (h + low[i]!) / 2 : (h ?? low[i]))) : (high ?? low);
  return {
    hottest: mean ? argmax(mean) : null,
    coolest: mean ? argmin(mean) : null,
    wettest: rain ? argmax(rain) : null,
    driest: rain ? argmin(rain) : null,
    rainTotal: rain && rain.some((x) => x !== null) ? rain.reduce<number>((s, x) => s + (x ?? 0), 0) : null,
    sunniest: sun ? argmax(sun) : null,
  };
}

/** How comfortable a month is for a visit, higher is better: warm days around 18 to 28 °C, little rain, some sun. Null without a temperature. */
export function comfort(highC: number | null, lowC: number | null, rainMm: number | null, sun: number | null): number | null {
  if (highC === null) return null;
  const meanDay = lowC !== null ? highC * 0.75 + lowC * 0.25 : highC;
  const warm = -Math.max(0, 22 - meanDay, meanDay - 28) * 2;
  const wet = rainMm !== null ? -Math.min(rainMm, 300) / 15 : 0;
  const bright = sun !== null ? Math.min(sun, 12) / 2 : 0;
  const hot = highC > 35 ? -(highC - 35) * 3 : 0;
  return warm + wet + bright + hot;
}

/** The months to go, from the numbers: the three most comfortable (celsius and millimetres), with why in a few words as keys the view puts into words. */
export function pickMonths(highC: (number | null)[] | null, lowC: (number | null)[] | null, rainMm: (number | null)[] | null, sun: (number | null)[] | null, n = 3): { month: number; why: ('warm' | 'mild' | 'dry' | 'sunny')[] }[] {
  if (!highC) return [];
  const scored = highC
    .map((h, i) => ({ i, s: comfort(h, lowC?.[i] ?? null, rainMm?.[i] ?? null, sun?.[i] ?? null) }))
    .filter((x): x is { i: number; s: number } => x.s !== null)
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .slice(0, n);
  const maxRain = rainMm ? Math.max(...rainMm.map((x) => x ?? 0)) : 0;
  return scored
    .sort((a, b) => a.i - b.i)
    .map(({ i }) => {
      const why: ('warm' | 'mild' | 'dry' | 'sunny')[] = [];
      const h = highC[i]!;
      why.push(h >= 24 ? 'warm' : 'mild');
      if (rainMm && rainMm[i] !== null && maxRain > 0 && rainMm[i]! <= maxRain * 0.35) why.push('dry');
      if (sun && sun[i] !== null && sun[i]! >= 7) why.push('sunny');
      return { month: i, why };
    });
}
