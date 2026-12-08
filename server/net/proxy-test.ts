// Script tests for the proxies of the app's own requests (server/net/proxy.ts): which proxy a URL takes from an environment's
// variables (https_proxy before all_proxy before http_proxy, http_proxy before all_proxy), what no_proxy leaves direct
// (hosts, suffixes, ports, *), the proxies undici can speak to (http and https, with a user and password; not socks), the
// addresses of this computer that stay out of a proxy, and, against a small proxy here, that a request really goes through
// it (a CONNECT, with the proxy's credentials) and that one the variables exclude does not. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/net/proxy-test.ts
//   node dist/dev/proxy-test.js
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import { bypassed, dispatcherFor, fetchForAccount, fetchVia, hasProxyVars, proxyAgent, proxyFor, redactProxy, usableProxy, validProxyUrl, withLocalNoProxy } from './proxy.ts';

const url = (s: string) => new URL(s);

// ---- which proxy ----------------------------------------------------------------------------------------------------
assert.equal(proxyFor({}, 'https://chatgpt.com/x'), undefined, 'none set: direct');
assert.equal(proxyFor({ https_proxy: 'http://a:1' }, 'https://chatgpt.com/x'), 'http://a:1');
assert.equal(proxyFor({ HTTPS_PROXY: 'http://a:1' }, 'https://chatgpt.com/x'), 'http://a:1', 'upper case too');
assert.equal(proxyFor({ https_proxy: 'http://lower:1', HTTPS_PROXY: 'http://upper:1' }, 'https://x.com'), 'http://lower:1', 'lower case first, as curl');
assert.equal(proxyFor({ http_proxy: 'http://h:1', all_proxy: 'http://all:1' }, 'https://x.com'), 'http://all:1', 'https: all_proxy before http_proxy');
assert.equal(proxyFor({ http_proxy: 'http://h:1' }, 'https://x.com'), 'http://h:1', 'https: http_proxy when it is all there is');
assert.equal(proxyFor({ https_proxy: 'http://s:1', all_proxy: 'http://all:1', http_proxy: 'http://h:1' }, 'https://x.com'), 'http://s:1', 'https: https_proxy first');
assert.equal(proxyFor({ https_proxy: 'http://s:1', all_proxy: 'http://all:1', http_proxy: 'http://h:1' }, 'http://x.com'), 'http://h:1', 'http: http_proxy first');
assert.equal(proxyFor({ https_proxy: 'http://s:1', all_proxy: 'http://all:1' }, 'http://x.com'), 'http://all:1', 'http: all_proxy next');
assert.equal(proxyFor({ https_proxy: 'http://s:1' }, 'http://x.com'), undefined, 'http: https_proxy is not for it');
assert.equal(proxyFor({ https_proxy: '  ' }, 'https://x.com'), undefined, 'blank is none');
assert.equal(proxyFor({ https_proxy: 'http://s:1' }, 'not a url'), undefined);
assert.equal(proxyFor({ https_proxy: 'http://s:1' }, 'ftp://x.com/'), undefined);
assert.ok(hasProxyVars({ ALL_PROXY: 'socks5://x:1' }) && !hasProxyVars({ no_proxy: 'x', FOO: 'y' }) && !hasProxyVars({ http_proxy: ' ' }));

// ---- no_proxy -------------------------------------------------------------------------------------------------------
assert.ok(bypassed(url('https://api.example.com/'), 'example.com'), 'a domain covers its subdomains');
assert.ok(bypassed(url('https://example.com/'), 'example.com'), 'and itself');
assert.ok(bypassed(url('https://api.example.com/'), '.example.com'), 'a leading dot');
assert.ok(bypassed(url('https://api.example.com/'), '*.example.com'), 'a leading *.');
assert.ok(!bypassed(url('https://notexample.com/'), 'example.com'), 'not a mere suffix of the name');
assert.ok(!bypassed(url('https://example.org/'), 'example.com'));
assert.ok(bypassed(url('http://anything.test/'), '*'), '* is everything');
assert.ok(bypassed(url('http://localhost:8790/'), 'foo, localhost ,bar'), 'a list, with spaces');
assert.ok(bypassed(url('http://LOCALHOST:8790/'), 'localhost'), 'no case');
assert.ok(bypassed(url('http://[::1]:8790/'), 'localhost,127.0.0.1,::1'), 'IPv6');
assert.ok(bypassed(url('http://127.0.0.1:8790/'), '127.0.0.1'));
assert.ok(bypassed(url('https://example.com:8443/'), 'example.com:8443'), 'a port');
assert.ok(!bypassed(url('https://example.com/'), 'example.com:8443'), 'another port is not covered');
assert.ok(bypassed(url('https://example.com/'), 'example.com:443'), 'the default port is the port');
assert.ok(!bypassed(url('https://example.com/'), ''));
assert.ok(!bypassed(url('https://example.com/'), undefined));
assert.equal(proxyFor({ https_proxy: 'http://p:1', no_proxy: 'chatgpt.com' }, 'https://chatgpt.com/backend'), undefined, 'excluded');
assert.equal(proxyFor({ https_proxy: 'http://p:1', NO_PROXY: 'chatgpt.com' }, 'https://chatgpt.com/backend'), undefined, 'NO_PROXY too');

// ---- this computer stays out of a proxy -----------------------------------------------------------------------------
assert.deepEqual(withLocalNoProxy({}), { no_proxy: 'localhost,127.0.0.1,::1', NO_PROXY: 'localhost,127.0.0.1,::1' });
assert.equal(withLocalNoProxy({ no_proxy: 'corp.example' }).NO_PROXY, 'corp.example,localhost,127.0.0.1,::1', 'what you wrote first');
assert.equal(withLocalNoProxy({ no_proxy: 'a', NO_PROXY: 'b,a' }).no_proxy, 'a,b,localhost,127.0.0.1,::1', 'both spellings merged, none twice');
assert.equal(withLocalNoProxy({ no_proxy: 'LocalHost, 127.0.0.1' }).no_proxy, 'LocalHost,127.0.0.1,::1', 'not added again');
assert.equal(withLocalNoProxy({ NO_PROXY: '' }).no_proxy, 'localhost,127.0.0.1,::1');

// ---- the proxies the app's own requests can use ---------------------------------------------------------------------
assert.equal(usableProxy('http://localhost:7890'), 'http://localhost:7890/');
assert.equal(usableProxy('https://p.example:8443'), 'https://p.example:8443/');
assert.equal(usableProxy('localhost:7890'), 'http://localhost:7890/', 'no scheme: http, as curl');
assert.equal(usableProxy('socks5://localhost:1080'), null, 'undici cannot speak SOCKS');
assert.equal(usableProxy('socks5h://localhost:1080'), null);
assert.equal(usableProxy(''), null);
assert.equal(proxyAgent({ all_proxy: 'socks5://localhost:1080' }, 'https://x.com'), null, 'a socks proxy is left to the programs');
assert.equal(proxyAgent({}, 'https://x.com'), null);
assert.ok(proxyAgent({ https_proxy: 'http://localhost:7890' }, 'https://x.com'));
assert.equal(proxyAgent({ https_proxy: 'http://localhost:7890' }, 'https://x.com'), proxyAgent({ HTTPS_PROXY: 'http://localhost:7890' }, 'https://y.com'), 'one agent per proxy, kept');
assert.equal(dispatcherFor(undefined), null);
assert.equal(dispatcherFor(''), null);
assert.equal(dispatcherFor('socks5://x:1'), null);
assert.ok(dispatcherFor('http://localhost:7890'));
assert.ok(validProxyUrl('http://localhost:7890') && validProxyUrl(' https://u:p@h:1 ') && !validProxyUrl('localhost:7890') && !validProxyUrl('socks5://h:1') && !validProxyUrl('nonsense') && !validProxyUrl(''));
assert.equal(redactProxy('http://user:secret@proxy.example:3128'), 'http://user:***@proxy.example:3128');
assert.equal(redactProxy('http://proxy.example:3128'), 'http://proxy.example:3128');
assert.ok(!redactProxy('http://user:secret@proxy.example:3128').includes('secret'));

// ---- a request goes through a proxy ---------------------------------------------------------------------------------
const seen: { connect?: string; auth?: string; host?: string }[] = [];
const target = http.createServer((req, res) => {
  seen.push({ host: req.headers.host });
  res.end(`hello from the target (${req.headers.host})`);
});
await new Promise<void>((r) => target.listen(0, '127.0.0.1', r));
const targetPort = (target.address() as AddressInfo).port;
// A proxy that tunnels any host to the target here (it needs no DNS for the made-up name).
const proxy = http.createServer((_req, res) => res.writeHead(405).end());
proxy.on('connect', (req, socket, head) => {
  seen.push({ connect: req.url, auth: req.headers['proxy-authorization'] as string | undefined });
  const upstream = net.connect(targetPort, '127.0.0.1', () => {
    socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    upstream.write(head);
    upstream.pipe(socket);
    socket.pipe(upstream);
  });
  upstream.on('error', () => socket.destroy());
  socket.on('error', () => upstream.destroy());
});
await new Promise<void>((r) => proxy.listen(0, '127.0.0.1', r));
const proxyPort = (proxy.address() as AddressInfo).port;

try {
  // Through the proxy: the target is a made-up name only the proxy can reach.
  let r = await fetchForAccount({ http_proxy: `http://me:pw@127.0.0.1:${proxyPort}` }, 'http://target.test/hello', { signal: AbortSignal.timeout(5000) });
  assert.equal(await r.text(), 'hello from the target (target.test)');
  assert.deepEqual(seen.map((s) => s.connect).filter(Boolean), ['target.test:80'], 'the proxy was asked for the target');
  assert.equal(seen.find((s) => s.connect)!.auth, `Basic ${Buffer.from('me:pw').toString('base64')}`, 'with its user and password');
  // The same through an endpoint's single proxy address.
  seen.length = 0;
  r = await fetchVia(dispatcherFor(`http://127.0.0.1:${proxyPort}`), 'http://target.test/again', { signal: AbortSignal.timeout(5000) });
  assert.equal(await r.text(), 'hello from the target (target.test)');
  assert.equal(seen.filter((s) => s.connect).length, 1);
  // Excluded by no_proxy (this computer's own address): direct, the proxy never sees it.
  seen.length = 0;
  r = await fetchForAccount({ http_proxy: `http://127.0.0.1:${proxyPort}`, no_proxy: '127.0.0.1' }, `http://127.0.0.1:${targetPort}/direct`, { signal: AbortSignal.timeout(5000) });
  assert.match(await r.text(), /hello from the target/);
  assert.equal(seen.filter((s) => s.connect).length, 0, 'not through the proxy');
  // No proxy at all: the plain fetch.
  r = await fetchForAccount({}, `http://127.0.0.1:${targetPort}/plain`, { signal: AbortSignal.timeout(5000) });
  assert.match(await r.text(), /hello from the target/);
  r = await fetchForAccount(undefined, `http://127.0.0.1:${targetPort}/plain`, { signal: AbortSignal.timeout(5000) });
  assert.equal(r.status, 200);
  // A socks proxy in the variables: the app's own request goes direct (the programs take the variable).
  seen.length = 0;
  r = await fetchForAccount({ all_proxy: 'socks5://127.0.0.1:1' }, `http://127.0.0.1:${targetPort}/socks`, { signal: AbortSignal.timeout(5000) });
  assert.equal(r.status, 200);
  // A proxy that is not there: the request fails, it does not go round it.
  await assert.rejects(fetchVia(dispatcherFor('http://127.0.0.1:1'), 'http://target.test/x', { signal: AbortSignal.timeout(5000) }));
} finally {
  proxy.close();
  target.close();
  proxy.closeAllConnections?.();
  target.closeAllConnections?.();
}
console.log('proxy-test: all passed');
process.exit(0);
