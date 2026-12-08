// What an agent is told of its plan, in words: after its conversation was compacted, when its session starts again, when the
// person changed the plan, in a fork, and to a scheduled task's next run. The plan itself is kept by the app (store.ts).
import { planOpen, planText, type Plan } from '../../shared/plan.ts';
import type { DB } from '../db.ts';
import { changedSince, getPlan, markSeen, metaOf } from './store.ts';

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

/**
 * The note to give the agent now, and the plan counted as seen by it; '' when it needs none: the person changed the plan
 * since it last saw it, or its conversation lost it (compaction). `when` says which comes first in a note of both.
 */
export function takeNote(db: DB, key: string, o: { epoch?: number } = {}): string {
  const p = getPlan(db, key);
  const meta = metaOf(db, key);
  if (!p || !meta) return '';
  const lost = !!meta.lost && (planOpen(p.steps) || p.notes.length > 0);
  if (!p.unseen && !lost) return '';
  const text = planNote(db, key, lost ? 'compaction' : 'edited');
  markSeen(db, key, o);
  return text;
}

/** What a session starting again is told (a plan with a step left, or notes), once; '' otherwise. */
export function resumeNote(db: DB, key: string, o: { epoch?: number } = {}): string {
  const p = getPlan(db, key);
  if (!p || !(planOpen(p.steps) || p.unseen) || !(p.steps.length || p.notes.length)) return '';
  const text = planNote(db, key, 'resume');
  markSeen(db, key, o);
  return text;
}

const ago = (at: number, now = Date.now()) => {
  const m = Math.round((now - at) / 60_000);
  return m < 90 ? `${Math.max(1, m)} minutes ago` : m < 36 * 60 ? `${Math.round(m / 60)} hours ago` : `${Math.round(m / 1440)} days ago`;
};

/** What a scheduled task's next run is given of the last run's plan: its steps and notes, to go on from. */
export function handoverText(p: Plan): string {
  return ['Your plan from the last run, ' + ago(p.updated) + ' (the app kept it; plan_set starts this run’s own):', '<last-plan>', planText(p), '</last-plan>'].join('\n');
}
