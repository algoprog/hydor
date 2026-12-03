// The dates and readings behind the "maintenance" UI (plans-maintenance.tsx): when each job is next due by the calendar and by
// use (km, hours, uses), whether it is overdue, due soon or fine, which to do first, and a calendar file of the dates.
import { addMonths, dayNum, dayOfNum, keyOfNum, parseDay, pad2 } from './plans-logic';

export interface Task {
  name: string;
  /** Every so many months (a year is 12), or every so many days; null for neither. */
  months: number | null;
  days: number | null;
  /** Every so much use, in `unit`; null for none. */
  use: number | null;
  unit: string;
  /** The day it was last done (a day number), and the reading of its unit then. */
  lastDay: number | null;
  lastUse: number | null;
}

export type Level = 'overdue' | 'soon' | 'fine' | 'unknown';

export interface Status {
  level: Level;
  /** When it falls due by the calendar (a day number). */
  dueDay: number | null;
  /** The reading it falls due at. */
  dueUse: number | null;
  /** Days to the calendar date (negative: past). */
  daysLeft: number | null;
  /** Use to go to the reading (negative: past). */
  useLeft: number | null;
  /** The day it is next due: the calendar date, or the day the reading is reached at the pace so far (when it can be told). */
  next: number | null;
  /** That day came from the pace of use, not the calendar. */
  projected: boolean;
  /** How much of its interval has gone, the larger of time and use (1: due). */
  used: number;
}

/** The days an interval lasts, for judging how much of it is gone. */
const intervalDays = (t: Task): number | null => (t.months !== null ? t.months * 30.4375 : t.days);

/** The reading each unit is at now → status. `readings` is by unit, lower case. */
export function statusOf(t: Task, today: number, readings: Record<string, number | undefined>): Status {
  const reading = readings[t.unit.toLowerCase()];
  const dueDay = t.lastDay === null ? null : t.months !== null ? addMonths(t.lastDay, t.months) : t.days !== null ? t.lastDay + t.days : null;
  const dueUse = t.use !== null && t.lastUse !== null ? t.lastUse + t.use : null;
  const daysLeft = dueDay === null ? null : dueDay - today;
  const useLeft = dueUse !== null && reading !== undefined ? dueUse - reading : null;
  const time = intervalDays(t);
  const usedTime = dueDay !== null && time ? (today - (t.lastDay as number)) / time : null;
  const usedUse = useLeft !== null && t.use ? 1 - useLeft / t.use : null;
  const used = Math.max(usedTime ?? -Infinity, usedUse ?? -Infinity);
  if (used === -Infinity) return { level: 'unknown', dueDay, dueUse, daysLeft, useLeft, next: dueDay, projected: false, used: 0 };
  // Due by use at the pace of use so far: needs a reading, the last one, and a few weeks of use to judge it by.
  let projected: number | null = null;
  if (useLeft !== null && t.lastDay !== null && t.lastUse !== null && reading !== undefined && today - t.lastDay >= 14 && reading > t.lastUse) {
    const pace = (reading - t.lastUse) / (today - t.lastDay);
    projected = useLeft <= 0 ? today : today + Math.ceil(useLeft / pace);
  }
  const candidates = [dueDay, projected].filter((x): x is number => x !== null);
  const next = candidates.length ? Math.min(...candidates) : null;
  const soonDays = Math.max(7, Math.min(30, Math.round((time ?? 0) * 0.15)));
  const overdue = (daysLeft !== null && daysLeft < 0) || (useLeft !== null && useLeft <= 0);
  const soon = (daysLeft !== null && daysLeft <= soonDays) || (useLeft !== null && t.use !== null && useLeft <= t.use * 0.1) || (projected !== null && projected - today <= soonDays);
  return { level: overdue ? 'overdue' : soon ? 'soon' : 'fine', dueDay, dueUse, daysLeft, useLeft, next, projected: projected !== null && (dueDay === null || projected < dueDay), used };
}

const RANK: Record<Level, number> = { overdue: 0, soon: 1, unknown: 2, fine: 3 };

/** The jobs in the order to do them: overdue ones by how far gone, then due soon, then no record, then the rest by date. */
export function byUrgency(items: { status: Status }[]): number[] {
  return items
    .map((x, i) => i)
    .sort((a, b) => RANK[items[a].status.level] - RANK[items[b].status.level] || items[b].status.used - items[a].status.used || (items[a].status.next ?? Infinity) - (items[b].status.next ?? Infinity) || a - b);
}

/** A task's interval as words' parts: its months or days, which the view writes in the app's language. */
export function intervalOf(t: { months?: unknown; years?: unknown; weeks?: unknown; days?: unknown }): { months: number | null; days: number | null } {
  const n = (v: unknown) => {
    const x = typeof v === 'string' ? Number(v) : v;
    return typeof x === 'number' && Number.isFinite(x) && x > 0 ? x : null;
  };
  const months = n(t.months) ?? (n(t.years) !== null ? (n(t.years) as number) * 12 : null);
  const days = n(t.days) ?? (n(t.weeks) !== null ? (n(t.weeks) as number) * 7 : null);
  return { months, days: months === null ? days : null };
}

/** Today's day number and a day's date, for a task done today. */
export const dayText = (n: number) => keyOfNum(n);

/** An iCalendar file with an all-day event for each date. */
export function icsOf(events: { day: number; title: string; note?: string }[], stamp = new Date()): string {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const ymd = (n: number) => keyOfNum(n).replace(/-/g, '');
  const at = `${stamp.getUTCFullYear()}${pad2(stamp.getUTCMonth() + 1)}${pad2(stamp.getUTCDate())}T${pad2(stamp.getUTCHours())}${pad2(stamp.getUTCMinutes())}${pad2(stamp.getUTCSeconds())}Z`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Hydor//Answer UI//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH'];
  events.forEach((e, i) => {
    lines.push('BEGIN:VEVENT', `UID:maintenance-${ymd(e.day)}-${i}@hydor`, `DTSTAMP:${at}`, `DTSTART;VALUE=DATE:${ymd(e.day)}`, `DTEND;VALUE=DATE:${ymd(e.day + 1)}`, `SUMMARY:${esc(e.title)}`);
    if (e.note) lines.push(`DESCRIPTION:${esc(e.note)}`);
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export { dayNum, dayOfNum, parseDay };
