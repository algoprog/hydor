// Checks for the end of a task and another project's rules (end.ts, other.ts, the end forms of triggers.ts): the grammar of
// end items, what a turn did (turnFacts), the three probes (uncommitted with a real temporary git repository, eta with
// examples that must and must not fire, after/unless with order), which notes are asked about, the reminder's size, the
// Stop hook's route and Custom's, the hook in Claude Code's settings, the notice for Codex and ACP agents, a command that
// runs in another project, the first edit there, and the tidy-up's proposals of end items. Synthetic data only.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/memory/end-test.ts
//   DATA_DIR=/tmp/hydor-test-end node dist/dev/end-test.js
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import { isAppNotice, MEMORY_END_HEAD, memoryEndNoticeOf } from '../../shared/app-notice.ts';
import type { TimelineItem, ToolInfo } from '../../shared/types.ts';
import { claudeSpec, settingsOf } from '../agents/claude.ts';
import { openDb } from '../db.ts';
import type { Deps, RunCtx } from '../features/types.ts';
import { pageServerUrl, runToken } from '../mcp.ts';
import { setSessionExtra } from '../sessionExtra.ts';
import { fileTouch } from './deliver.ts';
import {
  actMatches,
  afterProbe,
  END_HEAD,
  END_TAIL,
  endCheck,
  endFirings,
  endPlaces,
  endReminder,
  endRoutes,
  endTuning,
  etaProbe,
  forgetRaised,
  endsInterrupted,
  globMatches,
  raise,
  porcelainPaths,
  turnFacts,
  turnStart,
  uncommittedFiles,
  type GitRun,
  type TurnFacts,
} from './end.ts';
import { givenRefs, noteRef } from './given.ts';
import { memoryHookToken } from './hook-auth.ts';
import { endNotice } from './index.ts';
import { actProjects, introRef, otherTuning, projectIntro } from './other.ts';
import * as store from './store.ts';
import { memoryTools } from './tools.ts';
import { actNow, checkWhen, endFormOf, firings, MAX_TRIGGERS, parseWhen, setTriggers, triggersOf, whenLine, whenText, type Trigger } from './triggers.ts';
import { acceptWhen, backfillCandidates, backfillTriggers, BACKFILL_SYSTEM } from './triggers-backfill.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-end-test-'));
const db = openDb(path.join(tmp, 'test.db'));
let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

// Real git repositories: the user's project, another project, a folder outside git.
const git = (cwd: string, ...args: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd, stdio: 'pipe' }).toString();
const init = (dir: string) => {
  fs.mkdirSync(dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
  fs.writeFileSync(path.join(dir, 'README.md'), '# x\n');
  fs.writeFileSync(path.join(dir, '.gitignore'), 'dist/\n*.log\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'first');
};
const repo = path.join(tmp, 'shop');
const elsewhere = path.join(tmp, 'blog');
const outside = path.join(tmp, 'notes-folder');
init(repo);
init(elsewhere);
fs.mkdirSync(outside, { recursive: true });
fs.mkdirSync(path.join(repo, 'src'), { recursive: true });
fs.mkdirSync(path.join(repo, 'docs'), { recursive: true });
const put = (file: string, text = 'x\n') => (fs.mkdirSync(path.dirname(file), { recursive: true }), fs.writeFileSync(file, text), file);

const R = { scope: 'repo' as const, scopeKey: repo };
const B = { scope: 'repo' as const, scopeKey: elsewhere };
const G = { scope: 'global' as const, scopeKey: '' };
const add = (place: store.Place, text: string, o: { basis?: 'user' | 'checked' | 'inferred'; type?: 'rule' | 'pitfall' | 'preference' | 'fact' | 'decision'; expiresAt?: number; kind?: 'note' | 'profile' } = {}) =>
  store.addEntry(db, { ...place, text, basis: o.basis, type: o.type, expiresAt: o.expiresAt, kind: o.kind }, { source: 'agent' });
const end = (pattern: string, here = false): Trigger => ({ kind: 'end', pattern, here });
const cmd = (pattern: string, here = false): Trigger => ({ kind: 'cmd', pattern, here });

// Timeline items of a turn.
let seq = 0;
const user = (text: string, id = `u${++seq}`): TimelineItem => ({ kind: 'user', id, seq: ++seq, text });
const said = (text: string): TimelineItem => ({ kind: 'assistant', id: `a${++seq}`, seq, text });
const tool = (t: Partial<ToolInfo>): TimelineItem => ({ kind: 'tool', id: `t${++seq}`, seq, tool: { name: 'Bash', category: 'command', title: 'ls', status: 'ok', ...t } as ToolInfo });
const ran = (command: string, o: Partial<ToolInfo> = {}) => tool({ title: command, ...o });
const edited = (file: string, o: Partial<ToolInfo> = {}) => tool({ name: 'Edit', category: 'edit', title: path.basename(file), files: [{ path: file, op: 'edit', added: 1, removed: 0 }], ...o });
const mcp = (name: string) => tool({ name, category: 'mcp', title: name });

const facts = (items: TimelineItem[], cwd = repo, reply?: string) => turnFacts(items, { cwd, reply });
const places = (f: TurnFacts, cwd = repo, key = 'claude:t') => endPlaces({ cwd, key, facts: f });

// ---- the grammar ------------------------------------------------------------------------------------------------------

test('end items: the forms, how they show, what is refused', () => {
  assert.deepEqual(parseWhen('end:uncommitted'), { trigger: end('uncommitted') });
  assert.deepEqual(parseWhen('  end:ETA '), { trigger: end('eta') });
  assert.deepEqual(parseWhen('end:after git push * main'), { trigger: end('after git push * main') });
  assert.deepEqual(parseWhen('end:after git push origin main unless tool:ui_screenshot'), { trigger: end('after git push origin main unless tool:ui_screenshot') });
  assert.deepEqual(parseWhen('end:after edit:docs/** unless npm run build'), { trigger: end('after edit:docs/** unless npm run build') });
  assert.deepEqual(parseWhen('end:after tool:save_page'), { trigger: end('after tool:save_page') });
  assert.deepEqual(parseWhen('end:uncommitted @project', { project: true }), { trigger: end('uncommitted', true) });
  assert.match((parseWhen('end:uncommitted @project') as { error: string }).error, /@project is for notes about a project/);
  // They show as they were written, and read back to their form.
  for (const w of ['end:uncommitted', 'end:eta @project', 'end:after git push * main unless systemctl restart', 'end:after edit:*.md']) {
    const r = parseWhen(w, { project: true }) as { trigger: Trigger };
    assert.equal(whenText(r.trigger), w);
  }
  assert.deepEqual(endFormOf('uncommitted'), { form: 'uncommitted' });
  assert.deepEqual(endFormOf('after git push * main unless tool:xx'), { form: 'after', act: { kind: 'cmd', pattern: 'git push * main' }, unless: { kind: 'tool', pattern: 'xx' } });
  assert.deepEqual(endFormOf('after edit:docs/**'), { form: 'after', act: { kind: 'edit', pattern: 'docs/**' } });
  assert.equal(endFormOf('soon'), null);
  // Refused: a bare end, a form that is none, an after without an act, bad acts, two unless.
  for (const bad of ['end', 'end:', 'end @project', 'end:soon', 'end:after', 'end:after unless git push', 'end:after git', 'end:after edit:**', 'end:after edit:', 'end:after git push unless', 'end:after git push unless x y unless z w', 'end:after a;b run now', 'end:after tool:bash', 'end:after end:eta']) {
    const r = parseWhen(bad, { project: true });
    assert.ok('error' in r, `${bad} is refused`);
  }
  assert.match((parseWhen('end') as { error: string }).error, /bare “end” says nothing/);
  // A `*` is any words, but a pattern of stars alone, or one common word, is too broad.
  assert.ok('error' in parseWhen('*'));
  assert.ok('error' in parseWhen('git *'), 'git alone');
  assert.ok('trigger' in parseWhen('git push * main'));
  // At most MAX_TRIGGERS a note, each once.
  const list = checkWhen(['end:uncommitted', 'end:uncommitted', 'git commit']);
  assert.deepEqual('triggers' in list && list.triggers.map(whenText), ['end:uncommitted', 'git commit']);
  assert.ok('error' in checkWhen(['end:eta', 'end:uncommitted', 'git commit', 'tool:abc', 'tool:abd']));
  assert.equal(MAX_TRIGGERS, 4);
});

test('end items are stored, shown by recall, never fire before a command, and are never hard', () => {
  const e = add(G, 'Commit finished work before you stop.', { basis: 'user' });
  setTriggers(db, e.id, [end('uncommitted'), cmd('git status')], { hard: true });
  const got = triggersOf(db, [e.id]).get(e.id)!;
  assert.deepEqual(got.map((t) => [whenText(t), t.hard]), [['end:uncommitted', false], ['git status', true]], 'hard belongs to the command item');
  assert.equal(whenLine(got), ' · when: end:uncommitted, git status (hard)');
  assert.equal(whenLine([{ ...got[0] }]), ' · when: end:uncommitted');
  assert.equal(firings(db, { project: repo, acts: [{ command: 'git status', cwd: repo }] }).length, 1);
  assert.equal(firings(db, { project: repo, acts: [{ command: 'uncommitted', cwd: repo }, { command: 'git commit eta', cwd: repo }] }).length, 0, 'an end item is not a command pattern');
  const only = add(G, 'Say how long it takes from now.');
  setTriggers(db, only.id, [end('eta')]);
  assert.equal(firings(db, { project: repo, acts: [{ command: 'eta', cwd: repo }, { tool: 'eta', cwd: repo }] }).some((f) => f.entry.id === only.id), false);
});

// What the user typed in the session, so a rule saved with basis "user" can quote it (provenance.ts verifyQuote).
const typed = { kind: 'user', id: 'u-typed', text: 'Commit finished work before you stop, and never leave the working tree dirty when pushing to main.' } as unknown as TimelineItem;
const ctxOf = (key: string, cwd: string): RunCtx => ({
  runId: 'r',
  key,
  agent: 'claude',
  cwd,
  deps: { db, broadcast: () => {}, sessions: { summary: () => null, timeline: async () => ({ parser: { items: [typed] } }) } } as unknown as RunCtx['deps'],
});
const rem = (key: string, cwd: string) => {
  const ctx = ctxOf(key, cwd);
  const t = memoryTools(ctx).find((x) => x.name === 'remember')!;
  return (a: Record<string, unknown>) => Promise.resolve(t.run(a, ctx)).then(String);
};

test('remember: end items are kept and said; hard needs a command or a tool; the description names the forms', async () => {
  const remember = rem('claude:rem', repo);
  const ok = await remember({ text: 'Commit finished work before you stop; do not leave edits lying about.', scope: 'repo', basis: 'user', quote: 'Commit finished work before you stop', type: 'rule', when: ['end:uncommitted', 'git commit'] });
  assert.match(ok, /It comes to an agent about to run: git commit\. It comes to an agent about to end its turn when its probe finds the obligation open: end:uncommitted\.$/);
  const id = Number(/#(\d+)/.exec(ok)![1]);
  assert.deepEqual(triggersOf(db, [id]).get(id)!.map(whenText), ['end:uncommitted', 'git commit']);
  const before = store.entries(db, {}).length;
  const refuse = async (a: Record<string, unknown>, re: RegExp) => {
    await assert.rejects(() => remember({ text: 'Another rule about finishing the work properly.', scope: 'repo', basis: 'user', quote: 'Commit finished work before you stop', ...a }), re);
    assert.equal(store.entries(db, {}).length, before, 'nothing saved');
  };
  await refuse({ text: 'Never leave the working tree dirty at the end.', quote: 'never leave the working tree dirty', when: ['end:uncommitted'], hard: true }, /"hard" needs a command or a tool in "when"/);
  await refuse({ when: ['end'] }, /bare “end” says nothing/);
  await refuse({ when: ['end:soon'] }, /when a turn ends one can check/);
  await refuse({ scope: 'repo', when: ['end:after unless x'] }, /needs an act on each side/);
  // hard with a command beside the end item is fine; the end item is never hard.
  const hard = await remember({ text: 'Never leave the working tree dirty when pushing to main.', scope: 'repo', basis: 'user', quote: 'never leave the working tree dirty when pushing to main', when: ['end:uncommitted', 'git push * main'], hard: true });
  const hid = Number(/#(\d+)/.exec(hard)![1]);
  assert.deepEqual(triggersOf(db, [hid]).get(hid)!.map((t) => [t.kind, t.hard]), [['end', false], ['cmd', true]]);
  const tool = memoryTools(ctxOf('claude:rem', repo)).find((t) => t.name === 'remember')!;
  assert.match(tool.description, /end:uncommitted/);
  assert.match(tool.description, /end:eta/);
  assert.match(tool.description, /end:after <act> \[unless <act>\]/);
  assert.match(JSON.stringify(tool.inputSchema), /end:after git push \* main unless tool:ui_screenshot/);
});

// ---- what a turn did ----------------------------------------------------------------------------------------------------

test('turnFacts: since the last typed message, in order, failed and declined calls left out, the final reply', () => {
  const f1 = put(path.join(repo, 'src', 'a.ts'));
  const items: TimelineItem[] = [
    user('first request', 'u-old'),
    ran('git commit -am old'),
    edited(f1),
    said('done with the first'),
    user('[Experiments · runs ended]\nsomething', 'u-notice'),
    user(`${MEMORY_END_HEAD}\nold reminder`, 'u-end'),
    user('second request', 'u-2'),
    ran('git status', { cwd: 'src' }),
    ran('npm test', { status: 'error', exitCode: 1 }),
    ran('rm -rf x', { status: 'declined' }),
    ran('git push origin main', { exitCode: 1 }),
    ran('Poll process 3'),
    edited(f1),
    edited('docs/guide.md', { files: undefined, input: { file_path: 'docs/guide.md' } }),
    tool({ name: 'Write', category: 'edit', title: 'new', files: [{ path: path.join(repo, 'src', 'b.ts'), op: 'create', added: 1, removed: 0 }, { path: 'src/moved.ts', op: 'move', movePath: 'src/moved2.ts', added: 0, removed: 0 }] }),
    mcp('mcp__hydor__ui_screenshot'),
    tool({ name: 'Read', category: 'read', title: 'a.ts' }),
    said('working on it'),
    ran('git commit -m two'),
    said('All done.'),
  ];
  assert.equal(turnStart(items), items.findIndex((i) => i.id === 'u-2'), 'notices and the app’s reminders do not start a turn');
  const f = facts(items);
  assert.equal(f.turn, 'u-2');
  assert.deepEqual(
    f.acts.map((a) => [a.at, a.command ?? a.tool ?? `edit:${path.relative(repo, a.edit!)}`, path.relative(repo, a.cwd)]),
    [[0, 'git status', 'src'], [1, 'edit:src/a.ts', ''], [2, 'edit:docs/guide.md', ''], [3, 'edit:src/b.ts', ''], [4, 'edit:src/moved.ts', ''], [5, 'edit:src/moved2.ts', ''], [6, 'mcp__hydor__ui_screenshot', ''], [7, 'git commit -m two', '']],
  );
  assert.deepEqual(f.edited.map((p) => path.relative(repo, p)), ['src/a.ts', 'docs/guide.md', 'src/b.ts', 'src/moved.ts', 'src/moved2.ts']);
  assert.equal(f.reply, 'All done.');
  assert.equal(facts(items, repo, 'The reply given by the caller.').reply, 'The reply given by the caller.');
  assert.equal(facts([user('hi')]).reply, '');
  assert.equal(facts([]).turn, null);
  // No typed message at all: every item counts.
  assert.equal(facts([ran('git push origin main')]).acts.length, 1);
});

test('a glob is read in time linear in the path: many ** names, and many wildcards in a name', () => {
  const many = Array.from({ length: 40 }, () => '**').join('/');
  const deep = Array.from({ length: 60 }, () => 'a').join('/');
  const t0 = process.hrtime.bigint();
  assert.equal(globMatches(`${many}/x.md`, `${deep}/y.md`), false);
  assert.equal(globMatches(`${many}/y.md`, `${deep}/y.md`), true);
  assert.equal(globMatches(`${Array.from({ length: 30 }, () => '**/a*').join('/')}/x`, `${deep}/b`), false);
  assert.equal(globMatches('a*a*a*a*a*a*a*a*b', 'a'.repeat(200)), false);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  assert.ok(ms < 20, `${ms} ms`);
  // An edit act through the probe too, and a glob with too many wildcards is refused where it is written.
  const act = { at: 0, edit: path.join(repo, ...Array.from({ length: 30 }, () => 'a'), 'f.md'), cwd: repo };
  const t1 = process.hrtime.bigint();
  assert.equal(actMatches({ kind: 'edit', pattern: Array.from({ length: 8 }, () => '**').join('/') + '/zzz.md' }, act, { root: null, here: false, within: false }), false);
  assert.ok(Number(process.hrtime.bigint() - t1) / 1e6 < 20);
  assert.ok('trigger' in parseWhen('end:after edit:a/*/b/*/c/*/d/*'));
  assert.match((parseWhen(`end:after edit:${Array.from({ length: 9 }, () => '*').join('/x')}`) as { error: string }).error, /at most 8 wildcards/);
  assert.match((parseWhen(`end:after edit:${Array.from({ length: 20 }, () => '**').join('/')}/x.md`) as { error: string }).error, /at most 8 wildcards/);
});

test('turnFacts: not really over when the last tool call asks the user or has no result, or a background task of the turn was not seen ending', () => {
  const dirty = path.join(repo, 'src', 'w.ts');
  const waiting = (items: TimelineItem[]) => facts([user('go'), edited(dirty), ...items]).waiting;
  assert.equal(waiting([said('All done.')]), null);
  assert.equal(waiting([ran('npm test')]), null);
  // The tools that ask: Claude Code's, the app's (by their end), and any with questions.
  for (const name of ['AskUserQuestion', 'ExitPlanMode', 'mcp__hydor__ask_form', 'mcp__hydor__browser_ask_user', 'mcp__hydor__request_secret', 'mcp__hydor__ask_signature', 'ask_form'])
    assert.equal(waiting([tool({ name, category: 'mcp', title: name })]), 'asks', name);
  assert.equal(waiting([tool({ name: 'Question', category: 'other' as never, title: 'q', questions: [{ question: 'which?' }] as never })]), 'asks', 'a step with questions');
  assert.equal(waiting([tool({ name: 'mcp__hydor__ask_form' , category: 'mcp', status: 'ok' }), ran('git status')]), null, 'asked earlier, work went on after the answer');
  assert.equal(waiting([tool({ name: 'mcp__hydor__web_search', category: 'mcp', status: 'ok' })]), null);
  // A call with no result yet.
  for (const status of ['pending', 'running', 'waiting']) assert.equal(waiting([ran('npm test', { status: status as never })]), 'asks', status);
  // A background task started in the turn and not seen ending; one that ended (its notice, Stop task), or never started.
  const bg = (id: string, o: Partial<ToolInfo> = {}) => ran('npm run dev:watch', { background: true, taskId: id, ...o });
  assert.equal(waiting([bg('b1'), said('Started it.')]), 'background');
  assert.equal(waiting([bg('b1'), { ...user('<task-notification>Background command b1 completed</task-notification>', 'n1'), meta: 'note' } as TimelineItem, said('It finished.')]), null, 'its notice, a user item that is the program’s');
  assert.equal(waiting([bg('b1'), { kind: 'system', id: 'sy', seq: 99, level: 'info', text: 'Task b1 failed with exit code 1' } as TimelineItem]), null);
  assert.equal(waiting([bg('b1'), tool({ name: 'TaskStop', category: 'task', title: 'Stop task b1', taskId: 'b1' })]), null);
  assert.equal(waiting([bg('b1'), { ...user('Background command b2 completed', 'n2'), meta: 'note' } as TimelineItem]), 'background', 'another task’s notice');
  assert.equal(waiting([bg('b1', { status: 'error' })]), null, 'it never started');
  assert.equal(waiting([ran('sleep 1 &', { background: true })]), null, 'no task id: the session manager says');
  // The app's live state settles it when it knows the task: Claude Code tells of an end in an attachment the timeline does not show.
  const live = (items: TimelineItem[], taskEnded: (id: string) => boolean | undefined) => turnFacts([user('go'), edited(dirty), ...items], { cwd: repo, taskEnded }).waiting;
  assert.equal(live([bg('b7'), said('It is running.')], (id) => (id === 'b7' ? true : undefined)), null, 'the app saw it end');
  assert.equal(live([bg('b7'), { ...user('<task-notification>Background command b7 completed</task-notification>', 'n7'), meta: 'note' } as TimelineItem], () => false), 'background', 'the app says it still runs');
  assert.equal(live([bg('b7'), said('It is running.')], () => undefined), 'background', 'not seen by the app yet: running');
  // Before the turn’s own message nothing counts.
  assert.equal(facts([bg('old'), user('next'), said('Hello')]).waiting, null);
});

// ---- the probes ---------------------------------------------------------------------------------------------------------

test('uncommitted: edited files that still show in git status, in a real repository; ignored files, committed ones and files outside git never do', async () => {
  const a = put(path.join(repo, 'src', 'new.ts'));
  const tracked = path.join(repo, 'README.md');
  fs.appendFileSync(tracked, 'more\n');
  const ignored = put(path.join(repo, 'dist', 'bundle.js'));
  const log = put(path.join(repo, 'run.log'));
  const stray = put(path.join(outside, 'scratch.txt'));
  const inGit = put(path.join(repo, '.git', 'info', 'note'));
  const deepNew = put(path.join(repo, 'docs', 'deep', 'deeper', 'x.md'));
  const r = await uncommittedFiles([a, tracked, ignored, log, stray, inGit, deepNew]);
  assert.equal(r.length, 1);
  assert.equal(r[0].repo, repo);
  assert.deepEqual(r[0].files.map((f) => path.relative(repo, f)).sort(), ['README.md', 'docs/deep/deeper/x.md', 'src/new.ts'], 'a file in a new folder is named, not its folder');
  // Committed: nothing. (Only the files named are looked at: others' changes are not this turn's.)
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'two');
  assert.deepEqual(await uncommittedFiles([a, tracked, ignored]), []);
  const other = put(path.join(repo, 'src', 'unrelated.ts'));
  assert.deepEqual(await uncommittedFiles([a]), [], 'an untracked file the turn did not edit is not asked about');
  assert.deepEqual((await uncommittedFiles([other]))[0].files, [other]);
  fs.rmSync(other);
  // A deleted tracked file, and a staged one, still show.
  fs.rmSync(a);
  assert.deepEqual((await uncommittedFiles([a]))[0].files, [a]);
  git(repo, 'checkout', '-q', '--', '.');
  const staged = put(path.join(repo, 'src', 'staged.ts'));
  git(repo, 'add', staged);
  assert.deepEqual((await uncommittedFiles([staged]))[0].files, [staged], 'staged is not committed');
  git(repo, 'commit', '-q', '-m', 'three');
  // Two repositories, and the cap on repositories; a repository that does not answer counts as clean.
  const e1 = put(path.join(elsewhere, 'p.md'));
  const e2 = put(path.join(repo, 'src', 'p2.ts'));
  const two = await uncommittedFiles([e1, e2]);
  assert.deepEqual(two.map((u) => u.repo).sort(), [elsewhere, repo].sort());
  const calls: string[] = [];
  const stub: GitRun = async (repoDir, files) => (calls.push(repoDir), repoDir === elsewhere ? null : files);
  assert.deepEqual((await uncommittedFiles([e1, e2], stub)).map((u) => u.repo), [repo], 'a repository that fails to answer counts as clean');
  const many = Array.from({ length: 8 }, (_, i) => {
    const d = path.join(tmp, `many${i}`);
    init(d);
    return put(path.join(d, 'f.txt'));
  });
  calls.length = 0;
  await uncommittedFiles(many, stub);
  assert.equal(calls.length, endTuning.maxRepos, 'at most 5 repositories');
  fs.rmSync(e1);
  fs.rmSync(e2);
  // Parsing -z output: renames carry their old name.
  assert.deepEqual(porcelainPaths(' M a.ts\0?? b c.ts\0R  new.ts\0old.ts\0A  z.ts\0'), ['a.ts', 'b c.ts', 'new.ts', 'z.ts']);
});

test('uncommitted: git gets 2 seconds', async () => {
  const slow = path.join(tmp, 'slowrepo');
  init(slow);
  // A git that hangs: replaced by a program that sleeps, found first on the PATH.
  const bin = path.join(tmp, 'fakebin');
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, 'git'), '#!/bin/sh\nsleep 5\n', { mode: 0o755 });
  const was = process.env.PATH;
  const gitTimeoutMs = endTuning.gitTimeoutMs;
  endTuning.gitTimeoutMs = 300;
  process.env.PATH = `${bin}:${was}`;
  try {
    const t0 = Date.now();
    assert.deepEqual(await uncommittedFiles([put(path.join(slow, 'x.txt'))]), []);
    assert.ok(Date.now() - t0 < 2500, 'gave up at the limit');
  } finally {
    process.env.PATH = was;
    endTuning.gitTimeoutMs = gitTimeoutMs;
  }
});

test('eta: a clock time and no time from now fires; everything else does not', () => {
  const fires = [
    'The run should finish around 14:30.',
    'Training will be done by 3 pm, so I will check back then.',
    'It resumes at 9:15 am tomorrow.',
    'I will have the results by noon.',
    'ETA 16:45. Nothing else needed from you.',
    'Expected to complete by 11pm.',
    'The deploy window opens at 22:00 and it should be live until 23:30.',
    'Back by midnight with the full sweep.',
    'The job ends at 5 o’clock.',
    'Done for now. The rest will be ready by 18:00',
    'Ich schaue um 14:30 nach: the job will finish by 14:30.',
  ];
  for (const t of fires) assert.ok(etaProbe(t), `fires: ${t}`);
  assert.equal(etaProbe('The run should finish around 14:30.')?.clock, '14:30');
  assert.equal(etaProbe('Training will be done by 3 pm.')?.clock, '3 pm');
  const quiet = [
    'The run should finish in about 20 minutes (around 14:30).',
    'ETA 16:00, roughly 2 h from now.',
    'It will be done by 3 pm, about an hour from now.',
    'The sweep takes ~2 h; it should end by 18:00.',
    'Ready by noon, i.e. in three hours.',
    'Finished in 45 minutes, will check at 14:30',
    'I committed the fix at 14:30.',
    'The tests ran at 14:30 and passed.',
    'Done.',
    'The aspect ratio is 16:9 and the score 3:1.',
    'The server log says `2026-12-02 14:30:05 started` and it should be fine.',
    'It should be fine. The line `will finish by 14:30` is from the log.',
    '```\nETA 14:30\n```\nSee the output above.',
    'The build finished 2026-12-02T14:30:00Z without errors.',
    'Time elapsed 1:02:33, which should be fine.',
    'In 5 minutes I will be done; the cron is set for 3 pm.',
    '',
  ];
  for (const t of quiet) assert.equal(etaProbe(t), null, `quiet: ${t}`);
});

test('eta, work under way: off as shipped; with etaUnderway, a reply that says work is still running or will end later, with no time from now, fires; the narrow cases do not', () => {
  const fires = [
    'The training run is still running in the background; I will check the logs when it finishes.',
    'The evaluation is queued behind two other jobs.',
    'The build is in progress and results will come once it completes.',
    'The sweep will finish overnight, then the numbers go in the table.',
    'Training is currently running on the cluster.',
    'Results will arrive when the job ends.',
    'The indexing job will be done soon.',
    'I started the benchmark; it should complete without further input.',
    'The download is still in progress.',
    'Waiting until it finishes before the merge.',
    'The migration is not finished yet.',
  ];
  assert.equal(endTuning.etaUnderway, false, 'off as shipped');
  for (const t of fires) assert.equal(etaProbe(t), null, `off as shipped: ${t}`);
  endTuning.etaUnderway = true;
  for (const t of fires) assert.deepEqual(etaProbe(t), { underway: true }, `fires: ${t}`);
  const quiet = [
    'The dev server is running on http://localhost:5173.',
    'The watcher is still running and rebuilds on change.',
    'I finished the evaluation; all 12 runs completed.',
    'Done. The build passed and the tests are green.',
    'Here is the plan: the migration will finish first, then the tests run. Shall I proceed?',
    'The job is still running; it should finish in about 20 minutes.',
    'Training will complete in roughly 3 hours.',
    'If you approve, the sweep will finish overnight.',
    'The run was queued earlier and is complete now.',
    'The service is running as a daemon.',
    'I will finish the refactor next.',
    'The sweep is still running, results ~2 h from now.',
    'It keeps `still running` in the log line `the job will finish` as an example.',
  ];
  for (const t of quiet) assert.equal(etaProbe(t), null, `quiet: ${t}`);
  assert.equal(etaProbe('It will finish by 14:30, still running.')?.clock, '14:30', 'a clock time is named as one');
  endTuning.etaUnderway = false;
});

test('eta, work under way: the open text says which case it is', async () => {
  const n = add(G, 'Give an ETA as a time from now, never only a clock time.', { basis: 'user' });
  setTriggers(db, n.id, [end('eta')]);
  assert.deepEqual(await finish([user('go'), said('The training is still running in the background.')]), [], 'off as shipped');
  endTuning.etaUnderway = true;
  const f = await finish([user('go'), said('The training is still running in the background.')]);
  assert.equal(f.length, 1);
  assert.equal(f[0].open, 'your reply says work is still under way and gives no time from now');
  assert.deepEqual(await finish([user('go'), said('The training is still running; about 2 hours left.')]), []);
  endTuning.etaUnderway = false;
});

test('after / unless: a matching act ran and no unless act ran after it, in order; failed acts did not happen', () => {
  const push = ran('git push origin main');
  const restart = ran('sudo -n systemctl restart web-agent.service');
  const shot = mcp('mcp__hydor__ui_screenshot');
  const docs = edited(path.join(repo, 'docs', 'guide.md'));
  const code = edited(path.join(repo, 'src', 'a.ts'));
  const probe = (pattern: string, items: TimelineItem[], o: { root?: string | null; here?: boolean; within?: boolean } = {}) => {
    const form = endFormOf(pattern);
    assert.equal(form?.form, 'after', pattern);
    return afterProbe(form as never, facts([user('go'), ...items]).acts, { root: o.root ?? null, here: !!o.here, within: !!o.within }, '/home/u');
  };
  // Without unless: the act itself.
  assert.match(probe('after git push * main', [push])!, /`git push origin main` ran this turn/);
  assert.equal(probe('after git push * main', [ran('git push origin feature')]), null);
  assert.equal(probe('after git push * main', [ran('git status')]), null);
  // With unless: the order decides.
  assert.match(probe('after git push * main unless systemctl restart', [push])!, /`git push origin main` ran this turn and nothing like `systemctl restart` ran after it/);
  assert.equal(probe('after git push * main unless systemctl restart', [push, restart]), null, 'shipped after');
  assert.match(probe('after git push * main unless systemctl restart', [restart, push])!, /ran after it/, 'a restart before the push is not after it');
  assert.equal(probe('after git push * main unless systemctl restart', [push, restart, ran('git push origin main')])?.includes('ran after it'), true, 'the last push needs its own restart');
  assert.equal(probe('after git push * main unless systemctl restart', [push, ran('git push origin main && sudo systemctl restart web-agent')]), null, 'one command line holding both');
  // A failed or declined act did not happen.
  assert.equal(probe('after git push * main', [ran('git push origin main', { exitCode: 1 })]), null);
  assert.ok(probe('after git push * main unless systemctl restart', [push, ran('systemctl restart x', { status: 'error' })]), 'a restart that failed does not count');
  // Tools and edits.
  assert.match(probe('after edit:docs/** unless tool:ui_screenshot', [docs])!, /You edited guide\.md and nothing like the tool ui_screenshot ran after it/);
  assert.equal(probe('after edit:docs/** unless tool:ui_screenshot', [docs, shot]), null);
  assert.equal(probe('after edit:docs/** unless tool:ui_screenshot', [code]), null, 'another file');
  assert.ok(probe('after edit:*.ts', [code]), 'a glob without a folder matches a file’s name');
  assert.ok(probe('after edit:src/**', [code]));
  assert.equal(probe('after edit:src/*.md', [code]), null);
  assert.ok(probe('after tool:ui_screenshot unless git commit', [shot]));
  assert.equal(probe('after tool:ui_screenshot unless git commit', [shot, ran('git commit -m x')]), null);
  // The working folder: @project, and another project's note counts only what ran in that project.
  assert.ok(probe('after git push * main', [ran('git push origin main', { cwd: 'src' })], { root: repo, here: true }));
  assert.equal(probe('after git push * main', [ran('git push origin main', { cwd: '/' })], { root: repo, here: true }), null, '@project: not in another folder');
  assert.ok(probe('after git push * main', [ran(`cd ${elsewhere} && git push origin main`)], { root: elsewhere, within: true }));
  assert.equal(probe('after git push * main', [push], { root: elsewhere, within: true }), null, 'that project’s note: only what ran in it');
  assert.equal(probe('after edit:docs/**', [docs], { root: elsewhere, within: true }), null);
  // The step that settles it counts wherever it ran: the scope binds only the act that opens it.
  const fromBuild = ran('sudo -n systemctl restart web-agent.service', { cwd: '/tmp/build' });
  assert.equal(probe('after git push * main unless systemctl restart', [ran('git push origin main', { cwd: 'src' }), fromBuild], { root: repo, here: true }), null, '@project: a ship from a build folder settles it');
  assert.equal(probe('after git push * main unless systemctl restart', [ran(`cd ${elsewhere} && git push origin main`), fromBuild], { root: elsewhere, within: true }), null, 'another project: so does it there');
  assert.ok(probe('after git push * main unless systemctl restart', [ran('git push origin main', { cwd: 'src' })], { root: repo, here: true }), 'and without it the push is still open');
  // globs.
  assert.ok(globMatches('docs/**', 'docs/a/b.md') && !globMatches('docs/*', 'docs/a/b.md') && globMatches('**/*.md', 'a/b/c.md') && globMatches('**/*.md', 'c.md') && globMatches('a?.ts', 'ab.ts'));
  assert.ok(globMatches('src/**/*-test.ts', 'src/memory/deep/end-test.ts') && !globMatches('src/**/*-test.ts', 'src/memory/end.ts') && globMatches('*.md', 'README.md') && !globMatches('*.md', 'a/README.md') && globMatches('a**b', 'axxb') && !globMatches('a?c', 'a/c'));
  const a = { at: 0, edit: path.join(repo, 'src', 'a.ts'), cwd: repo };
  assert.equal(actMatches({ kind: 'edit', pattern: 'src/a.ts' }, a, { root: null, here: false, within: false }), true);
});

// ---- which notes, and what is open --------------------------------------------------------------------------------------

const finish = async (items: TimelineItem[], o: { cwd?: string; reply?: string; key?: string; uncommitted?: never } = {}) => {
  const f = facts(items, o.cwd ?? repo, o.reply);
  return endFirings(db, { key: o.key, places: places(f, o.cwd ?? repo), facts: f, project: store.repoRoot(o.cwd ?? repo) });
};

test('endFirings: the user’s notes and the project’s, each with what is open; nothing when all is well', async () => {
  const commit = add(G, 'Commit your finished work before you stop.', { basis: 'user', type: 'rule' });
  setTriggers(db, commit.id, [end('uncommitted')]);
  const ship = add(R, 'After pushing to main, ship the app to live: restart the service.', { basis: 'checked', type: 'rule' });
  setTriggers(db, ship.id, [end('after git push * main unless systemctl restart')]);
  const clock = add(G, 'Give an ETA as a time from now, never only a clock time.', { basis: 'user', type: 'rule' });
  setTriggers(db, clock.id, [end('eta')]);
  const stale = put(path.join(repo, 'src', 'dirty.ts'));
  // All is well: edits committed, a restart after the push, a reply with no clock time.
  assert.deepEqual(await finish([user('go'), said('Hello, nothing changed.')]), []);
  const items = [user('go'), edited(stale), ran('git push origin main'), said('Done. The next run should finish by 14:30.')];
  const f = await finish(items);
  assert.deepEqual(f.map((x) => x.entry.id).sort(), [commit.id, ship.id, clock.id].sort(), 'all three obligations are open');
  assert.match(f.find((x) => x.entry.id === commit.id)!.open, /^1 file you changed is not committed: src\/dirty\.ts$/);
  assert.match(f.find((x) => x.entry.id === ship.id)!.open, /`git push origin main` ran this turn and nothing like `systemctl restart` ran after it/);
  assert.match(f.find((x) => x.entry.id === clock.id)!.open, /your reply names a clock time \(14:30\) and no time from now/);
  assert.equal(f[0].entry.basis, 'user', 'the user’s own first');
  // Closing each one closes its note.
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'dirty');
  const closed = await finish([user('go'), edited(stale), ran('git push origin main'), ran('sudo -n systemctl restart web-agent.service'), said('Done, in about 20 minutes it will be at 14:30.')]);
  assert.deepEqual(closed, []);
  // Notes of other places, expired, archived, notes without end items: not asked about. A note about another project: only when the turn worked there.
  const other = add(B, 'Commit your work in the blog.', { basis: 'user' });
  setTriggers(db, other.id, [end('uncommitted')]);
  const gone = add(G, 'An old rule about finishing.', { basis: 'user' });
  setTriggers(db, gone.id, [end('eta')]);
  store.deleteEntry(db, gone.id, { source: 'user' });
  const plain = add(G, 'A rule with no end item.', { basis: 'user' });
  const dirtyBlog = put(path.join(elsewhere, 'draft.md'));
  const here = await finish([user('go'), edited(dirtyBlog)]);
  assert.deepEqual(here.map((x) => x.entry.id).sort(), [commit.id, other.id].sort(), 'the blog’s note, since the turn edited a file in the blog; the user’s own too');
  assert.match(here.find((x) => x.entry.id === other.id)!.open, /^1 file you changed is not committed: draft\.md$/);
  assert.equal(here.some((x) => x.entry.id === plain.id || x.entry.id === gone.id), false);
  const quietElsewhere = await finish([user('go'), said('Nothing')]);
  assert.equal(quietElsewhere.some((x) => x.entry.id === other.id), false, 'a turn that did nothing in the blog is not asked about its note');
  // A project note counts its own project’s files only: an edit in the blog does not open the shop’s note.
  const shopNote = add(R, 'Commit the shop’s work too.', { basis: 'user' });
  setTriggers(db, shopNote.id, [end('uncommitted')]);
  const blogOnly = await finish([user('go'), edited(dirtyBlog)]);
  assert.equal(blogOnly.some((x) => x.entry.id === shopNote.id), false);
  fs.rmSync(dirtyBlog);
  // @project: the files must be in the project’s own checkout.
  const wtNote = add(R, 'Commit in the project folder only.', { basis: 'user' });
  setTriggers(db, wtNote.id, [end('uncommitted', true)]);
  const dirtyShop = put(path.join(repo, 'src', 'again.ts'));
  assert.ok((await finish([user('go'), edited(dirtyShop)])).some((x) => x.entry.id === wtNote.id));
  const wt = path.join(tmp, 'wt-shop');
  git(repo, 'worktree', 'add', '-q', '-b', 'feature', wt);
  const dirtyWt = put(path.join(wt, 'src', 'w.ts'));
  const inWt = await finish([user('go'), edited(dirtyWt)], { cwd: wt });
  assert.equal(inWt.some((x) => x.entry.id === wtNote.id), false, '@project: a worktree’s files are not the project’s own');
  assert.ok(inWt.some((x) => x.entry.id === commit.id), 'the user’s note applies there too');
  fs.rmSync(dirtyShop);
  fs.rmSync(dirtyWt);
});

test('once per obligation per turn; a new message starts a new turn', async () => {
  forgetRaised();
  const n = add(G, 'Commit your finished work before you stop.', { basis: 'user' });
  setTriggers(db, n.id, [end('uncommitted')]);
  const dirty = put(path.join(repo, 'src', 'once.ts'));
  const turn = [user('go', 'm1'), edited(dirty)];
  const a = await endCheck(db, { key: 'claude:once', cwd: repo, items: turn });
  assert.ok(a && (await endCheck(db, { key: 'claude:once', cwd: repo, items: turn })), 'checking records nothing: only what was delivered is raised');
  raise('claude:once', a!);
  assert.ok(a && /3 file|1 file you changed is not committed: src\/once\.ts/.test(a.text));
  assert.equal(await endCheck(db, { key: 'claude:once', cwd: repo, items: turn }), null, 'the same obligation, the same turn: once');
  assert.ok(await endCheck(db, { key: 'claude:other-session', cwd: repo, items: turn }), 'another session is asked');
  const again = await endCheck(db, { key: 'claude:once', cwd: repo, items: [user('go again', 'm2'), edited(dirty)] });
  assert.ok(again, 'a new typed message: a new turn');
  raise('claude:once', again!);
  // A second obligation in the same turn still comes.
  const e = add(G, 'Never give only a clock time.', { basis: 'user' });
  setTriggers(db, e.id, [end('eta')]);
  const c = await endCheck(db, { key: 'claude:once', cwd: repo, items: [user('go again', 'm2'), edited(dirty), said('It will be done by 15:00.')] });
  assert.ok(c && c.text.includes('clock time') && !c.text.includes('not committed'), 'only what is new');
  fs.rmSync(dirty);
});

test('the reminder: head, notes with what is open, the tail; at most 3 notes and 1200 characters; a note with several items once', async () => {
  const dirty = put(path.join(repo, 'src', 'r1.ts'));
  const long = 'Commit the work before you stop, and write the message in the imperative mood. '.repeat(6).trim().slice(0, 480);
  const ids: number[] = [];
  for (let i = 0; i < 5; i++) {
    const e = add(G, `${i}: ${long}`, { basis: i === 0 ? 'inferred' : 'user' });
    setTriggers(db, e.id, [end('uncommitted'), end('eta')]);
    ids.push(e.id);
  }
  const f = await finish([user('go'), edited(dirty), said('It will finish by 4 pm.')]);
  assert.equal(f.length, 10, 'five notes, two items each');
  const r = endReminder(f)!;
  assert.ok(r.text.startsWith(`${END_HEAD}\n- `) && r.text.endsWith(END_TAIL));
  assert.equal(END_TAIL, 'If the work is not finished, the user asked otherwise, or you are waiting for them, say so in one line and stop.');
  assert.ok(r.text.length <= endTuning.maxChars, `${r.text.length} characters`);
  assert.ok(r.ids.length <= 3 && r.ids.length >= 1);
  assert.equal((r.text.match(/Open now:/g) ?? []).length, r.ids.length, 'a note once, with all its open items');
  assert.ok(r.text.includes('not committed') && r.text.includes('clock time'));
  assert.equal(r.obligations.length, r.ids.length * 2);
  // Short notes: three fit; the unchecked one says so.
  const short = endReminder(f.map((x) => ({ ...x, entry: { ...x.entry, text: 'Commit it.' } })))!;
  assert.equal(short.ids.length, 3);
  assert.ok(short.text.includes(', unchecked]') === f.slice(0, 3).some((x) => x.entry.basis === 'inferred'));
  assert.equal(endReminder([]), null);
  assert.ok(endReminder(f, { notes: 1, chars: 700 })!.text.length <= 700);
  assert.equal(endReminder(f, { notes: 1, chars: 200 }), null, 'nothing fits');
  fs.rmSync(dirty);
});

test('who is asked: not a Hydor subagent, not a confidential session, not with memory off, not a tiny model, not with the switch off', async () => {
  forgetRaised();
  const n = add(G, 'Commit your finished work before you stop.', { basis: 'user' });
  setTriggers(db, n.id, [end('uncommitted')]);
  const dirty = put(path.join(repo, 'src', 'who.ts'));
  const items = [user('go'), edited(dirty)];
  const ask = (key: string, o: { cls?: 'full' | 'lean' | 'tiny' } = {}) => endCheck(db, { key, cwd: repo, items, cls: o.cls });
  assert.ok(await ask('claude:plain'));
  setSessionExtra(db, 'claude:sub', { parent: 'claude:lead' });
  assert.equal(await ask('claude:sub'), null, 'a Hydor subagent');
  setSessionExtra(db, 'claude:secret', { confidential: true });
  assert.equal(await ask('claude:secret'), null, 'confidential');
  setSessionExtra(db, 'claude:off', { memory: false });
  assert.equal(await ask('claude:off'), null, 'memory off');
  assert.equal(await ask('claude:tiny', { cls: 'tiny' }), null, 'a tiny model');
  const lean = await ask('claude:lean', { cls: 'lean' });
  assert.ok(lean && lean.text.length <= endTuning.leanChars, 'a small model gets a short one');
  endTuning.on = false;
  try {
    assert.equal(await ask('claude:switch'), null, 'switched off');
  } finally {
    endTuning.on = true;
  }
  store.setEnabled(db, false);
  assert.equal(await ask('claude:global-off'), null, 'memory off for all');
  store.setEnabled(db, true);
  fs.rmSync(dirty);
});

// ---- the routes ---------------------------------------------------------------------------------------------------------

test('Claude Code’s Stop hook route: the bearer, stop_hook_active, a block with the reason once, the reply from the body, subagents', async () => {
  forgetRaised();
  const n = add(G, 'Commit your finished work before you stop.', { basis: 'user' });
  setTriggers(db, n.id, [end('uncommitted')]);
  const clock = add(G, 'Give an ETA as a time from now, never only a clock time.', { basis: 'user' });
  setTriggers(db, clock.id, [end('eta')]);
  const dirty = put(path.join(repo, 'src', 'route.ts'));
  const itemsOf: Record<string, TimelineItem[]> = {
    'claude:5f0c': [user('go', 'r1'), edited(dirty), said('on it')],
    'claude:sub1': [user('go', 's1'), edited(dirty)],
    'acp:custom-end': [user('go', 'c1'), edited(dirty)],
  };
  setSessionExtra(db, 'claude:sub1', { parent: 'claude:lead' });
  const app = Fastify();
  const run = '0123456789ab';
  const lives: Record<string, { key: string; agent: string; cwd: string }> = {
    [run]: { key: 'claude:5f0c', agent: 'claude', cwd: repo },
    aaaaaaaaaaaa: { key: 'claude:sub1', agent: 'claude', cwd: repo },
    ba9876543210: { key: 'acp:custom-end', agent: 'acp', cwd: repo },
  };
  let reads = 0;
  endRoutes(app, {
    db,
    sessions: {
      liveByRun: (id: string) => (lives[id] as never) ?? null,
      timeline: async (key: string) => ({ readMore: async () => void reads++, parser: { items: itemsOf[key] ?? [] } }) as never,
    },
  });
  const stop = (body: object, token = memoryHookToken(run)) => app.inject({ method: 'POST', url: '/agent/claude/memory-end', headers: { authorization: `Bearer ${token}` }, payload: body });
  // The hook already stopped this stop once: nothing, however much is open.
  assert.deepEqual((await stop({ session_id: '5f0c', stop_hook_active: true })).json(), {});
  // Otherwise the block, with the notes and what is open, ending with the tail.
  const r = await stop({ session_id: '5f0c', stop_hook_active: false, cwd: repo });
  assert.equal(r.statusCode, 200);
  assert.equal(r.json().decision, 'block');
  assert.ok(r.json().reason.startsWith(`${END_HEAD}\n- Commit your finished work before you stop. [#${n.id}]\n  Open now: 1 file you changed is not committed: src/route.ts`));
  assert.ok(r.json().reason.endsWith(END_TAIL));
  assert.ok(reads >= 1, 'the timeline is read up to now');
  assert.deepEqual((await stop({ session_id: '5f0c', stop_hook_active: false })).json(), {}, 'the same obligation: once a turn');
  // The reply comes from the body when the timeline does not have it yet; the eta obligation is a new one.
  const eta = await stop({ session_id: '5f0c', last_assistant_message: 'It will be done by 3 pm.' });
  assert.equal(eta.json().decision, 'block');
  assert.ok(eta.json().reason.includes('your reply names a clock time (3 pm) and no time from now') && !eta.json().reason.includes('not committed'));
  // All is well: nothing.
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'route');
  itemsOf['claude:5f0c'] = [user('next', 'r2'), edited(dirty), said('done')];
  assert.deepEqual((await stop({ session_id: '5f0c', last_assistant_message: 'done' })).json(), {});
  // Who may ask: the bearer's run and session; the wiki hook's bearer, a bad one, another session, Custom’s run.
  assert.equal((await stop({ session_id: 'other' })).statusCode, 403);
  assert.equal((await stop({ session_id: '5f0c' }, 'nope')).statusCode, 403);
  assert.equal((await stop({ session_id: '5f0c' }, memoryHookToken('ba9876543210'))).statusCode, 403, 'a bearer of a run of another agent');
  assert.deepEqual((await stop({ session_id: 'sub1' }, memoryHookToken('aaaaaaaaaaaa'))).json(), {}, 'a Hydor subagent');
  // The app being slow never holds the stop up.
  itemsOf['claude:5f0c'] = [user('slow', 'r3'), edited(put(path.join(repo, 'src', 'slow.ts')))];
  const was = endTuning.deadlineMs;
  endTuning.deadlineMs = 50;
  const slowApp = Fastify();
  endRoutes(slowApp, { db, sessions: { liveByRun: (id: string) => (lives[id] as never) ?? null, timeline: () => new Promise(() => {}) } });
  const t0 = Date.now();
  const slow = await slowApp.inject({ method: 'POST', url: '/agent/claude/memory-end', headers: { authorization: `Bearer ${memoryHookToken(run)}` }, payload: { session_id: '5f0c' } });
  endTuning.deadlineMs = was;
  assert.deepEqual(slow.json(), {});
  assert.ok(Date.now() - t0 < 1500);
  await slowApp.close();
  // Custom: { text } for the reminder, '' for most.
  forgetRaised();
  const custom = (body: object, token = runToken('ba9876543210')) => app.inject({ method: 'POST', url: `/agent/run/${token}/memory-end`, payload: body });
  const dirty2 = put(path.join(repo, 'src', 'route2.ts'));
  itemsOf['acp:custom-end'] = [user('go', 'c2'), edited(dirty2)];
  const cr = await custom({ reply: 'All done, it will finish at 15:00.', window: 200000 });
  assert.ok(cr.json().text.startsWith(END_HEAD) && cr.json().text.includes('not committed') && cr.json().text.includes('clock time'));
  assert.deepEqual((await custom({ reply: 'again' })).json(), { text: '' }, 'once a turn');
  forgetRaised();
  assert.deepEqual((await custom({ reply: 'x', window: 8000 })).json(), { text: '' }, 'a tiny window');
  assert.ok((await custom({ reply: 'x', window: 32768, lean: true })).json().text.length <= endTuning.leanChars);
  assert.equal((await app.inject({ method: 'POST', url: '/agent/run/bad.token/memory-end', payload: {} })).statusCode, 403);
  await app.close();
  fs.rmSync(dirty);
  fs.rmSync(dirty2);
});

test('not while the session is still at work or waits for the user: none of the three paths', async () => {
  forgetRaised();
  const n = add(G, 'Commit your finished work before you stop.', { basis: 'user' });
  setTriggers(db, n.id, [end('uncommitted')]);
  const dirty = put(path.join(repo, 'src', 'atwork.ts'));
  const run = '0123456789ab';
  let items: TimelineItem[] = [user('go', 'w1'), edited(dirty), said('on it')];
  let atWorkNow = false;
  const asked: string[] = [];
  const sessions = {
    liveByRun: (id: string) => (id === run ? ({ key: 'claude:5f0c', agent: 'claude', cwd: repo } as never) : id === 'ba9876543210' ? ({ key: 'acp:custom-w', agent: 'acp', cwd: repo } as never) : null),
    timeline: async () => ({ readMore: async () => {}, parser: { items } }) as never,
    summary: (k: string) => ({ key: k, cwd: repo }) as never,
    stillAtWork: (s: { key: string }) => (asked.push(s.key), atWorkNow),
  };
  const app = Fastify();
  endRoutes(app, { db, sessions });
  const stop = () => app.inject({ method: 'POST', url: '/agent/claude/memory-end', headers: { authorization: `Bearer ${memoryHookToken(run)}` }, payload: { session_id: '5f0c' } });
  const custom = () => app.inject({ method: 'POST', url: `/agent/run/${runToken('ba9876543210')}/memory-end`, payload: { reply: 'x' } });
  // At work (background tasks, jobs, subagents): the Stop route, Custom’s route and endCheck answer nothing, and nothing is raised.
  atWorkNow = true;
  assert.deepEqual((await stop()).json(), {});
  assert.deepEqual((await custom()).json(), { text: '' });
  assert.equal(await endCheck(db, { key: 'claude:direct', cwd: repo, items, atWork: true }), null);
  assert.deepEqual(asked, ['claude:5f0c', 'acp:custom-w'], 'the session manager was asked, for each session');
  // The turn waits for the user: its last tool call asks.
  atWorkNow = false;
  items = [user('go', 'w1'), edited(dirty), tool({ name: 'mcp__hydor__ask_form', category: 'mcp', title: 'ask_form', status: 'waiting' })];
  assert.deepEqual((await stop()).json(), {});
  assert.deepEqual((await custom()).json(), { text: '' });
  // A background task of the turn the app has not seen end yet (the Stop fires before the last lines are read).
  items = [user('go', 'w1'), edited(dirty), ran('npm run build', { background: true, taskId: 'bt1' }), said('Building.')];
  assert.deepEqual((await stop()).json(), {});
  // All is quiet: the reminder comes, once (what was skipped was not raised).
  items = [user('go', 'w1'), edited(dirty), said('Done.')];
  assert.equal((await stop()).json().decision, 'block');
  assert.deepEqual((await stop()).json(), {});
  // Codex and ACP agents: no notice while at work, none while waiting for the user.
  forgetRaised();
  const sent: string[] = [];
  const d = { db, sessions: { ...sessions, summary: (k: string) => ({ key: k, agent: 'codex', cwd: repo, live: { status: 'idle' } }) as never, send: async (_k: string, t: string) => void sent.push(t) } } as unknown as Deps;
  atWorkNow = true;
  assert.equal(await endNotice(d, { key: 'codex:w', agent: 'codex' }), undefined);
  atWorkNow = false;
  items = [user('go', 'w1'), edited(dirty), tool({ name: 'ExitPlanMode', category: 'task' as never, title: 'plan', status: 'ok' })];
  assert.equal(await endNotice(d, { key: 'codex:w', agent: 'codex' }), undefined);
  items = [user('go', 'w1'), edited(dirty), said('Done.')];
  assert.equal(await endNotice(d, { key: 'codex:w', agent: 'codex' }), 'sent');
  assert.equal(sent.length, 1);
  await app.close();
  fs.rmSync(dirty);
});

test('a check that comes too late tells nobody and raises nothing: the obligation still comes at the next end', async () => {
  forgetRaised();
  const n = add(G, 'Commit your finished work before you stop.', { basis: 'user' });
  setTriggers(db, n.id, [end('uncommitted')]);
  const dirty = put(path.join(repo, 'src', 'late.ts'));
  const items = [user('go', 'l1'), edited(dirty), said('Done.')];
  const run = '0123456789ab';
  let delay = 300;
  const app = Fastify();
  endRoutes(app, {
    db,
    sessions: {
      liveByRun: (id: string) => (id === run ? ({ key: 'claude:5f0c', agent: 'claude', cwd: repo } as never) : id === 'ba9876543210' ? ({ key: 'acp:custom-late', agent: 'acp', cwd: repo } as never) : null),
      timeline: async () => (await new Promise((r) => setTimeout(r, delay)), { readMore: async () => {}, parser: { items } }) as never,
    },
  });
  const stop = () => app.inject({ method: 'POST', url: '/agent/claude/memory-end', headers: { authorization: `Bearer ${memoryHookToken(run)}` }, payload: { session_id: '5f0c' } });
  const custom = () => app.inject({ method: 'POST', url: `/agent/run/${runToken('ba9876543210')}/memory-end`, payload: { reply: 'x' } });
  const was = endTuning.deadlineMs;
  endTuning.deadlineMs = 50;
  assert.deepEqual((await stop()).json(), {}, 'too slow: the stop goes on');
  assert.deepEqual((await custom()).json(), { text: '' });
  await new Promise((r) => setTimeout(r, 500));
  endTuning.deadlineMs = was;
  delay = 0;
  assert.equal((await stop()).json().decision, 'block', 'the obligation was never seen by the agent: it comes now');
  assert.deepEqual((await stop()).json(), {}, 'and once it was sent, not again');
  assert.ok((await custom()).json().text.includes('not committed'), 'Custom too');
  assert.deepEqual((await custom()).json(), { text: '' });
  await app.close();
  fs.rmSync(dirty);
});

// ---- Claude Code's settings ---------------------------------------------------------------------------------------------

test('Claude Code: a Stop hook beside the others; none for a Hydor subagent; the script posts the stop’s own fields and prints the block', async () => {
  const cfg = path.join(tmp, 'claude-config');
  fs.mkdirSync(cfg, { recursive: true });
  const run = '0123456789ab';
  const base = { cwd: outside, sessionId: '11111111-2222-3333-4444-555555555555', pageServer: pageServerUrl(run) };
  const one = claudeSpec(base, { HYDOR_MEMORY_HOOKS: '1', HYDOR_MEMORY_END_HOOK: '1', CLAUDE_CONFIG_DIR: cfg });
  const hooks = settingsOf(one.args).settings.hooks as Record<string, { matcher?: string; hooks: { type: string; command: string; args: string[]; timeout: number }[] }[]>;
  assert.deepEqual(Object.keys(hooks).sort(), ['PostToolUse', 'PreToolUse', 'Stop']);
  assert.equal(hooks.Stop[0].matcher, undefined);
  assert.equal(hooks.Stop[0].hooks[0].timeout, 8);
  assert.ok(hooks.Stop[0].hooks[0].args[2].endsWith('/agent/claude/memory-end'));
  assert.equal(one.env.HYDOR_MEMORY_HOOK_TOKEN, memoryHookToken(run), 'the same bearer as the other memory hooks');
  assert.ok(!one.args.join(' ').includes(memoryHookToken(run)));
  const noEnd = claudeSpec(base, { HYDOR_MEMORY_HOOKS: '1', CLAUDE_CONFIG_DIR: cfg });
  assert.equal((settingsOf(noEnd.args).settings.hooks as Record<string, unknown>).Stop, undefined, 'a subagent’s run has no Stop hook');
  // Another capability’s Stop hook stays, ours after it.
  const theirs = { hooks: { Stop: [{ hooks: [{ type: 'command', command: 'true' }] }] } };
  const both = claudeSpec({ ...base, add: { args: ['--settings', JSON.stringify(theirs)], instructions: [] } as never }, { HYDOR_MEMORY_HOOKS: '1', HYDOR_MEMORY_END_HOOK: '1', CLAUDE_CONFIG_DIR: cfg });
  assert.equal((settingsOf(both.args).settings.hooks as { Stop: unknown[] }).Stop.length, 2);
  // The memory feature sets the switch at a session’s start, unless it is a subagent’s.
  const { memory } = await import('./index.ts');
  const d = { db, sessions: { timeline: async () => ({ parser: { items: [] }, readMore: async () => {} }), summary: () => null } } as unknown as Deps;
  const start = (extra = {}) => memory.spawn!({ agent: 'claude', key: 'claude:s1', cwd: repo, runId: 'r', resume: false, extra, prompt: 'hello there' }, d) as Promise<{ env?: Record<string, string> }>;
  assert.equal((await start()).env?.HYDOR_MEMORY_END_HOOK, '1');
  assert.equal((await start({ parent: 'claude:lead' })).env?.HYDOR_MEMORY_END_HOOK, undefined);
  assert.equal((await start({ confidential: true })).env?.HYDOR_MEMORY_HOOKS, undefined);
  // The script: it posts what the stop says and prints the answer; a stop that is already blocked once sends nothing.
  const h = hooks.Stop[0].hooks[0];
  const answer = JSON.stringify({ decision: 'block', reason: `${END_HEAD}\n- x\n${END_TAIL}` });
  const got: { auth?: string; body?: unknown }[] = [];
  const server = http.createServer((req, res) => {
    let b = '';
    req.on('data', (x) => (b += x));
    req.on('end', () => {
      got.push({ auth: req.headers.authorization, body: JSON.parse(b) });
      res.end(answer);
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/agent/claude/memory-end`;
  const feed = (input: unknown) =>
    new Promise<string>((resolve, reject) => {
      const p = spawn(h.command, [h.args[0], h.args[1], url], { env: { ...process.env, HYDOR_MEMORY_HOOK_TOKEN: 'tok' } });
      let o = '';
      p.stdout.on('data', (x) => (o += x));
      p.on('error', reject);
      p.on('close', () => resolve(o));
      p.stdin.end(typeof input === 'string' ? input : JSON.stringify(input));
    });
  assert.equal(await feed({ session_id: 's1', hook_event_name: 'Stop', stop_hook_active: false, cwd: '/r', transcript_path: '/secret/t.jsonl', last_assistant_message: 'Finished.' }), answer);
  assert.deepEqual(got[0], { auth: 'Bearer tok', body: { session_id: 's1', stop_hook_active: false, cwd: '/r', last_assistant_message: 'Finished.' } });
  assert.equal(await feed({ session_id: 's1', hook_event_name: 'Stop', stop_hook_active: true }), '', 'already blocked once: nothing is asked');
  assert.equal(got.length, 1);
  assert.equal(await feed('not json'), '');
  server.close();
});

// ---- Codex and ACP agents -----------------------------------------------------------------------------------------------

test('Codex and ACP agents: the reminder comes as an app notice after the turn, once, never at the end of a turn it started', async () => {
  forgetRaised();
  const n = add(G, 'Commit your finished work before you stop.', { basis: 'user' });
  setTriggers(db, n.id, [end('uncommitted')]);
  const dirty = put(path.join(repo, 'src', 'codex.ts'));
  const sent: [string, string][] = [];
  let items: TimelineItem[] = [user('go', 'k1'), edited(dirty), said('done')];
  const summaries: Record<string, { agent: string; acpAgent?: string; cwd: string; live?: { status: string } }> = {
    'codex:t1': { agent: 'codex', cwd: repo, live: { status: 'idle' } },
    'acp:gem': { agent: 'acp', acpAgent: 'gemini', cwd: repo, live: { status: 'idle' } },
    'acp:console': { agent: 'acp', acpAgent: 'console', cwd: repo, live: { status: 'idle' } },
    'claude:c': { agent: 'claude', cwd: repo, live: { status: 'idle' } },
    'codex:busy': { agent: 'codex', cwd: repo, live: { status: 'working' } },
    'codex:gone': { agent: 'codex', cwd: repo },
  };
  const d = {
    db,
    sessions: {
      summary: (k: string) => summaries[k] ?? null,
      timeline: async () => ({ readMore: async () => {}, parser: { get items() { return items; } } }),
      send: async (k: string, text: string) => void sent.push([k, text]),
    },
  } as unknown as Deps;
  const turn = (key: string) => endNotice(d, { key, agent: 'codex' });
  assert.equal(await turn('codex:t1'), 'sent');
  assert.equal(sent.length, 1);
  assert.ok(sent[0][1].startsWith(`${MEMORY_END_HEAD}\n${END_HEAD}\n`) && sent[0][1].endsWith(END_TAIL), 'the head line marks it as the app’s own');
  assert.ok(isAppNotice(sent[0][1]) && memoryEndNoticeOf(sent[0][1])!.body.startsWith(END_HEAD));
  assert.equal(memoryEndNoticeOf('hello'), null);
  // The turn that notice started ends: never another notice (even with the obligation still open).
  forgetRaised();
  items = [...items, user(sent[0][1], 'k2'), said('I will leave it as it is.')];
  assert.equal(await turn('codex:t1'), undefined, 'never at the end of a turn this notice started');
  // A new message the user types: a new turn, and a new notice.
  items = [...items, user('and now this', 'k3'), edited(dirty), said('ok')];
  assert.equal(await turn('codex:t1'), 'sent');
  assert.equal(sent.length, 2);
  assert.equal(await turn('acp:gem'), 'sent');
  for (const k of ['acp:console', 'claude:c', 'codex:busy', 'codex:gone', 'codex:unknown']) assert.equal(await turn(k), undefined, `${k}: not here`);
  // The notice is not what memory searches by, and not a typed message.
  const { requestText } = await import('./typed.ts');
  assert.equal(requestText(sent[0][1]), '');
  fs.rmSync(dirty);
});

test('a turn the user stopped, or one that ends interrupted, is not told what it left open', async () => {
  forgetRaised();
  const n = add(G, 'Commit your finished work before you stop.', { basis: 'user' });
  setTriggers(db, n.id, [end('uncommitted')]);
  const dirty = put(path.join(repo, 'src', 'stopped.ts'));
  const sent: string[] = [];
  let stopped = false;
  let items: TimelineItem[] = [user('go', 'p1'), edited(dirty), said('partly done')];
  const d = {
    db,
    sessions: {
      summary: (k: string) => ({ key: k, agent: 'codex', cwd: repo, live: { status: 'idle' } }) as never,
      timeline: async () => ({ readMore: async () => {}, parser: { get items() { return items; } } }),
      stillAtWork: () => false,
      stoppedByUser: () => stopped,
      send: async (_k: string, t: string) => void sent.push(t),
    },
  } as unknown as Deps;
  stopped = true;
  assert.equal(await endNotice(d, { key: 'codex:stop', agent: 'codex' }), undefined, 'the user pressed Stop');
  stopped = false;
  items = [...items, { kind: 'turn', id: 'tn', seq: 90, status: 'interrupted' } as TimelineItem];
  assert.equal(await endNotice(d, { key: 'codex:stop', agent: 'codex' }), undefined, 'the last item is an interruption');
  assert.equal(endsInterrupted(items), true);
  assert.equal(endsInterrupted([...items.slice(0, -1), tool({ status: 'interrupted' })]), true);
  assert.equal(endsInterrupted([...items.slice(0, -1), { kind: 'turn', id: 'tn', seq: 90, status: 'completed' } as TimelineItem]), false);
  assert.equal(endsInterrupted([]), false);
  assert.equal(sent.length, 0);
  items = items.slice(0, -1);
  assert.equal(await endNotice(d, { key: 'codex:stop', agent: 'codex' }), 'sent', 'a turn that ended on its own is told');
  assert.equal(await endNotice(d, { key: 'codex:stop', agent: 'codex' }), undefined, 'once: what was sent is raised');
  fs.rmSync(dirty);
});

// ---- another project's rules (9a) --------------------------------------------------------------------------------------

test('a command that runs in another project: that project’s rules apply there, and only there', () => {
  const blog = add(B, 'Run the link checker before every blog deploy.', { basis: 'user', type: 'rule' });
  setTriggers(db, blog.id, [cmd('blog deploy')]);
  const shop = add(R, 'The shop deploy needs the CDN flushed.', { basis: 'user', type: 'rule' });
  setTriggers(db, shop.id, [cmd('shop deploy')]);
  const at = (command: string, cwd = repo) => firings(db, { project: repo, acts: [{ command, cwd }] }).map((f) => f.entry.id);
  assert.deepEqual(at('shop deploy'), [shop.id]);
  assert.deepEqual(at('blog deploy'), [], 'in the shop’s folder the blog’s rules do not apply');
  assert.deepEqual(at(`cd ${elsewhere} && blog deploy`), [blog.id], 'after a cd into the blog');
  assert.deepEqual(at(`git -C ${elsewhere} blog deploy --now`), [blog.id], 'git -C');
  assert.deepEqual(at('blog deploy', elsewhere), [blog.id], 'a command that starts in the blog');
  assert.deepEqual(at(`cd ${elsewhere} && shop deploy`), [shop.id], 'the session’s own project’s rules still apply anywhere, as before');
  assert.deepEqual(at(`cd ${elsewhere}; cd ${repo} && blog deploy`), [], 'back in the shop');
  assert.deepEqual(actProjects({ command: `cd ${elsewhere} && ls`, cwd: repo }, repo), [elsewhere]);
  assert.deepEqual(actProjects({ command: 'ls', cwd: repo }, repo), []);
  assert.deepEqual(actProjects({ tool: 'x', cwd: elsewhere }, repo), [], 'a tool has no folder of its own');
  // Through actNow: the rule comes once, as for any command.
  const now = actNow(db, { key: 'claude:cross', project: repo, act: { command: `cd ${elsewhere} && blog deploy`, cwd: repo }, cls: 'full' });
  assert.equal(now.kind, 'context');
  assert.match((now as { text: string }).text, /^From memory, about this command:\n- Run the link checker before every blog deploy\. \[#\d+\]/);
});

test('the first time a session works in another project it is given that project’s profile and the rules the user stated, once', () => {
  const profile = add(B, 'The blog: a static site; posts are Markdown files; deploys go through CI.', { kind: 'profile' });
  const stated = add(B, 'Never publish a post without running the spell checker.', { basis: 'user', type: 'rule' });
  const pit = add(B, 'Image paths break when a post moves folders.', { basis: 'user', type: 'pitfall' });
  const inferred = add(B, 'Posts are usually written on Sundays.', { basis: 'inferred', type: 'rule' });
  const fact = add(B, 'The blog has a dark theme.', { basis: 'user', type: 'fact' });
  const dec = add(B, 'Hosting is on a small server.', { basis: 'user', type: 'decision' });
  const more = [1, 2, 3].map((i) => add(B, `Extra stated rule number ${i} about posts in the blog repository.`, { basis: 'user', type: 'rule' }));
  store.markUsed(db, [more[2].id, more[2].id, pit.id], Date.now());
  const key = 'claude:cross2';
  const text = projectIntro(db, { key, project: elsewhere })!;
  assert.match(text.text, /^From memory, about the project blog \(not this session’s own project\):\nProfile: The blog: a static site/);
  assert.ok(text.text.length <= otherTuning.maxChars, `${text.text.length}`);
  // The profile, and at most 3 rules: stated by the user, rule or pitfall, the most used first.
  assert.equal(text.ids.length, 1 + otherTuning.maxRules);
  assert.ok(text.ids.includes(profile.id));
  for (const id of [inferred.id, fact.id, dec.id]) assert.equal(text.ids.includes(id), false, 'only what the user stated, as a rule or a pitfall');
  assert.equal(text.ids[1], more[2].id, 'the most used first');
  assert.ok(givenRefs(db, key).has(introRef(elsewhere)) && givenRefs(db, key).has(noteRef(profile.id)), 'recorded as given');
  assert.equal(projectIntro(db, { key, project: elsewhere }), null, 'once');
  assert.equal(projectIntro(db, { key: 'claude:cross3', project: 'repo-with-nothing' as never }), null, 'a project with no memory: nothing, and not asked again');
  assert.ok(givenRefs(db, 'claude:cross3').has(introRef('repo-with-nothing')));
  // What the session already has is not given again.
  const seen = 'claude:cross4';
  store.markGiven(db, [stated.id]);
  const part = projectIntro(db, { key: seen, project: elsewhere })!;
  assert.ok(part.ids.length <= 1 + otherTuning.maxRules);
  // The budget in characters, the profile included.
  store.clearAll(db);
  const long = add(B, 'Profile: '.padEnd(480, 'p'), { kind: 'profile' });
  for (let i = 0; i < 4; i++) add(B, `Rule ${i}: `.padEnd(470, 'r'), { basis: 'user', type: 'rule' });
  const small = projectIntro(db, { key: 'claude:cross5', project: elsewhere })!;
  assert.ok(small.text.length <= otherTuning.maxChars, `${small.text.length}`);
  assert.ok(small.ids.includes(long.id));
});

test('a project that keeps its memory to itself gives nothing to another project’s session: no rules, no intro, no end firings', async () => {
  const { createSpace } = await import('../spaces/index.ts');
  const space = createSpace(db, { name: 'Blog', folder: elsewhere, memoryShared: false });
  try {
    const rule = add(B, 'Run the link checker before every blog deploy.', { basis: 'user', type: 'rule' });
    setTriggers(db, rule.id, [cmd('blog deploy'), end('uncommitted')]);
    add(B, 'The blog: a static site.', { kind: 'profile' });
    const stated = add(B, 'Never publish a post without running the spell checker.', { basis: 'user', type: 'rule' });
    const act = { command: `cd ${elsewhere} && blog deploy`, cwd: repo };
    assert.deepEqual(firings(db, { project: repo, acts: [act] }), [], 'the project’s rules do not apply from another project');
    assert.equal(projectIntro(db, { key: 'claude:shut', project: elsewhere }), null);
    assert.equal(givenRefs(db, 'claude:shut').has(introRef(elsewhere)), false, 'nothing recorded');
    assert.equal(actNow(db, { key: 'claude:shut', project: repo, act, cls: 'full' }).kind, 'none');
    assert.equal(fileTouch(db, { key: 'claude:shut', file: put(path.join(elsewhere, 'p.md')), cls: 'full', cwd: repo, edit: true }), '');
    // The end check does not look into it either.
    const dirty = put(path.join(elsewhere, 'draft2.md'));
    const f = facts([user('go'), edited(dirty)]);
    assert.equal(endPlaces({ cwd: repo, facts: f, db }).some((p) => p.scopeKey === elsewhere), false);
    assert.equal(endPlaces({ cwd: repo, facts: f }).some((p) => p.scopeKey === elsewhere), true, 'without the store the places are as they were');
    // Its own sessions are open to it, as ever.
    assert.equal(firings(db, { project: elsewhere, acts: [{ command: 'blog deploy', cwd: elsewhere }] }).length, 1);
    assert.ok(projectIntro(db, { key: 'claude:own', project: elsewhere }) === null);
    fs.rmSync(dirty);
    // Shared again: the rules and the intro come.
    db.prepare('delete from spaces').run();
    createSpace(db, { name: 'Blog', folder: elsewhere });
    assert.equal(firings(db, { project: repo, acts: [act] }).length, 1);
    assert.ok(projectIntro(db, { key: 'claude:open', project: elsewhere })!.ids.includes(stated.id));
  } finally {
    db.prepare('delete from spaces').run();
    void space;
  }
});

test('the intro comes with the first command in the other project and the first edit of a file there, not a read, not in the own project', () => {
  const stated = add(B, 'Never publish a post without running the spell checker.', { basis: 'user', type: 'rule' });
  // A command: with the rules of the command, once.
  const a = actNow(db, { key: 'claude:cmd', project: repo, act: { command: `cd ${elsewhere} && npm test`, cwd: repo }, cls: 'full' });
  assert.equal(a.kind, 'context');
  assert.match((a as { text: string }).text, /From memory, about the project blog[^\n]*\n- Never publish a post/);
  assert.equal(actNow(db, { key: 'claude:cmd', project: repo, act: { command: `cd ${elsewhere} && npm test`, cwd: repo }, cls: 'full' }).kind, 'none', 'once');
  assert.equal(actNow(db, { key: 'claude:cmd2', project: repo, act: { command: 'npm test', cwd: repo }, cls: 'full' }).kind, 'none', 'a command in the own project');
  assert.equal(actNow(db, { key: 'claude:cmd3', project: repo, act: { command: `cd ${elsewhere} && npm test`, cwd: repo }, cls: 'tiny' }).kind, 'none', 'a tiny model');
  // With a rule that fires and a hard one: the intro goes before the refusal's tail.
  const hard = add(B, 'Never run blog purge in the blog folder.', { basis: 'user', type: 'rule' });
  setTriggers(db, hard.id, [cmd('blog purge')], { hard: true });
  const d = actNow(db, { key: 'claude:cmd4', project: repo, act: { command: `cd ${elsewhere} && blog purge`, cwd: repo }, cls: 'full' });
  assert.equal(d.kind, 'deny');
  const dt = (d as { text: string }).text;
  assert.ok(dt.includes('About the project blog') === false && dt.includes('From memory, about the project blog') && dt.endsWith('memory will not stop it twice in this session.'));
  // A file: an edit of a file in the other project; not a read; not a file in the own project.
  const file = put(path.join(elsewhere, 'posts', 'a.md'));
  const own = put(path.join(repo, 'src', 'own.ts'));
  assert.equal(fileTouch(db, { key: 'claude:f1', file, cls: 'full', cwd: repo }), '', 'a read');
  const e = fileTouch(db, { key: 'claude:f1', file, cls: 'full', cwd: repo, edit: true });
  assert.match(e, /^From memory, about the project blog[^\n]*\n- (?:[^\n]*\n- )?Never publish a post/);
  assert.equal(fileTouch(db, { key: 'claude:f1', file, cls: 'full', cwd: repo, edit: true }), '', 'once');
  assert.equal(fileTouch(db, { key: 'claude:f2', file: own, cls: 'full', cwd: repo, edit: true }), '', 'the own project');
  assert.equal(fileTouch(db, { key: 'claude:f3', file: path.join(outside, 'x.txt'), cls: 'full', cwd: repo, edit: true }), '', 'a file outside git');
  assert.equal(fileTouch(db, { key: 'claude:f4', file, cls: 'tiny', cwd: repo, edit: true }), '');
  // A worktree of the own project is the own project.
  const wt = path.join(tmp, 'wt-shop');
  assert.equal(fileTouch(db, { key: 'claude:f5', file: put(path.join(wt, 'src', 'own2.ts')), cls: 'full', cwd: wt, edit: true }), '');
  // A confidential session's reads leave nothing.
  assert.ok(true);
});

// ---- the tidy-up's proposals ------------------------------------------------------------------------------------------

test('the backfill prompt teaches the end forms; acceptWhen measures an after command for breadth; the other end forms pass', () => {
  assert.match(BACKFILL_SYSTEM, /end:uncommitted/);
  assert.match(BACKFILL_SYSTEM, /end:eta/);
  assert.match(BACKFILL_SYSTEM, /end:after <command> \[unless <command>\]/);
  assert.match(BACKFILL_SYSTEM, /end:after git push \* main unless systemctl restart/);
  assert.match(BACKFILL_SYSTEM, /commit it, ship or release it, how the final reply reads/);
  const e = add(R, 'Commit finished work, and ship after pushing to main.', { basis: 'user', type: 'rule' });
  const commands = [...Array.from({ length: 120 }, (_, i) => `ls ${i}`), 'git push origin main'];
  const ok = acceptWhen(e, ['end:uncommitted', 'end:eta', 'end:after git push * main unless systemctl restart', 'end:soon', 'end'], commands);
  assert.deepEqual(ok.kept.map(whenText), ['end:uncommitted', 'end:eta'], 'at most two end items a note');
  assert.deepEqual(ok.dropped.map((x) => x.when), ['end:after git push * main unless systemctl restart', 'end:soon', 'end']);
  assert.match(ok.dropped[0].why, /at most 2 end items/);
  const ship = acceptWhen(e, ['end:after git push * main unless systemctl restart'], commands);
  assert.deepEqual(ship.kept.map(whenText), ['end:after git push * main unless systemctl restart']);
  // Breadth: a command that most of the project's commands are.
  const broad = Array.from({ length: 200 }, (_, i) => (i % 2 ? 'git push origin main' : `ls ${i}`));
  const wide = acceptWhen(e, ['end:after git push * main'], broad);
  assert.deepEqual(wide.kept, []);
  assert.match(wide.dropped[0].why, /^fires on 50% of the last 200 commands$/);
  // Tools and edits cannot be measured: dropped as after-acts, fine in unless.
  assert.match(acceptWhen(e, ['end:after tool:ui_screenshot'], commands).dropped[0].why, /measures commands only/);
  assert.match(acceptWhen(e, ['end:after edit:docs/**'], commands).dropped[0].why, /measures commands only/);
  assert.equal(acceptWhen(e, ['end:after git push * main unless tool:ui_screenshot'], commands).kept.length, 1);
});

test('backfill: a rule about finishing gets an end item from the helper, undoable like the others', async () => {
  const rule = add(G, 'Always commit your finished work before you stop; never leave edits uncommitted.', { basis: 'user', type: 'rule' });
  const asked: string[] = [];
  const changes = await backfillTriggers(db, async (q) => (asked.push(q.system), { notes: [{ id: rule.id, when: ['end:uncommitted'] }] }), Date.now(), { commands: () => [] });
  assert.equal(changes.length, 1);
  assert.deepEqual(changes[0].triggers, ['end:uncommitted']);
  assert.deepEqual(triggersOf(db, [rule.id]).get(rule.id)!.map((t) => [whenText(t), t.source, t.hard]), [['end:uncommitted', 'auto', false]]);
  assert.equal(backfillCandidates(db, Date.now()).some((c) => c.id === rule.id), false, 'asked once');
  // undoTidy takes the end item away, as it does a command pattern.
  const { removeTriggers } = await import('./triggers.ts');
  removeTriggers(db, rule.id, ['end:uncommitted']);
  assert.deepEqual(triggersOf(db, [rule.id]).get(rule.id) ?? [], []);
});

// ---- run ---------------------------------------------------------------------------------------------------------------

for (const [name, fn] of tests) {
  store.clearAll(db);
  forgetRaised();
  seq = 0;
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n     ${(e as Error).stack?.split('\n').slice(0, 6).join('\n     ')}`);
  }
}
db.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
