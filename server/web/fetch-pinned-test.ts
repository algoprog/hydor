// Script test for a non-admin agent's web_fetch: the address it connects to is the one that was checked (no DNS rebinding), also
// after a redirect; a body that is compressed still reads.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/web/fetch-pinned-test.ts && node dist/dev/fetch-pinned-test.js
import assert from 'node:assert/strict';
import dnsp from 'node:dns/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import zlib from 'node:zlib';
import { BlockedAddress, fetchPage, publicLookup } from './fetch.ts';

const answer = (addrs: string[]) => (_h: string, _o: unknown, cb: (e: null, a: { address: string; family: number }[]) => void) => cb(null, addrs.map((address) => ({ address, family: address.includes(':') ? 6 : 4 })));
const look = (addrs: string[], all = false) => new Promise<unknown>((ok, fail) => publicLookup(answer(addrs) as never)('x.test', { all }, (e, a, f) => (e ? fail(e) : ok([a, f]))));

let hits = 0;
const server = http.createServer((req, res) => {
  hits++;
  if (req.url === '/go') return void res.writeHead(302, { location: '/page' }).end();
  const body = zlib.gzipSync('<html><head><title>Hello</title></head><body><main><h1>Hi there</h1><p>Some text of the page.</p></main></body></html>');
  res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' }).end(body);
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

const tests: [string, () => Promise<void>][] = [
  [
    'the lookup answers public addresses only: every private range is refused, one of several is enough to refuse',
    async () => {
      assert.deepEqual(await look(['93.184.216.34']), ['93.184.216.34', 4]);
      assert.deepEqual(await look(['93.184.216.34', '2606:2800:220:1::1'], true), [[{ address: '93.184.216.34', family: 4 }, { address: '2606:2800:220:1::1', family: 6 }], undefined]);
      for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.9', '192.168.1.1', '100.64.0.1', '169.254.169.254', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:7f00:1'])
        await assert.rejects(look([ip]), BlockedAddress, ip);
      await assert.rejects(look(['93.184.216.34', '10.0.0.1'], true), BlockedAddress, 'a mixed answer');
      await assert.rejects(look([]), BlockedAddress);
    },
  ],
  [
    'rebinding: a name that looked public to the first check but now resolves to this machine is not connected to',
    async () => {
      const before = hits;
      // The check made first (assertPublic) is told "public"; the connection’s own lookup then says "this machine".
      const real = dnsp.lookup;
      (dnsp as any).lookup = async () => [{ address: '93.184.216.34', family: 4 }];
      try {
        await assert.rejects(fetchPage(`http://rebind.test:${new URL(base).port}/page`, { pinned: true, resolve: answer(['127.0.0.1']) as never, timeoutMs: 5000 }), BlockedAddress);
      } finally {
        (dnsp as any).lookup = real;
      }
      assert.equal(hits, before, 'nothing was connected to');
    },
  ],
  [
    'an address literal is still checked, and a redirect is read through the same connection rules',
    async () => {
      await assert.rejects(fetchPage(`${base}/page`, { pinned: true, timeoutMs: 5000 }), BlockedAddress);
      // With private addresses allowed (what the owner’s own tools may do), the pinned path itself works: redirect, gzip, Markdown.
      const p = await fetchPage(`${base}/go`, { pinned: true, allowPrivate: true, timeoutMs: 5000 });
      assert.equal(p.status, 200);
      assert.equal(p.url, `${base}/page`);
      assert.equal(p.title, 'Hello');
      assert.match(p.text, /Hi there/);
    },
  ],
];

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
server.close();
console.log(`\n${passed}/${tests.length} passed`);
process.exit(process.exitCode ?? 0);
