// Script test for the numbers behind the lab-results UI (lab-math.ts): ranges, status, the bar, trends, order.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/lab-math-test.ts && node dist/dev/lab-math-test.js
import assert from 'node:assert/strict';
import { distanceOut, labScale, labStatus, outFirst, parseRangeText, pointsOf, rangeOf, trendOf, valueOf } from './lab-math';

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

test('ranges in words', () => {
  assert.deepEqual(parseRangeText('4.0–5.6'), { low: 4, high: 5.6 });
  assert.deepEqual(parseRangeText('4,0 - 5,6'), { low: 4, high: 5.6 });
  assert.deepEqual(parseRangeText('< 5.0'), { low: null, high: 5 });
  assert.deepEqual(parseRangeText('≤ 200'), { low: null, high: 200 });
  assert.deepEqual(parseRangeText('> 40'), { low: 40, high: null });
  assert.deepEqual(parseRangeText('40+'), { low: 40, high: null });
  assert.equal(parseRangeText('normal'), null);
  assert.deepEqual(rangeOf({ low: '3.5', high: 5 }), { low: 3.5, high: 5, critLow: null, critHigh: null });
  assert.deepEqual(rangeOf({ range: '135-145', criticalLow: 120 }), { low: 135, high: 145, critLow: 120, critHigh: null });
  assert.equal(valueOf('<0.5'), 0.5);
  assert.equal(valueOf('abc'), null);
});

test('status is computed from the range', () => {
  const r = rangeOf({ low: 4, high: 5.6 });
  assert.equal(labStatus(4, r), 'normal', 'the edges are in range');
  assert.equal(labStatus(5.6, r), 'normal');
  assert.equal(labStatus(3.9, r), 'low');
  assert.equal(labStatus(5.7, r), 'high');
  assert.equal(labStatus(null, r), 'unknown');
  assert.equal(labStatus(5, rangeOf({})), 'unknown');
  const c = rangeOf({ low: 135, high: 145, criticalLow: 120, criticalHigh: 160 });
  assert.equal(labStatus(119, c), 'critical-low');
  assert.equal(labStatus(120, c), 'low', 'at the critical limit itself it is not past it');
  assert.equal(labStatus(161, c), 'critical-high');
  assert.equal(labStatus(180, rangeOf({ high: 200 })), 'normal');
  assert.equal(labStatus(210, rangeOf({ high: 200 })), 'high');
  assert.equal(labStatus(30, rangeOf({ low: 40 })), 'low');
});

test('distance out of range, as a share of the range', () => {
  const r = rangeOf({ low: 4, high: 6 });
  assert.equal(distanceOut(5, r), 0);
  assert.equal(distanceOut(7, r), 0.5);
  assert.equal(distanceOut(3, r), 0.5);
  assert.equal(distanceOut(300, rangeOf({ high: 200 })), 0.5);
});

test('the bar holds the range, the value and the critical limits', () => {
  const r = rangeOf({ low: 4, high: 6, criticalHigh: 9 });
  const s = labScale(7.5, r);
  assert.ok(s.min >= 0 && s.min < 4 && s.max > 9);
  assert.ok(s.at.low! < s.at.high! && s.at.high! < s.at.value && s.at.value < s.at.critHigh!);
  for (const p of [s.at.value, s.at.low!, s.at.high!, s.at.critHigh!]) assert.ok(p >= 0 && p <= 1);
  const far = labScale(40, r);
  assert.ok(far.max > 40 && far.at.value <= 1);
  const upper = labScale(150, rangeOf({ high: 200 }));
  assert.equal(upper.min, 0);
  assert.ok(upper.at.high! > upper.at.value && upper.at.low === null);
  const neg = labScale(-3, rangeOf({ low: -2, high: 2 }));
  assert.ok(neg.min < -3);
});

test('earlier results and their trend', () => {
  assert.deepEqual(pointsOf([5, '5.5', { date: '2026-01', value: 6 }, 'x']), [{ label: '1', value: 5 }, { label: '2', value: 5.5 }, { label: '2026-01', value: 6 }]);
  assert.deepEqual(pointsOf('no'), []);
  const p = pointsOf([5, 5.5]);
  assert.equal(trendOf(p, 6), 'up');
  assert.equal(trendOf(p, 5), 'down');
  assert.equal(trendOf(p, 5.52), 'flat');
  assert.equal(trendOf([], 5), null);
});

test('out-of-range first, the furthest out first, the rest in order', () => {
  const items = [
    { n: 'a', s: 'normal' as const, d: 0 },
    { n: 'b', s: 'high' as const, d: 0.2 },
    { n: 'c', s: 'normal' as const, d: 0 },
    { n: 'd', s: 'low' as const, d: 0.8 },
  ];
  assert.deepEqual(outFirst(items, (x) => x.s, (x) => x.d).map((x) => x.n), ['d', 'b', 'a', 'c']);
});

console.log(`${passed}/${total} passed`);
process.exit(passed === total ? 0 : 1);
