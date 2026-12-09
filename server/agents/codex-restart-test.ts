// Script test: saving an account's environment variables (Settings → Agents → Accounts) restarts its idle Codex control, and
// the sign-in status read straight after is read by a new `codex app-server` with the new variables, not by the old one still
// waiting on a network it cannot reach. The Codex program here is a stand-in that answers account/read only when it started
// with https_proxy set (without it, it never answers, as Codex does when it cannot connect).
//   OUTDIR=dist/dev node scripts/build-server.mjs server/agents/codex-restart-test.ts
//   DATA_DIR=/tmp/hydor-test-codex-restart node dist/dev/codex-restart-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config, paths } from '../config.ts';
import { CodexControl } from './control.ts';

if (!config.dataDir.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
fs.mkdirSync(paths.probe, { recursive: true });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-codex-restart-'));
const fake = path.join(dir, 'codex');
fs.writeFileSync(
  fake,
  `#!${process.execPath}
const proxy = process.env.https_proxy || process.env.HTTPS_PROXY;
let buf = '';
process.stdin.on('data', (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf('\\n')) >= 0) {
    const line = buf.slice(0, i);
    buf = buf.slice(i + 1);
    const m = JSON.parse(line);
    if (m.id == null) continue;
    if (m.method === 'initialize') process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result: {} }) + '\\n');
    else if (m.method === 'account/read' && proxy) process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { account: { email: 'me@example.com', type: 'chatgpt', planType: 'plus' } } }) + '\\n');
  }
});
setInterval(() => {}, 1000);
`,
  { mode: 0o755 },
);
const bin = config.codexBin;
config.codexBin = fake;
let env: Record<string, string> = {};
const ctl = new CodexControl(() => env);
try {
  // No proxy: the status never comes (a call as long as Codex's own 60 seconds would be), so it is left waiting here.
  const stuck = ctl.account();
  const stuckResult = Promise.race([stuck.then((s) => s), new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
  assert.equal(await stuckResult, null, 'without the proxy the status is still being read');

  // The variables are saved: restart, then the page reads the status again at once.
  env = { https_proxy: 'http://127.0.0.1:3128' };
  const t0 = Date.now();
  ctl.restart();
  const nowRead = ctl.account(); // straight after, before the old process has exited
  const first = await stuck;
  assert.equal(first.loggedIn, false, 'the read waiting on the old process ends when it is let go');
  assert.match(first.error ?? '', /restarted|exited/);
  const now = await nowRead;
  assert.equal(now.loggedIn, true, 'the next read uses the new variables');
  assert.equal(now.email, 'me@example.com');
  assert.ok(Date.now() - t0 < 10_000, 'and does not wait for the old process');

  // A failed read is not kept: clearing the variables and restarting reads again (and, with none, waits again).
  env = {};
  ctl.restart();
  const again = Promise.race([ctl.account().then((s) => s), new Promise<null>((r) => setTimeout(() => r(null), 1500))]);
  assert.equal(await again, null, 'back to no proxy: no answer');
  ctl.restart();
  env = { https_proxy: 'http://127.0.0.1:3128' };
  assert.equal((await ctl.account()).loggedIn, true);
} finally {
  config.codexBin = bin;
  ctl.shutdown();
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log('codex-restart-test: all passed');
