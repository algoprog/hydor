// Watches of your own browsing (the Browser page): a page, or a part of one, checked on Hydor's server on a schedule, and a
// note when it changes the way you said. Price and stock alerts are watches too. Shared by the server (server/browser/watch/)
// and the app. They are yours alone: kept in tables of their own, never in Tasks or list_tasks, and agents are refused their
// routes (under /api/browser/browsing/).

/** How often a watch may check, in minutes: never more often than every 15. */
export const WATCH_INTERVALS = [15, 30, 60, 180, 360, 720, 1440] as const;
export const WATCH_MIN_EVERY = 15;
export const WATCH_MAX_EVERY = 1440;
export const WATCH_DEFAULT_EVERY = 60;
/** Active watches (not done, not paused by you or the runner) at most, and on one host. */
export const WATCH_MAX_ACTIVE = 100;
export const WATCH_MAX_PER_HOST = 20;
/** The most of a value kept and shown, in characters (2 KB). */
export const WATCH_VALUE_MAX = 2000;
/** The most words a condition may be. */
export const WATCH_WORDS_MAX = 500;
/** How many checks of each watch are kept in its log. */
export const WATCH_LOG = 200;

/**
 * Where on a page a watch looks. `part`: an element, found again by its CSS path and the words round it. `quote`: words that
 * were selected, found by themselves and the words round them. `page`: the whole page's text. `product`: the price and stock
 * the shop publishes for search engines (shared/product.ts), whatever the page looks like.
 */
export type WatchLocator =
  | { kind: 'page' }
  | { kind: 'part'; css: string; tag: string; text: string; before: string; after: string }
  | { kind: 'quote'; text: string; before: string; after: string }
  | { kind: 'product'; key: string; field: 'price' | 'stock'; offer?: { variant?: string; sku?: string; url?: string } };

/** What a condition is read as. `words` is anything else: the helper model reads each change. */
export type WatchRule =
  | { kind: 'any' }
  | { kind: 'price'; op: '<' | '<=' | '>' | '>='; amount: number; currency?: string }
  | { kind: 'stock'; want: 'in' | 'out' }
  | { kind: 'contains'; text: string; want: boolean }
  | { kind: 'words'; text: string };

export interface WatchCondition {
  /** As you typed it (empty: any change). */
  text: string;
  rule: WatchRule;
}

/** When a watch ends: after it fires once, never, or on a day (YYYY-MM-DD, the last it checks). */
export type WatchUntil = { kind: 'once' } | { kind: 'always' } | { kind: 'date'; date: string };

/** Where a watch's checks load the page: a plain request from the server, or the desktop app with your own sign-ins. */
export type WatchMode = 'fetch' | 'own';

export type WatchState = 'watching' | 'waiting' | 'paused' | 'done';

/** A watch as the app shows it. */
export interface Watch {
  id: string;
  url: string;
  title: string;
  locator: WatchLocator;
  condition: WatchCondition;
  every: number;
  until: WatchUntil;
  mode: WatchMode;
  state: WatchState;
  /** Why it is paused, or what it waits for. */
  reason?: string;
  /** Who paused it: you, or the runner (after failures, or when the part is lost). */
  pausedBy?: 'you' | 'watcher';
  /** Since when it has waited for the app (an `own` watch while the app is closed). */
  waitingSince?: number;
  /** What the part says now (at most 2 KB). */
  value: string;
  checkedAt?: number;
  nextAt?: number;
  failures: number;
  /** It changes on every check with nothing steady in it: narrowing it would help. */
  noisy: boolean;
  createdAt: number;
  firedAt?: number;
  /** The sentence of the last note. */
  firedNote?: string;
  /** Fired and not yet looked at (the Inbox lists it). */
  unseen: boolean;
}

/** One line of a watch's log. */
export interface WatchCheck {
  at: number;
  value: string;
  ok: boolean;
  note: string;
  fired: boolean;
}

/** What the trial check of a new watch says (nothing is saved by it). */
export interface WatchTrial {
  url: string;
  title: string;
  locator: WatchLocator;
  condition: WatchCondition;
  /** What the part reads as, where it will be checked. */
  value: string;
  mode: WatchMode;
  /** What you saw, when the server could not read the same: why the watch is checked in the app, or that the shop's data says another price. */
  note?: string;
  /** The condition holds already: you hear the next time it starts to. */
  holds?: boolean;
  /** Where else it could be checked (when both work). */
  modes: WatchMode[];
}
