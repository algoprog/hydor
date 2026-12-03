// Script test for the numbers behind the climate UI (climate-math.ts): units, twelve months from the data, months in words,
// the year at a glance and the best months from the numbers.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/climate-math-test.ts && node dist/dev/climate-math-test.js
import assert from 'node:assert/strict';
import { cToF, mmToIn, monthIndex, monthsOf, pickMonths, rainIn, temp, twelve, yearOf } from './climate-math';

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

test('units', () => {
  assert.equal(cToF(0), 32);
  assert.equal(cToF(100), 212);
  assert.equal(cToF(-40), -40);
  assert.equal(temp(30, 'C', 'F'), 86);
  assert.equal(temp(86, 'F', 'C'), 30);
  assert.equal(temp(null, 'C', 'F'), null);
  assert.equal(mmToIn(25.4), 1);
  assert.equal(rainIn(2, 'in', 'mm'), 50.8);
  assert.equal(rainIn(50, 'mm', 'mm'), 50);
});

test('twelve numbers, leniently', () => {
  const t = twelve([1, '2', '3.5', 'x', null, 6, 7, 8, 9, 10, 11, 12, 13])!;
  assert.equal(t.length, 12);
  assert.deepEqual(t.slice(0, 6), [1, 2, 3.5, null, null, 6]);
  assert.equal(twelve([1, 2])!.length, 12);
  assert.equal(twelve([]), null);
  assert.equal(twelve('nothing'), null);
  assert.equal(twelve([null, 'x']), null);
});

test('months in words', () => {
  assert.equal(monthIndex('Apr'), 3);
  assert.equal(monthIndex('december'), 11);
  assert.equal(monthIndex(1), 0);
  assert.equal(monthIndex('12'), 11);
  assert.equal(monthIndex(13), null);
  assert.equal(monthIndex('soon'), null);
  assert.deepEqual(monthsOf('May–Sep'), [4, 5, 6, 7, 8]);
  assert.deepEqual(monthsOf('Nov to Feb'), [10, 11, 0, 1]);
  assert.deepEqual(monthsOf('Apr, Oct'), [3, 9]);
  assert.deepEqual(monthsOf(['June', 7]), [5, 6]);
  assert.deepEqual(monthsOf('whenever'), []);
});

test('the year at a glance', () => {
  const high = [10, 12, 15, 18, 22, 26, 29, 29, 25, 20, 14, 10];
  const low = [2, 3, 5, 8, 12, 16, 19, 19, 15, 10, 6, 3];
  const rain = [80, 60, 50, 40, 30, 10, 5, 8, 30, 70, 90, 100];
  const y = yearOf(high, low, rain, null);
  assert.equal(y.hottest, 6);
  assert.equal(y.coolest, 0);
  assert.equal(y.wettest, 11);
  assert.equal(y.driest, 6);
  assert.equal(y.rainTotal, 573);
  assert.equal(y.sunniest, null);
  assert.equal(yearOf(null, null, null, null).rainTotal, null);
});

test('the best months from the numbers: warm, dry, not scorching', () => {
  const high = [10, 12, 15, 18, 22, 26, 29, 29, 25, 20, 14, 10];
  const low = [2, 3, 5, 8, 12, 16, 19, 19, 15, 10, 6, 3];
  const rain = [80, 60, 50, 40, 30, 10, 5, 8, 30, 70, 90, 100];
  const best = pickMonths(high, low, rain, null);
  assert.deepEqual(best.map((x) => x.month), [5, 6, 7]);
  assert.ok(best[1].why.includes('warm') && best[1].why.includes('dry'));
  const desert = pickMonths([20, 24, 30, 38, 44, 46, 47, 46, 43, 36, 28, 22], null, null, null);
  assert.ok(!desert.some((x) => x.month >= 4 && x.month <= 8), 'the scorching months are not picked');
  assert.deepEqual(pickMonths(null, null, null, null), []);
});

console.log(`${passed}/${total} passed`);
process.exit(passed === total ? 0 : 1);
