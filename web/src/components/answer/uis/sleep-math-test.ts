// Script test for the numbers behind the sleep-times UI (sleep-math.ts): cycles, bedtimes, wake-up times, clock parsing.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/sleep-math-test.ts && node dist/dev/sleep-math-test.js
import assert from 'node:assert/strict';
import { bedtimesFor, clock, hoursText, limited, parseClock, wakeTimesFor } from './sleep-math';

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
const t = (h: number, m = 0) => h * 60 + m;

test('clock times in the forms people write them', () => {
  assert.equal(parseClock('07:30'), t(7, 30));
  assert.equal(parseClock('7.30'), t(7, 30));
  assert.equal(parseClock('7:30 pm'), t(19, 30));
  assert.equal(parseClock('12am'), 0);
  assert.equal(parseClock('12 pm'), t(12));
  assert.equal(parseClock('6'), t(6));
  assert.equal(parseClock('24:00'), 0);
  assert.equal(parseClock('25:00'), null);
  assert.equal(parseClock('7:75'), null);
  assert.equal(parseClock('soon'), null);
  assert.equal(clock(-30), t(23, 30));
  assert.equal(clock(t(25)), t(1));
});

test('bedtimes for a wake-up time: 90-minute cycles and 15 minutes to fall asleep', () => {
  const o = bedtimesFor(t(7));
  assert.deepEqual(o.map((x) => x.cycles), [6, 5, 4]);
  assert.deepEqual(o.map((x) => x.at), [t(21, 45), t(23, 15), t(0, 45)]);
  assert.deepEqual(o.map((x) => x.sleepMinutes), [540, 450, 360]);
  assert.deepEqual(o.map((x) => x.recommended), [true, true, false], '7 to 9 hours is recommended');
});

test('wake-up times for going to sleep at a time', () => {
  const o = wakeTimesFor(t(23));
  assert.deepEqual(o.map((x) => x.at), [t(5, 15), t(6, 45), t(8, 15)]);
  assert.deepEqual(o.map((x) => x.recommended), [false, true, true]);
});

test('other cycle length and time to fall asleep', () => {
  const o = wakeTimesFor(t(22), 100, 30, [4, 5]);
  assert.deepEqual(o.map((x) => x.at), [t(22) + 30 + 400 - 1440, t(22) + 30 + 500 - 1440]);
  assert.equal(bedtimesFor(t(6), 90, 0, [5])[0].at, t(22, 30));
  assert.equal(limited(500, 90, 60, 120), 120);
  assert.equal(limited('x', 90, 60, 120), 90);
  assert.equal(limited(0, 15, 0, 60), 0);
});

test('hours as text', () => {
  assert.equal(hoursText(450), '7 h 30 min');
  assert.equal(hoursText(540), '9 h');
  assert.equal(hoursText(45), '45 min');
});

console.log(`${passed}/${total} passed`);
process.exit(passed === total ? 0 : 1);
