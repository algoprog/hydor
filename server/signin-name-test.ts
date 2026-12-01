// How an account is named in a sign-in prompt before the server says how (initSignIn): the program's own account has no
// email to name it by yet, and an added one no name. (signin-test.ts sets its own names at its start, so this is apart.)
//   OUTDIR=dist/dev node scripts/build-server.mjs server/signin-name-test.ts
//   node dist/dev/signin-name-test.js
import assert from 'node:assert/strict';
import { accountLabel, needSignIn, resetSignIn, signInNeeds } from './signin.ts';

resetSignIn();
assert.equal(accountLabel('claude', undefined), "Claude Code's own account");
assert.equal(accountLabel('codex', undefined), "Codex's own account");
assert.equal(accountLabel('grok', undefined), "Grok Build's own account");
assert.equal(accountLabel('claude', 'abc'), 'an added account');
needSignIn({ agent: 'claude', task: 'titles' });
needSignIn({ agent: 'codex', account: 'x', task: 'titles' });
assert.deepEqual(Object.fromEntries(signInNeeds().map((n) => [n.agent, n.name])), { claude: "Claude Code's own account", codex: 'an added account' });
resetSignIn();
console.log('The fallback names of accounts in sign-in prompts passed');
