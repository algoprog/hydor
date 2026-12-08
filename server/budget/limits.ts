// The daily and monthly budgets: what all sessions together may spend in a day or a month, at API prices. Each has
// checkpoints like a session's cap, and an action at its limit: stop new turns, ask, or move sessions to a cheaper model.
// A day runs to local midnight and a month to the first of the next, when everything starts over. A checkpoint never pauses
// a turn here (there is no one turn to pause): it asks in the Inbox and the notifications, and the answer decides what the
// sessions' next messages do. Turns already running finish; it is the next message of each session that waits, or moves.
import crypto from 'node:crypto';
import {
  checkpointLabel,
  DEFAULT_CHECK_AT,
  DEFAULT_LIMIT,
  dueCheckpoint,
  LIMIT_ACTIONS,
  parseBudget,
  parseCheckAt,
  usd,
  type BudgetLimit,
  type BudgetPeriod,
  type BudgetSettings,
  type BudgetStanding,
  type LimitAction,
} from '../../shared/budget.ts';
import { isTier, tierLabel } from '../../shared/tiers.ts';
import type { InboxItem } from '../../shared/inbox.ts';
import type { ApprovalRequest } from '../../shared/types.ts';
import type { ApprovalAnswer } from '../agents/live.ts';
import { HttpError } from '../auth.ts';
import type { Deps } from '../features/types.ts';
import { announce, checkpointCard, CHEAPER, DECISIONS, KEEP, RAISE, raisedTo, STOP } from './cards.ts';
import { moveCheaper } from './cheaper.ts';
import { periodEnd, periodStart, spentSince } from './period.ts';
import { loadSettings, loadStore, saveSettings, saveStore, type LimitState } from './store.ts';

export const PERIODS: BudgetPeriod[] = ['daily', 'monthly'];
const NAME: Record<BudgetPeriod, { budget: string; now: string; key: string }> = {
  daily: { budget: 'daily budget', now: 'today', key: 'budget:daily' },
  monthly: { budget: 'monthly budget', now: 'this month', key: 'budget:monthly' },
};

/** The key a budget's card is answered under (what the chat apps' buttons carry), and back. */
export const limitKey = (p: BudgetPeriod) => NAME[p].key;
export const periodOfKey = (key: string): BudgetPeriod | null => PERIODS.find((p) => NAME[p].key === key) ?? null;

export const budgetsOf = (d: Deps): BudgetSettings => loadSettings(d.db);

/** What was sent for one budget ({ usd, checkAt, action, tier }), checked and merged into what it was; an error says what is wrong. */
function cleanLimit(v: unknown, was: BudgetLimit): BudgetLimit {
  if (v === null) return { ...was, usd: undefined };
  if (!v || typeof v !== 'object') throw new HttpError(400, 'A budget is { usd, checkAt, action, tier }');
  const o = v as Record<string, unknown>;
  const out: BudgetLimit = { ...was };
  if ('usd' in o) {
    const p = parseBudget(o.usd);
    if (!p) throw new HttpError(400, 'A budget is an amount in dollars, from $0.01 to $100,000, or null for none');
    out.usd = p.cap ?? undefined;
  }
  if ('checkAt' in o) {
    const c = o.checkAt == null ? DEFAULT_CHECK_AT : parseCheckAt(o.checkAt);
    if (!c || c.some((a) => a.startsWith('w'))) throw new HttpError(400, 'Checkpoints are shares of the budget ("50%") or amounts ("$4"), up to 8');
    out.checkAt = c;
  }
  if ('action' in o) {
    if (!LIMIT_ACTIONS.some((a) => a.id === o.action)) throw new HttpError(400, 'What happens at the limit is stop, ask or cheaper');
    out.action = o.action as LimitAction;
  }
  if ('tier' in o) {
    if (!isTier(o.tier) || o.tier === 'max') throw new HttpError(400, 'A cheaper model is the quick, standard or best tier');
    out.tier = o.tier;
  }
  return out;
}

/** Changes the budgets: what is sent for each, the rest as it was. A period whose limit changed is looked at again (a raised budget lets sessions go on). */
export function setBudgets(d: Deps, body: unknown, now = Date.now()): BudgetSettings {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const was = loadSettings(d.db);
  const next: BudgetSettings = { ...was };
  for (const p of PERIODS) if (p in b) next[p] = cleanLimit(b[p], was[p]);
  saveSettings(d.db, next);
  const store = loadStore(d.db);
  for (const p of PERIODS) {
    if (JSON.stringify(next[p]) === JSON.stringify(was[p])) continue;
    const st = store.limits[p];
    if (!st) continue;
    // A new limit is a new question: what is behind the spending is not asked again, and a period held at the old limit is open
    // again unless the new one is already spent.
    st.seen = Math.max(st.seen, currentSpend(d, p, now, true).usd);
    st.mode = 'open';
    st.allowPast = false;
    st.extra = 0;
    delete st.card;
  }
  saveStore(d.db, store);
  for (const p of PERIODS) asks(d, p, !!store.limits[p]?.card);
  return next;
}

// ---- spending in the period ----------------------------------------------------------------------------------------

/** What the period has cost, kept a moment: every message and every model call asks. */
const spendCache = new Map<string, { at: number; v: { usd: number; unpriced: boolean } }>();
export const dropSpendCache = () => spendCache.clear();
/** Dollars the running turns have spent beyond what the indexer has counted (the sessions' own count, from index.ts). */
let ahead: () => number = () => 0;
export const setLiveAhead = (fn: () => number) => (ahead = fn);

function currentSpend(d: Deps, period: BudgetPeriod, now: number, fresh = false): { usd: number; unpriced: boolean } {
  const start = periodStart(period, now);
  const key = `${period}:${start}`;
  const hit = spendCache.get(key);
  const v = hit && !fresh && Date.now() - hit.at < 2000 ? hit.v : spentSince(d.db, start);
  if (v !== hit?.v) spendCache.set(key, { at: Date.now(), v });
  return { usd: v.usd + ahead(), unpriced: v.unpriced };
}

/** The period's state, begun again when the period is new. */
function stateOf(d: Deps, period: BudgetPeriod, now: number): LimitState {
  const store = loadStore(d.db);
  const start = periodStart(period, now);
  let st = store.limits[period];
  if (!st || st.start !== start) {
    st = store.limits[period] = { start, seen: 0, extra: 0, mode: 'open' };
    saveStore(d.db, store);
  }
  return st;
}

/** Where a budget stands now; the period rolls over here when it has. */
export function standing(d: Deps, period: BudgetPeriod, now = Date.now(), fresh = false): BudgetStanding {
  const s = loadSettings(d.db)[period];
  const st = stateOf(d, period, now);
  const sp = currentSpend(d, period, now, fresh);
  const limitUsd = s.usd != null ? Math.round((s.usd + st.extra) * 100) / 100 : undefined;
  return {
    ...s,
    period,
    ...(limitUsd != null ? { limitUsd } : {}),
    spentUsd: sp.usd,
    startedAt: st.start,
    resetsAt: periodEnd(period, now),
    mode: limitUsd != null ? st.mode : 'open',
    reached: limitUsd != null && sp.usd >= limitUsd,
    ...(st.card ? { asking: { id: st.card.card.id, at: st.card.card.createdAt ?? 0 } } : {}),
    ...(sp.unpriced ? { unpriced: true } : {}),
  };
}

// ---- the cards -------------------------------------------------------------------------------------------------------

function cardFor(d: Deps, period: BudgetPeriod, kind: 'checkpoint' | 'limit', o: { spent: number; limit: number; label?: string; tier: BudgetLimit['tier'] }): ApprovalRequest {
  const n = NAME[period];
  const lines =
    kind === 'checkpoint'
      ? [`You asked to be asked at ${o.label}. Nothing is paused: sessions go on until the limit. What you answer decides what their next messages do.`]
      : [`The ${n.budget} is used up, so new messages wait for your answer. Turns already running finish.`];
  const raise = raisedTo(o.limit);
  return checkpointCard({
    id: `budget-${period}-${crypto.randomBytes(4).toString('hex')}`,
    title: kind === 'checkpoint' ? `Spent ${usd(o.spent)} of the ${usd(o.limit)} ${n.budget}` : `The ${n.budget} of ${usd(o.limit)} is used up (${usd(o.spent)} spent)`,
    detail: [...lines, `It starts over ${period === 'daily' ? 'at midnight' : 'on the first of the month'}.`].join('\n\n'),
    raise: `Raise ${n.now}'s budget to ${usd(raise)}`,
    cheaper: `Move sessions to ${tierLabel(o.tier)} models`,
    stop: 'Stop new turns',
    keep: kind === 'limit' ? `Keep going ${n.now}` : 'Keep going',
  });
}

/** The pages hear that a budget asks (or stopped asking): the Inbox's count. */
const told = new Map<string, boolean>();
function asks(d: Deps, period: BudgetPeriod, on: boolean) {
  if (told.get(`${period}`) === on) return;
  told.set(`${period}`, on);
  d.broadcast({ t: 'feature', id: 'budget', key: limitKey(period), data: { asking: on } });
}

function say(d: Deps, period: BudgetPeriod, card: ApprovalRequest) {
  asks(d, period, true);
  announce(d, { key: limitKey(period), title: `${period === 'daily' ? 'Daily' : 'Monthly'} budget`, body: card.title, agent: 'claude', url: '/inbox', card, ownWords: true });
}

/**
 * Looks at a budget: asks at a checkpoint it has passed, and does what its setting says at the limit. Said once each (the
 * period remembers), and started over by the next period.
 */
export async function evaluate(d: Deps, period: BudgetPeriod, now = Date.now(), fresh = false): Promise<BudgetStanding> {
  const s = loadSettings(d.db)[period];
  const st0 = stateOf(d, period, now);
  if (s.usd == null) {
    if (st0.mode !== 'open' || st0.card) {
      st0.mode = 'open';
      delete st0.card;
      saveStore(d.db, loadStore(d.db));
    }
    return standing(d, period, now, fresh);
  }
  const store = loadStore(d.db);
  const st = st0;
  const limit = Math.round((s.usd + st.extra) * 100) / 100;
  const spent = currentSpend(d, period, now, fresh).usd;
  const reached = spent >= limit;
  if (reached && st.mode === 'open' && !st.allowPast) {
    st.seen = Math.max(st.seen, spent);
    if (s.action === 'stop') {
      st.mode = 'stopped';
      delete st.card;
      d.broadcast({ t: 'toast', level: 'info', text: `The ${NAME[period].budget} is used up: new turns wait` });
    } else if (s.action === 'cheaper') {
      st.mode = 'cheaper';
      delete st.card;
      d.broadcast({ t: 'toast', level: 'info', text: `The ${NAME[period].budget} is used up: sessions move to ${tierLabel(s.tier)} models` });
    } else {
      st.mode = 'asking';
      const card = cardFor(d, period, 'limit', { spent, limit, tier: s.tier });
      st.card = { card, kind: 'limit' };
      saveStore(d.db, store);
      say(d, period, card);
    }
  } else if (!reached && !st.card) {
    const due = dueCheckpoint(s.checkAt, { cap: limit, spent, seen: st.seen });
    if (due) {
      st.seen = spent;
      const card = cardFor(d, period, 'checkpoint', { spent, limit, label: checkpointLabel(due.at, { of: `the ${NAME[period].budget}` }), tier: s.tier });
      st.card = { card, kind: 'checkpoint' };
      saveStore(d.db, store);
      say(d, period, card);
    }
  }
  saveStore(d.db, store);
  asks(d, period, !!st.card);
  return standing(d, period, now);
}

/** Looks at both budgets. */
export const evaluateAll = (d: Deps, now = Date.now(), fresh = false) => Promise.all(PERIODS.map((p) => evaluate(d, p, now, fresh)));

/** The cards of the budgets, for the Inbox. */
export function inboxOf(d: Deps): InboxItem[] {
  const out: InboxItem[] = [];
  const store = loadStore(d.db);
  for (const p of PERIODS) {
    const c = store.limits[p]?.card;
    if (!c) continue;
    out.push({ id: `budget:${p}:${c.card.id}`, kind: 'budget', title: c.card.title, detail: c.card.detail, at: c.card.createdAt ?? Date.now(), path: '/settings?s=usage&find=Budgets', budget: { period: p, card: c.card } });
  }
  return out;
}

/** An answer to a budget's card (by the card's id); false when it is not one of the budgets'. */
export async function answerLimit(d: Deps, period: BudgetPeriod, id: string | undefined, a: ApprovalAnswer, now = Date.now()): Promise<boolean> {
  const store = loadStore(d.db);
  const st = store.limits[period];
  if (!st?.card || (id && st.card.card.id !== id)) return false;
  if (!DECISIONS.includes(a.decision)) throw new HttpError(400, 'Answer keep, raise, cheaper or stop');
  const s = loadSettings(d.db)[period];
  const spent = currentSpend(d, period, now, true).usd;
  const limit = (s.usd ?? 0) + st.extra;
  delete st.card;
  asks(d, period, false);
  st.seen = Math.max(st.seen, spent);
  if (a.decision === KEEP) {
    st.allowPast = st.mode === 'asking' || spent >= limit;
    if (st.mode === 'asking') st.mode = 'open';
  } else if (a.decision === RAISE) {
    st.extra = Math.round((raisedTo(limit) - (s.usd ?? 0)) * 100) / 100;
    st.mode = 'open';
    st.allowPast = false;
    st.seen = Math.max(st.seen, spent);
  } else if (a.decision === CHEAPER) st.mode = 'cheaper';
  else if (a.decision === STOP) st.mode = 'stopped';
  saveStore(d.db, store);
  d.broadcast({ t: 'toast', level: 'info', text: a.decision === KEEP ? `Going on · ${NAME[period].budget}` : a.decision === RAISE ? `${NAME[period].budget[0].toUpperCase()}${NAME[period].budget.slice(1)} raised for ${NAME[period].now}` : a.decision === CHEAPER ? `Sessions move to ${tierLabel(s.tier)} models` : 'New turns wait' });
  return true;
}

/**
 * A message is about to go to a session: refused while a budget holds new turns (stopped, or asking), and the session moved to
 * the budget's cheaper tier while that is the action. `move`: false leaves the moving out (a test).
 */
export async function guardSend(d: Deps, key: string, now = Date.now()): Promise<void> {
  for (const p of PERIODS) {
    const s = loadSettings(d.db)[p];
    if (s.usd == null) continue;
    const st = await evaluate(d, p, now);
    if (st.mode === 'stopped')
      throw new HttpError(402, `The ${NAME[p].budget} of ${usd(st.limitUsd ?? 0)} is used up (${usd(st.spentUsd)} spent), and you chose to stop new turns. They can go on ${p === 'daily' ? 'at midnight' : 'on the first of the month'}, or raise the budget in Settings → Usage → Budgets.`);
    if (st.mode === 'asking') throw new HttpError(402, `The ${NAME[p].budget} of ${usd(st.limitUsd ?? 0)} is used up (${usd(st.spentUsd)} spent). Answer its card in the Inbox to go on: keep going, raise the budget, move to a cheaper model or stop.`);
    if (st.mode === 'cheaper') await moveCheaper(d, key, `the ${NAME[p].budget} is used up`, s.tier);
  }
}

export { DEFAULT_LIMIT };
