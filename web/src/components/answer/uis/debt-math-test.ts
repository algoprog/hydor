// Script test for the debt payoff maths (debt-math.ts), checked against hand-worked values. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/debt-math-test.ts && node dist/dev/debt-math-test.js
import assert from 'node:assert/strict';
import { monthAt, order, sample, simulate, span, type Debt } from './debt-math';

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
const near = (a: number, b: number, tol = 0.011) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test('one debt at 12% a year, 1,000 owed, 100 a month', () => {
  // n = -ln(1 - B r / P) / ln(1 + r), r = 0.01: 11 payments and a last small one
  const p = simulate([{ name: 'A', balance: 1000, rate: 12, minimum: 100 }], 0, 'minimum');
  assert.equal(p.months, 11);
  assert.ok(p.done);
  // 10 payments of 100 and a last one of the rest: interest = paid - 1000
  near(p.paid - 1000, p.interest, 0.02);
  // after 10 payments 1000·1.01^10 − 100·(1.01^10 − 1)/0.01 = 58.40 is left; the 11th is that plus a month's interest: 58.98
  near(p.interest, 58.98, 0.02);
  assert.deepEqual(p.closed, [{ index: 0, month: 11 }]);
});

test('no interest: balance over payment', () => {
  const p = simulate([{ name: 'A', balance: 900, rate: 0, minimum: 100 }], 0, 'avalanche');
  assert.equal(p.months, 9);
  assert.equal(p.interest, 0);
  assert.equal(p.paid, 900);
});

const DEBTS: Debt[] = [
  { name: 'Card', balance: 3000, rate: 24, minimum: 90 },
  { name: 'Car', balance: 9000, rate: 6, minimum: 250 },
  { name: 'Store', balance: 800, rate: 18, minimum: 40 },
];

test('the order: highest rate first, or smallest balance first', () => {
  assert.deepEqual(order(DEBTS, 'avalanche'), [0, 2, 1]);
  assert.deepEqual(order(DEBTS, 'snowball'), [2, 0, 1]);
});

test('avalanche pays the card first, and a closed debt rolls into the next', () => {
  const p = simulate(DEBTS, 200, 'avalanche');
  assert.ok(p.done);
  assert.equal(p.rows[1].target, 0);
  // every month all of the budget (the minimums, 380, plus 200) is paid while two or more debts are open
  for (const r of p.rows.slice(1, p.closed[1].month)) near(r.paid, 580, 0.02);
  // the first to close is the card or the store: later, the car
  assert.equal(p.closed[p.closed.length - 1].index, 1);
  assert.equal(p.open.length, 0);
  assert.equal(p.rows[p.rows.length - 1].total, 0);
});

test('snowball starts with the smallest balance', () => {
  const p = simulate(DEBTS, 200, 'snowball');
  assert.equal(p.rows[1].target, 2);
  assert.equal(p.closed[0].index, 2);
});

test('avalanche costs the least interest, minimums the most, and extra beats none', () => {
  const av = simulate(DEBTS, 200, 'avalanche');
  const sn = simulate(DEBTS, 200, 'snowball');
  const mn = simulate(DEBTS, 200, 'minimum');
  assert.ok(av.interest <= sn.interest + 1e-6);
  assert.ok(sn.interest < mn.interest);
  assert.ok(av.months < mn.months);
  // minimums only never pass a payment on: the card and store close later than with the rollover
  assert.ok(mn.months > av.months);
});

test('the same total is paid out as is owed plus the interest', () => {
  const p = simulate(DEBTS, 150, 'avalanche');
  near(p.paid, DEBTS.reduce((s, d) => s + d.balance, 0) + p.interest, 0.5);
});

test('a minimum under the interest never pays off: stops at the cap', () => {
  const p = simulate([{ name: 'A', balance: 10000, rate: 30, minimum: 100 }], 0, 'minimum', 120);
  assert.equal(p.done, false);
  assert.equal(p.months, 120);
  assert.deepEqual(p.open, [0]);
  assert.ok(p.rows[120].total > 10000);
});

test('no payment at all stops at once', () => {
  const p = simulate([{ name: 'A', balance: 500, rate: 10, minimum: 0 }], 0, 'avalanche');
  assert.equal(p.done, false);
  assert.ok(p.months <= 1);
});

test('a debt with nothing owed counts as closed', () => {
  const p = simulate([{ name: 'A', balance: 0, rate: 10, minimum: 10 }, { name: 'B', balance: 100, rate: 0, minimum: 50 }], 0, 'avalanche');
  assert.equal(p.months, 2);
  assert.deepEqual(p.closed.map((c) => c.index), [1]);
});

test('month dates and spans', () => {
  assert.deepEqual(monthAt({ year: 2027, month: 0 }, 1), { year: 2027, month: 0 });
  assert.deepEqual(monthAt({ year: 2027, month: 10 }, 4), { year: 2028, month: 1 });
  assert.deepEqual(span(30), { years: 2, months: 6 });
});

test('sampling keeps the first and last point', () => {
  const p = simulate([{ name: 'A', balance: 20000, rate: 5, minimum: 120 }], 0, 'minimum');
  const s = sample(p.rows, 24);
  assert.ok(s.length <= 25);
  assert.equal(s[0].n, 0);
  assert.equal(s[s.length - 1].n, p.rows[p.rows.length - 1].n);
});

console.log(`${passed}/${total} passed`);
