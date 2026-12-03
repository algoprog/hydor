// Script test for the family tree's layout (family-layout.ts): relations, generations, boxes that never overlap and
// lines. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/family-layout-test.ts && node dist/dev/family-layout-test.js
import assert from 'node:assert/strict';
import { generations, layoutFamily, lineOf, relate, settle, siblingsOf, type Kin, type Layout, type Relations } from './family-layout';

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

const k = (name: string, parents: string[] = [], partners: string[] = []): Kin => ({ id: '', name, parents, partners });
const S = { boxW: 100, boxH: 50, pairGap: 20, gap: 30, lane: 9 };
const at = (people: Kin[], name: string) => people.findIndex((p) => p.name === name);

/** What must hold of any layout. */
function sound(people: Kin[], rel: Relations, l: Layout) {
  for (const row of l.rows)
    for (let i = 1; i < row.length; i++) assert.ok(l.x[row[i]] >= l.x[row[i - 1]] + S.boxW + S.pairGap - 1, `${people[row[i - 1]].name} and ${people[row[i]].name} overlap`);
  assert.equal(l.rows.flat().length, people.length, 'everyone is drawn once');
  rel.parents.forEach((ps, c) => ps.forEach((p) => assert.ok(l.gen[c] > l.gen[p], `${people[c].name} is below ${people[p].name}`)));
  assert.ok(l.x.every((v) => v >= 0 && v + S.boxW <= l.width));
  assert.ok(l.y.every((v) => v >= 0 && v + S.boxH <= l.height));
  for (const f of l.families) if (f.laneY !== null) for (const c of f.kids) assert.ok(f.laneY < l.y[c], 'a line across runs above the children');
}

const curies = [
  k('Eugène'), k('Sophie'), k('Władysław'), k('Bronisława'),
  k('Jacques', ['Eugène', 'Sophie']), k('Pierre', ['Eugène', 'Sophie'], ['Marie']),
  k('Marie', ['Władysław', 'Bronisława']), k('Józef', ['Władysław', 'Bronisława']),
  k('Irène', ['Pierre', 'Marie'], ['Frédéric']), k('Ève', ['Pierre', 'Marie']), k('Frédéric'),
  k('Hélène', ['Irène', 'Frédéric']), k('Pierre J.', ['Irène', 'Frédéric']),
];

test('relations by name, partners both ways, co-parents joined', () => {
  const rel = relate(curies);
  assert.deepEqual(rel.parents[at(curies, 'Irène')], [at(curies, 'Pierre'), at(curies, 'Marie')]);
  assert.ok(rel.partners[at(curies, 'Marie')].includes(at(curies, 'Pierre')), 'both ways');
  assert.ok(rel.partners[at(curies, 'Frédéric')].includes(at(curies, 'Irène')));
  assert.ok(rel.partners[at(curies, 'Eugène')].includes(at(curies, 'Sophie')), 'parents of a child');
  assert.deepEqual([...lineOf(rel, at(curies, 'Hélène'), true).values()].sort(), [1, 1, 2, 2, 3, 3, 3, 3]);
  assert.equal(lineOf(rel, at(curies, 'Eugène'), false).size, 6);
  assert.deepEqual(siblingsOf(rel, at(curies, 'Marie')), [at(curies, 'Józef')]);
  const byId = relate([{ id: 'a', name: 'Ann', parents: [], partners: [] }, { id: '', name: 'Bo', parents: ['A', 'nobody'], partners: [] }]);
  assert.deepEqual(byId.parents[1], [0]);
});

test('a loop of parents is broken', () => {
  const rel = relate([k('a', ['b']), k('b', ['a']), k('c', ['c'])]);
  assert.equal(rel.parents.flat().length, 1);
});

test('generations: partners in a row, parents just above their children', () => {
  const rel = relate(curies);
  const { gen } = generations(rel);
  const g = (n: string) => gen[at(curies, n)];
  assert.deepEqual([g('Eugène'), g('Władysław'), g('Pierre'), g('Marie'), g('Irène'), g('Frédéric'), g('Hélène')], [0, 0, 1, 1, 2, 2, 3]);
  // Parents with no parents of their own come down to just above their children.
  const late = [k('gg'), k('g', ['gg']), k('p', ['g'], ['q']), k('x'), k('q', ['x']), k('c', ['p', 'q'])];
  const h = generations(relate(late)).gen;
  assert.deepEqual(h, [0, 1, 2, 1, 2, 3]);
});

test('an uncle and a niece keep their own rows; a parent who is also a child’s partner too', () => {
  const myth = [
    k('Gaia'), k('Uranus', ['Gaia'], ['Gaia']), k('Cronus', ['Gaia', 'Uranus']), k('Rhea', ['Gaia', 'Uranus']),
    k('Zeus', ['Cronus', 'Rhea']), k('Hades', ['Cronus', 'Rhea'], ['Persephone']), k('Demeter', ['Cronus', 'Rhea']), k('Persephone', ['Zeus', 'Demeter']),
  ];
  const rel = relate(myth);
  const { gen } = generations(rel);
  assert.ok(gen[1] > gen[0], 'Uranus under Gaia');
  assert.equal(gen[at(myth, 'Zeus')], gen[at(myth, 'Demeter')]);
  assert.equal(gen[at(myth, 'Hades')], gen[at(myth, 'Zeus')], 'with their brothers and sisters');
  assert.ok(gen[at(myth, 'Persephone')] > gen[at(myth, 'Hades')]);
  sound(myth, rel, layoutFamily(rel, S));
});

test('a layout: nothing overlaps, partners side by side, children under their parents', () => {
  const rel = relate(curies);
  const l = layoutFamily(rel, S);
  sound(curies, rel, l);
  const beside = (a: string, b: string) => assert.equal(Math.abs(l.x[at(curies, a)] - l.x[at(curies, b)]), S.boxW + S.pairGap, `${a} beside ${b}`);
  beside('Pierre', 'Marie');
  beside('Irène', 'Frédéric');
  beside('Eugène', 'Sophie');
  const mid = (n: string) => l.x[at(curies, n)] + S.boxW / 2;
  const pair = (a: string, b: string) => (mid(a) + mid(b)) / 2;
  assert.ok(Math.abs((mid('Hélène') + mid('Pierre J.')) / 2 - pair('Irène', 'Frédéric')) < 70, 'grandchildren under their parents');
  const home = l.families.find((f) => f.kids.includes(at(curies, 'Irène')))!;
  assert.equal(home.adjacent, true);
  assert.equal(home.from.length, 1);
  assert.ok(home.laneY !== null);
});

test('many partners: one in the middle, a line each', () => {
  const zeus = [k('Zeus', [], ['Hera', 'Leto', 'Maia', 'Semele']), k('Hera'), k('Leto'), k('Maia'), k('Semele'), k('Ares', ['Zeus', 'Hera']), k('Apollo', ['Zeus', 'Leto']), k('Artemis', ['Zeus', 'Leto']), k('Hermes', ['Zeus', 'Maia']), k('Dionysus', ['Zeus', 'Semele'])];
  const rel = relate(zeus);
  const l = layoutFamily(rel, S);
  sound(zeus, rel, l);
  const row = l.rows[0];
  assert.ok(row.indexOf(0) > 0 && row.indexOf(0) < row.length - 1, 'Zeus in the middle');
  const apart = l.families.filter((f) => !f.adjacent && f.kids.length);
  assert.ok(apart.length >= 2);
  const xs = apart.flatMap((f) => f.from.filter((p) => p.parent === 0).map((p) => p.x));
  assert.equal(new Set(xs).size, xs.length, 'each line leaves from its own point');
});

test('one person, no one, and a large family', () => {
  sound([k('a')], relate([k('a')]), layoutFamily(relate([k('a')]), S));
  const none = layoutFamily(relate([]), S);
  assert.equal(none.width, 0);
  const big: Kin[] = [k('r0'), k('s0', [], ['r0'])];
  for (let i = 1; i < 120; i++) {
    const p = Math.floor((i - 1) / 3);
    big.push(k(`r${i}`, [`r${p}`, `s${p}`]), k(`s${i}`, [], [`r${i}`]));
  }
  const rel = relate(big);
  const t = Date.now();
  sound(big, rel, layoutFamily(rel, S));
  assert.ok(Date.now() - t < 3000, 'quick enough');
});

test('settling keeps the order and the room between', () => {
  const x = settle([0, 0, 0], [1, 1, 1], [10, 10, 10], 5);
  assert.deepEqual(x, [-15, 0, 15]);
  assert.deepEqual(settle([0, 100], [1, 1], [10, 10], 5), [0, 100]);
});

console.log(`${passed}/${total} passed`);
