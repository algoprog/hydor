// Checks for connecting a service that wants an app or a key made there first: the steps the dialog and the terminal
// show (shared/connect-steps.ts) for the catalog's own entries, and signing in with the app a person made: how its
// secret is sent, where the browser comes back to, and that it is kept for the next sign-in and for the other
// services of the same sign-in server. The sign-in server and the services are fakes on this computer. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/connections/own-app-test.ts && DATA_DIR=/tmp/hydor-test-own-app node dist/dev/own-app-test.js
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import Fastify from 'fastify';
import { callbackAddress, callbackRefused, connectSteps, hasSetup, otherFields } from '../../shared/connect-steps.ts';
import type { CatalogApp } from '../../shared/connections.ts';
import { config } from '../config.ts';
import { kvSet, openDb } from '../db.ts';
import type { Deps } from '../features/types.ts';
import type { SessionManager } from '../sessions.ts';
import { connection, connectionView, ownClientFor, readCred, removeConnection, forgetOwnClients, saveConnection } from './apps.ts';
import { catalog, catalogApp, LOGO_DIR, problem, readLogo } from './catalog.ts';
import { finishOAuth, startOAuth, testConnection } from './connect.ts';
import { connections } from './index.ts';

if (!config.dataDir.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
fs.rmSync(config.dataDir, { recursive: true, force: true });
fs.mkdirSync(config.dataDir, { recursive: true, mode: 0o700 });

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

const HERE = 'http://127.0.0.1:8790';
const slack = catalogApp('slack')!;
const gmail = catalogApp('gmail')!;

// ---- the steps -----------------------------------------------------------------------------------------

test('Slack opens with its app filled in: the address it takes, the scopes the sign-in asks for, and no secret to copy', () => {
  const callback = callbackAddress(slack, HERE);
  assert.equal(callback, 'http://localhost:8790/connections/callback', 'Slack takes localhost, never 127.0.0.1');
  const steps = connectSteps(slack, callback);
  assert.equal(steps.length, 2);
  const manifest = JSON.parse(new URL(steps[0].open!.url).searchParams.get('manifest_json')!);
  assert.deepEqual(manifest.oauth_config.redirect_urls, [callback]);
  assert.deepEqual(manifest.oauth_config.scopes.user, slack.auth.type === 'oauth' && slack.auth.scopes);
  assert.ok(manifest.oauth_config.scopes.user.length > 10);
  assert.equal(manifest.oauth_config.pkce_enabled, true, 'without it Slack refuses http://localhost and wants a secret');
  assert.equal(manifest.settings.is_mcp_enabled, true);
  assert.deepEqual(steps[1].inputs.map((i) => i.name), ['clientId']);
});

test('where Hydor is open at a web address, Slack’s secret is asked for too, and the address is that one', () => {
  const callback = callbackAddress(slack, 'https://hydor.example.com/');
  assert.equal(callback, 'https://hydor.example.com/connections/callback');
  assert.deepEqual(connectSteps(slack, callback)[1].inputs.map((i) => i.name), ['clientId', 'clientSecret']);
});

test('a service that takes 127.0.0.1 gets the address as it is, and it is there to copy', () => {
  const callback = callbackAddress(gmail, HERE);
  assert.equal(callback, `${HERE}/connections/callback`);
  const steps = connectSteps(gmail, callback);
  assert.equal(steps[0].copy, callback);
  assert.deepEqual(steps.flatMap((s) => s.inputs.map((i) => i.name)), ['clientId', 'clientSecret']);
});

test('a plain http address of another computer is known to be refused', () => {
  assert.equal(callbackRefused('http://192.168.1.20:8790/connections/callback'), true);
  assert.equal(callbackRefused('http://studio.local:8790/connections/callback'), true);
  assert.equal(callbackRefused('http://localhost:8790/connections/callback'), false);
  assert.equal(callbackRefused('http://127.0.0.1:8790/connections/callback'), false);
  assert.equal(callbackRefused('https://hydor.example.com/connections/callback'), false);
});

test('a key: where to get it, then where it goes; GitHub’s page opens with the permissions filled in', () => {
  const fire = catalogApp('firecrawl')!;
  const steps = connectSteps(fire, callbackAddress(fire, HERE));
  assert.deepEqual(steps.map((s) => s.do), ['Get a key from Firecrawl', 'Paste it here']);
  assert.equal(steps[0].open?.label, 'Open firecrawl.dev');
  assert.deepEqual(steps[1].inputs.map((i) => i.name), ['key']);
  const gh = connectSteps(catalogApp('github')!, '');
  const u = new URL(gh[0].open!.url);
  assert.equal(u.searchParams.get('name'), 'Hydor');
  assert.equal(u.searchParams.get('pull_requests'), 'write');
  assert.deepEqual(gh[1].inputs.map((i) => i.name), ['key']);
  // A local server's key is a field of its own; the details beside it are asked for by themselves.
  const astra = catalogApp('astra-db')!;
  const a = connectSteps(astra, '');
  assert.deepEqual(a[1].inputs.map((i) => i.name), ['ASTRA_DB_APPLICATION_TOKEN']);
  assert.deepEqual(otherFields(astra, a).map((f) => f.name), ['ASTRA_DB_API_ENDPOINT']);
  // Nowhere to get it from: only the field.
  const mongo = catalogApp('mongodb')!;
  assert.deepEqual(connectSteps(mongo, ''), []);
  assert.deepEqual(otherFields(mongo, []).map((f) => f.name), ['CONNECTION_STRING']);
});

test('a service that registers Hydor by itself has no steps at all', () => {
  for (const id of ['notion', 'linear', 'deepwiki', 'email', 'filesystem']) assert.deepEqual(connectSteps(catalogApp(id)!, HERE), [], id);
});

test('every entry with steps of its own asks for what they give, and names where its app is made', () => {
  const own = catalog().filter(hasSetup);
  assert.ok(own.length >= 9, String(own.length));
  for (const a of own) {
    assert.equal(problem(a), null, a.id);
    const steps = connectSteps(a, callbackAddress(a, HERE));
    assert.ok(steps.some((s) => s.inputs.length), a.id);
    assert.ok(!JSON.stringify(steps).includes('{{'), `${a.id}: everything is filled in`);
    // What is in its words must be there to do: an address to paste is shown.
    if (/paste this address|this redirect URL|Enter this as/.test(JSON.stringify(steps))) assert.ok(steps.some((s) => s.copy), a.id);
  }
  const bad = (setup: unknown) => problem({ ...gmail, auth: { ...gmail.auth, setup } });
  assert.match(bad({ steps: [] })!, /one to six/);
  assert.match(bad({ steps: [{ do: 'Copy it', ask: ['key'] }] })!, /ask for clientId/);
  assert.match(bad({ steps: [{ do: 'Open it', open: { label: 'Open', url: 'javascript:alert(1)' }, ask: ['clientId'] }] })!, /https address/);
  assert.match(bad({ steps: [{ do: 'Only read this' }] })!, /asks for what they give/);
  assert.match(problem({ ...gmail, auth: { ...gmail.auth, issuer: undefined } })!, /issuer/);
});

test('the three Google services share one app', () => {
  const issuers = ['gmail', 'google-calendar', 'google-drive'].map((id) => (catalogApp(id)!.auth as { issuer?: string }).issuer);
  assert.equal(new Set(issuers).size, 1);
  assert.ok(issuers[0]);
});

// ---- the logos -----------------------------------------------------------------------------------------

test('a logo is read as paths alone: whatever else a file holds never reaches a page', () => {
  assert.deepEqual(readLogo('<svg role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><title>X</title><path d="M0 0h24v24H0z"/></svg>'), { box: '0 0 24 24', paths: ['M0 0h24v24H0z'] });
  assert.equal(readLogo('<svg viewBox="0 0 24 24"><script>alert(1)</script></svg>'), null);
  assert.equal(readLogo('<svg viewBox="0 0 24 24"><path d="M0 0&quot; onload=alert(1)"/></svg>'), null);
  assert.equal(readLogo('<svg><path d="M0 0h24"/></svg>'), null);
});

test('every logo belongs to a service in the catalog and can be read', () => {
  const files = fs.readdirSync(LOGO_DIR).filter((f) => f.endsWith('.svg'));
  assert.ok(files.length >= 70, String(files.length));
  for (const f of files) {
    assert.ok(catalogApp(f.slice(0, -4))?.logo, f);
    assert.ok(fs.statSync(path.join(LOGO_DIR, f)).size < 16_384, f);
  }
});

// ---- signing in with an app of the person's own ----------------------------------------------------------

/** A sign-in server that registers nobody and takes a client's secret only in the body, as Slack's and HubSpot's do. */
const as = { base: '', secret: 's3cret', seen: [] as { basic: boolean; id: string | null; secret: string | null }[], known: 'my-app' };
const server = http.createServer((req, res) => {
  const u = new URL(req.url!, as.base);
  const json = (code: number, v: unknown, h: Record<string, string> = {}) => (res.writeHead(code, { 'content-type': 'application/json', ...h }), res.end(JSON.stringify(v)));
  if (u.pathname.startsWith('/.well-known/oauth-protected-resource')) return json(200, { resource: `${as.base}${u.pathname.replace('/.well-known/oauth-protected-resource', '')}`, authorization_servers: [`${as.base}/`] });
  if (u.pathname === '/.well-known/oauth-authorization-server')
    return json(200, { issuer: `${as.base}/`, authorization_endpoint: `${as.base}/authorize`, token_endpoint: `${as.base}/token`, token_endpoint_auth_methods_supported: ['client_secret_post'], code_challenge_methods_supported: ['S256'] });
  if (u.pathname === '/token') {
    let b = '';
    req.on('data', (c) => (b += c));
    req.on('end', () => {
      const p = new URLSearchParams(b);
      as.seen.push({ basic: !!req.headers.authorization, id: p.get('client_id'), secret: p.get('client_secret') });
      if (req.headers.authorization || p.get('client_id') !== as.known) return json(401, { error: 'invalid_client' });
      json(200, { access_token: `at-${crypto.randomUUID()}`, token_type: 'bearer', expires_in: 3600 });
    });
    return;
  }
  // How GitHub answers a token with a slip in it, and a 400 that is about something else.
  if (u.pathname === '/mistyped') return res.writeHead(400, { 'content-type': 'text/plain' }).end('bad request: Authorization header is badly formatted\n');
  if (u.pathname === '/other') return res.writeHead(400, { 'content-type': 'text/plain' }).end('Unexpected token < in the request\n');
  json(401, { error: 'unauthorized' }, { 'www-authenticate': 'Bearer' });
});

const db = openDb(path.join(config.dataDir, 'test.db'));
const fake = (id: string, extra: Record<string, unknown> = {}): CatalogApp => ({
  id,
  name: id === 'gmail' ? 'Mail' : 'Files',
  description: 'A service for these checks.',
  category: 'dev',
  icon: id,
  homepage: 'https://example.com',
  server: { transport: 'http', url: `${as.base}/${id}` },
  auth: { type: 'oauth', issuer: as.base, loopback: 'localhost', setup: { steps: [{ do: 'Make it', ask: ['clientId', 'clientSecret'] }] }, ...extra },
  verified: null,
});
const back = async (url: string, extra: Record<string, string> = {}) => finishOAuth(db, { state: new URL(url).searchParams.get('state')!, code: 'c0de', ...extra });

test('signing in without an app of one’s own says what is needed', async () => {
  await assert.rejects(startOAuth(db, fake('gmail'), { origin: HERE }), (e: any) => e.status === 409 && /make one in its developer settings/.test(e.message) && /client ID/.test(e.message));
});

test('its secret goes in the body where that is all the service takes, and the browser returns to the address Hydor is open at', async () => {
  const s = await startOAuth(db, fake('gmail'), { origin: HERE, clientId: 'my-app', clientSecret: as.secret });
  assert.equal(new URL(s.url!).searchParams.get('redirect_uri'), 'http://localhost:8790/connections/callback');
  const r = await back(s.url!);
  assert.equal(r.error, undefined);
  assert.deepEqual(as.seen.at(-1), { basic: false, id: 'my-app', secret: as.secret });
  assert.equal(r.back, `${HERE}/apps/connected/gmail`, 'the session’s cookie is kept for 127.0.0.1, not for localhost');
  assert.equal(readCred(db, 'gmail').oauth?.client.client_id, 'my-app');
});

test('an app with no secret signs in with its ID alone', async () => {
  const s = await startOAuth(db, fake('google-drive'), { origin: 'https://hydor.example.com', clientId: 'my-app' });
  const r = await back(s.url!);
  assert.deepEqual(as.seen.at(-1), { basic: false, id: 'my-app', secret: null });
  assert.equal(r.back, '/apps/connected/google-drive', 'the same address: the browser only changes page');
  removeConnection(db, 'google-drive');
});

test('the app is kept once it worked: the next sign-in, and the next service there, ask for nothing', async () => {
  const callback = callbackAddress(fake('gmail'), HERE);
  assert.equal(ownClientFor(db, fake('gmail'), callback)?.client_id, 'my-app');
  assert.equal(ownClientFor(db, fake('google-drive'), callback)?.client_id, 'my-app', 'another service of the same sign-in server');
  assert.equal(ownClientFor(db, { ...fake('google-drive'), auth: { type: 'oauth', issuer: 'https://elsewhere.example', setup: { steps: [] } } }, callback), null);
  assert.equal(ownClientFor(db, fake('google-calendar'), callbackAddress(fake('google-calendar'), 'https://other.example.com')), null, 'another address was not given to it');
  const s = await startOAuth(db, fake('google-drive'), { origin: HERE });
  assert.equal(new URL(s.url!).searchParams.get('client_id'), 'my-app');
  assert.equal((await back(s.url!)).ok, true);
  assert.equal(as.seen.at(-1)?.secret, as.secret);
});

test('an app the service no longer knows is asked for again', async () => {
  as.known = 'a-new-app';
  const s = await startOAuth(db, fake('google-calendar'), { origin: HERE });
  assert.match((await back(s.url!)).error!, /invalid_client/);
  assert.equal(ownClientFor(db, fake('google-calendar'), callbackAddress(fake('google-calendar'), HERE)), null);
  const t = await startOAuth(db, fake('google-calendar'), { origin: HERE, clientId: 'a-new-app', clientSecret: as.secret });
  assert.equal((await back(t.url!)).ok, true);
});

test('disconnecting forgets the app too, once no other service signs in with it', () => {
  const callback = callbackAddress(fake('gmail'), HERE);
  const kept = () => (db.prepare("select count(*) as n from conn_clients where k like 'own %'").get() as { n: number }).n;
  assert.ok(kept() > 0);
  // (These connections follow the real catalog, whose Google services share their sign-in server.)
  for (const id of ['gmail', 'google-drive', 'google-calendar']) saveConnection(db, catalogApp(id)!, {});
  const issuer = (catalogApp('gmail')!.auth as { issuer: string }).issuer;
  db.prepare('update conn_clients set k = replace(k, ?, ?)').run(as.base, issuer);
  removeConnection(db, 'gmail');
  forgetOwnClients(db, catalogApp('gmail')!);
  assert.ok(kept() > 0, 'Google Drive still signs in with it');
  removeConnection(db, 'google-drive');
  forgetOwnClients(db, catalogApp('google-drive')!);
  removeConnection(db, 'google-calendar');
  forgetOwnClients(db, catalogApp('google-calendar')!);
  assert.equal(kept(), 0);
  assert.equal(ownClientFor(db, fake('gmail'), callback), null);
});

// ---- the routes ----------------------------------------------------------------------------------------

const app = Fastify();
const events: any[] = [];
const deps = { app, db, sessions: { deliverOrQueue: async () => {}, queueSummary: () => {} } as unknown as SessionManager, scheduler: {}, models: {}, broadcast: (e: unknown) => void events.push(e), toSubscribers: () => {}, publicBase: () => HERE } as unknown as Deps;

test('the page asks where the service sends it back to, and whether its steps are done', async () => {
  const r = await app.inject({ url: `/api/connections/slack/client?origin=${encodeURIComponent('http://127.0.0.1:9000')}` });
  assert.deepEqual(r.json(), { callback: 'http://localhost:9000/connections/callback', own: false });
  assert.deepEqual((await app.inject({ url: '/api/connections/gmail/client' })).json(), { callback: `${HERE}/connections/callback`, own: false }, 'without an address, the one Hydor is reached at');
  assert.equal((await app.inject({ url: '/api/connections/nothing/client' })).statusCode, 404);
});

test('a sign-in from the desktop app or a terminal ends on a page that says so, not on Hydor’s sign-in', async () => {
  as.known = 'my-app';
  const inside = await startOAuth(db, fake('gmail'), { origin: HERE, clientId: 'my-app' });
  const a = await app.inject({ url: `/connections/callback?code=x&state=${new URL(inside.url!).searchParams.get('state')}` });
  assert.equal(a.statusCode, 302);
  assert.equal(a.headers.location, `${HERE}/apps/connected/gmail?flow=${inside.flow}`);
  const outside = await startOAuth(db, fake('gmail'), { origin: HERE, clientId: 'my-app', outside: true });
  const b = await app.inject({ url: `/connections/callback?code=x&state=${new URL(outside.url!).searchParams.get('state')}` });
  assert.equal(b.statusCode, 200);
  assert.match(b.body, /Mail is connected\. You can close this page and go back to Hydor\./);
  assert.match(String(b.headers['content-security-policy']), /default-src 'none'/);
  assert.equal((await app.inject({ url: `/api/connections/flows/${outside.flow}` })).json().result.ok, true, 'the page that asked hears of it');
  const gone = await app.inject({ url: '/connections/callback?code=x&state=nope' });
  assert.equal(gone.statusCode, 400);
});

test('that page speaks the language the app is read in, and leaves a service’s name as it is', async () => {
  kvSet(db, 'ui.language', 'de');
  try {
    const page = async (state: string, answer = 'code=x') => (await app.inject({ url: `/connections/callback?${answer}&state=${state}` })).body;
    const state = async () => new URL((await startOAuth(db, fake('google-drive'), { origin: HERE, clientId: 'my-app', outside: true })).url!).searchParams.get('state')!;
    const done = await page(await state());
    assert.match(done, /<html lang="de">/);
    assert.match(done, /<p>Files ist verbunden\. Du kannst diese Seite schließen/, 'not “Dateien ist verbunden”');
    assert.match(await page(await state(), 'error=access_denied'), /<p>Files: Du hast den Zugriff nicht erlaubt\. Kehre zu Hydor zurück/);
    const gone = await page('nope');
    assert.match(gone, /Diese Anmeldung ist abgelaufen oder wurde bereits verwendet\. Beginne erneut unter Apps → Verbundene Apps/);
    assert.match(gone, />Zurück zu Verbundene Apps<\/a>/);
  } finally {
    kvSet(db, 'ui.language', 'en');
  }
});

test('a key with a slip in it is said to be refused, also where the service answers 400 to it', async () => {
  const at = (where: string): CatalogApp => ({ ...fake('gmail'), server: { transport: 'http', url: `${as.base}/${where}` }, auth: { type: 'api_key' } });
  const tested = (where: string) => (saveConnection(db, at(where), { cred: { key: 'k' } }), testConnection(db, connection(db, 'gmail')!));
  for (const where of ['mistyped', 'refused']) await assert.rejects(tested(where), { message: 'The key was refused' }, where);
  await assert.rejects(tested('other'), /did not answer as an MCP server \(400\)/, 'a 400 about something else is not the key’s fault');
});

test('a connected account keeps no copy of the logo, and shows the catalog’s', () => {
  saveConnection(db, slack, {});
  const row = db.prepare('select app from conn_apps where id = ?').get('slack') as { app: string };
  assert.ok(slack.logo);
  assert.ok(!row.app.includes('"logo"'));
  assert.deepEqual(connectionView(db, connection(db, 'slack')!).app.logo, slack.logo);
});

test('new words for connecting do not ask people to connect again; a new address or header does', () => {
  const gh = catalogApp('github')!;
  saveConnection(db, { ...gh, auth: { type: 'api_key', url: 'https://old.example/keys', help: 'Older words.' } }, { cred: { key: 'k' } });
  assert.equal(connection(db, 'github')!.catalogChanged, undefined);
  saveConnection(db, { ...gh, auth: { type: 'api_key', header: 'X-Old' } }, { cred: { key: 'k' } });
  assert.equal(connection(db, 'github')!.catalogChanged, true);
  assert.deepEqual(connection(db, 'github')!.entry.logo, gh.logo);
  // Signed in before its entry said what to ask for: the sign-in goes on.
  saveConnection(db, { ...slack, auth: { type: 'oauth' } }, {});
  assert.equal(connection(db, 'slack')!.catalogChanged, undefined);
});

await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
as.base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
connections.routes!(deps);
await app.ready();
for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n${(e as Error).stack}`);
    process.exitCode = 1;
  }
}
console.log(`${passed}/${tests.length} passed`);
server.close();
await app.close();
process.exit(process.exitCode ?? 0);
