// Arrow IPC files: Feather (version 2, the "ARROW1" file) and Arrow streams (what Hugging Face datasets keep as
// .arrow). The messages are walked once, reading only their small headers, to note where each record batch is; a page
// of rows then reads just the batch it falls in (the schema and dictionaries before it come with it). Compressed
// buffers (LZ4, Zstandard) are unpacked on the way in.
import fs from 'node:fs';
import { decompress as zstd } from 'fzstd';
import * as arrow from 'apache-arrow';
import { CompressionType } from 'apache-arrow/fb/compression-type';
import { Message } from 'apache-arrow/ipc/metadata/message';
import { compressionRegistry } from 'apache-arrow/ipc/compression/registry';
import type { ColumnType, TableColumn } from '../../shared/tables.ts';
import { clean } from './values.ts';
import { lz4Frame } from './lz4.ts';
import { baseInfo, breathe, type Block, type TableSource } from './source.ts';

let codecs = false;
function registerCodecs() {
  if (codecs) return;
  codecs = true;
  compressionRegistry.set(CompressionType.LZ4_FRAME, { decode: lz4Frame });
  compressionRegistry.set(CompressionType.ZSTD, { decode: (d: Uint8Array) => new Uint8Array(zstd(d)) });
}

/** The most bytes of one record batch read at once: a file kept as one huge batch cannot be read in pieces. */
const MAX_BATCH = 768 << 20;
const EOS = Buffer.from([0xff, 0xff, 0xff, 0xff, 0, 0, 0, 0]);

interface Part {
  pos: number;
  len: number;
}
interface BatchAt extends Part {
  rows: number;
  /** How many of the dictionaries (in the file's order) come before it. */
  dicts: number;
  start: number;
}

function typeOf(t: arrow.DataType): ColumnType {
  if (arrow.DataType.isDictionary(t)) return typeOf(t.valueType);
  if (arrow.DataType.isInt(t)) return 'integer';
  if (arrow.DataType.isFloat(t) || arrow.DataType.isDecimal(t)) return 'number';
  if (arrow.DataType.isBool(t)) return 'boolean';
  if (arrow.DataType.isUtf8(t) || arrow.DataType.isLargeUtf8(t)) return 'text';
  if (arrow.DataType.isTimestamp(t)) return 'datetime';
  if (arrow.DataType.isDate(t)) return 'date';
  if (arrow.DataType.isTime(t)) return 'time';
  if (arrow.DataType.isNull(t)) return 'null';
  if (arrow.DataType.isBinary(t) || arrow.DataType.isLargeBinary(t) || arrow.DataType.isFixedSizeBinary(t)) return 'binary';
  if (arrow.DataType.isList(t) || arrow.DataType.isFixedSizeList(t) || arrow.DataType.isStruct(t) || arrow.DataType.isMap(t) || arrow.DataType.isUnion(t)) return 'nested';
  return 'text';
}

/** A value of a column as plain data: dates as ISO text, a decimal as its digits, lists, structs and maps as JSON. */
function valueOf(v: unknown, t: arrow.DataType): unknown {
  if (v === null || v === undefined) return null;
  if (arrow.DataType.isTimestamp(t) || arrow.DataType.isDate(t)) return clean(new Date(Number(v)));
  if (arrow.DataType.isDecimal(t)) return String(v);
  // A 32-bit float shows as the short number it was written as, not as the long one it widens to.
  if (arrow.DataType.isFloat(t) && t.precision === arrow.Precision.SINGLE && typeof v === 'number') return Number(v.toPrecision(7));
  if (arrow.DataType.isNull(t)) return null;
  if (typeof v === 'object' && !(v instanceof Uint8Array)) {
    const j = (v as { toJSON?: () => unknown }).toJSON;
    if (typeof j === 'function') return clean(j.call(v));
  }
  return clean(v);
}

export async function openArrow(file: string, size: number, mtime: number): Promise<TableSource> {
  registerCodecs();
  const fh = await fs.promises.open(file, 'r');
  const read = async (pos: number, len: number): Promise<Buffer> => {
    const b = Buffer.allocUnsafe(len);
    let got = 0;
    while (got < len) {
      const { bytesRead } = await fh.read(b, got, len - got, pos + got);
      if (!bytesRead) break;
      got += bytesRead;
    }
    return got < len ? b.subarray(0, got) : b;
  };
  try {
    // Walk the messages: a file starts "ARROW1" and two bytes of padding, a stream with its first message.
    const magic = await read(0, 8);
    let pos = magic.toString('latin1', 0, 6) === 'ARROW1' ? 8 : 0;
    let schema: Part | null = null;
    const dicts: Part[] = [];
    const batches: BatchAt[] = [];
    let rows = 0;
    while (pos + 8 <= size) {
      const head = await read(pos, 8);
      const cont = head.readUInt32LE(0);
      const hdr = cont === 0xffffffff ? 8 : 4;
      const metaLen = hdr === 8 ? head.readInt32LE(4) : head.readInt32LE(0);
      if (metaLen <= 0) break;
      const meta = await read(pos + hdr, metaLen);
      const msg = Message.decode(new Uint8Array(meta.buffer, meta.byteOffset, meta.length));
      const body = msg.bodyLength;
      const part = { pos, len: hdr + metaLen + body };
      if (msg.isSchema()) schema = part;
      else if (msg.isDictionaryBatch()) dicts.push(part);
      else if (msg.isRecordBatch()) {
        const n = (msg.header() as { length: number }).length;
        batches.push({ ...part, rows: n, dicts: dicts.length, start: rows });
        rows += n;
      }
      pos += part.len;
    }
    if (!schema) throw new Error('This is not an Arrow file with a table in it (no schema was found).');
    if (batches.some((b) => b.len > MAX_BATCH)) throw new Error('This Arrow file keeps its rows in one record batch too large to read in pieces.');

    const prefixOf = async (nDicts: number) => Buffer.concat([await read(schema!.pos, schema!.len), ...(await Promise.all(dicts.slice(0, nDicts).map((d) => read(d.pos, d.len))))]);
    const schemaReader = arrow.RecordBatchReader.from(Buffer.concat([await prefixOf(0), EOS]));
    schemaReader.open();
    const fields = schemaReader.schema.fields;
    const columns: TableColumn[] = fields.map((f) => ({ name: f.name, type: typeOf(f.type), physical: String(f.type) }));
    const info = baseInfo('arrow', size, mtime, columns);
    info.rows = rows;
    info.groups = batches.length;
    info.detail = pos > 0 && magic.toString('latin1', 0, 6) === 'ARROW1' ? 'a Feather file' : 'an Arrow stream';

    // The last batches decoded (a page of rows, the next page).
    const kept = new Map<number, arrow.RecordBatch>();
    let prefix: { n: number; bytes: Buffer } | null = null;
    const batchOf = async (k: number): Promise<arrow.RecordBatch> => {
      const hit = kept.get(k);
      if (hit) return hit;
      const b = batches[k];
      if (!prefix || prefix.n !== b.dicts) prefix = { n: b.dicts, bytes: await prefixOf(b.dicts) };
      const r = arrow.RecordBatchReader.from(Buffer.concat([prefix.bytes, await read(b.pos, b.len), EOS]));
      r.open();
      const batch = r.next().value as arrow.RecordBatch;
      kept.set(k, batch);
      if (kept.size > 3) kept.delete(kept.keys().next().value as number);
      return batch;
    };
    const cellsOf = (batch: arrow.RecordBatch, cols: number[], from: number, to: number) => {
      const vecs = cols.map((i) => batch.getChildAt(i)!);
      const out: unknown[][] = [];
      for (let r = from; r < to; r++) out.push(vecs.map((v, j) => valueOf(v.get(r), fields[cols[j]].type)));
      return out;
    };
    const first = (row: number) => {
      let lo = 0;
      let hi = batches.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (batches[mid].start <= row) lo = mid;
        else hi = mid - 1;
      }
      return lo;
    };

    return {
      format: 'arrow',
      info: () => info,
      count: () => ({ rows, exact: true }),
      async read(start, end, cols) {
        const out: unknown[][] = [];
        if (!batches.length) return out;
        for (let k = first(start); k < batches.length && batches[k].start < end; k++) {
          const b = batches[k];
          out.push(...cellsOf(await batchOf(k), cols, Math.max(0, start - b.start), Math.min(b.rows, end - b.start)));
        }
        return out;
      },
      async *blocks(cols, opts = {}) {
        if (!cols.length || !batches.length) return;
        let picks = batches.map((b, k) => ({ b, k })).filter((x) => x.b.start + x.b.rows > (opts.from ?? 0));
        if (opts.sample && rows > opts.sample) {
          const per = Math.max(1, Math.round(batches.length * (opts.sample / rows)));
          const step = batches.length / per;
          const chosen = new Set<number>();
          for (let k = 0; k < per; k++) chosen.add(Math.min(batches.length - 1, Math.floor(k * step)));
          picks = picks.filter((x) => chosen.has(x.k));
        }
        for (const { b, k } of picks) {
          const batch = await batchOf(k);
          const from = Math.max(0, (opts.from ?? 0) - b.start);
          const vecs = cols.map((i) => batch.getChildAt(i)!);
          yield { start: b.start + from, n: b.rows - from, cols: vecs.map((v, j) => Array.from({ length: b.rows - from }, (_, r) => valueOf(v.get(from + r), fields[cols[j]].type))) } satisfies Block;
          kept.delete(k);
          await breathe();
        }
      },
      async close() {
        kept.clear();
        await fh.close().catch(() => {});
      },
    };
  } catch (e) {
    await fh.close().catch(() => {});
    throw e;
  }
}
