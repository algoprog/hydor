import assert from 'node:assert/strict';
import { nativeContext, nativeContextTail } from './native-context.ts';

const jsonl = (...records: unknown[]) => records.map((r) => JSON.stringify(r)).join('\n');
const boundary = { type: 'system', subtype: 'compact_boundary', uuid: 'b1' };
const summary = (uuid: string, text: unknown) => ({ type: 'user', uuid, isCompactSummary: true, message: { content: text } });
const timeline = [
  { kind: 'user', id: 'old', text: 'old' },
  { kind: 'system', id: 'b1', text: 'Conversation compacted' },
  { kind: 'system', id: 's1', text: 'Conversation summary after compaction', detail: 'summary' },
  { kind: 'user', id: 'new', text: 'new' },
] as any;

assert.equal(nativeContext('claude', jsonl({ type: 'user' })), null);
const claude = nativeContext('claude', jsonl(boundary, summary('s1', [{ type: 'text', text: 'summary' }, { type: 'image', data: 'secret' }]), { type: 'user' }));
assert.equal(claude?.summary, 'summary');
assert.deepEqual(nativeContextTail(claude!, timeline), timeline.slice(3));
assert.equal(nativeContextTail(claude!, timeline.slice(0, 2)), null);
assert.equal(nativeContext('claude', jsonl(boundary, summary('s1', 'old'), { ...boundary, uuid: 'b2' })), null);
assert.equal(nativeContext('claude', jsonl(boundary, summary('s1', 'old')) + '\n{"type":'), null);
assert.equal(nativeContext('claude', jsonl(boundary, summary('s1', 'old'), { ...boundary, uuid: 'b2' }, summary('s2', 'new')))?.summary, 'new');

const compact = (payload: unknown) => ({ type: 'compacted', timestamp: '2026-01-01T00:00:00Z', payload });
const codex = nativeContext('codex', jsonl(compact({ message: 'Codex summary' })));
assert.equal(codex?.summary, 'Codex summary');
const codexTimeline = [{ kind: 'system', id: 'event:1', text: 'Context compacted' }, { kind: 'system', id: 'compact:1', text: 'Context compacted' }, { kind: 'assistant', id: 'a', text: 'tail' }] as any;
assert.deepEqual(nativeContextTail(codex!, codexTimeline), codexTimeline.slice(2));
assert.equal(nativeContext('codex', jsonl(compact({ message: '', replacement_history: [{ type: 'compaction', encrypted_content: 'SECRET' }] }))), null);
assert.equal(nativeContext('codex', jsonl(compact({ message: 'old' }), compact({ message: '' }))), null);
assert.equal(nativeContext('codex', jsonl(compact({ message: 'x'.repeat(60000) })))?.summary.length, 24000);
console.log('native-context: checks passed');
