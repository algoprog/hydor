// The messages a session sent other sessions (message_session, and later the copies a person sends with &) and how each
// fared, as the server keeps them (server/children/peer-log.ts): loaded once for each sending session that shows one, and
// kept current by the server's news ({ t: 'feature', id: 'peer-messages', key: the sender }).
import { useEffect } from 'react';
import { create } from 'zustand';
import type { PeerMessage } from '@shared/peer-marks';
import { api, enc } from '../../lib/api';
import { onFeatureEvent } from '../../lib/featureEvents';

interface PeerMarks {
  /** By sending session, then message id. */
  by: Record<string, Record<string, PeerMessage>>;
  /** Sending sessions whose messages are loaded or on their way. */
  asked: Record<string, true>;
  load(from: string): void;
  put(m: PeerMessage): void;
}

export const usePeerMarks = create<PeerMarks>((set, get) => ({
  by: {},
  asked: {},
  load: (from) => {
    if (get().asked[from]) return;
    set((s) => ({ asked: { ...s.asked, [from]: true } }));
    api<{ messages: PeerMessage[] }>(`/api/sessions/${enc(from)}/peer-messages`).then(
      (r) =>
        set((s) => {
          // What arrived by the server's news meanwhile is newer than the list.
          const mine = { ...Object.fromEntries(r.messages.map((m) => [m.id, m])), ...s.by[from] };
          return { by: { ...s.by, [from]: mine } };
        }),
      () => set((s) => ({ asked: Object.fromEntries(Object.entries(s.asked).filter(([k]) => k !== from)) as Record<string, true> })),
    );
  },
  put: (m) => set((s) => ({ by: { ...s.by, [m.from]: { ...s.by[m.from], [m.id]: m } } })),
}));

onFeatureEvent('peer-messages', ({ data }) => {
  const m = (data as { message?: PeerMessage } | undefined)?.message;
  if (m) usePeerMarks.getState().put(m);
});

/** One message of a session by its id; undefined until the list is in (or when there is no such message). */
export function usePeerMessage(from: string, id: string | null | undefined): PeerMessage | undefined {
  const load = usePeerMarks((s) => s.load);
  useEffect(() => {
    if (id) load(from);
  }, [from, id, load]);
  return usePeerMarks((s) => (id ? s.by[from]?.[id] : undefined));
}

/** The attribute a message from another session carries on the page it was sent to, for the sender's "Answered" to find it by. */
export const PEER_ATTR = 'data-peer-id';

/** Scrolls to the message another session wrote back and marks it; false when it is not on the page. */
export function showPeerMessage(id: string): boolean {
  const el = document.querySelector<HTMLElement>(`[${PEER_ATTR}="${CSS.escape(id)}"]`);
  if (!el) return false;
  el.scrollIntoView({ block: 'center', behavior: 'auto' });
  el.classList.remove('find-flash');
  void el.offsetWidth;
  el.classList.add('find-flash');
  return true;
}
