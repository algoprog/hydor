// End-to-end test of an account's proxy (Settings → Agents → Accounts → Environment variables): an account's environment
// names a proxy, `accountEnv` hands the program that and keeps this computer out of it (no_proxy, NO_PROXY), and Custom's
// request to the ChatGPT plan's models (server/models/subscription.ts) goes through that proxy: a small proxy here, on a
// random port, writes down each CONNECT and sends it on to a stub of the Responses API over https (the address asked for,
// codex.test, does not exist, so only the tunnel can have answered). One account at its limit hands the step to the next,
// each with a proxy of its own; the app-wide proxy (server/net/app-proxy.ts) does not see either. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/models/subscription-proxy-test.ts
//   DATA_DIR=/tmp/hydor-test-plan-proxy node dist/dev/subscription-proxy-test.js
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
process.env.CUDA_VISIBLE_DEVICES = '';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-planproxy-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(dir, 'k.pem'), '-out', path.join(dir, 'c.pem'), '-days', '1', '-subj', '/CN=codex.test'], { stdio: 'ignore' });
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'; // the stub's certificate is its own
const listen = (s: net.Server) => new Promise<number>((r) => s.listen(0, '127.0.0.1', () => r((s.address() as AddressInfo).port)));

// The Responses API stub: an account whose token ends in "limited" is at its limit, any other gets a reply.
const seen: { auth: string; host: string }[] = [];
const sse = (events: object[]) => events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join('');
const api = https.createServer({ key: fs.readFileSync(path.join(dir, 'k.pem')), cert: fs.readFileSync(path.join(dir, 'c.pem')) }, (req, res) => {
  req.resume();
  req.on('end', () => {
    const auth = String(req.headers.authorization ?? '');
    seen.push({ auth, host: String(req.headers.host) });
    if (auth.endsWith('.limited')) return res.writeHead(429, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { type: 'usage_limit_reached', message: 'The usage limit has been reached' } }));
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.end(sse([{ type: 'response.output_text.delta', delta: 'Through the proxy.' }, { type: 'response.completed', response: { id: 'resp_1', usage: { input_tokens: 5, output_tokens: 2 } } }]));
  });
});
const apiPort = await listen(api);
const direct = http.createServer((q, s) => s.end('direct'));
const directPort = await listen(direct);

// A proxy that writes down each CONNECT and sends every tunnel to the stub.
async function proxy(): Promise<{ url: string; log: string[]; close: () => void }> {
  const log: string[] = [];
  const sockets = new Set<net.Socket>();
  const s = http.createServer((req, res) => {
    log.push(`${req.method} ${req.url}`);
    res.writeHead(502).end();
  });
  s.on('connection', (c) => {
    sockets.add(c);
    c.on('close', () => sockets.delete(c));
  });
  s.on('connect', (req, socket, head) => {
    log.push(`CONNECT ${req.url}`);
    const up = net.connect(apiPort, '127.0.0.1', () => {
      socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head.length) up.write(head);
      up.pipe(socket);
      socket.pipe(up);
    });
    up.on('error', () => socket.destroy());
    socket.on('error', () => up.destroy());
  });
  const port = await listen(s);
  return { url: `http://127.0.0.1:${port}`, log, close: () => { for (const c of sockets) c.destroy(); s.close(); } };
}
const mine = await proxy(); // the program's own sign-in
const work = await proxy(); // the added account
const wide = await proxy(); // the app-wide one: no account request goes there

process.env.HYDOR_CODEX_RESPONSES_URL = 'https://codex.test/backend-api/codex/responses';
const { openDb } = await import('../db.ts');
const { OWN_ACCOUNT } = await import('../../shared/account-agents.ts');
const { accountById, accountEnv, addAccount, setAccountUserEnv } = await import('../accounts.ts');
const { initPlans, planChat } = await import('./subscription.ts');
const { installAppProxy } = await import('../net/app-proxy.ts');

const db = openDb(path.join(dir, 'test.db'));
const added = addAccount(db, 'codex', 'Work');

// ---- the accounts' environments -----------------------------------------------------------------------------------------
const vars = (p: { url: string }) => ({ http_proxy: p.url, https_proxy: p.url, all_proxy: p.url });
setAccountUserEnv(db, 'codex', OWN_ACCOUNT, { ...vars(mine), no_proxy: 'corp.example' });
setAccountUserEnv(db, 'codex', added.id, vars(work));
const ownEnv = accountEnv(db, 'codex', OWN_ACCOUNT);
const addedEnv = accountEnv(db, 'codex', added.id);
for (const [env, p] of [[ownEnv, mine], [addedEnv, work]] as const) {
  assert.equal(env.http_proxy, p.url);
  assert.equal(env.https_proxy, p.url);
  assert.equal(env.all_proxy, p.url);
  for (const n of ['no_proxy', 'NO_PROXY']) {
    const list = env[n].split(',');
    for (const h of ['localhost', '127.0.0.1', '::1']) assert.ok(list.includes(h), `${n} names ${h}: ${env[n]}`);
  }
}
assert.equal(ownEnv.no_proxy, 'corp.example,localhost,127.0.0.1,::1', 'what the person wrote comes first');
assert.equal(addedEnv.CODEX_HOME, accountById(db, added.id)!.dir, 'the account’s own folder variable stays');

// ---- Custom's request to the plan's models, through each account's proxy -------------------------------------------------
const jwt = (name: string) => `h.${Buffer.from(JSON.stringify({ exp: Math.floor((Date.now() + 3600_000) / 1000), 'https://api.openai.com/auth': { chatgpt_account_id: `acct-${name}` } })).toString('base64url')}.${name}`;
initPlans({
  accounts: (p) => (p === 'codex' ? [{ env: ownEnv }, { account: 'work', env: addedEnv }] : []),
  codexToken: async (account) => ({ token: jwt(account ? 'work' : 'limited'), method: 'chatgpt' }),
  claudeModels: async () => [],
  codexModels: async () => [],
});
// The app-wide proxy is on too: it must not see these.
assert.equal(installAppProxy({ https_proxy: wide.url, http_proxy: wide.url }), true);

const m = { id: 'codex/gpt-6-luna', label: 'GPT-6-Luna', provider: 'codex' as const, baseUrl: '', model: 'gpt-6-luna', tools: 'native' as const };
let text = '';
const r = await planChat(m, { messages: [{ role: 'system', content: 's' }, { role: 'user', content: 'Hi' }], signal: new AbortController().signal, onText: (t) => (text += t), onReasoning: () => {} });
assert.equal(text, 'Through the proxy.', 'the reply came: the proxy sent the request on');
assert.equal(r.finish, 'stop');
assert.deepEqual(
  seen.map((x) => `${x.auth.split('.').pop()}@${x.host}`),
  ['limited@codex.test', 'work@codex.test'],
  'the stub got the first account’s request (at its limit), then the next account’s',
);
assert.deepEqual(mine.log, ['CONNECT codex.test:443'], 'the program’s own account went through its proxy');
assert.deepEqual(work.log, ['CONNECT codex.test:443'], 'the added account went through its own');
assert.deepEqual(wide.log, [], 'the app-wide proxy saw neither');

// This computer stays direct with those same variables.
const { fetchForAccount } = await import('../net/proxy.ts');
const local = await fetchForAccount(ownEnv, `http://127.0.0.1:${directPort}/`);
assert.equal(await local.text(), 'direct');
assert.deepEqual(mine.log, ['CONNECT codex.test:443'], '127.0.0.1 did not go through the proxy');

mine.close();
work.close();
wide.close();
api.close();
direct.close();
fs.rmSync(dir, { recursive: true, force: true });
console.log('subscription-proxy-test: all passed');
process.exit(0);
