// Script test for the date and schedule maths of the run-sheet, habits, availability and date-calculator UIs (plans-logic.ts):
// month ends, leap years, working days, a change of clocks (run it in other time zones too), zones, run sheets, streaks.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/plans-logic-test.ts && node dist/dev/plans-logic-test.js
//   TZ=America/New_York node dist/dev/plans-logic-test.js
import assert from 'node:assert/strict';
import { addMonths, addWorkingDays, dayNum, dayOfNum, dayOfYear, daysOff, habitTarget, instantIn, isoWeek, keyOfNum, minutesOf, overlaps, parseDay, parseMoment, rankSlots, rateOf, runLayout, scoreSlots, streakOf, weekdayOf, workingDaysBetween, ymdBetween, zoneOffset } from './plans-logic';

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
const key = keyOfNum;

test('days: real days only, weekdays, day of year, ISO weeks', () => {
  assert.equal(parseDay('2026-02-29'), null);
  assert.deepEqual(parseDay('2028-02-29T10:00'), { y: 2028, m: 2, d: 29 });
  assert.equal(weekdayOf(d('2026-12-02')), 2, '2 December 2026 is a Wednesday');
  assert.equal(weekdayOf(d('2024-02-29')), 3, 'a Thursday');
  assert.equal(dayOfYear(d('2026-12-31')), 365);
  assert.equal(dayOfYear(d('2028-12-31')), 366);
  assert.deepEqual(isoWeek(d('2026-12-31')), { week: 53, year: 2026 });
  assert.deepEqual(isoWeek(d('2027-01-01')), { week: 53, year: 2026 });
  assert.deepEqual(isoWeek(d('2024-12-30')), { week: 1, year: 2025 });
  assert.deepEqual(isoWeek(d('2026-12-02')), { week: 49, year: 2026 });
});

test('months: the last day of a shorter month, leap years, years, backwards', () => {
  assert.equal(key(addMonths(d('2026-01-31'), 1)), '2026-02-28');
  assert.equal(key(addMonths(d('2028-01-31'), 1)), '2028-02-29');
  assert.equal(key(addMonths(d('2026-03-31'), -1)), '2026-02-28');
  assert.equal(key(addMonths(d('2026-11-30'), 3)), '2027-02-28');
  assert.equal(key(addMonths(d('2028-02-29'), 12)), '2029-02-28');
  assert.deepEqual(ymdBetween(d('2026-01-31'), d('2026-03-01')), { years: 0, months: 1, days: 1 });
  assert.deepEqual(ymdBetween(d('2026-01-15'), d('2026-03-15')), { years: 0, months: 2, days: 0 });
  assert.deepEqual(ymdBetween(d('2020-02-29'), d('2026-12-02')), { years: 6, months: 9, days: 3 });
  assert.deepEqual(ymdBetween(d('2026-12-02'), d('2026-11-30')), { years: 0, months: 0, days: 2 }, 'either way round');
  assert.equal(d('2027-03-01') - d('2026-02-28'), 366);
});

test('working days: weekends and holidays, month ends, negative spans', () => {
  const off = daysOff(undefined);
  assert.deepEqual([...off].sort(), [5, 6]);
  const none = new Set<number>();
  assert.equal(workingDaysBetween(d('2026-11-30'), d('2026-12-14'), off, none), 10, 'two weeks, Monday to Monday');
  assert.equal(workingDaysBetween(d('2026-12-02'), d('2026-12-02'), off, none), 0);
  assert.equal(workingDaysBetween(d('2026-12-04'), d('2026-12-07'), off, none), 1, 'Friday up to Monday: the Friday');
  assert.equal(workingDaysBetween(d('2026-01-31'), d('2026-03-01'), off, none), 20);
  const xmas = new Set([d('2026-12-25'), d('2026-12-26'), d('2026-12-24')]);
  assert.equal(workingDaysBetween(d('2026-12-21'), d('2026-12-28'), off, xmas), 3, '21–25 Dec: two holidays on working days, one on a Saturday');
  assert.equal(workingDaysBetween(d('2026-12-14'), d('2026-11-30'), off, none), -10);
  assert.deepEqual([...daysOff('fri sat')].sort(), [4, 5]);
  assert.deepEqual([...daysOff(['Sunday'])], [6]);
});

test('working days added: stepped over days off and holidays', () => {
  const off = daysOff(undefined);
  const none = new Set<number>();
  assert.equal(key(addWorkingDays(d('2026-12-04'), 1, off, none)), '2026-12-07');
  assert.equal(key(addWorkingDays(d('2026-12-02'), 10, off, none)), '2026-12-16');
  assert.equal(key(addWorkingDays(d('2026-12-07'), -1, off, none)), '2026-12-04');
  assert.equal(key(addWorkingDays(d('2026-12-02'), 0, off, none)), '2026-12-02');
  assert.equal(key(addWorkingDays(d('2026-12-23'), 3, off, new Set([d('2026-12-25')]))), '2026-12-29');
  assert.equal(key(addWorkingDays(d('2026-01-30'), 1, off, none)), '2026-02-02');
  // Adding then counting gives the same number back.
  for (const n of [1, 7, 23, 60]) assert.equal(workingDaysBetween(d('2026-12-02'), addWorkingDays(d('2026-12-02'), n, off, none), off, none), n);
});

test('zones: offsets in winter and summer, a wall clock to a moment, a change of clocks', () => {
  const winter = Date.UTC(2026, 11, 8, 12);
  const summer = Date.UTC(2026, 6, 8, 12);
  assert.equal(zoneOffset(winter, 'Europe/Athens'), 120);
  assert.equal(zoneOffset(summer, 'Europe/Athens'), 180);
  assert.equal(zoneOffset(winter, 'America/New_York'), -300);
  assert.equal(zoneOffset(summer, 'America/New_York'), -240);
  assert.equal(zoneOffset(winter, 'Asia/Kolkata'), 330);
  assert.equal(instantIn(d('2026-12-08'), 10 * 60, 'Europe/Athens'), Date.UTC(2026, 11, 8, 8));
  assert.equal(instantIn(d('2026-07-08'), 10 * 60, 'America/New_York'), Date.UTC(2026, 6, 8, 14));
  // New York: clocks went forward at 02:00 on 8 March 2026 (that day is 23 hours), and back on 1 November (25 hours).
  assert.equal(instantIn(d('2026-03-09'), 0, 'America/New_York') - instantIn(d('2026-03-08'), 0, 'America/New_York'), 23 * 3_600_000);
  assert.equal(instantIn(d('2026-11-02'), 0, 'America/New_York') - instantIn(d('2026-11-01'), 0, 'America/New_York'), 25 * 3_600_000);
  assert.equal(parseMoment('2026-12-08T10:00', 'Europe/Athens'), Date.UTC(2026, 11, 8, 8));
  assert.equal(parseMoment('2026-12-08T10:00+02:00', 'America/New_York'), Date.UTC(2026, 11, 8, 8));
  assert.equal(parseMoment('2026-12-08T08:00Z'), Date.UTC(2026, 11, 8, 8));
  assert.equal(parseMoment('2026-12-08', 'Europe/Athens'), null);
  assert.equal(parseMoment('soon'), null);
});

test('lengths of time', () => {
  assert.equal(minutesOf(45), 45);
  assert.equal(minutesOf('45 min'), 45);
  assert.equal(minutesOf('2 h'), 120);
  assert.equal(minutesOf('1h30'), 90);
  assert.equal(minutesOf('1 h 20 min'), 80);
  assert.equal(minutesOf('1:30'), 90);
  assert.equal(minutesOf('90'), 90);
  assert.equal(minutesOf('1.5 hours'), 90);
  assert.equal(minutesOf('a while'), null);
});

test('run sheet: worked back from the target, chained, in parallel, and after', () => {
  const spans = runLayout([
    { before: 150, duration: 30 }, // 15:30–16:00 for an 18:00 target
    { before: 120, duration: 90 }, // 16:00–17:30
    { before: null, duration: 20 }, // chained: ends when the next starts
    { before: 15, duration: null }, // 17:45 until the target
    { before: 0, duration: 0 }, // the target itself
    { before: -45, duration: 30 }, // after it
  ]);
  assert.deepEqual(spans.map((s) => [s.start, s.end]), [[-150, -120], [-120, -30], [-35, -15], [-15, 0], [0, 0], [45, 75]]);
  assert.equal(spans[2].chained, true);
  // Without a length, a step that begins before the target ends by it, whatever comes after.
  assert.deepEqual(runLayout([{ before: 15, duration: null }, { before: -45, duration: 30 }]).map((s) => [s.start, s.end]), [[-15, 0], [45, 75]]);
  // Chained steps run back from the target.
  const chain = runLayout([{ before: null, duration: 10 }, { before: null, duration: 20 }, { before: null, duration: 30 }]);
  assert.deepEqual(chain.map((s) => [s.start, s.end]), [[-60, -50], [-50, -30], [-30, 0]]);
  assert.deepEqual(overlaps(spans), [[], [2], [1], [], [], []]);
  // Moving the target moves everything by the same amount, over a change of clocks too.
  const target = instantIn(d('2026-03-08'), 6 * 60, 'America/New_York');
  const at = (m: number) => target + m * 60_000;
  assert.equal(at(spans[0].start), instantIn(d('2026-03-08'), 3 * 60 + 30, 'America/New_York'), '150 minutes before 06:00 EDT on the day clocks go forward is 03:30 on the clock (2:00 to 3:00 never happens)');
  assert.equal(target - at(spans[0].start), 150 * 60_000);
});

test('habits: streaks, a week not over, goals of so many days a week', () => {
  const days = (...s: string[]) => new Set(s.map(d));
  const today = d('2026-12-02'); // a Wednesday
  assert.deepEqual(streakOf(days('2026-12-02', '2026-12-01', '2026-11-30', '2026-11-28'), { daily: true }, today), { count: 3, unit: 'day' });
  assert.deepEqual(streakOf(days('2026-12-01', '2026-11-30', '2026-11-29'), { daily: true }, today), { count: 3, unit: 'day' }, 'today not done yet: yesterday back');
  assert.deepEqual(streakOf(days('2026-11-30', '2026-11-29'), { daily: true }, today), { count: 0, unit: 'day' }, 'yesterday missed');
  assert.deepEqual(streakOf(days('2026-11-30', '2026-12-01', '2026-11-23', '2026-11-25', '2026-11-27', '2026-11-16', '2026-11-18', '2026-11-20'), { perWeek: 3 }, today), { count: 2, unit: 'week' }, 'this week has two of three: the two before it');
  assert.deepEqual(streakOf(days('2026-11-30', '2026-12-01', '2026-12-02', '2026-11-23', '2026-11-25', '2026-11-27'), { perWeek: 3 }, today), { count: 2, unit: 'week' }, 'this week met: it counts');
  assert.deepEqual(habitTarget('daily'), { daily: true });
  assert.deepEqual(habitTarget('3 times a week'), { perWeek: 3 });
  assert.deepEqual(habitTarget(4), { perWeek: 4 });
  assert.deepEqual(habitTarget(undefined), { daily: true });
  // The week of 30 November: Monday to Wednesday done of a daily habit, and today is Wednesday.
  const r = rateOf(days('2026-11-30', '2026-12-01'), { daily: true }, d('2026-11-30'), d('2026-12-06'), today)!;
  assert.ok(Math.abs(r - 2 / 3) < 1e-9, `two of the three days gone (${r})`);
  assert.equal(rateOf(days(), { daily: true }, d('2026-12-07'), d('2026-12-13'), today), null, 'a week not begun');
  const w = rateOf(days('2026-11-30', '2026-12-02'), { perWeek: 4 }, d('2026-11-30'), d('2026-12-06'), today)!;
  assert.ok(w > 0.99 && w <= 1, `two days of the 1.7 asked for so far (${w})`);
});

test('availability: tallies and ranking', () => {
  const status: ('free' | 'maybe' | 'busy')[][] = [
    ['free', 'free', 'busy', 'free'],
    ['free', 'maybe', 'free', 'free'],
    ['free', 'busy', 'free', 'free'],
  ];
  const odd = [[false, false, false, false], [false, false, false, true], [false, false, false, false]];
  const s = scoreSlots(status, odd, 4);
  assert.deepEqual(s.map((x) => [x.free, x.maybe, x.busy, x.all]), [[3, 0, 0, true], [1, 1, 1, false], [2, 0, 1, false], [3, 0, 0, true]]);
  assert.deepEqual(rankSlots(s).map((x) => x.slot), [0, 3, 2, 1], 'all free first, the earlier of equals, the odd hour behind');
});

console.log(`${passed}/${total} passed`);
process.exit(passed === total ? 0 : 1);
