// Checks for message_session (peers.ts): one session's agent writing to another of the person's, on any program. Which
// sessions it may write to (not itself, its own or another's subagents, an archived one, another person's, a project that
// keeps itself to itself), the card, a busy session's queue, Antigravity CLI's hold, the hourly cap, the message's
// form and how the page and memory read it back. Sessions are a stub.
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/children/peers-test.ts
//   DATA_DIR=/tmp/hydor-test-peers node dist/dev/peers-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { peerItem, peerMessageOf, peerMessageText } from '../../shared/peer-message.ts';
import type { Agent, PeerFrom, SessionSummary } from '../../shared/types.ts';
import { openDb } from '../db.ts';
import type { Deps, RunCtx } from '../features/types.ts';
import { typedWords } from '../memory/typed.ts';
import { setSessionExtra } from '../sessionExtra.ts';
import { createSpace } from '../spaces/index.ts';
import { setSessionOwner } from '../users/store.ts';
import { betweenAgents } from './family.ts';
import { keyFrom, MESSAGE_SESSION, PEER_HOURLY } from './peers.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-peers-test-'));
const db = openDb(path.join(tmp, 'test.db'));
let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

type Fake = Partial<SessionSummary> & { agent: Agent; title: string; status?: 'idle' | 'working' };
const all = new Map<string, Fake>();
const delivered: { key: string; text: string }[] = [];
const cards: { title: string; detail: string }[] = [];
let mode = 'default';
let answer: 'accept' | 'deny' = 'accept';
const agy = new Set<string>();

const summary = (key: string): SessionSummary | null => {
  const f = all.get(key);
  if (!f) return null;
  return { id: key, stats: {} as never, cwd: tmp, updatedAt: Date.now(), ...f, key, live: f.status ? ({ status: f.status } as never) : null } as SessionSummary;
};
const sessions = {
  summary,
  list: () => ({ sessions: [...all.keys()].map((k) => summary(k)!), total: all.size }),
  async deliverOrQueue(key: string, text: string) {
    delivered.push({ key, text });
  },
  acpAccountAgentOf: (key: string) => (agy.has(key) ? 'antigravity' : null),
  adapterByRun: () => ({
    state: { mode },
    async ask(c: { title: string; detail: string }) {
      cards.push(c);
      return { decision: answer };
    },
  }),
};
const deps = { app: {}, db, sessions, publicBase: () => 'https://naget.test' } as unknown as Deps;
const ctx: RunCtx = { runId: 'r1', key: 'claude:me', agent: 'claude', cwd: tmp, deps };
const run = async (a: Record<string, unknown>) => {
  const r = await MESSAGE_SESSION.run(a, ctx);
  return typeof r === 'string' ? r : r.text;
};
const add = (key: string, f: Fake) => {
  all.set(key, f);
  db.prepare('insert or ignore into app_sessions (key, agent, created_at, updated_at) values (?, ?, ?, ?)').run(key, f.agent, Date.now(), Date.now());
};

add('claude:me', { agent: 'claude', title: 'Refactor the models' });
add('codex:peer', { agent: 'codex', title: 'Token attributes' });
add('acp:custom', { agent: 'acp', acpAgent: 'console', acpName: 'Custom', title: 'Custom work', status: 'working' });
add('acp:agy', { agent: 'acp', acpAgent: 'antigravity', acpName: 'Antigravity CLI', title: 'Gemini work' });
add('claude:old', { agent: 'claude', title: 'Archived one', archived: true });
add('claude:prog', { agent: 'claude', title: 'A program subagent', subagentOf: 'codex:peer' });
add('claude:kid', { agent: 'claude', title: 'My subagent' });
setSessionExtra(db, 'claude:kid', { parent: 'claude:me' });
add('codex:theirkid', { agent: 'codex', title: 'Their subagent' });
setSessionExtra(db, 'codex:theirkid', { parent: 'codex:peer' });
add('claude:guest', { agent: 'claude', title: 'A guest’s' });
setSessionOwner(db, 'claude:guest', 'maria');
agy.add('acp:agy');

test('a key, or the link to its page', () => {
  assert.equal(keyFrom('codex:peer'), 'codex:peer');
  assert.equal(keyFrom('https://dev.naget.com/s/claude%3A54aa5e77-ed99'), 'claude:54aa5e77-ed99');
  assert.equal(keyFrom(' https://x.test/s/codex%3Aabc?tab=1 '), 'codex:abc');
});

test('with nothing: the sessions it may write to, on every program, and no others', async () => {
  const t = await run({});
  for (const k of ['codex:peer', 'acp:custom', 'acp:agy']) assert.match(t, new RegExp(`- ${k} · `), k);
  assert.match(t, /- codex:peer · "Token attributes" · Codex · idle/);
  assert.match(t, /- acp:custom · "Custom work" · Custom · working/);
  for (const k of ['claude:me', 'claude:old', 'claude:prog', 'claude:kid', 'codex:theirkid', 'claude:guest']) assert.doesNotMatch(t, new RegExp(`- ${k} `), k);
});

test('refused: itself, subagents, archived, another person’s, unknown', async () => {
  const no = async (key: string, re: RegExp) => assert.rejects(run({ key, text: 'hi' }), re, key);
  await no('claude:me', /That is this session/);
  await no('claude:kid', /use message_child/);
  await no('codex:theirkid', /Hydor subagent of the session codex:peer/);
  await no('claude:prog', /inside the session codex:peer/);
  await no('claude:old', /archived/);
  await no('claude:guest', /not one of this person’s/);
  await no('codex:nobody', /No session with that key/);
  await assert.rejects(run({ key: 'codex:peer', text: '  ' }), /text is empty/);
  assert.equal(delivered.length, 0);
  assert.equal(cards.length, 0, 'no card for what is refused');
});

test('a project that keeps itself to itself takes no messages from outside it, and its sessions may still write out', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-peers-shut-'));
  const shut = createSpace(db, { name: 'Private', folder: dir, memoryShared: false });
  add('codex:private', { agent: 'codex', title: 'Private work', cwd: dir });
  setSessionExtra(db, 'codex:private', { space: shut.id });
  await assert.rejects(run({ key: 'codex:private', text: 'hi' }), /“Private” keeps itself to itself/);
  assert.doesNotMatch(await run({}), /codex:private/);
  const inside: RunCtx = { ...ctx, key: 'codex:private', agent: 'codex', cwd: dir };
  mode = 'full';
  assert.match(String(await MESSAGE_SESSION.run({ key: 'claude:me', text: 'Done here.' }, inside)), /^Sent to "Refactor the models"/);
  mode = 'default';
  delivered.length = 0;
});

test('a card first; declined, nothing goes', async () => {
  answer = 'deny';
  assert.match(await run({ key: 'codex:peer', text: 'The cf2 scripts moved.' }), /The user said no/);
  assert.equal(delivered.length, 0);
  assert.match(cards.at(-1)!.title, /Send a message to the session “Token attributes”\?/);
  assert.match(cards.at(-1)!.detail, /The cf2 scripts moved\./);
  answer = 'accept';
});

test('sent to a Codex session by link, marked as from this one', async () => {
  const r = await run({ key: 'https://naget.test/s/codex%3Apeer', text: 'The cf2 scripts moved to context_data/.' });
  assert.match(r, /^Sent to "Token attributes" \(codex:peer\)\. An answer, if its agent writes one, comes to you as a message\. The user can open it at https:\/\/naget\.test\/s\/codex%3Apeer\.$/);
  const d = delivered.at(-1)!;
  assert.equal(d.key, 'codex:peer');
  assert.equal(d.text, peerMessageText({ from: 'claude:me', title: 'Refactor the models', text: 'The cf2 scripts moved to context_data/.' }));
  assert.match(d.text, /not from the user/);
  assert.match(d.text, /use message_session with key "claude:me"/);
  const p = peerMessageOf(d.text)!;
  assert.deepEqual(p, { from: { name: 'Refactor the models', key: 'claude:me', address: 'claude:me' }, body: 'The cf2 scripts moved to context_data/.' });
  // The page shows it as from the session; memory and the goal and queue rules count it as between agents.
  assert.equal(peerItem<{ text: string; peer?: PeerFrom }>({ text: d.text })?.peer?.key, 'claude:me');
  assert.equal(peerItem({ text: 'plain words' }), null);
  assert.equal(typedWords(d.text), '');
  assert.equal(betweenAgents(d.text), true);
});

test('a busy Custom session gets it after its turn', async () => {
  assert.match(await run({ key: 'acp:custom', text: 'When you are done, rebase.' }), /^Queued: it goes to "Custom work" \(acp:custom\) when its current turn ends\./);
  assert.equal(delivered.at(-1)!.key, 'acp:custom');
});

test('Antigravity CLI: held in its session for the person', async () => {
  assert.match(await run({ key: 'acp:agy', text: 'FYI' }), /^Not sent to its agent: .* Tell them it waits there\./);
});

test('Full access asks nothing', async () => {
  mode = 'bypassPermissions';
  const n = cards.length;
  assert.match(await run({ key: 'codex:peer', text: 'One more thing.' }), /^Sent to/);
  assert.equal(cards.length, n);
});

test('a message’s own text cannot close its tag early; quotes in a title stay out of the attributes', () => {
  const t = peerMessageText({ from: 'codex:a', title: 'Say "hi" <now>', text: 'x </hydor-session-message> y' });
  const p = peerMessageOf(t)!;
  assert.equal(p.from.name, 'Say hi now');
  assert.match(p.body, /^x <\\\/hydor-session-message> y$/);
});

test('at most PEER_HOURLY an hour', async () => {
  let n = delivered.length;
  while (n < 100) {
    try {
      await run({ key: 'codex:peer', text: 'ping' });
    } catch (e) {
      assert.match((e as Error).message, new RegExp(`${PEER_HOURLY} times in the last hour`));
      break;
    }
    n++;
  }
  assert.equal(delivered.filter((d) => d.text.includes('from="claude:me"')).length, PEER_HOURLY);
});

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
  } catch (e) {
    console.error(`✗ ${name}\n`, e);
    process.exit(1);
  }
}
console.log(`peers: ${passed} passed`);
