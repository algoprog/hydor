// The routes of Change this site… (under /api/browser/browsing/tweaks, which agents are refused, as all of your own browsing is). A private
// tab has none of it: every route that names one answers 409, so no map of it is taken, nothing of it is sent and no row is written for
// it. The list of tweaks and the counts are in serp-routes.ts, which the shared machinery of site tweaks lives in; `tweakRoutes` returns
// what that list needs of the tweaks here.
//   POST   /api/browser/browsing/tweaks/write      { tab, url, words, map, picked?, replace? } or { tab, retry } → TweakWritten
//   POST   /api/browser/browsing/tweaks/draft      { tab, url, rules, replace? } → { draft }: a picked part, without a model
//   POST   /api/browser/browsing/tweaks            { tab, draft } → { tweak }: Keep
//   GET    /api/browser/browsing/tweaks/:id        { tweak }
//   PATCH  /api/browser/browsing/tweaks/:id        { enabled?, name? } → { tweak }
//   DELETE /api/browser/browsing/tweaks/:id        → { removed }
//   POST   /api/browser/browsing/tweaks/:id/rewrite { tab, map } → TweakWritten: Write it again
import crypto from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import { BROWSING_KEY } from '../../shared/browser.ts';
import { matchesAny } from '../../shared/serp.ts';
import { cleanPageMap, type PageMap } from '../../shared/tweak-map.ts';
import { TWEAK_CALLS, TWEAK_WORDS_MAX, type StoredRule, type TweakDraft, type TweakWritten } from '../../shared/tweaks.ts';
import { HttpError } from '../auth.ts';
import type { Deps } from '../features/types.ts';
import { browserOf } from './session.ts';
import type { YourTweaks } from './serp-routes.ts';
import { staleRules } from './tweaks-health.ts';
import { registerTweakSource } from './tweaks-index.ts';
import { addTweak, changeTweak, compiledTweaks, compileRules, deleteTweak, getTweak, listTweaks, replaceTweak, siteMatch, tweakName, type TweakIn } from './tweaks.ts';
import { askHelper, writerInfo, writerName, writeTweak, type WriteAsk } from './tweaks-write.ts';

/** What these routes need of your browser (a stand-in in tests). */
export interface TweakRouteEnv {
  /** One of your tabs, or undefined. */
  tab(id: string): { url: string; private: boolean } | undefined;
  ask: WriteAsk;
  model(strong: boolean): string;
  now?: () => number;
}

const realEnv = (d: Deps): TweakRouteEnv => ({
  tab: (id) => {
    const t = browserOf(BROWSING_KEY)?.tabs.find((x) => x.targetId === id && !x.closed);
    return t ? { url: t.url, private: t.incognito } : undefined;
  },
  ask: askHelper(d.db),
  model: (strong) => writerName(d.db, strong),
});

/** A press of Make the change (or Write it again), kept for its second call. */
interface Press {
  tab: string;
  url: string;
  words: string;
  map: PageMap;
  matches: string[];
  replace?: string;
  previous?: StoredRule[];
  /** The words the draft keeps, when they are not those sent (a picked part written again keeps none). */
  kept?: string;
  tried: StoredRule[];
  calls: number;
  at: number;
}
const PRESS_MS = 10 * 60_000;
const PRESSES = 40;

const B = (req: FastifyRequest) => (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
const Q = (req: FastifyRequest) => (req.query ?? {}) as Record<string, unknown>;
const P = (req: FastifyRequest) => req.params as Record<string, string>;

const originOf = (url: string): string => {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.origin : '';
  } catch {
    return '';
  }
};

/** Refuses a request that names a private tab, whatever it asks. */
export function refusePrivate(tabs: Pick<TweakRouteEnv, 'tab'>, req: FastifyRequest): void {
  const id = B(req).tab ?? Q(req).tab;
  if (typeof id === 'string' && tabs.tab(id)?.private) throw new HttpError(409, 'Site tweaks cannot be changed from a private tab: nothing is read, sent or kept there');
}

export function tweakRoutes(d: Deps, hub: { push(): boolean }, env: TweakRouteEnv = realEnv(d)): YourTweaks {
  const { app, db } = d;
  const presses = new Map<string, Press>();
  const now = () => (env.now ?? Date.now)();
  registerTweakSource('yours', () => compiledTweaks(db));

  /** The tab a route is about: it must be one of yours, not private, showing a web page. */
  const tabOf = (req: FastifyRequest) => {
    refusePrivate(env, req);
    const id = B(req).tab;
    if (typeof id !== 'string' || !id) throw new HttpError(400, 'Send the tab it is about');
    const t = env.tab(id);
    if (!t) throw new HttpError(404, 'No such tab');
    if (!originOf(t.url)) throw new HttpError(409, 'This tab shows no web page');
    return { id, url: t.url };
  };

  /** The address a request speaks of must be the tab's page's, by its site. */
  const pageOf = (req: FastifyRequest, tab: { url: string }) => {
    const url = typeof B(req).url === 'string' ? (B(req).url as string) : tab.url;
    if (originOf(url) !== originOf(tab.url)) throw new HttpError(409, 'The tab is on another page now: try again');
    return url;
  };

  const mapOf = (req: FastifyRequest, url: string): PageMap => {
    const b = B(req);
    const picked = b.picked as { selector?: unknown; chain?: unknown } | undefined;
    const raw = b.map && typeof b.map === 'object' ? { ...(b.map as object), ...(picked ? { picked: picked.chain, pickedSelector: picked.selector } : {}) } : null;
    const map = cleanPageMap(raw);
    if (!map) throw new HttpError(400, 'Send the map of the page');
    if (map.host !== new URL(url).host.toLowerCase()) throw new HttpError(409, 'That map is of another site: try again');
    return map;
  };

  /** Asks the model once for a press, and answers with the draft. */
  async function call(id: string, p: Press): Promise<TweakWritten> {
    const strong = p.calls > 0;
    p.calls++;
    const model = env.model(strong);
    let out;
    try {
      out = await writeTweak({ words: p.words, map: p.map, previous: p.previous, tried: strong ? p.tried : undefined, strong }, env.ask);
    } catch (e) {
      presses.delete(id);
      throw e;
    }
    p.tried = out.rules;
    const draft: TweakDraft | null = out.rules.length ? { name: out.name, source: 'words', words: p.kept ?? p.words, matches: p.matches, rules: out.rules, compiled: out.compiled, ...(p.replace ? { replace: p.replace } : {}) } : null;
    return { draft, calls: p.calls, press: id, model, dropped: out.dropped, ...(out.cannot ? { cannot: out.cannot } : {}) };
  }

  function press(p: Omit<Press, 'calls' | 'at' | 'tried'>): Promise<TweakWritten> {
    for (const [k, v] of presses) if (now() - v.at > PRESS_MS || presses.size >= PRESSES) presses.delete(k);
    const id = crypto.randomUUID();
    const full: Press = { ...p, calls: 0, at: now(), tried: [] };
    presses.set(id, full);
    return call(id, full);
  }

  /** The tweak a draft replaces, which has to be for this page's site. */
  const replaced = (id: unknown, url: string) => {
    if (id === undefined || id === null) return undefined;
    const t = typeof id === 'string' ? getTweak(db, id) : null;
    if (!t) throw new HttpError(404, 'That tweak is gone');
    if (!matchesAny(t.matches, url)) throw new HttpError(409, 'That tweak is for another site');
    return t;
  };

  app.post('/api/browser/browsing/tweaks/write', async (req): Promise<TweakWritten> => {
    const tab = tabOf(req);
    const b = B(req);
    if (b.retry !== undefined) {
      const p = typeof b.retry === 'string' ? presses.get(b.retry) : undefined;
      if (!p || p.tab !== tab.id || now() - p.at > PRESS_MS) throw new HttpError(400, 'That press is over: press Make the change again');
      if (p.calls >= TWEAK_CALLS) throw new HttpError(400, 'That press has had its two calls');
      if (originOf(p.url) !== originOf(tab.url)) throw new HttpError(409, 'The tab is on another page now: try again');
      return call(b.retry as string, p);
    }
    const url = pageOf(req, tab);
    const words = typeof b.words === 'string' ? b.words.trim() : '';
    if (!words) throw new HttpError(400, 'Say what should change');
    if (words.length > TWEAK_WORDS_MAX) throw new HttpError(400, `Say it in at most ${TWEAK_WORDS_MAX} characters`);
    const map = mapOf(req, url);
    const old = replaced(b.replace, url);
    return press({ tab: tab.id, url, words, map, matches: old?.matches ?? [siteMatch(url)!], ...(old ? { replace: old.id } : {}) });
  });

  app.post('/api/browser/browsing/tweaks/:id/rewrite', async (req): Promise<TweakWritten> => {
    const tab = tabOf(req);
    const url = pageOf(req, tab);
    const old = replaced(P(req).id, url)!;
    const map = mapOf(req, url);
    // A picked part has no words of its own: what its rules are about is what is asked for.
    const words = old.words || `Hide: ${old.rules.map((r) => r.what).filter(Boolean).join(', ') || old.name}`;
    // What is kept is what was first asked (nothing, for a picked part).
    return press({ tab: tab.id, url, words, kept: old.words, map, matches: old.matches, replace: old.id, previous: old.rules });
  });

  /** A part picked on the page, as a draft: no model is asked. */
  app.post('/api/browser/browsing/tweaks/draft', async (req): Promise<{ draft: TweakDraft }> => {
    const tab = tabOf(req);
    const url = pageOf(req, tab);
    const b = B(req);
    const c = compileRules(b.rules);
    if (c.problems.length || !c.rules.length) throw new HttpError(400, `That part cannot be hidden: ${c.problems[0] ?? 'there is no rule'}`);
    if (c.rules.some((r) => r.kind !== 'hide')) throw new HttpError(400, 'A picked part is hidden: send hide rules');
    const old = replaced(b.replace, url);
    const parts = c.rules.map((r) => r.what).filter(Boolean).join(', ');
    return { draft: { name: tweakName(parts ? `Hide ${parts}` : '', '', c.rules), source: 'picker', words: '', matches: old?.matches ?? [siteMatch(url)!], rules: c.rules, compiled: c.compiled, ...(old ? { replace: old.id } : {}) } };
  });

  /** Keep: the draft that was tried becomes a tweak (or takes the place of the one it was written for). */
  app.post('/api/browser/browsing/tweaks', async (req) => {
    const tab = tabOf(req);
    const draft = B(req).draft as (TweakIn & { replace?: unknown }) | undefined;
    if (!draft || typeof draft !== 'object') throw new HttpError(400, 'Send the draft to keep');
    const old = replaced(draft.replace, tab.url);
    const matches = old?.matches ?? draft.matches;
    // What is kept is for the site of the tab it was tried on.
    if (!Array.isArray(matches) || !matches.some((m) => typeof m === 'string' && matchesAny([m], tab.url))) throw new HttpError(409, 'That draft is not for the page this tab shows');
    const tweak = old ? replaceTweak(db, old.id, { ...draft, matches }) : addTweak(db, { ...draft, matches });
    hub.push();
    return { tweak };
  });

  app.get('/api/browser/browsing/tweaks/:id', async (req) => {
    refusePrivate(env, req);
    const tweak = getTweak(db, P(req).id);
    if (!tweak) throw new HttpError(404, 'That tweak is gone');
    return { tweak };
  });

  app.patch('/api/browser/browsing/tweaks/:id', async (req) => {
    refusePrivate(env, req);
    const tweak = changeTweak(db, P(req).id, B(req));
    hub.push();
    return { tweak };
  });

  app.delete('/api/browser/browsing/tweaks/:id', async (req) => {
    refusePrivate(env, req);
    const removed = deleteTweak(db, P(req).id);
    if (removed) hub.push();
    return { removed };
  });

  return {
    list: () => listTweaks(db).map((t) => ({ id: t.id, source: t.source, matches: t.matches, rules: t.rules.length, stale: staleRules(db, t.id), name: t.name, words: t.words, enabled: t.enabled })),
    writer: () => writerInfo(db),
    refuse: (req) => refusePrivate(env, req),
  };
}
