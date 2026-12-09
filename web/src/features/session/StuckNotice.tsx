import { useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import type { DoingAlert } from '@shared/doing';
import { trWith } from '../../i18n/runtime';
import { enc, post } from '../../lib/api';
import { composeInsert } from '../../lib/featureEvents';
import { stopSession, toastError } from '../../lib/store';
import { Button } from '../../components/ui';

/** What the notice says, in a sentence: "npm test failed 3 times in a row", "No output from npm run build for 7 min". */
export function stuckWords(a: DoingAlert, now = Date.now()): string {
  // The command goes into the sentence after it is translated: it is never one of the app's words.
  if (a.kind === 'retrying') return trWith('{0} failed {1} times in a row', a.detail, a.count ?? 3);
  return trWith('No output from {0} for {1} min', a.detail, Math.max(1, Math.round((now - a.since) / 60_000)));
}

/**
 * At the end of a running turn, when a command went quiet or keeps failing: a small notice, not a card that stops the turn.
 * The session is not waiting for you and nobody is notified. Send a hint steers the turn (the message box takes it), Stop
 * ends it, and Keep going puts the notice away for that command in this turn.
 */
export function StuckNotice({ sessionKey, alert }: { sessionKey: string; alert: DoingAlert }) {
  const [busy, setBusy] = useState(false);
  const keepGoing = async () => {
    setBusy(true);
    try {
      await post(`/api/sessions/${enc(sessionKey)}/alert/dismiss`);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="anim-expand -mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-warn/30 bg-warn/8 px-3.5 py-2.5" role="status">
      <span className="flex min-w-0 flex-1 basis-60 items-start gap-2 text-[13px]">
        <TriangleAlert size={15} className="mt-px shrink-0 text-warn" aria-hidden />
        <span className="min-w-0">
          <span className="font-medium">It may be stuck: </span>
          <span className="text-fg-2" translate="no">
            {stuckWords(alert)}
          </span>
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1.5">
        <Button size="sm" variant="ghost" onClick={() => composeInsert('', sessionKey, undefined, { focus: true })}>
          Send a hint
        </Button>
        <Button size="sm" variant="ghost" onClick={() => void stopSession(sessionKey, 'turn')}>
          Stop
        </Button>
        <Button size="sm" variant="secondary" disabled={busy} onClick={keepGoing}>
          Keep going
        </Button>
      </span>
    </div>
  );
}
