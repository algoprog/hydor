// A session's plan in the pages: loaded, then kept current by the server's `plan` events; whether it is open above the
// conversation, and the person's edits (each sent at once, the server answers with the plan as it stands).
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import type { Plan, PlanVersion } from '@shared/plan';
import { api, del, enc, post } from '../../lib/api';
import { useFeatureEvent } from '../../lib/featureEvents';
import { toastError } from '../../lib/store';

/** Which sessions' plans are open above the conversation, and which the person asked to start (a menu's Add a plan). */
export const usePlanUi = create<{ open: Record<string, boolean>; starting: Record<string, boolean>; toggle: (key: string, on?: boolean) => void; start: (key: string) => void; done: (key: string) => void }>((set) => ({
  open: {},
  starting: {},
  toggle: (key, on) => set((s) => ({ open: { ...s.open, [key]: on ?? !s.open[key] } })),
  start: (key) => set((s) => ({ open: { ...s.open, [key]: true }, starting: { ...s.starting, [key]: true } })),
  done: (key) => set((s) => ({ starting: { ...s.starting, [key]: false } })),
}));

/** The session's plan now (null: none), asked again when `version` changes (a turn ended). */
export function usePlan(key: string, version?: unknown): Plan | null {
  const [plan, setPlan] = useState<Plan | null>(null);
  useEffect(() => {
    let live = true;
    setPlan(null);
    api<{ plan: Plan | null }>(`/api/sessions/${enc(key)}/plan`)
      .then((r) => live && setPlan(r.plan))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [key, version]);
  useFeatureEvent('plan', (e) => {
    if (e.key === key) setPlan((e.data as { plan: Plan | null }).plan);
  });
  return plan;
}

const base = (key: string) => `/api/sessions/${enc(key)}/plan`;

/** One change by the person; the plan comes back (and goes to every page showing the session). */
async function change<T extends { plan: Plan | null }>(run: () => Promise<T>): Promise<Plan | null> {
  try {
    return (await run()).plan;
  } catch (e) {
    toastError(e);
    return null;
  }
}

export const planApi = {
  add: (key: string, text: string, at?: number) => change(() => post<{ plan: Plan }>(`${base(key)}/steps`, { text, ...(at != null ? { at } : {}) })),
  edit: (key: string, id: string, patch: { text?: string; state?: string; note?: string }) => change(() => post<{ plan: Plan }>(`${base(key)}/steps/${enc(id)}`, patch)),
  remove: (key: string, id: string) => change(() => del<{ plan: Plan }>(`${base(key)}/steps/${enc(id)}`)),
  move: (key: string, id: string, to: number) => change(() => post<{ plan: Plan }>(`${base(key)}/steps/${enc(id)}/move`, { to })),
  note: (key: string, text: string) => change(() => post<{ plan: Plan }>(`${base(key)}/notes`, { text })),
  restore: (key: string, version: number) => change(() => post<{ plan: Plan }>(`${base(key)}/restore`, { version })),
  clear: (key: string) => change(() => del<{ ok: true }>(base(key)).then(() => ({ plan: null }))),
  versions: (key: string) => api<{ versions: Omit<PlanVersion, 'steps' | 'notes'>[] }>(`${base(key)}/versions`).then((r) => r.versions),
  version: (key: string, v: number) => api<{ version: PlanVersion }>(`${base(key)}/versions/${v}`).then((r) => r.version),
};
