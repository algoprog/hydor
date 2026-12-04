// Script tests for the watches of your own browsing: a part of a page found again after the page is redrawn, the masks
// that keep clocks and counters quiet, the conditions read as rules, and the runner driven against a fixture server on
// this machine (a stand-in clock, Web Push, desktop and model).
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/watch/watch-test.ts
//   DATA_DIR=/tmp/hydor-test-watch node dist/dev/watch-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { parseCondition } from '../../../shared/watch-rules.ts';
import type { Watch, WatchCondition, WatchLocator, WatchRule, WatchUntil } from '../../../shared/watch.ts';
import { APP_WAIT_REASON, CHALLENGE_REASON, LOST_REASON, readingOf, sentenceOf } from '../../../shared/watch-words.ts';
import type { ServerEvent } from '../../../shared/types.ts';
import { openDb } from '../../db.ts';
import { calm, learnMasks } from './calm.ts';
import { elText, locate, partLocator, query, quoteLocator, readDoc, textRange } from './dom.ts';
import { holds, judge, baseline, stockOfText } from './judge.ts';
import { AppAway, isChallenge, loadFetched, retryAfter } from './load.ts';
import { readWatched } from './read.ts';
import { backoff, CALIBRATE_AFTER, CALLS_PER_DAY, CALLS_PER_WATCH, HOST_GAP, Runner, spacing, type ModelAsk, type RunnerEnv } from './runner.ts';
import { activeCount, checksOf, createWatchTables, getWatch, insertWatch, listWatches, removeWatch, type NewWatch } from './store.ts';
import { watchInbox } from './index.ts';
import { tellFired } from './tell.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-watch-test-'));
const db = openDb(path.join(home, 'test.db'));
createWatchTables(db);

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

// ---- the locator -------------------------------------------------------------------------------------------------

const shop = (o: { price?: string; cls?: string; above?: string; wrap?: boolean; name?: string; gone?: boolean } = {}) => {
  const price = `<span class="${o.cls ?? 'price-now amount'}">${o.price ?? '€329'}</span>`;
  return `<!doctype html><html><head><title>Kettle | Shop</title><script>var x = "€1"</script></head><body>
  <header><a href="/">Shop</a> <nav>Kitchen Garden Office</nav></header>
  ${o.above ?? ''}
  <main><div class="product" id="product"><h1>${o.name ?? 'Copper kettle, 1.7 litres'}</h1>
  <p>Hand made in a small workshop, with a lid that stays on.</p>
  ${o.gone ? '<p>This page has moved. Look elsewhere in the catalogue.</p>' : `<div class="buy"><label>Our price</label> ${o.wrap ? `<div class="x1">${price}</div>` : price} <button>Add to cart</button></div>
  <p>Free delivery over fifty euros. Returns within thirty days.</p>`}</div></main><footer>About us Contact</footer></body></html>`;
};

const partOf = (html: string, css: string) => {
  const doc = readDoc(html);
  const [el] = query(doc, css);
  assert.ok(el, css);
  return partLocator(doc, el);
};

test('a page reads as its words, without what is not shown', () => {
  const doc = readDoc(shop({ above: '<div hidden>secret</div><div style="display: none">unseen</div><noscript>no script</noscript>' }));
  assert.equal(doc.title, 'Kettle | Shop');
  const text = textRange(doc, 0, doc.words.length);
  assert.ok(text.includes('Our price €329 Add to cart'), text);
  for (const w of ['secret', 'unseen', 'no script', 'var x']) assert.ok(!text.includes(w), w);
});

test('a part is found again after its classes change, and after content comes above it', () => {
  const l = partOf(shop(), 'span.price-now.amount');
  assert.equal(l.text, '€329');
  const find = (html: string) => locate(readDoc(html), l)?.value;
  assert.equal(find(shop({ price: '€289' })), '€289', 'the path still finds it');
  assert.equal(find(shop({ cls: 'css-9xk2ab Price__v8Qz1', price: '€289' })), '€289', 'found between the words round it');
  assert.equal(find(shop({ wrap: true, cls: 'other', price: '€279' })), '€279');
  const above = '<div class="banner"><p>Winter sale: ten percent off all pans this week only.</p><div class="product"><span class="price-now amount">€19</span> a pan</div></div>';
  assert.equal(find(shop({ above, price: '€289' })), '€289', 'another part with the same classes above is not taken');
  assert.equal(find(shop({ above: '<ul>' + '<li>news item about nothing</li>'.repeat(200) + '</ul>' })), '€329');
});

test('a part is lost when the words round it are gone', () => {
  const l = partOf(shop(), 'span.price-now.amount');
  assert.equal(locate(readDoc(shop({ gone: true })), l), null);
  assert.equal(locate(readDoc('<html><body><p>Something else entirely, nothing to do with kettles.</p></body></html>'), l), null);
});

test('selected words are found by themselves and the words round them', () => {
  const html = '<body><h2>Courses</h2><p>The January course is full. Join the list.</p><h2>Other</h2><p>The June course is full. Join the list.</p></body>';
  const doc = readDoc(html);
  const l = quoteLocator(doc, 'course is full', { before: 'Courses The January', after: '. Join the list. Other' })!;
  assert.ok(l.before.endsWith('The January'), l.before);
  assert.equal(locate(readDoc(html), l)?.value, 'course is full');
  // The words changed: what is between the words round them now.
  assert.equal(locate(readDoc(html.replace('January course is full', 'January has free places')), l)?.value, 'has free places.', 'not the other course that is full');
  assert.equal(locate(readDoc('<body><p>Nothing</p></body>'), l), null);
});

test('a path leaves out generated class names', () => {
  const doc = readDoc('<body><div class="sc-1a2b3c css-99x" data-testid="total"><b>5</b></div><div class="sc-zz"><b>6</b></div></body>');
  const [b] = query(doc, 'b');
  const l = partLocator(doc, b);
  assert.ok(!/sc-|css-/.test(l.css), l.css);
  assert.ok(l.css.includes('data-testid="total"'), l.css);
  assert.deepEqual(query(doc, l.css).map((e) => elText(e)), ['5']);
});

test('crossed-out prices are left out of where the price is', () => {
  const r = readWatched('<body><p>Price: <span id="p"><del>€399</del> <b>€289</b></span></p></body>', { kind: 'page' })!;
  assert.ok(r.value.includes('€399'));
  assert.equal(holds({ kind: 'price', op: '<', amount: 300, currency: 'EUR' }, r), true);
});

// ---- calm values -------------------------------------------------------------------------------------------------

const ticking = (i: number, news = 'Applications open in January.') => `<body><h1>Admissions</h1>
  <p>Server time: 2026-12-0${1 + (i % 9)} 10:${String(10 + i).padStart(2, '0')}:${String((i * 7) % 60).padStart(2, '0')}</p>
  <p>${1200 + i * 3} people are watching this page</p>
  <p>Updated ${1 + (i % 50)} minutes ago</p>
  <p>Visitor number ${88000 + i * 11} today, thank you</p>
  <p>${news}</p></body>`;

test('masks hide a ticking clock and a counter across 20 loads', () => {
  const value = (i: number) => readWatched(ticking(i), { kind: 'page' })!.value;
  // Two loads a minute apart teach what else moves (the visitor number here).
  const masks = learnMasks(value(0), value(1), { dates: true });
  assert.ok(masks.length >= 1, 'something was learned');
  const first = calm(value(0), { dates: true, masks });
  for (let i = 1; i < 21; i++) assert.equal(calm(value(i), { dates: true, masks }), first, `load ${i}`);
  assert.notEqual(calm(readWatched(ticking(3, 'Applications are closed.'), { kind: 'page' })!.value, { dates: true, masks }), first, 'a real change shows');
});

test('what is watched for is not masked away', () => {
  assert.notEqual(calm('€329'), calm('€289'));
  assert.notEqual(calm('Next intake: 12 January'), calm('Next intake: 3 June'), 'a date in a part is what is watched');
  assert.equal(calm('Next intake: 12 January', { dates: true }), calm('Next intake: 3 June', { dates: true }));
  assert.notEqual(calm('3 left in stock'), calm('2 left in stock'));
  assert.equal(calm('Posted 4 hours ago by Ana'), calm('Posted 9 hours ago by Ana'));
  assert.equal(calm('Ends in 2d 4h 13m 5s'), calm('Ends in 1d 23h 59m 59s'));
  assert.equal(calm('id 6f9619ff-8b86-d011-b42d-00cf4fc964ff'), calm('id 0f9619ff-1b86-d011-b42d-00cf4fc964aa'));
});

// ---- the conditions ----------------------------------------------------------------------------------------------

const price = (op: '<' | '<=' | '>' | '>=', amount: number, currency?: string): WatchRule => ({ kind: 'price', op, amount, ...(currency ? { currency } : {}) });
const IN: WatchRule = { kind: 'stock', want: 'in' };
const OUT: WatchRule = { kind: 'stock', want: 'out' };
const has = (text: string, want = true): WatchRule => ({ kind: 'contains', text, want });
const ANY: WatchRule = { kind: 'any' };
const words = (text: string): WatchRule => ({ kind: 'words', text });

const PHRASES: [string, WatchRule][] = [
  ['under €300', price('<', 300, 'EUR')],
  ['below 300 EUR', price('<', 300, 'EUR')],
  ['price under €300', price('<', 300, 'EUR')],
  ['the price drops below $1,299.99', price('<', 1299.99, 'USD')],
  ['price under €2,200', price('<', 2200, 'EUR')],
  ['below 0,329 €', price('<', 0.329, 'EUR')],
  ['less than £45', price('<', 45, 'GBP')],
  ['cheaper than 80 euros', price('<', 80, 'EUR')],
  ['at most €1.299', price('<=', 1299, 'EUR')],
  ['€300 or less', price('<=', 300, 'EUR')],
  ['price is 250 or less', price('<=', 250)],
  ['over $50', price('>', 50, 'USD')],
  ['price above 10', price('>', 10)],
  ['at least 100 CHF', price('>=', 100, 'CHF')],
  ['<= 12,50 €', price('<=', 12.5, 'EUR')],
  ['tell me when it goes below €20', price('<', 20, 'EUR')],
  ['back in stock', IN],
  ['in stock', IN],
  ['available', IN],
  ['when it is available again', IN],
  ['no longer sold out', IN],
  ['restocked', IN],
  ['out of stock', OUT],
  ['sold out', OUT],
  ['no longer available', OUT],
  ['contains "apply now"', has('apply now')],
  ['mentions January', has('January')],
  ['no longer contains “waiting list”', has('waiting list', false)],
  ['does not say closed', has('closed', false)],
  ['', ANY],
  ['any change', ANY],
  ['it changes', ANY],
  ['when January slots open', words('when January slots open')],
  ['when the grade is posted', words('when the grade is posted')],
  ['below 10', words('below 10')],
  ['a new job for a nurse appears', words('a new job for a nurse appears')],
  ['when I am back', words('when I am back')],
];

test('rules read over 30 phrases and hand the rest to the model', () => {
  assert.ok(PHRASES.length >= 30);
  for (const [text, want] of PHRASES) assert.deepEqual(parseCondition(text).rule, want, text);
  assert.equal(readingOf(price('<', 300, 'EUR')), 'I will read this as: price below €300');
  assert.equal(readingOf(words('x')), 'A model reads each change and decides.');
});

test('a price threshold fires when it starts to hold and re-arms once past it by 1 %', () => {
  const rule = price('<', 300, 'EUR') as Extract<WatchRule, { kind: 'price' }>;
  const at = (v: string) => ({ value: v });
  let state = baseline(rule, at('€329'));
  assert.equal(state.armed, true);
  const fired: string[] = [];
  for (const v of ['€310', '€289', '€280', '€301', '€290', '€302.99', '€295', '€303', '€299']) {
    const j = judge(rule, state, at(v));
    state = j.state;
    if (j.told) fired.push(sentenceOf(j.told));
  }
  assert.deepEqual(fired, ['Price went from €310 to €289', 'Price went from €303 to €299']);
  assert.equal(baseline(rule, at('€100')).armed, false, 'holding already: you saw that yourself');
  assert.equal(judge(rule, state, at('no price here')).unread, 'price');
  assert.equal(judge(rule, { armed: true }, at('$10')).unread, 'price', 'another currency is not converted');
});

test('stock is read from words', () => {
  for (const t of ['In stock', 'Add to cart', 'Auf Lager', 'Disponible', '在庫あり']) assert.equal(stockOfText(t), 'in', t);
  for (const t of ['Out of stock', 'Sold out', 'Currently unavailable', 'Notify me when available', 'Ausverkauft', 'Εξαντλήθηκε', '缺货']) assert.equal(stockOfText(t), 'out', t);
  assert.equal(stockOfText('Copper kettle'), undefined);
});

test('a product watch reads the shop’s data, whatever the page looks like', () => {
  const html = (price: number, availability = 'InStock') => `<script type="application/ld+json">{"@type":"Product","name":"Kettle","sku":"K1","offers":{"price":${price},"priceCurrency":"EUR","availability":"https://schema.org/${availability}"}}</script><body>anything</body>`;
  const l: WatchLocator = { kind: 'product', key: 'shop.example|K1', field: 'price' };
  const r = readWatched(html(289), l, 'https://shop.example/p/k')!;
  assert.equal(r.value, '€289 · In stock');
  assert.equal(holds(price('<', 300, 'EUR'), r), true);
  assert.equal(holds(IN, readWatched(html(289, 'OutOfStock'), { ...l, field: 'stock' }, 'https://shop.example/p/k')!), false);
  assert.equal(readWatched('<body>no data</body>', l, 'https://shop.example/p/k'), null);
});

test('a challenge page is told from a page and from a plain error', () => {
  assert.ok(isChallenge(403, {}, '<title>Just a moment...</title><script src="/cdn-cgi/challenge-platform/x"></script>'));
  assert.ok(isChallenge(403, { 'cf-mitigated': 'challenge' }, ''));
  assert.ok(isChallenge(200, {}, '<title>Just a moment...</title><div class="cf-chl-widget"></div>'));
  assert.ok(!isChallenge(403, {}, 'Forbidden'));
  assert.ok(!isChallenge(200, {}, '<title>Contact</title><div class="g-recaptcha"></div>'), 'a form with a captcha is a page');
  assert.ok(!isChallenge(429, {}, 'Too many requests'));
  assert.equal(retryAfter('120'), 120_000);
  assert.equal(retryAfter(new Date(10_000 + 60_000).toUTCString(), 10_000), 60_000);
  assert.equal(retryAfter('soon'), undefined);
});

// ---- the runner, against a fixture server -------------------------------------------------------------------------

const site = { status: 200, headers: {} as Record<string, string>, body: shop(), hits: 0 };
const server = http.createServer((_req, res) => {
  site.hits++;
  res.writeHead(site.status, { 'content-type': 'text/html; charset=utf-8', ...site.headers });
  res.end(site.body);
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

interface Rig {
  runner: Runner;
  pushes: Record<string, any>[];
  desktop: Record<string, any>[];
  events: ServerEvent[];
  asks: ModelAsk[];
  clock: { now: number };
  verdict: { met: boolean; sentence: string; fail?: boolean };
  own: { there: boolean };
  /** Moves the clock to the watch's next check and makes what is due. */
  next(id: string): Promise<Watch>;
}

function rig(over: Partial<RunnerEnv> = {}): Rig {
  db.exec('delete from browser_watches; delete from browser_watch_checks; delete from kv');
  Object.assign(site, { status: 200, headers: {}, body: shop(), hits: 0 });
  const r = { pushes: [], desktop: [], events: [], asks: [], clock: { now: Date.parse('2026-12-01T09:00:00Z') }, verdict: { met: true, sentence: 'January slots are open' }, own: { there: false } } as unknown as Rig;
  const env: RunnerEnv = {
    db,
    now: () => r.clock.now,
    load: async (url, mode) => {
      if (mode === 'own' && !r.own.there) throw new AppAway('Not in the desktop app');
      return loadFetched(url, { local: true });
    },
    ownThere: () => r.own.there,
    ask: async (q) => {
      r.asks.push(q);
      if (r.verdict.fail) throw new Error('no model');
      return r.verdict;
    },
    tell: (w, sentence) =>
      tellFired({ db, push: { send: async (m: object) => (r.pushes.push(m as Record<string, any>), 1) }, desktop: (m) => (r.desktop.push(m as Record<string, any>), true), broadcast: (e) => void r.events.push(e) }, w, sentence),
    ...over,
  };
  r.runner = new Runner(env);
  r.next = async (id) => {
    const w = getWatch(db, id)!.watch;
    r.clock.now = Math.max(r.clock.now + HOST_GAP, w.nextAt ?? r.clock.now);
    await r.runner.tick();
    return getWatch(db, id)!.watch;
  };
  return r;
}

const pricePart = (): WatchLocator => partOf(shop(), 'span.price-now.amount');
const make = (r: Rig, condition: string | WatchCondition, o: Partial<NewWatch> = {}): string =>
  insertWatch(db, { url: `${base}/kettle`, title: 'Copper kettle', locator: pricePart(), condition: typeof condition === 'string' ? parseCondition(condition) : condition, every: 60, until: { kind: 'always' } as WatchUntil, mode: 'fetch', ...o }, r.clock.now).watch.id;

test('baseline, no change, and a change that meets the rule: one push, one Inbox line, no model', async () => {
  const r = rig();
  const id = make(r, 'under €300');
  let w = await r.next(id);
  assert.equal(w.value, '€329');
  assert.equal(r.pushes.length, 0, 'the baseline never fires');
  const wait = w.nextAt! - r.clock.now;
  assert.ok(wait >= CALIBRATE_AFTER && wait < CALIBRATE_AFTER + 21_000, 'the second load comes a minute later');
  w = await r.next(id);
  const every = w.nextAt! - r.clock.now;
  assert.ok(every >= 54 * 60_000 && every <= 66 * 60_000, 'then the interval, ±10 %');
  w = await r.next(id);
  assert.equal(r.pushes.length + r.asks.length + r.desktop.length, 0, 'nothing changed: nothing happens');
  site.body = shop({ price: '€289', cls: 'new-look' });
  w = await r.next(id);
  assert.equal(r.asks.length, 0);
  assert.equal(r.pushes.length, 1);
  assert.deepEqual({ ...r.pushes[0] }, { key: `watch:${id}`, kind: 'waiting', title: 'Copper kettle', body: 'Price went from €329 to €289', url: `/browser?panel=watches&watch=${id}`, api: '' });
  assert.equal(r.desktop.length, 1);
  assert.equal(r.desktop[0].type, 'notice');
  assert.ok(!r.events.some((e) => e.t === 'notify'), 'not a session notice: those go on to chat apps');
  const inbox = watchInbox(db);
  assert.equal(inbox.length, 1);
  assert.equal(inbox[0].kind, 'watch');
  assert.equal(inbox[0].yours, true);
  assert.equal(inbox[0].detail, 'Price went from €329 to €289');
  assert.equal(w.state, 'watching');
  w = await r.next(id);
  assert.equal(r.pushes.length, 1, 'still below: not told again');
  assert.equal(checksOf(db, id).length, 5);
  assert.equal(checksOf(db, id).filter((c) => c.fired).length, 1);
});

test('a watch that fires once is done, and one with a date ends after it', async () => {
  const r = rig();
  const once = make(r, 'under €300', { until: { kind: 'once' } });
  await r.next(once);
  site.body = shop({ price: '€199' });
  const w = await r.next(once);
  assert.equal(w.state, 'done');
  assert.equal(w.nextAt, undefined);
  const dated = make(r, '', { until: { kind: 'date', date: '2026-12-01' } });
  await r.next(dated);
  r.clock.now += 2 * 86_400_000;
  await r.runner.tick();
  assert.equal(getWatch(db, dated)!.watch.state, 'done');
});

test('a condition in words: one call to the model for one change', async () => {
  const r = rig();
  const id = make(r, 'when January slots open', { locator: { kind: 'page' } });
  site.body = ticking(0, 'No slots yet.');
  await r.next(id);
  for (let i = 1; i < 5; i++) {
    site.body = ticking(i, 'No slots yet.');
    await r.next(id);
  }
  assert.equal(r.asks.length, 0, 'clocks and counters are no change');
  site.body = ticking(9, 'January slots are open: book now.');
  await r.next(id);
  assert.equal(r.asks.length, 1);
  assert.ok(r.asks[0].before.includes('No slots yet.'));
  assert.ok(r.asks[0].after.includes('book now'));
  assert.equal(r.pushes.length, 1);
  assert.equal(r.pushes[0].body, 'January slots are open');
  // Not met: no note.
  r.verdict = { met: false, sentence: 'Only a typo was fixed' };
  site.body = ticking(10, 'January slots are open: book today.');
  await r.next(id);
  assert.equal(r.asks.length, 2);
  assert.equal(r.pushes.length, 1);
  // A model that cannot answer: the change is reported unjudged.
  r.verdict = { met: false, sentence: '', fail: true };
  site.body = ticking(11, 'All slots taken.');
  await r.next(id);
  assert.equal(r.pushes.length, 2);
  assert.match(r.pushes[1].body, /not judged/);
});

test('at most 6 model calls a watch and 30 a day: then the change is reported unjudged', async () => {
  const r = rig();
  r.verdict = { met: false, sentence: 'no' };
  const one = make(r, 'when it says hello world loudly', { locator: { kind: 'page' } });
  site.body = '<p>0</p><p>steady words here</p>';
  await r.next(one);
  for (let i = 1; i <= CALLS_PER_WATCH + 2; i++) {
    site.body = `<p>steady words here</p><p>entry number ${'x'.repeat(i)}</p>`;
    await r.next(one);
  }
  assert.ok(r.asks.length <= CALLS_PER_WATCH, String(r.asks.length));
  assert.ok(r.pushes.length >= 1);
  assert.match(r.pushes[0].body, /model calls are used up/);
  assert.ok(CALLS_PER_DAY === 30);
});

test('a 429 with Retry-After is waited out, and five failures in a row pause the watch', async () => {
  const r = rig();
  const id = make(r, '');
  await r.next(id);
  site.status = 429;
  site.headers = { 'retry-after': '14400' };
  let w = await r.next(id);
  assert.equal(w.failures, 1);
  assert.ok(w.nextAt! - r.clock.now >= 4 * 3600_000, 'Retry-After is honoured');
  await assert.rejects(r.runner.checkNow(id), /asked to be left alone/);
  site.status = 500;
  site.headers = {};
  const waits: number[] = [];
  for (let i = 0; i < 4; i++) {
    w = await r.next(id);
    if (w.nextAt) waits.push(w.nextAt - r.clock.now);
  }
  assert.deepEqual(waits, [backoff(60, 2), backoff(60, 3), backoff(60, 4)]);
  assert.deepEqual(waits, [2, 4, 8].map((h) => h * 3600_000));
  assert.equal(w.state, 'paused');
  assert.equal(w.pausedBy, 'watcher');
  assert.match(w.reason!, /answered 500/);
  assert.equal(r.pushes.length, 0, 'a failure is never a change');
  assert.equal(backoff(1440, 4), 86_400_000, 'up to a day');
});

test('a challenge page is a failure, never a change, and says so', async () => {
  const r = rig();
  const id = make(r, '');
  await r.next(id);
  site.body = '<title>Just a moment...</title><div class="cf-chl">Checking your browser</div>';
  const w = await r.next(id);
  assert.equal(w.failures, 1);
  assert.equal(w.reason, CHALLENGE_REASON);
  assert.equal(r.pushes.length, 0);
  assert.equal(w.value, '€329');
});

test('a part lost three checks in a row pauses the watch', async () => {
  const r = rig();
  const id = make(r, '');
  await r.next(id);
  await r.next(id);
  site.body = shop({ gone: true });
  let w = await r.next(id);
  assert.equal(w.state, 'watching');
  w = await r.next(id);
  w = await r.next(id);
  assert.equal(w.state, 'paused');
  assert.equal(w.reason, LOST_REASON);
  assert.equal(r.pushes.length, 0);
});

test('an own watch waits for the app, which is no failure', async () => {
  const r = rig();
  const id = make(r, '', { mode: 'own' });
  let w = await r.next(id);
  assert.equal(w.state, 'waiting');
  assert.equal(w.reason, APP_WAIT_REASON);
  const since = w.waitingSince;
  w = await r.next(id);
  assert.equal(w.waitingSince, since);
  assert.equal(w.failures, 0);
  assert.equal(site.hits, 0);
  r.own.there = true;
  w = await r.next(id);
  assert.equal(w.state, 'watching');
  assert.equal(w.value, '€329');
});

test('a part that changes every time is flagged', async () => {
  const r = rig();
  const quote = (s: string) => `<body><h1>Quote of the minute</h1><blockquote id="q">${s}</blockquote><p>From our readers all over</p></body>`;
  site.body = quote('alpha beta gamma delta epsilon');
  const id = make(r, '', { locator: partOf(site.body, 'blockquote#q') });
  await r.next(id);
  const lines = ['one two three four five', 'red green blue pink grey', 'cat dog cow hen fox', 'sun moon star sky sea', 'oak elm ash fir yew'];
  let w!: Watch;
  for (const l of lines) {
    site.body = quote(l);
    w = await r.next(id);
  }
  assert.equal(w.noisy, true);
  assert.equal((await r.next(id)).noisy, false, 'it stopped moving');
});

test('watches made together do not fire together, and one site is asked one at a time', async () => {
  const r = rig();
  const ids = [make(r, ''), make(r, ''), make(r, '')];
  await r.runner.tick();
  assert.equal(site.hits, 1, 'one at a time for a site');
  await r.runner.tick();
  assert.equal(site.hits, 1, 'with 10 s between two');
  r.clock.now += HOST_GAP;
  await r.runner.tick();
  assert.equal(site.hits, 2);
  r.clock.now += HOST_GAP;
  await r.runner.tick();
  assert.equal(site.hits, 3);
  const times = new Set(ids.map((id) => spacing(id, 1, 60)));
  assert.equal(times.size, 3);
  for (const id of ids) assert.ok(spacing(id, 1, 60) >= 54 * 60_000 && spacing(id, 1, 60) <= 66 * 60_000);
});

test('three checks at once at most', async () => {
  let open = 0;
  let most = 0;
  const r = rig({
    load: async (url) => {
      most = Math.max(most, ++open);
      await new Promise((res) => setTimeout(res, 20));
      open--;
      return { url, html: shop() };
    },
  });
  for (let i = 0; i < 7; i++) make(r, '', { url: `https://s${i}.example/` });
  await r.runner.tick();
  assert.equal(most, 3);
});

test('after being off, each watch is checked once, spread over a few minutes', async () => {
  const r = rig();
  const ids = Array.from({ length: 6 }, (_, i) => make(r, '', { url: `${base}/p${i}` }));
  r.clock.now += 3 * 86_400_000;
  r.runner.spread();
  const next = ids.map((id) => getWatch(db, id)!.watch.nextAt! - r.clock.now);
  assert.ok(next.every((t) => t >= 0 && t <= 4 * 60_000), String(next));
  assert.ok(new Set(next).size > 4);
});

test('check now: at most once a minute', async () => {
  const r = rig();
  const id = make(r, '');
  await r.runner.checkNow(id);
  assert.equal(site.hits, 1);
  r.clock.now += 20_000;
  await assert.rejects(r.runner.checkNow(id), /a moment ago/);
  r.clock.now += 60_000;
  await r.runner.checkNow(id);
  assert.equal(site.hits, 2);
});

test('deleting a watch takes its log, and only active ones are counted', async () => {
  const r = rig();
  const id = make(r, '');
  await r.next(id);
  assert.equal(activeCount(db), 1);
  assert.equal(activeCount(db, '127.0.0.1:1'), 0);
  assert.ok(removeWatch(db, id));
  assert.equal(checksOf(db, id).length, 0);
  assert.equal(listWatches(db).length, 0);
});

test('a fetched watch reaches only public addresses', async () => {
  await assert.rejects(loadFetched(`${base}/`), /on this machine or its network/);
});

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
  } catch (e) {
    console.error(`FAIL: ${name}`);
    console.error(e);
    process.exitCode = 1;
  }
}
server.close();
fs.rmSync(home, { recursive: true, force: true });
console.log(`${passed}/${tests.length} passed`);
