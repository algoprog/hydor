// What an agent is told of its plan, in words: after its conversation was compacted, when its session starts again, when the
// person changed the plan, in a fork, and to a scheduled task's next run. The plan itself is kept by the app (store.ts).
import { planOpen, planText, pinsText, type Plan } from '../../shared/plan.ts';
import type { DB } from '../db.ts';
import { changedSince, getPlan, markPinsSeen, markSeen, metaOf } from './store.ts';

export type Why = 'compaction' | 'resume' | 'edited';

/** How the agent may use the plan, in one line. */
export const PLAN_HOW = 'plan_get reads it again, plan_step changes one step, plan_set replaces the steps, plan_note adds a note.';

const HEAD: Record<Why, string> = {
  compaction: 'Your conversation was compacted. Your plan for this session, which the app keeps outside it:',
  resume: 'You are picking this session up again. Your plan for it, which the app keeps:',
  edited: 'Your plan for this session, which the app keeps:',
};

/** The note for the agent, or '' when there is nothing in the plan worth saying. */
export function planNote(db: DB, key: string, why: Why): string {
  const p = getPlan(db, key);
  if (!p || (!p.steps.length && !p.notes.length)) return '';
  const meta = metaOf(db, key);
  let head = HEAD[why];
  if (p.unseen && meta) {
    const what = changedSince(db, key, meta.seen);
    head = `The user changed your plan since you last saw it${what ? ` (${what.charAt(0).toLowerCase()}${what.slice(1)})` : ''}. It now reads, version ${p.version}:`;
  } else head = head.replace(/:$/, `, version ${p.version}:`);
  return [head, planText(p), `Go on from it: ${PLAN_HOW}`].join('\n');
}

/** What the agent is told of pins: all of them (after a compaction, when the session starts again), or only the ones it has not heard of. */
function pinsPart(p: Plan, ids: readonly string[] | 'all'): string {
  if (ids === 'all') return pinsText(p.pins);
  const fresh = p.pins.filter((x) => ids.includes(x.id));
  return pinsText(fresh, fresh.length === 1 ? 'The user pinned a message in this session, so it matters to them:' : 'The user pinned these messages in this session, so they matter to them:');
}

/**
 * The note to give the agent now, and the plan counted as seen by it; '' when it needs none: the person changed the plan
 * since it last saw it, or its conversation lost it (compaction), or the person pinned a message it has not heard of (or the
 * compaction took the pins it had).
 */
export function takeNote(db: DB, key: string, o: { epoch?: number } = {}): string {
  const p = getPlan(db, key);
  const meta = metaOf(db, key);
  if (!p || !meta) return '';
  const lost = !!meta.lost && (planOpen(p.steps) || p.notes.length > 0);
  const pinsAll = p.pins.length > 0 && !!meta.pinsLost;
  const pinsFresh = p.pins.some((x) => meta.pinsNew.includes(x.id));
  if (!p.unseen && !lost && !pinsAll && !pinsFresh) return '';
  const parts: string[] = [];
  if (p.unseen || lost) {
    const text = planNote(db, key, lost ? 'compaction' : 'edited');
    if (text) parts.push(text);
    markSeen(db, key, o);
  }
  if (pinsAll || pinsFresh) {
    parts.push(pinsPart(p, pinsAll ? 'all' : meta.pinsNew));
    markPinsSeen(db, key);
  }
  return parts.join('\n\n');
}

/** What a session starting again is told (a plan with a step left, or notes; the pinned messages), once; '' otherwise. */
export function resumeNote(db: DB, key: string, o: { epoch?: number } = {}): string {
  const p = getPlan(db, key);
  if (!p) return '';
  const parts: string[] = [];
  if ((planOpen(p.steps) || p.unseen) && (p.steps.length || p.notes.length)) {
    const text = planNote(db, key, 'resume');
    if (text) parts.push(text);
    markSeen(db, key, o);
  }
  if (p.pins.length) {
    parts.push(pinsPart(p, 'all'));
    markPinsSeen(db, key);
  }
  return parts.join('\n\n');
}

const ago = (at: number, now = Date.now()) => {
  const m = Math.round((now - at) / 60_000);
  return m < 90 ? `${Math.max(1, m)} minutes ago` : m < 36 * 60 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`;
};

/** What a scheduled task's next run is given of the last run's plan: its steps and notes, to go on from. */
export function handoverText(p: Plan): string {
  return ['Your plan from the last run, ' + ago(p.updated) + ' (the app kept it; plan_set starts this run’s own):', '<last-plan>', planText(p), '</last-plan>'].join('\n');
}
