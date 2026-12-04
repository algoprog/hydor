// Script test for cross-agent session handoff (server/handoff.ts, SessionManager.handoff, shared/programs.ts):
// buildHandoff/splitHandoff preserve ACP agent identity and names, handoff works between any two distinct
// agents (Claude Code, Codex, Custom, Antigravity CLI, Grok Build, other ACP agents), refuses same-agent,
// confidential, browser-only and unknown ACP targets, carries conversation-level extra settings, links both
// sessions, and sessionPrograms lists every usable switch target without duplicating the session's own.
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/handoff-test.ts
//   DATA_DIR=/tmp/hydor-test-handoff node dist/dev/handoff-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sameProgram, sessionPrograms } from '../shared/programs.ts';
import type { SessionSummary, TimelineItem } from '../shared/types.ts';
import { ACP_PRESETS, CONSOLE_ID, saveAcpAgent } from './agents/acp.ts';
import { config } from './config.ts';
import { openDb } from './db.ts';
import { buildHandoff, splitHandoff } from './handoff.ts';
import { setSessionExtra } from './sessionExtra.ts';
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

const sampleItems: TimelineItem[] = [
  { kind: 'user', id: 'u1', seq: 1, ts: 1_700_000_000_000, text: 'Refactor the parser' },
  { kind: 'assistant', id: 'a1', seq: 2, ts: 1_700_000_010_000, text: 'I split it into two passes.' },
];

const fakeSummary = (o: Partial<SessionSummary> & Pick<SessionSummary, 'key' | 'agent' | 'id'>): SessionSummary => ({
  cwd: '/tmp/work',
  title: 'Parser refactor',
  createdAt: 1,
  updatedAt: 2,
  stats: {
    userMessages: 1,
    assistantMessages: 1,
    toolCalls: 0,
    commands: 0,
    backgroundCommands: 0,
    filesChanged: 0,
    linesAdded: 0,
    linesRemoved: 0,
    turns: 1,
    tokensIn: 0,
    tokensOut: 0,
    tokensCached: 0,
    genMs: 0,
    workMs: 0,
  },
  ...o,
});

test('buildHandoff and splitHandoff round-trip Claude, Codex, and ACP agents with acpName', () => {
  const fromAgy = fakeSummary({ key: 'acp:agy-1', agent: 'acp', id: 'agy-1', acpAgent: 'antigravity', acpName: 'Antigravity CLI' });
  const raw = buildHandoff(fromAgy, sampleItems, '/tmp/agy-1.jsonl', 'gemini-4-neon') + 'Now write tests.';
  assert.ok(raw.includes('This conversation started in Antigravity CLI (gemini-4-neon)'));
  const parsed = splitHandoff(raw);
  assert.ok(parsed);
  assert.equal(parsed.handoff.agent, 'acp');
  assert.equal(parsed.handoff.acpName, 'Antigravity CLI');
  assert.equal(parsed.handoff.key, 'acp:agy-1');
  assert.equal(parsed.handoff.title, 'Parser refactor');
  assert.equal(parsed.handoff.messages, 2);
  assert.equal(parsed.request, 'Now write tests.');

  const fromClaude = fakeSummary({ key: 'claude:c1', agent: 'claude', id: 'c1' });
  const parsedClaude = splitHandoff(buildHandoff(fromClaude, sampleItems, null, 'opus') + 'Go on.');
  assert.ok(parsedClaude);
  assert.equal(parsedClaude.handoff.agent, 'claude');
  assert.equal(parsedClaude.handoff.acpName, undefined);
  assert.equal(parsedClaude.request, 'Go on.');
});

test('SessionManager.handoff works across Claude, Codex, Custom, Antigravity CLI and Grok Build and carries extra', async () => {
  const tmp = fs.mkdtempSync(path.join(config.dataDir, 'ho-'));
  const db = openDb(path.join(tmp, 'test.db'));
  saveAcpAgent(db, ACP_PRESETS.find((a) => a.id === 'antigravity')!);
  saveAcpAgent(db, ACP_PRESETS.find((a) => a.id === 'grok')!);

  const now = Date.now();
  const summaries = new Map<string, SessionSummary>();
  const created: any[] = [];
  let seq = 0;

  const seed = (s: SessionSummary) => {
    summaries.set(s.key, s);
    db.prepare('insert into app_sessions (key, agent, cwd, acp_agent, created_at, updated_at) values (?, ?, ?, ?, ?, ?)').run(
      s.key,
      s.agent,
      s.cwd ?? tmp,
      s.acpAgent ?? null,
      now,
      now,
    );
    if (s.extra) setSessionExtra(db, s.key, s.extra);
  };

  seed(
    fakeSummary({
      key: 'claude:src-1',
      agent: 'claude',
      id: 'src-1',
      cwd: tmp,
      extra: { space: 'proj-1', folder: 'fold-1', assistant: 'coder', memory: false, capUsd: 5, guidelines: 'Be brief', arena: 'a1', auto: true },
    }),
  );
  seed(fakeSummary({ key: 'acp:agy-src', agent: 'acp', id: 'agy-src', cwd: tmp, acpAgent: 'antigravity', acpName: 'Antigravity CLI' }));
  seed(fakeSummary({ key: 'acp:conf-1', agent: 'acp', id: 'conf-1', cwd: tmp, acpAgent: CONSOLE_ID, acpName: 'Custom', extra: { confidential: true } }));
  seed(fakeSummary({ key: 'claude:br-1', agent: 'claude', id: 'br-1', cwd: tmp, extra: { browserOnly: true } }));

  const queued: string[] = [];
  const m: any = {
    db,
    lives: new Map(),
    summary: (k: string) => summaries.get(k),
    sessionCwd: (k: string) => summaries.get(k)?.cwd ?? null,
    timeline: async () => ({ parser: { items: sampleItems } }),
    transcriptFor: () => null,
    queueSummary: (k: string) => queued.push(k),
    create: async (opts: any) => {
      const k = `${opts.agent}:new-${++seq}`;
      created.push({ key: k, opts });
      db.prepare('insert into app_sessions (key, agent, cwd, acp_agent, created_at, updated_at) values (?, ?, ?, ?, ?, ?)').run(
        k,
        opts.agent,
        opts.cwd,
        opts.acpAgent ?? null,
        now,
        now,
      );
      return k;
    },
  };

  // Claude -> Antigravity CLI: allowed, carries conversation-level extra but drops arena/auto.
  const k1 = await proto.handoff.call(m, 'claude:src-1', { agent: 'acp', acpAgent: 'antigravity', model: 'gemini-4-neon', prompt: 'Continue here', person: true });
  assert.equal(k1, 'acp:new-1');
  assert.equal(created[0].opts.agent, 'acp');
  assert.equal(created[0].opts.acpAgent, 'antigravity');
  assert.equal(created[0].opts.model, 'gemini-4-neon');
  assert.equal(created[0].opts.person, true);
  assert.deepEqual(created[0].opts.extra, { space: 'proj-1', folder: 'fold-1', assistant: 'coder', memory: false, capUsd: 5, guidelines: 'Be brief' });
  const linkFrom = db.prepare('select handoff_to from app_sessions where key = ?').get('claude:src-1') as { handoff_to: string };
  const linkTo = db.prepare('select handoff_from from app_sessions where key = ?').get(k1) as { handoff_from: string };
  assert.equal(linkFrom.handoff_to, k1);
  assert.equal(linkTo.handoff_from, 'claude:src-1');
  assert.ok(queued.includes('claude:src-1') && queued.includes(k1));

  // ACP (Antigravity) -> ACP (Custom) and ACP -> Claude Code both work.
  const k2 = await proto.handoff.call(m, 'acp:agy-src', { agent: 'acp', acpAgent: CONSOLE_ID, model: 'openrouter/deepseek/v4' });
  assert.equal(k2, 'acp:new-2');
  assert.ok(created[1].opts.prompt.includes('from="acp" name="Antigravity CLI"'));
  const k3 = await proto.handoff.call(m, 'acp:agy-src', { agent: 'claude', model: 'opus' });
  assert.equal(k3, 'claude:new-3');

  // Same-agent handoffs are refused (both claude->claude and acp:antigravity->acp:antigravity).
  await assert.rejects(() => proto.handoff.call(m, 'claude:src-1', { agent: 'claude' }), (e: any) => e.status === 400 && /same agent/.test(e.message));
  await assert.rejects(
    () => proto.handoff.call(m, 'acp:agy-src', { agent: 'acp', acpAgent: 'antigravity' }),
    (e: any) => e.status === 400 && /same agent/.test(e.message),
  );

  // Unknown ACP target is refused with 404; confidential and browser-only sources are refused with 400.
  await assert.rejects(() => proto.handoff.call(m, 'claude:src-1', { agent: 'acp', acpAgent: 'no-such-agent' }), (e: any) => e.status === 404);
  await assert.rejects(() => proto.handoff.call(m, 'acp:conf-1', { agent: 'codex' }), (e: any) => e.status === 400 && /confidential/i.test(e.message));
  await assert.rejects(() => proto.handoff.call(m, 'claude:br-1', { agent: 'codex' }), (e: any) => e.status === 400 && /browser tab/i.test(e.message));

  fs.rmSync(tmp, { recursive: true, force: true });
});

test('sessionPrograms includes usable programs and the session own program without duplicates', () => {
  const acp = [
    { id: 'console', name: 'Custom' },
    { id: 'antigravity', name: 'Antigravity CLI' },
    { id: 'grok', name: 'Grok Build' },
  ];
  const all = sessionPrograms({ claude: true, codex: true }, acp, { agent: 'claude' });
  assert.deepEqual(
    all.map((p) => `${p.agent}:${p.acp ?? ''}`),
    ['claude:', 'codex:', 'acp:console', 'acp:antigravity', 'acp:grok'],
  );

  // Codex not signed in: omitted when in Claude session, kept when in Codex session.
  const noCodex = sessionPrograms({ claude: true, codex: false }, acp, { agent: 'claude' });
  assert.ok(!noCodex.some((p) => p.agent === 'codex'));
  const inCodex = sessionPrograms({ claude: true, codex: false }, acp, { agent: 'codex' });
  assert.ok(inCodex.some((p) => p.agent === 'codex'));

  // sameProgram distinguishes different ACP ids.
  assert.equal(sameProgram({ agent: 'acp', acp: 'antigravity' }, { agent: 'acp', acp: 'console' }), false);
  assert.equal(sameProgram({ agent: 'acp', acp: 'antigravity' }, { agent: 'acp', acp: 'antigravity' }), true);
});

for (const [name, fn] of tests) {
  await fn();
  passed++;
  console.log(`ok ${passed} - ${name}`);
}
console.log(`handoff: ${passed} checks passed`);
process.exit(0);
