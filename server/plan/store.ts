// The session's plan in the app's database (shared/plan.ts has its shapes). It lives here, not in the agent's conversation,
// so it survives a compaction, a restart, a move to another account and a fork (which copies it).
//
// Every change to the steps or the notes makes a version (the last PLAN_VERSIONS_KEPT stay), with who made it. The
// agent is told what the person changed since it last saw the plan (`seen`, the latest version it knows): a change of
// theirs never goes unsaid, and an agent that writes from an older picture of the plan does not wipe it (mirror, set).
import crypto from 'node:crypto';
import {
  describeChange,
  PLAN_MAX_STEPS,
  PLAN_NOTE_CHARS,
  PLAN_NOTES_KEPT,
  PLAN_STEP_CHARS,
  PLAN_VERSIONS_KEPT,
  PIN_CHARS,
  PINS_MAX,
  STEP_STATES,
  type Pin,
  type Plan,
  type PlanBy,
  type PlanNote,
  type PlanStep,
  type PlanVersion,
  type StepState,
} from '../../shared/plan.ts';
import type { DB } from '../db.ts';

/** What the app keeps beside the plan, which pages and agents are not shown. */
export interface PlanMeta {
  /** The latest version the agent knows (it wrote it, read it, or was told of it). */
  seen: number;
  /** Words of steps the person removed or reworded since then: an agent that still has them does not bring them back. */
  dropped: string[];
  /** The conversation was compacted since the agent was last given the plan: it is given it again. */
  lost?: boolean;
  /** Custom: how many times its conversation was condensed when it was last given the plan. */
  epoch?: number;
  /** The last to-do list of the agent that was mirrored (its words), so the same list again changes nothing. */
  mirrored?: string;
  /** Pins the agent has not been told of yet (their ids): it hears of them with the next message. */
  pinsNew: string[];
  /** The conversation was compacted since the agent was last given the pins: it is given them again. */
  pinsLost?: boolean;
}

interface Stored {
  version: number;
  updated: number;
  steps: (PlanStep & { youAt?: number })[];
  notes: PlanNote[];
  /** The messages the person pinned; they ride with the plan (a plan with no steps may hold only these). */
  pins: Pin[];
  meta: PlanMeta;
}

const made = new WeakSet<DB>();
function table(db: DB) {
  if (!made.has(db)) {
    db.exec(`create table if not exists session_plans (key text primary key, data text not null, updated integer not null);
      create table if not exists session_plan_versions (key text not null, version integer not null, at integer not null, by text not null, summary text not null, data text not null, primary key (key, version));`);
    made.add(db);
  }
}

const clip = (t: unknown, n: number) => (typeof t === 'string' ? t.replace(/\s+/g, ' ').trim().slice(0, n) : '');
const newId = () => crypto.randomBytes(4).toString('hex');
const empty = (): Stored => ({ version: 0, updated: 0, steps: [], notes: [], pins: [], meta: { seen: 0, dropped: [], pinsNew: [] } });

function read(db: DB, key: string): Stored | null {
  table(db);
  const r = db.prepare('select data from session_plans where key = ?').get(key) as { data: string } | undefined;
  if (!r) return null;
  try {
    const s = JSON.parse(r.data) as Stored;
    s.steps ??= [];
    s.notes ??= [];
    s.pins ??= [];
    s.meta ??= { seen: 0, dropped: [], pinsNew: [] };
    s.meta.dropped ??= [];
    s.meta.pinsNew ??= [];
    return s;
  } catch {
    return null;
  }
}

/** The plan as it leaves the server: its own bookkeeping is not in it. */
function publicPlan(key: string, s: Stored): Plan {
  return { key, version: s.version, updated: s.updated, steps: s.steps.map(({ youAt: _y, ...p }) => p), notes: s.notes, unseen: s.meta.seen < s.version, pins: s.pins };
}

export const hasPlan = (db: DB, key: string): boolean => !!read(db, key);

/** The session's plan, or null when it has none. */
export function getPlan(db: DB, key: string): Plan | null {
  const s = read(db, key);
  return s ? publicPlan(key, s) : null;
}

export const metaOf = (db: DB, key: string): PlanMeta | null => read(db, key)?.meta ?? null;

/** How a step's state is read from the words an agent or a program uses for it. */
export function stateOf(v: unknown, fallback: StepState = 'todo'): StepState {
  const t = String(v ?? '').toLowerCase().replace(/[\s-]+/g, '_');
  if ((STEP_STATES as readonly string[]).includes(t)) return t as StepState;
  if (t === 'pending' || t === 'not_started' || t === 'open') return 'todo';
  if (t === 'in_progress' || t === 'inprogress' || t === 'active' || t === 'doing') return 'working';
  if (t === 'completed' || t === 'complete' || t === 'finished') return 'done';
  if (t === 'blocked' || t === 'waiting' || t === 'needs_user' || t === 'needsyou') return 'needs_you';
  if (t === 'error' || t === 'cancelled' || t === 'canceled') return 'failed';
  return fallback;
}

type Mut = (s: Stored) => void;

/**
 * Applies a change and keeps it as a version when the steps or the notes changed; returns the plan, or null when nothing
 * changed. `by` says who made it: the agent's changes (and the goal's) are known to the agent when it knew the plan before,
 * the person's never are, until it is told.
 */
function commit(db: DB, key: string, by: PlanBy, mut: Mut, o: { now?: number; summary?: string; create?: boolean } = {}): Plan | null {
  table(db);
  const had = read(db, key);
  if (!had && o.create === false) return null;
  const s = had ?? empty();
  const before = JSON.stringify([s.steps.map(({ youAt: _y, ...p }) => p), s.notes]);
  const old = s.steps.map(({ youAt: _y, ...p }) => p);
  const oldNotes = s.notes.length;
  const known = s.meta.seen === s.version;
  mut(s);
  const after = JSON.stringify([s.steps.map(({ youAt: _y, ...p }) => p), s.notes]);
  if (before === after && had) {
    // Only the bookkeeping may have changed.
    const now = o.now ?? Date.now();
    db.prepare('update session_plans set data = ?, updated = ? where key = ?').run(JSON.stringify(s), now, key);
    return null;
  }
  const now = o.now ?? Date.now();
  s.version += 1;
  s.updated = now;
  if (by !== 'you' && known) s.meta.seen = s.version;
  if (by === 'you') for (const st of s.steps) if (st.youAt === -1) st.youAt = s.version;
  const steps = s.steps.map(({ youAt: _y, ...p }) => p);
  const summary = o.summary ?? (s.notes.length > oldNotes && JSON.stringify(old) === JSON.stringify(steps) ? 'Added a note' : describeChange(old, steps));
  db.prepare('insert into session_plans (key, data, updated) values (?, ?, ?) on conflict(key) do update set data = excluded.data, updated = excluded.updated').run(key, JSON.stringify(s), now);
  db.prepare('insert or replace into session_plan_versions (key, version, at, by, summary, data) values (?, ?, ?, ?, ?, ?)').run(key, s.version, now, by, summary, JSON.stringify({ steps, notes: s.notes }));
  db.prepare('delete from session_plan_versions where key = ? and version <= ?').run(key, s.version - PLAN_VERSIONS_KEPT);
  return publicPlan(key, s);
}

/** A step as kept: its words and note cut to length, with a state it can have. */
function cleanStep(o: { id?: string; text?: unknown; state?: unknown; note?: unknown; round?: number }, base?: PlanStep): PlanStep | null {
  const text = clip(o.text ?? base?.text, PLAN_STEP_CHARS);
  if (!text) return null;
  const note = o.note === undefined ? base?.note : clip(o.note, PLAN_NOTE_CHARS) || undefined;
  const step: PlanStep = { id: base?.id ?? o.id ?? newId(), text, state: stateOf(o.state, base?.state ?? 'todo') };
  if (note) step.note = note;
  const round = o.round ?? base?.round;
  if (round != null) step.round = round;
  return step;
}

const own = (s: Stored) => s.steps.filter((x) => x.round == null);
const rounds = (s: Stored) => s.steps.filter((x) => x.round != null);

/** The person's edits: what each does to the plan. They are never passed over, and the agent is told of them. */
export interface Edit {
  add?: { text: string; state?: string; at?: number };
  edit?: { id: string; text?: string; state?: string; note?: string };
  remove?: string;
  move?: { id: string; to: number };
  note?: string;
}

/** An edit by the person (the page's), applied at once. Returns the plan; throws a message for what cannot be done. */
export function edit(db: DB, key: string, e: Edit, now = Date.now()): Plan {
  const r = commit(db, key, 'you', (s) => {
    const mine = () => s.steps.filter((x) => x.round == null);
    if (e.add) {
      if (s.steps.length >= PLAN_MAX_STEPS) throw new Error(`A plan has at most ${PLAN_MAX_STEPS} steps`);
      const st = cleanStep({ text: e.add.text, state: e.add.state });
      if (!st) throw new Error('Say what the step is');
      const at = e.add.at == null ? mine().length : Math.max(0, Math.min(mine().length, Math.floor(e.add.at)));
      const anchor = mine()[at];
      const idx = anchor ? s.steps.indexOf(anchor) : s.steps.length - rounds(s).length;
      s.steps.splice(idx, 0, Object.assign(st, { youAt: -1 }));
    } else if (e.edit) {
      const i = s.steps.findIndex((x) => x.id === e.edit!.id);
      if (i < 0) throw new Error('No such step');
      if (s.steps[i].round != null) throw new Error('A goal’s rounds are kept by the goal');
      const was = s.steps[i];
      const next = cleanStep({ text: e.edit.text, state: e.edit.state, note: e.edit.note }, was);
      if (!next) throw new Error('Say what the step is');
      if (next.text !== was.text && !s.meta.dropped.includes(was.text)) s.meta.dropped.push(was.text);
      s.steps[i] = Object.assign(next, { youAt: -1 });
    } else if (e.remove) {
      const i = s.steps.findIndex((x) => x.id === e.remove);
      if (i < 0) throw new Error('No such step');
      if (s.steps[i].round != null) throw new Error('A goal’s rounds are kept by the goal');
      if (!s.meta.dropped.includes(s.steps[i].text)) s.meta.dropped.push(s.steps[i].text);
      s.steps.splice(i, 1);
    } else if (e.move) {
      const m = mine();
      const from = m.findIndex((x) => x.id === e.move!.id);
      if (from < 0) throw new Error('No such step');
      const [st] = m.splice(from, 1);
      m.splice(Math.max(0, Math.min(m.length, Math.floor(e.move.to))), 0, st);
      s.steps = [...m, ...rounds(s)];
      // The order is the person's now: an agent's older list does not put it back.
      for (const x of m) x.youAt = -1;
    } else if (e.note !== undefined) {
      const text = clip(e.note, PLAN_NOTE_CHARS);
      if (!text) throw new Error('Say what the note is');
      s.notes = [...s.notes, { at: now, by: 'you' as PlanBy, text }].slice(-PLAN_NOTES_KEPT);
    }
  }, { now });
  return r ?? getPlan(db, key) ?? emptyPlan(key);
}

const emptyPlan = (key: string): Plan => ({ key, version: 0, updated: 0, steps: [], notes: [], unseen: false, pins: [] });

/** Puts the plan as an earlier version had it, as a new version of the person's. */
export function restore(db: DB, key: string, version: number, now = Date.now()): Plan {
  const v = versionOf(db, key, version);
  if (!v) throw new Error('That version is not kept any more');
  const r = commit(
    db,
    key,
    'you',
    (s) => {
      const goal = rounds(s);
      const back = v.steps.filter((x) => x.round == null).map((x) => Object.assign({ ...x }, { youAt: -1 }));
      for (const x of own(s)) if (!back.some((b) => b.id === x.id) && !s.meta.dropped.includes(x.text)) s.meta.dropped.push(x.text);
      s.steps = [...back, ...goal];
      s.notes = v.notes;
    },
    { now, summary: `Went back to version ${version}` },
  );
  return r ?? getPlan(db, key) ?? emptyPlan(key);
}

/** Takes the plan away, with its versions; the messages the person pinned stay (they are not the plan's). */
export function clear(db: DB, key: string) {
  table(db);
  const s = read(db, key);
  db.prepare('delete from session_plan_versions where key = ?').run(key);
  if (s?.pins.length) {
    const c = empty();
    c.pins = s.pins;
    c.meta.pinsNew = s.meta.pinsNew;
    c.meta.pinsLost = s.meta.pinsLost;
    db.prepare('update session_plans set data = ?, updated = ? where key = ?').run(JSON.stringify(c), Date.now(), key);
  } else db.prepare('delete from session_plans where key = ?').run(key);
}

/** Takes everything the session has here away: its plan, its versions and its pins (the session is gone). */
export function drop(db: DB, key: string) {
  table(db);
  db.prepare('delete from session_plans where key = ?').run(key);
  db.prepare('delete from session_plan_versions where key = ?').run(key);
}

export function versions(db: DB, key: string): Omit<PlanVersion, 'steps' | 'notes'>[] {
  table(db);
  return (db.prepare('select version, at, by, summary from session_plan_versions where key = ? order by version desc').all(key) as { version: number; at: number; by: PlanBy; summary: string }[]).map((r) => ({ version: r.version, at: r.at, by: r.by, summary: r.summary }));
}

export function versionOf(db: DB, key: string, version: number): PlanVersion | null {
  table(db);
  const r = db.prepare('select version, at, by, summary, data from session_plan_versions where key = ? and version = ?').get(key, version) as { version: number; at: number; by: PlanBy; summary: string; data: string } | undefined;
  if (!r) return null;
  try {
    const d = JSON.parse(r.data) as { steps: PlanStep[]; notes: PlanNote[] };
    return { version: r.version, at: r.at, by: r.by, summary: r.summary, steps: d.steps ?? [], notes: d.notes ?? [] };
  } catch {
    return null;
  }
}

// ---- the agent's side --------------------------------------------------------------------------------------------

/** What an agent gives as a step: words, and the rest it may say. */
export interface StepIn {
  text?: unknown;
  state?: unknown;
  note?: unknown;
}

/**
 * The agent's whole list of steps (plan_set), put in place of the plan's own steps: a step with the words of one kept
 * keeps its place's id and note. Not applied when the person changed the plan since the agent last saw it: the plan is
 * returned for the agent to write again on top of it (`stale`).
 */
export function setSteps(db: DB, key: string, list: StepIn[], o: { note?: string; now?: number } = {}): { plan: Plan | null; stale?: Plan; summary?: string } {
  const cur = read(db, key);
  if (cur && cur.meta.seen < cur.version) {
    markSeen(db, key);
    return { plan: null, stale: getPlan(db, key)! };
  }
  const plan = commit(
    db,
    key,
    'agent',
    (s) => {
      s.steps = [...replaceOwn(s, list.slice(0, PLAN_MAX_STEPS)), ...rounds(s)];
      if (o.note) s.notes = [...s.notes, { at: o.now ?? Date.now(), by: 'agent' as PlanBy, text: clip(o.note, PLAN_NOTE_CHARS) }].slice(-PLAN_NOTES_KEPT);
    },
    { now: o.now },
  );
  return { plan: plan ?? getPlan(db, key) };
}

/**
 * The agent's list as steps, each taking the id and note of the kept step with the same words (in order, once each). From a
 * to-do list (`todo`: Claude Code's, Codex's), whose words have no "needs you" or "failed", a step that is one keeps it until
 * the list says it is done.
 */
function replaceOwn(s: Stored, list: StepIn[], todo = false): PlanStep[] {
  const pool = own(s).map((x) => ({ ...x, used: false }));
  const out: PlanStep[] = [];
  for (const it of list) {
    const text = clip(it.text, PLAN_STEP_CHARS);
    if (!text) continue;
    const hit = pool.find((p) => !p.used && p.text === text);
    if (hit) hit.used = true;
    const base: PlanStep | undefined = hit && { id: hit.id, text: hit.text, state: hit.state, note: hit.note };
    let state = stateOf(it.state, base?.state ?? 'todo');
    if (todo && base && (base.state === 'needs_you' || base.state === 'failed') && (state === 'todo' || state === 'working')) state = base.state;
    const st = cleanStep({ text, state, note: it.note }, base);
    if (st) out.push(st);
  }
  return out;
}

/** One step by its number (from 1) or id: what the agent changes of it (plan_step). */
export function changeStep(db: DB, key: string, which: string | number, c: { state?: unknown; text?: unknown; note?: unknown }, now = Date.now()): { plan: Plan | null; step?: PlanStep; error?: string } {
  const s = read(db, key);
  if (!s) return { plan: null, error: 'There is no plan yet: make one with plan_set.' };
  const n = typeof which === 'number' ? which : /^\d+$/.test(String(which)) ? Number(which) : NaN;
  const target = Number.isFinite(n) ? s.steps[n - 1] : s.steps.find((x) => x.id === String(which));
  if (!target) return { plan: null, error: `No step ${which}: the plan has ${s.steps.length} steps.` };
  if (target.round != null) return { plan: null, error: 'That step is a round of the goal, which the app keeps.' };
  const id = target.id;
  const plan = commit(
    db,
    key,
    'agent',
    (x) => {
      const i = x.steps.findIndex((y) => y.id === id);
      if (i < 0) return;
      const next = cleanStep({ text: c.text, state: c.state, note: c.note }, x.steps[i]);
      if (next) x.steps[i] = Object.assign(next, x.steps[i].youAt != null ? { youAt: x.steps[i].youAt } : {});
    },
    { now },
  );
  const now_ = getPlan(db, key);
  return { plan: plan ?? now_, step: now_?.steps.find((y) => y.id === id) };
}

/** A note on the plan (plan_note). */
export function addNote(db: DB, key: string, text: string, by: PlanBy = 'agent', now = Date.now()): Plan | null {
  const t = clip(text, PLAN_NOTE_CHARS);
  if (!t) return null;
  return commit(db, key, by, (s) => void (s.notes = [...s.notes, { at: now, by, text: t }].slice(-PLAN_NOTES_KEPT)), { now });
}

/**
 * The agent's own to-do list (Claude Code's TodoWrite, Codex's plan updates), mirrored into the plan: the same list
 * again changes nothing. When the person changed the plan since the agent last saw it, their changes stand: the agent's
 * list gives the states of the steps it shares with the plan and adds the steps that are new, and nothing else.
 */
export function mirror(db: DB, key: string, todos: { text: string; status: string }[], now = Date.now()): Plan | null {
  const list = todos.map((t) => ({ text: clip(t.text, PLAN_STEP_CHARS), status: String(t.status ?? '') })).filter((t) => t.text);
  const hash = JSON.stringify(list);
  const cur = read(db, key);
  if (cur?.meta.mirrored === hash) return null;
  if (!cur && !list.length) return null;
  return commit(
    db,
    key,
    'agent',
    (s) => {
      s.meta.mirrored = hash;
      if (s.meta.seen >= s.version) {
        // Nothing of the person's unseen: the agent's list is the plan.
        s.steps = [...replaceOwn(s, list.slice(0, PLAN_MAX_STEPS).map((t) => ({ text: t.text, state: t.status })), true), ...rounds(s)];
        return;
      }
      const seen = s.meta.seen;
      const used = new Set<string>();
      const merged = own(s).map((x) => {
        if (x.youAt != null && x.youAt > seen) {
          used.add(x.text);
          return x;
        }
        const hit = list.find((t) => t.text === x.text && !used.has(t.text));
        if (!hit) return x;
        used.add(hit.text);
        const given = stateOf(hit.status, x.state);
        const state = (x.state === 'needs_you' || x.state === 'failed') && (given === 'todo' || given === 'working') ? x.state : given;
        return { ...x, state };
      });
      const fresh = list.filter((t) => !used.has(t.text) && !s.meta.dropped.includes(t.text) && !own(s).some((x) => x.text === t.text)).map((t) => cleanStep({ text: t.text, state: t.status })!);
      s.steps = [...merged, ...fresh, ...rounds(s)].slice(0, PLAN_MAX_STEPS);
    },
    { now },
  );
}

/** A goal's rounds as steps (replacing those it had put in the plan before); an empty list takes them away. */
export function setRounds(db: DB, key: string, list: { round: number; text: string; state: StepState; note?: string }[], now = Date.now()): Plan | null {
  if (!list.length && !rounds(read(db, key) ?? empty()).length) return null;
  return commit(
    db,
    key,
    'goal',
    (s) => {
      const old = new Map(rounds(s).map((x) => [x.round, x]));
      const next = list.map((r) => {
        const was = old.get(r.round);
        return { id: was?.id ?? newId(), text: clip(r.text, PLAN_STEP_CHARS), state: r.state, round: r.round, ...(r.note ? { note: clip(r.note, PLAN_NOTE_CHARS) } : {}) } as PlanStep;
      });
      s.steps = [...own(s), ...next];
    },
    { now },
  );
}

// ---- what the agent has been told ----------------------------------------------------------------------------------

/** The agent has the plan as it stands: it was told, read it, or wrote it. */
export function markSeen(db: DB, key: string, o: { epoch?: number } = {}) {
  const s = read(db, key);
  if (!s) return;
  s.meta.seen = s.version;
  s.meta.dropped = [];
  s.meta.lost = false;
  for (const st of s.steps) delete st.youAt;
  if (o.epoch != null) s.meta.epoch = o.epoch;
  db.prepare('update session_plans set data = ? where key = ?').run(JSON.stringify(s), key);
}

/** The conversation was compacted: the agent is given the plan (and the pins) again, with its next message or its next call of the app's tools. */
export function markLost(db: DB, key: string) {
  const s = read(db, key);
  if (!s || (s.meta.lost && (s.meta.pinsLost || !s.pins.length))) return;
  s.meta.lost = true;
  if (s.pins.length) s.meta.pinsLost = true;
  db.prepare('update session_plans set data = ? where key = ?').run(JSON.stringify(s), key);
}

/** Custom's conversation was condensed `epoch` times: when that is more than when it was last given the plan, it has lost it. */
export function seeEpoch(db: DB, key: string, epoch: number) {
  const s = read(db, key);
  if (!s) return;
  if (s.meta.epoch === epoch) return;
  if (s.meta.epoch != null) {
    s.meta.lost = true;
    if (s.pins.length) s.meta.pinsLost = true;
  }
  s.meta.epoch = epoch;
  db.prepare('update session_plans set data = ? where key = ?').run(JSON.stringify(s), key);
}

/** What changed since version `from` (the latest the agent knew), in a sentence, from the versions kept; '' when that is not kept. */
export function changedSince(db: DB, key: string, from: number): string {
  const was = from > 0 ? versionOf(db, key, from) : null;
  const now = getPlan(db, key);
  if (!now || !was) return '';
  return describeChange(was.steps, now.steps);
}

/** Copies a plan, with its versions, to another session (a fork): the new one is told of it with its first message. */
export function copyPlan(db: DB, from: string, to: string) {
  table(db);
  const s = read(db, from);
  if (!s) return;
  const pins = s.pins.map((x) => ({ ...x }));
  const c: Stored = { ...s, steps: s.steps.map((x) => ({ ...x })), notes: s.notes.map((x) => ({ ...x })), pins, meta: { seen: 0, dropped: [], pinsNew: pins.map((x) => x.id) } };
  db.prepare('insert or replace into session_plans (key, data, updated) values (?, ?, ?)').run(to, JSON.stringify(c), c.updated);
  const rows = db.prepare('select version, at, by, summary, data from session_plan_versions where key = ?').all(from) as { version: number; at: number; by: string; summary: string; data: string }[];
  const put = db.prepare('insert or replace into session_plan_versions (key, version, at, by, summary, data) values (?, ?, ?, ?, ?, ?)');
  for (const r of rows) put.run(to, r.version, r.at, r.by, r.summary, r.data);
}

/** The latest plan among a task's runs' sessions, newest run first: what its next run starts from. */
export function lastPlanOfTask(db: DB, taskId: string): { plan: Plan; key: string } | null {
  table(db);
  let rows: { key: string }[] = [];
  try {
    rows = db.prepare(`select key from task_runs where task_id = ? and key is not null and "trigger" != 'test' order by started_at desc, rowid desc limit 12`).all(taskId) as { key: string }[];
  } catch {
    return null;
  }
  for (const r of rows) {
    const p = getPlan(db, r.key);
    if (p && (p.steps.length || p.notes.length)) return { plan: p, key: r.key };
  }
  return null;
}

// ---- pinned messages -----------------------------------------------------------------------------------------------
// The person's, never the agent's. They ride in the plan's record (so a compaction, a restart and a fork treat them as they
// treat the plan) but are not steps and have no versions.

/** What pinning a message needs: which item, whose, its words (a snapshot) and its place in the conversation. */
export interface PinIn {
  itemId: string;
  role: string;
  text: string;
  seq?: number;
}

/** Pins a message (the same item again changes nothing): the agent hears of it with its next message. Throws a message for what cannot be done. */
export function addPin(db: DB, key: string, o: PinIn, now = Date.now()): Plan {
  table(db);
  const itemId = typeof o.itemId === 'string' ? o.itemId.trim().slice(0, 200) : '';
  if (!itemId) throw new Error('Say which message to pin (itemId)');
  const role = o.role === 'user' || o.role === 'assistant' ? o.role : null;
  if (!role) throw new Error('Say whose message it is (role: user or assistant)');
  const text = typeof o.text === 'string' ? o.text.trim().slice(0, PIN_CHARS).trimEnd() : '';
  if (!text) throw new Error('A message with no text cannot be pinned');
  const s = read(db, key) ?? empty();
  if (!s.pins.some((p) => p.itemId === itemId)) {
    if (s.pins.length >= PINS_MAX) throw new Error(`At most ${PINS_MAX} messages can be pinned in a session: unpin one first`);
    const pin: Pin = { id: newId(), itemId, role, text, at: now };
    if (typeof o.seq === 'number' && Number.isFinite(o.seq)) pin.seq = Math.max(0, Math.floor(o.seq));
    s.pins.push(pin);
    s.meta.pinsNew.push(pin.id);
    write(db, key, s, now);
  }
  return publicPlan(key, s);
}

/** Unpins a message by its pin's id or its item's id; the plan, or null when there is nothing left of it. */
export function removePin(db: DB, key: string, id: string): Plan | null {
  const s = read(db, key);
  if (!s) return null;
  const hit = s.pins.find((p) => p.id === id || p.itemId === id);
  if (!hit) throw new Error('No such pin');
  s.pins = s.pins.filter((p) => p !== hit);
  s.meta.pinsNew = s.meta.pinsNew.filter((x) => x !== hit.id);
  if (!s.pins.length) s.meta.pinsLost = false;
  if (!s.pins.length && !s.version && !s.steps.length && !s.notes.length) {
    drop(db, key);
    return null;
  }
  write(db, key, s, Date.now());
  return publicPlan(key, s);
}

/** The agent has been given the pins (it was told, or read them with plan_get). */
export function markPinsSeen(db: DB, key: string) {
  const s = read(db, key);
  if (!s || (!s.meta.pinsNew.length && !s.meta.pinsLost)) return;
  s.meta.pinsNew = [];
  s.meta.pinsLost = false;
  db.prepare('update session_plans set data = ? where key = ?').run(JSON.stringify(s), key);
}

function write(db: DB, key: string, s: Stored, now: number) {
  db.prepare('insert into session_plans (key, data, updated) values (?, ?, ?) on conflict(key) do update set data = excluded.data').run(key, JSON.stringify(s), s.updated || now);
}
