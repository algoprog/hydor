// When the Browser page offers to make Hydor the computer's default browser (desktop app), as plain functions of the offer's
// record (BrowsingPrefs.defaultOffer) and the time, for the server that keeps it (server/browser/browsing.ts) and the page that
// decides to show the bar (web/src/features/browser/DefaultBrowserBar.tsx). server/browser/default-offer-test.ts checks them.
//
// The rule: after the Browser page was used on three different days within the last 30, and while another browser is the
// default (the system's answer, not a guess), one bar asks. Showing it counts as an ask whether it is answered or not, and the
// next one waits three weeks: three asks at most in all (the first, and two more). "Don't ask again" ends them for good. The
// welcome tour's own step does not count (it never writes here), and a person who comes back from the system's settings with
// nothing changed has not answered: the bar stays for that visit, and the weeks start from when it showed.

/** What is kept: the days the Browser page was used (local dates, the last 30 days only), the times the offer showed, when it may next, and the last word. */
export interface DefaultOffer {
  days: string[];
  asks: number;
  nextAt: number;
  never: boolean;
}

export const DEFAULT_OFFER: DefaultOffer = { days: [], asks: 0, nextAt: 0, never: false };
/** Different days of use within the window that make the first offer. */
export const OFFER_AFTER_DAYS = 3;
/** The window of those days. */
export const OFFER_WINDOW_DAYS = 30;
/** Times the bar shows in all. */
export const OFFER_MAX_ASKS = 3;
/** From one showing to the next. */
export const OFFER_PAUSE_DAYS = 21;

const DAY_MS = 86_400_000;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A time as the person's calendar day on this computer, "2026-12-04". */
export function dayOf(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** The days still inside the window, once each, oldest first. */
function recent(days: string[], now: number): string[] {
  const from = dayOf(now - OFFER_WINDOW_DAYS * DAY_MS);
  return [...new Set(days.filter((d) => DAY.test(d) && d >= from))].sort().slice(-OFFER_WINDOW_DAYS - 1);
}

/** What is kept, from whatever was stored: a value that is not an offer's record starts it again. */
export function keptDefaultOffer(v: unknown): DefaultOffer {
  const o = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  const days = Array.isArray(o.days) ? [...new Set(o.days.filter((d): d is string => typeof d === 'string' && DAY.test(d)))].sort().slice(-OFFER_WINDOW_DAYS - 1) : [];
  const asks = typeof o.asks === 'number' && Number.isInteger(o.asks) && o.asks >= 0 ? Math.min(o.asks, OFFER_MAX_ASKS) : 0;
  const nextAt = typeof o.nextAt === 'number' && Number.isFinite(o.nextAt) && o.nextAt >= 0 ? o.nextAt : 0;
  return { days, asks, nextAt, never: o.never === true };
}

/** The Browser page was used today (once a day however often it opens): its day is kept, and the days outside the window go. */
export function noteUse(o: DefaultOffer, now: number): DefaultOffer {
  return { ...o, days: recent([...o.days, dayOf(now)], now) };
}

/** The bar showed: that is an ask, and the next waits three weeks. */
export function noteShown(o: DefaultOffer, now: number): DefaultOffer {
  return { ...o, asks: Math.min(o.asks + 1, OFFER_MAX_ASKS), nextAt: now + OFFER_PAUSE_DAYS * DAY_MS };
}

/** "Don't ask again". */
export function noteNever(o: DefaultOffer): DefaultOffer {
  return { ...o, never: true };
}

/**
 * Whether the bar should show now. `state` is what the system says of the default browser: only 'no' (another browser is
 * the default) offers it; 'yes' has nothing to offer and 'unknown' (no way to ask, as without xdg-settings) cannot be acted on.
 */
export function shouldOfferDefault(prefs: { defaultOffer: DefaultOffer }, state: 'yes' | 'no' | 'unknown', now: number): boolean {
  const o = prefs.defaultOffer;
  if (state !== 'no' || o.never || o.asks >= OFFER_MAX_ASKS) return false;
  if (recent(o.days, now).length < OFFER_AFTER_DAYS) return false;
  return o.asks === 0 || now >= o.nextAt;
}
