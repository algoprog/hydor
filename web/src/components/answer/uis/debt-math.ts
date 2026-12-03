// What the debt payoff UI works out: a list of debts paid month by month under three strategies, with a payment freed by
// a closed debt rolling into the next one. Pure, so a test can hold it to known values (debt-math-test.ts).

export interface Debt {
  name: string;
  /** What is owed now. */
  balance: number;
  /** The yearly interest in % (19.9). */
  rate: number;
  /** The least to pay each month. */
  minimum: number;
}

export type Strategy = 'avalanche' | 'snowball' | 'minimum';

export interface Month {
  /** 1 for the first month. */
  n: number;
  /** All paid this month. */
  paid: number;
  interest: number;
  /** What is owed at the end of the month, in all and per debt (the order of the input). */
  total: number;
  balances: number[];
  /** The debt the money above the minimums went to (an index), or -1. */
  target: number;
}

export interface Plan {
  strategy: Strategy;
  /** Months until nothing is owed; the cap when it never is. */
  months: number;
  /** False when some debt is still open at the cap (its payment never beats its interest). */
  done: boolean;
  interest: number;
  paid: number;
  /** In the order the debts close: which, and in which month (1-based). */
  closed: { index: number; month: number }[];
  /** Debts that never close within the cap. */
  open: number[];
  /** The start (month 0) and each month's end. */
  rows: Month[];
}

/** Fifty years: a debt whose payment does not beat its interest stops there. */
export const CAP = 600;

const money = (n: number) => Math.round(n * 100) / 100;

/** The order debts are paid in: highest rate first (avalanche), smallest balance first (snowball). */
export function order(debts: Debt[], strategy: Strategy): number[] {
  const idx = debts.map((_, i) => i);
  if (strategy === 'snowball') return idx.sort((a, b) => debts[a].balance - debts[b].balance || debts[b].rate - debts[a].rate || a - b);
  return idx.sort((a, b) => debts[b].rate - debts[a].rate || debts[a].balance - debts[b].balance || a - b);
}

/**
 * Every month: interest is added, each open debt gets its minimum, and what is left of the monthly budget (the minimums
 * of all the debts as they started, plus `extra`) goes to the first open debt in the strategy's order, then the next.
 * "minimum" pays minimums only: nothing extra, and a closed debt's payment is not passed on.
 */
export function simulate(debts: Debt[], extra: number, strategy: Strategy, cap = CAP): Plan {
  const bal = debts.map((d) => Math.max(0, d.balance));
  const rate = debts.map((d) => Math.max(0, d.rate) / 100 / 12);
  const mins = debts.map((d) => Math.max(0, d.minimum));
  const rank = order(debts, strategy);
  const budget = strategy === 'minimum' ? 0 : mins.reduce((s, m) => s + m, 0) + Math.max(0, extra);
  const plan: Plan = { strategy, months: 0, done: false, interest: 0, paid: 0, closed: [], open: [], rows: [] };
  const closedAt = new Set<number>();
  bal.forEach((b, i) => {
    if (b <= 0.005) closedAt.add(i);
  });
  plan.rows.push({ n: 0, paid: 0, interest: 0, total: money(bal.reduce((s, b) => s + b, 0)), balances: bal.map(money), target: -1 });
  let month = 0;
  while (closedAt.size < debts.length && month < cap) {
    month++;
    let interest = 0;
    let paid = 0;
    for (let i = 0; i < bal.length; i++) {
      if (bal[i] <= 0) continue;
      const it = bal[i] * rate[i];
      bal[i] += it;
      interest += it;
    }
    let room = strategy === 'minimum' ? Infinity : budget;
    for (let i = 0; i < bal.length; i++) {
      if (bal[i] <= 0) continue;
      const p = Math.min(bal[i], mins[i]);
      bal[i] -= p;
      paid += p;
      room -= p;
    }
    let target = -1;
    if (strategy !== 'minimum')
      for (const i of rank) {
        if (room <= 0.000001) break;
        if (bal[i] <= 0) continue;
        const p = Math.min(bal[i], room);
        bal[i] -= p;
        paid += p;
        room -= p;
        if (target < 0) target = i;
      }
    for (let i = 0; i < bal.length; i++)
      if (!closedAt.has(i) && bal[i] <= 0.005) {
        bal[i] = 0;
        closedAt.add(i);
        plan.closed.push({ index: i, month });
      }
    plan.interest += interest;
    plan.paid += paid;
    plan.rows.push({ n: month, paid: money(paid), interest: money(interest), total: money(bal.reduce((s, b) => s + b, 0)), balances: bal.map(money), target });
    // Nothing paid, nothing can change: stop at once.
    if (paid <= 0.000001) break;
  }
  plan.months = month;
  plan.done = closedAt.size >= debts.length;
  plan.open = debts.map((_, i) => i).filter((i) => !closedAt.has(i));
  plan.interest = money(plan.interest);
  plan.paid = money(plan.paid);
  return plan;
}

/** A month added to a start month ("2027-01" is month 1): the date as year and month index (0-11). */
export function monthAt(start: { year: number; month: number }, n: number): { year: number; month: number } {
  const t = start.year * 12 + start.month + Math.max(0, n - 1);
  return { year: Math.floor(t / 12), month: t % 12 };
}

/** Months as whole years and months. */
export const span = (months: number) => ({ years: Math.floor(months / 12), months: months % 12 });

/** The balances, one point every `step` months, for a chart: always the start and the end. */
export function sample(rows: Month[], maxPoints = 48): Month[] {
  if (rows.length <= maxPoints) return rows;
  const step = Math.ceil((rows.length - 1) / (maxPoints - 1));
  const out = rows.filter((_, i) => i % step === 0);
  if (out[out.length - 1] !== rows[rows.length - 1]) out.push(rows[rows.length - 1]);
  return out;
}
