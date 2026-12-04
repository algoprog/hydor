// Site tweaks in your own browsing: what a tweak is when it reaches the desktop app (compiled and checked), and what the tabs report back
// about it (numbers only). The machinery is shared: whatever makes a tweak (Change this site…, the picker, a search engine's layout) puts
// its tweaks in the one index (server/browser/tweaks-index.ts) and reads the counts to tell when one has stopped matching.

/**
 * One rule of a tweak, as the desktop app takes it. Nothing else exists: a tweak cannot read the page, call out or send anything.
 * `css` is a style sheet the server has checked (no @import, no function that fetches, at most 20 KB); `hide` is selectors that are hidden, and
 * the tab counts what each rule matched; `redirect` sends an address to another on the same site (patterns with named parts, `:id`).
 */
export type TweakRule = { kind: 'css'; css: string } | { kind: 'hide'; selectors: string[] } | { kind: 'redirect'; from: string; to: string };

/**
 * One rule as a tweak keeps it: what Change this site… wrote or the picker made, with the part it changes in a few words (`what`).
 * `redirect` and `click` are in the schema for later: the compiler refuses them for words and picker tweaks.
 */
export type StoredRule =
  | { kind: 'css'; css: string; what?: string }
  | { kind: 'hide'; selectors: string[]; what?: string }
  | { kind: 'redirect'; from: string; to: string; what?: string }
  | { kind: 'click'; selector: string; text?: string; times?: number; what?: string };

/** Who made a tweak of the person's own: words typed into Change this site…, or a part picked on the page. */
export type OwnTweakSource = 'words' | 'picker';

/** A tweak of the person's own, as the app's database keeps it. */
export interface Tweak {
  id: string;
  name: string;
  source: OwnTweakSource;
  /** Address patterns as extensions write them (`https://www.youtube.com/*`). */
  matches: string[];
  /** What was asked, kept so it can be written again ('' for a part picked without words). */
  words: string;
  rules: StoredRule[];
  enabled: boolean;
  createdAt: number;
  changedAt: number;
}

/** A tweak as the lists show it (the padlock's popover, Browser settings). */
export interface TweakInfo {
  id: string;
  /** 'words', 'picker', or 'serp' for what clean search results does on an engine's pages. */
  source: string;
  matches: string[];
  /** How many rules it has. */
  rules: number;
  /** The rules that have stopped matching (see isStaleCounts). */
  stale: number[];
  // Only on the person's own tweaks:
  name?: string;
  words?: string;
  enabled?: boolean;
}

/** A written (or picked) change, to try on a tab and then Keep or Undo. */
export interface TweakDraft {
  name: string;
  source: OwnTweakSource;
  words: string;
  matches: string[];
  rules: StoredRule[];
  /** The rules as the desktop app applies them, in the same order. */
  compiled: TweakRule[];
  /** The tweak that Keep replaces (Change the words, Write it again). */
  replace?: string;
}

/** What the writer answers (`POST /api/browser/browsing/tweaks/write` and `…/:id/rewrite`). */
export interface TweakWritten {
  /** Null when the model said it cannot, or nothing it wrote was allowed. */
  draft: TweakDraft | null;
  /** How many calls this press has made (at most TWEAK_CALLS). */
  calls: number;
  /** What the window sends back as `retry` when none of the draft's rules matched anything on the page. */
  press: string;
  /** The model that was asked. */
  model: string;
  /** Why there is no draft, in a sentence the model wrote. */
  cannot?: string;
  /** How many of the model's rules were left out for not passing the checks. */
  dropped: number;
}

/** The most model calls one press of Make the change may make: one, and a second when nothing of the first matched. */
export const TWEAK_CALLS = 2;
/** The most characters of what the person asks for. */
export const TWEAK_WORDS_MAX = 600;
/** What a trial refuses: a rule that hides more of the page's area than this. */
export const TWEAK_MOST_HIDDEN = 0.6;

/** What a trial on a tab says: for each rule how many elements it matched and what share of the page it hid; `refused` rules were taken out again. */
export interface TweakTrial {
  counts: number[];
  shares: number[];
  refused: number[];
}

export interface CompiledTweak {
  id: string;
  /** Where it came from: 'words', 'picker' or 'serp' (the search layouts are not tweaks, but share the index and the counts). */
  source: string;
  /** Address patterns as extensions write them (`https://*.example.com/shorts/*`). */
  matches: string[];
  rules: TweakRule[];
}

/** What tabs counted, as the desktop app hands it on: the counts of one rule since the last batch, oldest first. */
export interface TweakHealthReport {
  /** A tweak's id, or `serp:<engine>` for a search engine's layout (rule 0: how many results a page matching its address had). */
  id: string;
  rule: number;
  counts: number[];
}

/** How many visits' counts are kept for each rule. */
export const HEALTH_WINDOW = 8;

/**
 * Whether a rule has stopped matching: it matched on at least three of its last eight visits and on none of the last three. The mark is local
 * (the person's popover shows it); the model is asked to write the tweak again only on a press.
 */
export function isStaleCounts(counts: number[]): boolean {
  const last = counts.slice(-HEALTH_WINDOW);
  const tail = last.slice(-3);
  return tail.length === 3 && tail.every((n) => n === 0) && last.filter((n) => n > 0).length >= 3;
}

/** A layout that found no results on its last three pages that matched its address may be out of date. */
export function isStaleLayout(counts: number[]): boolean {
  const tail = counts.slice(-3);
  return tail.length === 3 && tail.every((n) => n === 0);
}
