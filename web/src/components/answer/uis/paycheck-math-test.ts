// Script test for the paycheck maths (paycheck-math.ts). Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/paycheck-math-test.ts && node dist/dev/paycheck-math-test.js
import assert from 'node:assert/strict';
import { inPeriod, kindOf, payOf, payPeriodOf, perYearCount, resolve, toYearly, type Raw } from './paycheck-math';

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
const near = (a: number, b: number, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test('periods in a year', () => {
  assert.equal(perYearCount('year'), 1);
  assert.equal(perYearCount('month'), 12);
  assert.equal(perYearCount('fortnight'), 26);
  assert.equal(perYearCount('week'), 52);
  assert.equal(perYearCount('day'), 260);
  assert.equal(perYearCount('hour'), 2080);
  assert.equal(perYearCount('hour', { perWeek: 37.5, daysPerWeek: 5, weeks: 52 }), 1950);
  assert.equal(perYearCount('week', { perWeek: 40, daysPerWeek: 5, weeks: 48 }), 48);
});

test('a yearly amount per period and back', () => {
  near(inPeriod(104000, 'month'), 104000 / 12);
  near(inPeriod(104000, 'hour'), 50);
  near(inPeriod(104000, 'fortnight'), 4000);
  near(toYearly(5000, 'month'), 60000);
  near(toYearly(25, 'hour'), 52000);
});

test('periods as written', () => {
  assert.equal(payPeriodOf('per month'), 'month');
  assert.equal(payPeriodOf('hourly'), 'hour');
  assert.equal(payPeriodOf('biweekly'), 'fortnight');
  assert.equal(payPeriodOf('weekly'), 'week');
  assert.equal(payPeriodOf('annual'), 'year');
  assert.equal(payPeriodOf(undefined), 'year');
});

test('a deduction is an amount, else a percent of gross', () => {
  const raw: Raw[] = [
    { name: 'Income tax', amount: 15000, percent: null },
    { name: 'Social security', amount: null, percent: 6.2 },
    { name: 'Nothing given', amount: null, percent: null },
  ];
  const items = resolve(100000, raw);
  assert.equal(items.length, 2);
  near(items[0].share, 0.15);
  near(items[1].amount, 6200);
});

test('take-home, the effective rate and the employer’s cost', () => {
  const p = payOf(
    90000,
    [
      { name: 'Federal income tax', amount: 11200, percent: null },
      { name: 'Social security', amount: null, percent: 6.2 },
      { name: 'Medicare', amount: null, percent: 1.45 },
      { name: '401(k)', amount: null, percent: 5 },
    ],
    [{ name: 'Employer social security', amount: null, percent: 6.2 }],
  );
  near(p.deducted, 11200 + 5580 + 1305 + 4500);
  near(p.net, 90000 - 22585);
  near(p.effective, 22585 / 90000);
  near(p.employerCost, 90000 + 5580);
});

test('deductions beyond gross leave nothing, not less than nothing', () => {
  assert.equal(payOf(1000, [{ name: 'Tax', amount: 1500, percent: null }]).net, 0);
  assert.equal(payOf(0, [{ name: 'Tax', amount: null, percent: 20 }]).effective, 0);
});

test('what a deduction is', () => {
  assert.equal(kindOf('Federal income tax'), 'tax');
  assert.equal(kindOf('Social security (FICA)'), 'social');
  assert.equal(kindOf('Health insurance'), 'health');
  assert.equal(kindOf('401(k)'), 'pension');
  assert.equal(kindOf('Union dues'), 'union');
  assert.equal(kindOf('Parking'), 'other');
  assert.equal(kindOf('Mystery', 'pension'), 'pension');
});

console.log(`${passed}/${total} passed`);
