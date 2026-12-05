// Script test for a non-admin's Custom session (HYDOR_USER_ISOLATED=1): every tool reaches files inside the session folder only
// (links out of it, dangling ones, /proc and ~ included), searches stay inside it, skills are off, and the instructions come from
// the folder itself. The owner's own session is not held to it.
//   CUDA_VISIBLE_DEVICES="" OUTDIR=dist/dev node scripts/build-server.mjs server/agent/confine-test.ts
//   DATA_DIR=/tmp/hydor-test-confine node dist/dev/confine-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { confineError, realTarget } from './confine.ts';
import { instructions, projectOf } from './prompt.ts';
import { TOOLS, type ToolCtx } from './tools.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-confine-test-')));
const work = path.join(tmp, 'work');
const state = path.join(tmp, 'state');
const outside = path.join(tmp, 'outside');
const upload = path.join(tmp, 'upload.txt');
for (const d of [work, state, outside, path.join(work, 'sub')]) fs.mkdirSync(d, { recursive: true });
fs.writeFileSync(path.join(outside, 'secret.txt'), 'TOP-SECRET-VALUE\n');
fs.writeFileSync(path.join(work, 'mine.txt'), 'my own text\n');
fs.writeFileSync(path.join(state, 'spilled.txt'), 'spilled output\n');
fs.writeFileSync(upload, 'an attachment\n');
fs.writeFileSync(path.join(tmp, 'AGENTS.md'), 'PARENT-INSTRUCTIONS');
fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(work, 'lnk.txt'));
fs.symlinkSync(outside, path.join(work, 'dirlink'));
fs.symlinkSync(path.join(outside, 'not-made-yet.txt'), path.join(work, 'dangling.txt'));
fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(work, 'AGENTS.md'));

const tool = (name: string) => TOOLS.find((t) => t.name === name)!;
const ctx = (cwd = work): ToolCtx => ({ cwd, signal: new AbortController().signal, maxOutput: 20_000, dir: state, session: 's', ask: async () => true, update() {}, plan() {}, skills: [], attached: [upload] });
const run = (name: string, args: Record<string, unknown>, c = ctx()) => tool(name).run(args, c);
const refused = (p: Promise<unknown>, what: string) => assert.rejects(p, /outside this session's folder/, what);

const tests: [string, () => Promise<void>][] = [
  [
    'real paths: links followed (dangling ones too), a file not made yet by its nearest folder',
    async () => {
      assert.equal(realTarget(path.join(work, 'lnk.txt')), path.join(outside, 'secret.txt'));
      assert.equal(realTarget(path.join(work, 'dangling.txt')), path.join(outside, 'not-made-yet.txt'));
      assert.equal(realTarget(path.join(work, 'dirlink', 'a', 'b.txt')), path.join(outside, 'a', 'b.txt'));
      assert.equal(realTarget(path.join(work, 'sub', 'new', 'x.txt')), path.join(work, 'sub', 'new', 'x.txt'));
      assert.equal(confineError(path.join(work, 'sub', 'new', 'x.txt'), { cwd: work }), null);
      assert.match(confineError(path.join(work, '..', 'outside', 'secret.txt'), { cwd: work }) ?? '', /outside/);
      // A link loop is refused, not followed for ever.
      fs.symlinkSync(path.join(work, 'loop2'), path.join(work, 'loop1'));
      fs.symlinkSync(path.join(work, 'loop1'), path.join(work, 'loop2'));
      assert.match(confineError(path.join(work, 'loop1'), { cwd: work }) ?? '', /outside/);
    },
  ],
  [
    'read_file: inside, the session’s spilled output and the attachments are read; anything else is refused',
    async () => {
      assert.match((await run('read_file', { path: 'mine.txt' })).output, /my own text/);
      assert.match((await run('read_file', { path: path.join(state, 'spilled.txt') })).output, /spilled output/);
      assert.match((await run('read_file', { path: upload })).output, /an attachment/);
      for (const p of [path.join(outside, 'secret.txt'), '../outside/secret.txt', 'lnk.txt', 'dirlink/secret.txt', '/proc/self/environ', '/etc/passwd', '~/.ssh/known_hosts', '~/.web-agent/auth.json', '/', '..']) await refused(run('read_file', { path: p }), p);
      await refused(run('list_dir', { path: outside }), 'list_dir');
      await refused(run('list_dir', { path: 'dirlink' }), 'list_dir through a link');
    },
  ],
  [
    'write_file, edit_file, multi_edit, apply_patch: only inside the folder, not through links, and nothing is made outside',
    async () => {
      assert.match((await run('write_file', { path: 'sub/new.txt', content: 'hello\n' })).output, /Created/);
      assert.equal(fs.readFileSync(path.join(work, 'sub/new.txt'), 'utf8'), 'hello\n');
      assert.match((await run('edit_file', { path: 'sub/new.txt', old_string: 'hello', new_string: 'hi' })).output, /Edited/);
      for (const p of ['../outside/x.txt', 'dangling.txt', 'dirlink/made.txt', 'lnk.txt', path.join(state, 'spilled.txt'), '/tmp/hydor-confine-nope.txt']) await refused(run('write_file', { path: p, content: 'x' }), p);
      await refused(run('edit_file', { path: 'lnk.txt', old_string: 'TOP', new_string: 'X' }), 'edit through a link');
      await refused(run('multi_edit', { path: 'dirlink/secret.txt', edits: [{ old_string: 'TOP', new_string: 'X' }] }), 'multi_edit through a link');
      const patch = (p: string) => `*** Begin Patch\n*** Add File: ${p}\n+x\n*** End Patch`;
      await refused(run('apply_patch', { patch: patch('../outside/p.txt') }), 'apply_patch outside');
      await refused(run('apply_patch', { patch: patch('dirlink/p.txt') }), 'apply_patch through a link');
      assert.equal(fs.existsSync(path.join(outside, 'p.txt')) || fs.existsSync(path.join(outside, 'not-made-yet.txt')) || fs.existsSync(path.join(outside, 'made.txt')) || fs.existsSync(path.join(outside, 'x.txt')), false, 'nothing was made outside');
      assert.equal(fs.readFileSync(path.join(outside, 'secret.txt'), 'utf8'), 'TOP-SECRET-VALUE\n');
    },
  ],
  [
    'glob and grep: roots and results stay inside (no link followed out)',
    async () => {
      await refused(run('glob', { pattern: '*', path: outside }), 'glob root');
      await refused(run('glob', { pattern: '*', path: '..' }), 'glob root ..');
      await refused(run('grep', { pattern: 'SECRET', path: outside }), 'grep root');
      await refused(run('grep', { pattern: 'SECRET', path: 'dirlink' }), 'grep through a link');
      const g = await run('glob', { pattern: '**/*.txt' });
      assert.ok(g.output.includes('mine.txt') && !g.output.includes('lnk.txt') && !g.output.includes('secret.txt'), g.output);
      const hit = await run('grep', { pattern: 'TOP-SECRET' });
      assert.equal(hit.output, 'No matches.', 'a link to the secret is not searched');
      assert.match((await run('grep', { pattern: 'my own' })).output, /mine\.txt:1:my own text/);
    },
  ],
  [
    'skills are off, and the instructions and project checks come from the folder itself, not through a link or from above',
    async () => {
      const r = await run('skill', { name: 'anything' });
      assert.equal(r.ok, false);
      assert.match(r.output, /not available/);
      assert.equal(instructions(work), '', 'AGENTS.md linking out is not read, nor the parent folder’s');
      fs.rmSync(path.join(work, 'AGENTS.md'));
      fs.writeFileSync(path.join(work, 'AGENTS.md'), 'my folder rules');
      assert.match(instructions(work), /my folder rules/);
      assert.ok(!instructions(work).includes('PARENT-INSTRUCTIONS'));
      fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(work, 'Makefile'));
      assert.deepEqual(projectOf(work).checks, []);
    },
  ],
  [
    'the owner’s and admins’ sessions are not held to the folder',
    async () => {
      delete process.env.HYDOR_USER_ISOLATED;
      try {
        assert.match((await run('read_file', { path: path.join(outside, 'secret.txt') })).output, /TOP-SECRET-VALUE/);
        assert.match(instructions(work), /my folder rules/);
        assert.equal(confineError('/etc/passwd', { cwd: work }), null);
      } finally {
        process.env.HYDOR_USER_ISOLATED = '1';
      }
    },
  ],
];

process.env.HYDOR_USER_ISOLATED = '1';
let passed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n${(e as Error).stack}`);
    process.exitCode = 1;
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${passed}/${tests.length} passed`);
process.exit(process.exitCode ?? 0);
