// What You've seen this before reads of a page, on this computer: one look at the page for what its address does not say (a
// password or card field in view, the words being typed, a page that is mostly links), then its title, its description and the
// first 1,400 characters of its article. Nothing leaves: the text goes only to the embedding model on this computer.
import { blocksOfHtml } from '../reading/passages.ts';
import type { ReaderRaw } from '../../pages/reader.ts';
import { SENSITIVE_AC, SENSITIVE_NAME } from '../outline.ts';

/** The characters of the article that are embedded. */
export const ARTICLE_CHARS = 1400;

/** What a tab gives this (server/browser/tab.ts Tab). */
export interface SeenPageTab {
  readerable: boolean;
  evaluate<T>(expression: string): Promise<T>;
  reader(): Promise<ReaderRaw | null>;
  readable(max?: number): Promise<string>;
}

export interface Probe {
  title: string;
  description: string;
  /** A password, card or one-time-code field is in view (a hidden sign-in popup does not count: it has no size or is not displayed). */
  sensitive: boolean;
  /** The person is typing in a field. */
  typing: boolean;
  /** More than half of the page's words are links (a feed, a list of headlines, a menu). */
  linky: boolean;
  /** The characters the page shows. */
  chars: number;
}

/** Run in the page, in the isolated world: reads nothing but these few facts and the description. */
export const probeScript = (): string => `(() => {
  const AC = new RegExp(${JSON.stringify(SENSITIVE_AC.source)}, 'i');
  const NAME = new RegExp(${JSON.stringify(SENSITIVE_NAME.source)}, 'i');
  const shown = (el) => { const r = el.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return false; const cs = getComputedStyle(el); return cs.display !== 'none' && cs.visibility !== 'hidden'; };
  let sensitive = false;
  for (const i of document.querySelectorAll('input')) {
    if (!shown(i)) continue;
    if (i.type === 'password' || AC.test(i.getAttribute('autocomplete') || '') || NAME.test((i.name || '') + ' ' + (i.id || ''))) { sensitive = true; break; }
  }
  const a = document.activeElement;
  const typing = !!a && a !== document.body && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable === true);
  const meta = (n) => { const m = document.querySelector('meta[name="' + n + '"], meta[property="' + n + '"]'); return m ? (m.getAttribute('content') || '') : ''; };
  const body = document.body ? (document.body.innerText || '') : '';
  let links = 0;
  for (const l of document.querySelectorAll('a')) links += (l.innerText || '').length;
  return { title: document.title || '', description: meta('description') || meta('og:description'), sensitive, typing, linky: body.length > 0 && links / body.length > 0.5, chars: body.length };
})()`;

const squeeze = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The page's own text as a few lines: the readable text carries its links' addresses in brackets, which say nothing of the page. */
const plain = (t: string) => t.replace(/\s\((?:https?:\/\/|\/)[^)\s]*\)/g, '').replace(/^#{1,6} /gm, '').replace(/^- /gm, '');

/** The text that is embedded for a page: its title, its description, and the start of its article, at most ARTICLE_CHARS of that. */
export async function pageText(tab: SeenPageTab, probe: Probe, title: string): Promise<string> {
  let article = '';
  if (tab.readerable) {
    const raw = await tab.reader().catch(() => null);
    if (raw?.content) article = blocksOfHtml(raw.content).map((b) => b.text).join('\n');
  }
  if (article.length < 200) article = plain(await tab.readable(4000).catch(() => ''));
  const lines = [squeeze(title || probe.title), squeeze(probe.description)].filter(Boolean);
  const body = article.split('\n').map(squeeze).filter(Boolean).join('\n').slice(0, ARTICLE_CHARS);
  return [...lines, body].filter(Boolean).join('\n');
}

// ---- the kind of page ---------------------------------------------------------------------------------------------------

const ENGINES = /(^|\.)(google|bing|duckduckgo|brave|ecosia|startpage|yahoo|yandex|baidu|kagi|qwant|ask|searx[a-z.]*)\.[a-z.]+$/i;
const QUERY = ['q', 'query', 'p', 'text', 'wd', 'search', 's'];

/** A search results page: a known engine with a query, or any site's /search with one. It is about what was searched, not about itself. */
export function isResultsPage(url: string): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  const asked = QUERY.some((k) => u.searchParams.has(k));
  if (ENGINES.test(u.hostname) && (asked || /^\/search\b/.test(u.pathname))) return true;
  return asked && /(^|\/)(search|results?|find)(\/|$)/i.test(u.pathname);
}

/** A site's home page (its address is the site itself): it says what the site is, which is not what a person came to read. */
export function isHomePage(url: string): boolean {
  try {
    const u = new URL(url);
    return (u.pathname === '/' || u.pathname === '') && !u.search;
  } catch {
    return false;
  }
}
