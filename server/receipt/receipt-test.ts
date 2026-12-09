// Script tests for what a turn leaves (server/receipt): files and checks read from its items, and where its changes stand
// in git: uncommitted among the files the turn changed (not another session's), the commits made since it began (by the
// HEAD it started at, or by date), pushed or not, nothing outside a git work tree or when no file of it is in one, and the
// kept receipt read back. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/receipt/receipt-test.ts && DATA_DIR=/tmp/hydor-test-receipt node dist/dev/receipt-test.js
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { TimelineItem } from '../../shared/types.ts';
import { config } from '../config.ts';
import { openDb } from '../db.ts';
import { gitReceipt, headOf, lastTurn, parseReceipt, ranCommit, receiptOf, recordReceipt } from './index.ts';

if (!config.dataDir.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so the test touches no real data.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-receipt-test-'));
const env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'Bea', GIT_AUTHOR_EMAIL: 'bea@example.com', GIT_COMMITTER_NAME: 'Bea', GIT_COMMITTER_EMAIL: 'bea@example.com' };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
let passed = 0;
const ok = () => passed++;

const proj = path.join(tmp, 'proj');
const remote = path.join(tmp, 'remote.git');
fs.mkdirSync(proj);
sh(proj, 'init', '-q', '-b', 'main');
sh(proj, 'config', 'user.name', 'Bea');
sh(proj, 'config', 'user.email', 'bea@example.com');
const write = (f: string, text: string) => fs.writeFileSync(path.join(proj, f), text);
const commit = (msg: string, ...files: string[]) => {
  sh(proj, 'add', ...files);
  sh(proj, 'commit', '-q', '-m', msg);
};
write('a.txt', 'one\n');
write('other.txt', 'someone else\n');
commit('first', 'a.txt', 'other.txt');

const run = async () => {
  // The HEAD a turn began at.
  const head = await headOf(proj);
  assert.match(head ?? '', /^[0-9a-f]{40}$/);
  assert.equal(await headOf(tmp), undefined);
  assert.equal(await headOf(path.join(tmp, 'missing')), undefined);
  ok();

  // A turn changed a.txt and left it: not committed, none made; another session's file is not counted.
  write('a.txt', 'one\ntwo\n');
  write('other.txt', 'someone else, changed\n');
  const a = path.join(proj, 'a.txt');
  let g = await gitReceipt(proj, [a], { head, since: Date.now() - 60_000, committed: false });
  assert.deepEqual(g, { uncommitted: 1, commits: 0 });
  ok();

  // Committed: nothing left of it, one commit, no upstream so `pushed` is unset; the other file stays uncommitted and is not its concern.
  commit('second', 'a.txt');
  g = await gitReceipt(proj, [a], { head, since: Date.now() - 60_000, committed: true });
  assert.deepEqual(g, { uncommitted: 0, commits: 1 });
  ok();

  // Without the HEAD it began at, the commits are those made since it began.
  g = await gitReceipt(proj, [a], { since: Date.now() - 3_600_000, committed: true });
  assert.equal(g?.commits, 2);
  g = await gitReceipt(proj, [a], { since: Date.now() + 3_600_000, committed: true });
  assert.equal(g?.commits, 0);
  ok();

  // An upstream: pushed once HEAD is on it, not pushed after another commit.
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote], { env });
  sh(proj, 'remote', 'add', 'origin', remote);
  sh(proj, 'push', '-q', '-u', 'origin', 'main');
  g = await gitReceipt(proj, [a], { head, since: 0, committed: true });
  assert.deepEqual(g, { uncommitted: 0, commits: 1, pushed: true });
  write('a.txt', 'one\ntwo\nthree\n');
  commit('third', 'a.txt');
  g = await gitReceipt(proj, [a], { head, since: 0, committed: true });
  assert.deepEqual(g, { uncommitted: 0, commits: 2, pushed: false });
  ok();

  // A file made in the turn that git does not know yet shows as uncommitted; a file git ignores does not.
  write('new.txt', 'new\n');
  write('.gitignore', 'scratch.log\n');
  write('scratch.log', 'x\n');
  commit('ignore', '.gitignore');
  g = await gitReceipt(proj, [path.join(proj, 'new.txt'), path.join(proj, 'scratch.log')], { head, since: 0, committed: false });
  assert.equal(g?.uncommitted, 1);
  ok();

  // Relative paths, and a subfolder as the session's folder.
  fs.mkdirSync(path.join(proj, 'sub'));
  write('sub/b.txt', 'b\n');
  g = await gitReceipt(path.join(proj, 'sub'), ['b.txt'], { head, since: 0, committed: false });
  assert.equal(g?.uncommitted, 1);
  ok();

  // Nothing to say: no work tree, no file inside it and no commit, or only files outside the repository.
  assert.equal(await gitReceipt(tmp, [path.join(tmp, 'x.txt')], { since: 0, committed: true }), undefined);
  assert.equal(await gitReceipt(proj, [], { head, since: 0, committed: false }), undefined);
  assert.equal(await gitReceipt(proj, ['/etc/hostname'], { head, since: 0, committed: false }), undefined);
  assert.deepEqual(await gitReceipt(proj, ['/etc/hostname'], { head, since: 0, committed: true }), { uncommitted: 0, commits: 3, pushed: false });
  ok();

  // The items: files and checks of the latest turn only.
  let seq = 0;
  const it = (x: Omit<TimelineItem, 'id' | 'seq'> & Record<string, unknown>) => ({ id: `i${++seq}`, seq, ...x }) as TimelineItem;
  const user = (text: string) => it({ kind: 'user', text });
  const tool = (t: Record<string, unknown>) => it({ kind: 'tool', tool: { name: 'Bash', category: 'command', status: 'ok', ...t } });
  const items = [
    user('first'),
    tool({ name: 'Write', category: 'edit', title: '/p/old.ts', files: [{ path: '/p/old.ts', op: 'create', added: 3, removed: 0 }] }),
    user('second'),
    tool({ name: 'Edit', category: 'edit', title: '/p/a.ts', files: [{ path: '/p/a.ts', op: 'edit', added: 1, removed: 1 }] }),
    tool({ name: 'Write', category: 'edit', title: '/p/n.ts', files: [{ path: '/p/n.ts', op: 'create', added: 3, removed: 0 }] }),
    tool({ title: 'npm test', output: '2 of 2 passed\n', exitCode: 0 }),
    tool({ title: 'git commit -m "x"', output: '[main 1a2b3c4] x\n', exitCode: 0 }),
  ];
  const turn = lastTurn(items);
  assert.equal(turn.length, 5);
  assert.equal(ranCommit(turn), true);
  assert.equal(ranCommit(items.slice(0, 2)), false);
  const { receipt, files } = receiptOf(turn, 1000);
  assert.deepEqual(receipt, { at: 1000, made: 1, changed: 1, checks: [{ kind: 'tests', ok: true, passed: 2, failed: 0 }] });
  assert.deepEqual(files.sort(), ['/p/a.ts', '/p/n.ts']);
  const stale = receiptOf([...turn, tool({ name: 'Edit', category: 'edit', title: '/p/a.ts', files: [{ path: '/p/a.ts', op: 'edit', added: 1, removed: 0 }] })], 2000);
  assert.deepEqual(stale.receipt.checks, []);
  assert.equal(stale.receipt.stale, true);
  ok();

  // Kept and read back; written again for the next turn.
  const db = openDb(path.join(tmp, 'test.db'));
  recordReceipt(db, 'k1', 'claude', { ...receipt, git: { uncommitted: 1, commits: 0 } });
  let row = db.prepare('select receipt from app_sessions where key = ?').get('k1') as { receipt: string };
  assert.deepEqual(parseReceipt(row.receipt), { ...receipt, git: { uncommitted: 1, commits: 0 } });
  recordReceipt(db, 'k1', 'claude', { at: 3000, made: 0, changed: 0, checks: [] });
  row = db.prepare('select receipt from app_sessions where key = ?').get('k1') as { receipt: string };
  assert.deepEqual(parseReceipt(row.receipt), { at: 3000, made: 0, changed: 0, checks: [] });
  assert.equal(parseReceipt(null), undefined);
  assert.equal(parseReceipt('not json'), undefined);
  assert.equal(parseReceipt('{"x":1}'), undefined);
  db.close();
  ok();
};

run()
  .then(() => console.log(`${passed} passed`))
  .catch((e) => {
    console.log(`FAIL ${e instanceof Error ? e.stack : e}`);
    process.exitCode = 1;
  })
  .finally(() => fs.rmSync(tmp, { recursive: true, force: true }));
