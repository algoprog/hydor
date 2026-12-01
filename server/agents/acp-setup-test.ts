// Script tests for what sets up Grok Build and Antigravity CLI (server/agents/acp-setup.ts): whether one is set up (by its preset, by
// one of your own agents that runs its program, or by an added account), setUpAcp adding the preset once and only once, and a status
// for one that is not set up that starts no program (a made-up `grok` and `agy` that write a mark if they run) and carries
// the installer only when agy is not found.
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/agents/acp-setup-test.ts && CUDA_VISIBLE_DEVICES= DATA_DIR=/tmp/hydor-test-acp-setup node dist/dev/acp-setup-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config, ensureDirs } from '../config.ts';
import { openDb } from '../db.ts';
import { agentBaseEnv } from '../env.ts';
import { addAccount } from '../accounts.ts';
import { acpAgents, saveAcpAgent } from './acp.ts';
import { acpSetUp, acpStatus, setUpAcp } from './acp-setup.ts';
import { agyInstall } from './antigravity.ts';

if (!config.dataDir.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
process.env.CUDA_VISIBLE_DEVICES = '';
fs.rmSync(config.dataDir, { recursive: true, force: true });
ensureDirs();

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-acp-setup-'));
const mark = path.join(tmp, 'ran');
// Programs that must never run here: whichever starts leaves a mark.
const bin = path.join(tmp, 'bin');
fs.mkdirSync(bin);
for (const name of ['grok', 'agy']) {
  fs.writeFileSync(path.join(bin, name), `#!/bin/sh\necho ${name} >> '${mark}'\nexit 1\n`);
  fs.chmodSync(path.join(bin, name), 0o755);
}
const env = agentBaseEnv();
const realPath = env.PATH;
env.PATH = path.join(tmp, 'nothing-here');

const ids = (db: ReturnType<typeof openDb>) => acpAgents(db).map((a) => a.id);

try {
  // ---- nothing is set up -------------------------------------------------------------------------------------------
  const db = openDb();
  assert.equal(acpSetUp(db, 'grok'), false);
  assert.equal(acpSetUp(db, 'antigravity'), false);
  assert.deepEqual(await acpStatus(db, 'grok'), { agent: 'grok', loggedIn: false, notSetUp: true }, 'no install for Grok Build');
  assert.deepEqual(await acpStatus(db, 'antigravity'), { agent: 'antigravity', loggedIn: false, notSetUp: true, install: agyInstall() }, 'agy is not on this PATH: how to install it');

  // With agy found there is nothing to install; its program still is not started (the made-up one would leave a mark).
  env.PATH = `${bin}${path.delimiter}${realPath}`;
  assert.deepEqual(await acpStatus(db, 'antigravity'), { agent: 'antigravity', loggedIn: false, notSetUp: true });
  assert.deepEqual(await acpStatus(db, 'grok'), { agent: 'grok', loggedIn: false, notSetUp: true });
  assert.equal(fs.existsSync(mark), false, 'a status that is not set up starts no program');

  // ---- setUpAcp adds the preset once ---------------------------------------------------------------------------------
  const before = ids(db);
  assert.equal(setUpAcp(db, 'grok'), true);
  assert.deepEqual(ids(db), [...before, 'grok']);
  const grok = acpAgents(db).find((a) => a.id === 'grok')!;
  assert.deepEqual([grok.name, grok.command, grok.args], ['Grok Build', 'grok', ['agent', '--no-leader', 'stdio']]);
  assert.equal(acpSetUp(db, 'grok'), true);
  assert.equal(acpSetUp(db, 'antigravity'), false, 'one agent does not set up the other');
  assert.equal(setUpAcp(db, 'grok'), false, 'only once');
  assert.deepEqual(ids(db), [...before, 'grok']);
  assert.equal(setUpAcp(db, 'antigravity'), true);
  assert.equal(setUpAcp(db, 'antigravity'), false);
  assert.deepEqual(ids(db), [...before, 'grok', 'antigravity']);

  // ---- one of your own agents that runs the program counts, whatever its id -------------------------------------------------
  const db2 = openDb(path.join(tmp, 'second.db'));
  saveAcpAgent(db2, { id: 'my-grok', name: 'Work Grok', command: 'grok', args: ['agent', 'stdio'] });
  assert.equal(acpSetUp(db2, 'grok'), true);
  assert.equal(setUpAcp(db2, 'grok'), false, 'it is there already: no preset beside it');
  assert.deepEqual(ids(db2).filter((i) => i !== 'console'), ['my-grok']);
  saveAcpAgent(db2, { id: 'agy-path', name: 'My Google agent', command: '/home/me/.local/bin/agy', args: ['acp'] });
  assert.equal(acpSetUp(db2, 'antigravity'), true);
  assert.equal(setUpAcp(db2, 'antigravity'), false);

  // ---- an added account sets Grok Build up (the status reads its own sign-in then, not the not-set-up answer) --------------------
  const db3 = openDb(path.join(tmp, 'third.db'));
  addAccount(db3, 'grok', 'Work');
  assert.equal(acpSetUp(db3, 'grok'), true);
  assert.equal(acpSetUp(db3, 'antigravity'), false);
  assert.equal(setUpAcp(db3, 'grok'), true, 'the account does not add the agent: signing in does, and the preset joins then');
} finally {
  env.PATH = realPath;
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log('acp-setup-test: all passed');
process.exit(0);
