// Sleeping tabs (Browser settings → Pages → Put unused tabs to sleep): a tab of your own browsing that has not been in front for a
// while is closed in the desktop app, which keeps its history in memory, and opens again where it was when you go to it. This is
// the rule that decides which tabs may sleep, and the clock that asks it once a minute. The desktop app says what it knows of
// each tab (`Hydor.tabFacts`: when a view of it was last in the window, its sound, its camera and notifications, whether it is
// being captured); the page itself says what only it knows (a question it asked, a `beforeunload` listener, text typed and not
// sent: tab.ts sleepBlocker). Nothing here calls a model or the network.
import { SLEEP_AFTER_MINUTES } from '../../shared/browser.ts';
/** What the desktop app says of one of your tabs (desktop/browser.cjs factsOf). */
export interface SleepFacts {
  targetId: string;
  /** When a view of the tab was last in the window (ms), or now while it is, or wants to be. */
  shownAt: number;
  /** How long ago its sound last played or changed (0 while it plays); null when it never did. */
  audibleAgo: number | null;
  capturing: boolean;
  loading: boolean;
  fullscreen: boolean;
  devtools: boolean;
  /** Camera, microphone or the screen was allowed for its site this session (a call). */
  call: boolean;
  /** Notifications were allowed for its site. */
  notifications: boolean;
}

/** What the rule needs to know of a tab on the server's side. */
export interface SleepTab {
  url: string;
  asleep: boolean;
  closed: boolean;
  /** A private tab: nothing is kept for it, so there would be nothing to wake. */
  incognito: boolean;
  /** In front (the one the app shows). */
  active: boolean;
  /** An agent works in it, or it was handed to one. */
  agent: boolean;
  navigating: boolean;
  /** Downloads it started that are not finished. */
  downloading: number;
}

export interface SleepRules {
  /** How long unseen before a tab sleeps (ms). */
  afterMs: number;
  /** Sites never put to sleep (hosts, without www.). */
  never: string[];
}

/** After this long without sound, a tab that played some may sleep. */
export const SOUND_QUIET_MS = 5 * 60_000;
export { SLEEP_AFTER_MINUTES };
/** At most this many tabs are put to sleep in one pass (the page is asked about each, over the protocol). */
export const SLEEP_PER_PASS = 4;

/** An address's host without www. ('' when it has none). */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** Whether a site is in a list of sites (the host itself or a subdomain of it). */
export function inSites(host: string, sites: string[]): boolean {
  const h = host.replace(/^www\./, '');
  return sites.some((s) => h === s || h.endsWith(`.${s}`));
}

/**
 * Why this tab may not be put to sleep now (a sentence, for tests and logs), or null when it may. Never: the tab in front or one
 * a view of which was in the window within the time; a private tab; a tab an agent works in; one with sound now or in the last 5
 * minutes; one with a download or a page still loading; one being captured, in a call or showing full screen; a page with
 * notifications allowed; a site on the never list; and anything but a web page (files, error pages, extension pages).
 */
export function sleepRefusal(tab: SleepTab, f: SleepFacts, now: number, rules: SleepRules): string | null {
  if (tab.asleep) return 'It is asleep already';
  if (tab.closed) return 'It is closed';
  if (tab.incognito) return 'A private tab keeps nothing to wake up to';
  if (tab.agent) return 'An agent works in it';
  if (tab.active) return 'It is in front';
  if (!/^https?:\/\//i.test(tab.url)) return 'It is not a web page';
  if (now - f.shownAt < rules.afterMs) return 'It was in front lately';
  if (inSites(hostOf(tab.url), rules.never)) return 'Its site is never put to sleep';
  if (f.audibleAgo !== null && f.audibleAgo < SOUND_QUIET_MS) return 'It played sound lately';
  if (f.capturing || f.call) return 'It is in a call or being captured';
  if (f.fullscreen) return 'It shows full screen';
  if (f.devtools) return 'Its developer tools are open';
  if (f.notifications) return 'Its site may send you notifications';
  if (f.loading || tab.navigating) return 'It is still loading';
  if (tab.downloading > 0) return 'It is downloading a file';
  return null;
}

/** A tab as the clock sees it: what the rule needs, and what asking its page and putting it to sleep do. */
export interface SleepCandidate extends SleepTab {
  id: string;
  /** What only the page can say (a question open, `beforeunload`, typed text): null when nothing keeps it awake. */
  blocker(): Promise<string | null>;
  sleep(): Promise<void>;
}

/** The clock's pass: which of the tabs sleep now. Returns their ids. */
export async function sleepPass(tabs: SleepCandidate[], facts: SleepFacts[], now: number, rules: SleepRules, log: (...a: unknown[]) => void = () => {}): Promise<string[]> {
  const byId = new Map(facts.map((f) => [f.targetId, f]));
  const slept: string[] = [];
  for (const t of tabs) {
    if (slept.length >= SLEEP_PER_PASS) break;
    const f = byId.get(t.id);
    if (!f || sleepRefusal(t, f, now, rules)) continue;
    try {
      // The longest check last: it asks the page.
      if (await t.blocker()) continue;
      await t.sleep();
      slept.push(t.id);
    } catch (e) {
      log(`[browser] putting a tab to sleep: ${(e as Error).message}`);
    }
  }
  return slept;
}
