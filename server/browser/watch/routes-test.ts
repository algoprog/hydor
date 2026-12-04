// Script tests for picking and keeping watches: the routes (refused to agents, a pick from a stand-in tab, the trial
// that chooses where a watch is checked, saving, changing, pausing, checking by hand, seeing, deleting, the limits) and
// the code that picks a part in a page, in a real Chromium when there is one.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/watch/routes-test.ts
//   DATA_DIR=/tmp/hydor-test-watch-routes node dist/dev/routes-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import type { ServerEvent } from '../../../shared/types.ts';
import type { Watch, WatchTrial } from '../../../shared/watch.ts';
import { TRIAL_FETCH_DIFFERS, TRIAL_OWN_DIFFERS, TRIAL_OWN_FAILED, TRIAL_OWN_MISSING } from '../../../shared/watch-words.ts';
import { HttpError } from '../../auth.ts';
import { openDb } from '../../db.ts';
import type { Deps } from '../../features/types.ts';
import { ruleFor } from '../../guide/api.ts';
import { Cdp } from '../cdp.ts';
import { findChromes, launchChrome } from '../chrome.ts';
import { desktopGate } from '../browsing.ts';
import { locate, readDoc } from './dom.ts';
import { watchInbox } from './index.ts';
import { LoadFailed, type Loaded } from './load.ts';
import { PICK_ATTR, pickScript, type PickAnswer, type PickAsk } from './pick-page.ts';
import { pickedPart, watchRoutes, type WatchRouteEnv } from './routes.ts';
import { Runner } from './runner.ts';
import { createWatchTables, getWatch, saveWatch } from './store.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

let passed = 0;
let failed = 0;
const check = async (name: string, fn: () => Promise<void> | void) => {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${(e as Error).stack?.split('\n').slice(0, 8).join('\n     ')}`);
    process.exitCode = 1;
  }
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const dir = process.env.DATA_DIR!;
fs.mkdirSync(dir, { recursive: true });

const page = (price: string, extra = '') => `<!doctype html><html><head><title>Kettle</title></head><body><header>Shop Kitchen Garden</header>
<main><h1>Copper kettle</h1><p>Hand made in a small workshop, with a lid that stays on.</p>
<div class="buy"><label>Our price</label> <span class="price-now">${price}</span> <button>Add to cart</button></div>
<p>Free delivery over fifty euros. Returns within thirty days.</p>${extra}</main><footer>About us Contact</footer></body></html>`;

/** A page as the tab gives it: the picked part marked. */
const marked = (price: string): PickAnswer => ({ kind: 'part', html: page(price).replace('class="price-now"', `class="price-now" ${PICK_ATTR}=""`), wider: true, narrower: false });

const site = 'https://shop.example/kettle';

async function routes() {
  const db = openDb(path.join(dir, `routes-${process.pid}.db`));
  createWatchTables(db);
  const events: ServerEvent[] = [];
  let now = Date.parse('2026-12-04T12:00:00Z');
  /** What each side reads. */
  const world = { server: page('€329') as string | Error, own: page('€329') as string | Error, app: true };
  const loads: string[] = [];
  const load = async (url: string, mode: 'fetch' | 'own'): Promise<Loaded> => {
    loads.push(mode);
    const v = mode === 'own' ? world.own : world.server;
    if (v instanceof Error) throw v;
    return { url, html: v };
  };
  const asks: PickAsk[] = [];
  const tabs = new Map([
    ['t1', { targetId: 't1', url: `${site}#top`, title: 'Kettle | Shop', incognito: false }],
    ['private', { targetId: 'private', url: site, title: 'Kettle', incognito: true }],
    ['blank', { targetId: 'blank', url: 'about:blank', title: '', incognito: false }],
  ]);
  let answer: PickAnswer = marked('€329');
  const env: WatchRouteEnv = {
    load,
    ownThere: () => world.app,
    tab: (id) => {
      const t = tabs.get(id);
      return (
        t && {
          ...t,
          async evaluate<T>(expression: string) {
            const ask = JSON.parse(/\}\)\((\{.*?\}), "data-hydor-watch"\)$/s.exec(expression)![1]) as PickAsk;
            asks.push(ask);
            return (ask.how === 'html' ? { html: page('€329') } : ask.how === 'clear' ? {} : answer) as T;
          },
        }
      );
    },
  };
  const runner = new Runner({ db, load, ownThere: () => world.app, ask: async () => ({ met: false, sentence: '' }), tell: () => {}, now: () => now });
  const app = Fastify();
  app.setErrorHandler((e: Error, _req, reply) => reply.status(e instanceof HttpError ? e.status : 500).send({ error: e.message }));
  watchRoutes({ app, db, broadcast: (e: ServerEvent) => events.push(e) } as unknown as Deps, runner, env);
  const call = async <T = any>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, body?: object): Promise<{ status: number; body: T }> => {
    const r = await app.inject({ method, url: `/api/browser/browsing/${url}`, ...(body ? { payload: body } : {}) });
    return { status: r.statusCode, body: r.json() as T };
  };
  const gate = desktopGate.inside;
  desktopGate.inside = () => true;

  await check('agents are refused every watch route', () => {
    for (const [m, p] of [
      ['GET', '/api/browser/browsing/watches'],
      ['GET', '/api/browser/browsing/watches/abc'],
      ['POST', '/api/browser/browsing/watches'],
      ['POST', '/api/browser/browsing/watches/pick'],
      ['POST', '/api/browser/browsing/watches/try'],
      ['PATCH', '/api/browser/browsing/watches/abc'],
      ['DELETE', '/api/browser/browsing/watches/abc'],
      ['POST', '/api/browser/browsing/watches/abc/check'],
      ['POST', '/api/browser/browsing/watches/abc/seen'],
    ]) assert.equal(ruleFor(m, p).level, 'refuse', `${m} ${p}`);
  });

  let locator: unknown;
  await check('pick: the part under the pointer becomes a locator the server can find again; wider and the ring off pass on', async () => {
    const r = await call('POST', 'watches/pick', { target: 't1', how: 'point', x: 10.5, y: 20 });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const p = r.body.pick;
    assert.equal(p.text, '€329');
    assert.equal(p.url, `${site}#top`);
    assert.equal(p.locator.kind, 'part');
    assert.ok(!JSON.stringify(p.locator).includes(PICK_ATTR));
    assert.equal(locate(readDoc(page('€289')), p.locator)?.value, '€289');
    assert.deepEqual(asks.at(-1), { how: 'point', x: 10.5, y: 20 });
    locator = p.locator;
    await call('POST', 'watches/pick', { target: 't1', how: 'wider' });
    assert.deepEqual(asks.at(-1), { how: 'wider' });
    assert.deepEqual((await call('POST', 'watches/pick', { target: 't1', how: 'clear' })).body, {});
    // The part of a watch found again in the open tab, to change it.
    asks.length = 0;
    await call('POST', 'watches/pick', { target: 't1', how: 'again', locator });
    assert.equal(asks[1].how, 'css');
    assert.ok(asks[1].css);
  });

  await check('pick: a whole page, selected words, and what cannot be watched', async () => {
    answer = { kind: 'page', html: page('€329') };
    const whole = (await call('POST', 'watches/pick', { target: 't1', how: 'page' })).body.pick;
    assert.deepEqual(whole.locator, { kind: 'page' });
    assert.ok(whole.text.includes('Copper kettle'));
    answer = { kind: 'quote', html: page('€329'), text: 'Free delivery over fifty euros.', before: 'Add to cart ', after: ' Returns within' };
    const words = (await call('POST', 'watches/pick', { target: 't1', how: 'selection' })).body.pick;
    assert.equal(words.locator.kind, 'quote');
    assert.equal(words.text, 'Free delivery over fifty euros.');
    answer = { error: 'Select some words on the page first' };
    assert.equal((await call('POST', 'watches/pick', { target: 't1', how: 'selection' })).status, 409);
    answer = { kind: 'part', html: `<body><div ${PICK_ATTR}=""><img src="a.png"></div></body>` };
    assert.match((await call('POST', 'watches/pick', { target: 't1', how: 'point', x: 1, y: 1 })).body.error, /no words/);
    assert.equal((await call('POST', 'watches/pick', { target: 'private', how: 'page' })).status, 409, 'never a private tab');
    assert.equal((await call('POST', 'watches/pick', { target: 'blank', how: 'page' })).status, 400, 'a web page only');
    assert.equal((await call('POST', 'watches/pick', { target: 'nope', how: 'page' })).status, 404);
    desktopGate.inside = () => false;
    assert.equal((await call('POST', 'watches/pick', { target: 't1', how: 'page' })).status, 409, 'picking is in the desktop app');
    assert.equal((await call('GET', 'watches')).status, 200, 'the list is not (a phone reads it)');
    desktopGate.inside = () => true;
  });

  const trial = async (body: object = {}) => {
    now += 20_000;
    return call<WatchTrial & { error?: string }>('POST', 'watches/try', { url: site, title: 'Kettle', locator, seen: '€329', condition: 'under €300', ...body });
  };

  await check('the trial: the server reads what you saw, so it checks; nothing is saved', async () => {
    loads.length = 0;
    const r = await trial();
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.mode, 'fetch');
    assert.deepEqual(r.body.modes, ['fetch', 'own']);
    assert.equal(r.body.value, '€329');
    assert.equal(r.body.condition.rule.kind, 'price');
    assert.equal(r.body.note, undefined);
    assert.equal(r.body.holds, undefined);
    assert.deepEqual(loads, ['fetch']);
    assert.equal((await call('GET', 'watches')).body.watches.length, 0);
    assert.equal((await trial({ condition: 'under €500' })).body.holds, true, 'it holds already: said');
  });

  await check('the trial: another value, a missing part, a challenge or a local address are checked in the app when it is there', async () => {
    world.server = page('€399');
    let r = (await trial()).body;
    assert.deepEqual([r.mode, r.modes, r.note, r.value], ['own', ['own', 'fetch'], TRIAL_OWN_DIFFERS, '€329']);
    world.server = '<body><p>Enable scripts</p></body>';
    r = (await trial()).body;
    assert.deepEqual([r.mode, r.modes, r.note], ['own', ['own'], TRIAL_OWN_MISSING]);
    world.server = new LoadFailed('That address is on this machine or its network');
    assert.equal((await trial()).body.note, TRIAL_OWN_FAILED);
    world.app = false;
    const gone = await trial();
    assert.equal(gone.status, 422);
    assert.match(gone.body.error!, /could not read that part.*this machine/);
    world.server = page('€399');
    r = (await trial()).body;
    assert.deepEqual([r.mode, r.note, r.value], ['fetch', TRIAL_FETCH_DIFFERS, '€399']);
    world.app = true;
    // A site that asked to be left alone is not asked again from the app.
    world.server = new LoadFailed('shop.example answered 429', 60_000);
    loads.length = 0;
    assert.equal((await trial()).status, 429);
    assert.deepEqual(loads, ['fetch']);
    assert.equal((await trial()).status, 429, 'and not tried until then');
    assert.deepEqual(loads, ['fetch']);
    now += 120_000;
    world.server = page('€329');
  });

  let id = '';
  await check('saving: what you chose is kept, checked; the condition is read on this computer', async () => {
    const bad = async (b: object, re: RegExp) => {
      const r = await call('POST', 'watches', { url: site, locator, ...b });
      assert.equal(r.status, 400, JSON.stringify([b, r.body]));
      assert.match(r.body.error, re);
    };
    await bad({ every: 5 }, /15/);
    await bad({ every: 20_000 }, /1440/);
    await bad({ until: { kind: 'date', date: '2020-01-01' } }, /passed/);
    await bad({ until: { kind: 'sometime' } }, /until/);
    await bad({ mode: 'render' }, /mode/);
    await bad({ url: 'file:///etc/passwd' }, /web pages/);
    await bad({ locator: { kind: 'part', css: '', tag: 'x' } }, /locator/);
    await bad({ locator: { kind: 'other' } }, /locator/);
    const r = await call('POST', 'watches', { url: site, title: 'Kettle', locator, condition: 'price below €300', every: 30, until: { kind: 'always' }, mode: 'fetch', value: '€329' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const w = r.body.watch as Watch;
    id = w.id;
    assert.deepEqual([w.every, w.state, w.condition.rule.kind, w.value, w.until.kind], [30, 'watching', 'price', '€329', 'always']);
    assert.ok(events.some((e) => e.t === 'feature' && e.id === 'watch'));
    const list = (await call('GET', 'watches')).body;
    assert.deepEqual([list.watches.length, list.active, list.app], [1, 1, true]);
  });

  await check('changing, pausing and resuming: a new condition is a new baseline, the interval alone is not', async () => {
    await runner.tick();
    assert.ok(getWatch(db, id)!.run.raw !== undefined, 'the first check ran');
    await call('PATCH', `watches/${id}`, { every: 120 });
    assert.ok(getWatch(db, id)!.run.raw !== undefined);
    assert.ok(getWatch(db, id)!.watch.nextAt! > now + 90 * 60_000);
    let r = (await call('PATCH', `watches/${id}`, { paused: true })).body;
    assert.deepEqual([r.watch.state, r.watch.pausedBy, r.watch.nextAt], ['paused', 'you', undefined]);
    assert.ok(Array.isArray(r.checks) && r.checks.length === 1);
    r = (await call('PATCH', `watches/${id}`, { condition: 'under €200' })).body;
    assert.equal(r.watch.state, 'watching', 'saving a change to a paused watch sets it going again');
    assert.equal(getWatch(db, id)!.run.raw, undefined);
    assert.equal(r.watch.nextAt, now);
    r = (await call('PATCH', `watches/${id}`, { paused: false })).body;
    assert.equal(r.watch.state, 'watching');
    assert.equal((await call('PATCH', `watches/${id}`, { paused: 'yes' })).status, 400);
    assert.equal((await call('PATCH', 'watches/nope', {})).status, 404);
  });

  await check('check now: once a minute; seen: it leaves the Inbox; delete: gone with its log', async () => {
    now += 120_000;
    const r = await call('POST', `watches/${id}/check`);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.ok(r.body.checks.length >= 2);
    assert.equal((await call('POST', `watches/${id}/check`)).status, 429);
    const s = getWatch(db, id)!;
    Object.assign(s.watch, { unseen: true, firedAt: now, firedNote: 'Price is now €199' });
    saveWatch(db, s);
    assert.equal(watchInbox(db).length, 1);
    assert.equal(watchInbox(db)[0].yours, true);
    assert.equal((await call('POST', `watches/${id}/seen`)).body.watch.unseen, false);
    assert.equal(watchInbox(db).length, 0);
    assert.deepEqual((await call('DELETE', `watches/${id}`)).body, { removed: true });
    assert.equal((await call('GET', `watches/${id}`)).status, 404);
    assert.equal((db.prepare('select count(*) n from browser_watch_checks').get() as { n: number }).n, 0);
  });

  await check('at most 20 active watches on a site and 100 in all; a paused one takes no place', async () => {
    const add = (url: string) => call('POST', 'watches', { url, locator: { kind: 'page' } });
    let first = '';
    for (let i = 0; i < 20; i++) {
      const r = await add(`${site}/${i}`);
      first ||= r.body.watch.id;
    }
    assert.equal((await add(`https://www.shop.example/21`)).status, 409);
    await call('PATCH', `watches/${first}`, { paused: true });
    assert.equal((await add(`${site}/21`)).status, 200);
    assert.equal((await call('PATCH', `watches/${first}`, { paused: false })).status, 409, 'no room to resume it');
    for (let i = 0; i < 80; i++) assert.equal((await add(`https://s${i}.example/`)).status, 200, String(i));
    assert.match((await add('https://one-more.example/')).body.error, /100 watches/);
  });

  desktopGate.inside = gate;
  runner.stop();
  await app.close();
  db.close();
}

// ---- the code that picks a part, in a real Chromium --------------------------------------------------------------

const LIVE = `<!doctype html><html lang="en"><head><title>t</title><style>body{margin:0;font:16px sans-serif}.gone{display:none}</style></head><body>
<header><a href="/">Shop</a></header>
<main><div class="product"><h1>Copper kettle</h1><p id="story">Hand made in a small workshop. The lid stays on. It holds two litres of water.</p>
<div class="buy" id="buy"><label>Our price</label> <span class="price-now"><b>€329</b></span> <button>Add to cart</button></div>
<p class="gone">not shown</p><img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="40" height="40" id="pic"></div></main>
<div style="height:3000px"></div><p id="low">Far below: delivery takes two days.</p></body></html>`;

async function pageScript() {
  const chrome = findChromes().find((c) => c.source !== 'desktop');
  if (!chrome) {
    console.log('skip the page code in a real Chromium: none found');
    return;
  }
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-watch-pick-'));
  const { proc, wsUrl } = await launchChrome(chrome, { userDataDir, headless: true });
  const cdp = await Cdp.connect(wsUrl);
  try {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (m: string, p: object = {}) => cdp.send(m, p, sessionId);
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 700, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: `data:text/html;charset=utf-8,${encodeURIComponent(LIVE)}` });
    await wait(600);
    const world = (await send('Page.createIsolatedWorld', { frameId: targetId, worldName: 'naget' })).executionContextId;
    const ev = async <T>(expression: string, contextId?: number): Promise<T> => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, ...(contextId ? { contextId } : {}) });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value as T;
    };
    const pick = (ask: PickAsk) => ev<PickAnswer>(pickScript(ask), world);
    const centre = (id: string) => ev<{ x: number; y: number }>(`(() => { const r = document.querySelector(${JSON.stringify(id)}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    const rings = () => ev<number>('document.querySelectorAll("[data-hydor-ring]").length');

    await check('page: the part under the pointer, ringed; wider and narrower step through the elements', async () => {
      const a = await pick({ how: 'point', ...(await centre('.price-now b')) });
      let p = pickedPart(a);
      assert.equal(p.text, '€329');
      assert.equal(p.locator.kind, 'part');
      assert.equal(await rings(), 1);
      assert.equal(await ev(`document.querySelectorAll('[${PICK_ATTR}]').length`), 0, 'the mark is taken off at once');
      assert.equal(a.wider, true);
      assert.equal(a.narrower, false);
      // Wider skips elements that say no more (the span round the bold price).
      const w = await pick({ how: 'wider' });
      p = pickedPart(w);
      assert.equal(p.text, 'Our price €329 Add to cart');
      assert.equal(w.narrower, true);
      assert.equal(pickedPart(await pick({ how: 'wider' })).text.startsWith('Copper kettle'), true);
      assert.equal(pickedPart(await pick({ how: 'narrower' })).text, 'Our price €329 Add to cart', 'back the way it came');
      assert.equal(pickedPart(await pick({ how: 'narrower' })).text, '€329');
      assert.equal(await rings(), 1);
      await pick({ how: 'clear' });
      assert.equal(await rings(), 0);
      assert.match((await pick({ how: 'wider' })).error!, /pick the part again/);
    });

    await check('page: a picture takes the part round it', async () => {
      const p = pickedPart(await pick({ how: 'point', ...(await centre('#pic')) }));
      assert.ok(p.text.includes('Copper kettle') && p.text.includes('€329'), p.text);
    });

    await check('page: narrower from a block goes into its largest part', async () => {
      await ev(`window.scrollTo(0, 0)`);
      await pick({ how: 'css', css: 'div.product' });
      const n = pickedPart(await pick({ how: 'narrower' }));
      assert.ok(n.text.startsWith('Hand made'), n.text);
    });

    await check('page: selected words are a quote; wider grows them to the word, the sentence, the block; narrower drops a word', async () => {
      // "ids sta" inside "The lid stays on."
      await ev(`(() => { const t = document.getElementById('story').firstChild; const i = t.nodeValue.indexOf('id stays'); const r = document.createRange(); r.setStart(t, i); r.setEnd(t, i + 6); getSelection().removeAllRanges(); getSelection().addRange(r); })()`);
      const a = await pick({ how: 'selection' });
      assert.equal(a.kind, 'quote', JSON.stringify(a.error));
      assert.equal(a.text, 'id sta');
      assert.ok(a.before!.endsWith('small workshop. The l'), a.before);
      assert.equal(pickedPart(await pick({ how: 'wider' })).text, 'lid stays');
      assert.equal(pickedPart(await pick({ how: 'wider' })).text, 'The lid stays on.');
      const block = pickedPart(await pick({ how: 'wider' }));
      assert.equal(block.locator.kind, 'part');
      assert.ok(block.text.startsWith('Hand made') && block.text.endsWith('water.'), block.text);
      assert.equal(pickedPart(await pick({ how: 'narrower' })).text, 'The lid stays on.');
      assert.equal(pickedPart(await pick({ how: 'narrower' })).text, 'lid stays');
      assert.equal(pickedPart(await pick({ how: 'narrower' })).text, 'id sta', 'back to what you selected');
      assert.equal(pickedPart(await pick({ how: 'narrower' })).text, 'id', 'then a word fewer');
      // The locator finds the words again in the page.
      const q = pickedPart(await pick({ how: 'wider' }));
      const html = await ev<string>('document.documentElement.outerHTML');
      assert.equal(locate(readDoc(html), q.locator)?.value, q.text);
    });

    await check('page: nothing selected is said; words are found again and scrolled to', async () => {
      await ev('getSelection().removeAllRanges()');
      assert.match((await pick({ how: 'selection' })).error!, /Select some words/);
      await ev(`window.scrollTo(0, 0)`);
      const a = await pick({ how: 'find', text: 'delivery takes two days', before: 'Far below:' });
      assert.equal(a.text, 'delivery takes two days', a.error);
      assert.ok((await ev<number>('scrollY')) > 1000, 'scrolled to it');
      assert.equal(await rings(), 1);
      assert.match((await pick({ how: 'find', text: 'not on this page' })).error!, /could not be found/);
    });

    await check('page: the whole page', async () => {
      const p = pickedPart(await pick({ how: 'page' }));
      assert.equal(p.locator.kind, 'page');
      // Read as the server will read it later (the HTML): what only a style sheet hides is in it, the same each time.
      assert.ok(p.text.includes('Copper kettle') && p.text.includes('delivery takes two days'), p.text);
      assert.equal(await rings(), 0);
    });
  } finally {
    await cdp.send('Browser.close').catch(() => {});
    cdp.close();
    proc.kill();
    await wait(200);
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
}

async function main() {
  await routes();
  await pageScript();
  console.log(`\n${passed}/${passed + failed} passed`);
  process.exit(failed ? 1 : 0);
}

void main();
