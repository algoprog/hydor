// Script test for the numbers behind the packing list (packing-math.ts): quantities by days, weights, limits, options, text.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/packing-math-test.ts && node dist/dev/packing-math-test.js
import assert from 'node:assert/strict';
import { gramsOf, inUnit, limitOf, packingText, quantityFor, shows, totalsOf } from './packing-math';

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

test('quantities follow the days', () => {
  assert.equal(quantityFor({ qty: 0, perDay: 1, max: null }, 5), 5);
  assert.equal(quantityFor({ qty: 1, perDay: 1, max: null }, 5), 6, 'a spare');
  assert.equal(quantityFor({ qty: 0, perDay: 0.5, max: null }, 5), 3, 'one for two days, rounded up');
  assert.equal(quantityFor({ qty: 0, perDay: 0.5, max: null }, 4), 2);
  assert.equal(quantityFor({ qty: 0, perDay: 1, max: 7 }, 14), 7, 'capped');
  assert.equal(quantityFor({ qty: 2, perDay: 0, max: null }, 30), 2, 'a fixed number');
  assert.equal(quantityFor({ qty: 0, perDay: 0.2, max: null }, 1), 1, 'at least one when packed');
  assert.equal(quantityFor({ qty: 0, perDay: 0, max: null }, 5), 0);
  assert.equal(quantityFor({ qty: 0, perDay: 1, max: null }, 0), 1);
});

test('weights and limits', () => {
  assert.equal(gramsOf(250), 250);
  assert.equal(gramsOf('1.2 kg'), 1200);
  assert.equal(gramsOf('1,5 kg'), 1500);
  assert.ok(Math.abs(gramsOf('8 oz')! - 226.8) < 0.1);
  assert.ok(Math.abs(gramsOf('2 lb')! - 907.18) < 0.01);
  assert.equal(gramsOf('heavy'), null);
  assert.deepEqual(limitOf('23 kg'), { grams: 23000, unit: 'kg' });
  assert.deepEqual(limitOf(10), { grams: 10000, unit: 'kg' });
  assert.equal(limitOf('50 lb')!.unit, 'lb');
  assert.ok(Math.abs(limitOf('50 lb')!.grams - 22679.6) < 0.1);
  assert.equal(limitOf('big'), null);
  assert.equal(inUnit(22679.6, 'lb'), 50);
  assert.equal(inUnit(12345, 'kg'), 12.3);
});

test('options bring items in and out', () => {
  assert.ok(shows([], new Set()));
  assert.ok(shows(['rain'], new Set(['rain'])));
  assert.ok(!shows(['rain'], new Set(['hiking'])));
  assert.ok(shows(['rain', 'hiking'], new Set(['hiking'])), 'any option on shows it');
});

test('totals: count, packed, weight', () => {
  const t = totalsOf([
    { name: 'a', qty: 3, grams: 100, packed: true },
    { name: 'b', qty: 1, grams: null, packed: false },
    { name: 'c', qty: 2, grams: 250, packed: true },
  ]);
  assert.deepEqual(t, { count: 3, packed: 2, grams: 800, unweighed: 1 });
});

test('the list as text', () => {
  const lines = [
    { name: 'Socks', qty: 6, grams: 60, packed: false },
    { name: 'Passport', qty: 1, grams: null, packed: true, note: 'valid to June' },
  ];
  const text = packingText('Lisbon', 5, [{ name: 'Clothes', lines: [lines[0]] }, { name: 'Documents', lines: [lines[1]] }, { name: 'Empty', lines: [] }], (l) => l.packed);
  assert.equal(text, 'Lisbon · 5 days\n\nClothes\n- [ ] 6 × Socks\n\nDocuments\n- [x] Passport (valid to June)');
});

console.log(`${passed}/${total} passed`);
process.exit(passed === total ? 0 : 1);
