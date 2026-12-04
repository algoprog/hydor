// Script tests for reading another program's passwords export (logins-import.ts) and for the breach check (pwned.ts):
// the same three sign-ins from Chrome, Firefox, Safari, Bitwarden, 1Password and a plain CSV; quotes, doubled quotes,
// commas and line breaks inside a field, a byte-order mark and Windows line ends; one-time codes counted and not kept;
// rows without what a sign-in needs, Bitwarden's notes and an Android app's address skipped. The breach check sends five
// characters of each SHA-1 once per prefix with Add-Padding, and a padding line (count 0) is not a breach.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/logins-import-test.ts
//   node dist/dev/logins-import-test.js
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { parseCsv, readLoginsCsv } from './logins-import.ts';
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

const THREE = [
  { url: 'https://shop.example/login', username: 'alice@mail.com', password: 'p,a"ss' },
  { url: 'https://mail.example', username: 'bob', password: 'line one\nline two' },
  { url: 'http://localhost:3000/', username: 'carol', password: ' spaced ' },
];
const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
const files: Record<string, string> = {
  chrome: ['name,url,username,password,note', ...THREE.map((r, i) => `n${i},${q(r.url)},${q(r.username)},${q(r.password)},`)].join('\n'),
  firefox: [
    '"url","username","password","httpRealm","formActionOrigin","guid","timeCreated","timeLastUsed","timePasswordChanged"',
    ...THREE.map((r) => `${q(r.url)},${q(r.username)},${q(r.password)},,"","{g}","1","1","1"`),
  ].join('\r\n'),
  safari: ['Title,URL,Username,Password,Notes,OTPAuth', ...THREE.map((r, i) => `t${i},${q(r.url)},${q(r.username)},${q(r.password)},,${i === 0 ? 'otpauth://totp/x?secret=ABC' : ''}`)].join('\n'),
  bitwarden: [
    'folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp',
    ...THREE.map((r, i) => `,,login,b${i},${i === 1 ? q('a note\nover two lines') : ''},,0,${q(r.url)},${q(r.username)},${q(r.password)},${i === 2 ? 'JBSWY3DP' : ''}`),
    ',,note,Secure note,"just text",,0,,,,',
    ',,login,App,,,0,android://hash@com.example.app/,dave,pw,',
  ].join('\n'),
  '1password': ['Title,Url,Username,Password,OTPAuth,Favorite,Archived,Tags,Notes', ...THREE.map((r, i) => `o${i},${q(r.url)},${q(r.username)},${q(r.password)},,false,false,,`), 'Empty,https://x.example,,pw,,false,false,,'].join('\n'),
  csv: ['website,login,password', ...THREE.map((r) => `${q(r.url)},${q(r.username)},${q(r.password)}`)].join('\n'),
};

await check('the CSV reader: quotes, doubled quotes, commas and line breaks in a field, a BOM, Windows line ends', () => {
  assert.deepEqual(parseCsv('﻿a,b\r\n"x, ""y""","1\n2"\r\n'), [
    ['a', 'b'],
    ['x, "y"', '1\n2'],
  ]);
  assert.deepEqual(parseCsv('a,b\n\nc,\n'), [
    ['a', 'b'],
    ['c', ''],
  ]);
});

await check('six programs’ exports give the same three sign-ins', () => {
  for (const [format, text] of Object.entries(files)) {
    const r = readLoginsCsv(format === 'chrome' ? `﻿${text}` : text);
    assert.equal(r.format, format, format);
    assert.deepEqual(
      r.rows.map((x) => ({ url: x.url, username: x.username, password: x.password })),
      THREE,
      format,
    );
  }
});

await check('one-time codes counted and not kept; what is not a web sign-in skipped and counted', () => {
  const s = readLoginsCsv(files.safari);
  assert.equal(s.otp, 1);
  assert.ok(!JSON.stringify(s.rows).includes('otpauth'));
  const b = readLoginsCsv(files.bitwarden);
  assert.equal(b.otp, 1);
  assert.equal(b.skipped, 2, 'the secure note and the Android app');
  assert.equal(b.rows[1].note, 'a note\nover two lines');
  assert.equal(readLoginsCsv(files['1password']).skipped, 1, 'the row without a username');
  const none = readLoginsCsv('title,secret\nx,y\n');
  assert.equal(none.rows.length, 0);
  assert.equal(none.skipped, 1);
  assert.equal(readLoginsCsv('').rows.length, 0);
  // An address with a port and no scheme is a site, not a scheme.
  assert.equal(readLoginsCsv('url,username,password\nexample.com:8443/login,u,p\n').rows.length, 1);
});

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

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
