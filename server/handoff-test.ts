// Script test for cross-agent session handoff (server/handoff.ts, SessionManager.handoff, shared/programs.ts):
// buildHandoff/splitHandoff preserve ACP agent identity and names, handoff works between any two distinct
// agents (Claude Code, Codex, Custom, Antigravity CLI, Grok Build, other ACP agents), refuses same-agent,
// confidential, browser-only and unknown ACP targets, carries conversation-level extra settings, links both
// sessions, and sessionPrograms lists every usable switch target without duplicating the session's own.
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/handoff-test.ts
//   DATA_DIR=/tmp/hydor-test-handoff node dist/dev/handoff-test.js
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { sameProgram, sessionPrograms } from '../shared/programs.ts';
import type { PullRequestInfo, SessionSummary, TimelineItem, WorktreeInfo } from '../shared/types.ts';
import { ACP_PRESETS, CONSOLE_ID, saveAcpAgent } from './agents/acp.ts';
import { childKeys } from './children/family.ts';
import { config } from './config.ts';
import { kvGet, kvSet, openDb } from './db.ts';
import { buildHandoff, collectAntigravityArtifacts, collectGitState, prepareHandoffBundle, removeHandoffBundle, splitHandoff } from './handoff.ts';
import { activeSessionNotes, addEntry, memorySchema } from './memory/store.ts';
import { createPage, initPages } from './pages/store.ts';
import { setSessionExtra } from './sessionExtra.ts';
import { SessionManager } from './sessions.ts';
import { initShots, listSessionShots, pairOf } from './shots/index.ts';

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

test('SessionManager.handoff carries worktree, git state, PR, pages, memory, shots, subagents, runs, jobs, and chains A -> B -> C', async () => {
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
  let seq = 0;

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
    db,
    lives: new Map(),
    summary: (k: string) => summaries.get(k),
    sessionCwd: (k: string) => summaries.get(k)?.cwd ?? null,
    timeline: async (k: string) => ({ parser: { items: timelines.get(k) ?? [] } }),
    transcriptFor: () => null,
    queueSummary: () => {},
    create: async (opts: any) => {
      const k = `${opts.agent}:h-${++seq}`;
      created.push({ key: k, opts });
      const parsed = splitHandoff(opts.prompt);
      const s = fakeSummary({ key: k, agent: opts.agent, id: `h-${seq}`, cwd: opts.cwd, title: opts.title, acpAgent: opts.acpAgent, extra: opts.extra });
      summaries.set(k, s);
      timelines.set(k, [
        { kind: 'user', id: `u-${seq}`, seq: 1, ts: Date.now(), text: parsed?.request ?? opts.prompt, handoff: parsed?.handoff },
        { kind: 'assistant', id: `a-${seq}`, seq: 2, ts: Date.now() + 1, text: `Reply from ${k}` },
      ]);
      db.prepare('insert into app_sessions (key, agent, cwd, acp_agent, created_at, updated_at) values (?, ?, ?, ?, ?, ?)').run(k, opts.agent, opts.cwd, opts.acpAgent ?? null, Date.now(), Date.now());
      if (opts.extra) setSessionExtra(db, k, opts.extra);
      return k;
    },
  };

  // A (claude:a1) -> B (codex:h-1)
  const kB = await proto.handoff.call(m, 'claude:a1', { agent: 'codex', prompt: 'Finish the edge cases.' });
  const promptB: string = created[0].opts.prompt;
  assert.ok(promptB.includes('agent/parser-work'), 'includes worktree branch');
  assert.ok(promptB.includes('Add parser module'), 'includes commits ahead of base');
  assert.ok(promptB.includes('untracked.txt'), 'includes uncommitted files');
  assert.ok(promptB.includes('Pull request: #7 "Parser work" (open)'), 'includes PR');
  assert.ok(promptB.includes(`- ${page.id} · "Architecture Notes"`), 'includes saved page');
  assert.ok(promptB.includes('Generated media from that session:'), 'includes generated media');
  assert.ok(promptB.includes('Published sites from that session:'), 'includes published sites');
  assert.ok(promptB.includes('Hydor subagents carried over to this session'), 'includes carried subagent');
  assert.ok(promptB.includes('Before screenshots carried over'), 'includes before screenshots');
  assert.ok(promptB.includes('App runs carried over'), 'includes app runs');
  assert.ok(promptB.includes('Experiment runs started in that session'), 'includes experiment runs');
  assert.ok(promptB.includes('Active background jobs carried over'), 'includes active bg jobs');
  assert.ok(promptB.includes('Keep the two-pass tokenizer design.'), 'includes session memory note');
  assert.equal(created[0].opts.extra.page, page.id, 'carries extra.page');

  // Verify DB state carried over to B
  const rowB = db.prepare('select worktree, pr from app_sessions where key = ?').get(kB) as { worktree: string | null; pr: string | null };
  assert.deepEqual(JSON.parse(rowB.worktree!), wt, 'worktree carried on app_sessions');
  assert.deepEqual(JSON.parse(rowB.pr!), pr, 'pr carried on app_sessions');
  assert.deepEqual(activeSessionNotes(db, kB), ['Keep the two-pass tokenizer design.'], 'session memory copied to B');
  assert.deepEqual(childKeys(db, kB), ['claude:child-1'], 'Hydor subagent reparented to B');
  assert.deepEqual(childKeys(db, 'claude:a1'), [], 'old session no longer owns reparented subagent');
  const shotsB = listSessionShots(db, kB);
  assert.equal(shotsB.length, 1, 'before screenshot copied to B');
  assert.notEqual(shotsB[0].id, shotId, 'copied shot has its own ID');
  const paired = pairOf(db, { ...shotsB[0], id: 'ffffffffffff', phase: 'after', createdAt: now + 5000 });
  assert.equal(paired?.id, shotsB[0].id, 'after screenshot on B pairs with carried-over before screenshot');
  assert.equal((db.prepare('select asked_by from app_runs where id = ?').get('run-1') as { asked_by: string }).asked_by, kB, 'app run reassigned to B');
  assert.equal(kvGet(db, `experiments_budget:${kB}`), JSON.stringify({ hours: 4 }), 'experiment budget carried to B');
  assert.ok(db.prepare('select 1 from exp_waits where key = ?').get(kB), 'exp_waits moved to B');
  assert.equal(JSON.parse((db.prepare('select info from exp_runs where id = ?').get('exp-1') as { info: string }).info).startedBy.session, kB, 'running experiment wakes B');
  assert.equal(JSON.parse((db.prepare('select data from bg_jobs where id = ?').get('job-1') as { data: string }).data).session, kB, 'active bg job reassigned to B');
  const bundleB = kvGet(db, `handoff_bundle:${kB}`);
  assert.ok(bundleB, 'handoff bundle id recorded in kv');

  // Chained handoff: B (codex:h-1) -> C (claude:h-2), verifying A's original request, files, pages, worktree & PR survive!
  const kC = await proto.handoff.call(m, kB, { agent: 'claude', prompt: 'Final polish.' });
  const promptC: string = created[1].opts.prompt;
  assert.ok(promptC.includes('Implement parser v2 on a branch'), 'chained handoff retains original request from A');
  assert.ok(promptC.includes('Finish the edge cases.'), 'chained handoff retains B prompt');
  assert.ok(promptC.includes('parser.ts'), 'chained handoff retains files changed in A');
  assert.ok(promptC.includes(`- ${page.id} · "Architecture Notes"`), 'chained handoff retains saved pages from A');
  const rowC = db.prepare('select worktree, pr from app_sessions where key = ?').get(kC) as { worktree: string | null; pr: string | null };
  assert.deepEqual(JSON.parse(rowC.worktree!), wt, 'chained handoff retains worktree');
  assert.deepEqual(JSON.parse(rowC.pr!), pr, 'chained handoff retains PR');

  // Chained handoff when A was deleted before B -> D: falls back to priorContext from B's handoff block!
  db.prepare('update app_sessions set handoff_from = null where key = ?').run(kB);
  summaries.delete('claude:a1');
  timelines.delete('claude:a1');
  const kD = await proto.handoff.call(m, kB, { agent: 'acp', acpAgent: CONSOLE_ID, prompt: 'Keep going without A.' });
  const promptD: string = created[2].opts.prompt;
  assert.ok(promptD.includes('Earlier carried-over context'), 'deleted ancestor falls back to prior handoff context');
  assert.ok(promptD.includes('Implement parser v2 on a branch'), 'deleted ancestor context still includes original request');

  for (const k of [kB, kC, kD]) {
    const bid = kvGet(db, `handoff_bundle:${k}`);
    if (bid) removeHandoffBundle(bid);
  }
  fs.rmSync(path.join(shotsDir, `${shotId}.webp`), { force: true });
  for (const sh of [...listSessionShots(db, kB), ...listSessionShots(db, kC), ...listSessionShots(db, kD)]) {
    fs.rmSync(path.join(shotsDir, `${sh.id}.webp`), { force: true });
  }
  fs.rmSync(tmp, { recursive: true, force: true });
});

for (const [name, fn] of tests) {
  await fn();
  passed++;
  console.log(`ok ${passed} - ${name}`);
}
console.log(`handoff: ${passed} checks passed`);
process.exit(0);
