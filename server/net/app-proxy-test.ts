// Script tests for the proxy of the app's own requests (server/net/app-proxy.ts): with a proxy named in the server's
// environment, a request made with Node's own global fetch, to an http address and to an https one, reaches a small proxy
// here (which answers CONNECT and absolute-URI requests and writes down each one); a request to this computer (127.0.0.1,
// localhost, ::1) or one no_proxy names does not; an account's or an endpoint's proxy, which carries its own dispatcher,
// goes to its own proxy and not to the app-wide one; and a socks:// proxy, or none, installs nothing. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/net/app-proxy-test.ts
//   node dist/dev/app-proxy-test.js
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { Agent, getGlobalDispatcher, setGlobalDispatcher } from 'undici';
import { appProxyIn, EnvProxyDispatcher, installAppProxy } from './app-proxy.ts';
import { fetchForAccount } from './proxy.ts';

// A certificate for the https target (made with openssl, thrown away at the end).
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-app-proxy-'));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', path.join(dir, 'k.pem'), '-out', path.join(dir, 'c.pem'), '-days', '1', '-subj', '/CN=secure.test'], { stdio: 'ignore' });
const tls = { key: fs.readFileSync(path.join(dir, 'k.pem')), cert: fs.readFileSync(path.join(dir, 'c.pem')) };
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'; // the stub's certificate is its own

const listen = (s: net.Server, host = '127.0.0.1') => new Promise<number>((r) => s.listen(0, host, () => r((s.address() as AddressInfo).port)));

// The two targets the proxy sends everything to, whatever the name asked for: nothing here needs DNS.
const plain = http.createServer((req, res) => res.end(`plain:${req.headers.host}`));
const secure = https.createServer(tls, (req, res) => res.end(`secure:${req.headers.host}`));
const plainPort = await listen(plain);
const securePort = await listen(secure);

/** A proxy that writes down what it is asked and sends it on to the targets above. */
async function proxy(): Promise<{ port: number; log: string[]; close: () => void }> {
  const log: string[] = [];
  const sockets = new Set<net.Socket>();
  const s = http.createServer((req, res) => {
    // An absolute-URI request: send it to the plain target.
    log.push(`${req.method} ${req.url}`);
    const up = http.request({ host: '127.0.0.1', port: plainPort, method: req.method, path: new URL(req.url!).pathname, headers: req.headers }, (r) => {
      res.writeHead(r.statusCode ?? 200, r.headers);
      r.pipe(res);
    });
    req.pipe(up);
  });
  s.on('connection', (c) => {
    sockets.add(c);
    c.on('close', () => sockets.delete(c));
  });
  s.on('connect', (req, socket, head) => {
    log.push(`CONNECT ${req.url}`);
    const port = String(req.url).endsWith(':443') ? securePort : plainPort;
    const up = net.connect(port, '127.0.0.1', () => {
      socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head.length) up.write(head);
      up.pipe(socket);
      socket.pipe(up);
    });
    up.on('error', () => socket.destroy());
    socket.on('error', () => up.destroy());
  });
  const port = await listen(s);
  return { port, log, close: () => { for (const c of sockets) c.destroy(); s.close(); } };
}

const app = await proxy();
const other = await proxy();
const mark = () => app.log.length;
const since = (n: number) => app.log.slice(n);

// ---- nothing to install ---------------------------------------------------------------------------------------------
const before = getGlobalDispatcher();
assert.equal(installAppProxy({}), false, 'no proxy variable: nothing installed');
assert.equal(installAppProxy({ no_proxy: 'x.com', PATH: '/bin' }), false);
assert.equal(installAppProxy({ ALL_PROXY: 'socks5://127.0.0.1:1080' }), false, 'a socks proxy is left to the programs');
assert.equal(installAppProxy({ https_proxy: '  ' }), false, 'blank is none');
assert.equal(getGlobalDispatcher(), before, 'the dispatcher stays as it was');
assert.ok(appProxyIn({ http_proxy: 'localhost:7890' }) && appProxyIn({ HTTPS_PROXY: 'http://a:1' }) && appProxyIn({ all_proxy: 'http://a:1' }));

// ---- the app-wide proxy, with Node's own global fetch -----------------------------------------------------------------
const env = { http_proxy: `http://127.0.0.1:${app.port}`, https_proxy: `http://127.0.0.1:${app.port}`, no_proxy: 'skipped.test' };
assert.equal(installAppProxy(env), true);
assert.ok(getGlobalDispatcher() instanceof EnvProxyDispatcher);
// Node's fetch (the undici Node carries) reads the global dispatcher from this symbol; undici's setGlobalDispatcher sets it.
assert.ok((globalThis as any)[Symbol.for('undici.globalDispatcher.1')] instanceof EnvProxyDispatcher, 'Node’s fetch reads the dispatcher the app installed');

let n = mark();
let r = await globalThis.fetch('http://plain.test:8080/a');
assert.equal(await r.text(), 'plain:plain.test:8080', 'an http request arrives, through the proxy');
assert.ok(since(n).some((l) => /plain\.test:8080/.test(l)), `the proxy saw it: ${since(n)}`);

n = mark();
r = await globalThis.fetch('https://secure.test/b');
assert.equal(await r.text(), 'secure:secure.test', 'an https request arrives, through the proxy');
assert.deepEqual(since(n), ['CONNECT secure.test:443'], 'the proxy saw its CONNECT');

n = mark();
r = await globalThis.fetch(`http://127.0.0.1:${plainPort}/c`);
assert.equal(await r.text(), `plain:127.0.0.1:${plainPort}`);
r = await globalThis.fetch(`http://localhost:${plainPort}/c`);
assert.equal(await r.text(), `plain:localhost:${plainPort}`);
assert.equal(since(n).length, 0, `this computer stays direct: ${since(n)}`);
r = await globalThis.fetch(`https://127.0.0.1:${securePort}/c`);
assert.equal(await r.text(), `secure:127.0.0.1:${securePort}`, 'an https request to this computer stays direct');
assert.equal(since(n).length, 0);

// ::1, where this computer has it.
const six = http.createServer((q, s) => s.end('six'));
let sixPort = 0;
try {
  sixPort = await listen(six, '::1');
} catch {
  /* no IPv6 here */
}
if (sixPort) {
  r = await globalThis.fetch(`http://[::1]:${sixPort}/`);
  assert.equal(await r.text(), 'six');
  assert.equal(since(n).length, 0, `::1 stays direct: ${since(n)}`);
}
six.close();

// What the user's no_proxy names goes straight out too: the name does not resolve, so a request to it fails rather than arrives.
n = mark();
await assert.rejects(globalThis.fetch('http://skipped.test/'), 'no_proxy: not sent to the proxy');
assert.equal(since(n).length, 0, `no_proxy host stays out of the proxy: ${since(n)}`);

// A request with a body goes through the proxy too (POST).
n = mark();
const post = await globalThis.fetch('https://secure.test/post', { method: 'POST', body: JSON.stringify({ a: 1 }), headers: { 'content-type': 'application/json' } });
assert.equal(post.status, 200);
// secure.test does not resolve: only the tunnel (kept from the request before, so no new CONNECT) can have answered.
assert.equal(await post.text(), 'secure:secure.test');

// ---- an account's or an endpoint's proxy comes first -----------------------------------------------------------------
n = mark();
const m = other.log.length;
r = await fetchForAccount({ https_proxy: `http://127.0.0.1:${other.port}` }, 'https://secure.test/acct');
assert.equal(await r.text(), 'secure:secure.test');
assert.deepEqual(other.log.slice(m), ['CONNECT secure.test:443'], 'the account’s proxy saw it');
assert.equal(since(n).length, 0, 'the app-wide proxy did not');

// With the account naming no proxy, its request is not sent to the app-wide one either: it has its own say (direct).
n = mark();
r = await fetchForAccount({}, `http://127.0.0.1:${plainPort}/direct`);
assert.equal(await r.text(), `plain:127.0.0.1:${plainPort}`);
assert.equal(since(n).length, 0);

// ---- the dispatcher, on its own: a user's no_proxy cannot take this computer off the list ---------------------------------
const d = new EnvProxyDispatcher({ http_proxy: `http://127.0.0.1:${app.port}`, no_proxy: 'example.org' });
n = mark();
const viaD = await (await import('undici')).fetch(`http://127.0.0.1:${plainPort}/d`, { dispatcher: d });
assert.equal(await viaD.text(), `plain:127.0.0.1:${plainPort}`);
assert.equal(since(n).length, 0);
await d.close();

// ---- put things back ------------------------------------------------------------------------------------------------------
await (getGlobalDispatcher() as Agent).close?.();
setGlobalDispatcher(new Agent());
app.close();
other.close();
plain.close();
secure.close();
fs.rmSync(dir, { recursive: true, force: true });
console.log('app-proxy-test: all passed');
process.exit(0);
