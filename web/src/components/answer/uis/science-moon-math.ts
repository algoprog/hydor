// What the moon-phases UI (science-moon.tsx) works out itself: the Moon's place in the sky (the main terms of Meeus's
// lunar theory, Astronomical Algorithms ch. 47), its phase and illumination (ch. 48), the instants of new moon, first
// quarter, full moon and last quarter (ch. 49), and moonrise and moonset at a place. No React here, so it is tested
// as it is (science-moon-math-test.ts). The positions are good to about 0.02° (moonrise and moonset to a few minutes).
import { addDays, dayNumber, midnight, sunPosition } from './science-math';

const RAD = Math.PI / 180;
const DAY = 86_400_000;
const mod = (x: number, m: number) => ((x % m) + m) % m;
const sin = (deg: number) => Math.sin(deg * RAD);
const cos = (deg: number) => Math.cos(deg * RAD);

const jd = (ms: number) => ms / DAY + 2440587.5;
/** Dynamical time minus universal time, in seconds: about 69 s in 2026, growing a little each year (good to a few seconds). */
export function deltaT(ms: number): number {
  const y = 1970 + ms / (365.2425 * DAY);
  return Math.max(0, 69.2 + (y - 2026) * (y < 2026 ? 0.7 : 0.4));
}
const centuries = (ms: number) => (jd(ms) + deltaT(ms) / 86400 - 2451545) / 36525;

// ---- the Moon's place -------------------------------------------------------------------------------------------------

// Columns: D, M, M', F, then the term's size in longitude (1e-6 degrees) and distance (1e-3 km). Meeus Table 47.A.
const LR: [number, number, number, number, number, number][] = [
  [0, 0, 1, 0, 6288774, -20905355],
  [2, 0, -1, 0, 1274027, -3699111],
  [2, 0, 0, 0, 658314, -2955968],
  [0, 0, 2, 0, 213618, -569925],
  [0, 1, 0, 0, -185116, 48888],
  [0, 0, 0, 2, -114332, -3149],
  [2, 0, -2, 0, 58793, 246158],
  [2, -1, -1, 0, 57066, -152138],
  [2, 0, 1, 0, 53322, -170733],
  [2, -1, 0, 0, 45758, -204586],
  [0, 1, -1, 0, -40923, -129620],
  [1, 0, 0, 0, -34720, 108743],
  [0, 1, 1, 0, -30383, 104755],
  [2, 0, 0, -2, 15327, 10321],
  [0, 0, 1, 2, -12528, 0],
  [0, 0, 1, -2, 10980, 79661],
  [4, 0, -1, 0, 10675, -34782],
  [0, 0, 3, 0, 10034, -23210],
  [4, 0, -2, 0, 8548, -21636],
  [2, 1, -1, 0, -7888, 24208],
  [2, 1, 0, 0, -6766, 30824],
  [1, 0, -1, 0, -5163, -8379],
  [1, 1, 0, 0, 4987, -16675],
  [2, -1, 1, 0, 4036, -12831],
  [2, 0, 2, 0, 3994, -10445],
  [4, 0, 0, 0, 3861, -11650],
  [2, 0, -3, 0, 3665, 14403],
  [0, 1, -2, 0, -2689, -7003],
  [2, 0, -1, 2, -2602, 0],
  [2, -1, -2, 0, 2390, 10056],
  [1, 0, 1, 0, -2348, 6322],
  [2, -2, 0, 0, 2236, -9884],
  [0, 1, 2, 0, -2120, 5751],
  [0, 2, 0, 0, -2069, 0],
  [2, -2, -1, 0, 2048, -4950],
  [2, 0, 1, -2, -1773, 4130],
  [2, 0, 0, 2, -1595, 0],
  [4, -1, -1, 0, 1215, -3958],
  [0, 0, 2, 2, -1110, 0],
  [3, 0, -1, 0, -892, 3258],
  [2, 1, 1, 0, -810, 2616],
  [4, -1, -2, 0, 759, -1897],
  [0, 2, -1, 0, -713, -2117],
  [2, 2, -1, 0, -700, 2354],
  [2, 1, -2, 0, 691, 0],
  [2, -1, 0, -2, 596, 0],
  [4, 0, 1, 0, 549, -1423],
  [0, 0, 4, 0, 537, -1117],
  [4, -1, 0, 0, 520, -1571],
  [1, 0, -2, 0, -487, -1739],
];
// Columns: D, M, M', F, then the term's size in latitude (1e-6 degrees). Meeus Table 47.B.
const B: [number, number, number, number, number][] = [
  [0, 0, 0, 1, 5128122],
  [0, 0, 1, 1, 280602],
  [0, 0, 1, -1, 277693],
  [2, 0, 0, -1, 173237],
  [2, 0, -1, 1, 55413],
  [2, 0, -1, -1, 46271],
  [2, 0, 0, 1, 32573],
  [0, 0, 2, 1, 17198],
  [2, 0, 1, -1, 9266],
  [0, 0, 2, -1, 8822],
  [2, -1, 0, -1, 8216],
  [2, 0, -2, -1, 4324],
  [2, 0, 1, 1, 4200],
  [2, 1, 0, -1, -3359],
  [2, -1, -1, 1, 2463],
  [2, -1, 0, 1, 2211],
  [2, -1, -1, -1, 2065],
  [0, 1, -1, -1, -1870],
  [4, 0, -1, -1, 1828],
  [0, 1, 0, 1, -1794],
  [0, 0, 0, 3, -1749],
  [0, 1, -1, 1, -1565],
  [1, 0, 0, 1, -1491],
  [0, 1, 1, 1, -1475],
  [0, 1, 1, -1, -1410],
  [0, 1, 0, -1, -1344],
  [1, 0, 0, -1, -1335],
  [0, 0, 3, 1, 1107],
  [4, 0, 0, -1, 1021],
  [4, 0, -1, 1, 833],
];

export interface MoonPlace {
  /** Ecliptic longitude and latitude in degrees, the distance in km. */
  lon: number;
  lat: number;
  dist: number;
  /** Right ascension (degrees, 0 to 360) and declination (degrees). */
  ra: number;
  dec: number;
}

const obliquity = (T: number) => 23.439291111 - 0.0130041667 * T - 0.00000016389 * T * T + 0.0000005036 * T * T * T;

function equatorial(lon: number, lat: number, T: number): { ra: number; dec: number } {
  const e = obliquity(T);
  const ra = mod(Math.atan2(sin(lon) * cos(e) - Math.tan(lat * RAD) * sin(e), cos(lon)) / RAD, 360);
  const dec = Math.asin(sin(lat) * cos(e) + cos(lat) * sin(e) * sin(lon)) / RAD;
  return { ra, dec };
}

/** The Moon's apparent geocentric place at an instant (UT, in milliseconds). */
export function moonPlace(ms: number): MoonPlace {
  const T = centuries(ms);
  const T2 = T * T;
  const T3 = T2 * T;
  const T4 = T3 * T;
  const Lp = mod(218.3164477 + 481267.88123421 * T - 0.0015786 * T2 + T3 / 538841 - T4 / 65194000, 360);
  const D = mod(297.8501921 + 445267.1114034 * T - 0.0018819 * T2 + T3 / 545868 - T4 / 113065000, 360);
  const M = mod(357.5291092 + 35999.0502909 * T - 0.0001536 * T2 + T3 / 24490000, 360);
  const Mp = mod(134.9633964 + 477198.8675055 * T + 0.0087414 * T2 + T3 / 69699 - T4 / 14712000, 360);
  const F = mod(93.272095 + 483202.0175233 * T - 0.0036539 * T2 - T3 / 3526000 + T4 / 863310000, 360);
  const A1 = mod(119.75 + 131.849 * T, 360);
  const A2 = mod(53.09 + 479264.29 * T, 360);
  const A3 = mod(313.45 + 481266.484 * T, 360);
  const E = 1 - 0.002516 * T - 0.0000074 * T2;
  const ef = (m: number) => (Math.abs(m) === 1 ? E : Math.abs(m) === 2 ? E * E : 1);
  let sl = 0;
  let sr = 0;
  for (const [d, m, mp, f, l, r] of LR) {
    const arg = d * D + m * M + mp * Mp + f * F;
    sl += l * ef(m) * sin(arg);
    sr += r * ef(m) * cos(arg);
  }
  let sb = 0;
  for (const [d, m, mp, f, b] of B) sb += b * ef(m) * sin(d * D + m * M + mp * Mp + f * F);
  sl += 3958 * sin(A1) + 1962 * sin(Lp - F) + 318 * sin(A2);
  sb += -2235 * sin(Lp) + 382 * sin(A3) + 175 * sin(A1 - F) + 175 * sin(A1 + F) + 127 * sin(Lp - Mp) - 115 * sin(Lp + Mp);
  const omega = 125.04452 - 1934.136261 * T;
  // The apparent longitude: nutation in longitude (the main two terms) is added to the true one.
  const nutation = (-17.2 * sin(omega) - 1.32 * sin(2 * (280.4665 + 36000.7698 * T)) - 0.23 * sin(2 * Lp) + 0.21 * sin(2 * omega)) / 3600;
  const lon = mod(Lp + sl / 1e6 + nutation, 360);
  const lat = sb / 1e6;
  const dist = 385000.56 + sr / 1000;
  return { lon, lat, dist, ...equatorial(lon, lat, T) };
}

export interface SunPlace {
  lon: number;
  dist: number;
  ra: number;
  dec: number;
}

/** The Sun's apparent place (low precision: 0.01°). Distance in km. */
export function sunPlace(ms: number): SunPlace {
  const T = centuries(ms);
  const L0 = mod(280.46646 + 36000.76983 * T + 0.0003032 * T * T, 360);
  const M = mod(357.52911 + 35999.05029 * T - 0.0001537 * T * T, 360);
  const e = 0.016708634 - 0.000042037 * T;
  const C = (1.914602 - 0.004817 * T) * sin(M) + 0.019993 * sin(2 * M) + 0.000289 * sin(3 * M);
  const nu = M + C;
  const omega = 125.04 - 1934.136 * T;
  const lon = mod(L0 + C - 0.00569 - 0.00478 * sin(omega), 360);
  const dist = ((1.000001018 * (1 - e * e)) / (1 + e * cos(nu))) * 149_597_870.7;
  return { lon, dist, ...equatorial(lon, 0, T) };
}

export interface MoonState {
  /** The lit share of the disc, 0 to 1. */
  illumination: number;
  /** 0 is new, 0.25 first quarter, 0.5 full, 0.75 last quarter. */
  phase: number;
  waxing: boolean;
  /** Angle between the Sun and the Moon as seen from the Earth, degrees. */
  elongation: number;
}

export function moonState(ms: number): MoonState {
  const m = moonPlace(ms);
  const s = sunPlace(ms);
  const psi = Math.acos(Math.max(-1, Math.min(1, sin(s.dec) * sin(m.dec) + cos(s.dec) * cos(m.dec) * cos(s.ra - m.ra)))) / RAD;
  const i = Math.atan2(s.dist * sin(psi), m.dist - s.dist * cos(psi));
  const phase = mod(m.lon - s.lon, 360) / 360;
  return { illumination: (1 + Math.cos(i)) / 2, phase, waxing: phase < 0.5, elongation: psi };
}

/** The Moon's height above a flat horizon in degrees (not corrected for parallax or refraction). */
export function moonAltitude(ms: number, lat: number, lng: number, place: MoonPlace = moonPlace(ms)): number {
  const m = place;
  const T = (jd(ms) - 2451545) / 36525;
  const gmst = mod(280.46061837 + 360.98564736629 * (jd(ms) - 2451545) + 0.000387933 * T * T, 360);
  const H = gmst + lng - m.ra;
  const phi = Math.max(-89.99, Math.min(89.99, lat));
  return Math.asin(sin(phi) * sin(m.dec) + cos(phi) * cos(m.dec) * cos(H)) / RAD;
}

/** How far the Moon's upper limb is above the horizon: parallax, refraction and size taken in; zero at moonrise and moonset. */
export function moonHeight(ms: number, lat: number, lng: number): number {
  const m = moonPlace(ms);
  return moonAltitude(ms, lat, lng, m) - riseHeight(m.dist);
}

/** The height of the Moon's centre at which its upper limb is on the horizon: parallax, refraction and size. */
export function riseHeight(distKm: number): number {
  const parallax = Math.asin(6378.14 / distKm) / RAD;
  return 0.7275 * parallax - 34 / 60;
}

// ---- the phases -------------------------------------------------------------------------------------------------------

export type Quarter = 0 | 1 | 2 | 3;
export const QUARTERS = ['new', 'first', 'full', 'last'] as const;

// The planetary arguments' sizes in days, the same for every phase (Meeus ch. 49).
const PLANETARY = [0.000325, 0.000165, 0.000164, 0.000126, 0.00011, 0.000062, 0.00006, 0.000056, 0.000047, 0.000042, 0.00004, 0.000037, 0.000035, 0.000023];

/** The instant (UT, milliseconds) of the phase with the index k + q/4: whole k are new moons. */
export function phaseInstant(k: number, q: Quarter): number {
  const kk = k + q / 4;
  const T = kk / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const T4 = T3 * T;
  let j = 2451550.09766 + 29.530588861 * kk + 0.00015437 * T2 - 0.00000015 * T3 + 0.00000000073 * T4;
  const E = 1 - 0.002516 * T - 0.0000074 * T2;
  const M = mod(2.5534 + 29.1053567 * kk - 0.0000014 * T2 - 0.00000011 * T3, 360);
  const Mp = mod(201.5643 + 385.81693528 * kk + 0.0107582 * T2 + 0.00001238 * T3 - 0.000000058 * T4, 360);
  const F = mod(160.7108 + 390.67050284 * kk - 0.0016118 * T2 - 0.00000227 * T3 + 0.000000011 * T4, 360);
  const O = mod(124.7746 - 1.56375588 * kk + 0.0020672 * T2 + 0.00000215 * T3, 360);
  let c: number;
  if (q === 0 || q === 2) {
    const n = q === 0;
    c =
      (n ? -0.4072 : -0.40614) * sin(Mp) +
      (n ? 0.17241 : 0.17302) * E * sin(M) +
      (n ? 0.01608 : 0.01614) * sin(2 * Mp) +
      (n ? 0.01039 : 0.01043) * sin(2 * F) +
      (n ? 0.00739 : 0.00734) * E * sin(Mp - M) +
      (n ? -0.00514 : -0.00515) * E * sin(Mp + M) +
      (n ? 0.00208 : 0.00209) * E * E * sin(2 * M) -
      0.00111 * sin(Mp - 2 * F) -
      0.00057 * sin(Mp + 2 * F) +
      0.00056 * E * sin(2 * Mp + M) -
      0.00042 * sin(3 * Mp) +
      0.00042 * E * sin(M + 2 * F) +
      0.00038 * E * sin(M - 2 * F) -
      0.00024 * E * sin(2 * Mp - M) -
      0.00017 * sin(O) -
      0.00007 * sin(Mp + 2 * M) +
      0.00004 * sin(2 * Mp - 2 * F) +
      0.00004 * sin(3 * M) +
      0.00003 * sin(Mp + M - 2 * F) +
      0.00003 * sin(2 * Mp + 2 * F) -
      0.00003 * sin(Mp + M + 2 * F) +
      0.00003 * sin(Mp - M + 2 * F) -
      0.00002 * sin(Mp - M - 2 * F) -
      0.00002 * sin(3 * Mp + M) +
      0.00002 * sin(4 * Mp);
  } else {
    c =
      -0.62801 * sin(Mp) +
      0.17172 * E * sin(M) -
      0.01183 * E * sin(Mp + M) +
      0.00862 * sin(2 * Mp) +
      0.00804 * sin(2 * F) +
      0.00454 * E * sin(Mp - M) +
      0.00204 * E * E * sin(2 * M) -
      0.0018 * sin(Mp - 2 * F) -
      0.0007 * sin(Mp + 2 * F) -
      0.0004 * sin(3 * Mp) -
      0.00034 * E * sin(2 * Mp - M) +
      0.00032 * E * sin(M + 2 * F) +
      0.00032 * E * sin(M - 2 * F) -
      0.00028 * E * E * sin(Mp + 2 * M) +
      0.00027 * E * sin(2 * Mp + M) -
      0.00017 * sin(O) -
      0.00005 * sin(Mp - M - 2 * F) +
      0.00004 * sin(2 * Mp + 2 * F) -
      0.00004 * sin(Mp + M + 2 * F) +
      0.00004 * sin(Mp - 2 * M) +
      0.00003 * sin(Mp + M - 2 * F) +
      0.00003 * sin(3 * M) +
      0.00002 * sin(2 * Mp - 2 * F) +
      0.00002 * sin(Mp - M + 2 * F) -
      0.00002 * sin(3 * Mp + M);
    const W = 0.00306 - 0.00038 * E * cos(M) + 0.00026 * cos(Mp) - 0.00002 * cos(Mp - M) + 0.00002 * cos(Mp + M) + 0.00002 * cos(2 * F);
    c += q === 1 ? W : -W;
  }
  const A = [
    299.77 + 0.107408 * kk - 0.009173 * T2,
    251.88 + 0.016321 * kk,
    251.83 + 26.651886 * kk,
    349.42 + 36.412478 * kk,
    84.66 + 18.206239 * kk,
    141.74 + 53.303771 * kk,
    207.14 + 2.453732 * kk,
    154.84 + 7.30686 * kk,
    34.52 + 27.261239 * kk,
    207.19 + 0.121824 * kk,
    291.34 + 1.844379 * kk,
    161.72 + 24.198154 * kk,
    239.56 + 25.513099 * kk,
    331.55 + 3.592518 * kk,
  ];
  let add = 0;
  A.forEach((a, i) => (add += PLANETARY[i] * sin(a)));
  j += c + add;
  // Dynamical time to universal time.
  const tt = (j - 2440587.5) * DAY;
  return tt - deltaT(tt) * 1000;
}

export interface PhaseEvent {
  q: Quarter;
  at: number;
}

/** The phases that fall between two instants, in order. */
export function phasesBetween(from: number, to: number): PhaseEvent[] {
  const year = 1970 + from / (365.2425 * DAY);
  const k0 = Math.floor((year - 2000) * 12.3685) - 2;
  const out: PhaseEvent[] = [];
  for (let k = k0; k < k0 + 6 + Math.ceil(((to - from) / DAY) / 29.5) + 2; k++)
    for (const q of [0, 1, 2, 3] as Quarter[]) {
      const at = phaseInstant(k, q);
      if (at >= from && at < to) out.push({ q, at });
    }
  return out.sort((a, b) => a.at - b.at);
}

/** The new moon before an instant. */
export function lastNewMoon(ms: number): number {
  const year = 1970 + ms / (365.2425 * DAY);
  const k0 = Math.floor((year - 2000) * 12.3685) + 1;
  for (let k = k0; k > k0 - 4; k--) {
    const at = phaseInstant(k, 0);
    if (at <= ms) return at;
  }
  return phaseInstant(k0 - 4, 0);
}

const PHASE_NAMES = ['New Moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full Moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'] as const;
export type PhaseName = (typeof PHASE_NAMES)[number];

/** The name of a phase (0 to 1 around the month), with the quarters and the new and full moon as the instants only. */
export function phaseName(phase: number): PhaseName {
  const i = Math.round(mod(phase, 1) * 8) % 8;
  return PHASE_NAMES[i];
}

// ---- a day at a place -------------------------------------------------------------------------------------------------

const STEP = 6 * 60_000;

/** The instants in [a, b] at which `f` passes zero, upward and downward, found by halving to a second. */
function crossings(a: number, b: number, f: (t: number) => number): { up: number[]; down: number[] } {
  const up: number[] = [];
  const down: number[] = [];
  let t = a;
  let v = f(t);
  while (t < b) {
    const n = Math.min(b, t + STEP);
    const w = f(n);
    if ((v < 0) !== (w < 0)) {
      let lo = t;
      let hi = n;
      const rising = w >= 0;
      while (hi - lo > 1000) {
        const mid = (lo + hi) / 2;
        if (f(mid) >= 0 === rising) hi = mid;
        else lo = mid;
      }
      (rising ? up : down).push((lo + hi) / 2);
    }
    t = n;
    v = w;
  }
  return { up, down };
}

export interface MoonDay {
  date: string;
  /** At local noon. */
  illumination: number;
  phase: number;
  waxing: boolean;
  /** Days since the new moon, at local noon. */
  age: number;
  /** The first moonrise and moonset of the civil day (null when there is none); every one in `rises` and `sets`. */
  rise: number | null;
  set: number | null;
  rises: number[];
  sets: number[];
  /** The night that begins this evening: hours of astronomical darkness, and of them the hours with the Moon down. */
  darkHours: number;
  moonlessHours: number;
}

/** How the Moon spends a date at a place: its phase at noon, rise and set in the civil day, and the night after it. */
export function moonDay(date: string, lat: number, lng: number, zone: string): MoonDay {
  const start = midnight(date, zone);
  const end = midnight(addDays(date, 1), zone);
  const noon = (start + end) / 2;
  const s = moonState(noon);
  const age = (noon - lastNewMoon(noon)) / DAY;
  const c = crossings(start, end, (t) => moonHeight(t, lat, lng));
  // The night from this evening's end of the day to the next noon, in steps of six minutes.
  const nightA = noon;
  const nightB = midnight(addDays(date, 1), zone) + (noon - start);
  let dark = 0;
  let moonless = 0;
  for (let t = nightA; t < nightB; t += STEP) {
    if (sunPosition(t, lat, lng).altitude < -18) {
      dark += STEP;
      if (moonHeight(t, lat, lng) < 0) moonless += STEP;
    }
  }
  return { date, illumination: s.illumination, phase: s.phase, waxing: s.waxing, age, rise: c.up[0] ?? null, set: c.down[0] ?? null, rises: c.up, sets: c.down, darkHours: dark / 3_600_000, moonlessHours: moonless / 3_600_000 };
}

/** Whether a night is one of the darkest: most of its astronomical darkness has no Moon in it. */
export const isDarkNight = (d: MoonDay) => d.darkHours >= 1 && d.moonlessHours / d.darkHours >= 0.75 && d.moonlessHours >= 1;

/** The dates from a first date to a last (at most `max` of them), as YYYY-MM-DD. */
export function dateRange(first: string, last: string, max = 62): string[] {
  const a = dayNumber(first);
  const b = dayNumber(last);
  if (a === null || b === null || b < a) return [];
  const out: string[] = [];
  for (let t = a; t <= b && out.length < max; t += DAY) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}
