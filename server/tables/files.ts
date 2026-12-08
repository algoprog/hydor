// The data files open for the table routes: one source each (its footer, line index or message index kept, the file
// held open), the views made of it (a filter and a sort each) and the columns read for their stats. A file closes after
// a while unused, and when it changes on disk it is opened again.
import fs from 'node:fs';
import { tableFormatOf, type ColumnStats, type TableFilter, type TableInfo, type TableSort } from '../../shared/tables.ts';
import { HttpError } from '../auth.ts';
import { openArrow } from './arrow.ts';
import { openParquet } from './parquet.ts';
import { columnStats } from './stats.ts';
import type { TableSource } from './source.ts';
import { openDelimited, openJsonl } from './text.ts';
import { View } from './view.ts';

const MAX_FILES = 6;
const MAX_VIEWS = 6;
const KEEP_MS = 120_000;

export class TableFile {
  private views = new Map<string, View>();
  private stats = new Map<string, Promise<ColumnStats>>();
  private queue: Promise<unknown> = Promise.resolve();
  used = Date.now();

  constructor(
    readonly path: string,
    readonly size: number,
    readonly mtime: number,
    readonly source: TableSource,
  ) {}

  info(): TableInfo {
    return this.source.info();
  }

  /** The view of the file through these filters and this sort (made once, kept for the next page). */
  view(filters: TableFilter[], sort: TableSort | undefined): View {
    const key = JSON.stringify([filters, sort ?? null]);
    let v = this.views.get(key);
    if (v && v.done && v.error && v.error.message === 'stopped') v = undefined;
    if (!v) {
      v = new View(this.source, filters, sort);
      this.views.set(key, v);
      for (const [k, old] of this.views) {
        if (this.views.size <= MAX_VIEWS) break;
        if (k !== key) (old.stop(), this.views.delete(k));
      }
    } else {
      // Most recently used last.
      this.views.delete(key);
      this.views.set(key, v);
    }
    v.touch();
    return v;
  }

  /** Stats of one column, read one column at a time (a second asked for waits for the one being read). */
  columnStats(col: string): Promise<ColumnStats> {
    const i = this.source.info().columns.findIndex((c) => c.name === col);
    if (i < 0) throw new HttpError(404, `There is no column “${col}”`);
    let p = this.stats.get(col);
    if (!p) {
      p = this.queue.then(() => columnStats(this.source, i));
      this.queue = p.catch(() => {});
      this.stats.set(col, p);
      p.catch(() => this.stats.delete(col));
    }
    return p;
  }

  async close() {
    for (const v of this.views.values()) v.stop();
    this.views.clear();
    await this.source.close();
  }
}

const open = new Map<string, Promise<TableFile>>();
let sweeper: NodeJS.Timeout | undefined;

async function openSource(file: string, size: number, mtime: number): Promise<TableSource> {
  const format = tableFormatOf(file);
  if (!format) throw new HttpError(415, 'This kind of file does not open as a table');
  try {
    switch (format) {
      case 'parquet':
        return await openParquet(file, size, mtime);
      case 'arrow':
        return await openArrow(file, size, mtime);
      case 'jsonl':
        return await openJsonl(file, size, mtime);
      default:
        return await openDelimited(file, size, mtime, format);
    }
  } catch (e) {
    if (e instanceof HttpError) throw e;
    const what = { parquet: 'Parquet', arrow: 'Arrow', jsonl: 'JSON Lines', csv: 'CSV', tsv: 'TSV' }[format];
    throw new HttpError(422, `This ${what} file could not be read: ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** The table of a file (a resolved path): opened once, opened again when the file changed. */
export async function tableFile(file: string): Promise<TableFile> {
  const st = await fs.promises.stat(file).catch(() => null);
  if (!st || !st.isFile()) throw new HttpError(404, 'Not found');
  const mtime = Math.floor(st.mtimeMs);
  const have = open.get(file);
  if (have) {
    const t = await have.catch(() => null);
    if (t && t.size === st.size && t.mtime === mtime) {
      t.used = Date.now();
      return t;
    }
    open.delete(file);
    if (t) void t.close();
  }
  const made = openSource(file, st.size, mtime).then((s) => new TableFile(file, st.size, mtime, s));
  open.set(file, made);
  made.catch(() => open.delete(file));
  const t = await made;
  evict();
  sweeper ??= setInterval(() => evict(true), 30_000).unref();
  return t;
}

async function evict(idle = false) {
  const files = await Promise.all([...open.entries()].map(async ([k, p]) => [k, await p.catch(() => null)] as const));
  const alive = files.filter((f): f is readonly [string, TableFile] => !!f[1]).sort((a, b) => a[1].used - b[1].used);
  const now = Date.now();
  let n = alive.length;
  for (const [k, t] of alive) {
    if ((idle && now - t.used > KEEP_MS) || n > MAX_FILES) {
      open.delete(k);
      n--;
      void t.close();
    }
  }
}

/** Closes every open file (the tests, the end of the server). */
export async function closeTables() {
  if (sweeper) clearInterval(sweeper);
  sweeper = undefined;
  const all = [...open.values()];
  open.clear();
  await Promise.all(all.map((p) => p.then((t) => t.close(), () => {})));
}
