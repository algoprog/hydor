// The watches' routes, under /api/browser/browsing/, which agents are refused: a watched page and what you want to hear
// about it are your own browsing. Picking a part works in one of your tabs, so it needs the desktop app; the list, its
// log and its switches work from a phone too.
import type { FastifyRequest } from 'fastify';
import { BROWSING_KEY } from '../../../shared/browser.ts';
import { WATCH_MAX_ACTIVE, WATCH_MAX_EVERY, WATCH_MAX_PER_HOST, WATCH_MIN_EVERY, WATCH_DEFAULT_EVERY, WATCH_VALUE_MAX, type Watch, type WatchLocator, type WatchMode, type WatchUntil } from '../../../shared/watch.ts';
import { parseCondition } from '../../../shared/watch-rules.ts';
import { HttpError } from '../../auth.ts';
import type { Deps } from '../../features/types.ts';
import { requireDesktop } from '../browsing.ts';
import { browserOf } from '../session.ts';
import { pageText, partLocator, quoteLocator, elText, locate, cssPath, readDoc } from './dom.ts';
import { spacing, type Runner } from './runner.ts';
import { LoadFailed, loadPage } from './load.ts';
import { ownThere } from './index.ts';
import { PICK_ATTR, pickScript, type PickAnswer, type PickAsk } from './pick-page.ts';
import { forgetProduct } from './prices.ts';
import { pickedProduct, productState } from './products.ts';
import { productOfHtml } from '../../web/product-data.ts';
import { activeCount, checksOf, freshRun, getWatch, hostOfWatch, insertWatch, listWatches, removeWatch, saveWatch, type Stored } from './store.ts';
import { trialCheck, type TrialEnv } from './trial.ts';

const P = (req: FastifyRequest) => req.params as Record<string, string>;
const B = (req: FastifyRequest) => (req.body ?? {}) as Record<string, unknown>;

const str = (v: unknown, name: string, max: number, empty = false): string => {
  if (typeof v !== 'string' || (!empty && !v.trim())) throw new HttpError(400, `Send ${name} as text`);
  return v.slice(0, max);
};

/** A page a watch may check: a website. */
export function watchUrl(v: unknown): string {
  const s = str(v, 'url (the page’s address)', 4000);
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    throw new HttpError(400, 'Watches are for web pages (http and https)');
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new HttpError(400, 'Watches are for web pages (http and https)');
  return u.href;
}

/** A locator as sent back from a pick, checked and cut to size. */
export function cleanLocator(v: unknown): WatchLocator {
  const l = (v && typeof v === 'object' ? v : {}) as Record<string, any>;
  const bad = () => new HttpError(400, 'Send the locator as a pick or a trial gave it');
  const text = (x: unknown, max: number) => (typeof x === 'string' ? x.slice(0, max) : '');
  if (l.kind === 'page') return { kind: 'page' };
  if (l.kind === 'part') {
    if (typeof l.css !== 'string' || !l.css || l.css.length > 2000 || !/^[a-z][a-z0-9:_-]{0,40}$/i.test(String(l.tag))) throw bad();
    return { kind: 'part', css: l.css, tag: String(l.tag), text: text(l.text, 4000), before: text(l.before, 4000), after: text(l.after, 4000) };
  }
  if (l.kind === 'quote') {
    if (typeof l.text !== 'string' || !l.text.trim()) throw bad();
    return { kind: 'quote', text: l.text.slice(0, 4000), before: text(l.before, 4000), after: text(l.after, 4000) };
  }
  if (l.kind === 'product') {
    if (typeof l.key !== 'string' || !l.key || (l.field !== 'price' && l.field !== 'stock')) throw bad();
    const offer: Record<string, string> = {};
    for (const k of ['variant', 'sku', 'url'] as const) if (typeof l.offer?.[k] === 'string' && l.offer[k]) offer[k] = l.offer[k].slice(0, 2000);
    return { kind: 'product', key: l.key.slice(0, 2100), field: l.field, ...(Object.keys(offer).length ? { offer } : {}) };
  }
  throw bad();
}

export function cleanEvery(v: unknown): number {
  const n = v === undefined ? WATCH_DEFAULT_EVERY : Number(v);
  if (!Number.isInteger(n) || n < WATCH_MIN_EVERY || n > WATCH_MAX_EVERY) throw new HttpError(400, 'every should be minutes, from 15 (a quarter of an hour) to 1440 (a day)');
  return n;
}

/** Today, as this computer writes a date. */
const today = (now = new Date()) => now.toLocaleDateString('sv');

export function cleanUntil(v: unknown): WatchUntil {
  if (v === undefined) return { kind: 'once' };
  const u = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  if (u.kind === 'once' || u.kind === 'always') return { kind: u.kind };
  if (u.kind === 'date' && typeof u.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(u.date) && !Number.isNaN(Date.parse(u.date))) {
    if (u.date < today()) throw new HttpError(400, 'That date has passed: pick one from today on');
    return { kind: 'date', date: u.date };
  }
  throw new HttpError(400, 'until should be { kind: "once" }, { kind: "always" } or { kind: "date", date: "YYYY-MM-DD" }');
}

const cleanMode = (v: unknown): WatchMode => {
  if (v === undefined) return 'fetch';
  if (v === 'fetch' || v === 'own') return v;
  throw new HttpError(400, 'mode should be "fetch" or "own"');
};

/** Whether one more active watch fits, all in all and on its site. */
function room(d: Deps, url: string, without = '') {
  if (activeCount(d.db, undefined, without) >= WATCH_MAX_ACTIVE) throw new HttpError(409, 'You have 100 watches at work, the most there can be: pause or delete one first');
  if (activeCount(d.db, hostOfWatch(url), without) >= WATCH_MAX_PER_HOST) throw new HttpError(409, 'You have 20 watches at work on this site, the most there can be: pause or delete one first');
}

export interface WatchRouteEnv extends TrialEnv {
  tab(id: string): { targetId: string; url: string; title: string; incognito?: boolean; closed?: boolean; evaluate<T>(e: string): Promise<T> } | undefined;
}

const realEnv: WatchRouteEnv = {
  load: (url, mode) => loadPage(url, mode),
  ownThere,
  tab: (id) => browserOf(BROWSING_KEY)?.tabs.find((t) => t.targetId === id),
};

/** What a pick in a tab gives the form: the part, as the server reads the tab's page. */
export function pickedPart(a: PickAnswer): { locator: WatchLocator; text: string } {
  if (a.error) throw new HttpError(409, a.error);
  const doc = readDoc(a.html ?? '');
  if (a.kind === 'page') return { locator: { kind: 'page' }, text: pageText(doc) };
  if (a.kind === 'quote') {
    const locator = quoteLocator(doc, a.text ?? '', { before: a.before ?? '', after: a.after ?? '' });
    if (!locator) throw new HttpError(409, 'Those words cannot be watched: try a wider part');
    return { locator, text: locator.text };
  }
  const el = doc.els.find((e) => PICK_ATTR in e.attrs);
  const text = el ? elText(el) : '';
  if (!el || !text.trim()) throw new HttpError(409, 'That part has no words to watch: pick a wider one, or select some words');
  return { locator: partLocator(doc, el), text };
}

/** Who else keeps something of a product (the shopping check), to hear when it is forgotten. */
const forgotten = new Set<(key: string) => void>();
export const onProductForgotten = (fn: (key: string) => void) => void forgotten.add(fn);

export function watchRoutes(d: Deps, runner: Runner, env: WatchRouteEnv = realEnv) {
  const { app, db } = d;
  const changed = (id: string) => d.broadcast({ t: 'feature', id: 'watch', data: { changed: id } });
  const one = (id: string): Stored => {
    const s = getWatch(db, id);
    if (!s) throw new HttpError(404, 'That watch is gone.');
    return s;
  };
  const detail = (id: string) => ({ watch: one(id).watch, checks: checksOf(db, id) });

  app.get('/api/browser/browsing/watches', async () => {
    const watches: Watch[] = listWatches(db).map((s) => ({ ...s.watch, value: s.watch.value.slice(0, 400) }));
    return { watches, active: activeCount(db), app: env.ownThere() };
  });

  /** Picks the part in one of your tabs: where you clicked, what you selected, the page; wider or narrower; the ring off. */
  app.post('/api/browser/browsing/watches/pick', async (req) => {
    requireDesktop();
    const b = B(req);
    const t = env.tab(str(b.target, 'target (a tab’s id)', 200));
    if (!t || t.closed) throw new HttpError(404, 'No such tab');
    if (t.incognito) throw new HttpError(409, 'A private tab’s pages are never watched');
    const url = watchUrl(t.url);
    const how = b.how as PickAsk['how'];
    if (!['point', 'selection', 'page', 'wider', 'narrower', 'again', 'clear'].includes(how)) throw new HttpError(400, 'how should be point, selection, page, wider, narrower, again or clear');
    const run = async (ask: PickAsk) => {
      try {
        return await t.evaluate<PickAnswer>(pickScript(ask));
      } catch (e) {
        throw new HttpError(502, `The page could not be read: ${(e as Error).message}`);
      }
    };
    if (how === 'clear') {
      await run({ how }).catch(() => {});
      return {};
    }
    let ask: PickAsk = { how: how as PickAsk['how'] };
    if (how === 'point') {
      const x = Number(b.x);
      const y = Number(b.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new HttpError(400, 'Send x and y, where you clicked');
      ask = { how, x, y };
    } else if ((b.how as string) === 'again') {
      // The part a watch looks at, found again in the page as the tab shows it.
      const locator = cleanLocator(b.locator);
      if (locator.kind === 'page' || locator.kind === 'product') ask = { how: 'page' };
      else {
        const doc = readDoc((await run({ how: 'html' })).html ?? '');
        const found = locate(doc, locator);
        if (!found) throw new HttpError(409, 'That part could not be found on the page');
        if (locator.kind === 'quote') ask = { how: 'find', text: found.value, before: locator.before };
        else if (found.el) ask = { how: 'css', css: cssPath(doc, found.el) };
        else ask = { how: 'find', text: found.value, before: locator.before };
      }
    }
    const a = await run(ask);
    const part = pickedPart(a);
    // On a product page, its price and stock can be watched, and a price in the part is compared with the shop's data.
    const found = a.html ? productOfHtml(a.html, url) : null;
    const product = found ? pickedProduct(found, url, part.locator.kind === 'page' ? '' : part.text) : undefined;
    return { pick: { url, title: t.title, ...part, wider: !!a.wider, narrower: !!a.narrower, ...(product ? { product } : {}) } };
  });

  /** What is known of the product at an address: the prices you saw, its watches, and what the chip says. */
  app.get('/api/browser/browsing/products', async (req) => {
    const url = (req.query as Record<string, string | undefined>).url;
    if (!url) throw new HttpError(400, 'Send url (the page’s address)');
    return { product: productState(db, url) };
  });

  /** Forgets a product's prices, pages and shopping check. Its watches stay: delete those from the list. */
  app.delete('/api/browser/browsing/products/:key', async (req) => {
    for (const fn of forgotten) fn(P(req).key);
    return { removed: forgetProduct(db, P(req).key) };
  });

  /** One trial check of a new watch (or of a new part for one): what it reads and where it will be checked. Saves nothing. */
  app.post('/api/browser/browsing/watches/try', async (req) => {
    const b = B(req);
    const ask = {
      url: watchUrl(b.url),
      title: str(b.title ?? '', 'title', 300, true),
      locator: cleanLocator(b.locator),
      condition: parseCondition(str(b.condition ?? '', 'condition', 2000, true)),
      seen: str(b.seen ?? '', 'seen (what the part says where you saw it)', 1_000_000, true),
    };
    try {
      return await runner.withSite(ask.url, () => trialCheck(env, ask));
    } catch (e) {
      if (e instanceof LoadFailed) throw new HttpError(e.waitMs ? 429 : 502, e.message);
      throw e;
    }
  });

  app.post('/api/browser/browsing/watches', async (req) => {
    const b = B(req);
    const url = watchUrl(b.url);
    const n = {
      url,
      title: str(b.title ?? '', 'title', 300, true),
      locator: cleanLocator(b.locator),
      condition: parseCondition(str(b.condition ?? '', 'condition', 2000, true)),
      every: cleanEvery(b.every),
      until: cleanUntil(b.until),
      mode: cleanMode(b.mode),
      value: str(b.value ?? '', 'value', WATCH_VALUE_MAX, true),
    };
    room(d, url);
    const s = insertWatch(db, n, runner.now());
    runner.wake();
    changed(s.watch.id);
    return { watch: s.watch };
  });

  app.get('/api/browser/browsing/watches/:id', async (req) => detail(P(req).id));

  app.patch('/api/browser/browsing/watches/:id', async (req) => {
    const b = B(req);
    const s = one(P(req).id);
    const w = s.watch;
    const wasResting = w.state === 'paused' || w.state === 'done';
    const condition = b.condition === undefined ? undefined : parseCondition(str(b.condition, 'condition', 2000, true));
    const locator = b.locator === undefined ? undefined : cleanLocator(b.locator);
    const every = b.every === undefined ? undefined : cleanEvery(b.every);
    const until = b.until === undefined ? undefined : cleanUntil(b.until);
    const mode = b.mode === undefined ? undefined : cleanMode(b.mode);
    const title = b.title === undefined ? undefined : str(b.title, 'title', 300, true);
    if (b.paused !== undefined && typeof b.paused !== 'boolean') throw new HttpError(400, 'paused should be true or false');
    // What is compared with what changed: the next check is a new baseline.
    const anew = (condition !== undefined && condition.text !== w.condition.text) || (locator !== undefined && JSON.stringify(locator) !== JSON.stringify(w.locator)) || (mode !== undefined && mode !== w.mode);
    const resume = b.paused === false || (wasResting && b.paused === undefined && (anew || (until !== undefined && w.state === 'done')));
    if (resume && wasResting) room(d, w.url, w.id);
    if (title !== undefined) w.title = title;
    if (condition) w.condition = condition;
    if (locator) w.locator = locator;
    if (mode) w.mode = mode;
    if (until) w.until = until;
    const now = runner.now();
    if (every !== undefined && every !== w.every) {
      w.every = every;
      if (!wasResting) w.nextAt = Math.max(now, (w.checkedAt ?? now) + spacing(w.id, s.run.count, every));
    }
    if (anew) {
      s.run = { ...freshRun(), count: s.run.count, lastManual: s.run.lastManual };
      Object.assign(w, { noisy: false, failures: 0, reason: undefined, value: typeof b.value === 'string' ? b.value.slice(0, WATCH_VALUE_MAX) : w.value });
      if (!wasResting) w.nextAt = now;
    }
    if (b.paused === true) Object.assign(w, { state: 'paused', pausedBy: 'you', nextAt: undefined, reason: undefined, waitingSince: undefined });
    else if (resume && wasResting) {
      Object.assign(w, { state: 'watching', pausedBy: undefined, reason: undefined, waitingSince: undefined, failures: 0, nextAt: now });
      s.run.lost = 0;
    }
    saveWatch(db, s);
    runner.wake();
    changed(w.id);
    return detail(w.id);
  });

  app.delete('/api/browser/browsing/watches/:id', async (req) => {
    const removed = removeWatch(db, P(req).id);
    if (removed) {
      runner.wake();
      changed(P(req).id);
    }
    return { removed };
  });

  app.post('/api/browser/browsing/watches/:id/check', async (req) => {
    await runner.checkNow(P(req).id);
    return detail(P(req).id);
  });

  /** You have seen what it said: it leaves the Inbox. */
  app.post('/api/browser/browsing/watches/:id/seen', async (req) => {
    const s = one(P(req).id);
    if (s.watch.unseen) {
      s.watch.unseen = false;
      saveWatch(db, s);
      changed(s.watch.id);
    }
    return { watch: s.watch };
  });
}
