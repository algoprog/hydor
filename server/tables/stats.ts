// What a column holds, read through once: how many are empty, how many different, the smallest and the largest, a
// histogram of the numbers and dates, or the commonest values of words. A table with more rows than STATS_ROWS is
// sampled (a Parquet file or an Arrow file from row groups and batches spread over it, a text file from its start).
import type { ColumnStats } from '../../shared/tables.ts';
import { isEmpty, isNumeric, isTemporal, numberOf, textOf } from './values.ts';
import type { TableSource } from './source.ts';

export const STATS_ROWS = 3_000_000;
const DISTINCT_MAX = 100_000;
const SAMPLE_NUMBERS = 1_000_000;
const BINS = 24;

export async function columnStats(source: TableSource, col: number): Promise<ColumnStats> {
  const c = source.info().columns[col];
  const of = source.count().rows;
  const numeric = isNumeric(c.type) || isTemporal(c.type);
  const counts = new Map<string, number>();
  let overflow = false;
  let empty = 0;
  let rows = 0;
  let min = Infinity;
  let max = -Infinity;
  let minV: unknown;
  let maxV: unknown;
  let sum = 0;
  let numbers = 0;
  let maxLength = 0;
  const sample = new Float64Array(numeric ? SAMPLE_NUMBERS : 0);
  let seen = 0;
  for await (const b of source.blocks([col], { sample: STATS_ROWS })) {
    const vs = b.cols[0];
    rows += b.n;
    for (let i = 0; i < b.n; i++) {
      const v = vs[i];
      if (isEmpty(v)) {
        empty++;
        continue;
      }
      if (numeric) {
        const x = numberOf(v, c.type);
        if (!Number.isNaN(x)) {
          if (x < min) ((min = x), (minV = v));
          if (x > max) ((max = x), (maxV = v));
          sum += x;
          numbers++;
          // A reservoir of the numbers (all of them, up to its size) for the histogram.
          if (seen < SAMPLE_NUMBERS) sample[seen] = x;
          else {
            const j = Math.floor(Math.random() * (seen + 1));
            if (j < SAMPLE_NUMBERS) sample[j] = x;
          }
          seen++;
        }
      }
      if (c.type === 'text' || c.type === 'mixed') {
        const len = (v as string).length;
        if (len > maxLength) maxLength = len;
      }
      const key = c.type === 'nested' || c.type === 'binary' ? textOf(v).slice(0, 120) : typeof v === 'string' ? (v.length > 120 ? v.slice(0, 120) : v) : textOf(v);
      const n = counts.get(key);
      if (n !== undefined) counts.set(key, n + 1);
      else if (counts.size < DISTINCT_MAX) counts.set(key, 1);
      else overflow = true;
    }
    // A text file has no parts to sample from: its first rows.
    if (rows >= STATS_ROWS * 1.5) break;
  }
  const out: ColumnStats = { col: c.name, type: c.type, rows, of, sampled: rows < of, empty, distinct: counts.size, distinctExact: !overflow };
  if (numeric && numbers) {
    out.min = minV;
    out.max = maxV;
    if (isNumeric(c.type)) out.mean = sum / numbers;
    const n = Math.min(seen, SAMPLE_NUMBERS);
    const counts2 = new Array<number>(BINS).fill(0);
    const span = max - min;
    for (let i = 0; i < n; i++) counts2[span === 0 ? 0 : Math.min(BINS - 1, Math.floor(((sample[i] - min) / span) * BINS))]++;
    out.histogram = { from: min, to: max, counts: counts2, dates: isTemporal(c.type) || undefined };
  } else if (!numeric && counts.size) {
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 8);
    // Of a column with a different value in nearly every row, the commonest ones say nothing.
    if (!overflow && (top[0][1] > 1 || counts.size <= 8)) out.top = top.map(([value, count]) => ({ value, count }));
    if (maxLength) out.maxLength = maxLength;
    if (!overflow && c.type !== 'nested' && c.type !== 'binary') {
      const lo = [...counts.keys()].reduce((a, b) => (a < b ? a : b));
      const hi = [...counts.keys()].reduce((a, b) => (a > b ? a : b));
      out.min = lo;
      out.max = hi;
    }
  }
  return out;
}
