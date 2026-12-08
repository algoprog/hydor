// A stand-in for Codex: `codex app-server`, JSON-RPC over stdio, the way Hydor drives it. It keeps each thread in a rollout file
// where Codex keeps it (CODEX_HOME/sessions/<year>/<month>/<day>/rollout-<time>-<id>.jsonl) and answers the checks of
// server/agentchecks as brain.mjs says. No model is called.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { afterTasks, callTool, endsLate, memory, plan, scenario, sleep } from './brain.mjs';

const argv = process.argv.slice(2);
if (argv.includes('--version')) {
  console.log('codex-cli 0.99.0 (stand-in)');
  process.exit(0);
}
if (argv.includes('--help') || argv.includes('-h') || argv[0] === 'sandbox') {
  console.log('Usage: codex [options] [command]\n  app-server');
  process.exit(0);
}
const sc = scenario();
const home = process.env.CODEX_HOME ?? path.join(process.env.HOME ?? '/tmp', '.codex');
const MODELS = [
  { model: 'standin-pro', displayName: 'Stand-in Pro', description: 'The larger one', isDefault: false },
  { model: 'standin-mini', displayName: 'Stand-in Mini', description: 'The cheapest', isDefault: true },
].map((m) => ({ ...m, hidden: false, defaultReasoningEffort: 'medium', supportedReasoningEfforts: ['low', 'medium', 'high'].map((reasoningEffort) => ({ reasoningEffort, description: reasoningEffort })) }));

const send = (m) => process.stdout.write(JSON.stringify(m) + '\n');
const note = (method, params) => send({ method, params });
const reply = (id, result) => send({ id, result });
const iso = () => new Date().toISOString();
const threads = new Map();
let nextId = Date.now();
const asking = new Map();

function rolloutOf(id) {
  const root = path.join(home, 'sessions');
  const walk = (d) =>
    fs.existsSync(d)
      ? fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.jsonl') ? [path.join(d, e.name)] : []))
      : [];
  return walk(root).find((f) => f.includes(id));
}

function open(id, o) {
  const p0 = o;
  const at = new Date();
  const file =
    rolloutOf(id) ??
    path.join(home, 'sessions', String(at.getFullYear()), String(at.getMonth() + 1).padStart(2, '0'), String(at.getDate()).padStart(2, '0'), `rollout-${at.toISOString().replace(/[:.]/g, '-')}-${id}.jsonl`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const servers = o.config?.mcp_servers ?? {};
  const hydor = servers.hydor ?? Object.values(servers)[0];
  const t = {
    id,
    file,
    cwd: o.cwd ?? process.cwd(),
    model: o.model || 'standin-mini',
    effort: o.config?.model_reasoning_effort ?? 'medium',
    server: hydor?.url ? { url: hydor.url, headers: Object.entries(hydor.http_headers ?? {}).map(([name, value]) => ({ name, value })) } : undefined,
    turn: null,
    totals: { input_tokens: 0, cached_input_tokens: 0, output_tokens: 0, total_tokens: 0 },
    cancelled: false,
    // As Codex starts: in its Auto mode (writes inside the folder without asking) unless the app says another sandbox.
    sandbox: p0.sandbox ?? 'workspace-write',
  };
  threads.set(id, t);
  return t;
}

const line = (t, type, payload) => fs.appendFileSync(t.file, JSON.stringify({ timestamp: iso(), type, payload }) + '\n');
const opened = (t) => ({ thread: { id: t.id, path: t.file, cwd: t.cwd }, model: t.model, reasoningEffort: t.effort, cwd: t.cwd });

function say(t, turnId, text) {
  const id = `msg-${nextId++}`;
  note('item/started', { threadId: t.id, turnId, item: { id, type: 'agentMessage', text: '' } });
  note('item/agentMessage/delta', { threadId: t.id, turnId, itemId: id, delta: text });
  note('item/completed', { threadId: t.id, turnId, item: { id, type: 'agentMessage', text } });
  line(t, 'event_msg', { type: 'item_completed', item: { id, type: 'AgentMessage', content: [{ type: 'Text', text }] } });
}

const rewrite = (file, mutate) => {
  const rows = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  fs.writeFileSync(file, rows.map((r) => JSON.stringify(mutate(r))).join('\n') + '\n');
};

async function run(t, p, turnId) {
  const input = p.input ?? [];
  const text = input.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
  const images = input.filter((c) => c.type === 'localImage' || c.type === 'image').flatMap((c) => {
    try {
      return [fs.readFileSync(c.path).toString('base64')];
    } catch {
      return [];
    }
  });
  // A turn that names a sandbox changes it, as the app does when the mode is picked.
  const sp = p.sandboxPolicy?.type;
  if (sp) t.sandbox = sp === 'readOnly' ? 'read-only' : sp === 'dangerFullAccess' ? 'danger-full-access' : 'workspace-write';
  if (p.model && !sc.fail.has('model')) t.model = p.model;
  if (p.effort && !sc.fail.has('effort')) t.effort = p.effort;
  const mem = memory(t.id);
  const t0 = Date.now();
  note('turn/started', { threadId: t.id, turn: { id: turnId, status: 'inProgress' } });
  note('thread/status/changed', { threadId: t.id, status: { type: 'active', activeFlags: [] } });
  line(t, 'event_msg', { type: 'task_started', turn_id: turnId, started_at: Math.floor(t0 / 1000) });
  line(t, 'turn_context', { turn_id: turnId, cwd: t.cwd, model: t.model, effort: t.effort, sandbox_policy: { type: t.sandbox } });
  line(t, 'event_msg', { type: 'item_completed', item: { id: `user-${turnId}`, type: 'UserMessage', content: input.map((c) => (c.type === 'text' ? { type: 'text', text: c.text } : { type: 'image' })) } });
  if (sc.hang === 'turn') await new Promise(() => {});
  const steps = plan(text, { sc, word: mem.get('word'), images });
  let status = 'completed';
  for (const step of steps) {
    if (step.remember) mem.set('word', step.remember);
    if (step.say !== undefined) say(t, turnId, step.say);
    if (step.tool) {
      const id = `call-${nextId++}`;
      let out = 'The tool is not reachable';
      if (t.server) out = await callTool(t.server, step.tool, step.args ?? {}).catch((e) => String(e?.message ?? e));
      const item = { id, type: 'mcpToolCall', server: 'hydor', tool: step.tool, arguments: step.args ?? {}, status: 'completed', result: { content: [{ type: 'text', text: out }] } };
      note('item/started', { threadId: t.id, turnId, item: { ...item, status: 'inProgress', result: null } });
      note('item/completed', { threadId: t.id, turnId, item });
      line(t, 'event_msg', { type: 'item_completed', item: { ...item, type: 'McpToolCall' } });
      say(t, turnId, afterTasks(out, sc));
    }
    if (step.write) {
      const file = path.join(t.cwd, step.write);
      const id = `edit-${nextId++}`;
      const changes = [{ path: file, kind: { type: 'add' }, diff: 'hello' }];
      note('item/started', { threadId: t.id, turnId, item: { id, type: 'fileChange', changes, status: 'inProgress' } });
      let allowed = true;
      // Only a sandbox that is read only asks; Auto writes inside the folder, as Codex does.
      if (step.ask && t.sandbox === 'read-only') {
        const reqId = `req-${nextId++}`;
        note('thread/status/changed', { threadId: t.id, status: { type: 'active', activeFlags: ['waitingOnApproval'] } });
        const answer = await new Promise((res) => {
          asking.set(reqId, res);
          send({ id: reqId, method: 'item/fileChange/requestApproval', params: { threadId: t.id, turnId, itemId: id, reason: `Write ${step.write}` } });
        });
        allowed = answer?.decision === 'accept' || answer?.decision === 'acceptForSession';
      }
      if (allowed || (step.tag === 'denial' && sc.fail.has('denial'))) {
        fs.writeFileSync(file, 'hello');
        note('item/completed', { threadId: t.id, turnId, item: { id, type: 'fileChange', changes, status: 'completed' } });
        line(t, 'event_msg', { type: 'item_completed', item: { id, type: 'FileChange', changes: [{ path: file, type: 'add', content: 'hello' }], status: 'completed' } });
        say(t, turnId, 'DONE');
      } else {
        note('item/completed', { threadId: t.id, turnId, item: { id, type: 'fileChange', changes, status: 'declined' } });
        line(t, 'event_msg', { type: 'item_completed', item: { id, type: 'FileChange', changes: [{ path: file, type: 'add', content: 'hello' }], status: 'declined' } });
        say(t, turnId, 'Understood, I did not write it. DONE');
      }
    }
    if (step.slow) {
      const id = `msg-${nextId++}`;
      note('item/started', { threadId: t.id, turnId, item: { id, type: 'agentMessage', text: '' } });
      let all = '';
      for (let i = 1; i <= 5000 && !(t.cancelled && !sc.fail.has('stop')); i++) {
        all += `${i}\n`;
        note('item/agentMessage/delta', { threadId: t.id, turnId, itemId: id, delta: `${i}\n` });
        await sleep(sc.slow);
      }
      note('item/completed', { threadId: t.id, turnId, item: { id, type: 'agentMessage', text: all } });
      line(t, 'event_msg', { type: 'item_completed', item: { id, type: 'AgentMessage', content: [{ type: 'Text', text: all }] } });
      if (t.cancelled && !sc.fail.has('stop')) status = 'interrupted';
    }
  }
  if (!sc.fail.has('usage')) {
    const last = { inputTokens: 1200, cachedInputTokens: 800, outputTokens: 40, reasoningOutputTokens: 0, totalTokens: 1240 };
    t.totals = { input_tokens: t.totals.input_tokens + 1200, cached_input_tokens: t.totals.cached_input_tokens + 800, output_tokens: t.totals.output_tokens + 40, total_tokens: t.totals.total_tokens + 1240 };
    line(t, 'event_msg', { type: 'token_count', info: { total_token_usage: t.totals, last_token_usage: { input_tokens: 1200, cached_input_tokens: 800, output_tokens: 40, total_tokens: 1240 }, model_context_window: 100000 } });
    note('thread/tokenUsage/updated', { threadId: t.id, turnId, tokenUsage: { total: { inputTokens: t.totals.input_tokens, cachedInputTokens: t.totals.cached_input_tokens, outputTokens: t.totals.output_tokens, reasoningOutputTokens: 0, totalTokens: t.totals.total_tokens }, last, modelContextWindow: 100000 } });
  }
  if (status === 'interrupted') line(t, 'event_msg', { type: 'turn_aborted', turn_id: turnId, reason: 'interrupted' });
  else line(t, 'event_msg', { type: 'task_complete', turn_id: turnId, duration_ms: Date.now() - t0, completed_at: Math.floor(Date.now() / 1000) });
  t.turn = null;
  note('turn/completed', { threadId: t.id, turn: { id: turnId, status } });
  note('thread/status/changed', { threadId: t.id, status: { type: 'idle' } });
}

function handle(m) {
  const p = m.params ?? {};
  if (m.id != null && !m.method) return void asking.get(String(m.id))?.(m.result), asking.delete(String(m.id));
  switch (m.method) {
    case 'initialize':
      if (sc.hang === 'start') return;
      return reply(m.id, { userAgent: 'codex-standin/0.99.0', codexHome: home });
    case 'initialized':
    case 'skills/extraRoots/set':
      return m.id != null ? reply(m.id, {}) : undefined;
    case 'account/read':
      return reply(m.id, sc.signedOut ? { account: null, requiresOpenaiAuth: true } : { account: { type: 'chatgpt', email: 'stand-in@example.com', planType: 'pro' }, requiresOpenaiAuth: true });
    case 'account/rateLimits/read':
    case 'account/usage/read':
      return reply(m.id, null);
    case 'getAuthStatus':
      return reply(m.id, { authMethod: 'chatgpt', authToken: null });
    case 'model/list':
      return reply(m.id, { data: MODELS });
    case 'config/read':
      return reply(m.id, { config: {} });
    case 'hooks/list':
      return reply(m.id, { data: [] });
    case 'thread/goal/get':
      return reply(m.id, { goal: null });
    case 'thread/name/set':
      return reply(m.id, {});
    case 'thread/start': {
      const t = open(crypto.randomUUID(), p);
      line(t, 'session_meta', { id: t.id, cwd: t.cwd, cli_version: '0.99.0', source: 'vscode', timestamp: iso() });
      return reply(m.id, opened(t));
    }
    case 'thread/resume': {
      if (sc.fail.has('resume') || !rolloutOf(p.threadId)) return send({ id: m.id, error: { code: -32600, message: `no rollout found for thread id ${p.threadId}` } });
      return reply(m.id, opened(open(p.threadId, p)));
    }
    case 'thread/fork': {
      const parent = rolloutOf(p.threadId);
      if (!parent) return send({ id: m.id, error: { code: -32600, message: `no rollout found for thread id ${p.threadId}` } });
      const t = open(crypto.randomUUID(), p);
      memory(p.threadId).copyTo(t.id);
      if (sc.fail.has('fork')) memory(t.id).set('word', undefined);
      fs.copyFileSync(parent, t.file);
      rewrite(t.file, (r) => (r.type === 'session_meta' && r.payload.id === p.threadId ? { ...r, payload: { ...r.payload, id: t.id, forked_from_id: p.threadId } } : r));
      return reply(m.id, opened(t));
    }
    case 'turn/start': {
      const t = threads.get(p.threadId);
      if (!t) return send({ id: m.id, error: { code: -32600, message: 'unknown thread' } });
      const turnId = `turn-${nextId++}`;
      t.turn = turnId;
      t.cancelled = false;
      reply(m.id, { turn: { id: turnId, status: 'inProgress' } });
      return void run(t, p, turnId).catch((e) => console.error(e));
    }
    case 'turn/interrupt': {
      const t = threads.get(p.threadId);
      if (t) t.cancelled = true;
      return reply(m.id, {});
    }
    default:
      if (m.id != null) send({ id: m.id, error: { code: -32601, message: `${m.method} is not supported` } });
  }
}

if (argv[0] !== 'app-server') {
  console.error('The stand-in has only app-server');
  process.exit(2);
}
// Asked to end, it can take its time and write its rollouts once more, whole if they were taken away.
endsLate(sc, () => {
  for (const t of threads.values()) {
    fs.mkdirSync(path.dirname(t.file), { recursive: true });
    if (!fs.existsSync(t.file)) line(t, 'session_meta', { id: t.id, cwd: t.cwd, cli_version: '0.99.0', source: 'vscode', timestamp: iso() });
    line(t, 'event_msg', { type: 'shutdown_complete' });
  }
});

readline.createInterface({ input: process.stdin }).on('line', (l) => {
  try {
    handle(JSON.parse(l));
  } catch (e) {
    console.error(e);
  }
});
