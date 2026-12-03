// Script test for the genetics maths (science-genetics-math.ts): the classic crosses and their ratios. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/science-genetics-math-test.ts && node dist/dev/science-genetics-math-test.js
import assert from 'node:assert/strict';
import { cross, CrossError, gametes, gameteText, genotypeText, parseParent, plain, ratio, type Gene } from './science-genetics-math';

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

const gene = (letter: string, dominant: string, recessive: string, mode: Gene['mode'] = 'complete', middle = ''): Gene => ({ letter, trait: letter, dominant, recessive, mode, middle: middle || (mode === 'complete' ? dominant : 'Intermediate') });
const P = (s: string, x = false) => {
  const p = parseParent(s, x);
  assert.ok(p, `${s} reads`);
  return p!;
};
const round = gene('A', 'Round', 'Wrinkled');
const yellow = gene('B', 'Yellow', 'Green');
const counts = (t: { label: string; count: number }[]) => Object.fromEntries(t.map((x) => [x.label, x.count]));

test('parents are read from genotypes in any of their spellings', () => {
  assert.deepEqual(P('Aa').genes, [['A', 'a']]);
  assert.deepEqual(P('aA').genes, [['A', 'a']]);
  assert.deepEqual(P('AaBb').genes, [['A', 'a'], ['B', 'b']]);
  assert.deepEqual(P('Aa Bb').genes, [['A', 'a'], ['B', 'b']]);
  assert.equal(parseParent('AB'), null);
  assert.equal(parseParent('AaAa'), null);
  assert.equal(parseParent(''), null);
  assert.equal(plain('XᴬXᵃ'), 'XAXa');
  assert.equal(plain('X^A X^a'), 'XAXa');
  assert.deepEqual(P('XᴬXᵃ').sex, { female: true, alleles: ['A', 'a'] });
  assert.deepEqual(P('XaXA').sex, { female: true, alleles: ['A', 'a'] });
  assert.deepEqual(P('XᴬY').sex, { female: false, allele: 'A' });
  assert.deepEqual(P('X^a Y').sex, { female: false, allele: 'a' });
  assert.equal(genotypeText(P('aA')), 'Aa');
  assert.equal(genotypeText(P('XaXA')), 'XAXa');
  assert.equal(genotypeText(P('XaY')), 'XaY');
  // With the flag, "XX" is two X chromosomes without an allele named, which an X-linked cross needs.
  assert.equal(parseParent('XX', true), null);
  assert.equal(parseParent('XAXa')!.sex !== undefined, true);
});

test('gametes: a homozygous gene gives one kind, a heterozygous two', () => {
  assert.deepEqual(gametes(P('AaBb')).map(gameteText), ['AB', 'Ab', 'aB', 'ab']);
  assert.deepEqual(gametes(P('AABb')).map(gameteText), ['AB', 'Ab']);
  assert.deepEqual(gametes(P('aabb')).map(gameteText), ['ab']);
  assert.deepEqual(gametes(P('XAXa')).map(gameteText), ['XA', 'Xa']);
  assert.deepEqual(gametes(P('XaY')).map(gameteText), ['Xa', 'Y']);
});

test('Aa × Aa: 1 : 2 : 1 genotypes, 3 : 1 phenotypes', () => {
  const c = cross(P('Aa'), P('Aa'), [round]);
  assert.equal(c.cells.length, 4);
  assert.deepEqual(c.genotypes.map((g) => [g.label, g.count]), [['AA', 1], ['Aa', 2], ['aa', 1]]);
  assert.equal(c.genotypeRatio, '1 : 2 : 1');
  assert.deepEqual(c.phenotypes.map((g) => [g.label, g.count]), [['Round', 3], ['Wrinkled', 1]]);
  assert.equal(c.phenotypeRatio, '3 : 1');
  assert.equal(c.phenotypes[0].share, 0.75);
  assert.deepEqual(c.phenotypes[0].cells, [0, 1, 2]);
});

test("Mendel's dihybrid: AaBb × AaBb gives 9 : 3 : 3 : 1", () => {
  const c = cross(P('AaBb'), P('AaBb'), [round, yellow]);
  assert.equal(c.cells.length, 16);
  assert.equal(c.phenotypeRatio, '9 : 3 : 3 : 1');
  assert.deepEqual(counts(c.phenotypes), { 'Round, Yellow': 9, 'Round, Green': 3, 'Wrinkled, Yellow': 3, 'Wrinkled, Green': 1 });
  assert.equal(c.genotypes.length, 9);
  assert.equal(c.genotypes[0].label, 'AABB');
  assert.equal(c.genotypeRatio, '1 : 2 : 1 : 2 : 4 : 2 : 1 : 2 : 1');
});

test('test crosses: AaBb × aabb gives 1 : 1 : 1 : 1, Aa × aa gives 1 : 1', () => {
  const c = cross(P('AaBb'), P('aabb'), [round, yellow]);
  assert.equal(c.cells.length, 4);
  assert.equal(c.phenotypeRatio, '1 : 1 : 1 : 1');
  assert.equal(cross(P('Aa'), P('aa'), [round]).phenotypeRatio, '1 : 1');
  assert.equal(cross(P('AA'), P('aa'), [round]).phenotypeRatio, '1');
  assert.equal(cross(P('AA'), P('aa'), [round]).genotypes[0].label, 'Aa');
  // AABb × aabb: one gene fixed, the other 1 : 1.
  assert.equal(cross(P('AABb'), P('aabb'), [round, yellow]).cells.length, 2);
});

test('incomplete dominance: 1 : 2 : 1 phenotypes (red, pink, white)', () => {
  const flower = gene('R', 'Red', 'White', 'incomplete', 'Pink');
  const c = cross(P('Rr'), P('Rr'), [flower]);
  assert.deepEqual(c.phenotypes.map((g) => [g.label, g.count]), [['Red', 1], ['Pink', 2], ['White', 1]]);
  assert.equal(c.phenotypeRatio, '1 : 2 : 1');
});

test('codominance: a roan calf from red × white', () => {
  const coat = gene('R', 'Red', 'White', 'codominant', 'Roan');
  const c = cross(P('RR'), P('rr'), [coat]);
  assert.deepEqual(c.phenotypes.map((g) => g.label), ['Roan']);
  const roan = cross(P('Rr'), P('Rr'), [coat]);
  assert.equal(roan.phenotypeRatio, '1 : 2 : 1');
});

test('X-linked: a carrier mother and a normal father', () => {
  const eyes = gene('R', 'Red eyes', 'White eyes');
  const c = cross(P('XRXr'), P('XRY'), [], eyes);
  assert.equal(c.cells.length, 4);
  assert.deepEqual(counts(c.genotypes), { XRXR: 1, XRXr: 1, XRY: 1, XrY: 1 });
  assert.deepEqual(counts(c.phenotypes), { 'Female, Red eyes': 2, 'Male, Red eyes': 1, 'Male, White eyes': 1 });
  assert.equal(c.phenotypeRatio, '2 : 1 : 1');
  assert.ok(c.cells.some((x) => x.carrier && x.genotype === 'XRXr'));
  // Whichever order the parents are given in.
  assert.deepEqual(counts(cross(P('XRY'), P('XRXr'), [], eyes).genotypes), { XRXR: 1, XRXr: 1, XRY: 1, XrY: 1 });
  // An affected father and a carrier mother: half the daughters are affected.
  const d = cross(P('XRXr'), P('XrY'), [], eyes);
  assert.deepEqual(counts(d.phenotypes), { 'Female, Red eyes': 1, 'Female, White eyes': 1, 'Male, Red eyes': 1, 'Male, White eyes': 1 });
});

test('crosses that cannot be made say why', () => {
  const eyes = gene('R', 'Red eyes', 'White eyes');
  assert.throws(() => cross(P('XRXr'), P('XrXr'), [], eyes), CrossError);
  assert.throws(() => cross(P('Aa'), P('AaBb'), [round, yellow]), CrossError);
  assert.throws(() => cross(P('XRXr'), P('Aa'), [round], eyes), CrossError);
  assert.throws(() => cross(P('XRXr'), P('XRY'), []), CrossError);
});

test('ratios in the smallest whole numbers', () => {
  assert.equal(ratio([2, 4, 2]), '1 : 2 : 1');
  assert.equal(ratio([9, 3, 3, 1]), '9 : 3 : 3 : 1');
  assert.equal(ratio([8, 8]), '1 : 1');
  assert.equal(ratio([4]), '1');
  assert.equal(ratio([]), '');
});

console.log(`${passed}/${total} passed`);
if (passed !== total) process.exitCode = 1;
