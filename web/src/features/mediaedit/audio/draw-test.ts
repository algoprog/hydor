// Script tests for what the sound editor draws on its lanes (draw.ts): a clip's spectrogram is as large as the clip's body
// whatever the screen's density, sharp on a dense one, with a tone at its own height and a click at its own moment.
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/mediaedit/audio/draw-test.ts && node dist/dev/draw-test.js
import './engine-test-env';
import assert from 'node:assert/strict';
import type { SoundTrack } from '@shared/mediaedit-audio';
import { drawLane, HEADER, spectrumPixels, type Palette } from './draw';
import { makePeaks, type Decoded } from './engine';

let passed = 0;
const test = (name: string, f: () => void) => {
  try {
    f();
    passed++;
  } catch (e) {
    console.log(`FAIL ${name}: ${(e as Error).message}`);
    process.exitCode = 1;
  }
};

const R = 44100;
const sound = (ch: Float32Array[]): Decoded => ({ rate: R, ch, duration: ch[0].length / R, peaks: makePeaks(ch) });
const tone = (hz: number, seconds: number) => Float32Array.from({ length: Math.round(seconds * R) }, (_, i) => 0.8 * Math.sin((2 * Math.PI * hz * i) / R));
/** Grey, as loud as the number: a pixel's red is how loud it is. */
const colors = Array.from({ length: 256 }, (_, i) => [i, i, i] as [number, number, number]);
const clip: SoundTrack['clips'][number] = { id: 'c', src: '', at: 0, from: 0, to: 2 } as SoundTrack['clips'][number];
const view = { pps: 100, x0: 0 };
const pixels = (d: Decoded, scale: number, o: Partial<{ xa: number; xb: number; top: number; bottom: number }> = {}) => spectrumPixels({ view, clip, d, xa: 0, xb: 200, top: 16, bottom: 96, colors, ...o, scale });
/** The row a column is loudest in, as a share of the height. */
const loudest = (p: ReturnType<typeof pixels>, x: number) => {
  let best = 0;
  for (let y = 0; y < p.rows; y++) if (p.data[(y * p.cols + x) * 4] > p.data[(best * p.cols + x) * 4]) best = y;
  return best / p.rows;
};

test('the spectrogram covers the same place on every screen, with more rows on a dense one', () => {
  const d = sound([tone(1000, 2)]);
  const one = pixels(d, 1);
  for (const scale of [1, 1.25, 1.5, 2, 3]) {
    const p = pixels(d, scale);
    assert.deepEqual([p.x, p.y, p.w, p.h], [0, 16, 200, 80], `at ${scale}×`);
    assert.equal(p.cols, one.cols, `a column a pixel of the lane, at ${scale}×`);
    assert.equal(p.rows, Math.round(80 * scale), `rows at ${scale}×`);
    assert.equal(p.data.length, p.cols * p.rows * 4);
  }
});

test('a tone is at the same height at every density, and a higher one above it', () => {
  const low = sound([tone(300, 2)]);
  const high = sound([tone(5000, 2)]);
  const at = (d: Decoded, scale: number) => loudest(pixels(d, scale), 100);
  for (const scale of [1.5, 2, 3]) assert.ok(Math.abs(at(low, scale) - at(low, 1)) < 0.04, `300 Hz at ${scale}×: ${at(low, scale)} and ${at(low, 1)}`);
  assert.ok(at(high, 2) < at(low, 2), 'the top of the lane is the highest pitch');
});

test('a click shows at its moment, whatever the density and where the clip is cut off', () => {
  const ch = new Float32Array(2 * R);
  for (let i = 0; i < 40; i++) ch[Math.round(1.2 * R) + i] = i % 2 ? 0.9 : -0.9;
  const d = sound([ch]);
  const column = (p: ReturnType<typeof pixels>) => {
    let best = 0;
    let most = -1;
    for (let x = 0; x < p.cols; x++) {
      let sum = 0;
      for (let y = 0; y < p.rows; y++) sum += p.data[(y * p.cols + x) * 4];
      if (sum > most) [best, most] = [x, sum];
    }
    return p.x + best;
  };
  for (const scale of [1, 2]) assert.ok(Math.abs(column(pixels(d, scale)) - 120) <= 2, `at 120 px, ${scale}×: ${column(pixels(d, scale))}`);
  assert.ok(Math.abs(column(pixels(d, 2, { xa: 60.4 })) - 120) <= 2, 'the same when the lane starts later');
});

// ---- on a lane -----------------------------------------------------------------------------------------------------------

/** A canvas's context that only remembers what it was asked (drawLane reads nothing back but its scale and a text's width). */
function fakeContext(scale: number) {
  const calls: { name: string; args: unknown[] }[] = [];
  const known: Record<string, (...a: never[]) => unknown> = {
    getTransform: () => ({ a: scale, d: scale }),
    measureText: () => ({ width: 10 }),
    createImageData: ((w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) })) as never,
    getImageData: () => ({ data: new Uint8ClampedArray([120, 130, 140, 255]) }),
  };
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (t, k: string) => (k in t ? t[k] : (...args: unknown[]) => (calls.push({ name: k, args }), known[k]?.(...(args as never[])))),
    set: (t, k: string, v) => ((t[k] = v), true),
  });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, calls };
}
const sheets: { width: number; height: number; calls: ReturnType<typeof fakeContext>['calls'] }[] = [];
(globalThis as { document?: unknown }).document = {
  createElement: () => {
    const { ctx, calls } = fakeContext(1);
    const c = { width: 0, height: 0, calls, getContext: () => ctx };
    sheets.push(c);
    return c;
  },
};
const pal = Object.fromEntries(['accent', 'accentSoft', 'fg', 'fg2', 'fg3', 'bg', 'bg1', 'bg2', 'bg3', 'line', 'line2', 'warn', 'info', 'panel'].map((k) => [k, '#888888'])) as unknown as Palette;

test('a lane draws the spectrogram over the whole body of its clip, at any density', () => {
  const d = sound([tone(1000, 2)]);
  for (const scale of [1, 1.5, 2]) {
    const { ctx, calls } = fakeContext(scale);
    drawLane(ctx, { w: 400, h: 100, view, track: { id: 't', clips: [clip] }, get: () => d, pal, amp: 1, picked: null, mode: 'spectrum', effects: [] });
    const drawn = calls.filter((c) => c.name === 'drawImage');
    assert.equal(drawn.length, 1, `drawn once at ${scale}×`);
    const [sheet, x, y, w, h] = drawn[0].args as [(typeof sheets)[number], number, number, number, number];
    // In the lane's own pixels, which the canvas scales: from under the name bar to the lane's foot, the clip's whole width (2 s).
    assert.deepEqual([x, y, w, h], [0, 1 + HEADER, 200, 100 - 1 - (1 + HEADER)], `its place at ${scale}×`);
    assert.deepEqual([sheet.width, sheet.height], [200, Math.round(h * scale)], `as sharp as the screen at ${scale}×`);
    // Put straight on the lane's canvas it would ignore the scale and the clip's edges.
    assert.ok(!calls.some((c) => c.name === 'putImageData'), 'never put straight on the lane');
    assert.ok(sheet.calls.some((c) => c.name === 'putImageData'), 'put on a canvas of its own first');
  }
});

console.log(`${passed} passed${process.exitCode ? ', some failed' : ''}`);
