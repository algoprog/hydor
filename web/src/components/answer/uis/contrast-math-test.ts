// Script test for what the contrast checker works out (contrast-math.ts): reading colours, WCAG ratios against known
// values, OKLCH and HSL there and back, and the nearest passing colour. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/answer/uis/contrast-math-test.ts && node dist/dev/contrast-math-test.js
import assert from 'node:assert/strict';
import { contrast, hslToRgb, nearestPassing, oklchToRgb, over, parseColor, rgbToHsl, rgbToOklch, shownRatio, toHex, type Rgb, type Space } from './contrast-math';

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
const rgb = (s: string) => parseColor(s)!.rgb;
const white: Rgb = [255, 255, 255];
const black: Rgb = [0, 0, 0];

test('colours as they are written', () => {
  assert.deepEqual(rgb('#1d3557'), [29, 53, 87]);
  assert.deepEqual(rgb('1D3557'), [29, 53, 87]);
  assert.deepEqual(rgb('#abc'), [170, 187, 204]);
  assert.equal(parseColor('#00000080')!.alpha.toFixed(2), '0.50');
  assert.deepEqual(rgb('rgb(29, 53, 87)'), [29, 53, 87]);
  assert.deepEqual(parseColor('rgba(0 0 0 / 40%)'), { rgb: [0, 0, 0], alpha: 0.4 });
  assert.deepEqual(rgb('hsl(0, 100%, 50%)'), [255, 0, 0]);
  assert.deepEqual(rgb('oklch(62.8% 0.2577 29.23)'), [255, 0, 0]);
  assert.deepEqual(rgb('White'), white);
  assert.equal(parseColor('#12'), null);
  assert.equal(parseColor('abc'), null, 'three letters without # are a word');
  assert.equal(parseColor('bluish'), null);
  assert.equal(parseColor('rgb(a, b, c)'), null);
  assert.deepEqual(over(black, 0.5, white), [128, 128, 128]);
});

test('WCAG ratios', () => {
  assert.equal(contrast(black, white), 21);
  assert.equal(contrast(white, white), 1);
  // Known values: #767676 is the lightest grey that passes AA on white; #777777 just misses it.
  assert.equal(shownRatio(contrast(rgb('#767676'), white)), 4.54);
  assert.equal(shownRatio(contrast(rgb('#777777'), white)), 4.47);
  assert.equal(shownRatio(contrast(rgb('#0000ff'), white)), 8.59);
  assert.equal(shownRatio(contrast(rgb('#ff0000'), white)), 3.99);
  assert.equal(shownRatio(4.499999), 4.49);
  assert.equal(shownRatio(4.5), 4.5);
});

test('HSL and OKLCH there and back', () => {
  for (const hex of ['#1D3557', '#E4572E', '#8DA9C4', '#00FF00', '#7F7F7F', '#000000', '#FFFFFF']) {
    assert.equal(toHex(hslToRgb(rgbToHsl(rgb(hex)))), hex);
    assert.equal(toHex(oklchToRgb(rgbToOklch(rgb(hex)))), hex);
  }
  const [L, C, H] = rgbToOklch(rgb('#ff0000'));
  assert.ok(Math.abs(L - 0.628) < 0.001 && Math.abs(C - 0.2577) < 0.001 && Math.abs(H - 29.23) < 0.1);
  const out = oklchToRgb([0.9, 0.4, 29]);
  assert.ok(out.every((x) => x >= 0 && x <= 255), 'brought into sRGB');
});

test('the nearest colour that passes', () => {
  for (const space of ['oklch', 'hsl'] as Space[]) {
    const d = nearestPassing(rgb('#E4572E'), white, 4.5, 'darker', space)!;
    assert.ok(contrast(d, white) >= 4.5 && contrast(d, white) < 4.7, `${space}: just past it (${contrast(d, white)})`);
    assert.equal(nearestPassing(rgb('#E4572E'), white, 4.5, 'lighter', space), null, 'nothing lighter passes on white');
    // On a mid grey, either way may work for 3:1.
    const up = nearestPassing(rgb('#808080'), rgb('#555555'), 3, 'lighter', space)!;
    assert.ok(contrast(up, rgb('#555555')) >= 3);
    // A text darker than its background made lighter must cross it.
    const cross = nearestPassing(rgb('#333333'), rgb('#444444'), 4.5, 'lighter', space)!;
    assert.ok(cross[0] > 0x44 && contrast(cross, rgb('#444444')) >= 4.5);
  }
  assert.deepEqual(nearestPassing(black, white, 7, 'darker'), black, 'passes as it is');
  assert.deepEqual(nearestPassing(rgb('#999999'), black, 21, 'lighter'), white, 'only the end');
});

console.log(`${passed}/${total} passed`);
