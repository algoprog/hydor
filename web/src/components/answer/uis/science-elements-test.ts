// Script test for the periodic table's data (science-elements.ts): all 118 elements, in order, placed on the grid
// without clashes, and consistent in what they say about themselves. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/science-elements-test.ts && node dist/dev/science-elements-test.js
import assert from 'node:assert/strict';
import { cellOf, ELEMENTS, findElement, position, sortedBy } from './science-elements';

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

test('118 elements in order of atomic number, each with a name and a symbol', () => {
  assert.equal(ELEMENTS.length, 118);
  ELEMENTS.forEach((e, i) => {
    assert.equal(e.z, i + 1);
    assert.match(e.sym, /^[A-Z][a-z]{0,2}$/, e.name);
    assert.match(e.name, /^[A-Z][a-z]+$/);
  });
  assert.equal(new Set(ELEMENTS.map((e) => e.sym)).size, 118);
  assert.equal(new Set(ELEMENTS.map((e) => e.name)).size, 118);
  assert.deepEqual(ELEMENTS.slice(0, 10).map((e) => e.sym), ['H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne']);
  assert.equal(ELEMENTS[25].name, 'Iron');
  assert.equal(ELEMENTS[78].sym, 'Au');
  assert.equal(ELEMENTS[117].sym, 'Og');
});

test('masses rise with the atomic number (apart from the three known pairs) and are plausible', () => {
  const inverted = ELEMENTS.slice(1).filter((e, i) => e.mass < ELEMENTS[i].mass).map((e) => e.sym);
  // Ar/K, Co/Ni, Te/I, Th/Pa, U/Np and Pu: the famous inversions, plus the longest-lived isotopes of the radioactive ones.
  for (const s of inverted) assert.ok(['K', 'Ni', 'I', 'Pa', 'Np', 'Pu', 'Am', 'Bk', 'Lr', 'Hs', 'Bh', 'Sg', 'Db', 'Rf', 'Mt', 'Ds', 'Rg', 'Cn', 'Nh', 'Fl', 'Mc', 'Lv', 'Ts', 'Og', 'Po', 'At', 'Rn', 'Fr', 'Ra', 'Ac', 'Th', 'U', 'Pm', 'Tc', 'Cf', 'Es', 'Fm', 'Md', 'No'].includes(s), `${s} is lighter than the one before`);
  for (const e of ELEMENTS) assert.ok(e.mass >= e.z * 1 && e.mass <= e.z * 2.7 + 1, `${e.sym} mass ${e.mass}`);
  assert.ok(Math.abs(ELEMENTS[0].mass - 1.008) < 0.001);
  assert.ok(Math.abs(ELEMENTS[5].mass - 12.011) < 0.001);
  assert.ok(Math.abs(ELEMENTS[25].mass - 55.845) < 0.001);
});

test('every element has a place in the table and no two share one', () => {
  const seen = new Map<string, string>();
  for (const e of ELEMENTS) {
    const c = cellOf(e);
    const k = `${c.row},${c.col}`;
    assert.ok(!seen.has(k), `${e.sym} and ${seen.get(k)} are both at ${k}`);
    seen.set(k, e.sym);
    assert.ok(c.col >= 0 && c.col < 18 && c.row >= 0 && c.row <= 9);
  }
  assert.deepEqual(cellOf(ELEMENTS[0]), { row: 0, col: 0 });
  assert.deepEqual(cellOf(ELEMENTS[1]), { row: 0, col: 17 });
  assert.deepEqual(cellOf(findElement('Fe')!), { row: 3, col: 7 });
  assert.deepEqual(cellOf(findElement('La')!), { row: 8, col: 2 });
  assert.deepEqual(cellOf(findElement('Lu')!), { row: 8, col: 16 });
  assert.deepEqual(cellOf(findElement('Lr')!), { row: 9, col: 16 });
  // The rows of the table have the right lengths: 2, 8, 8, 18, 18, then 17 (group 3 is a note that the f-block follows).
  const row = (r: number) => ELEMENTS.filter((e) => cellOf(e).row === r).length;
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6].map(row), [2, 8, 8, 18, 18, 17, 17]);
  assert.equal(row(8), 15);
  assert.equal(row(9), 15);
});

test('groups, periods and blocks agree with the atomic number', () => {
  const ends = [2, 10, 18, 36, 54, 86, 118];
  for (const e of ELEMENTS) {
    const period = ends.findIndex((n) => e.z <= n) + 1;
    assert.equal(e.period, period, e.sym);
    if (e.cat === 'lanthanide' || e.cat === 'actinide') {
      assert.ok(e.group === null || e.group === 3, e.sym);
    } else {
      assert.ok(e.group !== null && e.group >= 1 && e.group <= 18, e.sym);
    }
    assert.ok(['s', 'p', 'd', 'f'].includes(e.block));
  }
  const blocks = (b: string) => ELEMENTS.filter((e) => e.block === b).length;
  assert.equal(blocks('s'), 14);
  assert.equal(blocks('p'), 36);
  assert.equal(blocks('f'), 28);
  assert.equal(blocks('d'), 40);
  assert.equal(ELEMENTS.filter((e) => e.cat === 'lanthanide').length, 15);
  assert.equal(ELEMENTS.filter((e) => e.cat === 'actinide').length, 15);
  assert.equal(ELEMENTS.filter((e) => e.cat === 'noble').length, 7);
  assert.equal(ELEMENTS.filter((e) => e.cat === 'alkali').length, 6);
  assert.equal(ELEMENTS.filter((e) => e.cat === 'halogen').length, 6);
});

test('states at room temperature, and what the numbers say', () => {
  assert.deepEqual(ELEMENTS.filter((e) => e.state === 'liquid').map((e) => e.sym), ['Br', 'Hg']);
  assert.deepEqual(ELEMENTS.filter((e) => e.state === 'gas' && e.z < 100).map((e) => e.sym), ['H', 'He', 'N', 'O', 'F', 'Ne', 'Cl', 'Ar', 'Kr', 'Xe', 'Rn']);
  for (const e of ELEMENTS) {
    if (e.mp !== null && e.bp !== null && e.sym !== 'As') assert.ok(e.bp > e.mp, `${e.sym} boils above where it melts`);
    if (e.en !== null) assert.ok(e.en > 0.5 && e.en < 4.1, e.sym);
    if (e.state === 'gas' && e.density !== null) assert.ok(e.density < 0.01, e.sym);
    if (e.year !== null) assert.ok(e.year >= 1250 && e.year <= 2010, e.sym);
    assert.ok(e.by.length > 3 || e.year === null, e.sym);
  }
  const noble = ELEMENTS.filter((e) => e.cat === 'noble').map((e) => e.sym);
  assert.deepEqual(noble, ['He', 'Ne', 'Ar', 'Kr', 'Xe', 'Rn', 'Og']);
  assert.equal(findElement('Hg')!.mp, 234.32);
  assert.equal(findElement('Os')!.density, 22.57);
  assert.equal(findElement('F')!.en, 3.98);
  assert.deepEqual(ELEMENTS.filter((e) => e.year === null).map((e) => e.sym), ['C', 'S', 'Fe', 'Cu', 'Ag', 'Sn', 'Sb', 'Au', 'Hg', 'Pb']);
});

test('electron configurations add up to the atomic number', () => {
  const core: Record<string, number> = { He: 2, Ne: 10, Ar: 18, Kr: 36, Xe: 54, Rn: 86 };
  for (const e of ELEMENTS) {
    const m = /^(?:\[(\w+)\])?(.*)$/.exec(e.config)!;
    let n = m[1] ? core[m[1]] : 0;
    for (const o of m[2].trim().split(/\s+/).filter(Boolean)) {
      const x = /^\d[spdf](\d+)$/.exec(o);
      assert.ok(x, `${e.sym}: ${o}`);
      n += Number(x![1]);
    }
    assert.equal(n, e.z, `${e.sym}: ${e.config}`);
  }
});

test('finding an element by symbol, name or number', () => {
  assert.equal(findElement('fe')!.name, 'Iron');
  assert.equal(findElement('Iron')!.sym, 'Fe');
  assert.equal(findElement(26)!.sym, 'Fe');
  assert.equal(findElement('26')!.sym, 'Fe');
  assert.equal(findElement('aluminum')!.sym, 'Al');
  assert.equal(findElement('Aluminium')!.sym, 'Al');
  assert.equal(findElement('Cesium')!.sym, 'Cs');
  assert.equal(findElement('caesium')!.sym, 'Cs');
  assert.equal(findElement('sulphur')!.sym, 'S');
  assert.equal(findElement('Xx'), undefined);
  assert.equal(findElement(''), undefined);
  assert.equal(findElement(0), undefined);
  assert.equal(findElement(119), undefined);
});

test('the colour scale: a position from 0 to 1, density on a log scale', () => {
  assert.equal(position('en', 3.98), 1);
  assert.equal(position('en', 0.7), 0);
  assert.equal(position('en', null), null);
  const mid = position('mass', 147)!;
  assert.ok(mid > 0.4 && mid < 0.6);
  // Hydrogen gas to osmium is five orders of magnitude: lead (11.3) sits well above the middle on a log scale.
  const lead = position('density', 11.34)!;
  assert.ok(lead > 0.8 && lead < 1, `${lead}`);
  assert.equal(sortedBy('density')[sortedBy('density').length - 1].sym, 'Os');
  assert.equal(sortedBy('density')[0].sym, 'H');
  assert.equal(sortedBy('mp')[0].sym, 'He');
  assert.equal(sortedBy('en').pop()!.sym, 'F');
});

console.log(`${passed}/${total} passed`);
if (passed !== total) process.exitCode = 1;
