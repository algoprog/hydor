import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { archive, archiveEnd, readCustomCompaction, rebaseHistory, writeState, type HistoryState } from './history.ts';
import { checkpoint, handoffReferences, prune, summaryRequest, withoutHandoffReferences } from './compact.ts';
import { familyOf } from './families.ts';
import { wire } from './wire.ts';

const original = 'FULL TOOL OUTPUT ' + 'x'.repeat(1000);
const s: HistoryState = { messages: [
  { role: 'assistant', content: null, tool_calls: [{ id: 'call1', type: 'function', function: { name: 'read_file', arguments: '{}' } }] },
  { role: 'tool', tool_call_id: 'call1', content: original },
] };
archiveEnd(s, 'turn1');
s.messages[1] = { role: 'tool', tool_call_id: 'call1', content: 'pruned' };
rebaseHistory(s);
s.messages.push({ role: 'user', content: 'next' });
archiveEnd(s, 'turn2');
assert.equal(s.history?.[1].content, original);
assert.equal(s.history?.[2].content, 'next');
assert.deepEqual(s.historyEnds, { turn1: 2, turn2: 3 });
const model = { id: 'mock', model: 'mock', provider: 'ollama', label: 'Mock', baseUrl: '', tools: 'native' } as const;
const pruned = prune([...s.history!.slice(0, 2), ...Array.from({ length: 9 }, () => ({ role: 'user' as const, content: 'later' }))]);
assert.match(String(pruned[1].content), /output dropped/);
const compacted = checkpoint('summary', pruned, { skills: [] });
const sent = wire('system', compacted, { m: model, family: familyOf(model), textMode: false, images: 2 });
const call = sent.findIndex((msg) => msg.tool_calls?.[0]?.id === 'call1');
assert.ok(call >= 0);
assert.equal(sent[call + 1].role, 'tool');
assert.equal(sent[call + 1].tool_call_id, 'call1');
assert.equal(s.history?.[1].content, original, 'pruning the model view leaves the archived result intact');
const interrupted = wire('system', [s.history![0], { role: 'user', content: 'interrupt' }, s.history![1], s.history![1]], { m: model, family: familyOf(model), textMode: false, images: 2 });
assert.equal(interrupted.filter((msg) => msg.role === 'tool').length, 1, 'only a synthesized result closes the interrupted call');
assert.equal(interrupted.filter((msg) => msg.role === 'tool')[0].tool_call_id, 'call1');
const pair = wire('system', [
  { role: 'assistant', content: null, tool_calls: [
    { id: 'a', type: 'function', function: { name: 'read_file', arguments: '{}' } },
    { id: 'b', type: 'function', function: { name: 'read_file', arguments: '{}' } },
  ] },
  { role: 'tool', tool_call_id: 'b', content: 'B' },
  { role: 'tool', tool_call_id: 'a', content: 'A' },
], { m: model, family: familyOf(model), textMode: false, images: 2 });
assert.deepEqual(pair.filter((msg) => msg.role === 'tool').map((msg) => msg.tool_call_id), ['b', 'a'], 'parallel results remain paired even when returned out of order');
const longHandoff = `<conversation-handoff transcript="/tmp/full.md" bundle="/tmp/files">GOAL KEEP THIS ${'z'.repeat(60000)} LAST</conversation-handoff>`;
const refs = handoffReferences([longHandoff], ['/tmp/photo.png']);
assert.match(refs, /transcript: \/tmp\/full.md/);
assert.match(refs, /bundle: \/tmp\/files/);
assert.match(refs, /attachment: \/tmp\/photo.png/);
assert.ok(refs.length < 2048);
assert.equal(handoffReferences([refs], ['/tmp/photo.png']), refs, 'pointers remain bounded and deduplicated across compactions');
assert.equal(withoutHandoffReferences(`notes${refs}`), 'notes');
const request = summaryRequest([{ role: 'user', content: longHandoff }], undefined, 4000);
assert.match(String(request[1].content), /GOAL KEEP THIS/);
assert.match(String(request[1].content), /LAST/);
assert.ok(String(request[1].content).length < 4100);
const many: HistoryState = { messages: [] };
for (let i = 0; i < 100; i++) { many.messages.push({ role: 'user', content: `message ${i}` }); archive(many); archive(many); }
assert.equal(many.history?.length, 100, 'repeated saves do not duplicate archived entries');
assert.ok(JSON.stringify(many).length < 10000, 'storage grows linearly with the transcript');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-history-'));
try {
  const stateFile = path.join(root, 'atomic.json');
  writeState(stateFile, { version: 1 });
  assert.throws(() => writeState(stateFile, { bad: BigInt(1) }));
  assert.deepEqual(JSON.parse(fs.readFileSync(stateFile, 'utf8')), { version: 1 });
  assert.deepEqual(fs.readdirSync(root), ['atomic.json'], 'failed writes leave no temporary file');
  writeState(stateFile, { version: 2 });
  assert.deepEqual(JSON.parse(fs.readFileSync(stateFile, 'utf8')), { version: 2 });
  s.compactSummary = { summary: 'Goal and progress', tailFromPromptId: 'turn2' };
  fs.writeFileSync(path.join(root, 'abc.json'), JSON.stringify(s));
  assert.deepEqual(readCustomCompaction('abc', root), s.compactSummary);
  assert.equal(readCustomCompaction('../abc', root), null);
  assert.equal(readCustomCompaction('missing', root), null);
} finally { fs.rmSync(root, { recursive: true, force: true }); }
process.stdout.write('Custom full history and compaction helper tests passed\n');
