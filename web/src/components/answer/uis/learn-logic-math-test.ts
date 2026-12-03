// Script test for the logic maths (learn-logic-math.ts): reading an expression written as words, symbols or code, its
// table, tautologies, minterms, a short sum of products and the equivalence of two expressions. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/learn-logic-math-test.ts && node dist/dev/learn-logic-math-test.js
import assert from 'node:assert/strict';
import { analyse, compare, LogicError, parse, show, subexpressions } from './learn-logic-math';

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
const outs = (src: string) => analyse(src).rows.map((r) => (r.out ? 1 : 0)).join('');

test('words, symbols and code mean the same', () => {
  const same = ['A and (not B)', 'A ∧ ¬B', 'A && !B', 'A & ~B', 'A AND NOT B'];
  for (const s of same) assert.equal(show(parse(s)), 'A ∧ ¬B', s);
  assert.equal(outs('A xor B'), '0110');
  assert.equal(outs('A ⊕ B'), '0110');
  assert.equal(outs('A ^ B'), '0110');
  assert.equal(outs('A nand B'), '1110');
  assert.equal(outs('A nor B'), '1000');
  assert.equal(outs('A implies B'), '1101');
  assert.equal(outs('A -> B'), '1101');
  assert.equal(outs('A → B'), '1101');
  assert.equal(outs('A iff B'), '1001');
  assert.equal(outs('A <-> B'), '1001');
  assert.equal(outs('A ↔ B'), '1001');
  assert.equal(outs('A || B'), '0111');
});

test('precedence and grouping', () => {
  assert.equal(show(parse('A or B and C')), 'A ∨ B ∧ C');
  assert.equal(show(parse('(A or B) and C')), '(A ∨ B) ∧ C');
  // Implies leans right: A → B → C is A → (B → C), and shows without brackets.
  assert.equal(outs('A -> B -> C'), outs('A -> (B -> C)'));
  assert.notEqual(outs('A -> B -> C'), outs('(A -> B) -> C'));
  assert.equal(show(parse('(A -> B) -> C')), '(A → B) → C');
  assert.equal(show(parse('not not A')), '¬¬A');
  assert.equal(show(parse('!(A and B)')), '¬(A ∧ B)');
  assert.equal(show(parse('A xor B xor C')), 'A ⊕ B ⊕ C');
  assert.equal(show(parse('(A nand B) nand C')), '(A ⊼ B) ⊼ C');
  assert.equal(show(parse('A and 1')), 'A ∧ 1');
});

test('the table: rows, sub-expressions and the result', () => {
  const a = analyse('(P → Q) ∧ P');
  assert.deepEqual(a.vars, ['P', 'Q']);
  assert.deepEqual(a.columns, ['P → Q', '(P → Q) ∧ P']);
  assert.equal(a.rows.length, 4);
  assert.deepEqual(a.rows[1].inputs, [false, true]);
  assert.deepEqual(a.rows.map((r) => r.parts[0]), [true, true, false, true]);
  assert.deepEqual(a.rows.map((r) => r.out), [false, false, false, true]);
  // The same part twice is one column.
  assert.deepEqual(subexpressions(parse('(A and B) or (A and B)')).map(show), ['A ∧ B', 'A ∧ B ∨ A ∧ B']);
  assert.equal(analyse('A').columns.length, 1);
});

test('tautology, contradiction, satisfiable', () => {
  assert.equal(analyse('A or not A').kind, 'tautology');
  assert.equal(analyse('A and not A').kind, 'contradiction');
  assert.equal(analyse('A and B').kind, 'satisfiable');
  assert.equal(analyse('(A -> B) or (B -> A)').kind, 'tautology');
  assert.equal(analyse('A -> (B -> A)').kind, 'tautology');
  assert.equal(analyse('(A and B) <-> (B and A)').kind, 'tautology');
});

test('minterms and the sum of products', () => {
  const x = analyse('A xor B');
  assert.deepEqual(x.minterms, [1, 2]);
  assert.deepEqual(x.maxterms, [0, 3]);
  assert.equal(x.sop, '(¬A ∧ B) ∨ (A ∧ ¬B)');
  assert.equal(x.simplified, '(¬A ∧ B) ∨ (A ∧ ¬B)');
  // The majority of three: three pairs.
  const m = analyse('(A and B) or (A and C) or (B and C)');
  assert.deepEqual(m.minterms, [3, 5, 6, 7]);
  assert.equal(m.simplified, '(A ∧ B) ∨ (A ∧ C) ∨ (B ∧ C)');
  assert.equal(analyse('A or (A and B)').simplified, 'A');
  assert.equal(analyse('A or not A').simplified, '1');
  assert.equal(analyse('A and not A').simplified, '0');
  assert.equal(analyse('A and not A').sop, '0');
  assert.equal(analyse('A and B').sop, 'A ∧ B');
  assert.equal(analyse('A -> B').simplified, '¬A ∨ B');
  // Minimising never changes the answer.
  const f = analyse('(A xor B) or (C and not D)');
  assert.deepEqual(analyse(f.simplified).minterms, f.minterms);
  const lit = analyse('(A and B) or (not A and C) or (B and C)');
  assert.deepEqual(analyse(lit.simplified).minterms, lit.minterms);
  assert.equal(lit.simplified, '(A ∧ B) ∨ (¬A ∧ C)');
});

test('two expressions: equivalent or not, with the rows that differ', () => {
  const dm = compare('not (A and B)', '(not A) or (not B)');
  assert.equal(dm.equivalent, true);
  assert.deepEqual(dm.differing, []);
  const no = compare('A -> B', 'B -> A');
  assert.equal(no.equivalent, false);
  assert.deepEqual(no.differing, [1, 2]);
  assert.deepEqual(no.vars, ['A', 'B']);
  // Variables of either one count.
  const wide = compare('A', 'A and (B or not B)');
  assert.deepEqual(wide.vars, ['A', 'B']);
  assert.equal(wide.equivalent, true);
  assert.equal(wide.rows.length, 4);
});

test('mistakes say what is wrong', () => {
  const bad = (s: string, msg: RegExp) => assert.throws(() => analyse(s), (e) => e instanceof LogicError && msg.test(e.message), s);
  bad('', /Nothing/);
  bad('A and', /ends too soon/);
  bad('and A', /needs something before/);
  bad('(A or B', /not closed/);
  bad('A or B)', /never opened/);
  bad('A B', /side by side/);
  bad('A # B', /Unexpected/);
  bad('A or ()', /nothing in it/);
  bad('a and b and c and d and e and f and g', /7 variables/);
  assert.equal(analyse('a and b and c and d and e and f').rows.length, 64);
});

console.log(`${passed}/${total} passed`);
if (passed !== total) process.exitCode = 1;
