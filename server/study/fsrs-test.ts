// FSRS-6 (fsrs.ts) held to ts-fsrs 5.x: 31 review sequences made with the library itself (fsrs-fixture.json, made by
// scripts/study-fsrs/make-fixture.mjs): new cards, lapses, early and late reviews, same-day reviews and reviews across
// midnight. The same states and counts, the same due times to the second, stability and difficulty within 1e-6.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/study/fsrs-test.ts
//   DATA_DIR=/tmp/hydor-test-fsrs node dist/dev/fsrs-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { forgettingCurve, GRADES, LEARNING, NEW, newSchedule, RELEARNING, retrievability, review, REVIEW, type Grade } from './fsrs.ts';

interface Step {
  at: number;
  grade: Grade;
  due: number;
  state: number;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  reps: number;
  lapses: number;
  learningSteps: number;
  lastReview: number;
}
const fixture = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'server/study/fsrs-fixture.json'), 'utf8')) as { sequences: { name: string; start: number; steps: Step[] }[] };

let passed = 0;
const check = (name: string, fn: () => void) => {
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n     ${(e as Error).message}`);
    process.exitCode = 1;
  }
};

check('the fixture has about thirty sequences and reaches learning, review and relearning', () => {
  assert.ok(fixture.sequences.length >= 30);
  const states = new Set(fixture.sequences.flatMap((s) => s.steps.map((x) => x.state)));
  assert.deepEqual([...states].sort(), [LEARNING, REVIEW, RELEARNING]);
  assert.ok(fixture.sequences.some((s) => s.steps.some((x) => x.lapses > 0)));
  assert.ok(fixture.sequences.some((s) => s.steps.some((x) => x.elapsedDays === 0 && x.reps > 1)), 'same-day reviews');
});

for (const seq of fixture.sequences) {
  check(`matches ts-fsrs: ${seq.name}`, () => {
    let card = newSchedule(seq.start);
    assert.equal(card.state, NEW);
    assert.equal(card.due, seq.start, 'a new card is due now');
    seq.steps.forEach((want, i) => {
      card = review(card, want.grade, want.at);
      const at = `review ${i + 1} (grade ${want.grade})`;
      assert.equal(card.state, want.state, `${at}: state`);
      assert.equal(card.due, want.due, `${at}: due ${card.due} against ${want.due}`);
      assert.ok(Math.abs(card.stability - want.stability) <= 1e-6, `${at}: stability ${card.stability} against ${want.stability}`);
      assert.ok(Math.abs(card.difficulty - want.difficulty) <= 1e-6, `${at}: difficulty ${card.difficulty} against ${want.difficulty}`);
      assert.equal(card.elapsedDays, want.elapsedDays, `${at}: elapsed days`);
      assert.equal(card.scheduledDays, want.scheduledDays, `${at}: scheduled days`);
      assert.equal(card.reps, want.reps, `${at}: reps`);
      assert.equal(card.lapses, want.lapses, `${at}: lapses`);
      assert.equal(card.learningSteps, want.learningSteps, `${at}: learning step`);
      assert.equal(card.lastReview, want.lastReview, `${at}: last review`);
    });
  });
}

check('the forgetting curve is 90 % at one stability, and retrievability reads it from the last review', () => {
  assert.ok(Math.abs(forgettingCurve(10, 10) - 0.9) < 1e-6);
  assert.equal(retrievability(newSchedule(0), 1e9), 0);
  const c = review(review(newSchedule(0), 3, 0), 3, 11 * 60_000);
  assert.ok(retrievability(c, c.due) > 0.8 && retrievability(c, c.due) < 1);
});

check('a grade outside 1 to 4 is refused', () => {
  assert.throws(() => review(newSchedule(0), 0 as Grade, 0), RangeError);
  assert.throws(() => review(newSchedule(0), 5 as Grade, 0), RangeError);
  assert.deepEqual([...GRADES], [1, 2, 3, 4]);
});

console.log(`${passed} passed`);
if (process.exitCode) process.exit(process.exitCode);
