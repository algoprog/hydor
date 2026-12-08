// Data files shown as tables (Parquet, Arrow/Feather, JSONL/NDJSON, CSV, TSV): what the server's routes
// (server/tables/) answer and what the file viewer (web/src/features/files/table/) shows. A file is read a page of
// rows at a time, and only the columns asked for, so a large one opens at once.

/** The kinds of data file that open as a table. */
export type TableFormat = 'parquet' | 'arrow' | 'jsonl' | 'csv' | 'tsv';

/** What a column holds, for sorting, filtering and how its cells show. */
export type ColumnType = 'text' | 'integer' | 'number' | 'boolean' | 'date' | 'datetime' | 'time' | 'binary' | 'nested' | 'null' | 'mixed';

export interface TableColumn {
  name: string;
  type: ColumnType;
  /** The type as the file says it (INT64, list<string>, Timestamp<MILLISECOND>…), when it says more than `type`. */
  physical?: string;
}

/** The Hydor name of the format a path opens in, or null: by its extension (.jsonl, .ndjson, .parquet, .arrow, .feather, .csv, .tsv). */
export function tableFormatOf(path: string): TableFormat | null {
  const ext = path.split(/[\\/]/).pop()?.split('.').pop()?.toLowerCase() ?? '';
  switch (ext) {
    case 'parquet':
    case 'parq':
      return 'parquet';
    case 'arrow':
    case 'arrows':
    case 'feather':
    case 'ipc':
      return 'arrow';
    case 'jsonl':
    case 'ndjson':
      return 'jsonl';
    case 'csv':
      return 'csv';
    case 'tsv':
      return 'tsv';
    default:
      return null;
  }
}

/** GET /api/table/info: the table's shape, without any of its rows. */
export interface TableInfo {
  format: TableFormat;
  size: number;
  mtime: number;
  columns: TableColumn[];
  /** The row count; an estimate while `exact` is false (the file is still being counted: ask again). */
  rows: number;
  exact: boolean;
  /** The file's own parts (Parquet row groups, Arrow record batches), when it has them. */
  groups?: number;
  /** How it is stored (Parquet's compression, the separator of a CSV…), in words. */
  detail?: string;
  /** Things to say of the reading (columns taken from a sample of lines, a first line taken as the names…). */
  notes: string[];
}

export type FilterOp = 'contains' | 'notcontains' | 'eq' | 'ne' | 'starts' | 'gt' | 'gte' | 'lt' | 'lte' | 'empty' | 'notempty' | 'true' | 'false';

/** A filter on one column (`col` "*": any column, for the text search). A row has to pass all of them. */
export interface TableFilter {
  col: string;
  op: FilterOp;
  value?: string;
}

export interface TableSort {
  col: string;
  dir: 'asc' | 'desc';
}

/** The operators that make sense for a column type, the first one is the usual. */
export function filterOpsOf(type: ColumnType): FilterOp[] {
  switch (type) {
    case 'integer':
    case 'number':
      return ['eq', 'gt', 'gte', 'lt', 'lte', 'ne', 'empty', 'notempty'];
    case 'date':
    case 'datetime':
    case 'time':
      return ['gte', 'lt', 'eq', 'starts', 'gt', 'lte', 'empty', 'notempty'];
    case 'boolean':
      return ['true', 'false', 'empty', 'notempty'];
    case 'nested':
    case 'binary':
      return ['contains', 'notcontains', 'empty', 'notempty'];
    default:
      return ['contains', 'eq', 'starts', 'notcontains', 'ne', 'gt', 'lt', 'empty', 'notempty'];
  }
}

/** GET /api/table/rows: a page of rows, as the file's own values (nested ones as JSON, dates as ISO text). */
export interface TableRows {
  /** The first row of the page in the table shown (after sorting and filtering). */
  offset: number;
  /** The columns the cells are of (indexes into `columns`), in the order the cells are in. */
  cols: number[];
  rows: unknown[][];
  /** The rows in the table shown: of the file when nothing filters it, else those found so far. */
  total: number;
  /** `total` is the whole count (the file was read through); else more may come, ask again. */
  exact: boolean;
  /** How far the reading for the filter or the sort has got, of the file's rows (0 to 1; 1 once finished). */
  progress: number;
  /** The sort is still being worked out (no rows yet): ask again shortly. */
  building?: boolean;
  /** Said of this view: a sort that covers the first rows only, a filter that stopped at its limit. */
  note?: string;
}

/** GET /api/table/stats: one column read through (or sampled, as `rows` of `of` says). */
export interface ColumnStats {
  col: string;
  type: ColumnType;
  /** The rows read: all of them, unless it says `sampled`. */
  rows: number;
  of: number;
  sampled: boolean;
  empty: number;
  /** The distinct values; at least this many when `distinctExact` is false (more than were counted). */
  distinct: number;
  distinctExact: boolean;
  min?: unknown;
  max?: unknown;
  mean?: number;
  /** A number, date or time column: bins from the smallest to the largest value. */
  histogram?: { from: number; to: number; counts: number[]; dates?: boolean };
  /** A column of words, flags or small sets: its most frequent values. */
  top?: { value: string; count: number }[];
  /** The longest text, for a column of words. */
  maxLength?: number;
}
