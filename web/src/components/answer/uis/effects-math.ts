// What the effects UI (data-effects.tsx) works out itself: each row's interval (from a standard error when none is given),
// the change and % change of a before/after pair, the verdict of its interval against the no-effect line, an
// inverse-variance pooled estimate for a meta-analysis, and the axis. No React here, so it is tested as it is
// (effects-math-test.ts).
import { zOf } from './data-math';

export type Better = 'higher' | 'lower' | 'neither';
export type Verdict = 'better' | 'worse' | 'noise' | 'up' | 'down' | 'untested';

/** What a row says, as the agent wrote it (numbers already read). */
export interface RowIn {
  estimate: number | null;
  low: number | null;
  high: number | null;
  se: number | null;
  before: number | null;
  after: number | null;
}

export interface RowOut {
  estimate: number | null;
  low: number | null;
  high: number | null;
  /** The standard error on the axis' scale (log of the ratio on a log axis), when it is known or can be told. */
  se: number | null;
  /** after − before, and that as a share of before. */
  change: number | null;
  percent: number | null;
}

/** The z for a confidence level given as 95, 0.95 or 99.9; 1.96 for none or nonsense. */
export function zForLevel(level: number | null | undefined): number {
  let l = level ?? 95;
  if (l > 1) l /= 100;
  if (!(l > 0.5 && l < 1)) l = 0.95;
  return zOf(1 - (1 - l) / 2);
}

/**
 * One row worked out. A before/after pair gives the estimate (after − before) when none is written, and the % change.
 * An interval comes from `low`/`high`, else from the standard error: estimate ± z·se, and on a log axis (ratios) the
 * standard error is that of the log of the ratio, so the interval is exp(ln(estimate) ± z·se).
 */
export function workRow(r: RowIn, z: number, log: boolean): RowOut {
  const change = r.before !== null && r.after !== null ? r.after - r.before : null;
  const percent = r.before !== null && r.after !== null && r.before !== 0 ? ((r.after - r.before) / Math.abs(r.before)) * 100 : null;
  let estimate = r.estimate ?? change;
  // A ratio from a before/after pair on a log axis is after / before.
  if (log && r.estimate === null && r.before !== null && r.after !== null && r.before > 0 && r.after > 0) estimate = r.after / r.before;
  let { low, high } = r;
  let se = r.se;
  if (estimate !== null && se !== null && se >= 0 && low === null && high === null) {
    if (log) {
      if (estimate > 0) {
        low = Math.exp(Math.log(estimate) - z * se);
        high = Math.exp(Math.log(estimate) + z * se);
      }
    } else {
      low = estimate - z * se;
      high = estimate + z * se;
    }
  }
  if (low !== null && high !== null && low > high) [low, high] = [high, low];
  if (se === null && low !== null && high !== null) se = log ? (low > 0 && high > 0 ? (Math.log(high) - Math.log(low)) / (2 * z) : null) : (high - low) / (2 * z);
  if (estimate === null && low !== null && high !== null) estimate = log && low > 0 && high > 0 ? Math.sqrt(low * high) : (low + high) / 2;
  return { estimate, low, high, se, change, percent };
}

/** Whether an interval sits clear of the no-effect value, and on which side; null when there is no interval to say. */
export function side(low: number | null, high: number | null, zero: number): 'above' | 'below' | 'across' | null {
  if (low === null || high === null) return null;
  if (low > zero) return 'above';
  if (high < zero) return 'below';
  return 'across';
}

/** The verdict of a row: better, worse, or within noise when its interval crosses the line (or just up/down when neither direction is better). */
export function verdictOf(low: number | null, high: number | null, zero: number, better: Better): Verdict {
  const s = side(low, high, zero);
  if (s === null) return 'untested';
  if (s === 'across') return 'noise';
  if (better === 'neither') return s === 'above' ? 'up' : 'down';
  return (s === 'above') === (better === 'higher') ? 'better' : 'worse';
}

/** How many rows got each verdict. */
export function tally(vs: Verdict[]): Record<Verdict, number> {
  const t: Record<Verdict, number> = { better: 0, worse: 0, noise: 0, up: 0, down: 0, untested: 0 };
  for (const v of vs) t[v]++;
  return t;
}

/**
 * The fixed-effect pooled estimate of studies with a standard error each: weights 1/se², the pooled value their weighted
 * mean (on the log scale for ratios), its interval ± z·√(1/Σw). Each study's share of the weight comes with it (0..1).
 */
export function pool(studies: { estimate: number; se: number }[], z: number, log: boolean): { estimate: number; low: number; high: number; se: number; shares: number[] } | null {
  const ok = studies.filter((s) => Number.isFinite(s.estimate) && s.se > 0 && (!log || s.estimate > 0));
  if (ok.length < 2) return null;
  const w = studies.map((s) => (Number.isFinite(s.estimate) && s.se > 0 && (!log || s.estimate > 0) ? 1 / (s.se * s.se) : 0));
  const total = w.reduce((a, b) => a + b, 0);
  const val = (s: { estimate: number }) => (log ? Math.log(s.estimate) : s.estimate);
  const mean = studies.reduce((a, s, i) => a + (w[i] ? w[i] * val(s) : 0), 0) / total;
  const se = Math.sqrt(1 / total);
  const back = (x: number) => (log ? Math.exp(x) : x);
  return { estimate: back(mean), low: back(mean - z * se), high: back(mean + z * se), se, shares: w.map((x) => x / total) };
}

/** Round values for a log axis: 1, 2, 5 in each decade (0.25, 0.5, 1, 2, 4 when the span is short). */
export function logTicks(lo: number, hi: number): number[] {
  if (!(lo > 0) || !(hi > lo)) return [1];
  const span = Math.log10(hi / lo);
  const base = span < 1.2 ? [1, 2, 4, 8] : span < 2.2 ? [1, 2, 5] : span < 3.5 ? [1, 3] : [1];
  const out: number[] = [];
  for (let e = Math.floor(Math.log10(lo)) - 1; e <= Math.ceil(Math.log10(hi)) + 1; e++) {
    for (const m of base) {
      const v = Number((m * 10 ** e).toPrecision(12));
      if (v >= lo * 0.999 && v <= hi * 1.001) out.push(v);
    }
  }
  // A short span in the fractions of 1: 0.25, 0.5 are wanted too.
  if (span < 1.2) for (const v of [0.125, 0.25, 0.5, 0.75, 1.5]) if (v >= lo && v <= hi && !out.includes(v)) out.push(v);
  return out.sort((a, b) => a - b);
}

/**
 * The axis: its domain (the intervals and the no-effect value, a little padded) and a function from a value to 0..1.
 * A log axis works in logarithms.
 */
export function axisOf(values: number[], zero: number, log: boolean): { lo: number; hi: number; at: (v: number) => number } {
  let vs = values.filter((v) => Number.isFinite(v) && (!log || v > 0));
  vs.push(zero);
  const f = (v: number) => (log ? Math.log(v) : v);
  let a = Math.min(...vs.map(f));
  let b = Math.max(...vs.map(f));
  if (b - a < 1e-12) {
    a -= 1;
    b += 1;
  }
  const pad = (b - a) * 0.08;
  a -= pad;
  b += pad;
  const back = (x: number) => (log ? Math.exp(x) : x);
  return { lo: back(a), hi: back(b), at: (v) => (f(v) - a) / (b - a) };
}
