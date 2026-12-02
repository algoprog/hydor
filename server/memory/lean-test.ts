// Checks for the leaner store: note types, the archived status, remember's near-notes check and event notes, and the
// tidy-up's steps that type notes, archive events, fold repeated lessons into runbooks, dissolve small topics and give notes an area
// (the helper is a stub, the embedder a made-up one). Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/memory/lean-test.ts
//   DATA_DIR=/tmp/hydor-test-lean node dist/dev/lean-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { MemoryChange, MemoryEntry } from '../../shared/memory.ts';
import Fastify from 'fastify';
import { openDb } from '../db.ts';
import type { Deps, RunCtx } from '../features/types.ts';
import { memoryRoutes } from './routes.ts';
import { backfill, setEmbedderForTests } from './embed.ts';
import { applyFolds, foldGroups, foldNotes, FOLD_TEXT, missingFrom, mustKeep } from './fold.ts';
import { areaOf } from './inject.ts';
import { archiveEvents, dissolveTopics, giveAreas, typeNotes, TYPE_ASKS, TYPE_BATCH, type WikiAreas } from './lean.ts';
import { memoryParts } from './inject.ts';
import * as store from './store.ts';
import { tidy, undoTidy, type Ask } from './tidy.ts';
import { memoryTools, NEAR } from './tools.ts';
import * as vec from './vectors.ts';
import { findNotes } from './search.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-lean-test-'));
const db = openDb(path.join(tmp, 'test.db'));
const repo = path.join(tmp, 'shop');
fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);
const DAY = 86400_000;

const G = { scope: 'global' as const, scopeKey: '' };
const R = { scope: 'repo' as const, scopeKey: repo };
const add = (place: store.Place, text: string, o: { at?: number; type?: MemoryEntry['type']; expiresAt?: number; basis?: 'user' | 'checked' | 'inferred' } = {}) =>
  store.addEntry(db, { ...place, text, type: o.type, expiresAt: o.expiresAt, basis: o.basis }, { source: 'agent', at: o.at });

// A made-up embedder: each word a fixed random direction, a text the sum of its words'.
const directions = new Map<string, Float32Array>();
function direction(w: string): Float32Array {
  let v = directions.get(w);
  if (v) return v;
  let s = 0;
  for (const ch of w) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = (i: number) => {
    let h = (s ^ Math.imul(i + 1, 0x9e3779b9)) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
    return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32 - 0.5;
  };
  v = new Float32Array(vec.DIM).map((_, i) => rnd(3 * i) + rnd(3 * i + 1) + rnd(3 * i + 2));
  directions.set(w, v);
  return v;
}
function fake(text: string): Float32Array {
  const v = new Float32Array(vec.DIM);
  for (const w of store.words(text)) {
    const d = direction(w);
    for (let i = 0; i < vec.DIM; i++) v[i] += d[i];
  }
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}
const useFakeEmbedder = () => setEmbedderForTests(async (texts) => texts.map(fake));

const toolCtx = (key: string, cwd: string): RunCtx => ({ runId: 'r', key, agent: 'claude', cwd, deps: { db, broadcast() {}, sessions: { summary: () => null } } as unknown as RunCtx['deps'] });
const remember = (ctx: RunCtx, a: Record<string, unknown>) => memoryTools(ctx).find((t) => t.name === 'remember')!.run(a, ctx).then(String);
const forgetTool = (ctx: RunCtx, a: Record<string, unknown>) => memoryTools(ctx).find((t) => t.name === 'forget')!.run(a, ctx).then(String);

// ---- the store -------------------------------------------------------------------------------------------

test('an older database gets the type and area columns; a note keeps its type and area', () => {
  const file = path.join(tmp, 'old.db');
  const old = new (db.constructor as typeof import('better-sqlite3'))(file);
  old.exec(`create table memory_entries (id integer primary key autoincrement, scope text not null, scope_key text not null default '', text text not null,
    status text not null default 'active', created_at integer not null, updated_at integer not null, session text, turn text, source text not null default 'auto');
    insert into memory_entries (scope, text, created_at, updated_at) values ('global', 'Prefers metric units.', 1, 1);`);
  old.close();
  const up = openDb(file);
  const e = store.entries(up)[0];
  assert.equal(e.type, undefined);
  assert.equal(e.area, undefined);
  const n = store.addEntry(up, { scope: 'global', scopeKey: '', text: 'Never push on Fridays.', type: 'rule', area: 'Shipping' }, { source: 'agent' });
  assert.deepEqual([n.type, n.area], ['rule', 'Shipping']);
  assert.equal(store.addEntry(up, { scope: 'global', scopeKey: '', text: 'Another.', type: 'nonsense' as never }, { source: 'agent' }).type, undefined, 'an unknown type is none');
  up.close();
});

test('archived: kept for good, out of what agents get, the index and the search; restorable; the sweep keeps it; an event note is archived when its end passes', async () => {
  useFakeEmbedder();
  const now = Date.now();
  const rule = add(R, 'Never run the build in the live checkout of the shop.', { type: 'rule' });
  const ev = add(R, 'The shop 2.0 release shipped yesterday.', { type: 'event', expiresAt: now + 1000 });
  const plain = add(R, 'The shop shows a banner until the sale ends.', { type: 'fact', expiresAt: now + 1000 });
  await backfill(db);
  assert.equal(store.expireDue(db, now + 5000), 2);
  assert.equal(store.getEntry(db, ev.id)!.status, 'archived', 'an event is archived at its end date');
  assert.equal(store.history(db, ev.id)[0].why, store.EVENT_WHY);
  assert.equal(store.getEntry(db, plain.id)!.status, 'deleted', 'anything else is deleted as before');
  assert.deepEqual(store.entries(db, { scope: 'repo', scopeKey: repo }).map((e) => e.id), [rule.id], 'not in the active list');
  assert.deepEqual(store.entries(db, { status: 'archived' }).map((e) => e.id), [ev.id]);
  assert.equal(store.memoryCounts(db).repo, 1);
  assert.equal((await findNotes(db, { places: [R], query: 'shop release shipped', limit: 10 })).some((f) => f.entry.id === ev.id), false, 'not found as an active note');
  assert.ok(!(await memoryParts(db, { cwd: repo, session: false, now })).stable.includes('2.0 release'), 'not in the instructions');
  // The sweep keeps it for good (a deleted one goes after 30 days).
  store.sweep(db, now + 400 * DAY);
  assert.equal(store.getEntry(db, ev.id)?.status, 'archived');
  assert.equal(store.getEntry(db, plain.id), null);
  // Restoring brings it back without its passed end date.
  assert.equal(store.restoreEntry(db, ev.id, { source: 'user', at: now + 6000 }), true);
  const back = store.getEntry(db, ev.id)!;
  assert.deepEqual([back.status, back.expiresAt], ['active', undefined]);
  assert.equal(store.archiveEntry(db, ev.id, { source: 'user' }), true);
  assert.equal(store.archiveEntry(db, ev.id, { source: 'user' }), false, 'already archived');
});

// ---- remember --------------------------------------------------------------------------------------------

test('remember: a type for the note (fact by default), an event note ends in 14 days, a wrong type is an error', async () => {
  const ctx = toolCtx('claude:lean-type', repo);
  const tool = memoryTools(ctx).find((t) => t.name === 'remember')!;
  const props = (tool.inputSchema as { properties: Record<string, unknown> }).properties;
  assert.ok(props.type && props.distinct, 'type and distinct are parameters');
  assert.match(tool.description, /"type"/);
  const a = await remember(ctx, { text: 'Deploys of the shop go out on Thursdays.', scope: 'repo' });
  assert.match(a, /^Remembered as #\d+ \(this project\)\.$/);
  assert.equal(store.entries(db, { scope: 'repo' })[0].type, 'fact', 'missing means fact');
  const before = Date.now();
  const e = await remember(ctx, { text: 'The shop 2.1 release went out today.', scope: 'repo', type: 'event' });
  const id = Number(/#(\d+)/.exec(e)![1]);
  const got = store.getEntry(db, id)!;
  assert.equal(got.type, 'event');
  assert.ok(got.expiresAt! >= before + 14 * DAY - 1000 && got.expiresAt! <= Date.now() + 14 * DAY + 1000, 'ends in 14 days');
  assert.match(e, /until \d{4}-\d\d-\d\d/);
  assert.match(e, /event note is kept 14 days, then archived.*rule or pitfall/);
  const d30 = new Date(Date.now() + 30 * DAY);
  const until = `${d30.getFullYear()}-${String(d30.getMonth() + 1).padStart(2, '0')}-${String(d30.getDate()).padStart(2, '0')}`;
  const given = await remember(ctx, { text: 'The Black Friday freeze starts next month.', scope: 'repo', type: 'event', until });
  assert.ok(!/kept 14 days/.test(given), 'with its own end date: nothing said of the 14 days');
  assert.match(given, new RegExp(`until ${until}`));
  await assert.rejects(remember(ctx, { text: 'Something.', scope: 'repo', type: 'story' }), /type should be one of/);
  // A session's own notes go with the session: an event there has no 14 days.
  await remember(ctx, { text: 'The run finished its first build.', scope: 'session', type: 'event' });
  assert.equal(store.entries(db, { scope: 'session', scopeKey: 'claude:lean-type' })[0].expiresAt, undefined);
});

test('remember: near notes are shown and nothing saved, unless the note is another fact (distinct) or replaces one; findings count; without meaning no check', async () => {
  useFakeEmbedder();
  const ctx = toolCtx('claude:lean-near', repo);
  const first = await remember(ctx, { text: 'Always run the unit tests of the shop checkout before committing the changes and lint.', scope: 'repo', type: 'rule' });
  const id = Number(/#(\d+)/.exec(first)![1]);
  await backfill(db);
  const near = await remember(ctx, { text: 'Always run the unit tests of the shop checkout before pushing the changes and lint.', scope: 'repo', type: 'rule' });
  assert.match(near, /^Not saved: memory already keeps a note or finding here that says nearly the same/);
  assert.match(near, new RegExp(`#${id}: Always run the unit tests`));
  assert.match(near, /replaces: <its number>.*at most 500 characters/);
  assert.match(near, /distinct: true/);
  assert.equal(store.entries(db, { scope: 'repo' }).length, 1, 'nothing was saved');
  // Another fact: saved on request.
  const d = await remember(ctx, { text: 'Always run the unit tests of the shop checkout before pushing the changes and lint.', scope: 'repo', type: 'rule', distinct: true });
  assert.match(d, /^Remembered as #\d+/);
  // Unrelated notes are saved at once.
  assert.match(await remember(ctx, { text: 'The catalogue photos are taken in the studio on Fridays.', scope: 'repo' }), /^Remembered as/);
  // A finding of the place counts too.
  store.addEntry(db, { scope: 'repo', scopeKey: repo, text: '', finding: { verdict: 'worked', statement: 'Caching the catalogue pages at the edge cut load times in half.', evidence: [] } as never }, { source: 'agent' });
  await backfill(db);
  const f = await remember(ctx, { text: 'Caching the catalogue pages at the edge cut the load times in half.', scope: 'repo' });
  assert.match(f, /\(a finding\)/);
  // Replacing a note is never stopped.
  assert.match(await remember(ctx, { text: 'Always run the unit tests of the shop checkout before committing the changes, and the lint.', replaces: id }), /^Updated #/);
  // Without search by meaning there is nothing to compare.
  setEmbedderForTests(null);
  assert.match(await remember(ctx, { text: 'Always run the unit tests of the shop checkout before committing the changes, and the lint, again.', scope: 'repo' }), /^Remembered as/);
  assert.ok(NEAR === 0.8);
});

test('remember and forget reach an archived note by its number: a correction brings it back, forget deletes it', async () => {
  const ctx = toolCtx('claude:lean-arch', repo);
  const e = add(R, 'The shop 1.9 release went out.', { type: 'event' });
  store.archiveEntry(db, e.id, { source: 'auto' });
  assert.match(await remember(ctx, { text: 'The shop 1.9 release went out and its migration is done.', replaces: e.id }), /^Updated #/);
  assert.equal(store.getEntry(db, e.id)!.status, 'active', 'wanted again');
  store.archiveEntry(db, e.id, { source: 'auto' });
  assert.match(await forgetTool(ctx, { id: e.id }), /^Forgot #/);
  assert.equal(store.getEntry(db, e.id)!.status, 'deleted');
});

// ---- the routes ------------------------------------------------------------------------------------------

test('the routes: archived notes are listed (and searched) apart from the active ones, and restored; deleting one works', async () => {
  const app = Fastify();
  app.setErrorHandler((error, _req, reply) => reply.code((error as { status?: number }).status ?? 500).send({ error: (error as Error).message }));
  memoryRoutes({ app, db, broadcast() {}, sessions: { summary: () => null } } as unknown as Deps);
  await app.ready();
  const live = add(R, 'The shop uses Stripe for payments.', { type: 'fact' });
  const old = add(R, 'The shop 1.0 release went out with Stripe.', { type: 'event' });
  const other = add(R, 'The shop 1.1 release went out.', { type: 'event' });
  store.archiveEntry(db, old.id, { source: 'auto' });
  store.archiveEntry(db, other.id, { source: 'auto' });
  const get = async (q: string) => ((await app.inject({ method: 'GET', url: `/api/memory/entries?scope=repo&key=${encodeURIComponent(repo)}${q}` })).json().entries as MemoryEntry[]).map((e) => e.id);
  assert.deepEqual(await get(''), [live.id]);
  assert.deepEqual((await get('&status=archived')).sort(), [old.id, other.id].sort());
  assert.deepEqual(await get('&status=archived&q=stripe'), [old.id], 'a search of the archive');
  assert.deepEqual(await get('&q=release'), [], 'the active search leaves them out');
  const entry = (await app.inject({ method: 'GET', url: `/api/memory/entries?ids=${old.id}` })).json().entries[0] as MemoryEntry;
  assert.deepEqual([entry.status, entry.type], ['archived', 'event']);
  const r = await app.inject({ method: 'POST', url: `/api/memory/entries/${old.id}/restore` });
  assert.equal(r.statusCode, 200, r.body);
  assert.deepEqual([store.getEntry(db, old.id)!.status, store.history(db, old.id)[0].action], ['active', 'restored']);
  assert.equal((await app.inject({ method: 'POST', url: `/api/memory/entries/${old.id}/restore` })).statusCode, 404, 'not archived any more');
  assert.equal((await app.inject({ method: 'DELETE', url: `/api/memory/entries/${other.id}` })).statusCode, 200);
  assert.equal(store.getEntry(db, other.id)!.status, 'deleted');
  await app.close();
});

// ---- the tidy-up's steps ---------------------------------------------------------------------------------

test('types: untyped notes are classified 60 to a question, at most 3 questions; wrong answers are ignored; undo', async () => {
  const now = Date.now();
  const notes = Array.from({ length: 200 }, (_, i) => add(R, `Note number ${i} about the shop.`, { at: now - i * 1000 }));
  add(R, 'Already typed.', { type: 'rule' });
  const asked: number[] = [];
  const ask: Ask = async ({ prompt }) => {
    const ids = [...prompt.matchAll(/^\[(\d+)\]/gm)].map((m) => Number(m[1]));
    asked.push(ids.length);
    return { types: [...ids.map((id, i) => ({ id, type: i % 2 ? 'event' : 'rule' })), { id: 99999, type: 'rule' }, { id: ids[0], type: 'story' }] };
  };
  const changes = await typeNotes(db, ask, now);
  assert.deepEqual(asked, [TYPE_BATCH, TYPE_BATCH, TYPE_BATCH]);
  assert.equal(TYPE_ASKS, 3);
  assert.equal(changes.length, 3 * TYPE_BATCH, 'an unknown id, and a second answer with a wrong type, are ignored');
  assert.ok(changes.every((c) => c.action === 'typed'));
  const typed = store.entries(db, { scope: 'repo' }).filter((e) => e.type);
  assert.equal(typed.length, changes.length + 1);
  assert.equal(store.entries(db, { scope: 'repo' }).filter((e) => !e.type).length, 200 - changes.length, 'the rest wait for the next tidy-up');
  assert.equal(store.getEntry(db, notes[0].id)!.updatedAt, now, 'typing does not change a note’s date');
  // A failing question: the ones before it stay.
  let n = 0;
  const flaky: Ask = async (q) => {
    if (++n === 2) throw new Error('down');
    return ask(q);
  };
  assert.ok((await typeNotes(db, flaky, now)).length > 0);
  const none: Ask = async () => {
    throw new Error('down');
  };
  add(R, 'A fresh untyped note.');
  await assert.rejects(typeNotes(db, none, now), /down/);
});

test('events: an event note older than 14 days with no end date is archived, not the younger ones or those with an end date', () => {
  const now = Date.now();
  const old = add(R, 'The shop 1.0 release went out.', { type: 'event', at: now - 15 * DAY });
  const young = add(R, 'The shop 1.1 release went out.', { type: 'event', at: now - 10 * DAY });
  const dated = add(R, 'The sale freeze is until the end of the month.', { type: 'event', at: now - 20 * DAY, expiresAt: now + DAY });
  const rule = add(R, 'Never deploy on Fridays.', { type: 'rule', at: now - 90 * DAY });
  const session = store.addEntry(db, { scope: 'session', scopeKey: 'claude:s', text: 'An old session event.', type: 'event' }, { source: 'agent', at: now - 30 * DAY });
  const changes = archiveEvents(db, now);
  assert.deepEqual(changes.map((c) => [c.action, c.entry, c.why]), [['archived', old.id, 'An event older than 14 days']]);
  assert.deepEqual([old, young, dated, rule, session].map((e) => store.getEntry(db, e.id)!.status), ['archived', 'active', 'active', 'active', 'active']);
  // A restored one gets its two weeks again.
  store.restoreEntry(db, old.id, { source: 'user' }, undefined);
  assert.equal(archiveEvents(db, now).length, 0);
});

test('topics: one that sums up fewer than three active notes is dissolved', () => {
  const now = Date.now();
  const mk = (n: number) => Array.from({ length: n }, (_, i) => add(R, `A note ${Math.random()} ${i}`));
  const big = store.addEntry(db, { ...R, kind: 'topic', text: 'Big topic' }, { source: 'auto' });
  store.setLinks(db, big.id, mk(4).map((e) => e.id));
  const small = store.addEntry(db, { ...R, kind: 'topic', text: 'Small topic' }, { source: 'auto' });
  const kids = mk(3);
  store.setLinks(db, small.id, kids.map((e) => e.id));
  assert.equal(dissolveTopics(db, now).length, 0, 'three are enough');
  store.archiveEntry(db, kids[0].id, { source: 'auto' });
  const changes = dissolveTopics(db, now);
  assert.deepEqual(changes.map((c) => [c.action, c.entry, c.why]), [['deleted', small.id, 'Fewer than three notes left']]);
  assert.equal(store.getEntry(db, big.id)!.status, 'active');
  assert.equal(store.getEntry(db, small.id)!.status, 'deleted');
  const profile = store.addEntry(db, { ...R, kind: 'profile', text: 'A profile' }, { source: 'auto' });
  assert.equal(dissolveTopics(db, now).length, 0, 'a profile stays');
  assert.equal(store.getEntry(db, profile.id)!.status, 'active');
});

// ---- folds -----------------------------------------------------------------------------------------------

const SHIP = 'To ship Hydor live: build in a temporary folder, copy dist into the live checkout, restart the service and check the health route';
const group = () => [
  add(R, `${SHIP}. Run \`npm run build\` only in /tmp/build, never in the live checkout.`, { type: 'rule', basis: 'checked' }),
  add(R, `${SHIP}. Copy with rsync without --delete into dist/web, 3 files at a time.`, { type: 'rule', basis: 'checked' }),
  add(R, `${SHIP}. Restart with \`sudo -n systemctl restart web-agent.service\` and wait 10 seconds.`, { type: 'pitfall', basis: 'checked' }),
  add(R, `${SHIP}. The health route is /api/health and answers 200.`, { type: 'rule', basis: 'user' }),
];

test('fold: what a fold must keep (backticked spans and paths, not bare numbers) and what it refuses', () => {
  assert.deepEqual(mustKeep('Run `npm run build` in /tmp/x, see server/memory/store.ts, and/or read/write 3 files, v0.62.0, 2,400 chars, 5%, 2026-11-19.').sort(), ['/tmp/x', 'npm run build', 'server/memory/store.ts'].sort());
  assert.deepEqual(missingFrom(['Run `npm run build` in /tmp/x for 3 files in 2026-11-19.'], 'Build with `npm run build` in /tmp/x, some files, once.'), []);
  assert.deepEqual(missingFrom(['Run `npm run build` in /tmp/x for 3 files.'], 'Build with `npm run build` in /tmp.'), ['/tmp/x']);
  assert.deepEqual(missingFrom(['Use rsync, see docs/ship.md.'], 'Use rsync.'), ['docs/ship.md']);
});

test('fold: a group of alike rule and pitfall notes becomes one runbook, its sources archived and linked; nothing is folded that loses a command or number; undo', async () => {
  useFakeEmbedder();
  const now = Date.now();
  const g = group();
  const other = add(R, 'The catalogue photos are taken in the studio on Fridays by the team.', { type: 'rule' });
  const plain = add(R, `${SHIP}. A plain fact about it.`, { type: 'fact' });
  await backfill(db);
  const groups = foldGroups(db, [R], now);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].map((e) => e.id).sort(), g.map((e) => e.id).sort(), 'only rules and pitfalls, alike enough');
  assert.ok(!groups[0].some((e) => e.id === other.id || e.id === plain.id));
  const good = `Shipping Hydor live: run \`npm run build\` only in /tmp/build (never in the live checkout), copy dist with rsync without --delete into dist/web, 3 files at a time, restart with \`sudo -n systemctl restart web-agent.service\`, wait 10 seconds, then check /api/health answers 200.`;
  const asks: string[] = [];
  const reply = (text: string, type = 'rule', one = true): Ask => async ({ prompt }) => {
    asks.push(prompt);
    return { folds: [{ group: 1, one, type, text }] };
  };
  // Refused: a command or a number lost, not one procedure, a wrong type, too long.
  assert.equal((await foldNotes(db, reply(good.replace('/tmp/build', 'a temporary folder'), 'rule'), now)).length, 0, 'a path is missing');
  assert.equal((await foldNotes(db, reply(good.replace('`npm run build`', 'the build'), 'rule'), now)).length, 0, 'a command is missing');
  assert.equal((await foldNotes(db, reply(good, 'rule', false), now)).length, 0, 'not one procedure');
  assert.equal((await foldNotes(db, reply(good, 'fact'), now)).length, 0, 'a wrong type');
  assert.equal((await foldNotes(db, reply(good + ' x'.repeat(FOLD_TEXT), 'rule'), now)).length, 0, 'too long');
  assert.equal(store.entries(db, { scope: 'repo' }).length, 6, 'nothing changed');
  // Numbers may be summarised: the same without "3 files at a time" and "10 seconds" is a fold.
  const seen: [string | null, string][] = [];
  const changes = await foldNotes(db, reply(good.replace('3 files at a time, ', '').replace('wait 10 seconds, ', ''), 'rule'), now, { onGroup: (_g, f, why) => seen.push([why, (f as { text?: string })?.text ?? '']) });
  assert.deepEqual(seen.map((x) => x[0]), [null], 'the step reports each group');
  assert.equal(changes.length, 5);
  assert.equal(changes[0].action, 'added');
  const fold = store.getEntry(db, changes[0].entry)!;
  assert.deepEqual([fold.type, fold.source, fold.basis, fold.status], ['rule', 'auto', 'checked', 'active']);
  assert.deepEqual(store.childrenOf(db, fold.id).sort(), g.map((e) => e.id).sort(), 'linked to its sources');
  for (const s of g) {
    const x = store.getEntry(db, s.id)!;
    assert.equal(x.status, 'archived');
    assert.equal(store.history(db, s.id).find((h) => h.action === 'archived')!.why, `Folded into #${fold.id}`);
  }
  assert.ok(asks[0].includes('Group 1') && asks[0].includes(`[${g[0].id}]`));
  // A runbook of 800 characters keeps its room when corrected, and an agent can replace it too.
  const big = store.addEntry(db, { ...R, text: 'x'.repeat(700), maxText: FOLD_TEXT }, { source: 'auto' });
  assert.equal(big.text.length, 700, 'a runbook may be longer than a note');
  assert.equal(store.updateEntry(db, big.id, 'y'.repeat(790), { source: 'user' })!.entry.text.length, 790, 'and keeps its room when corrected');
  assert.equal(store.updateEntry(db, big.id, 'z'.repeat(1200), { source: 'user' })!.entry.text.length, FOLD_TEXT);
  assert.equal(store.addEntry(db, { ...R, text: 'w'.repeat(900) }, { source: 'user' }).text.length, 500, 'a note is still 500');
  // Undo: the runbook goes, the sources come back.
  const undone = [changes[0], ...changes.slice(1)];
  assert.equal(undone.filter((c) => c.action === 'archived').length, 4);
  assert.equal(store.getEntry(db, g[0].id)!.status, 'archived');
  // Not folded again: the runbook is one note.
  assert.equal(foldGroups(db, [R], now).length, 0);
});

test('fold: at most 5 groups a tidy-up; a basis is as unsure as its least sure source', async () => {
  useFakeEmbedder();
  const now = Date.now();
  for (let k = 0; k < 7; k++) for (let i = 0; i < 3; i++) add(R, `Topic${k}word /tmp/dir${k}/file${i}.txt alpha${k} beta${k} gamma${k} delta${k} epsilon${k} zeta${k} eta${k} theta${k} unique${k}${i}`, { type: 'rule', basis: k === 0 ? 'inferred' : 'checked' });
  await backfill(db);
  const seen: number[] = [];
  const ask: Ask = async ({ prompt }) => {
    const groups = [...prompt.matchAll(/^Group (\d+)/gm)].length;
    seen.push(groups);
    return { folds: Array.from({ length: groups }, (_, i) => ({ group: i + 1, one: true, type: 'rule', text: `A runbook ${i}.` })) };
  };
  const out = await foldNotes(db, ask, now);
  assert.equal(seen.reduce((a, b) => a + b, 0), 5, 'five groups asked about');
  assert.ok(out.length === 0, 'refused: the paths of the sources are not kept');
  // The same groups with answers that keep what the sources say are folded; a group with an unchecked source is unchecked.
  const keep: Ask = async ({ prompt }) => {
    const ids = [...prompt.matchAll(/^Group (\d+)/gm)];
    return {
      folds: ids.map((m, i) => {
        const texts = prompt.split(/^Group \d+/m).slice(1)[i];
        const k = /Topic(\d)word/.exec(texts)![1];
        const nums = [...new Set(texts.match(/\/tmp\/\S+?\.txt/g) ?? [])];
        return { group: i + 1, one: true, type: 'rule', text: `Runbook for ${k}: ${nums.join(' ')}.` };
      }),
    };
  };
  const done = await foldNotes(db, keep, now);
  const folds = done.filter((c) => c.action === 'added');
  assert.ok(folds.length > 0 && folds.length <= 5);
  for (const c of folds) assert.equal(store.getEntry(db, c.entry)!.basis, /Runbook for 0/.test(c.after ?? '') ? 'inferred' : 'checked');
});

// ---- areas -----------------------------------------------------------------------------------------------

test('areas: the first folders of the files a note names, else none; the wiki area whose hub reads most like the note; worked out again when the areas change', async () => {
  useFakeEmbedder();
  const now = Date.now();
  const a = add(R, 'The store module keeps the entries in SQLite.');
  const b = add(R, 'Translations live in the web dictionaries.');
  const c = add(R, 'A note with no files named.');
  db.prepare('insert into memory_anchors (entry, path) values (?, ?)').run(a.id, 'server/memory/store.ts');
  db.prepare('insert into memory_anchors (entry, path) values (?, ?)').run(b.id, 'web/src/i18n/de.json');
  await giveAreas(db, now, { wiki: () => null });
  assert.deepEqual([a, b, c].map((e) => store.getEntry(db, e.id)!.area), ['server/memory', 'web/src', undefined]);
  assert.equal(areaOf('web/src/i18n/de.json'), 'web/src');
  // With a wiki: the area whose hub's passages are most alike (at least 0.30), else the folders.
  const wikiNote = add(R, 'Sessions and their processes keep running after the server restarts, with their terminals attached.');
  const stray = add(R, 'Zebras graze quietly beside the lake.');
  await backfill(db);
  let wiki: WikiAreas | null = {
    sig: 'one',
    areas: [
      { name: 'Sessions and their processes', passages: ['Sessions and their processes keep running after the server restarts, with their terminals attached.'] },
      { name: 'Search and ranking', passages: ['Ranking of results by words and by meaning fused by rank.'] },
    ],
  };
  await giveAreas(db, now, { wiki: () => wiki });
  assert.equal(store.getEntry(db, wikiNote.id)!.area, 'Sessions and their processes');
  assert.equal(store.getEntry(db, stray.id)!.area, undefined, 'no hub alike enough: no area');
  assert.equal(store.getEntry(db, a.id)!.area, 'server/memory', 'no hub alike enough: the folders of its file');
  // The same areas again: only notes without one are looked at.
  store.setAreas(db, [{ id: b.id, area: 'Chosen by hand' }]);
  await giveAreas(db, now, { wiki: () => wiki });
  assert.equal(store.getEntry(db, b.id)!.area, 'Chosen by hand');
  // The wiki's areas changed: every note's area is worked out again.
  wiki = { sig: 'two', areas: [{ name: 'Elsewhere', passages: ['Something about elsewhere entirely different.'] }] };
  await giveAreas(db, now, { wiki: () => wiki });
  assert.equal(store.getEntry(db, b.id)!.area, 'web/src');
  assert.equal(store.getEntry(db, wikiNote.id)!.area, undefined);
});

// ---- the whole tidy-up ----------------------------------------------------------------------------------

test('tidy-up: types, then archives old events, folds, dissolves, gives areas; every change can be undone; a failing step leaves the others', async () => {
  useFakeEmbedder();
  const now = Date.now();
  const ev = add(R, 'The shop 0.9 release went out.', { at: now - 30 * DAY });
  const g = group();
  for (const e of g) db.prepare('update memory_entries set type = null where id = ?').run(e.id);
  store.setLinks(db, store.addEntry(db, { ...R, kind: 'topic', text: 'Dead topic' }, { source: 'auto' }).id, [g[0].id, g[1].id]);
  await backfill(db);
  const good = `Shipping Hydor live: run \`npm run build\` only in /tmp/build, copy dist with rsync without --delete into dist/web, 3 files at a time, restart with \`sudo -n systemctl restart web-agent.service\`, wait 10 seconds, check /api/health answers 200.`;
  const ask: Ask = async ({ system, prompt }) => {
    if (system.startsWith('You sort the notes')) return { types: [...prompt.matchAll(/^\[(\d+)\] .*?(release|ship)/gim)].map((m) => ({ id: Number(m[1]), type: /release/i.test(m[2]) ? 'event' : 'rule' })) };
    if (system.startsWith('You keep the memory of Hydor short')) return { folds: [{ group: 1, one: true, type: 'rule', text: good }] };
    return {};
  };
  const r = await tidy(db, ask, now);
  assert.equal(r.error, undefined);
  assert.equal(r.upkeepError, undefined, r.upkeepError);
  assert.equal(store.getEntry(db, ev.id)!.status, 'archived', 'typed as an event, then archived: it is old');
  const added = r.changes.find((c) => c.action === 'added' && c.why?.startsWith('Folds'))!;
  assert.ok(added, 'a runbook');
  assert.ok(g.every((e) => store.getEntry(db, e.id)!.status === 'archived'));
  assert.equal(store.entries(db, { kinds: ['topic'] }).length, 0, 'the topic with two notes left is gone');
  assert.ok(r.changes.some((c) => c.action === 'deleted' && c.why === 'Fewer than three notes left'));
  // Undo each kind.
  const idx = (f: (c: MemoryChange) => boolean | undefined) => r.changes.findIndex((c) => !!f(c));
  undoTidy(db, idx((c) => c.action === 'added' && c.why?.startsWith('Folds')));
  assert.equal(store.getEntry(db, added.entry)!.status, 'deleted');
  undoTidy(db, idx((c) => c.action === 'archived' && c.entry === g[0].id));
  assert.equal(store.getEntry(db, g[0].id)!.status, 'active');
  undoTidy(db, idx((c) => c.action === 'archived' && c.entry === ev.id));
  assert.equal(store.getEntry(db, ev.id)!.status, 'active');
  undoTidy(db, idx((c) => c.action === 'typed' && c.entry === ev.id));
  assert.equal(store.getEntry(db, ev.id)!.type, undefined);
  undoTidy(db, idx((c) => c.action === 'deleted' && c.why === 'Fewer than three notes left'));
  assert.equal(store.entries(db, { kinds: ['topic'] }).length, 1);
  // A step that fails does not stop the others.
  const broken: Ask = async ({ system }) => {
    if (system.startsWith('You sort the notes')) throw new Error('no answer');
    return {};
  };
  const r2 = await tidy(db, broken, now + 1000);
  assert.match(r2.upkeepError ?? '', /typing notes: no answer/);
  assert.equal(r2.error, undefined);
});

// ---- run -------------------------------------------------------------------------------------------------

for (const [name, fn] of tests) {
  store.clearAll(db);
  setEmbedderForTests(null);
  vec.dropVectorCache(db);
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n     ${(e as Error).stack?.split('\n').slice(0, 5).join('\n     ')}`);
  }
}
setEmbedderForTests(null);
db.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
