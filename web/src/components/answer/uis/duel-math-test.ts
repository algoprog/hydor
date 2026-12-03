// Script test for "This or that"'s questions (duel-math.ts): that any preferences give the right ranking in few picks.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/duel-math-test.ts && node dist/dev/duel-math-test.js
import assert from 'node:assert/strict';
import { flipped, maxPicks, rankingText, replay } from './duel-math';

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

/** Answers the questions as someone with a hidden order would (rank[i]: lower is better); how many it took, and the ranking. */
function play(rank: number[]) {
  const answers: boolean[] = [];
  for (let guard = 0; guard < 1000; guard++) {
    const d = replay(rank.length, answers);
    assert.ok(d.asked === answers.length);
    if (!d.next) return { answers, ranked: d.ranked };
    assert.ok(d.left >= 1, 'a question is pending, so at least one is left');
    answers.push(rank[d.next.item] < rank[d.next.against]);
  }
  throw new Error('never ended');
}

test('the most picks: 1, 3 and 5 for 2, 3 and 4; 49 for 16', () => {
  assert.deepEqual([0, 1, 2, 3, 4].map(maxPicks), [0, 0, 1, 3, 5]);
  assert.equal(maxPicks(16), 49);
  assert.equal(maxPicks(3), 3);
});

test('one or no option has nothing to ask', () => {
  assert.deepEqual(replay(0, []), { ranked: [], next: null, asked: 0, left: 0 });
  assert.deepEqual(replay(1, []), { ranked: [0], next: null, asked: 0, left: 0 });
});

test('every order of 5 options comes out right, in no more than the most picks', () => {
  const perms: number[][] = [];
  const go = (a: number[], rest: number[]) => (rest.length ? rest.forEach((x, i) => go([...a, x], rest.filter((_, j) => j !== i))) : perms.push(a));
  go([], [0, 1, 2, 3, 4]);
  for (const rank of perms) {
    const { answers, ranked } = play(rank);
    const want = [...rank.keys()].sort((a, b) => rank[a] - rank[b]);
    assert.deepEqual(ranked, want, `order ${rank}`);
    assert.ok(answers.length <= maxPicks(5));
  }
});

test('16 options in random orders: ranked right, within 49 picks', () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let r = 0; r < 40; r++) {
    const rank = [...Array(16).keys()].sort(() => rnd() - 0.5);
    const { answers, ranked } = play(rank);
    assert.deepEqual(ranked, [...rank.keys()].sort((a, b) => rank[a] - rank[b]));
    assert.ok(answers.length <= 49, `${answers.length}`);
  }
});

test('"left" counts down to the end and never under-counts', () => {
  const rank = [3, 1, 4, 0, 2, 5, 7, 6];
  const answers: boolean[] = [];
  for (;;) {
    const d = replay(8, answers);
    if (!d.next) break;
    const final = play(rank).answers.length;
    assert.ok(final - answers.length <= d.left, 'left is a ceiling on what remains');
    answers.push(rank[d.next.item] < rank[d.next.against]);
  }
});

test('undo: the answers without the last one ask that question again', () => {
  const a = replay(6, [true, false, true]);
  const b = replay(6, [true, false]);
  assert.ok(b.next && b.asked === 2);
  const c = replay(6, [true, false, ...(b.next ? [true] : [])]);
  assert.deepEqual(c, a);
});

test('the pair is shown both ways round over the questions; the ranking as words', () => {
  const seen = new Set<boolean>();
  for (let i = 1; i < 6; i++) for (let j = 0; j < i; j++) seen.add(flipped(i, j));
  assert.equal(seen.size, 2);
  assert.equal(rankingText([2, 0, 1], ['a', 'b', 'c']), '1. c\n2. a\n3. b');
});

console.log(`${passed}/${total} passed`);
if (passed !== total) process.exit(1);
