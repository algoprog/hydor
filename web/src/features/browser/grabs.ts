// Download everything: the list of a page's files being picked from (the sheet beside the page), and the download jobs
// (their rows in Downloads). The server keeps the jobs and decides what goes when; the desktop app transfers. The routes
// are under /api/browser/browsing/grabs, yours alone, and refused for a private tab.
import { create } from 'zustand';
import { GRAB_PROBE_MOST, NO_FILTERS, type GrabFile, type GrabFilters, type GrabJob, type GrabProbe, type GrabScan } from '@shared/grabs';
import { api, ApiError, del, enc, patch, post } from '../../lib/api';
import { onFeatureEvent } from '../../lib/featureEvents';
import { toastError } from '../../lib/store';

const BASE = '/api/browser/browsing/grabs';

/** The list of one tab's files: asked for, filtered and ticked. */
export interface GrabList {
  /** Tells one asking from the next. */
  n: number;
  tab: string;
  state: 'scanning' | 'ready' | 'failed';
  error?: string;
  scan?: string;
  page?: GrabScan['page'];
  files: GrabFile[];
  more: boolean;
  filters: GrabFilters;
  /** What you ticked or unticked yourself, by the file's number. */
  yours: Map<number, boolean>;
  /** The files not asked about yet, or being asked. */
  asking: number;
}

interface State {
  list: GrabList | null;
  jobs: GrabJob[];
  loaded: boolean;
}

export const useGrabs = create<State>(() => ({ list: null, jobs: [], loaded: false }));

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

let asked = 0;
const current = (n: number) => {
  const l = useGrabs.getState().list;
  return l?.n === n ? l : null;
};
const change = (n: number, patch: Partial<GrabList>) => {
  const l = current(n);
  if (l) useGrabs.setState({ list: { ...l, ...patch } });
};

/** Lists the files of a tab's page (again: what it holds now), then asks their sizes, a few at a time. */
export async function listFilesOf(tab: string) {
  const n = ++asked;
  const old = useGrabs.getState().list;
  useGrabs.setState({ list: { n, tab, state: 'scanning', files: [], more: false, filters: old?.tab === tab ? old.filters : NO_FILTERS, yours: new Map(), asking: 0 } });
  let r: GrabScan;
  try {
    r = await post<GrabScan>(`${BASE}/scan`, { tab });
  } catch (e) {
    return change(n, { state: 'failed', error: message(e) });
  }
  if (!current(n)) return;
  // A picture whose size in pixels the page knows still has its size in bytes to ask.
  const wanted = r.files.filter((f) => f.size === undefined).map((f) => f.id);
  change(n, { state: 'ready', scan: r.scan, page: r.page, files: r.files, more: r.more, filters: r.filters, asking: wanted.length });
  for (let i = 0; i < wanted.length; i += GRAB_PROBE_MOST) {
    // The sheet closed, or the page was listed again: nothing more is asked.
    if (!current(n)) return;
    const ids = wanted.slice(i, i + GRAB_PROBE_MOST);
    let results: GrabProbe[] = [];
    try {
      results = (await post<{ results: GrabProbe[] }>(`${BASE}/probe`, { tab, scan: r.scan, ids })).results;
    } catch (e) {
      // The list is gone (the tab closed, an hour passed): no more questions.
      if (e instanceof ApiError && (e.status === 404 || e.status === 409)) return change(n, { asking: 0 });
    }
    const l = current(n);
    if (!l) return;
    const by = new Map(results.map((x) => [x.id, x]));
    change(n, { files: l.files.map((f) => (by.has(f.id) ? { ...f, ...defined(by.get(f.id)!) } : f)), asking: Math.max(0, wanted.length - i - ids.length) });
  }
}

const defined = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;

export const closeList = () => useGrabs.setState({ list: null });

export const tickFiles = (ids: number[], on: boolean) => {
  const l = useGrabs.getState().list;
  if (!l) return;
  const yours = new Map(l.yours);
  for (const id of ids) yours.set(id, on);
  useGrabs.setState({ list: { ...l, yours } });
};

let keeping: ReturnType<typeof setTimeout> | null = null;
/** The filters as you set them, remembered for the page's site once you stop changing them. */
export function setFilters(filters: GrabFilters) {
  const l = useGrabs.getState().list;
  if (!l?.page) return;
  useGrabs.setState({ list: { ...l, filters } });
  if (keeping) clearTimeout(keeping);
  const { tab, page } = l;
  keeping = setTimeout(() => {
    keeping = null;
    void api(`${BASE}/filters?site=${enc(page.host)}&tab=${enc(tab)}`, { method: 'PUT', body: { filters } }).catch(() => {});
  }, 400);
}

export const previewUrl = (list: Pick<GrabList, 'tab' | 'scan'>, id: number) => `${BASE}/preview?tab=${enc(list.tab)}&scan=${enc(list.scan ?? '')}&id=${id}`;

// ---- jobs ------------------------------------------------------------------------------------------------------------

export async function loadJobs() {
  try {
    const r = await api<{ jobs: GrabJob[] }>(BASE);
    useGrabs.setState({ jobs: r.jobs, loaded: true });
  } catch {
    // Outside the desktop app there are none to show.
  }
}

const takeJob = (job: GrabJob) => useGrabs.setState((s) => ({ jobs: s.jobs.some((j) => j.id === job.id) ? s.jobs.map((j) => (j.id === job.id ? job : j)) : [job, ...s.jobs] }));

/** Over 5 GB the server asks first: `yes` asks you, and says so again when you do. */
async function askedBig<T>(send: (big: boolean) => Promise<T>, yes: (total: number) => Promise<boolean>): Promise<T | null> {
  try {
    return await send(false);
  } catch (e) {
    const total = e instanceof ApiError && e.status === 409 ? Number(e.data?.big) : 0;
    if (!total) throw e;
    return (await yes(total)) ? send(true) : null;
  }
}

export async function startJob(body: { tab: string; scan: string; ids: number[]; space: string | null; dir?: string }, yes: (total: number) => Promise<boolean>): Promise<GrabJob | null> {
  try {
    const r = await askedBig((big) => post<{ job: GrabJob }>(BASE, { ...body, ...(big ? { big } : {}) }), yes);
    if (!r) return null;
    takeJob(r.job);
    return r.job;
  } catch (e) {
    toastError(e);
    return null;
  }
}

export async function changeJob(id: number, action: 'pause' | 'resume' | 'stop', yes: (total: number) => Promise<boolean>) {
  try {
    const r = await askedBig((big) => patch<{ job: GrabJob }>(`${BASE}/${id}`, { action, ...(big ? { big } : {}) }), yes);
    if (r) takeJob(r.job);
  } catch (e) {
    toastError(e);
    void loadJobs();
  }
}

export async function removeJob(id: number) {
  try {
    await del(`${BASE}/${id}`);
    useGrabs.setState((s) => ({ jobs: s.jobs.filter((j) => j.id !== id) }));
  } catch (e) {
    toastError(e);
  }
}

onFeatureEvent('grabs', () => {
  if (useGrabs.getState().loaded) void loadJobs();
});
