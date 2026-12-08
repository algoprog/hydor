// Text data files: JSON Lines (one JSON value a line) and CSV/TSV. Neither can be jumped into, so a file is read once in
// the background to note where every thousandth record starts (about 1 GB a few seconds, memory a few numbers); until
// then the first rows come straight from the start of the file, and the row count is an estimate. A page of rows is
// read from the nearest noted start; scans read the file in order, in pieces of a few megabytes.
import fs from 'node:fs';
import type { ColumnType, TableColumn, TableFormat } from '../../shared/tables.ts';
import { clean } from './values.ts';
import { baseInfo, breathe, type Block, type TableSource } from './source.ts';

const STEP = 1024; // a start is noted for every STEP-th record
const PIECE = 4 << 20; // bytes read at a time
const NL = 10;
const CR = 13;
const QUOTE = 34;

// ---- the two kinds of record ------------------------------------------------------------------

interface Parsed<T> {
  recs: T[];
  /** Bytes used by the records returned (the rest starts the next one). */
  used: number;
}
interface Kind<T> {
  /** Parses the complete records at the start of the bytes (all of them when `eof`), at most `want`. */
  parse(buf: Buffer, eof: boolean, want: number): Parsed<T>;
  /** Notes where records start through a piece of the file: calls `at(offset)` for each one that has something in it. */
  scanner(): (buf: Buffer, base: number, eof: boolean, at: (offset: number) => void) => void;
}

/** Lines of text: a record is the text of a line (the \r of a CRLF dropped); an empty line is no record. */
const linesKind: Kind<string> = {
  parse(buf, eof, want) {
    const recs: string[] = [];
    let p = 0;
    while (recs.length < want && p < buf.length) {
      let e = buf.indexOf(NL, p);
      if (e < 0) {
        if (!eof) break;
        e = buf.length;
      }
      let end = e;
      if (end > p && buf[end - 1] === CR) end--;
      if (end > p) recs.push(buf.toString('utf8', p, end));
      p = Math.min(buf.length, e + 1);
    }
    return { recs, used: p };
  },
  scanner() {
    let start = -1; // where the line being read began (absolute)
    let has = false; // it has something in it besides a \r
    return (buf, base, eof, at) => {
      if (start < 0) start = base;
      const n = buf.length;
      let p = 0;
      while (p < n) {
        const e = buf.indexOf(NL, p);
        const end = e < 0 ? n : e;
        const len = end - p;
        if (len > 1 || (len === 1 && buf[p] !== CR)) has = true;
        if (e < 0) break;
        if (has) at(start);
        start = base + e + 1;
        has = false;
        p = e + 1;
      }
      if (eof && has) at(start);
    };
  },
};

/** A parser of delimited text (RFC 4180 as spreadsheets write it: a quote starts a quoted field only where a field starts). */
function csvKind(delim: number): Kind<string[]> {
  return {
    parse(buf, eof, want) {
      const recs: string[][] = [];
      let used = 0;
      const n = buf.length;
      let p = 0;
      while (recs.length < want && p < n) {
        const fields: string[] = [];
        let q = p;
        let complete = false;
        let nonEmpty = false;
        for (;;) {
          // One field from q.
          if (q < n && buf[q] === QUOTE) {
            let out = '';
            let from = q + 1;
            let i = from;
            let closed = false;
            while (i < n) {
              if (buf[i] === QUOTE) {
                if (i + 1 < n && buf[i + 1] === QUOTE) {
                  out += buf.toString('utf8', from, i + 1);
                  i += 2;
                  from = i;
                  continue;
                }
                if (i + 1 >= n && !eof) break; // cannot tell yet whether it closes
                out += buf.toString('utf8', from, i);
                i++;
                closed = true;
                break;
              }
              i++;
            }
            if (!closed) {
              if (!eof) break;
              out += buf.toString('utf8', from, n);
              i = n;
            }
            // After the closing quote: anything up to the delimiter or the end of the line is kept as it is.
            let j = i;
            while (j < n && buf[j] !== delim && buf[j] !== NL) j++;
            if (j > i) out += buf.toString('utf8', i, j).replace(/\r$/, '');
            fields.push(out);
            nonEmpty = true;
            q = j;
          } else {
            let j = q;
            while (j < n && buf[j] !== delim && buf[j] !== NL) j++;
            let e = j;
            if (e > q && buf[e - 1] === CR && (j >= n || buf[j] === NL)) e--;
            if (e > q) nonEmpty = true;
            fields.push(buf.toString('utf8', q, e));
            q = j;
          }
          if (q >= n) {
            complete = eof;
            break;
          }
          if (buf[q] === delim) {
            nonEmpty = true;
            q++;
            if (q >= n && eof) {
              fields.push('');
              complete = true;
              break;
            }
            continue;
          }
          // a newline: the record ends
          q++;
          complete = true;
          break;
        }
        if (!complete) break;
        p = q;
        used = p;
        if (nonEmpty) recs.push(fields);
      }
      return { recs, used };
    },
    scanner() {
      // 1 = at the start of a field, 0 = in a plain field, 2 = in a quoted field, 3 = a quote seen in a quoted field
      let st = 1;
      let start = -1;
      let has = false;
      return (buf, base, eof, at) => {
        if (start < 0) start = base;
        const n = buf.length;
        for (let i = 0; i < n; i++) {
          const b = buf[i];
          if (st === 2) {
            if (b === QUOTE) st = 3;
            has = true;
            continue;
          }
          if (st === 3 && b === QUOTE) {
            st = 2;
            continue;
          }
          if (b === NL) {
            if (has) at(start);
            start = base + i + 1;
            has = false;
            st = 1;
            continue;
          }
          if (b !== CR) has = true;
          st = b === delim ? 1 : st === 1 && b === QUOTE ? 2 : 0;
        }
        if (eof && has) at(start);
      };
    },
  };
}

// ---- a file of records ------------------------------------------------------------------------

class Records<T> {
  /** Byte offset of record 0, k·STEP, … (record 0 is after any byte order mark). */
  offsets: number[] = [];
  /** The records in the file, counted so far; whole once `done`. */
  count = 0;
  done = false;
  failed: unknown;
  private waiting: { upto: number; resolve: () => void }[] = [];
  private stopped = false;

  constructor(
    private fh: fs.promises.FileHandle,
    readonly size: number,
    readonly kind: Kind<T>,
    readonly bom: number,
  ) {}

  /** Starts noting where records start (in the background): never twice. */
  private started?: Promise<void>;
  index(): Promise<void> {
    this.started ??= this.build().catch((e) => {
      this.failed = e;
      this.finish();
    });
    return this.started;
  }

  private async build() {
    const scan = this.kind.scanner();
    const buf = Buffer.allocUnsafe(PIECE);
    let pos = this.bom;
    const at = (offset: number) => {
      if (this.count % STEP === 0) this.offsets.push(offset);
      this.count++;
    };
    while (pos < this.size && !this.stopped) {
      const { bytesRead } = await this.fh.read(buf, 0, PIECE, pos);
      if (!bytesRead) break;
      pos += bytesRead;
      scan(buf.subarray(0, bytesRead), pos - bytesRead, pos >= this.size, at);
      this.wake();
      await breathe();
    }
    this.finish();
  }

  private finish() {
    this.done = true;
    this.wake();
  }
  private wake() {
    const open: typeof this.waiting = [];
    for (const w of this.waiting) {
      if (this.done || this.offsets.length > w.upto) w.resolve();
      else open.push(w);
    }
    this.waiting = open;
  }
  /** Waits until the start of block `k` (records k·STEP…) is noted, or the file is counted. */
  reach(k: number): Promise<void> {
    void this.index();
    if (this.done || this.offsets.length > k) return Promise.resolve();
    return new Promise((resolve) => this.waiting.push({ upto: k, resolve }));
  }
  stop() {
    this.stopped = true;
    this.finish();
  }

  /** Reads `want` records from byte `offset` (a record's start), skipping the first `skip`; its end bytes at most `limit`. */
  async readFrom(offset: number, skip: number, want: number): Promise<T[]> {
    const out: T[] = [];
    let piece = Math.min(1 << 20, Math.max(64 << 10, (skip + want) * 256));
    let pos = offset;
    let toSkip = skip;
    while (out.length < want && pos < this.size) {
      const buf = Buffer.allocUnsafe(Math.min(piece, this.size - pos));
      let got = 0;
      while (got < buf.length) {
        const { bytesRead } = await this.fh.read(buf, got, buf.length - got, pos + got);
        if (!bytesRead) break;
        got += bytesRead;
      }
      const eof = pos + got >= this.size;
      const { recs, used } = this.kind.parse(buf.subarray(0, got), eof, toSkip + want - out.length);
      if (!recs.length && !used && !eof) {
        piece *= 2; // a record bigger than the piece
        continue;
      }
      let r = recs;
      if (toSkip) {
        const k = Math.min(toSkip, r.length);
        toSkip -= k;
        r = r.slice(k);
      }
      out.push(...r);
      if (!used) break;
      pos += used;
    }
    return out.slice(0, want);
  }

  /** The records from record `from` (the first one is at `offset`), a piece of the file at a time. */
  async *pieces(offset: number, skip: number): AsyncGenerator<T[]> {
    const buf = Buffer.allocUnsafe(PIECE);
    let pos = offset;
    let carry = Buffer.alloc(0);
    let toSkip = skip;
    while (pos < this.size || carry.length) {
      const { bytesRead } = pos < this.size ? await this.fh.read(buf, 0, Math.min(PIECE, this.size - pos), pos) : { bytesRead: 0 };
      pos += bytesRead;
      const eof = pos >= this.size;
      const data = carry.length ? Buffer.concat([carry, buf.subarray(0, bytesRead)]) : buf.subarray(0, bytesRead);
      const { recs, used } = this.kind.parse(data, eof, Infinity);
      carry = Buffer.from(data.subarray(used));
      if (toSkip) {
        const k = Math.min(toSkip, recs.length);
        toSkip -= k;
        recs.splice(0, k);
      }
      if (recs.length) yield recs;
      if (eof) break;
      await breathe();
    }
  }
}

// ---- types -----------------------------------------------------------------------------------------------

const INT = /^-?(0|[1-9]\d{0,15})$/;
const NUM = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$|^-?\.\d+$/;
const BOOL = /^(true|false)$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DATETIME = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;

function textType(values: string[]): ColumnType {
  const v = values.filter((s) => s !== '');
  if (!v.length) return 'text';
  if (v.every((s) => INT.test(s))) return 'integer';
  if (v.every((s) => NUM.test(s))) return 'number';
  if (v.every((s) => BOOL.test(s))) return 'boolean';
  if (v.every((s) => DATE.test(s))) return 'date';
  if (v.every((s) => DATETIME.test(s))) return 'datetime';
  return 'text';
}

/** A cell of a delimited file as its column's type has it (text that does not fit the type stays text). */
function convert(s: string | undefined, type: ColumnType): unknown {
  if (s === undefined || s === '') return null;
  switch (type) {
    case 'integer':
    case 'number': {
      if (!NUM.test(s)) return clean(s);
      const n = Number(s);
      return Number.isSafeInteger(n) || type === 'number' ? n : s;
    }
    case 'boolean':
      return BOOL.test(s) ? s.toLowerCase() === 'true' : clean(s);
    default:
      return clean(s);
  }
}

/** The type of a value of JSON Lines, and how the types of a column merge. */
function jsonType(v: unknown): ColumnType {
  if (v === null || v === undefined) return 'null';
  switch (typeof v) {
    case 'number':
      return Number.isInteger(v) ? 'integer' : 'number';
    case 'boolean':
      return 'boolean';
    case 'string':
      return DATE.test(v) ? 'date' : DATETIME.test(v) ? 'datetime' : 'text';
    default:
      return 'nested';
  }
}
function merge(a: ColumnType, b: ColumnType): ColumnType {
  if (a === b || b === 'null') return a;
  if (a === 'null') return b;
  if ((a === 'integer' && b === 'number') || (a === 'number' && b === 'integer')) return 'number';
  if ((a === 'date' && b === 'datetime') || (a === 'datetime' && b === 'date')) return 'datetime';
  if ((a === 'text' && (b === 'date' || b === 'datetime')) || (b === 'text' && (a === 'date' || a === 'datetime'))) return 'text';
  return 'mixed';
}

const VALUE = 'value';

// ---- JSON Lines ------------------------------------------------------------------------------------------

/** One line as an object of its columns: a line that is not an object, or not JSON at all, goes in the column "value". */
function rowOfLine(line: string): Record<string, unknown> {
  try {
    const v = JSON.parse(line) as unknown;
    if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
    return { [VALUE]: v };
  } catch {
    return { [VALUE]: line };
  }
}

export async function openJsonl(file: string, size: number, mtime: number): Promise<TableSource> {
  const fh = await fs.promises.open(file, 'r');
  try {
    const head = Buffer.alloc(3);
    await fh.read(head, 0, 3, 0);
    const bom = head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf ? 3 : 0;
    const recs = new Records<string>(fh, size, linesKind, bom);
    // The columns come from a sample of lines: the start, and a few places through the file (a key that first
    // shows up later is not a column; the note says so).
    const sample = await recs.readFrom(bom, 0, 300);
    let spread = 0;
    if (size > 4 << 20) {
      for (const f of [0.25, 0.5, 0.75, 0.97]) {
        const at = Math.floor(size * f);
        const buf = Buffer.alloc(Math.min(256 << 10, size - at));
        const { bytesRead } = await fh.read(buf, 0, buf.length, at);
        const lines = buf.toString('utf8', 0, bytesRead).split('\n').slice(1, -1); // the first and the last may be cut
        for (const l of lines.slice(0, 60)) if (l.trim()) (sample.push(l), spread++);
      }
    }
    const order: string[] = [];
    const types = new Map<string, ColumnType>();
    for (const line of sample) {
      const o = rowOfLine(line);
      for (const k of Object.keys(o)) {
        if (!types.has(k)) order.push(k);
        types.set(k, merge(types.get(k) ?? 'null', jsonType(o[k])));
      }
    }
    const columns: TableColumn[] = order.map((name) => ({ name, type: types.get(name) === 'null' ? 'null' : (types.get(name) ?? 'text') }));
    const info = baseInfo('jsonl', size, mtime, columns);
    const avg = sample.length ? Math.max(8, sample.slice(0, 300).reduce((s, l) => s + Buffer.byteLength(l) + 1, 0) / Math.min(300, sample.length)) : 1;
    const estimate = () => Math.max(recs.count, Math.round((size - bom) / avg));
    if (size > 0) info.notes.push(spread ? 'The columns come from lines taken from the start and from places through the file.' : 'The columns come from the first lines.');
    if (columns.some((c) => c.name === VALUE)) info.notes.push('A line that is not a JSON object shows in the column “value”.');
    void recs.index();

    const toRows = (lines: string[], cols: number[]) =>
      lines.map((l) => {
        const o = rowOfLine(l);
        return cols.map((i) => clean(o[columns[i].name]));
      });

    const self: TableSource = {
      format: 'jsonl',
      info() {
        info.rows = recs.done ? recs.count : estimate();
        info.exact = recs.done;
        return info;
      },
      count: () => ({ rows: recs.done ? recs.count : estimate(), exact: recs.done }),
      async read(start, end, cols) {
        if (end <= start) return [];
        let offset = bom;
        let skip = start;
        if (start >= STEP) {
          const k = Math.floor(start / STEP);
          await recs.reach(k);
          if (recs.offsets.length > k) {
            offset = recs.offsets[k];
            skip = start - k * STEP;
          } else return [];
        }
        return toRows(await recs.readFrom(offset, skip, end - start), cols);
      },
      async *blocks(cols, opts = {}) {
        const from = opts.from ?? 0;
        let offset = bom;
        let skip = from;
        if (from >= STEP) {
          const k = Math.floor(from / STEP);
          await recs.reach(k);
          if (recs.offsets.length <= k) return;
          offset = recs.offsets[k];
          skip = from - k * STEP;
        }
        let row = from;
        for await (const lines of recs.pieces(offset, skip)) {
          const rows = toRows(lines, cols);
          yield { start: row, n: rows.length, cols: cols.map((_, j) => rows.map((r) => r[j])) } satisfies Block;
          row += rows.length;
        }
      },
      async close() {
        recs.stop();
        await fh.close().catch(() => {});
      },
    };
    return self;
  } catch (e) {
    await fh.close().catch(() => {});
    throw e;
  }
}

// ---- CSV and TSV ------------------------------------------------------------------------------------------------

/** The separator of a CSV file: a comma, unless the first line has none and has semicolons, tabs or bars. */
function sniff(first: string): string {
  let best = ',';
  let n = 0;
  for (const d of [',', ';', '\t', '|']) {
    let c = 0;
    let q = false;
    for (const ch of first) {
      if (ch === '"') q = !q;
      else if (ch === d && !q) c++;
    }
    if (c > n) ((best = d), (n = c));
  }
  return best;
}

export async function openDelimited(file: string, size: number, mtime: number, format: 'csv' | 'tsv'): Promise<TableSource> {
  const fh = await fs.promises.open(file, 'r');
  try {
    const head = Buffer.alloc(Math.min(4096, size));
    await fh.read(head, 0, head.length, 0);
    const bom = head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf ? 3 : 0;
    const firstLine = head.toString('utf8', bom).split('\n', 1)[0];
    const sep = format === 'tsv' ? '\t' : sniff(firstLine);
    const kind = csvKind(sep.charCodeAt(0));
    const recs = new Records<string[]>(fh, size, kind, bom);
    const top = await recs.readFrom(bom, 0, 501);
    const header = top[0] ?? [];
    const body = top.slice(1);
    // Names: the first record; an empty or repeated name is numbered.
    const seen = new Set<string>();
    const names = header.map((h, i) => {
      let n = h.trim() || `column ${i + 1}`;
      while (seen.has(n)) n = `${n} (${i + 1})`;
      seen.add(n);
      return n;
    });
    const columns: TableColumn[] = names.map((name, i) => ({ name, type: textType(body.map((r) => r[i] ?? '')) }));
    const info = baseInfo(format, size, mtime, columns);
    const label = sep === '\t' ? 'tab' : sep === ',' ? 'comma' : sep === ';' ? 'semicolon' : 'bar';
    info.detail = `separated by ${label === 'tab' ? 'tabs' : `${label}s`}`;
    if (size > 0) info.notes.push('The first line is taken as the column names, and the types from the first 500 rows.');
    const avg = body.length ? Math.max(4, body.reduce((s, r) => s + r.join(sep).length + 1, 0) / body.length) : 1;
    // Records counted include the header.
    const rowsNow = () => Math.max(0, recs.count - 1);
    const estimate = () => Math.max(rowsNow(), Math.round((size - bom) / avg) - 1);
    void recs.index();

    const toRows = (rs: string[][], cols: number[]) => rs.map((r) => cols.map((i) => convert(r[i], columns[i].type)));

    return {
      format,
      info() {
        info.rows = recs.done ? rowsNow() : estimate();
        info.exact = recs.done;
        return info;
      },
      count: () => ({ rows: recs.done ? rowsNow() : estimate(), exact: recs.done }),
      async read(start, end, cols) {
        if (end <= start) return [];
        // Data row r is record r + 1.
        const rec = start + 1;
        let offset = bom;
        let skip = rec;
        if (rec >= STEP) {
          const k = Math.floor(rec / STEP);
          await recs.reach(k);
          if (recs.offsets.length <= k) return [];
          offset = recs.offsets[k];
          skip = rec - k * STEP;
        }
        return toRows(await recs.readFrom(offset, skip, end - start), cols);
      },
      async *blocks(cols, opts = {}) {
        const from = opts.from ?? 0;
        const rec = from + 1;
        let offset = bom;
        let skip = rec;
        if (rec >= STEP) {
          const k = Math.floor(rec / STEP);
          await recs.reach(k);
          if (recs.offsets.length <= k) return;
          offset = recs.offsets[k];
          skip = rec - k * STEP;
        }
        let row = from;
        for await (const rs of recs.pieces(offset, skip)) {
          const rows = toRows(rs, cols);
          yield { start: row, n: rows.length, cols: cols.map((_, j) => rows.map((r) => r[j])) } satisfies Block;
          row += rows.length;
        }
      },
      async close() {
        recs.stop();
        await fh.close().catch(() => {});
      },
    };
  } catch (e) {
    await fh.close().catch(() => {});
    throw e;
  }
}

export type TextFormat = Extract<TableFormat, 'jsonl' | 'csv' | 'tsv'>;
