// A message between two sessions and how far it has got (message_session, and later the copies a person sends with &):
// the record the server keeps (server/children/peer-log.ts), the words a mark under the sending step uses, and the
// limits on how long two agents may go on writing to each other.
export type PeerState = 'queued' | 'delivered' | 'working' | 'answered' | 'done' | 'stopped' | 'limit';

/**
 * agent: one session's agent wrote it (counts in the chain limit). copy: part of what a person set going with & (the copy they
 * sent another session, and that session's last reply coming back): counts in no chain limit, since the person wrote it.
 */
export type PeerKind = 'agent' | 'copy';

export interface PeerMessage {
  id: string;
  from: string;
  to: string;
  /** The titles the sessions had when it was sent, for a page that no longer has the session. */
  fromTitle?: string;
  toTitle?: string;
  text: string;
  kind: PeerKind;
  sentAt: number;
  state: PeerState;
  stateAt: number;
  /** working: what the session is doing now; stopped: the error's first line, with links, keys, addresses and paths left out; limit: why. */
  detail?: string;
  /** limit: when the session continues by itself, when the app will continue it. */
  until?: number;
  /** answered: the id of the message the other session wrote back. */
  answer?: string;
}

/** Between any two sessions: this many messages in a row, either way, until the person writes in one of them. */
export const PEER_CHAIN_LIMIT = 6;
/** The most messages one session sends others in an hour (a backstop beside the chain limit). */
export const PEER_HOURLY = 60;

export const PEER_CHAIN_REFUSAL = 'Six messages have gone between these sessions since the user last wrote in either. Tell the user what is left to say.';

/** A state that is over: nothing the other session does with this message changes it, but an answer. */
export const PEER_OVER: readonly PeerState[] = ['answered', 'done', 'stopped'];

/** A message id as the agent and the page know it. */
export const PEER_ID = /\bpm-[0-9a-f]{8}\b/;
export const newPeerId = (): string => `pm-${globalThis.crypto.randomUUID().slice(0, 8)}`;

/** The id a message_session answer names ("message pm-1a2b3c4d"), or null. */
export const peerIdOf = (output: string | undefined): string | null => (output ? (/\(message (pm-[0-9a-f]{8})\b/.exec(output)?.[1] ?? null) : null);

/** What a message_session call's own answer says of the message when no record has it (an older conversation, a record lost): its state then, or null when nothing was sent. */
export function stateFromOutput(output: string | undefined): PeerState | null {
  if (!output || /^The user said no/.test(output)) return null;
  if (/^(Queued:|Not sent to its agent)/.test(output)) return 'queued';
  if (/^Sent to/.test(output)) return 'delivered';
  return null;
}

/**
 * An error's first line for the sending agent and the page: links, keys, addresses and paths are left out (they are
 * the other session's, and a key or address in a message to another agent is a leak), cut at a sentence's length.
 */
export function peerDetail(error: string | undefined): string {
  const first = (error ?? '').split('\n').find((l) => l.trim()) ?? '';
  return first
    .replace(/\(\s*https?:\/\/[^\s)]+\s*\)/gi, '')
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\b(?:sk|pk|ghp|gho|xox[bap]|AKIA|AIza)[-_A-Za-z0-9]{12,}/g, '')
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '')
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, '')
    .replace(/(?:^|[\s("'=])(?:~|\.{1,2})?\/(?:[\w.@+-]+\/)*[\w.@+-]*/g, ' ')
    .replace(/\b[A-Za-z]:\\\S+/g, '')
    .replace(/\s+([:,;])/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/[\s:,;(]+$/, '')
    .trim()
    .slice(0, 200);
}
