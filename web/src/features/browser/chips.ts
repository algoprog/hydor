// Which chips the address bar shows beside translate and reader view (the ad blocker's shield and the zoom are not
// counted): at most two. A chip says its rank: a mode that is on comes first, then what kind of page this is, then that it
// was seen before; within a rank, the order given. The others are listed in the padlock's popover.

export type ChipRank = 'mode' | 'page' | 'seen';

export const MAX_CHIPS = 2;

const ORDER: Record<ChipRank, number> = { mode: 0, page: 1, seen: 2 };

export function arbitrate<T extends { rank: ChipRank }>(chips: readonly (T | null | undefined | false)[]): { shown: T[]; rest: T[] } {
  const all = chips.filter((c): c is T => !!c);
  const ranked = all.map((c, i) => ({ c, i })).sort((a, b) => ORDER[a.c.rank] - ORDER[b.c.rank] || a.i - b.i).map((x) => x.c);
  return { shown: ranked.slice(0, MAX_CHIPS), rest: ranked.slice(MAX_CHIPS) };
}

/** Whether a page's host is among sites a chip is never offered on (a site covers its subdomains). */
export const neverOn = (host: string, never: readonly string[]) => never.some((s) => host === s || host.endsWith(`.${s}`));
