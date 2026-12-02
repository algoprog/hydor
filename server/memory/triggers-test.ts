// Checks for rules at the moment of action (triggers.ts, triggers-backfill.ts): the grammar and its validation, how a
// command is read (segments, quotes, here-documents, cd and @project), which notes fire, what the hook's route and
// Custom's route answer (a note once, a hard rule refusing once), the one --settings with the other hooks, the commands
// of a turn for Codex and ACP agents' next message, and the tidy-up's step with a made-up helper. Synthetic data only.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/memory/triggers-test.ts
//   DATA_DIR=/tmp/hydor-test-triggers node dist/dev/triggers-test.js
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import type { TimelineItem, ToolInfo } from '../../shared/types.ts';
import type { RunCtx } from '../features/types.ts';
import { claudeSpec, settingsOf } from '../agents/claude.ts';
import { kvGet, openDb } from '../db.ts';
import { pageServerUrl, runToken } from '../mcp.ts';
import { wikiHookToken } from '../wiki/session/hook-auth.ts';
import { messageAdditions } from './deliver.ts';
import { givenRefs, noteRef, recordGiven } from './given.ts';
import { memoryHookToken } from './hook-auth.ts';
import * as store from './store.ts';
import { memoryTools } from './tools.ts';
import { tidy, undoTidy, type Ask } from './tidy.ts';
import {
  actNotes,
  actNow,
  actsOf,
  actTuning,
  addActs,
  checkWhen,
  DENY_TAIL,
  fires,
  firings,
  inProject,
  MAX_TRIGGERS,
  parseWhen,
  segmentsOf,
  segmentsWithFolders,
  setTriggers,
  takeActs,
  toolMatches,
  triggerRoutes,
  triggersOf,
  whenLine,
  whenText,
  wordMatches,
  wordsMatch,
  type Act,
  type Trigger,
} from './triggers.ts';
import { acceptWhen, backfillCandidates, backfillTriggers, BACKFILL_BATCH, BACKFILL_QUESTIONS, BROAD_MIN_SAMPLE, readsAsRule } from './triggers-backfill.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-triggers-test-'));
const db = openDb(path.join(tmp, 'test.db'));
let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

// A git repository, a worktree of it the way git lays one out, a repository nested in it, a worktree inside it, and a folder outside git.
const repo = path.join(tmp, 'shop');
fs.mkdirSync(path.join(repo, '.git', 'worktrees', 'feature'), { recursive: true });
fs.mkdirSync(path.join(repo, 'web', 'src'), { recursive: true });
fs.writeFileSync(path.join(repo, '.git', 'worktrees', 'feature', 'commondir'), '../..\n');
const wt = path.join(tmp, 'wt', 'feature');
fs.mkdirSync(path.join(wt, 'web'), { recursive: true });
fs.writeFileSync(path.join(wt, '.git'), `gitdir: ${path.join(repo, '.git', 'worktrees', 'feature')}\n`);
const inner = path.join(repo, 'vendor', 'lib');
fs.mkdirSync(path.join(inner, '.git'), { recursive: true });
const innerWt = path.join(repo, '.claude', 'worktrees', 'x');
fs.mkdirSync(innerWt, { recursive: true });
fs.writeFileSync(path.join(innerWt, '.git'), `gitdir: ${path.join(repo, '.git', 'worktrees', 'feature')}\n`);
const other = path.join(tmp, 'other');
fs.mkdirSync(other, { recursive: true });

const R = { scope: 'repo' as const, scopeKey: repo };
const G = { scope: 'global' as const, scopeKey: '' };
const add = (place: store.Place, text: string, o: { basis?: 'user' | 'checked' | 'inferred'; expiresAt?: number } = {}) => store.addEntry(db, { ...place, text, basis: o.basis, expiresAt: o.expiresAt }, { source: 'agent' });
const cmd = (pattern: string, here = false): Trigger => ({ kind: 'cmd', pattern, here });
const tool = (pattern: string, here = false): Trigger => ({ kind: 'tool', pattern, here });
const fire = (t: Trigger, command: string, cwd: string | undefined = repo, root: string | null = repo) => fires(t, { command, cwd }, root, '/home/u');

// ---- the grammar ------------------------------------------------------------------------------------------------------

test('a pattern: words, a tool, @project; what is refused', () => {
  assert.deepEqual(parseWhen('git commit'), { trigger: cmd('git commit') });
  assert.deepEqual(parseWhen('  npm   run  build '), { trigger: cmd('npm run build') });
  assert.deepEqual(parseWhen('npm run build @project', { project: true }), { trigger: cmd('npm run build', true) });
  assert.deepEqual(parseWhen('tool:ui_screenshot'), { trigger: tool('ui_screenshot') });
  assert.deepEqual(parseWhen('tool:ui_screenshot @project', { project: true }), { trigger: tool('ui_screenshot', true) });
  assert.deepEqual(parseWhen('pkill'), { trigger: cmd('pkill') }, 'one word that is not common');
  assert.equal(whenText(cmd('npm run build', true)), 'npm run build @project');
  assert.equal(whenText(tool('x_y')), 'tool:x_y');
  // One word that is common needs another.
  for (const w of ['git', 'npm', 'node', 'npx', 'python', 'python3', 'bash', 'sh', 'cd', 'ls', 'cat', 'echo', 'grep', 'rg', 'sed', 'find', 'make', 'docker', 'curl'])
    assert.ok('error' in parseWhen(w), `${w} alone`);
  assert.ok('error' in parseWhen('gh'), 'too short to say anything');
  assert.ok('trigger' in parseWhen('git push'));
  assert.ok('error' in parseWhen('npm run build @project'), '@project is for a project’s notes');
  assert.ok('error' in parseWhen('@project', { project: true }));
  for (const bad of ['git commit && git push', 'a | b', 'echo "x y"', 'git commit; ls', 'rm `x`', 'a b c d e f g', '', '   ', 'tool:', 'tool:bash', 'tool:two words', 'tool:9bad', 7, null]) assert.ok('error' in parseWhen(bad as never), String(bad));
  assert.ok('error' in parseWhen('x'.repeat(130)));
  assert.ok('error' in parseWhen(`${'w'.repeat(61)} go`));
});

test('a note takes at most 4 patterns, each once', () => {
  assert.deepEqual(checkWhen(undefined), { triggers: [] });
  assert.deepEqual(checkWhen([]), { triggers: [] });
  const ok = checkWhen(['git commit', 'git  commit', 'npm run build']);
  assert.ok('triggers' in ok && ok.triggers.length === 2, 'a repeat counts once');
  assert.ok('error' in checkWhen(['a1b', 'a2b', 'a3b', 'a4b', 'a5b']), `more than ${MAX_TRIGGERS}`);
  assert.ok('error' in checkWhen(['git commit', 'git']), 'one bad item refuses the list');
  assert.ok('triggers' in checkWhen('git push'), 'a lone string is a list of one');
});

// ---- reading a command ------------------------------------------------------------------------------------------------

test('a pattern word matches a word that is equal, or starts with it and a / . = :', () => {
  assert.ok(wordMatches('build', 'build'));
  assert.ok(wordMatches('build', 'build:web') && wordMatches('build', 'build.sh') && wordMatches('build', 'build=1') && wordMatches('build', 'build/x'));
  assert.ok(!wordMatches('build', 'builder') && !wordMatches('build', 'rebuild') && !wordMatches('build', 'build-all') && !wordMatches('--force', '--force-with-lease'));
  assert.ok(wordMatches('git', '/usr/bin/git'), 'a path to the program');
  assert.ok(wordMatches('deploy.sh', './scripts/deploy.sh') && wordMatches('scripts/deploy.sh', './scripts/deploy.sh'));
  assert.ok(wordsMatch(['npm', 'run', 'build'], ['npm', '--prefix', 'web', 'run', 'build:web']), 'in order, not next to each other');
  assert.ok(!wordsMatch(['npm', 'run', 'build'], ['npm', 'build', 'run']), 'order');
  assert.ok(!wordsMatch(['git', 'commit'], ['git']));
});

test('segments: && || ; | & and newlines split; quotes, here-documents and comments do not make commands', () => {
  const words = (c: string) => segmentsOf(c).flatMap((p) => ('words' in p ? [p.words] : []));
  assert.deepEqual(words('a b && c || d; e | f & g\nh'), [['a', 'b'], ['c'], ['d'], ['e'], ['f'], ['g'], ['h']]);
  assert.deepEqual(words('git commit -m "fix; thing && more | x"'), [['git', 'commit', '-m', 'fix; thing && more | x']], 'a quoted string is one word');
  assert.deepEqual(words("echo 'a && b' c"), [['echo', 'a && b', 'c']]);
  assert.deepEqual(words('make 2>&1 | tee out; ls &> o'), [['make', '2>&1'], ['tee', 'out'], ['ls', '&>', 'o']], 'a redirection is not a separator');
  assert.deepEqual(words('echo hi # git commit\nls'), [['echo', 'hi'], ['ls']], 'a comment');
  assert.deepEqual(words("cat <<'EOF' > f\ngit commit\nnpm run build\nEOF\nls"), [['cat', '<<', '>', 'f'], ['ls']], 'a here-document’s body is not commands');
  assert.deepEqual(words('cat <<-X\n\tgit push\n\tX\nls'), [['cat', '<<'], ['ls']], '<<- strips tabs from its end tag');
  assert.deepEqual(words('echo $(git rev-parse HEAD) x'), [['echo'], ['git', 'rev-parse', 'HEAD'], ['x']], 'a command substitution is a segment');
  assert.deepEqual(words('a\\ b c'), [['a b', 'c']], 'an escaped space');
  assert.ok(segmentsOf('x'.repeat(50_000)).length >= 0, 'a long one is read in part');
});

test('which notes fire on a command: words in order in one segment, quotes and other segments do not', () => {
  const commit = cmd('git commit');
  assert.ok(fire(commit, 'git commit -m "x"'));
  assert.ok(fire(commit, 'git -C /x commit -am y'), 'words between');
  assert.ok(fire(commit, 'cd a && git add . && git commit -m x'), 'one segment of several');
  assert.ok(fire(commit, 'FOO=1 git commit'), 'a variable before');
  assert.ok(fire(commit, '/usr/bin/git commit'));
  assert.ok(fire(commit, 'git commit -m "$(cat <<\'EOF\'\nmessage\nEOF\n)"'), 'a heredoc inside a quoted message');
  assert.ok(!fire(commit, 'git add . && echo commit'), 'the words are in different segments');
  assert.ok(!fire(commit, 'git log | grep commit'));
  assert.ok(!fire(commit, 'echo "git commit"'), 'inside a quoted string');
  assert.ok(!fire(commit, 'commit git'), 'order');
  assert.ok(!fire(commit, 'git'));
  assert.ok(fire(commit, 'bash -c "git commit -m x"') && fire(commit, "sh -lc 'cd a; git commit'"), 'a shell’s -c string is a command');
  assert.ok(!fire(commit, 'git log --oneline'), 'other git');
  assert.ok(fire(cmd('npm run build'), 'npm run build:web') && fire(cmd('npm run build'), 'npm --prefix web run build'));
  assert.ok(!fire(cmd('npm run build'), 'npm run builder') && !fire(cmd('npm run build'), 'npm run test'));
  assert.ok(fire(cmd('pkill -f'), 'pkill -f node') && !fire(cmd('pkill -f'), 'pkill node'));
  assert.ok(!fires(commit, { tool: 'git commit' }, null) && !fires(tool('x_y'), { command: 'x_y' }, null), 'a command is not a tool');
});

test('a tool: its name, or the end of an mcp__server__ name', () => {
  assert.ok(toolMatches('ui_screenshot', 'ui_screenshot') && toolMatches('ui_screenshot', 'mcp__hydor__ui_screenshot'));
  assert.ok(!toolMatches('ui_screenshot', 'mcp__hydor__ui_screenshots') && !toolMatches('ui_screenshot', 'my_ui_screenshot') && !toolMatches('screenshot', 'mcp__hydor__ui_screenshot'));
  assert.ok(fires(tool('ui_screenshot'), { tool: 'mcp__hydor__ui_screenshot' }, null));
  assert.ok(!fires(tool('ui_screenshot'), { tool: 'Bash' }, null));
});

test('@project: the working folder, the last cd before the segment, subshells, git -C; never a worktree or another folder', () => {
  const build = cmd('npm run build', true);
  assert.ok(inProject(repo, repo) && inProject(path.join(repo, 'web', 'src'), repo), 'the project and its folders');
  assert.ok(!inProject(wt, repo), 'a worktree');
  assert.ok(!inProject(other, repo) && !inProject(null, repo));
  assert.ok(!inProject(inner, repo), 'a repository nested in it');
  assert.ok(!inProject(path.join(innerWt, 'sub'), repo), 'a worktree inside it');
  assert.ok(fire(build, 'npm run build', repo));
  assert.ok(fire(build, 'npm run build', path.join(repo, 'web')), 'a folder of the project');
  assert.ok(!fire(build, 'npm run build', wt), 'in a worktree');
  assert.ok(!fire(build, 'npm run build', other), 'in another folder');
  assert.ok(!fires(build, { command: 'npm run build' }, repo, '/home/u'), 'no folder known');
  // cd before the segment.
  assert.ok(fire(build, 'cd web && npm run build', repo), 'a cd into the project’s folder');
  assert.ok(fire(build, `cd ${repo}/web && npm run build`, other), 'a cd into the project from elsewhere');
  assert.ok(!fire(build, `cd ${other} && npm run build`, repo), 'a cd out of it');
  assert.ok(!fire(build, `cd ${wt} && npm run build`, repo), 'a cd into a worktree');
  assert.ok(!fire(build, 'cd .. && npm run build', repo), 'one folder up from the project');
  assert.ok(fire(build, `cd ${other}; cd ${repo}; npm run build`, other), 'the last cd');
  assert.ok(!fire(build, 'cd $DIR && npm run build', repo), 'a folder not known');
  assert.ok(fire(build, `npm run build && cd ${other}`, repo), 'a cd after the segment does not count');
  assert.ok(fire(build, `(cd ${other} && ls); npm run build`, repo), 'a subshell’s cd ends with it');
  assert.ok(!fire(build, `(cd ${other} && npm run build)`, repo), 'inside the subshell');
  assert.ok(!fire(cmd('git commit', true), `git -C ${wt} commit -m x`, repo), 'git -C into a worktree');
  assert.ok(fire(cmd('git commit', true), `git -C ${repo}/web commit -m x`, other));
  assert.ok(!fire(build, 'npm run build', repo, null), 'a note with no project folder: never');
  const segs = segmentsWithFolders('cd web && ls && cd .. && pwd', repo, '/home/u');
  assert.deepEqual(segs.map((s) => s.cwd), [repo, path.join(repo, 'web'), path.join(repo, 'web'), repo]);
  assert.equal(segmentsWithFolders('cd', repo, '/home/u')[0].cwd, repo);
  assert.equal(segmentsWithFolders('cd ~ && ls', repo, '/home/u')[1].cwd, '/home/u');
});

// ---- the table and which notes fire -----------------------------------------------------------------------------------

test('triggers: kept for a note, replaced, listed; the notes that fire are the project’s and the user’s, active, hard first', () => {
  const rule = add(R, 'Never run npm run build in this folder: its dist/ is the live app.', { basis: 'user' });
  setTriggers(db, rule.id, [cmd('npm run build', true)], { hard: true });
  const pitfall = add(R, 'git commit in a worktree needs the commit message on the command line.');
  setTriggers(db, pitfall.id, [cmd('git commit'), tool('ui_screenshot')]);
  const mine = add(G, 'The user wants every release tagged with an annotated tag.');
  setTriggers(db, mine.id, [cmd('git tag')]);
  const gone = add(R, 'An old rule for git commit.');
  setTriggers(db, gone.id, [cmd('git commit')]);
  store.deleteEntry(db, gone.id, { source: 'user' });
  const expired = add(R, 'A rule that ended for git commit.', { expiresAt: Date.now() + 60_000 });
  setTriggers(db, expired.id, [cmd('git commit')]);
  const elsewhere = add({ scope: 'repo', scopeKey: other }, 'Another project’s rule for git commit.');
  setTriggers(db, elsewhere.id, [cmd('git commit')]);
  const now = Date.now();
  const order = (acts: Act[], project: string | null = repo, at = now) => firings(db, { project, acts, now: at }).map((f) => f.entry.id);
  const ids = (acts: Act[], project: string | null = repo, at = now) => order(acts, project, at).sort((a, b) => a - b);
  assert.deepEqual(ids([{ command: 'git commit -m x', cwd: repo }]), [pitfall.id, expired.id].sort((a, b) => a - b));
  assert.deepEqual(ids([{ command: 'git commit -m x', cwd: repo }], repo, now + 120_000), [pitfall.id], 'ended');
  assert.deepEqual(ids([{ command: 'npm run build', cwd: repo }]), [rule.id], '@project in the folder');
  assert.deepEqual(ids([{ command: 'npm run build', cwd: wt }]), [], '@project in a worktree');
  assert.deepEqual(ids([{ command: 'git tag -a v1', cwd: repo }]), [mine.id], 'the user’s own');
  assert.deepEqual(ids([{ command: 'git tag -a v1', cwd: other }], null), [mine.id], 'in no project: the user’s own still');
  assert.deepEqual(ids([{ command: 'git commit', cwd: tmp }], null), [], 'a project’s rules need the project');
  assert.deepEqual(ids([{ command: 'git commit', cwd: repo }], null), [pitfall.id, expired.id].sort((a, b) => a - b), 'a command that runs in a project’s folder brings that project’s rules, from a session of none');
  assert.deepEqual(ids([{ tool: 'mcp__hydor__ui_screenshot', cwd: repo }]), [pitfall.id]);
  const both = order([{ command: 'git commit && npm run build', cwd: repo }]);
  assert.equal(both.length, 3);
  assert.equal(both[0], rule.id, 'hard first');
  assert.deepEqual(ids([]), []);
  // Replacing, and how they read to agents.
  assert.deepEqual([...triggersOf(db, [pitfall.id]).get(pitfall.id)!].map(whenText), ['git commit', 'tool:ui_screenshot']);
  assert.equal(whenLine(triggersOf(db, [pitfall.id]).get(pitfall.id)), ' · when: git commit, tool:ui_screenshot');
  assert.equal(whenLine(triggersOf(db, [rule.id]).get(rule.id)), ' · when: npm run build @project (hard)');
  assert.equal(whenLine(undefined), '');
  setTriggers(db, pitfall.id, [cmd('git push')]);
  assert.deepEqual(ids([{ command: 'git commit', cwd: repo }]), [expired.id]);
  setTriggers(db, pitfall.id, []);
  assert.equal(triggersOf(db, [pitfall.id]).size, 0);
});

// ---- what an agent is told, and refused ---------------------------------------------------------------------------------

test('a note comes once to a session, within 2 notes and 800 characters; none to a tiny model, a lean one gets one', () => {
  const a = add(R, 'Run gh release create only after the tag is pushed, or the release points at nothing.');
  const b = add(R, 'gh release create needs the CHANGELOG section for the version as its notes file.');
  const c = add(R, 'A third rule for gh release create that does not fit.');
  for (const e of [a, b, c]) setTriggers(db, e.id, [cmd('gh release create')]);
  const act: Act = { command: 'gh release create v1.2.3 --notes-file x', cwd: repo };
  const key = 'claude:once';
  const r = actNow(db, { key, project: repo, act, cls: 'full' });
  assert.equal(r.kind, 'context');
  assert.ok(r.kind === 'context' && r.text.startsWith('From memory, about this command:') && r.text.length <= 800 && r.ids.length === 2, JSON.stringify(r));
  const left = [a.id, b.id, c.id].filter((id) => !(r.kind === 'context' && r.ids.includes(id)));
  assert.equal(left.length, 1);
  assert.ok(!givenRefs(db, key).has(noteRef(left[0])) && r.kind === 'context' && r.ids.every((id) => givenRefs(db, key).has(noteRef(id))));
  assert.equal(store.getEntry(db, r.kind === 'context' ? r.ids[0] : 0)!.given, 1, 'counted as given');
  const second = actNow(db, { key, project: repo, act, cls: 'full' });
  assert.ok(second.kind === 'context' && second.ids.length === 1 && second.ids[0] === left[0], 'the third, next time: the first two are given');
  assert.equal(actNow(db, { key, project: repo, act, cls: 'full' }).kind, 'none', 'all given');
  assert.equal(actNow(db, { key: 'claude:other', project: repo, act: { command: 'ls -la' }, cls: 'full' }).kind, 'none', 'a command no rule names');
  assert.equal(actNow(db, { key: 'acp:tiny', project: repo, act, cls: 'tiny' }).kind, 'none');
  const lean = actNow(db, { key: 'acp:lean', project: repo, act, cls: 'lean' });
  assert.ok(lean.kind === 'context' && lean.ids.length === 1 && lean.text.length <= 350, JSON.stringify(lean));
  // What the session was given before (at its start, with a message) does not come again.
  recordGiven(db, 'claude:started', [noteRef(a.id), noteRef(b.id)]);
  const started = actNow(db, { key: 'claude:started', project: repo, act, cls: 'full' });
  assert.ok(started.kind === 'context' && started.ids.join() === String(c.id), 'only what it was not given');
  assert.ok(started.kind === 'context' && !started.text.includes(a.text.slice(0, 30)));
  // A topic that sums a note up stands for it.
  const topic = store.addEntry(db, { ...R, text: 'Releases: tag first, then the notes file.', kind: 'topic' }, { source: 'auto' });
  store.setLinks(db, topic.id, [a.id, b.id, c.id]);
  recordGiven(db, 'claude:topic', [noteRef(topic.id)]);
  assert.equal(actNow(db, { key: 'claude:topic', project: repo, act, cls: 'full' }).kind, 'none');
  // A long note is cut to fit, and a note not fitting even then is left out.
  const long = add(R, `kubectl rollout rule: ${'Wait for every pod to be ready before the next step, and read the logs. '.repeat(6)}`);
  setTriggers(db, long.id, [cmd('kubectl rollout restart')]);
  const cut = actNow(db, { key: 'claude:long', project: repo, act: { command: 'kubectl rollout restart deploy/x' }, cls: 'lean' });
  assert.ok(cut.kind === 'context' && cut.text.length <= 350 && cut.text.includes('…') && cut.text.includes(`[#${long.id}]`), JSON.stringify(cut));
  // An unchecked note says so.
  const guess = add(R, 'Maybe terraform apply needs the workspace selected first.', { basis: 'inferred' });
  setTriggers(db, guess.id, [cmd('terraform apply')]);
  const g = actNow(db, { key: 'claude:guess', project: repo, act: { command: 'terraform apply -auto-approve' }, cls: 'full' });
  assert.ok(g.kind === 'context' && g.text.includes(`[#${guess.id}, unchecked]`), JSON.stringify(g));
  // A tool says "about this tool".
  const sc = add(R, 'ui_screenshot of a page needs the dev server running first.');
  setTriggers(db, sc.id, [tool('ui_screenshot')]);
  const t = actNow(db, { key: 'claude:tool', project: repo, act: { tool: 'mcp__hydor__ui_screenshot' }, cls: 'full' });
  assert.ok(t.kind === 'context' && t.text.startsWith('From memory, about this tool:'), JSON.stringify(t));
  // A confidential session's notes: not marked.
  const before = store.getEntry(db, sc.id)!.given;
  actNow(db, { key: 'claude:conf', project: repo, act: { tool: 'mcp__hydor__ui_screenshot' }, cls: 'full', mark: false });
  assert.equal(store.getEntry(db, sc.id)!.given, before);
});

test('a hard rule refuses the call once, then lets it through; a soft one never refuses', () => {
  const hard = add(R, 'Never use pkill -f: it kills other agents’ processes. Stop by PID.', { basis: 'user' });
  setTriggers(db, hard.id, [cmd('pkill -f')], { hard: true });
  const soft = add(R, 'pkill of a server needs its PID checked first.');
  setTriggers(db, soft.id, [cmd('pkill')]);
  const act: Act = { command: 'pkill -f node', cwd: repo };
  const key = 'claude:hard';
  const first = actNow(db, { key, project: repo, act, cls: 'full' });
  assert.equal(first.kind, 'deny');
  assert.ok(first.kind === 'deny' && first.text.includes('Never use pkill -f') && first.text.includes(DENY_TAIL) && first.text.length <= 900, JSON.stringify(first));
  assert.ok(givenRefs(db, key).has('x:' + hard.id), 'stopped once');
  const again = actNow(db, { key, project: repo, act, cls: 'full' });
  assert.ok(again.kind === 'context' || again.kind === 'none', 'the same call goes through the second time');
  assert.ok(again.kind !== 'context' || !again.ids.includes(hard.id), 'and the rule is not given again');
  assert.equal(actNow(db, { key: 'claude:hard2', project: repo, act, cls: 'full' }).kind, 'deny', 'another session is stopped too');
  // Given at the start: it still stops once (a rule the user said as never), unless that is turned off.
  recordGiven(db, 'claude:hard3', [noteRef(hard.id), noteRef(soft.id)]);
  assert.equal(actNow(db, { key: 'claude:hard3', project: repo, act, cls: 'full' }).kind, 'deny');
  recordGiven(db, 'claude:hard4', [noteRef(hard.id), noteRef(soft.id)]);
  actTuning.hardAfterGiven = false;
  try {
    assert.equal(actNow(db, { key: 'claude:hard4', project: repo, act, cls: 'full' }).kind, 'none', 'with hardAfterGiven off: not when given');
    assert.equal(actNow(db, { key: 'claude:hard5', project: repo, act, cls: 'full' }).kind, 'deny', 'but when not given');
  } finally {
    actTuning.hardAfterGiven = true;
  }
  // Not for a call the pattern does not name.
  assert.equal(actNow(db, { key: 'claude:hard6', project: repo, act: { command: 'pkill node' }, cls: 'full' }).kind, 'context', 'the soft one only');
  // A tiny model is never refused.
  assert.equal(actNow(db, { key: 'acp:hard7', project: repo, act, cls: 'tiny' }).kind, 'none');
});

test('the hook’s route: its bearer, the session, memory off, confidential; a note, a refusal, nothing', async () => {
  const hard = add(R, 'Never run npm run build in this folder: it is the live app.', { basis: 'user' });
  setTriggers(db, hard.id, [cmd('npm run build', true)], { hard: true });
  const soft = add(R, 'Docker builds need the base image pulled first.');
  setTriggers(db, soft.id, [cmd('docker build')]);
  const app = Fastify();
  const run = '0123456789ab';
  const lives: Record<string, { key: string; agent: string; cwd: string }> = { [run]: { key: 'claude:5f0c', agent: 'claude', cwd: repo }, ba9876543210: { key: 'acp:custom-act', agent: 'acp', cwd: repo } };
  triggerRoutes(app, { db, sessions: { liveByRun: (id: string) => (lives[id] as never) ?? null } });
  const hook = (body: object, token = memoryHookToken(run)) => app.inject({ method: 'POST', url: '/agent/claude/memory-act', headers: { authorization: `Bearer ${token}` }, payload: body });
  const bash = (command: string, cwd = repo, session = '5f0c') => hook({ session_id: session, tool_name: 'Bash', command, cwd });
  // A note: the answer Claude Code adds to the tool's result.
  const r = await bash('docker build -t x .');
  assert.equal(r.statusCode, 200);
  assert.equal(r.json().hookSpecificOutput.hookEventName, 'PreToolUse');
  assert.match(r.json().hookSpecificOutput.additionalContext, /^From memory, about this command:\n- Docker builds need the base image pulled first\. \[#\d+\]$/);
  assert.deepEqual((await bash('docker build -t x .')).json(), {}, 'once: then {}');
  assert.deepEqual((await bash('ls')).json(), {});
  // A hard rule: refused once, and the call goes through the next time.
  const denied = await bash('npm run build');
  assert.equal(denied.statusCode, 200);
  assert.equal(denied.json().hookSpecificOutput.hookEventName, 'PreToolUse');
  assert.equal(denied.json().hookSpecificOutput.permissionDecision, 'deny');
  assert.ok(denied.json().hookSpecificOutput.permissionDecisionReason.includes('Never run npm run build') && denied.json().hookSpecificOutput.permissionDecisionReason.endsWith(DENY_TAIL));
  assert.deepEqual((await bash('npm run build')).json(), {}, 'the retry goes through');
  assert.deepEqual((await bash('npm run build', wt, '5f0c')).json(), {}, '@project: not in a worktree');
  // The tool's name, not a command.
  const sc = add(R, 'Take screenshots only with the dev server up.');
  setTriggers(db, sc.id, [tool('ui_screenshot')]);
  assert.match((await hook({ session_id: '5f0c', tool_name: 'mcp__hydor__ui_screenshot', cwd: repo })).json().hookSpecificOutput.additionalContext, /^From memory, about this tool:/);
  // Who may ask.
  assert.equal((await bash('npm run build', repo, 'other')).statusCode, 403, 'another session');
  assert.equal((await hook({ session_id: '5f0c', tool_name: 'Bash', command: 'x' }, wikiHookToken(run))).statusCode, 403, 'the wiki hook’s bearer does not open it');
  assert.equal((await hook({ session_id: '5f0c', tool_name: 'Bash', command: 'x' }, 'nope')).statusCode, 403);
  assert.deepEqual((await hook({ session_id: '5f0c' })).json(), {}, 'no tool: nothing');
  // Memory off for the session, or confidential: nothing, and nothing recorded.
  const { setSessionExtra } = await import('../sessionExtra.ts');
  setSessionExtra(db, 'claude:5f0c', { memory: false });
  assert.deepEqual((await bash('docker build .', repo)).json(), {});
  setSessionExtra(db, 'claude:5f0c', { memory: true, confidential: true });
  assert.deepEqual((await bash('docker build .', repo)).json(), {});
  setSessionExtra(db, 'claude:5f0c', { memory: true, confidential: false });
  // Custom: the notes as text, a refusal as deny.
  const custom = (body: object) => app.inject({ method: 'POST', url: `/agent/run/${runToken('ba9876543210')}/memory-act`, payload: body });
  const cr = await custom({ tool: 'bash', command: 'docker build -t y .', cwd: repo, window: 32768, lean: true });
  assert.match(cr.json().text, /^From memory, about this command:/);
  assert.equal(cr.json().deny, undefined);
  const cd = await custom({ tool: 'bash', command: 'npm run build', cwd: repo, window: 200000 });
  assert.equal(cd.json().deny, true);
  assert.ok(cd.json().text.includes(DENY_TAIL));
  assert.deepEqual((await custom({ tool: 'bash', command: 'npm run build', cwd: repo, window: 200000 })).json(), { text: '' }, 'once');
  assert.deepEqual((await custom({ tool: 'bash', command: 'docker build', cwd: repo, window: 8000 })).json(), { text: '' }, 'a tiny window');
  assert.equal((await app.inject({ method: 'POST', url: '/agent/run/bad.token/memory-act', payload: { tool: 'bash' } })).statusCode, 403);
  await app.close();
});

// ---- Claude Code's settings ---------------------------------------------------------------------------------------------

test('Claude Code: the hook before commands and tools joins the others in the one --settings', async () => {
  const cfg = path.join(tmp, 'claude-config');
  fs.mkdirSync(cfg, { recursive: true });
  const run = '0123456789ab';
  const base = { cwd: other, sessionId: '11111111-2222-3333-4444-555555555555', pageServer: pageServerUrl(run) };
  const one = claudeSpec(base, { HYDOR_MEMORY_HOOKS: '1', CLAUDE_CONFIG_DIR: cfg });
  const hooks = settingsOf(one.args).settings.hooks as Record<string, { matcher: string; hooks: { type: string; command: string; args: string[]; timeout: number }[] }[]>;
  assert.equal(hooks.PreToolUse[0].matcher, 'Bash|mcp__.+');
  assert.equal(hooks.PreToolUse[0].hooks[0].timeout, 5);
  assert.ok(hooks.PreToolUse[0].hooks[0].args[2].endsWith('/agent/claude/memory-act'));
  assert.equal(hooks.PostToolUse[0].matcher, 'Read|Edit|MultiEdit|Write|NotebookEdit', 'the file hook as before');
  assert.equal(one.env.HYDOR_MEMORY_HOOK_TOKEN, memoryHookToken(run));
  assert.ok(!one.args.join(' ').includes(memoryHookToken(run)), 'the bearer is never in the settings');
  // With the wiki's hooks and another capability's --settings (its own PreToolUse kept, ours after it).
  const theirs = { enabledPlugins: {}, hooks: { PreToolUse: [{ matcher: 'Edit', hooks: [{ type: 'command', command: 'true' }] }], Stop: [{ hooks: [{ type: 'command', command: 'true' }] }] } };
  const all = claudeSpec({ ...base, add: { args: ['--settings', JSON.stringify(theirs)], instructions: [] } as never }, { HYDOR_MEMORY_HOOKS: '1', HYDOR_WIKI_AUTO_HOOKS: '1', CLAUDE_CONFIG_DIR: cfg });
  assert.equal(all.args.filter((a) => a === '--settings').length, 1, 'one --settings');
  const merged = settingsOf(all.args).settings.hooks as Record<string, { matcher?: string }[]>;
  assert.deepEqual(Object.keys(merged).sort(), ['PostCompact', 'PostToolUse', 'PreCompact', 'PreToolUse', 'Stop']);
  assert.deepEqual(merged.PreToolUse.map((h) => h.matcher), ['Edit', 'Bash|mcp__.+'], 'theirs first, then ours');
  assert.equal(merged.Stop.length, 1);
  // Memory off, or hooks turned off in the user's settings: no hook.
  assert.equal(claudeSpec(base, { CLAUDE_CONFIG_DIR: cfg }).args.includes('--settings'), false, 'memory off');
  fs.writeFileSync(path.join(cfg, 'settings.json'), JSON.stringify({ disableAllHooks: true }));
  assert.equal(claudeSpec(base, { HYDOR_MEMORY_HOOKS: '1', CLAUDE_CONFIG_DIR: cfg }).args.includes('--settings'), false, 'hooks off');
  fs.rmSync(path.join(cfg, 'settings.json'));
  // The script posts the tool, the command (Bash only) and the folder, and prints the app's answer.
  const h = hooks.PreToolUse[0].hooks[0];
  const answer = JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: 'Never.' } });
  const got: { auth?: string; body?: unknown }[] = [];
  const server = http.createServer((req, res) => {
    let b = '';
    req.on('data', (x) => (b += x));
    req.on('end', () => {
      got.push({ auth: req.headers.authorization, body: JSON.parse(b) });
      res.setHeader('content-type', 'application/json');
      res.end(answer);
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/agent/claude/memory-act`;
  const feed = (input: unknown) =>
    new Promise<string>((resolve, reject) => {
      const p = spawn(h.command, [h.args[0], h.args[1], url], { env: { ...process.env, HYDOR_MEMORY_HOOK_TOKEN: 'tok' } });
      let o = '';
      p.stdout.on('data', (x) => (o += x));
      p.on('error', reject);
      p.on('close', () => resolve(o));
      p.stdin.end(typeof input === 'string' ? input : JSON.stringify(input));
    });
  assert.equal(await feed({ session_id: 's1', hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'pkill -f node', description: 'x' }, cwd: '/r' }), answer);
  await feed({ session_id: 's1', hook_event_name: 'PreToolUse', tool_name: 'mcp__hydor__ui_screenshot', tool_input: { url: 'http://secret' }, cwd: '/r' });
  server.close();
  assert.deepEqual(got[0], { auth: 'Bearer tok', body: { session_id: 's1', tool_name: 'Bash', command: 'pkill -f node', cwd: '/r' } });
  assert.deepEqual(got[1].body, { session_id: 's1', tool_name: 'mcp__hydor__ui_screenshot', cwd: '/r' }, 'a tool’s input is never sent');
  assert.equal(await feed('not json at all'), '', 'a bad input: nothing, no crash');
});

// ---- Codex and ACP agents: the commands of a turn, with the next message ----------------------------------------------

const toolItem = (t: Partial<ToolInfo>, i: number): TimelineItem => ({ kind: 'tool', id: `t${i}`, seq: i, tool: { name: 'exec_command', category: 'command', title: 'ls', status: 'ok', ...t } as ToolInfo });

test('the commands a turn ran are kept for the next message, and its rule notes come with it once', async () => {
  const items: TimelineItem[] = [
    toolItem({ title: 'git status' }, 1),
    toolItem({ title: 'gh release create v2 --notes-file n.md', cwd: 'web' }, 2),
    toolItem({ title: 'gh release create v2 --notes-file n.md', cwd: 'web' }, 3),
    toolItem({ title: 'Poll process 7' }, 4),
    toolItem({ title: 'rm -rf x', status: 'declined' }, 5),
    toolItem({ name: 'mcp__hydor__ui_screenshot', category: 'mcp', title: 'ui_screenshot' }, 6),
    toolItem({ name: 'Read', category: 'read', title: 'a.ts' }, 7),
    { kind: 'assistant', id: 'a8', seq: 8, text: 'git commit' } as TimelineItem,
  ];
  const acts = actsOf(items, repo, 0);
  assert.deepEqual(acts, [{ command: 'git status', cwd: repo }, { command: 'gh release create v2 --notes-file n.md', cwd: path.join(repo, 'web') }, { tool: 'mcp__hydor__ui_screenshot', cwd: repo }], 'commands and tools, once, not polls, declined or files');
  assert.deepEqual(actsOf(items, repo, 3).length, 1, 'from where the turn began');
  const rule = add(R, 'Create a release only after the tag is pushed.');
  setTriggers(db, rule.id, [cmd('gh release create')]);
  const key = 'codex:next';
  addActs(key, acts);
  addActs(key, [{ command: 'ls' }]);
  const pending = takeActs(key);
  assert.equal(pending.length, 4);
  assert.deepEqual(takeActs(key), [], 'taken once');
  const text = await messageAdditions(db, { key, cwd: repo, query: 'ok', cls: 'full', commands: pending, search: false });
  assert.match(text, /^From memory, about commands run since the last message:\n- Create a release only after the tag is pushed\. \[#\d+\]$/);
  assert.ok(givenRefs(db, key).has(noteRef(rule.id)));
  assert.equal(await messageAdditions(db, { key, cwd: repo, query: 'ok', cls: 'full', commands: pending, search: false }), '', 'once');
  assert.equal(await messageAdditions(db, { key: 'codex:other', cwd: repo, query: 'ok', cls: 'full', commands: [{ command: 'ls' }], search: false }), '', 'a command no rule names');
  assert.equal(await messageAdditions(db, { key: 'codex:tiny', cwd: repo, query: 'ok', cls: 'tiny', commands: pending, search: false }), '', 'a tiny model');
  // What the Claude hook gave already is not given again, and the budget is the file touch's.
  const many = [1, 2, 3].map((i) => add(R, `Rule ${i} for terraform destroy.`));
  many.forEach((e) => setTriggers(db, e.id, [cmd('terraform destroy')]));
  const direct = actNotes(db, { key: 'codex:budget', project: repo, acts: [{ command: 'terraform destroy' }], notes: 2, chars: 800 });
  assert.equal(direct.ids.length, 2);
  assert.equal(actNotes(db, { key: 'codex:budget', project: repo, acts: [], notes: 2, chars: 800 }).text, '');
  recordGiven(db, 'claude:hooked', many.map((e) => noteRef(e.id)));
  assert.equal(actNotes(db, { key: 'claude:hooked', project: repo, acts: [{ command: 'terraform destroy' }], notes: 2, chars: 800 }).text, '');
});

// ---- remember -----------------------------------------------------------------------------------------------------------

/** What the user typed in every session here: what a "user" rule quotes. */
const SAID = 'Never use pkill -f. Always tag releases with an annotated tag. Release notes come from the CHANGELOG. Never run gh release create before the tag.';
const timeline = async () => ({ parser: { items: [{ kind: 'user', id: 'u1', text: SAID }] } });
const ctxOf = (key: string, cwd: string): RunCtx => ({ runId: 'r', key, agent: 'claude', cwd, deps: { db, broadcast: () => {}, sessions: { summary: () => null, timeline } } as unknown as RunCtx['deps'] });
const tools = (key: string, cwd: string) => {
  const ctx = ctxOf(key, cwd);
  const by = (name: string) => memoryTools(ctx).find((t) => t.name === name)!;
  return { remember: (a: Record<string, unknown>) => Promise.resolve(by('remember').run(a, ctx)).then(String), recall: (a: Record<string, unknown>) => Promise.resolve(by('recall').run(a, ctx)).then(String) };
};
const idIn = (r: string) => Number(/#(\d+)/.exec(r)![1]);

test('remember: when and hard are checked before anything is saved, kept on replaces, shown by recall', async () => {
  const { remember, recall } = tools('claude:rem', repo);
  const ok = await remember({ text: 'Run gh release create only after the tag is pushed.', scope: 'repo', basis: 'checked', when: ['gh release create', 'git push --tags'] });
  assert.match(ok, /^Remembered as #\d+ \(this project\)\. It comes to an agent about to run: gh release create, git push --tags\.$/);
  const id = idIn(ok);
  assert.deepEqual(triggersOf(db, [id]).get(id)!.map(whenText), ['gh release create', 'git push --tags']);
  assert.ok(triggersOf(db, [id]).get(id)!.every((t) => t.source === 'agent' && !t.hard));
  // recall shows them.
  assert.match(await recall({ query: 'gh release create tag pushed' }), new RegExp(`#${id} · this project · changed just now · checked · when: gh release create, git push --tags: Run gh release`));
  // Refused, and nothing saved: a bad pattern, too many, @project outside a project, a session note, hard without the user's word, hard without when.
  const before = store.entries(db, {}).length;
  const reject = (a: Record<string, unknown>, re: RegExp) => remember(a).then(() => assert.fail('saved'), (e) => assert.match((e as Error).message, re));
  await reject({ text: 'Never do x1 now.', scope: 'repo', when: ['git'] }, /alone fires on too many commands.*Nothing was saved/);
  await reject({ text: 'Never do x2 now.', scope: 'repo', when: ['a1b', 'a2b', 'a3b', 'a4b', 'a5b'] }, /At most 4 patterns/);
  await reject({ text: 'Never do x3 now.', scope: 'global', when: ['npm run build @project'] }, /@project is for notes about a project/);
  await reject({ text: 'Never do x4 now.', scope: 'session', when: ['wrangle deploy'] }, /session note takes no "when"/);
  await reject({ text: 'Never do x5 now.', scope: 'repo', basis: 'checked', hard: true, when: ['pkill -f'] }, /basis "user"/);
  await reject({ text: 'Never use pkill on x6.', scope: 'repo', basis: 'user', quote: 'Never use pkill -f', hard: true }, /needs "when"/);
  await reject({ text: 'Never do x7 now.', scope: 'repo', when: ['tool:two words'] }, /tool name|tool pattern/);
  assert.equal(store.entries(db, {}).length, before, 'nothing saved');
  // Hard, from the user's word.
  const hard = await remember({ text: 'Never use pkill -f: stop a process by its PID.', scope: 'repo', basis: 'user', quote: 'Never use pkill -f', hard: true, when: ['pkill -f'] });
  assert.match(hard, /the first such call in each session is refused once with this note as the reason\.$/);
  const hid = idIn(hard);
  assert.ok(triggersOf(db, [hid]).get(hid)![0].hard);
  assert.match(await recall({ query: 'pkill by PID' }), /when: pkill -f \(hard\)/);
  // The user's own note: patterns, no @project.
  const mine = await remember({ text: 'Always tag releases with an annotated tag.', scope: 'global', basis: 'user', quote: 'Always tag releases', when: ['git tag'] });
  assert.ok(triggersOf(db, [idIn(mine)]).get(idIn(mine))!.length === 1);
  // replaces keeps the patterns; new ones replace; [] takes them away; hard alone changes the flag.
  await remember({ text: 'Run gh release create only after the tag is pushed and the build is green.', replaces: id });
  assert.deepEqual(triggersOf(db, [id]).get(id)!.map(whenText), ['gh release create', 'git push --tags'], 'kept');
  assert.match(await remember({ text: 'Run gh release create only after the tag is pushed and CI is green.', replaces: id, when: ['gh release create @project'] }), /^Updated #\d+ \(this project\)\. It comes to an agent about to run: gh release create @project\.$/);
  assert.deepEqual(triggersOf(db, [id]).get(id)!.map(whenText), ['gh release create @project'], 'replaced');
  await reject({ text: 'Make it hard without the word.', replaces: id, basis: 'checked', hard: true }, /basis "user"/);
  const word = { basis: 'user', quote: 'Never run gh release create before the tag' };
  await remember({ text: 'Never run gh release create before the tag is pushed.', replaces: id, ...word, hard: true });
  assert.ok(triggersOf(db, [id]).get(id)![0].hard, 'hard alone: the patterns it has');
  await remember({ text: 'Never run gh release create before the tag is pushed (soft now).', replaces: id, ...word, hard: false });
  assert.ok(!triggersOf(db, [id]).get(id)![0].hard);
  await remember({ text: 'Release notes come from the CHANGELOG.', replaces: id, ...word, when: [] });
  assert.equal(triggersOf(db, [id]).size, 0, '[] takes them away');
  // The same words again: the kept note takes the patterns when it has none.
  assert.match(await remember({ text: 'Release notes come from the CHANGELOG.', scope: 'repo', ...word, when: ['changelog-tool run'] }), /^Already remembered as #\d+\. It comes to an agent about to run: changelog-tool run\.$/);
  assert.equal(triggersOf(db, [id]).get(id)!.length, 1);
  // A rule that fires: the note reaches an agent about to run the command.
  assert.equal(actNow(db, { key: 'claude:rem2', project: repo, act: { command: 'pkill -f node', cwd: repo }, cls: 'full' }).kind, 'deny');
  // The tool's own description says so.
  const text = memoryTools(ctxOf('claude:d', repo)).find((t) => t.name === 'remember')!;
  assert.match(text.description, /"when"/);
  assert.ok((text.inputSchema as { properties: Record<string, unknown> }).properties.when && (text.inputSchema as { properties: Record<string, unknown> }).properties.hard);
});

// ---- the tidy-up's step -----------------------------------------------------------------------------------------------

test('a note reads as a rule by its words', () => {
  assert.ok(readsAsRule('Never run pkill -f.') && readsAsRule('Always tag the release first.') && readsAsRule('Run it before committing.') && readsAsRule('Use X instead of Y.'));
  assert.ok(!readsAsRule('The server is written in TypeScript.') && !readsAsRule('The database has twelve tables.'));
});

test('backfill: which proposed patterns are kept (the grammar, the 5% rule, @project, at most 4)', () => {
  const e = add(R, 'Never run npm run build here.');
  const many = Array.from({ length: 200 }, (_, i) => (i % 2 ? `git status ${i}` : `ls ${i}`));
  const commands = [...many, ...Array.from({ length: 5 }, (_, i) => `gh release create v${i}`), ...Array.from({ length: 30 }, (_, i) => `git commit -m ${i}`)];
  const r = acceptWhen(e, ['gh release create', 'git commit', 'git', 'echo "x"', 'tool:ui_screenshot', 'npm run build @project', 'pkill', 'gh release create'], commands);
  assert.deepEqual(r.kept.map(whenText), ['gh release create', 'npm run build @project', 'pkill'], 'git commit fires on 30 of 235: too broad; a repeat counts once');
  const why = (w: string) => r.dropped.find((d) => d.when === w)?.why ?? '';
  assert.match(why('git commit'), /^fires on 13% of the last 235 commands$/);
  assert.match(why('git'), /alone/);
  assert.match(why('echo "x"'), /plain words/);
  assert.match(why('tool:ui_screenshot'), /commands only/);
  // A short history does not make a rare command look common: the share is over at least BROAD_MIN_SAMPLE.
  const few = acceptWhen(e, ['gh release create'], ['gh release create v1', 'ls', 'ls']);
  assert.equal(few.kept.length, 1, `3 commands, 1 match: 1% of ${BROAD_MIN_SAMPLE}`);
  assert.equal(acceptWhen(e, ['gh release create'], Array.from({ length: BROAD_MIN_SAMPLE }, () => 'gh release create')).kept.length, 0, 'every command');
  // @project is for a project’s note; the user’s own note cannot say it.
  const mine = add(G, 'Always annotate tags.');
  assert.equal(acceptWhen(mine, ['git tag @project', 'git tag'], []).kept.map(whenText).join(), 'git tag');
  assert.equal(acceptWhen(e, 'git commit' as never, []).kept.length, 0, 'not a list');
  assert.equal(acceptWhen(e, ['a1b', 'a2b', 'a3b', 'a4b', 'a5b'], []).kept.length, MAX_TRIGGERS);
});

/** A made-up helper: answers the notes it is shown by what `answer` says of each. */
const helper = (answer: (id: number, text: string) => string[] | null, seen: string[] = []): Ask => async (q) => {
  seen.push(q.prompt);
  const notes = [...q.prompt.matchAll(/^\[(\d+)\] \([^)]*\) (.*)$/gm)].flatMap((m) => {
    const when = answer(Number(m[1]), m[2]);
    return when ? [{ id: Number(m[1]), when }] : [];
  });
  return { notes };
};

test('backfill: rule notes without triggers are asked about 40 to a question and 2 questions at most; each is asked once; what is kept is undoable', async () => {
  store.clearAll(db);
  const rules = Array.from({ length: BACKFILL_BATCH * BACKFILL_QUESTIONS + 10 }, (_, i) => add(R, `Never run wrangle-${i} deploy on Fridays: the cache is cold.`));
  const fact = add(R, 'The shop is written in TypeScript and deployed with wrangle.');
  const had = add(R, 'Never run old-tool without --safe.');
  setTriggers(db, had.id, [cmd('old-tool')]);
  const gone = add(R, 'Never run gone-tool.');
  store.deleteEntry(db, gone.id, { source: 'user' });
  const cands = backfillCandidates(db, Date.now());
  assert.equal(cands.length, BACKFILL_BATCH * BACKFILL_QUESTIONS, 'two questions’ worth');
  assert.ok(!cands.some((c) => c.id === fact.id || c.id === had.id || c.id === gone.id), 'not a fact, not one that has triggers, not a deleted one');
  const name = (id: number) => /wrangle-\d+/.exec(store.getEntry(db, id)!.text)![0];
  const [c0, c1, c2] = cands.map((c) => c.id);
  const seen: string[] = [];
  const sample = ['git status', 'ls'];
  const ask = helper((id) => (id === c0 ? [`${name(c0)} deploy`, 'git'] : id === c1 ? [`${name(c1)} deploy @project`, 'tool:x_y'] : id === c2 ? ['ls'] : null), seen);
  const changes = await backfillTriggers(db, ask, Date.now(), { commands: () => sample });
  assert.equal(seen.length, BACKFILL_QUESTIONS, 'two questions');
  assert.ok(seen[0].includes('<notes>') && seen[0].split('\n').filter((l) => /^\[\d+\]/.test(l)).length === BACKFILL_BATCH);
  assert.deepEqual(changes.map((c) => c.entry).sort(), [c0, c1].sort(), 'c2: ls alone is not a pattern');
  assert.deepEqual(changes.find((c) => c.entry === c0)!.triggers, [`${name(c0)} deploy`]);
  assert.deepEqual(changes.find((c) => c.entry === c1)!.triggers, [`${name(c1)} deploy @project`]);
  assert.equal(changes[0].action, 'updated');
  assert.equal(changes[0].source, 'auto');
  const t = triggersOf(db, [c0, c1]);
  assert.ok(t.get(c0)!.every((x) => x.source === 'auto' && !x.hard), 'auto, never hard');
  // They fire.
  assert.deepEqual(firings(db, { project: repo, acts: [{ command: `${name(c0)} deploy prod`, cwd: repo }] }).map((f) => f.entry.id), [c0]);
  // Asked once: the next tidy-up asks about the rest, not these again.
  const seen2: string[] = [];
  await backfillTriggers(db, helper(() => null, seen2), Date.now(), { commands: () => sample });
  assert.equal(seen2.length, 1, 'ten notes left');
  assert.ok(!seen2[0].includes(`[${c0}]`));
  assert.equal((await backfillTriggers(db, helper(() => null), Date.now(), { commands: () => sample })).length, 0);
  // A note changed since is asked again.
  store.updateEntry(db, c2, 'Never run wrangle-2 deploy on Fridays or Saturdays.', { source: 'user' });
  assert.deepEqual(backfillCandidates(db, Date.now()).map((c) => c.id), [c2]);
  // The tidy-up lists them, undoTidy takes them away, and the helper failing leaves the rest of the tidy-up alone.
  store.clearAll(db);
  const r1 = add(R, 'Never run wrangle-9 deploy on Fridays.');
  const report = await tidy(db, async (q) => (q.system.includes('give a rule to an agent') ? { notes: [{ id: r1.id, when: ['wrangle-9 deploy'] }] } : { ops: [], notes: [], titles: [] }), Date.now());
  assert.equal(report.upkeepError, undefined, report.upkeepError);
  const i = report.changes.findIndex((c) => c.triggers);
  assert.ok(i >= 0, JSON.stringify(report.changes));
  assert.equal(triggersOf(db, [r1.id]).get(r1.id)?.length, 1);
  undoTidy(db, i);
  assert.equal(triggersOf(db, [r1.id]).size, 0, 'undone');
  assert.equal(store.getEntry(db, r1.id)!.text, 'Never run wrangle-9 deploy on Fridays.', 'the note itself is untouched');
  assert.ok(kvGet(db, 'memory.triggers.asked'));
  store.clearAll(db);
  const r2 = add(R, 'Never run wrangle-8 deploy on Fridays.');
  const failing = await tidy(db, async (q) => {
    if (q.system.includes('give a rule to an agent')) throw new Error('the helper is down');
    return { ops: [], notes: [], titles: [] };
  }, Date.now());
  assert.match(failing.upkeepError ?? '', /giving rules their triggers: the helper is down/);
  assert.equal(failing.error, undefined, 'the rest of the tidy-up went on');
  assert.equal(backfillCandidates(db, Date.now()).some((c) => c.id === r2.id), true, 'asked again next time');
});

test('the commands of a project’s sessions are read for the 5% rule: its own sessions only, newest first', () => {
  store.clearAll(db);
  db.prepare("insert into app_sessions (key, cwd, updated_at) values ('claude:p1', ?, 3), ('claude:p2', ?, 2), ('claude:wt', ?, 4), ('claude:o', ?, 1)").run(repo, path.join(repo, 'web'), wt, other);
  const put = db.prepare("insert into chunk_text (key, kind, ts, text) values (?, ?, ?, ?)");
  put.run('claude:p1', 'command', 10, 'git status');
  put.run('claude:p1', 'user', 11, 'a message, not a command');
  put.run('claude:p2', 'command', 12, 'npm test');
  put.run('claude:wt', 'command', 13, 'worktree cmd');
  put.run('claude:o', 'command', 14, 'other cmd');
  return import('./triggers-backfill.ts').then(({ recentCommands }) => {
    assert.deepEqual(recentCommands(db, repo), ['worktree cmd', 'npm test', 'git status'], 'a worktree’s sessions are the project’s too (their folder’s project is this one)');
    assert.equal(recentCommands(db, repo, 1).length, 1);
    assert.equal(recentCommands(db, null).length, 4, 'the user’s own: every session’s commands');
    assert.deepEqual(recentCommands(db, '/nowhere'), []);
  });
});

test('how long a command waits for its rules: measured', () => {
  store.clearAll(db);
  for (let i = 0; i < 300; i++) {
    const e = add(i % 3 ? R : G, `Rule ${i} about the tool-${i} command and what to do before it.`);
    setTriggers(db, e.id, [cmd(`tool-${i} run`), cmd(`tool-${i} deploy @project`.replace(' @project', i % 3 ? ' @project' : ''))].slice(0, 2).map((t) => (i % 3 ? t : { ...t, here: false })));
  }
  const act: Act = { command: 'cd web && git add -A && git commit -m "x" && tool-299 run --fast | tee out.log', cwd: repo };
  actNow(db, { key: 'claude:warm', project: repo, act, cls: 'full' });
  const runs = 200;
  const t0 = process.hrtime.bigint();
  for (let i = 0; i < runs; i++) actNow(db, { key: `claude:lat${i}`, project: repo, act, cls: 'full' });
  const ms = Number(process.hrtime.bigint() - t0) / 1e6 / runs;
  console.log(`     (300 notes, 600 patterns: ${ms.toFixed(2)} ms a command, in the app)`);
  assert.ok(ms < 20, `${ms} ms`);
});

// ---- run ---------------------------------------------------------------------------------------------------------------

for (const [name, fn] of tests) {
  store.clearAll(db);
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n     ${(e as Error).stack?.split('\n').slice(0, 5).join('\n     ')}`);
  }
}
db.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passed}/${tests.length} passed`);
process.exit(passed === tests.length ? 0 : 1);
