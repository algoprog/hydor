// A session's spending checkpoints: where, short of its cap, it asks you. The turn pauses there (the session and the Hydor
// subagents running for it are interrupted, as a stop does) with a card: Keep going, Raise the cap, Switch to a cheaper model
// or Stop. Each checkpoint asks once: how far a session has been asked is kept (`seen`), so a cap raised mid-turn does not ask
// again for what is behind it. On a plan a checkpoint can be a share of the plan's usage window instead of dollars.
import crypto from 'node:crypto';
import {
  checkpointLabel,
  checkpointUsd,
  DEFAULT_CHECK_AT,
  dueCheckpoint,
  parseCheckAt,
  parseCheckpoint,
  usd,
  type BudgetNote,
  type BudgetState,
  type CheckpointView,
  type PlanWindow,
} from '../../shared/budget.ts';
import { tierLabel } from '../../shared/tiers.ts';
import type { ApprovalRequest, SessionSummary, UsageWindow } from '../../shared/types.ts';
import type { ApprovalAnswer } from '../agents/live.ts';
import { HttpError } from '../auth.ts';
import { childKeys } from '../children/family.ts';
import type { Deps } from '../features/types.ts';
import { addNote } from '../notes.ts';
import { sessionExtra, setSessionExtra } from '../sessionExtra.ts';
import { checkpointCard, CHEAPER, DECISIONS, RAISE, raisedTo, STOP } from './cards.ts';
import { cheaperFor, moveCheaper } from './cheaper.ts';
import { budgetState, capOf, spending } from './spend.ts';
import { loadStore, saveStore, type HeldCheckpoint, type SessionTrack, type WindowTrack } from './store.ts';

/** The statuses of a turn that is running. */
export const RUNNING = new Set(['working', 'waiting']);

/** What a paused session is told when you say Keep going. */
export const CARRY_ON = 'Carry on from where you stopped.';

export const titleOf = (d: Deps, key: string) => d.sessions.summary(key)?.title ?? 'the session that started this one';
const running = (s: SessionSummary | null) => !!s?.live && RUNNING.has(s.live.status);

/**
 * Where a session asks: the checkpoints it was given, else half way and four fifths of its cap while it has one. A session
 * that runs by itself (a scheduled task's run, an app's run, a Hydor subagent) has none unless it was given some: no one is
 * there to answer, so it runs to its cap (or its lead's) as it always did.
 */
export function checkAtOf(db: Deps['db'], key: string): string[] {
  const x = sessionExtra(db, key);
  if (Array.isArray(x.checkAt)) return parseCheckAt(x.checkAt) ?? [];
  const alone = !!(x.parent || x.app || x.automations);
  return capOf(db, key) != null && !alone ? DEFAULT_CHECK_AT : [];
}

/** Whether a session has checkpoints to watch (its cap's or a plan's). */
export const hasCheckpoints = (db: Deps['db'], key: string) => checkAtOf(db, key).length > 0;

const trackOf = (db: Deps['db'], key: string): SessionTrack => {
  const s = loadStore(db);
  return (s.sessions[key] ??= { seen: 0 });
};

// ---- the plan's window -----------------------------------------------------------------------------------------------

/** The window a plan checkpoint counts in: the shortest of the account's whole-plan windows that says how much is used. */
export function windowOf(windows: UsageWindow[] | undefined): UsageWindow | null {
  const list = (windows ?? []).filter((w) => !w.model && w.usedPercent != null);
  list.sort((a, b) => (a.windowMinutes ?? Infinity) - (b.windowMinutes ?? Infinity));
  return list[0] ?? null;
}

/** A window as people say it: "5-hour window", "weekly window". */
export function windowName(w: UsageWindow): string {
  const m = w.windowMinutes;
  if (m === 300) return '5-hour window';
  if (m === 10080) return 'weekly window';
  if (m === 1440) return 'daily window';
  if (m && m % 60 === 0 && m < 1440) return `${m / 60}-hour window`;
  return `${w.label} window`;
}

/**
 * Looks at the session's plan window. What the window rose by since the last look counts as this session's only while it
 * works (`counting`), and not from the first look of a turn: what rose between turns was other sessions'. A window that began
 * again starts from nothing.
 */
export function sampleWindow(d: Deps, key: string, counting: boolean): { track: WindowTrack; w: UsageWindow } | null {
  const w = windowOf(d.sessions.planUsage(key)?.windows);
  if (!w || w.usedPercent == null) return null;
  const store = loadStore(d.db);
  const t = (store.sessions[key] ??= { seen: 0 });
  const turn = d.sessions.lives.get(key)?.adapter.state.turnStartedAt ?? 0;
  const p = w.usedPercent;
  const cur = t.win;
  const renewed = !!cur && (cur.id !== w.id || p < cur.last - 0.5 || (cur.resetsAt != null && w.resetsAt != null && Math.abs(cur.resetsAt - w.resetsAt) > 60_000 && p <= cur.last));
  if (!cur || renewed) t.win = { id: w.id, resetsAt: w.resetsAt, last: p, used: 0, seenPts: 0, turn };
  else {
    if (counting && cur.turn === turn && p > cur.last) cur.used = Math.round((cur.used + p - cur.last) * 10) / 10;
    cur.last = p;
    cur.resetsAt = w.resetsAt;
    cur.turn = turn;
  }
  saveStore(d.db, store);
  return { track: t.win!, w };
}

// ---- where a session stands ------------------------------------------------------------------------------------------

/** Where a session stands against its cap and its checkpoints, for the pages. */
export function stateOf(d: Deps, key: string): BudgetState {
  const base = budgetState(d.db, key, (x) => titleOf(d, x));
  const cap = base.capUsd;
  const at = checkAtOf(d.db, key);
  const track = loadStore(d.db).sessions[key];
  const u = d.sessions.planUsage(key);
  const w = windowOf(u?.windows);
  const win = track?.win && w && track.win.id === w.id ? track.win : undefined;
  const checkpoints: CheckpointView[] = [];
  for (const a of at) {
    const c = parseCheckpoint(a);
    if (!c) continue;
    if (c.kind === 'window') {
      checkpoints.push({ at: a, label: checkpointLabel(a, { window: w ? windowName(w) : undefined }), used: win?.used ?? 0, passed: !!win && win.used >= c.value && win.seenPts >= c.value, unmeasured: !w || undefined });
      continue;
    }
    const d1 = checkpointUsd(a, cap);
    // A share of a cap that is not set stands for nothing yet.
    checkpoints.push({ at: a, label: checkpointLabel(a), usd: d1 ?? undefined, passed: d1 != null && (track?.seen ?? 0) >= d1 && base.spentUsd >= d1 });
  }
  const held = heldFor(d.db, key);
  const plan: PlanWindow | undefined = w && w.usedPercent != null ? { label: windowName(w), usedPercent: w.usedPercent, usedBySession: win?.used ?? 0, resetsAt: w.resetsAt } : undefined;
  return { ...base, checkAt: at, checkpoints, ...(plan ? { plan } : {}), ...(held ? { asking: { id: held.card.id, at: held.card.createdAt ?? 0 } } : {}) };
}

// ---- the cards ---------------------------------------------------------------------------------------------------------

/** The checkpoint card waiting in a session, if one is. */
export function heldFor(db: Deps['db'], key: string): HeldCheckpoint | undefined {
  return Object.values(loadStore(db).cards).find((c) => c.key === key);
}

export const cardsOf = (db: Deps['db'], key: string): ApprovalRequest[] => Object.values(loadStore(db).cards).filter((c) => c.key === key).map((c) => c.card);

const inFlight = new Set<string>();

/**
 * Asks at a checkpoint the session has passed, if one is due: pauses what runs for it and shows the card. Nothing is asked
 * while the session and its Hydor subagents are idle (what was passed then is counted as asked: nothing is there to pause),
 * and none once the cap itself is reached (the cap stops the turn).
 */
export async function askAtCheckpoint(d: Deps, holder: string): Promise<void> {
  const at = checkAtOf(d.db, holder);
  if (!at.length || inFlight.has(holder) || heldFor(d.db, holder)) return;
  const cap = capOf(d.db, holder);
  const sp = spending(d.db, holder);
  const live = [holder, ...childKeys(d.db, holder)].filter((k) => running(d.sessions.summary(k)));
  const track = trackOf(d.db, holder);
  const dollars = dueCheckpoint(at, { cap, spent: sp.spentUsd, seen: track.seen });
  // The plan's window is looked at whenever it is watched, so what rises while the session works is counted.
  const wins = at.map(parseCheckpoint).filter((c) => c?.kind === 'window');
  const sample = wins.length ? sampleWindow(d, holder, live.length > 0) : null;
  const due = sample ? wins.filter((c) => c!.value <= sample.track.used && c!.value > sample.track.seenPts).sort((a, b) => a!.value - b!.value)[0] : undefined;
  if (!dollars && !due) return;
  if (cap != null && sp.spentUsd >= cap) return;
  inFlight.add(holder);
  try {
    // What was passed is asked for, once, whether or not anything runs to pause.
    const store = loadStore(d.db);
    if (dollars) track.seen = Math.max(track.seen, sp.spentUsd);
    if (due && sample) sample.track.seenPts = Math.max(sample.track.seenPts, sample.track.used);
    saveStore(d.db, store);
    if (!live.length) return;
    for (const k of live) await d.sessions.interrupt(k).catch(() => {});
    const label = due && sample ? checkpointLabel(due.at, { window: windowName(sample.w) }) : checkpointLabel(dollars!.at);
    const card = cardFor(d, holder, { spent: sp.spentUsd, cap, label, window: due && sample ? { used: sample.track.used, percent: sample.w.usedPercent ?? 0, name: windowName(sample.w) } : undefined });
    store.cards[card.id] = { card, key: holder, paused: live, at: due?.at ?? dollars!.at };
    saveStore(d.db, store);
    let anchor: string | undefined;
    try {
      anchor = (await d.sessions.timeline(holder)).parser.items.at(-1)?.id;
    } catch {}
    addNote(d.db, { key: holder, kind: 'budget', anchor, data: { event: 'checkpoint', at: label, capUsd: cap ?? 0, spentUsd: sp.spentUsd } satisfies BudgetNote });
    // The session now waits on you, as for an approval: it shows so, and the notification (with these buttons) goes out as for one.
    d.sessions.formsChanged(holder);
    d.sessions.queueSummary(holder);
  } finally {
    inFlight.delete(holder);
  }
}

/** The card for a checkpoint: what is spent and what you may answer. */
function cardFor(d: Deps, holder: string, o: { spent: number; cap?: number; label: string; window?: { used: number; percent: number; name: string } }): ApprovalRequest {
  const t = `“${titleOf(d, holder)}”`;
  const title = o.window ? `This session has used ${Math.round(o.window.used)}% of your ${o.window.name}` : o.cap != null ? `Spent ${usd(o.spent)} of ${usd(o.cap)} on ${t}` : `Spent ${usd(o.spent)} on ${t}`;
  const lines = [`The turn is paused at your checkpoint (${o.label}). Hydor subagents it started count with it, and were paused too.`];
  if (o.window) lines.push(`The whole ${o.window.name} is at ${Math.round(o.window.percent)}%, counting every session on the account; this session's share is what the window rose by while it worked. Spent so far: ${usd(o.spent)} at API prices.`);
  lines.push('Nothing goes on until you answer.');
  const down = cheaperFor(d, holder);
  return checkpointCard({
    id: `budget-${crypto.randomBytes(5).toString('hex')}`,
    title: o.window ? `${title} on ${t}` : title,
    detail: lines.join('\n\n'),
    raise: o.cap != null ? `Raise the cap to ${usd(raisedTo(o.cap))}` : undefined,
    cheaper: down ? `Switch to ${tierLabel(down.tier)} (${down.name})` : undefined,
  });
}

/** Sends the paused sessions on: a held queue goes out, else they are told to carry on. */
async function carryOn(d: Deps, keys: string[]) {
  for (const k of keys) {
    try {
      if (d.sessions.summary(k)?.queueHeld) d.sessions.resumeQueue(k, true);
      else await d.sessions.send(k, CARRY_ON);
    } catch (e) {
      d.broadcast({ t: 'toast', level: 'error', text: `Could not carry on · ${titleOf(d, k)}: ${(e as Error).message}` });
    }
  }
}

/** An answer to a session's checkpoint card; false when the card is not one of these. */
export async function answerCheckpoint(d: Deps, key: string, id: string, a: ApprovalAnswer): Promise<boolean> {
  const held = loadStore(d.db).cards[id];
  if (!held || held.key !== key) return false;
  if (!DECISIONS.includes(a.decision)) throw new HttpError(400, 'Answer keep, raise, cheaper or stop');
  const close = () => {
    const store = loadStore(d.db);
    delete store.cards[id];
    store.sessions[key] = { ...(store.sessions[key] ?? { seen: 0 }), seen: Math.max(store.sessions[key]?.seen ?? 0, spending(d.db, key).spentUsd) };
    saveStore(d.db, store);
    d.sessions.formsChanged(key);
    d.sessions.queueSummary(key);
  };
  const cap = capOf(d.db, key);
  if (a.decision === STOP) {
    close();
    d.broadcast({ t: 'toast', level: 'info', text: `Stopped at its spending checkpoint · ${titleOf(d, key)}` });
    return true;
  }
  if (a.decision === RAISE && cap != null) {
    setSessionExtra(d.db, key, { capUsd: raisedTo(cap) });
    d.sessions.queueSummary(key);
  }
  if (a.decision === CHEAPER) {
    for (const k of held.paused) await moveCheaper(d, k, 'at a spending checkpoint');
    if (!held.paused.includes(key)) await moveCheaper(d, key, 'at a spending checkpoint');
  }
  close();
  await carryOn(d, held.paused);
  return true;
}

/** The person moved on without answering (they sent a message, or set the cap): the card goes, and what was passed is not asked again. */
export function dismissCheckpoint(d: Deps, key: string) {
  const store = loadStore(d.db);
  const ids = Object.entries(store.cards).filter(([, c]) => c.key === key).map(([id]) => id);
  for (const id of ids) delete store.cards[id];
  if (ids.length) {
    store.sessions[key] = { ...(store.sessions[key] ?? { seen: 0 }), seen: Math.max(store.sessions[key]?.seen ?? 0, spending(d.db, key).spentUsd) };
    saveStore(d.db, store);
    d.sessions.formsChanged(key);
    d.sessions.queueSummary(key);
  }
}

/** The cap or the checkpoints were changed: what is behind the session's spending now is not asked again. */
export function settled(d: Deps, key: string) {
  const store = loadStore(d.db);
  const t = (store.sessions[key] ??= { seen: 0 });
  t.seen = Math.max(t.seen, spending(d.db, key).spentUsd);
  if (t.win) t.win.seenPts = Math.max(t.win.seenPts, t.win.used);
  saveStore(d.db, store);
}

/** Forgets a session's checkpoints (it was deleted). */
export function forgetSession(d: Deps, key: string) {
  const store = loadStore(d.db);
  delete store.sessions[key];
  for (const [id, c] of Object.entries(store.cards)) if (c.key === key) delete store.cards[id];
  saveStore(d.db, store);
}
