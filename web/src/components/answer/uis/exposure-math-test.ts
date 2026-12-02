// Script test for the exposure calculator's arithmetic (exposure-math.ts): steps and the names cameras give them, the
// exposure value, equivalent settings, the star rules.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/exposure-math-test.ts && node dist/dev/exposure-math-test.js
import assert from 'node:assert/strict';
import { apertureStep, apertureText, cropFactor, durationText, ev100, isoStep, isoText, pixelPitch, readShutter, rule500, ruleNpf, sensorOf, shutterAtMost, shutterSeconds, shutterStep, shutterText } from './exposure-math';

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

test('the settings cameras write are found again', () => {
  for (const f of ['1.4', '1.8', '2', '2.8', '3.5', '4', '5.6', '6.3', '8', '11', '13', '16', '22']) assert.equal(apertureText(apertureStep(Number(f))!), `f/${f}`);
  for (const t of ['1/8000', '1/4000', '1/1000', '1/500', '1/250', '1/125', '1/60', '1/30', '1/15', '1/8', '1/4', '0.5', '1', '2', '4', '8', '15', '20', '25', '30']) assert.equal(shutterText(shutterStep(readShutter(t))!), `${t} s`);
  for (const i of [50, 100, 200, 400, 800, 1600, 3200, 6400, 12800, 25600]) assert.equal(isoText(isoStep(i)!), String(i));
  assert.equal(readShutter('20s'), 20);
  assert.equal(readShutter('2 min'), 120);
  assert.equal(readShutter('0.5"'), 0.5);
  assert.equal(readShutter('soon'), null);
  assert.equal(shutterText(18), '1 min');
  assert.equal(shutterText(16), '40 s');
  assert.equal(shutterText(22), '2 min 40 s');
  for (const t of [40, 60, 120, 240, 960]) assert.equal(shutterSeconds(shutterStep(t)!), t);
  assert.equal(durationText(128), '2 min 8 s');
});

test('the exposure value', () => {
  // Sunny 16: f/16 at 1/100 s and ISO 100 is about EV 15.
  const sunny = ev100(apertureStep(16)!, shutterStep(1 / 100)!, isoStep(100)!);
  assert.ok(Math.abs(sunny - 14.67) < 0.05, String(sunny));
  const night = ev100(apertureStep(2.8)!, shutterStep(20)!, isoStep(3200)!);
  assert.ok(Math.abs(night + 6.33) < 0.05, String(night));
});

test('the star rules', () => {
  assert.equal(sensorOf('APS-C'), 'aps-c');
  assert.equal(sensorOf('Micro Four Thirds'), 'micro-four-thirds');
  assert.equal(sensorOf(undefined), 'full-frame');
  assert.equal(Math.round(cropFactor('aps-c') * 10) / 10, 1.5);
  assert.equal(rule500(20, 'full-frame'), 25);
  assert.ok(Math.abs(pixelPitch('full-frame', 24) - 6) < 0.01);
  assert.ok(Math.abs(ruleNpf(20, 2.8, 6) - 13.9) < 0.01);
  assert.ok(ruleNpf(20, 2.8, 6, 60) > 27.7);
  assert.ok(shutterSeconds(shutterAtMost(13.9)) <= 13.9 * 1.04);
  assert.equal(shutterText(shutterAtMost(13.9)), '13 s');
});

console.log(`${passed}/${total}`);
