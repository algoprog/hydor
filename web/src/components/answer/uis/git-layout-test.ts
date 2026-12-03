// Script test for the git graph's layout (git-layout.ts): the order of commits, their lanes, the lines between them, and
// what a step of a command changed. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/git-layout-test.ts && node dist/dev/git-layout-test.js
import assert from 'node:assert/strict';
import { diffSteps, layoutCommits, resolve, topoOrder, type CommitIn } from './git-layout';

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
const c = (id: string, ...parents: string[]): CommitIn => ({ id, parents });
const lanesById = (commits: CommitIn[]) => {
  const l = layoutCommits(commits);
  return Object.fromEntries(l.order.map((ci, r) => [commits[ci].id, l.lanes[r]]));
};

test('a straight history sits in one lane with a line between neighbours', () => {
  const cs = [c('c3', 'c2'), c('c2', 'c1'), c('c1')];
  const l = layoutCommits(cs);
  assert.deepEqual(l.order, [0, 1, 2]);
  assert.deepEqual(l.lanes, [0, 0, 0]);
  assert.equal(l.laneCount, 1);
  assert.deepEqual(l.edges.map((e) => [e.from, e.to, e.lane, e.toLane]).sort(), [[0, 1, 0, 0], [1, 2, 0, 0]]);
});

test('a branch and its merge: the merge in lane 0, the branch in lane 1, joined at the fork', () => {
  const cs = [c('M', 'C', 'F'), c('F', 'B'), c('C', 'B'), c('B', 'A'), c('A')];
  assert.deepEqual(lanesById(cs), { M: 0, F: 1, C: 0, B: 0, A: 0 });
  const l = layoutCommits(cs);
  assert.equal(l.laneCount, 2);
  const merge = l.edges.find((e) => e.merge)!;
  assert.deepEqual([merge.from, merge.to, merge.lane, merge.fromLane, merge.toLane], [0, 1, 1, 0, 1]);
  // F → B runs in lane 1 and bends into lane 0 at B
  const join = l.edges.find((e) => !e.merge && e.lane === 1)!;
  assert.deepEqual([join.from, join.to, join.fromLane, join.toLane], [1, 3, 1, 0]);
});

test('two branch tips on one parent: the second tip takes a new lane and joins the parent’s', () => {
  const cs = [c('T1', 'X'), c('T2', 'X'), c('X', 'Y'), c('Y')];
  assert.deepEqual(lanesById(cs), { T1: 0, T2: 1, X: 0, Y: 0 });
});

test('a lane freed by a branch is used again by the next', () => {
  const cs = [c('T1', 'X'), c('T2', 'X'), c('X', 'Y'), c('T3', 'Y'), c('Y')];
  const l = lanesById(cs);
  assert.equal(l.T3, 1); // lane 1 was freed at X; lane 0 still waits for Y
  assert.equal(layoutCommits(cs).laneCount, 2);
});

test('commits out of order are put right: children before parents, the given order kept where it is right', () => {
  const cs = [c('A'), c('B', 'A'), c('C', 'B')];
  assert.deepEqual(topoOrder(cs), [2, 1, 0]);
  const ok = [c('C', 'B'), c('X'), c('B', 'A'), c('A')];
  assert.deepEqual(topoOrder(ok), [0, 1, 2, 3]);
});

test('a parent that is not listed is left out, a loop does not hang, and a repeated parent counts once', () => {
  const l = layoutCommits([c('B', 'A', 'A'), c('A', 'gone')]);
  assert.deepEqual(l.lanes, [0, 0]);
  assert.equal(l.edges.length, 1);
  const loop = layoutCommits([c('a', 'b'), c('b', 'a')]);
  assert.equal(loop.order.length, 2);
  assert.deepEqual(layoutCommits([]).order, []);
});

test('short hashes name their commits', () => {
  assert.equal(resolve(['a1b2c3d4e5', 'f6'], 'a1b2c3d'), 0);
  assert.equal(resolve(['a1b2c3d'], 'a1b2c3d4e5'), 0);
  assert.equal(resolve(['a1b2c3d4e5'], 'a1b'), -1);
  const l = layoutCommits([c('a1b2c3d4e5', 'f6a7b8c9'), c('f6a7b8c9d0')]);
  assert.equal(l.edges.length, 1);
});

test('what a step changed: new commits, moved labels, commits gone', () => {
  const before = [
    { id: 'c3', parents: ['c2'], labels: ['feature'] },
    { id: 'c2', parents: ['c1'], labels: [] },
    { id: 'm2', parents: ['c1'], labels: ['main'] },
    { id: 'c1', parents: [], labels: [] },
  ];
  // a rebase of feature onto main: new commits with new ids, the old ones gone, main unmoved
  const after = [
    { id: 'c3b', parents: ['c2b'], labels: ['feature'] },
    { id: 'c2b', parents: ['m2'], labels: [] },
    { id: 'm2', parents: ['c1'], labels: ['main'] },
    { id: 'c1', parents: [], labels: [] },
  ];
  const d = diffSteps(before, after);
  assert.deepEqual([...d.added].sort(), ['c2b', 'c3b']);
  assert.deepEqual([...d.moved], ['c3b\u0000feature']);
  assert.deepEqual(d.removed.sort(), ['c2', 'c3']);
  const same = diffSteps(before, before);
  assert.equal(same.added.size + same.moved.size + same.removed.length, 0);
});

console.log(`${passed}/${total} passed`);
