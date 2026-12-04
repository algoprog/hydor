// Remember what pages say, for the Browser page: the state of it and of each site, the switch of a site, a page's kept text, and
// Forget this page's text. Under /api/browser/browsing/, which agents are refused: they reach the pages read only through
// reading_search (ai-sites/tool.ts).
import { BROWSING_KEY } from '../../../shared/browser.ts';
import type { ReadCopy, ReadResult, ReadsSite, ReadsStatus } from '../../../shared/reads.ts';
import { HttpError } from '../../auth.ts';
import type { DB } from '../../db.ts';
import type { Deps } from '../../features/types.ts';
import { VECTOR_MODEL } from '../../memory/vectors.ts';
import { rememberablePage } from '../rememberable.ts';
import { browserOf } from '../session.ts';
import { readSwitch, readSwitches, setReadSwitch } from '../site-memory.ts';
import { hostOf, neverWhy, shippedNever } from './never.ts';
import { searchReads } from './search.ts';
import { clearReads, forgetRead, forgetReadOfUrl, readById, readsStatus, readText } from './store.ts';
import { readsPrefs } from './switch.ts';

export function readsState(db: DB): ReadsStatus {
  const p = readsPrefs(db);
  return {
    on: p.on,
    ...readsStatus(db, VECTOR_MODEL),
    never: { groups: shippedNever().groups.map((g) => ({ id: g.id, name: g.name, sites: g.hosts.length + (g.paths?.length ?? 0) })), added: p.never },
    sites: readSwitches(db),
  };
}

/** One site as the padlock popover shows it. A tab that is private or not a website has no switch to show. */
export function siteState(db: DB, url: string, priv = false): ReadsSite {
  const host = hostOf(url);
  const mine = host ? (readSwitch(db, host) ?? null) : null;
  const got = rememberablePage(db, { url, incognito: priv });
  if (got.ok) return { host, remembered: true, state: 'on', mine };
  const state = got.why === 'private' ? 'private' : got.why === 'page' ? 'page' : got.why === 'off' ? 'setting-off' : got.why === 'site' ? 'site-off' : got.why === 'never' ? 'never' : 'on';
  const group = got.why === 'never' ? got.group : (neverWhy(url, readsPrefs(db).never) ?? undefined);
  return { host, remembered: false, state, ...(group && got.why === 'never' ? { group } : {}), mine };
}

export interface ReadsRoutesDeps {
  /** Something was kept or forgotten: the pages ask again. */
  changed: () => void;
  /** All the page text was forgotten: the reader starts over (a page just read may be read again). */
  cleared?: () => void;
}

export function readsRoutes(d: Deps, o: ReadsRoutesDeps) {
  const { app, db } = d;
  const B = (req: { body?: unknown }) => (req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {});
  const readId = (req: { params: unknown }) => {
    const n = Number((req.params as { id: string }).id);
    if (!Number.isSafeInteger(n) || n <= 0) throw new HttpError(404, 'No such page');
    return n;
  };

  app.get('/api/browser/browsing/reads/status', async (): Promise<ReadsStatus> => readsState(db));

  /** The padlock popover's row: whether this page's site is remembered, and why not. */
  app.get('/api/browser/browsing/reads/site', async (req): Promise<ReadsSite> => {
    const q = req.query as { url?: string; tab?: string };
    const t = typeof q.tab === 'string' ? browserOf(BROWSING_KEY)?.tabs.find((x) => x.targetId === q.tab && !x.closed) : undefined;
    const url = t?.url ?? (typeof q.url === 'string' ? q.url : '');
    return siteState(db, url, !!t?.incognito);
  });

  /** A site's own switch: true, false, or null to go back to what the never list says. */
  app.put('/api/browser/browsing/reads/site', async (req) => {
    const b = B(req);
    if (typeof b.host !== 'string' || !hostOf(`https://${b.host}`)) throw new HttpError(400, 'host should be a site');
    if (b.on !== null && typeof b.on !== 'boolean') throw new HttpError(400, 'on should be true, false, or null to go back to the list');
    setReadSwitch(db, hostOf(`https://${b.host}`), b.on as boolean | null);
    o.changed();
    return readsState(db);
  });

  /** Pages found by what they said (the History panel's search; the address bar and the search box have their own routes). */
  app.get('/api/browser/browsing/reads', async (req): Promise<{ pages: ReadResult[] }> => {
    const q = String((req.query as { q?: string }).q ?? '').slice(0, 300);
    const limit = Math.min(50, Math.max(1, Math.round(Number((req.query as { limit?: string }).limit) || 20)));
    return { pages: (await searchReads(db, q, { limit })).map((f) => ({ id: f.id, url: f.url, title: f.title, readAt: f.readAt, line: f.line })) };
  });

  /** Forget all the page text: every passage, index row and vector goes, and the list of pages you asked to forget. The history stays. */
  app.delete('/api/browser/browsing/reads', async () => {
    const removed = clearReads(db);
    o.cleared?.();
    o.changed();
    return { ok: true, removed, ...readsState(db) };
  });

  /** A page's text as it was kept. */
  app.get('/api/browser/browsing/reads/:id', async (req): Promise<ReadCopy> => {
    const r = readById(db, readId(req));
    if (!r) throw new HttpError(404, 'No such page');
    return { read: { id: r.id, url: r.url, title: r.title, readAt: r.readAt, lang: r.lang }, text: readText(db, r.id) ?? '' };
  });

  /** Forget this page's text: it goes, and the page is not kept again. */
  app.delete('/api/browser/browsing/reads/:id', async (req) => {
    if (!forgetRead(db, readId(req))) throw new HttpError(404, 'No such page');
    o.changed();
    return { ok: true, ...readsState(db) };
  });

  /** The same by address, for a row of the History panel (a page that has no text kept is not kept either, from now on). */
  app.post('/api/browser/browsing/reads/forget', async (req) => {
    const url = B(req).url;
    if (typeof url !== 'string' || !url) throw new HttpError(400, 'url should be the page’s address');
    const had = forgetReadOfUrl(db, url);
    o.changed();
    return { ok: true, had, ...readsState(db) };
  });
}
