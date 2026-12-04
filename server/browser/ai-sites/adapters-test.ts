// Script tests for the AI sites' adapters (catalog/ai-sites/): every shipped one passes the rules, names no send button, and
// reads its fixtures as expected (messages, roles, the answering mark, the temporary mark), with a small matcher over parse5
// and, when a Chromium is installed, in the real thing too; which address is which site and conversation; a newer copy fetched
// from the repository; the canary; and the per-site switches.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/ai-sites/adapters-test.ts
//   DATA_DIR=/tmp/hydor-test-aisites node dist/dev/adapters-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseSelector } from '../../../shared/ai-selector.ts';
import { adapterFor, adapterProblems, AI_SITE_IDS, conversationOf, temporaryUrl, type AiAdapter } from '../../../shared/ai-sites.ts';
import { APP_ROOT } from '../../config.ts';
import { openDb } from '../../db.ts';
import { rememberable } from '../rememberable.ts';
import { aiSwitches, allSiteMemory, dropSiteMemory, setAiSwitches } from '../site-memory.ts';
import { AiAdapters, EXPIRES, shippedAdapters, usable } from './adapters.ts';
import { FakePage } from './fake-page.ts';
import { boxMissing, detailsOf, forgetHealth, healthOf, keepStopped, readFound0, readWorked } from './health.ts';
import { readerScript, type PageRead } from './reader-script.ts';
import { withRealPage } from './real-page.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-adapters-test-'));
const FIXTURES = path.join(APP_ROOT, 'server', 'browser', 'ai-sites', 'fixtures');
const expected = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'expected.json'), 'utf8')) as Record<string, { site: string; url: string; read: Omit<PageRead, 'href'> }>;
const adapters = shippedAdapters();
const adapter = (id: string) => adapters.find((a) => a.id === id)!;

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

test('every shipped adapter passes the rules, is named after its id, and has fixtures', () => {
  const files = fs.readdirSync(path.join(APP_ROOT, 'catalog', 'ai-sites')).filter((f) => f !== 'schema.json');
  assert.equal(adapters.length, files.length, 'every file loads');
  assert.deepEqual(adapters.map((a) => a.id), [...AI_SITE_IDS]);
  for (const a of adapters) {
    assert.deepEqual(adapterProblems(a), [], a.id);
    assert.ok(a.temporary.url.length + a.temporary.selectors.length, `${a.id} can tell a temporary chat`);
    assert.ok(Object.values(expected).some((e) => e.site === a.id && !e.read.temporary), `${a.id} has a fixture of a chat`);
    assert.ok(Object.values(expected).some((e) => e.site === a.id && e.read.temporary), `${a.id} has a fixture of a temporary chat`);
    assert.ok(Object.values(expected).some((e) => e.site === a.id && e.read.answering), `${a.id} has a fixture still answering`);
    for (const [i] of a.layouts.entries()) assert.ok(Object.values(expected).some((e) => e.site === a.id && e.read.layout === i), `${a.id} layout ${i} has a fixture`);
  }
});

test('no adapter can name a send button, and the selectors stay in the subset', () => {
  const a = structuredClone(adapter('chatgpt'));
  for (const bad of ['button[data-testid="send-button"]', 'form [type="submit"]', 'button[data-composer-submit]']) {
    a.box = [bad];
    assert.ok(adapterProblems(a).some((p) => /send button|button is not/.test(p)), bad);
  }
  a.box = ['button.go'];
  assert.ok(adapterProblems(a).some((p) => /button is not a message box/.test(p)));
  for (const bad of ['a, b', 'div { color: red }', 'li:has(p)', 'div:nth-child(2)', 'p::after', 'a[href=x]', 'div:not(a b)', '@media', '']) assert.equal(parseSelector(bad), null, bad);
  for (const good of ['#prompt-textarea', 'html[data-x]:not([data-x="complete"])', 'ol[data-t] > li[data-r="user"]', 'div.a.b p', '[data-p^="Ask"]', '*']) assert.ok(parseSelector(good), good);
});

test('each adapter reads its fixtures: messages, roles, the answering and temporary marks', async () => {
  for (const [name, e] of Object.entries(expected)) {
    const page = new FakePage(e.url, fs.readFileSync(path.join(FIXTURES, `${name}.html`), 'utf8'));
    const read = await page.evaluate<PageRead>(readerScript(adapter(e.site)));
    assert.deepEqual(read, { href: e.url, ...e.read }, name);
  }
});

test('and the same in a real Chromium', async () => {
  const ran = await withRealPage(async (page) => {
    for (const [name, e] of Object.entries(expected)) {
      await page.open(path.join(FIXTURES, `${name}.html`), e.url);
      const read = await page.evaluate<PageRead>(readerScript(adapter(e.site)));
      // The file's own address is not the site's: what depends on the address is checked above.
      const byUrl = temporaryUrl(adapter(e.site), e.url);
      const { href: _, ...got } = read;
      assert.deepEqual({ ...got, temporary: got.temporary || byUrl }, e.read, name);
    }
  });
  if (!ran) console.log('  (no Chromium found: only the small matcher read the fixtures)');
});

test('which address is which site, and which conversation', () => {
  const site = (u: string) => adapterFor(adapters, u)?.id ?? null;
  assert.equal(site('https://chatgpt.com/'), 'chatgpt');
  assert.equal(site('https://www.chatgpt.com/c/abc'), 'chatgpt');
  assert.equal(site('https://chat.openai.com/c/abc'), 'chatgpt');
  assert.equal(site('https://claude.ai/new'), 'claude');
  assert.equal(site('http://claude.ai/new'), null, 'https only');
  assert.equal(site('https://claude.ai.example.com/chat/x'), null);
  assert.equal(site('https://example.com/?u=https://claude.ai'), null);
  assert.equal(site('not a url'), null);
  const conv = (u: string) => conversationOf(adapterFor(adapters, u)!, u);
  assert.equal(conv('https://chatgpt.com/c/6751aaaa-0000-4000-8000-000000000001'), '6751aaaa-0000-4000-8000-000000000001');
  assert.equal(conv('https://chatgpt.com/g/g-abc/c/6751aaaa-0000-4000-8000-000000000002?model=x'), '6751aaaa-0000-4000-8000-000000000002');
  assert.equal(conv('https://chatgpt.com/'), null);
  assert.equal(conv('https://chatgpt.com/share/693011c8-0a3c-8006-b6cf-77d844d1bb51'), null, 'a shared chat is not yours to keep');
  assert.equal(conv('https://claude.ai/chat/0f8e9a10-1111-4222-8333-444455556666'), '0f8e9a10-1111-4222-8333-444455556666');
  assert.equal(conv('https://claude.ai/share/0f8e9a10-1111-4222-8333-444455556666'), null);
  assert.equal(conv('https://claude.ai/new?incognito'), null);
  assert.ok(temporaryUrl(adapter('chatgpt'), 'https://chatgpt.com/?temporary-chat=true'));
  assert.ok(temporaryUrl(adapter('claude'), 'https://claude.ai/new?incognito=true'));
  assert.ok(!temporaryUrl(adapter('claude'), 'https://claude.ai/chat/incognito-looking'));
});

test('a newer copy from the repository replaces the shipped one; a broken or foreign one does not', async () => {
  const dir = path.join(home, 'fetched');
  let t = 1_000_000;
  const asked: string[] = [];
  let answer = (id: string): { status: number; body: string } => ({ status: 404, body: id });
  const fake = (async (url: string) => {
    asked.push(url);
    const id = /([a-z]+)\.json$/.exec(url)![1];
    const r = answer(id);
    return new Response(r.body, { status: r.status });
  }) as unknown as typeof fetch;
  const make = () => new AiAdapters({ dir, fetch: fake, now: () => t });
  const a = make();
  assert.equal(asked.length, 0, 'nothing is asked for by making it');
  assert.deepEqual(await a.update(), []);
  assert.equal(asked.length, adapters.length);
  assert.ok(asked.every((u) => u.startsWith('https://raw.githubusercontent.com/algoprog/hydor/main/catalog/ai-sites/')));
  assert.equal(a.get('claude')!.version, adapter('claude').version, 'a failed fetch keeps what ships');
  // Asked again only after an hour.
  await a.update();
  assert.equal(asked.length, adapters.length);
  t += 3_600_000;
  const newer = (id: string, change: Partial<AiAdapter> = {}) => JSON.stringify({ ...adapter(id), version: adapter(id).version + 1, ...change });
  answer = (id) => ({ status: 200, body: id === 'claude' ? newer('claude') : newer(id, { hosts: ['evil.example'] }) });
  assert.deepEqual(await a.update(), ['claude']);
  assert.equal(a.get('claude')!.version, adapter('claude').version + 1);
  assert.equal(a.get('chatgpt')!.hosts[0], 'chatgpt.com', 'a copy cannot point the reader at another site');
  assert.equal(make().get('claude')!.version, adapter('claude').version + 1, 'kept for the next start');
  t += EXPIRES;
  answer = (id) => ({ status: 200, body: id === 'claude' ? '<html>not found</html>' : newer(id, { box: ['button[data-testid="send-button"]'] }) });
  assert.deepEqual(await a.update(), []);
  assert.equal(a.get('claude')!.version, adapter('claude').version + 1);
  assert.ok(!usable(adapter('claude'), { ...adapter('claude'), hosts: ['claude.ai', 'other.example'], version: 99 }));
  assert.deepEqual(await new AiAdapters({ fetch: fake }).update(), [], 'without a folder nothing is fetched');
});

test('the canary: three reads of a conversation with a box and no messages stop Keep; a good read or a newer adapter starts again', () => {
  const db = openDb(path.join(home, 'health.db'));
  const a = adapter('chatgpt');
  assert.deepEqual(healthOf(db, a), { stopped: false });
  assert.equal(readFound0(db, a, 10), false);
  assert.equal(readFound0(db, a, 20), false);
  assert.equal(keepStopped(db, a), false);
  readWorked(db, a);
  assert.equal(readFound0(db, a, 30), false, 'in a row: a good read started the count again');
  readFound0(db, a, 40);
  assert.equal(readFound0(db, a, 50), true);
  assert.deepEqual(healthOf(db, a), { stopped: true, reason: 'no-messages', at: 50 });
  const details = detailsOf(db, a);
  assert.match(details, /chatgpt version 1/);
  assert.match(details, /3 times in a row/);
  assert.doesNotMatch(details, /https?:\/\/|\/c\//, 'no address of a chat');
  assert.equal(keepStopped(db, { ...a, version: a.version + 1 }), false, 'a newer adapter is tried');
  boxMissing(db, a, 60);
  assert.equal(healthOf(db, a).stopped, true, 'a missing box notes, and stops nothing more');
  forgetHealth(db, a);
  assert.deepEqual(healthOf(db, a), { stopped: false });
  boxMissing(db, a, 70);
  assert.deepEqual(healthOf(db, a), { stopped: false, reason: 'no-box', at: 70 });
});

test('the per-site switches: off at first, only an AI site’s page of a normal tab, gone with the site’s data', () => {
  const db = openDb(path.join(home, 'switches.db'));
  const tab = (url: string, incognito = false) => ({ url, incognito });
  const claude = tab('https://claude.ai/chat/0f8e9a10-1111-4222-8333-444455556666');
  assert.deepEqual(aiSwitches(db, 'claude.ai'), { keep: false, give: false });
  assert.deepEqual(rememberable(db, claude, 'ai-keep', adapters), { ok: false, why: 'off' });
  setAiSwitches(db, 'claude.ai', { give: true });
  assert.equal(rememberable(db, claude, 'ai-give', adapters).ok, true);
  assert.equal(rememberable(db, claude, 'ai-keep', adapters).ok, false);
  assert.deepEqual(rememberable(db, tab(claude.url, true), 'ai-give', adapters), { ok: false, why: 'private' });
  assert.deepEqual(rememberable(db, tab('file:///etc/passwd'), 'ai-give', adapters), { ok: false, why: 'page' });
  setAiSwitches(db, 'chatgpt.com', { keep: true });
  dropSiteMemory(db, 'www.claude.ai');
  assert.deepEqual(Object.keys(allSiteMemory(db)), ['chatgpt.com']);
  setAiSwitches(db, 'chatgpt.com', { keep: false });
  assert.deepEqual(allSiteMemory(db), {}, 'an entry with nothing on is not kept');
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
