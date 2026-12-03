// Script test for what the frontier UI works out (frontier-math.ts): the Pareto frontier in every direction, who beats
// whom, the step line and the places of labels. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/frontier-math-test.ts && node dist/dev/frontier-math-test.js
import assert from 'node:assert/strict';
import { frontierOf, goodness, lineBoxes, placeLabels2D, stepPoints, type Box } from './frontier-math';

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

// cost (lower is better) against quality (higher is better)
const opts = [
  { x: 1, y: 40 }, // 0 cheap, poor
  { x: 5, y: 60 }, // 1
  { x: 4, y: 50 }, // 2 beaten by 1? no: 1 costs more. Cheaper than 1, worse than 1: on the frontier
  { x: 6, y: 55 }, // 3 beaten by 1 (cheaper, better) and by 2? 2 is cheaper but worse: no
  { x: 10, y: 80 }, // 4 expensive, best
  { x: 12, y: 70 }, // 5 beaten by 4
];

test('the frontier of cost against quality: the options nothing beats on both', () => {
  const f = frontierOf(opts, 'lower', 'higher');
  assert.deepEqual(f.on, [true, true, true, false, true, false]);
  assert.deepEqual(f.beatenBy[3], [1]);
  assert.deepEqual(f.beatenBy[5], [4]);
  assert.deepEqual(f.beatenBy[0], []);
  // worst x (the dearest) to best x (the cheapest)
  assert.deepEqual(f.order, [4, 1, 2, 0]);
});

test('every direction: the frontier flips with what is better', () => {
  // both higher: the upper right
  const f = frontierOf(
    [
      { x: 1, y: 9 },
      { x: 5, y: 5 },
      { x: 9, y: 1 },
      { x: 4, y: 4 },
    ],
    'higher',
    'higher',
  );
  assert.deepEqual(f.on, [true, true, true, false]);
  assert.deepEqual(f.beatenBy[3], [1]);
  // both lower: the lower left
  const g = frontierOf(
    [
      { x: 1, y: 9 },
      { x: 5, y: 5 },
      { x: 9, y: 1 },
      { x: 6, y: 6 },
    ],
    'lower',
    'lower',
  );
  assert.deepEqual(g.on, [true, true, true, false]);
  // higher x, lower y
  const h = frontierOf(
    [
      { x: 9, y: 1 },
      { x: 5, y: 5 },
      { x: 3, y: 2 },
    ],
    'higher',
    'lower',
  );
  assert.deepEqual(h.on, [true, false, false]);
  assert.deepEqual(h.beatenBy[1], [0]);
  assert.deepEqual(h.beatenBy[2], [0]);
});

test('ties: options alike on both stay, one level better on a single measure beats', () => {
  const f = frontierOf(
    [
      { x: 2, y: 2 },
      { x: 2, y: 2 },
      { x: 2, y: 1 },
      { x: 3, y: 2 },
    ],
    'higher',
    'higher',
  );
  assert.deepEqual(f.on, [false, false, false, true]);
  const t = frontierOf(
    [
      { x: 2, y: 2 },
      { x: 2, y: 2 },
    ],
    'higher',
    'higher',
  );
  assert.deepEqual(t.on, [true, true]);
  assert.deepEqual(frontierOf([], 'higher', 'higher').order, []);
  assert.deepEqual(frontierOf([{ x: 1, y: 1 }], 'higher', 'higher').on, [true]);
});

test('the nearest rival is named first', () => {
  const f = frontierOf(
    [
      { x: 1, y: 1 },
      { x: 10, y: 10 },
      { x: 2, y: 2 },
    ],
    'higher',
    'higher',
  );
  assert.deepEqual(f.beatenBy[0], [2, 1]);
});

test('a step line: down to the next one’s level, then along to it', () => {
  const f = frontierOf(opts, 'lower', 'higher');
  const s = stepPoints(opts, f.order);
  assert.deepEqual(s, [
    { x: 10, y: 80 },
    { x: 10, y: 60 },
    { x: 5, y: 60 },
    { x: 5, y: 50 },
    { x: 4, y: 50 },
    { x: 4, y: 40 },
    { x: 1, y: 40 },
  ]);
  assert.deepEqual(stepPoints(opts, []), []);
});

test('goodness turns a measure into larger-is-better', () => {
  assert.equal(goodness(3, 'higher'), 3);
  assert.equal(goodness(3, 'lower'), -3);
});

const overlap = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('labels: beside their points, inside the box, none over another', () => {
  const items = [
    { x: 100, y: 100, w: 60, h: 14 },
    { x: 110, y: 104, w: 60, h: 14 },
    { x: 120, y: 108, w: 60, h: 14 },
    { x: 20, y: 10, w: 60, h: 14 },
  ];
  const out = placeLabels2D(items, { w: 300, h: 200 });
  const boxes = out.filter((b): b is Box => !!b);
  assert.ok(boxes.length >= 3);
  for (const b of boxes) assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= 300 && b.y + b.h <= 200);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) assert.ok(!overlap(boxes[i], boxes[j]), 'labels overlap');
  // no label covers a point
  out.forEach((b, i) => b && items.forEach((p) => assert.ok(!overlap(b, { x: p.x - 6, y: p.y - 6, w: 12, h: 12 }), `label ${i} covers a point`)));
  // the lone one far from the rest goes to the right of its point
  assert.equal(out[3]!.x, 29);
});

test('a label with no room is left out', () => {
  const out = placeLabels2D([{ x: 10, y: 10, w: 80, h: 14 }], { w: 50, h: 30 });
  assert.deepEqual(out, [null]);
});

test('labels keep clear of the places they are told to avoid', () => {
  const line = lineBoxes([{ x: 0, y: 50 }, { x: 200, y: 50 }]);
  assert.equal(line.length, 1);
  assert.deepEqual(line[0], { x: -1.5, y: 48.5, w: 203, h: 3 });
  const out = placeLabels2D([{ x: 100, y: 60, w: 50, h: 14 }], { w: 300, h: 200 }, 6, line);
  assert.ok(out[0] && !overlap(out[0], line[0]));
});

console.log(`${passed}/${total} passed`);
