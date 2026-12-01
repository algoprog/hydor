// The notes meant for the agent alone come out of a failed call's answer as people see it, and a call of the app's own tools
// whose arguments did not fit is marked (tool.misfit); a call's input is shown as the tool read it (asCalled). Covered for
// Claude Code's transcripts, Codex's rollouts and ACP's updates (server/history/*.ts, shared/tool-notes.ts, server/agent/calls.ts).
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/history/failed-calls-test.ts && DATA_DIR=/tmp/hydor-test-failed-calls node dist/dev/failed-calls-test.js
import assert from 'node:assert/strict';
import type { TimelineItem, ToolItem } from '../../shared/types.ts';
import { registerFeatures } from '../features/registry.ts';
import { AcpParser } from './acp.ts';
import { ClaudeParser } from './claude.ts';
import { previewItem } from './common.ts';
import { CodexParser } from './codex.ts';

// The notes the app and Claude Code add to a failed call's answer (what the agent reads, not what people see).
const APP = "\n\nThis call did not fit what show_screenshots takes: shots is empty: it needs at least one. It takes { shots: [{ file: string, label: string }] }. Call it again that way.";
const CC = "\n\nThis tool's input schema was not in your prompt when you called it. The input schema is: {\"type\":\"object\"}\nIf your input does not match this schema, correct it and call the tool again. If it matches, the error above has another cause. If the corrected call fails the same way, call ToolSearch with query \"select:mcp__hydor__show_screenshots\" to load the tool, then call it again.";

// The app's present_files as the tool is registered (server/documents/index.ts).
const PRESENT_FILES = {
  type: 'object',
  properties: {
    files: {
      type: 'array',
      minItems: 1,
      maxItems: 12,
      items: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'The file: in the session’s folder (relative paths start there) or absolute.' },
          caption: { type: 'string', description: 'A few words on what it is: "The budget, a sheet per quarter".' },
        },
        required: ['path'],
      },
    },
  },
  required: ['files'],
};

// Feature tools are read for their schemas (asCalled); a feature with one tool is all these tests need.
registerFeatures(
  [{ id: 'test', tools: () => [{ name: 'present_files', description: '', inputSchema: PRESENT_FILES, run: async () => 'Shown.' }] }] as any,
  {} as any,
);

const results: [string, boolean, string][] = [];
const test = (name: string, fn: () => void) => {
  try {
    fn();
    results.push([name, true, '']);
  } catch (e) {
    results.push([name, false, (e as Error).stack ?? String(e)]);
  }
};

let clock = Date.parse('2026-12-01T09:00:00.000Z');
const at = () => new Date((clock += 1000)).toISOString();
const tools = (items: TimelineItem[]) => items.filter((i): i is ToolItem => i.kind === 'tool');

// ---- Claude Code transcripts --------------------------------------------------------------------------------

let claudeCalls = 0;
/** A transcript with the user's prompt, then one call (its tool_use and tool_result) under `name`. */
function claude(name: string, input: object, result: string, isError: boolean) {
  const id = `toolu_${++claudeCalls}`;
  const p = new ClaudeParser({ retain: true, collectChunks: false });
  const lines = [
    { type: 'user', uuid: 'u0', timestamp: at(), sessionId: 's1', message: { role: 'user', content: 'Do it' } },
    {
      type: 'assistant',
      uuid: `a${claudeCalls}`,
      timestamp: at(),
      message: { id: `msg_${claudeCalls}`, role: 'assistant', model: 'claude-opus-5-5', content: [{ type: 'tool_use', id, name, input }], usage: { input_tokens: 10, output_tokens: 5 } },
    },
    {
      type: 'user',
      uuid: `r${claudeCalls}`,
      timestamp: at(),
      message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: result, is_error: isError }] },
    },
  ];
  for (const l of lines) p.feed(JSON.stringify(l));
  p.finish();
  const [t] = tools(p.items);
  assert.ok(t, `a tool item for ${name}`);
  assert.equal(tools(p.items).length, 1);
  return t;
}

test('claude: a failed call of the app’s own tool with the app’s note and Claude Code’s note: told to the agent alone', () => {
  const t = claude('mcp__hydor__show_screenshots', { title: 'x', shots: [] }, `Give shots.${APP}${CC}`, true);
  assert.equal(t.tool.status, 'error');
  assert.equal(t.tool.output, 'Give shots.');
  assert.equal(t.tool.error, 'Give shots.');
  assert.equal(t.tool.misfit, true);
});

test('claude: Claude Code’s note alone is taken out, and is not a misfit', () => {
  const t = claude('mcp__hydor__show_screenshots', { title: 'x', shots: [] }, `Give shots.${CC}`, true);
  assert.equal(t.tool.output, 'Give shots.');
  assert.ok(!('misfit' in t.tool), 'no misfit key at all');
});

test('claude: the app’s note alone is taken out, and is a misfit', () => {
  const t = claude('mcp__hydor__show_screenshots', { title: 'x', shots: [] }, `Give shots.${APP}`, true);
  assert.equal(t.tool.output, 'Give shots.');
  assert.equal(t.tool.misfit, true);
});

test('claude: a failed Bash whose output quotes Claude Code’s note in the middle and goes on keeps its text as it is', () => {
  const text = `Before the quote.\n\n${CC.trimStart()}\n\nAnd then more output.`;
  const t = claude('Bash', { command: 'cat notes.txt' }, text, true);
  assert.equal(t.tool.status, 'error');
  assert.equal(t.tool.output, text);
  assert.ok(!('misfit' in t.tool));
});

test('claude: a call that did not fail keeps a text that ends with the app’s note', () => {
  const text = `Shown nothing.${APP}`;
  const t = claude('mcp__hydor__show_screenshots', { title: 'x', shots: [] }, text, false);
  assert.equal(t.tool.status, 'ok');
  assert.equal(t.tool.output, text);
  assert.ok(!('misfit' in t.tool));
});

test('claude: a failed call of another server is not the app’s own, so its note is taken out but no misfit', () => {
  const t = claude('mcp__other__tool', {}, `No.${APP}`, true);
  assert.equal(t.tool.output, 'No.');
  assert.ok(!('misfit' in t.tool));
});

test('claude: an input-validation wrapper is unwrapped for people', () => {
  const t = claude('mcp__hydor__show_screenshots', { shots: 'x' }, '<tool_use_error>InputValidationError: x</tool_use_error>', true);
  assert.equal(t.tool.output, 'InputValidationError: x');
  assert.equal(t.tool.error, 'InputValidationError: x');
});

test('claude: present_files reads a list given as JSON text, under the name it is called by', () => {
  for (const name of ['mcp__hydor__present_files', 'mcp__naget-agent__present_files']) {
    const t = claude(name, { paths: '["a.pdf","b.pdf"]' }, 'Shown.', false);
    assert.deepEqual(t.tool.input, { files: [{ path: 'a.pdf' }, { path: 'b.pdf' }] }, name);
  }
});

test('claude: present_files input that already fits is left as it is', () => {
  const input = { files: [{ path: 'a.pdf', caption: 'x' }] };
  assert.deepEqual(claude('mcp__hydor__present_files', input, 'Shown.', false).tool.input, input);
});

test('claude: other servers’ tools and unknown app tools keep their input', () => {
  assert.deepEqual(claude('mcp__other__present_files', { paths: '[]' }, 'Shown.', false).tool.input, { paths: '[]' });
  assert.deepEqual(claude('mcp__hydor__unknown_tool', { paths: 'x' }, 'Shown.', false).tool.input, { paths: 'x' });
});

test('previewItem keeps the misfit mark', () => {
  const t = claude('mcp__hydor__show_screenshots', { title: 'x', shots: [] }, `Give shots.${APP}`, true);
  const preview = previewItem(t) as ToolItem;
  assert.equal(preview.tool.misfit, true);
  assert.equal(preview.tool.output, 'Give shots.');
});

// ---- Codex rollouts -----------------------------------------------------------------------------------------

const codexLines = (items: object[]) => {
  const p = new CodexParser({ retain: true, collectChunks: false });
  const start = [
    { timestamp: at(), type: 'session_meta', payload: { id: 'th2', cwd: '/tmp/x', cli_version: '0.161.0' } },
    { timestamp: at(), type: 'event_msg', payload: { type: 'task_started', turn_id: 't1' } },
  ];
  for (const l of [...start, ...items]) p.feed(JSON.stringify(l));
  p.finish();
  return p;
};
const mcpCall = (id: string, tool: string, args: object, status: 'completed' | 'failed', text: string) => ({
  timestamp: at(),
  type: 'event_msg',
  payload: {
    type: 'item_completed',
    turn_id: 't1',
    item: { type: 'McpToolCall', id, server: 'hydor', tool, arguments: args, status, result: { content: [{ type: 'text', text }] } },
  },
});

test('codex: a failed call of the app’s own tool with its note: told to the agent alone, and a misfit', () => {
  const [t] = tools(codexLines([mcpCall('m1', 'show_screenshots', { shots: [] }, 'failed', `Give shots.${APP}`)]).items);
  assert.equal(t.tool.status, 'error');
  assert.equal(t.tool.output, 'Give shots.');
  assert.equal(t.tool.misfit, true);
});

test('codex: a completed call keeps its text as it is, and has no misfit key', () => {
  const text = `Shown.${APP}`;
  const [t] = tools(codexLines([mcpCall('m2', 'show_screenshots', { shots: [] }, 'completed', text)]).items);
  assert.equal(t.tool.status, 'ok');
  assert.equal(t.tool.output, text);
  assert.ok(!('misfit' in t.tool));
});

test('codex: present_files reads a list given as JSON text', () => {
  const [t] = tools(codexLines([mcpCall('m3', 'present_files', { paths: '["a.pdf","b.pdf"]' }, 'completed', 'Shown.')]).items);
  assert.deepEqual(t.tool.input, { files: [{ path: 'a.pdf' }, { path: 'b.pdf' }] });
});

// ---- ACP updates --------------------------------------------------------------------------------------------

const acpLines = (updates: object[]) => {
  const p = new AcpParser({ retain: true, collectChunks: false });
  const t0 = Date.parse('2026-12-01T10:00:00.000Z');
  const lines = [
    { t: 'meta', ts: t0, agent: 'console', name: 'Custom', cwd: '/tmp' },
    { t: 'prompt', ts: t0 + 100, id: 'p1', text: 'Do it' },
    ...updates.map((u, n) => ({ t: 'update', ts: t0 + 200 + n * 100, u })),
    { t: 'end', ts: t0 + 5000, stopReason: 'end_turn' },
  ];
  for (const l of lines) p.feed(JSON.stringify(l));
  p.finish();
  return p;
};
const acpCreate = (id: string, title: string, rawInput?: object) => ({ sessionUpdate: 'tool_call', toolCallId: id, title, kind: 'other', status: 'pending', ...(rawInput ? { rawInput } : {}) });
const acpText = (text: string) => [{ type: 'content', content: { type: 'text', text } }];

test('acp: a failed update of the app’s own tool with its note: told to the agent alone, and a misfit', () => {
  const p = acpLines([
    acpCreate('a1', 'hydor: show_screenshots', { shots: [] }),
    { sessionUpdate: 'tool_call_update', toolCallId: 'a1', status: 'failed', content: acpText(`Give shots.${APP}`) },
  ]);
  const [t] = tools(p.items);
  assert.equal(t.tool.name, 'mcp__hydor__show_screenshots');
  assert.equal(t.tool.status, 'error');
  assert.equal(t.tool.output, 'Give shots.');
  assert.equal(t.tool.misfit, true);
});

test('acp: the text may come in an update before the failed status, which comes later on its own', () => {
  const p = acpLines([
    acpCreate('a2', 'hydor: show_screenshots', { shots: [] }),
    { sessionUpdate: 'tool_call_update', toolCallId: 'a2', content: acpText(`Give shots.${APP}`) },
    { sessionUpdate: 'tool_call_update', toolCallId: 'a2', status: 'failed' },
  ]);
  const [t] = tools(p.items);
  assert.equal(t.tool.status, 'error');
  assert.equal(t.tool.output, 'Give shots.');
  assert.equal(t.tool.misfit, true);
});

test('acp: a completed update of the app’s own tool keeps its text as it is, and has no misfit key', () => {
  const text = `Shown.${APP}`;
  const p = acpLines([
    acpCreate('a3', 'hydor: show_screenshots', { shots: [] }),
    { sessionUpdate: 'tool_call_update', toolCallId: 'a3', status: 'completed', content: acpText(text) },
  ]);
  const [t] = tools(p.items);
  assert.equal(t.tool.status, 'ok');
  assert.equal(t.tool.output, text);
  assert.ok(!('misfit' in t.tool));
});

test('acp: a failed call of a tool that is not the app’s own: its note is taken out, but no misfit', () => {
  const p = acpLines([
    { sessionUpdate: 'tool_call', toolCallId: 'a4', title: 'other: x', kind: 'execute', status: 'pending' },
    { sessionUpdate: 'tool_call_update', toolCallId: 'a4', status: 'failed', content: acpText(`No.${APP}`) },
  ]);
  const [t] = tools(p.items);
  assert.equal(t.tool.status, 'error');
  assert.equal(t.tool.output, 'No.');
  assert.ok(!('misfit' in t.tool));
});

test('acp: present_files reads the input given as JSON text in rawInput', () => {
  const p = acpLines([acpCreate('a5', 'hydor: present_files', { paths: '["a.pdf"]' })]);
  const [t] = tools(p.items);
  assert.equal(t.tool.name, 'mcp__hydor__present_files');
  assert.deepEqual(t.tool.input, { files: [{ path: 'a.pdf' }] });
});

// ---- report -------------------------------------------------------------------------------------------------

let failed = 0;
for (const [name, ok, err] of results) {
  if (ok) console.log(`ok   ${name}`);
  else {
    failed++;
    console.log(`FAIL ${name}\n${err}`);
  }
}
console.log(`${results.length - failed}/${results.length} passed`);
if (failed) process.exitCode = 1;
