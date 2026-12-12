// The messages the person pinned (shared/plan.ts Pin, server/plan/): a Pin button among a message's actions, and a "Pinned · 2"
// line beside the plan above the conversation, folded like the plan and opened to each pin's first lines with Go to it and
// Unpin. The pins ride with the plan (the plan event carries them); the agent keeps them through a compaction.
import { useEffect } from 'react';
import { ChevronDown, Pin as PinIcon, PinOff } from 'lucide-react';
import { create } from 'zustand';
import { pinPreview, type Pin } from '@shared/plan';
import type { SessionSummary } from '@shared/types';
import { del, enc, post } from '../../lib/api';
import { toastError, useSessions, useTimeline } from '../../lib/store';
import { cx } from '../../components/ui';
import { showSeq } from '../session/FindBar';
import { usePlan } from './state';

/** The pins of the sessions shown, kept in step with the plan events by the Pinned line; and which sessions' lines are open. */
const usePinStore = create<{ pins: Record<string, Pin[]>; open: Record<string, boolean>; set: (key: string, pins: Pin[]) => void; toggle: (key: string) => void }>((set) => ({
  pins: {},
  open: {},
  set: (key, pins) => set((s) => (s.pins[key] === pins ? s : { pins: { ...s.pins, [key]: pins } })),
  toggle: (key) => set((s) => ({ open: { ...s.open, [key]: !s.open[key] } })),
}));

const NONE: Pin[] = [];
const base = (key: string) => `/api/sessions/${enc(key)}/pins`;

async function pin(key: string, o: { itemId: string; role: 'user' | 'assistant'; text: string; seq?: number }) {
  try {
    usePinStore.getState().set(key, (await post<{ pins: Pin[] }>(base(key), o)).pins);
  } catch (e) {
    toastError(e);
  }
}

async function unpin(key: string, id: string) {
  try {
    usePinStore.getState().set(key, (await del<{ pins: Pin[] }>(`${base(key)}/${enc(id)}`)).pins);
  } catch (e) {
    toastError(e);
  }
}

/** Pin or Unpin, among the actions under a message. Not in a confidential session (nothing is kept of it). */
export function PinButton({ sessionKey, itemId, role, text, seq }: { sessionKey?: string; itemId: string; role: 'user' | 'assistant'; text: string; seq?: number }) {
  const confidential = useSessions((x) => (sessionKey ? x.byKey[sessionKey]?.extra?.confidential === true : false));
  const mine = usePinStore((x) => (sessionKey ? x.pins[sessionKey] : undefined)?.find((p) => p.itemId === itemId));
  if (!sessionKey || confidential || !text.trim()) return null;
  const label = mine ? 'Unpin this message' : 'Pin this message: kept through compaction, and the agent is told';
  return (
    <button
      type="button"
      title={label}
      aria-label={mine ? 'Unpin' : 'Pin'}
      aria-pressed={!!mine}
      onClick={() => void (mine ? unpin(sessionKey, mine.id) : pin(sessionKey, { itemId, role, text, ...(seq != null ? { seq } : {}) }))}
      className={cx('inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors hover:bg-bg-3 hover:text-fg', mine ? 'text-accent' : 'text-fg-3')}
    >
      {mine ? <PinOff size={15} /> : <PinIcon size={15} />}
    </button>
  );
}

/** Shows a pinned message where it is: by its item, else by its place in the conversation (older pages are loaded to it). */
function goTo(key: string, p: Pin) {
  const el = document.querySelector<HTMLElement>(`[data-text="${CSS.escape(p.itemId)}"]`);
  if (el) {
    el.scrollIntoView({ block: 'center' });
    el.classList.remove('find-flash');
    void el.offsetWidth;
    el.classList.add('find-flash');
    return;
  }
  if (p.seq != null && useTimeline.getState().byKey[key]) void showSeq(key, p.seq);
}

/** The Pinned line above the conversation: "Pinned · 2", folded; opened, each pin's first lines with Go to it and Unpin. */
export function PinsDock({ s }: { s: SessionSummary }) {
  const k = s.key;
  const plan = usePlan(k, s.live?.status);
  const pins = plan?.pins ?? NONE;
  const open = usePinStore((x) => !!x.open[k]);
  const toggle = usePinStore((x) => x.toggle);
  useEffect(() => {
    usePinStore.getState().set(k, pins);
  }, [k, pins]);
  if (!pins.length) return null;
  return (
    <div data-tip="pins" className="mx-3 mt-2 shrink-0 sm:mx-auto sm:w-[calc(100%-48px)] sm:max-w-[800px]">
      <div className="rounded-xl border border-line bg-bg-1 text-[13px]">
        <button type="button" aria-expanded={open} onClick={() => toggle(k)} className="flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left hover:bg-bg-2/50">
          <PinIcon size={14} className="shrink-0 text-fg-3" />
          <span className="shrink-0 font-medium text-fg-2">Pinned · {pins.length}</span>
          {!open && (
            <span translate="no" className="min-w-0 flex-1 truncate text-fg-3">
              · {pinPreview(pins[pins.length - 1].text, 120).replace(/\s+/g, ' ')}
            </span>
          )}
          {open && <span className="flex-1" />}
          <ChevronDown size={14} className={cx('shrink-0 text-fg-3 transition-transform', open && 'rotate-180')} />
        </button>
        {open && (
          <ul className="anim-expand max-h-[min(42vh,380px)] space-y-0.5 overflow-y-auto border-t border-line px-2 py-1.5">
            {pins.map((p) => (
              <li key={p.id} className="rounded-lg px-1 py-1.5 hover:bg-bg-2/60">
                <div translate="no" className="line-clamp-3 text-[13.5px] leading-snug break-words whitespace-pre-wrap">
                  {pinPreview(p.text, 400)}
                </div>
                <div className="mt-1 flex items-center gap-3 text-[12px]">
                  <span className="text-fg-3">{p.role === 'user' ? 'Your message' : 'The agent’s reply'}</span>
                  <span className="flex-1" />
                  <button type="button" className="font-medium text-accent hover:underline" onClick={() => goTo(k, p)}>
                    Go to it
                  </button>
                  <button type="button" className="text-fg-3 hover:text-fg hover:underline" onClick={() => void unpin(k, p.id)}>
                    Unpin
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
