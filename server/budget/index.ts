// Spending caps: a session stops when what it has spent, at API prices, reaches its cap. The cap covers
// the child sessions it starts. It is checked after each model call the agent reports (Claude Code's
// messages, Codex's token counts, Custom's usage), so the turn stops right after the call that reached
// it, with a note under it; new messages wait (beforeSend) until the cap is raised or cleared. Scheduled
// tasks pass a cap to the sessions they start with capExtra().
//
// Short of the cap, a session asks at its checkpoints (checkpoints.ts: the turn pauses with a card), and the daily and monthly
// budgets across all sessions watch what everything spends (limits.ts).
import { parseCap, parseCheckAt, usd, type BudgetNote, type BudgetState } from '../../shared/budget.ts';
import type { InboxItem } from '../../shared/inbox.ts';
import type { NotifyEvent, SessionSummary } from '../../shared/types.ts';
import type { ModelCall } from '../agents/live.ts';
import { HttpError } from '../auth.ts';
import { childKeys, parentOf } from '../children/family.ts';
import type { Deps, Feature } from '../features/types.ts';
import { registerCardProvider } from '../heldCards.ts';
import { addNote } from '../notes.ts';
import { setSessionExtra } from '../sessionExtra.ts';
import { answerCheckpoint, askAtCheckpoint, cardsOf, checkAtOf, dismissCheckpoint, forgetSession, hasCheckpoints, RUNNING, settled, stateOf, titleOf, heldFor } from './checkpoints.ts';
import { answerLimit, budgetsOf, evaluateAll, guardSend, inboxOf, limitKey, periodOfKey, PERIODS, setBudgets, setLiveAhead, standing } from './limits.ts';
import { callCost, capOf, capReached, ownSpend, setLiveSpend } from './spend.ts';
import { budgetsOn, loadStore } from './store.ts';

export { budgetState, capOf, capReached, childShare, spending } from './spend.ts';

/**
 * The settings a new session gets for a cap typed as `v` ("5", 12.5; empty or null for none): merge it
 * into CreateOpts.extra. Throws a 400 for anything that is not an amount from a cent to $100,000.
 */
export function capExtra(v: unknown): { capUsd?: number } {
  const p = parseCap(v);
  if (!p) throw new HttpError(400, 'A spending cap is an amount in dollars, from $0.01 to $100,000');
  return p.cap == null ? {} : { capUsd: p.cap };
}

/** When the turn each session was stopped in began, so a turn is stopped (and noted) once. */
const stopped = new Map<string, number>();
/** What each session's pages were last told. */
const told = new Map<string, string>();

/**
 * What each session's latest turn spent as its agent reported the calls, ahead of the indexer: what had
 * been spent when the turn began, and each call's cost by its id. It stays until the next turn begins.
 */
interface TurnSpend {
  turn: number;
  base: number;
  calls: Map<string, number>;
  /** The last call, when. */
  at: number;
}
const turns = new Map<string, TurnSpend>();
const turnTotal = (t: TurnSpend) => t.base + [...t.calls.values()].reduce((a, b) => a + b, 0);

/** The indexer's figure, or more while the turn's reported calls run ahead of it. */
setLiveSpend((key, indexed) => {
  const t = turns.get(key);
  return t ? Math.max(indexed, turnTotal(t)) : indexed;
});

/** A model call finished: counted at once, and the session checked against its cap (and its parent's). */
function onCall(d: Deps, key: string, c: ModelCall) {
  const turn = d.sessions.lives.get(key)?.adapter.state.turnStartedAt ?? 0;
  let t = turns.get(key);
  if (!t || t.turn !== turn) {
    // The last turn's own count may still be ahead of the indexer.
    const indexed = ownSpend(d.db, key).usd;
    t = { turn, base: t ? Math.max(indexed, turnTotal(t)) : indexed, calls: new Map(), at: Date.now() };
    turns.set(key, t);
  }
  const agent = d.sessions.lives.get(key)?.agent ?? key.split(':')[0] as SessionSummary['agent'];
  t.calls.set(c.id, callCost(d.db, agent, c.model, c) ?? 0);
  t.at = Date.now();
  if (c.model?.startsWith('openrouter/') && capOf(d.db, key) == null) tell(d, stateOf(d, key));
  void checkBudget(d, key).catch(() => {});
  if (budgetsOn(d.db)) checkLimits(d);
}

/** What the sessions' running turns have spent beyond what the indexer has counted: the budgets add it to what they read. */
function aheadOfIndex(d: Deps): number {
  let n = 0;
  for (const [key, t] of turns) {
    if (Date.now() - t.at > 10 * 60_000) continue;
    n += Math.max(0, turnTotal(t) - ownSpend(d.db, key).usd);
  }
  return n;
}

/** Looks at the budgets, at most every moment and a half: every model call and every list update asks. */
let lastLimits = 0;
function checkLimits(d: Deps, force = false) {
  if (!force && Date.now() - lastLimits < 1500) return;
  lastLimits = Date.now();
  void evaluateAll(d, Date.now(), force).catch(() => {});
}

/** Tells the pages showing the session where it stands, when that changed. */
function tell(d: Deps, s: BudgetState) {
  const sig = `${s.capUsd}|${s.spentUsd.toFixed(3)}|${s.reached}|${s.parent ? `${s.parent.capUsd}|${s.parent.spentUsd.toFixed(3)}` : ''}|${s.checkAt.join(',')}|${s.asking?.id ?? ''}|${s.plan ? `${s.plan.usedPercent}|${s.plan.usedBySession}` : ''}`;
  if (told.get(s.key) === sig) return;
  told.set(s.key, sig);
  d.toSubscribers(s.key, { t: 'feature', id: 'budget', key: s.key, data: s });
}

/** Stops a session's running turn at a cap, with a note under it. */
async function stop(d: Deps, key: string, n: BudgetNote) {
  const s = d.sessions.summary(key);
  if (!s?.live || !RUNNING.has(s.live.status)) return;
  const turn = s.live.turnStartedAt ?? 0;
  if (stopped.get(key) === turn) return;
  stopped.set(key, turn);
  await d.sessions.interrupt(key).catch(() => {});
  let anchor: string | undefined;
  try {
    anchor = (await d.sessions.timeline(key)).parser.items.at(-1)?.id;
  } catch {}
  addNote(d.db, { key, kind: 'budget', anchor, data: n satisfies BudgetNote });
  d.broadcast({ t: 'toast', level: 'info', text: `Stopped at its spending cap · ${s.title}` });
  // A turn that was stopped has no "Finished" notice: away from the page, this one says why it stopped (a subagent's lead hears it).
  if (!n.parent && !parentOf(d.db, key)) d.sessions.emit('notify', { key, title: s.title, agent: s.agent, at: Date.now(), kind: 'failed', body: 'Stopped at its spending cap' } satisfies NotifyEvent);
}

/** Checks a session against its cap and its parent's: tells their pages, and stops what runs past a cap. */
export async function checkBudget(d: Deps, key: string) {
  const holders = [key, parentOf(d.db, key)].filter((k): k is string => !!k && (capOf(d.db, k) != null || hasCheckpoints(d.db, k)));
  for (const k of holders) {
    const state = stateOf(d, k);
    tell(d, state);
    if (state.capUsd != null && state.reached) {
      // The cap covers the session and its children: whichever is running stops.
      for (const m of [k, ...childKeys(d.db, k)]) await stop(d, m, { capUsd: state.capUsd, spentUsd: state.spentUsd, parent: m === k ? undefined : { key: k, title: titleOf(d, k) } });
      continue;
    }
    // Short of the cap: the checkpoints ask.
    await askAtCheckpoint(d, k);
    const after = stateOf(d, k);
    if (after.asking?.id !== state.asking?.id || after.checkpoints.some((c, i) => c.passed !== state.checkpoints[i]?.passed)) tell(d, after);
  }
}

/** Whether a session (as the list shows it) has a cap or checkpoints to watch: its own or its parent's. */
const watched = (s: SessionSummary) => typeof s.extra?.capUsd === 'number' || Array.isArray(s.extra?.checkAt) || typeof s.extra?.parent === 'string';

export const budget: Feature = {
  id: 'budget',

  routes(d) {
    const keyOf = (req: { params: unknown }) => (req.params as { key: string }).key;
    const periodOf = (req: { params: unknown }): 'daily' | 'monthly' => {
      const p = (req.params as { period: string }).period;
      if (p !== 'daily' && p !== 'monthly') throw new HttpError(404, 'The budgets are daily and monthly');
      return p;
    };
    /** The two budgets: what is set and where each stands. */
    const limitsView = async () => ({ settings: budgetsOf(d), budgets: await Promise.all(PERIODS.map((p) => standing(d, p, Date.now(), true))) });
    d.app.get('/api/budget/limits', async () => limitsView());
    /** Changes the budgets ({ daily?, monthly? }, each { usd: dollars or null for none, checkAt, action, tier }). */
    d.app.put('/api/budget/limits', async (req) => {
      setBudgets(d, req.body);
      checkLimits(d, true);
      return limitsView();
    });
    /** Answers a budget's card ({ decision: keep | raise | cheaper | stop }), as its Inbox card does. */
    d.app.post('/api/budget/limits/:period/answer', async (req) => {
      const b = (req.body ?? {}) as { decision?: unknown; id?: unknown };
      const done = await answerLimit(d, periodOf(req), typeof b.id === 'string' ? b.id : undefined, { decision: String(b.decision ?? '') });
      if (!done) throw new HttpError(404, 'No card is waiting for that budget: it was answered already');
      return limitsView();
    });
    d.app.get('/api/budget/:key', async (req) => stateOf(d, keyOf(req)));
    /** Sets the cap ({ capUsd }: dollars, or null for none) and where it asks ({ checkAt }: ["50%", "$4", "w30"], or null for the defaults). Messages held back by the old cap go out. */
    d.app.put('/api/budget/:key', async (req) => {
      const key = keyOf(req);
      const body = (req.body ?? {}) as { capUsd?: unknown; checkAt?: unknown };
      const p = 'capUsd' in body || !('checkAt' in body) ? parseCap(body.capUsd) : { cap: capOf(d.db, key) ?? null };
      if (!p) throw new HttpError(400, 'A spending cap is an amount in dollars, from $0.01 to $100,000');
      let checkAt: string[] | null | undefined;
      if ('checkAt' in body) {
        checkAt = body.checkAt == null ? null : parseCheckAt(body.checkAt);
        if (checkAt === null && body.checkAt != null) throw new HttpError(400, 'Checkpoints are shares of the cap ("50%"), amounts ("$2.50") or shares of a plan window ("w30"), up to 8');
      }
      const was = capReached(d.db, key);
      setSessionExtra(d.db, key, { capUsd: p.cap, ...(checkAt !== undefined ? { checkAt } : {}) });
      d.sessions.queueSummary(key);
      // What is behind the session's spending now is not asked again.
      settled(d, key);
      const state = stateOf(d, key);
      tell(d, state);
      // The queue was most likely held by the cap: it goes on now.
      if (was?.key === key && !capReached(d.db, key) && d.sessions.summary(key)?.queueHeld) d.sessions.resumeQueue(key, true);
      return state;
    });
  },

  inbox(d) {
    const items: InboxItem[] = [];
    for (const c of Object.values(loadStore(d.db).cards)) {
      const s = d.sessions.summary(c.key);
      items.push({ id: `approval:${c.key}:${c.card.id}`, kind: 'approval', title: c.card.title, key: c.key, session: s?.title, agent: s?.agent ?? 'claude', at: c.card.createdAt ?? Date.now(), path: `/s/${encodeURIComponent(c.key)}`, approval: c.card });
    }
    return [...items, ...inboxOf(d)];
  },

  async beforeSend(key, d) {
    const r = capReached(d.db, key);
    if (r) {
      if (r.key === key) throw new HttpError(402, `This session has spent ${usd(r.spentUsd)} of its ${usd(r.capUsd)} spending cap. Raise or clear the cap (the session's ⋯ menu → Spending cap) to send more.`);
      throw new HttpError(402, `The session that started this one ("${titleOf(d, r.key)}") has spent ${usd(r.spentUsd)} of its ${usd(r.capUsd)} spending cap, which covers this one too. Raise or clear that session's cap to go on.`);
    }
    // Sending a message is an answer to a checkpoint's card, of its own: the card goes.
    if (heldFor(d.db, key)) dismissCheckpoint(d, key);
    if (budgetsOn(d.db)) await guardSend(d, key);
  },

  start(d) {
    // After each model call an agent reports, for the sessions with a cap or checkpoints to watch (and for every session while a budget is set).
    d.sessions.on('call', (key: string, c: ModelCall) => {
      if (capOf(d.db, key) != null || hasCheckpoints(d.db, key) || parentOf(d.db, key) || c.model?.startsWith('openrouter/') || budgetsOn(d.db)) onCall(d, key, c);
    });
    // Spending also grows as transcripts are indexed (agents that report no calls, sessions run elsewhere):
    // each indexed change comes as a list update.
    d.sessions.on('sessions', (upsert: SessionSummary[]) => {
      for (const s of upsert) if (watched(s)) void checkBudget(d, s.key).catch(() => {});
      if (budgetsOn(d.db)) checkLimits(d);
    });
    // The cards a checkpoint or a budget holds show with the session's own, and answers reach them here.
    registerCardProvider({
      cards: (key) => cardsOf(d.db, key),
      answer: async (key, id, a) => {
        const period = periodOfKey(key);
        return period ? answerLimit(d, period, id, a) : answerCheckpoint(d, key, id, a);
      },
    });
    setLiveAhead(() => aheadOfIndex(d));
    // A day or a month ends while nothing is sent: the budgets look at the clock too.
    ticker = setInterval(() => budgetsOn(d.db) && checkLimits(d, true), 60_000);
    ticker.unref?.();
  },

  stop() {
    if (ticker) clearInterval(ticker);
    ticker = undefined;
  },
};

let ticker: NodeJS.Timeout | undefined;
export { forgetSession, checkAtOf, limitKey };
