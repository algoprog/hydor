// Checks for what each machine does for another about the skills, plugins and connections kept in step (server/items/endpoint.ts and
// its kinds), run as a script (no test framework): what a machine lists and how two machines that have the same thing get the same
// sig, what it gives (and that no key, sign-in or value of a variable or header is ever in it, looked for in every answer), what
// it takes (every name, path, size and address checked as coming from outside; nothing written outside its place or through a
// link; a skill of yours replaced goes to the Trash with its history; a folder plugin is never overwritten; on or off stays),
// and the routes over real HTTP.
//
//   OUTDIR=dist/dev node scripts/build-server.mjs server/items/endpoint-test.ts
//   HOME=/tmp/hydor-items-home DATA_DIR=/tmp/hydor-items-data node dist/dev/endpoint-test.js     (Run with HOME in a scratch folder)
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import type { MachineItem } from '../../shared/machine-items.ts';
import { AGENT_PLUGINS_SCHEMA } from '../../shared/plugins.ts';
import type { McpEntry, ServerEvent } from '../../shared/types.ts';
import { zipOf } from '../apps/package.ts';
import { HttpError } from '../auth.ts';
import { config } from '../config.ts';
import { appTables, connection, readCred, saveConnection } from '../connections/apps.ts';
import { catalogApp } from '../connections/catalog.ts';
import { vaultTables } from '../connections/vault.ts';
import { signInTables } from '../mcpservers/signin.ts';
import { addMcp } from '../setup.ts';
import { openDb } from '../db.ts';
import type { Deps } from '../features/types.ts';
import { readStore } from '../mcpservers/store.ts';
import { customStore } from '../mcpservers/custom.ts';
import { forgetRead, installedList, installedOne, saveInstalled, setPluginRoots } from '../plugins/store.ts';
import { history } from '../skillpack/history.ts';
import { folders, setFolders, setOffSkills } from '../skillpack/library.ts';
import type { SessionManager } from '../sessions.ts';
import { sha } from './common.ts';
import { setConnectionTester } from './connections.ts';
import { itemsEndpoint, giveItem, listItems, takeItem } from './endpoint.ts';
import { argsHoldKey, setMcpIo, urlHoldsKey } from './mcp.ts';

const scratched = (p?: string) => !!p && [p, fs.existsSync(p) ? fs.realpathSync(p) : p].some((x) => x.startsWith(os.tmpdir() + path.sep) || x.startsWith(fs.realpathSync(os.tmpdir()) + path.sep));
if (!scratched(process.env.DATA_DIR) || !scratched(process.env.HOME)) {
  console.error('Run with DATA_DIR and HOME in scratch folders under the temporary folder, so nothing touches real data.');
  process.exit(2);
}
// No program of the user's own is run: Codex and Claude Code are stand-ins that fail at once.
config.codexBin = '/bin/false';
config.claudeBin = '/bin/false';

let passed = 0;
const failures: string[] = [];
async function test(name: string, fn: () => unknown) {
  try {
    await fn();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`  FAIL ${name}\n       ${(e as Error).stack?.split('\n').slice(0, 6).join('\n       ')}`);
  }
}

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-items-'));
const write = (file: string, text: string | Buffer, mode?: number) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, mode ? { mode } : undefined);
};
const json = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`;
const skillMd = (name: string, body = 'Steps to follow when this applies, one after another, with care.\n') => `---\nname: ${name}\ndescription: Use when testing the ${name} skill.\n---\n\n# ${name}\n\n${body}`;
const B64 = (s: string | Buffer) => Buffer.from(s).toString('base64');

// ---- the machine ---------------------------------------------------------------------------------------------------

const LEARNED = path.join(root, 'learned');
setFolders({ bundled: path.join(root, 'bundled'), learned: LEARNED, view: path.join(root, 'view', 'hydor') });
write(path.join(root, 'bundled', 'research', 'SKILL.md'), skillMd('research'));
const BUILTIN = path.join(root, 'plugins-builtin');
setPluginRoots({ builtin: BUILTIN, base: path.join(root, 'plugins'), launcher: path.join(root, 'launch.js') });
const manifest = (name: string, extra: Record<string, unknown> = {}) => json({ $schema: AGENT_PLUGINS_SCHEMA, name, version: '1.0.0', description: `The ${name} plugin`, ...extra });
write(path.join(BUILTIN, 'base-tools', 'plugin.json'), manifest('base-tools'));
write(path.join(BUILTIN, 'base-tools', 'skills', 'base-guide', 'SKILL.md'), skillMd('base-guide'));

const db = openDb(path.join(root, 'test.db'));
vaultTables(db);
appTables(db);
signInTables(db);
const events: ServerEvent[] = [];
const app = Fastify({ bodyLimit: 100 << 20 });
app.setErrorHandler((err: Error & { statusCode?: number }, _req, reply) => {
  reply.code(err instanceof HttpError ? err.status : (err.statusCode ?? 500)).send({ error: err.message || 'Error' });
});
const deps: Deps = { app, db, sessions: new EventEmitter() as unknown as SessionManager, scheduler: null as never, models: null as never, broadcast: (e) => events.push(e), toSubscribers: () => {}, publicBase: () => 'https://agent.example' };
itemsEndpoint.routes!(deps);
const ctx = { db, broadcast: (e: ServerEvent) => events.push(e) };
const tested: string[] = [];
setConnectionTester((_c, id) => void tested.push(id));

/** What a call answered, and with what status. */
const http = async (method: 'GET' | 'PUT', url: string, payload?: unknown) => {
  const r = await app.inject({ method, url, payload: payload as never });
  const body = r.headers['content-type']?.toString().includes('json') ? r.json() : r.payload;
  return { status: r.statusCode, body: body as any };
};
const refuses = async (p: Promise<unknown>, status: number, re?: RegExp) => {
  try {
    await p;
  } catch (e) {
    assert.ok(e instanceof HttpError, `an HttpError, not ${String(e)}`);
    assert.equal((e as HttpError).status, status, (e as Error).message);
    if (re) assert.match((e as Error).message, re);
    return;
  }
  assert.fail('it should have been refused');
};
const one = async (kind: MachineItem['kind'], id: string) => (await listItems(ctx)).items.find((i) => i.kind === kind && i.id === id);
/** Every file under a folder (links as they are, not followed), as a sorted list. */
const treeOf = (dir: string): string[] => {
  const out: string[] = [];
  const go = (d: string, rel: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      out.push(r);
      if (e.isDirectory()) go(path.join(d, e.name), r);
    }
  };
  if (fs.existsSync(dir)) go(dir, '');
  return out.sort();
};

// What would be a secret if it left: looked for in everything a machine says about itself.
const SECRETS = ['KEY-live-9f8e7d6c5b4a3f2e1d0c', 'SECRET-field-value-5521', 'env-value-hunter2-xyz', 'header-value-Tr0ub4dor-3', 'oauth-access-token-aaBBcc112233'];
const everythingSaid: string[] = [];
const said = (v: unknown) => everythingSaid.push(typeof v === 'string' ? v : JSON.stringify(v));

console.log('skills');

const own = (name: string) => path.join(LEARNED, name);
write(own('trip-notes'), '');
fs.rmSync(own('trip-notes'), { recursive: true });
write(path.join(own('trip-notes'), 'SKILL.md'), skillMd('trip-notes', 'Plan a trip: ask the dates, the budget and who is going, then list the days.\n'));
write(path.join(own('trip-notes'), 'references', 'packing.md'), '# Packing\n\nA list of what to take.\n');
write(path.join(own('trip-notes'), 'scripts', 'run.sh'), '#!/bin/sh\necho hi\n', 0o755);

await test('lists the skills of the library that are the user’s own, and no others', async () => {
  const items = (await listItems(ctx)).items.filter((i) => i.kind === 'skill');
  assert.deepEqual(
    items.map((i) => i.id),
    ['trip-notes'],
    'the built-in research skill is not listed',
  );
  const s = items[0];
  assert.equal(s.title, 'trip-notes');
  assert.match(s.detail ?? '', /testing the trip-notes/);
  assert.ok(s.sig && s.at && s.at > 0 && s.on === true && !s.stays);
  said(items);
});

await test('the same files give the same sig on another machine, a changed byte or the executable bit another', async () => {
  const a = (await one('skill', 'trip-notes'))!.sig;
  // The same skill as a second copy (another folder as a second machine's would be).
  const copy = path.join(root, 'copy', 'trip-notes');
  fs.cpSync(own('trip-notes'), copy, { recursive: true });
  const dir = folders().learned;
  setFolders({ ...folders(), learned: path.join(root, 'copy') });
  assert.equal((await one('skill', 'trip-notes'))!.sig, a);
  write(path.join(copy, 'references', 'packing.md'), '# Packing\n\nA list of what to take!\n');
  assert.notEqual((await one('skill', 'trip-notes'))!.sig, a);
  write(path.join(copy, 'references', 'packing.md'), '# Packing\n\nA list of what to take.\n');
  assert.equal((await one('skill', 'trip-notes'))!.sig, a);
  fs.chmodSync(path.join(copy, 'scripts', 'run.sh'), 0o644);
  assert.notEqual((await one('skill', 'trip-notes'))!.sig, a, 'the executable bit is part of it');
  setFolders({ ...folders(), learned: dir });
});

await test('temporary and system files and links are left out, and never followed', async () => {
  const before = (await one('skill', 'trip-notes'))!.sig;
  write(path.join(own('trip-notes'), '.DS_Store'), 'x');
  write(path.join(own('trip-notes'), 'references', 'notes.md.tmp'), 'x');
  write(path.join(own('trip-notes'), '._packing.md'), 'x');
  write(path.join(own('trip-notes'), '.git', 'HEAD'), 'ref');
  const outside = path.join(root, 'outside.txt');
  write(outside, 'not part of the skill');
  fs.symlinkSync(outside, path.join(own('trip-notes'), 'link.txt'));
  fs.symlinkSync(path.join(root, 'bundled'), path.join(own('trip-notes'), 'linked-folder'));
  assert.equal((await one('skill', 'trip-notes'))!.sig, before);
  const given = (await giveItem(ctx, 'skill', 'trip-notes')).item as { files: { path: string }[] };
  assert.deepEqual(given.files.map((f) => f.path).sort(), ['SKILL.md', 'references/packing.md', 'scripts/run.sh']);
  for (const n of ['.DS_Store', 'references/notes.md.tmp', '._packing.md', '.git/HEAD', 'link.txt', 'linked-folder']) fs.rmSync(path.join(own('trip-notes'), n), { recursive: true, force: true });
});

await test('gives its files whole, with whether each runs', async () => {
  const r = await http('GET', '/api/items/skill/trip-notes');
  assert.equal(r.status, 200);
  const files = r.body.item.files as { path: string; data: string; exec: boolean }[];
  const run = files.find((f) => f.path === 'scripts/run.sh')!;
  assert.equal(Buffer.from(run.data, 'base64').toString(), '#!/bin/sh\necho hi\n');
  assert.equal(run.exec, true);
  assert.equal(files.find((f) => f.path === 'SKILL.md')!.exec, false);
  said(r.body);
});

await test('a skill that is too big, or holds a key, is not given and says why', async () => {
  write(path.join(own('big-one'), 'SKILL.md'), skillMd('big-one'));
  for (let i = 0; i < 201; i++) write(path.join(own('big-one'), 'f', `${i}.txt`), 'x');
  assert.match((await one('skill', 'big-one'))!.stays ?? '', /Too big to keep in step/);
  await refuses(giveItem(ctx, 'skill', 'big-one') as Promise<unknown>, 409, /Too big/);
  write(path.join(own('heavy'), 'SKILL.md'), skillMd('heavy'));
  write(path.join(own('heavy'), 'data.bin'), Buffer.alloc(5 << 20, 7));
  assert.match((await one('skill', 'heavy'))!.stays ?? '', /Too big/);
  write(path.join(own('keyed'), 'SKILL.md'), skillMd('keyed'));
  write(path.join(own('keyed'), 'scripts', 'go.sh'), `export OPENAI_API_KEY="${SECRETS[0]}"\n`);
  assert.match((await one('skill', 'keyed'))!.stays ?? '', /key or a password/);
  await refuses(giveItem(ctx, 'skill', 'keyed') as Promise<unknown>, 409, /key or a password/);
  for (const n of ['big-one', 'heavy', 'keyed']) fs.rmSync(own(n), { recursive: true, force: true });
});

await test('a skill that is off is listed as off; one that is not there gives a 404', async () => {
  setOffSkills(['trip-notes']);
  assert.equal((await one('skill', 'trip-notes'))!.on, false);
  setOffSkills([]);
  await refuses(giveItem(ctx, 'skill', 'nothing-here') as Promise<unknown>, 404);
  await refuses(giveItem(ctx, 'skill', 'research') as Promise<unknown>, 404);
  const r = await http('GET', '/api/items/skill/research');
  assert.equal(r.status, 404, 'a built-in skill is not the user’s own');
});

/** A skill as another machine would send it. */
const gift = (files: Record<string, string | { data: Buffer; exec?: boolean }>) => ({
  files: Object.entries(files).map(([p, v]) => ({ path: p, data: B64(typeof v === 'string' ? v : v.data), exec: typeof v === 'string' ? false : !!v.exec })),
});

await test('takes a new skill: its files, the executable bit, the view, the history, the pages told', async () => {
  const text = skillMd('from-nas', 'Use this when the NAS sends it over; check the steps and do them in order.\n');
  const r = await takeItem(ctx, 'skill', 'from-nas', gift({ 'SKILL.md': text, 'scripts/go.sh': { data: Buffer.from('#!/bin/sh\n'), exec: true }, 'a/b/c.md': 'deep\n' }));
  assert.ok(r.ok && r.sig);
  assert.equal(fs.readFileSync(path.join(own('from-nas'), 'SKILL.md'), 'utf8'), text);
  assert.ok((fs.statSync(path.join(own('from-nas'), 'scripts', 'go.sh')).mode & 0o111) !== 0);
  assert.equal(fs.readFileSync(path.join(own('from-nas'), 'a', 'b', 'c.md'), 'utf8'), 'deep\n');
  assert.equal(r.sig, (await one('skill', 'from-nas'))!.sig, 'what it says it is now is what it lists');
  assert.ok(fs.existsSync(path.join(root, 'view', 'hydor', 'skills', 'from-nas')), 'agents get it');
  assert.equal(history(db, 'from-nas')[0].action, 'create');
  assert.ok(events.some((e) => e.t === 'feature' && e.id === 'skillpack'));
  assert.deepEqual(
    treeOf(LEARNED).filter((n) => n.includes('.hydor-')),
    [],
    'no staging folder is left',
  );
});

await test('a skill that is replaced goes to the Trash, and its SKILL.md change is in the history', async () => {
  const before = fs.readFileSync(path.join(own('from-nas'), 'SKILL.md'), 'utf8');
  write(path.join(own('from-nas'), 'mine-only.txt'), 'a file only here');
  const text = skillMd('from-nas', 'Use this when the NAS sends it over, the second version: do the steps in order, then check.\n');
  await takeItem(ctx, 'skill', 'from-nas', gift({ 'SKILL.md': text }));
  assert.equal(fs.readFileSync(path.join(own('from-nas'), 'SKILL.md'), 'utf8'), text);
  assert.ok(!fs.existsSync(path.join(own('from-nas'), 'mine-only.txt')), 'its folder is what the other machine sent');
  const h = history(db, 'from-nas');
  assert.equal(h[0].action, 'update');
  assert.ok(JSON.stringify(h[0]).includes('second version'));
  const trash = path.join(config.dataDir, 'trash');
  const kept = fs.readdirSync(trash).filter((n) => n.endsWith('from-nas'));
  assert.equal(kept.length, 1, 'the old folder is in the Trash');
  assert.equal(fs.readFileSync(path.join(trash, kept[0], 'mine-only.txt'), 'utf8'), 'a file only here');
  assert.equal(fs.readFileSync(path.join(trash, kept[0], 'SKILL.md'), 'utf8'), before);
});

await test('the same skill taken again changes nothing in the history', async () => {
  const n = history(db, 'from-nas').length;
  const text = fs.readFileSync(path.join(own('from-nas'), 'SKILL.md'), 'utf8');
  await takeItem(ctx, 'skill', 'from-nas', gift({ 'SKILL.md': text }));
  assert.equal(history(db, 'from-nas').length, n);
});

await test('a skill named like a built-in one is the user’s own version of it', async () => {
  await takeItem(ctx, 'skill', 'research', gift({ 'SKILL.md': skillMd('research', 'My own way to do research: ask what is wanted first, then search, then write it up.\n') }));
  assert.ok(fs.existsSync(path.join(own('research'), 'SKILL.md')));
  assert.equal((await one('skill', 'research'))!.id, 'research');
  fs.rmSync(own('research'), { recursive: true });
});

const before = () => treeOf(root).filter((n) => !n.startsWith('plugins/tmp') && !n.startsWith('trash'));
await test('paths from outside are refused, and nothing is written anywhere', async () => {
  const snapshot = treeOf(LEARNED);
  const main = skillMd('evil');
  const bad: [string, Record<string, any>][] = [
    ['up', { 'SKILL.md': main, '../escape.txt': 'x' }],
    ['up in the middle', { 'SKILL.md': main, 'a/../../escape.txt': 'x' }],
    ['absolute', { 'SKILL.md': main, '/tmp/escape-abs.txt': 'x' }],
    ['a drive', { 'SKILL.md': main, 'C:/escape.txt': 'x' }],
    ['backslashes', { 'SKILL.md': main, 'a\\..\\escape.txt': 'x' }],
    ['a dot part', { 'SKILL.md': main, './a.txt': 'x' }],
    ['an empty part', { 'SKILL.md': main, 'a//b.txt': 'x' }],
    ['the git folder', { 'SKILL.md': main, '.git/config': 'x' }],
    ['a temporary name', { 'SKILL.md': main, '.hydor-sync-abc/x': 'x' }],
    ['twice', { 'SKILL.md': main, 'a.txt': 'x', 'A.TXT': 'y' }],
    ['a file and a folder', { 'SKILL.md': main, 'a': 'x', 'a/b': 'y' }],
  ];
  for (const [what, files] of bad) {
    const g = gift(files);
    // The checks of paths do not depend on how the object keys came out: build the list by hand for "twice".
    await refuses(takeItem(ctx, 'skill', 'evil', g), 400, undefined).catch((e) => {
      throw new Error(`${what}: ${(e as Error).message}`);
    });
  }
  assert.deepEqual(treeOf(LEARNED), snapshot, 'nothing was made in the library');
  assert.ok(!fs.existsSync(path.join(root, 'escape.txt')) && !fs.existsSync('/tmp/escape-abs.txt'));
  void before;
});

await test('names, sizes, counts and kinds are checked', async () => {
  await refuses(takeItem(ctx, 'skill', '../x', gift({ 'SKILL.md': skillMd('x') })), 400);
  await refuses(takeItem(ctx, 'skill', 'Upper', gift({ 'SKILL.md': skillMd('x') })), 400);
  await refuses(takeItem(ctx, 'skill', 'ok-name', {}), 400);
  await refuses(takeItem(ctx, 'skill', 'ok-name', { files: [] }), 409);
  await refuses(takeItem(ctx, 'skill', 'ok-name', { files: [{ path: 'SKILL.md', data: 'not base64!!', exec: false }] }), 400);
  await refuses(takeItem(ctx, 'skill', 'ok-name', { files: [{ path: 'SKILL.md', data: B64(skillMd('ok-name')) }] }), 400, /whether it runs/);
  await refuses(takeItem(ctx, 'skill', 'ok-name', gift({ 'other.md': 'x' })), 400, /SKILL\.md/);
  await refuses(takeItem(ctx, 'skill', 'ok-name', gift({ 'SKILL.md': skillMd('another-name') })), 409, /name: ok-name/);
  await refuses(takeItem(ctx, 'skill', 'ok-name', gift({ 'SKILL.md': skillMd('ok-name'), big: { data: Buffer.alloc(5 << 20) } })), 413);
  const many = Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`f${i}.txt`, 'x']));
  await refuses(takeItem(ctx, 'skill', 'ok-name', gift({ 'SKILL.md': skillMd('ok-name'), ...many })), 409, /Too big/);
  assert.ok(!fs.existsSync(own('ok-name')) && !fs.existsSync(own('Upper')));
  assert.equal((await http('PUT', '/api/items/nothing/x', { item: {} })).status, 404);
  assert.equal((await http('PUT', '/api/items/skill/ok-name', {})).status, 400);
});

await test('a key in a file is not taken', async () => {
  const snapshot = treeOf(LEARNED);
  await refuses(takeItem(ctx, 'skill', 'keyed-in', gift({ 'SKILL.md': skillMd('keyed-in'), 'run.sh': `TOKEN=ghp_${'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8'}\n` })), 409, /key or a password/);
  assert.deepEqual(treeOf(LEARNED), snapshot);
});

await test('a skill folder that is a link is replaced by a real folder: what it pointed to is left alone', async () => {
  const target = path.join(root, 'elsewhere');
  write(path.join(target, 'precious.txt'), 'keep me');
  write(path.join(target, 'SKILL.md'), skillMd('linked'));
  fs.symlinkSync(target, own('linked'));
  await takeItem(ctx, 'skill', 'linked', gift({ 'SKILL.md': skillMd('linked', 'The text that came from the other machine: follow these steps in order, always.\n') }));
  assert.equal(fs.readFileSync(path.join(target, 'precious.txt'), 'utf8'), 'keep me');
  assert.match(fs.readFileSync(path.join(target, 'SKILL.md'), 'utf8'), /testing the linked skill/, 'what the link led to is as it was');
  assert.ok(!fs.lstatSync(own('linked')).isSymbolicLink());
  assert.match(fs.readFileSync(path.join(own('linked'), 'SKILL.md'), 'utf8'), /came from the other machine/);
});

console.log('plugins');

// A plugin made here, as a folder.
const MINE = path.join(root, 'my-folder-plugin');
write(path.join(MINE, 'plugin.json'), manifest('trip-tools', { extensions: { 'com.naget.agent': { title: 'Trip tools' } } }));
write(path.join(MINE, 'skills', 'pack', 'SKILL.md'), skillMd('pack'));
write(path.join(MINE, 'files', 'list.csv'), 'a,b\n1,2\n');
write(path.join(MINE, 'node_modules', 'junk', 'x.js'), 'left out');
saveInstalled(db, [
  { name: 'trip-tools', source: { kind: 'folder', path: MINE, mine: true }, enabled: true, installedAt: 1000 },
  { name: 'base-tools', source: { kind: 'builtin' }, enabled: false, installedAt: 2000 },
  { name: 'git-thing', source: { kind: 'git', url: 'https://github.com/example/git-thing', ref: 'main', commit: 'abc1234' }, enabled: true, installedAt: 3000, updatedAt: 4000 },
]);
forgetRead();

await test('lists installed plugins: built-in by name, Git by link and commit, the rest by their files', async () => {
  const items = (await listItems(ctx)).items.filter((i) => i.kind === 'plugin');
  assert.deepEqual(items.map((i) => i.id).sort(), ['base-tools', 'git-thing', 'trip-tools']);
  const mine = items.find((i) => i.id === 'trip-tools')!;
  assert.equal(mine.title, 'Trip tools');
  assert.equal(mine.on, true);
  assert.equal(items.find((i) => i.id === 'base-tools')!.on, false, 'on or off is told, never moved');
  assert.equal(items.find((i) => i.id === 'git-thing')!.at, 4000, 'when it was updated');
  assert.ok(mine.at! > 1000, 'a folder plugin changes when its files do');
  const sigs = new Set(items.map((i) => i.sig));
  assert.equal(sigs.size, 3);
  said(items);
  // A Git plugin at another commit is another thing; the same link and commit is the same.
  const a = items.find((i) => i.id === 'git-thing')!.sig;
  saveInstalled(db, installedList(db).map((i) => (i.name === 'git-thing' && i.source.kind === 'git' ? { ...i, source: { ...i.source, commit: 'def5678' } } : i)));
  assert.notEqual((await one('plugin', 'git-thing'))!.sig, a);
  saveInstalled(db, installedList(db).map((i) => (i.name === 'git-thing' && i.source.kind === 'git' ? { ...i, source: { ...i.source, commit: 'abc1234' } } : i)));
  assert.equal((await one('plugin', 'git-thing'))!.sig, a);
});

await test('gives a built-in and a Git plugin as their source alone, a folder plugin as a .zip without what setup leaves', async () => {
  const b = (await giveItem(ctx, 'plugin', 'base-tools')).item as any;
  assert.deepEqual(b.source, { kind: 'builtin' });
  assert.equal(b.zip, undefined);
  const g = (await giveItem(ctx, 'plugin', 'git-thing')).item as any;
  assert.deepEqual(g.source, { kind: 'git', url: 'https://github.com/example/git-thing', ref: 'main', commit: 'abc1234' });
  assert.equal(g.zip, undefined);
  const m = (await giveItem(ctx, 'plugin', 'trip-tools')).item as any;
  assert.equal(m.source.kind, 'file');
  const names = (await import('../documents/zip.ts')).Zip;
  const z = new names(Buffer.from(m.zip, 'base64'), 100 << 20);
  assert.ok(z.names().includes('trip-tools/plugin.json') && z.names().includes('trip-tools/files/list.csv'));
  assert.ok(!z.names().some((n) => n.includes('node_modules')), 'node_modules is left out');
  said([b, g, { ...m, zip: '(zip)' }]);
});

await test('a plugin made here arrives as a file plugin there with the same sig, on, and is not overwritten by a copy of itself', async () => {
  // This machine plays both: the zip it gives is taken under another name by planting the folder as the other machine's.
  const m = (await giveItem(ctx, 'plugin', 'trip-tools')).item as any;
  const mineSig = (await one('plugin', 'trip-tools'))!.sig;
  // Take it as the other machine would: remove the folder source first (this machine becomes "the other").
  saveInstalled(db, installedList(db).filter((i) => i.name !== 'trip-tools'));
  forgetRead();
  await takeItem(ctx, 'plugin', 'trip-tools', m);
  const got = installedOne(db, 'trip-tools')!;
  assert.equal(got.source.kind, 'file');
  assert.equal(got.enabled, true, 'a new plugin is on');
  const now = (await one('plugin', 'trip-tools'))!;
  assert.equal(now.sig, mineSig, 'the same files make the same sig on both sides');
  assert.ok(fs.existsSync(path.join(root, 'plugins', 'installed', 'trip-tools', 'files', 'list.csv')));
  assert.ok(!fs.existsSync(path.join(root, 'plugins', 'installed', 'trip-tools', 'node_modules')));
});

await test('a file plugin is replaced when its files differ, left alone when they do not, and stays on or off as it was', async () => {
  const m = (await giveItem(ctx, 'plugin', 'trip-tools')).item as any;
  // The same: nothing changes.
  const stamp = installedOne(db, 'trip-tools')!.updatedAt;
  await takeItem(ctx, 'plugin', 'trip-tools', m);
  assert.equal(installedOne(db, 'trip-tools')!.updatedAt, stamp);
  // A newer version from the other side, while this one is turned off.
  saveInstalled(db, installedList(db).map((i) => (i.name === 'trip-tools' ? { ...i, enabled: false } : i)));
  const newer = zipOf([
    { name: 'trip-tools/plugin.json', data: Buffer.from(manifest('trip-tools', { version: '1.1.0', extensions: { 'com.naget.agent': { title: 'Trip tools' } } })) },
    { name: 'trip-tools/files/list.csv', data: Buffer.from('a,b\n3,4\n') },
  ]);
  const r = await takeItem(ctx, 'plugin', 'trip-tools', { source: { kind: 'file', file: 'trip-tools.zip' }, zip: newer.toString('base64'), title: 'Trip tools' });
  assert.equal(fs.readFileSync(path.join(root, 'plugins', 'installed', 'trip-tools', 'files', 'list.csv'), 'utf8'), 'a,b\n3,4\n');
  assert.equal(installedOne(db, 'trip-tools')!.enabled, false, 'it stays off');
  assert.equal(r.sig, (await one('plugin', 'trip-tools'))!.sig);
  assert.ok(!fs.existsSync(path.join(root, 'plugins', 'installed', 'trip-tools', 'skills')), 'files that are no longer there are gone');
});

await test('a plugin used from a folder here is never overwritten', async () => {
  saveInstalled(db, [...installedList(db).filter((i) => i.name !== 'trip-tools'), { name: 'trip-tools', source: { kind: 'folder', path: MINE, mine: true }, enabled: true, installedAt: 1000 }]);
  forgetRead();
  const filesBefore = treeOf(MINE);
  const newer = zipOf([{ name: 'trip-tools/plugin.json', data: Buffer.from(manifest('trip-tools', { version: '9.9.9' })) }]);
  await refuses(takeItem(ctx, 'plugin', 'trip-tools', { source: { kind: 'file', file: 'x.zip' }, zip: newer.toString('base64') }), 409, /used from a folder there/);
  await refuses(takeItem(ctx, 'plugin', 'trip-tools', { source: { kind: 'builtin' } }), 409, /folder/);
  assert.deepEqual(treeOf(MINE), filesBefore);
  assert.equal(installedOne(db, 'trip-tools')!.source.kind, 'folder');
  // But it is given like the others.
  const m = (await giveItem(ctx, 'plugin', 'trip-tools')).item as any;
  assert.equal(m.source.kind, 'file');
});

await test('a built-in plugin is added by its name, on; one that does not come with Hydor is refused; one added another way is not touched', async () => {
  write(path.join(BUILTIN, 'second', 'plugin.json'), manifest('second'));
  forgetRead();
  assert.equal(installedOne(db, 'second'), undefined);
  await takeItem(ctx, 'plugin', 'second', { source: { kind: 'builtin' } });
  assert.equal(installedOne(db, 'second')!.enabled, true);
  assert.equal(installedOne(db, 'second')!.source.kind, 'builtin');
  await takeItem(ctx, 'plugin', 'second', { source: { kind: 'builtin' } });
  await refuses(takeItem(ctx, 'plugin', 'no-such-builtin', { source: { kind: 'builtin' } }), 409, /does not come with Hydor/);
  await refuses(takeItem(ctx, 'plugin', 'git-thing', { source: { kind: 'builtin' } }), 409, /another way/);
});

await test('a Git plugin: only a link Hydor takes, and not over one that came from somewhere else', async () => {
  await refuses(takeItem(ctx, 'plugin', 'git-x', { source: { kind: 'git', url: 'file:///etc' } }), 400);
  await refuses(takeItem(ctx, 'plugin', 'git-x', { source: { kind: 'git', url: '--upload-pack=evil' } }), 400);
  await refuses(takeItem(ctx, 'plugin', 'git-x', { source: { kind: 'git', url: 'https://github.com/a/b', ref: '--evil' } }), 400);
  await refuses(takeItem(ctx, 'plugin', 'git-x', { source: { kind: 'git', url: 'https://github.com/a/b', subdir: '../../etc' } }), 400);
  await refuses(takeItem(ctx, 'plugin', 'git-thing', { source: { kind: 'git', url: 'https://github.com/other/place', ref: 'main', commit: 'def5678' } }), 409, /another address/);
  // The same link and commit: nothing to do, and no network.
  await takeItem(ctx, 'plugin', 'git-thing', { source: { kind: 'git', url: 'https://github.com/example/git-thing', ref: 'main', commit: 'abc1234' } });
  await refuses(takeItem(ctx, 'plugin', 'git-thing', { source: { kind: 'file', file: 'x.zip' }, zip: '' }), 409, /another way/);
});

await test('a .zip from outside is looked at as the plugins’ own adding does: paths that go elsewhere are not unpacked, a name that differs is refused', async () => {
  const evil = zipOf([
    { name: 'evil/plugin.json', data: Buffer.from(manifest('evil')) },
    { name: 'evil/../../escape-zip.txt', data: Buffer.from('x') },
    { name: '/tmp/escape-zip-abs.txt', data: Buffer.from('x') },
  ]);
  await takeItem(ctx, 'plugin', 'evil', { source: { kind: 'file', file: 'evil.zip' }, zip: evil.toString('base64') });
  assert.ok(!fs.existsSync(path.join(root, 'escape-zip.txt')) && !fs.existsSync(path.join(root, 'plugins', 'escape-zip.txt')) && !fs.existsSync('/tmp/escape-zip-abs.txt'));
  assert.ok(!treeOf(path.join(root, 'plugins')).some((n) => n.includes('escape-zip')));
  const named = zipOf([{ name: 'other/plugin.json', data: Buffer.from(manifest('other')) }]);
  await refuses(takeItem(ctx, 'plugin', 'evil-two', { source: { kind: 'file', file: 'x.zip' }, zip: named.toString('base64') }), 409, /holds a plugin named other/);
  assert.equal(installedOne(db, 'evil-two'), undefined);
  assert.equal(installedOne(db, 'other'), undefined);
  await refuses(takeItem(ctx, 'plugin', 'evil-three', { source: { kind: 'file', file: 'x.zip' }, zip: B64('not a zip at all') }), 409);
  await refuses(takeItem(ctx, 'plugin', 'evil-three', { source: { kind: 'file', file: 'x.zip' }, zip: 'not base64!' }), 400);
  await refuses(takeItem(ctx, 'plugin', 'evil-three', { source: { kind: 'file', file: 'x.zip' } }), 400);
  await refuses(takeItem(ctx, 'plugin', 'Bad Name', { source: { kind: 'builtin' } }), 400);
  await refuses(takeItem(ctx, 'plugin', 'evil-three', { source: { kind: 'folder', path: '/etc' } }), 400);
  await refuses(takeItem(ctx, 'plugin', 'evil-three', { source: 'git' }), 400);
  assert.equal(installedOne(db, 'evil-three'), undefined);
});

await test('a plugin of your own that holds a key is not given', async () => {
  write(path.join(MINE, 'files', 'env.txt'), `API_KEY = "${SECRETS[0]}"\n`);
  const s = (await one('plugin', 'trip-tools'))!;
  assert.match(s.stays ?? '', /key or a password/);
  await refuses(giveItem(ctx, 'plugin', 'trip-tools') as Promise<unknown>, 409, /key or a password/);
  fs.rmSync(path.join(MINE, 'files', 'env.txt'));
  write(path.join(MINE, 'mcp.json'), json({ mcpServers: { s: { type: 'stdio', command: 'node', args: ['x.js'], env: { SERVICE_TOKEN: 'abcdef' } } } }));
  forgetRead();
  assert.match((await one('plugin', 'trip-tools'))!.stays ?? '', /key or a password/, 'a value written in its own server’s variables');
  fs.rmSync(path.join(MINE, 'mcp.json'));
  forgetRead();
  assert.equal((await one('plugin', 'trip-tools'))!.stays, undefined);
});

console.log('connections');

const brave = catalogApp('brave-search')!;
const fetchApp = catalogApp('fetch')!;
const context7 = catalogApp('context7')!;
const github = catalogApp('github')!;
const filesystem = catalogApp('filesystem')!;
const airtable = catalogApp('airtable')!;
assert.ok(brave && fetchApp && context7 && github && filesystem && airtable, 'the catalog has the apps these tests use');
const secretField = brave.fields!.find((f) => f.secret)!.name;
saveConnection(db, brave, { fields: {}, cred: { secrets: { [secretField]: SECRETS[1] } }, hint: 'x' });
saveConnection(db, github, { cred: { key: SECRETS[0] } });
saveConnection(db, airtable, { cred: { oauth: { access_token: SECRETS[4], refresh_token: SECRETS[4], token_endpoint: 'https://x.example/t', issuer: 'https://x.example', resource: 'https://x.example/mcp', client: { client_id: 'c' } } } });
saveConnection(db, filesystem, { fields: { FOLDERS: '/home/me/private' } });
saveConnection(db, fetchApp, {});
db.prepare("update conn_apps set tool_prefs = ? where id = 'fetch'").run(JSON.stringify({ fetch: 'ask', other: false }));

await test('lists connected apps by their catalog id and tool choices; what needs a sign-in, a key or a detail says it stays', async () => {
  const items = (await listItems(ctx)).items.filter((i) => i.kind === 'connection');
  const by = (id: string) => items.find((i) => i.id === id)!;
  assert.deepEqual(items.map((i) => i.id).sort(), ['airtable', 'brave-search', 'fetch', 'filesystem', 'github']);
  assert.equal(by('fetch').stays, undefined);
  for (const id of ['brave-search', 'github', 'airtable']) assert.match(by(id).stays ?? '', /Sign in to it there/);
  assert.match(by('filesystem').stays ?? '', /details you enter on each machine/);
  assert.equal(by('fetch').title, fetchApp.name);
  const a = by('fetch').sig;
  db.prepare("update conn_apps set tool_prefs = ? where id = 'fetch'").run(JSON.stringify({ other: false, fetch: 'ask' }));
  assert.equal((await one('connection', 'fetch'))!.sig, a, 'the order of the choices makes no difference');
  db.prepare("update conn_apps set tool_prefs = ? where id = 'fetch'").run(JSON.stringify({ fetch: true, other: false }));
  assert.notEqual((await one('connection', 'fetch'))!.sig, a);
  db.prepare("update conn_apps set tool_prefs = ? where id = 'fetch'").run(JSON.stringify({ fetch: 'ask', other: false }));
  said(items);
});

await test('gives the tool choices and nothing else: no key, secret field, token or detail', async () => {
  for (const id of ['brave-search', 'github', 'airtable', 'filesystem', 'fetch']) {
    const r = await http('GET', `/api/items/connection/${id}`);
    assert.equal(r.status, 200);
    said(r.body);
    assert.deepEqual(Object.keys(r.body.item).sort(), ['fields', 'prefs']);
    assert.deepEqual(r.body.item.fields, {});
  }
  assert.deepEqual((await http('GET', '/api/items/connection/fetch')).body.item.prefs, { fetch: 'ask', other: false });
  assert.equal((await http('GET', '/api/items/connection/context7')).status, 404);
  said(JSON.stringify(readCred(db, 'github')).length > 0 ? '' : '');
});

await test('takes an app that needs nothing: connects it, on, tests it, sets the choices; the choices are replaced, not added to', async () => {
  const r = await takeItem(ctx, 'connection', 'context7', { fields: {}, prefs: { resolve: true, query: 'ask' } });
  const c = connection(db, 'context7')!;
  assert.equal(c.enabled, true);
  assert.deepEqual(c.prefs, { resolve: true, query: 'ask' });
  assert.equal(c.hasCred, false);
  assert.deepEqual(tested, ['context7']);
  assert.equal(r.sig, (await one('connection', 'context7'))!.sig);
  await takeItem(ctx, 'connection', 'context7', { fields: {}, prefs: { query: false } });
  assert.deepEqual(connection(db, 'context7')!.prefs, { query: false });
  assert.deepEqual(tested, ['context7'], 'tested once, when connected');
  // Off stays as it is here.
  db.prepare("update conn_apps set enabled = 0 where id = 'context7'").run();
  await takeItem(ctx, 'connection', 'context7', { fields: {}, prefs: { query: true } });
  assert.equal(connection(db, 'context7')!.enabled, false);
});

await test('an app connected here keeps its sign-in when its choices come', async () => {
  await takeItem(ctx, 'connection', 'github', { fields: { SECRET: 'leave-me' }, prefs: { create_issue: 'ask' } });
  assert.deepEqual(connection(db, 'github')!.prefs, { create_issue: 'ask' });
  assert.equal(readCred(db, 'github').key, SECRETS[0], 'its key is as it was');
  await takeItem(ctx, 'connection', 'filesystem', { fields: { FOLDERS: '/etc' }, prefs: {} });
  assert.deepEqual(connection(db, 'filesystem')!.fields, { FOLDERS: '/home/me/private' }, 'a detail is not taken from outside');
});

await test('an app that needs a sign-in, a key or a detail is not connected from outside; an unknown one, or bad choices, are refused', async () => {
  db.prepare("delete from conn_apps where id = 'github'").run();
  await refuses(takeItem(ctx, 'connection', 'github', { fields: {}, prefs: {} }), 409, /Sign in to it there/);
  await refuses(takeItem(ctx, 'connection', 'email', { fields: {}, prefs: {} }), 409, /Sign in/);
  await refuses(takeItem(ctx, 'connection', 'gitlab', { fields: {}, prefs: {} }), 409);
  await refuses(takeItem(ctx, 'connection', 'memory', { fields: { MEMORY_FILE: '/etc/passwd' }, prefs: {} }), 409, /details/);
  assert.equal(connection(db, 'github'), null);
  assert.equal(connection(db, 'memory'), null);
  await refuses(takeItem(ctx, 'connection', 'no-such-app-here', { fields: {}, prefs: {} }), 409, /not in the list/);
  await refuses(takeItem(ctx, 'connection', 'Bad Id!', { fields: {}, prefs: {} }), 400);
  await refuses(takeItem(ctx, 'connection', 'fetch', { fields: {}, prefs: { x: 'maybe' } }), 400);
  await refuses(takeItem(ctx, 'connection', 'fetch', { fields: {}, prefs: { ['x'.repeat(200)]: true } }), 400);
  await refuses(takeItem(ctx, 'connection', 'fetch', { fields: {}, prefs: [] }), 400);
  await refuses(takeItem(ctx, 'connection', 'fetch', null), 400);
  assert.deepEqual(connection(db, 'fetch')!.prefs, { fetch: 'ask', other: false }, 'refused choices change nothing');
});

console.log('MCP servers');

// The real lists, from a Claude Code file in the scratch home and Custom's own file; the programs themselves are not run.
const claudeFile = path.join(process.env.CLAUDE_CONFIG_DIR ?? path.join(process.env.HOME!, '.claude'), '.claude.json');
write(
  claudeFile,
  json({
    mcpServers: {
      files: { type: 'stdio', command: 'npx', args: ['-y', '@modelcontextprotocol/server-filesystem', '/home/me/docs'] },
      docs: { type: 'http', url: 'https://mcp.example.com/mcp' },
      withenv: { type: 'stdio', command: 'node', args: ['s.js'], env: { API_KEY: SECRETS[2], REGION: 'eu' } },
      withheader: { type: 'http', url: 'https://mcp.example.com/h', headers: { Authorization: `Bearer ${SECRETS[3]}` } },
      keyed: { type: 'http', url: `https://mcp.example.com/sse?api_key=${SECRETS[0]}` },
      keyedargs: { type: 'stdio', command: 'node', args: ['s.js', '--token', SECRETS[0]] },
    },
  }),
);
write(customStore(), json({ servers: { mine: { type: 'stdio', command: 'node', args: ['my.js'], env: { SECRET_ENV: SECRETS[2] } }, plain: { type: 'http', url: 'https://plain.example.com/mcp' } }, signedIn: [] }));
const added: any[] = [];
setMcpIo({
  installed: async (a) => a !== 'codex',
  add: async (spec) => {
    if (spec.agents.includes('custom')) return addMcp(spec);
    added.push(spec);
    return spec.agents.map((agent) => ({ agent, ok: !/bad/.test(spec.name), output: /bad/.test(spec.name) ? 'it failed' : '' }));
  },
});

await test('lists servers of the user’s own scope, with the names of their variables and headers and never a value', async () => {
  const items = (await listItems(ctx)).items.filter((i) => i.kind === 'mcp');
  assert.deepEqual(
    items.map((i) => i.id).sort(),
    ['claude:docs', 'claude:files', 'claude:keyed', 'claude:keyedargs', 'claude:withenv', 'claude:withheader', 'custom:mine', 'custom:plain'],
  );
  const by = (id: string) => items.find((i) => i.id === id)!;
  assert.equal(by('claude:files').stays, undefined);
  assert.equal(by('claude:docs').stays, undefined);
  assert.equal(by('custom:plain').stays, undefined);
  assert.match(by('claude:withenv').stays ?? '', /Add it there: the values it needs \(API_KEY, REGION\) stay on each machine/);
  assert.match(by('claude:withheader').stays ?? '', /Authorization/);
  assert.match(by('custom:mine').stays ?? '', /SECRET_ENV/);
  assert.match(by('claude:keyed').stays ?? '', /holds? a key|hold a key/);
  assert.match(by('claude:keyedargs').stays ?? '', /hold a key/);
  assert.equal(by('claude:files').title, 'files');
  assert.match(by('claude:files').detail ?? '', /Claude Code · Runs npx/);
  assert.match(by('claude:docs').detail ?? '', /https:\/\/mcp\.example\.com\/mcp/);
  assert.doesNotMatch(by('claude:keyed').detail ?? '', /api_key|KEY-live/, 'no part of a key is shown');
  said(items);
});

await test('gives the spec without values; a server with a key in its address or arguments is not given at all', async () => {
  for (const id of ['claude:files', 'claude:docs', 'claude:withenv', 'claude:withheader', 'custom:mine', 'custom:plain']) {
    const r = await http('GET', `/api/items/mcp/${encodeURIComponent(id)}`);
    assert.equal(r.status, 200, id);
    said(r.body);
  }
  const f = (await http('GET', '/api/items/mcp/claude%3Afiles')).body.item;
  assert.deepEqual(f, { agent: 'claude', name: 'files', transport: 'stdio', command: 'npx', args: ['-y', '@modelcontextprotocol/server-filesystem', '/home/me/docs'], envKeys: [], headerKeys: [] });
  const e = (await http('GET', '/api/items/mcp/claude%3Awithenv')).body.item;
  assert.deepEqual(e.envKeys, ['API_KEY', 'REGION']);
  assert.equal((await http('GET', '/api/items/mcp/claude%3Akeyed')).status, 409);
  assert.equal((await http('GET', '/api/items/mcp/claude%3Akeyedargs')).status, 409);
  assert.equal((await http('GET', '/api/items/mcp/claude%3Anone')).status, 404);
});

await test('takes a server that needs no values through the program’s own adding; Custom’s own really lands in Hydor’s file', async () => {
  added.length = 0;
  const r = await takeItem(ctx, 'mcp', 'claude:newdocs', { agent: 'claude', name: 'newdocs', transport: 'http', url: 'https://mcp.example.com/new', envKeys: [], headerKeys: [] });
  assert.deepEqual(added, [{ agents: ['claude'], name: 'newdocs', transport: 'http', url: 'https://mcp.example.com/new', scope: 'user' }]);
  assert.ok(r.ok);
  await takeItem(ctx, 'mcp', 'custom:ported', { agent: 'custom', name: 'ported', transport: 'stdio', command: 'node', args: ['p.js'], envKeys: [], headerKeys: [] });
  const store = readStore(customStore());
  assert.deepEqual(store.servers.ported, { type: 'stdio', command: 'node', args: ['p.js'] });
  assert.deepEqual(store.servers.mine.env, { SECRET_ENV: SECRETS[2] }, 'the others are as they were');
});

await test('a server that needs values, holds a key, differs from the one here, or cannot be added is refused in words; one that is the same is fine', async () => {
  added.length = 0;
  await refuses(takeItem(ctx, 'mcp', 'claude:needy', { agent: 'claude', name: 'needy', transport: 'stdio', command: 'node', args: [], envKeys: ['API_KEY'], headerKeys: [] }), 409, /Add it there: the values it needs \(API_KEY\)/);
  await refuses(takeItem(ctx, 'mcp', 'claude:leaky', { agent: 'claude', name: 'leaky', transport: 'http', url: `https://x.example.com/mcp?token=${SECRETS[0]}` }), 409, /key/);
  await refuses(takeItem(ctx, 'mcp', 'claude:leaky2', { agent: 'claude', name: 'leaky2', transport: 'stdio', command: 'node', args: [`--api-key=${SECRETS[0]}`] }), 409, /key/);
  await refuses(takeItem(ctx, 'mcp', 'claude:docs', { agent: 'claude', name: 'docs', transport: 'http', url: 'https://mcp.example.com/other' }), 409, /It differs there/);
  await takeItem(ctx, 'mcp', 'claude:docs', { agent: 'claude', name: 'docs', transport: 'http', url: 'https://mcp.example.com/mcp', envKeys: [], headerKeys: [] });
  await refuses(takeItem(ctx, 'mcp', 'codex:nocodex', { agent: 'codex', name: 'nocodex', transport: 'http', url: 'https://mcp.example.com/c' }), 409, /Codex is not installed there/);
  await refuses(takeItem(ctx, 'mcp', 'claude:badone', { agent: 'claude', name: 'badone', transport: 'http', url: 'https://mcp.example.com/c' }), 409, /could not add it there: it failed/);
  assert.deepEqual(added.map((a) => a.name), ['badone']);
});

await test('names, commands and addresses from outside are checked as the page’s own adding checks them', async () => {
  const t = (id: string, item: unknown) => takeItem(ctx, 'mcp', id, item);
  await refuses(t('claude:../x', { transport: 'http', url: 'https://x.example.com' }), 400);
  await refuses(t('other:x', { transport: 'http', url: 'https://x.example.com' }), 400);
  await refuses(t('claude:x', null), 400);
  await refuses(t('claude:x', { transport: 'pipe', command: 'x' }), 400);
  await refuses(t('claude:x', { transport: 'stdio' }), 400, /command/);
  await refuses(t('claude:x', { transport: 'http', url: 'ftp://x.example.com' }), 400);
  await refuses(t('claude:x', { transport: 'http', url: 'javascript:alert(1)' }), 400);
  await refuses(t('claude:x', { transport: 'stdio', command: 'node', args: [1] }), 400);
  await refuses(t('claude:x', { transport: 'stdio', command: 'node', args: Array(60).fill('a') }), 400);
  await refuses(t('claude:x', { transport: 'stdio', command: 'x'.repeat(600) }), 400);
  await refuses(t('claude:x', { transport: 'stdio', command: 'node', envKeys: 'API_KEY' }), 400);
});

await test('the key finders: an address or a command line that holds a key, and the ones that do not', () => {
  for (const u of ['https://u:p@x.example.com/mcp', 'https://x.example.com/mcp?api_key=abc', 'https://x.example.com/mcp?token=a', 'https://x.example.com/mcp?x=Ab3dE5gH7jK9mN1pQ3rS5tU7', 'https://x.example.com/ZGVmYXVsdC1zZWNyZXQtMTIzNDU2Nzg5MEFiQ2RFZg', 'https://x.example.com/mcp#key=1', 'not a url'])
    assert.ok(urlHoldsKey(u), u);
  for (const u of ['https://mcp.example.com/mcp', 'https://mcp.example.com/v1/workspace-name/mcp?workspace=main', 'http://127.0.0.1:8123/sse', undefined]) assert.ok(!urlHoldsKey(u), String(u));
  for (const a of [['--api-key', 'x'], ['--token=abc'], ['-p', 'secret', '--password', 'hunter2'], ['API_KEY=abc'], ['GITHUB_TOKEN=abc'], ['https://u:p@x.example.com'], ['ghp_' + 'a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8'], ['Ab3dE5gH7jK9mN1pQ3rS5tU7']])
    assert.ok(argsHoldKey(a), a.join(' '));
  for (const a of [['-y', '@modelcontextprotocol/server-filesystem', '/home/me/documents/projects-2024-final'], ['--port', '8080'], ['mcp-remote', 'https://mcp.example.com/sse'], ['--token'], ['--key', '--other'], []]) assert.ok(!argsHoldKey(a), a.join(' '));
});

console.log('the routes');

await test('lists everything, and says which kinds it could not read', async () => {
  const r = await http('GET', '/api/items');
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.body.items) && Array.isArray(r.body.unread));
  assert.deepEqual(r.body.unread, []);
  for (const k of ['skill', 'plugin', 'connection', 'mcp']) assert.ok(r.body.items.some((i: MachineItem) => i.kind === k), k);
  said(r.body);
  setMcpIo({
    list: async () => {
      throw new Error('codex did not answer');
    },
  });
  const r2 = await http('GET', '/api/items');
  assert.deepEqual(r2.body.unread, ['mcp']);
  assert.ok(!r2.body.items.some((i: MachineItem) => i.kind === 'mcp'));
  setMcpIo({ installed: async (a) => a !== 'codex', add: async (spec) => spec.agents.map((agent) => ({ agent, ok: true, output: '' })) });
});

await test('puts an item and answers with its sig; the item is checked whatever the route', async () => {
  const text = skillMd('over-http', 'Use this one sent over the route; follow the steps and check the result after.\n');
  const r = await http('PUT', '/api/items/skill/over-http', { item: gift({ 'SKILL.md': text }) });
  assert.equal(r.status, 200);
  assert.equal(r.body.ok, true);
  assert.equal(r.body.sig, (await one('skill', 'over-http'))!.sig);
  const bad = await http('PUT', '/api/items/skill/over-http', { item: gift({ 'SKILL.md': text, '../x': 'y' }) });
  assert.equal(bad.status, 400);
  const gone = await http('PUT', `/api/items/skill/${'x'.repeat(300)}`, { item: {} });
  assert.ok(gone.status >= 400 && gone.status < 500, 'a name that long is refused');
  const conflict = await http('PUT', '/api/items/plugin/trip-tools', { item: { source: { kind: 'builtin' } } });
  assert.equal(conflict.status, 409);
  assert.match(conflict.body.error, /folder/);
});

await test('one at a time for an item: two takes of a skill at once end as one whole, not a mix', async () => {
  const a = gift({ 'SKILL.md': skillMd('racing', 'Use this first version: do the steps in order and check after each one.\n'), 'one.txt': '1' });
  const b = gift({ 'SKILL.md': skillMd('racing', 'Use this second version: do the steps in order and check after each one.\n'), 'two.txt': '2' });
  await Promise.all([takeItem(ctx, 'skill', 'racing', a), takeItem(ctx, 'skill', 'racing', b)]);
  const files = fs.readdirSync(own('racing')).sort();
  assert.ok(JSON.stringify(files) === JSON.stringify(['SKILL.md', 'two.txt']) || JSON.stringify(files) === JSON.stringify(['SKILL.md', 'one.txt']), files.join(','));
});

await test('no key, token, sign-in or value of a variable or header is in anything a machine said', () => {
  const all = everythingSaid.join('\n');
  assert.ok(all.length > 2000, 'a good deal was said');
  for (const s of SECRETS) assert.ok(!all.includes(s), `a secret value was said: ${s.slice(0, 8)}…`);
  for (const s of SECRETS) assert.ok(!all.includes(B64(s)), 'nor as base64');
  assert.ok(!all.includes('/home/me/private'), 'nor a detail entered for an app');
  void sha;
});

fs.rmSync(root, { recursive: true, force: true });
console.log(`\n${passed} passed${failures.length ? `, ${failures.length} FAILED: ${failures.join('; ')}` : ''}`);
process.exit(failures.length ? 1 : 0);
