// Script test for data files as tables (server/tables/): small Parquet (Zstandard, Snappy), Feather (LZ4, Zstandard) and
// Arrow stream files read back row by row against what they were written from, JSON Lines, CSV and TSV written here (past
// the point where the line index starts), paging, sorting (the whole table, and the best rows of a table too big to sort
// whole), filtering, a column's stats, the routes and their errors, a file changed on disk, and a file of tens of
// megabytes opened without reading it through. Build and run with a scratch folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/tables/tables-test.ts
//   DATA_DIR=/tmp/hydor-test-tables node dist/dev/tables-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import type { ColumnStats, TableInfo, TableRows } from '../../shared/tables.ts';
import { tableFormatOf } from '../../shared/tables.ts';
import { HttpError } from '../auth.ts';
import { closeTables } from './files.ts';
import { lz4Frame } from './lz4.ts';
import { tableRoutes } from './routes.ts';
import { limits } from './view.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
fs.mkdirSync(process.env.DATA_DIR, { recursive: true });
process.env.CUDA_VISIBLE_DEVICES = '';

// Run from the repository's root, as `npm test` does: the small files are in the source's folder.
const here = path.resolve('server/tables');
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-tables-test-')));
const app = Fastify();
app.setErrorHandler((err: Error & { statusCode?: number }, _req, reply) => {
  const status = err instanceof HttpError ? err.status : err.statusCode && err.statusCode < 600 ? err.statusCode : 500;
  reply.code(status).send({ error: err.message });
});
tableRoutes(app, () => {});

async function get<T>(route: string, q: Record<string, unknown>, status = 200): Promise<T> {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined) params.set(k, typeof v === 'string' ? v : JSON.stringify(v));
  const r = await app.inject({ method: 'GET', url: `/api/table/${route}?${params}` });
  assert.equal(r.statusCode, status, `${route} ${JSON.stringify(q)} gave ${r.statusCode}: ${r.body.slice(0, 200)}`);
  return r.json() as T;
}
const info = (p: string) => get<TableInfo>('info', { path: p });
/** Rows of a page, asking again while a sort or a filter is still being worked out. */
async function rows(p: string, q: Record<string, unknown> = {}): Promise<TableRows> {
  for (let i = 0; i < 200; i++) {
    const r = await get<TableRows>('rows', { path: p, ...q });
    if (!r.building) return r;
    await new Promise((s) => setTimeout(s, 50));
  }
  throw new Error('the sort never finished');
}
const sorted = <T>(a: T[], f: (x: T) => number | string | null, dir = 1) =>
  a
    .map((x, i) => ({ x, i, k: f(x) }))
    .sort((a, b) => (a.k === null || b.k === null ? (a.k === null ? (b.k === null ? 0 : 1) : -1) : a.k < b.k ? -dir : a.k > b.k ? dir : 0) || a.i - b.i)
    .map((o) => o.x);

// ---- what the small files were written from (fixtures/make.py) --------------------------------------------------
const N = 300;
const amount = (i: number) => (i % 13 === 0 ? null : (i * 37 % 1000) / 10);
const when = (i: number) => new Date(Date.UTC(2024, 0, 1) + i * 3600_000).toISOString();
const want = (i: number) => ({
  id: i,
  cat: `c${i % 7}`,
  name: `name ${i % 97}`,
  amount: amount(i),
  flag: i % 3 === 0,
  when: when(i),
  tags: i % 4 ? [`t${i % 5}`, 'x'] : [],
  meta: { a: i, b: { c: `v${i}` } },
});

const fixtures: [string, string, number | undefined, boolean][] = [
  ['sample-zstd.parquet', 'parquet', 3, false],
  ['sample-snappy.parquet', 'parquet', 3, false],
  ['sample-lz4.feather', 'arrow', 3, true],
  ['sample-zstd.feather', 'arrow', 3, true],
  ['sample.arrow', 'arrow', 3, true],
];
for (const [name, format, groups, hasCat] of fixtures) {
  const p = path.join(here, 'fixtures', name);
  const i = await info(p);
  assert.equal(i.format, format, name);
  assert.equal(i.rows, N, name);
  assert.ok(i.exact, name);
  assert.equal(i.groups, groups, name);
  assert.deepEqual(
    i.columns.map((c) => c.name),
    hasCat ? ['id', 'cat', 'name', 'amount', 'flag', 'when', 'tags', 'meta'] : ['id', 'name', 'amount', 'flag', 'when', 'tags', 'meta'],
    name,
  );
  const types = Object.fromEntries(i.columns.map((c) => [c.name, c.type]));
  assert.deepEqual(types.id, 'integer');
  assert.deepEqual([types.name, types.amount, types.flag, types.when, types.tags, types.meta], ['text', 'number', 'boolean', 'datetime', 'nested', 'nested'], name);
  // Every row, in pages across the files' own parts.
  const all: TableRows['rows'] = [];
  for (let off = 0; off < N; off += 70) all.push(...(await rows(p, { offset: off, limit: 70 })).rows);
  assert.equal(all.length, N, name);
  const names = i.columns.map((c) => c.name);
  for (let r = 0; r < N; r++) {
    const exp = want(r) as Record<string, unknown>;
    names.forEach((c, k) => assert.deepEqual(all[r][k], exp[c], `${name} row ${r} column ${c}`));
  }
  // A page of some columns, across a part's end.
  const some = await rows(p, { offset: 98, limit: 4, cols: '0,2' });
  assert.deepEqual(some.rows.map((r) => r[0]), [98, 99, 100, 101]);
  assert.equal(some.rows[0].length, 2);
  assert.equal(some.total, N);
  assert.deepEqual((await rows(p, { offset: 298, limit: 100 })).rows.length, 2, 'a page past the end is cut');
  assert.deepEqual((await rows(p, { offset: 400, limit: 10 })).rows, [], 'a page beyond it is empty');
  // Sort, filter and stats go through the same views.
  const byAmount = await rows(p, { sort: { col: 'amount', dir: 'desc' }, limit: 500 });
  const ai = names.indexOf('amount');
  const ref = sorted([...Array(N).keys()], (x) => amount(x), -1).map((x) => amount(x));
  assert.deepEqual(byAmount.rows.map((r) => r[ai]), ref, `${name}: sorted by amount, empty ones last`);
  assert.equal(byAmount.total, N);
  const flt = await rows(p, { filter: [{ col: 'flag', op: 'true' }, { col: 'id', op: 'gte', value: '100' }, { col: 'name', op: 'contains', value: 'NAME 1' }], limit: 500 });
  const refIds = [...Array(N).keys()].filter((x) => x % 3 === 0 && x >= 100 && `name ${x % 97}`.includes('name 1'));
  assert.deepEqual(flt.rows.map((r) => r[0]), refIds, `${name}: filtered`);
  assert.ok(flt.exact);
}
console.log('fixtures ok');

// Stats of a column of the Parquet file.
{
  const p = path.join(here, 'fixtures', 'sample-zstd.parquet');
  const s = await get<ColumnStats>('stats', { path: p, col: 'amount' });
  assert.equal(s.empty, Math.ceil(N / 13));
  assert.equal(s.rows, N);
  assert.ok(!s.sampled);
  assert.equal(s.histogram!.counts.reduce((a, b) => a + b, 0), N - s.empty);
  assert.equal(s.min, Math.min(...Array.from({ length: N }, (_, i) => amount(i)).filter((x): x is number => x !== null)));
  const n = await get<ColumnStats>('stats', { path: p, col: 'name' });
  assert.equal(n.distinct, 97);
  assert.ok(n.distinctExact);
  assert.equal(n.top!.length, 8);
  assert.equal(n.top![0].count, 4, 'name 0 to name 9 come four times in 300 rows');
  const w = await get<ColumnStats>('stats', { path: p, col: 'when' });
  assert.ok(w.histogram!.dates);
  assert.equal(w.min, when(0));
  const f = await get<ColumnStats>('stats', { path: p, col: 'flag' });
  assert.deepEqual(f.top!.map((x) => [x.value, x.count]), [['false', 200], ['true', 100]]);
  await get('stats', { path: p, col: 'nope' }, 404);
  const meta = await get<ColumnStats>('stats', { path: p, col: 'meta' });
  assert.equal(meta.distinct, N);
}
console.log('stats ok');

// LZ4 frames: a stored block, and a compressed one with a match that overlaps what it writes.
{
  const frame = (blocks: Buffer[], size?: number) => {
    const head = Buffer.from([0x04, 0x22, 0x4d, 0x18, size === undefined ? 0x60 : 0x68, 0x40]);
    const parts: Buffer[] = [head];
    if (size !== undefined) {
      const b = Buffer.alloc(8);
      b.writeBigUInt64LE(BigInt(size));
      parts.push(b);
    }
    parts.push(Buffer.from([0]), ...blocks, Buffer.alloc(4));
    return Buffer.concat(parts);
  };
  const blk = (data: Buffer, stored: boolean) => {
    const h = Buffer.alloc(4);
    h.writeUInt32LE((data.length | (stored ? 0x80000000 : 0)) >>> 0);
    return Buffer.concat([h, data]);
  };
  assert.equal(Buffer.from(lz4Frame(frame([blk(Buffer.from('hello'), true)]))).toString(), 'hello');
  // literals "ab", then a match of 10 bytes at offset 2: "ab" + "ababababab"
  const comp = Buffer.from([0x26, 0x61, 0x62, 0x02, 0x00]);
  assert.equal(Buffer.from(lz4Frame(frame([blk(comp, false)], 12))).toString(), 'abababababab');
  assert.throws(() => lz4Frame(Buffer.from('nope nope nope')));
}
console.log('lz4 ok');

// ---- JSON Lines -----------------------------------------------------------------------------------------------
const jl = path.join(tmp, 'rows.jsonl');
const ROWS = 3000;
{
  const lines: string[] = [];
  for (let i = 0; i < ROWS; i++) {
    const o: Record<string, unknown> = { id: i, name: `n${i % 50}`, score: i % 10 === 0 ? null : (i * 7) % 101, at: when(i) };
    if (i % 3 === 0) o.nested = { a: [1, 2, { b: i }], c: null };
    lines.push(JSON.stringify(o));
    if (i === 10) lines.push('', '  ');
    if (i === 20) lines.push('{"id": "broken"');
    if (i === 30) lines.push('[1,2,3]');
  }
  fs.writeFileSync(jl, `﻿${lines.join('\r\n')}\n\n`);
}
{
  const i = await info(jl);
  await new Promise((r) => setTimeout(r, 100));
  const i2 = await info(jl);
  assert.equal(i2.format, 'jsonl');
  assert.ok(i2.exact, 'a small file is counted at once');
  // 3000 rows, a broken line and an array line; the empty lines are no rows (the one with spaces is one: it cannot be told from text)
  assert.equal(i2.rows, ROWS + 3 + 0, `rows: ${i2.rows}`);
  assert.deepEqual(i.columns.map((c) => c.name), ['id', 'name', 'score', 'at', 'nested', 'value']);
  const t = Object.fromEntries(i2.columns.map((c) => [c.name, c.type]));
  assert.equal(t.score, 'integer');
  assert.equal(t.at, 'datetime');
  assert.equal(t.nested, 'nested');
  assert.equal(t.id, 'integer');
  assert.equal(t.value, 'mixed', 'the column of what is no object: a line of text, a list');
  const p0 = await rows(jl, { limit: 3 });
  assert.deepEqual(p0.rows[0], [0, 'n0', null, when(0), { a: [1, 2, { b: 0 }], c: null }, null]);
  // Rows past the line index's first step (1024) read from a noted place.
  const deep = await rows(jl, { offset: 2500, limit: 3, cols: '0,1' });
  assert.deepEqual(deep.rows.map((r) => r[0]), [2497, 2498, 2499].map((x) => x), `rows 2500...: ${JSON.stringify(deep.rows)}`);
}
{
  // The lines that are no objects: row 11 is the line of spaces, 22 the broken one, 33 the list.
  const odd = await rows(jl, { filter: [{ col: 'value', op: 'notempty' }], limit: 10 });
  assert.equal(odd.total, 3);
  assert.deepEqual(odd.rows.map((r) => r[5]), ['  ', '{"id": "broken"', [1, 2, 3]]);
  // Sorting and filtering read the whole file; rows come as the file has them.
  const top = await rows(jl, { sort: { col: 'score', dir: 'desc' }, filter: [{ col: 'name', op: 'eq', value: 'n7' }], limit: 5, cols: '0,2' });
  const ids7 = [...Array(ROWS).keys()].filter((x) => x % 50 === 7);
  const ref = sorted(ids7, (x) => (x % 10 === 0 ? null : (x * 7) % 101), -1).slice(0, 5);
  assert.deepEqual(top.rows.map((r) => r[0]), ref);
  assert.equal(top.total, ids7.length);
  const late = await rows(jl, { filter: [{ col: 'id', op: 'gt', value: '2990' }, { col: 'nested', op: 'notempty' }], limit: 20, cols: '0' });
  assert.deepEqual(late.rows.map((r) => r[0]), [2991, 2994, 2997]);
  const s = await get<ColumnStats>('stats', { path: jl, col: 'score' });
  assert.equal(s.empty, ROWS / 10 + 3, 'every tenth and the lines that are no objects');
  assert.equal(s.min, 0);
  assert.equal(s.max, 100);
  const d = await get<ColumnStats>('stats', { path: jl, col: 'nested' });
  assert.equal(d.empty, ROWS - ROWS / 3 + 3);
}
console.log('jsonl ok');

// ---- CSV and TSV -------------------------------------------------------------------------------------------------
const csv = path.join(tmp, 'sheet.csv');
const quoted = (i: number) => (i % 5 === 0 ? `line one\nline "two" ${i}, ok` : `plain ${i}`);
{
  const lines = ['id,text,n,when,flag,id'];
  for (let i = 0; i < ROWS; i++) {
    const t = quoted(i);
    lines.push([i, /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t, i % 7 === 0 ? '' : i * 1.5, '2024-01-01', i % 2 ? 'true' : 'FALSE'].join(','));
    if (i === 40) lines.push('');
  }
  lines.push('1,short');
  fs.writeFileSync(csv, `\ufeff${lines.join('\r\n')}`);
}
{
  const i = await info(csv);
  await new Promise((r) => setTimeout(r, 100));
  const i2 = await info(csv);
  assert.ok(i2.exact);
  assert.equal(i2.rows, ROWS + 1, 'the header is no row, a blank line is none, the last line has no end');
  assert.deepEqual(i.columns.map((c) => [c.name, c.type]), [['id', 'integer'], ['text', 'text'], ['n', 'number'], ['when', 'date'], ['flag', 'boolean'], ['id (6)', 'text']]);
  for (const at of [0, 1, 1023, 1024, 1025, 2047, 2048, 2999]) {
    const r = (await rows(csv, { offset: at, limit: 2 })).rows;
    assert.deepEqual(r[0], [at, quoted(at), at % 7 === 0 ? null : at * 1.5, '2024-01-01', at % 2 === 1, null], `row ${at}: ${JSON.stringify(r[0])}`);
  }
  assert.deepEqual((await rows(csv, { offset: 3000, limit: 5 })).rows, [[1, 'short', null, null, null, null]], 'a short row is filled with empty cells');
  const q = await rows(csv, { filter: [{ col: 'text', op: 'contains', value: 'LINE "TWO" 25,' }], cols: '0' });
  assert.deepEqual(q.rows.map((r) => r[0]), [25], 'a quoted cell with a newline, a quote and a comma');
  const byN = await rows(csv, { sort: { col: 'n', dir: 'asc' }, limit: 3, cols: '0,2' });
  assert.deepEqual(byN.rows, [[1, 1.5], [2, 3], [3, 4.5]], 'numbers sort as numbers, empty ones last');
  const tail = await rows(csv, { sort: { col: 'n', dir: 'desc' }, offset: ROWS - 430, limit: 3, cols: '0,2' });
  assert.ok(tail.rows.every((r) => r[1] === null || typeof r[1] === 'number'));
  const f = await get<ColumnStats>('stats', { path: csv, col: 'flag' });
  assert.deepEqual(f.top!.map((x) => x.count), [ROWS / 2, ROWS / 2].map((x) => x));
}
{
  // Semicolons, found from the first line; tabs by the name; no header trouble with a name repeated.
  const semi = path.join(tmp, 'semi.csv');
  fs.writeFileSync(semi, 'a;b;c\n1;x y;2,5\n2;"p;q";3\n');
  const i = await info(semi);
  assert.match(i.detail ?? '', /semicolon/);
  assert.deepEqual((await rows(semi)).rows, [[1, 'x y', '2,5'], [2, 'p;q', '3']]);
  const tsv = path.join(tmp, 'data.tsv');
  fs.writeFileSync(tsv, 'k\tv\nx\t1\ny\t\n');
  assert.equal((await info(tsv)).format, 'tsv');
  assert.deepEqual((await rows(tsv)).rows, [['x', 1], ['y', null]]);
  const empty = path.join(tmp, 'empty.csv');
  fs.writeFileSync(empty, '');
  const e = await info(empty);
  assert.equal(e.rows, 0);
  assert.deepEqual((await rows(empty)).rows, []);
}
console.log('csv ok');

// ---- a table too big to sort whole: the best rows, with the whole file read through -----------------------------
{
  const was = { ...limits };
  limits.sortAll = 500;
  limits.sortTop = 40;
  const r = await rows(jl, { sort: { col: 'id', dir: 'desc' }, limit: 100, cols: '0' });
  assert.equal(r.total, 40);
  assert.equal(r.rows.length, 40);
  assert.deepEqual(r.rows.slice(0, 3).map((x) => x[0]), [2999, 2998, 2997]);
  assert.match(r.note ?? '', /first 40 of 3,003 rows/);
  const sm = await rows(csv, { sort: { col: 'n', dir: 'asc' }, filter: [{ col: 'id', op: 'lte', value: '5' }], limit: 100, cols: '0' });
  assert.deepEqual(sm.rows.map((x) => x[0]), [1, 2, 3, 4, 5, 0, 1], 'a filter that leaves fewer rows than the best is sorted whole');
  assert.equal(sm.note, undefined);
  Object.assign(limits, was);
  // A filter that stops at its limit says so.
  limits.filterMax = 100;
  const f = await rows(jl, { filter: [{ col: 'id', op: 'notempty' }], limit: 5 });
  assert.match(f.note ?? '', /More rows than 100 match/);
  Object.assign(limits, was);
}
console.log('limits ok');

// ---- errors ---------------------------------------------------------------------------------------------------
{
  await get('info', { path: path.join(tmp, 'missing.parquet') }, 404);
  const txt = path.join(tmp, 'notes.txt');
  fs.writeFileSync(txt, 'hello');
  await get('info', { path: txt }, 415);
  const bad = path.join(tmp, 'bad.parquet');
  fs.writeFileSync(bad, 'this is not parquet at all');
  const r = await get<{ error: string }>('info', { path: bad }, 422);
  assert.match(r.error, /Parquet file could not be read/);
  const badArrow = path.join(tmp, 'bad.arrow');
  fs.writeFileSync(badArrow, Buffer.alloc(64, 7));
  await get('info', { path: badArrow }, 422);
  await get('rows', { path: jl, sort: { col: 'nope', dir: 'asc' } }, 400);
  await get('rows', { path: jl, filter: [{ col: 'nope', op: 'eq', value: '1' }] }, 400);
  await get('rows', { path: jl, filter: 'not json' }, 400);
  await get('rows', { path: jl, cols: '99' }, 400);
  await get('rows', { path: jl, sort: { col: 'id', dir: 'sideways' } }, 400);
  assert.equal(tableFormatOf('a/b/Data.PARQUET'), 'parquet');
  assert.equal(tableFormatOf('x.ndjson'), 'jsonl');
  assert.equal(tableFormatOf('x.feather'), 'arrow');
  assert.equal(tableFormatOf('x.json'), null);
}
console.log('errors ok');

// ---- a file that changes on disk is read again ------------------------------------------------------------
{
  const f = path.join(tmp, 'live.jsonl');
  fs.writeFileSync(f, '{"a":1}\n{"a":2}\n');
  assert.equal((await rows(f)).total, 2);
  await new Promise((r) => setTimeout(r, 20));
  fs.appendFileSync(f, '{"a":3}\n');
  assert.equal((await rows(f)).total, 3);
}
console.log('changes ok');

// ---- a big file opens without being read through ------------------------------------------------------------
{
  const big = path.join(tmp, 'big.jsonl');
  const fd = fs.openSync(big, 'w');
  const per = 100_000;
  const total = 600_000; // about 60 MB
  for (let k = 0; k < total / per; k++) {
    let chunk = '';
    for (let j = 0; j < per; j++) {
      const i = k * per + j;
      chunk += `{"id":${i},"name":"user number ${i % 1000}","score":${(i * 7919) % 100003},"text":"${'lorem ipsum '.repeat(4)}"}\n`;
    }
    fs.writeSync(fd, chunk);
  }
  fs.closeSync(fd);
  const size = fs.statSync(big).size;
  const t0 = Date.now();
  const i = await info(big);
  const first = await rows(big, { limit: 50 });
  const opened = Date.now() - t0;
  assert.equal(first.rows.length, 50);
  assert.ok(!i.exact || i.rows === total, 'counted or estimated');
  assert.ok(Math.abs(i.rows - total) / total < 0.1, `the estimate is near: ${i.rows}`);
  assert.ok(opened < 1500, `a ${(size / 1e6).toFixed(0)} MB file opens at once (took ${opened} ms)`);
  // Far into the file: waits for the line index only as far as it needs.
  const t1 = Date.now();
  const far = await rows(big, { offset: 555_555, limit: 3, cols: '0' });
  assert.deepEqual(far.rows.map((r) => r[0]), [555_555, 555_556, 555_557]);
  assert.equal(far.total, total, 'by then the file is counted');
  const exact = await info(big);
  assert.ok(exact.exact && exact.rows === total);
  // A sort of all of it, with a limit that keeps the best.
  const t2 = Date.now();
  const best = await rows(big, { sort: { col: 'score', dir: 'desc' }, limit: 3, cols: '0,2' });
  assert.equal(best.rows[0][1], 100002);
  console.log(`big file of ${(size / 1e6).toFixed(0)} MB: opened in ${opened} ms, row 555,555 in ${Date.now() - t1} ms, sorted in ${Date.now() - t2} ms`);
}

await closeTables();
fs.rmSync(tmp, { recursive: true, force: true });
console.log('tables tests passed');
process.exit(0);
