// Script test for the maths of the pace calculator (pace-math.ts): any two of distance, time and pace give the third, in
// kilometres, miles, speed and per 100 m; splits; Riegel's predictions.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/pace-math-test.ts && node dist/dev/pace-math-test.js
import assert from 'node:assert/strict';
import { KM_PER_MILE, convertDistance, convertPace, formatDuration, parseDistance, parseDuration, predictions, riegel, setupOf, solve, splitsOf } from './pace-math';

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
const near = (a: number | null, b: number, eps = 1e-6) => assert.ok(a !== null && Math.abs(a - b) <= eps, `${a} is not ${b}`);

test('durations written many ways', () => {
  assert.equal(parseDuration('1:45:30'), 6330);
  assert.equal(parseDuration('25:30'), 1530);
  assert.equal(parseDuration('25 min'), 1500);
  assert.equal(parseDuration('1 h 5 min'), 3900);
  assert.equal(parseDuration('1h05m'), 3900);
  assert.equal(parseDuration('90s'), 90);
  assert.equal(parseDuration(25), 1500, 'a number is minutes');
  assert.equal(parseDuration('4:75'), null);
  assert.equal(parseDuration('fast'), null);
  assert.equal(parseDuration(''), null);
  assert.equal(formatDuration(6330), '1:45:30');
  assert.equal(formatDuration(1530), '25:30');
  assert.equal(formatDuration(59.6), '1:00');
});

test('distances in words and units', () => {
  assert.deepEqual(parseDistance('10'), { value: 10, unit: null });
  assert.deepEqual(parseDistance('5k'), { value: 5, unit: 'km' });
  assert.deepEqual(parseDistance('6.2 mi'), { value: 6.2, unit: 'mi' });
  assert.deepEqual(parseDistance('half marathon'), { value: 21.0975, unit: 'km' });
  assert.deepEqual(parseDistance('Marathon'), { value: 42.195, unit: 'km' });
  assert.deepEqual(parseDistance('400 m'), { value: 400, unit: 'm' });
  assert.equal(parseDistance('far'), null);
  assert.equal(parseDistance(0), null);
  near(convertDistance(10, 'km', 'mi'), 10 / KM_PER_MILE);
  near(convertDistance(100, 'yd', 'm'), 91.44);
});

test('running: any two give the third', () => {
  const s = setupOf('run', 'metric');
  near(solve(s, { distance: 10, time: 3000, pace: null }).pace, 300);
  near(solve(s, { distance: 10, time: null, pace: 300 }).time, 3000);
  near(solve(s, { distance: null, time: 3000, pace: 300 }).distance, 10);
  const none = solve(s, { distance: 10, time: null, pace: null });
  assert.equal(none.time, null);
  assert.equal(solve(s, { distance: 0, time: 3000, pace: null }).pace, null, 'no pace over no distance');
  const mi = setupOf('run', 'imperial');
  near(solve(mi, { distance: 6.2, time: 3000, pace: null }).pace, 3000 / 6.2);
});

test('cycling: speed', () => {
  const s = setupOf('bike', 'metric');
  near(solve(s, { distance: 40, time: 3600, pace: null }).pace, 40);
  near(solve(s, { distance: 90, time: null, pace: 30 }).time, 10800);
  near(solve(s, { distance: null, time: 5400, pace: 24 }).distance, 36);
});

test('swimming: pace per 100', () => {
  const s = setupOf('swim', 'metric');
  near(solve(s, { distance: 1500, time: 1500, pace: null }).pace, 100);
  near(solve(s, { distance: 400, time: null, pace: 105 }).time, 420);
});

test('pace between systems', () => {
  const km = setupOf('run', 'metric');
  const mi = setupOf('run', 'imperial');
  near(convertPace(300, km, mi), 300 * KM_PER_MILE, 1e-6);
  near(convertPace(300 * KM_PER_MILE, mi, km), 300);
  near(convertPace(30, setupOf('bike', 'metric'), setupOf('bike', 'imperial')), 30 / KM_PER_MILE);
  near(convertPace(100, setupOf('swim', 'metric'), setupOf('swim', 'imperial')), 100 * 0.9144);
});

test('splits at an even pace', () => {
  const s = setupOf('run', 'metric');
  const r = splitsOf(s, 5, 1500);
  assert.equal(r.length, 5);
  assert.deepEqual(r.map((x) => x.at), [1, 2, 3, 4, 5]);
  near(r[0].seconds, 300);
  near(r[4].total, 1500);
  const part = splitsOf(s, 2.5, 750);
  assert.equal(part.length, 3);
  assert.ok(part[2].partial);
  near(part[2].seconds, 150);
  assert.deepEqual(splitsOf(s, 0, 100), []);
  assert.equal(splitsOf(s, 100, 30000, 10).length, 10, 'capped');
});

test('Riegel: 10 km in 50:00 predicts about 1:50:19 for a half marathon', () => {
  near(riegel(3000, 10, 21.0975), 3000 * Math.pow(2.10975, 1.06));
  assert.equal(formatDuration(riegel(3000, 10, 21.0975)), '1:50:19');
  const s = setupOf('run', 'metric');
  const p = predictions('run', s, 10, 3000);
  assert.ok(!p.some((x) => x.race.name === '10 km'), 'its own distance is left out');
  assert.ok(p.some((x) => x.race.name === 'Marathon'));
  assert.ok(p.find((x) => x.race.name === '5 km')!.seconds < 1500, 'a shorter race is quicker per distance');
  const mi = setupOf('run', 'imperial');
  assert.ok(!predictions('run', mi, 6.2137, 3000).some((x) => x.race.name === '10 km'), 'miles are converted');
  assert.deepEqual(predictions('run', s, 10, 0), []);
});

console.log(`${passed}/${total} passed`);
process.exit(passed === total ? 0 : 1);
