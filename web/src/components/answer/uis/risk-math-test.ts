// Script test for what the icon-array UI works out (risk-math.ts): icons per share, "x in N" words, and the absolute and
// relative difference of two risks with the number needed to treat. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/risk-math-test.ts && node dist/dev/risk-math-test.js
import assert from 'node:assert/strict';
import { bothFit, defaultTotal, difference, iconCounts, perText } from './risk-math';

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
const near = (a: number | null | undefined, b: number, tol = 1e-6) => assert.ok(typeof a === 'number' && Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test('icons: shares out of 100 and out of 1,000', () => {
  assert.deepEqual(iconCounts([3], 100), [3]);
  assert.deepEqual(iconCounts([3, 12], 100), [3, 12]);
  assert.deepEqual(iconCounts([3], 1000), [30]);
  assert.deepEqual(iconCounts([0.4], 1000), [4]);
});

test('icons: rounded so the filled ones add up, and a share above 0 is never invisible', () => {
  // 33.3 + 33.3 + 33.3 = 99.9: 100 icons would be 33.3 each; the shares add up to 100 icons after rounding
  const c = iconCounts([33.4, 33.3, 33.3], 100);
  assert.equal(c.reduce((a, b) => a + b, 0), 100);
  assert.deepEqual(iconCounts([0.2], 100), [1]);
  assert.deepEqual(iconCounts([0, -5, NaN], 100), [0, 0, 0]);
  assert.equal(iconCounts([60, 40], 100).reduce((a, b) => a + b, 0), 100);
  assert.ok(iconCounts([70, 50], 100).reduce((a, b) => a + b, 0) <= 100, 'never more icons than there are');
});

test('"x in N": the plainest whole number', () => {
  assert.deepEqual(perText(3), { n: 3, of: 100 });
  assert.deepEqual(perText(0.4), { n: 4, of: 1000 });
  assert.deepEqual(perText(0.04), { n: 4, of: 10000 });
  assert.deepEqual(perText(12.5), { n: 125, of: 1000 });
  assert.deepEqual(perText(2.37), { n: 237, of: 10000 });
  assert.deepEqual(perText(2.3712), { n: 237.1, of: 10000 });
  assert.deepEqual(perText(0), { n: 0, of: 100 });
});

test('the total a risk is best shown out of', () => {
  assert.equal(defaultTotal([3, 12]), 100);
  assert.equal(defaultTotal([0.4, 12]), 1000);
  assert.equal(bothFit([3, 12.5]), true);
  assert.equal(bothFit([3, 12.55]), false);
});

test('8 in 100 against 5 in 100: 3 points fewer, 37.5% lower, 34 treated for one', () => {
  const d = difference(8, 5);
  near(d.points, -3);
  near(d.relative, -37.5);
  assert.equal(d.needed, 34);
  assert.equal(d.higher, false);
});

test('a higher risk: the number needed to harm; alike risks have none; a first risk of 0 has no relative change', () => {
  const d = difference(2, 5);
  near(d.points, 3);
  near(d.relative, 150);
  assert.equal(d.needed, 34);
  assert.equal(d.higher, true);
  assert.equal(difference(4, 4).needed, null);
  assert.equal(difference(0, 1).relative, null);
  assert.equal(difference(0, 1).needed, 100);
  // a 1.2 point drop: 100 / 1.2 = 83.3, so 84
  assert.equal(difference(10, 8.8).needed, 84);
  // exact ones are not rounded up by dust: 4 points is 25
  assert.equal(difference(9, 5).needed, 25);
});

console.log(`${passed}/${total} passed`);
