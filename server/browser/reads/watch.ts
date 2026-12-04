// The reading signal: which pages count as read, and the keeping of them. While Remember what pages say is on, the tab in front
// (not private, on the screen) is looked at once a second for time and every ten seconds for how far down the page it is
// scrolled. A page counts as read when it has been in front for 30 seconds, or has been scrolled a quarter of its height, or
// at once when it is opened in reader view, highlighted, saved, or set aside to read later. The search engines' results pages,
// the new tab page and a site's home page are skipped by shape. Then its text is read (the article reader finds, else the
// visible text), cut at 60,000 characters, and kept with its passages (store.ts) for as long as the history has the page.
//
// Before every look at a page, `rememberablePage` is asked: a private tab, a site switched off, a never-list site and a
// page with a visible password or card field keep nothing, and no script runs on them. Nothing here makes a network request.
import { htmlMarkdown } from '../../web/fetch.ts';
import type { ReaderRaw } from '../../pages/reader.ts';
import type { DB } from '../../db.ts';
import { detectLanguage } from '../langdetect.ts';
import { SENSITIVE_AC, SENSITIVE_NAME } from '../outline.ts';
import { rememberablePage } from '../rememberable.ts';
import { flushReadsLog, MIN_BODY, saveRead, type ReadWhy } from './store.ts';
import { MAX_TEXT } from './passages.ts';
import { readsOn } from './switch.ts';

/** Seconds in front that make a page read, and how often the page is looked at. */
export const DWELL_S = 30;
export const PROBE_S = 10;
/** The share of the page the top of the window has passed (scrolled) that makes it read. */
export const SCROLL_SHARE = 0.25;

/** What this needs of a tab (server/browser/tab.ts Tab). */
export interface ReadTab {
  targetId: string;
  url: string;
  title: string;
  incognito: boolean;
  asleep?: boolean;
  closed?: boolean;
  /** The page is still loading. */
  navigating?: boolean;
  /** Reader view shows on it. */
  readerOn?: boolean;
  evaluate<T>(expression: string): Promise<T>;
  reader(): Promise<ReaderRaw | null>;
  readable(max?: number): Promise<string>;
}

/** What the page says of itself, in one look (the probe). */
export interface Probe {
  /** How far the top of the window is down the page (pixels), the window's height and the page's. */
  y: number;
  vh: number;
  sh: number;
  /** The share of the page's text that is the text of links. */
  linkShare: number;
  /** A visible password, card or one-time-code field. */
  sensitive: boolean;
  /** The document is a web page (not a PDF viewer, a download or an error). */
  html: boolean;
}

/** The look at the page: the field rules are the outline's (SENSITIVE_AC, SENSITIVE_NAME); a hidden sign-in popup does not count. */
export const probeScript = () => `(() => {
  const AC = new RegExp(${JSON.stringify(SENSITIVE_AC.source)}, 'i');
  const NAME = new RegExp(${JSON.stringify(SENSITIVE_NAME.source)}, 'i');
  const shown = (el) => { const r = el.getBoundingClientRect(); if (!r.width || !r.height) return false; if (el.checkVisibility && !el.checkVisibility({ checkVisibilityCSS: true })) return false; const s = getComputedStyle(el); return s.display !== 'none' && s.visibility !== 'hidden'; };
  let sensitive = false;
  for (const el of document.querySelectorAll('input')) {
    const type = (el.getAttribute('type') || '').toLowerCase();
    const hit = type === 'password' || AC.test(el.getAttribute('autocomplete') || '') || NAME.test([el.name, el.id, el.getAttribute('aria-label'), el.placeholder].join(' '));
    if (hit && shown(el)) { sensitive = true; break; }
  }
  const root = document.documentElement;
  const sh = Math.max(root.scrollHeight, document.body ? document.body.scrollHeight : 0, 1);
  const total = ((document.body && document.body.innerText) || '').length;
  let link = 0;
  const links = document.links;
  for (let i = 0; i < links.length && i < 3000; i++) link += (links[i].innerText || '').length;
  return { y: window.scrollY || root.scrollTop || 0, vh: window.innerHeight || 0, sh, linkShare: total ? Math.min(1, link / total) : 0, sensitive, html: /html|xml/i.test(document.contentType || '') };
})()`;

const SEARCH_HOSTS = /(^|\.)(google|bing|duckduckgo|ecosia|startpage|yahoo|brave|search\.brave|yandex|baidu|qwant|kagi|searx|perplexity)\./i;

/** A search engine's results page, the new tab page, or a site's home page: not a page to keep. */
export function skippedByShape(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return true;
  }
  if (!/^https?:$/.test(u.protocol)) return true;
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const q = u.searchParams.has('q') || u.searchParams.has('query') || u.searchParams.has('p') || u.searchParams.has('text');
  if (q && (SEARCH_HOSTS.test(host) || /\/(search|results|serp)\b/i.test(u.pathname) || host.startsWith('search.'))) return true;
  if (u.pathname === '/' || u.pathname === '') return true;
  return false;
}

/** Whether a page has been scrolled far enough to count as read. */
export const scrolledEnough = (p: Pick<Probe, 'y' | 'sh'>) => p.y / Math.max(1, p.sh) >= SCROLL_SHARE;

/** The text of reader's article HTML, without the markdown that links and pictures were turned into; and how much of it was links. */
export function articleText(html: string): { text: string; linkShare: number } {
  const md = htmlMarkdown(html).markdown;
  let link = 0;
  const text = md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, (_m, t: string) => {
      link += t.length;
      return t;
    })
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_`>]+/g, '');
  return { text, linkShare: text.length ? link / text.length : 0 };
}

/** The visible text of a page without the addresses its links were followed by. */
export const plainReadable = (t: string) => t.replace(/\s\((https?:\/\/[^\s)]+|\/[^\s)]*)\)/g, '').replace(/^#{1,6}\s+/gm, '').replace(/^- /gm, '').replace(/ \| /g, ' ');

interface State {
  url: string;
  /** Seconds in front, and the deepest the top of the window was (share of the page). */
  seconds: number;
  scrolled: number;
  nextProbe: number;
  /** A rule fired and the page was kept (or left): not looked at again until the tab goes elsewhere. */
  done: boolean;
  /** What asked for it at once. */
  signal?: ReadWhy;
}

export interface ReaderDeps {
  db: DB;
  /** The tab in front of your browsing, when there is one. */
  active: () => ReadTab | undefined;
  /** Whether the tab is on the screen now (the app's window shows it): left out, it is. */
  onScreen?: (tab: ReadTab) => Promise<boolean>;
  /** Something was kept. */
  changed?: () => void;
  now?: () => number;
}

export class PageReader {
  private states = new Map<string, State>();
  private pending = new Map<string, ReadWhy>();
  private busy = false;
  private timer: NodeJS.Timeout | null = null;
  private last = 0;

  constructor(private d: ReaderDeps) {}

  private now() {
    return (this.d.now ?? Date.now)();
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => void this.tick().catch((e) => console.error(`[reads] reading a page: ${(e as Error).message}`)), 1000);
    this.timer.unref?.();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** A page was highlighted, saved or set aside: it counts as read at once (when it is the page in front). */
  signal(url: string, why: 'highlight' | 'saved' | 'later') {
    for (const s of this.states.values()) if (sameUrl(s.url, url)) s.signal = why;
    // The page may not have been looked at yet: the next look at it finds this.
    this.pending.set(bare(url), why);
    if (this.pending.size > 50) this.pending.delete(this.pending.keys().next().value!);
  }

  /** The history or the text was cleared: what is open is looked at again as new, but a page cleared is not kept again at once. */
  cleared() {
    for (const s of this.states.values()) s.done = true;
  }

  /** A second passes. Returns what was kept, for the tests. */
  async tick(): Promise<void> {
    const now = this.now();
    const dt = this.last ? Math.min(5, Math.max(0, Math.round((now - this.last) / 1000))) : 1;
    this.last = now;
    if (this.busy) return;
    if (!readsOn(this.d.db)) {
      this.states.clear();
      return;
    }
    const tab = this.d.active();
    if (!tab || tab.closed || tab.asleep) return;
    if (this.states.size > 100) this.states.delete(this.states.keys().next().value!);
    let s = this.states.get(tab.targetId);
    if (!s || !sameUrl(s.url, tab.url)) this.states.set(tab.targetId, (s = { url: tab.url, seconds: 0, scrolled: 0, nextProbe: now + PROBE_S * 1000, done: false }));
    const told = this.pending.get(bare(tab.url));
    if (told) {
      s.signal = told;
      this.pending.delete(bare(tab.url));
    }
    if (s.done || tab.navigating) return;
    if (skippedByShape(tab.url)) return;
    // Nothing runs on a page that may not be read (a private tab, a site off, the never list): not even the clock.
    if (!rememberablePage(this.d.db, tab).ok) return;
    s.seconds += dt;
    const asked = s.signal ?? (tab.readerOn ? 'reader' : undefined);
    if (!asked && now < s.nextProbe) return;
    s.nextProbe = now + PROBE_S * 1000;
    this.busy = true;
    try {
      await this.look(tab, s, asked);
    } finally {
      this.busy = false;
    }
  }

  private async look(tab: ReadTab, s: State, asked: ReadWhy | undefined) {
    const url = tab.url;
    if (this.d.onScreen && !(await this.d.onScreen(tab).catch(() => false))) return;
    let probe: Probe;
    try {
      probe = await tab.evaluate<Probe>(probeScript());
    } catch {
      // The page is going somewhere, or has a dialog up: at the next look.
      return;
    }
    // The answer is about the page asked: a tab that went elsewhere meanwhile keeps nothing of it.
    if (tab.url !== url || tab.navigating || !rememberablePage(this.d.db, tab, { sensitive: probe.sensitive, error: !probe.html }).ok) return;
    s.scrolled = Math.max(s.scrolled, probe.y / Math.max(1, probe.sh));
    const why: ReadWhy | undefined = asked ?? (s.seconds >= DWELL_S ? 'dwell' : s.scrolled >= SCROLL_SHARE ? 'scroll' : undefined);
    if (!why) return;
    s.done = true;
    await this.keep(tab, url, probe, why);
  }

  private async keep(tab: ReadTab, url: string, probe: Probe, why: ReadWhy) {
    let page: { text: string; linkShare: number };
    try {
      page = await readPage(tab, probe);
    } catch {
      // The page moved on under the script: nothing is kept of it.
      return;
    }
    if (tab.url !== url || !rememberablePage(this.d.db, tab).ok) return;
    const lang = detectLanguage(page.text.slice(0, 4000)) ?? undefined;
    try {
      const saved = saveRead(this.d.db, { url, title: tab.title, text: page.text, why, lang, linkShare: page.linkShare }, this.now());
      if (saved) this.d.changed?.();
    } catch (e) {
      console.error(`[reads] a page could not be kept: ${(e as Error).message}`);
    }
    flushReadsLog(this.d.db);
  }
}

/**
 * The text of the page in front, as it is kept: the article the reader finds when it has enough, else the visible text, cut at
 * 60,000 characters; with the share of it that is links. Also run by the offline test (scripts/browser-read-eval/capture.ts).
 */
export async function readPage(tab: Pick<ReadTab, 'reader' | 'readable'>, probe: Pick<Probe, 'linkShare'>): Promise<{ text: string; linkShare: number }> {
  let text = '';
  // The article's own links when an article was found; else the whole page's (a menu and a footer count).
  let linkShare = probe.linkShare;
  const art = await tab.reader();
  if (art?.content) {
    const a = articleText(art.content);
    if (a.text.length >= MIN_BODY) (text = a.text), (linkShare = a.linkShare);
  }
  if (!text) text = plainReadable(await tab.readable(MAX_TEXT));
  return { text: text.slice(0, MAX_TEXT), linkShare };
}

const bare = (u: string) => u.replace(/#.*$/s, '');
const sameUrl = (a: string, b: string) => bare(a) === bare(b);
