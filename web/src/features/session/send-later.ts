// The times Send later offers and what its repeats are, as plain functions of a moment in the browser's time zone (the
// person's: the server reads a time of day in the zone the page reports). A one-off is an instant; a repeat is a schedule
// the server's tasks already run: every day and every weekday and every week are a time of day on some days, a date each
// month is a cron expression ("0 9 5 * *").
import type { ScheduledMessage, TaskSchedule } from '@shared/types';

export type Every = 'daily' | 'weekdays' | 'weekly' | 'monthly';

/** A repeat as its dialog has it: how often, at what time ("09:00"), on which weekday (0 Sunday to 6) or date of the month. */
export interface Repeat {
  every: Every;
  time: string;
  day: number;
  date: number;
}

export interface QuickTime {
  id: 'hour' | 'evening' | 'tomorrow' | 'monday';
  at: number;
}

const at = (d: Date, h: number, m = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m, 0, 0).getTime();
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);

/**
 * The quick choices: in an hour, this evening (18:00), tomorrow morning (09:00) and next Monday morning (09:00). A time
 * already past (this evening at 20:00) is left out, and so is a Monday that is tomorrow, which is tomorrow morning.
 */
export function quickTimes(now: Date): QuickTime[] {
  const out: QuickTime[] = [{ id: 'hour', at: now.getTime() + 3_600_000 }];
  const evening = at(now, 18);
  if (evening > now.getTime() + 60_000) out.push({ id: 'evening', at: evening });
  const tomorrow = at(addDays(now, 1), 9);
  out.push({ id: 'tomorrow', at: tomorrow });
  const toMonday = (1 - now.getDay() + 7) % 7 || 7;
  const monday = at(addDays(now, toMonday), 9);
  if (monday !== tomorrow) out.push({ id: 'monday', at: monday });
  return out;
}

/** "09:00" as hours and minutes, or null. */
export function parseTime(time: string): [number, number] | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return [Number(m[1]), Number(m[2])];
}

/** The schedule a repeat is: null when its time is not one. */
export function repeatSchedule(r: Repeat): TaskSchedule | null {
  const t = parseTime(r.time);
  if (!t) return null;
  const time = `${String(t[0]).padStart(2, '0')}:${String(t[1]).padStart(2, '0')}`;
  switch (r.every) {
    case 'daily':
      return { kind: 'daily', time };
    case 'weekdays':
      return { kind: 'daily', time, days: [1, 2, 3, 4, 5] };
    case 'weekly':
      return { kind: 'daily', time, days: [r.day] };
    case 'monthly':
      return r.date >= 1 && r.date <= 31 ? { kind: 'cron', expr: `${t[1]} ${t[0]} ${r.date} * *` } : null;
  }
}

/** A schedule as its repeat (for editing one), or null for a one-off or one this does not write. */
export function repeatOf(s: TaskSchedule): Repeat | null {
  if (s.kind === 'daily') {
    const days = s.days ?? [];
    const base = { time: s.time, day: 1, date: 1 };
    if (!days.length || days.length === 7) return { every: 'daily', ...base };
    if (days.join() === '1,2,3,4,5') return { every: 'weekdays', ...base };
    if (days.length === 1) return { every: 'weekly', ...base, day: days[0] };
    return null;
  }
  if (s.kind === 'cron') {
    const m = /^(\d{1,2}) (\d{1,2}) (\d{1,2}) \* \*$/.exec(s.expr);
    if (m) return { every: 'monthly', time: `${m[2].padStart(2, '0')}:${m[1].padStart(2, '0')}`, day: 1, date: Number(m[3]) };
  }
  return null;
}

/** The first moment a repeat goes after `from`, in the browser's zone (a month without its date is skipped); null when none in five years. */
export function firstOf(r: Repeat, from: Date): number | null {
  const t = parseTime(r.time);
  if (!t) return null;
  for (let i = 0; i < 366 * 5; i++) {
    const d = addDays(from, i);
    const wd = d.getDay();
    if (r.every === 'weekdays' && (wd === 0 || wd === 6)) continue;
    if (r.every === 'weekly' && wd !== r.day) continue;
    if (r.every === 'monthly' && d.getDate() !== r.date) continue;
    const when = at(d, t[0], t[1]);
    if (when > from.getTime()) return when;
  }
  return null;
}

/** The end of a day ("2026-12-31" from a date field), as the last moment a repeat may send; null when it is not a date. */
export function endOfDay(day: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return null;
  const t = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 23, 59, 0, 0).getTime();
  return Number.isFinite(t) ? t : null;
}

/** An instant as the value of a date field ("2026-12-31") and of a time field ("09:00"), in the browser's zone. */
export const dayValue = (ts: number) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const timeValue = (ts: number) => {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** A message's repeat, or null when it goes once. */
export const repeatOfMessage = (m: Pick<ScheduledMessage, 'schedule'>): Repeat | null => repeatOf(m.schedule);
