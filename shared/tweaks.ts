// Site tweaks in your own browsing: what a tweak is when it reaches the desktop app (compiled and checked), and what the tabs report back
// about it (numbers only). The machinery is shared: whatever makes a tweak (Change this site…, the picker, a search engine's layout) puts
// its tweaks in the one index (server/browser/tweaks-index.ts) and reads the counts to tell when one has stopped matching.

/**
 * One rule of a tweak, as the desktop app takes it. Nothing else exists: a tweak cannot read the page, call out or send anything.
 * `css` is a style sheet the server has checked (no @import, no function that fetches, at most 20 KB); `hide` is selectors that are hidden, and
 * the tab counts what each rule matched; `redirect` sends an address to another on the same site (patterns with named parts, `:id`).
 */
export type TweakRule = { kind: 'css'; css: string } | { kind: 'hide'; selectors: string[] } | { kind: 'redirect'; from: string; to: string };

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
