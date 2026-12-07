// Script test for cross-agent session handoff (server/handoff.ts, SessionManager.handoff, shared/programs.ts):
// buildHandoff/splitHandoff preserve ACP agent identity and names, handoff works between any two distinct
// agents (Claude Code, Codex, Custom, Antigravity CLI, Grok Build, other ACP agents), refuses same-agent,
// confidential, browser-only and unknown ACP targets, keeps the conversation and its native history, and
// sessionPrograms lists every usable switch target without duplicating the session's own.
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/handoff-test.ts
//   DATA_DIR=/tmp/hydor-test-handoff node dist/dev/handoff-test.js
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { sameProgram, sessionPrograms } from '../shared/programs.ts';
import type { PullRequestInfo, SessionSummary, TimelineItem, WorktreeInfo } from '../shared/types.ts';
import { ACP_PRESETS, CONSOLE_ID, saveAcpAgent } from './agents/acp.ts';
import { config } from './config.ts';
import { childKeys } from './children/family.ts';
import { kvGet, kvSet, openDb } from './db.ts';
import { buildHandoff, collectAntigravityArtifacts, collectGitState, prepareHandoffBundle, removeHandoffBundle, splitHandoff } from './handoff.ts';
import { activeSessionNotes, addEntry, memorySchema } from './memory/store.ts';
import { createPage, initPages } from './pages/store.ts';
import { initShots, listSessionShots } from './shots/index.ts';
import { setSessionExtra } from './sessionExtra.ts';
import { SessionManager } from './sessions.ts';
import { Timeline } from './timeline.ts';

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
  assert.ok(raw.includes('previous agent for this conversation was Antigravity CLI (gemini-4-neon)'));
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

  const m: any = {
    db, lives: new Map(), agentSwitches: new Set(),
    summary: (k: string) => summaries.get(k),
    sessionCwd: (k: string) => summaries.get(k)?.cwd ?? null,
    timeline: async () => ({ items: sampleItems, parser: { items: sampleItems }, readMore: async () => {} }),
    transcriptFor: () => null,
    agentParts: () => [],
    delivering: () => false, checkAgentSwitch: () => {}, dispatchQueued: () => {},
    handing: async (_key: string, fn: () => Promise<string>) => fn(),
    handoffNow: proto.handoffNow,
    create: async (opts: any, change: any) => {
      created.push({ opts, change });
      return change.key;
    },
  };

  const count = (db.prepare('select count(*) as n from app_sessions').get() as { n: number }).n;
  const k1 = await proto.handoff.call(m, 'claude:src-1', { agent: 'acp', acpAgent: 'antigravity', model: 'gemini-4-neon', prompt: 'Continue here', person: true });
  assert.equal(k1, 'claude:src-1', 'switch keeps the conversation key');
  assert.equal(created[0].opts.agent, 'acp');
  assert.equal(created[0].opts.acpAgent, 'antigravity');
  assert.equal(created[0].opts.model, 'gemini-4-neon');
  assert.equal(created[0].opts.person, true);
  assert.equal(created[0].opts.extra.space, 'proj-1');
  assert.equal(created[0].opts.extra.auto, undefined);
  assert.equal(created[0].change.key, k1);
  assert.equal((db.prepare('select count(*) as n from app_sessions').get() as { n: number }).n, count, 'no new conversation row');

  const k2 = await proto.handoff.call(m, 'acp:agy-src', { agent: 'acp', acpAgent: CONSOLE_ID, model: 'openrouter/deepseek/v4' });
  assert.equal(k2, 'acp:agy-src');
  assert.ok(created[1].change.context.includes('from="acp" name="Antigravity CLI"'));
  const k3 = await proto.handoff.call(m, 'acp:agy-src', { agent: 'claude', model: 'opus' });
  assert.equal(k3, 'acp:agy-src');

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

  for (const entry of created) removeHandoffBundle(entry.change.bundle);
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

test('prepareHandoffBundle retains conversation Markdown, Antigravity brain artifacts, external plans, and show_html pages', () => {
  const tmp = fs.mkdtempSync(path.join(config.dataDir, 'bundle-'));
  const workDir = path.join(tmp, 'work');
  const brainRoot = path.join(tmp, 'brain');
  const brainDir = path.join(brainRoot, 'agy-session-42');
  const extDir = path.join(tmp, 'claude-plans');
  const uploadsDir = path.join(tmp, 'uploads');
  fs.mkdirSync(workDir, { recursive: true });
  fs.mkdirSync(path.join(brainDir, 'scratch'), { recursive: true });
  fs.mkdirSync(path.join(brainDir, '.system_generated'), { recursive: true });
  fs.mkdirSync(extDir, { recursive: true });
  fs.mkdirSync(uploadsDir, { recursive: true });

  fs.writeFileSync(path.join(brainDir, 'implementation_plan.md'), '# Plan\nStep 1: parse.');
  fs.writeFileSync(path.join(brainDir, 'implementation_plan.md.metadata.json'), '{"skip":true}');
  fs.writeFileSync(path.join(brainDir, 'scratch', 'notes.txt'), 'scratch findings');
  fs.writeFileSync(path.join(brainDir, '.system_generated', 'internal.txt'), 'should skip');

  const extPlan = path.join(extDir, 'my-plan.md');
  fs.writeFileSync(extPlan, '# Claude Plan\nShip it.');
  const uploadedFile = path.join(uploadsDir, 'brief.pdf');
  fs.writeFileSync(uploadedFile, '%PDF-1.4');
  const reportFile = path.join(workDir, 'report.pdf');
  fs.writeFileSync(reportFile, '%PDF-1.4');

  const transcript = path.join(tmp, 'agy.jsonl');
  fs.writeFileSync(transcript, `${JSON.stringify({ t: 'meta', agent: 'antigravity' })}\n${JSON.stringify({ t: 'session', acpSession: 'agy-session-42' })}\n`);

  const items: TimelineItem[] = [
    { kind: 'user', id: 'u1', seq: 1, ts: 1_700_000_000_000, text: `Analyze the spec.\n\nAttached files:\n- ${uploadedFile}` },
    {
      kind: 'tool',
      id: 't1',
      seq: 2,
      tool: { name: 'Write', category: 'edit', title: 'Write plan', status: 'ok', files: [{ path: extPlan, op: 'create', added: 2, removed: 0 }] },
    },
    {
      kind: 'tool',
      id: 't2',
      seq: 3,
      tool: { name: 'mcp__hydor__present_files', category: 'other', title: 'Present', status: 'ok', input: { files: [{ path: 'report.pdf', caption: 'Final report' }] } },
    },
    {
      kind: 'tool',
      id: 't3',
      seq: 4,
      tool: { name: 'mcp_hydor_show_html', category: 'other', title: 'Show HTML', status: 'ok', input: { title: 'Dashboard Mockup', html: '<!doctype html><html><body>Hi</body></html>' } },
    },
    { kind: 'assistant', id: 'a1', seq: 5, ts: 1_700_000_010_000, text: 'Prepared the plan, mockup, and report.' },
  ];

  const foundBrain = collectAntigravityArtifacts([{ agent: 'acp', acpAgent: 'antigravity', transcript }], brainRoot);
  assert.deepEqual(
    foundBrain.map((x) => x.label).sort(),
    ['implementation_plan.md', 'scratch/notes.txt'],
    'collects real Antigravity artifacts and skips metadata/hidden dirs',
  );

  const fromAgy = fakeSummary({ key: 'acp:agy-b1', agent: 'acp', id: 'agy-b1', acpAgent: 'antigravity', acpName: 'Antigravity CLI', cwd: workDir });
  const bundle = prepareHandoffBundle({
    from: fromAgy,
    items,
    cwd: workDir,
    chain: [{ agent: 'acp', acpAgent: 'antigravity', transcript }],
    brainRoot,
    dataDir: tmp,
  });

  assert.ok(fs.existsSync(bundle.conversationFile), 'conversation.md written');
  assert.ok(fs.readFileSync(bundle.conversationFile, 'utf8').includes('Analyze the spec.'));
  const labels = bundle.artifacts.map((a) => a.label);
  assert.ok(labels.includes('implementation_plan.md'));
  assert.ok(labels.includes('scratch/notes.txt'));
  assert.ok(labels.includes('my-plan.md'));
  assert.ok(labels.includes('HTML page: Dashboard Mockup'));
  for (const a of bundle.artifacts) assert.ok(fs.existsSync(a.path), `retained copy exists: ${a.path}`);

  const built = buildHandoff(fromAgy, items, transcript, 'gemini-4-neon', {
    bundleDir: bundle.bundleDir,
    conversationFile: bundle.conversationFile,
    presentedFiles: bundle.extract.presented,
    attachedFiles: bundle.extract.attachedFiles,
    artifacts: bundle.artifacts,
    canReadSession: true,
  });
  assert.ok(built.includes(`bundle="${bundle.bundleDir}"`), 'bundle attribute present');
  assert.ok(built.includes('Files handed over or exported in that session:'));
  assert.ok(built.includes(`${reportFile} — Final report`));
  assert.ok(built.includes('Retained artifacts & plans from that session (readable directly):'));
  assert.ok(built.includes('Attached files from earlier messages:'));
  assert.ok(built.includes(uploadedFile));
  assert.ok(built.includes('read_session with key "acp:agy-b1"'));

  const parsed = splitHandoff(`${built}Carry on.`);
  assert.ok(parsed);
  assert.equal(parsed.request, 'Carry on.');

  removeHandoffBundle(bundle.bundleId, tmp);
  assert.ok(!fs.existsSync(bundle.bundleDir), 'removeHandoffBundle deletes retained folder');
  fs.rmSync(tmp, { recursive: true, force: true });
});


test('handoff context keeps existing work and linked records in the same conversation', async () => {
  const tmp = fs.mkdtempSync(path.join(config.dataDir, 'ho-full-'));
  const repoDir = path.join(tmp, 'repo');
  const wtDir = path.join(tmp, 'wt-feature');
  fs.mkdirSync(repoDir, { recursive: true });
  const runGit = (cwd: string, args: string[]) => execFileSync('git', args, { cwd, stdio: 'pipe', env: { ...process.env, GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 't@example.com' } });
  runGit(repoDir, ['init', '-b', 'main']);
  fs.writeFileSync(path.join(repoDir, 'README.md'), 'hello\n');
  runGit(repoDir, ['add', 'README.md']);
  runGit(repoDir, ['commit', '-m', 'Initial commit']);
  runGit(repoDir, ['worktree', 'add', '-b', 'agent/parser-work', wtDir, 'main']);
  fs.writeFileSync(path.join(wtDir, 'parser.ts'), 'export const v = 1;\n');
  runGit(wtDir, ['add', 'parser.ts']);
  runGit(wtDir, ['commit', '-m', 'Add parser module']);
  fs.writeFileSync(path.join(wtDir, 'untracked.txt'), 'draft\n');

  const wt: WorktreeInfo = { path: wtDir, branch: 'agent/parser-work', base: 'main', repo: repoDir };
  const pr: PullRequestInfo = { provider: 'github', repo: 'org/repo', url: 'https://github.com/org/repo/pull/7', number: 7, title: 'Parser work', state: 'open' };
  const gitState = await collectGitState(wtDir, wt, pr);
  assert.equal(gitState?.branch, 'agent/parser-work');
  assert.ok(gitState?.aheadCommits?.some((c) => c.includes('Add parser module')));
  assert.ok(gitState?.dirtyFiles?.some((f) => f.includes('untracked.txt')));

  const db = openDb(path.join(tmp, 'test.db'));
  initPages(db);
  memorySchema(db);
  initShots(db);
  db.exec(`
    create table if not exists media (id text primary key, kind text not null, title text not null, file text not null, session_key text, created_at integer not null);
    create table if not exists sites (id text primary key, name text not null, slug text not null, visibility text not null, nonce text not null, session_key text, created_at integer not null);
    create table if not exists app_runs (id text primary key, app_name text not null, status text not null, asked_by text, created_at integer not null);
    create table if not exists exp_runs (id text primary key, info text not null);
    create table if not exists exp_waits (key text primary key, started_at integer not null);
    create table if not exists bg_jobs (id text primary key, mine integer not null, state text not null, name text not null, queued_at integer not null, ended_at integer, data text not null);
  `);

  const now = Date.now();
  const summaries = new Map<string, SessionSummary>();
  const timelines = new Map<string, TimelineItem[]>();
  const created: { key: string; opts: any }[] = [];

  const page = createPage(db, { title: 'Architecture Notes', html: '<!doctype html><body>Spec</body>', by: 'agent', sessionKey: 'claude:a1' });
  addEntry(db, { scope: 'session', scopeKey: 'claude:a1', text: 'Keep the two-pass tokenizer design.' }, { source: 'agent', session: 'claude:a1' });

  // Seed a before screenshot with a real file in config.dataDir/shots.
  const shotsDir = path.join(config.dataDir, 'shots');
  fs.mkdirSync(shotsDir, { recursive: true });
  const shotId = 'abcdef123456';
  fs.writeFileSync(path.join(shotsDir, `${shotId}.webp`), Buffer.from('fake-webp'));
  db.prepare(
    'insert into ui_shots (id, key, label, phase, viewport, url, title, width, height, bytes, created_at, theme, section, note, mime, source) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  ).run(shotId, 'claude:a1', 'Home page', 'before', 'desktop', 'http://localhost:5173', 'Home', 1280, 800, 9, now - 1000, 'dark', '', '', 'image/webp', 'capture');

  db.prepare('insert into media (id, kind, title, file, session_key, created_at) values (?, ?, ?, ?, ?, ?)').run('m1', 'image', 'Diagram', path.join(wtDir, 'diag.png'), 'claude:a1', now);
  db.prepare('insert into sites (id, name, slug, visibility, nonce, session_key, created_at) values (?, ?, ?, ?, ?, ?, ?)').run('s1', 'Demo', 'demo', 'public', 'n1', 'claude:a1', now);
  db.prepare('insert into app_runs (id, app_name, status, asked_by, created_at) values (?, ?, ?, ?, ?)').run('run-1', 'Compare products', 'done', 'claude:a1', now);
  db.prepare('insert into exp_runs (id, info) values (?, ?)').run('exp-1', JSON.stringify({ name: 'lr-sweep', status: 'running', startedBy: { session: 'claude:a1' } }));
  db.prepare('insert into exp_waits (key, started_at) values (?, ?)').run('claude:a1', now);
  kvSet(db, 'experiments_budget:claude:a1', JSON.stringify({ hours: 4 }));
  db.prepare('insert into bg_jobs (id, mine, state, name, queued_at, ended_at, data) values (?, 1, ?, ?, ?, null, ?)').run('job-1', 'running', 'Index build', now, JSON.stringify({ session: 'claude:a1' }));

  const seed = (s: SessionSummary, items: TimelineItem[]) => {
    summaries.set(s.key, s);
    timelines.set(s.key, items);
    db.prepare('insert into app_sessions (key, agent, cwd, worktree, pr, created_at, updated_at) values (?, ?, ?, ?, ?, ?, ?)').run(
      s.key,
      s.agent,
      s.cwd ?? wtDir,
      s.worktree ? JSON.stringify(s.worktree) : null,
      s.pr ? JSON.stringify(s.pr) : null,
      now,
      now,
    );
    if (s.extra) setSessionExtra(db, s.key, s.extra);
  };

  seed(
    fakeSummary({
      key: 'claude:a1',
      agent: 'claude',
      id: 'a1',
      cwd: wtDir,
      worktree: wt,
      pr,
      extra: { space: 'proj-1', page: page.id },
    }),
    [
      { kind: 'user', id: 'u1', seq: 1, ts: now - 5000, text: 'Implement parser v2 on a branch' },
      { kind: 'tool', id: 't1', seq: 2, tool: { name: 'Write', category: 'edit', title: 'Write parser.ts', status: 'ok', files: [{ path: path.join(wtDir, 'parser.ts'), op: 'create', added: 1, removed: 0 }] } },
      { kind: 'assistant', id: 'a1', seq: 3, ts: now - 4000, text: 'Implemented parser.ts and pushed PR #7.' },
    ],
  );
  seed(
    fakeSummary({
      key: 'claude:child-1',
      agent: 'claude',
      id: 'child-1',
      title: 'Test writer',
      cwd: wtDir,
      extra: { parent: 'claude:a1' },
    }),
    [{ kind: 'assistant', id: 'ca1', seq: 1, ts: now - 2000, text: 'Added unit tests for tokenizer.' }],
  );

  const m: any = {
    db, lives: new Map(), agentSwitches: new Set(),
    summary: (k: string) => summaries.get(k), sessionCwd: (k: string) => summaries.get(k)?.cwd ?? null,
    timeline: async (k: string) => ({ items: timelines.get(k) ?? [], parser: { items: timelines.get(k) ?? [] }, readMore: async () => {} }),
    transcriptFor: () => null, agentParts: () => [], delivering: () => false, checkAgentSwitch: () => {}, dispatchQueued: () => {},
    handing: async (_key: string, fn: () => Promise<string>) => fn(), handoffNow: proto.handoffNow,
    create: async (opts: any, change: any) => { created.push({ key: change.key, opts: { ...opts, context: change.context, bundle: change.bundle } }); return change.key; },
  };
  try {
    const count = (db.prepare('select count(*) as n from app_sessions').get() as { n: number }).n;
    const key = await proto.handoff.call(m, 'claude:a1', { agent: 'codex', prompt: 'Finish the edge cases.' });
    const context: string = created[0].opts.context;
    assert.equal(key, 'claude:a1');
    assert.equal((db.prepare('select count(*) as n from app_sessions').get() as { n: number }).n, count);
    for (const text of ['agent/parser-work', 'Add parser module', 'untracked.txt', 'Pull request: #7 "Parser work" (open)', page.id, 'Generated media from that session:', 'Published sites from that session:', 'Hydor subagents carried over to this session', 'Before screenshots carried over', 'App runs carried over', 'Experiment runs started in that session', 'Active background jobs carried over', 'Keep the two-pass tokenizer design.', 'Implement parser v2 on a branch']) assert.ok(context.includes(text), `missing ${text}`);
    assert.deepEqual(activeSessionNotes(db, key), ['Keep the two-pass tokenizer design.']);
    assert.deepEqual(childKeys(db, key), ['claude:child-1']);
    assert.equal(listSessionShots(db, key)[0].id, shotId);
    assert.equal((db.prepare('select asked_by from app_runs where id = ?').get('run-1') as { asked_by: string }).asked_by, key);
    assert.equal(kvGet(db, `experiments_budget:${key}`), JSON.stringify({ hours: 4 }));
  } finally {
    for (const entry of created) removeHandoffBundle(entry.opts.bundle);
    db.close();
    fs.rmSync(path.join(shotsDir, `${shotId}.webp`), { force: true });
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('handoff keeps native compacted context and a full record pointer', async () => {
  const tmp = fs.mkdtempSync(path.join(config.dataDir, 'ho-compact-'));
  const db = openDb(path.join(tmp, 'test.db'));
  const key = 'claude:compact-source';
  const from = fakeSummary({ key, agent: 'claude', id: 'compact-source', cwd: tmp });
  db.prepare('insert into app_sessions (key, agent, cwd, created_at, updated_at) values (?, ?, ?, ?, ?)').run(key, 'claude', tmp, 1, 1);
  const transcript = path.join(tmp, 'transcript.jsonl');
  const records = [
    { type: 'user', uuid: 'old', message: { role: 'user', content: 'Original request before compaction' } },
    { type: 'system', subtype: 'compact_boundary', uuid: 'boundary' },
    { type: 'user', uuid: 'summary', isCompactSummary: true, message: { role: 'user', content: 'Native compacted context' } },
    { type: 'user', uuid: 'tail', message: { role: 'user', content: 'Post-compaction request' } },
  ];
  fs.writeFileSync(transcript, records.map((r) => JSON.stringify(r)).join('\n') + '\n');
  const tl = new Timeline(key, 'claude', transcript);
  let change: any;
  const m: any = {
    db, lives: new Map(), agentSwitches: new Set(), summary: () => from, sessionCwd: () => tmp,
    delivering: () => false, checkAgentSwitch: () => {}, dispatchQueued: () => {},
    handing: async (_key: string, fn: () => Promise<string>) => fn(), handoffNow: proto.handoffNow,
    handoffCompaction: proto.handoffCompaction, agentParts: () => [], transcriptFor: () => transcript,
    timeline: async () => tl,
    create: async (_opts: any, value: any) => { change = value; return value.key; },
  };
  try {
    assert.equal(await proto.handoff.call(m, key, { agent: 'codex' }), key);
    assert.match(change.context, /Native compacted context/);
    assert.match(change.context, /Post-compaction request/);
    assert.doesNotMatch(change.context, /Original request before compaction/);
    const pointer = change.context.match(/ transcript="([^"]+)"/)?.[1];
    assert.ok(pointer, 'full conversation pointer is retained');
    assert.match(fs.readFileSync(pointer, 'utf8'), /Original request before compaction/);
    assert.equal((db.prepare('select count(*) as n from app_sessions').get() as { n: number }).n, 1);
  } finally {
    tl.dispose();
    if (change) removeHandoffBundle(change.bundle);
    db.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('activating the new agent keeps the conversation identity and native history', async () => {
  const tmp = fs.mkdtempSync(path.join(config.dataDir, 'ho-activate-'));
  const db = openDb(path.join(tmp, 'test.db'));
  const key = 'claude:original';
  db.prepare('insert into app_sessions (key, agent, cwd, title, created_at, updated_at) values (?, ?, ?, ?, ?, ?)').run(key, 'claude', tmp, 'Original title', 1, 1);
  let sent = '';
  const adapter = Object.assign(new EventEmitter(), { transcriptPath: path.join(tmp, 'codex.jsonl'), sendMessage: async (text: string) => { sent = text; }, stop() {} });
  const runner = Object.assign(new EventEmitter(), { meta: { nativeKey: 'codex:new-native', runId: 'new-run' }, cleanup() {} });
  const next = { adapter, runner };
  const m: any = {
    db, lives: new Map(), timelines: new Map(), limitHits: new Map(), signedOutHits: new Map(), verifyHits: new Map(), userStopped: new Set(),
    saveFiles: () => [], saveImages: () => [], spawn: async () => next,
    checkAgentSwitch: () => {}, snapshot: async () => {}, stopAndWait: async () => {},
    transcriptFor: () => path.join(tmp, 'claude.jsonl'), agentParts: proto.agentParts,
    timeline: async () => ({}), attach: () => {}, queueSummary: () => {}, emit: () => {}, liveSnapshot: () => ({ live: {}, overlay: [] }),
    clearPendingHandoff: proto.clearPendingHandoff,
  };
  try {
    const start = m.spawn;
    m.spawn = async () => { throw new Error('boot failed'); };
    await assert.rejects(() => proto.activateAgent.call(m, { agent: 'codex', cwd: tmp }, undefined, { key, bundle: 'bundle-1', context: 'context' }), /boot failed/);
    assert.equal((db.prepare('select count(*) as n from session_agent_parts').get() as { n: number }).n, 0, 'failed boot leaves native history untouched');
    assert.equal((db.prepare('select agent from app_sessions where key = ?').get(key) as { agent: string }).agent, 'claude');
    m.spawn = start;
    const result = await proto.activateAgent.call(m, { agent: 'codex', cwd: tmp, prompt: 'Continue', title: 'Original title' }, undefined, { key, bundle: 'bundle-1', context: 'Previous context\n' });
    assert.equal(result, key);
    assert.match(sent, /Previous context\nContinue/);
    const rows = db.prepare('select key, session_key, position, path, bundle from session_agent_parts order by position').all() as any[];
    assert.deepEqual(rows.map((r) => [r.key, r.session_key, r.position]), [[key, key, 0], ['codex:new-native', key, 1]]);
    assert.equal(rows[0].path, path.join(tmp, 'claude.jsonl'));
    assert.equal(rows[1].path, adapter.transcriptPath);
    assert.equal(rows[1].bundle, 'bundle-1');
    assert.equal((db.prepare('select count(*) as n from app_sessions').get() as { n: number }).n, 1);
    assert.equal((db.prepare('select agent from app_sessions where key = ?').get(key) as { agent: string }).agent, 'codex');
  } finally {
    db.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('switching refuses a busy session and running background tasks', () => {
  const key = 'claude:busy';
  const m: any = { settleBlocked: () => true, agentStarts: new Set(), gates: new Set(), switching: new Set(), lives: new Map(), external: new Map() };
  assert.throws(() => proto.checkAgentSwitch.call(m, key), (e: any) => e.status === 409);
  m.settleBlocked = () => false;
  m.lives.set(key, { adapter: { state: { status: 'idle', backgroundTasks: [{ status: 'running' }] } } });
  assert.throws(() => proto.checkAgentSwitch.call(m, key), (e: any) => e.status === 409);
});

for (const [name, fn] of tests) {
  await fn();
  passed++;
  console.log(`ok ${passed} - ${name}`);
}
console.log(`handoff: ${passed} checks passed`);
process.exit(0);
