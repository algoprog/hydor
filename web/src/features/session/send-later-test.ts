// Checks for the times Send later offers and how a repeat becomes a schedule and back (send-later.ts), in a zone with
// a changing clock.
//
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/session/send-later-test.ts && TZ=Europe/Athens node dist/dev/send-later-test.js
import assert from 'node:assert/strict';
import { dayValue, endOfDay, firstOf, parseTime, quickTimes, repeatOf, repeatSchedule, timeValue } from './send-later.ts';

const local = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi);
const label = (ts: number) => `${dayValue(ts)} ${timeValue(ts)}`;

// Wednesday morning: all four.
const wed = quickTimes(local(2026, 12, 9, 10, 30));
assert.deepEqual(wed.map((q) => [q.id, label(q.at)]), [
  ['hour', '2026-12-09 11:30'],
  ['evening', '2026-12-09 18:00'],
  ['tomorrow', '2026-12-10 09:00'],
  ['monday', '2026-12-14 09:00'],
]);
// Wednesday at 20:00: this evening has passed and is left out.
assert.deepEqual(quickTimes(local(2026, 12, 9, 20, 0)).map((q) => q.id), ['hour', 'tomorrow', 'monday']);
// A minute before 18:00 is too close to offer.
assert.ok(!quickTimes(local(2026, 12, 9, 17, 59, )).some((q) => q.id === 'evening'));
// Sunday: next Monday is tomorrow morning, said once.
assert.deepEqual(quickTimes(local(2026, 12, 13, 8, 0)).map((q) => q.id), ['hour', 'evening', 'tomorrow']);
// Monday: next Monday is a week on.
assert.equal(label(quickTimes(local(2026, 12, 14, 8, 0)).find((q) => q.id === 'monday')!.at), '2026-12-21 09:00');
// Across the end of a month and a year.
assert.equal(label(quickTimes(local(2026, 12, 31, 22, 0)).find((q) => q.id === 'tomorrow')!.at), '2027-01-01 09:00');
assert.equal(label(quickTimes(local(2026, 12, 31, 22, 0)).find((q) => q.id === 'monday')!.at), '2027-01-04 09:00');

// Repeats and their schedules.
const rep = (every: 'daily' | 'weekdays' | 'weekly' | 'monthly', time = '09:00', day = 1, date = 5) => ({ every, time, day, date });
assert.deepEqual(repeatSchedule(rep('daily')), { kind: 'daily', time: '09:00' });
assert.deepEqual(repeatSchedule(rep('weekdays', '9:05')), { kind: 'daily', time: '09:05', days: [1, 2, 3, 4, 5] });
assert.deepEqual(repeatSchedule(rep('weekly', '18:30', 0)), { kind: 'daily', time: '18:30', days: [0] });
assert.deepEqual(repeatSchedule(rep('monthly', '09:05', 1, 31)), { kind: 'cron', expr: '5 9 31 * *' });
assert.equal(repeatSchedule(rep('daily', '25:00')), null);
assert.equal(repeatSchedule(rep('monthly', '09:00', 1, 32)), null);
assert.equal(parseTime('24:00'), null);
for (const r of [rep('daily'), rep('weekdays'), rep('weekly', '07:15', 6), rep('monthly', '23:59', 1, 28)]) {
  assert.deepEqual(repeatOf(repeatSchedule(r)!), { ...r, ...(r.every === 'weekly' ? {} : { day: 1 }), ...(r.every === 'monthly' ? {} : { date: 1 }) });
}
assert.equal(repeatOf({ kind: 'daily', time: '09:00', days: [1, 3] }), null, 'two days is not one of the choices');
assert.equal(repeatOf({ kind: 'once', at: 1 }), null);

// The first moment of a repeat.
assert.equal(label(firstOf(rep('daily'), local(2026, 12, 9, 10, 0))!), '2026-12-10 09:00');
assert.equal(label(firstOf(rep('daily'), local(2026, 12, 9, 8, 0))!), '2026-12-09 09:00');
assert.equal(label(firstOf(rep('weekdays'), local(2026, 12, 11, 10, 0))!), '2026-12-14 09:00', 'Friday after nine: Monday');
assert.equal(label(firstOf(rep('weekly', '09:00', 3), local(2026, 12, 9, 10, 0))!), '2026-12-16 09:00');
assert.equal(label(firstOf(rep('monthly', '09:00', 1, 31), local(2026, 2, 1, 0, 0))!), '2026-03-31 09:00', 'February has no 31st');

assert.equal(label(endOfDay('2026-12-31')!), '2026-12-31 23:59');
assert.equal(endOfDay('soon'), null);
console.log('send-later: ok');
