// Script test for the rota's times, hours and cover (rota-math.ts).
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/rota-math-test.ts && node dist/dev/rota-math-test.js
import assert from 'node:assert/strict';
import { clock, clockText, coverByDay, hoursByDay, hoursByPerson, hoursText, parseShiftDef, resolveCell, shiftMinutes, type ShiftDef } from './rota-math';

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

const defsOf = (...x: Record<string, unknown>[]) => {
  const list = x.map(parseShiftDef);
  return { list, map: new Map<string, ShiftDef>(list.map((d) => [d.name.toLowerCase(), d])) };
};

test('times of day', () => {
  assert.equal(clock('06:00'), 360);
  assert.equal(clock('6am'), 360);
  assert.equal(clock('6:30 pm'), 1110);
  assert.equal(clock('12am'), 0);
  assert.equal(clock('0600'), 360);
  assert.equal(clock('18.30'), 1110);
  assert.equal(clock('24:00'), 1440);
  assert.equal(clock('24:30'), null);
  assert.equal(clock('late'), null);
  assert.equal(clockText(360), '06:00');
});

test('a shift’s minutes: same day, overnight, with a break', () => {
  assert.equal(shiftMinutes(360, 840), 480);
  assert.equal(shiftMinutes(22 * 60, 6 * 60), 480, 'overnight: 22:00 to 06:00');
  assert.equal(shiftMinutes(0, 1440), 1440);
  assert.equal(shiftMinutes(540, 1020, 30), 450);
  assert.equal(shiftMinutes(540, 540), 1440, 'the same time twice is a whole day, as a night shift is');
  assert.equal(shiftMinutes(null, 600), null);
});

test('cells: shift names, off, leave, a range, an object, a chore', () => {
  const { map } = defsOf({ name: 'Early', start: '06:00', end: '14:00', break: 30 }, { name: 'Night', start: '22:00', end: '06:00' });
  assert.deepEqual(resolveCell('Early', map), { kind: 'shift', name: 'Early', start: 360, end: 840, minutes: 450, note: '' });
  assert.equal(resolveCell('night', map).minutes, 480);
  assert.equal(resolveCell('off', map).kind, 'off');
  assert.equal(resolveCell('', map).kind, 'off');
  assert.equal(resolveCell(null, map).kind, 'off');
  assert.deepEqual([resolveCell('Holiday', map).kind, resolveCell('Holiday', map).name], ['leave', 'Holiday']);
  const r = resolveCell('9am-5:30pm', map);
  assert.deepEqual([r.kind, r.start, r.end, r.minutes], ['shift', 540, 1050, 510]);
  const o = resolveCell({ shift: 'Early', end: '12:00', note: 'cover for Sam' }, map);
  assert.deepEqual([o.name, o.start, o.end, o.minutes, o.note], ['Early', 360, 720, 330, 'cover for Sam']);
  const chore = resolveCell('Dishes', map);
  assert.deepEqual([chore.kind, chore.name, chore.minutes], ['shift', 'Dishes', null]);
  assert.equal(resolveCell({ leave: true, name: 'Sick' }, map).kind, 'leave');
});

test('hours of each person and each day; chores have none', () => {
  const { map } = defsOf({ name: 'Early', start: '06:00', end: '14:00' }, { name: 'Late', start: '14:00', end: '22:00' }, { name: 'Night', start: '22:00', end: '06:00' });
  const grid = [
    ['Early', 'Early', 'off', 'Night', 'leave'].map((c) => resolveCell(c, map)),
    ['Late', 'off', 'Late', 'Late', 'Early'].map((c) => resolveCell(c, map)),
    ['Dishes', 'Bins', 'off', 'off', 'off'].map((c) => resolveCell(c, map)),
    ['off', 'off', 'off', 'off', 'off'].map((c) => resolveCell(c, map)),
  ];
  assert.deepEqual(hoursByPerson(grid), [24, 32, null, 0]);
  assert.deepEqual(hoursByDay(grid, 5), [16, 8, 8, 16, 8]);
  assert.equal(hoursText(7.5), '7:30');
  assert.equal(hoursText(38), '38:00');
});

test('cover: per shift and per day, and where it is short', () => {
  const { list, map } = defsOf({ name: 'Early', start: '06:00', end: '14:00', needed: 2 }, { name: 'Late', start: '14:00', end: '22:00', needed: 1 });
  const grid = [['Early', 'Early', 'off'], ['Early', 'Late', 'Late'], ['Late', 'off', 'off']].map((r) => r.map((c) => resolveCell(c, map)));
  const cover = coverByDay(grid, 3, list, null);
  assert.deepEqual(cover.map((c) => c.total), [3, 2, 1]);
  assert.deepEqual(cover[0].gaps, []);
  assert.deepEqual(cover[1].gaps, [{ shift: 'Early', need: 2, have: 1 }]);
  assert.deepEqual(cover[2].gaps, [{ shift: 'Early', need: 2, have: 0 }]);
  const day = coverByDay(grid, 3, [], 2);
  assert.deepEqual(day.map((c) => c.gaps.length), [0, 0, 1]);
  assert.deepEqual(day[2].gaps[0], { shift: '', need: 2, have: 1 });
});

test('a shift with no figure for cover has no gaps', () => {
  const { list, map } = defsOf({ name: 'Early', start: '06:00', end: '14:00' });
  assert.equal(list[0].needed, null);
  assert.deepEqual(coverByDay([[resolveCell('off', map)]], 1, list, null)[0].gaps, []);
});

console.log(`${passed}/${total} passed`);
if (passed !== total) process.exit(1);
