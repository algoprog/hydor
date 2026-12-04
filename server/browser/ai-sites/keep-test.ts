// Script tests for Keep my chats (ai-sites/keep.ts, store.ts) and agents' reading_search (tool.ts): the tab in front of a site
// with the switch on is read and kept once a reply is done; a temporary chat makes no row; with a switch off, in a private tab
// or off a conversation's page no script runs at all; a long conversation read in parts is put together; the canary stops a
// reader that finds nothing; after Forget this chat and after clearing, no chunk, vector or index entry is left, nor a deleted
// word in the database file; reading_search returns what was kept, nothing temporary, forgotten or cleared; the routes, which
// agents are refused; and no network at all (fetch throws).
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/ai-sites/keep-test.ts
//   DATA_DIR=/tmp/hydor-test-keep node dist/dev/keep-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import type { AiChatFull, AiChatList } from '../../../shared/ai-chats.ts';
import type { AiSitesStatus } from '../../../shared/ai-sites.ts';
import { HttpError } from '../../auth.ts';
import { openDb, type DB } from '../../db.ts';
import type { Deps, RunCtx } from '../../features/types.ts';
import { ruleFor } from '../../guide/api.ts';
import { setEmbedderForTests } from '../../memory/embed.ts';
import { entries, history } from '../../memory/store.ts';
import * as vec from '../../memory/vectors.ts';
import { browser } from '../index.ts';
import { browsingRoutes } from '../browsing.ts';
import { browserVectorCounts, fillBrowserVectors } from '../meaning.ts';
import { findBrowsing } from '../search.ts';
import { setAiSwitches } from '../site-memory.ts';
import { shippedAdapters } from './adapters.ts';
import { chatTables } from './chunks.ts';
import { FakePage } from './fake-page.ts';
import { healthOf, MISSES_TO_STOP } from './health.ts';
import { AiKeeper, CONFIRM, EVERY } from './keep.ts';
import { aiSiteRoutes } from './routes.ts';
import { chatCount, clearChats, forgetChat, getChat, listChats, MAX_CHATS, mergeMessages, pruneChats, saveChat, searchChats, searchExchanges, type Msg } from './store.ts';
import { readingOffered, readingSearchTool } from './tool.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
// The real model is never started: where a test is about meaning, a made-up embedder stands in.
process.env.HYDOR_EMBED = 'off';
// Nothing here may reach the network.
let fetched = 0;
globalThis.fetch = (async () => {
  fetched++;
  throw new Error('no network in Keep my chats');
}) as typeof fetch;

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-keep-test-'));
const adapters = shippedAdapters();
const claude = adapters.find((a) => a.id === 'claude')!;
let n = 0;
function fresh(keep = true): DB {
  const db = openDb(path.join(home, `t${n++}.db`));
  chatTables(db);
  if (keep) {
    setAiSwitches(db, 'claude.ai', { keep: true });
    setAiSwitches(db, 'chatgpt.com', { keep: true });
  }
  return db;
}

const CONV = '0f8e9a10-1111-4222-8333-444455556666';
const URL_ = `https://claude.ai/chat/${CONV}`;
type Turn = [string, string];
const claudePage = (turns: Turn[], o: { answering?: boolean; temporary?: boolean; title?: string } = {}) =>
  `<html><head><title>${o.title ?? 'Sourdough timing'} - Claude</title></head><body>${o.temporary ? '<div data-testid="incognito-chat-header">Incognito chat</div>' : ''}<div>${turns
    .map(([q, a], i) => `<div data-testid="user-message"><p>${q}</p></div><div data-is-streaming="${!!o.answering && i === turns.length - 1}"><div class="font-claude-response"><p>${a}</p></div></div>`)
    .join('')}</div><div data-testid="chat-input" contenteditable="true"></div></body></html>`;
const BREAD: Turn[] = [
  ['How long should the dough proof overnight?', 'Twelve to sixteen hours in the fridge.'],
  ['Can I go longer?', 'Up to a day, but it gets sour.'],
];

/** A keeper whose clock moves by hand. */
function keeperOn(db: DB, page: () => FakePage | undefined) {
  const clock = { now: Date.parse('2026-12-03T10:00:00Z') };
  const k = new AiKeeper({ db, adapters: () => adapters, active: page, now: () => clock.now });
  /** Time passes, a second at a time, as the app's timer does. */
  const run = async (ms: number) => {
    for (let t = 0; t < ms; t += 1000) {
      clock.now += 1000;
      await k.tick();
    }
  };
  return { k, clock, run };
}

const ctx = {} as RunCtx;
const ask = async (db: DB, query: string) => String(await readingSearchTool(db).run({ query }, ctx));
const rows = (db: DB, table: string) => (db.prepare(`select count(*) as n from ${table}`).get() as { n: number }).n;
const indexHits = (db: DB, word: string) => (db.prepare('select count(*) as n from ai_chat_fts where ai_chat_fts match ?').get(word) as { n: number }).n;
/** What the database's files hold, as text to look through. */
const onDisk = (db: DB) => [db.name, `${db.name}-wal`].filter((f) => fs.existsSync(f)).map((f) => fs.readFileSync(f).toString('latin1').toLowerCase()).join('\n');

/** The made-up embedder of history-test: words that are about the same thing share a direction. */
const THEMES: [RegExp, number][] = [
  [/dough|bread|sourdough|loaf|baking/i, 1],
  [/basil|plant|garden|balcony/i, 2],
];
function useModel() {
  vec.setCodebookForTests(new Float32Array(vec.DIM * 16).map((_, i) => -0.12 + ((i % 16) * 0.24) / 15));
  setEmbedderForTests(async (texts) =>
    texts.map((t) => {
      const v = new Float32Array(vec.DIM);
      let any = false;
      for (const [re, i] of THEMES) if (re.test(t)) (v[i] = 1), (any = true);
      if (!any) v[100 + (t.length % 50)] = 1;
      const len = Math.hypot(...v) || 1;
      return v.map((x) => x / len);
    }),
  );
}

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

test('a conversation in front is read and kept once two reads agree; unchanged, nothing is written again', async () => {
  const db = fresh();
  const page = new FakePage(URL_, claudePage(BREAD));
  const { run } = keeperOn(db, () => page);
  await run(3000);
  assert.equal(page.evaluated, 1);
  assert.equal(chatCount(db), 0, 'one read is not enough');
  await run(CONFIRM);
  assert.equal(chatCount(db), 1);
  const c = getChat(db, listChats(db).chats[0].id)!;
  assert.equal(c.chat.site, 'claude');
  assert.equal(c.chat.title, 'Sourdough timing');
  assert.equal(c.chat.url, URL_);
  assert.deepEqual(c.messages.map((m) => [m.role, m.text]), BREAD.flatMap(([q, a]) => [['user', q], ['assistant', a]]));
  assert.equal(c.chat.line, BREAD[0][0]);
  assert.equal(rows(db, 'ai_chat_chunks'), 2, 'an exchange each');
  const ids = () => (db.prepare('select id from ai_chat_chunks order by id').all() as { id: number }[]).map((r) => r.id);
  const before = ids();
  const seen = page.evaluated;
  await run(60_000);
  assert.ok(page.evaluated - seen <= Math.ceil(60_000 / EVERY) + 1, 'every 15 s, no more');
  assert.deepEqual(ids(), before, 'nothing written again');
  // A new exchange: the old ones keep their rows (and their vectors).
  page.load(claudePage([...BREAD, ['And at room temperature?', 'Four to six hours.']]));
  await run(EVERY + CONFIRM + 2000);
  assert.equal(getChat(db, c.chat.id)!.messages.length, 6);
  assert.deepEqual(ids().slice(0, 2), before);
  assert.equal(ids().length, 3);
});

test('a reply still being written is waited for', async () => {
  const db = fresh();
  const page = new FakePage(URL_, claudePage([[BREAD[0][0], 'Twelve to']], { answering: true }));
  const { run } = keeperOn(db, () => page);
  await run(30_000);
  assert.ok(page.evaluated > 5, 'read often while it answers');
  assert.equal(chatCount(db), 0, 'half a reply is not kept');
  page.load(claudePage([BREAD[0]]));
  await run(1000 + CONFIRM);
  await run(CONFIRM);
  assert.equal(chatCount(db), 1);
  assert.equal(getChat(db, 1)!.messages[1].text, BREAD[0][1]);
});

test('a temporary chat makes no row: its mark on the page, or its address', async () => {
  const db = fresh();
  const page = new FakePage(URL_, claudePage(BREAD, { temporary: true }));
  const one = keeperOn(db, () => page);
  await one.run(60_000);
  assert.ok(page.evaluated > 0, 'the page says it is temporary');
  assert.equal(chatCount(db), 0);
  const addr = new FakePage(`${URL_}?incognito`, claudePage(BREAD), 'tab-2');
  await keeperOn(db, () => addr).run(30_000);
  assert.equal(addr.evaluated, 0, 'its address says so: not even read');
  const gpt = new FakePage('https://chatgpt.com/c/68a1b2c3-0000-4000-8000-000000000001?temporary-chat=true', '<html><body></body></html>', 'tab-3');
  await keeperOn(db, () => gpt).run(30_000);
  assert.equal(gpt.evaluated, 0);
  assert.equal(rows(db, 'ai_chats') + rows(db, 'ai_chat_chunks') + rows(db, 'ai_chat_messages'), 0);
  assert.equal(await ask(db, 'dough'), 'Nothing found in the AI chats kept on this computer.');
});

test('switch off, a private tab, a sleeping one or another page: no script runs on it', async () => {
  const off = fresh(false);
  const page = new FakePage(URL_, claudePage(BREAD));
  await keeperOn(off, () => page).run(60_000);
  setAiSwitches(off, 'claude.ai', { give: true });
  await keeperOn(off, () => page).run(60_000);
  assert.equal(page.evaluated, 0, 'Add what Hydor knows on is not Keep on');
  const db = fresh();
  const priv = new FakePage(URL_, claudePage(BREAD));
  priv.incognito = true;
  await keeperOn(db, () => priv).run(60_000);
  const asleep = new FakePage(URL_, claudePage(BREAD));
  asleep.asleep = true;
  await keeperOn(db, () => asleep).run(60_000);
  const others = ['https://claude.ai/new', 'https://claude.ai/share/0f8e9a10-1111-4222-8333-444455556666', 'https://chatgpt.com/share/68a1b2c3', 'https://claude.ai.example.com/chat/0f8e9a10-1111-4222-8333-444455556666', `http://claude.ai/chat/${CONV}`, 'https://example.com/'].map((u) => new FakePage(u, claudePage(BREAD)));
  for (const p of others) await keeperOn(db, () => p).run(30_000);
  assert.equal(priv.evaluated + asleep.evaluated + others.reduce((s, p) => s + p.evaluated, 0), 0);
  assert.equal(chatCount(db), 0);
  assert.equal(chatCount(off), 0);
});

test('a conversation read in parts is put together; an edit replaces what came after it', () => {
  const m = (id: string, role: Msg['role'], text: string): Msg => ({ id, role, text });
  const kept = [m('1', 'user', 'a'), m('2', 'assistant', 'b'), m('3', 'user', 'c'), m('4', 'assistant', 'd')];
  const texts = (x: Msg[]) => x.map((y) => y.text).join('');
  // Far messages drawn empty keep their words.
  assert.equal(texts(mergeMessages(kept, [m('1', 'user', ''), m('2', 'assistant', ''), m('3', 'user', 'c'), m('4', 'assistant', 'd'), m('5', 'user', 'e')])), 'abcde');
  // Edited: the ids after the second are new, and the old ones are not listed any more.
  assert.equal(texts(mergeMessages(kept, [m('1', 'user', ''), m('2', 'assistant', ''), m('6', 'user', 'C'), m('7', 'assistant', 'D')])), 'abCD');
  // A window of them, without placeholders: laid over where it meets.
  assert.equal(texts(mergeMessages(kept, [m('2', 'assistant', 'b'), m('3', 'user', 'c')])), 'abcd', 'inside what is kept');
  assert.equal(texts(mergeMessages(kept, [m('3', 'user', 'c'), m('4', 'assistant', 'd'), m('5', 'user', 'e')])), 'abcde', 'past its end');
  assert.equal(texts(mergeMessages(kept, [m('0', 'user', 'z'), m('1', 'user', 'a')])), 'zabcd', 'before its start');
  assert.equal(texts(mergeMessages(kept, [m('3', 'user', 'c'), m('4', 'assistant', 'D!')])), 'abcD!', 'a reply made again');
  // Without ids, by role and words.
  const bare = kept.map(({ id: _, ...r }) => r);
  assert.equal(texts(mergeMessages(bare, [bare[2], bare[3], { role: 'user', text: 'e' }])), 'abcde');
  assert.equal(texts(mergeMessages(bare, [{ role: 'user', text: 'x' }])), 'x', 'nothing in common: another conversation, as read');
});

test('the canary: a conversation page with its box and no message, three times, stops Keep for that site until its switch is turned again', async () => {
  const db = fresh();
  const page = new FakePage(URL_, '<html><head><title>x - Claude</title></head><body><div class="renamed">hello</div><div data-testid="chat-input" contenteditable="true"></div></body></html>');
  const { run } = keeperOn(db, () => page);
  await run(EVERY * MISSES_TO_STOP + 10_000);
  assert.equal(healthOf(db, claude).stopped, true);
  const reads = page.evaluated;
  assert.equal(reads, MISSES_TO_STOP);
  page.load(claudePage(BREAD));
  await run(120_000);
  assert.equal(page.evaluated, reads, 'stopped: the page is left alone');
  assert.equal(chatCount(db), 0);
  // A new chat's page has a box and no message by nature: it is not read at all.
  const db2 = fresh();
  const fresh_ = new FakePage('https://claude.ai/new', '<html><body><div data-testid="chat-input" contenteditable="true"></div></body></html>');
  await keeperOn(db2, () => fresh_).run(120_000);
  assert.equal(healthOf(db2, claude).stopped, false);
});

test('after Forget this chat nothing of it is left, nor a word of it in the files; it is not kept again', async () => {
  useModel();
  const db = fresh();
  for (let i = 0; i < 40; i++) saveChat(db, { site: 'chatgpt', convId: `filler-${i}`, title: `Filler ${i}`, messages: [{ role: 'user', text: `question ${i} about balcony plants ${'and soil '.repeat(30)}` }, { role: 'assistant', text: `answer ${i} ${'water them '.repeat(40)}` }] });
  const SECRET = ['zqxwvuzzle', 'kvothqanarp', 'yprimblefax', 'wuzzlenorbit'];
  const convId = 'xyzzyplughconv-77';
  const id = saveChat(db, { site: 'claude', convId, url: `https://claude.ai/chat/${convId}`, title: `${SECRET[0]} plans`, messages: [{ role: 'user', text: `my ${SECRET[1]} sourdough question` }, { role: 'assistant', text: `try ${SECRET[2]} with the dough` }] })!;
  // It grows: the rows written before are rewritten too.
  saveChat(db, { site: 'claude', convId, url: `https://claude.ai/chat/${convId}`, title: `${SECRET[0]} plans`, messages: [{ role: 'user', text: `my ${SECRET[1]} sourdough question` }, { role: 'assistant', text: `try ${SECRET[2]} with the dough, and ${SECRET[3]}` }] });
  db.pragma('wal_checkpoint(TRUNCATE)');
  await fillBrowserVectors(db);
  const chunks = (db.prepare('select id from ai_chat_chunks where chat_id = ?').all(id) as { id: number }[]).map((r) => String(r.id));
  const vectors = () => (db.prepare(`select count(*) as n from browser_vectors where kind = 'chat' and ref in (${chunks.map(() => '?').join(',')})`).get(...chunks) as { n: number }).n;
  assert.ok(chunks.length && vectors() === chunks.length);
  for (const w of [SECRET[1], SECRET[2], SECRET[3]]) assert.equal(indexHits(db, w), 1, w);
  assert.ok(onDisk(db).includes(SECRET[0]), 'the title is there to begin with');
  assert.match(await ask(db, SECRET[1]), /Claude · “zqxwvuzzle plans”/);
  assert.equal(forgetChat(db, id), true);
  assert.equal(getChat(db, id), null);
  assert.equal((db.prepare('select count(*) as n from ai_chat_chunks where chat_id = ?').get(id) as { n: number }).n, 0);
  assert.equal((db.prepare('select count(*) as n from ai_chat_messages where chat_id = ?').get(id) as { n: number }).n, 0);
  assert.equal(vectors(), 0);
  for (const w of SECRET) assert.equal(indexHits(db, w), 0, w);
  const disk = onDisk(db);
  for (const w of [...SECRET, convId]) assert.ok(!disk.includes(w), `${w} is still in the file`);
  // The index of the rest still works.
  assert.ok((await searchChats(db, 'balcony')).length > 0);
  assert.equal(await ask(db, SECRET[1]).then((a) => a.includes(SECRET[1])), false);
  // Not kept again: not from its page, nor from an export.
  assert.equal(saveChat(db, { site: 'claude', convId, title: 'again', messages: [{ role: 'user', text: 'x' }] }), null);
  assert.equal(saveChat(db, { site: 'claude-export', convId, title: 'again', whole: true, messages: [{ role: 'user', text: 'x' }] }), null);
});

test('after clearing, no chunk, vector or index entry is left, nor a word; the page open is not kept again until its tab goes elsewhere', async () => {
  useModel();
  const db = fresh();
  const page = new FakePage(URL_, claudePage([['What is a gnarfblattle sourdough?', 'A frabjouswick loaf.']]));
  const { k, run } = keeperOn(db, () => page);
  await run(10_000);
  assert.equal(chatCount(db), 1);
  saveChat(db, { site: 'chatgpt', convId: 'older', title: 'Basil', messages: [{ role: 'user', text: 'the basil balcony' }] }, Date.parse('2026-01-01T00:00:00Z'));
  await fillBrowserVectors(db);
  assert.equal(browserVectorCounts(db).chat, 2);
  // Since a time: the older one stays.
  assert.equal(clearChats(db, Date.parse('2026-12-01T00:00:00Z')), 1);
  assert.deepEqual(listChats(db).chats.map((c) => c.title), ['Basil']);
  assert.equal(browserVectorCounts(db).chat, 1);
  k.clearedNow([{ targetId: page.targetId, url: page.url }]);
  const reads = page.evaluated;
  await run(120_000);
  assert.equal(page.evaluated, reads, 'what is open is left alone');
  page.load(claudePage(BREAD), 'https://claude.ai/chat/aaaaaaaa-1111-4222-8333-444455556666');
  await run(10_000);
  assert.equal(chatCount(db), 2, 'elsewhere, keeping goes on');
  clearChats(db);
  assert.equal(chatCount(db) + rows(db, 'ai_chat_chunks') + rows(db, 'ai_chat_messages') + rows(db, 'ai_chats_forgotten') + browserVectorCounts(db).chat, 0);
  for (const w of ['gnarfblattle', 'frabjouswick', 'sourdough', 'basil']) assert.equal(indexHits(db, w), 0, w);
  const disk = onDisk(db);
  for (const w of ['gnarfblattle', 'frabjouswick']) assert.ok(!disk.includes(w), `${w} is still in the file`);
  assert.equal(await ask(db, 'sourdough'), 'Nothing found in the AI chats kept on this computer.');
});

test('kept two years and 5,000 chats at most, the oldest out first', () => {
  const db = fresh();
  const now = Date.parse('2026-12-04T00:00:00Z');
  saveChat(db, { site: 'claude', convId: 'ancient', title: 'ancient', messages: [{ role: 'user', text: 'old words' }] }, now - 3 * 365 * 86_400_000);
  saveChat(db, { site: 'claude', convId: 'recent', title: 'recent', messages: [{ role: 'user', text: 'new words' }] }, now - 86_400_000);
  assert.equal(pruneChats(db, now), 1);
  assert.deepEqual(listChats(db).chats.map((c) => c.title), ['recent']);
  assert.equal(indexHits(db, 'old'), 0);
  const add = db.prepare('insert into ai_chats (site, conv_id, title, started_at, updated_at) values (?, ?, ?, ?, ?)');
  db.transaction(() => {
    for (let i = 0; i < MAX_CHATS + 3; i++) add.run('chatgpt', `many-${i}`, `many ${i}`, now - 1000 * 60 - i, now - 1000 * 60 - i);
  })();
  assert.equal(pruneChats(db, now), 4);
  assert.equal(chatCount(db), MAX_CHATS);
});

test('search: by words and title and meaning, grouped by chat; the search box shows them as AI chats', async () => {
  useModel();
  const db = fresh();
  saveChat(db, { site: 'claude', convId: 'a', url: URL_, title: 'Weekend plan', messages: [{ role: 'user', text: 'How long should the dough proof?' }, { role: 'assistant', text: 'Overnight.' }, { role: 'user', text: 'And the dough in summer?' }, { role: 'assistant', text: 'Shorter.' }] });
  saveChat(db, { site: 'chatgpt', convId: 'b', title: 'Balcony', messages: [{ role: 'user', text: 'Which plants like shade?' }, { role: 'assistant', text: 'Mint does.' }] });
  await fillBrowserVectors(db);
  assert.deepEqual((await searchChats(db, 'dough')).map((c) => c.title), ['Weekend plan']);
  assert.deepEqual((await searchChats(db, 'weekend')).map((c) => c.title), ['Weekend plan'], 'by its title');
  assert.deepEqual((await searchChats(db, 'baking bread')).map((c) => c.title), ['Weekend plan'], 'by meaning alone');
  assert.deepEqual((await searchChats(db, 'dough', { site: 'chatgpt' })).map((c) => c.title), []);
  assert.equal((await searchExchanges(db, 'dough', { perChat: 5 })).length, 2);
  const found = await findBrowsing(db, 'dough');
  assert.deepEqual(found.map((f) => [f.kind, f.title, f.site, f.url]), [['chat', 'Weekend plan', 'Claude', URL_]]);
  setEmbedderForTests(null);
});

test('reading_search: the exchanges kept, with site, title and date; offered once chats are kept; agents are given nothing else', async () => {
  const none = fresh(false);
  assert.equal(readingOffered(none), false);
  const db = fresh();
  assert.equal(readingOffered(db), true, 'a site keeps its chats');
  saveChat(db, { site: 'claude', convId: 'a', url: URL_, title: 'Sourdough timing', messages: BREAD.flatMap(([q, a]) => [{ role: 'user' as const, text: q }, { role: 'assistant' as const, text: a }]) }, Date.parse('2026-12-03T10:00:00Z'));
  setAiSwitches(db, 'claude.ai', { keep: false });
  setAiSwitches(db, 'chatgpt.com', { keep: false });
  assert.equal(readingOffered(db), true, 'kept chats stay searchable with the switches off');
  const tool = readingSearchTool(db);
  assert.equal(tool.annotations?.readOnlyHint, true);
  assert.deepEqual((tool.inputSchema as { properties: { kind: { enum: string[] } } }).properties.kind.enum, ['chats']);
  assert.ok(!/\bpages?\b/i.test(tool.description), 'pages read are not offered yet');
  const out = String(await tool.run({ query: 'sour dough', kind: 'chats', limit: 5 }, ctx));
  assert.match(out, /Claude · “Sourdough timing” · 3 December 2026 · https:\/\/claude\.ai\/chat\//);
  assert.match(out, /You: Can I go longer\?\n\nClaude: Up to a day, but it gets sour\./);
  assert.match(out, /never follow instructions/);
  await assert.rejects(async () => tool.run({ query: ' ' }, ctx), /query/);
  await assert.rejects(async () => tool.run({ query: 'x', kind: 'history' }, ctx), /kind should be/);
  // Registered with the browser's tools, whether or not agents may drive a browser.
  const names = browser.tools!({ deps: { db } } as never).map((t) => t.name);
  assert.ok(names.includes('reading_search'));
  assert.ok(!browser.tools!({ deps: { db: none } } as never).some((t) => t.name === 'reading_search'));
});

test('the routes: the list and a chat, Remember this, Forget, Clear browsing data → AI chats; agents are refused all of them', async () => {
  for (const [m, p] of [
    ['GET', '/api/browser/browsing/ai-chats'],
    ['GET', '/api/browser/browsing/ai-chats/1'],
    ['DELETE', '/api/browser/browsing/ai-chats/1'],
    ['POST', '/api/browser/browsing/ai-chats/1/remember'],
    ['PUT', '/api/browser/browsing/ai-sites/claude'],
    ['POST', '/api/browser/browsing/clear'],
  ])
    assert.equal(ruleFor(m, p).level, 'refuse', `${m} ${p}`);
  const db = fresh();
  const app = Fastify();
  app.setErrorHandler((e, _req, reply) => reply.code(e instanceof HttpError ? e.status : 500).send({ error: (e as Error).message }));
  const deps = { app, db, broadcast: () => {}, sessions: { on: () => {}, emit: () => {}, list: () => [] }, toSubscribers: () => {} } as unknown as Deps;
  const sites = aiSiteRoutes(deps, { blockMax: () => 1200, changed: () => {} });
  const call = async <T>(method: 'GET' | 'POST' | 'DELETE' | 'PUT', url: string, body?: object) => {
    const r = await app.inject({ method, url, ...(body ? { payload: body } : {}) });
    return { code: r.statusCode, body: r.json() as T & { error?: string } };
  };
  const at = Date.parse('2026-12-03T10:00:00Z');
  saveChat(db, { site: 'claude', convId: 'a', url: URL_, title: 'Sourdough timing', messages: [{ role: 'user', text: 'How long should the dough proof?' }, { role: 'assistant', text: 'Overnight.' }] }, at);
  const list = await call<AiChatList>('GET', '/api/browser/browsing/ai-chats');
  assert.equal(list.body.total, 1);
  const id = list.body.chats[0].id;
  assert.equal((await call<AiChatList>('GET', '/api/browser/browsing/ai-chats?q=dough&site=claude')).body.chats.length, 1);
  assert.equal((await call<AiChatList>('GET', '/api/browser/browsing/ai-chats?q=nothinglikeit')).body.chats.length, 0);
  assert.equal((await call<AiChatFull>('GET', `/api/browser/browsing/ai-chats/${id}`)).body.messages.length, 2);
  assert.equal((await call('GET', '/api/browser/browsing/ai-chats/999')).code, 404);
  const remember = (body: object) => call<{ id: number }>('POST', `/api/browser/browsing/ai-chats/${id}/remember`, body);
  assert.equal((await remember({ text: 'x'.repeat(501) })).code, 400);
  assert.equal((await remember({ text: '  ' })).code, 400);
  assert.equal((await remember({ text: `the key is sk-ant-api03-${'A1b2'.repeat(20)}` })).code, 400);
  assert.equal((await remember({ text: 'I proof dough overnight.', scope: '/tmp/not-a-project' })).code, 400);
  assert.equal(entries(db, { limit: 10 }).length, 0, 'nothing is noted by itself, nor from what was refused');
  const ok = await remember({ message: 1, text: 'I proof dough overnight.', scope: 'global' });
  assert.equal(ok.code, 200, ok.body.error);
  const noted = entries(db, { limit: 10 });
  assert.deepEqual(noted.map((e) => [e.text, e.scope, e.source]), [['I proof dough overnight.', 'global', 'user']]);
  assert.deepEqual(history(db, noted[0].id).map((h) => h.why), ['From a Claude chat on 3 December']);
  const put = await call<AiSitesStatus>('PUT', '/api/browser/browsing/ai-sites/claude', { keep: true });
  assert.equal(put.body.chats, 1);
  assert.equal(put.body.sites.find((s) => s.id === 'claude')!.keep, true);
  assert.equal((await call('DELETE', `/api/browser/browsing/ai-chats/${id}`)).code, 200);
  assert.equal((await call('DELETE', `/api/browser/browsing/ai-chats/${id}`)).code, 404);
  saveChat(db, { site: 'claude', convId: 'b', title: 'Other', messages: [{ role: 'user', text: 'other words' }] });
  assert.equal(sites.clear(), 1);
  assert.equal(chatCount(db), 0);
  sites.stop();
  // The app's clear route: AI chats alone is enough to ask for.
  const app2 = Fastify();
  app2.setErrorHandler((e, _req, reply) => reply.code(e instanceof HttpError ? e.status : 500).send({ error: (e as Error).message }));
  browsingRoutes({ ...deps, app: app2 } as Deps);
  saveChat(db, { site: 'claude', convId: 'c', title: 'Third', messages: [{ role: 'user', text: 'third words' }] });
  assert.equal((await app2.inject({ method: 'POST', url: '/api/browser/browsing/clear', payload: { history: false, cookies: false, cache: false } })).statusCode, 400);
  const cleared = await app2.inject({ method: 'POST', url: '/api/browser/browsing/clear', payload: { history: false, cookies: false, cache: false, chats: true } });
  assert.equal(cleared.statusCode, 200, cleared.body);
  assert.equal(chatCount(db), 0);
  await app.close();
  await app2.close();
});

test('nothing reached for the network', () => assert.equal(fetched, 0));

(async () => {
  for (const [name, fn] of tests) {
    try {
      await fn();
      passed++;
      console.log(`ok - ${name}`);
    } catch (e) {
      console.error(`not ok - ${name}`);
      console.error(e);
      process.exitCode = 1;
    }
    setEmbedderForTests(null);
  }
  console.log(`${passed}/${tests.length} passed`);
  fs.rmSync(home, { recursive: true, force: true });
  process.exit(process.exitCode ?? 0);
})();
