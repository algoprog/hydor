// The routes of clean search results and of the site tweaks' shared machinery (under /api/browser/browsing/, which agents are refused:
// what you hide from search results, and which sites have tweaks, are yours). The lists, the layouts and the switches are
// serp.ts's and tweaks-index.ts's; this is the HTTP side, and the hub that tells the desktop app when anything changed.
import type { FastifyRequest } from 'fastify';
import path from 'node:path';
import type { BrowsingPrefs } from '../../shared/browser.ts';
import { normalizeSite, patternCoversSite, SERP_DEFAULTS, type SerpMode } from '../../shared/serp.ts';
import type { TweakHealthReport, TweakInfo } from '../../shared/tweaks.ts';
import { HttpError } from '../auth.ts';
import { config } from '../config.ts';
import type { DB } from '../db.ts';
import { tellDesktop, type ToDesktop } from '../desktop.ts';
import type { Deps } from '../features/types.ts';
import { exportSites, listSites, putSites, readSites, removeSite, SerpLayouts, sitesMap, stateOf } from './serp.ts';
import { activeTweaks, buildIndex } from './tweaks-index.ts';
import { layoutStale, recordHealth, staleRules } from './tweaks-health.ts';

const B = (req: FastifyRequest) => (req.body ?? {}) as Record<string, any>;
const P = (req: FastifyRequest) => req.params as Record<string, string>;

/**
 * What tells the desktop app about the index: its layouts (the app's own and fetched ones), and a `push` that sends the index as it is now.
 * One for the server; a test makes its own with a fake `tell`.
 */
export class TweaksHub {
  readonly layouts: SerpLayouts;
  private started = false;

  constructor(
    private db: DB,
    /** Your settings as they are now (browsing.ts's browsingPrefs). */
    private prefs: () => BrowsingPrefs,
    private tell: (m: ToDesktop) => boolean = tellDesktop,
    o: { dir?: string; fetch?: typeof fetch; shippedDir?: string; now?: () => number } = {},
  ) {
    this.layouts = new SerpLayouts({ dir: o.dir ?? path.join(config.dataDir, 'serp-layouts'), fetch: o.fetch, shippedDir: o.shippedDir, now: o.now, changed: () => this.push() });
    this.layouts.stale = (engine) => layoutStale(this.db, engine);
  }

  /** The index as it is now, sent to the app. */
  push(): boolean {
    return this.tell(buildIndex({ prefs: this.prefs(), layouts: this.layouts.list(), sites: sitesMap(this.db) }));
  }

  /** Once your browser has started: the index goes to the app, and the layouts are looked at (and again every hour). With no app to take them, nothing is fetched. */
  start() {
    if (!this.push() || this.started) return;
    this.started = true;
    this.layouts.start();
  }

  stop() {
    this.layouts.stop();
    this.started = false;
  }
}

/** What the shared list and counts need of the tweaks of your own (tweaks-routes.ts, Change this site…). */
export interface YourTweaks {
  /** Every one, on or off, with its name and words. */
  list(): TweakInfo[];
  /** The helper model that writes them. */
  writer(): { model: string; again: string; local: boolean };
  /** Throws (409) for a request that names a private tab. */
  refuse(req: FastifyRequest): void;
}

/** `prefs` and `setPrefs` are browsing.ts's browsingPrefs and setBrowsingPrefs (passed, so the two files do not import each other). */
export function serpRoutes(d: Deps, hub: TweaksHub, prefs: (db: DB) => BrowsingPrefs, setPrefs: (db: DB, patch: Record<string, unknown>) => BrowsingPrefs, yours?: YourTweaks) {
  const { app, db } = d;
  const state = () => stateOf(db, hub.layouts, prefs(db).serp);

  // ---- clean search results ----

  app.get('/api/browser/browsing/serp', async () => state());

  app.put('/api/browser/browsing/serp', async (req) => {
    const b = B(req);
    const known = Object.keys(SERP_DEFAULTS);
    const bad = Object.keys(b).find((k) => !known.includes(k));
    if (bad) throw new HttpError(400, `${bad} is not a search result setting (${known.join(', ')})`);
    setPrefs(db, { serp: b });
    hub.push();
    return state();
  });

  /** Adds one site (`site`) or many (`text`, one per line: a uBlacklist match pattern such as *://*.example.com/* is read as its site) to a list. A site is in one list at most. */
  app.post('/api/browser/browsing/serp/sites', async (req) => {
    const b = B(req);
    const mode = b.mode as SerpMode;
    if (mode !== 'never' && mode !== 'first') throw new HttpError(400, 'Say which list: mode "never" or "first"');
    let sites: string[];
    let skipped = 0;
    if (typeof b.text === 'string') {
      if (b.text.length > 2_000_000) throw new HttpError(400, 'That text is too long to read');
      ({ sites, skipped } = readSites(b.text));
      if (!sites.length) throw new HttpError(400, skipped ? `None of the ${skipped} lines is a site` : 'There is no site in that text');
    } else {
      const s = normalizeSite(String(b.site ?? '').replace(/^[a-z]+:\/\//i, '').replace(/[/?#].*$/, ''));
      if (!s) throw new HttpError(400, 'Send a site, like example.com');
      sites = [s];
    }
    const added = putSites(db, sites, mode);
    hub.push();
    return { added, skipped, ...state() };
  });

  app.delete('/api/browser/browsing/serp/sites/:site', async (req) => {
    const removed = removeSite(db, decodeURIComponent(P(req).site));
    if (removed) hub.push();
    return { removed, ...state() };
  });

  /** A list as text, one site per line (what Export gives). */
  app.get('/api/browser/browsing/serp/export', async (req) => {
    const mode = String((req.query as Record<string, unknown>).mode ?? '');
    if (mode !== 'never' && mode !== 'first') throw new HttpError(400, 'Say which list: mode=never or mode=first');
    return { text: exportSites(db, mode) };
  });

  app.get('/api/browser/browsing/serp/layouts', async () => ({ layouts: hub.layouts.infos() }));

  /** Asks the repository for newer layouts now (Update now). */
  app.post('/api/browser/browsing/serp/layouts/update', async () => {
    const result = await hub.layouts.update({ force: true });
    return { result, layouts: hub.layouts.infos() };
  });

  // ---- site tweaks: the shared machinery ----

  /**
   * Your own tweaks (on or off) and whatever else is running, with the switches; for one site with `host` (the padlock's popover). Each
   * has the rules that have stopped matching.
   */
  app.get('/api/browser/browsing/tweaks', async (req) => {
    yours?.refuse(req);
    const asked = String((req.query as Record<string, unknown>).host ?? '').trim();
    const host = normalizeSite(asked.replace(/:\d+$/, ''));
    const p = prefs(db);
    const all: TweakInfo[] = (yours?.list() ?? []).slice();
    const listed = new Set(all.map((t) => t.id));
    for (const t of activeTweaks()) if (!listed.has(t.id)) all.push({ id: t.id, source: t.source, matches: t.matches, rules: t.rules.length, stale: staleRules(db, t.id) });
    // What clean search results does in an engine's results pages counts as that site's tweaks too: the padlock's switch turns it off there.
    const kinds = (sitesMap(db).size ? 1 : 0) + (p.serp.hideAi ? 1 : 0) + (p.serp.hideSponsored ? 1 : 0);
    if (kinds) for (const l of hub.layouts.list()) all.push({ id: `serp:${l.engine}`, source: 'serp', matches: l.pages.flatMap((g) => g.matches), rules: kinds, stale: layoutStale(db, l.engine) ? [0] : [] });
    return {
      on: p.siteTweaks,
      offSites: p.tweaksOffSites,
      ...(host ? { siteOn: !p.tweaksOffSites.some((s) => host === s || host.endsWith(`.${s}`)) } : {}),
      tweaks: asked ? all.filter((t) => !!host && t.matches.some((m) => patternCoversSite(m, host))) : all,
      ...(yours ? { writer: yours.writer() } : {}),
    };
  });

  /** What tabs counted (numbers only), as the desktop app hands them on; the same as its message. */
  app.post('/api/browser/browsing/tweaks/health', async (req) => {
    yours?.refuse(req);
    const reports = B(req).reports as TweakHealthReport[] | undefined;
    if (!Array.isArray(reports)) throw new HttpError(400, 'Send reports: a list of { id, rule, counts }');
    return { recorded: recordHealth(db, reports) };
  });
}
