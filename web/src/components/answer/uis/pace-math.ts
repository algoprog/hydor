// The maths behind the pace calculator: any two of distance, time and pace give the third, in kilometres or miles (speed for
// cycling, per 100 metres for swimming), splits, and predicted times for other distances (Riegel's formula).

export const KM_PER_MILE = 1.609344;
export const M_PER_YARD = 0.9144;
export const RIEGEL = 1.06;

export type Sport = 'run' | 'bike' | 'swim';
export type System = 'metric' | 'imperial';

export interface Setup {
  /** Distance's own unit: km or mi for running and cycling, m or yd for swimming. */
  distUnit: 'km' | 'mi' | 'm' | 'yd';
  /** How far a pace is per: 1 for running, 100 for swimming (a distance unit) and per hour for cycling (a speed). */
  paceOver: number;
  /** One split's length in distance units: 1 km or mile, 10 for cycling, 100 for swimming. */
  split: number;
}

export function setupOf(sport: Sport, system: System): Setup {
  if (sport === 'swim') return { distUnit: system === 'imperial' ? 'yd' : 'm', paceOver: 100, split: 100 };
  if (sport === 'bike') return { distUnit: system === 'imperial' ? 'mi' : 'km', paceOver: 0, split: 10 };
  return { distUnit: system === 'imperial' ? 'mi' : 'km', paceOver: 1, split: 1 };
}

/** Seconds from "1:45:30", "25:30", "25 min", "1 h 5 min", "1h05m", "90s"; a number is taken as minutes. Null when it is not a time. */
export function parseDuration(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? Math.round(v * 60) : null;
  if (typeof v !== 'string') return null;
  const t = v.trim().toLowerCase().replace(/,/g, '.');
  if (!t) return null;
  let m = /^(\d+):(\d{1,2})(?::(\d{1,2})(?:\.\d+)?)?$/.exec(t);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const c = m[3] !== undefined ? Number(m[3]) : null;
    if (b > 59 || (c !== null && c > 59)) return null;
    return c === null ? a * 60 + b : a * 3600 + b * 60 + c;
  }
  m = /^(?:(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?)?\s*(?:(\d+(?:\.\d+)?)\s*m(?:in(?:ute)?s?)?)?\s*(?:(\d+(?:\.\d+)?)\s*s(?:ec(?:ond)?s?)?)?$/.exec(t);
  if (m && (m[1] || m[2] || m[3])) return Math.round(Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0));
  m = /^\d+(?:\.\d+)?$/.exec(t);
  return m ? Math.round(Number(t) * 60) : null;
}

/** Seconds as "1:45:30" or "25:30" (hours only when there are some); a fraction of a second rounds to the nearest. */
export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(sec)}` : `${m}:${p(sec)}`;
}

/** A distance in words or a number: "10", "10 km", "6.2 mi", "5k", "half marathon", "marathon", "mile", "400 m". Gives the amount and its unit when it has one. */
export function parseDistance(v: unknown): { value: number; unit: 'km' | 'mi' | 'm' | 'yd' | null } | null {
  if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? { value: v, unit: null } : null;
  if (typeof v !== 'string') return null;
  const t = v.trim().toLowerCase().replace(/,/g, '.');
  if (/^half(?:[- ]?marathon)?$/.test(t) || t === 'hm') return { value: 21.0975, unit: 'km' };
  if (/^(?:full[- ]?)?marathon$/.test(t)) return { value: 42.195, unit: 'km' };
  if (t === 'mile') return { value: 1, unit: 'mi' };
  const m = /^(\d+(?:\.\d+)?)\s*(km|k|kilometers?|kilometres?|mi|miles?|m|meters?|metres?|yd|yards?)?$/.exec(t);
  if (!m) return null;
  const value = Number(m[1]);
  if (!(value > 0)) return null;
  const u = m[2];
  const unit = !u ? null : /^(km|k|kilomet)/.test(u) ? 'km' : /^(mi)/.test(u) ? 'mi' : /^(yd|yard)/.test(u) ? 'yd' : 'm';
  return { value, unit };
}

/** A distance in its unit, converted into another (km, mi, m, yd). */
export function convertDistance(value: number, from: Setup['distUnit'], to: Setup['distUnit']): number {
  const metres = { km: 1000, mi: 1000 * KM_PER_MILE, m: 1, yd: M_PER_YARD }[from] * value;
  return metres / { km: 1000, mi: 1000 * KM_PER_MILE, m: 1, yd: M_PER_YARD }[to];
}

/** Distance in kilometres (or metres for swimming): the common ground for the formulas. */
const metres = (value: number, unit: Setup['distUnit']) => convertDistance(value, unit, 'm');

export interface Triple {
  /** In the setup's distance unit. */
  distance: number | null;
  /** Seconds. */
  time: number | null;
  /** Seconds per `paceOver` distance units; for cycling the speed in distance units per hour. */
  pace: number | null;
}

/** Fills the one missing of the three from the other two (null stays null when two are not there, or the result is not a real number). */
export function solve(s: Setup, t: Triple): Triple {
  let { distance, time, pace } = t;
  const bike = s.paceOver === 0;
  if (distance !== null && time !== null && pace === null && distance > 0 && time > 0) pace = bike ? distance / (time / 3600) : time / (distance / s.paceOver);
  else if (distance !== null && pace !== null && time === null && distance > 0 && pace > 0) time = bike ? (distance / pace) * 3600 : pace * (distance / s.paceOver);
  else if (time !== null && pace !== null && distance === null && time > 0 && pace > 0) distance = bike ? pace * (time / 3600) : (time / pace) * s.paceOver;
  return { distance, time, pace };
}

/** A pace or a speed as it is changed to another system: a pace per kilometre to one per mile, a speed in km/h to mph, a swim pace per 100 m to per 100 yd. */
export function convertPace(pace: number, s: Setup, to: Setup): number {
  if (s.distUnit === to.distUnit) return pace;
  const ratio = metres(1, s.distUnit) / metres(1, to.distUnit); // one old unit in new units
  return s.paceOver === 0 ? pace * ratio : pace / ratio;
}

export interface SplitRow {
  /** Distance reached, in distance units. */
  at: number;
  /** Time of this split in seconds, and since the start. */
  seconds: number;
  total: number;
  /** The last one, shorter than the rest. */
  partial: boolean;
}

/** Splits at an even pace: one per split length (the last may be shorter), as many as fit (capped). */
export function splitsOf(s: Setup, distance: number, time: number, cap = 120): SplitRow[] {
  if (!(distance > 0) || !(time > 0)) return [];
  const out: SplitRow[] = [];
  const secPerUnit = time / distance;
  let at = 0;
  while (at < distance - 1e-9 && out.length < cap) {
    const next = Math.min(distance, at + s.split);
    const rounded = Math.abs(next - Math.round(next)) < 1e-9 ? Math.round(next) : next;
    out.push({ at: rounded, seconds: (next - at) * secPerUnit, total: next * secPerUnit, partial: next - at < s.split - 1e-9 });
    at = next;
  }
  return out;
}

/** Riegel's prediction for another distance: T2 = T1 × (D2 / D1)^1.06. */
export const riegel = (time: number, d1: number, d2: number, exponent = RIEGEL): number => time * Math.pow(d2 / d1, exponent);

export interface Race {
  name: string;
  /** Kilometres (or metres for swimming). */
  distance: number;
}

/** The usual races to predict for: running in kilometres, swimming in metres. */
export const RACES: Record<'run' | 'swim', Race[]> = {
  run: [
    { name: '1 mile', distance: KM_PER_MILE },
    { name: '5 km', distance: 5 },
    { name: '10 km', distance: 10 },
    { name: '10 miles', distance: 10 * KM_PER_MILE },
    { name: 'Half marathon', distance: 21.0975 },
    { name: 'Marathon', distance: 42.195 },
  ],
  swim: [
    { name: '100 m', distance: 100 },
    { name: '400 m', distance: 400 },
    { name: '750 m', distance: 750 },
    { name: '1,500 m', distance: 1500 },
    { name: '1.9 km', distance: 1900 },
    { name: '3.8 km', distance: 3800 },
  ],
};

/** Predicted times for the races other than the one run, from a distance (in the setup's unit) and its time; the nearest race to the distance itself (within 1%) is left out. */
export function predictions(sport: 'run' | 'swim', s: Setup, distance: number, time: number, races: Race[] = RACES[sport]): { race: Race; seconds: number }[] {
  if (!(distance > 0) || !(time > 0)) return [];
  const own = sport === 'run' ? convertDistance(distance, s.distUnit, 'km') : convertDistance(distance, s.distUnit, 'm');
  return races.filter((r) => Math.abs(r.distance - own) / r.distance > 0.01).map((race) => ({ race, seconds: riegel(time, own, race.distance) }));
}
