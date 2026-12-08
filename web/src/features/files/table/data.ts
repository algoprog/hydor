// What the table view reads from the server (GET /api/table/…): the table's shape, the page of rows shown (asked for
// again while the server is still reading the file for a sort or a filter), and a column's stats. A file changed on disk
// (an agent writing it) is read again.
import { useEffect, useRef, useState } from 'react';
import type { ColumnStats, TableFilter, TableInfo, TableRows, TableSort } from '@shared/tables';
import { api } from '../../../lib/api';

export interface Query {
  sort: TableSort | null;
  filters: TableFilter[];
  /** The columns shown (indexes). */
  cols: number[];
  page: number;
  size: number;
}

const enc = encodeURIComponent;

/** A change to the file, from its modification time: bumps when it differs from the one the table was read at. */
function useFileVersion(path: string): number {
  const [version, setVersion] = useState(0);
  const seen = useRef<number | null>(null);
  useEffect(() => {
    seen.current = null;
    let alive = true;
    const tick = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        const st = await api<{ exists: boolean; mtime: number }>(`/api/fs/stat?path=${enc(path)}`);
        if (!alive || !st.exists) return;
        if (seen.current === null) seen.current = st.mtime;
        else if (st.mtime !== seen.current) {
          seen.current = st.mtime;
          setVersion((v) => v + 1);
        }
      } catch {}
    };
    void tick();
    const t = setInterval(tick, 3000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [path]);
  return version;
}

export function useTableInfo(path: string) {
  const version = useFileVersion(path);
  const [info, setInfo] = useState<TableInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const i = await api<TableInfo>(`/api/table/info?path=${enc(path)}`);
        if (!alive) return;
        setInfo(i);
        setError(null);
        // A text file is still being counted: ask again for the count.
        if (!i.exact) timer = setTimeout(load, 1200);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      }
    };
    void load();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [path, version]);
  return { info, error, version };
}

export function useTableRows(path: string, info: TableInfo | null, q: Query, version: number) {
  const [rows, setRows] = useState<TableRows | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const key = JSON.stringify([path, q, version, info?.columns.length]);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!info) return;
    const ctl = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const params = new URLSearchParams({ path, offset: String(q.page * q.size), limit: String(q.size), cols: q.cols.join(',') });
    if (q.sort) params.set('sort', JSON.stringify(q.sort));
    if (q.filters.length) params.set('filter', JSON.stringify(q.filters));
    const load = async () => {
      try {
        const r = await api<TableRows>(`/api/table/rows?${params}`, { signal: ctl.signal });
        if (ctl.signal.aborted) return;
        setRows(r);
        setError(null);
        setLoading(!!r.building);
        // The server is still reading the file for this sort or filter (or a text file is still being counted): ask again.
        if (r.building) timer = setTimeout(load, 500);
        else if (!r.exact) timer = setTimeout(load, q.sort || q.filters.length ? 1000 : 1500);
      } catch (e) {
        if (ctl.signal.aborted) return;
        setError(e instanceof Error ? e.message : String(e));
        setLoading(false);
      }
    };
    setLoading(true);
    void load();
    return () => {
      ctl.abort();
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, retry, !!info]);
  return { rows, error, loading, retry: () => setRetry((n) => n + 1) };
}

// ---- stats ----------------------------------------------------------------------------------------------------

const cache = new Map<string, ColumnStats | Promise<ColumnStats>>();
let running = 0;
const waiting: (() => void)[] = [];

function slot(): Promise<void> {
  if (running < 2) {
    running++;
    return Promise.resolve();
  }
  return new Promise((r) => waiting.push(() => (running++, r())));
}
function release() {
  running--;
  waiting.shift()?.();
}

/** A column's stats, read when asked for (two at a time), kept while the file stays as it is. */
export function useColumnStats(path: string, name: string, version: number, enabled: boolean) {
  const key = `${path}\0${version}\0${name}`;
  const [state, setState] = useState<{ stats?: ColumnStats; error?: string }>(() => {
    const c = cache.get(key);
    return c && !(c instanceof Promise) ? { stats: c } : {};
  });
  useEffect(() => {
    if (!enabled) return;
    const c = cache.get(key);
    if (c && !(c instanceof Promise)) return setState({ stats: c });
    let alive = true;
    const p =
      (c as Promise<ColumnStats> | undefined) ??
      (async () => {
        await slot();
        try {
          return await api<ColumnStats>(`/api/table/stats?path=${enc(path)}&col=${enc(name)}`);
        } finally {
          release();
        }
      })();
    cache.set(key, p);
    p.then(
      (s) => {
        cache.set(key, s);
        if (cache.size > 2000) cache.delete(cache.keys().next().value as string);
        if (alive) setState({ stats: s });
      },
      (e) => {
        cache.delete(key);
        if (alive) setState({ error: e instanceof Error ? e.message : String(e) });
      },
    );
    return () => {
      alive = false;
    };
  }, [key, enabled, path, name]);
  return state;
}
