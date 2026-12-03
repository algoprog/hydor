// What the retirement UI works out: the sum needed for a yearly spending at a withdrawal rate, the time to reach it from
// savings and yearly saving at a real return, the portfolio growing and then drawn down to an end age, and the "coast"
// number. Everything is in today's money (the return is after inflation). Monthly steps: the return compounds each
// month at the yearly rate's equivalent, contributions and withdrawals come at each month's end. Pure, so a test can hold
// it to known values (retire-math-test.ts).

export interface Inputs {
  /** Age now. */
  age: number;
  /** Saved now. */
  savings: number;
  /** Added each year. */
  saving: number;
  /** The real yearly return in %. */
  ret: number;
  /** Spent each year in retirement. */
  spending: number;
  /** Yearly income in retirement that is not drawn from the portfolio (a state pension). */
  otherIncome: number;
  /** The yearly share of the portfolio drawn, in % (4: a sum of 25 times the spending). */
  rate: number;
  /** The age retired at: null for the age the sum is reached. */
  retireAge: number | null;
  /** The age the money must last to. */
  endAge: number;
}

/** Longest planned: a hundred years. */
export const MAX_MONTHS = 1200;

/** The sum that lets spending be drawn at the rate: spending over the rate (4% is 25 times). */
export function needed(spending: number, otherIncome: number, rate: number): number {
  const draw = Math.max(0, spending - Math.max(0, otherIncome));
  return rate > 0 ? draw / (rate / 100) : Infinity;
}

const monthly = (yearlyPct: number) => (1 + yearlyPct / 100) ** (1 / 12) - 1;

/** The first month the portfolio reaches `target` (0 when it is there already), or null within a hundred years. */
export function monthsToReach(savings: number, saving: number, ret: number, target: number): number | null {
  if (!Number.isFinite(target)) return null;
  if (savings >= target) return 0;
  const m = monthly(ret);
  const c = Math.max(0, saving) / 12;
  let bal = Math.max(0, savings);
  for (let k = 1; k <= MAX_MONTHS; k++) {
    bal = bal * (1 + m) + c;
    if (bal >= target) return k;
  }
  return null;
}

/** What is enough today, with nothing more saved, to be `target` in `years` years at the return. */
export const coastNumber = (target: number, ret: number, years: number) => (Number.isFinite(target) ? target / (1 + ret / 100) ** Math.max(0, years) : Infinity);

export interface Point {
  /** Years from now (a whole number). */
  year: number;
  age: number;
  balance: number;
  phase: 'save' | 'draw';
}

export interface Plan {
  need: number;
  /** Months from now until the sum is reached, or null (not within a hundred years). */
  reachMonths: number | null;
  /** The age the sum is reached. */
  reachAge: number | null;
  /** The age retired at in the chart: the one given, else the age the sum is reached. */
  retireAge: number | null;
  /** The age the "coast" number is worked out for (the one retired at when given, else 65 or later). */
  coastAge: number;
  coast: number;
  /** The portfolio now against the coast number: already enough when 1 or more. */
  coastShare: number;
  points: Point[];
  /** The age the money runs out, or null when it lasts to the end age. */
  depletedAge: number | null;
  /** What is left at the end age (0 when it ran out). */
  endBalance: number;
  /** Where along the way: each share of the sum, and when the coast number was passed, as years from now (null: never). */
  milestones: { id: '25' | '50' | '75' | 'coast' | 'full'; year: number | null; age: number | null }[];
}

/** The balance at each month end from now, saving until `stopMonths`, then drawing `draw` a year (needs `months` long). */
function run(i: Inputs, stopMonths: number, months: number): number[] {
  const m = monthly(i.ret);
  const c = Math.max(0, i.saving) / 12;
  const w = Math.max(0, i.spending - Math.max(0, i.otherIncome)) / 12;
  const out = [Math.max(0, i.savings)];
  let bal = out[0];
  for (let k = 1; k <= months; k++) {
    bal = k <= stopMonths ? bal * (1 + m) + c : Math.max(0, bal * (1 + m) - w);
    out.push(bal);
  }
  return out;
}

export function plan(i: Inputs): Plan {
  const need = needed(i.spending, i.otherIncome, i.rate);
  const reachMonths = monthsToReach(i.savings, i.saving, i.ret, need);
  const stopMonths = i.retireAge !== null ? Math.max(0, Math.round((i.retireAge - i.age) * 12)) : reachMonths ?? MAX_MONTHS;
  const reachAge = reachMonths === null ? null : i.age + reachMonths / 12;
  const retireAge = i.retireAge !== null ? i.retireAge : reachAge;
  const coastAge = i.retireAge !== null ? i.retireAge : Math.max(65, i.age);
  const coast = coastNumber(need, i.ret, coastAge - i.age);
  const retireAt = i.age + stopMonths / 12;
  const totalMonths = Math.max(stopMonths, Math.round((Math.max(i.endAge, retireAt + 1) - i.age) * 12));
  const bal = run(i, stopMonths, Math.min(MAX_MONTHS, totalMonths));
  const points: Point[] = [];
  for (let k = 0; k < bal.length; k += 12) points.push({ year: k / 12, age: i.age + k / 12, balance: bal[k], phase: k < stopMonths ? 'save' : 'draw' });
  // Where the saving stops the chart should show the turn itself.
  if (stopMonths % 12 !== 0 && stopMonths < bal.length) points.push({ year: stopMonths / 12, age: retireAt, balance: bal[stopMonths], phase: 'draw' });
  points.sort((a, b) => a.year - b.year);
  let depletedAge: number | null = null;
  if (retireAge !== null) for (let k = stopMonths + 1; k < bal.length; k++) if (bal[k] <= 0.005) {
    depletedAge = i.age + k / 12;
    break;
  }
  const endBalance = bal[bal.length - 1];
  const firstAtLeast = (f: (k: number) => number) => {
    for (let k = 0; k <= Math.min(stopMonths, bal.length - 1); k++) if (bal[k] >= f(k)) return k;
    return null;
  };
  const share = (s: number) => {
    const k = firstAtLeast(() => need * s);
    return k === null || !Number.isFinite(need) ? null : k / 12;
  };
  const coastK = firstAtLeast((k) => coastNumber(need, i.ret, coastAge - i.age - k / 12));
  const years = (k: number | null) => (k === null ? null : k / 12);
  const ms: Plan['milestones'] = [
    { id: '25', year: share(0.25), age: null },
    { id: '50', year: share(0.5), age: null },
    { id: '75', year: share(0.75), age: null },
    { id: 'coast', year: years(coastK), age: null },
    { id: 'full', year: share(1), age: null },
  ];
  for (const x of ms) x.age = x.year === null ? null : i.age + x.year;
  return {
    need,
    reachMonths,
    reachAge,
    retireAge,
    coastAge,
    coast,
    coastShare: coast > 0 && Number.isFinite(coast) ? Math.max(0, i.savings) / coast : 0,
    points,
    depletedAge,
    endBalance,
    milestones: ms,
  };
}
