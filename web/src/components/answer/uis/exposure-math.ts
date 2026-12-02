// The arithmetic of the exposure calculator (media-exposure.tsx): apertures, shutter speeds and ISO as steps of a third of
// a stop, so settings that give the same exposure come out exactly the same; the exposure value; an ND filter; and the
// longest shutter before stars trail (the 500 rule and the simplified NPF rule). Pure, so a script tests it
// (exposure-math-test.ts).

/** f-numbers as cameras write them, by thirds of a stop from f/1: step i is f/2^(i/6). */
export const APERTURES = ['1', '1.1', '1.2', '1.4', '1.6', '1.8', '2', '2.2', '2.5', '2.8', '3.2', '3.5', '4', '4.5', '5', '5.6', '6.3', '7.1', '8', '9', '10', '11', '13', '14', '16', '18', '20', '22', '25', '29', '32', '36', '40', '45', '51', '57', '64'];
/** Shutter speeds as cameras write them, from 1/8000 s to 30 s: step s is 2^(s/3) seconds. */
const SHUTTERS = ['1/8000', '1/6400', '1/5000', '1/4000', '1/3200', '1/2500', '1/2000', '1/1600', '1/1250', '1/1000', '1/800', '1/640', '1/500', '1/400', '1/320', '1/250', '1/200', '1/160', '1/125', '1/100', '1/80', '1/60', '1/50', '1/40', '1/30', '1/25', '1/20', '1/15', '1/13', '1/10', '1/8', '1/6', '1/5', '1/4', '0.3', '0.4', '0.5', '0.6', '0.8', '1', '1.3', '1.6', '2', '2.5', '3.2', '4', '5', '6', '8', '10', '13', '15', '20', '25', '30'];
/** ISO as cameras write it, from 50 to 409600: step o is 100·2^(o/3). */
const ISOS = ['50', '64', '80', '100', '125', '160', '200', '250', '320', '400', '500', '640', '800', '1000', '1250', '1600', '2000', '2500', '3200', '4000', '5000', '6400', '8000', '10000', '12800', '16000', '20000', '25600', '32000', '40000', '51200', '64000', '80000', '102400', '128000', '160000', '204800', '256000', '320000', '409600'];

export const RANGE = {
  aperture: [0, APERTURES.length - 1],
  shutter: [-39, 33],
  iso: [-3, ISOS.length - 4],
} as const;
export type Part = keyof typeof RANGE;
export const clampStep = (part: Part, v: number) => Math.min(RANGE[part][1], Math.max(RANGE[part][0], Math.round(v)));

export const fNumber = (i: number) => 2 ** (i / 6);
export const apertureText = (i: number) => `f/${APERTURES[clampStep('aperture', i)]}`;
export const isoText = (o: number) => ISOS[clampStep('iso', o) + 3];
export const isoValue = (o: number) => 100 * 2 ** (o / 3);

/** Past 30 s, the times as photographers count on, by thirds: step 16 is the first. */
const LONG = [40, 50, 60, 80, 100, 120, 160, 200, 240, 320, 400, 480, 640, 800, 960, 1280, 1600, 1920];

/** A step's seconds: 2^(s/3), and past 30 s the round times counted on (40 s, 1 min, 2 min, 4 min). */
export const shutterSeconds = (s: number) => (s > 15 ? LONG[Math.min(LONG.length, s - 15) - 1] : 2 ** (s / 3));

/** A time in seconds, minutes or hours: "0.4 s", "25 s", "2 min 8 s", "1 h 20 min". */
export function durationText(t: number): string {
  if (!Number.isFinite(t) || t <= 0) return '';
  if (t < 0.29) return `1/${Math.round(1 / t)} s`;
  if (t < 10) return `${Number(t.toFixed(1))} s`;
  const s = Math.round(t);
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`;
  const m = Math.round(s / 60);
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
}

export const shutterText = (s: number) => (s >= -39 && s <= 15 ? `${SHUTTERS[s + 39]} s` : durationText(shutterSeconds(s)));

export const apertureStep = (n: number | null): number | null => (n === null || !(n > 0) ? null : clampStep('aperture', 6 * Math.log2(n)));
export const isoStep = (n: number | null): number | null => (n === null || !(n > 0) ? null : clampStep('iso', 3 * Math.log2(n / 100)));
export const shutterStep = (t: number | null): number | null => (t === null || !(t > 0) ? null : clampStep('shutter', t > 30 ? 15 + 3 * Math.log2(t / 30) : 3 * Math.log2(t)));
/** The longest step that is no longer than `t` seconds (a hair over is let through: 13.9 s may be 13). */
export function shutterAtMost(t: number): number {
  let s = RANGE.shutter[0] as number;
  while (s < RANGE.shutter[1] && shutterSeconds(s + 1) <= t * 1.04) s++;
  return s;
}

/** A shutter speed as agents write it: "1/250", "20s", '0.5"', "2 min", 30. */
export function readShutter(v: unknown): number | null {
  if (typeof v === 'number') return v > 0 && Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const m = /^\s*(\d*\.?\d+)\s*(?:\/\s*(\d*\.?\d+))?\s*(s|sec|secs|seconds?|"|″|m|min|mins|minutes?)?\s*$/i.exec(v);
  if (!m) return null;
  let t = Number(m[1]);
  if (m[2]) t /= Number(m[2]);
  if (/^m/i.test(m[3] ?? '')) t *= 60;
  return t > 0 && Number.isFinite(t) ? t : null;
}

/** The exposure value at ISO 100 of settings in steps: higher is brighter light. */
export const ev100 = (aperture: number, shutter: number, iso: number) => (aperture - shutter - iso) / 3;

/** Whether `a`'s settings give a brighter picture than `b`'s, in stops. */
export const stopsBrighter = (a: [number, number, number], b: [number, number, number]) => ev100(...b) - ev100(...a);

export const SENSORS = {
  'full-frame': { label: 'Full frame', w: 36, h: 24 },
  'aps-c': { label: 'APS-C', w: 23.5, h: 15.6 },
  'aps-c-canon': { label: 'APS-C (Canon)', w: 22.3, h: 14.9 },
  'micro-four-thirds': { label: 'Micro Four Thirds', w: 17.3, h: 13 },
  '1-inch': { label: '1″', w: 13.2, h: 8.8 },
  'medium-format': { label: '44 × 33 mm', w: 43.8, h: 32.9 },
} as const;
export type Sensor = keyof typeof SENSORS;

export function sensorOf(v: unknown): Sensor {
  const s = String(v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (/canon/.test(s)) return 'aps-c-canon';
  if (/apsc|dx|crop/.test(s)) return 'aps-c';
  if (/four|m43|mft/.test(s)) return 'micro-four-thirds';
  if (/^1(inch|in)?$/.test(s)) return '1-inch';
  if (/medium|44x33|gfx/.test(s)) return 'medium-format';
  return 'full-frame';
}

export const cropFactor = (sensor: Sensor) => Math.hypot(36, 24) / Math.hypot(SENSORS[sensor].w, SENSORS[sensor].h);
/** The distance between two pixels' middles, in µm. */
export const pixelPitch = (sensor: Sensor, megapixels: number) => (SENSORS[sensor].w * 1000) / Math.sqrt((megapixels * 1e6 * SENSORS[sensor].w) / SENSORS[sensor].h);

/** The 500 rule: 500 over the focal length as full frame would see it, in seconds. */
export const rule500 = (focal: number, sensor: Sensor) => 500 / (focal * cropFactor(sensor));
/** The simplified NPF rule: (35 N + 30 p) / (f cos δ) seconds, with the f-number, the pixel pitch in µm and the focal length in mm. */
export const ruleNpf = (focal: number, n: number, pitch: number, declination = 0) => (35 * n + 30 * pitch) / (focal * Math.cos((Math.min(85, Math.abs(declination)) * Math.PI) / 180));
