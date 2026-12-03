// Script test for the schedule maths of the medications UI (medication-math.ts): times, courses, a day's doses, the week,
// the next dose, and when a supply runs out.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/medication-math-test.ts && node dist/dev/medication-math-test.js
import assert from 'node:assert/strict';
import { activeOn, courseOf, dayOf, dosesOn, minutesUntil, nextDose, runOutDay, daysOfSupply, slotMinute, slotName, weekGrid, weekdaysOf, type Med } from './medication-math';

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
const d = (s: string) => dayOf(s)!;
const med = (o: Partial<Med>): Med => ({ name: 'x', times: [480], from: null, to: null, weekdays: null, perDose: 1, supply: null, supplyOn: null, ...o });

test('times from words and clock times', () => {
  assert.equal(slotMinute('morning'), 480);
  assert.equal(slotMinute('Bedtime'), 1320);
  assert.equal(slotMinute('20:30'), 1230);
  assert.equal(slotMinute('8 pm'), 1200);
  assert.equal(slotMinute('whenever'), null);
  assert.equal(slotMinute(900), 900);
  assert.equal(slotName(480), 'morning');
  assert.equal(slotName(1320), 'bedtime');
});

test('a course: from, to, or a number of days counting the first', () => {
  assert.deepEqual(courseOf(d('2026-12-01'), d('2026-12-07'), null, 0), { from: d('2026-12-01'), to: d('2026-12-07') });
  assert.deepEqual(courseOf(d('2026-12-01'), null, 7, 0), { from: d('2026-12-01'), to: d('2026-12-07') });
  assert.deepEqual(courseOf(null, null, 5, d('2026-12-10')), { from: d('2026-12-10'), to: d('2026-12-14') });
  assert.deepEqual(courseOf(null, null, null, 10), { from: null, to: null }, 'for good: no first or last day');
  assert.deepEqual(courseOf(d('2026-12-01'), null, null, 10), { from: d('2026-12-01'), to: null });
});

test('which days a medicine is due', () => {
  const m = med({ from: d('2026-12-01'), to: d('2026-12-07') });
  assert.ok(!activeOn(m, d('2026-11-30')));
  assert.ok(activeOn(m, d('2026-12-01')));
  assert.ok(activeOn(m, d('2026-12-07')));
  assert.ok(!activeOn(m, d('2026-12-08')));
  const w = med({ weekdays: weekdaysOf('Mon, thu') });
  assert.deepEqual(w.weekdays, [0, 3]);
  assert.ok(activeOn(w, d('2026-12-07')), '7 December 2026 is a Monday');
  assert.ok(!activeOn(w, d('2026-12-08')));
  assert.equal(weekdaysOf('every day'), null);
  assert.equal(weekdaysOf(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']), null);
});

test('a day\'s doses in time order, with stable keys', () => {
  const meds = [med({ times: [480, 1230] }), med({ times: [720], to: d('2026-12-01') })];
  const day = d('2026-12-02');
  const a = dosesOn(meds, day);
  assert.deepEqual(a.map((x) => [x.med, x.minute]), [[0, 480], [0, 1230]], 'the second course ended');
  assert.equal(a[0].key, '0@2026-12-02@480');
  const b = dosesOn(meds, d('2026-12-01'));
  assert.deepEqual(b.map((x) => x.minute), [480, 720, 1230]);
});

test('the next dose against the clock', () => {
  const meds = [med({ times: [480, 1230] })];
  const day = d('2026-12-02');
  const n = nextDose(meds, day, 600)!;
  assert.deepEqual([n.day, n.minute], [day, 1230]);
  assert.equal(minutesUntil(n, day, 600), 630);
  const tomorrow = nextDose(meds, day, 1300)!;
  assert.deepEqual([tomorrow.day, tomorrow.minute], [day + 1, 480]);
  assert.equal(minutesUntil(tomorrow, day, 1300), 1440 - 1300 + 480);
  const skip = nextDose(meds, day, 0, (x) => x.minute === 480)!;
  assert.equal(skip.minute, 1230, 'a dose already taken is passed over');
  assert.equal(nextDose([med({ to: day - 5 })], day, 0), null);
});

test('the week as a grid', () => {
  const g = weekGrid([med({ times: [480, 1200], weekdays: [0, 2] })], d('2026-12-07'));
  assert.deepEqual(g[0].days.map((x) => x.length), [2, 0, 2, 0, 0, 0, 0]);
});

test('a supply runs out on the first day it cannot cover a dose', () => {
  const today = d('2026-12-02');
  // 10 tablets, two a day: five days, the sixth has no dose left.
  assert.equal(runOutDay(med({ times: [480, 1200], supply: 10 }), today), today + 5);
  assert.equal(daysOfSupply(med({ times: [480, 1200], supply: 10 }), today), 5);
  // Two tablets a dose, once a day, counted three days ago: 30 → 15 days from then.
  const m = med({ times: [480], perDose: 2, supply: 30, supplyOn: today - 3 });
  assert.equal(runOutDay(m, today), today - 3 + 15);
  // A weekly medicine with 4 doses lasts 4 weeks.
  const weekly = med({ weekdays: [0], supply: 4 });
  const monday = d('2026-12-07');
  assert.equal(runOutDay(weekly, monday), monday + 28);
  // A course that ends before the supply does needs no refill.
  assert.equal(runOutDay(med({ supply: 30, to: today + 4 }), today), null);
  assert.equal(runOutDay(med({ supply: null }), today), null);
  assert.equal(runOutDay(med({ supply: 0 }), today), today, 'nothing left: out today');
  // The partial leftover of a tablet-and-a-half dose is not a dose.
  assert.equal(runOutDay(med({ perDose: 2, supply: 5 }), today), today + 2);
});

console.log(`${passed}/${total} passed`);
process.exit(passed === total ? 0 : 1);
