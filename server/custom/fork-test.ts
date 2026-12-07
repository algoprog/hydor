import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'custom-fork-'));
process.env.DATA_DIR = root;
const { prepareCustomFork } = await import('./fork.ts');
const acp = path.join(root, 'acp');
const state = path.join(root, 'models', 'sessions');
fs.mkdirSync(acp, { recursive: true });
fs.mkdirSync(state, { recursive: true });
const lines = [
  { t: 'session', acpSession: 'original' },
  { t: 'prompt', id: 'one', text: 'First' }, { t: 'end' },
  { t: 'prompt', id: 'two', text: 'Second' }, { t: 'end' },
];
fs.writeFileSync(path.join(acp, 'source.jsonl'), lines.map((x) => JSON.stringify(x)).join('\n') + '\n');
const history = [
  { role: 'user', content: 'First' },
  { role: 'assistant', content: null, tool_calls: [{ id: 'c', type: 'function', function: { name: 'read_file', arguments: '{}' } }] },
  { role: 'tool', tool_call_id: 'c', content: 'original output' },
  { role: 'user', content: 'Second' },
  { role: 'assistant', content: 'later answer' },
];
fs.writeFileSync(path.join(state, 'original.json'), JSON.stringify({ id: 'original', cwd: root, messages: [{ role: 'user', content: 'summary with future' }, { role: 'user', content: 'Second' }, { role: 'assistant', content: 'later answer' }], history, attached: ['/tmp/only-in-a-later-turn'], historyCursor: 3, historyEnds: { one: 3, two: 5 }, turnLog: { offset: 2, floor: 3, ends: [{ id: 'one', at: 2 }, { id: 'two', at: 5 }] }, compactSummary: { summary: 'future', tailFromPromptId: 'two' }, notes: 'future' }));
try {
  const id = await prepareCustomFork('acp:source', 'one');
  const transcript = fs.readFileSync(path.join(acp, `${id}.jsonl`), 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  const native = transcript.find((line) => line.t === 'session').acpSession;
  const fork = JSON.parse(fs.readFileSync(path.join(state, `${native}.json`), 'utf8'));
  assert.deepEqual(fork.messages, history.slice(0, 3), 'fork restores exact archived tool calls and output');
  assert.deepEqual(fork.history, history.slice(0, 3));
  assert.equal(fork.historyCursor, 3);
  assert.deepEqual(fork.attached, [], 'a fork does not retain later attachment permissions');
  assert.equal(fork.notes, undefined);
  assert.equal(fork.compactSummary, undefined);
  assert.deepEqual(fork.turnLog.ends, [{ id: 'one', at: 3 }]);
  process.stdout.write('Custom fork from archived history test passed\n');
} finally { fs.rmSync(root, { recursive: true, force: true }); }
