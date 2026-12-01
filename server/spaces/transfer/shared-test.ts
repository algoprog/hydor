// Script tests for telling whether a folder here is the one another machine has: the mark put in it (a new file of a fixed kind
// of name, never over or through anything, gone again whatever happens), looked for in a folder or among those this machine
// knows, and the project of it joined or made. Build and run with a scratch folder:
//   OUTDIR=dist/dev-hub node scripts/build-server.mjs server/spaces/transfer/shared-test.ts
//   HOME=/tmp/hub-home DATA_DIR=/tmp/hub-data node dist/dev-hub/shared-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { saveAssistant } from '../../assistants/store.ts';
import { openDb } from '../../db.ts';
import type { Deps } from '../../features/types.ts';
import { spaceSwitches } from '../../skillpack/spaceSkills.ts';
import { allSpaces, createSpace, spaceById } from '../index.ts';
import { endpointOf, Unreachable, useTransferClients, useTransferMachines } from './endpoints.ts';
import { isTemporary } from './safe.ts';
import { ignoredChange } from './peer-watch.ts';
import { checkedJoined, checkedLook, checkedPut, dropMark, joinShared, lookMark, MARK_KEPT_MS, MARK_STALE_MS, newMark, NOT_SAME, projectOf, putMark } from './shared.ts';
import { setSyncMark } from './sync-endpoint.ts';
import { walk } from './walk.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/') || !process.env.HOME?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… and HOME=/tmp/… so nothing touches real data.');
  process.exit(2);
}
fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
fs.mkdirSync(process.env.DATA_DIR, { recursive: true });

const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-shared-test-')));
const db = openDb(path.join(tmp, 'test.db'));
const told: any[] = [];
const d = { db, broadcast: (e: any) => told.push(e), sessions: { queueSummary() {} } } as unknown as Deps;

let passed = 0;
const tests: [string, () => Promise<void>][] = [];
const test = (name: string, fn: () => Promise<void>) => tests.push([name, fn]);
const dir = (name: string) => {
  const p = path.join(tmp, name);
  fs.mkdirSync(p, { recursive: true });
  return p;
};
const marksIn = (p: string) => fs.readdirSync(p).filter((n) => n.startsWith('.hydor-sync-shared-'));
const status = (want: number, words: RegExp) => (e: any) => e.status === want && words.test(e.message);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One folder through two paths, as two machines see it. */
const real = dir('volume2/dev/shop');
dir('Volumes');
const seen = path.join(tmp, 'Volumes', 'shop');
fs.symlinkSync(real, seen);
fs.writeFileSync(path.join(real, 'index.html'), 'hi');

test('a mark: a name that walks and watchers leave out, a text nobody can guess, readable by everyone, and gone when it is dropped', async () => {
  const m = newMark();
  assert.match(m.name, /^\.hydor-sync-shared-[a-f0-9]{16}$/);
  assert.match(m.text, /^[a-f0-9]{32}$/);
  assert.notEqual(newMark().text, m.text);
  assert.ok(isTemporary(m.name) && ignoredChange(m.name) && ignoredChange(`sub/${m.name}`));
  const umask = process.umask(0o077);
  try {
    assert.deepEqual(await putMark(real, m.name, m.text), { put: true });
  } finally {
    process.umask(umask);
  }
  const f = path.join(real, m.name);
  assert.equal(fs.readFileSync(f, 'utf8'), m.text);
  assert.equal(fs.statSync(f).mode & 0o777, 0o644, 'whatever the umask');
  assert.deepEqual((await walk(real, { mode: 'sync' })).files.map((x) => x.path), ['index.html']);
  assert.deepEqual((await walk(real)).files.map((x) => x.path), ['index.html'], 'nor does a copy carry it');
  await dropMark(real, m.name);
  assert.deepEqual(marksIn(real), []);
  await dropMark(real, m.name); // already gone
  await dropMark(path.join(tmp, 'not-there'), m.name);
});

test('names, texts and folders that are not are refused, and write nothing', async () => {
  const m = newMark();
  for (const name of ['', 'x', '.hydor-sync-shared-', `../${m.name}`, `${m.name}/x`, `${m.name}x`, '.hydor-sync-shared-ABCDEF0123456789', '.hydor-sync-abc', 5, null, undefined]) {
    await assert.rejects(putMark(real, name, m.text), status(400, /name/));
    await assert.rejects(dropMark(real, name), status(400, /name/));
    await assert.rejects(lookMark(d, { name: name as string, text: m.text, folder: real }), status(400, /name/));
  }
  for (const text of ['', 'x', 'g'.repeat(32), `${m.text}0`, 5, null]) await assert.rejects(putMark(real, m.name, text), status(400, /text/));
  for (const folder of ['', 'relative/x', './x', 5, null, undefined, `/${'x'.repeat(5000)}`, '/tmp/a\0b']) await assert.rejects(putMark(folder, m.name, m.text), status(400, /folder/));
  await assert.rejects(lookMark(d, { ...m, folder: 'relative' }), status(400, /folder/));
  await assert.rejects(lookMark(d, { ...m, hint: 5 as never }), status(400, /hint/));
  assert.deepEqual(fs.readdirSync(real), ['index.html']);
});

test('never over or through anything: a file or a link of that name stays, a drop takes only a mark', async () => {
  const m = newMark();
  const f = path.join(real, m.name);
  const victim = path.join(tmp, 'victim.txt');
  fs.writeFileSync(victim, 'mine');
  fs.symlinkSync(victim, f);
  await assert.rejects(putMark(real, m.name, m.text), status(409, /already/));
  await dropMark(real, m.name);
  assert.ok(fs.lstatSync(f).isSymbolicLink());
  fs.unlinkSync(f);
  // A link to nothing is not written through either.
  fs.symlinkSync(path.join(tmp, 'made-by-link.txt'), f);
  await assert.rejects(putMark(real, m.name, m.text), status(409, /already/));
  assert.ok(!fs.existsSync(path.join(tmp, 'made-by-link.txt')));
  // Nor is a mark found behind one.
  fs.writeFileSync(path.join(tmp, 'elsewhere'), m.text);
  fs.unlinkSync(f);
  fs.symlinkSync(path.join(tmp, 'elsewhere'), f);
  assert.equal((await lookMark(d, { ...m, folder: real }, { lookMs: 0 })).same, false);
  fs.unlinkSync(f);
  // A file that is no mark, a folder.
  fs.writeFileSync(f, 'x'.repeat(5000));
  await dropMark(real, m.name);
  assert.equal(fs.statSync(f).size, 5000);
  fs.unlinkSync(f);
  fs.mkdirSync(f);
  await dropMark(real, m.name);
  assert.ok(fs.statSync(f).isDirectory());
  fs.rmdirSync(f);
  assert.equal(fs.readFileSync(victim, 'utf8'), 'mine');
});

test('a folder that is not there, and one nothing can be written in', async () => {
  const m = newMark();
  assert.deepEqual(await putMark(path.join(tmp, 'nope'), m.name, m.text), { put: false, why: 'missing' });
  assert.deepEqual(await putMark(path.join(real, 'index.html'), m.name, m.text), { put: false, why: 'missing' }, 'a file is no folder');
  const ro = dir('read-only');
  fs.chmodSync(ro, 0o555);
  try {
    if (process.getuid?.() !== 0) assert.deepEqual(await putMark(ro, m.name, m.text), { put: false, why: 'readonly' });
    assert.deepEqual(fs.readdirSync(ro), []);
  } finally {
    fs.chmodSync(ro, 0o755);
  }
});

test('the same folder through another path is; another one of its name is not; none at that path is said', async () => {
  const m = newMark();
  await putMark(real, m.name, m.text);
  assert.deepEqual(await lookMark(d, { ...m, folder: `${seen}/` }), { folder: seen, exists: true, same: true });
  const other = dir('copy/shop');
  fs.writeFileSync(path.join(other, 'index.html'), 'hi');
  const t0 = Date.now();
  assert.deepEqual(await lookMark(d, { ...m, folder: other }, { lookMs: 1200 }), { folder: other, exists: true, same: false });
  assert.ok(Date.now() - t0 >= 1200, 'a network drive may show it late: it is looked for again');
  assert.deepEqual(await lookMark(d, { ...m, folder: path.join(tmp, 'nope') }), { folder: path.join(tmp, 'nope'), exists: false, same: false });
  // The right name with another text (one machine's mark is never taken for another's).
  fs.writeFileSync(path.join(other, m.name), newMark().text);
  assert.equal((await lookMark(d, { ...m, folder: other }, { lookMs: 0 })).same, false);
  fs.writeFileSync(path.join(other, m.name), m.text.slice(0, 31));
  assert.equal((await lookMark(d, { ...m, folder: other }, { lookMs: 0 })).same, false);
  fs.unlinkSync(path.join(other, m.name));
  await dropMark(real, m.name);
});

test('a file that shows up late is found, at the first look that sees it', async () => {
  const m = newMark();
  setTimeout(() => void putMark(real, m.name, m.text), 1300);
  const t0 = Date.now();
  const look = await lookMark(d, { ...m, folder: seen });
  assert.equal(look.same, true);
  assert.ok(Date.now() - t0 < 3000);
  await dropMark(real, m.name);
});

test('a mark goes by itself after a minute, and one a machine left behind when it is next looked for; never the one that is looked for', async () => {
  const m = newMark();
  const realTimeout = globalThis.setTimeout;
  let later: (() => void) | null = null;
  globalThis.setTimeout = ((fn: () => void, ms: number, ...a: unknown[]) => {
    if (ms === MARK_KEPT_MS) {
      later = fn;
      return realTimeout(() => {}, 0);
    }
    return realTimeout(fn, ms, ...a);
  }) as typeof setTimeout;
  try {
    await putMark(real, m.name, m.text);
  } finally {
    globalThis.setTimeout = realTimeout;
  }
  assert.ok(later, 'timed');
  (later as () => void)();
  await sleep(100);
  assert.deepEqual(marksIn(real), []);
  // Left behind by a machine that stopped: an hour old.
  const old = newMark();
  const stale = path.join(real, old.name);
  fs.writeFileSync(stale, old.text);
  const then = (Date.now() - MARK_STALE_MS - 60_000) / 1000;
  fs.utimesSync(stale, then, then);
  // One whose time is off because the other machine's clock is: it is the one looked for, and stays.
  assert.equal((await lookMark(d, { ...old, folder: seen })).same, true);
  assert.deepEqual(marksIn(real), [old.name]);
  const fresh = newMark();
  fs.writeFileSync(path.join(real, fresh.name), fresh.text);
  // Names that are not marks, and what only has the name, stay.
  fs.writeFileSync(path.join(real, '.hydor-sync-shared-mine'), 'x');
  fs.writeFileSync(path.join(real, newMark().name), 'x'.repeat(100));
  fs.utimesSync(path.join(real, '.hydor-sync-shared-mine'), then, then);
  for (const n of marksIn(real)) if (fs.statSync(path.join(real, n)).size === 100) fs.utimesSync(path.join(real, n), then, then);
  await lookMark(d, { ...newMark(), folder: seen }, { lookMs: 0 });
  assert.equal(marksIn(real).includes(old.name), false, 'the old one went');
  assert.equal(marksIn(real).includes(fresh.name), true, 'one of now stays');
  assert.equal(marksIn(real).length, 3);
  for (const n of marksIn(real)) fs.unlinkSync(path.join(real, n));
});

test('looked for by itself: the project\'s own folder, its other folders, where sessions worked; a folder of the same name that is another one is not it', async () => {
  const m = newMark();
  await putMark(real, m.name, m.text);
  const look = () => lookMark(d, { ...m, hint: 'shop' });
  assert.deepEqual(await look(), { folder: null, exists: false, same: false }, 'nothing is known yet');
  // Where a session worked lately (through the other path), beside one of the same name that is another folder.
  const other = dir('copy/shop');
  db.prepare("insert into sessions (key, agent, id, path, cwd, hidden, updated_at) values ('claude:1', 'claude', '1', 'x', ?, 0, 5), ('claude:2', 'claude', '2', 'y', ?, 0, 9)").run(seen, other);
  assert.deepEqual(await look(), { folder: seen, exists: true, same: true });
  // Another folder of a project: before that.
  const home = dir('work/main');
  const p1 = createSpace(db, { name: 'Main', folder: home, folders: [path.join(tmp, 'volume2/dev/shop')], wikiMemory: false });
  assert.deepEqual(await look(), { folder: real, exists: true, same: true }, 'it is no project of its own');
  // A project's own folder: before the others, and it is said.
  const p2 = createSpace(db, { name: 'Shop', folder: seen, wikiMemory: false });
  assert.deepEqual(await look(), { folder: seen, exists: true, same: true, project: { id: p2.id, name: 'Shop' } });
  setSyncMark(d, p2.id, { link: 'l', by: { id: 'm', name: 'desk' }, peer: { name: 'desk', project: 'sp', projectName: 'Shop' }, state: 'ok' });
  assert.deepEqual((await look()).project, { id: p2.id, name: 'Shop', synced: 'desk' });
  setSyncMark(d, p2.id, null);
  // A folder that is gone among them does no harm, nor a group.
  createSpace(db, { name: 'Group', members: [p1.id, p2.id], folder: real });
  db.prepare("insert into sessions (key, agent, id, path, cwd, hidden, updated_at) values ('claude:3', 'claude', '3', 'z', '/not/there', 0, 99)").run();
  assert.deepEqual((await look()).project, { id: p2.id, name: 'Shop' });
  await dropMark(real, m.name);
  assert.deepEqual(await look(), { folder: null, exists: false, same: false });
});

test('the project of a folder: by its path, or where it really is; one not kept in sync before one that is', async () => {
  const shop = allSpaces(db).find((s) => s.name === 'Shop')!;
  assert.equal((await projectOf(db, seen))!.id, shop.id);
  assert.equal((await projectOf(db, real))!.id, shop.id, 'through where it really is');
  assert.equal(await projectOf(db, dir('copy/shop')), null);
  assert.equal(await projectOf(db, path.join(tmp, 'nope')), null);
  const second = createSpace(db, { name: 'Shop again', folder: seen, wikiMemory: false });
  setSyncMark(d, shop.id, { link: 'l', by: { id: 'm', name: 'desk' }, peer: { name: 'desk', project: 'sp', projectName: 'Shop' }, state: 'ok' });
  assert.equal((await projectOf(db, seen))!.id, second.id);
  setSyncMark(d, shop.id, null);
  db.prepare('delete from spaces where id = ?').run(second.id);
});

test('joining: the project that is there joins as it is; a found one is the person\'s now; one kept in sync, another folder and none are refused in words', async () => {
  const m = newMark();
  const details = { name: 'Their shop', color: 'teal', description: 'of theirs' };
  const shop = allSpaces(db).find((s) => s.name === 'Shop')!;
  await assert.rejects(joinShared(d, { ...m, folder: path.join(tmp, 'nope'), details }), status(409, /^There is no folder at .*nope$/));
  await putMark(real, m.name, m.text);
  const n = allSpaces(db).length;
  db.prepare("update spaces set data = json_set(data, '$.found', json('[\"claude\"]')) where id = ?").run(shop.id);
  told.length = 0;
  assert.deepEqual(await joinShared(d, { ...m, folder: real, details }), { project: { id: shop.id, name: 'Shop', folder: seen }, made: false });
  assert.deepEqual([spaceById(db, shop.id)!.found, spaceById(db, shop.id)!.description, allSpaces(db).length], [undefined, undefined, n]);
  assert.ok(told.some((t) => t.id === 'spaces'));
  setSyncMark(d, shop.id, { link: 'l', by: { id: 'm', name: 'desk' }, peer: { name: 'desk', project: 'sp', projectName: 'Shop' }, state: 'ok' });
  await assert.rejects(joinShared(d, { ...m, folder: real, details }), status(409, /^“Shop” is kept in sync with desk already: stop that there first$/));
  await assert.rejects(joinShared(d, { ...newMark(), folder: real, details } as never).then(() => {}), status(409, new RegExp(NOT_SAME)));
  assert.equal(allSpaces(db).length, n);
  db.prepare('delete from spaces where id = ?').run(shop.id);
  await dropMark(real, m.name);
});

test('joining makes a project of the folder, with the other\'s details and settings; an agent of the other machine is not taken for one here', async () => {
  const m = newMark();
  await putMark(real, m.name, m.text);
  // (Made by hand there before: the group with that folder is none.)
  const details = { name: 'Their shop', color: 'teal', description: 'of theirs', instructions: 'Be kind.' };
  const settings = { assistant: 'researcher', sharedKnowledge: false, wikiMemory: true, wikiDocumentLimit: 9, memoryShared: false, switches: { tidy: false, 'claude:pdf:read': true, '../bad': true } as never };
  told.length = 0;
  const r = await joinShared(d, { ...m, folder: seen, details, settings });
  assert.equal(r.made, true);
  const s = spaceById(db, r.project.id)!;
  assert.deepEqual([s.name, s.color, s.description, s.instructions, s.folder, s.assistant, s.sharedKnowledge, s.wikiMemory, s.wikiDocumentLimit, s.memoryShared], ['Their shop', 'teal', 'of theirs', 'Be kind.', seen, 'researcher', false, true, 9, false]);
  assert.deepEqual(spaceSwitches(db, s.id), { 'claude:pdf:read': true, tidy: false });
  assert.ok(told.some((t) => t.id === 'spaces'));
  assert.equal(s.sync, undefined, 'the hub marks it');
  // Asked again, as when the answer was lost: it joins, no second one is made.
  assert.deepEqual(await joinShared(d, { ...m, folder: real, details, settings }), { project: { id: s.id, name: 'Their shop', folder: seen }, made: false });
  db.prepare('delete from spaces where id = ?').run(s.id);
  // What is not details, or not settings; an agent id that happens to be one here.
  for (const bad of [undefined, null, {}, { name: '' }, { name: 5 }]) await assert.rejects(joinShared(d, { ...m, folder: seen, details: bad as never }), status(400, /details/));
  const mine = saveAssistant(db, { name: 'Mine', instructions: 'i' });
  const r2 = await joinShared(d, { ...m, folder: seen, details: { name: 'X', color: 'no such colour' }, settings: { assistant: mine.id, wikiDocumentLimit: -5, sharedKnowledge: 'x' as never, switches: 'x' as never } });
  const s2 = spaceById(db, r2.project.id)!;
  assert.deepEqual([s2.assistant, s2.wikiDocumentLimit, s2.sharedKnowledge, s2.color], [undefined, undefined, undefined, 'blue']);
  db.prepare('delete from spaces where id = ?').run(s2.id);
  await dropMark(real, m.name);
});

test('two asked to join at once make one project', async () => {
  const m = newMark();
  await putMark(real, m.name, m.text);
  const n = allSpaces(db).length;
  const [x, y] = await Promise.all([1, 2].map(() => joinShared(d, { ...m, folder: seen, details: { name: 'Once', color: 'red' } })));
  assert.equal(x.project.id, y.project.id);
  assert.equal(allSpaces(db).length, n + 1);
  await dropMark(real, m.name);
});

test('what another machine answers is checked', () => {
  assert.deepEqual(checkedPut({ put: true, x: 1 }), { put: true });
  assert.deepEqual(checkedPut({ put: false, why: 'missing' }), { put: false, why: 'missing' });
  assert.deepEqual(checkedPut({ put: false, why: 'evil' }), { put: false, why: 'readonly' });
  for (const bad of [null, undefined, 5, {}, { put: 'yes' }]) assert.equal(checkedPut(bad), null);
  assert.deepEqual(checkedLook({ folder: '/x', exists: true, same: true, project: { id: 'sp', name: 'P', synced: 'desk', more: 1 } }), { folder: '/x', exists: true, same: true, project: { id: 'sp', name: 'P', synced: 'desk' } });
  assert.deepEqual(checkedLook({ folder: '/x', exists: true, same: false, project: { id: 'sp', name: 'P' } }), { folder: '/x', exists: true, same: false });
  assert.deepEqual(checkedLook({ folder: '/x', same: true }), { folder: '/x', exists: true, same: true }, 'a client says no more');
  assert.deepEqual(checkedLook({ folder: 5, exists: true, same: true }), { folder: null, exists: true, same: false }, 'no folder is not the same one');
  for (const bad of [null, {}, { same: 1 }]) assert.equal(checkedLook(bad), null);
  assert.deepEqual(checkedJoined({ project: { id: 'sp', name: 'P', folder: '/x' }, made: true }), { project: { id: 'sp', name: 'P', folder: '/x' }, made: true });
  for (const bad of [null, {}, { project: { id: 'sp', name: 'P' } }, { project: { id: 5, name: 'P', folder: '/x' } }]) assert.equal(checkedJoined(bad), null);
  return Promise.resolve();
});

test('a machine asked over the network: an older Hydor is told about in words, an answer that is none too', async () => {
  let version = '0.128.0';
  let answer: unknown = null;
  const asked: { method: string; url: string; body: any }[] = [];
  const server = http.createServer(async (req, res) => {
    let text = '';
    for await (const c of req) text += c;
    const send = (code: number, v: unknown) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(v));
    if (req.url === '/api/machine') return void send(200, { host: 'nas', version, home: '/h', platform: 'linux', id: 'nas-id' });
    asked.push({ method: req.method!, url: req.url!, body: text ? JSON.parse(text) : undefined });
    if (answer === null) return void send(404, { error: 'Not found' });
    send(200, answer);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  useTransferMachines({ get: (id: string) => ({ def: { name: 'NAS' }, status: { state: 'online' }, request: async (method: string, p: string, headers: http.OutgoingHttpHeaders) => http.request({ port, host: '127.0.0.1', method, path: p, headers }), reason: String, id }) } as never);
  try {
    const m = newMark();
    const nas = endpointOf('nas');
    const old = (e: unknown) => e instanceof Unreachable && e.message === 'NAS runs Hydor 0.128.0: update it there to link a shared folder with it';
    await assert.rejects(nas.putMark('/x', m.name, m.text), old);
    await assert.rejects(nas.lookMark({ ...m, hint: 'x' }), old);
    await assert.rejects(nas.joinShared({ ...m, folder: '/x', details: { name: 'X', color: 'red' } }), old);
    answer = { what: 'ever' };
    for (const call of [nas.putMark('/x', m.name, m.text), nas.lookMark({ ...m }), nas.joinShared({ ...m, folder: '/x', details: { name: 'X', color: 'red' } }), nas.about('sp1')]) await assert.rejects(call, (e: unknown) => e instanceof Unreachable && e.message === 'NAS did not answer as Hydor does');
    answer = { space: { id: 'sp1', name: 'Shop', folder: '/x', members: ['a'], sync: { peer: { name: 'desk' }, shared: true } } };
    assert.deepEqual(await nas.about('sp1'), { id: 'sp1', name: 'Shop', folder: '/x', group: true, sync: { peer: 'desk', shared: true } });
    // A state is asked for without its folder only when said so.
    asked.length = 0;
    await nas.state('sp1', { files: false });
    await nas.state('sp1', { files: true });
    await nas.state('sp1');
    assert.deepEqual(asked.map((x) => x.url), ['/api/projects/sp1/sync/state?files=0', '/api/projects/sp1/sync/state', '/api/projects/sp1/sync/state']);
  } finally {
    server.close();
    useTransferMachines(null as never);
  }
});

test('a machine that uses this one, and does not let this one open it, is asked nothing of its folders and never linked', async () => {
  const calls: unknown[] = [];
  useTransferClients({ get: () => ({ ref: 'c:abcd1234', name: 'Laptop', takes: true, since: 1 }), call: async (...a: unknown[]) => void calls.push(a) } as never);
  const m = newMark();
  const e = endpointOf('c:abcd1234');
  for (const never of [e.lookMark({ ...m, folder: '/h/x' }), e.putMark('/x', m.name, m.text), e.dropMark('/x', m.name), e.joinShared({ ...m, folder: '/x', details: { name: 'X', color: 'red' } }), e.about('sp')]) await assert.rejects(never, (x: unknown) => x instanceof Unreachable);
  assert.equal(calls.length, 0);
  useTransferClients(null as never);
});

test('nothing is left in the folder', async () => {
  assert.deepEqual(fs.readdirSync(real), ['index.html']);
  assert.equal(fs.readFileSync(path.join(real, 'index.html'), 'utf8'), 'hi');
});

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n`, e);
    process.exit(1);
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${passed}/${tests.length} shared tests passed`);
process.exit(0);
