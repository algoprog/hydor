// Two orders of the same kind of item (by their words, by their meaning) as one, by their ranks: reciprocal rank fusion. What
// the search box (search.ts) and the pages read (reads/search.ts) share.
export const RRF_K = 8;
export const RRF_MEANING = 0.8;

/** The rank-fused order of ids: by words (given in order) and by meaning (given in order). */
export function fuse(byWords: string[], byMeaning: string[]): string[] {
  const score = new Map<string, number>();
  byWords.forEach((id, i) => score.set(id, (score.get(id) ?? 0) + 1 / (RRF_K + i)));
  byMeaning.forEach((id, i) => score.set(id, (score.get(id) ?? 0) + RRF_MEANING / (RRF_K + i)));
  const first = new Map([...byWords, ...byMeaning].map((id, i) => [id, i]));
  return [...score.keys()].sort((a, b) => score.get(b)! - score.get(a)! || first.get(a)! - first.get(b)!);
}
