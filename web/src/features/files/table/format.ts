// How the table view writes things: counts, sizes, a column's type, a filter in words, and a nested value folded to a line.
import type { ColumnType, FilterOp, TableFilter, TableFormat, TableInfo } from '@shared/tables';
import { basename } from '../../../lib/format';

export const count = (n: number) => n.toLocaleString();

export const FORMAT_NAME: Record<TableFormat, string> = { parquet: 'Parquet', arrow: 'Arrow', jsonl: 'JSON Lines', csv: 'CSV', tsv: 'TSV' };

export const TYPE_NAME: Record<ColumnType, string> = {
  text: 'text',
  integer: 'integer',
  number: 'number',
  boolean: 'true or false',
  date: 'date',
  datetime: 'date and time',
  time: 'time',
  binary: 'binary',
  nested: 'nested',
  null: 'empty',
  mixed: 'mixed',
};

export const isNumber = (t: ColumnType) => t === 'integer' || t === 'number';

export function bytes(n: number): string {
  if (n < 1024) return `${n} B`;
  const u = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < u.length - 1) (v /= 1024, i++);
  return `${v >= 100 ? Math.round(v) : v.toFixed(1)} ${u[i]}`;
}

/** A number in few characters (a histogram's edges, a mean). */
export function short(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  const a = Math.abs(n);
  if (a >= 1e15 || (a > 0 && a < 1e-4)) return n.toExponential(2);
  if (Number.isInteger(n)) return a >= 1e6 ? Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 2 }).format(n) : String(n);
  return String(Number(n.toPrecision(4)));
}

/** The edge of a histogram of dates, as a date (and the time when the whole range is within a few days). */
export function dateEdge(ms: number, span: number): string {
  const iso = new Date(ms).toISOString();
  return span < 3 * 86_400_000 ? iso.slice(0, 19).replace('T', ' ') : iso.slice(0, 10);
}

const WORDS: Record<FilterOp, string> = {
  contains: 'contains',
  notcontains: 'does not contain',
  eq: 'is',
  ne: 'is not',
  starts: 'starts with',
  gt: 'is greater than',
  gte: 'is at least',
  lt: 'is less than',
  lte: 'is at most',
  empty: 'is empty',
  notempty: 'is not empty',
  true: 'is true',
  false: 'is false',
};
const SIGNS: Partial<Record<FilterOp, string>> = { eq: '=', ne: '≠', gt: '>', gte: '≥', lt: '<', lte: '≤' };
const DATES: Partial<Record<FilterOp, string>> = { gt: 'is after', gte: 'is on or after', lt: 'is before', lte: 'is on or before' };

/** What an operator says for a column of this type. */
export function opWord(op: FilterOp, type: ColumnType): string {
  if (isNumber(type) && SIGNS[op]) return SIGNS[op]!;
  if ((type === 'date' || type === 'datetime' || type === 'time') && DATES[op]) return DATES[op]!;
  return WORDS[op];
}

export const needsValue = (op: FilterOp) => !(op === 'empty' || op === 'notempty' || op === 'true' || op === 'false');

export const filterText = (f: TableFilter, type: ColumnType) => `${f.col === '*' ? 'Any column' : f.col} ${opWord(f.op, type)}${needsValue(f.op) ? ` ${f.value ?? ''}` : ''}`;

// ---- nested values ----------------------------------------------------------------------------------------------

const brief = (x: unknown): string => {
  if (x === null || x === undefined) return 'null';
  if (Array.isArray(x)) return `[${x.length} ${x.length === 1 ? 'item' : 'items'}]`;
  if (typeof x === 'object') {
    const n = Object.keys(x).length;
    return `{${n} ${n === 1 ? 'key' : 'keys'}}`;
  }
  const s = JSON.stringify(x);
  return s.length > 24 ? `${s.slice(0, 23)}…"` : s;
};

/** A nested value folded to one line: its size, then its first parts. */
export function fold(v: unknown): { size: string; text: string } {
  if (Array.isArray(v)) return { size: `[${v.length}]`, text: v.slice(0, 4).map(brief).join(', ') + (v.length > 4 ? ', …' : '') };
  if (v && typeof v === 'object') {
    const keys = Object.keys(v);
    return { size: `{${keys.length}}`, text: keys.slice(0, 4).map((k) => `${k}: ${brief((v as Record<string, unknown>)[k])}`).join(', ') + (keys.length > 4 ? ', …' : '') };
  }
  return { size: '', text: String(v) };
}

/**
 * What the start page's message box gets from Ask about this data: the file's shape and the rows being looked at, for
 * the person to go on from (the file itself goes along, attached). Written to an agent: it is not translated.
 */
export function askPrompt(path: string, info: TableInfo, filters: TableFilter[]): string {
  const cols = info.columns;
  const shape = { prompt: `About ${basename(path)}: ${info.exact ? '' : 'about '}${count(info.rows)} rows, with the columns ${cols.slice(0, 14).map((c) => `${c.name} (${TYPE_NAME[c.type]})`).join(', ')}${cols.length > 14 ? `, and ${cols.length - 14} more` : ''}.` };
  const view = { prompt: filters.length ? ` I am looking at the rows where ${filters.map((f) => [f.col === '*' ? 'any column' : f.col, f.op, f.value].join(' ')).join(' and ')}.` : '' };
  return `${shape.prompt}${view.prompt}\n\n`;
}
