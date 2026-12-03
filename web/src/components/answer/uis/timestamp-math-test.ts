// Script test for the timestamp UI's maths (timestamp-math.ts): units told apart by size, ISO and RFC forms, time zones,
// the ISO week and day of the year, spans and relative parts. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/timestamp-math-test.ts && node dist/dev/timestamp-math-test.js
import assert from 'node:assert/strict';
import { dayOfYear, inZone, isoIn, isoUtc, isoWeek, offsetText, parseStamp, relativeParts, rfc2822, spanText, toMs, unitOfMagnitude, unixIn } from './timestamp-math';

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

// 1700000000 is 2023-11-14T22:13:20Z, a Tuesday.
test('units by size: seconds, milliseconds, microseconds, nanoseconds', () => {
  assert.equal(parseStamp(1700000000)!.unit, 's');
  assert.equal(parseStamp('1700000000000')!.unit, 'ms');
  assert.equal(parseStamp('1700000000000000')!.unit, 'us');
  assert.equal(parseStamp('1700000000000000000')!.unit, 'ns');
  assert.equal(unitOfMagnitude(99_999_999_999n), 's');
  assert.equal(unitOfMagnitude(100_000_000_000n), 'ms');
  assert.equal(parseStamp('1700000000000000000000'), null);
  assert.equal(parseStamp(-1)!.unit, 's');
});

test('every unit reads as the same instant', () => {
  const a = parseStamp('1700000000')!.ns;
  assert.equal(parseStamp('1700000000000')!.ns, a);
  assert.equal(parseStamp('1700000000000000')!.ns, a);
  assert.equal(parseStamp('1700000000000000000')!.ns, a);
  assert.equal(isoUtc(a), '2023-11-14T22:13:20Z');
  assert.equal(parseStamp('2023-11-14T22:13:20Z')!.ns, a);
});

test('fractions keep their precision: decimal seconds, milliseconds, microseconds and nanoseconds', () => {
  const s = parseStamp('1700000000.5')!;
  assert.equal(isoUtc(s.ns, s.digits), '2023-11-14T22:13:20.5Z');
  const ms = parseStamp('1700000000123')!;
  assert.equal(isoUtc(ms.ns, ms.digits), '2023-11-14T22:13:20.123Z');
  const us = parseStamp('1700000000123456')!;
  assert.equal(isoUtc(us.ns, us.digits), '2023-11-14T22:13:20.123456Z');
  const ns = parseStamp('1700000000123456789')!;
  assert.equal(isoUtc(ns.ns, ns.digits), '2023-11-14T22:13:20.123456789Z');
  assert.equal(unixIn(ns.ns, 'ns'), '1700000000123456789');
  assert.equal(unixIn(ns.ns, 'us'), '1700000000123456');
  assert.equal(unixIn(ns.ns, 'ms'), '1700000000123');
  assert.equal(unixIn(ns.ns, 's'), '1700000000');
});

test('before 1970: a negative time, rounded down', () => {
  const p = parseStamp('-1')!;
  assert.equal(isoUtc(p.ns), '1969-12-31T23:59:59Z');
  assert.equal(unixIn(p.ns, 's'), '-1');
  assert.equal(unixIn(parseStamp('-1500')!.ns, 's'), '-1500');
  assert.equal(unixIn(parseStamp('-0.5')!.ns, 's'), '-1');
  assert.equal(toMs(parseStamp('-0.5')!.ns), -500);
});

test('text: ISO with an offset, with no zone (UTC), a date alone, RFC 2822, and nonsense', () => {
  assert.equal(parseStamp('2026-11-24T10:00:00+02:00')!.ns, parseStamp('2026-11-24T08:00:00Z')!.ns);
  assert.equal(parseStamp('2026-11-24 10:00:00')!.ns, parseStamp('2026-11-24T10:00:00Z')!.ns);
  assert.equal(parseStamp('2026-11-24 10:00:00 +0200')!.ns, parseStamp('2026-11-24T08:00:00Z')!.ns);
  assert.equal(parseStamp('2026-11-24')!.ns, parseStamp('2026-11-24T00:00:00Z')!.ns);
  assert.equal(parseStamp('Tue, 14 Nov 2023 22:13:20 GMT')!.ns, parseStamp('1700000000')!.ns);
  assert.equal(parseStamp('Tue, 14 Nov 2023 23:13:20 +0100')!.ns, parseStamp('1700000000')!.ns);
  assert.equal(parseStamp('2023-11-14T22:13:20.123456Z')!.digits, 6);
  assert.equal(isoUtc(parseStamp('2023-11-14T22:13:20.123456Z')!.ns, 6), '2023-11-14T22:13:20.123456Z');
  assert.equal(parseStamp('not a time'), null);
  assert.equal(parseStamp(''), null);
  assert.equal(parseStamp(NaN), null);
  assert.equal(parseStamp('"1700000000"')!.unit, 's');
});

test('time zones: offsets and wall clocks, with daylight saving', () => {
  const winter = toMs(parseStamp('2026-01-15T12:00:00Z')!.ns);
  const summer = toMs(parseStamp('2026-07-01T12:00:00Z')!.ns);
  const ath = inZone(winter, 'Europe/Athens')!;
  assert.deepEqual([ath.hour, ath.offset], [14, 120]);
  assert.deepEqual([inZone(summer, 'Europe/Athens')!.hour, inZone(summer, 'Europe/Athens')!.offset], [15, 180]);
  assert.deepEqual([inZone(winter, 'America/New_York')!.hour, inZone(winter, 'America/New_York')!.offset], [7, -300]);
  assert.deepEqual([inZone(summer, 'America/New_York')!.offset], [-240]);
  assert.deepEqual([inZone(winter, 'Asia/Kolkata')!.hour, inZone(winter, 'Asia/Kolkata')!.offset], [17, 330]);
  assert.equal(inZone(winter, 'UTC')!.offset, 0);
  assert.equal(inZone(winter, 'Not/AZone'), null);
  // the day changes with the zone
  const late = toMs(parseStamp('2026-03-01T23:30:00Z')!.ns);
  assert.deepEqual([inZone(late, 'Pacific/Auckland')!.day, inZone(late, 'Pacific/Auckland')!.month], [2, 3]);
  assert.equal(inZone(late, 'UTC')!.weekday, 0); // 1 March 2026 is a Sunday
});

test('ISO and RFC 2822 text in a zone', () => {
  const p = parseStamp('1700000000')!;
  const utc = inZone(toMs(p.ns), 'UTC')!;
  assert.equal(isoIn(utc, p.ns), '2023-11-14T22:13:20Z');
  assert.equal(rfc2822(utc), 'Tue, 14 Nov 2023 22:13:20 +0000');
  const ath = inZone(toMs(p.ns), 'Europe/Athens')!;
  assert.equal(isoIn(ath, p.ns), '2023-11-15T00:13:20+02:00');
  assert.equal(rfc2822(ath), 'Wed, 15 Nov 2023 00:13:20 +0200');
  const ny = inZone(toMs(p.ns), 'America/New_York')!;
  assert.equal(isoIn(ny, p.ns), '2023-11-14T17:13:20-05:00');
  assert.equal(offsetText(330), '+05:30');
  assert.equal(offsetText(0), '+00:00');
  assert.equal(offsetText(0, true), 'Z');
  assert.equal(offsetText(-570), '-09:30');
});

test('day of the year', () => {
  assert.equal(dayOfYear(2026, 1, 1), 1);
  assert.equal(dayOfYear(2026, 12, 31), 365);
  assert.equal(dayOfYear(2024, 12, 31), 366);
  assert.equal(dayOfYear(2024, 3, 1), 61);
});

test('ISO weeks: the year’s first Thursday is in week 1, and the year can differ from the date’s', () => {
  assert.deepEqual(isoWeek(2026, 1, 1), { year: 2026, week: 1 }); // a Thursday
  assert.deepEqual(isoWeek(2021, 1, 3), { year: 2020, week: 53 });
  assert.deepEqual(isoWeek(2024, 12, 30), { year: 2025, week: 1 });
  assert.deepEqual(isoWeek(2023, 11, 14), { year: 2023, week: 46 });
  assert.deepEqual(isoWeek(2020, 12, 31), { year: 2020, week: 53 });
  assert.deepEqual(isoWeek(2022, 1, 2), { year: 2021, week: 52 });
});

test('spans in two units, and the unit for "3 days ago"', () => {
  assert.equal(spanText(250), '250 ms');
  assert.equal(spanText(1000), '1 s');
  assert.equal(spanText(2 * 86_400_000 + 3 * 3_600_000 + 4 * 60_000), '2 d 3 h');
  assert.equal(spanText(45 * 60_000 + 10_000), '45 min 10 s');
  assert.equal(spanText(-90_000), '1 min 30 s');
  assert.deepEqual(relativeParts(-3 * 86_400_000), { value: -3, unit: 'day' });
  assert.deepEqual(relativeParts(2 * 3_600_000 + 20 * 60_000), { value: 2, unit: 'hour' });
  assert.deepEqual(relativeParts(30_000), { value: 30, unit: 'second' });
  assert.deepEqual(relativeParts(-400 * 86_400_000), { value: -1, unit: 'year' });
});

console.log(`${passed}/${total} passed`);
