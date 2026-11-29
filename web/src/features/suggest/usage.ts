// What word suggestions did, as counts only: every text box's suggester reports into this one batch (one for the tab), sent
// with POST /api/suggest/usage every 15 seconds while there is something to send, and when the page is hidden (a request that
// outlives the page), so closing the tab loses nothing. The batch and the rules that make the counts are the `grayling`
// package's (UsageBatch); this is how Hydor sends a piece, and where the server's answer goes. The guesses judged (right or
// not, by how sure they were: never any word) go in the same batch.
import { UsageBatch } from 'grayling/web';
import type { SuggestCounts, SuggestPlan, SuggestThresholds, SuggestUsage } from '@shared/suggest';
import { ApiError, api, lostOnTheWay } from '../../lib/api';
import { viaLink } from '../../lib/machine';
import { useSuggest } from './store';

export { FLUSH_MS } from 'grayling/web';

/**
 * A request the network lost, or the server could not answer, goes back in the batch for the next time (true); one the
 * server refused (a version without the route) is dropped. Always a request that outlives the page (a few bytes, far under
 * keepalive's limit): one on its way as the tab closes or the page is left is not cut off, and what it carried is not lost.
 */
const batch = new UsageBatch({
  send: async (piece) => {
    try {
      const { usage, thresholds } = await api<{ usage: SuggestUsage; thresholds: SuggestThresholds }>('/api/suggest/usage', { method: 'POST', body: piece, keepalive: true });
      if (usage) useSuggest.setState((s) => (s.status ? { status: { ...s.status, usage, ...(thresholds ? { thresholds } : {}) } } : s));
      return false;
    } catch (e) {
      return lostOnTheWay(e) || (e instanceof ApiError && e.status >= 500);
    }
  },
});

/** A suggester's counts join the batch. */
export const recordUsage = (c: Partial<SuggestCounts>): void => {
  if (!viaLink) batch.record(c);
};

/** A guess judged against what was then typed joins the batch. */
export const recordJudged = (plan: SuggestPlan, conf: number, right: boolean): void => {
  if (!viaLink) batch.recordJudged(plan, conf, right);
};

/** Forget what has not been sent yet (the numbers were reset, so it would count from before). */
export const discardUsage = (): void => batch.discard();

/** Send what is in the batch. `leaving`: the page is being hidden. */
export const flushUsage = (leaving = false): Promise<void> => batch.flush(leaving);
