// Script test for the retirement maths (retire-math.ts), checked against closed forms. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/retire-math-test.ts && node dist/dev/retire-math-test.js
import assert from 'node:assert/strict';
import { coastNumber, monthsToReach, needed, plan, type Inputs } from './retire-math';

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

const BASE: Inputs = { age: 35, savings: 100000, saving: 20000, ret: 5, spending: 40000, otherIncome: 0, rate: 4, retireAge: null, endAge: 95 };

test('the sum needed: 4% is 25 times the spending', () => {
  near(needed(40000, 0, 4), 1_000_000);
  near(needed(40000, 15000, 4), 625_000);
  near(needed(40000, 50000, 4), 0);
  near(needed(60000, 0, 3), 2_000_000);
  assert.equal(needed(40000, 0, 0), Infinity);
});

test('months to the sum match the annuity formula', () => {
  // monthly return m = 1.05^(1/12) - 1; contribution c = 10000/12 at each month end:
  // FV(n) = P (1+m)^n + c ((1+m)^n - 1)/m; n = ln((target m + c) / (P m + c)) / ln(1+m)
  const m = 1.05 ** (1 / 12) - 1;
  const c = 10000 / 12;
  const P = 50000;
  const target = 1_000_000;
  const exact = Math.log((target * m + c) / (P * m + c)) / Math.log(1 + m);
  assert.equal(monthsToReach(P, 10000, 5, target), Math.ceil(exact));
  // starting at the sum is already there; no saving and no return never gets there
  assert.equal(monthsToReach(1_000_000, 0, 5, target), 0);
  assert.equal(monthsToReach(1000, 0, 0, target), null);
});

test('the coast number grows to the sum by the retirement age', () => {
  const c = coastNumber(1_000_000, 5, 30);
  near(c * 1.05 ** 30, 1_000_000, 1e-4);
  near(coastNumber(1_000_000, 5, 0), 1_000_000);
});

test('with no return the money lasts the sum over the draw: 25 years at 4%', () => {
  const p = plan({ ...BASE, savings: 1_000_000, saving: 0, ret: 0, retireAge: 35, endAge: 95 });
  near(p.depletedAge ?? 0, 35 + 25, 1 / 12 + 1e-9);
  assert.equal(p.endBalance, 0);
});

test('with the return equal to the rate the portfolio lasts and stays close', () => {
  const p = plan({ ...BASE, savings: 1_000_000, saving: 0, ret: 4, retireAge: 35, endAge: 95 });
  assert.equal(p.depletedAge, null);
  assert.ok(p.endBalance > 800_000 && p.endBalance < 1_000_000, `${p.endBalance}`);
});

test('retiring at the age the sum is reached', () => {
  const p = plan(BASE);
  assert.ok(p.reachMonths !== null && p.reachAge !== null);
  near(p.reachAge!, 35 + p.reachMonths! / 12);
  assert.equal(p.retireAge, p.reachAge);
  // the balance at the turn is at least the sum, and the draw phase follows it
  const turn = p.points.find((x) => x.phase === 'draw')!;
  assert.ok(turn.balance >= p.need * 0.99, `${turn.balance} vs ${p.need}`);
  assert.equal(p.points[0].balance, 100000);
  assert.equal(p.points[0].phase, 'save');
  assert.equal(p.depletedAge, null);
});

test('retiring early on too little runs out', () => {
  const p = plan({ ...BASE, retireAge: 45 });
  assert.ok(p.depletedAge !== null && p.depletedAge > 45 && p.depletedAge < 95, `${p.depletedAge}`);
  assert.equal(p.endBalance, 0);
});

test('milestones come in order and the full sum is the age reached', () => {
  const p = plan(BASE);
  const y = (id: string) => p.milestones.find((x) => x.id === id)!.year!;
  assert.ok(y('25') <= y('50') && y('50') <= y('75') && y('75') <= y('full'));
  near(y('full'), p.reachMonths! / 12, 1 / 12 + 1e-9);
  // coast is reached before the full sum
  assert.ok(y('coast') <= y('full'));
});

test('already past the coast number counts at once', () => {
  const p = plan({ ...BASE, savings: 400000 });
  assert.equal(p.milestones.find((x) => x.id === 'coast')!.year, 0);
  assert.ok(p.coastShare > 1);
  assert.equal(p.milestones.find((x) => x.id === '25')!.year, 0);
});

test('not reachable: no age, the chart still draws', () => {
  const p = plan({ ...BASE, saving: 0, ret: 0, savings: 1000 });
  assert.equal(p.reachMonths, null);
  assert.equal(p.reachAge, null);
  assert.ok(p.points.length > 1);
});

console.log(`${passed}/${total} passed`);
