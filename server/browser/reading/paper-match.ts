// "You have these": the papers of the Reading list close to one in front of you, by the words their titles share
// (findPapers looks for each), and the one that is the same paper. All on this computer.
import { findSame, samePaper, type Paper } from '../../papers/bib.ts';
import { findPapers, type PaperList, type PaperRow } from '../../papers/list.ts';

/** Words that say nothing of what a paper is about, and words so common in titles that they count for little. */
const STOP = new Set(
  'a an and are as at be been but by can do for from has have how in into is it its need not of on or our over than that the their them then there these this those through to toward towards under up via was we were what when where which who why will with without you your all any between'.split(' '),
);
const COMMON = new Set(
  'analysis approach based data deep efficient evaluation framework large learning method methods model models network networks neural new novel study survey system systems task tasks using use review case'.split(' '),
);

/** The words of a title that tell it apart, each with its weight. */
export function titleWords(title: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const raw of String(title ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    // A plural counts as its word.
    const w = raw.length > 4 && raw.endsWith('s') && !raw.endsWith('ss') ? raw.slice(0, -1) : raw;
    if (w.length < 2 || STOP.has(raw)) continue;
    out.set(w, COMMON.has(w) || COMMON.has(raw) ? 0.35 : 1);
  }
  return out;
}

/** How close two titles are, 0 to 1: the weight of the words they share against the weight of all of both. */
export function closeness(a: string, b: string): number {
  const x = titleWords(a);
  const y = titleWords(b);
  if (!x.size || !y.size) return 0;
  let shared = 0;
  let n = 0;
  let telling = 0;
  for (const [w, k] of x)
    if (y.has(w)) {
      shared += k;
      n++;
      if (k === 1) telling++;
    }
  const total = [...x.values(), ...y.values()].reduce((s, k) => s + k, 0);
  const score = (2 * shared) / total;
  // One word in common, or common words alone, say little unless the titles are hardly more than them.
  return (n >= 2 && telling) || score > 0.8 ? score : 0;
}

/** The closeness a paper needs to be listed, and the most listed. */
export const FLOOR = 0.25;
export const MOST = 5;

export interface PaperMatches {
  /** The same paper, already in the list. */
  same?: PaperRow;
  /** Papers close to it, the closest first (never the same one). */
  close: (PaperRow & { score: number })[];
}

export function paperMatches(list: PaperList, paper: Pick<Paper, 'title' | 'doi' | 'arxiv' | 'year'>): PaperMatches {
  const rows = list.all();
  const held: PaperList = { ...list, all: () => rows };
  const same = findSame(rows, paper);
  const found = new Map<string, PaperRow>();
  const words = [...titleWords(paper.title)].filter(([, k]) => k === 1).map(([w]) => w);
  for (const w of words.slice(0, 24)) for (const row of findPapers(held, { search: w, limit: 5000 })) found.set(row.id, row);
  const close = [...found.values()]
    .filter((r) => r.id !== same?.id && !samePaper(r, paper))
    .map((r) => ({ ...r, score: closeness(paper.title, r.title) }))
    .filter((r) => r.score >= FLOOR)
    .sort((a, b) => b.score - a.score)
    .slice(0, MOST);
  return { ...(same ? { same } : {}), close };
}
