// What the job offers UI works out: each offer's pay year by year over a horizon (base with raises, target bonus, sign-on
// and relocation in year one, equity vesting on a schedule at a share price that moves with a slider, retirement match,
// benefits), optionally scaled for the cost of living. Pure, so a test can hold it to known values (offers-math-test.ts).

export interface Offer {
  name: string;
  base: number;
  /** Target bonus, % of base. */
  bonusPct: number;
  /** Paid in year one. */
  signOn: number;
  /** What a grant is worth at the grant: it vests over `vestYears`. */
  equity: number;
  vestYears: number;
  /** Nothing vests before this month. */
  cliffMonths: number;
  vest: 'monthly' | 'quarterly' | 'yearly';
  /** Stock paid each year (RSUs vesting as they come), worth this at today's price. */
  rsuPerYear: number;
  /** Retirement match, % of base. */
  matchPct: number;
  /** Yearly worth of benefits. */
  benefits: number;
  /** Paid in year one. */
  relocation: number;
  /** Yearly raise on the base, %. */
  raisePct: number;
  /** The cost of living there, 100 being the baseline; null when not given. */
  col: number | null;
}

export const PARTS = ['base', 'bonus', 'signOn', 'equity', 'match', 'benefits', 'relocation'] as const;
export type Part = (typeof PARTS)[number];

export interface Year {
  year: number;
  parts: Record<Part, number>;
  total: number;
}

/** The share of a grant vested after `m` months. */
export function vested(m: number, o: Pick<Offer, 'vestYears' | 'cliffMonths' | 'vest'>): number {
  const all = Math.max(1, o.vestYears * 12);
  if (m < o.cliffMonths) return 0;
  const step = o.vest === 'yearly' ? 12 : o.vest === 'quarterly' ? 3 : 1;
  return Math.min(1, (Math.floor(m / step) * step) / all);
}

/** The share price after `t` years as a multiple of today's, when it changes by `growth` (-0.5 to 2) over `horizon` years. */
export const priceAt = (t: number, growth: number, horizon: number) => Math.max(0.0001, 1 + growth) ** (t / Math.max(1, horizon));

/** One offer's pay in each of `years` years. `growth`: the change in the share price over those years (0.5 is +50%). */
export function payByYear(o: Offer, years: number, growth: number): Year[] {
  const out: Year[] = [];
  for (let y = 1; y <= years; y++) {
    let equity = 0;
    for (let m = (y - 1) * 12 + 1; m <= y * 12; m++) {
      const price = priceAt(m / 12, growth, years);
      equity += (vested(m, o) - vested(m - 1, o)) * o.equity * price;
      equity += (o.rsuPerYear / 12) * price;
    }
    const base = o.base * (1 + o.raisePct / 100) ** (y - 1);
    const parts: Record<Part, number> = {
      base,
      bonus: (base * o.bonusPct) / 100,
      signOn: y === 1 ? o.signOn : 0,
      equity,
      match: (base * o.matchPct) / 100,
      benefits: o.benefits,
      relocation: y === 1 ? o.relocation : 0,
    };
    out.push({ year: y, parts, total: PARTS.reduce((s, p) => s + parts[p], 0) });
  }
  return out;
}

/** The same pay as if lived on at the baseline's prices: dearer cities buy less. */
export function adjust(ys: Year[], col: number | null): Year[] {
  if (col === null || !(col > 0)) return ys;
  const f = 100 / col;
  return ys.map((y) => ({ year: y.year, parts: Object.fromEntries(PARTS.map((p) => [p, y.parts[p] * f])) as Record<Part, number>, total: y.total * f }));
}

export const sumYears = (ys: Year[]) => ys.reduce((s, y) => s + y.total, 0);

export const sumPart = (ys: Year[], p: Part) => ys.reduce((s, y) => s + y.parts[p], 0);

/** The index of the offer with the most pay; -1 when there are none. A tie goes to the first. */
export function best(totals: number[]): number {
  let b = -1;
  totals.forEach((t, i) => {
    if (b < 0 || t > totals[b] + 1e-9) b = i;
  });
  return b;
}
