// Which keys are caught in what a person pastes (shared/pasted-keys.ts), and what is left alone. The keys here are made
// up on the spot, so no file of the repository holds anything shaped like a real one.
import assert from 'node:assert/strict';
import { SECRET_NAME } from '../../shared/connections.js';
import { keyMark, keysIn, keysWaiting } from '../../shared/pasted-keys.js';

let n = 0;
const test = (name: string, f: () => void) => {
  f();
  n++;
  console.log(`ok - ${name}`);
};
const CHARS = 'aB3dE5gH7jK9mN2pQ4sT6vW8yZ1cF0rL';
/** Letters and digits that look like a key's. */
const body = (len: number, from = 0) => Array.from({ length: len }, (_, i) => CHARS[(i * 7 + from) % CHARS.length]).join('');
const upper = (len: number) => body(len).toUpperCase();
const names = (t: string) => keysIn(t).map((k) => k.name);

test('well-known keys are found by their shape, each with its usual name and sites', () => {
  const cases: [string, string, string?][] = [
    ['ANTHROPIC_API_KEY', `sk-ant-api03-${body(40)}`, 'api.anthropic.com'],
    ['OPENROUTER_API_KEY', `sk-or-v1-${body(40)}`, 'openrouter.ai'],
    ['OPENAI_API_KEY', `sk-proj-${body(40)}`, 'api.openai.com'],
    ['STRIPE_SECRET_KEY', `sk_live_${body(24)}`, 'api.stripe.com'],
    ['GITHUB_TOKEN', `ghp_${body(36)}`, 'api.github.com'],
    ['GITHUB_TOKEN', `github_pat_${body(50)}`, 'github.com'],
    ['GITLAB_TOKEN', `glpat-${body(20)}`, 'gitlab.com'],
    ['SLACK_TOKEN', `xoxb-${body(24)}`, 'slack.com'],
    ['GOOGLE_API_KEY', `AIza${body(35)}`, 'googleapis.com'],
    ['HF_TOKEN', `hf_${body(34)}`, 'huggingface.co'],
    ['NPM_TOKEN', `npm_${body(36)}`, 'registry.npmjs.org'],
    ['SENDGRID_API_KEY', `SG.${body(22)}.${body(43)}`, 'api.sendgrid.com'],
    ['AWS_ACCESS_KEY_ID', `AKIA${upper(16)}`, 'amazonaws.com'],
    ['ACCESS_TOKEN', `eyJ${body(20)}.eyJ${body(30)}.${body(30)}`],
  ];
  for (const [name, value, domain] of cases) {
    const text = `Use this: ${value}, please.`;
    const [k, ...more] = keysIn(text);
    assert.ok(k, `${name} is found`);
    assert.equal(more.length, 0, `${name} once`);
    assert.equal(k.name, name);
    assert.equal(k.value, value, `${name} whole, without the comma after it`);
    assert.equal(text.slice(k.start, k.end), value);
    if (domain) assert.ok(k.domains.includes(domain), `${name} goes to ${domain}`);
    assert.match(k.name, SECRET_NAME);
  }
});

test('a private key is taken whole, over its lines', () => {
  const pem = `-----BEGIN OPENSSH PRIVATE KEY-----\n${body(64)}\n${body(64, 5)}\n-----END OPENSSH PRIVATE KEY-----`;
  const [k] = keysIn(`my deploy key\n${pem}\nthanks`);
  assert.equal(k.value, pem);
  assert.equal(k.name, 'PRIVATE_KEY');
});

test('an .env file: secrets by their names, the rest stays', () => {
  const env = [
    '# settings',
    'NODE_ENV=production',
    'PORT=3000',
    `SESSION_SECRET="${body(32)}"`,
    `export RESEND_API_KEY=re_${body(24)}`,
    `VITE_API_KEY=${body(30)}`,
    `NEXT_PUBLIC_MAPS_KEY=AIza${body(35)}`,
    `STRIPE_PUBLISHABLE_KEY=pk_live_${body(24)}`,
    `DATABASE_URL=postgres://app:${body(16)}@db.shop.net:5432/shop`,
    'PUBLIC_URL=https://shop.net',
    `MY_BOT=ghp_${body(36)}`,
  ].join('\n');
  const found = keysIn(env);
  assert.deepEqual(found.map((k) => k.name), ['SESSION_SECRET', 'RESEND_API_KEY', 'DATABASE_URL', 'MY_BOT']);
  assert.equal(found[0].value, body(32), 'without its quotes');
  assert.equal(env.slice(found[1].start, found[1].end), `export RESEND_API_KEY=re_${body(24)}`, 'its whole line');
  assert.deepEqual(found[3].domains, ['api.github.com', 'github.com'], 'its own name, a known kind’s sites');
  const crlf = keysIn(`SESSION_SECRET=${body(32)}\r\nPORT=1\r\n`);
  assert.equal(crlf[0].value, body(32), 'Windows line ends are no part of it');
});

test('what is no key is left alone', () => {
  for (const t of [
    'Read the key from process.env.OPENAI_API_KEY and pass it on',
    'OPENAI_API_KEY=your-api-key-goes-here-123',
    'API_KEY=<paste it here 123>',
    'API_KEY=${SECRET_FROM_CI_1}',
    'API_TOKEN=$(cat /run/token1)',
    'GITHUB_TOKEN=xxxxxxxxxxxxxxxxxxxxxxxx',
    `OPENAI_API_KEY=sk-${'x'.repeat(40)}`,
    'SSL_KEY=/etc/ssl/private/site1.pem',
    'KEY_NAME=primary',
    'npm run make-sk-something-very-long-2024-edition',
    'postgres://postgres:postgres@localhost:5432/app',
    'mysql://root:hunter22@127.0.0.1/test',
    'https://example.com/path?x=1',
    'commit 3c3bfd2ae0f1b2c3d4e5f60718293a4b5c6d7e8f',
    '6f1c2b1e-8a57-4c9b-9b1e-2d0f7b8a1c33',
    'const task-sk-runner-of-the-whole-thing = 1',
    'the desk-organiser-with-many-long-words is here',
  ])
    assert.deepEqual(names(t), [], t);
});

test('several keys come in order, none twice, and a named one keeps its name', () => {
  const [a, b] = [`ghp_${body(36)}`, `hf_${body(34)}`];
  const t = `OPENAI_API_KEY=sk-proj-${body(40)}\nand ${b} then ${a}`;
  const found = keysIn(t);
  assert.deepEqual(found.map((k) => k.name), ['OPENAI_API_KEY', 'HF_TOKEN', 'GITHUB_TOKEN']);
  for (let i = 1; i < found.length; i++) assert.ok(found[i].start >= found[i - 1].end);
});

test('an address with a password is one, named by what it is', () => {
  const p = body(16);
  assert.deepEqual(names(`psql postgres://app:${p}@db.shop.net/shop`), ['DATABASE_URL']);
  assert.deepEqual(names(`git clone https://bot:${p}@git.shop.net/a.git`), ['SERVICE_URL']);
});

test('a mark names a key without its value, and says whether the message waits for it', () => {
  assert.deepEqual(keysWaiting(`Push with ${keyMark('GITHUB_TOKEN', false)} and ${keyMark('HF_TOKEN', true)}`), ['GITHUB_TOKEN']);
  assert.deepEqual(keysWaiting('nothing here'), []);
  assert.deepEqual(names(keyMark('GITHUB_TOKEN', false)), []);
});

test('a long paste is looked through quickly', () => {
  const text = `${'lorem ipsum dolor sit amet a:b//c '.repeat(30_000)}\nAPI_KEY=${body(30)}`;
  const at = performance.now();
  assert.equal(keysIn(text).length, 1);
  const ms = performance.now() - at;
  assert.ok(ms < 1500, `took ${Math.round(ms)} ms`);
});

console.log(`${n} passed`);
