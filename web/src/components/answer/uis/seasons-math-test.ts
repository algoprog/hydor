// Script test for the months and phases of the seasons UI (seasons-math.ts).
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/seasons-math-test.ts && node dist/dev/seasons-math-test.js
import assert from 'node:assert/strict';
import { bandMonths, monthCells, monthsBetween, parseMonth, phaseLook, runsOf } from './seasons-math';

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

test('months by name, number and date', () => {
  assert.equal(parseMonth('Jun'), 6);
  assert.equal(parseMonth('SEPT'), 9);
  assert.equal(parseMonth('december'), 12);
  assert.equal(parseMonth(3), 3);
  assert.equal(parseMonth('03'), 3);
  assert.equal(parseMonth('2026-07-15'), 7);
  assert.equal(parseMonth('13'), null);
  assert.equal(parseMonth('summer'), null);
  assert.equal(parseMonth(''), null);
  assert.equal(parseMonth('2026-13-01'), null);
});

test('a span of months, round the year’s end', () => {
  assert.deepEqual(monthsBetween(3, 5), [3, 4, 5]);
  assert.deepEqual(monthsBetween(11, 2), [11, 12, 1, 2]);
  assert.deepEqual(monthsBetween(6, 6), [6]);
  assert.equal(monthsBetween(5, 4).length, 12);
});

test('a band by from and to, by a list, or one month', () => {
  assert.deepEqual(bandMonths({ from: 'Nov', to: 'Feb' }), [11, 12, 1, 2]);
  assert.deepEqual(bandMonths({ months: ['Jun', 7, 'x', 'jun'] }), [6, 7]);
  assert.deepEqual(bandMonths({ month: 'Aug' }), [8]);
  assert.deepEqual(bandMonths({ to: 'Aug' }), [8]);
  assert.deepEqual(bandMonths({}), []);
});

test('the phase of each month: a later band wins', () => {
  const cells = monthCells([
    { phase: 'in season', months: [5, 6, 7, 8, 9] },
    { phase: 'peak', months: [7, 8] },
    { phase: '', months: [1] },
  ]);
  assert.deepEqual(cells, [null, null, null, null, 'in season', 'in season', 'peak', 'peak', 'in season', null, null, null]);
});

test('runs of one phase; a run over the year’s end is two', () => {
  const cells = monthCells([{ phase: 'avoid', months: [11, 12, 1, 2] }, { phase: 'best', months: [5, 6] }, { phase: 'ok', months: [7] }]);
  assert.deepEqual(runsOf(cells), [
    { phase: 'avoid', from: 0, length: 2 },
    { phase: 'best', from: 4, length: 2 },
    { phase: 'ok', from: 6, length: 1 },
    { phase: 'avoid', from: 10, length: 2 },
  ]);
});

test('a phase’s colour from its name', () => {
  assert.deepEqual(phaseLook('peak'), { tone: 'good', strong: true });
  assert.deepEqual(phaseLook('in season'), { tone: 'good', strong: false });
  assert.equal(phaseLook('Sow').tone, 'info');
  assert.equal(phaseLook('Plant out').tone, 'accent');
  assert.equal(phaseLook('Harvest').tone, 'good');
  assert.equal(phaseLook('avoid').tone, 'bad');
  assert.equal(phaseLook('Closed').tone, 'bad');
  assert.equal(phaseLook('shoulder season').tone, 'warn');
  assert.equal(phaseLook('Best time').tone, 'good');
  assert.equal(phaseLook('zebras').tone, null);
});

console.log(`${passed}/${total} passed`);
if (passed !== total) process.exit(1);
