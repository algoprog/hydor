// Script test for what the episode guide works out (episodes-math.ts): averages, the best episodes, the heatmap's
// colours and the tags. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/episodes-math-test.ts && node dist/dev/episodes-math-test.js
import assert from 'node:assert/strict';
import { bestOf, heatAt, heatRange, mean, ratingScale, verdictOf } from './episodes-math';

let passed = 0;
let total = 0;
const test = (name: string, fn: () => void) => {
  total++;
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n${(e as Error).stack}`);
    process.exitCode = 1;
  }
};
const near = (a: number | null, b: number) => assert.ok(a !== null && Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test('a season’s average leaves out what is not rated', () => {
  near(mean([8, 9, null, 7]), 8);
  assert.equal(mean([null, null]), null);
  assert.equal(mean([]), null);
});

test('the scale ratings are on', () => {
  assert.equal(ratingScale(null, [4.5, 3]), 5);
  assert.equal(ratingScale(null, [8.2, 9.7]), 10);
  assert.equal(ratingScale(null, [87, 92]), 100);
  assert.equal(ratingScale(10, [4]), 10);
  assert.equal(ratingScale(null, [null]), 10);
});

test('the heatmap’s ends, never closer than a fifth of the scale', () => {
  assert.deepEqual(heatRange([6, 9.5, null], 10), [6, 9.5]);
  const [lo, hi] = heatRange([8.4, 8.6], 10);
  near(hi - lo, 2);
  near((lo + hi) / 2, 8.5);
  assert.deepEqual(heatRange([9.8, 10], 10), [8, 10], 'kept within the scale');
  assert.equal(heatAt(6, [6, 10]), 0);
  assert.equal(heatAt(10, [6, 10]), 1);
  assert.equal(heatAt(8, [6, 10]), 0.5);
  assert.equal(heatAt(2, [6, 10]), 0);
});

test('the best episodes, ties and all', () => {
  assert.deepEqual([...bestOf([7, 9.5, 8, 9.1, 6, 7.5, 8.8, 7, 7.2, 8])].sort(), [1, 3, 6]);
  assert.deepEqual([...bestOf([9, 9, 9, 9, 7, 7, 7, 7, 7])].sort(), [0, 1, 2, 3], 'a tie at the cut comes in');
  assert.deepEqual([...bestOf([10, 8, 8, 8, 8, 8, 8, 8, 8, 8])], [0], 'a wide tie is left out');
  assert.deepEqual([...bestOf([8, 8, 8])], [], 'all alike');
  assert.deepEqual([...bestOf([9, 7, 8])], [0], 'a short list marks one');
  assert.deepEqual([...bestOf([null, 9])], []);
});

test('must-watch and skippable', () => {
  assert.equal(verdictOf('must-watch'), 'must');
  assert.equal(verdictOf('Essential'), 'must');
  assert.equal(verdictOf('skippable'), 'skip');
  assert.equal(verdictOf('filler'), 'skip');
  assert.equal(verdictOf('finale'), null);
});

console.log(`${passed}/${total} passed`);
