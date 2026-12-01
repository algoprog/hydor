// Which failed calls of the app's own tools stay steps of the work, and which show with the reply. The answer of a failed
// call is written for the agent, which reads it and calls again: so only one the agent left as it was shows to the person.

/** A call whose tool shows with the reply or outside the fold (registry.tsx `place`), as the rule needs to know it. */
export interface PlacedCall {
  id: string;
  /** What it makes: the group's name of `many` when it has one (the screenshots), else the tool's name. */
  kind: string;
  status: string;
  /** Its arguments did not fit (ToolInfo.misfit): nothing was done, so it is only ever a step. */
  misfit?: boolean;
  /** Its view has words for a failure (ToolView.failed); without them it draws its own failure. */
  hasFailedWords: boolean;
}

const cameToNothing = (status: string) => status === 'error' || status === 'declined' || status === 'interrupted';

/**
 * Of a turn's calls (in order), the ids of those that are steps of the work, not cards with the reply:
 * - a call whose arguments did not fit, always;
 * - a failed call (status error, its view with words for it) while the turn has not ended, or when a later call of its
 *   kind did not come to nothing: the agent called again and it went well;
 * - else only the last failed call of its kind shows with the reply; the earlier ones are steps.
 * Declined and interrupted calls, and views without words for a failure, are left as they are.
 */
export function stepsOfWork(calls: PlacedCall[], ended: boolean): Set<string> {
  const steps = new Set<string>();
  calls.forEach((c, i) => {
    if (c.misfit) return void steps.add(c.id);
    if (c.status !== 'error' || !c.hasFailedWords) return;
    if (!ended) return void steps.add(c.id);
    // A call that did nothing (its arguments did not fit) made nothing good, so it does not make a failure before it good.
    const later = calls.slice(i + 1).filter((l) => l.kind === c.kind && !l.misfit);
    const madeGood = later.some((l) => !cameToNothing(l.status));
    const laterFailed = later.some((l) => l.status === 'error' && l.hasFailedWords);
    if (madeGood || laterFailed) steps.add(c.id);
  });
  return steps;
}
