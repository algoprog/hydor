// What the checkpoints and budgets remember between calls and restarts: how far each session has been asked, the cards
// waiting for an answer, and where each budget's period stands. One record in the app's key-value store.
import type { BudgetPeriod, BudgetSettings } from '../../shared/budget.ts';
import { DEFAULT_BUDGETS } from '../../shared/budget.ts';
import type { ApprovalRequest } from '../../shared/types.ts';
import { kvGet, kvSet, type DB } from '../db.ts';

/** How a session's plan checkpoints are measured: the plan's window and what this session has used of it. */
export interface WindowTrack {
  id: string;
  resetsAt?: number | null;
  /** The window's percent at the last look. */
  last: number;
  /** Percentage points of the window that rose while this session worked. */
  used: number;
  /** What a plan checkpoint has been asked up to (points). */
  seenPts: number;
  /** The turn the last look was in: a new turn starts from the window as it is then. */
  turn?: number;
}

export interface SessionTrack {
  /** Dollars spent when a checkpoint last asked (or the cap was changed): checkpoints at or below it are not asked again. */
  seen: number;
  win?: WindowTrack;
}

/** A checkpoint card waiting for an answer, and what answering needs. */
export interface HeldCheckpoint {
  card: ApprovalRequest;
  /** The session whose cap or checkpoint it is, and the sessions of it that were running and are paused. */
  key: string;
  paused: string[];
  at: string;
}

export interface LimitState {
  /** Where the period began (ms): another start means a new period, and everything below starts over. */
  start: number;
  seen: number;
  /** Dollars the limit was raised by for this period. */
  extra: number;
  mode: 'open' | 'asking' | 'cheaper' | 'stopped';
  /** Keep going was answered at the limit: the period goes on without asking again. */
  allowPast?: boolean;
  card?: { card: ApprovalRequest; kind: 'checkpoint' | 'limit' };
}

export interface BudgetStore {
  sessions: Record<string, SessionTrack>;
  cards: Record<string, HeldCheckpoint>;
  limits: Partial<Record<BudgetPeriod, LimitState>>;
}

const STATE = 'budget.state';
const SETTINGS = 'budget.limits';

/** Read once per database and kept in memory: every model call looks at it. */
const cache = new WeakMap<DB, BudgetStore>();

export function loadStore(db: DB): BudgetStore {
  const hit = cache.get(db);
  if (hit) return hit;
  let s: BudgetStore = { sessions: {}, cards: {}, limits: {} };
  try {
    const v = JSON.parse(kvGet(db, STATE) ?? 'null');
    if (v && typeof v === 'object') s = { sessions: v.sessions ?? {}, cards: v.cards ?? {}, limits: v.limits ?? {} };
  } catch {}
  cache.set(db, s);
  return s;
}

export const saveStore = (db: DB, s: BudgetStore) => {
  cache.set(db, s);
  kvSet(db, STATE, JSON.stringify(s));
};

/** Changes the store and keeps it; what `fn` gives back is returned. */
export function withStore<T>(db: DB, fn: (s: BudgetStore) => T): T {
  const s = loadStore(db);
  const r = fn(s);
  saveStore(db, s);
  return r;
}

const settingsCache = new WeakMap<DB, BudgetSettings>();

export function loadSettings(db: DB): BudgetSettings {
  const hit = settingsCache.get(db);
  if (hit) return hit;
  let out = DEFAULT_BUDGETS;
  try {
    const v = JSON.parse(kvGet(db, SETTINGS) ?? 'null');
    if (v && typeof v === 'object') out = { daily: { ...DEFAULT_BUDGETS.daily, ...v.daily }, monthly: { ...DEFAULT_BUDGETS.monthly, ...v.monthly } };
  } catch {}
  settingsCache.set(db, out);
  return out;
}

export function saveSettings(db: DB, s: BudgetSettings) {
  settingsCache.set(db, s);
  kvSet(db, SETTINGS, JSON.stringify(s));
}

/** Whether a daily or monthly budget is set: what decides if every model call is watched for it. */
export const budgetsOn = (db: DB) => {
  const s = loadSettings(db);
  return s.daily.usd != null || s.monthly.usd != null;
};
