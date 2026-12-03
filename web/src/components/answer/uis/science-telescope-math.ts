// What the telescope calculator (science-telescope.tsx) works out itself: a telescope's magnifications, fields and
// limits, and what a camera sees through it. No React here, so it is tested as it is (science-telescope-math-test.ts).

/** The full Moon's average width in the sky, in degrees. */
export const MOON_DEGREES = 0.52;
/** The widest exit pupil a young eye can use, in mm, and the narrowest that still gives a usable image. */
export const WIDEST_PUPIL = 7;
export const NARROWEST_PUPIL = 0.5;

export interface Scope {
  /** Aperture and focal length in mm. */
  aperture: number;
  focal: number;
}

/** A telescope from its aperture and either its focal length or its focal ratio (f/12 is 12); null when neither is there. */
export function scopeOf(aperture: number | null, focal: number | null, ratio: number | null): Scope | null {
  if (!aperture || aperture <= 0) return null;
  if (focal && focal > 0) return { aperture, focal };
  if (ratio && ratio > 0) return { aperture, focal: aperture * ratio };
  return null;
}

export const focalRatio = (s: Scope) => s.focal / s.aperture;

export interface Limits {
  /** The lowest magnification that does not waste light (a 7 mm exit pupil), and the highest that shows more (twice the aperture in mm). */
  lowest: number;
  highest: number;
  /** The smallest double stars it splits, in arcseconds: Dawes' and Rayleigh's limits. */
  dawes: number;
  rayleigh: number;
  /** The faintest star a good eye sees through it under a dark sky (about 7.7 + 5 log₁₀ of the aperture in cm). */
  limitingMagnitude: number;
  /** The light it gathers compared with the eye's 7 mm pupil. */
  lightGain: number;
}

export function limits(s: Scope): Limits {
  return {
    lowest: s.aperture / WIDEST_PUPIL,
    highest: 2 * s.aperture,
    dawes: 116 / s.aperture,
    rayleigh: 138 / s.aperture,
    limitingMagnitude: 7.7 + 5 * Math.log10(s.aperture / 10),
    lightGain: (s.aperture / WIDEST_PUPIL) ** 2,
  };
}

export type Verdict = 'ok' | 'too-high' | 'too-low' | 'wasted-light' | 'too-dim';

export interface View {
  /** The eyepiece's focal length and apparent field (degrees) and the multiplier in front of it (1 without a Barlow). */
  eyepiece: number;
  apparent: number;
  factor: number;
  magnification: number;
  /** The true field in degrees: the apparent field divided by the magnification. */
  field: number;
  /** The beam leaving the eyepiece, in mm. */
  exitPupil: number;
  /** What is wrong with it, if anything. */
  verdict: Verdict;
}

/** What an eyepiece shows (with a Barlow or reducer of this factor in front of it). */
export function view(s: Scope, eyepiece: number, apparent: number, factor = 1): View {
  const magnification = (s.focal * factor) / eyepiece;
  const exitPupil = s.aperture / magnification;
  const l = limits(s);
  const verdict: Verdict = magnification > l.highest ? 'too-high' : exitPupil < NARROWEST_PUPIL ? 'too-dim' : exitPupil > WIDEST_PUPIL ? 'wasted-light' : magnification < l.lowest ? 'too-low' : 'ok';
  return { eyepiece, apparent, factor, magnification, field: apparent / magnification, exitPupil, verdict };
}

export type Sampling = 'under' | 'good' | 'over';

export interface Shot {
  /** The sensor's field in degrees, across and down, and the diagonal. */
  width: number;
  height: number;
  diagonal: number;
  /** Arcseconds each pixel covers. */
  scale: number;
  /** How many pixels the seeing's width covers. */
  pixelsPerSeeing: number | null;
  sampling: Sampling | null;
  /** The pixel scale that samples the seeing well: a third to a half of it. */
  idealScale: [number, number] | null;
}

/** What a camera records at the telescope's focal length (times a reducer's or Barlow's factor). */
export function shot(s: Scope, factor: number, sensorW: number, sensorH: number, pixelUm: number, seeing: number | null): Shot {
  const f = s.focal * factor;
  const deg = (mm: number) => (2 * Math.atan(mm / (2 * f)) * 180) / Math.PI;
  const scale = (206.265 * pixelUm) / f;
  const ratio = seeing && seeing > 0 ? seeing / scale : null;
  return {
    width: deg(sensorW),
    height: deg(sensorH),
    diagonal: deg(Math.hypot(sensorW, sensorH)),
    scale,
    pixelsPerSeeing: ratio,
    // Two pixels across the seeing's width is the least; more than about three and a half only spreads the light.
    sampling: ratio === null ? null : ratio < 2 ? 'under' : ratio <= 3.5 ? 'good' : 'over',
    idealScale: seeing && seeing > 0 ? [seeing / 3.5, seeing / 2] : null,
  };
}

/** A field in degrees as degrees and minutes of arc: 0.83° is "0°50′"; under a degree, minutes alone. */
export function degMinutes(deg: number): { d: number; m: number } {
  let d = Math.floor(deg);
  let m = Math.round((deg - d) * 60);
  if (m === 60) {
    d += 1;
    m = 0;
  }
  return { d, m };
}
