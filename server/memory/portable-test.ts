// Portable memory through the same HTTP routes the settings and project menus use.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import Fastify from 'fastify';
import { HttpError } from '../auth.ts';
import { kvSet, openDb } from '../db.ts';
import type { Deps } from '../features/types.ts';
import { createSpace, updateSpace } from '../spaces/index.ts';
import { OWNER_USER } from '../users/rbac.ts';
import { setRequestUser } from '../users/request.ts';
import { wikiRoot } from '../wiki/roots.ts';
import { setWikiSettings } from '../wiki/settings/settings.ts';
import { addDispute, disputedBy } from './authority.ts';
import { keysOf, setKeys } from './keys.ts';
import { PORTABLE_BODY_LIMIT } from './portable-wiki.ts';
import { userProfile } from './profile.ts';
import { isExposed, recordProvenance } from './provenance.ts';
import { memoryRoutes } from './routes.ts';
import { addEntry, archiveEntry, childrenOf, clearAll, deleteEntry, entries, getEntry, history, memorySchema, repoRoot, setLinks, updateEntry } from './store.ts';
import { supersedeSchema } from './supersede.ts';
import { setTriggers, triggersOf } from './triggers.ts';

const data = process.env.DATA_DIR;
assert.ok(data?.startsWith('/tmp/'), 'Run with a scratch DATA_DIR under /tmp');
const FULL = '/api/memory/export?format=bundle';
const PREVIEW = '/api/memory/import/preview';
const IMPORT = '/api/memory/import';
const GLOBAL = { scope: 'global', scopeKey: '' } as const;
const BY = { source: 'user', at: 1900000000000 } as const;

function install(t: TestContext) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(data!, 'portable-')));
  const db = openDb(path.join(root, 'db.sqlite'));
  kvSet(db, 'memory.meaning', '0');
  setWikiSettings(db, { hubPath: path.join(root, 'hub') });
  const events: unknown[] = [];
  const app = Fastify({ bodyLimit: 1024 });
  app.setErrorHandler((err: Error & { statusCode?: number }, _req, reply) => {
    void reply.code(err instanceof HttpError ? err.status : err.statusCode ?? 500).send({ error: err.message });
  });
  app.addHook('onRequest', async (req) => {
    if (req.headers['x-test-admin']) setRequestUser(req, { ...OWNER_USER, isOwner: false, id: 'other-admin' });
  });
  memoryRoutes({ app, db, broadcast: (event: unknown) => events.push(event), sessions: { summary: () => undefined } } as unknown as Deps);
  t.after(async () => {
    await app.close();
    db.close();
    fs.rmSync(root, { recursive: true, force: true });
  });
  const project = (name: string, relative: string) => {
    const folder = path.join(root, relative);
    fs.mkdirSync(folder, { recursive: true });
    return createSpace(db, { name, folder });
  };
  const post = (url: string, payload: object) => app.inject({ method: 'POST', url, payload });
  const backup = async (project?: string) => {
    const response = await app.inject({ url: FULL + (project ? '&project=' + project : '') });
    assert.equal(response.statusCode, 200, response.body);
    assert.equal(response.headers['cache-control'], 'no-store');
    return response.json();
  };
  return { root, db, app, project, events, post, backup };
}

const repo = (folder: string) => ({ scope: 'repo', scopeKey: repoRoot(folder) ?? folder }) as const;
const write = (root: string, file: string, contents: string | Buffer) => {
  const dest = path.join(root, file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, contents);
};

test('full and scoped bundles include archived notes and the actual wiki, and omit session/deleted notes', async (t) => {
  const a = install(t);
  const shop = a.project('Shop', 'shop');
  const other = a.project('Exploration', 'experiment');
  const orphan = repo(path.join(a.root, 'old-code'));
  const note = addEntry(a.db, { ...repo(shop.folder), text: 'Shop note' }, { ...BY, session: 'original-session', turn: 'original-turn' });
  archiveEntry(a.db, note.id, { ...BY, why: 'Kept for history' });
  const gone = addEntry(a.db, { ...repo(shop.folder), text: 'Deleted note' }, BY);
  deleteEntry(a.db, gone.id, BY);
  addEntry(a.db, { ...GLOBAL, text: 'Personal note' }, BY);
  addEntry(a.db, { ...orphan, text: 'Orphan note' }, BY);
  addEntry(a.db, { scope: 'session', scopeKey: 'original-session', text: 'Session-only note' }, BY);
  addEntry(a.db, { ...repo(other.folder), text: 'Other note' }, BY);
  const shopWiki = wikiRoot(a.db, shop.id, { create: true })!;
  const sharedWiki = wikiRoot(a.db, null, { create: true })!;
  write(shopWiki, 'wiki/shop.md', 'Shop article');
  write(shopWiki, 'raw/source.pdf', Buffer.from([0, 255, 12, 42]));
  write(shopWiki, 'index.md', 'Portfolio index');
  write(shopWiki, 'output/projects/shop/plan.md', 'Plan');
  write(shopWiki, '.archive/archive.md', 'Old archive');
  write(sharedWiki, 'wiki/shared.md', 'Shared article');
  write(shop.folder, 'knowledge-original.pdf', 'Original Knowledge document');
  if (process.platform !== 'win32') {
    fs.symlinkSync(path.join(shop.folder, 'knowledge-original.pdf'), path.join(shopWiki, 'raw', 'symlink.pdf'));
    fs.symlinkSync(path.join(sharedWiki, 'wiki'), path.join(shopWiki, 'wiki', 'shared-link'));
  }
  const full = await a.backup();
  assert.equal(full.format, 'hydor-memory');
  assert.equal(full.version, 1);
  assert.deepEqual(full.personal.entries.map((e: { text: string }) => e.text), ['Personal note']);
  assert.deepEqual(full.personal.wiki.map((f: { path: string }) => f.path), ['wiki/shared.md']);
  assert.equal(full.groups.find((g: { scopeKey: string }) => g.scopeKey === orphan.scopeKey).entries[0].text, 'Orphan note');
  assert.equal(full.groups.find((g: { key: string }) => g.key === other.id).entries[0].text, 'Other note');
  assert.doesNotMatch(JSON.stringify(full), /original-session|original-turn|Deleted note|Session-only note|symlink\.pdf|shared-link|knowledge-original/);
  const one = await a.backup(shop.id);
  assert.deepEqual(one.personal, { entries: [], wiki: [] });
  assert.equal(one.groups.length, 1);
  const [group] = one.groups;
  assert.equal(group.key, shop.id);
  assert.equal(group.entries[0].status, 'archived');
  assert.deepEqual(group.entries[0].history.map((h: { action: string }) => h.action), ['added', 'archived']);
  assert.deepEqual(group.wiki.map((f: { path: string }) => f.path).sort(), ['index.md', 'output/projects/shop/plan.md', 'raw/source.pdf', 'wiki/shop.md']);
  assert.deepEqual(Buffer.from(group.wiki.find((f: { path: string }) => f.path === 'raw/source.pdf').base64, 'base64'), Buffer.from([0, 255, 12, 42]));
  assert.equal((await a.app.inject({ url: FULL + '&project=missing' })).statusCode, 404);
  const legacy = await a.app.inject({ url: '/api/memory/export' });
  assert.equal(legacy.statusCode, 200);
  assert.ok(legacy.json().entries.some((e: { text: string }) => e.text === 'Session-only note'));
  const markdown = await a.app.inject({ url: '/api/memory/export?format=md' });
  assert.match(String(markdown.headers['content-type']), /^text\/markdown/);
  assert.match(markdown.body, /Personal note/);
});

test('backup includes existing files while wiki memory is disabled and reports nonportable filenames', async (t) => {
  const a = install(t);
  const project = a.project('Dormant', 'dormant');
  const root = wikiRoot(a.db, project.id, { create: true })!;
  const shared = wikiRoot(a.db, null, { create: true })!;
  write(root, 'wiki/article.md', 'Existing article');
  write(shared, 'wiki/shared.md', 'Existing shared article');
  updateSpace(a.db, project.id, { wikiMemory: false });
  setWikiSettings(a.db, { enabled: false });
  assert.equal(wikiRoot(a.db, project.id), null);
  assert.equal(wikiRoot(a.db, null), null);
  assert.equal(wikiRoot(a.db, project.id, { includeDisabled: true, create: true }), null);
  const full = await a.backup();
  assert.equal(full.groups[0].wiki[0].path, 'wiki/article.md');
  assert.equal(full.personal.wiki[0].path, 'wiki/shared.md');
  assert.equal((await a.backup(project.id)).groups[0].wiki[0].path, 'wiki/article.md');
  if (process.platform !== 'win32') {
    write(root, 'raw/non\\portable.txt', 'Previously omitted by the scanner');
    const reply = await a.app.inject({ url: FULL + '&project=' + project.id });
    assert.equal(reply.statusCode, 422, reply.body);
    assert.match(reply.body, /file name is not portable/);
  }
});

test('new-device restore remaps note IDs and repository keys, preserves history and respects local edits on retry', async (t) => {
  const a = install(t);
  const b = install(t);
  const source = a.project('Shop', 'shop-old');
  const dest = b.project('Shop', 'git/checkout');
  fs.mkdirSync(path.join(b.root, 'git', '.git'));
  const p = repo(source.folder);
  const base = addEntry(a.db, { ...p, text: 'Original note', basis: 'checked' }, BY);
  updateEntry(a.db, base.id, 'Edited note', { ...BY, source: 'agent', why: 'Correction' });
  const topic = addEntry(a.db, { ...p, text: 'Summary', kind: 'topic' }, BY);
  setLinks(a.db, topic.id, [base.id]);
  const disputed = addEntry(a.db, { ...p, text: 'A dissenting note', type: 'rule' }, BY);
  addDispute(a.db, disputed.id, base.id, BY.at);
  setTriggers(a.db, disputed.id, [{ kind: 'cmd', pattern: 'git commit', here: true }], { hard: true });
  setKeys(a.db, disputed.id, ['prepare changes for review'], 'agent', { now: BY.at });
  recordProvenance(a.db, disputed.id, { exposed: true, quote: 'Original conversation words', at: BY.at });
  const old = addEntry(a.db, { ...p, text: '', finding: { verdict: 'open', statement: 'First finding', evidence: [] } }, BY);
  archiveEntry(a.db, old.id, BY);
  const latest = addEntry(a.db, { ...p, text: '', finding: {
    verdict: 'refuted', statement: 'Second finding', evidence: [{ kind: 'commit', ref: 'fb41a07' }], replaces: old.id,
  } }, BY);
  supersedeSchema(a.db);
  a.db.prepare('insert into memory_supersede (entry, superseded_by, true_until, at) values (?, ?, ?, ?)').run(old.id, latest.id, BY.at, BY.at);
  addEntry(a.db, { ...GLOBAL, text: 'Source profile', kind: 'profile' }, BY);
  const localProfile = addEntry(b.db, { ...GLOBAL, text: 'Existing profile', kind: 'profile' }, { ...BY, at: BY.at - 1 });
  const collision = addEntry(b.db, { ...repo(dest.folder), text: 'Edited note', basis: 'user' }, BY);
  const wiki = wikiRoot(a.db, source.id, { create: true })!;
  write(wiki, 'wiki/shop.md', 'Article referencing the raw source');
  const bytes = Buffer.from([0, 255, 0, 42]);
  write(wiki, 'raw/input.pdf', bytes);
  write(wikiRoot(a.db, null, { create: true })!, 'wiki/home.md', 'Personal wiki article');
  const backup = await a.backup();
  assert.doesNotMatch(JSON.stringify(backup), /Original conversation words/);
  const preview = await b.post(PREVIEW, { backup });
  assert.equal(preview.statusCode, 200, preview.body);
  assert.deepEqual(preview.json(), {
    groups: [{ key: source.id, name: 'Shop', entries: 5, wikiFiles: 2, suggestedProject: dest.id }],
    projects: [{ id: dest.id, name: dest.name, folder: dest.folder }],
    personal: { entries: 1, wikiFiles: 1 },
  });
  const body = { backup, personal: true, projects: { [source.id]: dest.id } };
  const restored = await b.post(IMPORT, body);
  assert.equal(restored.statusCode, 200, restored.body);
  assert.deepEqual(restored.json(), { added: 6, skipped: 0, wikisRestored: 2, wikiConflicts: [] });
  assert.deepEqual(b.events, [
    { t: 'feature', id: 'memory', data: { changed: true } },
    { t: 'feature', id: 'wiki', data: { space: dest.id } },
    { t: 'feature', id: 'wiki', data: { space: null } },
  ]);
  const targetKey = path.join(b.root, 'git');
  const imported = entries(b.db, { ...repo(dest.folder), status: 'all' }).filter((e) => e.id !== collision.id);
  assert.ok(imported.every((e) => e.scopeKey === targetKey));
  const byText = (text: string) => imported.find((e) => e.text === text)!;
  const newBase = byText('Edited note');
  const newTopic = byText('Summary');
  const newDisputed = byText('A dissenting note');
  const newOld = byText('Open: First finding');
  const newLatest = byText('Refuted: Second finding');
  assert.notEqual(newBase.id, base.id);
  assert.deepEqual(childrenOf(b.db, newTopic.id), [newBase.id]);
  assert.deepEqual(disputedBy(b.db, [newDisputed.id]), new Map([[newDisputed.id, newBase.id]]));
  assert.equal(triggersOf(b.db, [newDisputed.id]).get(newDisputed.id)?.[0].hard, true);
  assert.deepEqual(keysOf(b.db, [newDisputed.id]).get(newDisputed.id)?.map((k) => k.text), ['prepare changes for review']);
  assert.equal(isExposed(b.db, newDisputed.id), true);
  assert.equal(newOld.status, 'archived');
  assert.equal(newLatest.finding?.replaces, newOld.id);
  assert.deepEqual(newLatest.finding?.evidence, latest.finding?.evidence);
  assert.deepEqual(b.db.prepare('select superseded_by, true_until from memory_supersede where entry = ?').get(newOld.id),
    { superseded_by: newLatest.id, true_until: BY.at });
  assert.deepEqual(history(b.db, newBase.id).map(({ id: _id, entry, ...h }) => ({ entry, ...h })),
    history(a.db, base.id).map(({ id: _id, ...h }) => ({ ...h, entry: newBase.id })));
  assert.equal(userProfile(b.db)?.id, localProfile.id);
  assert.equal(entries(b.db, { ...GLOBAL, status: 'archived' })[0].text, 'Source profile');
  assert.deepEqual(fs.readFileSync(path.join(wikiRoot(b.db, dest.id)!, 'raw/input.pdf')), bytes);
  assert.equal(fs.readFileSync(path.join(wikiRoot(b.db, null)!, 'wiki/home.md'), 'utf8'), 'Personal wiki article');
  assert.equal(b.db.prepare('select rowid from memory_fts where memory_fts match ? and rowid = ?').get('Edited', newBase.id) !== undefined, true);

  updateEntry(b.db, newBase.id, 'Locally edited after import', { ...BY, at: BY.at + 3 });
  setLinks(b.db, newTopic.id, []);
  deleteEntry(b.db, newDisputed.id, BY);
  b.events.length = 0;
  const retry = await b.post(IMPORT, body);
  assert.deepEqual(retry.json(), { added: 0, skipped: 6, wikisRestored: 0, wikiConflicts: [] });
  assert.deepEqual(b.events, []);
  assert.equal(getEntry(b.db, newBase.id)?.text, 'Locally edited after import');
  assert.equal(getEntry(b.db, newDisputed.id)?.status, 'deleted');
  assert.deepEqual(childrenOf(b.db, newTopic.id), []);
  const sameInstall = await a.post(IMPORT, { backup, personal: true, projects: { [source.id]: source.id } });
  assert.deepEqual(sameInstall.json(), { added: 0, skipped: 6, wikisRestored: 0, wikiConflicts: [] });
});

test('project aliases share one portable note set, and ambiguous/missing matches require explicit choices', async (t) => {
  const a = install(t);
  const b = install(t);
  const first = a.project('Shop', 'root/frontend');
  const second = a.project('Shop API', 'root/backend');
  fs.mkdirSync(path.join(a.root, 'root', '.git'));
  addEntry(a.db, { ...repo(first.folder), text: 'One note for the repository' }, BY);
  write(wikiRoot(a.db, first.id, { create: true })!, 'wiki/frontend.md', 'Frontend');
  write(wikiRoot(a.db, second.id, { create: true })!, 'wiki/backend.md', 'Backend');
  const old = path.join(a.root, 'never-registered');
  addEntry(a.db, { ...repo(old), text: 'An orphan note' }, BY);
  const sameName1 = b.project('Shop', 'destination-1');
  const sameName2 = b.project('Shop', 'destination-2');
  const backup = await a.backup();
  const preview = (await b.post(PREVIEW, { backup })).json();
  assert.equal(preview.groups.length, 4);
  assert.equal(preview.groups.filter((g: { entries: number }) => g.entries === 1).length, 2);
  assert.ok(preview.groups.every((g: { suggestedProject?: string }) => g.suggestedProject === undefined));
  const choices = Object.fromEntries(preview.groups.map((g: { key: string }) => [g.key, null]));
  const repoGroup = backup.groups.find((g: { scopeKey: string; projectId?: string }) => g.scopeKey === path.join(a.root, 'root') && !g.projectId);
  choices[repoGroup.key] = sameName1.id;
  const incomplete = { ...choices, [first.id]: undefined };
  assert.equal((await b.post(IMPORT, { backup, personal: false, projects: incomplete })).statusCode, 400);
  assert.equal((await b.post(IMPORT, { backup, personal: false, projects: { ...choices, [second.id]: 'gone' } })).statusCode, 400);
  assert.equal(entries(b.db, { status: 'all' }).length, 0);
  const merged = await b.post(IMPORT, { backup, personal: false, projects: choices });
  assert.deepEqual(merged.json(), { added: 1, skipped: 1, wikisRestored: 0, wikiConflicts: [] });
  assert.equal(entries(b.db, repo(sameName1.folder))[0].text, 'One note for the repository');
  assert.equal(entries(b.db, repo(sameName2.folder)).length, 0);
  const selected = await a.backup(second.id);
  assert.equal(selected.groups.length, 1);
  assert.equal(selected.groups[0].entries[0].text, 'One note for the repository');
  assert.deepEqual(selected.groups[0].wiki.map((file: { path: string }) => file.path), ['wiki/backend.md']);
});

test('a later backup adds new relationships between restored notes without replaying removed ones', async (t) => {
  const a = install(t);
  const b = install(t);
  const first = addEntry(a.db, { ...GLOBAL, text: 'First note' }, BY);
  const second = addEntry(a.db, { ...GLOBAL, text: 'Second note' }, BY);
  const topic = addEntry(a.db, { ...GLOBAL, text: 'The summary', kind: 'topic' }, BY);
  setLinks(a.db, topic.id, [first.id]);
  const restore = async () => b.post(IMPORT, { backup: await a.backup(), personal: true, projects: {} });
  assert.equal((await restore()).json().added, 3);
  const local = entries(b.db, GLOBAL);
  const target = local.find((e) => e.text === topic.text)!;
  const one = local.find((e) => e.text === first.text)!;
  const two = local.find((e) => e.text === second.text)!;
  assert.deepEqual(childrenOf(b.db, target.id), [one.id]);
  setLinks(b.db, target.id, []);
  setLinks(a.db, topic.id, [first.id, second.id]);
  assert.equal((await restore()).json().added, 0);
  assert.deepEqual(childrenOf(b.db, target.id), [two.id]);
  assert.equal(clearAll(b.db), 3);
  assert.equal((await restore()).json().added, 3);
  assert.equal(childrenOf(b.db, entries(b.db, GLOBAL).find((e) => e.text === topic.text)!.id).length, 2);
});

test('a backup of an exact copy from another installation skips its graph and keeps distinct relationships', async (t) => {
  const a = install(t);
  const b = install(t);
  const left = addEntry(a.db, { ...GLOBAL, text: 'Left note' }, BY);
  const right = addEntry(a.db, { ...GLOBAL, text: 'Right note' }, BY);
  const summary = addEntry(a.db, { ...GLOBAL, text: 'A topic', kind: 'topic' }, BY);
  setLinks(a.db, summary.id, [left.id]);
  addEntry(b.db, { ...GLOBAL, text: 'A note to shift local IDs' }, BY);
  const body = { backup: await a.backup(), personal: true, projects: {} };
  assert.equal((await b.post(IMPORT, body)).json().added, 3);
  const copied = await b.backup();
  assert.notEqual(copied.origin, body.backup.origin);
  const mirror = await a.post(IMPORT, { ...body, backup: copied });
  assert.deepEqual(mirror.json(), { added: 1, skipped: 3, wikisRestored: 0, wikiConflicts: [] });
  assert.deepEqual(childrenOf(a.db, summary.id), [left.id]);
  assert.equal(entries(a.db, GLOBAL).filter((e) => e.text === summary.text).length, 1);

  // With different relationships, a fresh origin's otherwise exact topic cannot be silently merged.
  const different = structuredClone(copied);
  different.origin = 'c0de1234-0000-4000-8000-000000000000';
  different.relations[0].to = different.personal.entries.find((e: { text: string }) => e.text === right.text).id;
  const imported = await a.post(IMPORT, { ...body, backup: different });
  assert.equal(imported.statusCode, 200, imported.body);
  assert.deepEqual(childrenOf(a.db, summary.id), [left.id]);
  const topics = entries(a.db, { ...GLOBAL, kinds: ['topic'] });
  assert.equal(topics.length, 2);
  const newTopic = topics.find((e) => e.id !== summary.id)!;
  assert.equal(getEntry(a.db, childrenOf(a.db, newTopic.id)[0])?.text, right.text);
});

test('rejects invalid bundles and unsafe wiki paths before writes, and limits upload size and access', async (t) => {
  const a = install(t);
  const b = install(t);
  const source = a.project('Source', 'source');
  const dest = b.project('Destination', 'destination');
  addEntry(a.db, { ...repo(source.folder), text: 'Valid note' }, BY);
  write(wikiRoot(a.db, source.id, { create: true })!, 'wiki/ok.md', 'Article');
  const good = await a.backup();
  const body = { backup: good, personal: false, projects: { [source.id]: dest.id } };
  for (const paths of [
    ['wiki/../../escape.md'], ['/wiki/abs.md'], ['wiki/..\\escape.md'], ['raw/C:stream'], ['wiki/a.md', 'wiki/A.md'],
    ['raw/dir', 'raw/dir/file'], ['wiki/.git/config'], ['projects/other/wiki/escape.md'],
  ]) {
    const backup = structuredClone(good);
    backup.groups[0].wiki = paths.map((path) => ({ path, base64: 'YQ==' }));
    assert.equal((await b.post(PREVIEW, { backup })).statusCode, 400, paths.join(', '));
    assert.equal((await b.post(IMPORT, { ...body, backup })).statusCode, 400, paths.join(', '));
  }
  for (const mutate of [
    (backup: typeof good) => { backup.version++; },
    (backup: typeof good) => { backup.groups[0].entries[0].history[0].at = 'yesterday'; },
    (backup: typeof good) => { backup.groups[0].entries.push(backup.groups[0].entries[0]); },
    (backup: typeof good) => { backup.relations.push({ kind: 'summary', from: 1, to: 999 }); },
    (backup: typeof good) => { backup.groups[0].wiki[0].base64 = 'not base64'; },
  ]) {
    const backup = structuredClone(good);
    mutate(backup);
    assert.equal((await b.post(IMPORT, { ...body, backup })).statusCode, 400);
  }
  assert.equal(entries(b.db, { status: 'all' }).length, 0);
  assert.equal(wikiRoot(b.db, dest.id), null);
  const oversize = await b.app.inject({ method: 'POST', url: PREVIEW, headers: { 'content-type': 'application/json', 'content-length': String(PORTABLE_BODY_LIMIT + 1) }, payload: '{}' });
  assert.equal(oversize.statusCode, 413, oversize.body);
  assert.match(oversize.body, /64 MiB/);
  for (const [method, url] of [['GET', FULL], ['POST', PREVIEW], ['POST', IMPORT]] as const) {
    const response = await b.app.inject({ method, url, headers: { 'x-test-admin': 'yes' }, ...(method === 'POST' ? { payload: body } : {}) });
    assert.equal(response.statusCode, 403, url);
  }
});

test('existing divergent, unavailable, disabled and symlinked wikis are reported safely', async (t) => {
  const a = install(t);
  const b = install(t);
  const source = a.project('Source', 'source');
  const dest = b.project('Destination', 'destination');
  const root = wikiRoot(a.db, source.id, { create: true })!;
  write(root, 'wiki/article.md', 'From the source');
  write(root, 'raw/file.txt', 'Source data');
  const backup = await a.backup(source.id);
  const body = { backup, personal: false, projects: { [source.id]: dest.id } };

  updateSpace(b.db, dest.id, { wikiMemory: false });
  let response = (await b.post(IMPORT, body)).json();
  assert.equal(response.wikisRestored, 0);
  assert.match(response.wikiConflicts[0], /Destination:.*disabled/);
  updateSpace(b.db, dest.id, { wikiMemory: true });
  setWikiSettings(b.db, { projectWikis: 'folder' });
  fs.rmdirSync(dest.folder);
  response = (await b.post(IMPORT, body)).json();
  assert.match(response.wikiConflicts[0], /unavailable/);
  fs.mkdirSync(dest.folder);

  const destRoot = wikiRoot(b.db, dest.id, { create: true })!;
  write(destRoot, 'wiki/article.md', 'Local work');
  response = (await b.post(IMPORT, body)).json();
  assert.match(response.wikiConflicts[0], /differs/);
  assert.equal(fs.readFileSync(path.join(destRoot, 'wiki/article.md'), 'utf8'), 'Local work');
  assert.equal(fs.existsSync(path.join(destRoot, 'raw/file.txt')), false);
  fs.unlinkSync(path.join(destRoot, 'wiki/article.md'));
  if (process.platform !== 'win32') {
    const outside = path.join(b.root, 'outside');
    fs.mkdirSync(outside);
    fs.symlinkSync(outside, path.join(destRoot, 'wiki', 'article.md'));
    response = (await b.post(IMPORT, body)).json();
    assert.match(response.wikiConflicts[0], /unsafe/);
    assert.deepEqual(fs.readdirSync(outside), []);
    assert.equal(fs.existsSync(path.join(destRoot, 'raw/file.txt')), false);
  }
});

test('a wiki publish error rolls back earlier files, and retry completes the tree', async (t) => {
  const a = install(t);
  const b = install(t);
  const source = a.project('Shop', 'old');
  const dest = b.project('Shop', 'new');
  const root = wikiRoot(a.db, source.id, { create: true })!;
  write(root, 'raw/source.txt', 'Source');
  write(root, 'wiki/article.md', 'Article');
  const backup = await a.backup(source.id);
  const body = { backup, personal: false, projects: { [source.id]: dest.id } };
  const realLink = fs.linkSync;
  fs.linkSync = (from, to) => {
    if (String(to).endsWith('/wiki/article.md')) throw new Error('Injected publish failure');
    realLink(from, to);
  };
  try {
    const failed = (await b.post(IMPORT, body)).json();
    assert.equal(failed.wikisRestored, 0);
    assert.match(failed.wikiConflicts[0], /Injected publish failure/);
  } finally {
    fs.linkSync = realLink;
  }
  const target = wikiRoot(b.db, dest.id)!;
  assert.deepEqual(fs.readdirSync(target).sort(), ['raw', 'wiki']);
  assert.deepEqual(fs.readdirSync(path.join(target, 'raw')), []);
  assert.deepEqual(fs.readdirSync(path.join(target, 'wiki')), []);
  const retry = (await b.post(IMPORT, body)).json();
  assert.deepEqual(retry, { added: 0, skipped: 0, wikisRestored: 1, wikiConflicts: [] });
  assert.equal(fs.readFileSync(path.join(target, 'raw/source.txt'), 'utf8'), 'Source');
  assert.equal(fs.readFileSync(path.join(target, 'wiki/article.md'), 'utf8'), 'Article');
});

test('exports and restores over 20,000 notes without a list cap', async (t) => {
  const a = install(t);
  const b = install(t);
  memorySchema(a.db);
  a.db.exec(`with recursive numbers(n) as (select 1 union all select n + 1 from numbers where n < 20001)
    insert into memory_entries (scope, text, created_at, updated_at) select 'global', 'Portable note ' || n, n, n from numbers`);
  const backup = await a.backup();
  assert.equal(backup.personal.entries.length, 20001);
  const result = await b.post(IMPORT, { backup, personal: true, projects: {} });
  assert.equal(result.statusCode, 200, result.body);
  assert.deepEqual(result.json(), { added: 20001, skipped: 0, wikisRestored: 0, wikiConflicts: [] });
  assert.deepEqual(b.db.prepare('select count(*) as n from memory_entries').get(), { n: 20001 });
});
