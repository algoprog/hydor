// The AI chat sites of your own browsing, for the Browser page: each site's two switches and its canary, Add what Hydor
// knows, and the chats kept (which Keep reads from the tab in front, keep.ts). Under /api/browser/browsing/, which agents
// are refused: they reach the chats kept only through reading_search.
import path from 'node:path';
import { chatSiteName, REMEMBER_MAX, type AiChatFull, type AiChatList } from '../../../shared/ai-chats.ts';
import type { AiSitesStatus, AiSiteStatus } from '../../../shared/ai-sites.ts';
import { BROWSING_KEY } from '../../../shared/browser.ts';
import { HttpError } from '../../auth.ts';
import { config } from '../../config.ts';
import type { DB } from '../../db.ts';
import type { Deps } from '../../features/types.ts';
import { secretIn } from '../../memory/secrets.ts';
import { addEntry, memoryOn } from '../../memory/store.ts';
import { noteProjects } from '../local-match.ts';
import { browserOf } from '../session.ts';
import type { Tab } from '../tab.ts';
import { dropMutes } from '../seen/store.ts';
import { aiSwitches, dropSiteMemory, setAiSwitches } from '../site-memory.ts';
import { AiAdapters } from './adapters.ts';
import { giveInsert, givePreview, type GiveDeps } from './give.ts';
import { detailsOf, forgetHealth, healthOf } from './health.ts';
import { AiKeeper } from './keep.ts';
import { chatCount, clearChats, forgetChat, getChat, listChats, searchChats } from './store.ts';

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
  const status = (): AiSitesStatus => ({ sites: siteStatus(db, adapters), blockMax: o.blockMax(), chats: chatCount(db) });
  /** The chats or a canary changed: the pages ask again. */
  const news = () => d.broadcast({ t: 'feature', id: 'ai-sites', data: {} });
  const keeper = new AiKeeper({ db, adapters: () => adapters.list(), active: () => browserOf(BROWSING_KEY)?.active ?? undefined, changed: news });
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
    news();
    return status();
  });

  // ---- the chats kept ----

  const chatId = (req: { params: unknown }) => {
    const n = Number((req.params as { id: string }).id);
    if (!Number.isSafeInteger(n) || n <= 0) throw new HttpError(404, 'No such chat');
    return n;
  };

  app.get('/api/browser/browsing/ai-chats', async (req): Promise<AiChatList> => {
    const q = req.query as { q?: string; site?: string; before?: string };
    const site = q.site ? String(q.site) : undefined;
    if (q.q?.trim()) return { chats: await searchChats(db, String(q.q).slice(0, 500), { site, limit: 50 }), total: chatCount(db) };
    const before = Number(q.before);
    return { ...listChats(db, { site, ...(before > 0 ? { before } : {}) }), total: chatCount(db) };
  });

  app.get('/api/browser/browsing/ai-chats/:id', async (req): Promise<AiChatFull> => {
    const c = getChat(db, chatId(req));
    if (!c) throw new HttpError(404, 'No such chat');
    return { ...c, projects: noteProjects(db) };
  });

  app.delete('/api/browser/browsing/ai-chats/:id', async (req) => {
    if (!forgetChat(db, chatId(req))) throw new HttpError(404, 'No such chat');
    keeper.forgot();
    news();
    return { ok: true, chats: chatCount(db) };
  });

  /** Remember this: a note of the words you picked from a chat, saved as your own, with where it came from. */
  app.post('/api/browser/browsing/ai-chats/:id/remember', async (req) => {
    const c = getChat(db, chatId(req));
    if (!c) throw new HttpError(404, 'No such chat');
    const body = B(req);
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) throw new HttpError(400, 'Write what to remember');
    if (text.length > REMEMBER_MAX) throw new HttpError(400, `A note can be ${REMEMBER_MAX} characters at most`);
    const secret = secretIn(text);
    if (secret) throw new HttpError(400, `That looks like it holds a secret (${secret}): take it out first`);
    if (!memoryOn(db)) throw new HttpError(409, 'Memory is off');
    const scope = body.scope === undefined || body.scope === 'global' ? 'global' : 'repo';
    const key = scope === 'repo' ? String(body.scope) : '';
    if (scope === 'repo' && !noteProjects(db).some((p) => p.key === key)) throw new HttpError(400, 'No such project');
    const i = Number(body.message);
    const at = (Number.isInteger(i) ? c.messages[i]?.at : undefined) ?? c.chat.updatedAt;
    const when = new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
    const note = addEntry(db, { scope, scopeKey: key, text }, { source: 'user', why: `From a ${chatSiteName(c.chat.site.replace(/-export$/, ''))} chat on ${when}` });
    return { ok: true, id: note.id };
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
    // What was marked Not useful there (You've seen this before) is site data too.
    dropMutes(db, { site: host });
    o.changed();
    return status();
  });

  return {
    adapters,
    keeper,
    /** Looks for newer adapters, once a site has a switch on, and keeps what is in front while a site keeps its chats. */
    start() {
      if (anySwitchOn(db, adapters)) adapters.start();
      // Past their two years even with every switch off.
      if (adapters.list().some((a) => aiSwitches(db, a.hosts[0]).keep) || chatCount(db)) keeper.start();
    },
    stop: () => {
      adapters.stop();
      keeper.stop();
    },
    /** Clear browsing data → AI chats: all of them, or those that changed since `since`. */
    clear(since?: number): number {
      const n = clearChats(db, since);
      keeper.clearedNow(browserOf(BROWSING_KEY)?.tabs ?? []);
      news();
      return n;
    },
  };
}
