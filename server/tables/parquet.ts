// Parquet files: the footer is read first (the schema, the row groups and their sizes), then only the column chunks
// of the rows and columns asked for, from the file in place (hyparquet). A page of rows reads the row groups it
// falls in; a scan reads one column at a time, a row group at a time.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { parquetMetadataAsync, parquetReadObjects, parquetScan, parquetSchema } from 'hyparquet';
import type { AsyncBuffer, FileMetaData, SchemaTree } from 'hyparquet';
import { compressors as extra } from 'hyparquet-compressors';
import type { ColumnType, TableColumn } from '../../shared/tables.ts';
import { clean } from './values.ts';
import { asyncBufferOf, baseInfo, breathe, type Block, type TableSource } from './source.ts';

// The codecs the format names: the hyparquet-compressors package for each, with the system's gzip and brotli (native, faster).
const compressors = {
  ...extra,
  GZIP: (input: Uint8Array, outputLength: number) => new Uint8Array(zlib.gunzipSync(input, { maxOutputLength: Math.max(outputLength, 1) })),
  BROTLI: (input: Uint8Array) => new Uint8Array(zlib.brotliDecompressSync(input)),
};

/** The most rows decoded at once when a scan reads a row group: a big group is read in pieces. */
const PIECE = 200_000;

function typeOf(node: SchemaTree): { type: ColumnType; physical: string } {
  const el = node.element;
  if (node.children.length) {
    const lt = el.logical_type?.type;
    const kind = lt === 'LIST' || el.converted_type === 'LIST' ? 'list' : lt === 'MAP' || el.converted_type === 'MAP' ? 'map' : 'struct';
    return { type: 'nested', physical: kind };
  }
  const phys = el.type ?? '';
  const lt = el.logical_type;
  const ct = el.converted_type;
  if (lt?.type === 'TIMESTAMP' || ct === 'TIMESTAMP_MILLIS' || ct === 'TIMESTAMP_MICROS' || phys === 'INT96') return { type: 'datetime', physical: lt?.type === 'TIMESTAMP' ? `TIMESTAMP(${lt.unit?.toLowerCase?.() ?? ''})`.replace('()', '') : phys };
  if (lt?.type === 'DATE' || ct === 'DATE') return { type: 'date', physical: 'DATE' };
  if (lt?.type === 'TIME' || ct === 'TIME_MILLIS' || ct === 'TIME_MICROS') return { type: 'time', physical: 'TIME' };
  if (lt?.type === 'DECIMAL' || ct === 'DECIMAL') return { type: 'number', physical: `DECIMAL(${el.precision ?? ''},${el.scale ?? ''})` };
  if (lt?.type === 'JSON' || ct === 'JSON') return { type: 'nested', physical: 'JSON' };
  if (lt?.type === 'STRING' || ct === 'UTF8' || lt?.type === 'ENUM' || lt?.type === 'UUID') return { type: 'text', physical: lt?.type === 'UUID' ? 'UUID' : phys };
  if (lt?.type === 'INTEGER' || ct?.startsWith('INT_') || ct?.startsWith('UINT_')) return { type: 'integer', physical: phys };
  switch (phys) {
    case 'BOOLEAN':
      return { type: 'boolean', physical: phys };
    case 'INT32':
    case 'INT64':
      return { type: 'integer', physical: phys };
    case 'FLOAT':
    case 'DOUBLE':
      return { type: 'number', physical: phys };
    case 'BYTE_ARRAY':
      return { type: 'text', physical: phys };
    default:
      return { type: 'binary', physical: phys };
  }
}

export async function openParquet(file: string, size: number, mtime: number): Promise<TableSource> {
  const fh = await fs.promises.open(file, 'r');
  try {
    const buf: AsyncBuffer = asyncBufferOf(fh, size);
    const metadata: FileMetaData = await parquetMetadataAsync(buf);
    const tree = parquetSchema(metadata);
    const columns: TableColumn[] = tree.children.map((c) => ({ name: c.element.name, ...typeOf(c) }));
    const groups = metadata.row_groups.map((g) => Number(g.num_rows));
    const starts: number[] = [];
    let total = 0;
    for (const n of groups) {
      starts.push(total);
      total += n;
    }
    const info = baseInfo('parquet', size, mtime, columns);
    info.rows = Number(metadata.num_rows);
    info.groups = groups.length;
    const codecs = [...new Set(metadata.row_groups.flatMap((g) => g.columns.map((c) => c.meta_data?.codec).filter(Boolean)))] as string[];
    info.detail = codecs.length ? `compressed with ${codecs.map((c) => c.toLowerCase()).join(', ')}` : undefined;
    if (metadata.created_by) info.notes.push(`Written by ${metadata.created_by}.`);

    const names = (cols: number[]) => cols.map((i) => columns[i].name);

    return {
      format: 'parquet',
      info: () => info,
      count: () => ({ rows: info.rows, exact: true }),
      async read(start, end, cols) {
        if (!cols.length || end <= start) return Array.from({ length: Math.max(0, end - start) }, () => []);
        const rows = await parquetReadObjects({ file: buf, metadata, columns: names(cols), rowStart: start, rowEnd: end, compressors, useOffsetIndex: true });
        return rows.map((r) => cols.map((i) => clean(r[columns[i].name])));
      },
      async *blocks(cols, opts = {}) {
        if (!cols.length) return;
        const from = opts.from ?? 0;
        // The row groups to read: all from `from`, or, sampling, some spread over the file that add up to about `sample` rows.
        let picks = groups.map((n, g) => ({ g, n })).filter((x) => starts[x.g] + x.n > from);
        if (opts.sample && total > opts.sample) {
          const per = Math.max(1, Math.round(groups.length * (opts.sample / total)));
          const step = groups.length / per;
          const chosen = new Set<number>();
          for (let k = 0; k < per; k++) chosen.add(Math.min(groups.length - 1, Math.floor(k * step)));
          picks = picks.filter((x) => chosen.has(x.g));
        }
        const scan = await parquetScan({ file: buf, metadata, columns: names(cols), compressors });
        for (const { g, n } of picks) {
          for (let s = Math.max(0, from - starts[g]); s < n; s += PIECE) {
            const e = Math.min(n, s + PIECE);
            const rowStart = starts[g] + s;
            const cs = await Promise.all(cols.map((i) => scan.readColumn({ column: columns[i].name, rowStart, rowEnd: rowStart + (e - s) })));
            yield { start: rowStart, n: e - s, cols: cs.map((c) => Array.from(c as ArrayLike<unknown>, (v) => clean(v))) } satisfies Block;
            await breathe();
          }
        }
      },
      async close() {
        await fh.close().catch(() => {});
      },
    };
  } catch (e) {
    await fh.close().catch(() => {});
    throw e;
  }
}
