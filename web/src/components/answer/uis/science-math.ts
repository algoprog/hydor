// What the science UIs in probability.tsx and daylight.tsx work out themselves, apart from drawing it: a test's
// predictive values and a probability tree's paths, and the Sun's day at a place by NOAA's solar equations. No React
// here, so the maths is tested as it is (science-math-test.ts).

// ---- probabilities ------------------------------------------------------------------------------------------------------

/** A probability as agents write one: 0.012, "1.2%", "1 in 80", or a number above 1 read as a percentage. */
export function prob(v: unknown): number | null {
  let n: number;
  if (typeof v === 'number') n = v > 1 ? v / 100 : v;
  else if (typeof v === 'string') {
    const s = v.trim().replace(/,/g, '');
    const odds = /^(\d*\.?\d+)\s*(?:in|\/|out of)\s*(\d*\.?\d+)$/i.exec(s);
    const share = /^(\d*\.?\d+)\s*%$/.exec(s);
    if (odds) n = Number(odds[1]) / Number(odds[2]);
    else if (share) n = Number(share[1]) / 100;
    else if (/^(\d*\.?\d+)(e-?\d+)?$/i.test(s)) n = Number(s) > 1 ? Number(s) / 100 : Number(s);
    else return null;
  } else return null;
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : null;
}

export interface TestOdds {
  /** Shares of everyone: has it and tests positive, has it and tests negative, and so on. */
  tp: number;
  fn: number;
  fp: number;
  tn: number;
  /** P(has it | positive) and P(has it not | negative); null when nobody gets that result. */
  ppv: number | null;
  npv: number | null;
}

export function testOdds(prevalence: number, sensitivity: number, specificity: number): TestOdds {
  const tp = prevalence * sensitivity;
  const fn = prevalence * (1 - sensitivity);
  const fp = (1 - prevalence) * (1 - specificity);
  const tn = (1 - prevalence) * specificity;
  return { tp, fn, fp, tn, ppv: tp + fp > 0 ? tp / (tp + fp) : null, npv: tn + fn > 0 ? tn / (tn + fn) : null };
}

export interface Frequencies {
  total: number;
  sick: number;
  well: number;
  tp: number;
  fn: number;
  fp: number;
  tn: number;
}

/** How many people to speak of: 1,000, or more when fewer than one of them would have the condition (or be without it). */
export function crowd(prevalence: number): number {
  let n = 1000;
  const rare = Math.min(prevalence, 1 - prevalence);
  while (rare > 0 && n * rare < 1 && n < 1_000_000) n *= 10;
  return n;
}

/** The test as whole people out of `total`, each group's parts adding up to it. */
export function frequencies(prevalence: number, sensitivity: number, specificity: number, total = crowd(prevalence)): Frequencies {
  const sick = Math.round(total * prevalence);
  const well = total - sick;
  const tp = Math.round(sick * sensitivity);
  const fp = Math.round(well * (1 - specificity));
  return { total, sick, well, tp, fn: sick - tp, fp, tn: well - fp };
}

export interface Branch {
  label: string;
  /** Its probability given what led to it; null when it is not known (yet). */
  p: number | null;
  /** The probability of the whole way here. */
  joint: number | null;
  note: string;
  highlight: boolean;
  /** Its place: "0.1.0". */
  id: string;
  /** The labels on the way here, its own last. */
  path: string[];
  children: Branch[];
  /** What its children's probabilities add up to, when they are all there and it is not 1. */
  off: number | null;
}

export interface Tree {
  branches: Branch[];
  leaves: Branch[];
  /** What the first branches add up to, when it is not 1. */
  off: number | null;
}

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** The tree as given, read leniently: where one branch of a set lacks its probability, it is what the others leave. */
export function readTree(raw: unknown, done = true): Tree {
  let count = 0;
  const leaves: Branch[] = [];
  const level = (list: unknown, parent: Branch | null, depth: number): { branches: Branch[]; off: number | null } => {
    const items = (Array.isArray(list) ? list : []).map(rec).filter((o) => String(o.label ?? o.name ?? '').trim());
    const ps = items.map((o) => prob(o.p ?? o.probability));
    const missing = ps.filter((p) => p === null).length;
    const known = ps.reduce<number>((a, p) => a + (p ?? 0), 0);
    if (done && missing === 1 && items.length > 1 && known <= 1 + 1e-9) ps[ps.indexOf(null)] = Math.max(0, 1 - known);
    const branches: Branch[] = [];
    items.forEach((o, i) => {
      if (count >= 120 || depth > 7) return;
      count++;
      const label = String(o.label ?? o.name).trim();
      const p = ps[i];
      const base = parent ? parent.joint : 1;
      const b: Branch = { label, p, joint: base === null || p === null ? null : base * p, note: String(o.note ?? ''), highlight: o.highlight === true, id: parent ? `${parent.id}.${i}` : String(i), path: [...(parent?.path ?? []), label], children: [], off: null };
      const sub = level(o.children ?? o.branches, b, depth + 1);
      b.children = sub.branches;
      b.off = sub.off;
      if (!b.children.length) leaves.push(b);
      branches.push(b);
    });
    const total = branches.reduce<number>((a, b) => a + (b.p ?? 0), 0);
    // Rounded figures (0.333 three times) are let be.
    const off = done && branches.length > 0 && branches.every((b) => b.p !== null) && Math.abs(total - 1) > 0.005 ? total : null;
    return { branches, off };
  };
  const top = level(raw, null, 0);
  return { branches: top.branches, leaves, off: top.off };
}

export interface Outcome {
  label: string;
  /** P(this outcome), over every way to it. */
  p: number;
  /** For each first branch that leads to it: P(that branch | this outcome). */
  from: { label: string; joint: number; given: number }[];
}

/** Leaves of the same name across the tree as one outcome each (Bayes' rule backwards), when any name repeats. */
export function outcomes(tree: Tree): Outcome[] {
  const names = new Map<string, Branch[]>();
  for (const l of tree.leaves) if (l.joint !== null && l.path.length > 1) names.set(l.label, [...(names.get(l.label) ?? []), l]);
  if (![...names.values()].some((v) => v.length > 1)) return [];
  return [...names].map(([label, ls]) => {
    const p = ls.reduce((a, l) => a + (l.joint as number), 0);
    const first = new Map<string, number>();
    for (const l of ls) first.set(l.path[0], (first.get(l.path[0]) ?? 0) + (l.joint as number));
    return { label, p, from: [...first].map(([k, joint]) => ({ label: k, joint, given: p > 0 ? joint / p : 0 })) };
  });
}

// ---- the Sun (NOAA's solar calculator equations, after Meeus) ------------------------------------------------------------

const RAD = Math.PI / 180;
const DAY = 86_400_000;
const MIN = 60_000;
const mod = (x: number, m: number) => ((x % m) + m) % m;

/** The Sun's declination (degrees) and the equation of time (minutes) at an instant. */
export function sunAt(ms: number): { decl: number; eot: number } {
  const T = (ms / DAY + 2440587.5 - 2451545) / 36525;
  const L0 = mod(280.46646 + T * (36000.76983 + 0.0003032 * T), 360);
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(M * RAD) * (1.914602 - T * (0.004817 + 0.000014 * T)) + Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * T) + Math.sin(3 * M * RAD) * 0.000289;
  const node = 125.04 - 1934.136 * T;
  const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(node * RAD);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(node * RAD);
  const decl = Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD)) / RAD;
  const y = Math.tan((eps / 2) * RAD) ** 2;
  const eot = (4 / RAD) * (y * Math.sin(2 * L0 * RAD) - 2 * e * Math.sin(M * RAD) + 4 * e * y * Math.sin(M * RAD) * Math.cos(2 * L0 * RAD) - 0.5 * y * y * Math.sin(4 * L0 * RAD) - 1.25 * e * e * Math.sin(2 * M * RAD));
  return { decl, eot };
}

/** The Sun's height above the horizon (degrees, without refraction) and its compass bearing from north. */
export function sunPosition(ms: number, lat: number, lng: number): { altitude: number; azimuth: number } {
  const { decl, eot } = sunAt(ms);
  const solar = mod(mod(ms, DAY) / MIN + eot + 4 * lng, 1440);
  const H = (solar / 4 - 180) * RAD;
  const phi = Math.max(-89.99, Math.min(89.99, lat)) * RAD;
  const d = decl * RAD;
  const altitude = Math.asin(Math.max(-1, Math.min(1, Math.sin(phi) * Math.sin(d) + Math.cos(phi) * Math.cos(d) * Math.cos(H)))) / RAD;
  const azimuth = mod(Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(d) * Math.cos(phi)) / RAD + 180, 360);
  return { altitude, azimuth };
}

const zoneFormats = new Map<string, Intl.DateTimeFormat | null>();
function zoneFormat(zone: string): Intl.DateTimeFormat | null {
  let f = zoneFormats.get(zone);
  if (f === undefined) {
    try {
      f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch {
      f = null;
    }
    zoneFormats.set(zone, f);
  }
  return f;
}

/** Whether the computer knows a time zone by this name. */
export const knownZone = (zone: string) => !!zone && !!zoneFormat(zone);

/** What a clock in `zone` reads at an instant, as if it were UTC. */
function wall(ms: number, zone: string): number {
  const f = zoneFormat(zone);
  if (!f) return ms;
  const p: Record<string, number> = {};
  for (const x of f.formatToParts(ms)) if (x.type !== 'literal') p[x.type] = Number(x.value);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) + mod(ms, 1000);
}

/** The date (YYYY-MM-DD) a clock in `zone` shows at an instant. */
export const dateIn = (ms: number, zone: string) => new Date(wall(ms, zone)).toISOString().slice(0, 10);

/** A date's time of midnight read as UTC, or null for what is no date. */
export function dayNumber(date: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date.trim());
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number(m[1]) >= 1900 && Number(m[1]) <= 2200 && new Date(t).toISOString().startsWith(`${m[1]}-${m[2]}-${m[3]}`) ? t : null;
}

export const addDays = (date: string, n: number) => new Date((dayNumber(date) ?? 0) + n * DAY).toISOString().slice(0, 10);

/** The instant a date begins in `zone` (the clocks may change that night). */
export function midnight(date: string, zone: string): number {
  const local = dayNumber(date) ?? 0;
  let t = local - (wall(local, zone) - local);
  t = local - (wall(t, zone) - t);
  return t;
}

/** The heights the day is divided by, in degrees: sunrise and sunset, the three twilights, and golden and blue hour. */
export const HEIGHTS = { rise: -0.833, civil: -6, nautical: -12, astro: -18, blue: -4, golden: 6 } as const;

export type Light = 'day' | 'golden' | 'blue' | 'nautical' | 'astro' | 'night';

export function lightAt(altitude: number): Light {
  if (altitude >= HEIGHTS.golden) return 'day';
  if (altitude >= HEIGHTS.blue) return 'golden';
  if (altitude >= HEIGHTS.civil) return 'blue';
  if (altitude >= HEIGHTS.nautical) return 'nautical';
  if (altitude >= HEIGHTS.astro) return 'astro';
  return 'night';
}

/** The instant in a..b where `f` changes, found by halving to within a second. */
function change<T>(a: number, b: number, f: (t: number) => T): number {
  const from = f(a);
  while (b - a > 1000) {
    const m = (a + b) / 2;
    if (f(m) === from) a = m;
    else b = m;
  }
  return (a + b) / 2;
}

/** Solar noon of a date at a longitude, as a clock in `zone` dates it. */
export function solarNoon(date: string, lng: number, zone: string): number {
  const base = dayNumber(date) ?? 0;
  const near = (day: number) => {
    let t = day + (720 - 4 * lng) * MIN;
    for (let i = 0; i < 3; i++) t = day + (720 - 4 * lng - sunAt(t).eot) * MIN;
    return t;
  };
  // Where the zone is far from the longitude's own time (Samoa, Kiritimati), the noon of the date there is a day off.
  for (const shift of [0, -1, 1]) {
    const t = near(base + shift * DAY);
    if (dateIn(t, zone) === date) return t;
  }
  return near(base);
}

export interface Crossing {
  /** When the Sun passes the height, rising in the morning and setting in the evening; null when it does not. */
  up: number | null;
  down: number | null;
  /** When it does not: whether the Sun stays above it all day or below. */
  stays: 'above' | 'below' | null;
}

export interface SunDay {
  date: string;
  noon: number;
  noonAltitude: number;
  rise: Crossing;
  civil: Crossing;
  nautical: Crossing;
  astro: Crossing;
  /** Where blue hour ends and golden hour begins (−4°), and where golden hour ends (+6°). */
  blue: Crossing;
  golden: Crossing;
  /** Time with the Sun up, in milliseconds. */
  length: number;
  riseAzimuth: number | null;
  setAzimuth: number | null;
  /** The civil day in the zone, midnight to midnight, in stretches of one kind of light. */
  start: number;
  end: number;
  spans: { from: number; to: number; light: Light }[];
}

const STEP = 2 * MIN;

/** The Sun's day at a place: its crossings on each side of solar noon, and the light through the civil day. */
export function sunDay(date: string, lat: number, lng: number, zone: string): SunDay {
  const noon = solarNoon(date, lng, zone);
  const altitude = (t: number) => sunPosition(t, lat, lng).altitude;
  const samples = (a: number, b: number) => {
    const n = Math.ceil((b - a) / STEP);
    return Array.from({ length: n + 1 }, (_, i) => {
      const t = a + ((b - a) * i) / n;
      return { t, h: altitude(t) };
    });
  };
  const morning = samples(noon - DAY / 2, noon);
  const evening = samples(noon, noon + DAY / 2);
  const crossing = (h: number): Crossing => {
    const find = (list: { t: number; h: number }[], rising: boolean) => {
      const hit = (i: number) => (rising ? list[i - 1].h < h && list[i].h >= h : list[i - 1].h >= h && list[i].h < h);
      // The crossing nearest noon: the morning's last rise, the evening's first fall.
      for (let k = 1; k < list.length; k++) {
        const i = rising ? list.length - k : k;
        if (hit(i)) return change(list[i - 1].t, list[i].t, (t) => altitude(t) >= h);
      }
      return null;
    };
    const up = find(morning, true);
    const down = find(evening, false);
    return { up, down, stays: up === null && down === null ? (altitude(noon) >= h ? 'above' : 'below') : null };
  };
  const rise = crossing(HEIGHTS.rise);
  let length = 0;
  for (const list of [morning, evening])
    for (let i = 1; i < list.length; i++) {
      const a = list[i - 1];
      const b = list[i];
      const upA = a.h >= HEIGHTS.rise;
      const upB = b.h >= HEIGHTS.rise;
      if (upA && upB) length += b.t - a.t;
      else if (upA !== upB) {
        const at = change(a.t, b.t, (t) => altitude(t) >= HEIGHTS.rise);
        length += upA ? at - a.t : b.t - at;
      }
    }
  const start = midnight(date, zone);
  const end = midnight(addDays(date, 1), zone);
  const light = (t: number) => lightAt(altitude(t));
  const spans: SunDay['spans'] = [];
  const day = samples(start, end);
  let from = start;
  let kind = lightAt(day[0].h);
  for (let i = 1; i < day.length; i++) {
    // More than one boundary may lie between two samples (near the poles): each in turn.
    let t = day[i - 1].t;
    while (light(day[i].t) !== kind) {
      const at = change(t, day[i].t, light);
      spans.push({ from, to: at, light: kind });
      from = at;
      t = at + 1000;
      kind = light(t);
      if (t >= day[i].t) break;
    }
  }
  spans.push({ from, to: end, light: kind });
  const azimuth = (t: number | null) => (t === null ? null : sunPosition(t, lat, lng).azimuth);
  return {
    date,
    noon,
    noonAltitude: altitude(noon),
    rise,
    civil: crossing(HEIGHTS.civil),
    nautical: crossing(HEIGHTS.nautical),
    astro: crossing(HEIGHTS.astro),
    blue: crossing(HEIGHTS.blue),
    golden: crossing(HEIGHTS.golden),
    length,
    riseAzimuth: azimuth(rise.up),
    setAzimuth: azimuth(rise.down),
    start,
    end,
    spans,
  };
}
