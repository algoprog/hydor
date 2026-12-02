// Script test for what the number UIs work out (data-math.ts): confusion-matrix scores, an A/B test's intervals and
// p-values, a scale's shares, an estimate's range, and labels on a logarithmic axis. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/data-math-test.ts && node dist/dev/data-math-test.js
import assert from 'node:assert/strict';
import { abTest, combine, confusion, decades, diverging, estimate, factorValues, fill, liftInterval, likertRow, opOf, placeLabels, sampleSize, scaled, sentimentOfSplit, twoSidedP, wilson, worstConfusion, zOf, zTest, type Factor } from './data-math';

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

test('a confusion matrix: precision, recall, F1, accuracy and both averages', () => {
  // scikit-learn's report for y_true = [0,1,2,2,2], y_pred = [0,0,2,2,1].
  const m = [
    [1, 0, 0],
    [1, 0, 0],
    [0, 1, 2],
  ];
  const c = confusion(m, 3);
  near(c.accuracy, 0.6);
  near(c.classes[0].precision, 0.5);
  near(c.classes[0].recall, 1);
  near(c.classes[0].f1, 2 / 3);
  near(c.classes[1].f1, 0);
  near(c.classes[2].precision, 1);
  near(c.classes[2].f1, 0.8);
  near(c.macro.precision, 0.5);
  near(c.macro.recall, 5 / 9);
  near(c.macro.f1, (2 / 3 + 0 + 0.8) / 3);
  near(c.weighted.precision, 0.7);
  near(c.weighted.recall, 0.6);
  near(c.weighted.f1, (2 / 3 + 0 + 0.8 * 3) / 5);
  assert.deepEqual(worstConfusion(m, 3), { truth: 1, predicted: 0, count: 1 });
});

test('a confusion matrix with classes never seen or never predicted, and rows still to come', () => {
  const c = confusion([[3, 0, 0], [2, 0, 0], [0, 0, 0]], 3);
  assert.equal(c.classes[1].precision, null, 'never predicted');
  near(c.classes[1].f1, 0);
  assert.equal(c.classes[2].f1, null, 'neither seen nor predicted');
  near(c.macro.f1, (0.75 + 0) / 2);
  assert.equal(confusion([], 2).accuracy, null);
  assert.equal(confusion([[5]], 3).total, 5);
});

test('the normal curve: p-values and their inverse', () => {
  near(twoSidedP(1.959964), 0.05, 1e-6);
  near(twoSidedP(2.575829), 0.01, 1e-6);
  near(twoSidedP(0), 1, 1e-6);
  near(twoSidedP(5), 5.733e-7, 1e-9);
  near(zOf(0.975), 1.959964, 1e-5);
  near(zOf(0.8), 0.841621, 1e-5);
  near(zOf(0.005), -2.575829, 1e-5);
});

test('the Wilson interval and the two-proportion z-test', () => {
  const [lo, hi] = wilson(0, 10, 1.959964);
  assert.equal(lo, 0);
  near(hi, 0.27753, 1e-4);
  const t = zTest(200, 1000, 250, 1000)!;
  near(t.z, 2.6774, 1e-3);
  near(t.p, 0.00742, 1e-4);
  assert.equal(zTest(0, 10, 0, 10), null);
});

test('the lift interval leaves out no lift exactly when the test is under the threshold', () => {
  const z = zOf(0.975);
  for (const [x0, n0, x1, n1] of [[200, 1000, 250, 1000], [200, 1000, 238, 1000], [200, 1000, 239, 1000], [5, 40, 14, 42], [5, 40, 12, 42], [396, 8420, 421, 8455], [30, 100, 0, 100], [3, 900, 3000, 9000]]) {
    const [lo, hi] = liftInterval(x0, n0, x1, n1, z)!;
    const est = x1 / n1 / (x0 / n0) - 1;
    assert.ok(lo <= est + 1e-9 && est <= hi + 1e-9, `the estimate ${est} lies in ${lo}..${hi}`);
    assert.equal(lo > 0 || hi < 0, zTest(x0, n0, x1, n1)!.p < 0.05, `${x0}/${n0} against ${x1}/${n1}: ${lo}..${hi}, p ${zTest(x0, n0, x1, n1)!.p}`);
  }
  assert.equal(liftInterval(0, 100, 5, 100, z), null, 'a lift over nothing');
  assert.equal(liftInterval(5, 100, 0, 100, z)![0], -1);
});

test('an A/B test’s verdict: a winner, the control, or not yet, with the threshold shared among variants', () => {
  const arms = (list: [number, number][]) => list.map(([visitors, conversions]) => ({ visitors, conversions }));
  const win = abTest(arms([[8420, 396], [8377, 489], [8455, 421]]), 0, 0.95);
  assert.equal(win.winner, 1);
  near(win.alpha, 0.025);
  assert.equal(win.arms[2].clear, 0);
  near(win.arms[1].lift, 489 / 8377 / (396 / 8420) - 1);
  const unsure = abTest(arms([[1000, 50], [1000, 60]]), 0, 0.95);
  assert.equal(unsure.winner, null);
  assert.equal(unsure.lead?.i, 1);
  assert.ok((unsure.lead?.needed ?? 0) > 7000 && (unsure.lead?.needed ?? 0) < 9000, String(unsure.lead?.needed));
  const keep = abTest(arms([[2000, 300], [2000, 150]]), 0, 0.95);
  assert.equal(keep.winner, 0);
  assert.deepEqual(keep.worse, [1]);
  const broken = abTest(arms([[100, 10], [50, 80]]), 0, 0.95);
  assert.equal(broken.arms[1].rate, null);
  assert.equal(broken.comparisons, 0);
  assert.equal(broken.winner, null);
  assert.equal(abTest(arms([[20, 1], [20, 3]]), 0, 0.95).arms[1].thin, true);
  // The textbook size for 10% against 12% at 5% and 80% power.
  assert.equal(sampleSize(0.1, 0.12, 0.05), 3841);
});

test('a survey scale: shares, mean, agreement and the diverging bar', () => {
  const r = likertRow([1, 3, 6, 24, 14], 5);
  assert.equal(r.n, 48);
  near(r.agree, 38 / 48);
  near(r.disagree, 4 / 48);
  near(r.neutral, 6 / 48);
  near(r.mean, (1 + 6 + 18 + 96 + 70) / 48);
  const four = likertRow([1, 1, 1, 1], 4);
  assert.equal(four.neutral, 0);
  near(four.agree, 0.5);
  const d = diverging([1, 3, 6, 24, 14]);
  assert.equal(d[0].from, -7);
  assert.equal(d[2].from, -3);
  assert.equal(d[2].to, 3);
  assert.equal(d[4].to, 41);
  assert.equal(diverging([2, 2, 3, 3])[2].from, 0);
  assert.equal(likertRow([], 5).mean, null);
});

test('an estimate: steps in order, the furthest ends, the likelier range and what matters most', () => {
  const f = (op: string, low: number, value: number, high: number): Factor => ({ op: opOf(op), low, value, high });
  const list = [f('×', 90, 100, 110), f('÷', 2, 2, 4), f('+', 5, 10, 20)];
  assert.deepEqual(combine(list), [100, 50, 60]);
  const e = estimate(list);
  assert.deepEqual(e.result, { low: 90 / 4 + 5, likely: 60, high: 110 / 2 + 20 });
  assert.ok(e.typical!.low > e.result!.low && e.typical!.high < e.result!.high, JSON.stringify(e.typical));
  // Two factors, each up or down by two: the likelier range is 2^√2 either way, not 4.
  const two = estimate([f('×', 5, 10, 20), f('×', 5, 10, 20)]);
  near(two.typical!.high, 100 * 2 ** Math.SQRT2, 1e-6);
  near(two.typical!.low, 100 / 2 ** Math.SQRT2, 1e-6);
  assert.deepEqual(two.result, { low: 25, likely: 100, high: 400 });
  assert.deepEqual(e.swing.map((x) => Math.round(x * 100) / 100), [10, 25, 15]);
  const minus = estimate([f('×', 100, 100, 100), f('−', 10, 20, 50)]);
  assert.deepEqual(minus.result, { low: 50, likely: 80, high: 90 });
  assert.deepEqual([minus.typical!.low, minus.typical!.high], [50, 90]);
  assert.equal(estimate([f('×', 1, 2, 3), f('÷', -1, 1, 2)]).result, null, 'a divisor that can be zero');
  assert.equal(estimate([]).result, null);
  assert.deepEqual(factorValues(null, 5, null), { low: 5, value: 5, high: 5 });
  assert.deepEqual(factorValues(100, null, 1), { low: 1, value: 10, high: 100 });
  assert.equal(factorValues(null, null, null), null);
});

test('a logarithmic axis: decades, labels that do not overlap, and units with prefixes', () => {
  assert.deepEqual(decades(3, 450).ticks, [0, 1, 2, 3]);
  assert.deepEqual(decades(10, 10).ticks, [1, 2]);
  const wide = decades(1e-7, 1.4e9, 8);
  assert.equal(wide.step, 3);
  assert.ok(10 ** wide.from <= 1e-7 && 10 ** wide.to >= 1.4e9);
  const want = [10, 12, 14, 200, 205];
  const tops = placeLabels(want, [20, 20, 20, 20, 20], 4);
  for (let i = 1; i < tops.length; i++) assert.ok(tops[i] >= tops[i - 1] + 24 - 1e-9, `no overlap: ${tops}`);
  assert.ok(tops[0] >= 0);
  near(tops[3] + tops[4] + 20, 405, 1e-9);
  assert.deepEqual(placeLabels([100], [20]), [90]);
  assert.deepEqual(placeLabels([0, 0], [10, 10], 0), [0, 10]);
  assert.deepEqual(scaled(1.2e-6, 'm'), { value: 1.2, unit: 'µm' });
  assert.deepEqual(scaled(12_742_000, 'm'), { value: 12_742, unit: 'km' });
  assert.equal(scaled(172_800, 's')!.unit, 'days');
  assert.equal(scaled(5, 'people'), null);
});

test('themes and sentences', () => {
  assert.equal(sentimentOfSplit(77, 4, 5), 'positive');
  assert.equal(sentimentOfSplit(17, 38, 8), 'mixed');
  assert.equal(sentimentOfSplit(2, 27, 2), 'negative');
  assert.equal(sentimentOfSplit(0, 0, 0), null);
  assert.equal(fill('{1} and {0}, {1}', 'a', '$&'), '$& and a, $&');
});

console.log(`${passed} of ${total} passed`);
