// Script tests for the endpoint side of sync: a project's state (files by area, details, notes, mark), the hashes and bytes
// asked for, files pushed (written whole, only over what `expect` says, the sender's time and mode, skills kept right, nothing
// left behind when it fails or a link leads out), renames, removals to the Trash, details, notes, and the mark. Build and run
// with a scratch folder:
//   OUTDIR=dist/dev-hub node scripts/build-server.mjs server/spaces/transfer/sync-endpoint-test.ts
//   HOME=/tmp/hub-home DATA_DIR=/tmp/hub-data node dist/dev-hub/sync-endpoint-test.js
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { openDb } from '../../db.ts';
import type { Deps } from '../../features/types.ts';
import { listTrash } from '../../files.ts';
import { addEntry, entries } from '../../memory/store.ts';
import { history } from '../../skillpack/history.ts';
import { skillsOf, spaceSkillsDir } from '../../skillpack/spaceSkills.ts';
import { agentVersions } from '../../assistants/versions.ts';
import { allAssistants, findAssistant, removeAssistant, saveAssistant } from '../../assistants/store.ts';
import { setSpaceSwitch, spaceSwitches } from '../../skillpack/spaceSkills.ts';
import { setWikiSettings } from '../../wiki/settings/settings.ts';
import { wikiRoot } from '../../wiki/roots.ts';
import { createSpace, spaceById, updateSpace } from '../index.ts';
import { defHash } from './agents-merge.ts';
import { leave } from './arrive.ts';
import { memoryKeyOf } from './carry.ts';
import { noteHash } from './merge.ts';
import { agentDef, checkedAgents, checkedAgentsResult, checkedSettings } from './sync-agents.ts';
import { syncApply, syncHashes, syncPull, syncPush, syncState, syncStats, setSyncMark, type PullFile } from './sync-endpoint.ts';
import { bundleStream, readBundle } from './stream.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/') || !process.env.HOME?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… and HOME=/tmp/… so nothing touches real data.');
  process.exit(2);
}
fs.rmSync(process.env.DATA_DIR, { recursive: true, force: true });
fs.mkdirSync(process.env.DATA_DIR, { recursive: true });
fs.rmSync(process.env.HOME, { recursive: true, force: true });
fs.mkdirSync(process.env.HOME, { recursive: true });

const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-syncep-test-')));
const db = openDb(path.join(tmp, 'test.db'));
const told: { id: string; data: any }[] = [];
/** The schedules there are: the agents (extra.assistant) they run as, and the project they run in. */
let schedules: { extra: { assistant?: string; space?: string }; cwd?: string }[] = [];
const d = { db, broadcast: (e: any) => told.push(e), scheduler: { list: () => schedules, remove: () => {} } } as unknown as Deps;

let passed = 0;
const tests: [string, () => Promise<void>][] = [];
const test = (name: string, fn: () => Promise<void>) => tests.push([name, fn]);
const sha = (b: Buffer | string) => crypto.createHash('sha256').update(b).digest('hex');
const put = (root: string, rel: string, text: string | Buffer = 'x', mtimeMs?: number) => {
  const f = path.join(root, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, text);
  if (mtimeMs) fs.utimesSync(f, mtimeMs / 1000, mtimeMs / 1000);
  return f;
};
const stat = (f: string) => {
  const s = fs.lstatSync(f);
  return { size: s.size, mtime: Math.round(s.mtimeMs) };
};
/** Every file under a folder (temporary names included), relative. */
const everything = (root: string): string[] => {
  const out: string[] = [];
  const go = (dir: string, rel: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) go(path.join(dir, e.name), r);
      else out.push(r);
    }
  };
  go(root, '');
  return out.sort();
};
const leftovers = (...roots: string[]) => roots.flatMap((r) => everything(r).filter((f) => f.includes('.hydor-sync-')));
const collect = async (s: Readable) => {
  const parts: Buffer[] = [];
  for await (const c of s) parts.push(c as Buffer);
  return Buffer.concat(parts);
};

const folder = path.join(tmp, 'proj');
put(folder, 'a.txt', 'alpha', 1_700_000_000_000);
put(folder, 'src/b.ts', 'bravo', 1_700_000_001_000);
put(folder, 'node_modules/x/index.js', 'rebuilt');
put(folder, '.DS_Store', 'junk');
fs.mkdirSync(path.join(folder, '.git'));
put(folder, '.git/config', 'git');
fs.chmodSync(path.join(folder, 'src/b.ts'), 0o755);
const outside = path.join(tmp, 'outside');
fs.mkdirSync(outside);
fs.symlinkSync(outside, path.join(folder, 'escape'));

const project = createSpace(db, { name: 'Thesis', folder, description: 'about it', color: 'green', wikiMemory: false });
const id = project.id;

/** A bundle of files as a sender would make: each from its own folder, with `expect`. */
const send = (src: string, files: { area?: string; path: string; text?: string; mtime?: number; mode?: number; expect?: { size: number; mtime: number } | null }[]) => {
  for (const f of files) {
    if (f.text !== undefined) put(src, `${f.area ?? 'folder'}/${f.path}`, f.text, f.mtime);
    if (f.mode) fs.chmodSync(path.join(src, `${f.area ?? 'folder'}/${f.path}`), f.mode);
  }
  return bundleStream(async (w) => {
    for (const f of files) await w.file(f.area ?? 'folder', f.path, path.join(src, `${f.area ?? 'folder'}/${f.path}`), { expect: f.expect === undefined ? null : f.expect });
  });
};

test('state: files by area with the rules, details, no notes, no mark', async () => {
  const s = await syncState(d, id);
  assert.deepEqual(s.files.folder!.map((f) => f.path), ['a.txt', 'src/b.ts']);
  assert.equal(s.files.folder![0].size, 5);
  assert.equal(s.files.folder![0].mtime, 1_700_000_000_000);
  assert.equal(s.files.folder![1].mode, 0o755);
  assert.deepEqual(s.files.skills, [], 'no skills is an empty list');
  assert.equal(s.files.wiki, null, 'wiki memory off: left alone');
  assert.deepEqual(s.details, { name: 'Thesis', color: 'green', description: 'about it' });
  assert.deepEqual(s.notes, []);
  assert.equal(s.mark, null);
});

test('wiki: memory on without a folder yet is an empty area; a file arriving makes the folder', async () => {
  fs.mkdirSync(path.join(tmp, 'wiki-proj'), { recursive: true });
  const w = createSpace(db, { name: 'Wiki one', folder: path.join(tmp, 'wiki-proj'), wikiMemory: true });
  const before = await syncState(d, w.id);
  assert.deepEqual(before.files.wiki, []);
  assert.ok(!(await import('../../wiki/roots.ts')).wikiRoot(db, w.id), 'reading made nothing');
  const r = await syncPush(d, w.id, send(path.join(tmp, 'srcw'), [{ area: 'wiki', path: 'wiki/index.md', text: '# hi' }]));
  assert.equal(r.results[0].ok, true);
  const root = (await import('../../wiki/roots.ts')).wikiRoot(db, w.id)!;
  assert.equal(fs.readFileSync(path.join(root, 'wiki/index.md'), 'utf8'), '# hi');
  assert.deepEqual((await syncState(d, w.id)).files.wiki!.map((f) => f.path), ['wiki/index.md']);
});

test('state: a missing folder is null, a missing project is a 404', async () => {
  fs.mkdirSync(path.join(tmp, 'gone'));
  const gone = createSpace(db, { name: 'Gone', folder: path.join(tmp, 'gone'), wikiMemory: false });
  fs.rmSync(gone.folder, { recursive: true });
  const s = await syncState(d, gone.id);
  assert.equal(s.files.folder, null);
  assert.deepEqual(s.files.skills, []);
  await assert.rejects(syncState(d, 'spnotthere'), /No such project/);
});

test('state: notes of kinds note and finding, once each, with their hashes', async () => {
  const key = memoryKeyOf(folder);
  addEntry(db, { scope: 'repo', scopeKey: key, text: 'The  data is   in /mnt', kind: 'note' }, { source: 'user', at: 1000 });
  addEntry(db, { scope: 'repo', scopeKey: key, text: 'duplicate', kind: 'note' }, { source: 'user', at: 2000 });
  addEntry(db, { scope: 'repo', scopeKey: key, text: 'duplicate', kind: 'note' }, { source: 'user', at: 3000 });
  addEntry(db, { scope: 'repo', scopeKey: key, text: 'A topic', kind: 'topic' }, { source: 'auto' });
  const s = await syncState(d, id);
  assert.deepEqual(s.notes.map((n) => n.text).sort(), ['The data is in /mnt', 'duplicate']);
  assert.equal(s.notes.find((n) => n.text === 'duplicate')!.hash, noteHash('note', 'duplicate'));
});

test('hashes: of what is asked, null for what is not a file; paths are checked', async () => {
  const { hashes } = await syncHashes(d, id, [
    { area: 'folder', path: 'a.txt' },
    { area: 'folder', path: 'nope.txt' },
    { area: 'folder', path: 'src' },
  ]);
  assert.equal(hashes['folder\na.txt'], sha('alpha'));
  assert.equal(hashes['folder\nnope.txt'], null);
  assert.equal(hashes['folder\nsrc'], null);
  await assert.rejects(syncHashes(d, id, [{ area: 'folder', path: '../x' }]), /relative path/);
  await assert.rejects(syncHashes(d, id, [{ area: 'media', path: 'x' }]), /area/);
});

test('stats: whether a path is on disk, listed or not, without reading it; nothing through a link', async () => {
  // Not listed by the state (it is in a folder Git ignores), but on disk.
  const { stats } = await syncStats(d, id, [
    { area: 'folder', path: 'a.txt' },
    { area: 'folder', path: 'node_modules/x/index.js' },
    { area: 'folder', path: 'nope.txt' },
    { area: 'folder', path: 'src' },
    { area: 'folder', path: 'escape/anything.txt' },
    { area: 'skills', path: 'none/SKILL.md' },
  ]);
  assert.deepEqual(stats['folder\na.txt'], { size: 5, mtime: 1_700_000_000_000 });
  assert.equal(stats['folder\nnode_modules/x/index.js']!.size, 'rebuilt'.length, 'a rebuilt folder is not listed, but it is there');
  assert.equal(stats['folder\nnope.txt'], null);
  assert.ok(stats['folder\nsrc'], 'a folder is there too');
  assert.equal(stats['folder\nescape/anything.txt'], null, 'behind a link: nothing');
  assert.equal(stats['skills\nnone/SKILL.md'], null);
  await assert.rejects(syncStats(d, id, [{ area: 'folder', path: '../x' }]), /relative path/);
});

test('pull: a bundle of what is asked, with expect in the records; what changed is not sent', async () => {
  const asked: PullFile[] = [
    { area: 'folder', path: 'a.txt', size: 5, mtime: 1_700_000_000_000, expect: { size: 9, mtime: 5 } },
    { area: 'folder', path: 'src/b.ts', size: 999, mtime: 1_700_000_001_000 },
    { area: 'folder', path: 'missing.txt', size: 1, mtime: 1 },
  ];
  const seen: { path: string; expect: unknown; text: string }[] = [];
  const end = await readBundle(syncPull(d, id, asked), {
    manifest: () => assert.fail('no manifest in a pull'),
    async file(rec, body) {
      seen.push({ path: rec.path, expect: rec.expect, text: (await collect(body)).toString() });
    },
  });
  assert.deepEqual(seen, [{ path: 'a.txt', expect: { size: 9, mtime: 5 }, text: 'alpha' }]);
  assert.equal(end.files, 1);
});

test('push: a new file, the sender\'s time and mode, the stat read back, no temporary left', async () => {
  const src = path.join(tmp, 'src1');
  const r = await syncPush(d, id, send(src, [{ path: 'new/deep/c.sh', text: 'echo hi', mtime: 1_650_000_000_123, mode: 0o755 }]));
  assert.equal(r.results.length, 1);
  assert.equal(r.results[0].ok, true);
  const f = path.join(folder, 'new/deep/c.sh');
  assert.equal(fs.readFileSync(f, 'utf8'), 'echo hi');
  assert.deepEqual({ size: r.results[0].size, mtime: r.results[0].mtime }, stat(f));
  assert.ok(Math.abs(r.results[0].mtime! - 1_650_000_000_123) <= 1, 'the sender\'s time');
  assert.equal(fs.statSync(f).mode & 0o777, 0o755);
  assert.deepEqual(leftovers(folder), []);
});

test('push: over a file only when it is as expected; else refused and untouched', async () => {
  const f = path.join(folder, 'a.txt');
  const now = stat(f);
  // The right expect.
  const src = path.join(tmp, 'src2');
  let r = await syncPush(d, id, send(src, [{ path: 'a.txt', text: 'alpha 2', mtime: 1_700_000_005_000, expect: now }]));
  assert.equal(r.results[0].ok, true);
  assert.equal(fs.readFileSync(f, 'utf8'), 'alpha 2');
  // A stale expect (the file moved since the hub looked).
  r = await syncPush(d, id, send(src, [{ path: 'a.txt', text: 'alpha 3', mtime: 1_700_000_006_000, expect: now }]));
  assert.deepEqual([r.results[0].ok, r.results[0].why], [false, 'changed']);
  assert.equal(fs.readFileSync(f, 'utf8'), 'alpha 2', 'untouched');
  // It must not be there (null) but is.
  r = await syncPush(d, id, send(src, [{ path: 'a.txt', text: 'alpha 4', expect: null }]));
  assert.deepEqual([r.results[0].ok, r.results[0].why], [false, 'changed']);
  // It is expected but gone.
  r = await syncPush(d, id, send(src, [{ path: 'nothing-here.txt', text: 'z', expect: { size: 1, mtime: 1 } }]));
  assert.deepEqual([r.results[0].ok, r.results[0].why], [false, 'changed']);
  assert.ok(!fs.existsSync(path.join(folder, 'nothing-here.txt')));
  assert.deepEqual(leftovers(folder), []);
});

test('push: several files, the rest still written when one is refused', async () => {
  const src = path.join(tmp, 'src3');
  const r = await syncPush(d, id, send(src, [{ path: 'a.txt', text: 'x1', expect: null }, { path: 'm/one.txt', text: '1' }, { path: 'm/two.txt', text: '22' }]));
  assert.deepEqual(r.results.map((x) => x.ok), [false, true, true]);
  assert.equal(fs.readFileSync(path.join(folder, 'm/two.txt'), 'utf8'), '22');
});

test('push: never through a link out of the project, into .git or onto a temporary name', async () => {
  const src = path.join(tmp, 'src4');
  const r = await syncPush(d, id, send(src, [{ path: 'escape/evil.txt', text: 'evil' }, { path: '.git/hooks/pre-commit', text: 'evil' }, { path: 'x/.hydor-sync-abc', text: 'evil' }]));
  assert.deepEqual(r.results.map((x) => [x.ok, x.why]), [[false, 'link'], [false, 'git'], [false, 'temporary']]);
  assert.deepEqual(fs.readdirSync(outside), []);
  assert.ok(!fs.existsSync(path.join(folder, '.git/hooks')));
  assert.deepEqual(leftovers(folder, outside), []);
});

test('push: a broken bundle throws, and leaves nothing behind', async () => {
  const src = path.join(tmp, 'src5');
  const whole = await collect(send(src, [{ path: 'big/one.bin', text: 'a'.repeat(300_000), mtime: 1 }, { path: 'big/two.bin', text: 'b'.repeat(300_000), mtime: 1 }]));
  // Cut in the middle of the second file (the gzip stream is cut: the reader fails in the bundle or in the zip).
  const cut = Readable.from([whole.subarray(0, Math.floor(whole.length * 0.6))]);
  await assert.rejects(syncPush(d, id, cut));
  assert.deepEqual(leftovers(folder), []);
  assert.ok(!fs.existsSync(path.join(folder, 'big/two.bin')), 'the unfinished file is not there');
  // A bit flipped in a file's bytes: its hash fails.
  const bad = Buffer.from(await collect(send(src, [{ path: 'flip.txt', text: 'x'.repeat(1000) }])));
  const gz = (await import('node:zlib')).gunzipSync(bad);
  gz[gz.length - 200] ^= 0xff;
  await assert.rejects(syncPush(d, id, Readable.from([(await import('node:zlib')).gzipSync(gz)])), /intact|bundle/);
  assert.ok(!fs.existsSync(path.join(folder, 'flip.txt')));
  assert.deepEqual(leftovers(folder), []);
});

test('push: skills are written, listed, and their SKILL.md changes are in the history', async () => {
  const src = path.join(tmp, 'src6');
  const text = '---\nname: tidy\ndescription: Use when tidying the data folder, to keep it in order\n---\n\nTidy it.\n';
  let r = await syncPush(d, id, send(src, [{ area: 'skills', path: 'tidy/SKILL.md', text, mtime: 1_700_000_000_000 }, { area: 'skills', path: 'tidy/scripts/run.sh', text: 'echo', mtime: 1_700_000_000_000 }]));
  assert.deepEqual(r.results.map((x) => x.ok), [true, true]);
  assert.deepEqual(skillsOf(id).map((s) => s.name), ['tidy']);
  assert.ok(fs.existsSync(path.join(spaceSkillsDir(id), 'tidy/scripts/run.sh')));
  assert.equal(history(db, 'tidy', id)[0].action, 'create');
  const s = await syncState(d, id);
  assert.deepEqual(s.files.skills!.map((f) => f.path), ['tidy/SKILL.md', 'tidy/scripts/run.sh']);
  assert.ok(told.some((t) => t.id === 'skillpack'));
  const now = stat(path.join(spaceSkillsDir(id), 'tidy/SKILL.md'));
  r = await syncPush(d, id, send(src, [{ area: 'skills', path: 'tidy/SKILL.md', text: text + 'More.\n', mtime: 1_700_000_010_000, expect: now }]));
  assert.equal(r.results[0].ok, true);
  assert.equal(history(db, 'tidy', id)[0].action, 'update');
});

test('apply: a rename only when it is as expected and the new name is free', async () => {
  const f = path.join(folder, 'm/one.txt');
  const st = stat(f);
  let r = await syncApply(d, id, { rename: [{ area: 'folder', path: 'm/one.txt', expect: { size: 99, mtime: st.mtime }, to: 'm/one (conflict).txt' }] });
  assert.deepEqual([r.results[0].ok, r.results[0].why], [false, 'changed']);
  r = await syncApply(d, id, { rename: [{ area: 'folder', path: 'm/one.txt', expect: st, to: 'm/two.txt' }] });
  assert.deepEqual([r.results[0].ok, r.results[0].why], [false, 'taken']);
  r = await syncApply(d, id, { rename: [{ area: 'folder', path: 'm/one.txt', expect: st, to: 'm/one (conflict, gpu box, 2026-11-27 10.00).txt' }] });
  assert.equal(r.results[0].ok, true);
  assert.deepEqual({ size: r.results[0].size, mtime: r.results[0].mtime }, st, 'a renamed file keeps its time');
  assert.ok(!fs.existsSync(f));
  r = await syncApply(d, id, { rename: [{ area: 'folder', path: 'm/two.txt', expect: stat(path.join(folder, 'm/two.txt')), to: '../out.txt' }] });
  assert.equal(r.results[0].ok, false);
});

test('apply: removals go to the Trash, only when as expected; one already gone is done', async () => {
  const f = path.join(folder, 'm/two.txt');
  const st = stat(f);
  let r = await syncApply(d, id, { remove: [{ area: 'folder', path: 'm/two.txt', expect: { size: st.size, mtime: st.mtime + 5 } }] });
  assert.deepEqual([r.results[0].ok, r.results[0].why], [false, 'changed']);
  assert.ok(fs.existsSync(f));
  const before = (await listTrash()).items.length;
  r = await syncApply(d, id, { remove: [{ area: 'folder', path: 'm/two.txt', expect: st }, { area: 'folder', path: 'never-was.txt', expect: st }, { area: 'folder', path: '../x', expect: st }] });
  assert.deepEqual(r.results.map((x) => x.ok), [true, true, false]);
  assert.ok(!fs.existsSync(f));
  const trash = await listTrash();
  assert.equal(trash.items.length, before + 1);
  assert.ok(trash.items.some((i) => i.name.endsWith('two.txt')));
  // A skill's SKILL.md going is in its history.
  const sk = path.join(spaceSkillsDir(id), 'tidy/SKILL.md');
  await syncApply(d, id, { remove: [{ area: 'skills', path: 'tidy/SKILL.md', expect: stat(sk) }] });
  assert.equal(history(db, 'tidy', id)[0].action, 'remove');
});

test('apply: details and notes added and forgotten', async () => {
  const key = memoryKeyOf(folder);
  const r = await syncApply(d, id, {
    details: { name: 'Thesis (final)', description: '' },
    addNotes: [
      { hash: noteHash('note', 'from the other side'), kind: 'note', text: 'from the other side', createdAt: 5000 },
      { hash: noteHash('note', 'duplicate'), kind: 'note', text: 'duplicate', createdAt: 5000 },
      { hash: 'x', kind: 'finding', text: 'no data', createdAt: 5000 },
    ],
    forgetNotes: [noteHash('note', 'The data is in /mnt')],
  });
  assert.equal(r.results.find((x) => x.op === 'details')!.ok, true);
  assert.equal(spaceById(db, id)!.name, 'Thesis (final)');
  assert.equal(spaceById(db, id)!.description, undefined);
  assert.equal(spaceById(db, id)!.color, 'green', 'what was not given stays');
  const texts = entries(db, { scope: 'repo', scopeKey: key, kinds: ['note'] }).map((e) => e.text).sort();
  assert.deepEqual(texts, ['duplicate', 'duplicate', 'from the other side'], 'the duplicate already there is not added again; the forgotten one is gone');
  assert.equal(r.results.find((x) => x.op === 'notes')!.ok, false, 'a finding without its data is said');
  const s = await syncState(d, id);
  assert.equal(s.notes.length, 2);
});

test('mark: set, unchanged, cleared only by its own link, PATCH leaves it alone', async () => {
  const mark = { link: 'l1', by: { id: 'm1', name: 'laptop' }, peer: { name: 'GPU box', project: 'sp2', projectName: 'Thesis' }, state: 'ok' as const, at: 5 };
  told.length = 0;
  assert.equal(setSyncMark(d, id, mark), true);
  assert.equal(spaceById(db, id)!.sync!.peer.name, 'GPU box');
  assert.ok(told.some((t) => t.id === 'spaces'));
  told.length = 0;
  assert.equal(setSyncMark(d, id, mark), false, 'the same mark is no change');
  assert.equal(told.length, 0);
  assert.throws(() => setSyncMark(d, id, { link: 'l1' }), /mark:/);
  assert.equal(setSyncMark(d, id, null, 'other-link'), false, 'not its link');
  assert.ok(spaceById(db, id)!.sync);
  const { updateSpace } = await import('../index.ts');
  updateSpace(db, id, { name: 'Thesis again', sync: null });
  assert.ok(spaceById(db, id)!.sync, 'a PATCH keeps it');
  assert.equal(setSyncMark(d, id, null, 'l1'), true);
  assert.equal(spaceById(db, id)!.sync, undefined);
});

test('keeper marks: primary stays stable and conditional stops keep other peers', async () => {
  const first = { link: 'hub-1', by: { id: 'self', name: 'Hub' }, peer: { name: 'One', project: 'p1', projectName: 'P', machine: 'm1' }, state: 'ok' as const };
  const second = { ...first, link: 'hub-2', peer: { ...first.peer, name: 'Two', machine: 'm2' } };
  setSyncMark(d, id, { ...first, link: 'incoming', by: { id: 'other', name: 'Other' } });
  assert.throws(() => setSyncMark(d, id, first, undefined, true), /another machine/);
  assert.equal(spaceById(db, id)!.sync!.link, 'incoming');
  setSyncMark(d, id, null, 'incoming');
  setSyncMark(d, id, first, undefined, true);
  setSyncMark(d, id, second, undefined, true);
  assert.equal(spaceById(db, id)!.sync!.link, first.link);
  assert.deepEqual(spaceById(db, id)!.syncPeers!.map((m) => m.peer.machine), ['m1', 'm2']);
  assert.equal(setSyncMark(d, id, null, 'unrelated'), false);
  assert.throws(() => setSyncMark(d, id, { ...first, link: 'foreign' }), /already kept in sync/);
  setSyncMark(d, id, null, first.link);
  assert.equal(spaceById(db, id)!.sync!.link, second.link);
  assert.deepEqual(spaceById(db, id)!.syncPeers!.map((m) => m.link), [second.link]);
  setSyncMark(d, id, null, second.link);
  assert.equal(spaceById(db, id)!.sync, undefined);
});

test('links: nothing is read, written, renamed or removed through a symbolic link', async () => {
  // `escape` is a link to a folder outside the project; `selflink` a link to a file there, inside the project.
  put(outside, 'y.txt', 'outside y', 1_600_000_000_000);
  put(outside, 'deep/w.txt', 'outside w', 1_600_000_000_000);
  fs.symlinkSync(path.join(outside, 'y.txt'), path.join(folder, 'selflink.txt'));
  put(folder, 'real.txt', 'real', 1_600_000_000_000);
  const snapshot = () => JSON.stringify(everything(outside).map((f) => [f, fs.readFileSync(path.join(outside, f), 'utf8'), stat(path.join(outside, f))]));
  const before = snapshot();
  // A push to <link>/x, <link>/deep/new and onto the link itself.
  const src = path.join(tmp, 'src7');
  const r = await syncPush(d, id, send(src, [{ path: 'escape/x.txt', text: 'evil' }, { path: 'escape/deep/new.txt', text: 'evil' }, { path: 'selflink.txt', text: 'evil', expect: stat(path.join(folder, 'selflink.txt')) }]));
  assert.deepEqual(r.results.map((x) => [x.ok, x.why]), [[false, 'link'], [false, 'link'], [false, 'link']]);
  // A remove of <link>/y, a rename into <link>/z and one out of it, and of the link itself.
  const y = stat(path.join(outside, 'y.txt'));
  const a = await syncApply(d, id, {
    remove: [{ area: 'folder', path: 'escape/y.txt', expect: y }, { area: 'folder', path: 'selflink.txt', expect: y }],
    rename: [
      { area: 'folder', path: 'real.txt', expect: stat(path.join(folder, 'real.txt')), to: 'escape/z.txt' },
      { area: 'folder', path: 'escape/y.txt', expect: y, to: 'taken-from-outside.txt' },
    ],
  });
  assert.deepEqual(a.results.map((x) => [x.op, x.ok, x.why]), [['rename', false, 'link'], ['rename', false, 'link'], ['remove', false, 'link'], ['remove', false, 'link']]);
  // Hashes and pulls do not follow it either.
  const h = await syncHashes(d, id, [{ area: 'folder', path: 'escape/y.txt' }, { area: 'folder', path: 'real.txt' }]);
  assert.deepEqual([h.hashes['folder\nescape/y.txt'], h.hashes['folder\nreal.txt']], [null, sha('real')]);
  const seen: string[] = [];
  await readBundle(syncPull(d, id, [{ area: 'folder', path: 'escape/y.txt', ...stat(path.join(outside, 'y.txt')) }, { area: 'folder', path: 'real.txt', ...stat(path.join(folder, 'real.txt')) }]), {
    async file(rec, body) {
      seen.push(rec.path);
      await collect(body);
    },
  });
  assert.deepEqual(seen, ['real.txt']);
  // Nothing outside changed, nothing arrived inside, the real file is where it was.
  assert.equal(snapshot(), before);
  assert.ok(fs.existsSync(path.join(folder, 'real.txt')) && fs.lstatSync(path.join(folder, 'selflink.txt')).isSymbolicLink());
  assert.ok(!fs.existsSync(path.join(folder, 'taken-from-outside.txt')));
  assert.deepEqual(leftovers(folder, outside), []);
  fs.rmSync(path.join(folder, 'selflink.txt'));
});

test('files arriving in the folder are told to the pages: one \'files\' feature event with the folder, at most one in 500 ms, the last never lost; skills and nothing written tell none', async () => {
  const filesTold = () => told.filter((e) => e.id === 'files');
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  // What the earlier tests wrote has been told, and the half second after it is over.
  await sleep(1200);
  told.length = 0;
  const src = path.join(tmp, 'src-files');
  // One push: one event, with the project's folder.
  await syncPush(d, id, send(src, [{ path: 'fev1.txt', text: '1', mtime: 1_700_000_000_000 }]));
  assert.deepEqual(filesTold().map((e) => e.data), [{ folder }]);
  // A push right after it: held back, and told once the half second is over; three pushes make that one.
  await syncPush(d, id, send(src, [{ path: 'fev2.txt', text: '2' }]));
  await syncPush(d, id, send(src, [{ path: 'fev3.txt', text: '3' }]));
  await syncPush(d, id, send(src, [{ path: 'fev4.txt', text: '4' }]));
  assert.equal(filesTold().length, 1);
  await sleep(700);
  assert.equal(filesTold().length, 2);
  // A removal through syncApply tells too.
  await sleep(600);
  const st = stat(path.join(folder, 'fev1.txt'));
  await syncApply(d, id, { remove: [{ area: 'folder', path: 'fev1.txt', expect: st }] });
  assert.equal(filesTold().length, 3);
  // A push that writes nothing (the place changed since the hub looked), a skill, and details alone tell no page about the folder.
  await sleep(600);
  await syncPush(d, id, send(src, [{ path: 'fev2.txt', text: 'other', expect: null }]));
  assert.ok(fs.readFileSync(path.join(folder, 'fev2.txt'), 'utf8') === '2');
  await syncPush(d, id, send(src, [{ area: 'skills', path: 'tidy-files/SKILL.md', text: '---\nname: tidy-files\ndescription: Use when tidying the files, to keep them in order\n---\n# Tidy\n\n1. Look.\n2. Sort.\n3. Report.\n' }]));
  await syncApply(d, id, { details: { description: 'about it still' } });
  await sleep(700);
  assert.equal(filesTold().length, 3);
  for (const f of ['fev2.txt', 'fev3.txt', 'fev4.txt']) fs.rmSync(path.join(folder, f), { force: true });
  fs.rmSync(path.join(spaceSkillsDir(id), 'tidy-files'), { recursive: true, force: true });
});

// ---- agents and settings ----------------------------------------------------------------------------------------

const agentsFolder = path.join(tmp, 'agents-proj');
fs.mkdirSync(agentsFolder);
const P = createSpace(db, { name: 'Shop', folder: agentsFolder, wikiMemory: false });
fs.mkdirSync(path.join(tmp, 'other-proj'));
const Q = createSpace(db, { name: 'Other', folder: path.join(tmp, 'other-proj'), wikiMemory: false });
const agentsOp = async (body: object) => (await syncApply(d, P.id, { agents: body as never })).results.find((r) => r.op === 'agents')! as { ok: boolean; why?: string; made: { key: string; id: string }[]; saved: { key: string; def: any }[]; kept: string[]; failed: { key?: string; id?: string; why: string }[] };
const settingsOp = async (body: object) => (await syncApply(d, P.id, { settings: body as never })).results.find((r) => r.op === 'settings')! as { ok: boolean; why?: string; failed: string[] };
const theirs = (o: object = {}) => ({ name: 'Scout', icon: 'telescope', description: 'finds', instructions: 'Find it.', folder: 'project', ...o });

test('state: no agents and no settings at first; its own agents, the one it starts as when that works everywhere, and how many there are in all', async () => {
  let s = await syncState(d, P.id);
  assert.deepEqual([s.agents, s.agentsInAll, s.agentsElsewhere, s.settings], [[], 0, [], { wikiMemory: false }]);
  const own = saveAssistant(db, { name: 'Own', instructions: 'x', projects: [P.id], source: '/home/me/.claude/agents/own.md', output: { to: [{ kind: 'library', page: 'pg1' }, { kind: 'sheet', page: 'sh1', tab: 'Runs' }, { kind: 'notify' }] }, tools: [] });
  const everywhere = saveAssistant(db, { name: 'Everywhere', instructions: 'y' });
  const other = saveAssistant(db, { name: 'Others', instructions: 'z', projects: [Q.id] });
  s = await syncState(d, P.id);
  assert.deepEqual(s.agents!.map((a) => a.id), [own.id]);
  assert.deepEqual([s.agentsInAll, s.agentsElsewhere], [3, [{ id: everywhere.id, everywhere: true }, { id: other.id }]]);
  const def = s.agents![0].def as any;
  for (const k of ['id', 'projects', 'builtin', 'source']) assert.ok(!(k in def), k);
  assert.deepEqual(def.output.to, [{ kind: 'library' }, { kind: 'sheet', tab: 'Runs' }, { kind: 'notify' }], 'without the pages it has here');
  assert.deepEqual(def.tools, [], 'nothing it may use is not everything');
  updateSpace(db, P.id, { assistant: everywhere.id });
  s = await syncState(d, P.id);
  assert.deepEqual([s.agents!.map((a) => a.id), s.settings], [[own.id, everywhere.id], { assistant: everywhere.id, wikiMemory: false }]);
  updateSpace(db, P.id, { assistant: 'general' });
  assert.deepEqual((await syncState(d, P.id)).agents!.map((a) => a.id), [own.id], 'a built-in is none of them');
  updateSpace(db, P.id, { assistant: '', sharedKnowledge: false, memoryShared: false, wikiDocumentLimit: 12 });
  setSpaceSwitch(db, P.id, { name: 'tidy', on: false });
  setSpaceSwitch(db, P.id, { name: 'pdf:read', agent: 'claude', on: true });
  assert.deepEqual((await syncState(d, P.id)).settings, { sharedKnowledge: false, wikiMemory: false, wikiDocumentLimit: 12, memoryShared: false, switches: { 'claude:pdf:read': true, tidy: false } });
  updateSpace(db, P.id, { sharedKnowledge: true, memoryShared: true, wikiDocumentLimit: null });
  removeAssistant(db, own.id);
});

test('agents: one is made in this project alone, changed with what is its machine\'s own kept, and each is told as it is now', async () => {
  told.length = 0;
  let r = await agentsOp({ save: [{ key: 'a1', def: theirs({ id: 'evil', projects: ['x'], builtin: true, source: '/etc/passwd', output: { to: [{ kind: 'library', page: 'theirs' }, { kind: 'sheet' }] }, canAsk: ['general'] }) }], drop: [] });
  assert.ok(r.ok, r.why);
  assert.equal(r.made.length, 1);
  const id = r.made[0].id;
  let a = findAssistant(db, id)!;
  assert.notEqual(id, 'evil');
  assert.deepEqual([a.projects, a.source, a.builtin, a.output!.to, a.canAsk], [[P.id], undefined, undefined, [{ kind: 'library' }, { kind: 'sheet' }], ['general']]);
  assert.deepEqual(r.saved, [{ key: 'a1', def: agentDef(a) }]);
  assert.ok(told.some((t) => t.id === 'assistants'));
  assert.match(agentVersions(db, id)[0].line, /Kept in step with its project on another machine/);
  // It is the person's here as well: other projects, pages of its own, where it was imported from, examples.
  saveAssistant(db, { ...a, projects: [P.id, Q.id], source: '/mine.md', output: { to: [{ kind: 'library', page: 'here1' }, { kind: 'sheet', page: 'here2' }] }, examples: [{ id: 'e1', message: 'try' }] });
  a = findAssistant(db, id)!;
  r = await agentsOp({ save: [{ id, key: 'a1', expect: defHash(agentDef(a)), def: theirs({ instructions: 'Anew.', output: { to: [{ kind: 'sheet', tab: 'T' }, { kind: 'library' }, { kind: 'notify' }] } }) }], drop: [] });
  assert.ok(r.ok, r.why);
  a = findAssistant(db, id)!;
  assert.deepEqual([a.instructions, a.projects, a.source, a.output!.to, a.examples, r.made], ['Anew.', [P.id, Q.id], '/mine.md', [{ kind: 'sheet', page: 'here2', tab: 'T' }, { kind: 'library', page: 'here1' }, { kind: 'notify' }], undefined, []]);
  // A new page each run has none.
  r = await agentsOp({ save: [{ id, key: 'a1', def: theirs({ output: { to: [{ kind: 'library', each: 'new' }] } }) }] });
  assert.deepEqual(findAssistant(db, id)!.output!.to, [{ kind: 'library', each: 'new' }]);
});

test('agents: one changed here since the hub looked, one of no project of this, a built-in and what is no agent are refused in words, and the rest goes on', async () => {
  const mine = allAssistants(db).find((x) => x.name === 'Scout')!;
  const other = allAssistants(db).find((x) => x.name === 'Others')!;
  const before = JSON.stringify([mine, other]);
  const r = await agentsOp({
    save: [
      { id: mine.id, key: '1', expect: defHash({ name: 'as it was' }), def: theirs() },
      { id: other.id, key: '2', def: theirs() },
      { id: 'general', key: '3', def: theirs({ name: 'General' }) },
      { id: 'not-there', key: '4', def: theirs() },
      { key: '5', def: null },
      { key: '6', def: theirs({ name: '  ' }) },
      { key: '7', def: theirs({ name: 'Mailer', output: { to: [{ kind: 'email', to: 'not an address' }] } }) },
      null,
      { key: '8', def: theirs({ name: 'Good one' }) },
    ],
    drop: [{ id: 'general' }, { id: other.id, deleted: true }, { id: 'not-there', deleted: true }, { id: mine.id, expect: 'x', deleted: true }, 5],
  });
  assert.equal(r.ok, false);
  assert.deepEqual(r.failed.filter((f) => f.key).map((f) => [f.key, f.why]), [['1', 'changed'], ['2', 'changed'], ['3', 'A built-in agent stays as it is'], ['4', 'changed'], ['5', 'It is not an agent'], ['6', 'Give the agent a name'], ['7', '“not an address” is not an email address']]);
  assert.deepEqual(r.failed.filter((f) => !f.key && f.id).map((f) => [f.id, f.why]), [['general', 'A built-in agent stays as it is'], [mine.id, 'changed']]);
  assert.deepEqual(r.made.map((m) => m.key), ['8']);
  assert.equal(JSON.stringify([findAssistant(db, mine.id), findAssistant(db, other.id)]), before, 'none of them was touched');
  // Not a body at all.
  for (const body of [{ save: 'x' }, { drop: new Array(1000).fill({ id: 'a' }) }]) assert.equal((await agentsOp(body)).ok, false);
  removeAssistant(db, r.made[0].id);
});

test('agents dropped: deleted when it works only here; one that works in other projects only leaves this one; one with schedules, one that works everywhere and one that only left the project there stay', async () => {
  const make = (name: string, o: object = {}) => saveAssistant(db, { name, instructions: 'i', projects: [P.id], ...o });
  const only = make('Only');
  const both = make('Both', { projects: [P.id, Q.id] });
  const bothHere = make('Both with one here', { projects: [P.id, Q.id] });
  // Most schedules only have a folder: the project is the one it is in.
  const bothFolder = make('Both with one in its folder', { projects: [P.id, Q.id] });
  const timed = make('Timed');
  const left = make('Left');
  const everywhere = allAssistants(db).find((x) => x.name === 'Everywhere')!;
  updateSpace(db, P.id, { assistant: everywhere.id });
  updateSpace(db, Q.id, { assistant: only.id });
  schedules = [{ extra: { assistant: timed.id } }, { extra: { assistant: both.id, space: Q.id }, cwd: path.join(P.folder, 'x') }, { extra: { assistant: both.id }, cwd: Q.folder }, { extra: { assistant: bothHere.id, space: P.id } }, { extra: { assistant: bothFolder.id }, cwd: path.join(P.folder, 'reports') }];
  const drop = (a: { id: string }, deleted = true) => ({ id: a.id, expect: defHash(agentDef(findAssistant(db, a.id)!)), deleted });
  const r = await agentsOp({ save: [], drop: [drop(only), drop(both), drop(bothHere), drop(bothFolder), drop(timed), drop(left, false), drop(everywhere)] });
  assert.ok(r.ok, r.why);
  assert.deepEqual(r.kept, [bothHere.id, bothFolder.id, timed.id, left.id, everywhere.id]);
  assert.equal(findAssistant(db, only.id), null);
  assert.equal(spaceById(db, Q.id)!.assistant, undefined, 'a project that started as it starts as the default');
  assert.deepEqual(findAssistant(db, both.id)!.projects, [Q.id]);
  assert.deepEqual([bothHere, timed, left].map((a) => findAssistant(db, a.id)!.projects?.includes(P.id)), [true, true, true]);
  assert.ok(findAssistant(db, everywhere.id));
  // Asked again: done is done.
  assert.deepEqual(await agentsOp({ drop: [{ id: only.id, deleted: true }, { id: both.id, deleted: true }] }), { op: 'agents', ok: true, made: [], saved: [], kept: [], failed: [] });
  // With no schedules to look at (the app is still starting), none is deleted.
  const r2 = (await syncApply({ ...d, scheduler: undefined } as never, P.id, { agents: { drop: [drop(left)] } })).results[0] as { kept: string[] };
  assert.deepEqual(r2.kept, [left.id]);
  schedules = [];
  updateSpace(db, P.id, { assistant: '' });
  for (const a of allAssistants(db).filter((x) => !x.builtin)) removeAssistant(db, a.id);
});

test('settings: each on its own, null as if never set, a wrong one said and the rest set; the pages hear of it', async () => {
  const a = saveAssistant(db, { name: 'Starter', instructions: 'i', projects: [P.id] });
  told.length = 0;
  let r = await settingsOp({ assistant: a.id, sharedKnowledge: false, memoryShared: false, wikiMemory: true, wikiDocumentLimit: 7, switches: { tidy: null, 'codex:x': true, other: false } });
  assert.deepEqual(r, { op: 'settings', ok: true, failed: [] });
  let s = spaceById(db, P.id)!;
  assert.deepEqual([s.assistant, s.sharedKnowledge, s.memoryShared, s.wikiMemory, s.wikiDocumentLimit, spaceSwitches(db, P.id)], [a.id, false, false, true, 7, { 'claude:pdf:read': true, 'codex:x': true, other: false }]);
  assert.deepEqual(['spaces', 'wiki', 'skillpack'].map((id) => told.some((t) => t.id === id)), [true, true, true]);
  r = await settingsOp({ assistant: 'no-such-agent', sharedKnowledge: 'no', wikiDocumentLimit: 1e9, memoryShared: null, switches: { '../evil': true, good: true, bad: 'yes' } });
  assert.deepEqual([r.ok, r.failed], [false, ['assistant', 'sharedKnowledge', 'wikiDocumentLimit', 'switches/../evil', 'switches/bad']]);
  s = spaceById(db, P.id)!;
  assert.deepEqual([s.assistant, s.sharedKnowledge, s.memoryShared, s.wikiDocumentLimit, spaceSwitches(db, P.id).good], [a.id, false, undefined, 7, true]);
  r = await settingsOp({ assistant: null, sharedKnowledge: null, wikiMemory: null, wikiDocumentLimit: null });
  s = spaceById(db, P.id)!;
  assert.deepEqual([r.ok, s.assistant, s.sharedKnowledge, s.wikiMemory, s.wikiDocumentLimit], [true, undefined, undefined, undefined, undefined]);
  assert.deepEqual([s.name, s.color, s.folder], [P.name, P.color, P.folder], 'what was not given stays');
  updateSpace(db, P.id, { wikiMemory: false });
  removeAssistant(db, a.id);
});

test('what another machine says is checked: agents that are not all agents, settings that are not, results with parts missing', async () => {
  const ok = { agents: [{ id: 'x', name: 'X', def: { name: 'X' } }], agentsInAll: 1, agentsElsewhere: [{ id: 'y', everywhere: true }, { id: 'z' }] };
  assert.deepEqual(checkedAgents(ok)!.elsewhere, [{ id: 'y', everywhere: true }, { id: 'z' }]);
  for (const bad of [{}, { ...ok, agents: undefined }, { ...ok, agentsInAll: undefined }, { ...ok, agentsElsewhere: undefined }, { ...ok, agents: [...ok.agents, { id: 'q', name: 'Q' }] }, { ...ok, agents: [ok.agents[0], ok.agents[0]] }, { ...ok, agents: [{ id: 5, name: 'X', def: {} }] }, { ...ok, agents: new Array(500).fill(ok.agents[0]) }]) assert.equal(checkedAgents(bad as never), null);
  assert.equal(checkedAgents({ ...ok, agentsInAll: 0 })!.inAll, 1, 'never fewer than it lists');
  assert.deepEqual(checkedSettings({ assistant: 'x', switches: { a: true } }), { assistant: 'x', switches: { a: true } });
  for (const bad of [undefined, null, [], 'x', { assistant: 5 }, { wikiMemory: 'yes' }, { switches: { a: 1 } }, { switches: [] }]) assert.equal(checkedSettings(bad), null);
  assert.equal(checkedAgentsResult(undefined), null);
  assert.deepEqual(checkedAgentsResult({ op: 'agents', ok: 'yes', made: [{ key: 'k' }, { key: 'k', id: 'i' }], saved: 5, kept: [1, 'x'], failed: [{}] }), { op: 'agents', ok: false, made: [{ key: 'k', id: 'i' }], saved: [], kept: ['x'], failed: [{ why: 'it could not be done' }] });
});

// ---- a shared folder --------------------------------------------------------------------------------------------

test('files: false: the folder is not looked at, nor a wiki in it (or that would be made in it); skills and the rest are there', async () => {
  const big = path.join(tmp, 'shared-proj');
  put(big, 'a.txt', 'alpha');
  // A folder of the project nobody may read: a walk would say so.
  const S = createSpace(db, { name: 'Shared', folder: big, wikiMemory: true });
  put(spaceSkillsDir(S.id), 'one/SKILL.md', '---\nname: one\ndescription: d\n---\n');
  const state = () => syncState(d, S.id, { files: false });
  // Its wiki is in the app's own folder: kept in step.
  let s = await state();
  assert.deepEqual([s.files.folder, s.files.wiki, s.files.skills!.map((f) => f.path)], [null, [], ['one/SKILL.md']]);
  // The whole state otherwise lists it.
  assert.deepEqual((await syncState(d, S.id)).files.folder!.map((f) => f.path), ['a.txt']);
  // In the project's folder: not there yet (it would be made in it), then there.
  const had = setWikiSettings(db, { projectWikis: 'folder' });
  assert.equal((await state()).files.wiki, null);
  wikiRoot(db, S.id, { create: true });
  assert.equal((await state()).files.wiki, null);
  assert.ok((await syncState(d, S.id)).files.wiki, 'an ordinary link keeps it in step');
  fs.rmSync(path.join(big, '.wiki'), { recursive: true, force: true });
  setWikiSettings(db, { ...had, projectWikis: 'hub' });
  // Named by its AGENTS.md: in the folder too.
  put(big, 'AGENTS.md', '- Wiki: `notes/wiki`\n');
  assert.equal((await state()).files.wiki, null);
  fs.rmSync(path.join(big, 'AGENTS.md'));
  assert.deepEqual((await state()).files.wiki, []);
  // A hub inside the project's folder: in it as well.
  const hub = setWikiSettings(db, {}).hubPath;
  setWikiSettings(db, { hubPath: path.join(big, 'hub') });
  assert.equal((await state()).files.wiki, null);
  setWikiSettings(db, { hubPath: hub });
  // Not there now (a drive that is not connected): said, and its wiki is not an empty one.
  fs.renameSync(big, `${big}-away`);
  s = await state();
  assert.deepEqual([s.away, s.files.wiki], [true, null]);
  fs.renameSync(`${big}-away`, big);
  assert.equal((await state()).away, undefined);
});

test('the guard: in a project whose mark says its folder is shared nothing of it is listed, read, written, renamed or removed, whoever asks', async () => {
  const S = spaceById(db, (db.prepare("select id from spaces where json_extract(data, '$.name') = 'Shared'").get() as { id: string }).id)!;
  put(S.folder, 'sub/b.txt', 'bravo', 1_700_000_000_000);
  const snap = () => JSON.stringify(everything(S.folder).map((f) => [f, fs.readFileSync(path.join(S.folder, f), 'utf8'), stat(path.join(S.folder, f))]));
  const mark = { link: 'sh1', by: { id: 'm1', name: 'laptop' }, peer: { name: 'NAS', project: 'sp2', projectName: 'Shared' }, state: 'ok' as const, shared: true as const };
  setSyncMark(d, S.id, mark);
  assert.equal(spaceById(db, S.id)!.sync!.shared, true);
  const before = snap();
  // The state without asking for it.
  assert.equal((await syncState(d, S.id)).files.folder, null);
  const src = path.join(tmp, 'src-shared');
  const st = stat(path.join(S.folder, 'sub/b.txt'));
  const push = await syncPush(d, S.id, send(src, [{ path: 'new.txt', text: 'evil' }, { path: 'sub/b.txt', text: 'evil', expect: st }, { area: 'skills', path: 'two/SKILL.md', text: '---\nname: two\ndescription: d\n---\n' }]));
  assert.deepEqual(push.results.map((x) => [x.area, x.ok, x.why]), [['folder', false, 'shared'], ['folder', false, 'shared'], ['skills', true, undefined]]);
  const r = await syncApply(d, S.id, { rename: [{ area: 'folder', path: 'sub/b.txt', expect: st, to: 'c.txt' }], remove: [{ area: 'folder', path: 'sub/b.txt', expect: st }, { area: 'folder', path: 'never.txt', expect: st }] });
  assert.deepEqual(r.results.map((x) => [x.op, x.ok, x.why]), [['rename', false, 'shared'], ['remove', false, 'shared'], ['remove', false, 'shared']]);
  // A wiki in the folder is the folder's, also when it would only be made there.
  const had = setWikiSettings(db, { projectWikis: 'folder' });
  assert.equal((await syncPush(d, S.id, send(src, [{ area: 'wiki', path: 'wiki/x.md', text: 'evil' }]))).results[0].ok, false);
  wikiRoot(db, S.id, { create: true });
  const mid = snap();
  const w = await syncPush(d, S.id, send(src, [{ area: 'wiki', path: 'wiki/x.md', text: 'evil' }]));
  assert.deepEqual([w.results[0].ok, snap()], [false, mid]);
  fs.rmSync(path.join(S.folder, '.wiki'), { recursive: true, force: true });
  setWikiSettings(db, { ...had, projectWikis: 'hub' });
  // Nothing of it is read out either.
  assert.deepEqual((await syncHashes(d, S.id, [{ area: 'folder', path: 'sub/b.txt' }])).hashes, { 'folder\nsub/b.txt': null });
  assert.equal(snap(), before);
  // A keeper that went back to an older Hydor does not say `shared` any more: it stays so while the link is the same.
  const { shared: _s, ...older } = mark;
  setSyncMark(d, S.id, { ...older, state: 'waiting' });
  assert.deepEqual([spaceById(db, S.id)!.sync!.state, spaceById(db, S.id)!.sync!.shared], ['waiting', true]);
  // A moved project's last step: refused, the folder is not put in the Trash.
  const trashed = (await listTrash()).items.length;
  await assert.rejects(leave(d, S.id, { to: 'gpu' }), (e: any) => e.status === 409 && e.message === 'Its folder is shared with NAS: stop that first');
  assert.deepEqual([snap(), (await listTrash()).items.length, !!spaceById(db, S.id)], [before, trashed, true]);
  // Another link's mark, or none, is what it says.
  setSyncMark(d, S.id, { ...older, link: 'ordinary' });
  assert.equal(spaceById(db, S.id)!.sync!.shared, undefined);
  assert.deepEqual((await syncState(d, S.id)).files.folder!.map((f) => f.path), ['a.txt', 'sub/b.txt']);
  setSyncMark(d, S.id, null);
});

test('leaving: the mark goes before anything else does, so no round takes what leaves for removals', async () => {
  const f = path.join(tmp, 'leaver');
  put(f, 'x.txt', 'x');
  const L = createSpace(db, { name: 'Leaver', folder: f, wikiMemory: false });
  const a = saveAssistant(db, { name: 'Goes', instructions: 'i', projects: [L.id] });
  setSyncMark(d, L.id, { link: 'ord', by: { id: 'm1', name: 'laptop' }, peer: { name: 'GPU box', project: 'sp2', projectName: 'Leaver' }, state: 'ok' });
  const going = leave(d, L.id, { to: 'gpu' });
  assert.equal(spaceById(db, L.id)?.sync, undefined, 'at once');
  // A state asked for in the middle of it has no mark, or no project.
  const s = await syncState(d, L.id).then((v) => v.mark, (e) => e.status);
  assert.ok(s === null || s === 404, String(s));
  await going;
  assert.equal(findAssistant(db, a.id), null);
  assert.equal(spaceById(db, L.id), null);
});

test('nothing temporary was left anywhere', async () => {
  assert.deepEqual(leftovers(folder, outside, spaceSkillsDir(id).replace(/\/skills$/, '')), []);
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
console.log(`${passed}/${tests.length} sync-endpoint tests passed`);
process.exit(0);
