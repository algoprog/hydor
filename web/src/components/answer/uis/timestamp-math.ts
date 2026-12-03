// What the timestamp UI (code-timestamp.tsx) works out itself: a Unix time in seconds, milliseconds, microseconds or
// nanoseconds (told apart by its size) or a date-time string read as one instant, and that instant written in every other
// form: Unix times, ISO 8601, RFC 2822, any time zone, weekday, day of the year, ISO week, and "3 days ago". The instant
// is kept in nanoseconds (a BigInt), so a nanosecond timestamp loses nothing. No React here, so it is tested as it is
// (timestamp-math-test.ts).

export type Unit = 's' | 'ms' | 'us' | 'ns' | 'text';

export interface Stamp {
  /** Nanoseconds since 1970-01-01T00:00:00Z. */
  ns: bigint;
  /** How it was written: a Unix time in this unit, or text. */
  unit: Unit;
  /** The fraction digits it was written with (0 for whole seconds), so that what is shown keeps the same precision. */
  digits: number;
}

const NS = { s: 1_000_000_000n, ms: 1_000_000n, us: 1_000n, ns: 1n };
const MAX_MS = 8.64e15;

/**
 * The unit a Unix time is in, by its size: below 10¹¹ seconds (to the year 5138), below 10¹⁴ milliseconds, below 10¹⁷
 * microseconds, below 10²⁰ nanoseconds. A time before 1973 in milliseconds reads as seconds: no size can tell them apart.
 */
export function unitOfMagnitude(whole: bigint): Unit | null {
  const a = whole < 0n ? -whole : whole;
  if (a < 100_000_000_000n) return 's';
  if (a < 100_000_000_000_000n) return 'ms';
  if (a < 100_000_000_000_000_000n) return 'us';
  if (a < 100_000_000_000_000_000_000n) return 'ns';
  return null;
}

/** An instant from a number or a text: Unix time (a decimal point allowed), ISO 8601, RFC 2822 or anything Date reads; null when it is none. A date-time with no zone is read as UTC. */
export function parseStamp(input: unknown): Stamp | null {
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null;
    input = Number.isInteger(input) ? String(BigInt(input)) : String(input);
  }
  if (typeof input !== 'string') return null;
  const t = input.trim().replace(/^["'`]|["'`]$/g, '');
  if (!t) return null;
  const num = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(t.replace(/[_,](?=\d{3}\b)/g, ''));
  if (num) {
    const whole = BigInt(num[2]);
    const unit = unitOfMagnitude(whole);
    if (!unit || unit === 'text') return null;
    const frac = num[3] ?? '';
    const sign = num[1] === '-' ? -1n : 1n;
    // The fraction is of the unit: .5 of a second is 500,000,000 ns.
    const per = NS[unit];
    const fracNs = frac ? (BigInt(frac.padEnd(10, '0').slice(0, 10)) * per) / 10_000_000_000n : 0n;
    const ns = sign * (whole * per + fracNs);
    return Math.abs(Number(ns / NS.ms)) <= MAX_MS ? { ns, unit, digits: unit === 's' ? Math.min(9, frac.length) : unit === 'ms' ? 3 : unit === 'us' ? 6 : 9 } : null;
  }
  // A date-time written without a zone is UTC (a date alone already is, to Date).
  let s = t;
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) s = `${s.replace(' ', 'T')}Z`;
  else if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?\s*(Z|[+-]\d{2}(:?\d{2})?)$/i.test(s)) s = s.replace(' ', 'T').replace(/\s+/, '').replace(/([+-]\d{2})$/, '$1:00').replace(/([+-]\d{2})(\d{2})$/, '$1:$2');
  const ms = Date.parse(s);
  if (!Number.isFinite(ms)) return null;
  // Digits below a millisecond in an ISO string are kept.
  const frac = /[T ]\d{2}:\d{2}:\d{2}\.(\d+)/.exec(s)?.[1] ?? '';
  const sub = frac.length > 3 ? BigInt(frac.slice(3, 9).padEnd(6, '0')) : 0n;
  const digits = Math.min(9, frac.length);
  return { ns: BigInt(Math.round(ms)) * NS.ms + sub, unit: 'text', digits };
}

/** The instant as milliseconds, for Date and Intl. */
export const toMs = (ns: bigint): number => Number(ns / NS.ms) + (ns % NS.ms < 0n ? -1 : 0);

/** The instant as a Unix time in a unit, written out whole (a negative time rounds down). */
export function unixIn(ns: bigint, unit: 's' | 'ms' | 'us' | 'ns'): string {
  const per = NS[unit];
  let q = ns / per;
  if (ns % per < 0n) q -= 1n;
  return q.toString();
}

const pad = (n: number, w = 2) => String(Math.abs(n)).padStart(w, '0');

/** ISO 8601 in UTC with `digits` fraction digits (0 to 9). */
export function isoUtc(ns: bigint, digits = 0): string {
  const d = new Date(toMs(ns));
  const y = d.getUTCFullYear();
  const year = y >= 0 && y <= 9999 ? pad(y, 4) : `${y < 0 ? '-' : '+'}${pad(y, 6)}`;
  let frac = '';
  if (digits > 0) {
    const sub = ((ns % NS.s) + NS.s) % NS.s;
    frac = `.${sub.toString().padStart(9, '0').slice(0, digits)}`;
  }
  return `${year}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}${frac}Z`;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface Zoned {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  /** 0 is Sunday. */
  weekday: number;
  /** Minutes east of UTC. */
  offset: number;
  /** The zone's short name where Intl has one ("EET", "GMT+2"). */
  abbr: string;
}

/** An instant as the wall clock of an IANA time zone shows it; null for a zone Intl does not know. */
export function inZone(ms: number, zone: string): Zoned | null {
  try {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', timeZoneName: 'short', era: 'short' });
    const p: Record<string, string> = {};
    for (const x of f.formatToParts(new Date(ms))) p[x.type] = x.value;
    const year = p.era === 'B' ? 1 - Number(p.year) : Number(p.year);
    const hour = Number(p.hour) % 24;
    const wall = Date.UTC(year, Number(p.month) - 1, Number(p.day), hour, Number(p.minute), Number(p.second));
    const whole = Math.floor(ms / 1000) * 1000;
    return { year, month: Number(p.month), day: Number(p.day), hour, minute: Number(p.minute), second: Number(p.second), weekday: new Date(wall).getUTCDay(), offset: Math.round((wall - whole) / 60000), abbr: p.timeZoneName ?? '' };
  } catch {
    return null;
  }
}

/** "+02:00", "-05:00", "Z" for 0 when asked. */
export function offsetText(minutes: number, z = false): string {
  if (minutes === 0 && z) return 'Z';
  const a = Math.abs(minutes);
  return `${minutes < 0 ? '-' : '+'}${pad(Math.floor(a / 60))}:${pad(a % 60)}`;
}

/** ISO 8601 with a zone's offset: 2026-11-24T12:00:00+02:00. */
export function isoIn(z: Zoned, ns: bigint, digits = 0): string {
  const sub = ((ns % NS.s) + NS.s) % NS.s;
  const frac = digits > 0 ? `.${sub.toString().padStart(9, '0').slice(0, digits)}` : '';
  return `${pad(z.year, 4)}-${pad(z.month)}-${pad(z.day)}T${pad(z.hour)}:${pad(z.minute)}:${pad(z.second)}${frac}${offsetText(z.offset, true)}`;
}

/** RFC 2822: Tue, 14 Nov 2023 22:13:20 +0000. */
export function rfc2822(z: Zoned): string {
  const off = offsetText(z.offset).replace(':', '');
  return `${WEEKDAYS[z.weekday]}, ${pad(z.day)} ${MONTHS[z.month - 1]} ${pad(z.year, 4)} ${pad(z.hour)}:${pad(z.minute)}:${pad(z.second)} ${off}`;
}

/** The day of the year (1 to 366) of a calendar date. */
export function dayOfYear(y: number, m: number, d: number): number {
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86_400_000) + 1;
}

/** The ISO 8601 week of a calendar date: weeks start on Monday and week 1 holds the year's first Thursday; the year can differ from the date's. */
export function isoWeek(y: number, m: number, d: number): { year: number; week: number } {
  const t = new Date(Date.UTC(y, m - 1, d));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const year = t.getUTCFullYear();
  return { year, week: Math.ceil(((t.getTime() - Date.UTC(year, 0, 1)) / 86_400_000 + 1) / 7) };
}

/** A span in its two largest units: "2 d 3 h", "45 min 10 s", "250 ms". */
export function spanText(ms: number): string {
  let rest = Math.abs(Math.round(ms));
  if (rest < 1000) return `${rest} ms`;
  const parts: [string, number][] = [
    ['d', 86_400_000],
    ['h', 3_600_000],
    ['min', 60_000],
    ['s', 1000],
  ];
  const out: string[] = [];
  for (const [u, per] of parts) {
    const n = Math.floor(rest / per);
    rest -= n * per;
    if (n > 0) out.push(`${n} ${u}`);
    if (out.length === 2) break;
  }
  return out.join(' ');
}

/** The unit and count for "3 days ago": the largest unit that fits at least once. */
export function relativeParts(diffMs: number): { value: number; unit: 'second' | 'minute' | 'hour' | 'day' | 'month' | 'year' } {
  const a = Math.abs(diffMs);
  const sign = diffMs < 0 ? -1 : 1;
  const steps: [number, 'second' | 'minute' | 'hour' | 'day' | 'month' | 'year'][] = [
    [31_557_600_000, 'year'],
    [2_629_800_000, 'month'],
    [86_400_000, 'day'],
    [3_600_000, 'hour'],
    [60_000, 'minute'],
  ];
  for (const [per, unit] of steps) if (a >= per) return { value: sign * Math.round(a / per), unit };
  return { value: sign * Math.round(a / 1000), unit: 'second' };
}
