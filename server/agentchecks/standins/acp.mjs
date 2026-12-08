// A stand-in for an ACP agent (Gemini CLI, OpenCode, Grok Build, Antigravity CLI, Qwen Code, Goose, Kimi, Auggie): it speaks
// the protocol over stdin and stdout, answers the checks of server/agentchecks the way brain.mjs says, and never calls a model.
//   node acp.mjs --name gemini          (--version prints a version and ends)
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { afterTasks, callTool, memory, plan, scenario, sleep } from './brain.mjs';

const name = process.argv[process.argv.indexOf('--name') + 1] ?? 'agent';
if (process.argv.includes('--version')) {
  console.log(`${name} 1.0.0 (stand-in)`);
  process.exit(0);
}
const sc = scenario();
const account = name === 'grok' || name === 'antigravity';
const send = (m) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
const update = (sessionId, u) => send({ method: 'session/update', params: { sessionId, update: u } });

const MODELS = [
  { modelId: 'standin-pro', name: 'Standin Pro' },
  { modelId: 'standin-mini', name: 'Standin Mini' },
];
const EFFORTS = ['low', 'medium', 'high'];
/** Sessions by id: what each was opened with. */
const sessions = new Map();
const asking = new Map();
let nextId = 1;

const options = (s) => [{ id: 'thought_level', name: 'Thinking', category: 'thought_level', type: 'select', currentValue: s.effort, options: EFFORTS.map((v) => ({ value: v, name: v })) }];
const opened = (s) => ({
  sessionId: s.id,
  models: { availableModels: MODELS, currentModelId: s.model },
  ...(sc.lack.has('effort') ? {} : { configOptions: options(s) }),
});

function open(id, p) {
  const s = sessions.get(id) ?? { id, cwd: p.cwd, model: 'standin-pro', effort: 'medium', servers: [] };
  s.cwd = p.cwd ?? s.cwd;
  s.servers = Array.isArray(p.mcpServers) ? p.mcpServers : [];
  sessions.set(id, s);
  return s;
}

const text = (s, t) => update(s.id, { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: t } });

async function ask(s, call, title, kind) {
  const id = `perm-${nextId++}`;
  return new Promise((resolve) => {
    asking.set(id, resolve);
    send({
      id,
      method: 'session/request_permission',
      params: {
        sessionId: s.id,
        toolCall: { toolCallId: call, title, kind, status: 'pending' },
        options: [
          { optionId: 'allow', name: 'Allow', kind: 'allow_once' },
          { optionId: 'deny', name: 'Deny', kind: 'reject_once' },
        ],
      },
    });
  });
}

async function turn(s, params, rpc) {
  const parts = params.prompt ?? [];
  const msg = parts.filter((p) => p.type === 'text').map((p) => p.text).join('\n');
  const images = parts.filter((p) => p.type === 'image').map((p) => p.data);
  const mem = memory(s.id);
  s.cancelled = false;
  if (sc.hang === 'turn') return new Promise(() => {});
  for (const step of plan(msg, { sc, word: mem.get('word'), images })) {
    if (step.remember) mem.set('word', step.remember);
    if (step.say) text(s, step.say);
    if (step.tool) {
      const server = s.servers.find((x) => x.url) ?? s.servers[0];
      const call = `call-${nextId++}`;
      update(s.id, { sessionUpdate: 'tool_call', toolCallId: call, title: `hydor: ${step.tool}`, kind: 'other', status: 'in_progress', rawInput: step.args });
      const out = server?.url ? await callTool(server, step.tool, step.args) : 'no server';
      update(s.id, { sessionUpdate: 'tool_call_update', toolCallId: call, status: 'completed', content: [{ type: 'content', content: { type: 'text', text: out } }] });
      text(s, afterTasks(out, sc));
    }
    if (step.write) {
      const file = path.join(s.cwd, step.write);
      const call = `call-${nextId++}`;
      update(s.id, { sessionUpdate: 'tool_call', toolCallId: call, title: `Write ${step.write}`, kind: 'edit', status: 'pending', locations: [{ path: file }], rawInput: { file_path: file, content: 'hello' } });
      const answer = step.ask ? await ask(s, call, `Write ${step.write}`, 'edit') : { outcome: { outcome: 'selected', optionId: 'allow' } };
      const allowed = answer?.outcome?.optionId === 'allow' || answer?.outcome?.optionId === 'allow_once';
      if (allowed || (step.tag === 'denial' && sc.fail.has('denial'))) {
        fs.writeFileSync(file, 'hello');
        update(s.id, { sessionUpdate: 'tool_call_update', toolCallId: call, status: 'completed' });
        text(s, 'DONE');
      } else {
        update(s.id, { sessionUpdate: 'tool_call_update', toolCallId: call, status: 'failed' });
        text(s, 'Understood, I did not write it. DONE');
      }
    }
    if (step.slow) {
      for (let i = 1; i <= 5000 && !(s.cancelled && !sc.fail.has('stop')); i++) {
        text(s, `${i}\n`);
        await sleep(sc.slow);
      }
    }
  }
  const out = { stopReason: s.cancelled && !sc.fail.has('stop') ? 'cancelled' : 'end_turn' };
  if (!sc.fail.has('usage')) {
    if (account) out._meta = { usage: { inputTokens: 1200, outputTokens: 40, cachedReadTokens: 800, totalTokens: 2040 } };
    else update(s.id, { sessionUpdate: 'usage_update', used: 1240, size: 100000, cost: { amount: 0.0004, currency: 'USD' } });
  }
  send({ id: rpc, result: out });
}

function handle(m) {
  const p = m.params ?? {};
  if (m.id != null && !m.method) return void asking.get(String(m.id))?.(m.result), asking.delete(String(m.id));
  switch (m.method) {
    case 'initialize':
      if (sc.hang === 'start') return;
      return send({
        id: m.id,
        result: {
          protocolVersion: 1,
          agentCapabilities: { loadSession: !sc.lack.has('resume'), promptCapabilities: { image: !sc.lack.has('image') }, mcpCapabilities: { http: true } },
          authMethods: [],
        },
      });
    case 'session/new': {
      const s = open(`${name}-${process.pid}-${nextId++}`, p);
      return send({ id: m.id, result: opened(s) });
    }
    case 'session/load': {
      if (sc.fail.has('resume')) return send({ id: m.id, error: { code: -32602, message: 'No such session' } });
      return send({ id: m.id, result: opened(open(p.sessionId, p)) });
    }
    case 'session/prompt': {
      const s = sessions.get(p.sessionId);
      return void turn(s, p, m.id).catch((e) => send({ id: m.id, error: { code: -32000, message: String(e?.message ?? e) } }));
    }
    case 'session/cancel': {
      const s = sessions.get(p.sessionId);
      if (s) s.cancelled = true;
      return;
    }
    case 'session/set_model':
      if (sc.fail.has('model') || !MODELS.some((x) => x.modelId === p.modelId)) return send({ id: m.id, error: { code: -32602, message: 'unknown model' } });
      sessions.get(p.sessionId).model = p.modelId;
      return send({ id: m.id, result: {} });
    case 'session/set_config_option': {
      const s = sessions.get(p.sessionId);
      if (sc.fail.has('effort') || !EFFORTS.includes(p.value)) return send({ id: m.id, error: { code: -32602, message: 'invalid value' } });
      s.effort = p.value;
      return send({ id: m.id, result: { configOptions: options(s) } });
    }
    case 'session/set_mode':
      return send({ id: m.id, result: {} });
    default:
      if (m.id != null) send({ id: m.id, error: { code: -32601, message: `${m.method} is not supported` } });
  }
}

readline.createInterface({ input: process.stdin }).on('line', (l) => {
  try {
    handle(JSON.parse(l));
  } catch (e) {
    console.error(e);
  }
});
