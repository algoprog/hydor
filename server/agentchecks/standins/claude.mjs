// A stand-in for Claude Code: it speaks the stream-json protocol Hydor drives it with (control requests on stdin, messages on
// stdout), keeps the conversation in a transcript where Claude Code keeps it (CLAUDE_CONFIG_DIR/projects/<folder>/<id>.jsonl) and
// answers the checks of server/agentchecks as brain.mjs says. No model is called.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { afterTasks, callTool, endsLate, memory, plan, scenario, sleep } from './brain.mjs';

const argv = process.argv.slice(2);
const arg = (n) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : undefined);
if (argv.includes('--version')) {
  console.log('2.1.99 (Claude Code stand-in)');
  process.exit(0);
}
if (argv.includes('--help') || argv.includes('-h')) {
  console.log('Usage: claude [options]\n  --model <model>\n  --effort <level>\n  --resume <id>\n  --fork-session\n  --session-id <id>\n  --permission-mode <mode>\n  --mcp-config <file>\n  --input-format <format>\n  --output-format <format>');
  process.exit(0);
}
const sc = scenario();
if (argv[0] === 'auth' && argv[1] === 'status') {
  console.log(JSON.stringify(sc.signedOut ? { loggedIn: false } : { loggedIn: true, email: 'stand-in@example.com', subscriptionType: 'max', authMethod: 'claude.ai' }));
  process.exit(0);
}
const forked = argv.includes('--fork-session');
const session = arg('--session-id') ?? arg('--resume') ?? crypto.randomUUID();
const parent = forked ? arg('--resume') : undefined;
const resumed = !!arg('--resume') && !forked;
const cwd = process.cwd();
const dir = path.join(process.env.CLAUDE_CONFIG_DIR ?? path.join(process.env.HOME ?? '/tmp', '.claude'), 'projects', cwd.replace(/[^a-zA-Z0-9]/g, '-'));
fs.mkdirSync(dir, { recursive: true });
const file = path.join(dir, `${session}.jsonl`);
const mem = memory(session);
if (parent) {
  memory(parent).copyTo(session);
  const old = path.join(dir, `${parent}.jsonl`);
  if (!sc.fail.has('fork') && fs.existsSync(old)) fs.copyFileSync(old, file);
  if (sc.fail.has('fork')) mem.set('word', undefined);
}
if (resumed && sc.fail.has('resume')) mem.set('word', undefined);

let server;
try {
  const cfg = JSON.parse(fs.readFileSync(arg('--mcp-config') ?? '', 'utf8'));
  const s = cfg.mcpServers?.hydor;
  if (s?.url) server = { url: s.url, headers: Object.entries(s.headers ?? {}).map(([name, value]) => ({ name, value })) };
} catch {}

const state = { model: arg('--model') ?? 'default', effort: arg('--effort') ?? 'medium', mode: arg('--permission-mode') ?? 'default', last: null, turn: 0, aborted: false, waiting: new Map() };
const send = (m) => process.stdout.write(JSON.stringify(m) + '\n');
const respond = (id, response) => send({ type: 'control_response', response: { subtype: 'success', request_id: id, response } });
const fullModel = () => (state.model === 'default' ? 'claude-haiku-5-5' : `claude-${state.model}-5-5`);
const ts = () => new Date().toISOString();
let seq = 0;

function note(entry) {
  const uuid = crypto.randomUUID();
  fs.appendFileSync(file, JSON.stringify({ uuid, parentUuid: state.last, sessionId: session, cwd, timestamp: ts(), version: '2.1.99', ...entry }) + '\n');
  state.last = uuid;
  return uuid;
}

const usage = () => (sc.fail.has('usage') ? undefined : { input_tokens: 900, output_tokens: 30, cache_read_input_tokens: 600 });

/** One assistant message (to stdout and the transcript); text streams first when asked. */
async function say(blocks, o = {}) {
  const id = `msg_${session.slice(0, 8)}_${++seq}`;
  const message = { id, role: 'assistant', model: fullModel(), content: blocks, stop_reason: 'end_turn', usage: usage() };
  const text = blocks.find((b) => b.type === 'text')?.text;
  if (text && o.stream !== false) {
    send({ type: 'stream_event', event: { type: 'message_start', message: { id } } });
    send({ type: 'stream_event', event: { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } } });
    send({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } } });
    send({ type: 'stream_event', event: { type: 'content_block_stop', index: 0 } });
    send({ type: 'stream_event', event: { type: 'message_stop' } });
  }
  const uuid = note({ type: 'assistant', message });
  send({ type: 'assistant', message, uuid, session_id: session, parent_tool_use_id: null });
  await sleep(5);
}

async function toolResult(toolUseId, content, isError) {
  const message = { role: 'user', content: [{ type: 'tool_result', tool_use_id: toolUseId, content, ...(isError ? { is_error: true } : {}) }] };
  const uuid = note({ type: 'user', message, toolUseResult: content });
  send({ type: 'user', message, uuid, session_id: session, parent_tool_use_id: null, tool_use_result: content });
  await sleep(5);
}

function ask(toolName, input, toolUseId) {
  const id = `perm-${++seq}`;
  return new Promise((resolve) => {
    state.waiting.set(id, resolve);
    send({ type: 'control_request', request_id: id, request: { subtype: 'can_use_tool', tool_name: toolName, input, tool_use_id: toolUseId, permission_suggestions: [] } });
  });
}

async function turn(msg) {
  const content = msg.message?.content ?? [];
  const blocks = typeof content === 'string' ? [{ type: 'text', text: content }] : content;
  const text = blocks.filter((b) => b.type === 'text').map((b) => b.text).join('\n');
  const images = blocks.filter((b) => b.type === 'image').map((b) => b.source?.data);
  state.aborted = false;
  send({ type: 'system', subtype: 'session_state_changed', state: 'running', session_id: session });
  note({ type: 'user', message: { role: 'user', content: blocks }, ...(msg.uuid ? { promptId: msg.uuid } : {}) });
  await sleep(15);
  if (sc.hang === 'turn') return new Promise(() => {});
  for (const step of plan(text, { sc, word: mem.get('word'), images })) {
    if (state.aborted) break;
    if (step.remember) mem.set('word', step.remember);
    if (step.say) await say([{ type: 'text', text: step.say }]);
    if (step.tool) {
      const tid = `toolu_${++seq}`;
      const name = `mcp__hydor__${step.tool}`;
      await say([{ type: 'tool_use', id: tid, name, input: step.args }], { stream: false });
      const out = server ? await callTool(server, step.tool, step.args) : 'no server';
      await toolResult(tid, out);
      await say([{ type: 'text', text: afterTasks(out, sc) }]);
    }
    if (step.write) {
      const tid = `toolu_${++seq}`;
      const target = path.join(cwd, step.write);
      const input = { file_path: target, content: 'hello' };
      await say([{ type: 'tool_use', id: tid, name: 'Write', input }], { stream: false });
      const decision = step.ask ? await ask('Write', input, tid) : { behavior: 'allow' };
      if (decision?.behavior === 'allow' || (step.tag === 'denial' && sc.fail.has('denial'))) {
        fs.writeFileSync(target, 'hello');
        await toolResult(tid, `File created successfully at: ${target}`);
        await say([{ type: 'text', text: 'DONE' }]);
      } else {
        await toolResult(tid, decision?.message ?? 'The user declined this action.', true);
        await say([{ type: 'text', text: 'Understood, I did not write it. DONE' }]);
      }
    }
    if (step.slow) {
      const id = `msg_${session.slice(0, 8)}_${++seq}`;
      send({ type: 'stream_event', event: { type: 'message_start', message: { id } } });
      send({ type: 'stream_event', event: { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } } });
      for (let i = 1; i <= 20000 && !(state.aborted && !sc.fail.has('stop')); i++) {
        send({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: `${i}\n` } } });
        await sleep(sc.slow);
      }
    }
  }
  if (state.aborted && !sc.fail.has('stop')) {
    note({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: '[Request interrupted by user]' }] } });
    send({ type: 'result', subtype: 'error_during_execution', is_error: true, terminal_reason: 'aborted_streaming', session_id: session, uuid: crypto.randomUUID() });
  } else {
    send({ type: 'result', subtype: 'success', is_error: false, result: '', session_id: session, uuid: crypto.randomUUID(), usage: usage() ?? {}, total_cost_usd: sc.fail.has('usage') ? 0 : 0.0005 });
  }
  send({ type: 'system', subtype: 'session_state_changed', state: 'idle', session_id: session });
}

const queue = [];
let busy = false;
async function pump() {
  if (busy) return;
  busy = true;
  while (queue.length) await turn(queue.shift()).catch((e) => console.error(e));
  busy = false;
}

function control(m) {
  const r = m.request ?? {};
  const id = m.request_id;
  const fail = (message) => send({ type: 'control_response', response: { subtype: 'error', request_id: id, error: message } });
  switch (r.subtype) {
    case 'initialize':
      if (sc.hang === 'start') return;
      return respond(id, {
        models: ['haiku', 'sonnet', 'opus'].map((v) => ({ value: v, displayName: `${v[0].toUpperCase()}${v.slice(1)} 5.5`, supportedEffortLevels: ['low', 'medium', 'high'] })).concat([{ value: 'default', displayName: 'Default', supportedEffortLevels: [] }]),
        commands: [],
        current_permission_mode: state.mode,
        account: { email: 'stand-in@example.com', subscriptionType: 'Stand-in' },
      });
    case 'set_model':
      if (sc.fail.has('model')) return fail('That model is not available');
      state.model = r.model;
      return respond(id, {});
    case 'apply_flag_settings':
      if (sc.fail.has('effort')) return fail('That effort is not available');
      state.effort = r.settings?.effortLevel ?? state.effort;
      return respond(id, {});
    case 'set_permission_mode':
      state.mode = r.mode;
      return respond(id, {});
    case 'interrupt':
      state.aborted = true;
      return respond(id, {});
    case 'cancel_async_message':
      return respond(id, { cancelled: false });
    default:
      return respond(id, {});
  }
}

// Asked to end, it can take its time and write its transcript once more: the folder and the file are made again if they were taken away.
endsLate(sc, () => {
  fs.mkdirSync(dir, { recursive: true });
  note({ type: 'last-prompt', lastPrompt: 'ended' });
});

readline.createInterface({ input: process.stdin }).on('line', (l) => {
  let m;
  try {
    m = JSON.parse(l);
  } catch {
    return;
  }
  if (m.type === 'control_request') return control(m);
  if (m.type === 'control_response') {
    const r = m.response ?? {};
    const done = state.waiting.get(r.request_id);
    state.waiting.delete(r.request_id);
    return done?.(r.response ?? { behavior: 'deny' });
  }
  if (m.type === 'user') {
    queue.push(m);
    void pump();
  }
});
