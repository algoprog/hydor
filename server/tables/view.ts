// A table seen through a filter and a sort: the rows (their numbers in the file) that pass, in order. The file is
// read through in the background, one column block at a time, only the columns the filter and the sort need; a
// filter gives rows as they are found (the page asked for is served as soon as it is full), a sort once it has read the
// whole file. A file with more rows than a sort can hold in memory is sorted for its first rows in order only (the
// best K, all the file read through): the note says so.
import type { ColumnType, TableFilter, TableSort } from '../../shared/tables.ts';
import { compileFilters, isEmpty, isNumeric, isTemporal, numberOf, textOf } from './values.ts';
import type { TableSource } from './source.ts';

/** Rows a sort holds in memory to sort them all, and the rows of the best a bigger table keeps. */
export const limits = {
  sortAll: 1_000_000,
  sortTop: 10_000,
  /** The most rows a filter keeps (as numbers in the file: 4 bytes each). */
  filterMax: 5_000_000,
};
/** A view nobody has asked for in this long stops reading. */
const IDLE_MS = 30_000;

type Key = number | string | null;

export class View {
  /** The row numbers, in the order shown: grows while a filter finds rows; whole once `done`. */
  ids = new Uint32Array(1024);
  n = 0;
  /** Rows read of `of`. */
  scanned = 0;
  /** The rows of the table (an estimate while a text file is still being counted). */
  get of() {
    return this.source.count().rows;
  }
  done = false;
  error?: Error;
  note?: string;
  /** How many rows pass in all (a sort that keeps the best rows only passes more than it holds). */
  matches = 0;
  private touched = Date.now();
  private waiters: { want: number; resolve: () => void }[] = [];
  private stopped = false;

  constructor(
    private source: TableSource,
    readonly filters: TableFilter[],
    readonly sort: TableSort | undefined,
  ) {
    void this.run().then(
      () => this.finish(),
      (e) => ((this.error = e instanceof Error ? e : new Error(String(e))), this.finish()),
    );
  }

  get ready() {
    return this.done || !this.sort;
  }
  touch() {
    this.touched = Date.now();
  }
  stop() {
    this.stopped = true;
    this.finish();
  }
  private idle = () => this.stopped || Date.now() - this.touched > IDLE_MS;

  private finish() {
    this.done = true;
    this.wake();
  }
  private wake() {
    const rest: typeof this.waiters = [];
    for (const w of this.waiters) {
      if (this.done || (this.ready && this.n >= w.want)) w.resolve();
      else rest.push(w);
    }
    this.waiters = rest;
  }
  /** Waits until `want` rows are known (a sort: until it is worked out), the table is read through, or `ms` pass. */
  async ensure(want: number, ms: number): Promise<void> {
    this.touch();
    if (this.done || (this.ready && this.n >= want)) return;
    await new Promise<void>((resolve) => {
      const t = setTimeout(resolve, ms);
      this.waiters.push({ want, resolve: () => (clearTimeout(t), resolve()) });
    });
  }

  private push(id: number) {
    if (this.n === this.ids.length) {
      const bigger = new Uint32Array(Math.min(limits.filterMax, this.ids.length * 2));
      bigger.set(this.ids);
      this.ids = bigger;
    }
    this.ids[this.n++] = id;
  }

  private async run() {
    const columns = this.source.info().columns;
    const filter = compileFilters(this.filters, columns);
    const sortIdx = this.sort ? columns.findIndex((c) => c.name === this.sort!.col) : -1;
    if (this.sort && sortIdx < 0) throw new Error(`There is no column “${this.sort.col}”`);
    const cols = [...filter.cols];
    let sortSlot = -1;
    if (sortIdx >= 0) {
      sortSlot = cols.indexOf(sortIdx);
      if (sortSlot < 0) sortSlot = cols.push(sortIdx) - 1;
    }
    // A filter on no column (nothing to filter by), and no sort: all the rows (the caller does not make a view of that).
    const sortType: ColumnType = sortIdx >= 0 ? columns[sortIdx].type : 'text';
    const dir = this.sort?.dir === 'desc' ? -1 : 1;
    const keyOf = (v: unknown): Key => {
      if (isNumeric(sortType) || isTemporal(sortType)) {
        const x = numberOf(v, sortType);
        return Number.isNaN(x) ? null : x;
      }
      if (isEmpty(v)) return null;
      const s = textOf(v);
      return s.length > 64 ? s.slice(0, 64) : s;
    };
    const cmp = (a: Key, b: Key) => (a === null || b === null ? (a === null ? (b === null ? 0 : 1) : -1) : a < b ? -dir : a > b ? dir : 0);

    let topMode = !!this.sort && this.of > limits.sortAll;
    const keys: Key[] = [];
    const vals: unknown[] = new Array(filter.cols.length);
    // The best rows so far, when the table is too big to sort whole.
    let best: { id: number; k: Key }[] = [];
    let worst: Key | undefined;
    const trim = () => {
      best.sort((a, b) => cmp(a.k, b.k) || a.id - b.id);
      if (best.length > limits.sortTop) best.length = limits.sortTop;
      worst = best.length >= limits.sortTop ? best[best.length - 1].k : undefined;
    };

    if (!cols.length && !this.sort) return;
    for await (const b of this.source.blocks(cols)) {
      if (this.idle()) return void (this.error = new Error('stopped'));
      for (let i = 0; i < b.n; i++) {
        if (filter.cols.length) {
          for (let c = 0; c < filter.cols.length; c++) vals[c] = b.cols[c][i];
          if (!filter.test(vals)) continue;
        }
        const id = b.start + i;
        this.matches++;
        if (!this.sort) {
          if (this.n >= limits.filterMax) {
            this.note = `More rows than ${limits.filterMax.toLocaleString('en')} match: these are the first ${limits.filterMax.toLocaleString('en')}.`;
            this.scanned = id + 1;
            return;
          }
          this.push(id);
        } else if (topMode) {
          const k = keyOf(b.cols[sortSlot][i]);
          if (worst !== undefined && cmp(k, worst) >= 0) continue;
          best.push({ id, k });
          if (best.length >= limits.sortTop * 2) trim();
        } else {
          this.push(id);
          keys.push(keyOf(b.cols[sortSlot][i]));
          // A text file counted by estimate turned out bigger than a sort holds: keep the best rows only.
          if (this.n > limits.sortAll) {
            best = Array.from({ length: this.n }, (_, j) => ({ id: this.ids[j], k: keys[j] }));
            keys.length = 0;
            this.n = 0;
            topMode = true;
            trim();
          }
        }
      }
      this.scanned = b.start + b.n;
      this.wake();
    }
    this.scanned = this.of;
    if (!this.sort) return;
    if (topMode) {
      trim();
      this.ids = Uint32Array.from(best.map((x) => x.id));
      this.n = this.ids.length;
      if (this.matches > this.n) this.note = `Sorted: these are the first ${this.n.toLocaleString('en')} of ${this.matches.toLocaleString('en')} rows in this order.`;
      return;
    }
    const order = new Uint32Array(this.n);
    for (let i = 0; i < this.n; i++) order[i] = i;
    // Sorting holds up everything else a moment (a million rows take about a second).
    order.sort((a, b) => cmp(keys[a], keys[b]) || a - b);
    const sorted = new Uint32Array(this.n);
    for (let i = 0; i < this.n; i++) sorted[i] = this.ids[order[i]];
    this.ids = sorted;
  }
}

