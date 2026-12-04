// Where a watch's check loads a page. `fetch`: a plain request from Hydor's server, to public addresses only. `own`: the
// desktop app loads it in a view of your own browser that is no tab (desktop/browser.cjs, `watch-check`). A page that
// asks whether a person is there (a "Just a moment" page, a captcha) is no answer: it counts as a failed check, never as a
// change, and nothing tries to get round it.
import type { WatchMode } from '../../../shared/watch.ts';
import { CHALLENGE_REASON } from '../../../shared/watch-words.ts';
import { askDesktop } from '../../desktop.ts';
import { FetchRefused, fetchText } from '../../web/pagetext.ts';
import { MAX_HTML } from './dom.ts';

export interface Loaded {
  /** Where it landed. */
  url: string;
  html: string;
}

/** The page could not be had: why, and how long the site asked to be left alone. */
export class LoadFailed extends Error {
  constructor(
    message: string,
    readonly waitMs?: number,
    /** The site asked whether a person is there. */
    readonly challenge = false,
  ) {
    super(message);
  }
}

/** An `own` check with no desktop app to make it: the watch waits, which is no failure. */
export class AppAway extends Error {}

const MARKS = /just a moment|checking your browser|cf[-_]chl|challenge-platform|g-recaptcha|h-captcha|captcha|datadome|px-captcha|are you a robot|verify (?:that )?you(?:'|’| a)?re (?:a )?human|verify you are human|attention required|enable javascript and cookies to continue/i;
const TITLES = /<title[^>]*>\s*(?:just a moment|attention required|are you a robot|verify (?:that )?you are (?:a )?human|security check|one more step|robot check)/i;

/** Whether an answer is a challenge: marked so by a header, an error status with its marks, or a page titled so. */
export function isChallenge(status: number, headers: Record<string, string>, body: string): boolean {
  if (headers['cf-mitigated'] === 'challenge') return true;
  if (status === 401 || status === 403 || status === 429 || status === 503) return MARKS.test(body);
  return TITLES.test(body.slice(0, 20_000)) && MARKS.test(body);
}

/** Retry-After, in milliseconds from now (seconds, or a date). */
export function retryAfter(v: string | undefined, now = Date.now()): number | undefined {
  if (!v) return undefined;
  const ms = /^\s*\d+\s*$/.test(v) ? Number(v) * 1000 : Date.parse(v) - now;
  return Number.isFinite(ms) && ms > 0 ? Math.min(ms, 7 * 86_400_000) : undefined;
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function answer(host: string, status: number, headers: Record<string, string>, body: string): void {
  if (isChallenge(status, headers, body)) throw new LoadFailed(CHALLENGE_REASON, retryAfter(headers['retry-after']), true);
  if (status >= 400) throw new LoadFailed(`${host} answered ${status}`, status === 429 || status === 503 ? retryAfter(headers['retry-after']) : undefined);
}

/** A plain request from the server. `local`: this machine's network may be asked too (tests). */
export async function loadFetched(url: string, o: { local?: boolean; signal?: AbortSignal } = {}): Promise<Loaded> {
  let page;
  try {
    page = await fetchText(url, o.local, MAX_HTML, { signal: o.signal });
  } catch (e) {
    if (e instanceof FetchRefused) {
      answer(new URL(url).host, e.status, e.headers, e.body);
    }
    const m = (e as Error).name === 'TimeoutError' ? 'The site did not answer in time' : (e as Error).message === 'fetch failed' ? 'The site could not be reached' : (e as Error).message;
    throw new LoadFailed(m);
  }
  answer(new URL(page.url).host, page.status, page.headers, page.text);
  const type = page.type.split(';')[0].trim().toLowerCase();
  if (!type || /html|xml/.test(type)) return { url: page.url, html: page.text };
  // Plain text and data files read as they are.
  if (/^text\/|json|javascript|csv/.test(type)) return { url: page.url, html: `<pre>${escapeHtml(page.text)}</pre>` };
  throw new LoadFailed('That address is not a page of text');
}

/** The page as the desktop app loads it, with your own sign-ins. */
export async function loadOwn(url: string): Promise<Loaded> {
  let r: { url?: unknown; status?: unknown; html?: unknown };
  try {
    r = await askDesktop({ what: 'watch-check', url }, 70_000);
  } catch (e) {
    const m = (e as Error).message;
    if (/not in the desktop app|did not answer/i.test(m)) throw new AppAway(m);
    throw new LoadFailed(m);
  }
  const loaded = { url: String(r.url ?? url), html: String(r.html ?? '').slice(0, MAX_HTML) };
  answer(new URL(loaded.url).host, Number(r.status) || 200, {}, loaded.html);
  return loaded;
}

export const loadPage = (url: string, mode: WatchMode, signal?: AbortSignal): Promise<Loaded> => (mode === 'own' ? loadOwn(url) : loadFetched(url, { signal }));
