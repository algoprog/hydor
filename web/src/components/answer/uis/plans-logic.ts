// The date, time and schedule maths behind the answer UIs run-sheet, habits, availability and date-calculator (plans-extra.tsx,
// plans-when.tsx): plain functions of their inputs, so the numbers shown are right whatever an agent wrote beside them.
// A calendar day is counted as days since 1970-01-01 (no time zone, no daylight saving: a day is a day), a moment as
// milliseconds, and a time in a zone through Intl, so a change of clocks never moves a day or an hour by mistake.

/** Text: a string as it is, a number as text, anything else empty (as the kit's str, which this file does without so it runs on its own). */
const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');

export const DAY_MS = 86_400_000;
export const pad2 = (n: number) => String(n).padStart(2, '0');

// ---- calendar days ----------------------------------------------------------------------------------------------------

/** A calendar day: the month from 1 to 12. */
export interface Day {
  y: number;
  m: number;
  d: number;
}

export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Days since 1970-01-01 of a calendar day (a day past the month's end rolls into the next). */
export const dayNum = (x: Day) => Math.floor(Date.UTC(x.y, x.m - 1, x.d) / DAY_MS);

/** The calendar day a day number stands for. */
export function dayOfNum(n: number): Day {
  const d = new Date(n * DAY_MS);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
}

/** A day written YYYY-MM-DD (a time may follow it); null when it is not a real day. */
export function parseDay(v: unknown): Day | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str(v).trim());
  if (!m) return null;
  const x = { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
  return x.m >= 1 && x.m <= 12 && x.d >= 1 && x.d <= daysInMonth(x.y, x.m) ? x : null;
}

/** A day as YYYY-MM-DD. */
export const dayKey = (x: Day) => `${String(x.y).padStart(4, '0')}-${pad2(x.m)}-${pad2(x.d)}`;
export const keyOfNum = (n: number) => dayKey(dayOfNum(n));

/** Today's day number in this computer's time. */
export function todayNum(now = Date.now()): number {
  const d = new Date(now);
  return dayNum({ y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() });
}

/** A day number as a Date at noon in this computer's time (for Intl to write: noon is never moved by a change of clocks). */
export const noon = (n: number) => {
  const x = dayOfNum(n);
  return new Date(x.y, x.m - 1, x.d, 12);
};

/** The weekday of a day number: 0 for Monday to 6 for Sunday. */
export const weekdayOf = (n: number) => (((n + 3) % 7) + 7) % 7;

/** The day number of the Monday (or the `first` weekday: 0 for Monday, 6 for Sunday) that starts the week of a day. */
export const weekStart = (n: number, first = 0) => n - ((weekdayOf(n) - first + 7) % 7);

/** A day plus months: the same day of the month, or the month's last when it has none (31 January + 1 month = 28 February). */
export function addMonths(n: number, k: number): number {
  const x = dayOfNum(n);
  const total = x.y * 12 + (x.m - 1) + k;
  const y = Math.floor(total / 12);
  const m = total - y * 12 + 1;
  return dayNum({ y, m, d: Math.min(x.d, daysInMonth(y, m)) });
}

/** From one day to a later one: whole years, months and the days left over (31 January to 1 March: 1 month 1 day). */
export function ymdBetween(a: number, b: number): { years: number; months: number; days: number } {
  if (b < a) [a, b] = [b, a];
  const x = dayOfNum(a);
  const z = dayOfNum(b);
  let months = (z.y - x.y) * 12 + (z.m - x.m);
  if (addMonths(a, months) > b) months--;
  return { years: Math.floor(months / 12), months: months % 12, days: b - addMonths(a, months) };
}

/** The day of the year, 1 to 366. */
export const dayOfYear = (n: number) => n - dayNum({ ...dayOfNum(n), m: 1, d: 1 }) + 1;

/** The ISO week of a day (weeks start on Monday; week 1 holds the year's first Thursday) and the year it belongs to. */
export function isoWeek(n: number): { week: number; year: number } {
  const thursday = n - weekdayOf(n) + 3;
  const year = dayOfNum(thursday).y;
  const jan1 = dayNum({ y: year, m: 1, d: 1 });
  return { week: Math.floor((thursday - jan1) / 7) + 1, year };
}

/** The days of the week that are days off, from words agents write ("sat", "Sunday", 5): Saturday and Sunday unless told. */
export function daysOff(v: unknown): Set<number> {
  const names = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const list = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[\s,;/&]+/) : [];
  const out = new Set<number>();
  for (const x of list) {
    const k = typeof x === 'number' ? x : names.indexOf(str(x).trim().toLowerCase().slice(0, 3));
    if (Number.isInteger(k) && k >= 0 && k <= 6) out.add(k);
  }
  return Array.isArray(v) || typeof v === 'string' ? out : new Set([5, 6]);
}

/** How many of the days from `from` up to but not including `to` are working days: not a day off, not a holiday. */
export function workingDaysBetween(from: number, to: number, off: Set<number>, holidays: Set<number>): number {
  if (to < from) return -workingDaysBetween(to, from, off, holidays);
  const n = to - from;
  const perWeek = 7 - off.size;
  let count = Math.floor(n / 7) * perWeek;
  for (let i = 0; i < n % 7; i++) if (!off.has(weekdayOf(from + i))) count++;
  for (const h of holidays) if (h >= from && h < to && !off.has(weekdayOf(h))) count--;
  return count;
}

/** The day `k` working days after (or before, when negative) a day: the days off and the holidays are stepped over. */
export function addWorkingDays(from: number, k: number, off: Set<number>, holidays: Set<number>): number {
  if (off.size >= 7) return from;
  const step = k < 0 ? -1 : 1;
  let n = from;
  let left = Math.min(Math.abs(Math.round(k)), 100_000);
  let guard = 0;
  while (left > 0 && guard++ < 400_000) {
    n += step;
    if (!off.has(weekdayOf(n)) && !holidays.has(n)) left--;
  }
  return n;
}

// ---- moments and zones --------------------------------------------------------------------------------------------------

const formatters = new Map<string, Intl.DateTimeFormat | null>();
function zoneFormat(tz: string): Intl.DateTimeFormat | null {
  if (!formatters.has(tz)) {
    try {
      formatters.set(tz, new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }));
    } catch {
      formatters.set(tz, null);
    }
  }
  return formatters.get(tz) ?? null;
}

/** Whether a time zone's name ("Europe/Athens") is one this browser knows. */
export const validZone = (tz: unknown): tz is string => typeof tz === 'string' && !!tz.trim() && zoneFormat(tz.trim()) !== null;

/** The wall clock of a moment in a zone. */
export function wallIn(ms: number, tz: string): { day: number; minute: number; second: number } {
  const f = zoneFormat(tz);
  if (!f) return { day: Math.floor(ms / DAY_MS), minute: 0, second: 0 };
  const p: Record<string, number> = {};
  for (const x of f.formatToParts(new Date(ms))) if (x.type !== 'literal') p[x.type] = Number(x.value);
  return { day: dayNum({ y: p.year, m: p.month, d: p.day }), minute: (p.hour % 24) * 60 + p.minute, second: p.second };
}

/** A zone's offset from UTC at a moment, in minutes (Athens in winter: 120). */
export function zoneOffset(ms: number, tz: string): number {
  const w = wallIn(Math.floor(ms / 60_000) * 60_000, tz);
  return Math.round((w.day * DAY_MS + w.minute * 60_000 - Math.floor(ms / 60_000) * 60_000) / 60_000);
}

/** The moment a wall clock shows in a zone: the later of the two when a change of clocks makes it twice, the one after the gap when it never is. */
export function instantIn(day: number, minute: number, tz: string): number {
  const guess = day * DAY_MS + minute * 60_000;
  let t = guess - zoneOffset(guess, tz) * 60_000;
  const again = zoneOffset(t, tz);
  if (guess - again * 60_000 !== t) t = guess - again * 60_000;
  return t;
}

/** A moment as agents write it ("2026-12-08T10:00", with Z or +02:00 for an exact one): a wall clock in `tz` (this computer's zone without one). */
export function parseMoment(v: unknown, tz?: string): number | null {
  const t = str(v).trim();
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i.exec(t);
  if (!m) return null;
  const d = parseDay(m[1]);
  if (!d || Number(m[2]) > 24 || Number(m[3]) > 59) return null;
  const minute = Number(m[2]) * 60 + Number(m[3]);
  if (m[4]) {
    const z = m[4].toUpperCase() === 'Z' ? 0 : (m[4][0] === '-' ? -1 : 1) * (Number(m[4].slice(1, 3)) * 60 + Number(m[4].slice(-2)));
    return dayNum(d) * DAY_MS + minute * 60_000 - z * 60_000;
  }
  if (tz) return instantIn(dayNum(d), minute, tz);
  return new Date(d.y, d.m - 1, d.d, Math.floor(minute / 60), minute % 60).getTime();
}

// ---- durations ------------------------------------------------------------------------------------------------------------

/** A length of time in minutes, from minutes as a number or as words ("45 min", "2 h", "1h30", "1:30", "90"); null when it is not one. */
export function minutesOf(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const t = str(v).trim().toLowerCase();
  if (!t) return null;
  if (/^[-+−]?\d+(?:[.,]\d+)?$/.test(t)) return Number(t.replace('−', '-').replace(',', '.'));
  const clock = /^(\d+):(\d{2})$/.exec(t);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  let total = 0;
  let any = false;
  for (const x of t.matchAll(/(\d+(?:[.,]\d+)?)\s*(h|hr|hrs|hour|hours|m|min|mins|minute|minutes|s|sec|secs|second|seconds)\b/g)) {
    any = true;
    const n = Number(x[1].replace(',', '.'));
    total += x[2].startsWith('h') ? n * 60 : x[2].startsWith('s') ? n / 60 : n;
  }
  const bare = /^(\d+)h(\d{1,2})$/.exec(t);
  if (bare) return Number(bare[1]) * 60 + Number(bare[2]);
  return any ? total : null;
}

// ---- a run sheet: steps worked back from a target ---------------------------------------------------------------------------

export interface RunIn {
  /** Minutes before the target it starts (negative: after it); null when it follows from what comes after. */
  before: number | null;
  /** Minutes it takes; null when it lasts until the next step starts (or the target, for one that begins before it). */
  duration: number | null;
}

export interface RunOut {
  /** Minutes from the target: negative before it. */
  start: number;
  end: number;
  /** Where the step's start came from: given, or worked back from the step after it. */
  chained: boolean;
}

/**
 * Where each step falls relative to the target, in order, from the last step back. A step with `before` starts that long
 * before the target (it ends after `duration`, or when the next step starts); one without ends when the next step starts
 * (the target, for the last) and starts `duration` before that. Nothing here knows a clock time: change the target and
 * every step moves with it.
 */
export function runLayout(steps: RunIn[]): RunOut[] {
  const out: RunOut[] = new Array(steps.length);
  for (let i = steps.length - 1; i >= 0; i--) {
    const next = i + 1 < steps.length ? out[i + 1].start : 0;
    const s = steps[i];
    const dur = s.duration !== null && s.duration >= 0 ? s.duration : null;
    if (s.before !== null) {
      const start = 0 - s.before;
      // Without a length it lasts until the next step starts, but one that begins before the target ends there at the latest.
      const until = Math.max(start, next);
      out[i] = { start, end: dur !== null ? start + dur : start < 0 ? Math.min(0, until) : until, chained: false };
    } else {
      out[i] = { start: next - (dur ?? 0), end: next, chained: true };
    }
  }
  return out;
}

/** The pairs of steps that run at the same time (a step with no length overlaps nothing). */
export function overlaps(spans: { start: number; end: number }[]): number[][] {
  return spans.map((a, i) => spans.flatMap((b, j) => (i !== j && a.end > a.start && b.end > b.start && a.start < b.end && b.start < a.end ? [j] : [])));
}

// ---- habits -----------------------------------------------------------------------------------------------------------------

/** What a habit asks: every day, or `perWeek` days of each week. */
export type HabitTarget = { daily: true } | { perWeek: number };

/** A target from what agents write: "daily", "every day", 4, "4/week", "3 times a week". */
export function habitTarget(v: unknown): HabitTarget {
  if (typeof v === 'number') return v >= 7 ? { daily: true } : { perWeek: Math.max(1, Math.round(v)) };
  const t = str(v).trim().toLowerCase();
  if (!t || /^(daily|every ?day|each day|7)/.test(t)) return { daily: true };
  const n = /(\d+)/.exec(t);
  return n ? (Number(n[1]) >= 7 ? { daily: true } : { perWeek: Math.max(1, Number(n[1])) }) : { daily: true };
}

/** How many days a week a target asks for. */
export const perWeekOf = (t: HabitTarget) => ('daily' in t ? 7 : t.perWeek);

const weekCount = (done: Set<number>, from: number) => {
  let n = 0;
  for (let i = 0; i < 7; i++) if (done.has(from + i)) n++;
  return n;
};

/**
 * How long a habit has been kept up, as of `today`: days in a row for a daily one, weeks that met the target in a row for
 * one of so many days a week. The day or week not over yet breaks nothing: it counts once it is done, and is passed over before.
 */
export function streakOf(done: Set<number>, target: HabitTarget, today: number): { count: number; unit: 'day' | 'week' } {
  if ('daily' in target) {
    let n = done.has(today) ? today : today - 1;
    let count = 0;
    while (done.has(n) && count < 20_000) {
      count++;
      n--;
    }
    return { count, unit: 'day' };
  }
  const week = weekStart(today);
  let w = weekCount(done, week) >= target.perWeek ? week : week - 7;
  let count = 0;
  while (weekCount(done, w) >= target.perWeek && count < 3_000) {
    count++;
    w -= 7;
  }
  return { count, unit: 'week' };
}

/**
 * The share of what a habit asked for that was done, over the days from `from` to `to` that have begun (up to `today`): ticked days
 * of the days gone for a daily one; for one of so many days a week, ticked days (at most that many in a week) of the days asked
 * for, counted in proportion for a week not over. 0 to 1; null before the first day has begun.
 */
export function rateOf(done: Set<number>, target: HabitTarget, from: number, to: number, today: number): number | null {
  const last = Math.min(to, today);
  if (last < from) return null;
  if ('daily' in target) {
    let n = 0;
    for (let d = from; d <= last; d++) if (done.has(d)) n++;
    return n / (last - from + 1);
  }
  let got = 0;
  let asked = 0;
  for (let w = weekStart(from); w <= last; w += 7) {
    const a = Math.max(w, from);
    const b = Math.min(w + 6, last);
    let n = 0;
    for (let d = a; d <= b; d++) if (done.has(d)) n++;
    const days = b - a + 1;
    const want = (target.perWeek * days) / 7;
    got += Math.min(n, want);
    asked += want;
  }
  return Math.max(0, Math.min(1, got / asked));
}

// ---- availability ------------------------------------------------------------------------------------------------------------

export type Avail = 'free' | 'maybe' | 'busy';

export interface SlotScore {
  slot: number;
  free: number;
  maybe: number;
  busy: number;
  /** People for whom the slot falls in the small hours (before 7 or from 22 o'clock their time). */
  odd: number;
  all: boolean;
}

/** Whether a wall-clock minute is a bad hour to meet: before 7:00 or from 22:00. */
export const oddHour = (minute: number) => minute < 7 * 60 || minute >= 22 * 60;

/** Each slot's tally, from the people's answers (`status[person][slot]`) and who has an odd hour (`odd[person][slot]`). */
export function scoreSlots(status: Avail[][], odd: boolean[][], slots: number): SlotScore[] {
  return Array.from({ length: slots }, (_, s) => {
    const col = status.map((p) => p[s] ?? 'busy');
    const free = col.filter((x) => x === 'free').length;
    const maybe = col.filter((x) => x === 'maybe').length;
    return { slot: s, free, maybe, busy: col.length - free - maybe, odd: odd.filter((p) => p[s]).length, all: col.length > 0 && free === col.length };
  });
}

/** The slots best first: most people free, then most who might be, then the fewest at an odd hour, then the earliest. */
export const rankSlots = (scores: SlotScore[]): SlotScore[] => [...scores].sort((a, b) => b.free - a.free || b.maybe - a.maybe || a.odd - b.odd || a.slot - b.slot);
