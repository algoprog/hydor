// Script test for what the science UIs work out (science-math.ts): a diagnostic test's odds, a probability tree, and
// the Sun's day, checked against the US Naval Observatory's and sunrise-sunset.org's times for three places. Build and
// run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/science-math-test.ts && node dist/dev/science-math-test.js
import assert from 'node:assert/strict';
import { addDays, crowd, dateIn, dayNumber, frequencies, knownZone, midnight, outcomes, prob, readTree, sunDay, sunPosition, testOdds } from './science-math';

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
const near = (a: number | null | undefined, b: number, tol = 1e-9) => assert.ok(typeof a === 'number' && Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

test('probabilities as written', () => {
  assert.equal(prob(0.012), 0.012);
  near(prob('1.2%'), 0.012);
  near(prob('0.5 %'), 0.005);
  near(prob('1 in 80'), 1 / 80);
  assert.equal(prob(90), 0.9);
  assert.equal(prob('0.9'), 0.9);
  assert.equal(prob(1), 1);
  assert.equal(prob(120), null);
  assert.equal(prob(-0.1), null);
  assert.equal(prob('about half'), null);
});

test('a test: predictive values and whole people', () => {
  const o = testOdds(0.01, 0.9, 0.91);
  near(o.ppv, 0.009 / (0.009 + 0.0891));
  near(o.npv, (0.99 * 0.91) / (0.99 * 0.91 + 0.001));
  assert.deepEqual(frequencies(0.01, 0.9, 0.91), { total: 1000, sick: 10, well: 990, tp: 9, fn: 1, fp: 89, tn: 901 });
  assert.equal(testOdds(0, 0.9, 1).ppv, null);
  assert.equal(crowd(0.01), 1000);
  assert.equal(crowd(0.0001), 10_000);
  assert.equal(crowd(0), 1000);
});

test('a tree: joint probabilities, a branch left out, outcomes added up', () => {
  const t = readTree([
    { label: 'Rain', p: 0.2, children: [{ label: 'Late', p: 0.5 }, { label: 'On time' }] },
    { label: 'Dry', children: [{ label: 'Late', p: '10%' }, { label: 'On time', p: 0.9 }] },
  ]);
  near(t.branches[1].p, 0.8);
  assert.equal(t.off, null);
  assert.deepEqual(t.leaves.map((l) => Math.round((l.joint as number) * 1000) / 1000), [0.1, 0.1, 0.08, 0.72]);
  const late = outcomes(t).find((o) => o.label === 'Late')!;
  near(late.p, 0.18);
  near(late.from.find((f) => f.label === 'Rain')!.given, 0.1 / 0.18);
  assert.equal(readTree([{ label: 'a', p: 0.5 }, { label: 'b', p: 0.3 }]).off, 0.8);
  assert.equal(readTree([{ label: 'a', p: 0.333 }, { label: 'b', p: 0.333 }, { label: 'c', p: 0.333 }]).off, null);
  assert.deepEqual(outcomes(readTree([{ label: 'a', p: 0.5 }, { label: 'b', p: 0.5 }])), []);
  assert.equal(readTree([{ label: 'a' }, { label: 'b', p: 0.3 }], false).branches[0].p, null, 'not filled in while it streams');
});

test('days and time zones', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(dayNumber('2026-02-30'), null);
  assert.ok(knownZone('Europe/Athens'));
  assert.ok(!knownZone('Europe/Atlantis'));
  assert.equal(new Date(midnight('2026-12-02', 'Europe/Athens')).toISOString(), '2026-12-01T22:00:00.000Z');
  // The day the clocks go forward is 23 hours long.
  assert.equal(midnight('2026-03-30', 'Europe/Athens') - midnight('2026-03-29', 'Europe/Athens'), 23 * 3_600_000);
  assert.equal(dateIn(Date.UTC(2026, 11, 2, 23, 30), 'Europe/Athens'), '2026-12-03');
});

/** A time on the place's clock to the nearest minute. */
const hm = (ms: number | null, zone: string) => (ms === null ? '—' : new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ms + 30_000));
/** Within a minute of a published time. */
const at = (ms: number | null, zone: string, want: string) => {
  const mins = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  assert.ok(Math.abs(mins(hm(ms, zone)) - mins(want)) <= 1, `${hm(ms, zone)} is not ${want}`);
};

test('Athens, 2 December 2026: as the Naval Observatory and sunrise-sunset.org give it', () => {
  const z = 'Europe/Athens';
  const d = sunDay('2026-12-02', 37.9838, 23.7275, z);
  // aa.usno.navy.mil/api/rstt/oneday
  at(d.civil.up, z, '06:54');
  at(d.rise.up, z, '07:23');
  at(d.noon, z, '12:14');
  at(d.rise.down, z, '17:06');
  at(d.civil.down, z, '17:35');
  // api.sunrise-sunset.org: 04:21:30 and 03:49:45 UTC, 16:07:25 and 16:39:10 UTC
  at(d.nautical.up, z, '06:21');
  at(d.astro.up, z, '05:50');
  at(d.nautical.down, z, '18:07');
  at(d.astro.down, z, '18:39');
  near(d.length / 1000, 34_970, 60);
  near(d.noonAltitude, 30, 0.2);
  // cos A = (sin δ − sin φ sin h) / (cos φ cos h) with δ ≈ −22.0°
  near(d.riseAzimuth, 117.6, 0.3);
  near(d.setAzimuth, 242.4, 0.3);
  assert.deepEqual(d.spans.map((s) => s.light), ['night', 'astro', 'nautical', 'blue', 'golden', 'day', 'golden', 'blue', 'nautical', 'astro', 'night']);
  assert.ok(d.blue.up! > d.civil.up! && d.golden.up! > d.rise.up!);
});

test('Sydney, 20 March 2026: south of the equator, in summer time', () => {
  const z = 'Australia/Sydney';
  const d = sunDay('2026-03-20', -33.8688, 151.2093, z);
  // aa.usno.navy.mil (UTC+11) and api.sunrise-sunset.org
  at(d.civil.up, z, '06:33');
  at(d.rise.up, z, '06:58');
  at(d.noon, z, '13:03');
  at(d.rise.down, z, '19:07');
  at(d.civil.down, z, '19:32');
  at(d.astro.up, z, '05:35');
  at(d.astro.down, z, '20:31');
  near(d.length / 1000, 43_759, 90);
  near(d.riseAzimuth, 90.9, 0.4);
});

test('Reykjavik at midsummer: a sunset after midnight and no darkness', () => {
  const z = 'Atlantic/Reykjavik';
  const d = sunDay('2026-06-21', 64.1466, -21.9426, z);
  // aa.usno.navy.mil: rise 02:55, upper transit 13:30, set 00:04, civil twilight all night.
  at(d.rise.up, z, '02:55');
  at(d.noon, z, '13:30');
  at(d.rise.down, z, '00:04');
  assert.equal(dateIn(d.rise.down!, z), '2026-06-22');
  assert.equal(d.civil.stays, 'above');
  assert.equal(d.civil.up, null);
  near(d.length / 3_600_000, 21.15, 0.03);
});

test('polar day and night, and a zone a day away from its longitude', () => {
  const north = sunDay('2026-06-21', 78.22, 15.65, 'Arctic/Longyearbyen');
  assert.equal(north.rise.stays, 'above');
  near(north.length / 3_600_000, 24, 0.01);
  const night = sunDay('2026-12-21', 78.22, 15.65, 'Arctic/Longyearbyen');
  assert.equal(night.rise.stays, 'below');
  assert.equal(night.length, 0);
  assert.equal(night.riseAzimuth, null);
  const far = sunDay('2026-12-02', 1.87, -157.4, 'Pacific/Kiritimati');
  assert.equal(dateIn(far.noon, 'Pacific/Kiritimati'), '2026-12-02');
  assert.ok(far.rise.up! < far.noon && far.noon < far.rise.down!);
  near(sunPosition(far.noon, 1.87, -157.4).azimuth % 360, 180, 1);
});

console.log(`${passed} of ${total} passed`);
