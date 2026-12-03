// Script test for what the storyboard works out (storyboard-math.ts): shot lengths, running times, a target, shot types.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/storyboard-math-test.ts && node dist/dev/storyboard-math-test.js
import assert from 'node:assert/strict';
import { againstTarget, clock, runningTimes, seconds, shotKind } from './storyboard-math';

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

test('a length, however it is written', () => {
  assert.equal(seconds(4), 4);
  assert.equal(seconds('4'), 4);
  assert.equal(seconds('4s'), 4);
  assert.equal(seconds('4.5 sec'), 4.5);
  assert.equal(seconds('2,5 s'), 2.5);
  assert.equal(seconds('0:04'), 4);
  assert.equal(seconds('1:30'), 90);
  assert.equal(seconds('1:02:03'), 3723);
  assert.equal(seconds('1m 30s'), 90);
  assert.equal(seconds('2 min'), 120);
  assert.equal(seconds('90 seconds'), 90);
  assert.equal(seconds('~3s'), 3);
  assert.equal(seconds('3–5 s'), 4);
  assert.equal(seconds('1-2 min'), 90);
  assert.equal(seconds(''), null);
  assert.equal(seconds('soon'), null);
  assert.equal(seconds(-2), null);
});

test('a clock', () => {
  assert.equal(clock(0), '0:00');
  assert.equal(clock(4), '0:04');
  assert.equal(clock(4.5), '0:04.5');
  assert.equal(clock(59.96), '1:00');
  assert.equal(clock(90), '1:30');
  assert.equal(clock(3723), '1:02:03');
});

test('running times add up, a shot without a length taking none', () => {
  const r = runningTimes([3, 4.5, null, 2.5]);
  assert.deepEqual(r.shots.map((s) => [s.start, s.end]), [[0, 3], [3, 7.5], [7.5, 7.5], [7.5, 10]]);
  assert.equal(r.total, 10);
  assert.equal(r.untimed, 1);
  assert.equal(runningTimes([0.1, 0.2]).total, 0.3, 'no float dust');
});

test('the total against a target', () => {
  assert.deepEqual(againstTarget(60, 60), { state: 'on', by: 0 });
  assert.deepEqual(againstTarget(61, 60), { state: 'on', by: 1 });
  assert.deepEqual(againstTarget(66, 60), { state: 'over', by: 6 });
  assert.deepEqual(againstTarget(52.5, 60), { state: 'under', by: 7.5 });
  assert.deepEqual(againstTarget(604, 600), { state: 'on', by: 4 }, 'within 3% of a long one');
});

test('shot types', () => {
  const cases: [string, string][] = [
    ['Wide', 'wide'], ['Extreme wide shot', 'wide'], ['establishing', 'wide'], ['medium', 'medium'], ['Medium close-up', 'medium'],
    ['close-up', 'close'], ['CU', 'close'], ['extreme close-up', 'extreme'], ['Over-the-shoulder', 'shoulder'], ['OTS', 'shoulder'],
    ['screen recording', 'screen'], ['App demo', 'screen'], ['POV', 'pov'], ['drone', 'aerial'], ['top-down', 'aerial'],
    ['title card', 'title'], ['end card', 'title'], ['two-shot', 'two'], ['product insert', 'insert'], ['B-roll', 'insert'],
    ['motion graphics', 'animation'], ['full shot', 'full'], ['', 'other'], ['whip pan', 'other'],
  ];
  for (const [given, kind] of cases) assert.equal(shotKind(given), kind, given);
});

console.log(`${passed}/${total} passed`);
