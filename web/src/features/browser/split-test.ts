// Script tests for split view's rules (split.ts): the room it needs, the ratio and its clamp, which side follows focus, and what
// closes it. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/browser/split-test.ts && node dist/dev/split-test.js
import assert from 'node:assert/strict';
import { clampRatio, columnPlace, DIVIDER, dragRatio, keyRatio, MIN_PANE, openAgentSplit, openSplit, paneWidths, sideOf, SPLIT_MIN, splitAfterActive, splitAfterTabs, splitRoom, splitTabs } from './split';

let passed = 0;
const tests: [string, () => void][] = [];
const test = (name: string, fn: () => void) => tests.push([name, fn]);

test('room: two panes of at least 360 px and the divider, in a window of at least 900', () => {
  assert.equal(splitRoom(2 * MIN_PANE + DIVIDER, 1200).ok, true);
  assert.match(splitRoom(2 * MIN_PANE + DIVIDER - 1, 1200).why!, /more room/);
  assert.match(splitRoom(1000, 899).why!, /wider window/);
  assert.equal(splitRoom(1000, 900).ok, true);
  assert.equal(splitRoom(0, 0).ok, true, 'not measured yet: no objection');
});

test('the ratio is clamped so that both panes stay at least 360 px, and is half where there is no room for that', () => {
  assert.equal(clampRatio(0.5, 1200), 0.5);
  const room = 1200 - DIVIDER;
  assert.ok(Math.abs(clampRatio(0.05, 1200) - MIN_PANE / room) < 1e-9);
  assert.ok(Math.abs(clampRatio(0.99, 1200) - (1 - MIN_PANE / room)) < 1e-9);
  const [l, r] = paneWidths(1200, 0.01);
  assert.deepEqual([l, r, l + r + DIVIDER], [MIN_PANE, room - MIN_PANE, 1200]);
  assert.equal(clampRatio(0.9, 700), 0.5, 'no room: half and half');
  assert.equal(clampRatio(NaN, 1200), 0.5);
});

test('the column beside goes beside the pages when both pages and it fit, else over them as a sheet', () => {
  assert.equal(columnPlace(SPLIT_MIN + 340, 340), 'beside');
  assert.equal(columnPlace(SPLIT_MIN + 339, 340), 'sheet');
  // A 1280 px window with the rail and a 280 px tab column leaves 944: split view, with the column over it.
  assert.equal(splitRoom(1280 - 56 - 280, 1280).ok, true);
  assert.equal(columnPlace(1280 - 56 - 280, 340), 'sheet');
  assert.equal(columnPlace(0, 340), 'beside', 'not measured yet');
});

test('a resize keeps 50/50 within one pixel', () => {
  for (const w of [726, 727, 900, 1001, 1280, 1441, 2559]) {
    const [l, r] = paneWidths(w, 0.5);
    assert.ok(Math.abs(l - r) <= 1, `${w}: ${l} ${r}`);
    assert.equal(l + r + DIVIDER, w);
  }
});

test('dragging the divider moves the ratio by the distance; it stops where a pane would be under 360 px; arrows move it a little', () => {
  const room = 1200 - DIVIDER;
  assert.ok(Math.abs(dragRatio(0.5, 120, 1200) - (0.5 + 120 / room)) < 1e-9);
  assert.equal(dragRatio(0.5, -10_000, 1200), clampRatio(0, 1200));
  assert.equal(dragRatio(0.5, 10_000, 1200), clampRatio(1, 1200));
  assert.ok(Math.abs(keyRatio(0.5, 1, 1200) - 0.52) < 1e-9);
  assert.ok(Math.abs(keyRatio(0.5, -1, 1200) - 0.48) < 1e-9);
  assert.equal(keyRatio(clampRatio(0, 1200), -1, 1200), clampRatio(0, 1200), 'at the end it stays');
});

test('a split is your tab on the left and another on the right, or an agent’s browser on the right; never a tab with itself', () => {
  assert.deepEqual(openSplit('a', 'b'), { left: 'a', right: { tab: 'b' }, ratio: 0.5, side: 'left' });
  assert.equal(openSplit('a', 'a'), null);
  assert.equal(openSplit('', 'a'), null);
  assert.deepEqual(openAgentSplit('a', 'claude:x'), { left: 'a', right: { agent: 'claude:x' }, ratio: 0.5, side: 'left' });
  assert.deepEqual(splitTabs(openSplit('a', 'b')), ['a', 'b']);
  assert.deepEqual(splitTabs(openAgentSplit('a', 'k')), ['a'], 'the agent’s browser is not one of your tabs');
  assert.deepEqual(splitTabs(null), []);
});

test('the side you used last is the one the address bar follows; a tab outside the pair leaves split view', () => {
  const s = openSplit('a', 'b')!;
  assert.equal(sideOf(s, 'a'), 'left');
  assert.equal(sideOf(s, 'b'), 'right');
  assert.equal(sideOf(s, 'c'), null);
  assert.equal(sideOf(openAgentSplit('a', 'k'), 'k'), null);
  const right = splitAfterActive(s, 'b')!;
  assert.equal(right.side, 'right');
  assert.equal(splitAfterActive(right, 'a')!.side, 'left');
  assert.equal(splitAfterActive(s, 'a'), s, 'no change: the same object');
  assert.equal(splitAfterActive(s, 'c'), null, 'went to another tab: split view is left');
  assert.equal(splitAfterActive(s, undefined), s);
  assert.equal(splitAfterActive(null, 'a'), null);
  assert.equal(splitAfterActive(openAgentSplit('a', 'k'), 'a')!.side, 'left');
});

test('closing either tab closes split view (and the agent’s browser closing does not need a tab)', () => {
  const s = openSplit('a', 'b')!;
  assert.equal(splitAfterTabs(s, new Set(['a', 'b', 'c'])), s);
  assert.equal(splitAfterTabs(s, new Set(['a', 'c'])), null);
  assert.equal(splitAfterTabs(s, new Set(['b', 'c'])), null);
  const agent = openAgentSplit('a', 'k')!;
  assert.equal(splitAfterTabs(agent, new Set(['a'])), agent);
  assert.equal(splitAfterTabs(agent, new Set(['z'])), null);
  assert.equal(splitAfterTabs(null, new Set()), null);
});

for (const [name, fn] of tests) {
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n${(e as Error).stack}`);
    process.exitCode = 1;
  }
}
console.log(`${passed}/${tests.length} passed`);
