// Script tests for a program's accounts (accounts.ts): which are listed and in what order, and the line under each.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/accounts/accounts-test.ts && node dist/dev/accounts-test.js
import assert from 'node:assert/strict';
import type { AgentAccount, AgentUsage, UsageWindow } from '@shared/types';
import { OWN_ACCOUNT } from '@shared/account-agents';
import { accountHint, accountsOf, limitScope, rememberedAccount, type Account } from './accounts';

const HOUR = 3600_000;
const NOW = Date.now();

/** A reading of an account: its limit (when one holds) and its windows. */
const usage = (o: Partial<AgentUsage> = {}): AgentUsage => ({ agent: 'claude', ok: true, fetchedAt: NOW, windows: [], limited: null, ...o });
const win = (usedPercent: number | null, resetsAt: number | null = null): UsageWindow => ({ id: `w${usedPercent}`, label: 'Weekly', usedPercent, resetsAt });
const signedOut = usage({ ok: false, signedOut: true });
const added = (id: string, name: string, agent: AgentAccount['agent'] = 'claude'): AgentAccount => ({ id, agent, name });

const tests: [string, () => void][] = [
  [
    'the own account comes first, named by its email, then the added ones in order',
    () => {
      const list = accountsOf('claude', usage({ account: { email: 'me@example.com' } }), [added('a1', 'Work'), added('x', 'Codex one', 'codex'), added('a2', 'Personal')], { a1: usage() });
      assert.deepEqual(list.map((a) => [a.id, a.name]), [[OWN_ACCOUNT, 'me@example.com'], ['a1', 'Work'], ['a2', 'Personal']]);
      assert.ok(list[1].u && list[2].u === null, 'an added account with no reading yet has none');
    },
  ],
  [
    'the own account is named by the program while its email is not known',
    () => {
      assert.equal(accountsOf('codex', null, [], {})[0].name, "Codex's own account");
      assert.equal(accountsOf('claude', usage({ account: {} }), [], {})[0].name, "Claude Code's own account");
    },
  ],
  [
    'a signed-out own account is left out when the program has another account, unless it is kept',
    () => {
      const more = [added('a1', 'Work')];
      assert.deepEqual(accountsOf('claude', signedOut, more, {}).map((a) => a.id), ['a1']);
      assert.deepEqual(accountsOf('claude', signedOut, more, {}, { keepOwn: true }).map((a) => a.id), [OWN_ACCOUNT, 'a1']);
      assert.deepEqual(accountsOf('claude', signedOut, [added('c', 'Other', 'codex')], {}).map((a) => a.id), [OWN_ACCOUNT], 'with no other account of its own program it stays');
      assert.deepEqual(accountsOf('claude', usage(), more, {}).map((a) => a.id), [OWN_ACCOUNT, 'a1'], 'signed in stays');
    },
  ],
  [
    'Antigravity CLI has only its own account',
    () => {
      assert.deepEqual(accountsOf('antigravity', usage({ agent: 'antigravity' }), [added('a1', 'Odd', 'antigravity')], {}).map((a) => a.id), [OWN_ACCOUNT]);
    },
  ],
  [
    'the hint says not signed in',
    () => {
      assert.equal(accountHint({ id: 'a', name: 'A', u: signedOut }), 'Not signed in');
    },
  ],
  [
    'the hint says at its limit, with when it comes back when that is known',
    () => {
      assert.equal(accountHint({ id: 'a', name: 'A', u: usage({ limited: { label: 'Session', resetsAt: null } }) }), 'At its limit');
      assert.equal(accountHint({ id: 'a', name: 'A', u: usage({ windows: [win(100, null)] }) }), 'At its limit');
      assert.match(accountHint({ id: 'a', name: 'A', u: usage({ limited: { label: 'Session', resetsAt: NOW + 3 * HOUR } }) })!, /^At its limit · resets in /);
    },
  ],
  [
    'the hint gives the fullest window, or says there are no plan limits',
    () => {
      assert.equal(accountHint({ id: 'a', name: 'A', u: usage({ windows: [win(20), win(64), win(null)] }) }), '64% used');
      assert.equal(accountHint({ id: 'a', name: 'A', u: usage({ windows: [win(null)] }) }), 'No plan limits');
      assert.equal(accountHint({ id: 'a', name: 'A', u: usage() }), 'No plan limits');
    },
  ],
  [
    'the hint is empty when nothing is known',
    () => {
      assert.equal(accountHint({ id: 'a', name: 'A', u: null }), undefined);
      assert.equal(accountHint({ id: 'a', name: 'A', u: usage({ ok: false, error: 'offline' }) }), undefined);
    },
  ],
  [
    'a limit notice for one account names it, with a spare account that has usage left',
    () => {
      const at = (id: string, u: AgentUsage | null): Account => ({ id, name: id, u });
      const limited = usage({ limited: { label: 'Session', resetsAt: NOW + HOUR } });
      const list = [at(OWN_ACCOUNT, limited), at('a1', usage()), at('a2', signedOut)];
      const r = limitScope(list, OWN_ACCOUNT);
      assert.equal(r.target?.id, OWN_ACCOUNT);
      assert.equal(r.spare?.id, 'a1');
      assert.equal(r.signedIn.length, 2, 'a signed-out account does not count');
      assert.equal(limitScope([at(OWN_ACCOUNT, limited), at('a2', signedOut)], OWN_ACCOUNT).spare, null, 'a signed-out account is no spare');
    },
  ],
  [
    'Automatic has a limit notice only when every signed-in account is at its limit, about the one back first',
    () => {
      const at = (id: string, u: AgentUsage | null): Account => ({ id, name: id, u });
      const lim = (h: number) => usage({ limited: { label: 'Session', resetsAt: NOW + h * HOUR } });
      assert.equal(limitScope([at(OWN_ACCOUNT, lim(5)), at('a1', usage())], '').target, null, 'one has usage left');
      assert.equal(limitScope([at(OWN_ACCOUNT, lim(5)), at('a1', null)], '').target, null, 'a reading not known yet');
      assert.equal(limitScope([at(OWN_ACCOUNT, signedOut)], '').target, null, 'nothing signed in');
      const r = limitScope([at(OWN_ACCOUNT, lim(5)), at('a1', lim(2)), at('a2', signedOut)], '');
      assert.equal(r.target?.id, 'a1');
      assert.equal(r.spare, null);
      assert.equal(r.signedIn.length, 2);
    },
  ],
  [
    'a remembered pick is kept when it is the own account or an added account of that program',
    () => {
      const all = [added('a1', 'Work'), added('c1', 'Codex', 'codex')];
      assert.equal(rememberedAccount(all, 'claude', 'a1'), 'a1');
      assert.equal(rememberedAccount(all, 'claude', 'c1'), undefined, 'another program\'s account');
      assert.equal(rememberedAccount(all, 'claude', OWN_ACCOUNT), OWN_ACCOUNT);
      assert.equal(rememberedAccount(all, 'codex', OWN_ACCOUNT), OWN_ACCOUNT);
      assert.equal(rememberedAccount(all, 'acp', OWN_ACCOUNT), undefined);
      assert.equal(rememberedAccount(all, 'claude', ''), undefined, 'Automatic');
      assert.equal(rememberedAccount(all, 'claude', 'gone'), undefined);
    },
  ],
];

let passed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.error(`FAIL ${name}\n`, e);
    process.exitCode = 1;
  }
}
console.log(`${passed}/${tests.length} passed`);
