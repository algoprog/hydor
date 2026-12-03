// Script test for the tier list's tiers and moves (tier-math.ts).
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/tier-math-test.ts && node dist/dev/tier-math-test.js
import assert from 'node:assert/strict';
import { arrange, cleanMoves, DEFAULT_TIERS, parseTiers, tierIndex, tierText } from './tier-math';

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

test('tiers: S to D unless given, own labels and colours, no repeats', () => {
  assert.deepEqual(parseTiers(undefined).map((t) => t.label), DEFAULT_TIERS);
  assert.deepEqual(parseTiers([]).map((t) => t.label), DEFAULT_TIERS);
  const t = parseTiers(['Must', { label: 'Should', color: 'warn' }, { name: 'Could', tone: '#aabbcc' }, 'must', '', null]);
  assert.deepEqual(t, [{ label: 'Must', color: '' }, { label: 'Should', color: 'warn' }, { label: 'Could', color: '#aabbcc' }]);
});

test('a tier by its label, without caring for capitals', () => {
  const t = parseTiers(['S', 'A', 'B']);
  assert.equal(tierIndex(t, 'a'), 1);
  assert.equal(tierIndex(t, ' B '), 2);
  assert.equal(tierIndex(t, 'F'), -1);
  assert.equal(tierIndex(t, undefined), -1);
});

test('items by tier: the agent’s order, moves, and the items in no tier last', () => {
  const tierOf = [0, 1, 1, -1, 2];
  assert.deepEqual(arrange(tierOf, {}, 3), [[0], [1, 2], [4], [3]]);
  assert.deepEqual(arrange(tierOf, { 0: 2, 3: 0 }, 3), [[3], [1, 2], [0, 4], []]);
  assert.deepEqual(arrange(tierOf, { 1: -1 }, 3), [[0], [2], [4], [1, 3]]);
  assert.deepEqual(arrange(tierOf, { 1: 9, 2: 1.5 }, 3), [[0], [1, 2], [4], [3]], 'a move to no such tier is ignored');
});

test('moves that put an item back where it was are dropped', () => {
  assert.deepEqual(cleanMoves([0, 1, -1], { 0: 0, 1: 2, 2: -1, 7: 1 }), { 1: 2 });
});

test('the tier list as words', () => {
  const t = parseTiers(['S', 'A', 'B']);
  assert.equal(tierText(t, [[0, 1], [], [2], [3]], ['w', 'x', 'y', 'z'], 'Unsorted'), 'S: w, x\nB: y\nUnsorted: z');
});

console.log(`${passed}/${total} passed`);
if (passed !== total) process.exit(1);
