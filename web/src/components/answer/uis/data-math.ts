// What the number UIs in data-*.tsx work out themselves, apart from drawing it: a confusion matrix's scores, an A/B
// test's rates, intervals and p-values, a survey scale's shares, an estimate's range, and where labels go on a scale.
// No React here, so the maths is tested as it is (data-math-test.ts).

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** A sentence with its places ({0}, {1}…) filled, each wherever it stands. */
export const fill = (s: string, ...parts: string[]) => s.replace(/\{(\d)\}/g, (m, i: string) => parts[Number(i)] ?? m);

// ---- a confusion matrix -----------------------------------------------------------------------------------------------

export interface ClassScore {
  /** True positives, the true class's total, and the predicted class's total. */
  tp: number;
  support: number;
  predicted: number;
  /** null where there is nothing to divide by. */
  precision: number | null;
  recall: number | null;
  f1: number | null;
}

export interface Averages {
  precision: number | null;
  recall: number | null;
  f1: number | null;
}

export interface Confusion {
  classes: ClassScore[];
  total: number;
  correct: number;
  accuracy: number | null;
  macro: Averages;
  weighted: Averages;
}

/**
 * Scores of a matrix of counts (a row for each true class, a column for each predicted one), as scikit-learn's report
 * writes them: a class that was never predicted has precision 0 in the averages, and a class that appears neither as
 * truth nor as prediction is left out of them.
 */
export function confusion(m: number[][], n: number): Confusion {
  const cell = (r: number, c: number) => Math.max(0, m[r]?.[c] ?? 0);
  const idx = Array.from({ length: n }, (_, i) => i);
  const classes = idx.map((i): ClassScore => {
    const tp = cell(i, i);
    const support = sum(idx.map((j) => cell(i, j)));
    const predicted = sum(idx.map((j) => cell(j, i)));
    return {
      tp,
      support,
      predicted,
      precision: predicted ? tp / predicted : null,
      recall: support ? tp / support : null,
      f1: support + predicted ? (2 * tp) / (support + predicted) : null,
    };
  });
  const total = sum(classes.map((c) => c.support));
  const correct = sum(classes.map((c) => c.tp));
  const present = classes.filter((c) => c.support + c.predicted > 0);
  const average = (weight: (c: ClassScore) => number): Averages => {
    const w = sum(present.map(weight));
    const of = (k: 'precision' | 'recall' | 'f1') => (w ? sum(present.map((c) => (c[k] ?? 0) * weight(c))) / w : null);
    return { precision: of('precision'), recall: of('recall'), f1: of('f1') };
  };
  return { classes, total, correct, accuracy: total ? correct / total : null, macro: average(() => 1), weighted: average((c) => c.support) };
}

/** The largest count off the diagonal: the confusion made most often. */
export function worstConfusion(m: number[][], n: number): { truth: number; predicted: number; count: number } | null {
  let best: { truth: number; predicted: number; count: number } | null = null;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (r !== c && (m[r]?.[c] ?? 0) > (best?.count ?? 0)) best = { truth: r, predicted: c, count: m[r][c] };
  return best;
}

// ---- an A/B test ------------------------------------------------------------------------------------------------------

/** The share of a standard normal above |z|, both sides (a two-sided p-value). */
export function twoSidedP(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  // erfc by a Chebyshev fit (Numerical Recipes), with a relative error under 1.2e-7 however small it gets.
  const t = 1 / (1 + 0.5 * x);
  const r = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return Math.min(1, r);
}

/** The z a standard normal stays under with probability p (Acklam's approximation, to about 1e-9). */
export function zOf(p: number): number {
  if (!(p > 0)) return -Infinity;
  if (!(p < 1)) return Infinity;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const tail = (q: number) => (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  if (p < 0.02425) return tail(Math.sqrt(-2 * Math.log(p)));
  if (p > 1 - 0.02425) return -tail(Math.sqrt(-2 * Math.log(1 - p)));
  const q = p - 0.5;
  const r = q * q;
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/** The Wilson interval of x of n: where a rate plausibly lies, sensible even near 0 and 1. */
export function wilson(x: number, n: number, z: number): [number, number] {
  if (!(n > 0)) return [0, 0];
  const p = x / n;
  const k = (z * z) / n;
  const mid = (p + k / 2) / (1 + k);
  const half = (z / (1 + k)) * Math.sqrt((p * (1 - p)) / n + k / (4 * n));
  return [x === 0 ? 0 : Math.max(0, mid - half), x === n ? 1 : Math.min(1, mid + half)];
}

/** The two-proportion z-test with the pooled rate: null when neither side has anything to test. */
export function zTest(x0: number, n0: number, x1: number, n1: number): { z: number; p: number } | null {
  if (!(n0 > 0) || !(n1 > 0)) return null;
  const pooled = (x0 + x1) / (n0 + n1);
  const se = Math.sqrt(pooled * (1 - pooled) * (1 / n0 + 1 / n1));
  if (!(se > 0)) return null;
  const z = (x1 / n1 - x0 / n0) / se;
  return { z, p: twoSidedP(z) };
}

/** The score statistic of "variant's rate is θ times the control's" (Koopman), with both rates fitted under it. */
function ratioScore(theta: number, x0: number, n0: number, x1: number, n1: number): number {
  const A = (n0 + n1) * theta;
  const B = theta * (n1 + x0) + x1 + n0;
  const C = x0 + x1;
  const p0 = (B - Math.sqrt(Math.max(0, B * B - 4 * A * C))) / (2 * A);
  const p1 = theta * p0;
  const gap = x1 / n1 - theta * (x0 / n0);
  const v = (Math.max(0, p1 * (1 - p1)) / n1) + (theta * theta * Math.max(0, p0 * (1 - p0))) / n0;
  return v > 0 ? (gap * gap) / v : gap === 0 ? 0 : Infinity;
}

/**
 * The interval of the lift (the variant's rate over the control's, less 1) by Koopman's score method. At no lift its
 * statistic is the pooled z-test's z², so the interval leaves 0 out exactly when the p-value is under 1 − confidence.
 * null when the control converted nobody (a lift over nothing has no size); `hi` is Infinity when it cannot be bounded.
 */
export function liftInterval(x0: number, n0: number, x1: number, n1: number, z: number): [number, number] | null {
  if (!(n0 > 0) || !(n1 > 0) || !(x0 > 0)) return null;
  const est = x1 / n1 / (x0 / n0);
  const inside = (t: number) => ratioScore(t, x0, n0, x1, n1) <= z * z;
  // Bisection on log θ between the estimate (inside) and a value far out (outside).
  const edge = (from: number, to: number) => {
    let a = Math.log(from);
    let b = Math.log(to);
    if (inside(to)) return null;
    for (let i = 0; i < 100; i++) {
      const m = (a + b) / 2;
      if (inside(Math.exp(m))) a = m;
      else b = m;
    }
    return Math.exp((a + b) / 2);
  };
  const lo = x1 === 0 ? 0 : (edge(est, 1e-9) ?? 0);
  const start = x1 === 0 ? 1e-9 : est;
  const hi = edge(start, 1e9) ?? Infinity;
  return [lo - 1, hi - 1];
}

/** About how many visitors each side needs to find a difference like p0 → p1 with `power` at a two-sided `alpha`. */
export function sampleSize(p0: number, p1: number, alpha: number, power = 0.8): number | null {
  const d = Math.abs(p1 - p0);
  if (!(d > 0)) return null;
  const mid = (p0 + p1) / 2;
  const n = (zOf(1 - alpha / 2) * Math.sqrt(2 * mid * (1 - mid)) + zOf(power) * Math.sqrt(p0 * (1 - p0) + p1 * (1 - p1))) ** 2 / (d * d);
  return Math.ceil(n);
}

export interface Arm {
  visitors: number;
  conversions: number;
}

export interface ArmResult {
  rate: number | null;
  interval: [number, number] | null;
  /** Against the control; all null for the control itself. */
  lift: number | null;
  liftInterval: [number, number] | null;
  p: number | null;
  /** 1 clearly better than the control, -1 clearly worse, 0 not clear (or the control). */
  clear: -1 | 0 | 1;
  /** Fewer than about 5 expected conversions (or misses) on a side: the normal approximation is rough. */
  thin: boolean;
}

export interface AbResult {
  arms: ArmResult[];
  control: number;
  /** What a p-value must stay under: 1 − confidence, shared among the comparisons (Bonferroni). */
  alpha: number;
  comparisons: number;
  /** The variant (or the control) that wins; null while no clear difference decides it. */
  winner: number | null;
  /** The variants clearly better than the control, best rate first. */
  better: number[];
  /** The variants clearly worse. */
  worse: number[];
  /** The best variant against the control when nothing is clear: which, and about how many visitors a side would settle it. */
  lead: { i: number; needed: number | null } | null;
}

export function abTest(arms: Arm[], control: number, confidence: number): AbResult {
  const c = arms[control];
  const z = zOf(1 - (1 - confidence) / 2);
  const valid = (a: Arm | undefined): a is Arm => !!a && a.visitors > 0 && a.conversions >= 0 && a.conversions <= a.visitors;
  const comparisons = arms.filter((a, i) => i !== control && valid(a)).length;
  const alpha = (1 - confidence) / Math.max(1, comparisons);
  const out = arms.map((a, i): ArmResult => {
    const empty: ArmResult = { rate: null, interval: null, lift: null, liftInterval: null, p: null, clear: 0, thin: false };
    if (!valid(a)) return empty;
    const rate = a.conversions / a.visitors;
    const base = { ...empty, rate, interval: wilson(a.conversions, a.visitors, z) };
    if (i === control || !valid(c)) return base;
    const r0 = c.conversions / c.visitors;
    const test = zTest(c.conversions, c.visitors, a.conversions, a.visitors);
    const pooled = (a.conversions + c.conversions) / (a.visitors + c.visitors);
    const smallest = Math.min(a.visitors, c.visitors) * Math.min(pooled, 1 - pooled);
    return {
      ...base,
      lift: r0 > 0 ? rate / r0 - 1 : null,
      liftInterval: liftInterval(c.conversions, c.visitors, a.conversions, a.visitors, z),
      p: test ? test.p : null,
      clear: test && test.p < alpha ? (rate > r0 ? 1 : -1) : 0,
      thin: smallest < 5,
    };
  });
  const by = (k: -1 | 1) => out.map((a, i) => ({ a, i })).filter((x) => x.a.clear === k).sort((x, y) => (y.a.rate ?? 0) - (x.a.rate ?? 0)).map((x) => x.i);
  const better = by(1);
  const worse = by(-1);
  let winner: number | null = better[0] ?? null;
  if (winner === null && comparisons > 0 && worse.length === comparisons) winner = control;
  let lead: AbResult['lead'] = null;
  if (winner === null && valid(c)) {
    const r0 = c.conversions / c.visitors;
    const rest = out.map((a, i) => ({ a, i })).filter((x) => x.i !== control && x.a.rate !== null && x.a.clear === 0);
    const top = rest.sort((x, y) => (y.a.rate as number) - (x.a.rate as number))[0];
    if (top) lead = { i: top.i, needed: sampleSize(r0, top.a.rate as number, alpha) };
  }
  return { arms: out, control, alpha, comparisons, winner, better, worse, lead };
}

// ---- a survey's scale ---------------------------------------------------------------------------------------------------

export interface LikertRow {
  n: number;
  /** Each answer's share of n, in the scale's order. */
  shares: number[];
  /** The shares of the answers below the middle, in the middle (odd scales) and above it. */
  disagree: number;
  neutral: number;
  agree: number;
  /** The mean answer, from 1 (the scale's first) to its number of points. */
  mean: number | null;
}

export function likertRow(counts: number[], points: number): LikertRow {
  const c = Array.from({ length: points }, (_, i) => Math.max(0, counts[i] ?? 0));
  const n = sum(c);
  const shares = c.map((x) => (n ? x / n : 0));
  const half = Math.floor(points / 2);
  return {
    n,
    shares,
    disagree: sum(shares.slice(0, half)),
    neutral: points % 2 ? (shares[half] ?? 0) : 0,
    agree: sum(shares.slice(points - half)),
    mean: n ? sum(c.map((x, i) => x * (i + 1))) / n : null,
  };
}

/**
 * Where a row's segments start and end, in the unit of `weights` (its shares, or its counts), around the middle at 0:
 * the lower half to the left, the upper half to the right, an odd scale's middle answer half on each side.
 */
export function diverging(weights: number[]): { from: number; to: number }[] {
  const k = weights.length;
  const half = Math.floor(k / 2);
  const left = sum(weights.slice(0, half)) + (k % 2 ? (weights[half] ?? 0) / 2 : 0);
  let at = -left;
  return weights.map((w) => {
    const from = at;
    at += w;
    return { from, to: at };
  });
}

// ---- an estimate: factors combined step by step -------------------------------------------------------------------------

export type Op = '×' | '÷' | '+' | '−';

export function opOf(v: unknown): Op {
  const s = String(v ?? '').trim().toLowerCase();
  if (/^(÷|\/|per|divide|divided by)$/.test(s)) return '÷';
  if (/^(\+|plus|add)$/.test(s)) return '+';
  if (/^(−|-|–|minus|subtract|less)$/.test(s)) return '−';
  return '×';
}

export interface Factor {
  op: Op;
  low: number;
  value: number;
  high: number;
}

/** A factor's three values in order: a missing likely one is between its bounds, a missing bound is the likely one. */
export function factorValues(low: number | null, value: number | null, high: number | null): { low: number; value: number; high: number } | null {
  let lo = low;
  let hi = high;
  if (lo !== null && hi !== null && lo > hi) [lo, hi] = [hi, lo];
  const v = value ?? (lo !== null && hi !== null ? (lo > 0 ? Math.sqrt(lo * hi) : (lo + hi) / 2) : (lo ?? hi));
  if (v === null) return null;
  return { low: Math.min(lo ?? v, v), value: v, high: Math.max(hi ?? v, v) };
}

const apply = (a: number, op: Op, b: number): number => (op === '×' ? a * b : op === '÷' ? a / b : op === '+' ? a + b : a - b);

/** The result of the factors in order (the first's own sign of joining is not used), each taking the value `pick` gives. */
export function combine(factors: Factor[], pick: (f: Factor, i: number) => number = (f) => f.value): number[] {
  const out: number[] = [];
  factors.forEach((f, i) => out.push(i ? apply(out[i - 1], f.op, pick(f, i)) : pick(f, i)));
  return out;
}

export interface Range {
  low: number;
  likely: number;
  high: number;
}

export interface Estimate {
  /** After each step: the likely running result, and the furthest it can go with every factor at its worst. */
  steps: Range[];
  result: Range | null;
  /**
   * A narrower range for errors that partly cancel: deviations added in quadrature (of logarithms across × and ÷,
   * of amounts across + and −). null when something in it is not positive where logarithms are needed.
   */
  typical: Range | null;
  /** For each factor: how far the likely result moves when it alone goes from its low to its high. */
  swing: number[];
}

export function estimate(factors: Factor[]): Estimate {
  const likely = combine(factors);
  const steps: Range[] = [];
  let typical: Range | null = null;
  for (let i = 0; i < factors.length; i++) {
    const f = factors[i];
    if (!i) {
      steps.push({ low: f.low, likely: f.value, high: f.high });
      typical = { low: f.low, likely: f.value, high: f.high };
      continue;
    }
    const a = steps[i - 1];
    // The ends of the combined range are at the ends of the two (a divisor that can be zero leaves it unbounded).
    const unbounded = f.op === '÷' && f.low <= 0 && f.high >= 0;
    const ends = [a.low, a.high].flatMap((x) => [apply(x, f.op, f.low), apply(x, f.op, f.high)]);
    steps.push({ low: unbounded ? -Infinity : Math.min(...ends), likely: likely[i], high: unbounded ? Infinity : Math.max(...ends) });
    if (!typical) continue;
    const v: number = likely[i];
    const plus = f.op === '+' || f.op === '−';
    // Dividing or taking away turns a factor's high into the result's low.
    const flip = f.op === '÷' || f.op === '−';
    if (plus) {
      const down: number = Math.hypot(typical.likely - typical.low, flip ? f.high - f.value : f.value - f.low);
      const up: number = Math.hypot(typical.high - typical.likely, flip ? f.value - f.low : f.high - f.value);
      typical = { low: v - down, likely: v, high: v + up };
    } else if (typical.low > 0 && typical.likely > 0 && f.low > 0) {
      const fd = Math.log(f.value / f.low);
      const fu = Math.log(f.high / f.value);
      const down: number = Math.hypot(Math.log(typical.likely / typical.low), flip ? fu : fd);
      const up: number = Math.hypot(Math.log(typical.high / typical.likely), flip ? fd : fu);
      typical = { low: v * Math.exp(-down), likely: v, high: v * Math.exp(up) };
    } else typical = null;
  }
  const last = steps[steps.length - 1] ?? null;
  const finite = !!last && [last.low, last.likely, last.high].every(Number.isFinite);
  const swing = factors.map((_, i) => {
    const at = (x: 'low' | 'high') => combine(factors, (f, j) => (j === i ? f[x] : f.value)).at(-1) as number;
    const d = Math.abs(at('high') - at('low'));
    return Number.isFinite(d) ? d : 0;
  });
  return { steps, result: finite ? last : null, typical: finite && typical && Number.isFinite(typical.low) && Number.isFinite(typical.high) ? typical : null, swing };
}

// ---- a logarithmic axis ---------------------------------------------------------------------------------------------------

/** Powers of ten around lo..hi (both above 0), at least one decade apart, and every how many decades to label (`step`). */
export function decades(lo: number, hi: number, most = 8): { from: number; to: number; step: number; ticks: number[] } {
  let from = Math.floor(Math.log10(lo) + 1e-9);
  let to = Math.ceil(Math.log10(hi) - 1e-9);
  if (to <= from) to = from + 1;
  const step = Math.max(1, Math.ceil((to - from) / most));
  from = Math.floor(from / step) * step;
  to = Math.ceil(to / step) * step;
  const ticks: number[] = [];
  for (let e = from; e <= to; e += step) ticks.push(e);
  return { from, to, step, ticks };
}

/**
 * Labels of `heights` that want their middles at `want` (in ascending order), moved as little as can be so that none
 * overlaps the next and none starts above `top`: each one's top.
 */
export function placeLabels(want: number[], heights: number[], gap = 6, top = 0): number[] {
  interface Block {
    first: number;
    n: number;
    height: number;
    /** The sum, over its labels, of the top the block would need for that label to sit where it wants. */
    sum: number;
  }
  const topOf = (b: Block) => Math.max(top, b.sum / b.n);
  const blocks: Block[] = [];
  want.forEach((w, i) => {
    let b: Block = { first: i, n: 1, height: heights[i], sum: w - heights[i] / 2 };
    for (let prev = blocks[blocks.length - 1]; prev && topOf(prev) + prev.height + gap > topOf(b); prev = blocks[blocks.length - 1]) {
      blocks.pop();
      b = { first: prev.first, n: prev.n + b.n, height: prev.height + gap + b.height, sum: prev.sum + b.sum - b.n * (prev.height + gap) };
    }
    blocks.push(b);
  });
  const out: number[] = [];
  for (const b of blocks) {
    let y = topOf(b);
    for (let i = b.first; i < b.first + b.n; i++) {
      out[i] = y;
      y += heights[i] + gap;
    }
  }
  return out;
}

const SI: [number, string][] = [
  [1e-15, 'f'],
  [1e-12, 'p'],
  [1e-9, 'n'],
  [1e-6, 'µ'],
  [1e-3, 'm'],
  [1, ''],
  [1e3, 'k'],
  [1e6, 'M'],
  [1e9, 'G'],
  [1e12, 'T'],
  [1e15, 'P'],
];
/** Units that take the metric prefixes ("1.2 µm", "3 GW"). */
const SI_UNITS = new Set(['m', 'g', 'W', 'J', 'Hz', 'B', 'Pa', 'V', 'A', 'N', 'F', 'L', 'l', 'bit', 'eV', 'Wh']);
const TIMES: [number, string][] = [
  [1e-9, 'ns'],
  [1e-6, 'µs'],
  [1e-3, 'ms'],
  [1, 's'],
  [60, 'min'],
  [3600, 'h'],
  [86_400, 'days'],
  [31_557_600, 'years'],
];

/**
 * A value of a unit that scales (a metric unit, or seconds) as the number and unit to write it with: 1.2e-6 m is 1.2 µm,
 * 90 000 s is 1.04 days. Long metric lengths stay in km (150 million km, not 150 Gm). null for any other unit.
 */
export function scaled(value: number, unit: string): { value: number; unit: string } | null {
  const a = Math.abs(value);
  if (!(a > 0)) return null;
  const pickFrom = (list: [number, string][]) => [...list].reverse().find(([f]) => a >= f * 0.9995) ?? list[0];
  if (unit === 's') {
    const [f, u] = pickFrom(TIMES);
    return { value: value / f, unit: u };
  }
  if (!SI_UNITS.has(unit)) return null;
  if (unit === 'm' && a >= 1000) return { value: value / 1000, unit: 'km' };
  const [f, p] = pickFrom(SI);
  return { value: value / f, unit: `${p}${unit}` };
}

// ---- themes ------------------------------------------------------------------------------------------------------------

export type Sentiment = 'positive' | 'negative' | 'mixed' | 'neutral';

export function sentimentWord(v: unknown): Sentiment | null {
  const s = String(v ?? '').trim().toLowerCase();
  if (/^(positive|pos|good|praise|happy|\+)$/.test(s)) return 'positive';
  if (/^(negative|neg|bad|complaint|unhappy|-|−)$/.test(s)) return 'negative';
  if (/^(mixed|both|split)$/.test(s)) return 'mixed';
  if (/^(neutral|none|request|question)$/.test(s)) return 'neutral';
  return null;
}

/** A theme's sentiment from how its mentions split: two thirds one way makes it that way, else neutral or mixed. */
export function sentimentOfSplit(positive: number, negative: number, neutral: number): Sentiment | null {
  const n = positive + negative + neutral;
  if (!(n > 0)) return null;
  if (positive / n >= 0.65) return 'positive';
  if (negative / n >= 0.65) return 'negative';
  if (neutral / n >= 0.5) return 'neutral';
  return 'mixed';
}
