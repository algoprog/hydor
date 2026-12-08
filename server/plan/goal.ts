// A goal's rounds as steps of its session's plan (shared/goals.ts): each finished round a step (done, or failed when it was
// undone), the round at work a working step, and the checks that wait for the person a step that needs them.
import type { GoalState } from '../../shared/goals.ts';
import type { StepState } from '../../shared/plan.ts';

const first = (t: string | undefined, n = 120) => {
  const line = (t ?? '').replace(/\s+/g, ' ').trim();
  const cut = /^(.{20,}?[.!?])(\s|$)/.exec(line)?.[1] ?? line;
  return cut.length > n ? `${cut.slice(0, n - 1).trimEnd()}…` : cut;
};

/** The steps a goal's state makes (none for no goal). */
export function roundSteps(g: Pick<GoalState, 'rounds' | 'round' | 'status' | 'reason' | 'question'> | null | undefined): { round: number; text: string; state: StepState; note?: string }[] {
  if (!g) return [];
  const out: { round: number; text: string; state: StepState; note?: string }[] = [];
  if (g.status === 'agreeing') out.push({ round: 0, text: 'Agree the checks the goal is done by', state: 'needs_you' });
  for (const r of g.rounds ?? []) {
    if (r.n < 1) continue;
    const said = first(r.did) || first(r.why);
    out.push({
      round: r.n,
      text: `Round ${r.n}${r.outcome === 'undone' ? ' (undone)' : ''}${said ? `: ${said}` : ''}`,
      state: r.outcome === 'undone' ? 'failed' : 'done',
      ...(r.why && r.why !== said ? { note: r.why } : {}),
    });
  }
  const at = g.round;
  if (at != null && at >= 1 && !out.some((x) => x.round === at) && g.status !== 'reached' && g.status !== 'stopped') {
    const waits = g.status === 'needs-you' || g.status === 'asking' || g.status === 'paused';
    out.push({ round: at, text: `Round ${at}`, state: waits ? 'needs_you' : 'working', ...(waits && (g.question?.question || g.reason) ? { note: first(g.question?.question ?? g.reason) } : {}) });
  }
  return out;
}
