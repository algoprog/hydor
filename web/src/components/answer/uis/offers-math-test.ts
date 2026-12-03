// Script test for the job offers maths (offers-math.ts), checked against hand-worked values. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/offers-math-test.ts && node dist/dev/offers-math-test.js
import assert from 'node:assert/strict';
import { adjust, best, payByYear, priceAt, sumPart, sumYears, vested, type Offer } from './offers-math';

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
const near = (a: number, b: number, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

const O: Offer = { name: 'A', base: 150000, bonusPct: 10, signOn: 20000, equity: 0, vestYears: 4, cliffMonths: 12, vest: 'monthly', rsuPerYear: 0, matchPct: 4, benefits: 12000, relocation: 8000, raisePct: 0, col: null };

test('vesting: a cliff, then monthly, quarterly or yearly', () => {
  const v = { vestYears: 4, cliffMonths: 12, vest: 'monthly' as const };
  assert.equal(vested(11, v), 0);
  assert.equal(vested(12, v), 0.25);
  assert.equal(vested(18, v), 18 / 48);
  assert.equal(vested(48, v), 1);
  assert.equal(vested(60, v), 1);
  assert.equal(vested(19, { ...v, vest: 'quarterly' }), 18 / 48);
  assert.equal(vested(23, { ...v, vest: 'yearly' }), 0.25);
  assert.equal(vested(24, { ...v, vest: 'yearly' }), 0.5);
  assert.equal(vested(6, { vestYears: 4, cliffMonths: 0, vest: 'monthly' }), 6 / 48);
});

test('cash pay by year: base, bonus, match, benefits, one-offs in year one', () => {
  const ys = payByYear(O, 4, 0);
  assert.equal(ys.length, 4);
  near(ys[0].total, 150000 + 15000 + 20000 + 6000 + 12000 + 8000);
  near(ys[1].total, 150000 + 15000 + 6000 + 12000);
  near(sumYears(ys), 4 * 183000 + 28000);
  near(sumPart(ys, 'signOn'), 20000);
});

test('raises compound on the base, and the bonus and match follow it', () => {
  const ys = payByYear({ ...O, raisePct: 3 }, 3, 0);
  near(ys[1].parts.base, 154500);
  near(ys[2].parts.base, 150000 * 1.03 ** 2);
  near(ys[2].parts.bonus, ys[2].parts.base * 0.1);
});

test('a grant vests 25% a year at an unchanged price', () => {
  const ys = payByYear({ ...O, equity: 200000 }, 4, 0);
  for (const y of ys) near(y.parts.equity, 50000);
  near(sumPart(ys, 'equity'), 200000);
});

test('the share price: halved over four years, year one’s quarter vests at 0.5^(1/4)', () => {
  near(priceAt(1, -0.5, 4), 0.5 ** 0.25);
  near(priceAt(4, 1, 4), 2);
  const ys = payByYear({ ...O, equity: 100000 }, 4, -0.5);
  near(ys[0].parts.equity, 25000 * 0.5 ** 0.25);
  assert.ok(sumPart(ys, 'equity') > 50000 && sumPart(ys, 'equity') < 100000);
  // and at +100% the last year's tranches are worth the most
  const up = payByYear({ ...O, equity: 100000 }, 4, 1);
  assert.ok(up[3].parts.equity > up[2].parts.equity && up[2].parts.equity > up[1].parts.equity);
  near(up[3].parts.equity, (() => {
    let s = 0;
    for (let m = 37; m <= 48; m++) s += (1 / 48) * 100000 * 2 ** (m / 48);
    return s;
  })());
});

test('stock paid each year is spread over its months at the moving price', () => {
  const flat = payByYear({ ...O, rsuPerYear: 24000 }, 2, 0);
  near(flat[0].parts.equity, 24000);
  near(flat[1].parts.equity, 24000);
  const up = payByYear({ ...O, rsuPerYear: 24000 }, 2, 1);
  assert.ok(up[0].parts.equity > 24000 && up[1].parts.equity > up[0].parts.equity);
});

test('cost of living scales every figure, 100 is the baseline', () => {
  const ys = payByYear(O, 2, 0);
  const a = adjust(ys, 125);
  near(a[0].total, ys[0].total * 0.8);
  near(a[1].parts.base, 120000);
  assert.equal(adjust(ys, null), ys);
  assert.equal(adjust(ys, 0), ys);
});

test('the best one: most pay, first on a tie', () => {
  assert.equal(best([100, 300, 200]), 1);
  assert.equal(best([300, 300]), 0);
  assert.equal(best([]), -1);
});

console.log(`${passed}/${total} passed`);
