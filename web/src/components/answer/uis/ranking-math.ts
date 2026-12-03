// What the ranked-results UI (data-ranked.tsx) works out itself: the metrics of a ranked list at a cutoff k (precision,
// recall, reciprocal rank, average precision and nDCG), and how each item moved between two rankings. No React here,
// so it is tested as it is (ranking-math-test.ts).

/** A result's grade: 0 and up (3 is the best), or null for one nobody judged (counted as not relevant). */
export type Grade = number | null;

const g0 = (g: Grade) => (g === null || !Number.isFinite(g) ? 0 : Math.max(0, g));

/** Whether a grade counts as relevant (at or above the threshold, 1 unless set). */
export const isRel = (g: Grade, threshold = 1) => g !== null && g >= threshold;

/** Relevant results among the first k. */
export const relevantIn = (grades: Grade[], k: number, threshold = 1) => grades.slice(0, k).filter((g) => isRel(g, threshold)).length;

/** P@k: the share of the first k places that hold a relevant result (a list shorter than k counts its empty places as misses). */
export function precisionAt(grades: Grade[], k: number, threshold = 1): number | null {
  return k > 0 ? relevantIn(grades, k, threshold) / k : null;
}

/** R@k: the share of all the relevant items (`total`, known) found in the first k; null when the total is not known. */
export function recallAt(grades: Grade[], k: number, total: number | null, threshold = 1): number | null {
  return total && total > 0 ? Math.min(1, relevantIn(grades, k, threshold) / total) : null;
}

/** The reciprocal rank of the first relevant result within the first k (1, ½, ⅓…), 0 when there is none. */
export function reciprocalRank(grades: Grade[], k: number, threshold = 1): number {
  const i = grades.slice(0, k).findIndex((g) => isRel(g, threshold));
  return i < 0 ? 0 : 1 / (i + 1);
}

/**
 * Average precision over the first k: the mean of P@i at each rank i of a relevant result, divided by the total of
 * relevant items when it is known (as TREC does), else by the relevant ones found in the first k. null when there is none.
 */
export function averagePrecision(grades: Grade[], k: number, total: number | null, threshold = 1): number | null {
  let hits = 0;
  let sum = 0;
  grades.slice(0, k).forEach((g, i) => {
    if (isRel(g, threshold)) {
      hits++;
      sum += hits / (i + 1);
    }
  });
  const denom = total && total > 0 ? Math.max(total, hits) : hits;
  return denom > 0 ? sum / denom : hits === 0 && total ? 0 : null;
}

/** DCG@k with the gain 2^grade − 1 and the discount log₂(rank + 1). */
export function dcgAt(grades: Grade[], k: number): number {
  return grades.slice(0, k).reduce<number>((a, g, i) => a + (2 ** g0(g) - 1) / Math.log2(i + 2), 0);
}

/** nDCG@k: DCG@k over the best DCG@k those graded items could give (`pool`: every item known, listed or not); null when nothing is relevant. */
export function ndcgAt(grades: Grade[], k: number, pool: Grade[] = grades): number | null {
  const ideal = dcgAt([...pool].map(g0).sort((a, b) => b - a), k);
  return ideal > 0 ? dcgAt(grades, k) / ideal : null;
}

/**
 * How each item of a ranking moved against a baseline ranking (both by item key): places gained (positive) or lost
 * (negative), 0 when it stayed, 'new' when the baseline does not list it.
 */
export function movesAgainst(base: string[], other: string[]): (number | 'new')[] {
  return other.map((key, i) => {
    const at = base.indexOf(key);
    return at < 0 ? 'new' : at - i;
  });
}
