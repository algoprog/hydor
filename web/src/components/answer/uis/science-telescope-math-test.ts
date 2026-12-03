// Script test for the telescope calculator's formulas (science-telescope-math.ts), with a 127 mm f/12 Maksutov-Cassegrain
// (focal length 1500 mm) as the example. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/science-telescope-math-test.ts && node dist/dev/science-telescope-math-test.js
import assert from 'node:assert/strict';
import { degMinutes, focalRatio, limits, MOON_DEGREES, scopeOf, shot, view } from './science-telescope-math';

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
const near = (a: number, b: number, tol: number) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

const mak = { aperture: 127, focal: 1500 };

test('the telescope from its aperture and a focal length or a ratio', () => {
  assert.deepEqual(scopeOf(127, 1500, null), mak);
  assert.deepEqual(scopeOf(200, null, 6), { aperture: 200, focal: 1200 });
  assert.deepEqual(scopeOf(200, 1000, 6), { aperture: 200, focal: 1000 });
  assert.equal(scopeOf(null, 1000, null), null);
  assert.equal(scopeOf(127, null, null), null);
  near(focalRatio(mak), 11.81, 0.01);
  near(focalRatio({ aperture: 200, focal: 1000 }), 5, 1e-9);
});

test('limits of a 127 mm telescope', () => {
  const l = limits(mak);
  near(l.lowest, 18.14, 0.01);
  assert.equal(l.highest, 254);
  near(l.dawes, 0.913, 0.001);
  near(l.rayleigh, 1.087, 0.001);
  near(l.limitingMagnitude, 13.2, 0.05);
  near(l.lightGain, 329, 1);
  // Dawes' limit for a 100 mm telescope is 1.16″; for 200 mm 0.58″.
  near(limits({ aperture: 100, focal: 900 }).dawes, 1.16, 1e-9);
  near(limits({ aperture: 200, focal: 1000 }).dawes, 0.58, 1e-9);
});

test('the 25 mm Plössl: magnification, field, exit pupil', () => {
  const v = view(mak, 25, 50);
  assert.equal(v.magnification, 60);
  near(v.field, 0.833, 0.001);
  near(v.exitPupil, 2.117, 0.001);
  assert.equal(v.verdict, 'ok');
});

test('the 10 mm Plössl alone and with a 2× Barlow', () => {
  const a = view(mak, 10, 50);
  assert.equal(a.magnification, 150);
  near(a.field, 0.333, 0.001);
  near(a.exitPupil, 0.847, 0.001);
  assert.equal(a.verdict, 'ok');
  const b = view(mak, 10, 50, 2);
  assert.equal(b.magnification, 300);
  near(b.field, 0.1667, 0.0001);
  near(b.exitPupil, 0.4233, 0.0001);
  // Above twice the aperture in mm (254×), and the beam is under half a millimetre: flagged as too high.
  assert.equal(b.verdict, 'too-high');
  assert.equal(view(mak, 25, 50, 2).verdict, 'ok');
});

test('too low, a wasted beam and too dim', () => {
  // A 40 mm eyepiece in an f/4 scope of 100 mm: 10×, a 10 mm pupil: wider than the eye can take.
  assert.equal(view({ aperture: 100, focal: 400 }, 40, 50).verdict, 'wasted-light');
  assert.equal(view({ aperture: 100, focal: 400 }, 40, 50).magnification, 10);
  // 15× in a 127 mm scope has a 8.5 mm pupil: wasted light; 19× is just above the lowest useful.
  assert.equal(view(mak, 100, 50).verdict, 'wasted-light');
  assert.equal(view(mak, 78, 50).verdict, 'ok');
  // The exit pupil between 7 mm and the lowest useful magnification cannot differ: they are the same limit.
  assert.equal(view(mak, 5, 50).verdict, 'too-high');
  // A small scope at its 2× limit with a tiny pupil is flagged high first.
  assert.equal(view({ aperture: 60, focal: 700 }, 4, 50).verdict, 'too-high');
});

test('a camera: field, image scale and sampling for the seeing', () => {
  // A 19.1 × 13.0 mm sensor with 4.63 µm pixels (a ZWO ASI294MC) at 1500 mm.
  const s = shot(mak, 1, 19.1, 13, 4.63, 3);
  near(s.scale, 0.6367, 0.001);
  near(s.width, 0.7295, 0.001);
  near(s.height, 0.4965, 0.001);
  near(s.diagonal, 0.8824, 0.001);
  near(s.pixelsPerSeeing as number, 4.71, 0.01);
  assert.equal(s.sampling, 'over');
  // With a 0.63× reducer the scale grows to 1.01″/px and 3″ seeing is sampled well.
  const r = shot(mak, 0.63, 19.1, 13, 4.63, 3);
  near(r.scale, 1.0106, 0.001);
  assert.equal(r.sampling, 'good');
  // A larger pixel under good seeing is undersampled.
  assert.equal(shot(mak, 1, 6.2, 4.6, 14, 3).sampling, 'under');
  near(shot(mak, 1, 6.2, 4.6, 14, 3).pixelsPerSeeing as number, 3 / ((206.265 * 14) / 1500), 1e-9);
  assert.equal(shot(mak, 1, 6.2, 4.6, 9, 3).sampling, 'good');
  assert.equal(shot(mak, 1, 6.2, 4.6, 9, null).sampling, null);
  const ideal = shot(mak, 1, 19.1, 13, 4.63, 3).idealScale as [number, number];
  near(ideal[0], 0.857, 0.001);
  near(ideal[1], 1.5, 1e-9);
});

test('the Moon against the fields', () => {
  assert.ok(view(mak, 25, 50).field > MOON_DEGREES);
  assert.ok(view(mak, 10, 50).field < MOON_DEGREES);
  assert.deepEqual(degMinutes(0.8333), { d: 0, m: 50 });
  assert.deepEqual(degMinutes(1.9999), { d: 2, m: 0 });
  assert.deepEqual(degMinutes(1.5), { d: 1, m: 30 });
});

console.log(`${passed}/${total} passed`);
if (passed !== total) process.exitCode = 1;
