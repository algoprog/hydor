// Values of data files made safe to send as JSON, and the comparisons filters and sorts make on them.
import type { ColumnType, FilterOp, TableColumn, TableFilter } from '../../shared/tables.ts';

/** The most characters of a text kept in a cell (the rest is cut, with an ellipsis). */
export const MAX_TEXT = 1000;
const MAX_ITEMS = 100;
const MAX_DEPTH = 6;

const hex = (b: Uint8Array) => {
  const n = Math.min(b.length, 24);
  let s = '0x';
  for (let i = 0; i < n; i++) s += b[i].toString(16).padStart(2, '0');
  return b.length > n ? `${s}… (${b.length} bytes)` : s;
};

/** A value of a file as JSON can carry it: dates as ISO text, big integers as numbers (text beyond 2^53), bytes as hex, long text and large lists cut. */
export function clean(v: unknown, depth = 0): unknown {
  if (v === null || v === undefined) return null;
  switch (typeof v) {
    case 'string':
      return v.length > MAX_TEXT ? `${v.slice(0, MAX_TEXT)}…` : v;
    case 'number':
      return Number.isFinite(v) ? v : String(v);
    case 'boolean':
      return v;
    case 'bigint':
      return v >= BigInt(Number.MIN_SAFE_INTEGER) && v <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(v) : v.toString();
    case 'object':
      break;
    default:
      return String(v);
  }
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString();
  if (v instanceof Uint8Array) return hex(v);
  if (depth >= MAX_DEPTH) return '…';
  if (Array.isArray(v) || ArrayBuffer.isView(v)) {
    const a = Array.from(v as ArrayLike<unknown>);
    const out = a.slice(0, MAX_ITEMS).map((x) => clean(x, depth + 1));
    if (a.length > MAX_ITEMS) out.push(`… ${a.length - MAX_ITEMS} more`);
    return out;
  }
  if (v instanceof Map) return clean(Object.fromEntries(v), depth);
  const o: Record<string, unknown> = {};
  let n = 0;
  for (const k of Object.keys(v as object)) {
    if (n++ >= MAX_ITEMS) {
      o['…'] = `${Object.keys(v as object).length - MAX_ITEMS} more`;
      break;
    }
    o[k] = clean((v as Record<string, unknown>)[k], depth + 1);
  }
  return o;
}

export const isNumeric = (t: ColumnType) => t === 'integer' || t === 'number';
export const isTemporal = (t: ColumnType) => t === 'date' || t === 'datetime' || t === 'time';

/** A value as text for matching and counting (nested ones as their JSON). */
export function textOf(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

export const isEmpty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);

/** A cell as a number for ordering and binning: numbers as they are, dates as milliseconds, else NaN. */
export function numberOf(v: unknown, type: ColumnType): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'string') {
    if (isTemporal(type)) {
      if (type === 'time') {
        const m = /^(\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?/.exec(v);
        return m ? ((+m[1] * 60 + +m[2]) * 60 + +(m[3] ?? 0)) * 1000 + (m[4] ? Math.round(+`0.${m[4]}` * 1000) : 0) : NaN;
      }
      return Date.parse(v);
    }
    return v.trim() === '' ? NaN : Number(v);
  }
  if (typeof v === 'boolean') return v ? 1 : 0;
  return NaN;
}

/** Orders two values of a column, empty ones last whichever way it goes (the caller flips only the rest). */
export function compareValues(a: unknown, b: unknown, type: ColumnType): number {
  if (isNumeric(type) || isTemporal(type)) {
    const x = numberOf(a, type);
    const y = numberOf(b, type);
    const nx = Number.isNaN(x);
    const ny = Number.isNaN(y);
    if (nx || ny) return nx && ny ? 0 : nx ? 1 : -1;
    return x < y ? -1 : x > y ? 1 : 0;
  }
  const ea = isEmpty(a);
  const eb = isEmpty(b);
  if (ea || eb) return ea && eb ? 0 : ea ? 1 : -1;
  const x = typeof a === 'string' ? a : textOf(a);
  const y = typeof b === 'string' ? b : textOf(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

/** What a filter needs to be tried on a row: the columns it reads (indexes) and the test over their values (in that order). */
export interface CompiledFilter {
  cols: number[];
  test: (values: unknown[]) => boolean;
}

function one(f: TableFilter, type: ColumnType): (v: unknown) => boolean {
  const op: FilterOp = f.op;
  const want = f.value ?? '';
  const low = want.toLowerCase();
  if (op === 'empty') return isEmpty;
  if (op === 'notempty') return (v) => !isEmpty(v);
  if (op === 'true') return (v) => v === true;
  if (op === 'false') return (v) => v === false;
  if (isNumeric(type) && (op === 'eq' || op === 'ne' || op === 'gt' || op === 'gte' || op === 'lt' || op === 'lte')) {
    const n = Number(want.replace(/,/g, ''));
    if (want.trim() === '' || Number.isNaN(n)) return () => false;
    return (v) => {
      const x = numberOf(v, type);
      if (Number.isNaN(x)) return op === 'ne';
      return op === 'eq' ? x === n : op === 'ne' ? x !== n : op === 'gt' ? x > n : op === 'gte' ? x >= n : op === 'lt' ? x < n : x <= n;
    };
  }
  if (isTemporal(type) && (op === 'gt' || op === 'gte' || op === 'lt' || op === 'lte' || op === 'eq')) {
    // 2024-03 matches the month, 2024-03-05 the day: compared as text of the same length, which orders ISO dates.
    return (v) => {
      if (typeof v !== 'string') return false;
      const s = v.slice(0, want.length);
      return op === 'eq' ? s === want : op === 'gt' ? s > want : op === 'gte' ? s >= want : op === 'lt' ? s < want : s <= want;
    };
  }
  switch (op) {
    case 'contains':
      return (v) => textOf(v).toLowerCase().includes(low);
    case 'notcontains':
      return (v) => !textOf(v).toLowerCase().includes(low);
    case 'starts':
      return (v) => textOf(v).toLowerCase().startsWith(low);
    case 'eq':
      return (v) => textOf(v) === want;
    case 'ne':
      return (v) => textOf(v) !== want;
    case 'gt':
      return (v) => !isEmpty(v) && textOf(v) > want;
    case 'gte':
      return (v) => !isEmpty(v) && textOf(v) >= want;
    case 'lt':
      return (v) => !isEmpty(v) && textOf(v) < want;
    case 'lte':
      return (v) => !isEmpty(v) && textOf(v) <= want;
    default:
      return () => true;
  }
}

/** The filters as a test over the values of the columns they read. A filter on a column that is not there is an error. */
export function compileFilters(filters: TableFilter[], columns: TableColumn[]): CompiledFilter {
  const cols: number[] = [];
  const index = (i: number) => {
    let k = cols.indexOf(i);
    if (k < 0) k = cols.push(i) - 1;
    return k;
  };
  const tests: { slots: number[]; any: boolean; fn: (v: unknown) => boolean }[] = [];
  for (const f of filters) {
    if (f.col === '*') {
      // Any column, as text: the columns of words and numbers (not the nested ones: too costly for a search).
      const idx = columns.map((c, i) => (c.type === 'nested' || c.type === 'binary' ? -1 : i)).filter((i) => i >= 0);
      tests.push({ slots: idx.map(index), any: true, fn: one({ ...f, op: 'contains' }, 'text') });
      continue;
    }
    const i = columns.findIndex((c) => c.name === f.col);
    if (i < 0) throw new Error(`There is no column “${f.col}”`);
    tests.push({ slots: [index(i)], any: false, fn: one(f, columns[i].type) });
  }
  return {
    cols,
    test: (values) => {
      for (const t of tests) {
        if (t.any) {
          let hit = false;
          for (const s of t.slots) if (t.fn(values[s])) (hit = true);
          if (!hit) return false;
        } else if (!t.fn(values[t.slots[0]])) return false;
      }
      return true;
    },
  };
}
