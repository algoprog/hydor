// Script test for what the effects UI works out (effects-math.ts): intervals from standard errors, before/after changes,
// verdicts, the pooled estimate of a meta-analysis and the axis. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/effects-math-test.ts && node dist/dev/effects-math-test.js
import assert from 'node:assert/strict';
import { axisOf, logTicks, pool, side, tally, verdictOf, workRow, zForLevel } from './effects-math';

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
const blank = { estimate: null, low: null, high: null, se: null, before: null, after: null };

test('z for a confidence level: 95, 0.95 and 99 all read', () => {
  near(zForLevel(95), 1.959964, 1e-5);
  near(zForLevel(0.95), 1.959964, 1e-5);
  near(zForLevel(99), 2.575829, 1e-5);
  near(zForLevel(90), 1.644854, 1e-5);
  near(zForLevel(null), 1.959964, 1e-5);
  near(zForLevel(12), 1.959964, 1e-5);
});

test('an interval from a standard error: estimate ± 1.96 se', () => {
  const r = workRow({ ...blank, estimate: 0.5, se: 0.1 }, zForLevel(95), false);
  near(r.low, 0.5 - 0.196, 1e-4);
  near(r.high, 0.5 + 0.196, 1e-4);
});

test('on a log axis the standard error is the log ratio’s: odds ratio 2.0, se 0.2 gives 1.35 to 2.96', () => {
  const r = workRow({ ...blank, estimate: 2, se: 0.2 }, 1.96, true);
  near(r.low, Math.exp(Math.log(2) - 0.392), 1e-9);
  near(r.low, 1.3518, 1e-3);
  near(r.high, 2.9599, 1e-3);
});

test('a written interval wins over a standard error, and a swapped one is put right', () => {
  const r = workRow({ ...blank, estimate: 1, low: 3, high: -1, se: 5 }, 1.96, false);
  assert.equal(r.low, -1);
  assert.equal(r.high, 3);
  near(r.se, 5);
});

test('before and after give the change, the % change and, with no estimate, the estimate', () => {
  const r = workRow({ ...blank, before: 240, after: 204, low: -50, high: -22 }, 1.96, false);
  near(r.change, -36);
  near(r.percent, -15);
  near(r.estimate, -36);
  const neg = workRow({ ...blank, before: -10, after: -5 }, 1.96, false);
  near(neg.percent, 50); // −10 to −5 is a rise of half of |−10|
  assert.equal(workRow({ ...blank, before: 0, after: 5 }, 1.96, false).percent, null);
});

test('on a log axis a before/after pair is a ratio', () => {
  near(workRow({ ...blank, before: 50, after: 75 }, 1.96, true).estimate, 1.5);
});

test('the standard error from an interval, and the estimate from the middle of an interval', () => {
  const r = workRow({ ...blank, low: 1, high: 5 }, 1.96, false);
  near(r.estimate, 3);
  near(r.se, 4 / 3.92, 1e-9);
  const l = workRow({ ...blank, low: 1, high: 4 }, 1.96, true);
  near(l.estimate, 2); // the geometric middle
});

test('sides and verdicts: the interval against the line, and which way is better', () => {
  assert.equal(side(0.2, 1, 0), 'above');
  assert.equal(side(-1, -0.2, 0), 'below');
  assert.equal(side(-1, 1, 0), 'across');
  assert.equal(side(null, 1, 0), null);
  assert.equal(verdictOf(0.2, 1, 0, 'higher'), 'better');
  assert.equal(verdictOf(0.2, 1, 0, 'lower'), 'worse');
  assert.equal(verdictOf(-1, -0.2, 0, 'lower'), 'better');
  assert.equal(verdictOf(-1, -0.2, 0, 'higher'), 'worse');
  assert.equal(verdictOf(-1, 1, 0, 'higher'), 'noise');
  assert.equal(verdictOf(0.2, 1, 0, 'neither'), 'up');
  assert.equal(verdictOf(null, null, 0, 'higher'), 'untested');
  // an interval that only touches the line is within noise
  assert.equal(verdictOf(0, 1, 0, 'higher'), 'noise');
  assert.equal(verdictOf(1.1, 2, 1, 'higher'), 'better');
  assert.deepEqual(Object.values(tally(['better', 'better', 'noise', 'worse'])), [2, 1, 1, 0, 0, 0]);
});

test('a fixed-effect pool: weights 1/se², the weighted mean and its interval', () => {
  // Two studies: 0.2 (se 0.1) and 0.4 (se 0.2). Weights 100 and 25, mean (20 + 10) / 125 = 0.24, se = sqrt(1/125).
  const p = pool(
    [
      { estimate: 0.2, se: 0.1 },
      { estimate: 0.4, se: 0.2 },
    ],
    1.96,
    false,
  )!;
  near(p.estimate, 0.24);
  near(p.se, Math.sqrt(1 / 125));
  near(p.low, 0.24 - 1.96 * Math.sqrt(1 / 125));
  near(p.shares[0], 0.8);
  near(p.shares[1], 0.2);
  assert.equal(pool([{ estimate: 1, se: 0.1 }], 1.96, false), null);
});

test('a pool of ratios works on the log scale', () => {
  const p = pool(
    [
      { estimate: 2, se: 0.2 },
      { estimate: 2, se: 0.2 },
    ],
    1.96,
    true,
  )!;
  near(p.estimate, 2);
  near(p.se, Math.sqrt(1 / 50));
  near(p.low, Math.exp(Math.log(2) - 1.96 * Math.sqrt(1 / 50)));
});

test('the axis holds every interval and the line; a log axis keeps ratios apart', () => {
  const a = axisOf([-3, 5], 0, false);
  assert.ok(a.lo < -3 && a.hi > 5);
  near(a.at(a.lo), 0);
  near(a.at(a.hi), 1);
  const l = axisOf([0.5, 2], 1, true);
  near(l.at(1), 0.5, 1e-9); // 0.5 and 2 are the same distance either side of 1
  assert.ok(l.lo < 0.5 && l.hi > 2);
  // a single value still has room
  const one = axisOf([], 0, false);
  assert.ok(one.hi > one.lo);
});

test('log ticks: 1, 2, 5 steps and halves for a short span', () => {
  assert.deepEqual(logTicks(0.3, 3.5).filter((v) => [0.5, 1, 2].includes(v)), [0.5, 1, 2]);
  assert.deepEqual(logTicks(0.05, 40), [0.1, 0.3, 1, 3, 10, 30]);
  assert.deepEqual(logTicks(0.001, 100), [0.001, 0.01, 0.1, 1, 10, 100]);
  assert.deepEqual(logTicks(0.5, 30), [0.5, 1, 2, 5, 10, 20]);
});

console.log(`${passed}/${total} passed`);
