// The budgets' periods and what all sessions spent in them. A day runs from local midnight to the next, a month from its
// first day at midnight (the computer's time zone, as the Usage page counts them). Spending is the tokens each session used
// in the period (the indexer's hourly counts) at the model's API price, as the Usage page prices them, plus what other
// spending the app knows of adds (the hours of cloud boxes, server/cloud/).
import type { BudgetPeriod } from '../../shared/budget.ts';
import type { Agent } from '../../shared/types.ts';
import type { DB } from '../db.ts';
import { sessionFacts } from '../sessionFacts.ts';
import { rowCost } from './spend.ts';

/** When the period `now` is in began: the last local midnight, or the first of the month. */
export function periodStart(period: BudgetPeriod, now = Date.now()): number {
  const d = new Date(now);
  return period === 'daily' ? new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() : new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

/** When the next period begins. */
export function periodEnd(period: BudgetPeriod, now = Date.now()): number {
  const d = new Date(now);
  return period === 'daily' ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() : new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
}

/** Spending beyond the sessions' tokens: each gives what it cost since a time (ms), in dollars. */
const others = new Map<string, (start: number) => number>();
export function addSpendSource(name: string, since: (start: number) => number) {
  others.set(name, since);
}
function otherSpend(start: number): number {
  let usd = 0;
  for (const f of others.values()) {
    try {
      usd += f(start) || 0;
    } catch {}
  }
  return usd;
}

/** What every session (and every other source of spending) spent since `start`, at API prices; `unpriced`: some tokens have no known price. */
export function spentSince(db: DB, start: number): { usd: number; unpriced: boolean } {
  const extra = otherSpend(start);
  const rows = db
    .prepare('select key, agent, sum(tokens_in) as i, sum(tokens_cached) as c, sum(tokens_out) as o from activity where hour >= ? group by key, agent')
    .all(Math.floor(start / 3_600_000)) as { key: string; agent: Agent; i: number; c: number; o: number }[];
  if (!rows.length) return { usd: extra, unpriced: false };
  const { modelOf } = sessionFacts(db);
  let usd = extra;
  let unpriced = false;
  for (const r of rows) {
    const c = rowCost(db, { agent: r.agent, model: modelOf.get(r.key) ?? null, tokens_in: r.i, tokens_cached: r.c, tokens_out: r.o, cost_usd: null, parent_key: null });
    if (c == null) unpriced = true;
    else usd += c;
  }
  return { usd, unpriced };
}
