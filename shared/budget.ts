// Spending caps and budgets: what the server and the pages share about a session's cap, its checkpoints, what it
// has spent, and the daily and monthly budgets across every session.
import type { Tier } from './tiers.ts';

/** Where a session stands against its spending cap (GET /api/budget/:key, and `budget` feature events). */
export interface BudgetState {
  key: string;
  /** The session's own cap, in US dollars; none when unset. */
  capUsd?: number;
  /** What counts against the cap, at API prices: the session's own spending and its Hydor subagents'. */
  spentUsd: number;
  ownUsd: number;
  childrenUsd: number;
  /** Some of its tokens have no known price, so it may have spent more. */
  unpriced?: boolean;
  /** The cap is reached: new messages wait until it is raised or cleared. */
  reached: boolean;
  /** A Hydor subagent's parent, whose cap covers it too. */
  parent?: { key: string; title: string; capUsd: number; spentUsd: number; reached: boolean };
  /** Where it asks you (a list of checkpoints, see parseCheckAt): the ones set, else the defaults while it has a cap. */
  checkAt: string[];
  /** The same checkpoints worked out: the dollars each stands for now, and whether it has been passed. */
  checkpoints: CheckpointView[];
  /** The session's plan, when its checkpoints can be a share of the plan's usage window (Claude, ChatGPT, Grok, Google plans). */
  plan?: PlanWindow;
  /** A checkpoint card is waiting for your answer (the turn paused there). */
  asking?: { id: string; at: number };
}

/** One checkpoint, as the dialog and the dock show it. */
export interface CheckpointView {
  at: string;
  /** In words: "50% of the cap", "$2.50", "30% of the 5-hour window". */
  label: string;
  /** What it stands for in dollars now; none for a share of a plan window. */
  usd?: number;
  /** A share of the plan's window: how far the session has got (percentage points of the window) */
  used?: number;
  passed: boolean;
  /** A plan checkpoint that cannot be measured for this session (it is not on a plan, or the plan shows no window). */
  unmeasured?: boolean;
}

/** The usage window a plan checkpoint counts in: the shortest one of the session's plan. */
export interface PlanWindow {
  label: string;
  /** Where the whole window stands (all sessions on the account), in percent. */
  usedPercent: number;
  /** What this session used of it since the checkpoint was set or the window began, in percentage points. */
  usedBySession: number;
  resetsAt?: number | null;
}

/** A note of kind "budget": a turn stopped at a spending cap. */
export interface BudgetNote {
  /** What happened: the cap stopped the turn (the default), a checkpoint paused it, a budget's limit held it back. */
  event?: 'cap' | 'checkpoint';
  /** The checkpoint that paused it, as the card says ("50% of the cap"). */
  at?: string;
  capUsd: number;
  spentUsd: number;
  /** It was the parent's cap (this is one of its Hydor subagents). */
  parent?: { key: string; title: string };
}

/** A cap as typed ("5", "$12.50"): null for no cap, or null overall when it is not an amount (a cent to $100,000). */
export function parseCap(v: unknown): { cap: number | null } | null {
  if (v === null || v === undefined || (typeof v === 'string' && !v.trim())) return { cap: null };
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[$,\s]/g, ''));
  if (!Number.isFinite(n) || n < 0.01 || n > 100_000) return null;
  return { cap: Math.round(n * 100) / 100 };
}

/** Dollars as people read them: "$0.42", "$12.50", "$1,204". */
export function usd(n: number): string {
  if (n >= 1000) return `$${Math.round(n).toLocaleString('en-US')}`;
  if (n > 0 && n < 0.01) return '<$0.01';
  return `$${n.toFixed(2)}`;
}

// ---- checkpoints ----------------------------------------------------------------------------------------------------

/** What a cap's checkpoints are until the person sets their own: half way and four fifths of the cap. */
export const DEFAULT_CHECK_AT = ['50%', '80%'];

export type CheckpointKind = 'share' | 'usd' | 'window';
export interface Checkpoint {
  kind: CheckpointKind;
  /** A share: 1 to 99 (percent of the cap or the budget); usd: the amount; window: 1 to 100 (percentage points of the plan's window). */
  value: number;
}

/** A checkpoint as typed or kept: "50%" (of the cap), "$2.50" (an amount), "w30" (30% of the plan's usage window). Null for none of these. */
export function parseCheckpoint(v: unknown): (Checkpoint & { at: string }) | null {
  const s = String(v ?? '').trim().toLowerCase().replace(/\s+/g, '');
  let m = /^(\d{1,2}(?:\.\d+)?)%$/.exec(s);
  if (m) {
    const n = Math.round(Number(m[1]) * 10) / 10;
    return n >= 1 && n <= 99 ? { kind: 'share', value: n, at: `${n}%` } : null;
  }
  m = /^w(\d{1,3})%?$/.exec(s) ?? /^(\d{1,3})%?(?:ofthe)?window$/.exec(s);
  if (m) {
    const n = Number(m[1]);
    return n >= 1 && n <= 100 ? { kind: 'window', value: n, at: `w${n}` } : null;
  }
  m = /^\$?(\d+(?:[.,]\d{1,2})?)$/.exec(s);
  if (m && s.startsWith('$')) {
    const n = Math.round(Number(m[1].replace(',', '.')) * 100) / 100;
    return n >= 0.01 && n <= 100_000 ? { kind: 'usd', value: n, at: `$${n}` } : null;
  }
  return null;
}

/** A list of checkpoints (an array, or "50%, 80%, $4" as typed) in their kept form, without repeats, shares first; null when one is not a checkpoint. At most 8. */
export function parseCheckAt(v: unknown): string[] | null {
  const items = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,;\n]+/).filter((x) => x.trim()) : v == null ? [] : null;
  if (!items || items.length > 8) return null;
  const out: (Checkpoint & { at: string })[] = [];
  for (const it of items) {
    const c = parseCheckpoint(it);
    if (!c) return null;
    if (!out.some((o) => o.at === c.at)) out.push(c);
  }
  const rank = { share: 0, usd: 1, window: 2 };
  return out.sort((a, b) => rank[a.kind] - rank[b.kind] || a.value - b.value).map((c) => c.at);
}

/** What a checkpoint stands for in dollars against a cap (or a budget's limit); null for a share of a plan window, or a share with nothing to take it of. */
export function checkpointUsd(at: string, cap?: number): number | null {
  const c = parseCheckpoint(at);
  if (!c || c.kind === 'window') return null;
  if (c.kind === 'usd') return c.value;
  return cap ? Math.round(cap * c.value) / 100 : null;
}

/** A checkpoint in words, for a card and a list: "50% of the cap", "$2.50", "30% of the 5-hour window". `of` names what a share is of ("the cap", "the budget"). */
export function checkpointLabel(at: string, o: { of?: string; window?: string } = {}): string {
  const c = parseCheckpoint(at);
  if (!c) return at;
  if (c.kind === 'usd') return usd(c.value);
  if (c.kind === 'window') return `${c.value}% of ${o.window ? `the ${o.window}` : 'the plan’s window'}`;
  return `${c.value}% of ${o.of ?? 'the cap'}`;
}

/** The checkpoint that is due: the first (lowest) one above what was asked up to (`seen`) and no higher than what is spent, below the cap. */
export function dueCheckpoint(at: string[], o: { cap?: number; spent: number; seen: number }): { at: string; usd: number } | null {
  let best: { at: string; usd: number } | null = null;
  for (const a of at) {
    const d = checkpointUsd(a, o.cap);
    if (d == null || d <= o.seen || d > o.spent) continue;
    if (o.cap != null && d >= o.cap) continue;
    if (!best || d < best.usd) best = { at: a, usd: d };
  }
  return best;
}

// ---- daily and monthly budgets --------------------------------------------------------------------------------------

export type BudgetPeriod = 'daily' | 'monthly';
/** What happens at a budget's limit: new turns stop, you are asked, or the sessions move to a cheaper model. */
export type LimitAction = 'stop' | 'ask' | 'cheaper';
export const LIMIT_ACTIONS: { id: LimitAction; label: string; hint: string }[] = [
  { id: 'stop', label: 'Stop new turns', hint: 'Turns already running finish; new messages wait until the period ends or you raise the budget' },
  { id: 'ask', label: 'Ask', hint: 'A card in the Inbox asks what to do; new messages wait for your answer' },
  { id: 'cheaper', label: 'Move to a cheaper model', hint: 'Sessions go on at their next message on a cheaper tier' },
];

/** One budget as kept (Settings → Usage → Budgets). No limit: it is off. */
export interface BudgetLimit {
  /** The most all sessions together may spend in the period, at API prices; none: no budget. */
  usd?: number;
  /** Where it asks you, as shares of the limit ("50%") or amounts ("$4"); the default is half way and four fifths. */
  checkAt: string[];
  action: LimitAction;
  /** The tier "Move to a cheaper model" moves sessions to (Quick unless picked). */
  tier: Tier;
}

export interface BudgetSettings {
  daily: BudgetLimit;
  monthly: BudgetLimit;
}

export const DEFAULT_LIMIT: BudgetLimit = { checkAt: DEFAULT_CHECK_AT, action: 'ask', tier: 'quick' };
export const DEFAULT_BUDGETS: BudgetSettings = { daily: DEFAULT_LIMIT, monthly: DEFAULT_LIMIT };

/** Where the budget of a period stands now (GET /api/budget/limits). */
export interface BudgetStanding extends BudgetLimit {
  period: BudgetPeriod;
  /** The limit this period: the budget, plus what you raised it by for now. */
  limitUsd?: number;
  spentUsd: number;
  /** The period began and ends (the next midnight, the first of next month, in the computer's time zone). */
  startedAt: number;
  resetsAt: number;
  /** open: spending as usual; asking: waiting for your answer at the limit; cheaper: sessions move to the cheaper tier; stopped: new turns wait. */
  mode: 'open' | 'asking' | 'cheaper' | 'stopped';
  reached: boolean;
  /** A card waits in the Inbox. */
  asking?: { id: string; at: number };
  /** Some of the tokens counted have no known price. */
  unpriced?: boolean;
}

/** A budget typed as a number or "$12.50"; none for empty or null. Null overall for a value that is not an amount. */
export const parseBudget = parseCap;
