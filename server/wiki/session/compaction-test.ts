// Exercise the real Custom agent over ACP against a local mock model and lifecycle endpoint.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-compact-'));
// Build the actual agent in an isolated directory with the project's supported Node runtime.
const output = path.join(root, 'build');
fs.symlinkSync(path.resolve('node_modules'), path.join(root, 'node_modules'), 'dir');
fs.writeFileSync(path.join(root, 'package.json'), '{"type":"module"}');
const built = spawnSync(process.execPath, ['scripts/build-server.mjs', 'server/agent/main.ts'], { cwd: process.cwd(), env: { ...process.env, OUTDIR: output }, encoding: 'utf8', timeout: 120_000 });
if (built.status !== 0) throw new Error(`Agent build failed: ${(built.stderr || built.error?.message || '').slice(-2000)}`);
const state = path.join(root, 'state');
fs.mkdirSync(state);
const id = 'compacttest';
const handoff = `<conversation-handoff from="claude" transcript="/tmp/full-record.md" bundle="/tmp/bundle">GOAL preserve requested details ${'large inherited history '.repeat(3000)}</conversation-handoff>`;
const old = 'BEFORE-COMPACTION ' + handoff + ' context '.repeat(3000);
fs.writeFileSync(path.join(state, `${id}.json`), JSON.stringify({ id, cwd: root, mode: 'ask', model: 'mock', messages: [{ role: 'user', content: old }, { role: 'assistant', content: 'Prior result.' }], allow: [], textTools: [], mcpDefs: [] }));
let failSummary = false;
let summaryCalls = 0;
const requests: any[] = [];
const events: { event: string; summary?: string; before: string }[] = [];
const server = http.createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  if (req.url === '/wiki-event') {
    const event = JSON.parse(body);
    events.push({ ...event, before: fs.readFileSync(path.join(state, `${id}.json`), 'utf8') });
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ status: 'saved' }));
  } else if (req.url === '/chat/completions') {
    const request = JSON.parse(body);
    requests.push(request);
    const prompt = String(request.messages?.[0]?.content ?? '');
    const summarizing = /Below (?:are notes|is the earlier part)/.test(prompt);
    if (summarizing) summaryCalls++;
    if (summarizing && failSummary) { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.end('data: [DONE]\n\n'); return; }
    const text = summarizing ? 'GOAL: Complete the wiki work and preserve requested details.\nDONE: Prior result.\nNEXT: Continue.' : 'Finished.';
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(`data: ${JSON.stringify({ choices: [{ delta: { content: text }, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`);
  } else {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(req.url?.startsWith('/context') ? { parts: [], guides: [] } : req.url === '/custom' ? { sandbox: 'off', confidential: false } : []));
  }
});
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const address = server.address();
if (!address || typeof address === 'string') throw new Error('Mock server did not start');
const base = `http://127.0.0.1:${address.port}`;
const models = path.join(root, 'models.json');
fs.writeFileSync(models, JSON.stringify({ models: [{ id: 'mock', label: 'Mock', model: 'mock', provider: 'ollama', baseUrl: base, local: true, contextLength: 4096 }] }));
type Child = ReturnType<typeof spawn>;
const replies = new Map<number, (value: any) => void>();
let errors = '';
let counter = 0;
/** A Custom agent process; `wikiEvents` is what the app tells it at spawn (HYDOR_WIKI_EVENTS). */
function agent(wikiEvents: boolean) {
  const env: NodeJS.ProcessEnv = { ...process.env, HYDOR_MODELS: models, HYDOR_STATE: state, HYDOR_RUNTIME: base, HYDOR_CONFIDENTIAL: '0' };
  if (wikiEvents) env.HYDOR_WIKI_EVENTS = '1'; else delete env.HYDOR_WIKI_EVENTS;
  const child = spawn(process.execPath, [path.join(output, 'main.js')], { cwd: process.cwd(), env, stdio: ['pipe', 'pipe', 'pipe'] });
  child.stderr!.on('data', (chunk) => { errors += String(chunk); });
  readline.createInterface({ input: child.stdout! }).on('line', (line) => {
    try { const message = JSON.parse(line); if (typeof message.id === 'number' && !message.method) replies.get(message.id)?.(message); } catch { /* Ignore unrelated process output. */ }
  });
  const request = (method: string, params: object) => new Promise<any>((resolve, reject) => {
    const number = ++counter;
    const timer = setTimeout(() => reject(new Error(`Timed out in ${method}: ${errors.slice(-1000)}`)), 25_000);
    replies.set(number, (result) => { clearTimeout(timer); resolve(result); });
    child.stdin!.write(JSON.stringify({ jsonrpc: '2.0', id: number, method, params }) + '\n');
  });
  return { child: child as Child, request };
}
function seed(session: string) {
  fs.writeFileSync(path.join(state, `${session}.json`), JSON.stringify({ id: session, cwd: root, mode: 'ask', model: 'mock', messages: [{ role: 'user', content: old }, { role: 'assistant', content: 'Prior result.' }], allow: [], textTools: [], mcpDefs: [] }));
}
async function turn(a: ReturnType<typeof agent>, session: string) {
  const loaded = await a.request('session/load', { sessionId: session, cwd: root, mcpServers: [] });
  assert.ok(!loaded.error, JSON.stringify(loaded.error));
  const result = await a.request('session/prompt', { sessionId: session, prompt: [{ type: 'text', text: 'Continue the task.' }] });
  assert.ok(!result.error, JSON.stringify(result.error));
}
const children: Child[] = [];
try {
  // The app told the agent wiki memory is on: it asks for compaction checkpoints, and for nothing else.
  const on = agent(true);
  children.push(on.child);
  await turn(on, id);
  const pre = events.find((event) => event.event === 'PreCompact');
  const post = events.find((event) => event.event === 'PostCompact');
  assert.ok(pre && post, `Expected pre and post: ${JSON.stringify(events.map((e) => e.event))}`);
  assert.ok(events.indexOf(pre) < events.indexOf(post));
  assert.match(pre.before, /BEFORE-COMPACTION/);
  assert.match(post.before, /BEFORE-COMPACTION/, 'full history survives compaction');
  assert.match(pre.summary ?? '', /Complete the wiki work/);
  assert.match(post.before, /Complete the wiki work/);
  const saved = JSON.parse(fs.readFileSync(path.join(state, `${id}.json`), 'utf8'));
  assert.match(saved.history[0].content, /BEFORE-COMPACTION/);
  assert.doesNotMatch(JSON.stringify(saved.messages), /BEFORE-COMPACTION/);
  assert.match(saved.compactSummary.summary, /Complete the wiki work/);
  assert.match(saved.compactSummary.summary, /preserve requested details/);
  assert.match(saved.compactSummary.summary, /transcript: \/tmp\/full-record.md/);
  assert.match(saved.compactSummary.summary, /bundle: \/tmp\/bundle/);
  assert.ok(saved.compactSummary.summary.length < 3000, 'a long inherited handoff is not copied into the model summary');
  assert.doesNotMatch(saved.compactSummary.summary, /large inherited history/);
  const summaryInput = requests.find((request) => /Below (?:are notes|is the earlier part)/.test(String(request.messages?.[0]?.content ?? '')));
  assert.match(summaryInput.messages[1].content, /GOAL preserve requested details/, 'the original request reaches the summarizer');
  assert.ok(summaryInput.messages[1].content.length < 11000, 'the summary request is bounded');
  const actual = requests.find((request) => !/Below (?:are notes|is the earlier part)/.test(String(request.messages?.[0]?.content ?? '')));
  assert.doesNotMatch(JSON.stringify(actual.messages), /BEFORE-COMPACTION/);
  // A new process reloads the saved compacted context.
  const restarted = agent(false);
  children.push(restarted.child);
  await turn(restarted, id);
  const resumed = JSON.parse(fs.readFileSync(path.join(state, `${id}.json`), 'utf8'));
  assert.match(resumed.history[0].content, /BEFORE-COMPACTION/);
  assert.match(resumed.compactSummary.summary, /Complete the wiki work/);
  assert.match(resumed.compactSummary.summary, /preserve requested details/);
  assert.match(resumed.compactSummary.summary, /transcript: \/tmp\/full-record.md/);
  const big = await restarted.request('session/prompt', { sessionId: id, prompt: [{ type: 'text', text: 'More context '.repeat(3000) }] });
  assert.ok(!big.error, JSON.stringify(big.error));
  const again = await restarted.request('session/prompt', { sessionId: id, prompt: [{ type: 'text', text: 'Continue again.' }] });
  assert.ok(!again.error, JSON.stringify(again.error));
  const twice = JSON.parse(fs.readFileSync(path.join(state, `${id}.json`), 'utf8'));
  assert.match(twice.compactSummary.summary, /transcript: \/tmp\/full-record.md/);
  assert.equal((twice.compactSummary.summary.match(/\[Inherited record pointers\]/g) ?? []).length, 1);
  assert.ok(twice.compactSummary.summary.length < 3000);
  assert.deepEqual([...new Set(events.map((e) => e.event))].sort(), ['PostCompact', 'PreCompact'], 'no start, tool-count or end-of-turn events');
  // Wiki memory off for the session (the app set nothing): the agent makes no calls at all.
  events.length = 0;
  seed('compactoff');
  const off = agent(false);
  children.push(off.child);
  await turn(off, 'compactoff');
  assert.deepEqual(events, [], 'no local calls while wiki memory is off');
  assert.match(fs.readFileSync(path.join(state, 'compactoff.json'), 'utf8'), /BEFORE-COMPACTION/, 'full history survives without wiki');
  // A handoff in the very first prompt also has to fit before the model's first tool step.
  fs.writeFileSync(path.join(state, 'first.json'), JSON.stringify({ id: 'first', cwd: root, mode: 'ask', model: 'mock', messages: [], allow: [], textTools: [], mcpDefs: [] }));
  const first = agent(false);
  children.push(first.child);
  assert.ok(!(await first.request('session/load', { sessionId: 'first', cwd: root, mcpServers: [] })).error);
  const firstResult = await first.request('session/prompt', { sessionId: 'first', prompt: [{ type: 'text', text: `${handoff}\nContinue the task.` }] });
  assert.ok(!firstResult.error, JSON.stringify(firstResult.error));
  const firstState = JSON.parse(fs.readFileSync(path.join(state, 'first.json'), 'utf8'));
  assert.match(firstState.history[0].content, /large inherited history/);
  assert.doesNotMatch(JSON.stringify(firstState.messages), /large inherited history/);
  assert.match(firstState.compactSummary.summary, /preserve requested details/);
  assert.match(firstState.compactSummary.summary, /transcript: \/tmp\/full-record.md/);
  // Empty summary responses are bounded and never replace the conversation with a placeholder.
  seed('failure');
  failSummary = true;
  summaryCalls = 0;
  const failing = agent(false);
  children.push(failing.child);
  const loaded = await failing.request('session/load', { sessionId: 'failure', cwd: root, mcpServers: [] });
  assert.ok(!loaded.error);
  const failed = await failing.request('session/prompt', { sessionId: 'failure', prompt: [{ type: 'text', text: 'Continue.' }] });
  assert.ok(failed.error, 'failed compaction reports an error');
  assert.equal(summaryCalls, 2, 'summary attempts are bounded');
  const intact = JSON.parse(fs.readFileSync(path.join(state, 'failure.json'), 'utf8'));
  assert.match(intact.messages[0].content, /BEFORE-COMPACTION/);
  assert.match(intact.history[0].content, /BEFORE-COMPACTION/);
  assert.equal(intact.compactSummary, undefined);
  process.stdout.write('Custom agent compaction order test passed\n');
} finally {
  for (const child of children) { child.stdin!.end(); child.kill(); }
  await new Promise<void>((resolve) => server.close(() => resolve()));
  fs.rmSync(root, { recursive: true, force: true });
}
