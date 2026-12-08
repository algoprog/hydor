// Checks for Rules (server/rules): the matcher on commands (pipes, &&, quoting, subshells, sudo, env, inline code, git's
// branches and repositories, hosts), files (.. and symlinks), connected apps' tools (their arguments, "only what this
// session made") and the web; the layers and the strictest verdict, Allow's cover of a whole call; words to a rule with a
// stand-in for the helper model and its examples checked by the matcher; the offer after three approvals; what each
// program cannot enforce; and each way the verdict reaches a program: Claude Code's settings and hook script, the hook's
// route for Claude Code and Codex, Custom's route, Hydor's own tools and the Outbox's gate for connected apps. Synthetic
// data only; no model and no network (a local server stands in for Hydor where the hook script needs one).
//   OUTDIR=dist/dev node scripts/build-server.mjs server/rules/rules-test.ts
//   DATA_DIR=/tmp/hydor-test-rules node dist/dev/rules-test.js
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import { readCall, ruleText, targetPieces, type Rule, type RuleCall, type RuleTarget, type RuleVerdict } from '../../shared/rules.ts';
import type { ApprovalRequest } from '../../shared/types.ts';
import { claudeSpec, settingsOf } from '../agents/claude.ts';
import { openDb } from '../db.ts';
import type { RunCtx } from '../features/types.ts';
import { pageServerUrl, runToken } from '../mcp.ts';
import { notesOf } from '../notes.ts';
import { setSessionExtra } from '../sessionExtra.ts';
import { createSpace, deleteSpace } from '../spaces/index.ts';
import { appTables } from '../connections/apps.ts';
import { outboxTables } from '../outbox/index.ts';
import { checkCommand } from '../agent/shell.ts';
import { askRules, RULES_UNANSWERED } from '../agent/rules-client.ts';
import { claudeCalls, codexCalls, customCalls, hydorCalls, acpCalls } from './calls.ts';
import { ruleReach, slimCalls } from './enforce.ts';
import { claudeRulesHook, codexRulesHookCommand, rulesHookScript, rulesHookToken, rulesHookRunOf } from './hook.ts';
import { dropScopeRules, ensureRulesMarker, rulesMarker, syncRulesMarker } from './marker.ts';
import { _setRulesModel, rules as rulesFeature, ruleCard } from './index.ts';
import { factsOf, forgetGit, withGit } from './match.ts';
import * as store from './store.ts';
import { draftFromWords, examplesFor } from './words.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-rules-test-')));
const db = openDb(path.join(tmp, 'test.db'));
appTables(db);
outboxTables(db);
let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

// A repository on branch feature, its origin algoprog/hydor and a fork; a folder outside it; a link inside it that leads out.
const repo = path.join(tmp, 'hydor');
fs.mkdirSync(path.join(repo, '.git'), { recursive: true });
fs.mkdirSync(path.join(repo, 'web'), { recursive: true });
fs.writeFileSync(path.join(repo, '.git', 'HEAD'), 'ref: refs/heads/feature\n');
fs.writeFileSync(
  path.join(repo, '.git', 'config'),
  '[core]\n\tbare = false\n[remote "origin"]\n\turl = git@github.com:algoprog/hydor.git\n[remote "fork"]\n\turl = https://github.com/someone/hydor.git\n[branch "feature"]\n\tremote = origin\n\tmerge = refs/heads/feature\n',
);
const outside = path.join(tmp, 'outside');
fs.mkdirSync(outside, { recursive: true });
fs.symlinkSync(outside, path.join(repo, 'out'));

let n = 0;
const rule = (action: Rule['action'], targets: RuleTarget[], words = `rule ${++n}`, layer: Rule['layer'] = 'everyone', scope = ''): Rule => ({ id: `r${n}`, layer, scope, action, words, targets, on: true, createdAt: 0, updatedAt: 0 });
const cmd = (command: string, cwd = repo): RuleCall => ({ kind: 'command', command, cwd });
const verdict = (rules: Rule[], calls: RuleCall[], cwd = repo) => store.judge(rules, calls, { cwd, made: () => false });
const act = (rules: Rule[], c: RuleCall | string, cwd = repo) => verdict(rules, [typeof c === 'string' ? cmd(c, cwd) : c], cwd).action;

// ---- commands ----------------------------------------------------------------------------------------------------------

const pushMain: RuleTarget = { kind: 'command', program: 'git', sub: ['push'], branch: ['main'], repo: ['algoprog/hydor'] };

test('a push to main of algoprog/hydor is blocked however the command is written', () => {
  const r = [rule('block', [pushMain], 'never push to main in algoprog/hydor')];
  for (const c of [
    'git push origin main',
    'git "push" \'origin\' "main"',
    'echo ok | git push origin main',
    'npm test && git push origin main',
    'false || git push origin main',
    '(git push origin HEAD:main)',
    'git push origin feature:main',
    'git push origin refs/heads/main',
    'sudo git push origin main',
    'env GIT_TRACE=1 git push origin main',
    'GIT_TRACE=1 git push origin main',
    'timeout 30 git push origin main',
    'git -C . push origin main',
  ])
    assert.equal(act(r, c), 'block', c);
  // Not that push.
  for (const c of ['git push origin feature', 'git push fork main', 'git status', 'git log main', 'echo git push origin main']) assert.equal(act(r, c), null, c);
  // On main, a push without a refspec goes to its upstream: main.
  withGit({ branch: 'main', remotes: { origin: 'git@github.com:algoprog/hydor.git' }, upstream: { main: { remote: 'origin', merge: 'refs/heads/main' } } }, () => assert.equal(act(r, 'git push'), 'block'));
  // Pushing every branch may push main: it asks.
  const all = verdict(r, [cmd('git push --all origin')]);
  assert.equal(all.action, 'ask');
  assert.equal(all.unsure, true);
});

test('what cannot be read for sure asks, never allows: inline code, a variable, a shell the parser does not read', () => {
  const r = [rule('block', [pushMain])];
  for (const c of ['python3 -c "import os; os.system(\'git push origin main\')"', 'bash -c "$CMD"', 'eval "$(cat x)"', 'git push origin "$BRANCH"']) {
    const v = verdict(r, [cmd(c)]);
    assert.equal(v.action, 'ask', c);
    assert.equal(v.unsure, true, c);
  }
  // PowerShell: Claude Code's tool that the parser does not read.
  assert.equal(verdict(r, claudeCalls('PowerShell', { command: 'git push origin main' }, repo)).action, 'ask');
  // A command read without doubt that has nothing to do with the rule says nothing.
  assert.equal(act(r, 'python3 -c "print(1)"'), null);
});

test('options, force pushes, and "except" that must cover every branch', () => {
  const force = [rule('block', [{ kind: 'command', program: 'git', sub: ['push'], flags: ['--force', '-f'] }])];
  for (const c of ['git push -f origin x', 'git push --force origin x', 'git push -fu origin x', 'git push origin +x']) assert.equal(act(force, c), 'block', c);
  for (const c of ['git push --force-with-lease origin x', 'git push origin x']) assert.equal(act(force, c), null, c);
  const onlyFeatures = [rule('block', [{ kind: 'command', program: 'git', sub: ['push'], except: { branch: ['feature/*'] } }], 'only push to feature branches')];
  assert.equal(act(onlyFeatures, 'git push origin feature/a'), null);
  assert.equal(act(onlyFeatures, 'git push origin feature/a main'), 'block', 'one branch excepted does not lift the rule for the other');
  assert.equal(act(onlyFeatures, 'git push origin main'), 'block');
});

test('files a command names: rm outside the folder, by .. and through a link', () => {
  const r = [rule('block', [{ kind: 'command', program: 'rm', where: 'outside' }], 'no rm outside the folder')];
  assert.equal(act(r, 'rm -rf ../outside/x'), 'block');
  assert.equal(act(r, `rm ${path.join(outside, 'x')}`), 'block');
  assert.equal(act(r, 'rm -rf web/build'), null);
  assert.equal(act(r, 'rm notes.txt ../outside/x'), 'block', 'one file outside is enough');
  // Inside by its path, outside where the link leads: it may be either, so it asks.
  const v = verdict(r, [cmd('rm out/x')]);
  assert.equal(v.action, 'ask');
  assert.equal(v.unsure, true);
  // A cd somewhere not known: every relative path may be anywhere.
  assert.equal(verdict(r, [cmd('cd "$D" && rm x')]).action, 'ask');
  // sudo is seen through.
  assert.equal(act(r, 'sudo rm -rf /etc/x'), 'block');
});

test('hosts and sending: curl to a host, the web rule for sending only', () => {
  const host = [rule('block', [{ kind: 'command', program: 'curl', host: ['evil.example'] }])];
  assert.equal(act(host, 'curl https://api.evil.example/x'), 'block', 'a subdomain');
  assert.equal(act(host, 'curl -s https://good.example/x'), null);
  assert.equal(act(host, 'curl https://evil.example.org/x'), null, 'another domain that only starts the same');
  const send = [rule('block', [{ kind: 'web', domains: ['paste.example'], how: 'send' }])];
  assert.equal(act(send, 'curl -d @notes.txt https://paste.example/new'), 'block');
  assert.equal(act(send, 'curl -X POST https://paste.example/new'), 'block');
  assert.equal(act(send, 'curl https://paste.example/page'), null, 'fetching is not sending');
  assert.equal(act(send, { kind: 'web', url: 'https://www.paste.example/x', send: true }), 'block');
  assert.equal(act(send, { kind: 'web', url: 'https://www.paste.example/x', send: false }), null);
  // ssh's machine.
  const ssh = [rule('ask', [{ kind: 'command', program: '*', host: ['prod.example'] }])];
  assert.equal(act(ssh, 'ssh deploy@prod.example uptime'), 'ask');
  assert.equal(act(ssh, 'ssh deploy@staging.example uptime'), null);
});

test('git and gh read the repository: -R, the folder’s remotes, a folder not known', () => {
  const r = [rule('block', [{ kind: 'command', program: 'gh', sub: ['pr', 'merge'], repo: ['algoprog/hydor'] }])];
  assert.equal(act(r, 'gh pr merge 12 -R algoprog/hydor'), 'block');
  assert.equal(act(r, 'gh pr merge 12 --repo=someone/other'), null);
  // In the repository, gh may take either remote: the rule may apply, so it asks.
  assert.equal(act(r, 'gh pr merge 12'), 'ask');
  assert.equal(act(r, 'gh pr merge 12', outside), 'ask', 'no repository known: it asks');
});

// ---- files ---------------------------------------------------------------------------------------------------------------

test('file rules: paths with ~ and **, .., a link that leads out, a command’s own writes', () => {
  const ssh = [rule('block', [{ kind: 'file', ops: ['write'], paths: ['~/.ssh/**'] }])];
  assert.equal(act(ssh, { kind: 'file', op: 'write', path: path.join(os.homedir(), '.ssh', 'config'), cwd: repo }), 'block');
  assert.equal(act(ssh, { kind: 'file', op: 'read', path: path.join(os.homedir(), '.ssh', 'config'), cwd: repo }), null, 'reading is not writing');
  assert.equal(act(ssh, { kind: 'file', op: 'delete', path: '~/.ssh/known_hosts', cwd: repo }), 'block', 'deleting is writing');
  const out = [rule('block', [{ kind: 'file', ops: ['write'], where: 'outside' }])];
  assert.equal(act(out, { kind: 'file', op: 'write', path: path.join(repo, '..', 'outside', 'a.txt'), cwd: repo }), 'block');
  assert.equal(act(out, { kind: 'file', op: 'write', path: path.join(repo, 'web', 'a.txt'), cwd: repo }), null);
  assert.equal(verdict(out, [{ kind: 'file', op: 'write', path: path.join(repo, 'out', 'a.txt'), cwd: repo }]).action, 'ask', 'through the link: maybe');
  assert.equal(verdict(out, [{ kind: 'file', op: 'write', path: '', cwd: repo }]).action, 'ask', 'a file not known');
  const etc = [rule('block', [{ kind: 'file', ops: ['write'], paths: ['/etc/**'] }])];
  assert.equal(act(etc, 'echo 127.0.0.1 x >> /etc/hosts'), 'block', 'a redirect');
  assert.equal(act(etc, 'cp a.txt /etc/x.conf'), 'block');
  const env = [rule('ask', [{ kind: 'file', ops: ['read'], paths: ['*.env'] }])];
  assert.equal(act(env, 'cat config/prod.env'), 'ask', 'a name without a slash, anywhere');
  // A patch's files (apply_patch), each of them.
  const patch = '*** Begin Patch\n*** Update File: web/a.ts\n@@\n-a\n+b\n*** Add File: ../outside/b.ts\n+x\n*** End Patch';
  assert.equal(verdict(out, codexCalls('apply_patch', { command: patch }, repo)).action, 'block');
});

// ---- tools and the web ---------------------------------------------------------------------------------------------------

test('connected apps’ tools: by name, by their inputs (missing: maybe), every value for an Allow', () => {
  const send = [rule('block', [{ kind: 'tool', app: 'gmail', tools: ['send_*'] }], 'never send email')];
  assert.equal(act(send, readCall('gmail: send_email {"to":"a@b.example"}', repo)), 'block');
  assert.equal(act(send, readCall('gmail: create_draft {"to":"a@b.example"}', repo)), null);
  assert.equal(act(send, readCall('outlook: send_email {}', repo)), null);
  const gh = [rule('block', [{ kind: 'tool', app: 'github', tools: ['create_*', 'merge_*'], args: [{ name: 'owner/repo', values: ['algoprog/hydor'] }] }])];
  assert.equal(act(gh, readCall('github: create_pull_request {"owner":"algoprog","repo":"hydor"}', repo)), 'block');
  assert.equal(act(gh, readCall('github: create_pull_request {"owner":"someone","repo":"hydor"}', repo)), null);
  assert.equal(verdict(gh, [readCall('github: create_pull_request {"title":"x"}', repo)]).action, 'ask', 'without the inputs it reads');
  // Several recipients: one is enough to block; an Allow needs them all.
  const to = [rule('block', [{ kind: 'tool', app: 'gmail', tools: ['send_email'], args: [{ name: 'to', values: ['*@rival.example'] }] }])];
  assert.equal(act(to, readCall('gmail: send_email {"to":["me@home.example","x@rival.example"]}', repo)), 'block');
  const allowMe = [rule('allow', [{ kind: 'tool', app: 'gmail', tools: ['send_email'], args: [{ name: 'to', values: ['*@home.example'] }] }])];
  assert.equal(act(allowMe, readCall('gmail: send_email {"to":["me@home.example"]}', repo)), 'allow');
  assert.equal(act(allowMe, readCall('gmail: send_email {"to":["me@home.example","x@rival.example"]}', repo)), null);
  // Except: lifts a Block only when every value is excepted.
  const exceptMe = [rule('block', [{ kind: 'tool', app: 'gmail', tools: ['send_email'], args: [{ name: 'to', except: ['*@home.example'] }] }])];
  assert.equal(act(exceptMe, readCall('gmail: send_email {"to":["me@home.example"]}', repo)), null);
  assert.equal(act(exceptMe, readCall('gmail: send_email {"to":["me@home.example","x@rival.example"]}', repo)), 'block');
});

test('"only what this session made": ids from what its calls returned, not the folders that hold them', () => {
  const key = 'claude:made-1';
  const r = [rule('block', [{ kind: 'tool', app: 'drive', tools: ['update_*', 'delete_*'], made: 'elsewhere' }], 'Drive: only change files the agent made')];
  store.noteMade(db, key, 'drive', 'create_file', { content: [{ type: 'text', text: JSON.stringify({ id: 'f-new', parentId: 'folder-1', name: 'x' }) }] });
  store.noteMade(db, key, 'drive', 'list_files', { files: [{ id: 'f-listed' }] });
  const made = (app: string, id: string) => store.madeHere(db, key, app, id);
  const v = (text: string) => store.judge(r, [readCall(text, repo)], { cwd: repo, made }).action;
  assert.equal(v('drive: update_file {"fileId":"f-new"}'), null, 'made here');
  assert.equal(v('drive: update_file {"fileId":"f-listed"}'), 'block', 'listed, not made');
  assert.equal(v('drive: delete_file {"fileId":"folder-1"}'), 'block', 'the folder it was made in is not made here');
  assert.equal(v('drive: update_file {"fileId":"f-new","parentId":"folder-1"}'), null, 'the folder does not count as what it acts on');
  assert.equal(store.judge(r, [readCall('drive: update_file {"name":"x"}', repo)], { cwd: repo, made }).action, 'ask', 'no id: maybe');
  store.dropSessionRules(db, key);
  assert.equal(store.madeHere(db, key, 'drive', 'f-new'), false);
});

test('web rules: subdomains, look-alikes, Hydor’s own tools that fetch', () => {
  const r = [rule('block', [{ kind: 'web', domains: ['example.com'], how: 'any' }])];
  assert.equal(act(r, { kind: 'web', url: 'https://docs.example.com/x', send: false }), 'block');
  assert.equal(act(r, { kind: 'web', url: 'https://example.com.evil.org/x', send: false }), null);
  assert.equal(act(r, { kind: 'web', url: 'https://notexample.com/', send: false }), null);
  assert.equal(verdict(r, hydorCalls('read_page', { url: 'https://example.com/a' })).action, 'block');
  assert.equal(verdict(r, customCalls('web_fetch', { url: 'example.com/a' }, repo)).action, 'block', 'Custom’s web_fetch, without a scheme');
});

// ---- layers and the verdict --------------------------------------------------------------------------------------------

test('layers: everyone, the agent, every project the session is in, the session; the strictest wins; off rules do not count', () => {
  const space = createSpace(db, { name: 'Hydor', folder: repo });
  const key = 'claude:layers-1';
  setSessionExtra(db, key, { assistant: 'researcher', space: space.id });
  const save = (b: Record<string, unknown>) => store.saveRule(db, b);
  save({ layer: 'everyone', action: 'allow', words: 'git status is fine', targets: [{ kind: 'command', program: 'npm', sub: ['test'] }] });
  const projectRule = save({ layer: 'project', scope: space.id, action: 'block', words: 'never push to main', targets: [pushMain] });
  save({ layer: 'agent', scope: 'researcher', action: 'ask', words: 'ask before npm publish', targets: [{ kind: 'command', program: 'npm', sub: ['publish'] }] });
  save({ layer: 'session', scope: key, action: 'block', words: 'no deleting here', targets: [{ kind: 'command', program: 'rm' }] });
  save({ layer: 'session', scope: 'claude:other', action: 'block', words: 'another session’s', targets: [{ kind: 'command', program: 'ls' }] });
  const off = save({ layer: 'everyone', action: 'block', words: 'off', targets: [{ kind: 'command', program: 'npm' }], on: false });
  const l = store.layersOf(db, key, repo);
  assert.deepEqual(l, { session: key, agent: 'researcher', projects: [space.id] });
  const v = (c: string) => store.verdictFor(db, key, [cmd(c)], repo);
  assert.equal(v('git push origin main').action, 'block');
  assert.equal(v('git push origin main').rule?.words, 'never push to main');
  assert.equal(v('npm publish').action, 'ask');
  assert.equal(v('rm x').action, 'block');
  assert.equal(v('ls').action, null, 'another session’s rule');
  assert.equal(v('npm test').action, 'allow', 'the rule that is off does not count');
  // The strictest: a Block over an Ask over an Allow, whatever their layers.
  assert.equal(v('npm publish && git push origin main').action, 'block');
  assert.equal(v('npm test && npm publish').action, 'ask');
  // The project is reached by the session's folder too, without extra.space.
  assert.deepEqual(store.layersOf(db, 'claude:layers-2', path.join(repo, 'web')).projects, [space.id]);
  // Another agent's session does not get the agent's rule.
  setSessionExtra(db, 'claude:layers-3', { assistant: 'writer' });
  assert.equal(store.verdictFor(db, 'claude:layers-3', [cmd('npm publish', outside)], outside).action, null);
  store.deleteRule(db, off.id);
  store.deleteRule(db, projectRule.id);
  assert.equal(v('git push origin main').action, null);
  // Saving checks what it is given.
  assert.throws(() => save({ layer: 'project', scope: 'nope', action: 'block', targets: [pushMain] }), /no project/);
  assert.throws(() => save({ layer: 'everyone', action: 'maybe', targets: [pushMain] }), /action/);
  assert.throws(() => save({ layer: 'everyone', action: 'block', targets: [{ kind: 'file', ops: ['write'] }] }), /targets/);
  store.dropSessionRules(db, key);
  assert.equal(store.listRules(db, { layer: 'session', scope: key }).length, 0);
  for (const r of store.listRules(db)) store.deleteRule(db, r.id);
});

test('Allow covers a call only when all of it is covered, and never lifts risky commands, unreadable ones or secret files', () => {
  const allows = [rule('allow', [{ kind: 'command', program: 'npm', sub: ['test'] }]), rule('allow', [{ kind: 'command', program: 'git', sub: ['push'], branch: ['feature/*'] }])];
  assert.equal(act(allows, 'npm test'), 'allow');
  assert.equal(act(allows, 'npm test && ls -la'), 'allow', 'a part that only looks around needs no rule');
  assert.equal(act(allows, 'npm test && rm -rf web'), null, 'a part no Allow covers');
  assert.equal(act(allows, 'git push origin feature/a'), 'allow');
  assert.equal(act(allows, 'git push origin feature/a main'), null, 'every branch must be covered');
  assert.equal(act(allows, 'npm test > /etc/x'), null, 'a write outside the folder no file rule covers');
  assert.equal(act(allows, 'npm test > out.log'), 'allow', 'a write inside the folder');
  const sudo = [rule('allow', [{ kind: 'command', program: 'sudo' }]), rule('allow', [{ kind: 'command', program: 'rm' }])];
  assert.equal(act(sudo, 'sudo rm -rf /var/x'), null, 'risky: an Allow never lets it through');
  assert.equal(act(sudo, 'bash -c "$X"'), null);
  const reads = [rule('allow', [{ kind: 'file', ops: ['read'], paths: ['**'] }])];
  assert.equal(act(reads, { kind: 'file', op: 'read', path: path.join(repo, 'web', 'a.ts'), cwd: repo }), 'allow');
  assert.equal(act(reads, { kind: 'file', op: 'read', path: path.join(repo, '.env'), cwd: repo }), null, 'a file that holds keys');
  // A Block anywhere beats the Allow.
  assert.equal(act([...allows, rule('block', [{ kind: 'command', program: 'npm' }])], 'npm test'), 'block');
});

test('a check that fails asks when rules reach the session, and says nothing when none do', () => {
  const key = 'claude:safe-1';
  assert.deepEqual(store.safeVerdict(db, key, [cmd('ls')], repo), { action: null });
  store.saveRule(db, { layer: 'session', scope: key, action: 'block', targets: [{ kind: 'command', program: 'rm' }] });
  // A broken rule stored by hand: its targets no longer read.
  db.prepare("insert into rules (id, layer, scope, action, words, targets, on_, created_at, updated_at) values ('broken', 'session', ?, 'block', 'x', '{oops', 1, 0, 0)").run(key);
  const v = store.safeVerdict(db, key, [cmd('ls')], repo);
  assert.equal(v.action, 'ask');
  db.prepare("delete from rules where id = 'broken'").run();
  store.dropSessionRules(db, key);
});

// ---- the line, the words, the offer ------------------------------------------------------------------------------------

test('a Block or an Ask leaves one quiet line naming the rule', () => {
  const key = 'claude:line-1';
  const v: RuleVerdict = { action: 'block', rule: { id: 'x', words: 'never push to main', layer: 'project', action: 'block' }, why: 'git push origin main' };
  store.noteVerdict(db, key, v, { via: 'Claude Code' });
  store.noteVerdict(db, key, v, { via: 'Claude Code' });
  store.noteVerdict(db, key, { action: 'allow', rule: v.rule }, {});
  const lines = notesOf(db, key, 'rule');
  assert.equal(lines.length, 1, 'the same within seconds once; an Allow none');
  assert.deepEqual(lines[0].data, { action: 'block', rule: v.rule, call: 'git push origin main', via: 'Claude Code' });
  assert.match(store.blockedText(v), /never push to main.*for this project.*Do not try it again/);
});

test('words to a rule: the model’s structure, its examples sorted by the matcher, bad answers refused', async () => {
  const asked: string[] = [];
  const ask = async (q: { prompt: string }) => {
    asked.push(q.prompt);
    return {
      action: 'block',
      targets: [pushMain],
      unsure: '',
      examples: {
        // One the model put on the wrong side: the matcher moves it.
        match: [{ text: 'git push origin main', repo: 'algoprog/hydor' }, { text: 'git status' }],
        noMatch: [{ text: 'git push origin dev', repo: 'algoprog/hydor' }, 'git push origin main --dry-run'],
      },
    };
  };
  const d = await draftFromWords(db, 'never push to main in algoprog/hydor', { cwd: repo, ask });
  assert.equal(d.action, 'block');
  assert.deepEqual(d.targets, [pushMain]);
  assert.ok(asked[0].includes('never push to main in algoprog/hydor'));
  const m = d.examples.match.map((e) => e.text);
  const nm = d.examples.noMatch.map((e) => e.text);
  assert.ok(m.includes('git push origin main'));
  assert.ok(m.includes('git push origin main --dry-run'), 'the matcher says it is covered');
  assert.ok(nm.includes('git status') && nm.includes('git push origin dev'));
  assert.equal(ruleText(d), 'Block: Command git push · Branch main · Repository algoprog/hydor');
  assert.ok(targetPieces(pushMain).some((p) => p.label === 'Branch' && p.value === 'main'));
  // Too few examples: made from the rule itself.
  const few = await draftFromWords(db, 'ask before deleting files outside the folder', { cwd: repo, ask: async () => ({ action: 'ask', targets: [{ kind: 'command', program: 'rm', where: 'outside' }] }) });
  assert.ok(few.examples.match.length >= 1 && few.examples.noMatch.length >= 1);
  // An Allow's examples are what the verdict would let through.
  const ex = examplesFor('allow', [{ kind: 'command', program: 'git', sub: ['push'], branch: ['feature/*'] }], repo);
  assert.ok(ex.match.every((e) => !/ main$/.test(e.text)));
  // Nothing usable.
  await assert.rejects(draftFromWords(db, 'be nice', { cwd: repo, ask: async () => ({ action: 'maybe', targets: [] }) }), /could not be made into a rule/);
  await assert.rejects(draftFromWords(db, 'x', { cwd: repo, ask: async () => ({ action: 'block', targets: [{ kind: 'nope' }] }) }), /could not be made into a rule/);
});

test('after three approvals of the same kind of step, its card offers an Allow rule; not after a dismissal, nor when a rule covers it', () => {
  const key = 'claude:offer-1';
  const calls = [cmd('npm run build -- --watch')];
  assert.equal(store.offerFor(db, key, calls, repo), null);
  for (let i = 0; i < 3; i++) store.countApproval(db, calls, repo);
  const offer = store.offerFor(db, key, calls, repo)!;
  assert.equal(offer.kind, 'cmd:npm run build');
  assert.equal(offer.times, 3);
  assert.deepEqual(offer.targets, [{ kind: 'command', program: 'npm', sub: ['run', 'build'] }]);
  // A rule that says something of it: no offer.
  const r = store.saveRule(db, { layer: 'session', scope: key, action: 'ask', targets: [{ kind: 'command', program: 'npm' }] });
  assert.equal(store.offerFor(db, key, calls, repo), null);
  store.deleteRule(db, r.id);
  store.dismissOffer(db, offer.kind);
  assert.equal(store.offerFor(db, key, calls, repo), null);
  // Risky steps and files that hold keys are never offered.
  assert.equal(store.kindOf([cmd('sudo rm -rf /x')], repo), null);
  assert.equal(store.kindOf([{ kind: 'file', op: 'read', path: path.join(repo, '.env'), cwd: repo }], repo), null);
  assert.equal(store.kindOf([readCall('gmail: send_email {"to":"x"}', repo)], repo)?.kind, 'tool:gmail:send_email');
  // What counts as allowing: the card's options, not a refusal.
  const card = { options: [{ id: 'allow', style: 'primary' }, { id: 'deny', style: 'danger' }, { id: 'proceed_once', style: 'primary' }] };
  assert.equal(store.allowsStep(card, 'allow'), true);
  assert.equal(store.allowsStep(card, 'proceed_once'), true);
  assert.equal(store.allowsStep(card, 'deny'), false);
});

// ---- what each program can enforce ----------------------------------------------------------------------------------------

test('Not enforced here: hooks off, an ACP agent, a Codex without hooks; Custom and checked apps always', () => {
  const cmdRule = { targets: [pushMain] };
  const appRule = { targets: [{ kind: 'tool', app: 'gmail', tools: ['send_*'] } as RuleTarget] };
  const checked = (app: string) => app === 'gmail';
  assert.deepEqual(ruleReach(cmdRule, { program: 'custom' }, checked), { enforced: true });
  assert.deepEqual(ruleReach(cmdRule, { program: 'claude' }, checked), { enforced: true });
  const off = ruleReach(cmdRule, { program: 'claude', hook: false, mode: 'bypassPermissions' }, checked);
  assert.equal(off.enforced, false);
  assert.match(off.why!, /hooks off.*in Bypass it asks about none/);
  const codex = ruleReach(cmdRule, { program: 'codex', hook: false, mode: 'full' }, checked);
  assert.equal(codex.enforced, false);
  assert.match(codex.why!, /Full access, none/);
  const acp = ruleReach(cmdRule, { program: 'acp', name: 'Grok Build' }, checked);
  assert.equal(acp.enforced, false);
  assert.match(acp.why!, /^Grok Build lets Hydor check only the steps it asks you about/);
  assert.deepEqual(ruleReach(appRule, { program: 'acp', name: 'Grok Build' }, checked), { enforced: true }, 'a connected app’s calls pass through Hydor');
});

// ---- Claude Code: its settings and the hook script -------------------------------------------------------------------------

test('Claude Code: the rules hook before every tool joins the one --settings; its bearer only in the environment', () => {
  const cfg = path.join(tmp, 'claude-config');
  fs.mkdirSync(cfg, { recursive: true });
  const run = '0123456789ab';
  const base = { cwd: repo, sessionId: '11111111-2222-3333-4444-555555555555', pageServer: pageServerUrl(run) };
  const spec = claudeSpec(base, { HYDOR_RULES_HOOKS: '1', HYDOR_MEMORY_HOOKS: '1', CLAUDE_CONFIG_DIR: cfg });
  const hooks = settingsOf(spec.args).settings.hooks as Record<string, { matcher: string; hooks: { args: string[]; timeout: number }[] }[]>;
  const ours = hooks.PreToolUse.find((h) => h.hooks[0].args[2]?.endsWith('/agent/rules/hook/claude'))!;
  assert.equal(ours.matcher, '*');
  assert.equal(ours.hooks[0].timeout, 86_400);
  assert.equal(hooks.PreToolUse[0].matcher, 'Bash|mcp__.+', 'memory’s first, as before');
  assert.equal(spec.env.HYDOR_RULES_HOOK_TOKEN, rulesHookToken(run));
  assert.ok(!spec.args.join(' ').includes(rulesHookToken(run)));
  assert.equal(rulesHookRunOf(rulesHookToken(run)), run);
  assert.equal(rulesHookRunOf(`${run}.${'x'.repeat(22)}`), null);
  // Without the capability's word, or with hooks turned off: none.
  assert.equal(claudeSpec(base, { CLAUDE_CONFIG_DIR: cfg }).args.includes('--settings'), false);
  fs.writeFileSync(path.join(cfg, 'settings.json'), JSON.stringify({ disableAllHooks: true }));
  assert.equal(claudeSpec(base, { HYDOR_RULES_HOOKS: '1', CLAUDE_CONFIG_DIR: cfg }).args.includes('--settings'), false);
  fs.rmSync(path.join(cfg, 'settings.json'));
});

/** Runs the hook script as Claude Code would, against a stand-in for Hydor, and returns what it printed. */
function runHook(script: string, url: string, input: string, env: Record<string, string> = {}, more: string[] = []): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['-e', script, url, ...more], { env: { PATH: process.env.PATH ?? '', HYDOR_RULES_HOOK_TOKEN: 'tok', ...env }, stdio: ['pipe', 'pipe', 'inherit'] });
    let out = '';
    child.stdout.on('data', (x) => (out += x));
    child.on('error', reject);
    child.on('close', () => resolve(out));
    child.stdin.end(input);
  });
}

test('the hook script sends the step, prints Hydor’s answer, waits as long as Hydor holds it, and refuses when Hydor does not answer', async () => {
  const got: { auth?: string; body: any }[] = [];
  let status = 200;
  let delay = 0;
  const answer = { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: 'No.' } };
  const srv = http.createServer((req, res) => {
    let b = '';
    req.on('data', (x) => (b += x));
    req.on('end', () =>
      setTimeout(() => {
        got.push({ auth: req.headers.authorization, body: JSON.parse(b) });
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(answer));
      }, delay),
    );
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(srv.address() as { port: number }).port}/agent/rules/hook/claude`;
  const big = 'x'.repeat(300_000);
  const step = JSON.stringify({ session_id: 's', hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: '/a/b', content: big }, cwd: '/a', permission_mode: 'default', transcript_path: '/secret/t.jsonl' });
  delay = 300;
  assert.deepEqual(JSON.parse(await runHook(rulesHookScript(), url, step)), answer);
  assert.equal(got[0].auth, 'Bearer tok');
  assert.equal(got[0].body.tool_input.file_path, '/a/b');
  assert.ok(got[0].body.tool_input.content.length < 10_000, 'a long text that is no command is cut short');
  assert.equal(got[0].body.transcript_path, undefined, 'only the step’s own fields');
  // Refused by Hydor (403) until the wait is over: it denies.
  delay = 0;
  status = 403;
  const denied = JSON.parse(await runHook(rulesHookScript(), url, step, { HYDOR_RULES_HOOK_WAIT: '1500' }));
  assert.equal(denied.hookSpecificOutput.permissionDecision, 'deny');
  assert.match(denied.hookSpecificOutput.permissionDecisionReason, /could not check this step/);
  assert.ok(got.length >= 2, 'it tried again');
  srv.close();
  // Nobody there at all.
  const none = JSON.parse(await runHook(rulesHookScript(), 'http://127.0.0.1:9/agent/rules/hook/claude', step, { HYDOR_RULES_HOOK_WAIT: '300' }));
  assert.equal(none.hookSpecificOutput.permissionDecision, 'deny');
  // Not JSON: it denies at once.
  assert.equal(JSON.parse(await runHook(rulesHookScript(), url, 'not json')).hookSpecificOutput.permissionDecision, 'deny');
});

// ---- the hook's marker: no request at all while no rule blocks or asks ------------------------------------------------------

test('the hook’s marker: with no rule that blocks or asks the hook exits at once without a request; a Block made mid-session is checked at the next step; the last gone, it asks no more', async () => {
  const mdb = openDb(path.join(tmp, 'marker.db'));
  const marker = rulesMarker();
  const on = () => fs.existsSync(marker);
  const step = JSON.stringify({ session_id: 's', hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'git push origin main' }, cwd: repo, permission_mode: 'default' });
  const answer = { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: 'Blocked.' } };
  let asked = 0;
  const srv = http.createServer((req, res) => {
    req.resume();
    req.on('end', () => {
      asked++;
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(answer));
    });
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${(srv.address() as { port: number }).port}/agent/rules/hook/claude`;
  try {
    assert.equal(path.dirname(path.dirname(marker)), path.resolve(process.env.DATA_DIR!), 'in the app’s data folder');
    store.rulesTables(mdb);
    syncRulesMarker(mdb);
    assert.equal(on(), false, 'no rules: no marker');
    // Pointed at a closed port with Hydor’s full minute of trying: had it asked, it would take a minute and deny.
    const t0 = Date.now();
    const quiet = await runHook(rulesHookScript(), 'http://127.0.0.1:9/agent/rules/hook/claude', step, {}, [marker]);
    const took = Date.now() - t0;
    assert.equal(quiet, '', 'nothing printed: the step goes on as it would without the hook');
    assert.ok(took < 5000, `it returned at once (${took} ms)`);
    // An Allow alone needs no marker: Claude Code’s and Codex’s own approvals are answered with it.
    const allowTests = store.saveRule(mdb, { action: 'allow', words: 'Tests without asking', targets: [{ kind: 'command', program: 'npm', sub: ['test'] }] });
    assert.equal(on(), false, 'an Allow alone: no marker');
    assert.equal(await runHook(rulesHookScript(), url, step, {}, [marker]), '');
    assert.equal(asked, 0, 'no request');
    // A Block made mid-session: the marker is there before it counts, and the next step is checked.
    const block = store.saveRule(mdb, { action: 'block', words: 'Never push to main', targets: [pushMain] });
    assert.equal(on(), true, 'a Block: the marker');
    assert.equal(fs.readdirSync(path.dirname(marker)).filter((f) => f.endsWith('.tmp')).length, 0, 'written whole, nothing left beside it');
    assert.deepEqual(JSON.parse(await runHook(rulesHookScript(), url, step, {}, [marker])), answer);
    assert.equal(asked, 1, 'the next step asked Hydor');
    // Switched off, it no longer counts; on again, it does. Changed to an Allow: gone; to an Ask: back.
    store.saveRule(mdb, { id: block.id, on: false });
    assert.equal(on(), false, 'switched off');
    store.saveRule(mdb, { id: block.id, on: true });
    assert.equal(on(), true, 'switched on again');
    store.saveRule(mdb, { id: block.id, action: 'allow' });
    assert.equal(on(), false, 'changed to an Allow');
    store.saveRule(mdb, { id: block.id, action: 'ask' });
    assert.equal(on(), true, 'changed to an Ask');
    // Two that block or ask: deleting one keeps the marker, deleting the last takes it away, and the hook asks no more.
    const ask2 = store.saveRule(mdb, { action: 'ask', words: 'Ask before sending email', targets: [{ kind: 'tool', app: 'gmail', tools: ['send_*'] }] });
    store.deleteRule(mdb, block.id);
    assert.equal(on(), true, 'one still asks');
    store.deleteRule(mdb, ask2.id);
    assert.equal(on(), false, 'the last one gone');
    assert.equal(await runHook(rulesHookScript(), url, step, {}, [marker]), '');
    assert.equal(asked, 1, 'no request once the last is gone');
    store.deleteRule(mdb, allowTests.id);
    // Without the marker’s path (a hook written before it), it always asks: never skipped by mistake.
    assert.deepEqual(JSON.parse(await runHook(rulesHookScript(), url, step)), answer);
    assert.equal(asked, 2);
  } finally {
    srv.close();
    mdb.close();
  }
});

test('the hook’s marker: a session’s, a project’s or an agent’s rules go with it, the marker with the last; the app’s start sets it right; both programs’ hooks carry its path', () => {
  const mdb = openDb(path.join(tmp, 'marker2.db'));
  const marker = rulesMarker();
  const on = () => fs.existsSync(marker);
  try {
    store.rulesTables(mdb);
    syncRulesMarker(mdb);
    assert.equal(on(), false);
    // A session deleted (sessions.ts calls dropSessionRules).
    store.saveRule(mdb, { layer: 'session', scope: 'claude:marker', action: 'block', targets: [pushMain] });
    assert.equal(on(), true);
    store.dropSessionRules(mdb, 'claude:marker');
    assert.equal(on(), false, 'the session’s rule went with it');
    // A project deleted.
    const space = createSpace(mdb, { name: 'Marker', folder: outside });
    store.saveRule(mdb, { layer: 'project', scope: space.id, action: 'ask', targets: [{ kind: 'file', ops: ['delete'], where: 'outside' }] });
    assert.equal(on(), true);
    deleteSpace(mdb, space.id);
    assert.equal(store.listRules(mdb, { layer: 'project', scope: space.id }).length, 0, 'the project’s rules went with it');
    assert.equal(on(), false);
    // An agent deleted (DELETE /api/assistants/:id calls this).
    store.saveRule(mdb, { layer: 'agent', scope: 'writer-1234', action: 'block', targets: [{ kind: 'web', domains: ['example.com'] }] });
    assert.equal(on(), true);
    dropScopeRules(mdb, 'agent', 'writer-1234');
    assert.equal(store.listRules(mdb, { layer: 'agent', scope: 'writer-1234' }).length, 0);
    assert.equal(on(), false);
    // The app’s start: a marker left with no rule goes; one lost while a rule blocks comes back.
    ensureRulesMarker();
    rulesFeature.start!({ db: mdb } as never);
    assert.equal(on(), false, 'a stale marker is removed at start');
    const r = store.saveRule(mdb, { action: 'block', targets: [pushMain] });
    fs.rmSync(marker);
    rulesFeature.start!({ db: mdb } as never);
    assert.equal(on(), true, 'a lost marker is made again at start');
    store.deleteRule(mdb, r.id);
    assert.equal(on(), false);
    // Its path: Claude Code’s as an argument after the address, Codex’s written in.
    assert.equal(claudeRulesHook().hooks[0].args[3], marker);
    const codex = Buffer.from(/'([A-Za-z0-9+/=]+)','base64'/.exec(codexRulesHookCommand())![1], 'base64').toString();
    assert.ok(codex.startsWith(`const M=${JSON.stringify(marker)};`), 'Codex’s script names the marker');
  } finally {
    mdb.close();
  }
});

// ---- the routes: the hook's, Custom's, the API ------------------------------------------------------------------------------

interface Stub {
  answer: (card: ApprovalRequest) => { decision: string; message?: string } | null;
  cards: ApprovalRequest[];
}

function stubDeps(lives: Record<string, { key: string; agent: string; cwd: string; acpAgent?: string }>, stub: Stub) {
  const app = Fastify();
  const sessions = {
    liveByRun: (id: string) => lives[id] ?? null,
    liveByRunSoon: async (id: string) => lives[id] ?? null,
    adapterByRun: (id: string) =>
      lives[id]
        ? {
            ask: async (card: ApprovalRequest) => {
              stub.cards.push(card);
              return stub.answer(card);
            },
          }
        : null,
    summary: (key: string) => {
      const l = Object.values(lives).find((x) => x.key === key);
      return l ? { key, agent: l.agent, cwd: l.cwd, title: 'A session', acpAgent: l.acpAgent } : null;
    },
    timeline: async () => {
      throw new Error('no timeline here');
    },
    emit() {},
  };
  const d = { app, db, sessions, broadcast() {}, toSubscribers() {}, publicBase: () => 'http://x' } as never;
  rulesFeature.routes!(d);
  return { app, d };
}

test('the hook’s route: Block denies, Allow allows (not in Plan), an Ask holds for the card; Codex only ever denies', async () => {
  const run = 'abcdef012345';
  const codexRun = 'abcdef012346';
  const key = 'claude:hook-1';
  const lives = { [run]: { key, agent: 'claude', cwd: repo }, [codexRun]: { key: 'codex:hook-2', agent: 'codex', cwd: repo } };
  const stub: Stub = { answer: () => ({ decision: 'accept' }), cards: [] };
  const { app } = stubDeps(lives, stub);
  store.saveRule(db, { layer: 'everyone', action: 'block', words: 'never push to main', targets: [pushMain] });
  store.saveRule(db, { layer: 'everyone', action: 'ask', words: 'ask before npm publish', targets: [{ kind: 'command', program: 'npm', sub: ['publish'] }] });
  store.saveRule(db, { layer: 'everyone', action: 'allow', words: 'npm test is fine', targets: [{ kind: 'command', program: 'npm', sub: ['test'] }] });
  store.saveRule(db, { layer: 'everyone', action: 'block', words: 'no hydor pages', targets: [{ kind: 'tool', app: 'hydor', tools: ['save_page'] }] });
  const hook = (program: string, body: object, token = rulesHookToken(program === 'claude' ? run : codexRun)) =>
    app.inject({ method: 'POST', url: `/agent/rules/hook/${program}`, headers: { authorization: `Bearer ${token}` }, payload: body });
  const bash = (command: string, extra: object = {}) => hook('claude', { session_id: 's', tool_name: 'Bash', tool_input: { command }, cwd: repo, permission_mode: 'default', ...extra });
  const out = async (p: Promise<{ json(): any }>) => (await p).json().hookSpecificOutput;

  const blocked = await out(bash('git push origin main'));
  assert.equal(blocked.permissionDecision, 'deny');
  assert.match(blocked.permissionDecisionReason, /never push to main/);
  assert.equal((await out(bash('npm test'))).permissionDecision, 'allow');
  assert.deepEqual((await bash('npm test', { permission_mode: 'plan' })).json(), {}, 'never allow in Plan');
  assert.deepEqual((await bash('ls')).json(), {}, 'no rule: nothing said');
  // An Ask: the card, then the person's answer.
  assert.equal((await out(bash('npm publish'))).permissionDecision, 'allow');
  const card = stub.cards.at(-1)!;
  assert.equal(card.kind, 'command');
  assert.equal(card.detail, 'npm publish');
  assert.equal(card.rule?.words, 'ask before npm publish');
  stub.answer = () => ({ decision: 'deny', message: 'not today' });
  const no = await out(bash('npm publish'));
  assert.equal(no.permissionDecision, 'deny');
  assert.match(no.permissionDecisionReason, /said no.*not today/);
  stub.answer = () => null;
  assert.match((await out(bash('npm publish'))).permissionDecisionReason, /nobody answered/);
  stub.answer = () => ({ decision: 'accept' });
  // Hydor's own tools are checked where they run, not by the hook (no double check).
  assert.deepEqual((await hook('claude', { tool_name: 'mcp__hydor__save_page', tool_input: {}, cwd: repo })).json(), {});
  // Claude Code's own tools that only plan or ask.
  assert.deepEqual((await hook('claude', { tool_name: 'TodoWrite', tool_input: {}, cwd: repo })).json(), {});
  // Codex: a deny, and nothing else (its approvals are checked on their own).
  const codexBash = (command: string) => hook('codex', { tool_name: 'Bash', tool_input: { command }, cwd: repo });
  assert.equal((await out(codexBash('git push origin main'))).permissionDecision, 'deny');
  assert.deepEqual((await codexBash('npm test')).json(), {});
  assert.deepEqual((await codexBash('npm publish')).json(), {}, 'allowed by the person: nothing to say');
  stub.answer = () => ({ decision: 'deny' });
  assert.equal((await out(codexBash('npm publish'))).permissionDecision, 'deny');
  stub.answer = () => ({ decision: 'accept' });
  // Who may ask: the run's own bearer, for its own program.
  assert.equal((await hook('claude', { tool_name: 'Bash', tool_input: { command: 'ls' } }, rulesHookToken('ffffffffffff'))).statusCode, 403);
  assert.equal((await hook('claude', { tool_name: 'Bash', tool_input: { command: 'ls' } }, 'nope')).statusCode, 403);
  assert.equal((await hook('codex', { tool_name: 'Bash', tool_input: { command: 'ls' } }, rulesHookToken(run))).statusCode, 403, 'a Claude run’s bearer for the Codex route');
  // The session's line.
  assert.ok(notesOf(db, key, 'rule').some((x) => (x.data as { rule: { words: string } }).rule.words === 'never push to main'));
  await app.close();
  for (const r of store.listRules(db)) store.deleteRule(db, r.id);
});

test('Custom’s route: a Block’s text, an Allow, an Ask the person answered', async () => {
  const run = '0a0b0c0d0e0f';
  const stub: Stub = { answer: () => ({ decision: 'accept' }), cards: [] };
  const { app } = stubDeps({ [run]: { key: 'acp:custom-1', agent: 'acp', cwd: repo, acpAgent: 'console' } }, stub);
  store.saveRule(db, { layer: 'everyone', action: 'block', words: 'no rm', targets: [{ kind: 'command', program: 'rm' }] });
  store.saveRule(db, { layer: 'everyone', action: 'ask', words: 'ask before writing outside', targets: [{ kind: 'file', ops: ['write'], where: 'outside' }] });
  store.saveRule(db, { layer: 'everyone', action: 'allow', words: 'reading is fine', targets: [{ kind: 'file', ops: ['read'], paths: ['**'] }] });
  const call = (tool: string, args: object) => app.inject({ method: 'POST', url: `/agent/run/${runToken(run)}/rules`, payload: { tool, args, cwd: repo } });
  const blocked = (await call('bash', { command: 'rm -rf web' })).json();
  assert.equal(blocked.action, 'block');
  assert.match(blocked.text, /no rm/);
  assert.equal((await call('read_file', { path: 'web/a.ts' })).json().action, 'allow');
  const asked = (await call('write_file', { path: path.join(outside, 'x.txt') })).json();
  assert.deepEqual([asked.action, asked.asked], ['allow', true]);
  assert.equal(stub.cards.at(-1)!.kind, 'file');
  stub.answer = () => ({ decision: 'deny' });
  assert.equal((await call('write_file', { path: path.join(outside, 'x.txt') })).json().action, 'block');
  assert.equal((await call('todo_write', {})).json().action, null);
  assert.equal((await app.inject({ method: 'POST', url: '/agent/run/bad/rules', payload: { tool: 'bash' } })).statusCode, 403);
  await app.close();
  for (const r of store.listRules(db)) store.deleteRule(db, r.id);
});

test('the API: rules by layer with where they are not enforced, words to a rule, examples, Test a rule, a session’s rules', async () => {
  const run = '1a1b1c1d1e1f';
  const key = 'claude:api-1';
  const { app } = stubDeps({ [run]: { key, agent: 'claude', cwd: repo } }, { answer: () => null, cards: [] });
  _setRulesModel(async () => ({ action: 'block', targets: [pushMain], examples: { match: ['git push origin main'], noMatch: ['git status'] } }));
  const drafted = (await app.inject({ method: 'POST', url: '/api/rules/draft', payload: { words: 'never push to main in algoprog/hydor', cwd: repo } })).json();
  assert.equal(drafted.action, 'block');
  assert.match(drafted.text, /^Block: Command git/);
  const made = await app.inject({ method: 'POST', url: '/api/rules', payload: { layer: 'everyone', action: drafted.action, words: 'never push to main in algoprog/hydor', targets: drafted.targets } });
  assert.equal(made.statusCode, 200);
  const r = made.json().rule;
  assert.ok(Array.isArray(r.gaps));
  const listed = (await app.inject({ method: 'GET', url: '/api/rules?layer=everyone' })).json().rules;
  assert.equal(listed.length, 1);
  // Test a rule: a command, with the rule behind the verdict.
  const t = (await app.inject({ method: 'POST', url: '/api/rules/test', payload: { text: 'git push origin main', cwd: repo } })).json();
  assert.equal(t.verdict.action, 'block');
  assert.equal(t.verdict.rule.words, 'never push to main in algoprog/hydor');
  // And a draft not saved yet.
  const d2 = (await app.inject({ method: 'POST', url: '/api/rules/test', payload: { text: 'gmail: send_email {"to":"x@y.example"}', rule: { action: 'ask', targets: [{ kind: 'tool', app: 'gmail', tools: ['send_*'] }] } } })).json();
  assert.equal(d2.verdict.action, 'ask');
  const ex = (await app.inject({ method: 'POST', url: '/api/rules/examples', payload: { action: 'block', targets: [{ kind: 'command', program: 'rm', where: 'outside' }], cwd: repo } })).json();
  assert.ok(ex.examples.match.length && ex.examples.noMatch.length);
  assert.equal((await app.inject({ method: 'POST', url: '/api/rules/examples', payload: { action: 'nope', targets: [] } })).statusCode, 400);
  // A session's rules, every layer, with whether its program enforces each.
  const s = (await app.inject({ method: 'GET', url: `/api/sessions/${encodeURIComponent(key)}/rules` })).json();
  assert.equal(s.program, 'Claude Code');
  assert.equal(s.rules.length, 1);
  assert.equal(s.rules[0].reach.enforced, true);
  // Changing and deleting.
  const changed = (await app.inject({ method: 'PUT', url: `/api/rules/${r.id}`, payload: { on: false } })).json().rule;
  assert.equal(changed.on, false);
  assert.equal((await app.inject({ method: 'DELETE', url: `/api/rules/${r.id}` })).statusCode, 200);
  assert.equal((await app.inject({ method: 'DELETE', url: `/api/rules/${r.id}` })).statusCode, 404);
  assert.equal((await app.inject({ method: 'POST', url: '/api/rules', payload: { layer: 'agent', scope: 'nobody', action: 'block', targets: [pushMain] } })).statusCode, 400);
  _setRulesModel(undefined);
  await app.close();
});

test('Custom asks before each tool: a Block’s text, an Allow, nothing; it tries again while the app does not answer, then refuses', async () => {
  const answers: (number | object)[] = [];
  const got: any[] = [];
  const srv = http.createServer((req, res) => {
    let b = '';
    req.on('data', (x) => (b += x));
    req.on('end', () => {
      got.push(JSON.parse(b));
      const a = answers.shift() ?? 500;
      res.writeHead(typeof a === 'number' ? a : 200, { 'content-type': 'application/json' });
      res.end(typeof a === 'number' ? '{}' : JSON.stringify(a));
    });
  });
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
  const runtime = `http://127.0.0.1:${(srv.address() as { port: number }).port}/agent/run/x`;
  const ask = (o = {}) => askRules(runtime, { tool: 'bash', args: { command: 'rm -rf web' }, cwd: repo }, new AbortController().signal, { waitMs: 20, ...o });
  answers.push({ action: 'block', text: 'Blocked by a rule: no rm.' });
  assert.deepEqual(await ask(), { refuse: 'Blocked by a rule: no rm.' });
  assert.deepEqual(got[0], { tool: 'bash', args: { command: 'rm -rf web' }, cwd: repo });
  answers.push({ action: 'allow' });
  assert.deepEqual(await ask(), { ok: true });
  answers.push({ action: null });
  assert.deepEqual(await ask(), {});
  answers.push(500, 502, { action: 'block', text: 'x' });
  assert.deepEqual(await ask(), { refuse: 'x' }, 'tried again until it answered');
  assert.deepEqual(await ask({ tries: 2 }), { refuse: RULES_UNANSWERED }, 'never fails open');
  const stop = new AbortController();
  stop.abort();
  assert.deepEqual(await askRules(runtime, { tool: 'bash', args: {}, cwd: repo }, stop.signal, { waitMs: 20 }), { refuse: 'Stopped' });
  srv.close();
});

// ---- Hydor's own tools and connected apps --------------------------------------------------------------------------------

test('Hydor’s own tools: a Block refuses, an Ask waits for the card; an app’s step is not an agent’s', async () => {
  const run = '2a2b2c2d2e2f';
  const key = 'claude:own-1';
  const stub: Stub = { answer: () => ({ decision: 'accept' }), cards: [] };
  const { d } = stubDeps({ [run]: { key, agent: 'claude', cwd: repo } }, stub);
  store.saveRule(db, { layer: 'everyone', action: 'block', words: 'no pages', targets: [{ kind: 'tool', app: 'hydor', tools: ['save_page'] }] });
  store.saveRule(db, { layer: 'everyone', action: 'ask', words: 'ask before reading pages of example.com', targets: [{ kind: 'web', domains: ['example.com'] }] });
  const ctx = { runId: run, key, agent: 'claude', cwd: repo, deps: d } as unknown as RunCtx;
  const around = (name: string, args: object, c: RunCtx = ctx) => rulesFeature.aroundTool!(name, c, args as Record<string, unknown>);
  assert.match((await around('save_page', { title: 'x' }))!.refuse!, /no pages/);
  assert.equal(await around('read_page', { url: 'https://example.com/a' }), null);
  assert.equal(stub.cards.at(-1)!.title, 'Open a page');
  stub.answer = () => ({ decision: 'deny' });
  assert.match((await around('read_page', { url: 'https://example.com/a' }))!.refuse!, /said no/);
  assert.equal(await around('read_page', { url: 'https://other.example/a' }), null);
  assert.equal(await around('save_page', {}, { ...ctx, step: true }), null, 'an app’s step');
  for (const r of store.listRules(db)) store.deleteRule(db, r.id);
});

test('connected apps: a Block refuses the call as an error, an Ask holds it in the Outbox, Ask first still holds under an Allow', async () => {
  const { gateCall, heldText } = await import('../outbox/index.ts');
  const run = '3a3b3c3d3e3f';
  const key = 'claude:gate-1';
  const { d } = stubDeps({ [run]: { key, agent: 'claude', cwd: repo } }, { answer: () => null, cards: [] });
  const conn = { id: 'gmail', entry: { name: 'Gmail' }, prefs: { send_email: true, delete_email: true, read_email: 'ask' }, tools: [{ name: 'send_email' }, { name: 'delete_email' }, { name: 'read_email' }] } as never;
  store.saveRule(db, { layer: 'everyone', action: 'block', words: 'never delete mail', targets: [{ kind: 'tool', app: 'gmail', tools: ['delete_*'] }] });
  store.saveRule(db, { layer: 'everyone', action: 'ask', words: 'ask before sending email', targets: [{ kind: 'tool', app: 'gmail', tools: ['send_*'] }] });
  store.saveRule(db, { layer: 'everyone', action: 'allow', words: 'reading mail is fine', targets: [{ kind: 'tool', app: 'gmail', tools: ['read_*'] }] });
  const del = gateCall(d, { key, conn, tool: 'delete_email', args: { id: 'm1' } })!;
  assert.equal(del.error, true);
  assert.match(del.text, /never delete mail/);
  const sent = gateCall(d, { key, conn, tool: 'send_email', args: { to: 'a@b.example' } })!;
  assert.equal(sent.error, undefined);
  assert.equal(sent.text, heldText('Gmail', 'send_email', false, 'ask before sending email'));
  assert.ok(gateCall(d, { key, conn, tool: 'read_email', args: {} }), 'Ask first holds whatever the Allow says');
  // When Hydor cannot be asked, the bridge refuses the tools a rule blocks or asks about.
  assert.deepEqual(store.ruledTools(db, key, repo, 'gmail', ['send_email', 'delete_email', 'read_email']).sort(), ['delete_email', 'send_email']);
  for (const r of store.listRules(db)) store.deleteRule(db, r.id);
});

// ---- each program's calls, as the rules read them ---------------------------------------------------------------------------

test('each program’s steps read as calls: Claude Code, Codex, Custom, ACP agents, Hydor', () => {
  assert.deepEqual(claudeCalls('Edit', { file_path: 'web/a.ts' }, repo), [{ kind: 'file', op: 'write', path: path.join(repo, 'web/a.ts'), cwd: repo }]);
  assert.deepEqual(claudeCalls('mcp__gmail__send_email', { to: 'x' }, repo), [{ kind: 'tool', app: 'gmail', tool: 'send_email', args: { to: 'x' } }]);
  assert.deepEqual(claudeCalls('WebFetch', { url: 'https://a.example' }, repo), [{ kind: 'web', url: 'https://a.example', send: false }]);
  assert.deepEqual(codexCalls('Bash', { command: ['bash', '-lc', 'git push origin main'], workdir: 'web' }, repo), [{ kind: 'command', command: 'git push origin main', cwd: path.join(repo, 'web') }]);
  assert.deepEqual(codexCalls('update_plan', {}, repo), []);
  assert.deepEqual(customCalls('apply_patch', { patch: '*** Begin Patch\n*** Delete File: a.txt\n*** End Patch' }, repo), [{ kind: 'file', op: 'delete', path: path.join(repo, 'a.txt'), cwd: repo }]);
  assert.equal(acpCalls({ kind: 'execute', title: 'rm -rf build', rawInput: { CommandLine: 'rm -rf build' } }, repo)[0].kind, 'command');
  // Cards keep calls without tool inputs.
  assert.deepEqual(slimCalls([{ kind: 'tool', app: 'a', tool: 't', args: { big: 'x' } }]), [{ kind: 'tool', app: 'a', tool: 't', args: {} }]);
  assert.equal(ruleCard({ action: 'ask', rule: { id: 'x', words: 'w', layer: 'everyone', action: 'ask' }, unsure: true }, [cmd('npm publish')]).rule?.unsure, true);
  // The shell's facts the matcher reads.
  const p = checkCommand('sudo env A=1 curl -d x https://h.example/p', repo).parts[0];
  assert.deepEqual([p.argv?.[0], p.via, p.urls], ['curl', ['sudo', 'env'], [{ url: 'https://h.example/p', send: true }]]);
  assert.deepEqual(factsOf(cmd('rm -rf ../outside/x'), repo).files.filter((f) => f.op === 'delete').map((f) => f.path), [path.join(outside, 'x')]);
});

// ---- run ---------------------------------------------------------------------------------------------------------------

for (const [name, fn] of tests) {
  forgetGit();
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
