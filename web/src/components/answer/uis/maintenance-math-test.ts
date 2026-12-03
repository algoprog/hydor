// Script test for the maintenance schedule's dates and readings (maintenance-math.ts).
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/maintenance-math-test.ts && node dist/dev/maintenance-math-test.js
import assert from 'node:assert/strict';
import { byUrgency, icsOf, intervalOf, statusOf, type Task } from './maintenance-math';
import { dayNum, keyOfNum, parseDay } from './plans-logic';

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
const d = (s: string) => dayNum(parseDay(s)!);
const task = (o: Partial<Task>): Task => ({ name: 't', months: null, days: null, use: null, unit: 'km', lastDay: null, lastUse: null, ...o });
const TODAY = d('2026-12-03');

test('by the calendar: a year after the last time, month ends kept', () => {
  const s = statusOf(task({ months: 12, lastDay: d('2025-12-20') }), TODAY, {});
  assert.equal(keyOfNum(s.dueDay!), '2026-12-20');
  assert.equal(s.daysLeft, 17);
  assert.equal(s.level, 'soon', '17 days to go is within the 30 days that count as soon for a yearly job');
});

test('how soon is soon: 15% of the interval, between a week and a month', () => {
  assert.equal(statusOf(task({ months: 12, lastDay: d('2025-12-20') }), TODAY, {}).level, 'soon', '17 days before a yearly job');
  assert.equal(statusOf(task({ months: 12, lastDay: d('2026-01-20') }), TODAY, {}).level, 'fine');
  assert.equal(statusOf(task({ months: 3, lastDay: d('2026-09-10') }), TODAY, {}).level, 'soon', '7 days before a three-month job');
  assert.equal(statusOf(task({ months: 3, lastDay: d('2026-09-20') }), TODAY, {}).level, 'fine', '17 days away, over the 14-day window');
  assert.equal(statusOf(task({ days: 14, lastDay: d('2026-11-20') }), TODAY, {}).level, 'soon');
  assert.equal(keyOfNum(statusOf(task({ months: 1, lastDay: d('2026-01-31') }), TODAY, {}).dueDay!), '2026-02-28');
});

test('overdue by the calendar, and due today is not yet overdue', () => {
  assert.equal(statusOf(task({ months: 6, lastDay: d('2026-05-01') }), TODAY, {}).level, 'overdue');
  const today = statusOf(task({ months: 12, lastDay: d('2025-12-03') }), TODAY, {});
  assert.equal(today.daysLeft, 0);
  assert.equal(today.level, 'soon');
});

test('by use: the reading it falls due at, how far to go, overdue at the reading', () => {
  const t = task({ use: 10000, lastDay: d('2026-06-03'), lastUse: 70000 });
  const s = statusOf(t, TODAY, { km: 76000 });
  assert.equal(s.dueUse, 80000);
  assert.equal(s.useLeft, 4000);
  assert.equal(s.level, 'fine');
  assert.equal(statusOf(t, TODAY, { km: 79200 }).level, 'soon');
  assert.equal(statusOf(t, TODAY, { km: 80000 }).level, 'overdue');
  assert.equal(statusOf(t, TODAY, { km: 81500 }).useLeft, -1500);
});

test('the pace of use gives a date: 6,000 km in 183 days, 4,000 to go, is about 122 days', () => {
  const s = statusOf(task({ use: 10000, lastDay: d('2026-06-03'), lastUse: 70000 }), TODAY, { km: 76000 });
  assert.equal(s.projected, true);
  assert.equal(s.next! - TODAY, Math.ceil(4000 / (6000 / 183)));
});

test('both: the nearer one counts, and what the calendar or the reading says', () => {
  const t = task({ months: 12, use: 10000, lastDay: d('2026-02-03'), lastUse: 60000 });
  const near = statusOf(t, TODAY, { km: 69500 });
  assert.equal(near.level, 'soon', 'the reading is within 10%');
  assert.equal(statusOf(t, TODAY, { km: 62000 }).level, 'fine');
  assert.equal(statusOf(t, TODAY, { km: 71000 }).level, 'overdue');
  assert.equal(keyOfNum(statusOf(t, TODAY, { km: 62000 }).dueDay!), '2027-02-03');
});

test('no record of the last time is no status; a reading missing leaves use out', () => {
  assert.equal(statusOf(task({ months: 12 }), TODAY, {}).level, 'unknown');
  assert.equal(statusOf(task({ use: 5000, lastUse: 1000 }), TODAY, {}).level, 'unknown', 'no current reading');
  assert.equal(statusOf(task({ months: 12, use: 5000, lastDay: d('2026-08-01'), lastUse: 1000 }), TODAY, {}).level, 'fine');
});

test('the order to do them in: overdue by how far, soon, no record, the rest by date', () => {
  const items = [
    { status: statusOf(task({ months: 12, lastDay: d('2026-03-01') }), TODAY, {}) },
    { status: statusOf(task({ months: 6, lastDay: d('2026-03-01') }), TODAY, {}) },
    { status: statusOf(task({ months: 12 }), TODAY, {}) },
    { status: statusOf(task({ months: 3, lastDay: d('2026-09-10') }), TODAY, {}) },
    { status: statusOf(task({ months: 12, lastDay: d('2026-08-01') }), TODAY, {}) },
    { status: statusOf(task({ months: 4, lastDay: d('2026-04-01') }), TODAY, {}) },
  ];
  assert.deepEqual(byUrgency(items), [5, 1, 3, 2, 0, 4]);
});

test('intervals: months, years, weeks, days; only one kind', () => {
  assert.deepEqual(intervalOf({ months: 6 }), { months: 6, days: null });
  assert.deepEqual(intervalOf({ years: 2 }), { months: 24, days: null });
  assert.deepEqual(intervalOf({ weeks: '2' }), { months: null, days: 14 });
  assert.deepEqual(intervalOf({ days: 10, months: 1 }), { months: 1, days: null });
  assert.deepEqual(intervalOf({}), { months: null, days: null });
  assert.deepEqual(intervalOf({ months: -3, days: 0 }), { months: null, days: null });
});

test('a calendar file: an all-day event for each date, text escaped', () => {
  const ics = icsOf([{ day: d('2027-02-03'), title: 'Oil, filter; check', note: 'line 1\nline 2' }], new Date(Date.UTC(2026, 11, 3, 8, 5, 9)));
  assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\n') && ics.endsWith('END:VCALENDAR\r\n'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20270203\r\nDTEND;VALUE=DATE:20270204'));
  assert.ok(ics.includes('SUMMARY:Oil\\, filter\\; check'));
  assert.ok(ics.includes('DESCRIPTION:line 1\\nline 2'));
  assert.ok(ics.includes('DTSTAMP:20261203T080509Z'));
});

console.log(`${passed}/${total} passed`);
if (passed !== total) process.exit(1);
