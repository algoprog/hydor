// Script test for the subscriptions maths (subs-math.ts). Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/subs-math-test.ts && node dist/dev/subs-math-test.js
import assert from 'node:assert/strict';
import { addPeriods, dayNumber, periodOf, perMonth, perYear, readDay, renewal } from './subs-math';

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
const D = (s: string) => readDay(s)!;

test('periods as written', () => {
  assert.equal(periodOf('monthly').id, 'monthly');
  assert.equal(periodOf('/mo').id, 'monthly');
  assert.equal(periodOf('weekly').perYear, 52);
  assert.equal(periodOf('every 2 weeks').id, 'biweekly');
  assert.equal(periodOf('fortnightly').perYear, 26);
  assert.equal(periodOf('quarterly').perYear, 4);
  assert.equal(periodOf('every 3 months').id, 'quarterly');
  assert.equal(periodOf('annual').id, 'yearly');
  assert.equal(periodOf('per year').perYear, 1);
  assert.equal(periodOf('6 months').id, 'semiannual');
  assert.equal(periodOf('').id, 'monthly');
  assert.equal(periodOf(undefined).id, 'monthly');
});

test('cost a month and a year', () => {
  near(perYear(12, periodOf('monthly')), 144);
  near(perMonth(120, periodOf('yearly')), 10);
  near(perMonth(30, periodOf('quarterly')), 10);
  near(perMonth(3, periodOf('weekly')), 13);
  near(perMonth(10, periodOf('biweekly')), (10 * 26) / 12);
});

test('dates: reading, month ends and day counts', () => {
  assert.deepEqual(readDay('2026-12-14'), { y: 2026, m: 11, d: 14 });
  assert.deepEqual(readDay('2026-12'), { y: 2026, m: 11, d: 1 });
  assert.equal(readDay('soon'), null);
  assert.equal(readDay('2026-13-01'), null);
  assert.deepEqual(addPeriods(D('2026-01-31'), periodOf('monthly'), 1), { y: 2026, m: 1, d: 28 });
  assert.deepEqual(addPeriods(D('2026-01-31'), periodOf('monthly'), 2), { y: 2026, m: 2, d: 31 });
  assert.deepEqual(addPeriods(D('2024-02-29'), periodOf('yearly'), 1), { y: 2025, m: 1, d: 28 });
  assert.equal(dayNumber(D('2026-03-01')) - dayNumber(D('2026-02-01')), 28);
});

test('the next renewal from a past start', () => {
  const today = D('2026-12-03');
  // monthly on the 14th: this month
  assert.deepEqual(renewal(D('2025-03-14'), periodOf('monthly'), today), { date: D('2026-12-14'), days: 11 });
  // monthly on the 3rd: today
  assert.deepEqual(renewal(D('2025-03-03'), periodOf('monthly'), today), { date: D('2026-12-03'), days: 0 });
  // monthly on the 2nd: next month
  assert.deepEqual(renewal(D('2025-03-02'), periodOf('monthly'), today), { date: D('2027-01-02'), days: 30 });
  // yearly on 20 March: next year
  assert.deepEqual(renewal(D('2024-03-20'), periodOf('yearly'), today), { date: D('2027-03-20'), days: 107 });
  // quarterly from 15 Jan 2026: 15 Jan, 15 Apr, 15 Jul, 15 Oct, 15 Jan 2027
  assert.deepEqual(renewal(D('2026-01-15'), periodOf('quarterly'), today).date, D('2027-01-15'));
  // weekly from Monday 2026-11-23: 30 Nov, 7 Dec
  assert.deepEqual(renewal(D('2026-11-23'), periodOf('weekly'), today), { date: D('2026-12-07'), days: 4 });
  // every two weeks from 2026-11-20: 4 Dec
  assert.deepEqual(renewal(D('2026-11-20'), periodOf('biweekly'), today), { date: D('2026-12-04'), days: 1 });
});

test('a date still to come is its own first charge', () => {
  assert.deepEqual(renewal(D('2027-02-10'), periodOf('monthly'), D('2026-12-03')), { date: D('2027-02-10'), days: 69 });
});

test('a 31st anchor lands on month ends', () => {
  assert.deepEqual(renewal(D('2026-01-31'), periodOf('monthly'), D('2027-02-05')).date, D('2027-02-28'));
});

console.log(`${passed}/${total} passed`);
