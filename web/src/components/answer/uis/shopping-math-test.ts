// Script test for the numbers behind the shopping list (shopping-math.ts): amounts, totals, groups, text.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/shopping-math-test.ts && node dist/dev/shopping-math-test.js
import assert from 'node:assert/strict';
import { groupBy, listText, qtyOf, totalsOf, type ShopLine } from './shopping-math';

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
const line = (o: Partial<ShopLine>): ShopLine => ({ name: 'x', qty: null, unit: '', price: null, section: '', store: '', recipe: '', note: '', got: false, ...o });

test('amounts', () => {
  assert.equal(qtyOf(2), 2);
  assert.equal(qtyOf('1,5'), 1.5);
  assert.equal(qtyOf('½'), 0.5);
  assert.equal(qtyOf('2 1/2'), 2.5);
  assert.equal(qtyOf('1/4'), 0.25);
  assert.equal(qtyOf('a few'), null);
  assert.equal(qtyOf(-1), null);
});

test('totals of what is ticked and what is left', () => {
  const t = totalsOf([line({ price: 2.4, got: true }), line({ price: 1.1 }), line({ price: 0.2 }), line({})]);
  assert.deepEqual(t, { all: 3.7, got: 2.4, left: 1.3, priced: 3, lines: 4, gotLines: 1 });
  assert.equal(totalsOf([line({ price: 0.1 }), line({ price: 0.2 })]).all, 0.3, 'no float dust');
  assert.deepEqual(totalsOf([]), { all: 0, got: 0, left: 0, priced: 0, lines: 0, gotLines: 0 });
});

test('groups in order of first appearance, the rest last', () => {
  const g = groupBy([line({ name: 'a', section: 'Produce' }), line({ name: 'b', section: 'Dairy' }), line({ name: 'c' }), line({ name: 'd', section: 'Produce' })], 'section', 'Other');
  assert.deepEqual(g.map((x) => [x.name, x.lines.map((l) => l.name)]), [['Produce', ['a', 'd']], ['Dairy', ['b']], ['Other', ['c']]]);
  assert.deepEqual(groupBy([line({ name: 'a', store: 'Lidl' })], 'store', 'Other').map((x) => x.name), ['Lidl']);
});

test('the list as text', () => {
  const g = [{ name: 'Dairy', lines: [line({ name: 'milk', qty: 2, unit: 'l', price: 2.4, got: true }), line({ name: 'eggs', qty: 12, note: 'free range' })] }, { name: 'Empty', lines: [] }];
  assert.equal(listText('Weekend', g, (n) => n.toFixed(2)), 'Weekend\n\nDairy\n- [x] 2 l milk — 2.40\n- [ ] 12 × eggs (free range)');
});

console.log(`${passed}/${total} passed`);
process.exit(passed === total ? 0 : 1);
