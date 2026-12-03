// What the paycheck UI works out: gross pay less each deduction (an amount or a percent of gross) as take-home pay, the
// rates, and any of them per year, month, two weeks, week, day or hour. The deductions themselves are the agent's (tax
// rules vary by country); this only adds up and divides. Pure, so a test can hold it to known values (paycheck-math-test.ts).

export type PayPeriod = 'year' | 'month' | 'fortnight' | 'week' | 'day' | 'hour';
export const PAY_PERIODS: PayPeriod[] = ['year', 'month', 'fortnight', 'week', 'day', 'hour'];

export interface Hours {
  /** Hours worked in a week (40). */
  perWeek: number;
  /** Days worked in a week (5). */
  daysPerWeek: number;
  /** Weeks paid in a year (52). */
  weeks: number;
}

export const DEFAULT_HOURS: Hours = { perWeek: 40, daysPerWeek: 5, weeks: 52 };

/** How many of a period there are in a year. */
export function perYearCount(p: PayPeriod, h: Hours = DEFAULT_HOURS): number {
  switch (p) {
    case 'year':
      return 1;
    case 'month':
      return 12;
    case 'fortnight':
      return h.weeks / 2;
    case 'week':
      return h.weeks;
    case 'day':
      return h.weeks * h.daysPerWeek;
    case 'hour':
      return h.weeks * h.perWeek;
  }
}

/** A yearly amount as an amount for the period. */
export const inPeriod = (yearly: number, p: PayPeriod, h: Hours = DEFAULT_HOURS) => yearly / perYearCount(p, h);

/** An amount the agent gave for a period as a yearly one ("per month" 5,000 is 60,000). */
export const toYearly = (value: number, p: PayPeriod, h: Hours = DEFAULT_HOURS) => value * perYearCount(p, h);

/** The period named in words ("monthly", "per hour", "annual", "2 weeks"); year when it is not one. */
export function payPeriodOf(v: unknown): PayPeriod {
  const t = (typeof v === 'string' ? v : '').trim().toLowerCase();
  if (/hour|hr|\/h\b/.test(t)) return 'hour';
  if (/day|daily|diem/.test(t)) return 'day';
  if (/fortnight|bi-?week|two weeks|2 weeks|every other week/.test(t)) return 'fortnight';
  if (/week/.test(t)) return 'week';
  if (/month|\/mo\b/.test(t)) return 'month';
  return 'year';
}

export interface Item {
  name: string;
  /** Yearly. */
  amount: number;
  /** Of gross, 0 to 1 (or more for employer costs). */
  share: number;
  kind: string;
  note?: string;
}

export interface Raw {
  name: string;
  /** Yearly, when given. */
  amount: number | null;
  /** Percent of gross, when given. */
  percent: number | null;
  kind?: string;
  note?: string;
}

/** What a deduction is, from its own words: tax, social, health, pension, union, other. */
export function kindOf(name: string, kind?: string): string {
  const t = `${kind ?? ''} ${name}`.toLowerCase();
  if (/pension|retire|401|403|superannuation|rrsp|isa\b|provident/.test(t)) return 'pension';
  if (/health|medical|insurance|dental|vision|nhi|medicare/.test(t)) return 'health';
  if (/social|fica|national insurance|\bni\b|ahv|oasdi|cpp|\bei\b|unemployment|welfare/.test(t)) return 'social';
  if (/union|dues/.test(t)) return 'union';
  if (/tax|income|solidarity|church|levy|withholding|paye|lohnsteuer/.test(t)) return 'tax';
  return 'other';
}

/** Each deduction in yearly money: its amount, else its percent of gross; none when it is neither. */
export function resolve(gross: number, raw: Raw[]): Item[] {
  const out: Item[] = [];
  for (const r of raw) {
    const amount = r.amount !== null && Number.isFinite(r.amount) ? r.amount : r.percent !== null && Number.isFinite(r.percent) ? (gross * r.percent) / 100 : null;
    if (amount === null || !r.name) continue;
    out.push({ name: r.name, amount, share: gross > 0 ? amount / gross : 0, kind: kindOf(r.name, r.kind), note: r.note });
  }
  return out;
}

export interface Pay {
  gross: number;
  items: Item[];
  deducted: number;
  /** Gross less the deductions (never below 0). */
  net: number;
  /** Deductions as a share of gross. */
  effective: number;
  employer: Item[];
  /** What the job costs the employer: gross plus its own costs. */
  employerCost: number;
}

export function payOf(gross: number, deductions: Raw[], employer: Raw[] = []): Pay {
  const items = resolve(gross, deductions);
  const deducted = items.reduce((s, i) => s + i.amount, 0);
  const emp = resolve(gross, employer);
  return {
    gross,
    items,
    deducted,
    net: Math.max(0, gross - deducted),
    effective: gross > 0 ? deducted / gross : 0,
    employer: emp,
    employerCost: gross + emp.reduce((s, i) => s + i.amount, 0),
  };
}
