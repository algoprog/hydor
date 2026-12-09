// Script test for the hint under a sign-in error of Settings → Agents → Accounts: which errors may come from a missing proxy.
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/settings/network-error-test.ts && node dist/dev/network-error-test.js
import assert from 'node:assert/strict';
import { networkHint } from './network-error.ts';

for (const e of [
  'workspace routing discovery timed out',
  'Request timed out after 60s',
  'timeout waiting for the app server',
  'connect ETIMEDOUT 104.18.0.1:443',
  'connect ECONNREFUSED 127.0.0.1:9',
  'read ECONNRESET',
  'getaddrinfo ENOTFOUND api.openai.com',
  'getaddrinfo EAI_AGAIN chatgpt.com',
  'Network is unreachable',
  'error sending request for url (https://chatgpt.com/backend-api/wham/usage)',
  'Connection refused',
  'connection failed',
  'Connect error: tcp connect error',
  'dns error: failed to lookup address information',
  'Could not resolve host: api.anthropic.com',
  'unable to get local issuer certificate',
  'Claude Code did not answer in time (timed out)',
  'Could not ask Grok Build about its sign-in: Network error',
])
  assert.equal(networkHint(e), 'network', e);

assert.equal(networkHint('Could not read Claude Code sign-in status'), 'maybe', 'Claude Code’s generic one: a question, not a claim');
assert.equal(networkHint('Not signed in'), null);
assert.equal(networkHint('Grok Build is not installed yet: it installs itself the first time you sign in or start a session.'), null);
assert.equal(networkHint('codex app-server exited'), null);
assert.equal(networkHint(''), null);
assert.equal(networkHint(undefined), null);
assert.equal(networkHint(null), null);
console.log('network-error-test: all passed');
