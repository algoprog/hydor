// You've seen this before (docs/plans/browser-features/3-memory-forms.md), on a tab of your own browsing:
//   POST /api/browser/browsing/seen/match   { tab }                      what of your things is close to the tab's page (the server
//                                                                        reads the tab itself; the page sends nothing)
//   POST /api/browser/browsing/seen/mute    { tab, source, ref, path? }  Not useful: this match never shows again on this site
//   POST /api/browser/browsing/seen/opened  { tab, source }              a match was opened (counted, nothing more)
//   GET  /api/browser/browsing/seen/stats                                counts of what was shown, opened and marked
//   GET  /api/browser/browsing/seen/sites                                the sites with a switch of their own
//   PUT  /api/browser/browsing/seen/sites   { host, on, tab? }           the chip on or off for a site (on: even where the never list says no)
// All are yours alone (agents are refused /api/browser/browsing/), and a private tab answers 409. Nothing here calls a model, touches
// the network or records that a note was used.
import type { FastifyRequest } from 'fastify';
import { SEEN_SOURCES, type SeenSource, type SeenStats } from '../../../shared/seen.ts';
import { HttpError } from '../../auth.ts';
import type { DB } from '../../db.ts';
import type { Deps } from '../../features/types.ts';
import { ownTabs, readingTab } from '../reading/job.ts';
import { hostOf } from '../reads/never.ts';
import { setSeenSwitch } from '../site-memory.ts';
import { dropMutes, mute, muteKey, record, stats } from './store.ts';
import type { SeenWatch, WatchTab } from './watch.ts';

const B = (req: FastifyRequest) => (req.body ?? {}) as Record<string, unknown>;
const str = (v: unknown, name: string): string => {
  if (typeof v !== 'string' || !v) throw new HttpError(400, `Send ${name}`);
  return v;
};
const sourceOf = (v: unknown): SeenSource => {
  if (!SEEN_SOURCES.includes(v as SeenSource)) throw new HttpError(400, `source: one of ${SEEN_SOURCES.join(', ')}`);
  return v as SeenSource;
};

export function seenRoutes(d: Pick<Deps, 'app' | 'db'>, watch: SeenWatch, tabs: () => readonly WatchTab[] = ownTabs as unknown as () => WatchTab[]) {
  const { app, db } = d;
  const base = '/api/browser/browsing/seen';
  const tabOf = (id: unknown) => readingTab<WatchTab>(str(id, 'tab'), tabs());

  app.post(`${base}/match`, async (req) => {
    const tab = tabOf(B(req).tab);
    const r = await watch.matchNow(tab.targetId);
    return { matches: r?.matches ?? [], site: r?.site ?? hostOf(tab.url) };
  });

  app.post(`${base}/mute`, async (req) => {
    const tab = tabOf(B(req).tab);
    const source = sourceOf(B(req).source);
    const ref = str(B(req).ref, 'ref');
    const path = typeof B(req).path === 'string' ? (B(req).path as string) : undefined;
    const site = hostOf(tab.url);
    if (!site) throw new HttpError(400, 'This page has no site');
    const { silenced } = mute(db, site, source, muteKey({ source, ref, path }));
    record(db, source, 'dismissed');
    watch.acted(tab.targetId);
    // The chip is looked at again with what is left (and goes with a site turned off).
    if (silenced) watch.recheck();
    else await watch.refresh(tab.targetId);
    return { silenced, site };
  });

  app.post(`${base}/opened`, async (req) => {
    const tab = tabOf(B(req).tab);
    record(db, sourceOf(B(req).source), 'opened');
    watch.acted(tab.targetId);
    return { ok: true };
  });

  app.get(`${base}/stats`, async (): Promise<SeenStats> => stats(db));

  app.get(`${base}/sites`, async () => ({ sites: stats(db).sites }));
  app.put(`${base}/sites`, async (req) => {
    // A private tab keeps nothing, so its site is not written down.
    if (B(req).tab !== undefined) tabOf(B(req).tab);
    const host = hostOf(`https://${str(B(req).host, 'host').trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, '')}`);
    if (!host) throw new HttpError(400, 'host: a site, such as example.com');
    const on = B(req).on;
    if (on !== true && on !== false && on !== null) throw new HttpError(400, 'on: true, false, or null for as the never list says');
    setSeenSwitch(db, host, on);
    watch.recheck();
    return { sites: stats(db).sites };
  });
}

/** The sites' data went (cookies and site data cleared, or the history for a time range): the pairs marked Not useful there go too. */
export function forgetSeen(db: DB, o: { site?: string; since?: number } = {}) {
  dropMutes(db, o);
}
