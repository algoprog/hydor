// Script test for what the ranked-results UI works out (ranking-math.ts), against values worked out by hand: precision,
// recall, reciprocal rank, average precision, nDCG with the gain 2^grade − 1, and the moves between two rankings. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/ranking-math-test.ts && node dist/dev/ranking-math-test.js
import assert from 'node:assert/strict';
import { averagePrecision, dcgAt, isRel, movesAgainst, ndcgAt, precisionAt, recallAt, reciprocalRank, relevantIn } from './ranking-math';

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
const near = (a: number | null | undefined, b: number, tol = 1e-9) => assert.ok(typeof a === 'number' && Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

// 1 = relevant: ranks 1, 3 and 4 hold relevant results of 5.
const bin = [1, 0, 1, 1, 0];

test('relevance by threshold, and unjudged results are not relevant', () => {
  assert.equal(isRel(1), true);
  assert.equal(isRel(0), false);
  assert.equal(isRel(null), false);
  assert.equal(isRel(1, 2), false);
  assert.equal(isRel(2, 2), true);
  assert.equal(relevantIn([3, 0, null, 1], 4), 2);
  assert.equal(relevantIn([3, 2, 2], 3, 3), 1);
});

test('P@k: relevant results in the first k places over k', () => {
  near(precisionAt(bin, 1), 1);
  near(precisionAt(bin, 3), 2 / 3);
  near(precisionAt(bin, 5), 3 / 5);
  // a list shorter than k leaves empty places, which are misses
  near(precisionAt([1, 1], 4), 0.5);
  assert.equal(precisionAt(bin, 0), null);
});

test('R@k: found over the total of relevant items, known or not', () => {
  near(recallAt(bin, 3, 6), 2 / 6);
  near(recallAt(bin, 5, 3), 1);
  assert.equal(recallAt(bin, 3, null), null);
  near(recallAt(bin, 5, 2), 1); // a total below what was found is capped
});

test('reciprocal rank: 1 over the rank of the first relevant result within k', () => {
  near(reciprocalRank([0, 0, 1, 1], 5), 1 / 3);
  near(reciprocalRank([0, 0, 1, 1], 2), 0);
  near(reciprocalRank([1], 1), 1);
  near(reciprocalRank([0, 0], 5), 0);
});

test('average precision: (1/1 + 2/3 + 3/4) / the relevant items', () => {
  // relevant at ranks 1, 3, 4: P@1 = 1, P@3 = 2/3, P@4 = 3/4
  const ap = (1 + 2 / 3 + 3 / 4) / 3;
  near(averagePrecision(bin, 5, null), ap);
  near(averagePrecision(bin, 5, 3), ap);
  // 6 relevant items exist: the three missed ones count against it
  near(averagePrecision(bin, 5, 6), (1 + 2 / 3 + 3 / 4) / 6);
  // cut at 3: ranks 1 and 3 only
  near(averagePrecision(bin, 3, null), (1 + 2 / 3) / 2);
  near(averagePrecision([0, 0], 2, 4), 0);
  assert.equal(averagePrecision([0, 0], 2, null), null);
});

test('DCG and nDCG with the gain 2^grade − 1 (grades 3, 2, 3, 0, 1, 2)', () => {
  const grades = [3, 2, 3, 0, 1, 2];
  const dcg = 7 / Math.log2(2) + 3 / Math.log2(3) + 7 / Math.log2(4) + 0 / Math.log2(5) + 1 / Math.log2(6) + 3 / Math.log2(7);
  near(dcgAt(grades, 6), dcg);
  near(dcgAt(grades, 1), 7);
  const ideal = 7 / Math.log2(2) + 7 / Math.log2(3) + 3 / Math.log2(4) + 3 / Math.log2(5) + 1 / Math.log2(6) + 0;
  near(ndcgAt(grades, 6), dcg / ideal);
  near(ndcgAt(grades, 6), 0.9488, 1e-3);
  near(ndcgAt(grades, 1), 1); // the first place holds a 3, the best there is
  near(ndcgAt([0, 3], 2), 7 / Math.log2(3) / 7, 1e-9);
});

test('nDCG takes the ideal from a pool of every judged item, listed or not', () => {
  // a list of [1, 0] when a 3 exists elsewhere: ideal is the 3 first
  near(ndcgAt([1, 0], 2, [1, 0, 3]), 1 / (7 + 1 / Math.log2(3)));
  assert.equal(ndcgAt([0, 0], 2), null);
  // binary grades: gain 1 per relevant result
  near(ndcgAt([1, 0, 1], 3), (1 + 1 / 2) / (1 + 1 / Math.log2(3)), 1e-9);
});

test('moves against a baseline: places gained, lost, kept, or new', () => {
  assert.deepEqual(movesAgainst(['a', 'b', 'c', 'd'], ['c', 'a', 'x', 'b']), [2, -1, 'new', -2]);
  assert.deepEqual(movesAgainst(['a', 'b'], ['a', 'b']), [0, 0]);
  assert.deepEqual(movesAgainst([], ['a']), ['new']);
});

console.log(`${passed}/${total} passed`);
