// Script test for the conversion and price maths of the price-per-unit UI (unit-price-math.ts): units, multipacks, deals,
// ranking, and what a quantity costs each way.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/unit-price-math-test.ts && node dist/dev/unit-price-math-test.js
import assert from 'node:assert/strict';
import { costFor, costOf, defaultPer, packPrice, parseDeal, parseSize, perBase, perUnitsFor, rank, sizeOf, type Offer } from './unit-price-math';

let passed = 0;
let total = 0;
const test = (name: string, fn: () => void) => {
  total++;
  try {
    fn();
    passed++;
  } catch (e) {
    console.error(`FAIL ${name}\n  ${(e as Error).message}`);
  }
};
const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`);
const offer = (price: number, size: unknown, unit: unknown, packs: unknown = null, deal: unknown = null): Offer => {
  const p = parseSize(size, unit, packs)!;
  return { price, size: p.size, packs: p.packs, deal: parseDeal(deal) };
};

test('units to base', () => {
  near(sizeOf(1, 'kg')!.base, 1000);
  near(sizeOf(16, 'oz')!.base, 453.59237 );
  near(sizeOf(1, 'lb')!.base, 453.59237);
  near(sizeOf(1, 'gal')!.base, 3785.411784);
  near(sizeOf(12, 'fl oz')!.base, 12 * 29.5735295625);
  near(sizeOf(75, 'cl')!.base, 750);
  assert.equal(sizeOf(60, 'sheets')!.dim, 'count');
  assert.equal(sizeOf(60, 'sheets')!.thing, 'sheet');
  assert.equal(sizeOf(24, 'count')!.thing, '');
  assert.equal(sizeOf(2, 'loads')!.thing, 'load');
  assert.equal(sizeOf(0, 'g'), null);
  assert.equal(sizeOf(500, 'g')!.imperial, false);
  assert.equal(sizeOf(2, 'lb')!.imperial, true);
});

test('sizes written many ways, multipacks included', () => {
  assert.equal(parseSize('500 g', null)!.size.base, 500);
  assert.equal(parseSize(1.5, 'l')!.size.base, 1500);
  assert.equal(parseSize('1,5 l', null)!.size.base, 1500);
  const six = parseSize('6 x 330 ml', null)!;
  assert.equal(six.packs, 6);
  assert.equal(six.size.base, 330);
  assert.equal(parseSize('6×330ml', null)!.packs, 6);
  assert.equal(parseSize(330, 'ml', 6)!.packs, 6);
  assert.equal(parseSize('12 fl oz', null)!.size.dim, 'volume');
  assert.equal(parseSize('big', null), null);
  assert.equal(parseSize(null, 'g'), null);
});

test('deals in words', () => {
  assert.deepEqual(parseDeal('3 for 2'), { buy: 3, pay: 2, total: null, off: null });
  assert.deepEqual(parseDeal('Buy 2 get 1 free'), { buy: 3, pay: 2, total: null, off: null });
  assert.deepEqual(parseDeal('1+1 free'), { buy: 2, pay: 1, total: null, off: null });
  assert.deepEqual(parseDeal('2 for 5'), { buy: 2, pay: null, total: 5, off: null });
  assert.deepEqual(parseDeal('2 for $5'), { buy: 2, pay: null, total: 5, off: null });
  assert.deepEqual(parseDeal('3 for 7.50'), { buy: 3, pay: null, total: 7.5, off: null });
  assert.deepEqual(parseDeal('20% off'), { buy: 1, pay: null, total: null, off: 0.2 });
  assert.deepEqual(parseDeal('half price'), { buy: 1, pay: null, total: null, off: 0.5 });
  assert.equal(parseDeal('sale'), null);
  assert.equal(parseDeal(null), null);
});

test('what packs cost with a deal', () => {
  const d32 = parseDeal('3 for 2');
  near(costOf(3, d32, 3), 6);
  near(costOf(3, d32, 4), 9, 1e-9);
  near(costOf(3, d32, 2), 6);
  near(costOf(4, parseDeal('2 for 5'), 5), 2 * 5 + 4);
  near(costOf(10, parseDeal('20% off'), 2), 16);
  near(packPrice(3, d32), 2);
  near(packPrice(3, null), 3);
});

test('price per base unit, multipacks and deals', () => {
  near(perBase(offer(2.4, 500, 'g')), 0.0048);
  near(perBase(offer(4, 6, null)), 4 / 6);
  near(perBase(offer(6.6, '6 x 330 ml', null)), 6.6 / 1980);
  near(perBase(offer(3, 500, 'g', null, '3 for 2')), 2 / 500);
});

test('ranking: cheapest first, how much more the others cost', () => {
  const offers = [offer(2.4, 500, 'g'), offer(4, 1, 'kg'), offer(1.3, 200, 'g')];
  const r = rank(offers);
  assert.deepEqual(r.map((x) => x.index), [1, 0, 2]);
  near(r[0].moreThanBest, 0);
  near(r[1].moreThanBest, 0.2);
  near(r[2].moreThanBest, 0.625);
  assert.deepEqual(rank([]), []);
  assert.deepEqual(rank([offer(2, 100, 'g'), offer(4, 200, 'g')]).map((x) => x.moreThanBest), [0, 0], 'a tie');
});

test('display units', () => {
  assert.deepEqual(perUnitsFor('mass').map((p) => p.key), ['kg', '100g', 'lb', 'oz']);
  assert.equal(defaultPer('mass', false, 0.005).key, 'kg');
  assert.equal(defaultPer('mass', true, 0.005).key, 'lb');
  assert.equal(defaultPer('volume', false, 0.002).key, 'l');
  assert.equal(defaultPer('count', false, 0.01).key, '100');
  assert.equal(defaultPer('count', false, 0.4).key, 'item');
});

test('a quantity bought in whole packs, what is left over, and the price each way', () => {
  const big = offer(10, 2, 'kg');
  const small = offer(3, 500, 'g');
  const a = costFor(big, 3000);
  assert.deepEqual([a.packs, a.cost, a.leftover], [2, 20, 1000]);
  const b = costFor(small, 3000);
  assert.deepEqual([b.packs, b.cost, b.leftover], [6, 18, 0]);
  assert.equal(costFor(small, 100).packs, 1, 'at least one pack');
  assert.equal(costFor(small, 1500).packs, 3, 'an exact fit needs no spare pack');
  near(costFor(offer(3, 500, 'g', null, '3 for 2'), 1500).cost, 6);
});

console.log(`${passed}/${total} passed`);
process.exit(passed === total ? 0 : 1);
