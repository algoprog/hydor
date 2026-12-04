// Script tests for Add what Hydor knows (ai-sites/give.ts): your profile's lines and the notes that fit the words in the box,
// matched on this computer with search by meaning off and no network at all (fetch throws); project notes only when picked;
// no key or vault value in a block, which never exceeds the setting; the block typed at the start of the box and read back, with
// no Enter and no click (a page in a real Chromium counts them); nothing in a private tab or on a site switched off, where no
// script runs either; and the routes, which agents are refused.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/ai-sites/give-test.ts
//   DATA_DIR=/tmp/hydor-test-give node dist/dev/give-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import { composeBlock, GIVE_HEADER, type AiSitesStatus } from '../../../shared/ai-sites.ts';
import { HttpError } from '../../auth.ts';
import { vaultTables, saveSecret, useMaskDb } from '../../connections/vault.ts';
import { openDb, type DB } from '../../db.ts';
import type { Deps } from '../../features/types.ts';
import { ruleFor } from '../../guide/api.ts';
import { addEntry } from '../../memory/store.ts';
import { saveProfile } from '../../memory/profile.ts';
import { browsingPrefs, setBrowsingPrefs } from '../browsing.ts';
import { aiSwitches, allSiteMemory, setAiSwitches } from '../site-memory.ts';
import { shippedAdapters } from './adapters.ts';
import { FakePage } from './fake-page.ts';
import { giveInsert, givePreview, profileLines, type GiveDeps } from './give.ts';
import { healthOf } from './health.ts';
import { withRealPage } from './real-page.ts';
import { aiSiteRoutes } from './routes.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
process.env.HYDOR_EMBED = 'off';
// Nothing here may reach the network.
let fetched = 0;
globalThis.fetch = (async () => {
  fetched++;
  throw new Error('no network in Add what Hydor knows');
}) as typeof fetch;

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-give-test-'));
const adapters = shippedAdapters();
let n = 0;
function fresh(): DB {
  const db = openDb(path.join(home, `t${n++}.db`));
  setAiSwitches(db, 'claude.ai', { give: true });
  setAiSwitches(db, 'chatgpt.com', { give: true });
  return db;
}
const by = { source: 'user' } as const;
const note = (db: DB, text: string, scope: 'global' | 'repo' = 'global', scopeKey = '') => addEntry(db, { scope, scopeKey, text }, by);
const give = (db: DB, max = 1200): GiveDeps => ({ db, adapters: () => adapters, max: () => max, settle: 0 });

const URL_ = 'https://claude.ai/chat/0f8e9a10-1111-4222-8333-444455556666';
/** ChatGPT's signed-out box is a text field. */
const FIELD_URL = 'https://chatgpt.com/';
const boxed = (typed: string, field = false) =>
  `<html><head><title>x - Claude</title></head><body>${field ? `<textarea data-mobile-composer-prompt="">${typed}</textarea>` : ''}${field ? '' : `<div data-testid="chat-input" contenteditable="true">${typed}</div>`}<button id="go">Send</button></body></html>`;
/** A page whose box is a contenteditable (read by textContent) or a text field (read by value). */
function page(typed: string, field = false, url = field ? FIELD_URL : URL_) {
  const p = new FakePage(url, boxed(typed, field));
  if (field) {
    const load = () => (p.doc.querySelector('textarea')!.value = typed);
    load();
  }
  return p;
}

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

test('the block: the profile lines and notes that fit, the first five ticked, project notes only when picked', async () => {
  const db = fresh();
  saveProfile(db, '# Me\n- I grow basil and tomatoes on a balcony in Athens.\n- I cycle to work.\n- Vegetarian since 2019.', by);
  for (let i = 1; i <= 7; i++) note(db, `Balcony note ${i}: the basil gets watered ${i} times a week`);
  note(db, 'The car is serviced in March');
  const project = path.join(home, 'garden-app');
  note(db, 'The garden app keeps basil watering times in watering.json', 'repo', project);

  const p = await givePreview(give(db), page('How often should I water basil on my balcony?'));
  assert.equal(p.site.name, 'Claude');
  assert.equal(p.empty, false);
  assert.equal(p.max, 1200);
  assert.deepEqual(p.projects, [{ key: project, name: 'garden-app' }]);
  const profile = p.items.filter((i) => i.kind === 'profile');
  assert.deepEqual(profile.map((i) => i.text), ['I grow basil and tomatoes on a balcony in Athens.'], 'only the line that fits');
  const notes = p.items.filter((i) => i.kind === 'note');
  assert.ok(notes.length >= 5 && notes.every((i) => i.text.startsWith('Balcony note') && i.place === 'Notes'), JSON.stringify(notes));
  assert.deepEqual(p.items.map((i) => i.ticked), p.items.map((_, i) => i < 5));

  const picked = await givePreview(give(db), page('basil watering times'), { project });
  assert.ok(picked.items.some((i) => i.place === 'garden-app'), 'a picked project’s notes join');
  assert.equal(picked.project, project);
  const other = await givePreview(give(db), page('basil watering times'), { project: '/nowhere' });
  assert.equal(other.project, undefined);
  assert.ok(!other.items.some((i) => i.place === 'garden-app'));

  const empty = await givePreview(give(db), page(''));
  assert.equal(empty.empty, true);
  assert.deepEqual(empty.items.map((i) => [i.kind, i.ticked]), [['profile', false], ['profile', false], ['profile', false]], 'nothing typed: the profile, unticked');
  assert.deepEqual(profileLines('# Title\n\n1. one\n* two\n  - three\nfour'), ['one', 'two', 'three', 'four']);
  assert.equal(fetched, 0);
});

test('no key and no vault value goes into a block, and it never exceeds the setting', async () => {
  const db = fresh();
  vaultTables(db);
  useMaskDb(db);
  saveSecret(db, { name: 'GARDEN_PASSWORD', value: 'violet-otter-meadow-91', domains: ['garden.example'] });
  const key = 'sk-ant-api03-' + 'Ab1_'.repeat(20);
  saveProfile(db, `My garden shop password is violet-otter-meadow-91\nThe garden API key is ${key}`, by);
  note(db, `Garden sensor token: ghp_${'a1B2'.repeat(9)}`);
  const p = await givePreview(give(db), page('Which garden sensor should I get?'));
  assert.ok(p.items.length >= 2);
  const block = composeBlock(p.items.map((i) => i.text), p.max);
  assert.ok(block.startsWith(GIVE_HEADER));
  for (const secret of ['violet-otter-meadow-91', key, `ghp_${'a1B2'.repeat(9)}`]) assert.ok(!JSON.stringify(p).includes(secret), secret);

  // A secret typed into the block by hand is taken out on the way in too.
  const into = page('', true);
  const r = await giveInsert(give(db), into, { text: `${GIVE_HEADER}\n- password violet-otter-meadow-91 and ${key}` });
  assert.deepEqual(r, { ok: true });
  assert.ok(!into.typed.join('').includes('violet-otter') && !into.typed.join('').includes(key));
  assert.match(into.typed.join(''), /GARDEN_PASSWORD|secret removed/);

  const long = Array.from({ length: 40 }, (_, i) => `Line ${i} ${'x'.repeat(90)}`);
  for (const max of [200, 500, 1200]) assert.ok(composeBlock(long, max).length <= max, String(max));
  assert.equal(composeBlock(['x'.repeat(500)], 200), '');
  await assert.rejects(giveInsert(give(db, 200), page(''), { text: 'y'.repeat(201) }), (e: HttpError) => e.status === 400);
  assert.equal(browsingPrefs(db).aiBlockChars, 1200);
  assert.equal(setBrowsingPrefs(db, { aiBlockChars: 600 }).aiBlockChars, 600);
  for (const bad of [100, 5000, 600.5, '600']) assert.throws(() => setBrowsingPrefs(db, { aiBlockChars: bad }), /aiBlockChars/);
});

test('inserted at the start of the box and read back; a box that does not take it says so', async () => {
  const db = fresh();
  const into = page('and what about mint?', true);
  assert.deepEqual(await giveInsert(give(db), into, { text: `${GIVE_HEADER}\n- I grow mint.` }), { ok: true });
  assert.equal(into.typed.join(''), `${GIVE_HEADER}\n- I grow mint.\n\n`);
  assert.ok(into.doc.querySelector('textarea')!.value.endsWith('and what about mint?'));
  assert.equal(into.doc.querySelector('textarea')!.caret, 0);

  const deaf = page('', true);
  deaf.insertText = async () => 'ok';
  assert.deepEqual(await giveInsert(give(db), deaf, { text: 'A block' }), { ok: false, why: 'mismatch', text: 'A block' });
  const dialog = page('', true);
  dialog.insertText = async () => 'dialog';
  assert.deepEqual(await giveInsert(give(db), dialog, { text: 'A block' }), { ok: false, why: 'dialog', text: 'A block' });

  const none = new FakePage(URL_, '<html><body><p>No box here</p></body></html>');
  assert.deepEqual(await giveInsert(give(db), none, { text: 'A block' }), { ok: false, why: 'no-box', text: 'A block' });
  assert.deepEqual(none.typed, [], 'nothing typed anywhere else');
  await assert.rejects(givePreview(give(db), none), (e: HttpError) => e.status === 409 && /message box/.test(e.message));
  assert.equal(healthOf(db, adapters.find((a) => a.id === 'claude')!).reason, 'no-box');
});

test('nothing runs in a private tab, on a site switched off or on another site', async () => {
  const db = fresh();
  const priv = page('hello');
  priv.incognito = true;
  setAiSwitches(db, 'chatgpt.com', { give: false });
  const off = page('hello', true);
  const other = page('hello', false, 'https://example.com/chat');
  for (const [p, re] of [[priv, /private/], [off, /off for this site/], [other, /not an AI chat site/]] as const) {
    await assert.rejects(givePreview(give(db), p), (e: HttpError) => e.status === 409 && re.test(e.message));
    await assert.rejects(giveInsert(give(db), p, { text: 'A block' }), (e: HttpError) => e.status === 409);
    assert.equal(p.evaluated, 0, 'no script ran');
    assert.deepEqual(p.typed, []);
  }
});

test('in a real Chromium: typed before your words, with no Enter, no click and no submit', async () => {
  const db = fresh();
  const send = `<script>
    window.sent = [];
    const log = (what) => window.sent.push(what);
    addEventListener('keydown', (e) => log('keydown ' + e.key), true);
    addEventListener('keypress', () => log('keypress'), true);
    addEventListener('click', () => log('click'), true);
    addEventListener('submit', (e) => { e.preventDefault(); log('submit'); }, true);
    window.inputs = 0;
    addEventListener('input', () => window.inputs++, true);
  </script>`;
  const html = (box: string) => `<!doctype html><meta charset="utf-8"><body><form onsubmit="return false">${box}<button type="submit" id="go">Send</button></form>${send}`;
  const ran = await withRealPage(async (real) => {
    for (const [kind, url, box] of [
      ['field', FIELD_URL, '<textarea data-mobile-composer-prompt="" style="width:600px;height:200px">What should I plant?</textarea>'],
      ['editor', URL_, '<div data-testid="chat-input" contenteditable="true" style="width:600px;min-height:100px"><p>What should I plant?</p></div>'],
    ]) {
      const file = path.join(home, `${kind}.html`);
      fs.writeFileSync(file, html(box));
      await real.open(file, url);
      const block = `${GIVE_HEADER}\n- I garden on a balcony.\n- Vegetarian.`;
      assert.deepEqual(await giveInsert({ ...give(db), settle: 50 }, real, { text: block }), { ok: true }, kind);
      const text = await real.main<string>(`(() => { const b = document.querySelector('textarea, [contenteditable]'); return b.value ?? b.innerText })()`);
      assert.ok(text.startsWith(GIVE_HEADER), `${kind}: ${JSON.stringify(text)}`);
      assert.match(text, /Vegetarian\.\s+What should I plant\?\s*$/, kind);
      assert.deepEqual(await real.main('window.sent'), [], `${kind}: nothing was pressed, clicked or submitted`);
      assert.ok((await real.main<number>('window.inputs')) >= 1, `${kind}: the page saw typing`);
    }
  });
  if (!ran) console.log('  (no Chromium found: the page counting Enter and clicks was skipped)');
});

test('the routes: each site’s switches and canary, and agents are refused all of it', async () => {
  const db = openDb(path.join(home, 'routes.db'));
  const app = Fastify();
  app.setErrorHandler((e: Error & { status?: number }, _req, reply) => reply.code(e.status ?? 500).send({ error: e.message }));
  let told = 0;
  aiSiteRoutes({ app, db, broadcast: () => {} } as unknown as Deps, { blockMax: () => browsingPrefs(db).aiBlockChars, changed: () => told++ });
  const call = async (method: 'GET' | 'PUT' | 'POST', url: string, payload?: object) => {
    const r = await app.inject({ method, url, payload });
    return { status: r.statusCode, body: r.json() as AiSitesStatus & { error?: string } };
  };
  const first = await call('GET', '/api/browser/browsing/ai-sites/status');
  assert.equal(first.body.blockMax, 1200);
  assert.deepEqual(first.body.sites.map((s) => [s.id, s.keep, s.give, s.health.stopped]), adapters.map((a) => [a.id, false, false, false]));
  const on = await call('PUT', '/api/browser/browsing/ai-sites/claude', { give: true });
  assert.equal(on.body.sites.find((s) => s.id === 'claude')!.give, true);
  assert.equal(told, 1, 'the desktop app is told');
  assert.deepEqual(aiSwitches(db, 'claude.ai'), { keep: false, give: true });
  assert.equal((await call('PUT', '/api/browser/browsing/ai-sites/claude', { give: 'yes' })).status, 400);
  assert.equal((await call('PUT', '/api/browser/browsing/ai-sites/nowhere', { give: true })).status, 404);
  assert.equal((await call('POST', '/api/browser/browsing/ai-sites/give/preview', { tab: 'none' })).status, 404);
  assert.equal((await call('POST', '/api/browser/browsing/ai-sites/give/insert', { tab: 'none', text: 'x' })).status, 404);
  await call('POST', '/api/browser/browsing/site-memory/forget', { host: 'claude.ai' });
  assert.deepEqual(allSiteMemory(db), {});
  for (const [m, u] of [['GET', '/api/browser/browsing/ai-sites/status'], ['PUT', '/api/browser/browsing/ai-sites/claude'], ['POST', '/api/browser/browsing/ai-sites/give/preview'], ['POST', '/api/browser/browsing/ai-sites/give/insert'], ['POST', '/api/browser/browsing/site-memory/forget']])
    assert.equal(ruleFor(m, u).level, 'refuse', `${m} ${u}`);
  await app.close();
  assert.equal(fetched, 0, 'the routes asked the network for nothing');
});

test('Give and Keep make no network request: their code does not ask', () => {
  for (const f of ['give.ts', 'keep.ts']) {
    const file = path.join(process.cwd(), 'server', 'browser', 'ai-sites', f);
    if (!fs.existsSync(file)) continue;
    assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /\bfetch\s*\(|node:https?|safeFetch|WebSocket/, f);
  }
});

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
  } catch (e) {
    console.error(`FAIL ${name}`);
    throw e;
  }
}
fs.rmSync(home, { recursive: true, force: true });
console.log(`ok ${passed} tests`);
process.exit(0);
