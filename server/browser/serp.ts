// Clean search results in your own browsing: the layouts that say where the results are on each engine's page (catalog/search-layouts/,
// shipped with the app, and newer copies fetched from the repository), and your two lists of sites, Never show and Show first (a table
// of the app's database). Everything here is private to you: the routes are under /api/browser/browsing/, which agents are refused, and
// nothing is copied into a project, memory or a session. The desktop app's frames do the hiding (desktop/tweaks-preload.cjs); this
// keeps what they need and tells the app when it changes (server/browser/tweaks-index.ts).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { layoutProblems, matchesAny, modeFor, normalizeSite, parseSiteLines, SERP_ENGINES, SERP_MAX_SITES, type SerpLayout, type SerpLayoutInfo, type SerpMode, type SerpSettings } from '../../shared/serp.ts';
import { HttpError } from '../auth.ts';
import { APP_ROOT } from '../config.ts';
import type { DB } from '../db.ts';

export const SHIPPED_DIR = path.join(APP_ROOT, 'catalog', 'search-layouts');
/** Where the repository's copy of a layout is fetched from. */
export const LAYOUT_URL = (engine: string) => `https://raw.githubusercontent.com/algoprog/hydor/main/catalog/search-layouts/${engine}.json`;

const HOUR = 3_600_000;
/** How long a fetched layout is trusted before the repository is asked again, and the most a layout file may be. */
const EXPIRES = 4 * 24 * HOUR;
const MAX_BYTES = 200_000;

// ---- the two lists ---------------------------------------------------------------------------------------------

const ready = new WeakSet<DB>();
export function table(db: DB) {
  if (ready.has(db)) return;
  db.exec(`create table if not exists browser_serp_sites (
    site text primary key,
    mode text not null check (mode in ('never', 'first')),
    at integer not null
  )`);
  ready.add(db);
}

export interface SiteLists {
  never: string[];
  first: string[];
}

export function listSites(db: DB): SiteLists {
  table(db);
  const rows = db.prepare('select site, mode from browser_serp_sites order by site').all() as { site: string; mode: SerpMode }[];
  return { never: rows.filter((r) => r.mode === 'never').map((r) => r.site), first: rows.filter((r) => r.mode === 'first').map((r) => r.site) };
}

/** Every site with its mode, as the lookups want it. */
export function sitesMap(db: DB): Map<string, SerpMode> {
  table(db);
  const m = new Map<string, SerpMode>();
  for (const r of db.prepare('select site, mode from browser_serp_sites').all() as { site: string; mode: SerpMode }[]) m.set(r.site, r.mode);
  return m;
}

const count = (db: DB) => (db.prepare('select count(*) as n from browser_serp_sites').get() as { n: number }).n;
const isMode = (m: unknown): m is SerpMode => m === 'never' || m === 'first';

/**
 * Puts sites in a list (a site is in one list at most: it moves). A larger list than the frame's answer can carry is refused, with the number.
 * Returns how many were added or moved.
 */
export function putSites(db: DB, sites: string[], mode: SerpMode, now = Date.now()): number {
  table(db);
  if (!isMode(mode)) throw new HttpError(400, 'mode should be "never" or "first"');
  const clean = [...new Set(sites.map(normalizeSite).filter(Boolean))];
  const have = new Set((db.prepare('select site from browser_serp_sites').all() as { site: string }[]).map((r) => r.site));
  const total = have.size + clean.filter((s) => !have.has(s)).length;
  if (total > SERP_MAX_SITES) throw new HttpError(400, `That makes ${total.toLocaleString('en')} sites in the lists, and at most ${SERP_MAX_SITES.toLocaleString('en')} fit`);
  const put = db.prepare('insert into browser_serp_sites (site, mode, at) values (?, ?, ?) on conflict(site) do update set mode = excluded.mode, at = excluded.at');
  let n = 0;
  db.transaction(() => {
    for (const s of clean) {
      const was = db.prepare('select mode from browser_serp_sites where site = ?').get(s) as { mode: SerpMode } | undefined;
      if (was?.mode === mode) continue;
      put.run(s, mode, now);
      n++;
    }
  })();
  return n;
}

/** Takes a site out of the lists. Whether it was there. */
export function removeSite(db: DB, site: string): boolean {
  table(db);
  const s = normalizeSite(site);
  if (!s) return false;
  return db.prepare('delete from browser_serp_sites where site = ?').run(s).changes > 0;
}

/** The lists as text, one site per line (what Export gives). */
export function exportSites(db: DB, mode: SerpMode): string {
  const l = listSites(db);
  return (mode === 'never' ? l.never : l.first).join('\n');
}

/** What a text of sites (Import) comes to: the sites it names, and how many lines it could not read. */
export const readSites = parseSiteLines;

/** Whether an address belongs to a site in Never show (for agents' searches and the address bar's suggestions). Null when there is nothing to check. */
export function blockedMatcher(db: DB): ((url: string) => boolean) | null {
  const sites = sitesMap(db);
  let any = false;
  for (const m of sites.values()) if (m === 'never') any = true;
  if (!any) return null;
  return (url: string) => {
    try {
      const u = new URL(url);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
      return modeFor(u.hostname, sites) === 'never';
    } catch {
      return false;
    }
  };
}

// ---- the layouts -------------------------------------------------------------------------------------------------

interface Fetched {
  layout: SerpLayout;
  fetchedAt: number;
  etag?: string;
  hash: string;
}
interface Meta {
  checkedAt: number;
  etag?: string;
  expires: number;
}

/**
 * The layouts in use: for each engine the copy with the higher version of the one that ships with the app and the one fetched from the
 * repository (kept in the data folder, the last good one stays when a fetch fails). Fetching follows the blocker's lists: the repository is
 * asked when the copy is older than four days, with its ETag, and a page that is not a layout is not an answer. The request carries no
 * query and nothing of the person's.
 */
export class SerpLayouts {
  private shipped = new Map<string, SerpLayout>();
  private fetched = new Map<string, Fetched>();
  private meta = new Map<string, Meta>();
  private timer: NodeJS.Timeout | null = null;
  /** Reports of pages that matched an engine's address and found no results, newest last (kept by the health store). */
  stale: (engine: string) => boolean = () => false;

  constructor(
    private o: {
      /** Where fetched copies are kept (made when needed). */
      dir: string;
      shippedDir?: string;
      fetch?: typeof fetch;
      now?: () => number;
      /** Called when the layouts in use changed (the app is told). */
      changed?: () => void;
    },
  ) {
    this.loadShipped();
    this.loadFetched();
  }

  private now(): number {
    return (this.o.now ?? Date.now)();
  }

  private loadShipped() {
    const dir = this.o.shippedDir ?? SHIPPED_DIR;
    let names: string[] = [];
    try {
      names = fs.readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'schema.json');
    } catch {}
    for (const f of names) {
      try {
        const l = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) as SerpLayout;
        if (!layoutProblems(l).length && path.basename(f, '.json') === l.engine) this.shipped.set(l.engine, l);
        else console.error(`[serp] ${f}: ${layoutProblems(l).join('; ') || 'the file should be named after its engine'}`);
      } catch (e) {
        console.error(`[serp] ${f}:`, (e as Error).message);
      }
    }
  }

  private file(engine: string): string {
    return path.join(this.o.dir, `${engine}.json`);
  }
  private get metaFile(): string {
    return path.join(this.o.dir, 'meta.json');
  }

  private loadFetched() {
    try {
      const m = JSON.parse(fs.readFileSync(this.metaFile, 'utf8')) as Record<string, Meta>;
      for (const [k, v] of Object.entries(m)) if (/^[a-z][a-z0-9-]*$/.test(k) && v && typeof v.checkedAt === 'number') this.meta.set(k, v);
    } catch {}
    for (const engine of this.engines()) {
      try {
        const text = fs.readFileSync(this.file(engine), 'utf8');
        const l = JSON.parse(text) as SerpLayout;
        if (!layoutProblems(l).length && l.engine === engine) this.fetched.set(engine, { layout: l, fetchedAt: this.meta.get(engine)?.checkedAt ?? 0, hash: crypto.createHash('sha1').update(text).digest('hex').slice(0, 12) });
      } catch {}
    }
  }

  /** The engines that have a layout, by shipping with the app or by a fetched copy. */
  engines(): string[] {
    return [...new Set([...SERP_ENGINES, ...this.shipped.keys()])];
  }

  /** The layout in use for an engine, and where it came from. */
  private pick(engine: string): { layout: SerpLayout; source: 'app' | 'fetched' } | null {
    const a = this.shipped.get(engine);
    const b = this.fetched.get(engine);
    if (a && b && b.layout.version > a.version) return { layout: b.layout, source: 'fetched' };
    if (a) return { layout: a, source: 'app' };
    return b ? { layout: b.layout, source: 'fetched' } : null;
  }

  /** The layouts in use. */
  list(): SerpLayout[] {
    return this.engines()
      .map((e) => this.pick(e)?.layout)
      .filter((l): l is SerpLayout => !!l);
  }

  infos(): SerpLayoutInfo[] {
    const out: SerpLayoutInfo[] = [];
    for (const e of this.engines()) {
      const p = this.pick(e);
      if (!p) continue;
      const m = this.meta.get(e);
      out.push({ engine: e, name: p.layout.name, version: p.layout.version, source: p.source, ...(m ? { checkedAt: m.checkedAt } : {}), stale: this.stale(e) });
    }
    return out;
  }

  /** The layout page an address belongs to (for checks and the settings page): the engine and its page, or null. */
  pageFor(url: string): { engine: string; page: SerpLayout['pages'][number] } | null {
    for (const l of this.list())
      for (const page of l.pages) {
        if (page.exclude && new RegExp(page.exclude).test(url)) continue;
        if (matchesAny(page.matches, url)) return { engine: l.engine, page };
      }
    return null;
  }

  private due(engine: string): boolean {
    const m = this.meta.get(engine);
    return !m || this.now() >= m.checkedAt + m.expires;
  }

  private save() {
    fs.mkdirSync(this.o.dir, { recursive: true });
    const tmp = `${this.metaFile}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(Object.fromEntries(this.meta)));
    fs.renameSync(tmp, this.metaFile);
  }

  /** Asks the repository for one engine's layout. 'fetched' (a newer one is in use), 'unchanged', or 'failed' (what is kept stays). */
  private async refresh(engine: string): Promise<'fetched' | 'unchanged' | 'failed'> {
    const f = this.o.fetch ?? fetch;
    const had = this.meta.get(engine);
    try {
      const res = await f(LAYOUT_URL(engine), { headers: { accept: 'application/json', ...(had?.etag && this.fetched.has(engine) ? { 'if-none-match': had.etag } : {}) }, signal: AbortSignal.timeout(30_000) });
      const t = this.now();
      if (res.status === 304) {
        this.meta.set(engine, { ...(had as Meta), checkedAt: t });
        return 'unchanged';
      }
      if (!res.ok) throw new Error(`${res.status}`);
      const text = await res.text();
      if (text.length > MAX_BYTES) throw new Error('too large');
      // A page that is not a layout (a "not found" page, a captive portal) is not an answer.
      const l = JSON.parse(text) as SerpLayout;
      const bad = layoutProblems(l);
      if (bad.length || l.engine !== engine) throw new Error(bad[0] ?? 'a layout of another engine');
      const hash = crypto.createHash('sha1').update(text).digest('hex').slice(0, 12);
      const same = this.fetched.get(engine)?.hash === hash;
      this.meta.set(engine, { checkedAt: t, etag: res.headers.get('etag') ?? undefined, expires: EXPIRES });
      if (same) return 'unchanged';
      fs.mkdirSync(this.o.dir, { recursive: true });
      fs.writeFileSync(this.file(engine), text);
      const before = this.pick(engine);
      this.fetched.set(engine, { layout: l, fetchedAt: t, etag: res.headers.get('etag') ?? undefined, hash });
      return before?.layout.version === this.pick(engine)?.layout.version && before?.source === this.pick(engine)?.source ? 'unchanged' : 'fetched';
    } catch (e) {
      console.error(`[serp] a layout could not be fetched (${engine}):`, (e as Error).message);
      // The next look is in an hour, not in four days.
      this.meta.set(engine, { ...(had ?? { expires: EXPIRES }), checkedAt: this.now() - EXPIRES + HOUR, expires: EXPIRES });
      return 'failed';
    }
  }

  /** Asks for the layouts that are due (all of them with `force`). */
  async update({ force = false } = {}): Promise<{ fetched: string[]; unchanged: string[]; failed: string[] }> {
    const out = { fetched: [] as string[], unchanged: [] as string[], failed: [] as string[] };
    for (const e of this.engines().filter((x) => force || this.due(x))) out[await this.refresh(e)].push(e);
    try {
      this.save();
    } catch {}
    if (out.fetched.length) this.o.changed?.();
    return out;
  }

  /** Looks now, and again every hour (what is due is fetched; a fetch that failed is tried again in an hour). */
  start() {
    if (this.timer) return;
    void this.update().catch(() => {});
    this.timer = setInterval(() => void this.update().catch(() => {}), HOUR);
    this.timer.unref?.();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}

// ---- what the Browser page is told ---------------------------------------------------------------------------------

export function stateOf(db: DB, layouts: SerpLayouts, settings: SerpSettings) {
  const l = listSites(db);
  return { settings, never: l.never, first: l.first, layouts: layouts.infos(), max: SERP_MAX_SITES };
}

