// Script tests for Check for breaches (pwned.ts): with a stand-in for the Pwned Passwords range API, one request per
// five-character prefix of the SHA-1 (two passwords with the same prefix share it), Add-Padding sent, the rest of the hash
// compared here, and a padding line (count 0) is not a breach. A server that does not answer is said so.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/pwned-test.ts
//   node dist/dev/pwned-test.js
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { breachCounts } from './pwned.ts';

let failed = 0;
const check = async (name: string, fn: () => Promise<void> | void) => {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${String((e as Error).stack ?? e).split('\n').slice(0, 6).join('\n     ')}`);
  }
};

await check('the breach check: one request per prefix, five characters, Add-Padding; padding lines are not breaches', async () => {
  const sha = (s: string) => crypto.createHash('sha1').update(s).digest('hex').toUpperCase();
  const seen: { url: string; padding: string }[] = [];
  const server = http.createServer((req, res) => {
    seen.push({ url: String(req.url), padding: String(req.headers['add-padding']) });
    const prefix = String(req.url).split('/').pop()!;
    const lines = ['00000000000000000000000000000000001:3'];
    if (prefix === sha('password').slice(0, 5)) lines.push(`${sha('password').slice(5)}:10434004`);
    if (prefix === sha('padded').slice(0, 5)) lines.push(`${sha('padded').slice(5)}:0`);
    res.end(lines.join('\r\n'));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  try {
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/range/`;
    const out = await breachCounts(
      [
        { id: 'a', password: 'password' },
        { id: 'b', password: 'password' },
        { id: 'c', password: 'padded' },
        { id: 'd', password: 'a long unusual one' },
      ],
      { base },
    );
    assert.deepEqual(
      out.map((x) => x.count),
      [10434004, 10434004, 0, 0],
    );
    assert.equal(seen.length, 3, 'one request per prefix');
    assert.ok(seen.every((s) => /^\/range\/[0-9A-F]{5}$/.test(s.url) && s.padding === 'true'), JSON.stringify(seen));
  } finally {
    server.close();
  }
});

await check('a range server that fails is said so, not taken as “never seen”', async () => {
  const server = http.createServer((_req, res) => (res.writeHead(503), res.end('busy')));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  try {
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/range/`;
    await assert.rejects(breachCounts([{ id: 'a', password: 'x' }], { base }), /did not answer \(503\)/);
  } finally {
    server.close();
  }
});

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
