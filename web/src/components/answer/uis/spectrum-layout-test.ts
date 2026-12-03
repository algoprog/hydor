// Script test for the labels of a spectrum (spectrum-layout.ts): none touch, each stays under its dot, all stay on the line.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/spectrum-layout-test.ts && node dist/dev/spectrum-layout-test.js
import assert from 'node:assert/strict';
import { along, placeLabels } from './spectrum-layout';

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

function check(pos: number[], w: number[], width: number) {
  const p = placeLabels(pos, w, width);
  p.forEach((x, i) => {
    const bw = Math.min(w[i], width);
    assert.ok(x.left >= -1e-9 && x.left + bw <= width + 1e-9, `label ${i} inside the line`);
    assert.ok(pos[i] >= x.left - 1e-9 && pos[i] <= x.left + bw + 1e-9, `label ${i} holds its dot`);
  });
  for (let i = 0; i < p.length; i++)
    for (let j = i + 1; j < p.length; j++)
      if (p[i].lane === p[j].lane) {
        const a = p[i].left < p[j].left ? i : j;
        const b = a === i ? j : i;
        assert.ok(p[a].left + Math.min(w[a], width) <= p[b].left + 1e-9, `labels ${a} and ${b} touch in lane ${p[a].lane}`);
      }
  return p;
}

test('far apart labels all sit in the first row, centred under their dots', () => {
  const p = check([50, 150, 250], [60, 60, 60], 300);
  assert.deepEqual(p.map((x) => x.lane), [0, 0, 0]);
  assert.equal(p[1].left, 120);
});

test('labels that would touch go to the next row', () => {
  const p = check([100, 110, 120], [80, 80, 80], 300);
  assert.deepEqual(p.map((x) => x.lane).sort(), [0, 1, 2]);
});

test('labels at the ends stay on the line and hold their dots', () => {
  const p = check([0, 300], [90, 90], 300);
  assert.equal(p[0].left, 0);
  assert.equal(p[1].left, 210);
});

test('twelve things at random places never touch', () => {
  let seed = 3;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let r = 0; r < 60; r++) {
    const n = 2 + Math.floor(rnd() * 14);
    const width = 200 + Math.floor(rnd() * 400);
    check(Array.from({ length: n }, () => rnd() * width), Array.from({ length: n }, () => 30 + rnd() * 90), width);
  }
});

test('a label wider than the line is as wide as the line', () => {
  check([40], [500], 200);
});

test('a value’s place on the line', () => {
  assert.equal(along(50, 0, 100), 0.5);
  assert.equal(along(120, 0, 100), 1);
  assert.equal(along(-3, 0, 100), 0);
  assert.equal(along(5, 5, 5), 0.5);
  assert.equal(along(3, 10, 0), 0.7);
});

console.log(`${passed}/${total} passed`);
if (passed !== total) process.exit(1);
