// The routes behind the file viewer's table: the shape of a data file, a page of its rows (sorted and filtered), and
// what one column holds. A file is read lazily (server/tables/*), never whole.
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ColumnStats, FilterOp, TableFilter, TableInfo, TableRows, TableSort } from '../../shared/tables.ts';
import { HttpError } from '../auth.ts';
import { resolvePath } from '../files.ts';
import { tableFile, type TableFile } from './files.ts';

const OPS = new Set<FilterOp>(['contains', 'notcontains', 'eq', 'ne', 'starts', 'gt', 'gte', 'lt', 'lte', 'empty', 'notempty', 'true', 'false']);
const MAX_PAGE = 500;
/** How long a request waits for the rows of a filter or a sort before it answers with what there is (the viewer asks again). */
const WAIT_MS = 1500;

function json<T>(raw: unknown, what: string): T | undefined {
  if (typeof raw !== 'string' || !raw) return undefined;
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new HttpError(400, `${what} is not valid JSON`);
  }
}

export function parseFilters(raw: unknown): TableFilter[] {
  const list = json<unknown>(raw, 'The filter') ?? [];
  if (!Array.isArray(list) || list.length > 20) throw new HttpError(400, 'The filter is a list of at most 20 conditions');
  return list.map((f) => {
    const o = (f ?? {}) as Record<string, unknown>;
    if (typeof o.col !== 'string' || !OPS.has(o.op as FilterOp)) throw new HttpError(400, 'Each filter has a column and an operator');
    return { col: o.col, op: o.op as FilterOp, value: typeof o.value === 'string' ? o.value : o.value === undefined ? undefined : String(o.value) };
  });
}

export function parseSort(raw: unknown): TableSort | undefined {
  const o = json<Record<string, unknown>>(raw, 'The sort');
  if (!o) return undefined;
  if (typeof o.col !== 'string' || (o.dir !== 'asc' && o.dir !== 'desc')) throw new HttpError(400, 'The sort has a column and a direction (asc or desc)');
  return { col: o.col, dir: o.dir };
}

/** The rows with these numbers (in the file), in the order given: near ones are read together, so a page scattered over a big file reads each part once. */
async function rowsAt(t: TableFile, ids: ArrayLike<number>, cols: number[]): Promise<unknown[][]> {
  const order = Array.from({ length: ids.length }, (_, i) => i).sort((a, b) => ids[a] - ids[b]);
  const out = new Array<unknown[]>(ids.length);
  const GAP = 2000;
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j + 1 < order.length && ids[order[j + 1]] - ids[order[j]] <= GAP) j++;
    const from = ids[order[i]];
    const rows = await t.source.read(from, ids[order[j]] + 1, cols);
    for (let k = i; k <= j; k++) out[order[k]] = rows[ids[order[k]] - from] ?? cols.map(() => null);
    i = j + 1;
  }
  return out;
}

/** The page of rows asked for: the file's own order, or the rows of a view. */
export async function pageOf(t: TableFile, q: { offset: number; limit: number; cols: number[]; filters: TableFilter[]; sort?: TableSort }): Promise<TableRows> {
  const { offset, limit, cols } = q;
  if (!q.filters.length && !q.sort) {
    // A text file still being counted gives its estimate; a read far into it waits for the count, which is then whole.
    const before = t.source.count();
    const rows = offset < before.rows || !before.exact ? await t.source.read(offset, offset + limit, cols) : [];
    const { rows: total, exact } = t.source.count();
    return { offset, cols, rows, total, exact, progress: 1 };
  }
  const v = t.view(q.filters, q.sort);
  await v.ensure(offset + limit, WAIT_MS);
  if (v.error && v.error.message !== 'stopped') throw new HttpError(400, v.error.message);
  const of = Math.max(1, v.of);
  const progress = v.done ? 1 : Math.min(0.99, v.scanned / of);
  if (!v.ready) return { offset, cols, rows: [], total: 0, exact: false, progress, building: true };
  const ids = v.ids.subarray(Math.min(offset, v.n), Math.min(v.n, offset + limit));
  const rows = ids.length ? await rowsAt(t, ids, cols) : [];
  return { offset, cols, rows, total: v.n, exact: v.done, progress, note: v.note };
}

export function tableRoutes(app: FastifyInstance, canView: (req: FastifyRequest, path: string | undefined) => void) {
  const fileOf = async (req: FastifyRequest) => {
    const q = req.query as Record<string, string | undefined>;
    canView(req, q.path);
    return tableFile(resolvePath(q.path));
  };

  app.get('/api/table/info', async (req): Promise<TableInfo> => {
    const t = await fileOf(req);
    // A text file is counted in the background: a small one is counted by the time this asks.
    if (!t.source.count().exact) await new Promise((r) => setTimeout(r, 250));
    return t.info();
  });

  app.get('/api/table/rows', async (req): Promise<TableRows> => {
    const q = req.query as Record<string, string | undefined>;
    const t = await fileOf(req);
    const n = t.info().columns.length;
    const offset = Math.max(0, Math.floor(Number(q.offset ?? 0)) || 0);
    const limit = Math.min(MAX_PAGE, Math.max(1, Math.floor(Number(q.limit ?? 100)) || 100));
    const cols = q.cols === undefined ? Array.from({ length: n }, (_, i) => i) : String(q.cols).split(',').filter(Boolean).map(Number);
    if (cols.some((c) => !Number.isInteger(c) || c < 0 || c >= n)) throw new HttpError(400, 'A column asked for is not in the table');
    return pageOf(t, { offset, limit, cols, filters: parseFilters(q.filter), sort: parseSort(q.sort) });
  });

  app.get('/api/table/stats', async (req): Promise<ColumnStats> => {
    const q = req.query as Record<string, string | undefined>;
    const t = await fileOf(req);
    if (!q.col) throw new HttpError(400, 'Name the column');
    return t.columnStats(q.col);
  });
}
