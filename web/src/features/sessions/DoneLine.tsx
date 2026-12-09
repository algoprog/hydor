import { Fragment } from 'react';
import { receiptParts } from '@shared/receipt';
import type { SessionSummary } from '@shared/types';
import { timeAgo } from '../../lib/format';

/**
 * A session's row once its turn ended unread: "Done · checks pass · not committed" or "Done · 3 files · checks pass", each
 * part only when known (shared/receipt.ts receiptParts: the files it changed, what its checks came to, where its changes
 * stand in git: server/receipt). The time since moves into
 * the hover text; with nothing known it is "Done · 5m ago", as it was. What went wrong is in the warning colour.
 */
export function DoneLine({ s }: { s: SessionSummary }) {
  // The receipt of a later, quicker turn than the one that is unread is not about it.
  const parts = s.receipt && s.receipt.at >= (s.doneAt ?? 0) ? receiptParts(s.receipt).slice(0, 3) : [];
  if (!parts.length) return <span className="min-w-0 truncate text-ok">Done · {timeAgo(s.doneAt)}</span>;
  return (
    <span className="min-w-0 truncate text-ok" title={timeAgo(s.doneAt)}>
      <span>Done</span>
      {parts.map((p, i) => (
        <Fragment key={i}>
          <span aria-hidden> · </span>
          <span className={p.tone === 'warn' ? 'text-warn' : undefined}>{p.text}</span>
        </Fragment>
      ))}
    </span>
  );
}
