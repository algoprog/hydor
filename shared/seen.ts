// You've seen this before (docs/plans/browser-features/3-memory-forms.md): the chip on a page that is close to something the
// person already has, and the column that lists it. What the server and the Browser page both know of it.

/** Where a match comes from: memory notes, project documents (with saved pages and papers), wiki articles, your highlights. */
export type SeenSource = 'notes' | 'docs' | 'wiki' | 'highlights';
export const SEEN_SOURCES: readonly SeenSource[] = ['notes', 'docs', 'wiki', 'highlights'];

/** How much the chip shows, as Browser settings puts it: every threshold moves by a step or two. */
export type SeenLevel = 'fewer' | 'default' | 'more';
export const SEEN_LEVELS: readonly SeenLevel[] = ['fewer', 'default', 'more'];

/** The tab's page is close to something of yours: the address bar's chip (server/browser/seen/watch.ts). */
export interface TabSeen {
  /** How many matches the strongest source has, and which source it is. */
  count: number;
  source: SeenSource;
  /** "Notes", a project's name, a wiki's name; for a saved page or a paper, the folder it is kept in. */
  place: string;
  /** A saved page (not a document) is what matched, for "a saved page". */
  saved?: true;
  /** The other sources that match too (the column lists them). */
  also?: SeenSource[];
}

/** One match as the column shows it. */
export interface SeenMatch {
  source: SeenSource;
  /** A note's number, a passage ("kb:12"), a highlight's id. */
  ref: string;
  title: string;
  place: string;
  /** The passage that matched, at most a few hundred characters. */
  passage: string;
  /** A saved page: the address it came from, to open it as a tab. */
  url?: string;
  /** A document's path in its base, to open it. */
  path?: string;
  /** A highlight's page address. */
  page?: string;
  saved?: true;
}

/** What the column gets for a tab. */
export interface SeenResult {
  matches: SeenMatch[];
  /** The page's own site (the column's "Not on this site"). */
  site: string;
}

/** A day's counts, and the total, for Browser settings: "Shown 41 times, opened 9, not useful 3". */
export interface SeenStats {
  shown: number;
  opened: number;
  dismissed: number;
  ignored: number;
  /** The same counts for each source. */
  bySource: Record<SeenSource, { shown: number; opened: number; dismissed: number; ignored: number }>;
  /** The sites with a switch of their own, and whether it is on. */
  sites: { host: string; on: boolean }[];
}
