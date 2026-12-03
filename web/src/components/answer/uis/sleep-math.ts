// The numbers behind the sleep-times UI: sleep cycles (90 minutes by default, 15 minutes to fall asleep), the bedtimes
// that wake you at the end of one, and the wake-up times when you go to sleep now or at a given time.
// Times are minutes since midnight; a result may be past 24:00 or before 0:00, `clock` brings it into one day.

export const DAY_MIN = 1440;
export const DEFAULT_CYCLE = 90;
export const DEFAULT_FALL_ASLEEP = 15;

export interface SleepOption {
  cycles: number;
  /** Minutes asleep: the cycles only, without the time to fall asleep. */
  sleepMinutes: number;
  /** The time of day (minutes since midnight, 0 to 1439) to go to bed, or to wake up. */
  at: number;
  /** Seven to nine hours of sleep: what adults are advised. */
  recommended: boolean;
}

/** A time of day in minutes since midnight, 0 to 1439. */
export const clock = (m: number): number => ((Math.round(m) % DAY_MIN) + DAY_MIN) % DAY_MIN;

/** "07:30", "7:30", "7.30", "7:30 pm", "7pm", "19" as minutes since midnight; null when it is not a time. */
export function parseClock(v: unknown): number | null {
  if (typeof v !== 'string') return null;
  const m = /^\s*(\d{1,2})(?:[:.h](\d{2}))?\s*([ap])?\.?m?\.?\s*$/i.exec(v);
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (min > 59) return null;
  if (m[3]) {
    if (h < 1 || h > 12) return null;
    h = (h % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0);
  } else if (h > 24 || (h === 24 && min > 0)) return null;
  return clock(h * 60 + min);
}

const recommended = (sleepMinutes: number) => sleepMinutes >= 420 && sleepMinutes <= 540;

/** Bedtimes for a wake-up time: 6, 5, 4 cycles (the earliest bedtime first) with the time to fall asleep taken into account. */
export function bedtimesFor(wake: number, cycle = DEFAULT_CYCLE, fall = DEFAULT_FALL_ASLEEP, cycles: number[] = [6, 5, 4]): SleepOption[] {
  return cycles.map((n) => ({ cycles: n, sleepMinutes: n * cycle, at: clock(wake - n * cycle - fall), recommended: recommended(n * cycle) }));
}

/** Wake-up times for going to bed at a time: 4, 5, 6 cycles after falling asleep (the earliest first). */
export function wakeTimesFor(bed: number, cycle = DEFAULT_CYCLE, fall = DEFAULT_FALL_ASLEEP, cycles: number[] = [4, 5, 6]): SleepOption[] {
  return cycles.map((n) => ({ cycles: n, sleepMinutes: n * cycle, at: clock(bed + fall + n * cycle), recommended: recommended(n * cycle) }));
}

/** Hours of sleep as "7 h 30 min", "9 h", "45 min". */
export function hoursText(minutes: number, h = 'h', min = 'min'): string {
  const hh = Math.floor(minutes / 60);
  const mm = Math.round(minutes % 60);
  return hh ? `${hh} ${h}${mm ? ` ${mm} ${min}` : ''}` : `${mm} ${min}`;
}

/** The cycle length and time to fall asleep an agent gave, kept to sensible limits (60 to 120 and 0 to 60 minutes). */
export const limited = (v: unknown, dflt: number, lo: number, hi: number): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n))) : dflt;
};
