// A session's plan, kept by the app (server/plan/): steps with a state, notes and the plan's earlier versions. The agent
// writes it (its own to-do list is mirrored into it, and it has the plan tools), the person edits it above the
// conversation, and a goal's rounds show among its steps. These are the shapes both sides share and the words each side
// uses for them.

export type StepState = 'todo' | 'working' | 'done' | 'needs_you' | 'failed';

export const STEP_STATES: readonly StepState[] = ['todo', 'working', 'done', 'needs_you', 'failed'];

/** How a state reads on a screen and to an agent. */
export const STATE_LABEL: Record<StepState, string> = { todo: 'To do', working: 'Working', done: 'Done', needs_you: 'Needs you', failed: 'Failed' };

/** The most steps, the longest step, note and plan note, and the plan notes kept. */
export const PLAN_MAX_STEPS = 60;
export const PLAN_STEP_CHARS = 300;
export const PLAN_NOTE_CHARS = 600;
export const PLAN_NOTES_KEPT = 20;
/** The earlier versions kept for a session. */
export const PLAN_VERSIONS_KEPT = 60;

export interface PlanStep {
  id: string;
  text: string;
  state: StepState;
  /** A line about this step: what was found, what it waits for. */
  note?: string;
  /** A goal's round (its number): the app keeps these steps, from the goal, and they are not edited by hand. */
  round?: number;
}

/** The most messages pinned in a session, and the longest snapshot kept of one. */
export const PINS_MAX = 20;
export const PIN_CHARS = 4000;

/** A message the person pinned: a snapshot of its text (the conversation may be compacted or carried to another agent) and where it was. */
export interface Pin {
  id: string;
  /** The conversation item's id, and its place in the conversation when it was pinned (for Go to it). */
  itemId: string;
  seq?: number;
  /** Whose message it is: the person's own, or the agent's reply. */
  role: 'user' | 'assistant';
  text: string;
  at: number;
}

export interface PlanNote {
  at: number;
  by: PlanBy;
  text: string;
}

/** Who made a change: the person, the agent (its tools and its to-do list), or the app (a goal's rounds). */
export type PlanBy = 'you' | 'agent' | 'goal';

export interface Plan {
  key: string;
  /** Counts the changes to the steps and notes; each is kept as a version. */
  version: number;
  updated: number;
  steps: PlanStep[];
  notes: PlanNote[];
  /** The person changed it since the agent last saw it: it hears of that with their next message. */
  unseen: boolean;
  /** The messages the person pinned in the session (kept with the plan, given back to the agent with it). */
  pins: Pin[];
}

export interface PlanVersion {
  version: number;
  at: number;
  by: PlanBy;
  /** What changed, in a sentence. */
  summary: string;
  steps: PlanStep[];
  notes: PlanNote[];
}

/** The steps that count as done, and all of them (a goal's rounds are steps too). */
export function planCount(steps: readonly PlanStep[]): { done: number; total: number } {
  return { done: steps.filter((s) => s.state === 'done').length, total: steps.length };
}

/** The folded line above the conversation: "Plan · 3 of 7 done". */
export function planLine(steps: readonly PlanStep[]): string {
  const { done, total } = planCount(steps);
  return total ? `Plan · ${done} of ${total} done` : 'Plan · no steps yet';
}

/** The step that is the plan's place now: the first one at work, else the first one that needs the person, else the first to do. */
export function currentStep(steps: readonly PlanStep[]): PlanStep | undefined {
  return steps.find((s) => s.state === 'working') ?? steps.find((s) => s.state === 'needs_you') ?? steps.find((s) => s.state === 'todo');
}

/** Whether the plan has anything left to do (a step not done). */
export const planOpen = (steps: readonly PlanStep[]): boolean => steps.some((s) => s.state !== 'done');

const short = (t: string, n = 60) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);

/**
 * What changed between two lists of steps, in a sentence: steps added, removed, reworded, moved, and states changed
 * (one step by its words, several by their number). Steps are matched by their ids.
 */
export function describeChange(before: readonly PlanStep[], after: readonly PlanStep[]): string {
  const was = new Map(before.map((s) => [s.id, s]));
  const now = new Set(after.map((s) => s.id));
  const added = after.filter((s) => !was.has(s.id));
  const removed = before.filter((s) => !now.has(s.id));
  const kept = after.filter((s) => was.has(s.id));
  const reworded = kept.filter((s) => was.get(s.id)!.text !== s.text);
  const stated = kept.filter((s) => was.get(s.id)!.state !== s.state);
  const noted = kept.filter((s) => (was.get(s.id)!.note ?? '') !== (s.note ?? ''));
  const order = (list: readonly PlanStep[]) => list.filter((s) => now.has(s.id) && was.has(s.id)).map((s) => s.id).join(',');
  const moved = order(before) !== order(after) && !added.length && !removed.length;
  const parts: string[] = [];
  const n = (k: number, one: string, many: string) => (k === 1 ? one : `${k} ${many}`);
  if (added.length) parts.push(added.length === 1 ? `added “${short(added[0].text)}”` : `added ${added.length} steps`);
  if (removed.length) parts.push(removed.length === 1 ? `removed “${short(removed[0].text)}”` : `removed ${removed.length} steps`);
  if (reworded.length) parts.push(reworded.length === 1 ? `reworded “${short(was.get(reworded[0].id)!.text)}”` : `reworded ${reworded.length} steps`);
  if (stated.length === 1) parts.push(`“${short(stated[0].text)}” is now ${STATE_LABEL[stated[0].state].toLowerCase()}`);
  else if (stated.length) {
    const same = stated.every((s) => s.state === stated[0].state);
    parts.push(same ? `${stated.length} steps are now ${STATE_LABEL[stated[0].state].toLowerCase()}` : n(stated.length, '', 'steps changed state'));
  }
  if (moved) parts.push('reordered the steps');
  if (!parts.length && noted.length) parts.push(noted.length === 1 ? `noted on “${short(noted[0].text)}”` : `noted on ${noted.length} steps`);
  const text = parts.join('; ');
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : 'Changed the plan';
}

/** A short clock time for a note ("14:03"). */
const clock = (at: number) => new Date(at).toISOString().slice(11, 16);

/** The plan as text for an agent: numbered steps with their states and notes, then the plan's notes. */
export function planText(p: Pick<Plan, 'steps' | 'notes'>, o: { maxSteps?: number; maxNotes?: number } = {}): string {
  const maxSteps = o.maxSteps ?? 30;
  const maxNotes = o.maxNotes ?? 8;
  const lines: string[] = [];
  const { done, total } = planCount(p.steps);
  if (!total) lines.push('(no steps yet)');
  p.steps.slice(0, maxSteps).forEach((s, i) => lines.push(`${i + 1}. [${STATE_LABEL[s.state].toLowerCase()}] ${s.text}${s.note ? ` — ${short(s.note, 200)}` : ''}${s.round != null ? ' (a round of the goal)' : ''}`));
  if (p.steps.length > maxSteps) lines.push(`… and ${p.steps.length - maxSteps} more steps`);
  if (total) lines.push(`${done} of ${total} done.`);
  const notes = p.notes.slice(-maxNotes);
  if (notes.length) {
    lines.push('Notes:');
    for (const n of notes) lines.push(`- ${clock(n.at)} ${n.by === 'you' ? 'the user' : n.by === 'goal' ? 'the goal' : 'you'}: ${short(n.text, 300)}`);
  }
  return lines.join('\n');
}

/** The first words of a pinned message: its first lines, cut to `max` characters. */
export function pinPreview(text: string, max = 280): string {
  const t = text.trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

/** The pinned messages as text for an agent, under `head`: each with whose it is, its text cut to `each` characters. */
export function pinsText(pins: readonly Pin[], head = 'Messages the user pinned in this session:', each = 1500): string {
  if (!pins.length) return '';
  const lines = [head];
  pins.forEach((p, i) => {
    const t = p.text.trim();
    const body = (t.length > each ? `${t.slice(0, each - 1).trimEnd()}… (cut here: plan_get has the whole)` : t).replace(/\n/g, '\n   ');
    lines.push(`${i + 1}. ${p.role === 'user' ? 'The user’s message' : 'Your reply'}: ${body}`);
  });
  return lines.join('\n');
}
