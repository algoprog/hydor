// Clean search results (the Browser page of the desktop app): what a search-engine layout is, the person's two lists of sites
// (Never show, Show first), and the small pure parts the server, the settings page and the checks share. The frame preload
// of the desktop app has its own copy of the lookups that run in a page (desktop/serp-core.cjs); server/browser/serp-test.ts
// holds the two to the same answers.

/** What a list does with a site's results: hide them, or move them up. */
export type SerpMode = 'never' | 'first';

/** How many sites a list may hold, and so how many the frame's answer carries. */
export const SERP_MAX_SITES = 5000;

/**
 * Where a result's address is read from, tried in order: a selector (inside the result) whose `href` is the address, or an object
 * naming the attribute to read, or `cite: true` for the line some engines print under a result (the address as text, its host
 * is enough to tell the site).
 */
export type SerpUrlSource = string | { selector: string; attribute?: string; cite?: boolean };

/** How an engine's redirect link carries the real address: which part of the link says so, and how it is written there. */
export interface SerpUnwrap {
  /** A regular expression the link has to match to be a redirect (a link that does not is the address itself). */
  match: string;
  /** The query parameter that holds the address (the first that is there is used). */
  param: string | string[];
  /** 'plain': the parameter is the address; 'base64url': it is the address in base64url, after `skip` characters of prefix (Bing's `a1`). */
  encoding?: 'plain' | 'base64url';
  skip?: number;
}

export interface SerpResultRule {
  /** The element that is one result. */
  root: string;
  /** Where its address is. */
  url: SerpUrlSource[];
  unwrap?: SerpUnwrap;
  /** The result's title (for later use: it is not read in the first version). */
  title?: string;
}

export interface SerpPage {
  name?: string;
  /** Address patterns as extensions write them (`https://www.bing.com/search?*`). */
  matches: string[];
  /** A regular expression: an address it matches is not this page (Google's image and news tabs are other pages). */
  exclude?: string;
  results: SerpResultRule[];
  /** Selectors of the AI overview and of the sponsored results. */
  ai: string[];
  sponsored: string[];
}

export interface SerpLayout {
  engine: string;
  name: string;
  /** A whole number that grows with each change: the copy with the higher one is used. */
  version: number;
  pages: SerpPage[];
}

export const SERP_ENGINES = ['google', 'bing', 'duckduckgo', 'brave', 'ecosia', 'startpage'] as const;

// ---- address patterns -------------------------------------------------------------------------------------------

/** A match pattern as a regular expression for a whole address. `*` in the host is one label run ("*.example.com"), elsewhere any text. Null when the pattern is not one. */
export function patternRegex(pattern: string): RegExp | null {
  const m = /^(\*|https?|wss?):\/\/([^/?#]*)(.*)$/.exec(String(pattern).trim());
  if (!m) return null;
  const [, scheme, host, rest] = m;
  // A star in a host is only the first label ("*.example.com") or the whole of it.
  if (host.includes('*') && !(host === '*' || /^\*\.[^*]+$/.test(host)) && !/^[^*]*\.\*$/.test(host)) return null;
  const esc = (s: string) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  const hostRe = host === '*' ? '[^/?#]*' : host.startsWith('*.') ? `(?:[^/?#]*\\.)?${esc(host.slice(2))}` : host.endsWith('.*') ? `${esc(host.slice(0, -2))}\\.[^/?#]*` : esc(host);
  const restRe = esc(rest).replace(/\*/g, '.*');
  return new RegExp(`^${scheme === '*' ? 'https?' : scheme}://${hostRe}${restRe || '/?'}$`, 'i');
}

/** Whether an address (without its #fragment) fits any of the patterns. */
export function matchesAny(patterns: string[], url: string): boolean {
  const u = String(url).replace(/#.*$/s, '');
  return patterns.some((p) => patternRegex(p)?.test(u));
}

/** Whether a pattern is for pages of a site, as the padlock asks (by site alone: no scheme, path, port or "www."). */
export function patternCoversSite(pattern: string, site: string): boolean {
  const m = /^(?:\*|https?|wss?):\/\/([^/?#]*)/.exec(String(pattern).trim());
  if (!m) return false;
  const host = m[1].toLowerCase().replace(/:\d+$/, '').replace(/^www\./, '');
  if (host === '*') return true;
  if (host.startsWith('*.')) return site === host.slice(2) || site.endsWith(host.slice(1));
  if (host.endsWith('.*')) return site.startsWith(host.slice(0, -1));
  return site === host;
}

// ---- sites ------------------------------------------------------------------------------------------------------

/** A site as the lists keep it: its host in lower case, without a leading "www." or a trailing dot. Empty when it is not a site. */
export function normalizeSite(input: string): string {
  const h = String(input ?? '')
    .trim()
    .toLowerCase()
    .replace(/^\.+/, '')
    .replace(/\.+$/, '')
    .replace(/^www\./, '');
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(h) && h.length <= 253 ? h : '';
}

/** The site a result's address belongs to (its host without "www."), or '' when it is not a web address. */
export function siteOfAddress(url: string): string {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:' ? normalizeSite(u.hostname) : '';
  } catch {
    return '';
  }
}

/**
 * What the lists say about a host: the most specific entry wins, so `docs.example.com` in Show first beats `example.com` in Never
 * show, and a site covers its subdomains. Null when no entry covers it.
 */
export function modeFor(host: string, sites: ReadonlyMap<string, SerpMode>): SerpMode | null {
  let h = String(host).toLowerCase().replace(/\.$/, '');
  for (;;) {
    const m = sites.get(h);
    if (m) return m;
    // "www." is not part of a site: an entry for example.com covers it, and so does one for www.example.com's parents.
    const dot = h.indexOf('.');
    if (dot < 0) return null;
    h = h.slice(dot + 1);
  }
}

/**
 * The sites in a text, one per line (what Import reads, what Export writes). A line is a site (`example.com`, `*.example.com`), or a
 * uBlacklist match pattern for a whole site (`*://*.example.com/*`, `https://example.com/*`), read as its site. Blank lines and
 * `#` or `//` comments are left out; lines that name part of a site (a path), regular expressions and anything else that is not
 * a site are counted in `skipped`.
 */
export function parseSiteLines(text: string): { sites: string[]; skipped: number } {
  const sites: string[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith('//')) continue;
    let host = line;
    const m = /^(\*|https?|ftp):\/\/([^/?#]+)(\/\*|\/|\/\?\*)?$/i.exec(line);
    if (m) host = m[2];
    else if (/[/\\?#:\s]/.test(line)) {
      skipped++;
      continue;
    }
    host = host.replace(/^\*\./, '');
    const site = normalizeSite(host);
    if (!site) {
      skipped++;
      continue;
    }
    if (!seen.has(site)) {
      seen.add(site);
      sites.push(site);
    }
  }
  return { sites, skipped };
}

// ---- redirect links ---------------------------------------------------------------------------------------------

/** The real address behind an engine's redirect link, or the link itself when it is not one (or says nothing useful). */
export function unwrapAddress(href: string, unwrap?: SerpUnwrap): string {
  if (!unwrap) return href;
  try {
    if (!new RegExp(unwrap.match, 'i').test(href)) return href;
    const u = new URL(href, 'https://x.invalid/');
    const names = Array.isArray(unwrap.param) ? unwrap.param : [unwrap.param];
    for (const n of names) {
      const v = u.searchParams.get(n);
      if (!v) continue;
      if (unwrap.encoding === 'base64url') {
        const b = v.slice(unwrap.skip ?? 0).replace(/-/g, '+').replace(/_/g, '/');
        const out = Buffer.from(b, 'base64').toString('utf8');
        if (/^https?:\/\//i.test(out)) return out;
      } else if (/^https?:\/\//i.test(v)) return v;
    }
  } catch {}
  return href;
}

// ---- checking a layout ------------------------------------------------------------------------------------------

/** A selector goes into a style sheet and into querySelector: nothing that could close a rule or start another. */
export const safeSelector = (s: unknown): s is string => typeof s === 'string' && s.length > 0 && s.length <= 400 && !/[{};<]|\/\*|\*\/|\\0/.test(s) && !/^\s*@/.test(s);

/** What is wrong with a layout (empty when it is fine). Used for what the app fetches, and by the check of the catalog. */
export function layoutProblems(x: unknown): string[] {
  const errs: string[] = [];
  const o = x as Record<string, unknown> | null;
  if (!o || typeof o !== 'object' || Array.isArray(o)) return ['not an object'];
  const known = new Set(['$schema', 'engine', 'name', 'version', 'pages']);
  for (const k of Object.keys(o)) if (!known.has(k)) errs.push(`unknown field ${k}`);
  if (typeof o.engine !== 'string' || !/^[a-z][a-z0-9-]{1,30}$/.test(o.engine)) errs.push('engine: lower-case letters, digits and dashes');
  if (typeof o.name !== 'string' || !o.name.trim() || o.name.length > 60) errs.push('name: a short name');
  if (!Number.isInteger(o.version) || (o.version as number) < 1) errs.push('version: a whole number from 1');
  if (!Array.isArray(o.pages) || !o.pages.length || o.pages.length > 20) return [...errs, 'pages: 1 to 20 pages'];
  const sels = (v: unknown, at: string, max: number) => {
    if (!Array.isArray(v) || v.length > max) return void errs.push(`${at}: a list of at most ${max} selectors`);
    v.forEach((s, i) => safeSelector(s) || errs.push(`${at}[${i}]: not a safe selector`));
  };
  (o.pages as unknown[]).forEach((p, i) => {
    const at = `pages[${i}]`;
    const pg = p as Record<string, unknown>;
    if (!pg || typeof pg !== 'object') return void errs.push(`${at}: not an object`);
    for (const k of Object.keys(pg)) if (!['name', 'matches', 'exclude', 'results', 'ai', 'sponsored'].includes(k)) errs.push(`${at}: unknown field ${k}`);
    if (!Array.isArray(pg.matches) || !pg.matches.length || pg.matches.length > 400) errs.push(`${at}.matches: 1 to 400 patterns`);
    else pg.matches.forEach((m, j) => (typeof m === 'string' && patternRegex(m)) || errs.push(`${at}.matches[${j}]: not a match pattern`));
    if (pg.exclude !== undefined) {
      try {
        new RegExp(String(pg.exclude));
        if (typeof pg.exclude !== 'string' || pg.exclude.length > 300) errs.push(`${at}.exclude: a short regular expression`);
      } catch {
        errs.push(`${at}.exclude: not a regular expression`);
      }
    }
    sels(pg.ai, `${at}.ai`, 20);
    sels(pg.sponsored, `${at}.sponsored`, 40);
    if (!Array.isArray(pg.results) || !pg.results.length || pg.results.length > 10) return void errs.push(`${at}.results: 1 to 10 rules`);
    pg.results.forEach((r, j) => {
      const rr = r as Record<string, unknown>;
      const ra = `${at}.results[${j}]`;
      if (!rr || typeof rr !== 'object') return void errs.push(`${ra}: not an object`);
      for (const k of Object.keys(rr)) if (!['root', 'url', 'unwrap', 'title'].includes(k)) errs.push(`${ra}: unknown field ${k}`);
      if (!safeSelector(rr.root)) errs.push(`${ra}.root: not a safe selector`);
      if (rr.title !== undefined && !safeSelector(rr.title)) errs.push(`${ra}.title: not a safe selector`);
      if (!Array.isArray(rr.url) || !rr.url.length || rr.url.length > 8) errs.push(`${ra}.url: 1 to 8 sources`);
      else
        rr.url.forEach((s, k) => {
          const sel = typeof s === 'string' ? s : (s as { selector?: unknown })?.selector;
          if (!safeSelector(sel)) errs.push(`${ra}.url[${k}]: not a safe selector`);
          if (s && typeof s === 'object') {
            const a = (s as { attribute?: unknown }).attribute;
            if (a !== undefined && !(typeof a === 'string' && /^[a-z][a-z0-9-]{0,30}$/i.test(a))) errs.push(`${ra}.url[${k}].attribute: an attribute name`);
          }
        });
      if (rr.unwrap !== undefined) {
        const u = rr.unwrap as Record<string, unknown>;
        if (!u || typeof u !== 'object' || typeof u.match !== 'string' || !(typeof u.param === 'string' || (Array.isArray(u.param) && u.param.every((x) => typeof x === 'string')))) errs.push(`${ra}.unwrap: { match, param }`);
        else {
          try {
            new RegExp(u.match);
          } catch {
            errs.push(`${ra}.unwrap.match: not a regular expression`);
          }
          if (u.encoding !== undefined && u.encoding !== 'plain' && u.encoding !== 'base64url') errs.push(`${ra}.unwrap.encoding: plain or base64url`);
          if (u.skip !== undefined && !(Number.isInteger(u.skip) && (u.skip as number) >= 0 && (u.skip as number) <= 8)) errs.push(`${ra}.unwrap.skip: a small whole number`);
        }
      }
    });
  });
  return errs;
}

// ---- what the app tells the Browser page ------------------------------------------------------------------------

/** One engine's layout as Browser settings shows it. */
export interface SerpLayoutInfo {
  engine: string;
  name: string;
  version: number;
  /** Where this copy came from: the app itself, or a newer one fetched from the repository. */
  source: 'app' | 'fetched';
  /** When the repository was last asked (ms), if ever. */
  checkedAt?: number;
  /** A page that matched this engine's address found no results three times running (the layout may have gone out of date). */
  stale: boolean;
}

export interface SerpSettings {
  /** Hide the AI overview: Google's searches from the address bar carry `udm=14`, and other engines' AI boxes are hidden by their layout. */
  hideAi: boolean;
  /** Hide sponsored results, by the layout (the ad blocker does the same). On at first. */
  hideSponsored: boolean;
  /** Leave blocked sites out of agents' web searches. */
  agents: boolean;
  /** Leave blocked sites out of the address bar's suggestions. */
  suggest: boolean;
}

export const SERP_DEFAULTS: SerpSettings = { hideAi: false, hideSponsored: true, agents: false, suggest: false };

export interface SerpState {
  settings: SerpSettings;
  never: string[];
  first: string[];
  layouts: SerpLayoutInfo[];
  /** The most sites a list may hold. */
  max: number;
}
