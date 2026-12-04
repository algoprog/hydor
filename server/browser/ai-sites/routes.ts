// The AI chat sites of your own browsing, for the Browser page: each site's two switches and its canary, and Add what Hydor
// knows. Under /api/browser/browsing/, which agents are refused.
import path from 'node:path';
import type { AiSitesStatus, AiSiteStatus } from '../../../shared/ai-sites.ts';
import { BROWSING_KEY } from '../../../shared/browser.ts';
import { HttpError } from '../../auth.ts';
import { config } from '../../config.ts';
import type { DB } from '../../db.ts';
import type { Deps } from '../../features/types.ts';
import { browserOf } from '../session.ts';
import type { Tab } from '../tab.ts';
import { aiSwitches, dropSiteMemory, setAiSwitches } from '../site-memory.ts';
import { AiAdapters } from './adapters.ts';
import { giveInsert, givePreview, type GiveDeps } from './give.ts';
import { detailsOf, forgetHealth, healthOf } from './health.ts';

export interface AiSiteRoutesDeps {
  /** The most characters a block may have (Browser settings). */
  blockMax: () => number;
  /** The app is told which sites have the right-click entry. */
  changed: () => void;
  adapters?: AiAdapters;
}

export function siteStatus(db: DB, adapters: AiAdapters): AiSiteStatus[] {
  return adapters.list().map((a) => ({
    id: a.id,
    name: a.name,
    host: a.hosts[0],
    hosts: a.hosts,
    version: a.version,
    verified: a.verified,
    ...aiSwitches(db, a.hosts[0]),
    health: healthOf(db, a),
    details: detailsOf(db, a),
  }));
}

/** The hosts where a right-click in the message box offers Add what Hydor knows. */
export const giveHosts = (db: DB, adapters: AiAdapters) => adapters.list().filter((a) => aiSwitches(db, a.hosts[0]).give).flatMap((a) => a.hosts);

export const anySwitchOn = (db: DB, adapters: AiAdapters) =>
  adapters.list().some((a) => {
    const s = aiSwitches(db, a.hosts[0]);
    return s.keep || s.give;
  });

export function makeAdapters(changed: () => void): AiAdapters {
  return new AiAdapters({ dir: path.join(config.dataDir, 'browser', 'ai-sites'), changed });
}

export function aiSiteRoutes(d: Deps, o: AiSiteRoutesDeps) {
  const { app, db } = d;
  const adapters = o.adapters ?? makeAdapters(o.changed);
  const B = (req: { body?: unknown }) => (req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {});
  const status = (): AiSitesStatus => ({ sites: siteStatus(db, adapters), blockMax: o.blockMax() });
  const tabOf = (v: unknown): Tab => {
    const t = typeof v === 'string' ? browserOf(BROWSING_KEY)?.tabs.find((x) => x.targetId === v && !x.closed) : undefined;
    if (!t) throw new HttpError(404, 'No such tab');
    if (t.incognito) throw new HttpError(409, 'Nothing runs in a private tab');
    return t;
  };
  const give: GiveDeps = { db, adapters: () => adapters.list(), max: o.blockMax };
  // A tab is acted on as it is: one put to sleep has no page to read.
  const awake = (t: Tab) => {
    if (t.asleep) throw new HttpError(409, 'The tab is asleep: open it first');
    return t;
  };

  app.get('/api/browser/browsing/ai-sites/status', async () => status());

  app.put('/api/browser/browsing/ai-sites/:site', async (req) => {
    const a = adapters.get(decodeURIComponent((req.params as { site: string }).site));
    if (!a) throw new HttpError(404, 'No such site');
    const body = B(req);
    const patch: { keep?: boolean; give?: boolean } = {};
    for (const k of ['keep', 'give'] as const) {
      if (body[k] === undefined) continue;
      if (typeof body[k] !== 'boolean') throw new HttpError(400, `${k} should be true or false`);
      patch[k] = body[k] as boolean;
    }
    const was = aiSwitches(db, a.hosts[0]);
    setAiSwitches(db, a.hosts[0], patch);
    // Turning Keep off and on again starts its canary again.
    if (patch.keep !== undefined && patch.keep !== was.keep) forgetHealth(db, a);
    o.changed();
    return status();
  });

  app.post('/api/browser/browsing/ai-sites/give/preview', async (req) => {
    const body = B(req);
    if (body.project !== undefined && typeof body.project !== 'string') throw new HttpError(400, 'project should be a project’s key');
    return givePreview(give, awake(tabOf(body.tab)), { project: body.project as string | undefined });
  });

  app.post('/api/browser/browsing/ai-sites/give/insert', async (req) => {
    const body = B(req);
    return giveInsert(give, awake(tabOf(body.tab)), { text: body.text as string });
  });

  /** A site's data was deleted: its switches go with it. */
  app.post('/api/browser/browsing/site-memory/forget', async (req) => {
    const host = B(req).host;
    if (typeof host !== 'string' || !host.trim()) throw new HttpError(400, 'host should be a site');
    dropSiteMemory(db, host);
    o.changed();
    return status();
  });

  return {
    adapters,
    /** Looks for newer adapters, once a site has a switch on. */
    start() {
      if (anySwitchOn(db, adapters)) adapters.start();
    },
    stop: () => adapters.stop(),
  };
}
