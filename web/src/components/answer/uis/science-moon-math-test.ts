// Script test for the Moon's maths (science-moon-math.ts), checked against the US Naval Observatory's published phases
// (aa.usno.navy.mil/api/moon/phases) and its moonrise and moonset for two places on 5 December 2026, and against
// Meeus's worked examples. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/science-moon-math-test.ts && node dist/dev/science-moon-math-test.js
import assert from 'node:assert/strict';
import { dateRange, isDarkNight, lastNewMoon, moonDay, moonPlace, moonState, phaseInstant, phaseName, phasesBetween, QUARTERS } from './science-moon-math';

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

const minutes = (ms: number | null, utc: string) => {
  assert.ok(ms !== null, 'there is such a time');
  const want = Date.parse(utc.length === 16 ? `${utc}:00Z` : utc);
  return Math.abs((ms as number) - want) / 60_000;
};

test("Meeus's Moon of 12 April 1992, 0h TD (example 47.a): longitude, latitude and distance", () => {
  const p = moonPlace(Date.UTC(1992, 3, 12) - 59_000);
  assert.ok(Math.abs(p.lon - 133.162655) < 0.01, `lon ${p.lon}`);
  assert.ok(Math.abs(p.lat - -3.229126) < 0.01, `lat ${p.lat}`);
  assert.ok(Math.abs(p.dist - 368409.7) < 60, `dist ${p.dist}`);
  assert.ok(Math.abs(p.ra - 134.688470) < 0.02 && Math.abs(p.dec - 13.768368) < 0.02);
});

test("Meeus's new moon of February 1977 (example 49.a)", () => {
  // 18 February 1977, 3h37m42s TD, which is about 3h36m52s UT.
  assert.ok(minutes(phaseInstant(-283, 0), '1977-02-18T03:36:52Z') < 1);
});

test('the phases of December 2026 to the minute, as the US Naval Observatory has them', () => {
  const got = phasesBetween(Date.UTC(2026, 11, 1), Date.UTC(2027, 0, 16));
  const want: [number, string][] = [
    [3, '2026-12-01T06:08Z'],
    [0, '2026-12-09T00:52Z'],
    [1, '2026-12-17T05:42Z'],
    [2, '2026-12-24T01:28Z'],
    [3, '2026-12-30T18:59Z'],
    [0, '2027-01-07T20:24Z'],
    [1, '2027-01-15T20:34Z'],
  ];
  assert.equal(got.length, want.length, got.map((g) => QUARTERS[g.q]).join());
  want.forEach(([q, at], i) => {
    assert.equal(got[i].q, q);
    assert.ok(minutes(got[i].at, at) < 1.5, `${QUARTERS[q as 0]} ${new Date(got[i].at).toISOString()} is not ${at}`);
  });
});

test('moonrise and moonset in Athens and Sydney on 5 December 2026, as the US Naval Observatory has them', () => {
  // Athens (37.98 N, 23.73 E) in UTC+2: rise 03:59, set 14:32. Sydney (33.87 S, 151.21 E) in UTC+11: rise 02:46, set 16:29.
  const athens = moonDay('2026-12-05', 37.98, 23.73, 'Europe/Athens');
  assert.ok(minutes(athens.rise, '2026-12-05T01:59Z') < 3, new Date(athens.rise as number).toISOString());
  assert.ok(minutes(athens.set, '2026-12-05T12:32Z') < 3, new Date(athens.set as number).toISOString());
  const sydney = moonDay('2026-12-05', -33.87, 151.21, 'Australia/Sydney');
  assert.ok(minutes(sydney.rise, '2026-12-04T15:46Z') < 3, new Date(sydney.rise as number).toISOString());
  assert.ok(minutes(sydney.set, '2026-12-05T05:29Z') < 3, new Date(sydney.set as number).toISOString());
});

test('illumination and the name of the phase', () => {
  const a = moonDay('2026-12-05', 37.98, 23.73, 'Europe/Athens');
  assert.ok(Math.abs(a.illumination - 0.12) < 0.025, `${a.illumination}`);
  assert.equal(a.waxing, false);
  assert.equal(phaseName(a.phase), 'Waning crescent');
  const full = moonState(Date.UTC(2026, 11, 24, 1, 28));
  assert.ok(full.illumination > 0.998);
  assert.ok(Math.abs(full.phase - 0.5) < 0.005);
  assert.ok(moonState(Date.UTC(2026, 11, 9, 0, 52)).illumination < 0.01);
  assert.ok(Math.abs(moonState(Date.UTC(2026, 11, 17, 5, 42)).illumination - 0.5) < 0.01);
  assert.equal(phaseName(0), 'New Moon');
  assert.equal(phaseName(0.26), 'First quarter');
  assert.equal(phaseName(0.5), 'Full Moon');
  assert.equal(phaseName(0.74), 'Last quarter');
  assert.equal(phaseName(0.97), 'New Moon');
});

test('age counts from the new moon', () => {
  const t = Date.UTC(2026, 11, 17, 12);
  assert.ok(Math.abs((t - lastNewMoon(t)) / 86_400_000 - 8.45) < 0.02);
  assert.ok(Math.abs(moonDay('2026-12-17', 37.98, 23.73, 'Europe/Athens').age - 8.4) < 0.1);
});

test('the dark nights are the ones without the Moon in the dark', () => {
  // Around the new moon of 9 December 2026 the Moon is down in the dark; around the full moon it is up all night.
  const near = moonDay('2026-12-08', 37.98, 23.73, 'Europe/Athens');
  const full = moonDay('2026-12-23', 37.98, 23.73, 'Europe/Athens');
  assert.ok(near.darkHours > 8 && near.darkHours < 12, `${near.darkHours}`);
  assert.ok(isDarkNight(near), `${near.moonlessHours} of ${near.darkHours}`);
  assert.ok(!isDarkNight(full), `${full.moonlessHours} of ${full.darkHours}`);
  // In summer at 60 N the sky never gets astronomically dark.
  assert.equal(moonDay('2026-06-21', 60, 10, 'Europe/Oslo').darkHours, 0);
});

test('a range of dates', () => {
  assert.deepEqual(dateRange('2026-12-30', '2027-01-02'), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  assert.deepEqual(dateRange('2026-12-30', '2026-12-01'), []);
  assert.equal(dateRange('2026-01-01', '2030-01-01').length, 62);
});

console.log(`${passed}/${total} passed`);
if (passed !== total) process.exitCode = 1;
