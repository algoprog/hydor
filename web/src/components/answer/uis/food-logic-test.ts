// Script test for the numbers behind the macros, training-plan and breathing UIs (food-logic.ts).
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/food-logic-test.ts && node dist/dev/food-logic-test.js
import assert from 'node:assert/strict';
import { breathAt, breathKind, energySplit, itemNutri, loadChange, sessionTone, sumNutri, weekOfPlan, withLevels } from './food-logic';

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

test('macros: calories as given, else worked out from the macros; totals; the split of energy', () => {
  assert.equal(itemNutri({ calories: 300, protein: 10 }).calories, 300);
  assert.equal(itemNutri({ protein: 10, carbs: 20, fat: 5 }).calories, 40 + 80 + 45);
  assert.equal(itemNutri({}).calories, 0);
  assert.equal(itemNutri({ calories: -5, protein: -3 }).protein, 0);
  const t = sumNutri([itemNutri({ calories: 100, protein: 5, carbs: 10, fat: 2, fiber: 1 }), itemNutri({ protein: 20, carbs: 0, fat: 10, fiber: 3 })]);
  assert.deepEqual(t, { calories: 100 + 80 + 90, protein: 25, carbs: 10, fat: 12, fiber: 4 });
  const s = energySplit({ calories: 0, protein: 25, carbs: 50, fat: 10, fiber: 0 })!;
  assert.ok(Math.abs(s.protein + s.carbs + s.fat - 1) < 1e-9);
  assert.ok(Math.abs(s.protein - 100 / 390) < 1e-9);
  assert.equal(energySplit({ calories: 50, protein: 0, carbs: 0, fat: 0, fiber: 0 }), null);
});

test('training: tones by intensity or kind, load change, the week a day is in', () => {
  assert.equal(sessionTone('easy', 'long', 'Long run'), 'good', 'its intensity first');
  assert.equal(sessionTone('hard', 'easy', 'Easy run'), 'bad');
  assert.equal(sessionTone(7, '', 'Run'), 'warn');
  assert.equal(sessionTone('RPE 9', '', 'Run'), 'bad');
  assert.equal(sessionTone(undefined, 'rest', 'Rest'), 'neutral');
  assert.equal(sessionTone(undefined, 'intervals', '6 × 800 m'), 'bad');
  assert.equal(sessionTone(undefined, 'strength', 'Lower body'), 'accent');
  assert.equal(sessionTone(undefined, '', 'Easy run'), 'good');
  assert.equal(sessionTone(undefined, '', 'Tempo run'), 'warn');
  assert.equal(loadChange(40, 44)!.toFixed(2), '0.10');
  assert.equal(loadChange(0, 10), null);
  assert.equal(weekOfPlan(100, 100, 6), 0);
  assert.equal(weekOfPlan(100, 106, 6), 0);
  assert.equal(weekOfPlan(100, 107, 6), 1);
  assert.equal(weekOfPlan(100, 99, 6), -1);
  assert.equal(weekOfPlan(100, 142, 6), -1, 'the plan is over');
});

test('breathing: kinds, levels round the cycle, the phase and seconds left, the end', () => {
  assert.equal(breathKind(undefined, 'Breathe in'), 'in');
  assert.equal(breathKind(undefined, 'Exhale'), 'out');
  assert.equal(breathKind(undefined, 'Hold'), 'hold');
  assert.equal(breathKind('out', 'whatever'), 'out');
  const box = withLevels([{ label: 'In', seconds: 4, kind: 'in' }, { label: 'Hold', seconds: 4, kind: 'hold' }, { label: 'Out', seconds: 4, kind: 'out' }, { label: 'Hold', seconds: 4, kind: 'hold' }]);
  assert.deepEqual(box.map((p) => [p.from, p.to]), [[0, 1], [1, 1], [1, 0], [0, 0]]);
  const s0 = breathAt(box, 2, 0);
  assert.deepEqual([s0.phase, s0.round, s0.left, s0.level, s0.finished], [0, 0, 4, 0, false]);
  const s1 = breathAt(box, 2, 2000);
  assert.deepEqual([s1.phase, s1.left, s1.level], [0, 2, 0.5]);
  const s2 = breathAt(box, 2, 4000);
  assert.deepEqual([s2.phase, s2.left, s2.level], [1, 4, 1]);
  const s3 = breathAt(box, 2, 9500);
  assert.deepEqual([s3.phase, s3.left, s3.level], [2, 3, 1 - 0.375 * 0.375 * (3 - 2 * 0.375)]);
  const s4 = breathAt(box, 2, 16000 + 1000);
  assert.deepEqual([s4.round, s4.phase, s4.left], [1, 0, 3]);
  const end = breathAt(box, 2, 32000);
  assert.deepEqual([end.finished, end.round, end.level], [true, 1, 0]);
  const c = withLevels([{ label: 'In', seconds: 5.5, kind: 'in' }, { label: 'Out', seconds: 5.5, kind: 'out' }]);
  assert.equal(breathAt(c, 3, 5500).phase, 1);
  assert.equal(breathAt(c, 3, 5499).left, 1);
  // A cycle that starts with a hold begins empty if it ends out.
  const hf = withLevels([{ label: 'Hold', seconds: 2, kind: 'hold' }, { label: 'In', seconds: 2, kind: 'in' }, { label: 'Out', seconds: 2, kind: 'out' }]);
  assert.deepEqual(hf.map((p) => [p.from, p.to]), [[0, 0], [0, 1], [1, 0]]);
});

console.log(`${passed}/${total} passed`);
process.exit(passed === total ? 0 : 1);
