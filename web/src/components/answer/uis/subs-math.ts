// What the subscriptions UI works out: a price and its period as a cost a month and a year, and the next renewal from any
// date a charge fell on (a start or a past renewal), with the days left. Pure, so a test can hold it to known values
// (subs-math-test.ts).

export interface Period {
  /** The name it shows by (a key of the UI's own words): weekly, monthly… */
  id: 'weekly' | 'biweekly' | 'monthly' | 'bimonthly' | 'quarterly' | 'semiannual' | 'yearly';
  /** Charges in a year. */
  perYear: number;
  /** Between charges: whole days (weeks) or whole months. */
  every: { unit: 'day' | 'month'; n: number };
}

const P = (id: Period['id'], perYear: number, unit: 'day' | 'month', n: number): Period => ({ id, perYear, every: { unit, n } });

/** A period as agents write it ("monthly", "/mo", "every 3 months", "annual", "per week"); monthly when it is not one. */
export function periodOf(v: unknown): Period {
  const t = (typeof v === 'string' ? v : '').trim().toLowerCase();
  const m = /every\s+(\d+)\s*(day|week|month|year|yr|mo|wk)/.exec(t) ?? /^(\d+)\s*[- ]?(day|week|month|year|yr|mo|wk)s?$/.exec(t);
  if (m) {
    const n = Math.max(1, Number(m[1]));
    const u = m[2];
    if (u.startsWith('w')) return n === 1 ? P('weekly', 52, 'day', 7) : n === 2 ? P('biweekly', 26, 'day', 14) : { id: 'weekly', perYear: 52 / n, every: { unit: 'day', n: 7 * n } };
    if (u.startsWith('d')) return { id: 'weekly', perYear: 365 / n, every: { unit: 'day', n } };
    if (u.startsWith('y')) return n === 1 ? P('yearly', 1, 'month', 12) : { id: 'yearly', perYear: 1 / n, every: { unit: 'month', n: 12 * n } };
    return monthsOf(n);
  }
  if (/bi-?weekly|fortnight|every other week|two weeks|2 weeks|2-week/.test(t)) return P('biweekly', 26, 'day', 14);
  if (/week|\/w\b|\bwk\b|7 days/.test(t)) return P('weekly', 52, 'day', 7);
  if (/semi-?annual|half-?year|bi-?annual|twice a year|6 months|six months|6-month/.test(t)) return P('semiannual', 2, 'month', 6);
  if (/quarter|3 months|three months|3-month|every 3/.test(t)) return P('quarterly', 4, 'month', 3);
  if (/bi-?monthly|every other month|2 months|two months/.test(t)) return P('bimonthly', 6, 'month', 2);
  if (/year|annual|yearly|\/y\b|\byr\b|12 months/.test(t)) return P('yearly', 1, 'month', 12);
  return P('monthly', 12, 'month', 1);
}

function monthsOf(n: number): Period {
  if (n === 1) return P('monthly', 12, 'month', 1);
  if (n === 2) return P('bimonthly', 6, 'month', 2);
  if (n === 3) return P('quarterly', 4, 'month', 3);
  if (n === 6) return P('semiannual', 2, 'month', 6);
  if (n === 12) return P('yearly', 1, 'month', 12);
  return { id: 'monthly', perYear: 12 / n, every: { unit: 'month', n } };
}

export const perYear = (price: number, p: Period) => price * p.perYear;
export const perMonth = (price: number, p: Period) => (price * p.perYear) / 12;

export interface Day {
  y: number;
  /** 0 to 11. */
  m: number;
  d: number;
}

export const dayNumber = (x: Day) => Math.round(Date.UTC(x.y, x.m, x.d) / 86_400_000);
export const fromNumber = (n: number): Day => {
  const t = new Date(n * 86_400_000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate() };
};
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

/** A day `k` periods after the anchor: a month's end is kept for a day past it (31 January + 1 month = 28 February). */
export function addPeriods(anchor: Day, p: Period, k: number): Day {
  if (p.every.unit === 'day') return fromNumber(dayNumber(anchor) + p.every.n * k);
  const t = anchor.y * 12 + anchor.m + p.every.n * k;
  const y = Math.floor(t / 12);
  const m = ((t % 12) + 12) % 12;
  return { y, m, d: Math.min(anchor.d, daysIn(y, m)) };
}

/** The first charge on or after `today`, counted from a day a charge fell on (an anchor in the past). */
export function nextCharge(anchor: Day, p: Period, today: Day): Day {
  const t = dayNumber(today);
  let k: number;
  if (p.every.unit === 'day') k = Math.max(0, Math.ceil((t - dayNumber(anchor)) / p.every.n));
  else k = Math.max(0, Math.floor(((today.y - anchor.y) * 12 + (today.m - anchor.m)) / p.every.n) - 1);
  // Month lengths differ: from a safe low guess, step up to the first one that is not before today.
  while (dayNumber(addPeriods(anchor, p, k)) < t) k++;
  return addPeriods(anchor, p, k);
}

/** The renewal that comes next, with the days left (0 is today). An anchor in the future is its own first charge. */
export function renewal(anchor: Day, p: Period, today: Day): { date: Day; days: number } {
  const t = dayNumber(today);
  if (dayNumber(anchor) >= t) return { date: anchor, days: dayNumber(anchor) - t };
  const date = nextCharge(anchor, p, today);
  return { date, days: dayNumber(date) - t };
}

/** A date as agents write it ("2026-12-14", "2026-12") as a day; null when it is not one. */
export function readDay(v: unknown): Day | null {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(typeof v === 'string' ? v.trim() : '');
  if (!m) return null;
  const mo = Number(m[2]) - 1;
  if (mo < 0 || mo > 11) return null;
  return { y: Number(m[1]), m: mo, d: Math.max(1, Math.min(daysIn(Number(m[1]), mo), Number(m[3] ?? 1))) };
}

/** A day as agents write it: 2026-12-14. */
export const iso = (x: Day) => `${String(x.y).padStart(4, '0')}-${String(x.m + 1).padStart(2, '0')}-${String(x.d).padStart(2, '0')}`;
