// What the episode guide works out (media-episodes.tsx): season and series averages, the best episodes, and where a
// rating lies on the heatmap's colours.

export const mean = (list: (number | null)[]): number | null => {
  const xs = list.filter((x): x is number => x !== null);
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
};

/** The scale ratings are on: the one given, else 5, 10 or 100 by the largest rating. */
export function ratingScale(given: number | null, ratings: (number | null)[]): number {
  if (given !== null && given > 0) return given;
  const max = Math.max(0, ...ratings.filter((x): x is number => x !== null));
  return max <= 5 && max > 0 ? 5 : max <= 10 ? 10 : 100;
}

/**
 * The low and high ends of the heatmap's colours: the series' own lowest and highest rating, at least a fifth of the
 * scale apart (so that episodes all rated alike are not painted as far apart as the best and worst can be).
 */
export function heatRange(ratings: (number | null)[], scale: number): [number, number] {
  const xs = ratings.filter((x): x is number => x !== null);
  if (!xs.length) return [scale * 0.5, scale];
  let lo = Math.min(...xs);
  let hi = Math.max(...xs);
  const span = scale * 0.2;
  if (hi - lo < span) {
    const mid = (hi + lo) / 2;
    hi = Math.min(scale, mid + span / 2);
    lo = hi - span;
  }
  return [lo, hi];
}

/** Where a rating lies between the ends, 0 to 1. */
export const heatAt = (r: number, [lo, hi]: [number, number]) => Math.max(0, Math.min(1, (r - lo) / (hi - lo || 1)));

/**
 * The best rated: the places of the top `n` (3), with those that tie with the last of them, unless that would mark more
 * than twice as many, when only those above the tie are. None when everything is rated alike, or nothing is.
 */
export function bestOf(ratings: (number | null)[], n = 3): Set<number> {
  const rated = ratings.map((r, i) => ({ r, i })).filter((x): x is { r: number; i: number } => x.r !== null);
  if (rated.length < 2 || rated.every((x) => x.r === rated[0].r)) return new Set();
  const sorted = [...rated].sort((a, b) => b.r - a.r);
  // A short list marks fewer, so that "best" still says something.
  const want = Math.min(n, Math.max(1, Math.floor(rated.length / 3)));
  const cut = sorted[want - 1].r;
  let picked = sorted.filter((x) => x.r >= cut);
  if (picked.length > want * 2) {
    const above = sorted.filter((x) => x.r > cut);
    picked = above.length ? above : [];
  }
  return new Set(picked.map((x) => x.i));
}

export type Verdict = 'must' | 'skip' | null;

/** An episode's tag read as must-watch or skippable; null for any other. */
export function verdictOf(tag: string): Verdict {
  const s = tag.trim().toLowerCase().replace(/[-_]+/g, ' ');
  if (/^(must( watch| see| listen)?|essential|key|unmissable|don'?t miss)$/.test(s)) return 'must';
  if (/^(skip|skippable|can skip|skip it|filler|optional|safe to skip)$/.test(s)) return 'skip';
  return null;
}
