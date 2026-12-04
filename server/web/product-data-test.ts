// Script tests for the product reader (shared/product.ts) and its gatherer: saved pages of real shops (fixtures/products)
// read to the fields expected, and pages written here for what those do not show.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/web/product-data-test.ts
//   DATA_DIR=/tmp/hydor-test-product node dist/dev/product-data-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { gtinOf, mainOffer, priceChoices, priceValue, productKey, readProduct, type Product } from '../../shared/product.ts';
import { APP_ROOT } from '../config.ts';
import { productOfHtml, productOfTab } from './product-data.ts';

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

const dir = path.join(APP_ROOT, 'server/web/fixtures/products');

const brief = (p: Product | null, url: string) => {
  if (!p) return null;
  const o = mainOffer(p, url);
  return JSON.parse(JSON.stringify({ name: p.name, brand: p.brand, gtin: p.gtin, sku: p.sku, rating: p.rating?.value, key: productKey(p, url), offers: p.offers.length, prices: priceChoices(p).length, price: o?.price, from: o?.from, currency: o?.currency, availability: o?.availability }));
};

const expected = JSON.parse(fs.readFileSync(path.join(dir, 'expected.json'), 'utf8')) as Record<string, { file?: string; url: string; product: unknown }>;

test('saved pages of real shops read to the fields expected', () => {
  const names = Object.keys(expected);
  assert.ok(names.filter((n) => expected[n].product).length >= 40, 'at least 40 product pages');
  const wrong: string[] = [];
  for (const n of names) {
    const e = expected[n];
    const got = brief(productOfHtml(fs.readFileSync(path.join(dir, `${e.file ?? n}.html`), 'utf8'), e.url), e.url);
    try {
      assert.deepEqual(got, e.product);
    } catch {
      wrong.push(`${n}: ${JSON.stringify(got)}`);
    }
  }
  assert.deepEqual(wrong, []);
});

const page = (blocks: unknown[], body = '') => `<html><head>${blocks.map((b) => `<script type="application/ld+json">${typeof b === 'string' ? b : JSON.stringify(b)}</script>`).join('')}</head><body>${body}</body></html>`;
const URL_ = 'https://shop.example/p/kettle';
const kettle = (offers: unknown, more: object = {}) => ({ '@context': 'https://schema.org', '@type': 'Product', name: 'Kettle', offers, ...more });
const read = (blocks: unknown[], body = '', url = URL_) => productOfHtml(page(blocks, body), url);

test('the selling price is not the list price or a maximum', () => {
  const p = read([
    kettle({
      '@type': 'Offer',
      priceCurrency: 'EUR',
      priceSpecification: [
        { '@type': 'UnitPriceSpecification', priceType: 'https://schema.org/ListPrice', price: 399 },
        { '@type': 'PriceSpecification', priceType: 'https://schema.org/MaximumPrice', price: 500 },
        { '@type': 'UnitPriceSpecification', price: 289, priceCurrency: 'EUR' },
      ],
    }),
  ])!;
  assert.equal(p.offers[0].price, 289);
  const onlyList = read([kettle({ '@type': 'Offer', availability: 'https://schema.org/InStock', priceSpecification: { priceType: 'ListPrice', price: 399 } })])!;
  assert.equal(onlyList.offers[0].price, undefined);
  const beside = read([kettle({ price: '250.00', priceCurrency: 'EUR', priceSpecification: { priceType: 'https://schema.org/StrikethroughPrice', price: 399 } })])!;
  assert.equal(beside.offers[0].price, 250);
});

test('a GTIN needs its check digit', () => {
  assert.equal(gtinOf('4006381333931'), '4006381333931');
  assert.equal(gtinOf('4006381333932'), undefined);
  assert.equal(gtinOf('036000291452'), '036000291452');
  assert.equal(gtinOf('96385074'), '96385074');
  assert.equal(gtinOf('10012345000017'), '10012345000017');
  for (const bad of ['12345', '0000000000000', 'abcdefghijklm', '', undefined, '40063813339310']) assert.equal(gtinOf(bad), undefined, String(bad));
  const p = read([kettle({ price: 5, priceCurrency: 'EUR' }, { gtin13: '4006381333932', sku: 'K1' })])!;
  assert.equal(p.gtin, undefined);
  assert.equal(productKey(p, 'https://www.shop.example/p/kettle?utm_source=x'), 'shop.example|K1');
  assert.equal(productKey({}, 'https://www.shop.example/p/kettle/?utm_source=x&size=2#top'), 'shop.example/p/kettle?size=2');
  // One GTIN at two shops is one product.
  assert.equal(productKey({ gtin: '036000291452' }, 'https://a.example/x'), productKey({ gtin: '0036000291452' }, 'https://b.example/y'));
});

test('a price that is not plain digits is read by the currency’s habits and marked', () => {
  assert.deepEqual(priceValue('289.90', 'EUR'), { price: 289.9 });
  assert.deepEqual(priceValue('1.299,00', 'EUR'), { price: 1299, uncertain: true });
  assert.deepEqual(priceValue('1,299.00', 'USD'), { price: 1299, uncertain: true });
  assert.deepEqual(priceValue('€ 12,50', 'EUR'), { price: 12.5, uncertain: true });
  assert.equal(priceValue('0'), undefined);
  assert.equal(priceValue('from 10 to 20'), undefined);
  assert.equal(priceValue('call us'), undefined);
});

test('an aggregate offer shows its lowest price as “from”, and offers under it are read when it names none', () => {
  const a = read([kettle({ '@type': 'AggregateOffer', lowPrice: '10', highPrice: '20', offerCount: 3, priceCurrency: 'USD' })])!;
  assert.deepEqual([a.offers[0].price, a.offers[0].from], [10, true]);
  const one = read([kettle({ '@type': 'AggregateOffer', lowPrice: 10, highPrice: 10, offerCount: 1, priceCurrency: 'USD' })])!;
  assert.equal(one.offers[0].from, undefined);
  const under = read([kettle({ '@type': 'AggregateOffer', priceCurrency: 'GBP', offers: [{ '@type': 'Offer', price: 8, availability: 'OutOfStock' }, { '@type': 'Offer', price: 9, availability: 'InStock' }] })])!;
  assert.deepEqual(under.offers.map((o) => [o.price, o.currency, o.availability]), [[8, 'GBP', 'OutOfStock'], [9, 'GBP', 'InStock']]);
  assert.equal(mainOffer(under, URL_)!.price, 9, 'the one that can be had');
});

test('references by id in a graph are followed, and sloppy JSON is forgiven', () => {
  const p = read([{ '@graph': [{ '@type': 'WebPage', mainEntity: { '@id': '#p' } }, { '@type': 'Product', '@id': '#p', name: 'Kettle &amp; lid', offers: { '@id': '#o' }, brand: { '@id': '#b' } }, { '@type': 'Offer', '@id': '#o', price: 30, priceCurrency: 'EUR' }, { '@type': 'Brand', '@id': '#b', name: 'Acme' }] }])!;
  assert.deepEqual([p.name, p.brand, p.offers[0].price], ['Kettle & lid', 'Acme', 30]);
  const sloppy = read(['<!-- {"@type":"Product","name":"Line\none","offers":{"price":"4","priceCurrency":"EUR",},} -->'])!;
  assert.equal(sloppy.offers[0].price, 4);
  assert.equal(read(['{ not json at all']), null);
});

test('microdata and RDFa are read as JSON-LD is', () => {
  const micro = read([], '<div itemscope itemtype="https://schema.org/Product"><h1 itemprop="name">Pan</h1><meta itemprop="gtin13" content="4006381333931"><div itemprop="offers" itemscope itemtype="https://schema.org/Offer"><span itemprop="price" content="12.50">12,50 €</span><meta itemprop="priceCurrency" content="EUR"><link itemprop="availability" href="https://schema.org/BackOrder"></div></div>')!;
  assert.deepEqual([micro.name, micro.gtin, micro.offers[0].price, micro.offers[0].availability], ['Pan', '4006381333931', 12.5, 'BackOrder']);
  const rdfa = read([], '<div vocab="https://schema.org/" typeof="Product"><span property="name">Pot</span><div property="offers" typeof="Offer"><span property="price" content="7">7</span><span property="priceCurrency" content="USD">$</span><link property="availability" href="https://schema.org/SoldOut"></div></div>')!;
  assert.deepEqual([rdfa.name, rdfa.offers[0].price, rdfa.offers[0].currency, rdfa.offers[0].availability], ['Pot', 7, 'USD', 'SoldOut']);
});

test('a variant is the one whose address the page is', () => {
  const group = {
    '@type': 'ProductGroup',
    name: 'Shirt',
    hasVariant: [
      { '@type': 'Product', name: 'Shirt S', sku: 'S', offers: { price: 10, priceCurrency: 'EUR', url: 'https://shop.example/p/shirt?size=s' } },
      { '@type': 'Product', name: 'Shirt L', sku: 'L', offers: { price: 12, priceCurrency: 'EUR', url: 'https://shop.example/p/shirt?size=l' } },
    ],
  };
  const l = read([group], '', 'https://shop.example/p/shirt?size=l')!;
  assert.deepEqual([l.name, l.sku, l.offers.length, l.offers[0].price], ['Shirt L', 'L', 1, 12]);
  const any = read([group], '', 'https://shop.example/p/shirt')!;
  assert.deepEqual(priceChoices(any).map((o) => [o.variant, o.price]), [['Shirt S', 10], ['Shirt L', 12]]);
});

test('a listing is no product page, and a thing’s page wins over the cards round it', () => {
  const card = (i: number) => ({ '@type': 'Product', name: `Thing ${i}`, offers: { price: i, priceCurrency: 'EUR', url: `https://shop.example/p/thing-${i}` } });
  assert.equal(read([{ '@type': 'ItemList', itemListElement: [1, 2, 3, 4, 5].map((i) => ({ '@type': 'ListItem', item: card(i) })) }], '', 'https://shop.example/c/things'), null);
  assert.equal(read([[1, 2, 3, 4, 5].map(card)].flat(), '', 'https://shop.example/c/things'), null);
  assert.equal(read([1, 2, 3, 4, 5].map(card), '', 'https://shop.example/p/thing-3')!.name, 'Thing 3');
});

test('what a tab hands over reads as the page does', () => {
  const p = productOfTab({ jsonld: [JSON.stringify(kettle({ price: 3, priceCurrency: 'EUR' }))], html: '' }, URL_)!;
  assert.equal(p.offers[0].price, 3);
  assert.equal(productOfTab({ jsonld: [], html: '<div itemscope itemtype="http://schema.org/Product"><b itemprop="name">Cup</b></div>' }, URL_)!.name, 'Cup');
  assert.equal(productOfTab(null, URL_), null);
  assert.equal(productOfTab({ jsonld: 'x', html: 5 }, URL_), null);
  assert.equal(readProduct({ jsonld: [], items: [] }, URL_), null);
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
console.log(`${passed}/${tests.length} passed`);
