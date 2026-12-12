// The mark under a message the person addressed to another session with & (shared/mentions.ts): one row for each session named,
// with how far its copy has got, live (PeerMark): Queued, Delivered, Working on it, Answered (a link to the answer that came back
// to this conversation), Done, Stopped or Usage limit. The copies are recorded as messages from this session (usePeerMessage).
import type { CopySent } from '@shared/mentions';
import { PeerMark, type MarkOf } from './PeerMark';
import { usePeerMessage } from './peerMarks';

export function CopyMark({ from, sent }: { from: string; sent: CopySent }) {
  const rec = usePeerMessage(from, sent.id);
  // Until the record is in (the list loads once for the session), what was sent: waiting for its turn.
  const m: MarkOf = rec ?? { to: sent.key, toTitle: sent.title, state: 'queued' };
  return <PeerMark m={m} className="max-w-full" />;
}
