// Script test for what the sample-size UI works out (power-math.ts), against published values: R's power.prop.test, the
// Fleiss formula in textbooks and the usual survey tables. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/power-math-test.ts && node dist/dev/power-math-test.js
import assert from 'node:assert/strict';
import { daysFor, geometric, marginOf, nMeans, nProportions, nSurvey, rateAfter, up, weeksAndDays, zAlpha, zPower, type Test } from './power-math';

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
const T: Test = { alpha: 0.05, power: 0.8, sides: 2, ratio: 1 };

test('the z values: 1.96 for a two-sided 5%, 1.645 one-sided, 0.8416 for 80% power', () => {
  near(zAlpha(0.05, 2), 1.959964, 1e-5);
  near(zAlpha(0.05, 1), 1.644854, 1e-5);
  near(zPower(0.8), 0.841621, 1e-5);
  near(zPower(0.9), 1.281552, 1e-5);
});

test('rounding up ignores the dust of a division', () => {
  assert.equal(up(388.0000000001), 388);
  assert.equal(up(388.01), 389);
});

test('two proportions: 50% against 60% needs 388 a group (Fleiss, textbooks)', () => {
  const n = nProportions(0.5, 0.6, T)!;
  assert.equal(n.n1, 388);
  assert.equal(n.n2, 388);
  assert.equal(n.total, 776);
});

test('two proportions: R’s power.prop.test(p1 = .50, p2 = .75, power = .90) gives n = 76.7, so 77 a group', () => {
  assert.equal(nProportions(0.5, 0.75, { ...T, power: 0.9 })!.n1, 77);
});

test('two proportions: 10% against 12% needs about 3,841 a group', () => {
  assert.equal(nProportions(0.1, 0.12, T)!.n1, 3841);
});

test('one-sided needs fewer, the direction of the change does not matter, and more power needs more', () => {
  const two = nProportions(0.1, 0.12, T)!.n1;
  const one = nProportions(0.1, 0.12, { ...T, sides: 1 })!.n1;
  assert.ok(one < two);
  assert.equal(nProportions(0.12, 0.1, T)!.n1, two);
  assert.ok(nProportions(0.1, 0.12, { ...T, power: 0.9 })!.n1 > two);
  assert.ok(nProportions(0.1, 0.12, { ...T, alpha: 0.01 })!.n1 > two);
});

test('unequal groups: a second group twice as big needs a smaller first, a larger total than one of the same two sizes', () => {
  const eq = nProportions(0.5, 0.6, T)!;
  const k2 = nProportions(0.5, 0.6, { ...T, ratio: 2 })!;
  assert.ok(k2.n1 < eq.n1);
  assert.ok(k2.n2 >= 2 * k2.n1 - 1 && k2.n2 <= 2 * k2.n1 + 1);
  assert.ok(k2.total > eq.total);
  // by hand: p̄ = (.5 + 2·.6)/3 = .5667; (1.96·√(1.5·.5667·.4333) + .8416·√(.25 + .24/2))² / .01
  const a = 1.959964 * Math.sqrt(1.5 * (1.7 / 3) * (1 - 1.7 / 3));
  const b = 0.841621 * Math.sqrt(0.25 + 0.24 / 2);
  assert.equal(k2.n1, up((a + b) ** 2 / 0.01));
});

test('rates outside 0 to 1, or no difference, give nothing', () => {
  assert.equal(nProportions(0.5, 0.5, T), null);
  assert.equal(nProportions(0, 0.1, T), null);
  assert.equal(nProportions(0.5, 1.1, T), null);
  assert.equal(nProportions(0.5, 0.6, { ...T, power: 1.2 }), null);
});

test('the second rate from a baseline: absolute points or a relative lift', () => {
  near(rateAfter(0.1, 0.02, 'absolute'), 0.12);
  near(rateAfter(0.1, 0.2, 'relative'), 0.12);
  near(rateAfter(0.1, -0.1, 'relative'), 0.09);
});

test('two means: a difference of half a standard deviation needs 63 a group (normal approximation)', () => {
  // 2 · (1.96 + .8416)² / .25 = 62.79
  assert.equal(nMeans(1, 0.5, T)!.n1, 63);
  assert.equal(nMeans(10, 5, T)!.n1, 63);
  assert.equal(nMeans(1, 1, { ...T, power: 0.9 })!.n1, 22);
  assert.equal(nMeans(1, 0, T), null);
  assert.equal(nMeans(0, 1, T), null);
  assert.ok(nMeans(1, 0.5, { ...T, ratio: 2 })!.n1 < 63);
});

test('a survey: ±5 points at 95% needs 385; 99% needs 664; ±3 needs 1,068', () => {
  assert.equal(nSurvey(0.95, 0.05, 0.5)!.n, 385);
  assert.equal(nSurvey(0.99, 0.05, 0.5)!.n, 664);
  assert.equal(nSurvey(0.95, 0.03, 0.5)!.n, 1068);
  assert.equal(nSurvey(0.9, 0.05, 0.5)!.n, 271);
});

test('a survey of a small population: 278 of 1,000, never more than the population', () => {
  assert.equal(nSurvey(0.95, 0.05, 0.5, 1000)!.n, 278);
  assert.equal(nSurvey(0.95, 0.05, 0.5, 1000)!.infinite, 385);
  assert.equal(nSurvey(0.95, 0.05, 0.5, 100)!.n, 80);
  assert.ok(nSurvey(0.95, 0.001, 0.5, 50)!.n <= 50);
  // an expected share away from half needs fewer
  assert.ok(nSurvey(0.95, 0.05, 0.1)!.n < 385);
  assert.equal(nSurvey(0.95, 0, 0.5), null);
});

test('the margin of error of n responses: ±3.1 points for 1,000, ±4.4 for 500, narrower in a small population', () => {
  near(marginOf(0.95, 1000, 0.5), 0.03099, 1e-4);
  near(marginOf(0.95, 500, 0.5), 0.04383, 1e-4);
  assert.ok(marginOf(0.95, 500, 0.5, 1000)! < marginOf(0.95, 500, 0.5)!);
  near(marginOf(0.95, 1000, 0.5, 1000), 0);
  assert.equal(marginOf(0.95, 0, 0.5), null);
});

test('days: whole days, weeks and days', () => {
  assert.equal(daysFor(776, 100), 8);
  assert.equal(daysFor(800, 100), 8);
  assert.equal(daysFor(776, 0), null);
  assert.equal(daysFor(776, null), null);
  assert.deepEqual(weeksAndDays(17), { weeks: 2, days: 3 });
});

test('geometric steps keep their ratio', () => {
  const g = geometric(1, 100, 3);
  near(g[0], 1);
  near(g[1], 10);
  near(g[2], 100);
});

console.log(`${passed}/${total} passed`);
