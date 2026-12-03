// Script test for the content calendar's platforms, lengths and times (content-math.ts). Run it in other zones too.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/content-math-test.ts && node dist/dev/content-math-test.js
//   TZ=America/New_York node dist/dev/content-math-test.js
import assert from 'node:assert/strict';
import { clock, countLength, inZone, nextDue, platformOf, weekStarts, whenOf } from './content-math';
import { dayNum, parseDay } from './plans-logic';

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
const day = (s: string) => dayNum(parseDay(s)!);

test('platforms by the names agents use, with their limits', () => {
  assert.equal(platformOf('Twitter').id, 'x');
  assert.equal(platformOf('X').limit, 280);
  assert.equal(platformOf('LinkedIn').limit, 3000);
  assert.equal(platformOf('hacker news').id, 'hn');
  assert.equal(platformOf('Hacker News (Show HN)').id, 'hn');
  assert.equal(platformOf('Bluesky').limit, 300);
  assert.equal(platformOf('Substack').id, 'newsletter');
  const other = platformOf('Product Hunt');
  assert.deepEqual([other.id, other.label, other.abbr, other.limit], ['product-hunt', 'Product Hunt', 'Pr', null]);
  assert.equal(platformOf(undefined).label, 'Other');
});

test('a post’s length: emoji count once, a link on X counts 23', () => {
  assert.equal(countLength('héllo 👋🏽 ok', 'linkedin'), 10);
  assert.equal(countLength('see https://example.com/a/very/long/path?with=query&and=more ok', 'x'), 4 + 23 + 3);
  assert.equal(countLength('see https://example.com/a/very/long/path ok', 'linkedin'), 'see https://example.com/a/very/long/path ok'.length);
});

test('times of day', () => {
  assert.equal(clock('09:00'), 540);
  assert.equal(clock('9am'), 540);
  assert.equal(clock('12 am'), 0);
  assert.equal(clock('12:30 pm'), 750);
  assert.equal(clock('7.45pm'), 1185);
  assert.equal(clock('25:00'), null);
  assert.equal(clock('soon'), null);
});

test('a post in its own zone: Athens in winter is two hours ahead of UTC, New York five behind', () => {
  const a = whenOf('2026-12-08', '09:00', 'Europe/Athens', 'UTC');
  assert.equal(a.ms, Date.UTC(2026, 11, 8, 7, 0));
  const n = whenOf('2026-12-08', '09:00', 'America/New_York', 'UTC');
  assert.equal(n.ms, Date.UTC(2026, 11, 8, 14, 0));
  assert.deepEqual(inZone(a.ms!, 'America/New_York'), { day: day('2026-12-08'), minute: 2 * 60 });
  assert.deepEqual(inZone(n.ms!, 'Europe/Athens'), { day: day('2026-12-08'), minute: 16 * 60 });
});

test('a post across midnight in the reader’s zone moves day', () => {
  const t = whenOf('2026-12-08', '23:30', 'America/Los_Angeles', 'UTC');
  assert.equal(t.ms, Date.UTC(2026, 11, 9, 7, 30));
  assert.equal(inZone(t.ms!, 'UTC').day, day('2026-12-09'));
});

test('summer time: Athens in July is three hours ahead', () => {
  assert.equal(whenOf('2026-07-01', '12:00', 'Europe/Athens', 'UTC').ms, Date.UTC(2026, 6, 1, 9, 0));
});

test('a day without a time lasts to its end; an unknown zone is the reader’s; no date is no moment', () => {
  const d = whenOf('2026-12-08', undefined, undefined, 'UTC');
  assert.equal(d.minute, null);
  assert.equal(d.ms, Date.UTC(2026, 11, 8));
  assert.equal(d.end, Date.UTC(2026, 11, 9) - 1);
  assert.equal(whenOf('2026-12-08', '10:00', 'Mars/Olympus', 'UTC').ms, Date.UTC(2026, 11, 8, 10));
  assert.deepEqual(whenOf('soon', '10:00', undefined, 'UTC'), { day: null, minute: null, ms: null, end: null });
});

test('the next post: the first not posted that is still to come', () => {
  const now = Date.UTC(2026, 11, 8, 12);
  const p = [
    { end: Date.UTC(2026, 11, 7, 9), posted: false },
    { end: Date.UTC(2026, 11, 9, 9), posted: false },
    { end: Date.UTC(2026, 11, 8, 15), posted: true },
    { end: Date.UTC(2026, 11, 8, 18), posted: false },
    { end: null, posted: false },
  ];
  assert.equal(nextDue(p, now), 3);
  assert.equal(nextDue([], now), -1);
  assert.equal(nextDue([{ end: Date.UTC(2026, 11, 1), posted: false }], now), -1);
});

test('weeks that hold the days, from Monday', () => {
  const w = weekStarts([day('2026-12-02'), day('2026-12-09'), day('2026-12-10')]);
  assert.deepEqual(w, [day('2026-11-30'), day('2026-12-07')]);
  assert.deepEqual(weekStarts([]), []);
  assert.deepEqual(weekStarts([day('2026-12-06')]), [day('2026-11-30')]);
});

console.log(`${passed}/${total} passed`);
if (passed !== total) process.exit(1);
