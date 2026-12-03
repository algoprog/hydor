// What the contrast checker works out (media-contrast.tsx): colours read from the ways they are written, WCAG 2.x's
// relative luminance and contrast ratio, its levels, and the nearest text colour that passes, found by making it lighter
// or darker in OKLCH (which keeps the hue as the eye sees it) or in HSL.

export type Rgb = [number, number, number];
export type Space = 'oklch' | 'hsl';

const NAMED: Record<string, string> = {
  black: '000000', white: 'ffffff', red: 'ff0000', green: '008000', blue: '0000ff', yellow: 'ffff00', orange: 'ffa500', purple: '800080',
  gray: '808080', grey: '808080', silver: 'c0c0c0', navy: '000080', teal: '008080', maroon: '800000', olive: '808000', lime: '00ff00',
  aqua: '00ffff', cyan: '00ffff', fuchsia: 'ff00ff', magenta: 'ff00ff', pink: 'ffc0cb', brown: 'a52a2a', gold: 'ffd700',
};

const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
const part = (s: string, full: number) => (s.endsWith('%') ? (parseFloat(s) / 100) * full : parseFloat(s));

/** A colour and how opaque it is: "#1d3557", "1d3557", "#abc", "#abcd", "rgb(…)", "hsl(…)", "oklch(…)", a basic name. */
export function parseColor(v: unknown): { rgb: Rgb; alpha: number } | null {
  if (typeof v !== 'string') return null;
  let s = v.trim().toLowerCase();
  if (NAMED[s]) s = `#${NAMED[s]}`;
  const hex = /^#?([0-9a-f]+)$/.exec(s)?.[1];
  if (hex && (hex.length === 6 || hex.length === 8 || (s.startsWith('#') && (hex.length === 3 || hex.length === 4)))) {
    const long = hex.length < 6 ? [...hex].map((c) => c + c).join('') : hex;
    const n = (i: number) => parseInt(long.slice(i, i + 2), 16);
    return { rgb: [n(0), n(2), n(4)], alpha: long.length === 8 ? n(6) / 255 : 1 };
  }
  const f = /^(rgba?|hsla?|oklch)\(\s*([^)]+?)\s*\)$/.exec(s);
  if (!f) return null;
  const a = f[2].split(/[\s,/]+/).filter(Boolean);
  if (a.length < 3 || a.slice(0, 4).some((x) => !/^-?(\d+\.?\d*|\.\d+)(%|deg)?$/.test(x))) return null;
  const alpha = a[3] === undefined ? 1 : clamp(part(a[3], 1));
  if (f[1].startsWith('rgb')) return { rgb: [0, 1, 2].map((i) => Math.round(clamp(part(a[i], 255), 0, 255))) as Rgb, alpha };
  if (f[1].startsWith('hsl')) return { rgb: hslToRgb([parseFloat(a[0]), clamp(parseFloat(a[1]) / 100), clamp(parseFloat(a[2]) / 100)]), alpha };
  return { rgb: oklchToRgb([clamp(part(a[0], 1)), Math.max(0, part(a[1], 0.4)), parseFloat(a[2])]), alpha };
}

export const toHex = (rgb: Rgb) => `#${rgb.map((x) => Math.round(clamp(x, 0, 255)).toString(16).padStart(2, '0')).join('')}`.toUpperCase();

/** A see-through colour as it looks over an opaque one. */
export const over = (top: Rgb, alpha: number, under: Rgb): Rgb => top.map((x, i) => Math.round(x * alpha + under[i] * (1 - alpha))) as Rgb;

const linear = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const gamma = (c: number) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

/** WCAG's relative luminance, 0 (black) to 1 (white). */
export const luminance = ([r, g, b]: Rgb) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);

/** WCAG's contrast ratio of two colours, 1 to 21. */
export function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** A ratio to two decimals, cut rather than rounded, so that 4.499 is never written as the 4.5 it does not reach. */
export const shownRatio = (r: number) => Math.floor(r * 100 + 1e-7) / 100;

export const LEVELS = [
  { id: 'aa', need: 4.5 },
  { id: 'aa-large', need: 3 },
  { id: 'aaa', need: 7 },
  { id: 'aaa-large', need: 4.5 },
  { id: 'ui', need: 3 },
] as const;
export type LevelId = (typeof LEVELS)[number]['id'];

export function rgbToHsl([r, g, b]: Rgb): [number, number, number] {
  const [x, y, z] = [r / 255, g / 255, b / 255];
  const max = Math.max(x, y, z);
  const min = Math.min(x, y, z);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === x ? (y - z) / d + (y < z ? 6 : 0) : max === y ? (z - x) / d + 2 : (x - y) / d + 4;
  return [h * 60, s, l];
}

export function hslToRgb([h, s, l]: [number, number, number]): Rgb {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + (((h % 360) + 360) % 360) / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return [f(0), f(8), f(4)];
}

/** Björn Ottosson's OKLab, as OKLCH: lightness 0–1, chroma, hue in degrees. */
export function rgbToOklch([r, g, b]: Rgb): [number, number, number] {
  const [x, y, z] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122214708 * x + 0.5363325363 * y + 0.0514459929 * z);
  const m = Math.cbrt(0.2119034982 * x + 0.6806995451 * y + 0.1073969566 * z);
  const s = Math.cbrt(0.0883024619 * x + 0.2817188376 * y + 0.6299787005 * z);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}

function oklchLinear([L, C, H]: [number, number, number]): [number, number, number] {
  const A = C * Math.cos((H * Math.PI) / 180);
  const B = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}

/** An OKLCH colour as sRGB; one outside it keeps its lightness and hue and gives up chroma until it is inside. */
export function oklchToRgb([L, C, H]: [number, number, number]): Rgb {
  const inside = (v: number[]) => v.every((x) => x >= -1e-4 && x <= 1 + 1e-4);
  let lin = oklchLinear([L, C, H]);
  if (!inside(lin)) {
    let lo = 0;
    let hi = C;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inside(oklchLinear([L, mid, H]))) lo = mid;
      else hi = mid;
    }
    lin = oklchLinear([L, lo, H]);
  }
  return lin.map((x) => Math.round(clamp(gamma(clamp(x)), 0, 255))) as Rgb;
}

/**
 * The nearest colour to `text` that reaches `need` against `bg`, made lighter or darker (`way`) in `space`, hue and
 * saturation kept: the first step of lightness, from its own towards white or black, that passes. Null when even the end
 * does not.
 */
export function nearestPassing(text: Rgb, bg: Rgb, need: number, way: 'lighter' | 'darker', space: Space = 'oklch'): Rgb | null {
  if (contrast(text, bg) >= need) {
    // It passes as it is: nothing to move.
    return text;
  }
  const lch = space === 'oklch' ? rgbToOklch(text) : null;
  const hsl = space === 'hsl' ? rgbToHsl(text) : null;
  const from = lch ? lch[0] : hsl![2];
  const end = way === 'lighter' ? 1 : 0;
  const step = way === 'lighter' ? 0.001 : -0.001;
  const at = (l: number): Rgb => (lch ? oklchToRgb([l, lch[1], lch[2]]) : hslToRgb([hsl![0], hsl![1], l]));
  for (let l = from + step; way === 'lighter' ? l < end : l > end; l += step) {
    const c = at(l);
    if (contrast(c, bg) >= need) return c;
  }
  const last: Rgb = way === 'lighter' ? [255, 255, 255] : [0, 0, 0];
  return contrast(last, bg) >= need ? last : null;
}
