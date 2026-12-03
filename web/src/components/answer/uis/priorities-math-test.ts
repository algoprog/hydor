// Script test for the priorities UI's scores, quadrants and verdicts (priorities-math.ts).
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/priorities-math-test.ts && node dist/dev/priorities-math-test.js
import assert from 'node:assert/strict';
import { byScore, methodOf, parseVerdict, quadOf, scaleOf, scoreOf, stepped, verdictOfQuad, type Inputs } from './priorities-math';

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
const x = (o: Partial<Inputs>): Inputs => ({ impact: null, effort: null, reach: null, confidence: null, ease: null, ...o });

test('the method from its name', () => {
  assert.equal(methodOf('RICE'), 'rice');
  assert.equal(methodOf('ICE score'), 'ice');
  assert.equal(methodOf('impact / effort'), 'impact-effort');
  assert.equal(methodOf(undefined), 'impact-effort');
  assert.equal(methodOf('price'), 'impact-effort', 'a word that holds "ice" is not ICE');
});

test('impact against effort: the ratio; no effort or none given is no score', () => {
  assert.equal(scoreOf('impact-effort', x({ impact: 8, effort: 2 })), 4);
  assert.equal(scoreOf('impact-effort', x({ impact: 3, effort: 6 })), 0.5);
  assert.equal(scoreOf('impact-effort', x({ impact: 3, effort: 0 })), null);
  assert.equal(scoreOf('impact-effort', x({ impact: 3 })), null);
});

test('ICE: impact × confidence × ease over the scale; confidence as a percentage or a fraction', () => {
  assert.equal(scoreOf('ice', x({ impact: 8, confidence: 0.5, ease: 5 })), 2);
  assert.equal(scoreOf('ice', x({ impact: 8, confidence: 50, ease: 5 })), 2);
  assert.equal(scoreOf('ice', x({ impact: 10, confidence: 1, ease: 10 })), 10);
  assert.equal(scoreOf('ice', x({ impact: 8, ease: 5 })), null);
});

test('RICE: reach × impact × confidence ÷ effort', () => {
  assert.equal(scoreOf('rice', x({ reach: 2000, impact: 2, confidence: 80, effort: 4 })), 800);
  assert.equal(scoreOf('rice', x({ reach: 500, impact: 3, confidence: 0.5, effort: 1 })), 750);
  assert.equal(scoreOf('rice', x({ reach: 500, impact: 3, confidence: 0.5, effort: 0 })), null);
});

test('the scale: given, or from the largest number', () => {
  assert.equal(scaleOf(undefined, [3, 5, null]), 5);
  assert.equal(scaleOf(undefined, [3, 9, 7]), 10);
  assert.equal(scaleOf(undefined, [30, 90]), 100);
  assert.equal(scaleOf('7', [1]), 7);
  assert.equal(scaleOf(undefined, []), 5);
});

test('the four quadrants on a scale of 10: the middle is 5.5, high is above it', () => {
  assert.equal(quadOf(8, 2, 10), 'quick-win');
  assert.equal(quadOf(8, 8, 10), 'big-bet');
  assert.equal(quadOf(2, 2, 10), 'fill-in');
  assert.equal(quadOf(2, 8, 10), 'time-sink');
  assert.equal(quadOf(5, 5, 10), 'fill-in');
  assert.equal(quadOf(6, 6, 10), 'big-bet');
  assert.equal(quadOf(80, 20, 100), 'quick-win');
  assert.equal(quadOf(null, 3, 10), null);
  assert.equal(verdictOfQuad('quick-win'), 'now');
  assert.equal(verdictOfQuad('time-sink'), 'drop');
  assert.equal(verdictOfQuad(null), null);
});

test('a verdict from the agent’s words', () => {
  assert.equal(parseVerdict('Do now'), 'now');
  assert.equal(parseVerdict('do first'), 'now');
  assert.equal(parseVerdict('Next'), 'next');
  assert.equal(parseVerdict('later'), 'later');
  assert.equal(parseVerdict('Backlog'), 'later');
  assert.equal(parseVerdict('drop'), 'drop');
  assert.equal(parseVerdict('won’t do'), 'drop');
  assert.equal(parseVerdict('not now'), 'later');
  assert.equal(parseVerdict(''), null);
  assert.equal(parseVerdict('hmm'), null);
});

test('sorted by score, the agent’s order among equals, no score last', () => {
  assert.deepEqual(byScore([1, 4, null, 4, 2]), [1, 3, 4, 0, 2]);
  assert.deepEqual(byScore([]), []);
});

test('steppers: one step on the scale, a tenth or ten percent for a confidence, kept in range', () => {
  assert.equal(stepped('impact', 5, 1, 10), 6);
  assert.equal(stepped('impact', 10, 1, 10), 10);
  assert.equal(stepped('impact', 0, -1, 10), 0);
  assert.equal(stepped('effort', 1, -1, 10), 1, 'an effort never reaches zero');
  assert.equal(stepped('impact', 50, 1, 100), 55);
  assert.equal(stepped('confidence', 0.8, 1, 10), 0.9);
  assert.equal(stepped('confidence', 0.9, 1, 10), 1);
  assert.equal(stepped('confidence', 1, 1, 10), 1);
  assert.equal(stepped('confidence', 80, 1, 10), 90);
  assert.equal(stepped('confidence', 100, 1, 10), 100);
  assert.equal(stepped('reach', 2000, 1, 10), 2100);
  assert.equal(stepped('reach', 40, -1, 10), 39);
});

console.log(`${passed}/${total} passed`);
if (passed !== total) process.exit(1);
