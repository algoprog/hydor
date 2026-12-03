// Script test for what the score keeper works out (scoreboard-math.ts). Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/scoreboard-math-test.ts && node dist/dev/scoreboard-math-test.js
import assert from 'node:assert/strict';
import { addPoints, addRound, fitGame, outcome, setScore, standings, startGame, started, step, totalsOf, undo, type History } from './scoreboard-math';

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

test('a game from the scores given', () => {
  assert.deepEqual(startGame([[1, 2], [3]], 3).rounds, [[1, 3], [2, null], [null, null]]);
  assert.deepEqual(startGame([[], []], 0).rounds, [[null, null]]);
  assert.equal(started(startGame([[], []], 4)), false);
  assert.deepEqual(fitGame({ rounds: [[1]] }, 2).rounds, [[1, null]]);
});

test('points, rounds and totals', () => {
  let g = startGame([[], []], 1);
  g = addPoints(g, 0, 0, 5);
  g = addPoints(g, 0, 0, -1);
  g = setScore(addRound(g, 2), 1, 1, 0.1);
  g = addPoints(g, 1, 1, 0.2);
  assert.deepEqual(totalsOf(g, 2), [4, 0.3]);
});

test('places and gaps, highest or lowest first', () => {
  assert.deepEqual(standings([10, 15, 10], false), [{ rank: 2, gap: 5 }, { rank: 1, gap: 0 }, { rank: 2, gap: 5 }]);
  assert.deepEqual(standings([72, 69], true), [{ rank: 2, gap: 3 }, { rank: 1, gap: 0 }]);
});

test('who has won', () => {
  const g = startGame([[11, 10], [5, 3]], 2);
  assert.deepEqual(outcome(g, 2, { target: 21, lowest: false, length: null }), { over: true, winners: [0] });
  assert.equal(outcome(g, 2, { target: 22, lowest: false, length: null }).over, false);
  // Hearts: reaching 100 ends it once the round is complete, and the lowest wins.
  const h = startGame([[90, 15], [20, 30], [40]], 2);
  assert.equal(outcome(h, 3, { target: 100, lowest: true, length: null }).over, false, 'a round not finished');
  assert.deepEqual(outcome(setScore(h, 1, 2, 4), 3, { target: 100, lowest: true, length: null }), { over: true, winners: [2] });
  assert.deepEqual(outcome(startGame([[4, 4], [3, 5]], 2), 2, { target: null, lowest: false, length: 2 }), { over: true, winners: [0, 1] });
  assert.equal(outcome(startGame([[4], [3]], 2), 2, { target: null, lowest: false, length: 2 }).over, false);
  assert.equal(outcome(startGame([[], []], 1), 2, { target: null, lowest: true, length: 1 }).over, false);
});

test('undo, with typing into one cell as one step', () => {
  let h: History = { now: startGame([[]], 1), past: [], last: '' };
  h = step(h, setScore(h.now, 0, 0, 1), 'c0');
  h = step(h, setScore(h.now, 0, 0, 12), 'c0');
  assert.equal(h.past.length, 1);
  h = step(h, addPoints(h.now, 0, 0, 1));
  h = step(h, addPoints(h.now, 0, 0, 1));
  assert.equal(h.past.length, 3);
  assert.equal(h.now.rounds[0][0], 14);
  h = undo(undo(h));
  assert.equal(h.now.rounds[0][0], 12);
  h = undo(h);
  assert.equal(h.now.rounds[0][0], null);
  assert.equal(undo(h), h);
  assert.equal(step(h, h.now), h, 'nothing changed');
});

console.log(`${passed}/${total} passed`);
