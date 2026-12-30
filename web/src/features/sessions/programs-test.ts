// Script test for the sessions filter's counting (programs.ts): which program a session runs on, what it is called, and
// how many sessions each option of the filter's menu has with the picks. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/sessions/programs-test.ts && node dist/dev/programs-test.js
import assert from 'node:assert/strict';
import type { AcpAgentDef, SessionSummary } from '@shared/types';
import { offSidebar, filterCounts, programName, programOf, type FilterPicks } from './programs';

const ses = (more: Record<string, unknown> = {}): SessionSummary => ({ key: `k:${Math.random()}`, id: 'x', title: 'S', ...more }) as unknown as SessionSummary;
const picks = (more: Partial<FilterPicks> = {}): FilterPicks => ({ agent: null, program: 'all', space: null, ...more });
const obj = (m: Map<string, number>) => Object.fromEntries(m);
let passed = 0;
let total = 0;
const test = (name: string, fn: () => void) => {
  total++;
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n${(e as Error).stack}`);
    process.exitCode = 1;
  }
};

test('a session runs on the program its agent names; an ACP agent by its id', () => {
  assert.equal(programOf({ agent: 'claude' }), 'claude');
  assert.equal(programOf({ agent: 'codex' }), 'codex');
  assert.equal(programOf({ agent: 'acp', acpAgent: 'antigravity' }), 'acp:antigravity');
  assert.equal(programOf({ agent: 'acp', acpName: 'Old agent' }), 'acp:Old agent');
});

test('a program is called by its name in Settings, else by the name a session of it carries, else by its id', () => {
  const defs = [{ id: 'grok', name: 'Grok Build', command: 'grok', args: [] }] as AcpAgentDef[];
  assert.equal(programName('claude', undefined), 'Claude Code');
  assert.equal(programName('codex', undefined), 'Codex');
  assert.equal(programName('acp:grok', defs), 'Grok Build');
  assert.equal(programName('acp:gone', defs, 'Gemini CLI'), 'Gemini CLI');
  assert.equal(programName('acp:gone', undefined), 'gone');
});

// s1 claude in A, s2 claude in B, s3 antigravity in A (both assistant general), s4 codex archived, s5 claude a subagent.
const sessions = [
  ses({ agent: 'claude', extra: { space: 'A', assistant: 'general' } }),
  ses({ agent: 'claude', extra: { space: 'B' } }),
  ses({ agent: 'acp', acpAgent: 'antigravity', extra: { space: 'A', assistant: 'general' } }),
  ses({ agent: 'codex', archived: true }),
  ses({ agent: 'claude', subagentOf: 'k:1' }),
];

test('with no picks, the totals and the matching sessions leave out archived sessions and subagents', () => {
  const c = filterCounts(sessions, picks());
  assert.deepEqual(obj(c.program.total), { claude: 2, 'acp:antigravity': 1 });
  assert.equal(c.matching, 3);
  assert.equal(c.program.all, 3);
});

test('a session started for comments is left out until it is pinned or put in a folder', () => {
  const made = { ...sessions[0], key: 'c', archived: false, subagentOf: undefined, pinned: false, extra: { comments: true as const } };
  assert.equal(offSidebar(made), true);
  assert.equal(offSidebar({ ...made, pinned: true }), false);
  assert.equal(offSidebar({ ...made, extra: { comments: true, folder: 'f' } }), false);
  assert.equal(offSidebar({ ...made, extra: {} }), false);
  assert.equal(offSidebar({ ...made, extra: {}, subagentOf: 'x' }), true);
  assert.equal(filterCounts([...sessions, made], picks()).matching, 3);
});

test('a pick of a project counts the other sections, and leaves the totals as they are', () => {
  const c = filterCounts(sessions, picks({ space: 'A' }));
  assert.deepEqual(obj(c.program.total), { claude: 2, 'acp:antigravity': 1 });
  assert.deepEqual(obj(c.program.count), { claude: 1, 'acp:antigravity': 1 });
  assert.deepEqual(obj(c.space.count), { A: 2, B: 1 });
  assert.equal(c.matching, 2);
});

test('a pick of a program narrows the assistants and projects it leaves', () => {
  const c = filterCounts(sessions, picks({ program: 'acp:antigravity' }));
  assert.deepEqual(obj(c.space.count), { A: 1 });
  assert.deepEqual(obj(c.agent.count), { general: 1 });
  assert.equal(c.agent.all, 1);
  assert.equal(c.matching, 1);
});

console.log(`${passed}/${total} passed`);
