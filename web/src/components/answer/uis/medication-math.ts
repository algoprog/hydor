// The schedule maths behind the medications UI: when each medicine is due on a day, the week as a grid, the next dose
// against the clock, and when a supply runs out. Days are day numbers (plans-logic.ts dayNum), times minutes since midnight.
import { dayNum, keyOfNum, parseDay, weekdayOf } from './plans-logic';
import { parseClock } from './sleep-math';

/** The times of day the words stand for when an agent gives no clock time. */
export const SLOT_MINUTES: Record<string, number> = { morning: 8 * 60, breakfast: 8 * 60, noon: 12 * 60, midday: 12 * 60, lunch: 12 * 60, afternoon: 15 * 60, evening: 18 * 60, dinner: 18 * 60, night: 22 * 60, bedtime: 22 * 60 };

/** One time as minutes since midnight: a clock time or a word of the day ("morning", "bedtime"); null when neither. */
export function slotMinute(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 && v < 1440 ? Math.round(v) : null;
  if (typeof v !== 'string') return null;
  const w = v.trim().toLowerCase();
  if (w in SLOT_MINUTES) return SLOT_MINUTES[w];
  return parseClock(w);
}

/** A word of the day a minute falls in, for grouping ("morning", "noon", "evening", "bedtime"). */
export function slotName(minute: number): 'morning' | 'noon' | 'afternoon' | 'evening' | 'bedtime' {
  if (minute < 11 * 60) return 'morning';
  if (minute < 14 * 60) return 'noon';
  if (minute < 17 * 60) return 'afternoon';
  if (minute < 21 * 60) return 'evening';
  return 'bedtime';
}

export interface Med {
  name: string;
  /** Times of day, minutes since midnight, ascending and without repeats. */
  times: number[];
  /** First day of the course (a day number), or null: from the beginning. */
  from: number | null;
  /** Last day of the course, or null: it carries on. */
  to: number | null;
  /** Days of the week it is taken (0 Monday to 6 Sunday), or null for every day. */
  weekdays: number[] | null;
  /** Units used up at each dose (a tablet, 2 tablets): for the supply. */
  perDose: number;
  /** Units in hand and the day they were counted on (null: the day the card was first seen). */
  supply: number | null;
  supplyOn: number | null;
}

/** The first and last day of a course, from `from`, `to` and `days` (a number of days counting the first); `start` is the first day of one that has `days` and no `from`. Without either it has no first or last day. */
export function courseOf(from: number | null, to: number | null, days: number | null, start: number): { from: number | null; to: number | null } {
  const f = from ?? (days !== null && days >= 1 ? start : null);
  if (to !== null) return { from: f, to: f !== null ? Math.max(f, to) : to };
  if (days !== null && days >= 1 && f !== null) return { from: f, to: f + Math.floor(days) - 1 };
  return { from: f, to: null };
}

/** Is a medicine to be taken on a day. */
export function activeOn(m: Med, day: number): boolean {
  if (m.from !== null && day < m.from) return false;
  if (m.to !== null && day > m.to) return false;
  if (m.weekdays && !m.weekdays.includes(weekdayOf(day))) return false;
  return true;
}

export interface Dose {
  med: number;
  minute: number;
  day: number;
  /** Stable key for a tick: the medicine, the day and the time. */
  key: string;
}

export const doseKey = (med: number, day: number, minute: number) => `${med}@${keyOfNum(day)}@${minute}`;

/** Every dose due on a day, earliest first. */
export function dosesOn(meds: Med[], day: number): Dose[] {
  const out: Dose[] = [];
  meds.forEach((m, i) => {
    if (!activeOn(m, day)) return;
    for (const minute of m.times) out.push({ med: i, minute, day, key: doseKey(i, day, minute) });
  });
  return out.sort((a, b) => a.minute - b.minute || a.med - b.med);
}

/** The next dose at or after a moment (a day and a minute), looking up to a year ahead; null when there is none. */
export function nextDose(meds: Med[], day: number, minute: number, skip?: (d: Dose) => boolean): Dose | null {
  for (let d = day; d < day + 366; d++) {
    for (const dose of dosesOn(meds, d)) {
      if (d === day && dose.minute < minute) continue;
      if (skip?.(dose)) continue;
      return dose;
    }
  }
  return null;
}

/** How long until a dose, in minutes from a moment (a day and a minute). */
export const minutesUntil = (dose: { day: number; minute: number }, day: number, minute: number) => (dose.day - day) * 1440 + dose.minute - minute;

/** The week as a grid: for each medicine, the times it is taken on each of seven days from `first`. */
export function weekGrid(meds: Med[], first: number): { med: number; days: number[][] }[] {
  return meds.map((m, i) => ({ med: i, days: Array.from({ length: 7 }, (_, k) => (activeOn(m, first + k) ? m.times : [])) }));
}

/** Doses taken on an ordinary day. */
export const dosesPerDay = (m: Med) => m.times.length;

/** The day the supply runs out (the first day with a dose it cannot cover), or null when the course ends first, there is no supply, or it lasts a year. */
export function runOutDay(m: Med, today: number): number | null {
  if (m.supply === null || m.perDose <= 0 || !m.times.length) return null;
  const counted = m.supplyOn ?? today;
  let left = m.supply;
  for (let d = counted; d < counted + 400; d++) {
    if (!activeOn(m, d)) {
      if (m.to !== null && d > m.to) return null;
      continue;
    }
    for (let i = 0; i < m.times.length; i++) {
      if (left < m.perDose) return d;
      left -= m.perDose;
    }
  }
  return null;
}

/** Days of supply left from a day, counting the days up to the run-out day; null when the course ends first or without a supply. */
export function daysOfSupply(m: Med, today: number): number | null {
  const out = runOutDay(m, today);
  return out === null ? null : Math.max(0, out - Math.max(today, m.supplyOn ?? today));
}

/** Parses a medicine's days of the week: "Mon, Thu", ["monday"], [0, 3]. */
export function weekdaysOf(v: unknown): number[] | null {
  const list = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[\s,;/]+/).filter(Boolean) : [];
  const out = new Set<number>();
  for (const x of list) {
    if (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= 6) out.add(x);
    else {
      const i = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].indexOf(String(x).slice(0, 3).toLowerCase());
      if (i >= 0) out.add(i);
    }
  }
  return out.size && out.size < 7 ? [...out].sort((a, b) => a - b) : null;
}

/** A day an agent wrote ("2026-12-03") as a day number; null when it is not one. */
export const dayOf = (v: unknown): number | null => {
  const d = parseDay(v);
  return d ? dayNum(d) : null;
};

