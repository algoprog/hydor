// The numbers behind the lab-results UI: a value against its reference range (low, in range, high, or past a critical
// limit), where it sits on a bar, how far out it is, and how a marker changed since the earlier results.

export type LabStatus = 'low' | 'normal' | 'high' | 'critical-low' | 'critical-high' | 'unknown';

export interface LabRange {
  /** The lowest value in range; null when the range only has an upper limit ("< 5.0"). */
  low: number | null;
  /** The highest value in range; null when the range only has a lower limit ("> 40"). */
  high: number | null;
  /** Below this the value is critical (null: no band). */
  critLow: number | null;
  /** Above this the value is critical (null: no band). */
  critHigh: number | null;
}

const toNum = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const m = /^\s*[<>≤≥]?\s*([-+−]?\d+(?:[.,]\d+)?)/.exec(v);
  if (!m) return null;
  const n = Number(m[1].replace(',', '.').replace('−', '-'));
  return Number.isFinite(n) ? n : null;
};

/** A range written as words: "4.0–5.6", "4.0 - 5.6", "< 5.0", "≤5", "> 40", "40+". */
export function parseRangeText(v: unknown): { low: number | null; high: number | null } | null {
  if (typeof v !== 'string') return null;
  const t = v.trim().replace(/,/g, '.');
  let m = /^([-+−]?\d+(?:\.\d+)?)\s*(?:–|—|-|−|to|\.\.)\s*([-+−]?\d+(?:\.\d+)?)/i.exec(t);
  if (m) {
    const a = Number(m[1].replace('−', '-'));
    const b = Number(m[2].replace('−', '-'));
    return a <= b ? { low: a, high: b } : { low: b, high: a };
  }
  m = /^(?:<|≤|up to|under|below)\s*=?\s*([-+−]?\d+(?:\.\d+)?)/i.exec(t);
  if (m) return { low: null, high: Number(m[1].replace('−', '-')) };
  m = /^(?:>|≥|over|above|at least)\s*=?\s*([-+−]?\d+(?:\.\d+)?)/i.exec(t) ?? /^(\d+(?:\.\d+)?)\s*\+$/.exec(t);
  if (m) return { low: Number(m[1]), high: null };
  return null;
}

/** The range of a marker from the fields an agent may give: low and high, or a range in words, and critical limits. */
export function rangeOf(m: { low?: unknown; high?: unknown; range?: unknown; criticalLow?: unknown; criticalHigh?: unknown }): LabRange {
  let low = toNum(m.low);
  let high = toNum(m.high);
  if (low === null && high === null) {
    const r = parseRangeText(m.range);
    if (r) ({ low, high } = r);
  }
  if (low !== null && high !== null && low > high) [low, high] = [high, low];
  return { low, high, critLow: toNum(m.criticalLow), critHigh: toNum(m.criticalHigh) };
}

/** A value as a number: "5.4", "5,4", "<0.5" (taken as 0.5), else null. */
export const valueOf = (v: unknown): number | null => toNum(v);

/** Where a value stands against its range; computed from the numbers, never taken from the agent. */
export function labStatus(value: number | null, r: LabRange): LabStatus {
  if (value === null || (r.low === null && r.high === null)) return 'unknown';
  if (r.critLow !== null && value < r.critLow) return 'critical-low';
  if (r.critHigh !== null && value > r.critHigh) return 'critical-high';
  if (r.low !== null && value < r.low) return 'low';
  if (r.high !== null && value > r.high) return 'high';
  return 'normal';
}

export const isOut = (s: LabStatus) => s !== 'normal' && s !== 'unknown';

/** How far out of range, as a share of the range's width (or of its limit when it has one end): 0 inside. */
export function distanceOut(value: number | null, r: LabRange): number {
  if (value === null) return 0;
  const width = r.low !== null && r.high !== null ? r.high - r.low : Math.abs((r.high ?? r.low) ?? 0);
  const unit = width > 0 ? width : 1;
  if (r.low !== null && value < r.low) return (r.low - value) / unit;
  if (r.high !== null && value > r.high) return (value - r.high) / unit;
  return 0;
}

export interface LabScale {
  min: number;
  max: number;
  /** Positions on the bar, 0 to 1 (null when that edge is not there). */
  at: { value: number; low: number | null; high: number | null; critLow: number | null; critHigh: number | null };
}

/** The bar's span: the range with room on both sides, widened to hold the value and the critical limits. */
export function labScale(value: number | null, r: LabRange): LabScale {
  const known = [r.low, r.high].filter((x): x is number => x !== null);
  const anchor = known.length ? known : [value ?? 0];
  const lo = Math.min(...anchor);
  const hi = Math.max(...anchor);
  const width = hi - lo > 0 ? hi - lo : Math.abs(hi) || 1;
  let min = r.low !== null ? lo - width * 0.6 : Math.min(0, lo);
  let max = r.high !== null ? hi + width * 0.6 : hi + width * 0.8;
  if (r.low === null && r.high !== null) min = Math.min(0, hi - width * 1.6);
  const extra = [value, r.critLow, r.critHigh].filter((x): x is number => x !== null);
  for (const x of extra) {
    min = Math.min(min, x - width * 0.05);
    max = Math.max(max, x + width * 0.05);
  }
  // A value that cannot go below zero keeps the bar from doing so either.
  if (lo >= 0 && (value === null || value >= 0) && (r.critLow === null || r.critLow >= 0)) min = Math.max(0, min);
  if (max === min) max = min + 1;
  const pos = (x: number | null) => (x === null ? null : Math.max(0, Math.min(1, (x - min) / (max - min))));
  return { min, max, at: { value: pos(value) ?? 0, low: pos(r.low), high: pos(r.high), critLow: pos(r.critLow), critHigh: pos(r.critHigh) } };
}

export interface LabPoint {
  label: string;
  value: number;
}

/** Earlier results: { date, value } objects, or plain numbers (oldest first), as a list of points. */
export function pointsOf(v: unknown): LabPoint[] {
  if (!Array.isArray(v)) return [];
  const out: LabPoint[] = [];
  v.forEach((x, i) => {
    if (x && typeof x === 'object' && !Array.isArray(x)) {
      const o = x as Record<string, unknown>;
      const n = toNum(o.value ?? o.result);
      if (n !== null) out.push({ label: String(o.date ?? o.label ?? i + 1), value: n });
    } else {
      const n = toNum(x);
      if (n !== null) out.push({ label: String(i + 1), value: n });
    }
  });
  return out;
}

/** How the latest value moved from the one before: 'up', 'down' or 'flat' (within 1% of it), null with nothing before. */
export function trendOf(points: LabPoint[], now: number | null): 'up' | 'down' | 'flat' | null {
  if (now === null || !points.length) return null;
  const before = points[points.length - 1].value;
  const eps = Math.abs(before) * 0.01;
  if (now > before + eps) return 'up';
  if (now < before - eps) return 'down';
  return 'flat';
}

/** Out-of-range markers first, the furthest out first, the rest as they came (a stable sort). */
export function outFirst<T>(items: T[], statusOf: (x: T) => LabStatus, distOf: (x: T) => number): T[] {
  return items
    .map((x, i) => ({ x, i, out: isOut(statusOf(x)), d: distOf(x) }))
    .sort((a, b) => Number(b.out) - Number(a.out) || (a.out && b.out ? b.d - a.d : 0) || a.i - b.i)
    .map((e) => e.x);
}
