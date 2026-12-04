// Script tests for the prices recorded as you browse and the two alerts made from them: a visit adds a point (once in 6
// hours unless the price changed, never from a private tab), history cleared takes visit points and keeps watch points,
// old points are thinned, the chip shows only with two prices or a watch, a product's offers and the picked part are
// told apart, and the price and stock alerts fire through the runner against a fixture server on this machine.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/watch/products-test.ts
//   DATA_DIR=/tmp/hydor-test-products node dist/dev/products-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { fiveUnder } from '../../../shared/prices.ts';
import { readProduct } from '../../../shared/product.ts';
import { parseCondition } from '../../../shared/watch-rules.ts';
import type { WatchLocator } from '../../../shared/watch.ts';
import { openDb } from '../../db.ts';
import { ruleFor } from '../../guide/api.ts';
import { gatherData, productOfHtml, productOfTab, TAB_SCRIPT } from '../../web/product-data.ts';
import { Cdp } from '../cdp.ts';
import { findChromes, launchChrome } from '../chrome.ts';
import { loadFetched } from './load.ts';
import { addPoint, clearVisitPrices, createPriceTables, forgetProduct, MAX_POINTS, pointsOf, THIN_AFTER, trimProducts } from './prices.ts';
import { pageProduct, pickedProduct, ProductVisits, productState, type ShopTab } from './products.ts';
import { offerFor } from './read.ts';
import { HOST_GAP, Runner } from './runner.ts';
import { createWatchTables, getWatch, insertWatch, removeWatch } from './store.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-products-test-'));
const db = openDb(path.join(home, 'test.db'));
createWatchTables(db);

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const clean = () => db.exec('delete from browser_watches; delete from browser_watch_checks; delete from browser_prices; delete from browser_product_pages');

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const START = Date.parse('2026-10-02T10:00:00Z');

const ld = (data: object) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
const offer = (price: number, availability = 'InStock', more: object = {}) => ({ '@type': 'Offer', price, priceCurrency: 'EUR', availability: `https://schema.org/${availability}`, ...more });
const kettle = (price: number, availability = 'InStock') => `<!doctype html><title>Kettle</title>${ld({ '@context': 'https://schema.org', '@type': 'Product', name: 'Copper kettle', sku: 'K1', gtin13: '4006381333931', offers: offer(price, availability) })}<body><h1>Copper kettle</h1><span class="p">€${price}</span></body>`;
const URL1 = 'https://shop.example/p/kettle';
const KEY = 'gtin:04006381333931';

/** A tab of your browser that answers the page script with a page's product data. */
const tabOf = (id: string, url: string, html: () => string, incognito = false): ShopTab & { reads: number } => ({
  targetId: id,
  url,
  incognito,
  reads: 0,
  async evaluate<T>() {
    this.reads++;
    return { jsonld: gatherData(html()).jsonld, html: '' } as T;
  },
});

/** The visits of a stand-in browser: `load` is a page that has just loaded in the tab. */
function browser() {
  const clock = { now: START };
  const tabs: ShopTab[] = [];
  const told: string[] = [];
  const visits = new ProductVisits(db, () => tabs, (url) => told.push(url), [0, 4], () => clock.now);
  let loads = 0;
  const load = async (t: ShopTab) => {
    if (!tabs.includes(t)) tabs.push(t);
    visits.seen({ open: true, tabs: tabs.map((x) => ({ id: x.targetId, url: x.url, loadedAt: x === t ? ++loads : undefined })) });
    await wait(30);
  };
  return { clock, tabs, told, visits, load };
}

test('a visit twice in one hour adds one point, a changed price adds another', async () => {
  clean();
  const b = browser();
  let price = 329;
  const t = tabOf('a', URL1, () => kettle(price));
  await b.load(t);
  assert.equal(t.reads, 2, 'read at the load and again a little later');
  b.clock.now += HOUR / 2;
  await b.load(t);
  assert.equal(pointsOf(db, KEY).length, 1);
  assert.deepEqual(pointsOf(db, KEY)[0], { at: START, host: 'shop.example', source: 'visit', price: 329, currency: 'EUR', availability: 'InStock' });
  b.clock.now += HOUR / 4;
  price = 289;
  await b.load(t);
  assert.deepEqual(pointsOf(db, KEY).map((p) => p.price), [329, 289]);
  b.clock.now += 7 * HOUR;
  await b.load(t);
  assert.equal(pointsOf(db, KEY).length, 3, 'the same price counts again after 6 hours');
  assert.equal(b.told.length, 4, 'the app is told after each reading');
  b.visits.stop();
});

test('the same view told again reads nothing; a page without a product keeps nothing', async () => {
  clean();
  const b = browser();
  const t = tabOf('a', URL1, () => kettle(329));
  b.tabs.push(t);
  const view = { open: true, tabs: [{ id: 'a', url: URL1, loadedAt: 1 }] };
  b.visits.seen(view);
  await wait(30);
  b.visits.seen(view);
  b.visits.seen({ ...view, tabs: [{ ...view.tabs[0], url: `${URL1}#reviews` }] });
  await wait(30);
  assert.equal(t.reads, 2);
  const plain = tabOf('b', 'https://news.example/a', () => '<p>news €5</p>');
  await b.load(plain);
  assert.equal(pointsOf(db, KEY).length, 1);
  assert.equal(productState(db, plain.url), null);
  const file = tabOf('c', 'file:///tmp/kettle.html', () => kettle(1));
  await b.load(file);
  assert.equal(file.reads, 0);
  b.visits.stop();
});

test('a private tab adds none', async () => {
  clean();
  const b = browser();
  const t = tabOf('p', URL1, () => kettle(329), true);
  await b.load(t);
  assert.equal(t.reads, 0);
  assert.equal(pointsOf(db, KEY).length, 0);
  assert.equal(productState(db, URL1), null);
  b.visits.stop();
});

test('the chip shows with two prices and not with one', async () => {
  clean();
  const b = browser();
  let price = 329;
  const t = tabOf('a', URL1, () => kettle(price));
  await b.load(t);
  assert.equal(productState(db, URL1)!.chip, null);
  b.clock.now += DAY;
  await b.load(t);
  assert.equal(productState(db, URL1)!.chip, null, 'the same price twice is one price');
  b.clock.now += DAY;
  price = 289;
  await b.load(t);
  const s = productState(db, `${URL1}?utm_source=x`)!;
  assert.deepEqual(s.chip, { kind: 'price', price: 289, currency: 'EUR', change: -40 });
  assert.equal(s.low!.price, 289);
  assert.equal(s.high!.price, 329);
  assert.equal(s.visits, 3);
  assert.equal(s.since, START);
  assert.equal(s.name, 'Copper kettle');
  b.visits.stop();
});

test('a watch of the product shows the chip at once, and is listed', () => {
  clean();
  const product = productOfHtml(kettle(329), URL1)!;
  const locator: WatchLocator = { kind: 'product', key: KEY, field: 'price' };
  const w = insertWatch(db, { url: URL1, title: 'Copper kettle', locator, condition: parseCondition('price below €300'), every: 60, until: { kind: 'once' }, mode: 'fetch' }).watch;
  const s = productState(db, URL1)!;
  assert.equal(product.name, s.name);
  assert.equal(s.chip!.kind, 'watching');
  assert.deepEqual(s.watches.map((x) => x.id), [w.id]);
});

test('the same GTIN at two shops shares one history, each point with its shop', async () => {
  clean();
  const b = browser();
  await b.load(tabOf('a', URL1, () => kettle(329)));
  b.clock.now += HOUR;
  await b.load(tabOf('b', 'https://other.example/kettle-17', () => kettle(309)));
  const s = productState(db, URL1)!;
  assert.deepEqual(s.points.map((p) => [p.host, p.price]), [['shop.example', 329], ['other.example', 309]]);
  assert.deepEqual(s.chip, { kind: 'price', price: 329, currency: 'EUR', change: 20 });
  b.visits.stop();
});

test('clearing history since a time takes visit points since then and keeps watch points', () => {
  clean();
  const p = (at: number, price: number, source: 'visit' | 'watch', watch?: string) => addPoint(db, { key: KEY, at, price, currency: 'EUR', host: 'shop.example', source, watch });
  p(START, 1, 'visit');
  p(START + DAY, 2, 'watch', 'w1');
  p(START + 2 * DAY, 3, 'visit');
  p(START + 3 * DAY, 4, 'watch', 'w1');
  p(START + 4 * DAY, 5, 'visit');
  clearVisitPrices(db, START + 2 * DAY);
  assert.deepEqual(pointsOf(db, KEY).map((x) => x.price), [1, 2, 4]);
  clearVisitPrices(db);
  assert.deepEqual(pointsOf(db, KEY).map((x) => x.price), [2, 4]);
});

test('a deleted watch takes its points, and a forgotten product everything', () => {
  clean();
  const w = insertWatch(db, { url: URL1, title: 'Copper kettle', locator: { kind: 'product', key: KEY, field: 'price' }, condition: parseCondition(''), every: 60, until: { kind: 'always' }, mode: 'fetch' }).watch;
  addPoint(db, { key: KEY, at: START, price: 329, host: 'shop.example', source: 'watch', watch: w.id });
  addPoint(db, { key: KEY, at: START, price: 329, host: 'shop.example', source: 'visit' });
  assert.equal(removeWatch(db, w.id), true);
  assert.deepEqual(pointsOf(db, KEY).map((x) => x.source), ['visit']);
  assert.equal(forgetProduct(db, KEY), true);
  assert.equal(pointsOf(db, KEY).length, 0);
  assert.equal(forgetProduct(db, KEY), false);
});

test('after 90 days points are thinned to one a day; points and products have a cap', () => {
  clean();
  for (let i = 0; i < 8; i++) addPoint(db, { key: KEY, at: START + i * 2 * HOUR, price: 300 + i, host: 'shop.example', source: 'visit' });
  assert.equal(pointsOf(db, KEY).length, 8);
  addPoint(db, { key: KEY, at: START + THIN_AFTER + 2 * DAY, price: 250, host: 'shop.example', source: 'visit' });
  const days = new Set(pointsOf(db, KEY).map((x) => Math.floor(x.at / DAY))).size;
  assert.equal(pointsOf(db, KEY).length, days, 'one a day');
  assert.deepEqual(pointsOf(db, KEY).map((x) => x.price), [306, 307, 250], 'the last of each day');
  db.transaction(() => {
    for (let i = 0; i < MAX_POINTS + 20; i++) db.prepare("insert into browser_prices values ('many', ?, ?, 'EUR', null, 'shop.example', 'visit', null)").run(START + i, i);
  })();
  addPoint(db, { key: 'many', at: START + HOUR, price: 1, host: 'shop.example', source: 'visit' });
  assert.equal(pointsOf(db, 'many').length, MAX_POINTS);
  addPoint(db, { key: 'newest', at: START + 200 * DAY, price: 1, host: 'shop.example', source: 'visit' });
  trimProducts(db, 2);
  assert.equal(pointsOf(db, 'many').length, 0, 'the product seen longest ago goes');
  assert.equal(pointsOf(db, 'newest').length, 1);
});

const sizes = (offers: object[]) => ld({ '@context': 'https://schema.org', '@type': 'Product', name: 'Boot', sku: 'B', offers });

test('a page with several prices: the choices, and a watch follows the one picked', () => {
  const url = 'https://shop.example/boot';
  const small = offer(89, 'InStock', { sku: 'B-40', name: 'Size 40' });
  const large = offer(99, 'OutOfStock', { sku: 'B-46', name: 'Size 46' });
  const p = productOfHtml(sizes([small, large]), url)!;
  const choices = pageProduct(p, url).choices;
  assert.deepEqual(choices.map((c) => c.price), [89, 99]);
  const want = choices[1].offer!;
  assert.equal(offerFor(p, url, want)!.price, 99);
  assert.equal(offerFor(productOfHtml(sizes([large, small]), url)!, url, want)!.price, 99, 'in any order');
  const other = offer(109, 'InStock', { sku: 'B-47', name: 'Size 47' });
  assert.equal(offerFor(productOfHtml(sizes([small, other]), url)!, url, want), undefined, 'the size picked is gone: no other price stands in');
  assert.equal(offerFor(productOfHtml(sizes([small]), url)!, url, want), undefined);
  assert.equal(offerFor(productOfHtml(sizes([offer(95)]), url)!, url, want)!.price, 95, 'one unnamed price is the product’s');
});

test('the price in a picked part is compared with the shop’s data', () => {
  const p = productOfHtml(kettle(329), URL1)!;
  assert.equal(pickedProduct(p, URL1, 'Our price €329').matched, 0);
  assert.equal(pickedProduct(p, URL1, 'Our price €329 €399 was').shown, undefined, 'two prices say nothing');
  const stale = pickedProduct(p, URL1, 'Now only €299');
  assert.equal(stale.matched, undefined);
  assert.deepEqual(stale.shown, { value: 299, currency: 'EUR' });
  const none = pickedProduct(p, URL1, 'Hand made');
  assert.equal(none.matched, undefined);
  assert.equal(none.shown, undefined);
  assert.equal(readProduct({ jsonld: [], items: [] }, URL1), null);
});

test('a new price alert starts 5 % under today’s price', () => {
  assert.equal(fiveUnder(329), 312);
  assert.equal(fiveUnder(10), 9.5);
  assert.deepEqual(parseCondition(`price below €${fiveUnder(1999)}`).rule, { kind: 'price', op: '<', amount: 1899, currency: 'EUR' });
});

// ---- the two alerts, through the runner -------------------------------------------------------------------------

const site = { body: kettle(329) };
const server = http.createServer((_req, res) => {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(site.body);
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

function alert(condition: string, field: 'price' | 'stock') {
  clean();
  const clock = { now: START };
  const fired: string[] = [];
  const runner = new Runner({
    db,
    now: () => clock.now,
    load: (url) => loadFetched(url, { local: true }),
    ownThere: () => false,
    ask: async () => assert.fail('no model for a price or the stock'),
    tell: (_w, sentence) => void fired.push(sentence),
    readProduct: (w, _page, r) => {
      if (w.locator.kind === 'product' && r.product) addPoint(db, { key: w.locator.key, at: clock.now, ...r.product, host: 'shop.example', source: 'watch', watch: w.id });
    },
  });
  const id = insertWatch(db, { url: `${base}/kettle`, title: 'Copper kettle', locator: { kind: 'product', key: KEY, field }, condition: parseCondition(condition), every: 60, until: { kind: 'always' }, mode: 'fetch' }, clock.now).watch.id;
  const next = async (body: string) => {
    site.body = body;
    clock.now = Math.max(clock.now + HOST_GAP, getWatch(db, id)!.watch.nextAt ?? clock.now);
    await runner.tick();
    return getWatch(db, id)!.watch;
  };
  return { id, next, fired };
}

test('the price alert fires once as the price crosses, and again only after it rose 1 % above the limit', async () => {
  const a = alert('price below €300', 'price');
  for (const price of [329, 310, 289, 280, 301, 290]) await a.next(kettle(price));
  assert.deepEqual(a.fired, ['Price went from €310 to €289']);
  for (const price of [303, 299]) await a.next(kettle(price));
  assert.deepEqual(a.fired, ['Price went from €310 to €289', 'Price went from €303 to €299']);
  // A watched product builds history without visits.
  assert.ok(pointsOf(db, KEY).length >= 6);
  assert.ok(pointsOf(db, KEY).every((x) => x.source === 'watch'));
});

test('the stock alert fires on out of stock to in stock', async () => {
  const a = alert('back in stock', 'stock');
  await a.next(kettle(329, 'OutOfStock'));
  await a.next(kettle(329, 'OutOfStock'));
  assert.deepEqual(a.fired, []);
  const w = await a.next(kettle(329, 'InStock'));
  assert.equal(a.fired.length, 1);
  assert.match(a.fired[0], /stock/i);
  assert.equal(w.value, '€329 · In stock');
  await a.next(kettle(319, 'InStock'));
  assert.equal(a.fired.length, 1);
});

test('in a real Chromium, the tab’s script hands over what the reader needs', async () => {
  const chrome = findChromes().find((c) => c.source !== 'desktop');
  if (!chrome) return console.log('skip the tab script in a real Chromium: none found');
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-products-chrome-'));
  const { proc, wsUrl } = await launchChrome(chrome, { userDataDir, headless: true });
  const cdp = await Cdp.connect(wsUrl);
  try {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    await cdp.send('Page.enable', {}, sessionId);
    const read = async (html: string) => {
      await cdp.send('Page.navigate', { url: `data:text/html;charset=utf-8,${encodeURIComponent(html)}` }, sessionId);
      await wait(500);
      const r = await cdp.send('Runtime.evaluate', { expression: TAB_SCRIPT, returnByValue: true }, sessionId);
      assert.equal(r.exceptionDetails, undefined);
      return productOfTab(r.result.value, URL1);
    };
    // A block a script writes after the load counts: it is what the person's tab has.
    const drawn = await read(`<body><script>const s = document.createElement('script'); s.type = 'application/ld+json'; s.textContent = ${JSON.stringify(JSON.stringify({ '@context': 'https://schema.org', '@type': 'Product', name: 'Drawn kettle', offers: offer(42) }))}; document.body.append(s);</script></body>`);
    assert.equal(drawn?.name, 'Drawn kettle');
    assert.equal(drawn?.offers[0].price, 42);
    const marked = await read('<div itemscope itemtype="https://schema.org/Product"><h1 itemprop="name">Cup</h1><div itemprop="offers" itemscope itemtype="https://schema.org/Offer"><meta itemprop="priceCurrency" content="EUR"><span itemprop="price" content="7.5">€7,50</span></div></div>');
    assert.equal(marked?.name, 'Cup');
    assert.equal(marked?.offers[0].price, 7.5);
    assert.equal(await read('<p>no product here</p>'), null);
  } finally {
    await cdp.send('Browser.close').catch(() => {});
    cdp.close();
    proc.kill();
    await wait(300);
    fs.rmSync(userDataDir, { recursive: true, force: true });
  }
});

test('agents are refused the products routes', () => {
  assert.equal(ruleFor('GET', '/api/browser/browsing/products').level, 'refuse');
  assert.equal(ruleFor('DELETE', '/api/browser/browsing/products/gtin%3A1').level, 'refuse');
});

createPriceTables(db);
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
