// Script test for what the team maker works out (teams-math.ts), with a seeded random number. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/teams-math-test.ts && node dist/dev/teams-math-test.js
import assert from 'node:assert/strict';
import { makeTeams, signature, snakeTurn, spreadOf, teamCount, type Member, type Rules } from './teams-math';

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
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const people = (skills: (number | null)[]): Member[] => skills.map((skill, i) => ({ name: `P${i}`, skill }));
const rules = (teams: number, o: Partial<Rules> = {}): Rules => ({ teams, balance: true, together: [], apart: [], ...o });
const teamOf = (teams: number[][], i: number) => teams.findIndex((t) => t.includes(i));

test('how many teams', () => {
  assert.equal(teamCount(10, 3, null), 3);
  assert.equal(teamCount(22, null, 5), 5);
  assert.equal(teamCount(20, null, 5), 4);
  assert.equal(teamCount(10, null, null), 2);
  assert.equal(teamCount(2, 6, null), 2);
  assert.equal(teamCount(0, 3, null), 1);
});

test('a snake draft goes there and back', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map((t) => snakeTurn(t, 3)), [0, 1, 2, 2, 1, 0, 0]);
});

test('everyone placed once, sizes within one', () => {
  for (let seed = 1; seed < 20; seed++) {
    const s = makeTeams(people(Array.from({ length: 23 }, () => null)), rules(4), seeded(seed));
    assert.deepEqual(s.teams.flat().sort((a, b) => a - b), Array.from({ length: 23 }, (_, i) => i));
    assert.deepEqual(s.teams.map((t) => t.length).sort(), [5, 6, 6, 6]);
  }
});

test('balanced by skill, and different from the split before', () => {
  const p = people([10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 9, 2]);
  const skill = p.map((x) => x.skill!);
  const rng = seeded(7);
  let before = '';
  const seen = new Set<string>();
  for (let i = 0; i < 8; i++) {
    const s = makeTeams(p, rules(2), rng, before);
    assert.ok(spreadOf(s.teams, skill) <= 0.5, `even: ${s.teams.map((t) => t.reduce((a, j) => a + skill[j], 0))}`);
    assert.notEqual(signature(s.teams), before, 'a new shuffle');
    before = signature(s.teams);
    seen.add(before);
  }
  assert.ok(seen.size >= 3);
});

test('together and apart', () => {
  const p = people([9, 9, 5, 5, 3, 3, 2, 2, 1, 1]);
  for (let seed = 1; seed < 30; seed++) {
    const s = makeTeams(p, rules(2, { together: [['P0', 'p1']], apart: [['P2', 'P3'], ['P4', 'P5']] }), seeded(seed));
    assert.equal(teamOf(s.teams, 0), teamOf(s.teams, 1));
    assert.notEqual(teamOf(s.teams, 2), teamOf(s.teams, 3));
    assert.notEqual(teamOf(s.teams, 4), teamOf(s.teams, 5));
    assert.deepEqual(s.broken, []);
    assert.deepEqual(s.teams.map((t) => t.length), [5, 5]);
  }
});

test('rules that cannot be kept are said', () => {
  const p = people([null, null, null]);
  const s = makeTeams(p, rules(2, { apart: [['P0', 'P1', 'P2']], balance: false }), seeded(3));
  assert.equal(s.broken.length, 1);
  const both = makeTeams(p, rules(2, { together: [['P0', 'P1']], apart: [['P0', 'P1']] }), seeded(3));
  assert.equal(both.broken.length, 1, 'together wins');
  assert.deepEqual(makeTeams([], rules(3), seeded(1)).teams, [[]]);
});

console.log(`${passed}/${total} passed`);
