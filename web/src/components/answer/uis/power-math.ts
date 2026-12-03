// What the sample-size UI (data-sample-size.tsx) works out itself: how many people a test of two proportions or two
// means needs, how many a survey needs for a margin of error, how long that takes and how the number moves with the effect.
// The standard normal-approximation formulas, as R's power.prop.test and textbooks have them. No React here, so it is
// tested as it is (power-math-test.ts).
import { zOf } from './data-math';

/** A count rounded up, ignoring the dust a division leaves (388.0000000001 is 388). */
export const up = (x: number) => Math.ceil(x - 1e-9);

/** The z of a significance level: α for a one-sided test, α/2 for a two-sided one. */
export const zAlpha = (alpha: number, sides: 1 | 2) => zOf(1 - alpha / sides);
/** The z of a power (0.8 gives 0.8416). */
export const zPower = (power: number) => zOf(power);

export interface Needed {
  /** People in the first (control) group and in the second; their total. */
  n1: number;
  n2: number;
  total: number;
}

export interface Test {
  alpha: number;
  power: number;
  sides: 1 | 2;
  /** The second group's size over the first's (1 for equal groups). */
  ratio: number;
}

const sizes = (n1: number, ratio: number): Needed => {
  const a = up(n1);
  const b = up(n1 * ratio);
  return { n1: a, n2: b, total: a + b };
};

const valid = (t: Test) => t.alpha > 0 && t.alpha < 1 && t.power > 0 && t.power < 1 && t.ratio > 0 && Number.isFinite(t.ratio);

/**
 * The size of each group to tell a rate p1 from a rate p2 (a two-proportion z-test, the pooled variance under no effect
 * and the separate ones under the effect): n1 = (zα·√((1+1/k)·p̄q̄) + zβ·√(p1q1 + p2q2/k))² / (p1−p2)², p̄ = (p1+k·p2)/(1+k),
 * k = the second group's size over the first's. null for rates outside 0..1 or no difference.
 */
export function nProportions(p1: number, p2: number, t: Test): Needed | null {
  if (!valid(t) || !(p1 > 0 && p1 < 1 && p2 > 0 && p2 < 1) || p1 === p2) return null;
  const k = t.ratio;
  const pbar = (p1 + k * p2) / (1 + k);
  const a = zAlpha(t.alpha, t.sides) * Math.sqrt((1 + 1 / k) * pbar * (1 - pbar));
  const b = zPower(t.power) * Math.sqrt(p1 * (1 - p1) + (p2 * (1 - p2)) / k);
  return sizes((a + b) ** 2 / (p1 - p2) ** 2, k);
}

/** The second rate from a baseline and a minimum detectable effect, absolute (points of the rate) or relative (a share of the baseline). */
export function rateAfter(p1: number, effect: number, kind: 'absolute' | 'relative'): number {
  return kind === 'relative' ? p1 * (1 + effect) : p1 + effect;
}

/**
 * The size of each group to find a difference `delta` between two means whose standard deviation is `sd` (a z-test, the
 * normal approximation: a t-test needs a person or two more at small sizes): n1 = (1 + 1/k)·σ²·(zα + zβ)² / δ².
 */
export function nMeans(sd: number, delta: number, t: Test): Needed | null {
  if (!valid(t) || !(sd > 0) || !(Math.abs(delta) > 0)) return null;
  const z = zAlpha(t.alpha, t.sides) + zPower(t.power);
  return sizes(((1 + 1 / t.ratio) * sd * sd * z * z) / (delta * delta), t.ratio);
}

export interface Survey {
  /** The size without correcting for a small population, and with it (rounded up). */
  infinite: number;
  n: number;
}

/**
 * Respondents a survey needs for a margin of error (a fraction: 0.05 for ±5 points) at a confidence level (0.95), for a
 * share p expected (0.5 is the safest): n₀ = z²·p(1−p)/e², then n = n₀ / (1 + (n₀−1)/N) for a population of N.
 */
export function nSurvey(confidence: number, margin: number, p: number, population?: number | null): Survey | null {
  if (!(confidence > 0.5 && confidence < 1) || !(margin > 0 && margin < 1) || !(p > 0 && p < 1)) return null;
  const z = zOf(1 - (1 - confidence) / 2);
  const n0 = (z * z * p * (1 - p)) / (margin * margin);
  const n = population && population > 1 ? n0 / (1 + (n0 - 1) / population) : n0;
  return { infinite: up(n0), n: Math.min(up(n), population && population > 1 ? Math.ceil(population) : Infinity) };
}

/** The margin of error (a fraction) of n responses, with the finite-population correction when the population is known. */
export function marginOf(confidence: number, n: number, p: number, population?: number | null): number | null {
  if (!(confidence > 0.5 && confidence < 1) || !(n > 0) || !(p > 0 && p < 1)) return null;
  const z = zOf(1 - (1 - confidence) / 2);
  const fpc = population && population > 1 ? Math.sqrt(Math.max(0, (population - n) / (population - 1))) : 1;
  return z * Math.sqrt((p * (1 - p)) / n) * fpc;
}

/** Whole days a total of people takes to arrive at `perDay` a day. */
export const daysFor = (total: number, perDay: number | null): number | null => (perDay && perDay > 0 ? Math.ceil(total / perDay - 1e-9) : null);

/** Weeks and days in words' parts: 17 days is 2 weeks and 3 days. */
export function weeksAndDays(days: number): { weeks: number; days: number } {
  return { weeks: Math.floor(days / 7), days: days % 7 };
}

/** `count` values from lo to hi, each step the same ratio apart (for a chart of n against an effect). */
export function geometric(lo: number, hi: number, count: number): number[] {
  if (!(lo > 0 && hi > lo) || count < 2) return [lo];
  return Array.from({ length: count }, (_, i) => lo * (hi / lo) ** (i / (count - 1)));
}
