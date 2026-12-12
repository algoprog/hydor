// Script test for pull requests and issues as chips in messages (server/pullrequests.ts `linkChips`, shared/link-chips.ts):
// what the accounts say of an address or a `#123`, the cache, a reference read against a session's repository, and that no
// token or other detail leaves with an answer. A Gitea server of its own answers on a local port.
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/link-chips-test.ts
//   DATA_DIR=/tmp/hydor-test-chips node dist/dev/link-chips-test.js
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { openDb, kvSet } from './db.ts';
import { linkChips } from './pullrequests.ts';
import { bareWords, chipParts, parseIssueRef, parseIssueUrl } from '../shared/link-chips.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-chips-test-'));
const db = openDb(path.join(tmp, 'test.db'));
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

// A Gitea: pull 1 open with a failing check, 2 a draft by its title, 3 merged, 4 closed; issue 5 open, 6 closed; 7 is a pull request seen as an issue.
const hits: string[] = [];
const auth: string[] = [];
const pull = (n: number, o: Record<string, unknown>) => ({ number: n, html_url: `${web}/o/r/pulls/${n}`, head: { sha: `sha${n}` }, updated_at: '2026-12-01T00:00:00Z', ...o });
const server = http.createServer((req, res) => {
  hits.push(req.url!);
  auth.push(String(req.headers.authorization));
  const send = (code: number, body: unknown) => (res.writeHead(code, { 'content-type': 'application/json' }), res.end(JSON.stringify(body)));
  const u = req.url!;
  let m: RegExpExecArray | null;
  if ((m = /^\/api\/v1\/repos\/o\/r\/pulls\/(\d+)$/.exec(u))) {
    const n = Number(m[1]);
    if (n === 1) return send(200, pull(1, { title: 'Add dark mode', state: 'open' }));
    if (n === 2) return send(200, pull(2, { title: 'WIP: later', state: 'open' }));
    if (n === 3) return send(200, pull(3, { title: 'Fix it', state: 'closed', merged: true }));
    if (n === 4) return send(200, pull(4, { title: 'Nope', state: 'closed' }));
    if (n === 7) return send(200, pull(7, { title: 'Seen as an issue', state: 'open' }));
  }
  if ((m = /^\/api\/v1\/repos\/o\/r\/issues\/(\d+)$/.exec(u))) {
    const n = Number(m[1]);
    if (n === 5) return send(200, { number: 5, title: 'Crash on start', state: 'open', html_url: `${web}/o/r/issues/5` });
    if (n === 6) return send(200, { number: 6, title: 'Old one', state: 'closed', html_url: `${web}/o/r/issues/6` });
    if (n === 7) return send(200, { number: 7, title: 'Seen as an issue', state: 'open', pull_request: {}, html_url: `${web}/o/r/pulls/7` });
  }
  if (/\/commits\/sha1\/status$/.test(u)) return send(200, { statuses: [{ state: 'failure' }] });
  if (/\/commits\/sha\d\/status$/.test(u)) return send(200, { statuses: [{ state: 'success' }] });
  send(404, { message: 'not found' });
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const web = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
kvSet(db, 'scm_accounts', JSON.stringify([{ id: 'a1', provider: 'gitea', web, token: 'SECRET-TOKEN', login: 'me' }]));

test('addresses are read: pulls, issues, other hosts', () => {
  assert.deepEqual(parseIssueUrl('https://github.com/o/r/pull/12'), { web: 'https://github.com', owner: 'o', repo: 'r', number: 12, kind: 'pull' });
  assert.equal(parseIssueUrl('https://git.example.com/o/r/pulls/3/files')?.kind, 'pull');
  assert.equal(parseIssueUrl('https://git.example.com/sub/o/r/issues/3')?.web, 'https://git.example.com/sub');
  assert.equal(parseIssueUrl('https://github.com/o/r/blob/main/a.ts'), null);
  assert.equal(parseIssueUrl('https://github.com/o/r/pull/x'), null);
  assert.deepEqual(parseIssueRef('o/r#5'), { repo: 'o/r', number: 5 });
  assert.deepEqual(parseIssueRef('#5'), { repo: undefined, number: 5 });
  assert.equal(parseIssueRef('5'), null);
});

test('text is split where a chip may stand', () => {
  const p = chipParts('See #12, o/r#3 and https://github.com/o/r/pull/9. Also /s/abc and &#123; C#4 a#', 'http://x');
  assert.deepEqual(
    p.filter((x) => 'ref' in x || 'url' in x || 'session' in x),
    [{ text: '#12', ref: '#12' }, { text: 'o/r#3', ref: 'o/r#3' }, { text: 'https://github.com/o/r/pull/9', url: 'https://github.com/o/r/pull/9' }, { text: '/s/abc', session: 'abc' }],
  );
  assert.equal(p.map((x) => x.text).join(''), 'See #12, o/r#3 and https://github.com/o/r/pull/9. Also /s/abc and &#123; C#4 a#', 'the parts hold every character');
  const own = chipParts('http://x/s/claude%3Aabc.', 'http://x');
  assert.deepEqual(own[0], { text: 'http://x/s/claude%3Aabc', session: 'claude:abc' });
  assert.equal('session' in chipParts('http://other/s/abc', 'http://x')[0], false);
});

test('links with only an address or a number as words are bare', () => {
  assert.ok(bareWords('https://github.com/o/r/pull/9', 'https://github.com/o/r/pull/9'));
  assert.ok(bareWords('#9', 'u') && bareWords('PR #9', 'u') && bareWords('o/r#9', 'u') && bareWords('pull request 9', 'u'));
  assert.ok(!bareWords('the dark mode change', 'u'));
});

test('a pull request: its state, checks and address', async () => {
  const r = await linkChips(db, { urls: [`${web}/o/r/pulls/1`, `${web}/o/r/pulls/2`, `${web}/o/r/pulls/3`, `${web}/o/r/pulls/4`] });
  const c1 = r[`${web}/o/r/pulls/1`]!;
  assert.deepEqual({ kind: c1.kind, state: c1.state, checks: c1.checks, title: c1.title, number: c1.number, repo: c1.repo, provider: c1.provider }, { kind: 'pr', state: 'open', checks: 'failure', title: 'Add dark mode', number: 1, repo: 'o/r', provider: 'gitea' });
  assert.equal(c1.url, `${web}/o/r/pulls/1`);
  assert.equal(r[`${web}/o/r/pulls/2`]!.state, 'draft');
  assert.equal(r[`${web}/o/r/pulls/2`]!.checks, 'success');
  assert.equal(r[`${web}/o/r/pulls/3`]!.state, 'merged');
  assert.equal(r[`${web}/o/r/pulls/3`]!.checks, undefined, 'a merged one has no checks to show');
  assert.equal(r[`${web}/o/r/pulls/4`]!.state, 'closed');
});

test('an issue, and an issue address that is a pull request', async () => {
  const r = await linkChips(db, { urls: [`${web}/o/r/issues/5`, `${web}/o/r/issues/6`, `${web}/o/r/issues/7`] });
  assert.deepEqual([r[`${web}/o/r/issues/5`]!.kind, r[`${web}/o/r/issues/5`]!.state, r[`${web}/o/r/issues/5`]!.title], ['issue', 'open', 'Crash on start']);
  assert.equal(r[`${web}/o/r/issues/6`]!.state, 'closed');
  assert.equal(r[`${web}/o/r/issues/7`]!.kind, 'pr');
  assert.equal(r[`${web}/o/r/issues/7`]!.url, `${web}/o/r/pulls/7`);
});

test('no account for the server, or the host fails: null, so the plain link stays', async () => {
  const r = await linkChips(db, { urls: ['https://github.com/o/r/pull/1', `${web}/o/r/pulls/99`, 'https://example.com/a', 'not a url'] });
  assert.equal(r['https://github.com/o/r/pull/1'], null);
  assert.equal(r[`${web}/o/r/pulls/99`], null);
  assert.equal(r['https://example.com/a'], null);
  assert.equal(r['not a url'], null);
});

test('answers are kept for a few minutes', async () => {
  await linkChips(db, { urls: [`${web}/o/r/pulls/1`] });
  const before = hits.length;
  const r = await linkChips(db, { urls: [`${web}/o/r/pulls/1`, `${web}/o/r/pulls/1`] });
  assert.equal(hits.length, before, 'no new request to the host');
  assert.ok(r[`${web}/o/r/pulls/1`]);
});

test('the token goes to the host and nowhere else', async () => {
  assert.ok(auth.some((a) => a === 'token SECRET-TOKEN'));
  const r = await linkChips(db, { urls: [`${web}/o/r/issues/5`] });
  assert.ok(!JSON.stringify(r).includes('SECRET-TOKEN'));
});

test('a #123 is read against the session’s repository, and only when it is on an account', async () => {
  const repo = path.join(tmp, 'repo');
  fs.mkdirSync(repo);
  const git = (...a: string[]) => execFileSync('git', a, { cwd: repo, stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('remote', 'add', 'origin', `${web}/o/r.git`);
  const session = { cwd: repo };
  const r = await linkChips(db, { refs: ['#5', 'o/r#1', 'O/R#6', 'x/y#5', '#7', '#99', 'nonsense'], session });
  assert.equal(r['#5']!.kind, 'issue');
  assert.equal(r['o/r#1']!.kind, 'pr');
  assert.equal(r['O/R#6']!.state, 'closed');
  assert.equal(r['x/y#5'], null, 'another repository than the session’s stays text');
  assert.equal(r['#7']!.kind, 'pr', 'a number that is a pull request shows as one');
  assert.equal(r['#99'], null);
  assert.equal(r['nonsense'], null);

  git('remote', 'set-url', 'origin', 'https://elsewhere.example.com/o/r.git');
  assert.equal((await linkChips(db, { refs: ['#5'], session }))['#5'], null, 'a remote on no account');
  const bare = path.join(tmp, 'plain');
  fs.mkdirSync(bare);
  assert.equal((await linkChips(db, { refs: ['#5'], session: { cwd: bare } }))['#5'], null, 'a folder that is no repository');
  assert.equal((await linkChips(db, { refs: ['#5'] }))['#5'], null, 'no session');
});

let passed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n`, e);
    process.exitCode = 1;
  }
}
server.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${passed}/${tests.length} passed`);
