// Crowler's vectors as Hydor works with them. Every model has a scale of its own: with Hydor's, two texts that have nothing
// to do with each other score about 0.43 and a question and its answer about 0.5; with Crowler's it is 0.1 and 0.6. All that
// Hydor decides by such numbers (which notes say the same, what is about a question at all) was set on the scale of its
// own model, so Crowler's vectors are put on that scale. Two extra numbers do it, the same in every vector of a kind: a text
// becomes [y·v, c, 0] and a question [x·v, d, rest], both still of length one. A score of the two is then x·y·(v·v) + c·d,
// and of two texts y²·(v·v) + c²: the order of what is found stays as Crowler's model has it, only the numbers move.
// How far, forty-eight questions and their answers tell (samples.ts), embedded once for each model Crowler comes with.
// They also tell how much further a right answer stands out from the others than with Hydor's model (vectors.ts, spread).
import { DIM, vectorSet, type VectorSet } from '../memory/vectors.ts';

/** Part of the name of these vectors: with other samples, or turned in another way, they are a set of their own, and get the next number. */
export const WAY = 1;

/** How many of the model's own numbers are kept: all but the two (a model with fewer has zeros for the rest). */
const KEPT = DIM - 2;

/**
 * How alike Hydor's own model finds the samples: a question and its answer, a question and another's answer, two texts;
 * and how far a question's answer stands out from the others' (`out`, in standard deviations of theirs, on average).
 * Another model of its own means measuring them again (scripts/memory-embeddings/README.md).
 */
export const OWN = { model: 'lightonai/mDenseOn@int4-lm1', right: 0.537, other: 0.2394, texts: 0.518, out: 5.686 };

/** The sixteen levels that keep numbers spread as a normal distribution best (Lloyd and Max), in standard deviations. */
const LEVELS = [0.1284, 0.3881, 0.6568, 0.9423, 1.2562, 1.6181, 2.0691, 2.7326];
const ALL_LEVELS = [...LEVELS.map((l) => -l).reverse(), ...LEVELS];

/** What turns a model's vectors into Hydor's, and where the numbers of its texts lie (for the levels they are kept on). */
export interface Fit {
  x: number;
  y: number;
  c: number;
  d: number;
  rest: number;
  spread: number;
  mean: number[];
  sd: number[];
}

/** The numbers that are kept of a model's vector, of length one. */
function part(v: ArrayLike<number>): Float32Array {
  const out = new Float32Array(KEPT);
  let sum = 0;
  for (let i = 0; i < KEPT && i < v.length; i++) sum += (out[i] = v[i]) * v[i];
  const k = 1 / (Math.sqrt(sum) || 1);
  for (let i = 0; i < KEPT; i++) out[i] *= k;
  return out;
}

const alike = (a: Float32Array, b: Float32Array) => a.reduce((s, x, i) => s + x * b[i], 0);
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
const deviation = (a: number[], m = mean(a)) => Math.sqrt(mean(a.map((x) => (x - m) ** 2)));

/** What the samples say of a model: each question's vector and its answer's, in the same order. */
export function measure(q: Float32Array[], t: Float32Array[]): { right: number; other: number; texts: number; out: number } {
  const own = q.map((v, i) => alike(v, t[i]));
  const others = q.map((v, i) => t.filter((_, j) => j !== i).map((w) => alike(v, w)));
  return {
    right: mean(own),
    other: mean(others.flat()),
    texts: mean(t.flatMap((v, i) => t.slice(i + 1).map((w) => alike(v, w)))),
    out: mean(own.map((s, i) => (s - mean(others[i])) / deviation(others[i]))),
  };
}

/** From the samples as a model embeds them; null for a model that does not tell a right answer from another well enough. */
export function fit(questions: ArrayLike<number>[], texts: ArrayLike<number>[]): Fit | null {
  const q = questions.map(part);
  const t = texts.map(part);
  const { right, other, texts: apart, out } = measure(q, t);
  const y2 = (1 - OWN.texts) / (1 - apart);
  if (!(right - other > 0.1) || !(y2 < 0.99)) return null;
  const y = Math.sqrt(y2);
  const c = Math.sqrt(1 - y2);
  const steep = (OWN.right - OWN.other) / (right - other);
  const x = steep / y;
  const d = (OWN.other - steep * other) / c;
  const at = (i: number) => t.map((v) => v[i] * y);
  const means = Array.from({ length: KEPT }, (_, i) => mean(at(i)));
  return {
    x,
    y,
    c,
    d,
    rest: Math.sqrt(Math.max(0, 1 - x * x - d * d)),
    spread: out / OWN.out,
    mean: means,
    sd: means.map((m, i) => deviation(at(i), m)),
  };
}

/** The set these vectors are, with its levels. */
export function setOf(name: string, f: Fit): VectorSet {
  const n = ALL_LEVELS.length;
  const levels = new Float32Array(DIM * n);
  for (let i = 0; i < KEPT; i++) for (let k = 0; k < n; k++) levels[i * n + k] = f.mean[i] + f.sd[i] * ALL_LEVELS[k];
  levels.fill(f.c, KEPT * n, (KEPT + 1) * n);
  return vectorSet(name, levels, f.spread);
}

/** One of the model's vectors as Hydor has them. */
export function turned(v: ArrayLike<number>, kind: 'query' | 'document', f: Fit): Float32Array {
  const [k, one, two] = kind === 'query' ? [f.x, f.d, f.rest] : [f.y, f.c, 0];
  const own = part(v);
  const out = new Float32Array(DIM);
  for (let i = 0; i < KEPT; i++) out[i] = own[i] * k;
  out[KEPT] = one;
  out[KEPT + 1] = two;
  return out;
}
