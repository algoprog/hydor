// Script test for the crossword's layout (crossword-layout.ts): the letters of answers, words interlocked without touching
// where they do not cross, the same layout every time, positions given taken when they agree.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/crossword-layout-test.ts && node dist/dev/crossword-layout-test.js
import assert from 'node:assert/strict';
import { LEARN } from '../../../../../shared/answer-ui/learn';
import { cellsOf, enumeration, gridLetters, key, layoutCrossword, step, type Layout } from './crossword-layout';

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

/** Every run of two or more letters in the grid, across and down, is a word placed there, and letters agree. */
function sound(l: Layout) {
  const grid = new Map<string, string>();
  for (const w of l.words)
    cellsOf(w).forEach((k, n) => {
      assert.ok(!grid.has(k) || grid.get(k) === w.letters[n], `letters agree at ${k}`);
      grid.set(k, w.letters[n]);
    });
  for (const dir of ['across', 'down'] as const) {
    const [dr, dc] = step(dir);
    for (const k of grid.keys()) {
      const [r, c] = k.split(',').map(Number);
      if (grid.has(key(r - dr, c - dc)) || !grid.has(key(r + dr, c + dc))) continue;
      let n = 1;
      while (grid.has(key(r + dr * n, c + dc * n))) n++;
      assert.ok(l.words.some((w) => w.dir === dir && w.row === r && w.col === c && w.letters.length === n), `a run of ${n} ${dir} at ${k} is a word`);
    }
  }
  for (const k of grid.keys()) {
    const [r, c] = k.split(',').map(Number);
    assert.ok(r >= 0 && c >= 0 && r < l.rows && c < l.cols, 'inside the grid');
  }
}

test('letters: spaces, hyphens and accents of Latin and Greek left out', () => {
  assert.deepEqual(gridLetters('Ice-cream cone'), [...'ICECREAMCONE']);
  assert.deepEqual(gridLetters('café'), [...'CAFE']);
  assert.deepEqual(gridLetters('Αθήνα'), [...'ΑΘΗΝΑ']);
  assert.deepEqual(gridLetters('йод'), [...'ЙОД'], 'a letter of its own keeps its mark');
  assert.equal(enumeration('Ice-cream cone'), '3-5,4');
  assert.equal(enumeration('Orion'), '5');
});

test('the example interlocks all its words, the same every time', () => {
  const words = (LEARN.find((s) => s.id === 'crossword')!.example.words as { word: string }[]);
  const a = layoutCrossword(words);
  sound(a);
  assert.equal(a.words.length, words.length);
  assert.deepEqual(layoutCrossword(words), a);
  // Connected: from one word, every other is reached through shared cells.
  const seen = new Set([0]);
  for (let go = true; go; ) {
    go = false;
    a.words.forEach((w, i) => {
      if (!seen.has(i) && [...seen].some((j) => cellsOf(a.words[j]).some((k) => cellsOf(w).includes(k)))) {
        seen.add(i);
        go = true;
      }
    });
  }
  assert.equal(seen.size, words.length, 'all joined');
  assert.ok(a.cols <= 15 && a.rows <= 18, `small enough for a phone (${a.rows}×${a.cols})`);
});

test('words that share nothing are still placed, apart', () => {
  const l = layoutCrossword([{ word: 'abc' }, { word: 'xyz' }, { word: 'cab' }]);
  sound(l);
  assert.equal(l.words.length, 3);
});

test('thirty words', () => {
  const list = 'planet comet nebula galaxy orbit meteor eclipse pulsar quasar aurora crater lander rocket saturn jupiter mercury venus uranus neptune pluto zenith parsec photon corona flare transit equinox solstice horizon telescope'.split(' ');
  const t = Date.now();
  const l = layoutCrossword(list.map((word) => ({ word })));
  assert.ok(Date.now() - t < 2000, 'quick');
  sound(l);
  assert.equal(l.words.length, 30);
});

test('positions given are taken when they agree, else laid out', () => {
  const ok = layoutCrossword([{ word: 'cat', row: 1, col: 1, dir: 'across' }, { word: 'cow', row: 1, col: 1, dir: 'down' }]);
  assert.equal(ok.given, true);
  assert.deepEqual([ok.words[0].row, ok.words[0].col, ok.words[0].num, ok.words[1].num], [0, 0, 1, 1]);
  const bad = layoutCrossword([{ word: 'cat', row: 0, col: 0, dir: 'across' }, { word: 'dog', row: 0, col: 0, dir: 'down' }]);
  assert.equal(bad.given, false);
});

console.log(`${passed}/${total}`);
