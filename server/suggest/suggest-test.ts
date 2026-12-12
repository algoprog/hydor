// Checks for word suggestions' server: the settings (checked, and split between Hydor's own and the Grayling engine's), the
// routes against a stand-in for the engine host (a socket that speaks its protocol: fake-host.ts), what the engine asks of
// Hydor (the texts it learns from, on a scratch database, with the injected text that is never typed), what Hydor tells it
// (claims, chat sessions, counts), the engine gone and back, what an older Hydor kept brought over, and the real `grayling`
// program with GRAYLING_FAKE=1 when GRAYLING_TEST_PROGRAM names it. Build and run with a scratch folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/suggest/suggest-test.ts && DATA_DIR=/tmp/hydor-ws-server-test-1 node dist/dev/suggest-test.js
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import { connect } from 'grayling/node';
import { SUGGEST_DEFAULTS, usageCounts, usagePeriodShown, usagePeriodsOf, type SuggestState } from '../../shared/suggest.ts';
import { HttpError } from '../auth.ts';
import { config } from '../config.ts';
import { kvGet, kvSet, openDb } from '../db.ts';
import type { Deps } from '../features/types.ts';
import { memorySchema } from '../memory/store.ts';
import { initPages } from '../pages/store.ts';
import { adopt, endLeftovers, pruneEmpty, whatToAdopt } from './adopt.ts';
import { cleanJudged, cleanUsage, cleanWord } from './clean.ts';
import { counts as wireCounts, FakeHost } from './tests/fake-host.ts';
import { suggest, suggestService, cleanRequest, cleanSentence } from './index.ts';
import { CLAIM, CORRECT_RETRY_MS, engineEnv, instanceOf, retryAfter, SuggestService, testing } from './service.ts';
import { merge, readSettings, writeSettings } from './settings.ts';
import { cleanUser, extractTexts, htmlText, texText, writeTexts } from './texts.ts';

const DATA = process.env.DATA_DIR ?? '';
if (!DATA.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
fs.rmSync(DATA, { recursive: true, force: true });
fs.mkdirSync(DATA, { recursive: true });
process.env.CUDA_VISIBLE_DEVICES = '';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-ws-server-suggest-'));
// The engine of these tests is always in a folder of their own, and no program is found to start: nothing here can reach the
// engine of whoever runs them.
const HOME = path.join(tmp, 'grayling-home');
fs.mkdirSync(HOME, { recursive: true, mode: 0o700 });
for (const k of Object.keys(process.env)) if (k.startsWith('GRAYLING') && k !== 'GRAYLING_TEST_PROGRAM') delete process.env[k];
delete process.env.HYDOR_SUGGEST;
for (const k of Object.keys(process.env)) if (k.startsWith('HYDOR_SUGGEST_')) delete process.env[k];
process.env.GRAYLING_HOME = HOME;
// The program is never downloaded by a test (it would be, once the package has its program.json): none is found, none is fetched.
process.env.GRAYLING_INSTALL = 'off';
// Nor is the one the grayling package installed for this system started: a test that wants a program gives one.
testing.program = null;
process.env.XDG_CACHE_HOME = path.join(tmp, 'cache');

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(what: string, fn: () => T | Promise<T>, ms = 15_000): Promise<NonNullable<T>> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v as NonNullable<T>;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`);
    await sleep(25);
  }
}
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const db = openDb(path.join(tmp, 'test.db'));
memorySchema(db);
initPages(db);
db.exec(`create table if not exists app_runs (id text primary key, key text); create table if not exists task_runs (id text primary key, key text);
  create table if not exists tasks (id text primary key, last_key text);`);

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

// ---- the settings --------------------------------------------------------------------------------------------------

test('settings: defaults, checked changes that merge, and what is kept is only what differs', () => {
  assert.deepEqual(readSettings(db), SUGGEST_DEFAULTS);
  assert.equal(readSettings(db).enabled, true, 'on from the start');
  const a = merge(SUGGEST_DEFAULTS, { enabled: false, where: { docs: false }, sources: { notes: false }, precision: 0.5 }, true);
  assert.equal(a.enabled, false);
  assert.deepEqual(a.where, { chat: true, docs: false, notes: true, other: true });
  assert.deepEqual(a.sources, { messages: true, replies: true, notes: false, docs: true });
  assert.equal(SUGGEST_DEFAULTS.where.docs, true, 'the defaults are never changed');
  writeSettings(db, a);
  assert.deepEqual(JSON.parse(kvGet(db, 'suggest.settings')!), { enabled: false, where: { chat: true, docs: false, notes: true, other: true }, sources: { messages: true, replies: true, notes: false, docs: true }, precision: 0.5 });
  assert.deepEqual(readSettings(db), a);
  writeSettings(db, SUGGEST_DEFAULTS);
  assert.deepEqual(readSettings(db), SUGGEST_DEFAULTS);
});

test('settings: the engine’s are not kept here, and what an older version kept of them is not read', () => {
  const b = merge(SUGGEST_DEFAULTS, { llm: 'off', quant: 'q4', threads: 4, personalise: false, schedule: 'weekly', userWeight: 8, trainThreads: 2, trainGpu: false, precision: 0.5 }, true);
  writeSettings(db, b);
  assert.deepEqual(JSON.parse(kvGet(db, 'suggest.settings')!), { precision: 0.5 }, 'only Hydor’s own');
  kvSet(db, 'suggest.settings', JSON.stringify({ llm: 'off', trainGpu: false, precision: 0.3, midText: false }));
  const r = readSettings(db);
  assert.deepEqual([r.llm, r.trainGpu, r.precision, r.midText], [SUGGEST_DEFAULTS.llm, SUGGEST_DEFAULTS.trainGpu, 0.3, false]);
  writeSettings(db, SUGGEST_DEFAULTS);
});

test('settings: a wrong value is a 400 that names the field; limits are inclusive', () => {
  const bad = (patch: unknown, field: string) => assert.throws(() => merge(SUGGEST_DEFAULTS, patch, true), (e) => e instanceof HttpError && e.status === 400 && e.message.startsWith(field), field);
  bad({ enabled: 'yes' }, 'enabled');
  bad({ llm: 'maybe' }, 'llm');
  bad({ quant: 'q5' }, 'quant');
  bad({ schedule: 'daily' }, 'schedule');
  bad({ precision: 0.19 }, 'precision');
  bad({ precision: 0.61 }, 'precision');
  bad({ typedWords: 19 }, 'typedWords');
  bad({ typedWords: 100.5 }, 'typedWords');
  bad({ contextWords: -1 }, 'contextWords');
  bad({ threads: 33 }, 'threads');
  bad({ userWeight: 0 }, 'userWeight');
  bad({ userWeight: 17 }, 'userWeight');
  bad({ trainThreads: 65 }, 'trainThreads');
  bad({ trainGpu: 'yes' }, 'trainGpu');
  bad({ where: { chats: true } }, 'where.chats');
  bad({ where: { chat: 1 } }, 'where.chat');
  bad({ sources: 'all' }, 'sources');
  bad({ nonsense: 1 }, 'nonsense');
  bad([], 'Send');
  const edge = merge(SUGGEST_DEFAULTS, { precision: 0.2, typedWords: 200, contextWords: 0, threads: 32, userWeight: 16, trainThreads: 64 }, true);
  assert.deepEqual([edge.precision, edge.typedWords, edge.contextWords, edge.threads, edge.userWeight, edge.trainThreads], [0.2, 200, 0, 32, 16, 64]);
  // What is kept and no longer valid reads as its default.
  assert.equal(merge(SUGGEST_DEFAULTS, { precision: 9, llm: 'x', enabled: true }, false).precision, SUGGEST_DEFAULTS.precision);
  assert.equal(merge(SUGGEST_DEFAULTS, { precision: 9, llm: 'x', enabled: true }, false).enabled, true);
});


test('requests are checked and kept to the end of long texts', () => {
  assert.throws(() => cleanRequest({ surface: 'mail', text: 'a' }), HttpError);
  assert.throws(() => cleanRequest({ surface: 'chat' }), HttpError);
  assert.throws(() => cleanRequest({ surface: 'chat', text: 'a', reply: 3 }), HttpError);
  const r = cleanRequest({ surface: 'chat', text: 'x'.repeat(5000) + 'END', reply: 'r', client: 'tab-1', session: 'claude:s' });
  assert.equal(r.text.length, 4000);
  assert.ok(r.text.endsWith('END'));
  assert.deepEqual([r.reply, r.client, r.session, r.prev], ['r', 'tab-1', 'claude:s', undefined]);
});

test('requests: after (its first 600 characters), apart (only when true) and want (only when fix), and a wrong type names the field', () => {
  const base = { surface: 'text', text: 'a' };
  const r = cleanRequest({ ...base, after: 'x'.repeat(700) + 'END', apart: true, want: 'fix' });
  assert.equal(r.after!.length, 600);
  assert.equal(r.after, 'x'.repeat(600), 'the first characters are kept');
  assert.equal(r.apart, true);
  assert.equal(r.want, 'fix');
  const plain = cleanRequest({ ...base, after: '', apart: false, want: 'all' });
  assert.ok(!('after' in plain) && !('apart' in plain) && !('want' in plain), 'empty, false and all are left out');
  const nulls = cleanRequest({ ...base, after: null, apart: null, want: null });
  assert.deepEqual(Object.keys(nulls).sort(), ['surface', 'text']);
  assert.equal(cleanRequest({ ...base, after: ' and more' }).after, ' and more', 'kept as it is, spaces too');
  const bad = (body: Record<string, unknown>, field: RegExp) => assert.throws(() => cleanRequest({ ...base, ...body }), (e: unknown) => e instanceof HttpError && e.status === 400 && field.test(e.message));
  bad({ after: 3 }, /^after/);
  bad({ apart: 'yes' }, /^apart/);
  bad({ apart: 1 }, /^apart/);
  bad({ want: 'both' }, /^want: all or fix$/);
  bad({ want: 5 }, /^want: all or fix$/);
  bad({ want: '' }, /^want: all or fix$/);
});


test('kept words: checked, lower case, NFC, one word', () => {
  assert.equal(cleanWord('  Wrng '), 'wrng');
  assert.equal(cleanWord("Don't"), "don't");
  assert.equal(cleanWord('Ελληνικά'), 'ελληνικά');
  assert.equal(cleanWord('cafe\u0301'), 'caf\u00e9', 'NFC');
  assert.equal(cleanWord('a'.repeat(64)).length, 64);
  for (const v of ['', '   ', 'two words', 'a-b', 'abc1', 'a.b', 'a'.repeat(65), 5, null, undefined, {}, ['a']]) {
    assert.throws(() => cleanWord(v), (e: unknown) => e instanceof HttpError && e.status === 400 && e.message === 'word: one word', JSON.stringify(v));
  }
});


test('settings: midText and fixTypos are on at first, and are switches', () => {
  assert.deepEqual([SUGGEST_DEFAULTS.midText, SUGGEST_DEFAULTS.fixTypos], [true, true]);
  const a = merge(SUGGEST_DEFAULTS, { midText: false, fixTypos: false }, true);
  assert.deepEqual([a.midText, a.fixTypos], [false, false]);
  assert.deepEqual(JSON.parse(JSON.stringify(a)).midText, false);
  for (const k of ['midText', 'fixTypos']) assert.throws(() => merge(SUGGEST_DEFAULTS, { [k]: 'yes' }, true), (e: unknown) => e instanceof HttpError && e.message === `${k}: true or false`);
  assert.equal(merge(SUGGEST_DEFAULTS, { midText: 'yes' }, false).midText, true, 'a kept value of the wrong type reads as the default');
});


test('settings: whole sentences are off until turned on, a switch of Hydor’s own, kept only once it differs', () => {
  assert.equal(SUGGEST_DEFAULTS.fixSentences, false);
  const on = merge(SUGGEST_DEFAULTS, { fixSentences: true }, true);
  assert.equal(on.fixSentences, true);
  assert.throws(() => merge(SUGGEST_DEFAULTS, { fixSentences: 'on' }, true), (e: unknown) => e instanceof HttpError && e.message === 'fixSentences: true or false');
  writeSettings(db, on);
  assert.deepEqual(JSON.parse(kvGet(db, 'suggest.settings')!), { fixSentences: true });
  assert.equal(readSettings(db).fixSentences, true);
  writeSettings(db, SUGGEST_DEFAULTS);
  assert.deepEqual(JSON.parse(kvGet(db, 'suggest.settings')!), {});
});

test('corrections are checked: a sentence of at most 400 characters, the last 300 of what stood before it, and a wrong type names the field', () => {
  const r = cleanSentence({ surface: 'chat', text: 'I has a apple.', before: 'x'.repeat(400) + 'END', lang: 'en', client: 'tab-1' });
  assert.deepEqual([r.surface, r.text, r.before!.length, r.before!.endsWith('END'), r.lang, r.client], ['chat', 'I has a apple.', 300, true, 'en', 'tab-1']);
  assert.deepEqual(Object.keys(cleanSentence({ surface: 'doc', text: 'A b c.', before: '', lang: null, client: '' })).sort(), ['surface', 'text']);
  assert.equal(cleanSentence({ surface: 'text', text: 'é'.repeat(400) }).text.length, 400, '400 characters are enough');
  const bad = (body: Record<string, unknown>, field: RegExp) => assert.throws(() => cleanSentence({ surface: 'chat', text: 'A b.', ...body }), (e: unknown) => e instanceof HttpError && e.status === 400 && field.test(e.message));
  bad({ surface: 'mail' }, /^surface/);
  bad({ text: '   ' }, /^text/);
  bad({ text: 3 }, /^text/);
  bad({ text: 'a'.repeat(401) }, /^text: at most 400/);
  bad({ before: 5 }, /^before/);
  bad({ lang: 'x'.repeat(40) }, /^lang/);
  bad({ client: 7 }, /^client/);
  assert.throws(() => cleanSentence('a'), HttpError);
});

test('retries wait ten minutes, then twice as long, at most a day; the instance is the default folder’s or a short hash; the old variables go to the engine', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 8, 9, 50].map(retryAfter), [10, 10, 20, 40, 80, 1280, 1440, 1440].map((m) => m * 60_000));
  assert.equal(instanceOf(path.join(config.home, '.hydor')), '', 'the default folder: no instance');
  const a = instanceOf('/tmp/hydor-a');
  assert.match(a, /^[0-9a-f]{8}$/);
  assert.equal(a, instanceOf('/tmp/hydor-a/'), 'the same folder, the same name');
  assert.notEqual(a, instanceOf('/tmp/hydor-b'));
  const env = engineEnv({ HYDOR_SUGGEST_MODEL_DIR: '/m', HYDOR_SUGGEST_GGUF: '/g', HYDOR_SUGGEST_LLAMA_SERVER: '/l', HYDOR_SUGGEST_GPUS: '0,1', HYDOR_SUGGEST_NVIDIA_SMI: '/n', HYDOR_SUGGEST_PYTHON: '/p', GRAYLING_GGUF: '/own' });
  assert.deepEqual([env.GRAYLING_MODEL_DIR, env.GRAYLING_GGUF, env.GRAYLING_LLAMA_SERVER, env.GRAYLING_GPUS, env.GRAYLING_NVIDIA_SMI], ['/m', '/own', '/l', '0,1', '/n'], 'the engine’s own name wins');
  assert.ok(!Object.keys(env).some((k) => k === 'GRAYLING_PYTHON'), 'a Python of one’s own is gone: the engine fetches its own');
});


// ---- the texts -----------------------------------------------------------------------------------------------------
// ---- the texts -----------------------------------------------------------------------------------------------------

test('the filters: what was never typed is cut out of a message, and what is left is the typed words', () => {
  assert.equal(cleanUser('Fix the build please'), 'Fix the build please');
  assert.equal(cleanUser('<system-reminder>Context: secret</system-reminder>Fix the build'), 'Fix the build');
  assert.equal(cleanUser('Look at this <pasted_content name="x">lots of pasted text</pasted_content> please').replace(/\s+/g, ' '), 'Look at this please');
  assert.equal(cleanUser('<ide_selection>int x;</ide_selection>Why is x unused?'), 'Why is x unused?');
  assert.equal(cleanUser('# Context from my IDE setup:\n\n## Active file: a.ts\n\n## My request for Codex:\nrename it\n'), 'rename it');
  assert.equal(cleanUser('# Files mentioned by the user:\n\n## a.ts'), '');
  for (const injected of [
    '[Reply from the Hydor subagent “x”]\n\nDone.',
    '[Cross-session message from claude:abc]\nhello',
    '[Build finished]',
    'Message from the session that started you: do this',
    '<task-notification>done</task-notification>',
    '<local-command-stdout>ok</local-command-stdout>',
    'Another Claude session sent a message: hi',
    'Continue where you left off.',
    'Work reached its usage limit',
    '<environment_context><cwd>/x</cwd></environment_context>',
    '[Request interrupted by user]',
  ])
    assert.equal(cleanUser(injected), '', injected);
  assert.equal(htmlText('<html><head><title>t</title><style>p{}</style></head><body><p>First &amp; second</p><script>x()</script><p>Third</p></body></html>'), 'First & second\n\nThird');
  assert.match(texText('\\documentclass{article}\\begin{document}\\section{Intro} We study words. $x^2$ \\begin{table}no\\end{table} Done. % hidden\n\\end{document}'), /We study words\.\s+Done\./);
});

const sess = db.prepare("insert into sessions (key, agent, id, path, cwd, source, parent_key, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)");
const appSess = db.prepare('insert into app_sessions (key, agent, extra, created_at, updated_at) values (?, ?, ?, 1, 1)');
const chunk = db.prepare('insert into chunk_text (key, kind, ts, text) values (?, ?, ?, ?)');
const T0 = 1_000_000;

test('the texts: the person’s typed words with the reply they answered, agents’ replies, notes and documents they wrote', async () => {
  // A session the person typed in, which a peer session also wrote into (known from its transcript).
  const transcript = path.join(tmp, 'transcript.jsonl');
  fs.writeFileSync(
    transcript,
    [
      { type: 'user', message: { content: 'hello there' } },
      { type: 'user', message: { content: [{ type: 'text', text: 'Another Claude session sent a message from claude:peer\n<cross-session-message from="claude:peer">Please rebase your branch on main now.</cross-session-message>' }] } },
    ].map((l) => JSON.stringify(l)).join('\n') + '\n',
  );
  sess.run('claude:typed', 'claude', 'typed', transcript, '/home/x/project', 'cli', null, 10);
  appSess.run('claude:typed', 'claude', '{}');
  chunk.run('claude:typed', 'user', T0 + 1, 'Add a word suggestions setting to the page');
  chunk.run('claude:typed', 'assistant', T0 + 2, 'I added the setting and wired it to the server.');
  chunk.run('claude:typed', 'assistant', T0 + 3, 'It is switched on by default for everyone.');
  chunk.run('claude:typed', 'user', T0 + 4, '<system-reminder>the date is today</system-reminder>Make it off by default instead');
  chunk.run('claude:typed', 'user', T0 + 5, 'Please rebase your branch on main now.');
  chunk.run('claude:typed', 'user', T0 + 6, '[Reply from the Hydor subagent “checker”]\n\nAll good.');
  chunk.run('claude:typed', 'user', T0 + 7, 'This is a run of the scheduled task “Daily” (every day), started on its schedule. It is now noon.\nReport when done.\n\nDo the daily thing.');
  chunk.run('claude:typed', 'user', T0 + 8, 'x'.repeat(4000));
  chunk.run('claude:typed', 'assistant', T0 + 9, 'ok');
  chunk.run('claude:typed', 'user', T0 + 10, 'Thanks, that works well');
  // A fork of it repeats a message at the same time: it is read once.
  sess.run('claude:fork', 'claude', 'fork', '', '/home/x/project', 'cli', null, 20);
  appSess.run('claude:fork', 'claude', '{}');
  chunk.run('claude:fork', 'user', T0 + 1, 'Add a word suggestions setting to the page');
  // Sessions that are not the person's typing, or that may not be read.
  sess.run('claude:child', 'claude', 'child', '', '/home/x/project', 'cli', 'claude:typed', 11);
  appSess.run('claude:child', 'claude', '{}');
  chunk.run('claude:child', 'user', T0 + 20, 'Child session instruction that nobody typed');
  chunk.run('claude:child', 'assistant', T0 + 21, 'The child agent replies with a long enough sentence.');
  sess.run('claude:started-by-app', 'claude', 'sba', '', '/home/x/project', 'cli', null, 12);
  appSess.run('claude:started-by-app', 'claude', JSON.stringify({ app: 'weather' }));
  chunk.run('claude:started-by-app', 'user', T0 + 22, 'An app started this session with its own prompt');
  sess.run('claude:secret', 'claude', 'secret', '', '/home/x/project', 'cli', null, 13);
  appSess.run('claude:secret', 'claude', JSON.stringify({ confidential: true }));
  chunk.run('claude:secret', 'user', T0 + 23, 'Confidential words that must never be learned');
  sess.run('claude:nomem', 'claude', 'nomem', '', '/home/x/project', 'cli', null, 14);
  appSess.run('claude:nomem', 'claude', JSON.stringify({ memory: false }));
  chunk.run('claude:nomem', 'user', T0 + 24, 'Memory is off in this session');
  sess.run('claude:script', 'claude', 'script', '', '/tmp/scratch', 'sdk-cli', null, 15);
  chunk.run('claude:script', 'user', T0 + 25, 'A script sent this through the SDK');
  db.prepare("insert into app_runs (id, key) values ('r1', 'claude:ran')").run();
  sess.run('claude:ran', 'claude', 'ran', '', '/home/x/project', 'cli', null, 16);
  appSess.run('claude:ran', 'claude', '{}');
  chunk.run('claude:ran', 'user', T0 + 26, 'An app run started this one');
  // Notes and pages.
  const note = db.prepare("insert into memory_entries (scope, scope_key, kind, text, status, created_at, updated_at, source) values ('global', '', 'note', ?, 'active', ?, ?, ?)");
  note.run('I prefer short replies without bullet points.', T0 + 30, T0 + 30, 'user');
  note.run('An agent wrote this note about the user.', T0 + 31, T0 + 31, 'agent');
  note.run('The tidy-up wrote this note about the user.', T0 + 32, T0 + 32, 'auto');
  const page = db.prepare('insert into pages (id, title, version, created_at, updated_at, link_nonce, kind) values (?, ?, 1, ?, ?, ?, ?)');
  const ver = db.prepare("insert into page_versions (page_id, version, title, html, bytes, created_at, by) values (?, 1, ?, ?, 1, ?, ?)");
  page.run('p1', 'Mine', T0, T0, 'n1', null);
  ver.run('p1', 'Mine', '<p>This paragraph I wrote myself in a page of my own.</p>', T0 + 40, 'user');
  page.run('p2', 'Theirs', T0, T0, 'n2', null);
  ver.run('p2', 'Theirs', '<p>This paragraph an agent made for me in a page.</p>', T0 + 41, 'agent');
  page.run('p3', 'Letter', T0, T0, 'n3', 'tex');
  ver.run('p3', 'Letter', '\\begin{document}Dear friend, I hope this letter finds you well.\\end{document}', T0 + 42, 'edit');

  const all = { messages: true, replies: true, notes: true, docs: true };
  const lines = await extractTexts(db, { since: 0, sources: all });
  const users = lines.filter((l) => l.kind === 'user').map((l) => [l.text, l.session, l.reply ?? null]);
  assert.deepEqual(users, [
    ['Add a word suggestions setting to the page', 'claude:typed', null],
    ['Make it off by default instead', 'claude:typed', 'I added the setting and wired it to the server.\n\nIt is switched on by default for everyone.'],
    ['Thanks, that works well', 'claude:typed', 'ok'],
  ]);
  const agents = lines.filter((l) => l.kind === 'agent').map((l) => l.text);
  assert.deepEqual(agents, ['I added the setting and wired it to the server.', 'It is switched on by default for everyone.'], 'replies of the typed session, not the child’s, and not the 2-letter one');
  const docs = lines.filter((l) => l.kind === 'doc').map((l) => l.text).sort();
  assert.deepEqual(docs, ['Dear friend, I hope this letter finds you well.', 'I prefer short replies without bullet points.', 'This paragraph I wrote myself in a page of my own.'].sort());
  const everything = JSON.stringify(lines);
  for (const never of ['Child session', 'An app started', 'Confidential', 'Memory is off', 'A script sent', 'An app run', 'Reply from', 'rebase your branch', 'Do the daily thing', 'the date is today', 'agent wrote this note', 'tidy-up wrote', 'an agent made'])
    assert.ok(!everything.includes(never), `${never} is not learned from`);
  // Each source has its switch; since a time reads only what is newer.
  const only = async (sources: object, since = 0) => (await extractTexts(db, { since, sources: { messages: false, replies: false, notes: false, docs: false, ...sources } })).map((l) => l.kind);
  assert.deepEqual(await only({ messages: true }), ['user', 'user', 'user']);
  assert.deepEqual(await only({ replies: true }), ['agent', 'agent']);
  assert.deepEqual(await only({ notes: true }), ['doc']);
  assert.deepEqual(await only({ docs: true }), ['doc', 'doc']);
  assert.deepEqual(await only({}), []);
  const later = await extractTexts(db, { since: T0 + 5, sources: all });
  assert.deepEqual(
    later.filter((l) => l.kind === 'user').map((l) => l.text),
    ['Thanks, that works well'],
  );
  assert.equal(later.filter((l) => l.kind === 'user')[0].reply, 'ok');
  // Written as JSON lines for train.py, private to the owner.
  const file = path.join(tmp, 'texts.jsonl');
  const n = await writeTexts(db, file, { since: 0, sources: all });
  assert.deepEqual(n, { user: 3, agent: 2, doc: 3 });
  // With a time to tell what is new from: how much of what the person wrote is newer than it (all of it is read either way).
  const fresh = await writeTexts(db, file, { since: 0, sources: all, freshSince: T0 + 5 });
  assert.deepEqual([fresh.user, fresh.agent, fresh.doc], [3, 2, 3]);
  assert.equal(fresh.fresh, 4, 'the last message, the note and the two pages since then; the replies are not what the person wrote');
  assert.equal((await writeTexts(db, file, { since: 0, sources: all, freshSince: Date.now() + 1e6 })).fresh, 0, 'nothing after the end of time');
  assert.equal((await writeTexts(db, file, { since: 0, sources: { messages: false, replies: true, notes: false, docs: false }, freshSince: 0 })).fresh, 2, 'replies alone: they are all there is');
  assert.equal((await writeTexts(db, file, { since: 0, sources: all })).fresh, undefined, 'without a time it is not counted');
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  const parsed = fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(parsed.length, 8);
  assert.ok(parsed.every((l) => ['user', 'agent', 'doc'].includes(l.kind) && typeof l.text === 'string' && typeof l.ts === 'number'));
  // Memory turned off for the whole app: no session is read.
  db.prepare("insert into kv (k, v) values ('memory.enabled', '0')").run();
  assert.deepEqual(await only({ messages: true, replies: true }), []);
  db.prepare("delete from kv where k = 'memory.enabled'").run();
});


test('10: only what is newer is read, and the event loop gets its turns', async () => {
  const big = openDb(path.join(tmp, 'big.db'));
  memorySchema(big);
  initPages(big);
  big.exec(`create table if not exists app_runs (id text primary key, key text); create table if not exists task_runs (id text primary key, key text); create table if not exists tasks (id text primary key, last_key text);`);
  const ses = big.prepare("insert into sessions (key, agent, id, path, cwd, source, parent_key, created_at) values (?, 'claude', ?, '', '/home/x/p', 'cli', null, ?)");
  const app2 = big.prepare("insert into app_sessions (key, agent, extra, created_at, updated_at) values (?, 'claude', '{}', 1, 1)");
  const ch = big.prepare('insert into chunk_text (key, kind, ts, text) values (?, ?, ?, ?)');
  big.exec('begin');
  for (let i = 0; i < 60; i++) {
    const key = `claude:big${i}`;
    ses.run(key, `b${i}`, i);
    app2.run(key);
    const base = i < 30 ? 100 : 5000;
    for (let j = 0; j < 10; j++) {
      ch.run(key, 'user', base + j * 2, `Message ${i} number ${j} that somebody typed`);
      ch.run(key, 'assistant', base + j * 2 + 1, `Reply ${i} number ${j} that the agent wrote back`);
    }
  }
  big.exec('commit');
  let reads = 0;
  const spy = new Proxy(big, {
    get(t: any, k) {
      if (k === 'prepare')
        return (sql: string) => {
          const st = t.prepare(sql);
          return sql.includes('select id, kind, coalesce') ? { all: (...a: unknown[]) => (reads++, st.all(...a)) } : st;
        };
      const v = t[k];
      return typeof v === 'function' ? v.bind(t) : v;
    },
  }) as typeof big;
  let ticks = 0;
  let going = true;
  const spin = () => {
    ticks++;
    if (going) setImmediate(spin);
  };
  setImmediate(spin);
  const lines = await extractTexts(spy, { since: 1000, sources: { messages: true, replies: true, notes: false, docs: false } });
  going = false;
  assert.equal(reads, 30, 'only the sessions with something newer were read');
  assert.equal(lines.filter((l) => l.kind === 'user').length, 300);
  assert.ok(lines.every((l) => l.ts > 1000));
  assert.ok(ticks >= 2, `the event loop ran while the texts were read (${ticks} turns)`);
  // Bounded above too: the same texts again after more were written.
  const bounded = await extractTexts(spy, { since: 1000, until: 5009, sources: { messages: true, replies: false, notes: false, docs: false } });
  assert.equal(bounded.length, 30 * 5, 'only the messages up to the time the run began');
  big.close();
});


// ---- the routes, against a stand-in for the engine host ------------------------------------------------------------

const host = await FakeHost.start(HOME);
const fixes: Record<string, object> = {
  fixme: { back: 5, typed: 'teh', word: 'the', conf: 0.9 },
  fixopen: { back: 3, typed: 'recie', word: 'receive', conf: 0.8, open: true },
  fixsame: { back: 1, typed: 'same', word: 'same', conf: 0.9 },
  fixconf: { back: 1, typed: 'abc', word: 'abd', conf: 1.5 },
  fixback: { back: -1, typed: 'abc', word: 'abd', conf: 0.5 },
  fixlong: { back: 1, typed: 'a'.repeat(65), word: 'abd', conf: 0.5 },
  fixempty: { back: 1, typed: '', word: 'abd', conf: 0.5 },
};
const delays: Record<string, number> = { slow: 400 };
host.suggest = async (f) => {
  const text: string = f.text ?? '';
  for (const [k, ms] of Object.entries(delays)) if (text.includes(k)) await sleep(ms);
  if (text.includes('none')) return { none: 'starting' };
  const fix = Object.entries(fixes).find(([k]) => text.includes(k))?.[1];
  if (f.want === 'fix') return { word: '', next: '', conf: 0, conf_next: 0, show: false, show_next: false, ...(fix ? { fix } : {}) };
  if (text.includes('unsure')) return { word: 'ing', next: '', conf: 0.05, conf_next: 0, theta: 0.4, show: false, show_next: false, plan: 'mix', ms: { total: 9 } };
  return { word: 'ing', next: f.next === false ? '' : ' the', conf: 0.7, conf_next: 0.6, theta: 0.4, show: true, show_next: true, plan: 'slm', lang: 'eng_Latn', model: 'base', ms: { total: 12, llm: 0, slm: 12 }, ...(fix ? { fix } : {}) };
};

const app = Fastify();
const events: SuggestState[] = [];
suggest.routes?.({ app, db, broadcast: (e: any) => e.id === 'suggest' && events.push(e.data) } as unknown as Deps);
const svc = suggestService()!;
const get = async () => (await app.inject({ method: 'GET', url: '/api/suggest' })).json() as SuggestState;
const put = (payload: Record<string, unknown>) => app.inject({ method: 'PUT', url: '/api/suggest', payload });
const ask = (payload: Record<string, unknown>) => app.inject({ method: 'POST', url: '/api/suggest', payload });
const post = (url: string, payload?: unknown) => app.inject({ method: 'POST', url, payload: payload as any });
const del = (url: string) => app.inject({ method: 'DELETE', url });
const lastSent = () => host.frames('suggest').pop()!;

test('routes: before anything is used it waits, and the engine is not asked; PUT merges and refuses what is wrong', async () => {
  const on = await get();
  assert.deepEqual(on.settings, SUGGEST_DEFAULTS);
  assert.equal(on.status.state, 'waiting');
  assert.match(on.status.detail ?? '', /first time you type/);
  assert.equal(host.received.length, 0, 'nothing is asked of the engine, and it is not started');
  assert.equal(svc.connected, false);
  assert.ok(!kvGet(db, 'suggest.used'), 'not used yet');
  const bad = await put({ precision: 2 });
  assert.equal(bad.statusCode, 400);
  assert.match(bad.json().message, /precision/);
  const ok = await put({ where: { notes: false } });
  assert.equal(ok.statusCode, 200);
  assert.deepEqual(ok.json().settings.where, { chat: true, docs: true, notes: false, other: true });
  assert.deepEqual(JSON.parse(kvGet(db, 'suggest.settings')!), { where: { chat: true, docs: true, notes: false, other: true } }, 'kept');
  await put({ where: { notes: true } });
  assert.equal(host.received.length, 0, 'own settings never reach the engine');
});

test('a message box used makes the one connection: hello, the claim of Hydor’s own windows, the texts it can give', async () => {
  const w = await post('/api/suggest/warm');
  assert.equal(w.statusCode, 200);
  assert.ok(Number(kvGet(db, 'suggest.used')) > 0, 'a message box used marks it');
  await until('the connection', () => svc.connected && host.frames('provide').length > 0 && host.frames('claim').length > 0);
  const hello = host.frames('hello')[0];
  assert.deepEqual([hello.client, hello.protocol, hello.version], ['hydor', 1, config.version]);
  assert.equal(hello.instance, instanceOf(DATA), 'a scratch data folder has an instance of its own');
  assert.match(hello.instance, /^[0-9a-f]{8}$/);
  assert.deepEqual(host.frames('claim')[0].apps, [{ bundle: CLAIM.bundle, exe: CLAIM.exe, wm_class: CLAIM.wmClass }]);
  assert.deepEqual([CLAIM.bundle, CLAIM.exe, CLAIM.wmClass], ['com.hydor.app', 'Hydor', 'hydor']);
  assert.equal(host.frames('provide')[0].on, true);
  assert.deepEqual(host.frames('watch').pop()?.events, ['state']);
  assert.equal((await get()).status.state, 'ready');
  await post('/api/suggest/warm');
  await post('/api/suggest/warm');
  assert.equal(host.conns.size, 1, 'one connection, however many warm-ups');
  assert.equal(host.frames('hello').length, 1);
});

test('routes: 204 while it is off, and from a surface that is switched off', async () => {
  const n = host.frames('suggest').length;
  await put({ enabled: false });
  assert.equal((await ask({ surface: 'chat', text: 'Hello wor' })).statusCode, 204);
  assert.equal((await post('/api/suggest/train')).statusCode, 409, 'nothing to train while it is off');
  assert.equal((await get()).status.state, 'off');
  await put({ enabled: true, where: { docs: false, notes: false, other: false } });
  assert.equal((await ask({ surface: 'doc', text: 'Hello wor' })).statusCode, 204, 'documents are switched off');
  assert.equal((await ask({ surface: 'text', text: 'Hello wor' })).statusCode, 204, 'so are notes and other boxes');
  assert.equal(host.frames('suggest').length, n, 'and the engine was never asked for them');
  await put({ where: { docs: true, notes: true, other: true } });
  await until('the connection again', () => svc.connected);
});

test('a suggestion comes back, with Hydor’s own settings in the request to the engine, and the tab of the box', async () => {
  const r = await ask({ surface: 'chat', text: 'Hello wor', reply: 'r', client: 'tab-a', session: 'claude:s' });
  assert.equal(r.statusCode, 200);
  assert.deepEqual(r.json(), { word: 'ing', next: ' the', conf: 0.7, confNext: 0.6, show: true, showNext: true, plan: 'slm', lang: 'eng_Latn', model: 'base', ms: 12 });
  let s = lastSent();
  assert.deepEqual([s.surface, s.text, s.reply, s.session, s.tab], ['chat', 'Hello wor', 'r', 'claude:s', 'tab-a']);
  assert.deepEqual([s.fix, s.precision, s.next, s.cache, s.switch, s.typed_words, s.context_words], [true, 0.2, true, true, true, 100, 100]);
  await put({ precision: 0.5, nextWord: false, switchByLanguage: false, typedWords: 50, contextWords: 30, sessionCache: false, fixTypos: false });
  await ask({ surface: 'chat', text: 'Hello wor', session: 'claude:s', client: 'tab-a' });
  s = lastSent();
  assert.deepEqual([s.fix, s.precision, s.next, s.cache, s.switch, s.typed_words, s.context_words], [false, 0.5, false, false, false, 50, 30]);
  await put({ precision: 0.2, nextWord: true, switchByLanguage: true, typedWords: 100, contextWords: 100, sessionCache: true, fixTypos: true });
  // Not sure enough to show: the answer says so, and keeps what was guessed (the page judges it later).
  const unsure = await ask({ surface: 'chat', text: 'unsure', client: 'tab-a' });
  assert.equal(unsure.statusCode, 200);
  assert.deepEqual([unsure.json().show, unsure.json().conf], [false, 0.05]);
  // Nothing to say (the engine is still starting): 204.
  assert.equal((await ask({ surface: 'chat', text: 'none', client: 'tab-a' })).statusCode, 204);
});

test('inside a text: after, apart and want reach the engine, with no next word and no session cache; the gates for midText and fixTypos', async () => {
  const asked = () => host.frames('suggest').length;
  const mid = await ask({ surface: 'chat', text: 'Hello wor', after: ' and more', apart: true, session: 'claude:inside', client: 'tab-mid' });
  assert.equal(mid.statusCode, 200);
  assert.deepEqual([mid.json().word, mid.json().fix], ['ing', undefined]);
  let sent = lastSent();
  assert.deepEqual([sent.after, sent.apart, sent.want, sent.fix, sent.next, sent.cache], [' and more', true, undefined, true, false, false], 'no next word, no cache inside a text');
  await ask({ surface: 'chat', text: 'Hello wor', after: 'x', client: 'tab-mid' });
  sent = lastSent();
  assert.deepEqual([sent.after, 'apart' in sent], ['x', false], 'apart goes only when the page sent it');
  await ask({ surface: 'chat', text: 'Hello wor', session: 'claude:inside', client: 'tab-mid' });
  sent = lastSent();
  assert.deepEqual([sent.next, sent.cache, 'after' in sent, 'want' in sent], [true, true, false, false], 'at the end of a line it is as before');
  const alone = await ask({ surface: 'chat', text: 'Hello wor', after: 'x', want: 'fix', client: 'tab-mid' });
  assert.equal(alone.statusCode, 200);
  assert.deepEqual(alone.json(), { word: '', next: '', conf: 0, confNext: 0, show: false, showNext: false });
  assert.equal(lastSent().want, 'fix');
  const aloneFix = await ask({ surface: 'chat', text: 'fixme', want: 'fix', client: 'tab-mid' });
  assert.deepEqual(aloneFix.json().fix, { back: 5, typed: 'teh', word: 'the', conf: 0.9 });
  assert.equal(aloneFix.json().word, '');
  // midText off: inside a text nothing is asked, the end of a line and a fix alone are.
  await put({ midText: false });
  const n = asked();
  assert.equal((await ask({ surface: 'chat', text: 'Hello wor', after: ' and more' })).statusCode, 204);
  assert.equal(asked(), n, 'the engine was not asked');
  assert.equal((await ask({ surface: 'chat', text: 'Hello wor' })).statusCode, 200);
  assert.equal((await ask({ surface: 'chat', text: 'Hello wor', after: 'x', want: 'fix' })).statusCode, 200, 'a fix alone does not need midText');
  await put({ midText: true });
  // fixTypos off: a fix alone is nothing, and the engine is told.
  await put({ fixTypos: false });
  const m = asked();
  assert.equal((await ask({ surface: 'chat', text: 'fixme', want: 'fix' })).statusCode, 204);
  assert.equal(asked(), m, 'the engine was not asked');
  assert.equal((await ask({ surface: 'chat', text: 'Hello wor', after: 'x' })).statusCode, 200, 'inside a text still works');
  assert.equal(lastSent().fix, false, 'the engine is told');
  await put({ fixTypos: true });
});

test('a fix from the engine: whole ones only, and the words kept as typed go to the engine, in any case, and come back with Forget', async () => {
  const fixOf = async (text: string) => (await ask({ surface: 'chat', text, client: 'tab-fix' })).json().fix;
  assert.deepEqual(await fixOf('fixme'), { back: 5, typed: 'teh', word: 'the', conf: 0.9 });
  assert.deepEqual(await fixOf('fixopen'), { back: 3, typed: 'recie', word: 'receive', conf: 0.8, open: true });
  for (const bad of ['fixsame', 'fixconf', 'fixback', 'fixlong', 'fixempty']) assert.equal(await fixOf(bad), undefined, bad);
  const k = await post('/api/suggest/kept', { word: '  Wrng ' });
  assert.equal(k.statusCode, 200);
  assert.deepEqual(k.json(), { kept: 1 });
  assert.deepEqual(host.frames('keep').pop(), { ...host.frames('keep').pop()!, word: 'wrng' }, 'the word as it is compared: lower case');
  for (const payload of [{ word: 'two words' }, { word: '' }, { word: 5 }, {}, { word: 'a'.repeat(65) }, { word: 'abc1' }]) {
    const bad = await post('/api/suggest/kept', payload);
    assert.equal(bad.statusCode, 400, JSON.stringify(payload));
    assert.equal(bad.json().message, 'word: one word');
  }
  assert.equal((await post('/api/suggest/kept')).statusCode, 400, 'no body');
  assert.equal(host.frames('keep').length, 1, 'a refused word is not sent');
  const gone = await del('/api/suggest/kept');
  assert.equal(gone.statusCode, 200);
  assert.equal(host.frames('kept.forget').length, 1);
  assert.deepEqual(gone.json().settings, (await get()).settings);
});

test('a newer suggestion of the same tab is the engine’s to drop (the tab goes with each), and a closed request is cancelled there', async () => {
  const before = host.received.length;
  const a = ask({ surface: 'chat', text: 'slow one', client: 'tab-1' });
  const b = ask({ surface: 'chat', text: 'slow two', client: 'tab-2' });
  await Promise.all([a, b]);
  const sent = host.received.slice(before).filter((f) => f.op === 'suggest');
  assert.deepEqual(sent.map((f) => f.tab), ['tab-1', 'tab-2']);
  // The page's request closes before the answer: the engine is told to cancel it.
  const ac = new AbortController();
  const p = svc.suggest({ surface: 'chat', text: 'slow abort', client: 'tab-x' }, ac.signal);
  await until('it to reach the engine', () => host.frames('suggest').some((f) => f.text === 'slow abort'));
  ac.abort();
  assert.equal(await p, null);
  const abort = host.frames('suggest').find((f) => f.text === 'slow abort')!;
  await until('the cancel', () => host.frames('cancel').some((f) => f.target === abort.id));
});

test('whole sentences: off by default (204, the engine never asked); on, the sentence goes to the engine on a tab of its own and its correction comes back', async () => {
  const correct = (payload: Record<string, unknown>) => app.inject({ method: 'POST', url: '/api/suggest/correct', payload });
  const asked = () => host.frames('correct');
  const body = { surface: 'chat', text: 'I has a apple.', before: 'Ok.', client: 'tab-s' };
  assert.equal((await get()).settings.fixSentences, false, 'off until turned on');
  assert.equal((await correct(body)).statusCode, 204, 'off: nothing');
  assert.equal(asked().length, 0, 'and the engine is not asked');
  assert.equal((await correct({ ...body, surface: 'mail' })).statusCode, 400, 'a wrong body is a 400 even while it is off');
  await put({ fixSentences: true });
  assert.equal((await get()).settings.fixSentences, true);
  host.correct = (f) => (f.text === 'I has a apple.' ? { text: 'I have an apple.', edits: [{ start: 2, end: 5, replacement: 'have', kind: 'other' }, { start: 6, end: 7, replacement: 'an', kind: 'other' }], ms: { total: 480 } } : { none: 'nothing to fix' });
  const r = await correct(body);
  assert.equal(r.statusCode, 200);
  assert.deepEqual(r.json(), { text: 'I have an apple.', edits: [{ start: 2, end: 5, replacement: 'have', kind: 'other' }, { start: 6, end: 7, replacement: 'an', kind: 'other' }] });
  const sent = asked().pop()!;
  assert.deepEqual([sent.text, sent.before, sent.mode, sent.tab], ['I has a apple.', 'Ok.', 'fix', 'tab-s:sentence'], 'a fix, with the text before it, on a tab apart from the box’s suggestions');
  assert.equal((await correct({ ...body, text: 'All is well here.' })).statusCode, 204, 'nothing to fix: 204');
  // A suggestion came while it was worked on (busy): asked once more after a moment.
  let n = 0;
  host.correct = () => (++n === 1 ? { none: 'busy' } : { text: 'I have an apple.', edits: [{ start: 2, end: 5, replacement: 'have', kind: 'other' }] });
  const t0 = Date.now();
  const again = await correct(body);
  assert.deepEqual([again.statusCode, n], [200, 2], 'busy, then the answer');
  assert.ok(Date.now() - t0 >= CORRECT_RETRY_MS - 20, 'after a pause');
  n = 0;
  host.correct = () => (++n, { none: 'busy' });
  assert.deepEqual([(await correct(body)).statusCode, n], [204, 2], 'only once more');
  // The page gives up on it (the text changed): the engine is told to stop.
  host.correct = async () => (await sleep(400), { none: 'nothing to fix' });
  const ac = new AbortController();
  const p = svc.correct({ surface: 'chat', text: 'Slow one here.', client: 'tab-s' }, ac.signal);
  await until('it to reach the engine', () => asked().some((f) => f.text === 'Slow one here.'));
  ac.abort();
  assert.equal(await p, null);
  const slow = asked().find((f) => f.text === 'Slow one here.')!;
  await until('the cancel', () => host.frames('cancel').some((f) => f.target === slow.id));
  // A surface switched off, and word suggestions off, answer nothing.
  await put({ where: { chat: false } });
  assert.equal((await correct(body)).statusCode, 204, 'a surface switched off');
  await put({ where: { chat: true }, enabled: false });
  assert.equal((await correct(body)).statusCode, 204, 'word suggestions off');
  await put({ enabled: true, fixSentences: false });
  await until('the connection again', () => svc.connected);
  host.correct = () => ({ none: 'nothing to fix' });
});

test('the session cache is fed once per session, and again when the session has grown', async () => {
  const ins = db.prepare('insert into chunk_text (key, kind, ts, text) values (?, ?, ?, ?)');
  ins.run('claude:cache', 'user', 1, 'Please check the vector index');
  ins.run('claude:cache', 'assistant', 2, 'The vector index is fine.');
  const sessionOps = () => host.frames('session').filter((l) => l.session === 'claude:cache');
  await ask({ surface: 'chat', text: 'a', session: 'claude:cache' });
  await until('the session text', () => sessionOps().length === 1);
  assert.equal(sessionOps()[0].texts.length, 2);
  assert.deepEqual(sessionOps()[0].own, [true, false], 'which of them the person wrote (a word an agent wrote is no typo of theirs)');
  await ask({ surface: 'chat', text: 'ab', session: 'claude:cache' });
  await ask({ surface: 'chat', text: 'abc', session: 'claude:cache' });
  assert.equal(sessionOps().length, 1, 'not again while nothing grew');
  ins.run('claude:cache', 'user', 3, '<system-reminder>noted</system-reminder>One more message');
  await ask({ surface: 'chat', text: 'abcd', session: 'claude:cache' });
  await until('the second feed', () => sessionOps().length === 2);
  assert.equal(sessionOps()[1].texts.length, 3);
  assert.deepEqual(sessionOps()[1].own, [true, false, true]);
  assert.equal(lastSent().cache, true);
  // The cache off: it is not used, but the session is still fed while typos are corrected.
  await put({ sessionCache: false });
  ins.run('claude:cache', 'user', 4, 'And another');
  await ask({ surface: 'chat', text: 'abcde', session: 'claude:cache' });
  await until('the third feed, for the typos', () => sessionOps().length === 3);
  assert.equal(lastSent().cache, false);
  // Both off: nothing is fed.
  await put({ fixTypos: false });
  ins.run('claude:cache', 'user', 5, 'And one more');
  await ask({ surface: 'chat', text: 'abcdef', session: 'claude:cache' });
  await sleep(150);
  assert.equal(sessionOps().length, 3);
  await put({ fixTypos: true, sessionCache: true });
});

test('settings: the engine’s go to the engine (checked here and there), Hydor’s own stay here, and GET shows the engine’s', async () => {
  const r = await put({ llm: 'off', quant: 'q4', threads: 4, personalise: false, schedule: 'weekly', userWeight: 8, trainThreads: 2, trainGpu: false, precision: 0.4 });
  assert.equal(r.statusCode, 200);
  assert.deepEqual(host.frames('set').pop()!.settings, { llm: 'off', quant: 'q4', threads: 4, personalise: false, schedule: 'weekly', user_weight: 8, train_threads: 2, train_gpu: false });
  assert.deepEqual(host.settings, { llm: 'off', quant: 'q4', threads: 4, personalise: false, schedule: 'weekly', user_weight: 8, train_threads: 2, train_gpu: false });
  assert.deepEqual(JSON.parse(kvGet(db, 'suggest.settings')!), { precision: 0.4 }, 'only Hydor’s own are kept here');
  const g = await get();
  assert.deepEqual([g.settings.llm, g.settings.quant, g.settings.threads, g.settings.personalise, g.settings.schedule, g.settings.userWeight, g.settings.trainThreads, g.settings.trainGpu, g.settings.precision], ['off', 'q4', 4, false, 'weekly', 8, 2, false, 0.4]);
  // Another program changes them on the engine: the page sees it.
  host.settings = { ...host.settings, llm: 'on' };
  host.push();
  await until('the new setting', async () => (await get()).settings.llm === 'on');
  // What Hydor's own checks let through, the engine can still refuse: a 400 with its words, and nothing kept here.
  host.handlers.set('set', () => ({ error: { code: 'bad', message: 'threads: too many for this computer' } }));
  const bad = await put({ threads: 8, precision: 0.3 });
  assert.equal(bad.statusCode, 400);
  assert.equal(bad.json().message, 'threads: too many for this computer');
  assert.equal(readSettings(db).precision, 0.4, 'the whole change is refused');
  host.handlers.delete('set');
  await put({ llm: 'auto', quant: 'q8', threads: 0, personalise: true, schedule: 'nightly', userWeight: 4, trainThreads: 0, trainGpu: true, precision: 0.2 });
});

test('what the pages show: the engine’s status as it says it (set-up, memory, learning, counts, kept words), pushed when it changes', async () => {
  const before = events.length;
  host.status = {
    ...host.status,
    state: 'setting-up',
    detail: 'Downloading the models: 3 of 1100 MB',
    llm: { state: 'memory', detail: 'too little', free_mb: 900, total_mb: 8000, need_mb: 2500 },
    model: { kind: 'personal', trained_at: 1700000000000, tokens: 1234, languages: { eng_Latn: 1000 } },
    training: { state: 'running', progress: { done: 3, total: 10 }, started_at: 5, device: { kind: 'cpu' }, no_gpu: 'no card' },
    stats: { requests: 3, p50_ms: 11, p90_ms: 30 },
    kept: 2,
    thresholds: { judged: 100, needed: 400, fitted: false },
  };
  host.push();
  await until('the push', () => events.length > before && events[events.length - 1].status.state === 'setting-up');
  const s = await get();
  assert.deepEqual([s.status.state, s.status.detail], ['setting-up', 'Downloading the models: 3 of 1100 MB']);
  assert.deepEqual(s.status.llm, { state: 'memory', detail: 'too little', freeMb: 900, totalMb: 8000, needMb: 2500 });
  assert.deepEqual(s.status.model, { kind: 'personal', trainedAt: 1700000000000, tokens: 1234, languages: { eng_Latn: 1000 } });
  assert.deepEqual(s.status.training, { state: 'running', progress: { done: 3, total: 10 }, startedAt: 5, device: { kind: 'cpu' }, noGpu: 'no card' });
  assert.deepEqual([s.status.stats, s.status.kept, s.status.thresholds], [{ requests: 3, p50Ms: 11, p90Ms: 30 }, 2, { judged: 100, needed: 400, fitted: false }]);
  assert.equal('engine' in s.status, false, 'the engine’s version is not part of the page’s status');
  host.status = { ...host.status, state: 'failed', detail: 'the download failed' };
  host.push();
  await until('failed', async () => (await get()).status.state === 'failed');
  host.status = { ...host.status, state: 'ready', detail: undefined, training: { state: 'idle' } };
  host.push();
  await until('ready', async () => (await get()).status.state === 'ready');
});

test('learning: Retrain, Pause, Resume, Stop and Forget are the engine’s; a refusal is a 409 with its words', async () => {
  for (const [method, url, action] of [['POST', '/api/suggest/train', 'now'], ['POST', '/api/suggest/train/pause', 'pause'], ['DELETE', '/api/suggest/train', 'stop'], ['DELETE', '/api/suggest/personal', 'forget']] as const) {
    const r = await app.inject({ method, url });
    assert.equal(r.statusCode, 200, url);
    assert.equal(host.frames('learn').pop()!.action, action, url);
    assert.equal(r.json().settings.enabled, true, 'the state comes back');
  }
  host.handlers.set('learn', () => ({ error: { code: 'cannot', message: 'Nothing is being learned right now' } }));
  const r = await post('/api/suggest/train/pause');
  assert.equal(r.statusCode, 409);
  assert.equal(r.json().message, 'Nothing is being learned right now');
  host.handlers.delete('learn');
});

const zero = { shown: 0, taken: 0, typedThrough: 0, wrong: 0, saved: 0, typedChars: 0, midShown: 0, midTaken: 0, midThrough: 0, midWrong: 0, midSaved: 0, fixShown: 0, fixTaken: 0, fixKept: 0 };
const postUsage = (payload: unknown) => post('/api/suggest/usage', payload);

test('usage routes: counts are checked here (whole numbers from 0 to 5,000, known counts only), then go to the engine, which keeps them', async () => {
  const total = { ...zero };
  host.handlers.set('usage', (f) => {
    for (const [k, v] of Object.entries(f.counts ?? {})) (total as any)[k.replace(/_([a-z])/g, (_, c) => c.toUpperCase())] += v as number;
    return { usage: { since: 1, total, today: total, week: total }, thresholds: { judged: 0, needed: 400, fitted: false } };
  });
  const a = await postUsage({ shown: 10, taken: 3, typedThrough: 2, wrong: 4, saved: 20, typedChars: 90, midShown: 1, fixKept: 2 });
  assert.equal(a.statusCode, 200);
  assert.deepEqual(host.frames('usage').pop()!.counts, { shown: 10, taken: 3, typed_through: 2, wrong: 4, saved: 20, typed_chars: 90, mid_shown: 1, fix_kept: 2 });
  assert.deepEqual(a.json().usage.total, { ...zero, shown: 10, taken: 3, typedThrough: 2, wrong: 4, saved: 20, typedChars: 90, midShown: 1, fixKept: 2 });
  assert.equal((await postUsage({})).statusCode, 200, 'nothing to add is fine');
  const n = host.frames('usage').length;
  const bad = async (payload: unknown, field: string) => {
    const r = await postUsage(payload);
    assert.equal(r.statusCode, 400, JSON.stringify(payload));
    assert.match(r.json().message, new RegExp(field), JSON.stringify(payload));
  };
  await bad({ shown: -1 }, 'shown');
  await bad({ taken: 1.5 }, 'taken');
  await bad({ wrong: '3' }, 'wrong');
  await bad({ typedChars: 5001 }, 'typedChars');
  await bad({ text: 'hello' }, 'text');
  await bad({ shown: 1, extra: 1 }, 'extra');
  await bad([1, 2], 'object');
  await bad({ judged: { nope: { right: [], total: [] } } }, 'judged.nope');
  assert.equal(host.frames('usage').length, n, 'a refused body adds nothing');
  assert.equal((await postUsage({ shown: 5000 })).statusCode, 200, '5,000 is allowed');
  assert.throws(() => cleanUsage({ shown: 5001 }), HttpError);
  // The guesses judged go with them (the engine fits how sure a suggestion must be from them).
  const bins = (right: number[], total: number[]) => ({ right: [...right, ...Array(40 - right.length).fill(0)], total: [...total, ...Array(40 - total.length).fill(0)] });
  assert.equal((await postUsage({ shown: 1, judged: { mix: bins([1], [2]) } })).statusCode, 200);
  assert.deepEqual(host.frames('usage').pop()!.judged.mix.total.slice(0, 2), [2, 0]);
  assert.throws(() => cleanJudged({ judged: { mix: bins([3], [2]) } }), /more right than judged/);
  host.handlers.delete('usage');
  const reset = await del('/api/suggest/usage');
  assert.equal(reset.statusCode, 200);
  assert.equal(host.frames('usage.reset').length, 1);
});

test('usage periods: the engine’s 30 days and 12 months come through, an older engine leaves them out, and only the periods it has are offered', async () => {
  const before = host.status;
  // An older engine: today, the last 7 days and the total only.
  host.status = { ...before, usage: { since: 1, total: wireCounts(5), today: wireCounts(1), week: wireCounts(2) } };
  const old = (await get()).status.usage;
  assert.equal(old.month, undefined);
  assert.equal(old.year, undefined);
  assert.deepEqual(usagePeriodsOf(old), ['today', 'week', 'all']);
  assert.equal(usagePeriodShown('year', old), 'today', 'a period the engine lacks falls back to today');
  assert.equal(usagePeriodShown('week', old), 'week');
  // Grayling 0.1.15 and later: the last 30 days and 365 days as well.
  host.status = { ...before, usage: { since: 1, total: wireCounts(5), today: wireCounts(1), week: wireCounts(2), month: wireCounts(3), year: wireCounts(4) } };
  const now = (await get()).status.usage;
  assert.equal(now.month?.typedThrough, 3);
  assert.equal(now.year?.midShown, 4);
  assert.deepEqual(usagePeriodsOf(now), ['today', 'week', 'month', 'year', 'all']);
  assert.equal(usagePeriodShown('year', now), 'year');
  assert.equal(usageCounts(now, 'all')?.shown, 5, 'all time is the total');
  assert.equal(usageCounts(now, 'today')?.shown, 1);
  assert.equal(usageCounts(undefined, 'today'), undefined);
  host.status = before;
});

test('the texts the engine learns from: it asks, the person’s texts are written in its file, private, and counted', async () => {
  const conn = [...host.conns][0];
  assert.ok(conn.provider, 'this connection said it has texts');
  const file = path.join(tmp, 'asked.jsonl');
  fs.writeFileSync(file, '', { mode: 0o600 });
  const done = await conn.askTexts(file, { fresh_since: T0 + 5, until: Date.now() });
  assert.equal(done.error, undefined);
  assert.deepEqual([done.user, done.agent, done.doc, done.fresh], [3, 2, 3, 4], 'as many of each as writeTexts counts');
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  const lines = fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(lines.length, 8);
  assert.ok(lines.every((l) => ['user', 'agent', 'doc'].includes(l.kind) && typeof l.text === 'string' && typeof l.ts === 'number'));
  // The sources switched off are not read.
  await put({ sources: { messages: false, replies: false, notes: false, docs: false } });
  const none = await conn.askTexts(file);
  assert.deepEqual([none.user, none.agent, none.doc, none.fresh], [0, 0, 0, 0]);
  await put({ sources: { messages: true, replies: true, notes: true, docs: true } });
  // Since a time: only what is newer.
  const newer = await conn.askTexts(file, { since: T0 + 5 });
  assert.deepEqual([newer.user, newer.agent], [1, 0]);
});

test('turned off: it claims nothing, gives no texts and lets go of the engine; turned on again it connects again', async () => {
  const conn = [...host.conns][0];
  await put({ enabled: false });
  await until('the connection to end', () => host.conns.size === 0);
  assert.equal(host.frames('claim').pop()!.apps.length, 0, 'no program claimed');
  assert.equal(host.frames('provide').pop()!.on, false, 'no texts to give');
  assert.ok(!conn.provider);
  assert.equal(svc.connected, false);
  assert.equal((await get()).status.state, 'off');
  assert.equal((await ask({ surface: 'chat', text: 'Hello wor' })).statusCode, 204);
  assert.equal(host.conns.size, 0, 'and no request makes it connect');
  await put({ enabled: true });
  await until('it to connect again', () => svc.connected && host.conns.size === 1);
  await until('the claim again', () => host.claimed().length === 1);
});

test('the engine gone and back: the state says so at once, and it carries on by itself with its claim and texts put back', async () => {
  await host.stop();
  await until('the state to say it is gone', async () => (await get()).status.state === 'failed');
  assert.match((await get()).status.detail ?? '', /not reachable/);
  assert.equal((await ask({ surface: 'chat', text: 'Hello wor' })).statusCode, 204, 'a suggestion is nothing meanwhile, not an error');
  await host.listen();
  await until('it to be back', async () => (await get()).status.state === 'ready', 20_000);
  await until('its claim and texts again', () => host.claimed().length === 1 && [...host.conns].some((c) => c.provider));
  assert.equal((await ask({ surface: 'chat', text: 'Hello wor', client: 'tab-back' })).statusCode, 200);
});

test('an engine that ends while this connection has no program: the program is got then, and the connection is given it', async () => {
  // An engine another program (Grayling's own app) started, a connection with nothing to start one with: when the engine goes, the
  // program is got (once, however often the connection drops) and handed to the connection, which then starts an engine by itself.
  const home = path.join(tmp, 'noprogram-home');
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  const fake = await FakeHost.start(home);
  const db4 = openDb(path.join(fs.mkdtempSync(path.join(tmp, 'noprogram-')), 'np.db'));
  memorySchema(db4);
  initPages(db4);
  const got: string[] = [];
  const stub = path.join(tmp, 'stub-grayling');
  fs.writeFileSync(stub, '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const own = new SuggestService(db4, undefined, {
    env: { ...process.env, GRAYLING_HOME: home },
    dataDir: '/tmp/hydor-noprogram',
    installProgram: async () => {
      got.push('asked');
      await sleep(50);
      return stub;
    },
  });
  try {
    await own.warm();
    await until('the connection', () => fake.conns.size === 1);
    const g = (own as unknown as { g: { hasProgram: boolean } | null }).g!;
    assert.equal(g.hasProgram, false, 'no program here');
    assert.equal(got.length, 0, 'nothing is got while the engine runs');
    await fake.stop();
    await until('the program to be asked for', () => got.length === 1);
    await until('the connection to have the program', () => g.hasProgram);
    // It goes on dropping: the program is not got again.
    assert.equal(got.length, 1);
  } finally {
    await own.stop();
    await fake.stop();
  }
});

test('no engine and no program: failed with the reason, tried again after ten minutes and twice as long after each failure, never with every request', async () => {
  const home = path.join(tmp, 'nobody-home');
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  const db3 = openDb(path.join(fs.mkdtempSync(path.join(tmp, 'retry-')), 'retry.db'));
  memorySchema(db3);
  initPages(db3);
  const own = new SuggestService(db3, undefined, { env: { ...process.env, GRAYLING_HOME: home }, dataDir: '/tmp/hydor-retry' });
  const priv = own as unknown as { failure: { at: number } | null; failedTimes: number };
  try {
    const first = own.state().status;
    assert.equal(first.state, 'waiting', 'on, never used');
    assert.match(first.detail ?? '', /first time you type/);
    await own.warm();
    await until('the try to fail', () => own.state().status.state === 'failed');
    assert.equal(priv.failedTimes, 1);
    assert.ok(own.state().status.detail, 'with the reason');
    // Within its wait nothing tries again, whatever is asked.
    await own.warm();
    await own.suggest({ surface: 'chat', text: 'Hello wor' });
    await sleep(100);
    assert.equal(priv.failedTimes, 1, 'not again within ten minutes');
    priv.failure!.at -= retryAfter(1) + 1000;
    await own.warm();
    await until('the second try to fail', () => priv.failedTimes === 2);
    // Ten minutes after the second failure is not enough: it waits twenty.
    priv.failure!.at -= retryAfter(1) + 1000;
    await own.warm();
    await sleep(100);
    assert.equal(priv.failedTimes, 2, 'the second failure waits twenty minutes');
    // Turning it off and on tries at once, counting from the start again.
    await own.configure({ enabled: false });
    await own.configure({ enabled: true });
    await until('the try the switch started to fail', () => own.state().status.state === 'failed' && priv.failedTimes === 1);
  } finally {
    own.stop();
    db3.close();
  }
});

test('off: HYDOR_SUGGEST=off and GRAYLING=off never connect, and say why', async () => {
  const db4 = openDb(path.join(fs.mkdtempSync(path.join(tmp, 'off-')), 'off.db'));
  memorySchema(db4);
  initPages(db4);
  const n = host.received.length;
  for (const [name, why] of [['HYDOR_SUGGEST', /HYDOR_SUGGEST=off/], ['GRAYLING', /GRAYLING=off/]] as const) {
    process.env[name] = 'off';
    const own = new SuggestService(db4);
    try {
      await own.warm();
      assert.equal(await own.suggest({ surface: 'chat', text: 'Hello wor' }), null);
      own.start();
      const s = own.state();
      assert.equal(s.status.state, 'off');
      assert.match(s.status.detail ?? '', why);
      assert.equal(own.connected, false);
      await sleep(30);
    } finally {
      own.stop();
      delete process.env[name];
    }
  }
  assert.equal(host.received.length, n, 'the engine never heard of it');
});

// ---- what an older Hydor kept -----------------------------------------------------------------------------------------

test('what an older version kept is brought over once for a data folder (a dry run on a made-up one), and its leftovers are ended first', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'adopt-'));
  const data = path.join(dir, 'data');
  const cache = path.join(dir, 'cache', 'suggest');
  const old = path.join(data, 'suggest');
  for (const d of ['personal', 'llama/b123', 'venv/bin', 'venv-gpu']) fs.mkdirSync(path.join(old, d), { recursive: true });
  fs.writeFileSync(path.join(old, 'personal', 'model.safetensors'), 'w');
  for (const d of ['hydor-suggest-49m-0123456789ab', 'qwen3.5-0.8b-base-0123456789ab', 'something-else']) fs.mkdirSync(path.join(cache, d), { recursive: true });
  const adb = openDb(path.join(dir, 'a.db'));
  kvSet(adb, 'suggest.usage', JSON.stringify({ since: 5, total: { shown: 9 }, days: {} }));
  kvSet(adb, 'suggest.judged', JSON.stringify({ 'published:abc:2': { mix: { right: [1], total: [2] } } }));
  kvSet(adb, 'suggest.kept', JSON.stringify(['teh']));
  kvSet(adb, 'suggest.settings', JSON.stringify({ llm: 'off', precision: 0.3 }));
  kvSet(adb, 'suggest.train.paused', 'null');
  // A program an older Hydor left running (it ignores the gentle stop), and a process that only has its id by chance.
  const marker = `hydor-adopt-marker-${process.pid}`;
  const stubborn = spawn('bash', ['-c', 'trap "" TERM; while :; do sleep 0.2; done', marker], { stdio: 'ignore' });
  const bystander = spawn('sleep', ['30'], { stdio: 'ignore' });
  fs.writeFileSync(path.join(old, 'pids.json'), JSON.stringify([{ pid: stubborn.pid, kind: 'worker', marker }, { pid: bystander.pid, kind: 'llama', marker: 'not-in-its-command-line' }]));
  try {
    const what = whatToAdopt(adb, data, cache);
    assert.deepEqual(what.usage, { since: 5, total: { shown: 9 }, days: {} });
    assert.deepEqual([what.kept, what.settings], [['teh'], { llm: 'off', precision: 0.3 }]);
    assert.deepEqual([what.personal, what.llama, what.venv, what.venvGpu], ['personal', 'llama', 'venv', 'venv-gpu'].map((d) => path.join(old, d)));
    assert.deepEqual(what.models, [cache], 'the cache folder itself: the engine looks in it for the model folders');
    const took: unknown[] = [];
    // The engine renames folders into place: the stand-in does too.
    const g = {
      adopt: async (w: Record<string, any>) => {
        took.push(w);
        for (const k of ['personal', 'llama', 'venv', 'venvGpu'] as const) if (w[k]) fs.renameSync(w[k], path.join(dir, `moved-${k}`));
        return Object.keys(w);
      },
    };
    const r = await adopt(g, adb, { dataDir: data, cacheRoot: cache, grace: { train: 400, other: 400 } });
    assert.ok(r && r.includes('usage') && r.includes('personal'));
    assert.equal(took.length, 1);
    await until('the stubborn program to be gone', () => !alive(stubborn.pid!), 3000);
    assert.ok(alive(bystander.pid!), 'a process that is not what was started is left alone');
    assert.ok(!fs.existsSync(path.join(old, 'pids.json')), 'the file goes');
    assert.ok(!fs.existsSync(old), 'the old folder goes when it is empty');
    assert.ok(Number(JSON.parse(kvGet(adb, 'suggest.adopted')!).at) > 0, 'marked');
    assert.equal(await adopt(g, adb, { dataDir: data, cacheRoot: cache }), null, 'once for a data folder');
    assert.equal(took.length, 1);
    // A folder with something the engine did not take stays.
    fs.mkdirSync(path.join(old, 'venv'), { recursive: true });
    assert.equal(pruneEmpty(old), true);
    assert.ok(!fs.existsSync(old), 'empty folders go');
    fs.mkdirSync(path.join(old, 'keep'), { recursive: true });
    fs.writeFileSync(path.join(old, 'keep', 'f'), 'x');
    assert.equal(pruneEmpty(old), false);
    assert.ok(fs.existsSync(path.join(old, 'keep', 'f')));
  } finally {
    stubborn.kill('SIGKILL');
    bystander.kill('SIGKILL');
    adb.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('nothing to bring over is marked too; an engine that fails leaves it for the next start', async () => {
  const dir = fs.mkdtempSync(path.join(tmp, 'adopt2-'));
  const adb = openDb(path.join(dir, 'a.db'));
  try {
    const none = { adopt: async () => { throw new Error('must not be asked'); } };
    assert.deepEqual(await adopt(none, adb, { dataDir: path.join(dir, 'd'), cacheRoot: path.join(dir, 'c') }), []);
    assert.ok(kvGet(adb, 'suggest.adopted'));
    const adb2 = openDb(path.join(dir, 'b.db'));
    kvSet(adb2, 'suggest.kept', JSON.stringify(['one']));
    await assert.rejects(adopt({ adopt: async () => { throw new Error('the engine said no'); } }, adb2, { dataDir: path.join(dir, 'd'), cacheRoot: path.join(dir, 'c') }), /the engine said no/);
    assert.ok(!kvGet(adb2, 'suggest.adopted'), 'not marked: it is tried at the next connection');
    adb2.close();
    // pids.json that is damaged or lists nothing is no obstacle.
    fs.mkdirSync(path.join(dir, 'd', 'suggest'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'd', 'suggest', 'pids.json'), '{nonsense');
    assert.equal(await endLeftovers(path.join(dir, 'd', 'suggest')), true);
  } finally {
    adb.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the service brings over what an older version kept when it first connects', async () => {
  const adopted = host.frames('adopt');
  // The database of these tests holds Hydor's own settings from the tests above: the engine was told of them once, and only once.
  assert.ok(adopted.length <= 1);
  assert.ok(kvGet(db, 'suggest.adopted'), 'marked');
});

// ---- the real program ------------------------------------------------------------------------------------------------

const program = process.env.GRAYLING_TEST_PROGRAM;
if (!program) console.log('skip the real `grayling` program (GRAYLING_TEST_PROGRAM is not set)');
else {
  test('the real grayling program (GRAYLING_FAKE=1): two Hydors share one engine and keep their own counts; its settings are shared; the claim reaches it', async () => {
    const home = fs.mkdtempSync(path.join(tmp, 'real-'));
    const env = { ...process.env, GRAYLING_HOME: home, GRAYLING_BIN: program, GRAYLING_FAKE: '1', HOME: home };
    const mk = (name: string) => {
      const d = openDb(path.join(home, `${name}.db`));
      memorySchema(d);
      initPages(d);
      return { d, s: new SuggestService(d, undefined, { env, program, dataDir: path.join(home, name) }) };
    };
    const a = mk('a');
    const b = mk('b');
    let probe: Awaited<ReturnType<typeof connect>> | null = null;
    let hostPid = 0;
    try {
      await a.s.warm();
      await b.s.warm();
      await until('both to connect', () => a.s.connected && b.s.connected, 20_000);
      probe = await connect({ client: 'probe', start: false, env });
      const info = await probe.info();
      hostPid = info.pid;
      assert.deepEqual(info.clients.map((c) => c.client).sort(), ['hydor', 'hydor', 'probe']);
      assert.equal(new Set(info.clients.filter((c) => c.client === 'hydor').map((c) => c.instance)).size, 2, 'each Hydor is its own instance');
      assert.notEqual(a.s.state().status.state, 'failed');
      const claims: unknown[] = [];
      probe.on('claims', (c) => claims.push(c));
      await until('the claim', () => claims.length > 0);
      assert.ok((claims[0] as { bundle?: string; exe?: string; wmClass?: string }[]).some((c) => c.bundle === CLAIM.bundle && c.exe === CLAIM.exe && c.wmClass === CLAIM.wmClass), 'Hydor’s program is claimed');
      // A suggestion from the fake brain.
      const r = await until('a suggestion', async () => a.s.suggest({ surface: 'chat', text: 'Please say thank', client: 'ta' }), 15_000);
      assert.equal(typeof r.word, 'string');
      // The engine's settings are shared; Hydor's own are not.
      await a.s.configure({ llm: 'off', precision: 0.5 });
      assert.equal((await b.s.refresh()).settings.llm, 'off');
      assert.equal(b.s.settings.precision, 0.2);
      // Counts are each instance's own.
      await a.s.addUsage({ shown: 4 });
      assert.equal((await a.s.refresh()).status.usage.total.shown, 4);
      assert.equal((await b.s.refresh()).status.usage.total.shown, 0);
    } finally {
      a.s.stop();
      b.s.stop();
      await probe?.stopHost().catch(() => {});
      await probe?.close().catch(() => {});
      await sleep(100);
      if (hostPid && alive(hostPid)) process.kill(hostPid, 'SIGKILL');
      a.d.close();
      b.d.close();
      fs.rmSync(home, { recursive: true, force: true });
    }
  });
}

const only = process.argv[2];
for (const [name, fn] of tests) {
  if (only && !name.includes(only)) continue;
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n${(e as Error).stack ?? e}`);
  }
}
console.log(`${passed}/${tests.filter(([n]) => !only || n.includes(only)).length} passed`);
suggestService()?.stop();
await host.stop();
await app.close();
db.close();
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(passed === tests.filter(([n]) => !only || n.includes(only)).length ? 0 : 1);
