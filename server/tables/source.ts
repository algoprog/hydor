// What the table routes read a data file through: its shape, a range of rows, and its rows in blocks, in order.
import fs from 'node:fs';
import type { ColumnType, TableColumn, TableFormat, TableInfo } from '../../shared/tables.ts';

/** Rows of some columns, column by column: `cols[j][i]` is the value of the j-th column asked for, in row `start + i`. */
export interface Block {
  start: number;
  n: number;
  cols: unknown[][];
}

export interface TableSource {
  readonly format: TableFormat;
  /** The shape now: a file counted in the background gives its row count so far (`exact` false) until it is done. */
  info(): TableInfo;
  /** Rows `start` to `end` (not included) of the columns given (indexes), as one array per row. */
  read(start: number, end: number, cols: number[]): Promise<unknown[][]>;
  /**
   * The rows in order from row `from`, in blocks of a few thousand to a few hundred thousand, of the columns given. With
   * `sample`, a file with parts (row groups, record batches) reads parts spread over it, about that many rows in all.
   */
  blocks(cols: number[], opts?: { from?: number; sample?: number }): AsyncGenerator<Block>;
  /** The rows of the file as counted (it may still be counting) and whether that is the whole. */
  count(): { rows: number; exact: boolean };
  close(): Promise<void>;
}

/** A range of a file read lazily, as the Parquet reader asks for them. */
export function asyncBufferOf(fh: fs.promises.FileHandle, byteLength: number) {
  return {
    byteLength,
    async slice(start: number, end?: number): Promise<ArrayBuffer> {
      const to = Math.min(end ?? byteLength, byteLength);
      const buf = Buffer.allocUnsafe(Math.max(0, to - start));
      let got = 0;
      while (got < buf.length) {
        const { bytesRead } = await fh.read(buf, got, buf.length - got, start + got);
        if (!bytesRead) break;
        got += bytesRead;
      }
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + got) as ArrayBuffer;
    },
  };
}

/** Lets the event loop breathe between blocks of work, so a long scan never holds up the rest of the app. */
export const breathe = () => new Promise<void>((r) => setImmediate(r));

export const typeLabel: Record<ColumnType, string> = {
  text: 'text',
  integer: 'integer',
  number: 'number',
  boolean: 'boolean',
  date: 'date',
  datetime: 'date and time',
  time: 'time',
  binary: 'binary',
  nested: 'nested',
  null: 'empty',
  mixed: 'mixed',
};

export const baseInfo = (format: TableFormat, size: number, mtime: number, columns: TableColumn[]): TableInfo => ({ format, size, mtime, columns, rows: 0, exact: true, notes: [] });

/** The rows of a read as one array per row, from the blocks' columns. */
export function rowsOfBlock(b: Block, from = 0, to = b.n): unknown[][] {
  const out: unknown[][] = [];
  for (let i = from; i < to; i++) out.push(b.cols.map((c) => c[i]));
  return out;
}
