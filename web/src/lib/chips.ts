// What the server knows of the pull requests and issues a message links (POST /api/chips): asked for in one request per
// few moments however many chips a page draws, kept for a few minutes. Nothing here shows an error: a chip that has no
// answer leaves the plain link or text as it was.
import { create } from 'zustand';
import type { LinkChip } from '@shared/link-chips';
import { useEffect } from 'react';
import { post } from './api';

const TTL = 3 * 60_000;
const MISS_TTL = 60_000;

interface Entry {
  at: number;
  chip: LinkChip | null;
}

export const useChips = create<{ byKey: Record<string, Entry> }>(() => ({ byKey: {} }));

interface Want {
  key: string;
  url?: string;
  ref?: string;
  session?: string;
}

let queue: Want[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
const asked = new Set<string>();

/** A chip's key: the address, or the reference with the session it is read against. */
export const chipKey = (o: { url?: string; ref?: string; session?: string }) => (o.url ? `u:${o.url}` : `r:${o.session ?? ''}|${o.ref ?? ''}`);

async function flush() {
  timer = undefined;
  const wants = queue;
  queue = [];
  // One request for the addresses, and one for each session's references.
  const groups = new Map<string, Want[]>();
  for (const w of wants) groups.set(w.url ? '' : (w.session ?? ''), [...(groups.get(w.url ? '' : (w.session ?? '')) ?? []), w]);
  await Promise.all(
    [...groups].map(async ([session, list]) => {
      const answers: Record<string, LinkChip | null> = {};
      try {
        const r = await post<{ chips: Record<string, LinkChip | null> }>('/api/chips', {
          urls: list.filter((w) => w.url).map((w) => w.url),
          refs: list.filter((w) => w.ref).map((w) => w.ref),
          ...(session ? { session } : {}),
        });
        Object.assign(answers, r.chips);
      } catch {
        // Offline, signed out, an older server: every one stays as written, and is asked again after a minute.
      }
      const at = Date.now();
      const next: Record<string, Entry> = {};
      for (const w of list) {
        asked.delete(w.key);
        next[w.key] = { at, chip: answers[(w.url ?? w.ref)!] ?? null };
      }
      useChips.setState((s) => ({ byKey: { ...s.byKey, ...next } }));
    }),
  );
}

/** Asks for one, unless it is known well enough or is being asked for. */
export function wantChip(w: Want) {
  const e = useChips.getState().byKey[w.key];
  if (e && Date.now() - e.at < (e.chip ? TTL : MISS_TTL)) return;
  if (asked.has(w.key)) return;
  asked.add(w.key);
  queue.push(w);
  timer ??= setTimeout(flush, 40);
}

/** The chip for an address, or a `#123` read against `session`'s repository: undefined while it is asked, null when there is none. */
export function useChip(o: { url?: string; ref?: string; session?: string }, enabled = true): LinkChip | null | undefined {
  const key = chipKey(o);
  const e = useChips((s) => s.byKey[key]);
  const live = enabled && (!o.ref || !!o.session);
  useEffect(() => {
    if (live) wantChip({ key, ...o });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, key]);
  return live ? (e ? e.chip : undefined) : null;
}
