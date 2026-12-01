// Script test for one agent process per session: two starts at once start it once (SessionManager.start), a second
// process attached to the same session stops the first (attach), each run reads MCP files of its own
// (server/agents/claude.ts mcpRunFiles), the files of runs that are gone are swept (sweepMcpRunFiles), and which messages
// an Antigravity CLI session gets (deliverOrQueue: a person's and its lead's, and its Hydor subagents' replies, not the app's own).
// Two starts 105 ms apart on 23 November 2026 left a session with two agent processes; after a restart the app followed
// one and the other's tools answered "No session runs with that address".
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/sessions-starts-test.ts
//   DATA_DIR=/tmp/hydor-test-starts node dist/dev/sessions-starts-test.js
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { AcpLive } from './agents/acp.ts';
import { claudeSpec, mcpRunFiles, removeMcpRunFiles } from './agents/claude.ts';
import { config } from './config.ts';
import { SessionManager } from './sessions.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
fs.mkdirSync(config.dataDir, { recursive: true });

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);
const proto = SessionManager.prototype as any;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const KEY = 'claude:00000000-0000-0000-0000-0000000000aa';

/** A stand-in for the manager: what start() and attach() read. */
function manager(startNow?: () => Promise<void>) {
  const m: any = {
    lives: new Map(),
    agentStarts: new Map(),
    timelines: new Map(),
    timeline: async () => {},
    queueSummary() {},
    queueAncestors() {},
    watchJoins() {},
    queues: new Map(),
  };
  m.startNow = startNow ?? (async () => {});
  return m;
}

/** A stand-in for a running agent process of `key`. */
function live(key: string, runId: string) {
  const adapter: any = new EventEmitter();
  adapter.state = { status: 'idle' };
  adapter.stops = 0;
  adapter.stop = () => adapter.stops++;
  return { key, agent: 'claude', cwd: '/', adapter, runner: { meta: { runId } } };
}

test('two starts at once start the agent once, and both wait for it', async () => {
  let n = 0;
  const m = manager();
  m.startNow = async () => {
    n++;
    await sleep(80);
    m.lives.set(KEY, live(KEY, 'r1'));
  };
  const [a, b] = [proto.start.call(m, KEY), proto.start.call(m, KEY)];
  await Promise.all([a, b]);
  assert.equal(n, 1);
  assert.equal(m.agentStarts.size, 0, 'the start is forgotten once it is over');
  await proto.start.call(m, KEY);
  assert.equal(n, 1, 'a running session is not started again');
});

test('a start that fails lets the next one try again', async () => {
  let n = 0;
  const m = manager();
  m.startNow = async () => {
    n++;
    await sleep(20);
    if (n === 1) throw new Error('did not start');
    m.lives.set(KEY, live(KEY, 'r2'));
  };
  await assert.rejects(Promise.all([proto.start.call(m, KEY), proto.start.call(m, KEY)]), /did not start/);
  assert.equal(n, 1, 'both callers shared the one failed start');
  await proto.start.call(m, KEY);
  assert.equal(n, 2);
  assert.ok(m.lives.has(KEY));
});

test('starts of two sessions do not wait for each other', async () => {
  const seen: string[] = [];
  const m = manager();
  m.startNow = async (key: string) => {
    seen.push(key);
    await sleep(30);
  };
  await Promise.all([proto.start.call(m, 'claude:one'), proto.start.call(m, 'claude:two')]);
  assert.deepEqual(seen.sort(), ['claude:one', 'claude:two']);
});

test('a second agent process attached to a session stops the first, and the session follows the second', () => {
  const m = manager();
  const first = live(KEY, 'run-a');
  const second = live(KEY, 'run-b');
  const warn = console.warn;
  console.warn = () => {};
  try {
    proto.attach.call(m, first);
    assert.equal(first.adapter.stops, 0);
    proto.attach.call(m, second);
    assert.equal(first.adapter.stops, 1, 'the older process stops');
    assert.equal(second.adapter.stops, 0);
    assert.equal(m.lives.get(KEY), second);
    proto.attach.call(m, second);
    assert.equal(second.adapter.stops, 0, 'the same process attached again is not stopped');
  } finally {
    console.warn = warn;
  }
});

test('Antigravity CLI gets a person’s messages and its lead’s; the app’s own show as a note, never sent', async () => {
  const sent: string[] = [];
  const held: string[] = [];
  const m = { ...manager(), acpAccountAgentOf: () => 'antigravity' as string | null, holdForPerson: (_k: string, t: string) => held.push(t), send: async (_k: string, t: string) => sent.push(t) };
  await proto.deliverOrQueue.call(m, 'acp:a', 'a result of a subagent');
  await proto.deliverOrQueue.call(m, 'acp:a', 'the answer on a card', { person: true });
  await proto.deliverOrQueue.call(m, 'acp:a', 'more to do, from its lead', { lead: true });
  assert.deepEqual(held, ['a result of a subagent']);
  assert.deepEqual(sent, ['the answer on a card', 'more to do, from its lead']);
  // Another agent gets them all.
  m.acpAccountAgentOf = () => 'grok';
  await proto.deliverOrQueue.call(m, 'acp:g', 'a result of a subagent');
  assert.equal(sent.at(-1), 'a result of a subagent');
});

test('Antigravity CLI gets its Hydor subagents’ replies (news): now when it is free, in its queue at work, held for the person at its plan’s limit or signed out', async () => {
  const sent: string[] = [];
  const held: string[] = [];
  const queued: { key: string; text: string; args: unknown[] }[] = [];
  const m: any = {
    ...manager(),
    acpAccountAgentOf: () => 'antigravity' as string | null,
    holdForPerson: (_k: string, t: string) => held.push(t),
    send: async (_k: string, t: string) => sent.push(t),
    enqueue: (key: string, text: string, ...args: unknown[]) => queued.push({ key, text, args }),
  };
  const adapter = (status: string, flags: Record<string, boolean> = {}) => ({ state: { status }, limitStopped: false, signedOut: false, ...flags });
  // Free (or not running at all): sent.
  await proto.deliverOrQueue.call(m, 'acp:a', 'reply 1', { news: true });
  m.lives.set('acp:b', { adapter: adapter('idle') });
  await proto.deliverOrQueue.call(m, 'acp:b', 'reply 2', { news: true });
  assert.deepEqual(sent, ['reply 1', 'reply 2']);
  assert.deepEqual(held, [], 'not held for the person');
  assert.equal(queued.length, 0);
  // At work: queued for after its turn, in the ordinary queue (not held).
  for (const status of ['working', 'waiting', 'starting']) {
    m.lives.set('acp:w', { adapter: adapter(status) });
    await proto.deliverOrQueue.call(m, 'acp:w', `reply at ${status}`, { news: true });
  }
  assert.deepEqual(queued.map((q) => [q.key, q.text, q.args.length]), [['acp:w', 'reply at working', 0], ['acp:w', 'reply at waiting', 0], ['acp:w', 'reply at starting', 0]], 'no images, no files, no hold');
  assert.deepEqual(sent, ['reply 1', 'reply 2']);
  assert.deepEqual(held, []);
  // The plan’s limit stopped its last turn, or it is signed out: the reply would only fail as that message did, so it waits in the held queue.
  queued.length = 0;
  for (const [name, flags] of [['limit', { limitStopped: true }], ['signedOut', { signedOut: true }]] as const)
    for (const status of ['idle', 'working']) {
      m.lives.set('acp:x', { adapter: adapter(status, flags) });
      await proto.deliverOrQueue.call(m, 'acp:x', `reply ${name} ${status}`, { news: true });
    }
  assert.deepEqual(
    queued.map((q) => [q.text, q.args]),
    ['limit idle', 'limit working', 'signedOut idle', 'signedOut working'].map((t) => [`reply ${t}`, [[], [], true]]),
    'queued as held (the last argument), with no images or files',
  );
  assert.deepEqual(sent, ['reply 1', 'reply 2'], 'none of them sent');
  assert.deepEqual(held, [], 'and not turned into a note: they are the person’s to send');
  // What a lead sends, or a person, is not news: the limit does not hold it back here (it is the caller's to decide).
  m.lives.set('acp:x', { adapter: adapter('idle', { limitStopped: true }) });
  await proto.deliverOrQueue.call(m, 'acp:x', 'from the lead', { lead: true });
  await proto.deliverOrQueue.call(m, 'acp:x', 'from the person', { person: true });
  assert.deepEqual(sent.slice(-2), ['from the lead', 'from the person']);
  // Without news it is still the app’s own: a note, never sent.
  await proto.deliverOrQueue.call(m, 'acp:b', 'a schedule’s prompt');
  await proto.deliverOrQueue.call(m, 'acp:b', 'an app’s answer', { news: false });
  assert.deepEqual(held, ['a schedule’s prompt', 'an app’s answer']);
  // Other programs are not held, news or not.
  m.acpAccountAgentOf = () => 'grok';
  await proto.deliverOrQueue.call(m, 'acp:g', 'plain');
  await proto.deliverOrQueue.call(m, 'acp:g', 'news', { news: true });
  assert.deepEqual(sent.slice(-2), ['plain', 'news']);
  m.lives.set('acp:g2', { adapter: adapter('idle', { limitStopped: true }) });
  queued.length = 0;
  await proto.deliverOrQueue.call(m, 'acp:g2', 'a limit on Grok Build is another path', { news: true });
  assert.equal(queued.length, 0, 'the hold at a limit is Antigravity CLI’s alone');
});

test('what is held for the person says what Antigravity CLI does get, and how to pass the rest on', async () => {
  const notes: string[] = [];
  const adapter = Object.create(AcpLive.prototype);
  adapter.note = (t: string) => notes.push(t);
  adapter.state = { status: 'idle' };
  const m: any = { ...manager(), acpAccountAgentOf: () => 'antigravity', holdForPerson: proto.holdForPerson, send: async () => assert.fail('never sent') };
  m.lives.set('acp:n', { adapter });
  await proto.deliverOrQueue.call(m, 'acp:n', 'Run the tests again.');
  assert.equal(
    notes[0],
    'Not sent: Hydor starts no turns of its own on your Google AI plan, so Antigravity CLI gets only the messages you send and its subagents’ replies. To pass it on, send it yourself:\n\nRun the tests again.',
  );
  assert.match(notes[0], /and its subagents’ replies\. To pass it on, send it yourself:\n\n/);
  assert.equal(notes.length, 1);
});

test('the MCP servers reached through the app wait for a run while it starts, and no longer', async () => {
  // Codex 0.172 asks the app's MCP server for its tools right after answering thread/start, a moment before its session
  // is attached under the key that answer gives (seen 28 November 2026: a 404 then, and the session had none of them).
  const m = manager();
  m.booting = new Map();
  m.liveByRun = proto.liveByRun;
  const CODEX = 'codex:01a22488-f884-7310-ab4f-fecfd23d7616';
  const done = proto.markBooting.call(m, 'r9');
  const asked = proto.liveByRunSoon.call(m, 'r9', 5000);
  await sleep(40);
  m.lives.set(CODEX, { ...live(CODEX, 'r9'), agent: 'codex' });
  done();
  assert.equal((await asked)?.key, CODEX);
  assert.equal(m.booting.size, 0, 'forgotten once attached');
  assert.equal((await proto.liveByRunSoon.call(m, 'r9', 5000))?.key, CODEX, 'an attached run answers at once');
  // A run nobody started, and a start that failed, answer at once.
  let t = Date.now();
  assert.equal(await proto.liveByRunSoon.call(m, 'nope', 5000), null);
  const failed = proto.markBooting.call(m, 'r10');
  const gone = proto.liveByRunSoon.call(m, 'r10', 5000);
  failed();
  assert.equal(await gone, null);
  assert.ok(Date.now() - t < 1000, 'no waiting for those');
  // A start that hangs is waited for only so long.
  proto.markBooting.call(m, 'r11');
  t = Date.now();
  assert.equal(await proto.liveByRunSoon.call(m, 'r11', 60), null);
  assert.ok(Date.now() - t >= 50);
});

test('each run of a session reads MCP servers of its own, with its own address', () => {
  const o = (runId: string) => ({ cwd: '/', sessionId: '00000000-0000-0000-0000-0000000000aa', pageServer: `http://127.0.0.1:8790/mcp/run/${runId}.sig`, runId });
  const files = ['run-one', 'run-two'].map((runId) => {
    const spec = claudeSpec(o(runId), {});
    const file = spec.args[spec.args.indexOf('--mcp-config') + 1];
    assert.equal(file, mcpRunFiles(runId).config);
    return file;
  });
  assert.notEqual(files[0], files[1]);
  assert.match(fs.readFileSync(files[0], 'utf8'), /run-one\.sig/);
  assert.match(fs.readFileSync(files[1], 'utf8'), /run-two\.sig/, 'the second run did not overwrite the first one’s file');
  assert.equal((fs.statSync(files[0]).mode & 0o777).toString(8), '600');
  removeMcpRunFiles('run-one');
  assert.ok(!fs.existsSync(files[0]));
  assert.ok(fs.existsSync(files[1]));
  removeMcpRunFiles('run-two');
});

test('the sweep keeps the files of running agents and of runs just starting, and removes the rest', () => {
  const dir = path.dirname(mcpRunFiles('x').config);
  fs.mkdirSync(dir, { recursive: true });
  const old = Date.now() / 1000 - 3600;
  const make = (name: string, fresh = false) => {
    const p = path.join(dir, name);
    fs.writeFileSync(p, '{}');
    if (!fresh) fs.utimesSync(p, old, old);
    return p;
  };
  const kept = [make('run-live.json'), make('11111111-2222-3333-4444-555555555555.json'), make('run-new.json', true)];
  const gone = [make('run-gone.json'), make('run-gone-instructions.md')];
  const m = manager();
  m.lives.set('claude:11111111-2222-3333-4444-555555555555', live('claude:11111111-2222-3333-4444-555555555555', 'run-live'));
  proto.sweepMcpRunFiles.call(m);
  for (const p of kept) assert.ok(fs.existsSync(p), `kept: ${path.basename(p)}`);
  for (const p of gone) assert.ok(!fs.existsSync(p), `removed: ${path.basename(p)}`);
  for (const p of kept) fs.rmSync(p, { force: true });
});

for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n     ${(e as Error).stack ?? e}`);
  }
}
console.log(`${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
