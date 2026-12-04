// The watches of your own browsing in the app (Tell me when…): the list, the part being picked on a page, and the
// server's news of them (a check ran, one fired). The routes are under /api/browser/browsing/, yours alone.
import { create } from 'zustand';
import type { PickedProduct } from '@shared/prices';
import type { Watch, WatchCheck, WatchLocator, WatchMode, WatchTrial, WatchUntil } from '@shared/watch';
import type { NotifyEvent } from '@shared/types';
import { api, del, enc, patch, post } from '../../lib/api';
import { onFeatureEvent } from '../../lib/featureEvents';
import { handleNotify } from '../../lib/notify';
import { toastError } from '../../lib/store';

/** A part about to be watched: where you right-clicked in a tab. `n` tells one asking from the next. */
export interface WatchDraft {
  n: number;
  target: string;
  how: 'point' | 'selection' | 'page';
  x?: number;
  y?: number;
}

/** The part as a pick gave it. */
export interface Picked {
  url: string;
  title: string;
  locator: WatchLocator;
  text: string;
  wider: boolean;
  narrower: boolean;
  /** On a product page: its price and stock can be watched. */
  product?: PickedProduct;
}

interface State {
  list: Watch[];
  /** Watches at work (watching, or waiting for the app). */
  active: number;
  /** Whether the desktop app is there to check pages with your sign-ins. */
  app: boolean;
  loaded: boolean;
  failed: string | null;
  draft: WatchDraft | null;
  /** The watch being changed. */
  editing: string | null;
  /** The row a note led to. */
  marked: string | null;
}

export const useWatches = create<State>(() => ({ list: [], active: 0, app: false, loaded: false, failed: null, draft: null, editing: null, marked: null }));

export async function loadWatches() {
  try {
    const r = await api<{ watches: Watch[]; active: number; app: boolean }>('/api/browser/browsing/watches');
    useWatches.setState({ list: r.watches, active: r.active, app: r.app, loaded: true, failed: null });
  } catch (e) {
    useWatches.setState({ failed: e instanceof Error ? e.message : String(e) });
  }
}

let drafts = 0;
/** From a page's right-click menu: a new watch of what was clicked. */
export function startWatch(c: { target: string; how: WatchDraft['how']; x?: number; y?: number }) {
  useWatches.setState({ draft: { n: ++drafts, target: c.target, how: c.how, x: c.x, y: c.y }, editing: null, marked: null });
}

export const endForm = () => useWatches.setState({ draft: null, editing: null });

export const pickPart = (body: { target: string; how: 'point' | 'selection' | 'page' | 'wider' | 'narrower' | 'again'; x?: number; y?: number; locator?: WatchLocator }) =>
  post<{ pick: Picked }>('/api/browser/browsing/watches/pick', body).then((r) => r.pick);

/** The ring round the picked part taken off the page. */
export const clearPick = (target: string) => void post('/api/browser/browsing/watches/pick', { target, how: 'clear' }).catch(() => {});

export const tryWatch = (body: { url: string; title: string; locator: WatchLocator; seen: string; condition: string }) => post<WatchTrial>('/api/browser/browsing/watches/try', body);

export interface WatchBody {
  url: string;
  title: string;
  locator: WatchLocator;
  condition: string;
  every: number;
  until: WatchUntil;
  mode: WatchMode;
  value: string;
}

export async function createWatch(body: WatchBody): Promise<Watch> {
  const r = await post<{ watch: Watch }>('/api/browser/browsing/watches', body);
  await loadWatches();
  return r.watch;
}

export interface WatchDetail {
  watch: Watch;
  checks: WatchCheck[];
}

export const watchDetail = (id: string) => api<WatchDetail>(`/api/browser/browsing/watches/${enc(id)}`);

export async function changeWatch(id: string, body: Partial<WatchBody> & { paused?: boolean }) {
  const r = await patch<WatchDetail>(`/api/browser/browsing/watches/${enc(id)}`, body);
  await loadWatches();
  return r;
}

const quietly = async (fn: () => Promise<unknown>) => {
  try {
    await fn();
  } catch (e) {
    toastError(e);
  }
  await loadWatches();
};

export const checkWatch = (id: string) => quietly(() => post(`/api/browser/browsing/watches/${enc(id)}/check`));
export const pauseWatch = (id: string, paused: boolean) => quietly(() => patch(`/api/browser/browsing/watches/${enc(id)}`, { paused }));
export const deleteWatch = (id: string) => quietly(() => del(`/api/browser/browsing/watches/${enc(id)}`));
export const seeWatch = (id: string) => quietly(() => post(`/api/browser/browsing/watches/${enc(id)}/seen`));

onFeatureEvent('watch', (e) => {
  const d = (e.data ?? {}) as { changed?: string; fired?: NotifyEvent };
  if (d.fired) handleNotify(d.fired);
  if (useWatches.getState().loaded) void loadWatches();
});
