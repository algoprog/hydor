// Script tests for the honest shopping check, with a stand-in search, a stand-in helper model and a fixture of shops:
// the same item is found by its GTIN or its part number and brand and a look-alike is refused, a point whose quote is not
// in its source is dropped, link cleaning removes tracking and affiliate parameters and adds nothing, the signals say
// there is not enough under their thresholds and count right on a planted burst, one run keeps to its searches, fetches
// and model calls, the page's own host is in no search request, results are kept 7 days and cleared with the history, and
// a private tab has no item.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/product/check-test.ts
//   DATA_DIR=/tmp/hydor-test-shopcheck node dist/dev/check-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import { CHECK_KEPT_MS, ENOUGH, type CheckAnswer, type ShopCheck } from '../../../shared/shop-check.ts';
import { droppedWords, LINKS_LINE, signalWords } from '../../../shared/shop-words.ts';
import type { ServerEvent } from '../../../shared/types.ts';
import { HttpError } from '../../auth.ts';
import { highlightKey } from '../../../shared/highlights.ts';
import { openDb } from '../../db.ts';
import { desktopGate } from '../browsing.ts';
import type { Deps } from '../../features/types.ts';
import { ruleFor } from '../../guide/api.ts';
import type { SearchResult } from '../../search/types.ts';
import { productOfHtml } from '../../web/product-data.ts';
import { Cdp } from '../cdp.ts';
import { findChromes, launchChrome } from '../chrome.ts';
import { addPoint, createPriceTables, forgetProduct, savePage } from '../watch/prices.ts';
import { productState } from '../watch/products.ts';
import { plainWords, runCheck, type CheckEnv, type CheckInput } from './check.ts';
import { cleanUrl, isAffiliateHop } from './clean-url.ts';
import { ShopChecks } from './jobs.ts';
import { matchOf, nearName, sameShop, siteOf, speaksOf } from './match.ts';
import { batches, CALL_CHARS, keepPoints, type PointSource } from './points.ts';
import { queriesFor, withoutOwn } from './queries.ts';
import { matchingRecalls } from './recalls.ts';
import { checkedProduct, shopCheckRoutes, type CheckRouteEnv } from './routes.ts';
import { burstOf, incentivesOf, REVIEWS_SCRIPT, shownReviews, spreadOf, starsOf } from './signals.ts';
import { checkAtPage, cheaperElsewhere, clearShopChecks, keptCheck } from './store.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-shopcheck-test-'));
const db = openDb(path.join(home, 'test.db'));
createPriceTables(db);

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const DAY = 86_400_000;

// ---- a fixture of shops ---------------------------------------------------------------------------------------

const GTIN = '4548736132580';
const OTHER = '4006381333931';
const PAGE = 'https://www.theshop.example/p/sony-wh-1000xm5-black.html?tag=aff-21&srsltid=abc';
const ld = (data: object) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
const productPage = (p: { name: string; brand?: string; gtin?: string; mpn?: string; price?: number; currency?: string; rating?: [number, number]; reviews?: object[]; condition?: string; availability?: string }, body = '') =>
  `<!doctype html><title>${p.name}</title>${ld({
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name,
    ...(p.brand ? { brand: { '@type': 'Brand', name: p.brand } } : {}),
    ...(p.gtin ? { gtin13: p.gtin } : {}),
    ...(p.mpn ? { mpn: p.mpn } : {}),
    ...(p.price !== undefined ? { offers: { '@type': 'Offer', price: p.price, priceCurrency: p.currency ?? 'EUR', availability: `https://schema.org/${p.availability ?? 'InStock'}`, ...(p.condition ? { itemCondition: `https://schema.org/${p.condition}Condition` } : {}) } } : {}),
    ...(p.rating ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: p.rating[0], reviewCount: p.rating[1] } } : {}),
    ...(p.reviews ? { review: p.reviews } : {}),
  })}<body><h1>${p.name}</h1>${body}</body>`;

const NAME = 'Sony WH-1000XM5 Wireless Headphones Black';
const para = (s: string) => `<article><p>${s}</p><p>${'More words about how these were used from day to day, at home and on the train. '.repeat(3)}</p></article>`;

const PAGES: Record<string, string> = {
  'https://alpha.example/sony-xm5': productPage({ name: 'Sony WH1000XM5 headphones', brand: 'Sony', gtin: GTIN, price: 299, rating: [4.2, 310] }),
  'https://beta.example.gr/item/77': productPage({ name: 'Sony WH-1000XM5 (black)', brand: 'SONY', mpn: 'WH1000XM5B', price: 319, rating: [4.3, 45] }),
  'https://gamma.example/xm4': productPage({ name: 'Sony WH-1000XM4 Wireless Headphones', brand: 'Sony', price: 199 }),
  'https://delta.example/xm5-silver': productPage({ name: NAME, brand: 'Sony', gtin: OTHER, price: 249 }),
  'https://eta.example/case': productPage({ name: 'Hard case for Sony WH-1000XM5', brand: 'Sony', price: 19 }),
  'https://epsilon.example/xm5': '<!doctype html><title>Sony WH-1000XM5</title><body><h1>Sony WH-1000XM5</h1><p>Call us for a price.</p></body>',
  'https://tester.example/reviews/xm5': productPage(
    { name: 'Sony WH-1000XM5', brand: 'Sony', rating: [4.0, 1] },
    para('The noise cancelling is the best we have measured this year, though the headband creaks after a few months of use.'),
  ),
  'https://forum.example/t/xm5': `<!doctype html><title>Sony WH-1000XM5 owners thread</title><body>${para('Mine developed a crack at the hinge after eight months, and the <a href="/x">warranty covered it</a> without fuss.')}</body>`,
  'https://www.theshop.example/blog/xm5': productPage({ name: NAME, brand: 'Sony', price: 350 }),
};

const r = (url: string, title: string, snippet = ''): SearchResult => ({ url, title, snippet });
const SHOPS: SearchResult[] = [
  r('https://www.theshop.example/p/sony-wh-1000xm5-black.html', `${NAME} - TheShop`, GTIN),
  r('https://m.theshop.example/other', NAME, GTIN),
  r('https://alpha.example/sony-xm5?utm_source=x&tag=aff-20&irclickid=9', 'Sony WH-1000XM5 | Alpha', GTIN),
  r('https://beta.example.gr/item/77', 'Sony WH-1000XM5 black', GTIN),
  r('https://gamma.example/xm4', 'Sony WH-1000XM4 headphones', ''),
  r('https://delta.example/xm5-silver', 'Sony WH-1000XM5 silver', ''),
  r('https://eta.example/case', 'Hard case for Sony WH-1000XM5', ''),
  r('https://epsilon.example/xm5', 'Sony WH-1000XM5 - Epsilon', GTIN),
  r('https://zeta.example/p/1', 'Sony WH-1000XM5 - best price', GTIN),
  r('https://www.reddit.com/r/headphones/1', 'Sony WH-1000XM5 deal?', ''),
];
const FAULTS: SearchResult[] = [
  r('https://news.example/hinge', 'Sony WH-1000XM5 hinge cracks reported', 'Several owners of the Sony WH-1000XM5 report that the hinge cracks without any drop or fall.'),
  r('https://other.example/kettle', 'A kettle recall', 'A kettle made by someone else entirely was recalled for a faulty switch last year.'),
  r('https://www.theshop.example/help', NAME, 'The shop’s own page about faults of the Sony WH-1000XM5, which must never be quoted here.'),
];
const RECALLS = [
  { Title: 'Trankerloop Baby Bath Seats Recalled', URL: 'https://www.cpsc.gov/Recalls/2026/bath', RecallDate: '2026-02-26T00:00:00', Products: [{ Name: 'Trankerloop Sonya bath seat 1000XM5' }], Description: 'WH-1000XM5' },
  { Title: 'Sony Recalls WH-1000XM5 Headphones Due to Fire Hazard', URL: 'https://www.cpsc.gov/Recalls/2026/sony?utm_medium=x', RecallDate: '2026-03-01T00:00:00', Products: [{ Name: 'Sony WH-1000XM5 headphones' }], Hazards: [{ Name: 'The battery can overheat.' }] },
  { Title: 'Sony Recalls Laptop Batteries', URL: 'https://www.cpsc.gov/Recalls/2006/laptops', RecallDate: '2006-10-01T00:00:00', Products: [{ Name: 'Sony notebook batteries' }] },
];

/** The helper's answer: true quotes, invented ones, one from the wrong source, and points that break the rules. */
function answerTo(prompt: string): string {
  const at = (needle: string) => Number([...prompt.matchAll(/\[source (\d+)\]/g)].filter((m) => m.index! < prompt.indexOf(needle)).at(-1)?.[1] ?? 0);
  const forum = at('crack at the hinge');
  const tester = at('headband creaks');
  const news = at('hinge cracks without');
  return `Here: ${JSON.stringify({
    owners: [
      { point: 'The hinge of one owner’s pair cracked after months.', source: forum, quote: 'developed a crack at the hinge after eight months' },
      { point: 'Noise cancelling measured as very strong.', source: tester, quote: 'The noise cancelling is the best we have measured this year' },
      { point: 'The battery dies in a week.', source: forum, quote: 'the battery died completely within a single week' },
      { point: 'The headband creaks.', source: forum, quote: 'the headband creaks after a few months of use' },
      { point: 'It deserves 9/10.', source: tester, quote: 'the headband creaks after a few months' },
      { point: 'This seller ships fake units.', source: forum, quote: 'warranty covered it without fuss' },
      { point: 'A quote too long to be a short line.', source: forum, quote: `Mine developed a crack at the hinge after eight months, and the warranty covered it without fuss. ${'More words about how these were used from day to day, at home and on the train. '.repeat(2)}` },
    ],
    faults: [{ point: 'Hinges are reported to crack without a drop.', source: news, quote: 'report that the hinge cracks without any drop or fall' }],
  })}`;
}

interface World {
  searches: { text: string; categories: string[] }[];
  loads: string[];
  recalls: string[];
  asks: string[];
  env: CheckEnv;
}

function world(o: { shops?: SearchResult[]; pages?: Record<string, string>; answer?: (prompt: string) => string; faults?: SearchResult[]; categories?: string[]; gate?: Promise<void>; passage?: (text: string) => string } = {}): World {
  const w: World = { searches: [], loads: [], recalls: [], asks: [], env: null! };
  const pages = o.pages ?? PAGES;
  w.env = {
    async search(text, { categories }) {
      w.searches.push({ text, categories });
      const results = /owners experience/.test(text)
        ? [r('https://forum.example/t/xm5', 'Sony WH-1000XM5 owners thread'), r('https://youtube.com/watch?v=1', 'Sony WH-1000XM5 video'), r('https://www.theshop.example/blog/xm5', NAME)]
        : /review tested/.test(text)
          ? [r('https://tester.example/reviews/xm5?utm_campaign=z', 'Sony WH-1000XM5 review'), r('https://gone.example/review', 'Sony WH-1000XM5 review')]
          : /recall defect/.test(text)
            ? (o.faults ?? FAULTS)
            : (o.shops ?? SHOPS);
      return { results, credits: 3 };
    },
    categories: async () => o.categories ?? ['discussion', 'commerce', 'review', 'news'],
    async load(url) {
      w.loads.push(url);
      await o.gate;
      const html = pages[url.replace(/\?.*$/, '')];
      if (html === undefined) throw new Error('answered 403');
      return { url, html };
    },
    passages: async (_q, text) => (o.passage ? o.passage(text) : text.slice(0, 5000)),
    async recalls(url) {
      w.recalls.push(url);
      return RECALLS;
    },
    async ask(q) {
      w.asks.push(q.prompt);
      return (o.answer ?? answerTo)(q.prompt);
    },
  };
  return w;
}

const ours = productOfHtml(
  productPage({ name: NAME, brand: 'Sony', gtin: GTIN, mpn: 'WH1000XM5B', price: 329, rating: [4.8, 1240] }),
  PAGE,
)!;
const input = (): CheckInput => ({ product: checkedProduct(ours, PAGE), local: { spread: spreadOf([]), burst: burstOf([]) }, country: { code: 'GR', name: 'Greece' }, language: 'English' });
const run = (w: World, i = input()) => runCheck(i, w.env, { now: Date.now(), signal: new AbortController().signal });

// ---- links ----------------------------------------------------------------------------------------------------

const TRACKERS = [
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid', 'dclid', 'gbraid', 'wbraid', 'msclkid', 'yclid', 'twclid', 'ttclid', 'igshid', 'mc_cid', 'mc_eid', '_ga', '_gl', 'srsltid',
  'tag', 'aff', 'aff_id', 'affid', 'affiliate_id', 'irclickid', 'irgwc', 'clickref', 'clickid', 'cjevent', 'cjdata', 'awc', 'ranMID', 'ranEAID', 'ranSiteID', 'sscid', 'zanpid', 'ascsubtag', 'linkCode', 'creativeASIN', 'epik', 'mtm_campaign',
];
const HARMLESS = ['id', 'sku', 'color', 'size', 'variant', 'p', 'page', 'q', 'v', 'lang', 'currency', 'a%20b', 'x'];

test('link cleaning removes tracking and affiliate parameters', () => {
  assert.ok(TRACKERS.length >= 30);
  const dirty = `https://shop.example/p/1?id=7&${TRACKERS.map((t) => `${t}=1`).join('&')}&color=dark%20blue+x#reviews`;
  assert.equal(cleanUrl(dirty), 'https://shop.example/p/1?id=7&color=dark%20blue+x#reviews');
  for (const t of TRACKERS) assert.equal(cleanUrl(`https://shop.example/p?${t}=abc`), 'https://shop.example/p', t);
  assert.equal(cleanUrl('https://www.amazon.de/dp/B09/ref=sr_1_1?tag=x-21&th=1'), 'https://www.amazon.de/dp/B09?th=1');
  assert.equal(cleanUrl('https://shop.example/p#utm_source=x&fbclid=y'), 'https://shop.example/p');
  assert.equal(cleanUrl('https://shop.example/p#:~:text=price'), 'https://shop.example/p#:~:text=price');
  assert.equal(cleanUrl('mailto:a@b.c'), null);
  assert.equal(cleanUrl('javascript:alert(1)'), null);
});

test('property: the parameters kept are the input’s own, byte for byte and in order; nothing is added', () => {
  let seed = 42;
  const rand = (n: number) => ((seed = (seed * 48271) % 2147483647), seed % n);
  const values = ['', '1', 'a%2Fb', 'x+y', '%C3%A9', 'é', 'a=b', '12.5', 'https%3A%2F%2Fx.example%2F%3Futm_source%3D1'];
  for (let i = 0; i < 3000; i++) {
    const params = Array.from({ length: rand(9) }, () => {
      const name = rand(2) ? TRACKERS[rand(TRACKERS.length)] : HARMLESS[rand(HARMLESS.length)];
      return rand(6) ? `${name}=${values[rand(values.length)]}` : name;
    });
    const base = `https://shop${rand(3)}.example/p/${rand(100)}`;
    const url = params.length ? `${base}?${params.join('&')}` : base;
    const out = cleanUrl(url)!;
    const kept = out.includes('?') ? out.slice(out.indexOf('?') + 1).split('&') : [];
    assert.equal(out.split('?')[0], base, url);
    let from = 0;
    for (const k of kept) {
      const at = params.indexOf(k, from);
      assert.ok(at >= 0, `${url} → ${out}: ${k} is not the input’s`);
      from = at + 1;
    }
    assert.deepEqual(kept, params.filter((x) => HARMLESS.includes(x.split('=')[0])), url);
    assert.equal(cleanUrl(out), out, 'cleaning again changes nothing');
  }
});

test('redirect hops of known affiliate networks give way to the address they carry, itself cleaned', () => {
  const to = 'https://shop.example/p/1?id=3&utm_source=net&irclickid=2';
  const e = encodeURIComponent(to);
  for (const hop of [
    `https://www.awin1.com/cread.php?awinmid=1&awinaffid=2&ued=${e}`,
    `https://go.skimresources.com/?id=1X&url=${e}`,
    `https://redirect.viglink.com/?key=k&u=${e}`,
    `https://www.anrdoezrs.net/click-1-2?url=${e}`,
    `https://brand.pxf.io/c/1/2/3?u=${e}`,
    `https://brand.sjv.io/c/1/2/3?u=${e}`,
    `https://click.linksynergy.com/deeplink?id=a&mid=2&murl=${e}`,
    `https://www.shareasale.com/r.cfm?b=1&u=2&m=3&urllink=${e}`,
    `https://prf.hn/click/camref:abc/destination:${e}`,
    `https://clk.tradedoubler.com/click?p=1&a=2&url=${e}`,
    `https://track.webgains.com/click.html?wgcampaignid=1&wgtarget=${e}`,
    `https://ad.admitad.com/g/abc/?ulp=${e}`,
    `https://www.google.com/url?q=${e}&sa=U`,
    `https://go.redirectingat.com/?url=${encodeURIComponent(`https://www.awin1.com/cread.php?ued=${e}`)}`,
  ])
    assert.equal(cleanUrl(hop), 'https://shop.example/p/1?id=3', hop);
  assert.ok(isAffiliateHop('https://www.anrdoezrs.net/click-1-2'), 'a hop that does not say where it goes');
  assert.ok(!isAffiliateHop('https://shop.example/url?q=https://x.example'));
});

// ---- the item --------------------------------------------------------------------------------------------------

test('the same item takes a GTIN or a part number and brand; brand and model words make it probably; look-alikes are refused', () => {
  const me = { name: NAME, brand: 'Sony', gtin: GTIN, mpn: 'WH1000XM5B' };
  assert.equal(matchOf(me, { name: 'Anything at all', gtin: GTIN }), 'same');
  assert.equal(matchOf(me, { name: 'Sony headphones', brand: 'sony', mpn: 'wh-1000xm5/b' }), 'same');
  assert.equal(matchOf(me, { name: 'Sony WH-1000XM5 Black', brand: 'Sony' }), 'probably');
  assert.equal(matchOf(me, { name: '', title: 'Sony WH1000XM5B over-ear | Shop' }), 'probably');
  assert.equal(matchOf(me, { name: 'Sony WH-1000XM5 with carrying case', brand: 'Sony' }), 'probably');
  for (const [name, more] of [
    ['Sony WH-1000XM5 Silver', { gtin: OTHER }],
    ['Sony WH-1000XM4 Black', {}],
    ['Sony WH-1000XM50', {}],
    ['Case for Sony WH-1000XM5', {}],
    ['Replacement ear pads Sony WH-1000XM5', {}],
    ['Bose WH-1000XM5 style', { brand: 'Bose' }],
    ['Sony headphones', {}],
  ] as const)
    assert.equal(matchOf(me, { name, ...more }), null, name);
  const phone = { name: 'Apple iPhone 15 128GB Black', brand: 'Apple' };
  assert.equal(matchOf(phone, { name: 'Apple iPhone 15 128 GB Blue' }), 'probably');
  for (const name of ['Apple iPhone 15 Pro 128GB', 'Apple iPhone 15 256GB', 'Apple iPhone 14 128GB', 'Apple iPhone 15e 128GB', 'Apple iPhone 15 Plus 128GB']) assert.equal(matchOf(phone, { name }), null, name);
  const mic = { name: 'Shure SM 7 B', brand: 'Shure' };
  assert.equal(matchOf(mic, { name: 'Shure SM7B Studio Microphone' }), 'probably');
  assert.equal(matchOf(mic, { name: 'Shure SM 7 dB' }), null, 'another model, though both have a 7');
  assert.equal(matchOf(mic, { name: 'Shure SM 58' }), null);
  assert.ok(speaksOf(mic, 'a year with the Shure SM7B'));
  assert.match(queriesFor({ key: 'k', ...mic, url: 'https://shop.example/m', host: 'shop.example' }).shops[0], /^Shure SM 7 B$/);
  assert.ok(nearName('https://aeeropress.com/p', ['AeroPress']) && nearName('https://aeropres.com', ['aeropress']) && nearName('https://areopress.com', ['aeropress']));
  assert.ok(!nearName('https://aeropress.de/p', ['AeroPress']) && !nearName('https://bose.com', ['Boss']) && !nearName('https://aeropress-shop.example', ['AeroPress']));
  const coded = { name: 'WH1000XM5/B', brand: 'Sony' };
  assert.equal(matchOf(coded, { name: 'Sony WH-1000XM5 Wireless Headphones' }), 'probably', 'what follows the bar is a colour');
  assert.ok(speaksOf(coded, 'Sony WH-1000XM5 after a year'));
  const set = { name: 'Eiffel tower', brand: 'LEGO®', url: 'https://www.lego.com/en-us/product/eiffel-tower-10307' };
  assert.equal(matchOf(set, { name: 'LEGO Icons Eiffel Tower' }), 'probably');
  assert.equal(matchOf(set, { name: 'LEGO 10307 Eiffel Tower' }), 'probably');
  assert.equal(matchOf(set, { name: 'LEGO Architecture 21019 The Eiffel Tower' }), null, 'another set number');
  assert.equal(matchOf({ name: 'AeroPress Coffee Maker - Clear & Colors', brand: 'AeroPress' }, { name: '', title: 'AeroPress Coffee Maker - Clear | A Shop' }), 'probably');
  assert.ok(sameShop('https://www.thomann.it/x', 'https://www.thomann.de/de/x') && sameShop('https://thermoworks.zendesk.com/a', 'https://www.thermoworks.com/p') && sameShop('shop.example.gr', 'https://example.com/p'));
  assert.ok(!sameShop('https://thomannmusic.com/x', 'https://www.thomann.de/x') && !sameShop('https://other.zendesk.com', 'https://www.thermoworks.com/p') && !sameShop('https://abc.co.uk', 'https://xyz.co.uk'));
  assert.equal(matchOf({ name: 'Copper pour-over kettle', brand: 'Ottoman' }, { name: 'Ottoman copper kettle, pour over' }), 'probably');
  assert.equal(matchOf({ name: 'Copper kettle' }, { name: 'Copper kettle' }), null, 'no brand and no model number say nothing');
  assert.equal(siteOf('https://www.shop.co.uk/x'), 'shop.co.uk');
  assert.equal(siteOf('m.theshop.example'), 'theshop.example');
});

test('only what speaks of the product is read or quoted; a maker’s own shop with an odd brand', () => {
  const kettle = { name: 'Stagg EKG Electric Kettle', brand: 'Fellow' };
  assert.ok(speaksOf(kettle, 'Kettle won’t heat - Fellow Stagg EKG - iFixit'));
  assert.ok(!speaksOf(kettle, 'Stagg Bourbon Batch 18 Review | The Daily Pour'), 'a whiskey of the same name');
  assert.ok(!speaksOf(kettle, 'Fellow travellers review their year'));
  assert.ok(speaksOf({ name: NAME, brand: 'Sony' }, 'the WH-1000XM5 after a year'));
  assert.ok(!speaksOf({ name: NAME, brand: 'Sony' }, 'Sony announces a new television'.replace('television', 'TV')));
  assert.ok(speaksOf({ name: 'Copper pour-over kettle' }, 'our copper kettle for pour over coffee'));
  assert.ok(!speaksOf({ name: 'Copper pour-over kettle' }, 'a copper pan'));
  const odd = productOfHtml(productPage({ name: 'Keychron K2 HE Keyboard', brand: 'K HE Series', price: 99 }), 'https://www.keychron.com/products/k2')!;
  assert.equal(checkedProduct(odd, 'https://www.keychron.com/products/k2').brand, 'Keychron');
  assert.equal(checkedProduct(odd, 'https://shop.example/k2').brand, 'K HE Series', 'another shop’s page: its data as it is');
});

test('queries carry the product and the country, and never the page’s own host', () => {
  const p = { ...checkedProduct(ours, PAGE), name: `${NAME} | TheShop.example` };
  const q = queriesFor(p, 'Greece');
  assert.equal(q.shops[0], `"${GTIN}"`);
  assert.match(q.shops[1], /^Sony WH1000XM5B price Greece$/);
  assert.match(q.faults, /recall defect problem$/);
  for (const s of [q.shops[0], q.shops[1], q.discussions, q.reviews, q.faults]) assert.doesNotMatch(s, /theshop|https?:|www\./i, s);
  const plain = queriesFor({ ...p, gtin: undefined, mpn: undefined }, undefined);
  assert.equal(plain.shops[0], 'Sony WH-1000XM5');
  assert.equal(withoutOwn('see www.theshop.example/p and TheShop.example now', PAGE), 'see and now');
  // A maker that sells its own: the brand stays.
  const apple = queriesFor({ key: 'k', name: 'Apple AirPods Pro 2 - Apple', brand: 'Apple', url: 'https://www.apple.com/airpods', host: 'apple.com' });
  assert.match(apple.discussions, /^Apple AirPods Pro 2/);
  assert.doesNotMatch(apple.discussions, /apple\.com/i);
});

// ---- quotes ----------------------------------------------------------------------------------------------------

const src = (n: number, text: string): PointSource => ({ n, kind: 'owners', title: 't', host: 'h', passage: text, text });

test('a point stands only with a short quote found in its own source; scores and accusations are left out', () => {
  const sources = [src(1, 'The lid broke after a month. “Never again”, said one owner of the K200.'), src(2, 'It boils fast and stays quiet.')];
  const kept = keepPoints(
    [
      { point: 'The lid breaks.', source: 1, quote: 'The lid broke after a month' },
      { point: 'Curly quotes are the same quote.', source: 1, quote: '"Never again", said one owner' },
      { point: 'Invented.', source: 1, quote: 'The handle melted on the first day' },
      { point: 'Another source’s words.', source: 1, quote: 'It boils fast and stays quiet' },
      { point: 'No such source.', source: 9, quote: 'The lid broke after a month' },
      { point: 'Two words.', source: 2, quote: 'boils fast' },
      { point: 'A word changed.', source: 2, quote: 'It boils slowly and stays quiet' },
      { point: 'Rated 4.5 out of 5 by us.', source: 2, quote: 'boils fast and stays' },
      { point: 'The shop is a scam.', source: 2, quote: 'fast and stays quiet' },
    ],
    sources,
    10,
  );
  assert.deepEqual(kept.points.map((p) => p.text), ['The lid breaks.', 'Curly quotes are the same quote.']);
  assert.equal(kept.points[1].quote, '“Never again”, said one owner', 'the source’s own writing is shown');
  assert.deepEqual(kept.dropped, { quote: 5, rules: 2 });
});

test('passages over one call’s worth are split in two, and what two calls cannot hold is cut', () => {
  assert.equal(batches([src(1, 'a'.repeat(100))]).length, 1);
  assert.deepEqual(batches([]), []);
  const big = batches(Array.from({ length: 20 }, (_, i) => src(i + 1, 'x'.repeat(7000))));
  assert.equal(big.length, 2);
  for (const b of big) assert.ok(b.reduce((n, s) => n + s.passage.length, 0) <= CALL_CHARS);
});

test('page words lose the marks of Markdown, so that a quote is found across a link', () => {
  assert.equal(plainWords('## Title\nThe [**warranty** covered it](https://x.example/a_(b)) *without* fuss ![pic](y.png)').replace(/\s+/g, ' '), 'Title The warranty covered it without fuss ');
});

// ---- signals ---------------------------------------------------------------------------------------------------

const review = (rating: number, date: string) => ({ rating, date });
const quiet = (n: number) => Array.from({ length: n }, (_, i) => review(i % 2 ? 4 : 5, new Date(Date.UTC(2025, 0, 1) + i * 9 * DAY).toISOString().slice(0, 10)));

test('signals say there is not enough under their thresholds', () => {
  const few = signalWords({ stars: starsOf({ value: 4.9, count: ENOUGH.ratings - 1 }, [], []), spread: spreadOf(quiet(ENOUGH.listed - 1)), burst: burstOf(quiet(ENOUGH.listed - 1)), incentive: incentivesOf('en', Array(ENOUGH.shown - 1).fill('Received it for free in exchange for my review.')) });
  assert.deepEqual(few.map((s) => s.enough), [false, false, false, false]);
  for (const s of few) {
    assert.ok(s.numbers.some((n) => n.startsWith('Not enough to say')), s.numbers.join(' '));
    assert.equal(s.meaning, undefined);
  }
  const alone = signalWords({ stars: starsOf({ value: 4.9, count: 500 }, [{ host: 'a', value: 4, count: 100 }, { host: 'b', value: 3, count: 3 }], []), spread: spreadOf([]), burst: burstOf([]) });
  assert.match(alone[0].numbers.at(-1)!, /places to compare with: 1 of the 2 needed/);
  assert.match(alone[3].numbers[0], /not open in a tab/);
  assert.match(signalWords({ spread: spreadOf([]), burst: burstOf([]), incentive: incentivesOf('fi', []) })[2].numbers[0], /no phrases/);
  assert.equal(signalWords({ spread: spreadOf([]), burst: burstOf([]) })[0].id, 'spread', 'stars not yet counted are not there');
});

test('signals count right on a fixture with a planted burst', () => {
  const planted = [...quiet(30), ...Array.from({ length: 15 }, (_, i) => review(5, `2025-05-0${3 + (i % 3)}`))];
  const spread = spreadOf(planted);
  assert.deepEqual(spread, { listed: 45, stars: [0, 0, 0, 15, 30] });
  const burst = burstOf(planted);
  assert.equal(burst.dated, 45);
  assert.ok(burst.burst);
  assert.deepEqual([burst.burst.count, burst.burst.from, burst.burst.to], [15, '2025-05-03', '2025-05-05']);
  assert.equal(burstOf(quiet(60)).burst, undefined, 'reviews that come evenly make none');
  assert.equal(burstOf(Array.from({ length: 40 }, () => review(5, '2025-05-03'))).burst, undefined, 'a list that spans a day says nothing');
  const shown = [...Array(18).fill('Works well, bought it with my own money and like it.'), 'I received this product for free in exchange for an honest review.', 'Incentivized review: still good.', 'Unverified purchase', 'I gifted it to my mother and she loves it.'];
  assert.deepEqual(incentivesOf('en-GB', shown), { shown: 22, said: 3 });
  assert.deepEqual(incentivesOf('de', [...Array(20).fill('Gut.'), 'Das Produkt wurde mir kostenlos zur Verfügung gestellt.']), { shown: 21, said: 1 });
  const stars = starsOf({ value: 4.9, count: 1240 }, [{ host: 'a.example', value: 4.2, count: 300 }, { host: 'b.example', value: 4.0, count: 100 }], [{ host: 'c.example', value: 3.9 }]);
  const words = signalWords({ stars, spread, burst, incentive: incentivesOf('en', shown) }, (d) => d);
  assert.deepEqual(words.map((w) => w.enough), [true, true, true, true]);
  assert.match(words[0].numbers[1], /Other shops: 4\.2 on average, from 400 ratings at 2 of them/);
  assert.match(words[0].meaning!, /higher than elsewhere/);
  assert.match(words[1].numbers[0], /Of 45 reviews .*5★ 30, 4★ 15/);
  assert.match(words[2].numbers[0], /15 of the 45 dated reviews listed \(33%\) were written from 2025-05-03 to 2025-05-05/);
  assert.match(words[3].numbers[0], /^3 of the 22/);
  // No verdict anywhere: no score or grade, and nothing or no one called fake.
  const all = JSON.stringify([words, signalWords({ stars: starsOf({ value: 2, count: 99 }, stars.shops, []), spread: spreadOf(quiet(40)), burst: burstOf(quiet(60)), incentive: incentivesOf('en', Array(30).fill('fine and good and nice')) }), droppedWords({ quote: 1, rules: 1 }), LINKS_LINE]);
  assert.doesNotMatch(all, /\bfake|scam|fraud|trust score|\bgrade\b|suspicious|dishonest/i);
});

test('a page’s reviews are counted past the twenty the price chip reads', () => {
  const html = productPage({ name: NAME, brand: 'Sony', price: 1, reviews: Array.from({ length: 45 }, (_, i) => ({ '@type': 'Review', reviewRating: { ratingValue: 10, bestRating: 10 }, datePublished: `2025-0${1 + (i % 9)}-01`, reviewBody: 'ok' })) });
  assert.equal(productOfHtml(html, PAGE)!.reviews.length, 20);
  const all = productOfHtml(html, PAGE, { reviews: 500 })!;
  assert.equal(all.reviews.length, 45);
  assert.equal(all.reviews[0].rating, 5, 'out of 5, whatever the page’s scale');
});

test('a recall is shown only when the brand and the model words stand in it as words', () => {
  const got = matchingRecalls(RECALLS, { name: NAME, brand: 'Sony', mpn: 'WH1000XM5B' });
  assert.deepEqual(got.map((x) => x.url), ['https://www.cpsc.gov/Recalls/2026/sony']);
  assert.equal(got[0].hazard, 'The battery can overheat.');
  assert.equal(got[0].date, '2026-03-01');
  assert.deepEqual(matchingRecalls(RECALLS, { name: 'Anker PowerCore 10000', brand: 'Anker' }), []);
  assert.deepEqual(matchingRecalls([{ Title: 'Trankerloop 10000 PowerCore', URL: 'https://www.cpsc.gov/x', Products: [] }], { name: 'Anker PowerCore 10000', brand: 'Anker' }), []);
  assert.deepEqual(matchingRecalls(RECALLS, { name: NAME }), [], 'no brand, nothing');
});

// ---- one run ---------------------------------------------------------------------------------------------------

test('one run: the right shops, quoted points, the recall, the signals, within its allowances, and never the page’s host', async () => {
  const w = world();
  const c = await run(w);
  assert.deepEqual(Object.values(c.parts).map((p) => p.state), ['done', 'done', 'done', 'done'], JSON.stringify(c.parts));
  assert.deepEqual(
    c.shops.map((s) => [s.host, s.match, s.read, s.price]),
    [
      ['beta.example.gr', 'same', true, 319],
      ['alpha.example', 'same', true, 299],
      ['epsilon.example', 'probably', false, undefined],
      ['zeta.example', 'probably', false, undefined],
    ],
    'the buyer’s country first among the same items; the look-alikes, the case and the page’s own shop are not there',
  );
  assert.equal(c.shops[1].url, 'https://alpha.example/sony-xm5', 'tracking and affiliate parameters are gone');
  assert.deepEqual(c.owners.map((p) => p.text), ['The hinge of one owner’s pair cracked after months.', 'Noise cancelling measured as very strong.']);
  assert.deepEqual(c.faults.map((p) => p.text), ['Hinges are reported to crack without a drop.']);
  // Dropped: the invented quote, the other source's words and the too long one; the score and the accusation.
  assert.deepEqual(c.dropped, { quote: 3, rules: 2 });
  for (const p of [...c.owners, ...c.faults]) assert.ok(c.sources.some((s) => s.n === p.source));
  assert.equal(c.sources.find((s) => s.n === c.faults[0].source)!.excerpt, true);
  assert.equal(c.sources.find((s) => s.host === 'tester.example')!.url, 'https://tester.example/reviews/xm5');
  assert.deepEqual(c.recalls.map((x) => x.title), ['Sony Recalls WH-1000XM5 Headphones Due to Fire Hazard']);
  assert.equal(c.recallList, 'asked');
  assert.deepEqual(c.signals.stars!.shop, { value: 4.8, count: 1240 });
  assert.deepEqual(c.signals.stars!.shops.map((s) => s.host).sort(), ['alpha.example', 'beta.example.gr']);
  assert.deepEqual(c.signals.stars!.reviewers, [{ host: 'tester.example', value: 4 }], 'a page that sells nothing counts as a reviewer');
  // The allowances, as the stand-ins counted them.
  assert.equal(w.searches.length, 4, 'enough shops from the first search: no second');
  assert.ok(w.loads.length <= 14, String(w.loads.length));
  assert.equal(w.asks.length, 1);
  assert.equal(w.recalls.length, 1);
  assert.deepEqual(c.used, { searches: 4, fetches: w.loads.length, models: 1, recalls: 1, credits: 12 });
  assert.deepEqual(w.searches.find((s) => s.text.startsWith('"'))!.categories, ['commerce']);
  assert.deepEqual(w.searches.find((s) => /owners/.test(s.text))!.categories, ['discussion']);
  assert.deepEqual(w.searches.find((s) => /review tested/.test(s.text))!.categories, ['review']);
  // The page's own host and address are in no request that leaves, and its shop is neither fetched nor quoted.
  const sent = JSON.stringify([w.searches, w.recalls, w.asks]);
  assert.doesNotMatch(sent, /theshop|sony-wh-1000xm5-black\.html|aff-21/i);
  assert.ok(!w.loads.some((u) => /theshop/.test(u)), w.loads.join(' '));
  assert.ok(!w.loads.some((u) => /youtube|reddit/.test(u)));
  assert.ok(!w.loads.some((u) => /utm_|irclickid|tag=/.test(u)), 'pages are fetched without the tracking too');
});

test('without the live categories, plain searches', async () => {
  const w = world({ categories: [] });
  await run(w);
  assert.ok(w.searches.every((s) => s.categories.length === 0));
});

test('at the most: 5 searches, 14 fetches and 2 helper calls, however much there is to read', async () => {
  const many = Array.from({ length: 30 }, (_, i) => r(`https://s${i}.example/p`, i < 2 ? 'Sony WH-1000XM5' : 'Something else'));
  const pages: Record<string, string> = {};
  for (let i = 0; i < 30; i++) pages[`https://s${i}.example/p`] = productPage({ name: 'Something else', price: 3 });
  const lots = Array.from({ length: 8 }, (_, i) => r(`https://f${i}.example/p`, 'Sony WH-1000XM5 fault', `Sony WH-1000XM5 ${'a long account of a fault that someone had '.repeat(40)}`));
  const w = world({ shops: many, pages, faults: lots, answer: () => 'no JSON at all', passage: (t) => t.slice(0, 100) });
  const readers = Array.from({ length: 8 }, (_, i) => r(`https://v${i}.example/t`, 'Sony WH-1000XM5 talk'));
  for (const x of readers) pages[x.url] = `<body>${para('word '.repeat(4000))}</body>`;
  const search = w.env.search;
  w.env.search = async (text, o) => {
    const out = await search(text, o);
    return /owners experience|review tested/.test(text) ? { results: readers } : out;
  };
  w.env.passages = async (_q, text) => 'y'.repeat(Math.min(7000, text.length));
  const c = await run(w);
  assert.equal(w.searches.length, 5, 'fewer than three shops came up: a second search');
  assert.equal(w.loads.length, 14);
  assert.equal(w.asks.length, 2, 'two calls’ worth of passages, and no more calls');
  assert.deepEqual(c.used, { searches: 5, fetches: 14, models: 2, recalls: 1, credits: 9 });
  assert.equal(c.parts.owners.state, 'failed');
  assert.equal(c.parts.shops.state, 'done');
  // One call's worth that is not answered is asked once more, and no further.
  const small = world({ answer: () => 'nonsense' });
  const s = await run(small);
  assert.equal(small.asks.length, 2);
  assert.match(s.parts.owners.error!, /did not answer with points/);
  assert.equal(s.recalls.length, 1, 'the recall list stands without the model');
});

test('a search that cannot answer fails its parts and says why', async () => {
  const w = world();
  w.env.search = async () => {
    throw new Error('No search provider could answer.');
  };
  const c = await run(w);
  assert.equal(c.parts.shops.state, 'failed');
  assert.match(c.parts.shops.error!, /No search provider/);
  assert.equal(c.parts.owners.state, 'failed');
  assert.equal(c.parts.faults.state, 'failed');
  assert.equal(c.parts.signals.state, 'done');
  assert.equal(w.asks.length, 0, 'nothing to quote: no model');
});

// ---- kept results ----------------------------------------------------------------------------------------------

test('a result is kept 7 days: a new press searches nothing; Check again does; history takes it', async () => {
  db.exec('delete from browser_product_pages');
  const w = world();
  const told: ShopCheck[] = [];
  let now = Date.now();
  const checks = new ShopChecks({ db, env: w.env, changed: (c) => told.push(c), now: () => now });
  clearShopChecks(db, undefined, 0);
  const key = input().product.key;
  const first = checks.start(input());
  assert.equal(first.running, true);
  assert.equal(checks.start(input()), first, 'one under way for a product');
  await checks.settled(key);
  assert.equal(told.at(-1)!.running, false);
  assert.ok(told.some((c) => c.parts.shops.step === 'read'), 'progress is told as the parts arrive');
  const n = w.searches.length;
  now += CHECK_KEPT_MS - 1000;
  assert.equal(checks.start(input()).running, false);
  assert.equal(w.searches.length, n, 'pressing again costs nothing');
  assert.ok(checkAtPage(db, 'http://theshop.example/p/sony-wh-1000xm5-black.html?srsltid=abc&tag=aff-21&utm_source=x#reviews', now), 'the page, however you came to it');
  assert.equal(checks.start(input(), true).running, true);
  await checks.settled(key);
  assert.ok(w.searches.length > n);
  assert.equal(keptCheck(db, key, now + CHECK_KEPT_MS + 1000), null, 'after 7 days it is gone');
  // The chip: the same item cheaper elsewhere, and only the same.
  assert.deepEqual(cheaperElsewhere(db, key, 329, 'EUR', now), { price: 299, currency: 'EUR', host: 'alpha.example' });
  assert.equal(cheaperElsewhere(db, key, 299, 'EUR', now), null);
  assert.equal(cheaperElsewhere(db, key, 329, 'USD', now), null, 'no currency is converted');
  savePage(db, highlightKey(PAGE)!, PAGE, { key, name: NAME, choices: [{ price: 329, currency: 'EUR', value: '€329' }], main: 0 }, now);
  assert.deepEqual(productState(db, PAGE, now)!.chip, { kind: 'elsewhere', price: 299, currency: 'EUR', host: 'alpha.example' });
  addPoint(db, { key, at: now - DAY, price: 349, currency: 'EUR', host: 'theshop.example', source: 'visit' });
  assert.equal(productState(db, PAGE, now)!.chip!.kind, 'price', 'a change you saw comes first');
  // Cleared since a time before it was run.
  clearShopChecks(db, now + 1000);
  assert.ok(keptCheck(db, key, now), 'what was checked before the time stays');
  clearShopChecks(db, now - 1000);
  assert.equal(keptCheck(db, key, now), null);
  assert.equal(checks.get(key), null);
  // Forgetting the product takes its check.
  checks.start(input());
  await checks.settled(key);
  now += 1;
  assert.ok(forgetProduct(db, key));
  assert.equal(keptCheck(db, key, now), null);
});

test('history cleared while a check runs, and a part that failed: nothing is kept', async () => {
  let open!: () => void;
  const w = world({ gate: new Promise<void>((r) => (open = r)) });
  clearShopChecks(db, undefined, 0);
  const checks = new ShopChecks({ db, env: w.env, changed: () => {} });
  const key = input().product.key;
  checks.start(input());
  await wait(5);
  clearShopChecks(db);
  open();
  await checks.settled(key);
  assert.equal(keptCheck(db, key, Date.now()), null);
  await wait(2);
  const bad = world({ answer: () => 'nothing' });
  const failing = new ShopChecks({ db, env: bad.env, changed: () => {} });
  failing.start(input());
  await failing.settled(key);
  assert.equal(keptCheck(db, key, Date.now()), null);
  assert.equal(failing.get(key)!.parts.owners.state, 'failed', 'shown while the server runs');
  const asks = bad.asks.length;
  failing.start(input());
  await failing.settled(key);
  assert.ok(bad.asks.length > asks, 'a new press tries again');
});

// ---- the routes ------------------------------------------------------------------------------------------------

test('agents are refused the check’s routes', () => {
  for (const [m, p] of [
    ['GET', '/api/browser/browsing/products/page'],
    ['GET', '/api/browser/browsing/products/check'],
    ['POST', '/api/browser/browsing/products/check'],
  ])
    assert.equal(ruleFor(m, p).level, 'refuse', `${m} ${p}`);
});

test('the routes: a private tab has no item; a tab’s product is checked; again by its key', async () => {
  clearShopChecks(db, undefined, 0);
  await wait(2);
  const w = world();
  const events: ServerEvent[] = [];
  const html = productPage({ name: NAME, brand: 'Sony', gtin: GTIN, mpn: 'WH1000XM5B', price: 329, rating: [4.8, 1240] });
  const reads: string[] = [];
  const tab = (url: string, page: string, incognito = false) => ({
    url,
    incognito,
    async evaluate<T>(expression: string) {
      reads.push(expression);
      if (expression === REVIEWS_SCRIPT) return { lang: 'en', reviews: Array(25).fill('Bought it myself, works as it should.') } as T;
      const jsonld = [...page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
      return { jsonld, html: '' } as T;
    },
  });
  const tabs: Record<string, ReturnType<typeof tab>> = { t1: tab(PAGE, html), secret: tab(PAGE, html, true), blog: tab('https://blog.example/post', '<p>words</p>'), file: tab('file:///tmp/a.html', html) };
  const env: CheckRouteEnv = { check: w.env, tab: (id) => tabs[id], person: () => ({ language: 'English' }), sends: () => ({ search: 'Naget Search', model: 'Claude' }) };
  const app = Fastify();
  app.setErrorHandler((e: Error, _req, reply) => reply.status(e instanceof HttpError ? e.status : 500).send({ error: e.message }));
  const checks = shopCheckRoutes({ app, db, broadcast: (e: ServerEvent) => events.push(e) } as unknown as Deps, env);
  const call = async <T = CheckAnswer & { error?: string; product?: { key: string; name: string } | null }>(method: 'GET' | 'POST', url: string, body?: object) => {
    const res = await app.inject({ method, url: `/api/browser/browsing/products/${url}`, ...(body ? { payload: body } : {}) });
    return { status: res.statusCode, body: res.json() as T };
  };
  const gate = desktopGate.inside;
  desktopGate.inside = () => true;
  try {
    for (const [m, url, body] of [['GET', 'page?target=secret'], ['GET', 'check?target=secret'], ['POST', 'check', { target: 'secret' }]] as const) {
      const res = await call(m, url, body);
      assert.equal(res.status, 409, `${m} ${url}`);
    }
    assert.equal(reads.length, 0, 'nothing of a private tab is read');
    assert.equal(w.searches.length, 0);
    assert.equal((await call('GET', 'page?target=t1')).body.product!.name, NAME);
    assert.equal((await call('GET', 'page?target=blog')).body.product, null);
    assert.equal((await call('POST', 'check', { target: 'blog' })).status, 409);
    assert.equal((await call('POST', 'check', { target: 'file' })).status, 409);
    assert.equal((await call('POST', 'check', { target: 'nope' })).status, 404);
    assert.equal((await call('POST', 'check', {})).status, 400);
    assert.equal((await call('POST', 'check', { key: 'gtin:none' })).status, 404);
    const before = await call('GET', 'check?target=t1');
    assert.equal(before.body.check, null);
    assert.deepEqual(before.body.sends, { search: 'Naget Search', model: 'Claude' });
    const started = await call('POST', 'check', { target: 't1' });
    assert.equal(started.status, 200, JSON.stringify(started.body));
    const key = started.body.check!.key;
    assert.equal(key, `gtin:0${GTIN}`);
    await checks.settled(key);
    const done = (await call('GET', `check?key=${encodeURIComponent(key)}`)).body.check!;
    assert.equal(done.running, false);
    assert.deepEqual(done.signals.incentive, { shown: 25, said: 0 });
    assert.equal((await call('GET', `check?url=${encodeURIComponent(PAGE)}`)).body.check!.key, key);
    assert.ok(events.some((e) => e.t === 'feature' && e.id === 'shopcheck'));
    assert.ok(events.some((e) => e.t === 'feature' && e.id === 'watch'), 'the chip hears of it');
    // From anywhere, by key: kept, then again, with the signals the tab gave.
    desktopGate.inside = () => false;
    const n = w.searches.length;
    assert.equal((await call('POST', 'check', { key })).body.check!.running, false);
    assert.equal(w.searches.length, n);
    assert.equal((await call('POST', 'check', { key, again: true })).body.check!.running, true);
    await checks.settled(key);
    assert.ok(w.searches.length > n);
    assert.deepEqual(checks.get(key)!.signals.incentive, { shown: 25, said: 0 });
    assert.equal((await call('POST', 'check', { target: 't1' })).status, 409, 'reading a tab is the desktop app’s');
    // Check again from a tab that moved to another page: the product is checked by its key.
    desktopGate.inside = () => true;
    const moved = await call('POST', 'check', { target: 'blog', key, again: true });
    assert.equal(moved.status, 200, JSON.stringify(moved.body));
    assert.equal(moved.body.check!.product.url, PAGE);
    await checks.settled(key);
  } finally {
    desktopGate.inside = gate;
    await app.close();
  }
});

test('in a real Chromium, the tab’s script hands over the reviews the page shows', async () => {
  const chrome = findChromes().find((c) => c.source !== 'desktop');
  if (!chrome) return console.log('skip the reviews script in a real Chromium: none found');
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-shopcheck-chrome-'));
  const { proc, wsUrl } = await launchChrome(chrome, { userDataDir, headless: true });
  const cdp = await Cdp.connect(wsUrl);
  try {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    await cdp.send('Page.enable', {}, sessionId);
    const card = (i: number) => `<div class="review-card r${1000 + i}"><div class="review-head">Buyer number ${i}, who bought it in the shop</div><div class="review-text">${i < 3 ? 'I received this product for free in exchange for my honest review.' : 'Sturdy, quiet and quick. I would buy it again without a second thought.'}</div></div>`;
    const html = `<!doctype html><html lang="en"><body><section class="reviews"><h2>Reviews of this product from our buyers</h2>${Array.from({ length: 26 }, (_, i) => card(i)).join('')}<div class="review-card" style="display:none">A hidden review that nobody sees on this page at all.</div></section></body></html>`;
    await cdp.send('Page.navigate', { url: `data:text/html;charset=utf-8,${encodeURIComponent(html)}` }, sessionId);
    await wait(600);
    const got = await cdp.send('Runtime.evaluate', { expression: REVIEWS_SCRIPT, returnByValue: true }, sessionId);
    assert.equal(got.exceptionDetails, undefined, JSON.stringify(got.exceptionDetails));
    assert.deepEqual(shownReviews(got.result.value), { shown: 26, said: 3 });
  } finally {
    await cdp.send('Browser.close').catch(() => {});
    cdp.close();
    proc.kill();
    await wait(300);
    fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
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
fs.rmSync(home, { recursive: true, force: true });
console.log(`${passed}/${tests.length} passed`);
process.exit(process.exitCode ?? 0);
