// Script tests for Grok Build's sign-in parsers: the link and code `grok login --device-auth` prints, and what `grok models`
// says of the sign-in. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/agents/grok-test.ts && DATA_DIR=/tmp/hydor-test-grok node dist/dev/grok-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { GrokControl, grokBilling, grokEmail, grokLoginPrompt, grokSignedIn, grokUsage } from './grok.ts';

const LOGIN = `To sign in, open this URL in your browser:

  https://accounts.x.ai/oauth2/device?user_code=S6NR-VBPF

  (Could not open browser automatically — open the URL above manually.)

Confirm this code in your browser:

  S6NR-VBPF

\x1b[90mOnly continue with a code you requested. Don't share it with anyone.\x1b[0m

Waiting for authorization...
`;

// The link and the code, from the whole output, with colours.
assert.deepEqual(grokLoginPrompt(LOGIN), { url: 'https://accounts.x.ai/oauth2/device?user_code=S6NR-VBPF', code: 'S6NR-VBPF' });
// Output that arrives in pieces: the link first, the code later.
const head = LOGIN.slice(0, LOGIN.indexOf('Confirm'));
assert.deepEqual(grokLoginPrompt(head), { url: 'https://accounts.x.ai/oauth2/device?user_code=S6NR-VBPF', code: 'S6NR-VBPF' }, 'the code the link carries');
assert.deepEqual(
  grokLoginPrompt('To sign in, open this URL in your browser:\n\n  https://accounts.x.ai/oauth2/device\n'),
  { url: 'https://accounts.x.ai/oauth2/device', code: undefined },
  'a link with no code yet',
);
assert.deepEqual(grokLoginPrompt('Confirm this code in your browser:\n\n  ABCD-1234\n'), { url: undefined, code: 'ABCD-1234' });
assert.deepEqual(
  grokLoginPrompt('\x1b[1mhttps://accounts.x.ai/oauth2/device?user_code=AAAA-BBBB\x1b[0m.\n'),
  { url: 'https://accounts.x.ai/oauth2/device?user_code=AAAA-BBBB', code: 'AAAA-BBBB' },
  'colours and a closing full stop are not part of it',
);
assert.deepEqual(grokLoginPrompt(''), { url: undefined, code: undefined });
assert.deepEqual(grokLoginPrompt('Waiting for authorization...'), { url: undefined, code: undefined });

// `grok models`: signed out, signed in (its first line), and anything else.
assert.deepEqual(grokSignedIn('You are not authenticated.\n\nDefault model: grok-4.6\n'), { loggedIn: false });
assert.deepEqual(grokSignedIn('\n\nYou are not authenticated.\n'), { loggedIn: false }, 'blank lines first');
assert.deepEqual(grokSignedIn('\x1b[33mYou are not authenticated.\x1b[0m\n'), { loggedIn: false });
assert.deepEqual(grokSignedIn('You are logged in with SuperGrok (alex@example.com).\n\nDefault model: grok-4.6\n'), {
  loggedIn: true,
  detail: 'SuperGrok (alex@example.com)',
  email: 'alex@example.com',
});
assert.deepEqual(grokSignedIn('You are logged in with an API key.\n'), { loggedIn: true, detail: 'an API key', email: undefined });
assert.deepEqual(grokSignedIn('You are logged in with\n'), null, 'no detail: not the format seen, so not a sign-in either');
assert.equal(grokSignedIn('Default model: grok-4.6\n'), null, 'neither said');
assert.equal(grokSignedIn(''), null);
assert.equal(grokSignedIn('\n  \n'), null);

// Plan usage: the answer of Grok Build's `_x.ai/billing`, as its public source serializes it (billing.rs: BillingConfigResponse).
// Proto3 JSON: a zero amount is `{}`, a zero percentage is left out; amounts are US cents.
const T = (iso: string) => Date.parse(iso);
const WEEK = { type: 'USAGE_PERIOD_TYPE_WEEKLY', start: '2026-11-27T00:00:00Z', end: '2026-12-04T00:00:00Z' };
const WEEK_END = T('2026-12-04T00:00:00Z');

// An answer nobody recognises logs its keys and kinds once (never its values); a recognised one logs nothing.
const warns: string[] = [];
const warn = console.warn;
console.warn = (...args: unknown[]) => void warns.push(args.map(String).join(' '));
const odd = grokUsage({ secret_token_value: 'hunter2', nested: { count: 3 } });
console.warn = warn;
assert.deepEqual(odd.windows, []);
assert.equal(warns.length, 1);
assert.match(warns[0], /^\[grok\] billing shape /);
assert.match(warns[0], /secret_token_value/);
assert.ok(!/hunter2/.test(warns[0]) && !/"count":3/.test(warns[0]), 'the values are not logged');
warns.length = 0;
console.warn = (...args: unknown[]) => void warns.push(args.map(String).join(' '));
grokUsage({ config: { creditUsagePercent: 1, currentPeriod: WEEK } });
grokUsage({});
console.warn = warn;
assert.deepEqual(warns, [], 'logged once only, and a recognised answer logs nothing');

// 1. The answer of the source, in full: 42.5% of the week, prepaid credits, pay as you go with $1.20 of its $5.00 cap used.
const a = grokUsage({
  config: {
    creditUsagePercent: 42.5,
    currentPeriod: WEEK,
    monthlyLimit: { val: 2000 },
    used: { val: 850 },
    onDemandCap: { val: 500 },
    onDemandUsed: { val: 120 },
    prepaidBalance: { val: 100 },
    isUnifiedBillingUser: true,
    billingPeriodStart: '2026-11-27T00:00:00Z',
    billingPeriodEnd: '2026-12-04T00:00:00Z',
    history: [{ billingCycle: { year: 2026, month: 10 }, includedUsed: { val: 1800 }, onDemandUsed: {}, totalUsed: { val: 1800 } }],
  },
  on_demand_enabled: true,
  subscription_tier: 'SuperGrok Heavy',
});
assert.equal(a.agent, 'grok');
assert.equal(a.ok, true);
assert.deepEqual(a.windows, [{ id: 'weekly', label: 'Weekly', usedPercent: 42.5, resetsAt: WEEK_END, windowMinutes: 10080 }]);
assert.deepEqual(a.account, { plan: 'SuperGrok Heavy' });
assert.deepEqual(a.credits, { balance: '1', hasCredits: true });
assert.deepEqual(a.extra, { enabled: true, monthlyLimit: 5, used: 1.2, utilization: 24, currency: 'USD' });
assert.equal(a.limited, undefined);
assert.equal(a.note, undefined, 'a team note is not read: the answer says nothing of it');

// 2. A fresh week: no creditUsagePercent (zero is left out), no prepaid balance (zero is `{}`, but then there is one).
const fresh = grokUsage({ config: { currentPeriod: WEEK, prepaidBalance: {}, onDemandCap: {}, onDemandUsed: {} }, on_demand_enabled: true, subscription_tier: 'SuperGrok' });
assert.deepEqual(fresh.windows, [{ id: 'weekly', label: 'Weekly', usedPercent: 0, resetsAt: WEEK_END, windowMinutes: 10080 }]);
assert.deepEqual(fresh.credits, { balance: '0', hasCredits: false }, 'a `{}` balance is $0');
assert.equal(fresh.extra, undefined, 'a cap of $0 is no pay as you go');
assert.equal(fresh.limited, undefined);
assert.deepEqual(fresh.account, { plan: 'SuperGrok' });
const noPercent = grokUsage({ config: { currentPeriod: WEEK } });
assert.equal(noPercent.windows[0].usedPercent, 0);
assert.equal(noPercent.credits, undefined, 'no prepaidBalance key: no credits');
assert.equal(noPercent.account, undefined, 'no tier: no plan');

// 3. The older shape: no creditUsagePercent and no currentPeriod; the percentage is used over the monthly limit, and the
// period is the billing period start and end: a month, so Monthly with its length in minutes.
const old = grokUsage({ config: { monthlyLimit: { val: 2000 }, used: { val: 1234 }, billingPeriodStart: '2026-11-01T00:00:00Z', billingPeriodEnd: '2026-12-01T00:00:00Z' } });
assert.deepEqual(old.windows, [{ id: 'monthly', label: 'Monthly', usedPercent: 61.7, resetsAt: T('2026-12-01T00:00:00Z'), windowMinutes: 43200 }]);
assert.equal(grokUsage({ config: { monthlyLimit: { val: 2000 } } }).windows[0].usedPercent, 0, 'no used: nothing used yet');
assert.equal(grokUsage({ config: { billingPeriodStart: '2026-11-01T00:00:00Z' } }).windows.length, 0, 'no percentage, no limit, no currentPeriod: no window');

// 4. A full week: with prepaid credits left, or pay as you go left under its cap, it is not a limit.
const full = { config: { creditUsagePercent: 100, currentPeriod: WEEK, onDemandCap: { val: 500 }, onDemandUsed: { val: 120 } }, on_demand_enabled: true };
assert.equal(grokUsage({ ...full, config: { ...full.config, prepaidBalance: { val: 100 } } }).limited, undefined, 'prepaid credits left');
assert.equal(grokUsage(full).limited, undefined, 'pay as you go left under its cap');
const paid = grokUsage({ config: { creditUsagePercent: 100, currentPeriod: WEEK, prepaidBalance: { val: 1250 } } });
assert.deepEqual(paid.credits, { balance: '12.5', hasCredits: true });
assert.equal(paid.limited, undefined);

// 5. A full week with nothing left: the weekly limit, lifted at the week's end.
assert.deepEqual(grokUsage({ config: { creditUsagePercent: 100, currentPeriod: WEEK } }).limited, { label: 'Weekly limit', resetsAt: WEEK_END });
assert.deepEqual(grokUsage({ config: { creditUsagePercent: 100, currentPeriod: WEEK, prepaidBalance: {} } }).limited, { label: 'Weekly limit', resetsAt: WEEK_END }, 'a `{}` balance is nothing left');
assert.deepEqual(grokUsage({ config: { creditUsagePercent: 101.2, currentPeriod: WEEK } }).windows[0].usedPercent, 101.2, 'over 100 is kept');
assert.equal(grokUsage({ config: { creditUsagePercent: 100, currentPeriod: { type: 'USAGE_PERIOD_TYPE_MONTHLY', start: '2026-11-01T00:00:00Z', end: '2026-12-01T00:00:00Z' } } }).limited?.label, 'Monthly limit');
assert.equal(grokUsage({ config: { creditUsagePercent: 100, currentPeriod: { type: 'USAGE_PERIOD_TYPE_DAILY', start: '2026-11-30T00:00:00Z', end: '2026-12-01T00:00:00Z' } } }).windows[0].windowMinutes, 1440);
assert.equal(grokUsage({ config: { creditUsagePercent: 100 } }).windows[0].label, 'Usage');
assert.equal(grokUsage({ config: { creditUsagePercent: 100 } }).limited?.label, 'Plan limit', 'the limit of "Usage" is the plan limit');
// The kind by length when the type says nothing: eight days is a week, a day is a day.
assert.equal(grokUsage({ config: { creditUsagePercent: 5, currentPeriod: { start: '2026-11-27T00:00:00Z', end: '2026-12-05T00:00:00Z' } } }).windows[0].label, 'Weekly');

// 6. Pay as you go used up: the spending cap is the limit, whatever the window said.
const cap = { config: { creditUsagePercent: 100, currentPeriod: WEEK, onDemandCap: { val: 500 }, onDemandUsed: { val: 500 } }, on_demand_enabled: true };
assert.deepEqual(grokUsage(cap).limited, { label: 'Spending cap', resetsAt: WEEK_END });
assert.deepEqual(grokUsage({ ...cap, config: { ...cap.config, prepaidBalance: {} } }).limited, { label: 'Spending cap', resetsAt: WEEK_END });
assert.deepEqual(grokUsage({ ...cap, config: { ...cap.config, prepaidBalance: { val: 1 } } }).limited, undefined, 'a cent of prepaid credit is something to go on with');
assert.deepEqual(grokUsage({ ...cap, on_demand_enabled: false }).extra, undefined, 'turned off: no pay as you go');
assert.deepEqual(grokUsage({ ...cap, on_demand_enabled: false }).limited, { label: 'Weekly limit', resetsAt: WEEK_END }, 'turned off: the plan\'s own limit');
assert.equal(grokUsage({ config: cap.config, onDemandEnabled: false }).extra, undefined, 'camel case of the switch too');
assert.deepEqual(grokUsage(cap).extra, { enabled: true, monthlyLimit: 5, used: 5, utilization: 100, currency: 'USD' });

// 7. History is never read: the past periods do not add windows, nor change the current one.
const hist = grokUsage({
  config: {
    creditUsagePercent: 12,
    currentPeriod: WEEK,
    history: [
      { period: { type: 'USAGE_PERIOD_TYPE_MONTHLY', start: '2026-10-01T00:00:00Z', end: '2026-11-01T00:00:00Z' }, creditUsagePercent: 100, totalUsed: { val: 9999 } },
      { billingCycle: { year: 2026, month: 9 }, includedUsed: { val: 1800 }, totalUsed: { val: 1800 } },
    ],
  },
});
assert.deepEqual(hist.windows, [{ id: 'weekly', label: 'Weekly', usedPercent: 12, resetsAt: WEEK_END, windowMinutes: 10080 }]);
assert.equal(hist.limited, undefined);

// 8. The top-level names in camel case, a plan name as it comes, and a null or missing config.
const camel = grokUsage({ config: { creditUsagePercent: 30, currentPeriod: WEEK }, onDemandEnabled: true, subscriptionTier: 'Premium+' });
assert.deepEqual(camel.account, { plan: 'Premium+' });
assert.deepEqual(grokUsage({ config: { creditUsagePercent: 30, currentPeriod: WEEK, onDemandCap: { val: 500 }, onDemandUsed: { val: 0 } }, onDemandEnabled: false }).extra, undefined);
assert.deepEqual(grokUsage({ config: null, on_demand_enabled: true, subscription_tier: 'Ultra' }), { agent: 'grok', ok: true, fetchedAt: grokUsage({ config: null, subscription_tier: 'Ultra' }).fetchedAt, windows: [], account: { plan: 'Ultra' } }, 'no config: no window, the plan still shows');
assert.deepEqual(grokUsage({ subscription_tier: 'SUPER_GROK_HEAVY' }).account, { plan: 'SuperGrok Heavy' }, 'a tier code is tidied');
const none = grokUsage({});
assert.deepEqual([none.ok, none.windows, none.credits, none.extra, none.limited, none.account], [true, [], undefined, undefined, undefined, undefined]);

// What the agent answers signed out, and the other errors. A string in `data` is the reason; "Internal error" alone is not.
assert.deepEqual(grokBilling({ error: { code: -32000, message: 'Authentication required', data: 'Authentication required to fetch billing data' } }), { error: "Sign in to see Grok's plan usage.", keep: false, signedOut: true });
assert.deepEqual(grokBilling({ error: { code: -32000, message: 'Internal error', data: 'Authentication required to fetch billing data' } }), { error: "Sign in to see Grok's plan usage.", keep: false, signedOut: true });
assert.deepEqual(grokBilling({ error: { code: -32603, message: 'Internal error', data: 'Billing service error: HTTP 401' } }), { error: "Sign in to see Grok's plan usage.", keep: false, signedOut: true }, 'HTTP 401 is signed out');
assert.deepEqual(grokBilling({ error: { code: -32601, message: 'Method not found' } }), { error: 'This version of Grok Build does not report plan usage. Update it in Settings → Agents.', keep: false });
assert.deepEqual(grokBilling({ error: { code: -32603, message: 'Internal error' } }), { error: 'Grok Build could not read the plan usage: Internal error', keep: true });
assert.deepEqual(grokBilling({ error: { code: -32603, message: 'Internal error', data: 'Billing service error: HTTP 403' } }), { error: 'Grok Build could not read the plan usage: Billing service error: HTTP 403', keep: true });
assert.deepEqual(grokBilling({ error: { code: -32603, message: 'Internal error', data: 'Failed to parse billing data: expected value' } }), { error: 'Grok Build could not read the plan usage: Failed to parse billing data: expected value', keep: true });
const answered = grokBilling({ result: { config: { creditUsagePercent: 7, currentPeriod: WEEK } } });
assert.ok('usage' in answered);
assert.equal('usage' in answered && answered.usage.windows[0].usedPercent, 7);

// The account, its models and its usage as the real program answers (Grok Build 1.0.97, seen on 1 December 2026 with a
// made-up sign-in and a fake server): `grok models` says only that someone is signed in, the agent's `_x.ai/auth/info` who;
// the agent wraps the models' answer once more; the billing comes as it is. A stand-in `grok` answers so here.
assert.equal(grokEmail({ methodId: 'cached_token', email: 'alex@example.com', teamId: null }), 'alex@example.com');
assert.equal(grokEmail({ result: { email: 'alex@example.com' } }), 'alex@example.com');
assert.equal(grokEmail({ email: null }), undefined);
assert.equal(grokEmail({ email: 'nobody' }), undefined);
assert.equal(grokEmail(undefined), undefined);
assert.deepEqual(grokSignedIn('You are logged in with grok.com.\n\nDefault model: grok-4.7\n'), { loggedIn: true, detail: 'grok.com', email: undefined });

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-grok-test-'));
fs.writeFileSync(
  path.join(dir, 'grok'),
  `#!${process.execPath}
const fs = require('fs');
const log = (x) => fs.appendFileSync(${JSON.stringify(path.join(dir, 'calls'))}, x + '\\n');
const says = fs.readFileSync(${JSON.stringify(path.join(dir, 'says'))}, 'utf8');
if (process.argv[2] === 'models') { log('models'); process.stdout.write(says + '\\n\\nDefault model: grok-4.7\\n'); process.exit(0); }
if (process.argv[2] === 'logout') { log('logout'); process.exit(0); }
if (process.argv[2] === 'login') {
  log(process.argv.slice(2).join(' '));
  process.stdout.write('To sign in, open this URL in your browser:\\n\\n  https://accounts.x.ai/oauth2/device?user_code=S6NR-VBPF\\n\\nConfirm this code in your browser:\\n\\n  S6NR-VBPF\\n');
  setTimeout(() => process.exit(0), 900);
  return;
}
log('agent');
let buf = '';
const model = { modelId: 'grok-4.7', name: 'Grok 4.7', _meta: { totalContextTokens: 500000, reasoningEfforts: [{ value: 'low' }, { value: 'high', default: true }] } };
const answers = {
  initialize: { protocolVersion: 1, _meta: { modelState: { availableModels: [] } } },
  '_x.ai/auth/info': { methodId: 'cached_token', email: 'alex@example.com' },
  '_x.ai/models/list': { result: { currentModelId: 'grok-4.7', availableModels: [model] } },
  '_x.ai/billing': { config: { creditUsagePercent: 42.5, currentPeriod: { type: 'USAGE_PERIOD_TYPE_WEEKLY', start: '2026-11-27T00:00:00Z', end: '2026-12-04T00:00:00Z' } }, subscription_tier: 'SuperGrok Heavy' },
};
process.stdin.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, result: answers[m.method] }) + '\\n'); } });
`,
  { mode: 0o755 },
);
const says = (t: string) => fs.writeFileSync(path.join(dir, 'says'), t);
const calls = () => fs.readFileSync(path.join(dir, 'calls'), 'utf8').trim().split('\n');
const grok = new GrokControl({ PATH: `${dir}:${process.env.PATH}` });
says('You are logged in with grok.com.');
assert.deepEqual(await grok.account(), { agent: 'grok', loggedIn: true, email: 'alex@example.com', method: 'Grok', detail: 'grok.com' });
assert.equal(grok.email, 'alex@example.com');
// Who it is is asked once, not at each look at the sign-in.
await grok.account();
assert.deepEqual(calls(), ['models', 'agent', 'models']);
assert.deepEqual((await grok.models()).map((m) => [m.value, m.label, m.efforts, m.defaultEffort]), [['grok-4.7', 'Grok 4.7', ['low', 'high'], 'high']]);
const usage = await grok.usage();
assert.deepEqual([usage.ok, usage.account, usage.windows[0]?.usedPercent, usage.windows[0]?.label, usage.limited], [true, { plan: 'SuperGrok Heavy', email: 'alex@example.com' }, 42.5, 'Weekly', undefined]);
// Its plan, once its usage said it.
assert.equal((await grok.account()).plan, 'SuperGrok Heavy');
// An API key is no plan; signed out is forgotten.
says('You are logged in with an API key.');
assert.deepEqual(await grok.account(), { agent: 'grok', loggedIn: true, method: 'API key', detail: 'an API key' });
says('You are not authenticated.');
assert.deepEqual(await grok.account(), { agent: 'grok', loggedIn: false, detail: undefined });
assert.equal(grok.email, undefined);
// Signing in: the link and the code as they come, and done when the program is.
const login = await grok.startLogin();
assert.deepEqual([login.state, login.url, login.code], ['waiting', 'https://accounts.x.ai/oauth2/device?user_code=S6NR-VBPF', 'S6NR-VBPF']);
for (let i = 0; i < 50 && grok.flows.get(login.id)?.state !== 'done'; i++) await new Promise((r) => setTimeout(r, 100));
assert.equal(grok.flows.get(login.id)?.state, 'done');
fs.rmSync(dir, { recursive: true, force: true });

console.log('grok-test: all passed');
