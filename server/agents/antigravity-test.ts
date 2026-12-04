// Script tests for Antigravity CLI's sign-in: what `agy acp --login` prints (the link, "Logged in as"), what `agy models` says
// of the sign-in, the plan's name from a session's tier, and the control itself against a made-up `agy` (a small program put
// first on the agents' PATH): the sign-in check and its minute of memory, signing in with a pasted code, usage that starts
// nothing, the plan's usage read when a person looks (windows, credits, kept, failing, signed out, an old version), a limit that is
// remembered until a reading finds room, the models, a wrong code, a cancelled and an unfinished sign-in, signing out, and a
// sign-in without the program, which runs Google's installer first (a made-up one: nothing is downloaded here).
// Build and run with a scratch data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/agents/antigravity-test.ts && CUDA_VISIBLE_DEVICES= DATA_DIR=/tmp/hydor-test-antigravity node dist/dev/antigravity-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AgentUsage, LoginFlow } from '../../shared/types.ts';
import { config, ensureDirs } from '../config.ts';
import { openDb } from '../db.ts';
import { agentBaseEnv } from '../env.ts';
import { needVerify, onVerified, resetSignIn, signInNeeds } from '../signin.ts';
import {
  agyCommand,
  agyGroup,
  agyInstall,
  agyInstalled,
  agyLoggedInAs,
  agyLoginPrompt,
  agyModels,
  agySignedIn,
  agyVerifyUrl,
  agyWindows,
  AntigravityControl,
  antigravityControl,
  antigravityFlows,
  antigravityPlanName,
  dropAntigravityControl,
  installAgy,
} from './antigravity.ts';

if (!config.dataDir.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
process.env.CUDA_VISIBLE_DEVICES = '';
// The agents' environment is read from a login shell and kept in the data folder: a fresh folder reads it once, here.
fs.rmSync(config.dataDir, { recursive: true, force: true });
ensureDirs();

const URL_TEXT =
  'https://accounts.google.com/o/oauth2/auth?access_type=offline&client_id=1234-abcd.apps.googleusercontent.com&redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback&response_type=code&scope=openid&state=Zm9vYmFy';
const PROMPT = `Open this link in a browser to log in with Google:\n\n  ${URL_TEXT}\n\nThen paste the authorization code, or the full URL of the page you land on, and press Enter:\n`;

// ---- the pure parts --------------------------------------------------------------------------------------------------
assert.deepEqual(agyLoginPrompt(PROMPT), { url: URL_TEXT, asks: true });
assert.deepEqual(agyLoginPrompt(PROMPT.replace(/\n/g, '\r\n')), { url: URL_TEXT, asks: true }, 'CRLF');
assert.deepEqual(agyLoginPrompt(`\x1b[1mOpen this link in a browser to log in with Google:\x1b[0m\n\n  \x1b[4m${URL_TEXT}\x1b[0m\n`), { url: URL_TEXT, asks: false }, 'colours, and no question yet');
assert.deepEqual(agyLoginPrompt('Open this link in a browser to log in with Google:\n\n  ' + URL_TEXT.slice(0, 60)), { url: undefined, asks: false }, 'half a link is no link');
assert.deepEqual(agyLoginPrompt(PROMPT.slice(0, PROMPT.indexOf('Then paste'))), { url: URL_TEXT, asks: false }, 'the link first, the question later');
assert.deepEqual(agyLoginPrompt('Open this link in a browser to log in with Google:\n'), { url: undefined, asks: false });
assert.deepEqual(agyLoginPrompt(''), { url: undefined, asks: false });
assert.equal(agyLoginPrompt('see https://example.com/page and then\n').url, undefined, 'only Google’s sign-in page');

assert.equal(agyLoggedInAs('Logged in as test@example.com\n'), 'test@example.com');
assert.equal(agyLoggedInAs('Then paste…\r\nLogged in as test@example.com\r\n'), 'test@example.com', 'CRLF, after the prompt');
assert.equal(agyLoggedInAs('\x1b[32mLogged in as alex+agy@example.co.uk\x1b[0m'), 'alex+agy@example.co.uk', 'colours, no line break');
assert.equal(agyLoggedInAs('Logged in as Alex Example <alex@example.com>.\n'), 'alex@example.com');
assert.equal(agyLoggedInAs('login cancelled: no authorization code was entered\n'), undefined);
assert.equal(agyLoggedInAs('Logged in as\n'), undefined);
assert.equal(agyLoggedInAs(''), undefined);

assert.equal(agySignedIn('Error: Please sign in to view available models. Launch the CLI without arguments to sign in.\n', 1), false);
assert.equal(agySignedIn('Authentication required\n', 1), false);
assert.equal(agySignedIn('You are not logged into Antigravity\n', 1), false);
assert.equal(agySignedIn('stored credentials are expired or revoked\n', 1), false);
assert.equal(agySignedIn('Authentication expired. Please log back in.\n', 1), false);
assert.equal(agySignedIn('\x1b[31mError: Please sign in\x1b[0m\r\n', 1), false, 'colours and CRLF');
assert.equal(agySignedIn('HTTP 401 from the server', 1), false);
assert.equal(agySignedIn('gemini-3-pro\ngemini-3-flash\n', 0), true);
assert.equal(agySignedIn('', 0), true, 'it exited cleanly, with nothing to say');
assert.equal(agySignedIn('segmentation fault', 139), null, 'cannot tell');
assert.equal(agySignedIn('', -1), null);

assert.equal(antigravityPlanName('g1-ultra-tier'), 'Google AI Ultra');
assert.equal(antigravityPlanName('GOOGLE_AI_PLUS'), 'Google AI Plus');
assert.equal(antigravityPlanName({ id: 'g1-pro-tier', name: 'Antigravity' }), 'Google AI Pro', 'any of its names');
assert.equal(antigravityPlanName({ displayName: 'Google AI Pro' }), 'Google AI Pro');
assert.equal(antigravityPlanName({ title: 'Free' }), 'Free');
assert.equal(antigravityPlanName('free-tier'), 'Free');
assert.equal(antigravityPlanName('standard-tier'), 'Standard Tier');
assert.equal(antigravityPlanName('LEGACY_BUSINESS'), 'Legacy Business');
assert.equal(antigravityPlanName('Workspace Business'), 'Workspace Business', 'a name people wrote stays');
assert.equal(antigravityPlanName('  '), undefined);
assert.equal(antigravityPlanName({}), undefined);
assert.equal(antigravityPlanName({ name: 7 }), undefined);
assert.equal(antigravityPlanName(null), undefined);
assert.equal(antigravityPlanName(undefined), undefined);
assert.equal(antigravityPlanName(['pro']), undefined);

// ---- the plan's usage, from `agy -p "/usage" --output-format json` ---------------------------------------------------------------

// Google's answer as 1.5.21 gives it (the buckets in the order it sends them: weekly first).
const USAGE_DATA = {
  description: 'Your plan’s usage',
  groups: [
    {
      name: 'Gemini Models',
      description: 'Gemini 4 and Gemini 3.x models',
      buckets: [
        { id: 'gemini-weekly', name: 'Weekly Limit Remaining', window: 'weekly', remaining_fraction: 0.978, reset_time: '2026-12-08T10:01:14Z' },
        { id: 'gemini-5h', name: 'Five Hour Limit Remaining', window: '5h', remaining_fraction: 0.972, reset_time: '2026-12-01T15:01:14Z' },
      ],
    },
    {
      name: 'Claude and GPT models',
      description: 'Third-party models',
      buckets: [
        { id: '3p-weekly', name: 'Weekly Limit Remaining', window: 'weekly', remaining_fraction: 1, reset_time: '1970-01-01T00:00:00Z' },
        { id: '3p-5h', name: 'Five Hour Limit Remaining', window: '5h', remaining_fraction: 1, reset_time: '1970-01-01T00:00:00Z' },
      ],
    },
  ],
};
const NOW = Date.parse('2026-12-01T12:00:00Z');
assert.deepEqual(agyWindows(USAGE_DATA, NOW), [
  { id: 'gemini-5h', label: '5 hours · Gemini models', usedPercent: 2.8, resetsAt: Date.parse('2026-12-01T15:01:14Z'), windowMinutes: 300, model: 'gemini' },
  { id: 'gemini-weekly', label: 'Weekly · Gemini models', usedPercent: 2.2, resetsAt: Date.parse('2026-12-08T10:01:14Z'), windowMinutes: 10080, model: 'gemini' },
  { id: '3p-5h', label: '5 hours · Claude and GPT models', usedPercent: 0, resetsAt: null, windowMinutes: 300, model: '3p' },
  { id: '3p-weekly', label: 'Weekly · Claude and GPT models', usedPercent: 0, resetsAt: null, windowMinutes: 10080, model: '3p' },
], '5 hours before weekly in each group; a reset only where something is used and it is ahead');
// A reset that has passed (by `now`) is no time.
assert.equal(agyWindows(USAGE_DATA, Date.parse('2026-12-02T00:00:00Z')).find((w) => w.id === 'gemini-5h')!.resetsAt, null);
assert.equal(agyWindows(USAGE_DATA, Date.parse('2026-12-02T00:00:00Z')).find((w) => w.id === 'gemini-weekly')!.resetsAt, Date.parse('2026-12-08T10:01:14Z'));
// A group and a bucket it does not know: its own words make the label; no model is claimed for it.
{
  const w = agyWindows(
    {
      groups: [
        {
          name: 'Other things',
          buckets: [
            { id: 'x-1d', name: 'Daily Limit Remaining', window: '1d', remaining_fraction: 0.25, reset_time: '2026-12-02T00:00:00Z' },
            { id: 'x-fortnight', name: 'Fortnight Remaining', window: 'fortnight', remaining_fraction: 0.5, reset_time: '2026-12-10T00:00:00Z' },
            { window: '2h', remaining_fraction: 0.5, reset_time: '1970-01-01T00:00:00Z' },
            { id: 'x-over', window: 'weekly', remaining_fraction: 1.7 },
            { id: 'x-under', window: 'monthly', remaining_fraction: -0.4, reset_time: '2026-12-31T00:00:00Z' },
            { id: 'x-str', window: 'weekly', remaining_fraction: '0.5' },
            { id: 'x-nan', window: 'weekly', remaining_fraction: NaN },
            { id: 'x-none', window: 'weekly' },
            null,
            7,
          ],
        },
        { buckets: [{ id: 'y-1', window: '3h', remaining_fraction: 0.8, reset_time: 'soon' }] },
      ],
    },
    NOW,
  );
  assert.deepEqual(w.map((x) => x.id), ['Other things-2h', 'x-1d', 'x-over', 'x-under', 'x-fortnight', 'y-1'], 'bad buckets are left out; the shortest window first, one it cannot measure last');
  const by = (id: string) => w.find((x) => x.id === id)!;
  assert.deepEqual(by('x-1d'), { id: 'x-1d', label: 'Daily · Other things', usedPercent: 75, resetsAt: Date.parse('2026-12-02T00:00:00Z'), windowMinutes: 1440 });
  assert.equal('model' in by('x-1d'), false);
  assert.deepEqual(by('Other things-2h'), { id: 'Other things-2h', label: '2h · Other things', usedPercent: 50, resetsAt: null, windowMinutes: 120 }, 'no name, no id: the window names it; 1970 is no time');
  assert.equal(by('y-1').label, '3h · all models', 'no name, no group name');
  assert.equal(by('y-1').windowMinutes, 180);
  assert.equal(by('y-1').resetsAt, null, 'a time that is no time');
  assert.equal(by('x-over').usedPercent, 0, 'more than all is clamped');
  assert.equal(by('x-over').resetsAt, null);
  assert.equal(by('x-under').usedPercent, 100, 'less than none is clamped');
  assert.equal(by('x-under').resetsAt, Date.parse('2026-12-31T00:00:00Z'));
  assert.equal(by('x-fortnight').windowMinutes, null, 'a window it cannot measure');
  assert.equal(by('x-fortnight').label, 'Fortnight · Other things');
  // Within a group, the shortest first, the ones with no length last.
  const order = agyWindows({ groups: [{ name: 'G', buckets: [{ id: 'a', window: 'fortnight', remaining_fraction: 1 }, { id: 'b', window: 'weekly', remaining_fraction: 1 }, { id: 'c', window: '5h', remaining_fraction: 1 }, { id: 'd', window: 'monthly', remaining_fraction: 1 }] }] }, NOW);
  assert.deepEqual(order.map((x) => x.id), ['c', 'b', 'd', 'a']);
}
// Rubbish gives nothing, and no crash.
for (const bad of [null, undefined, 0, 'groups', [], {}, { groups: 'x' }, { groups: {} }, { groups: [null, 5, 'a', [], {}, { buckets: 'no' }, { buckets: [null, 3, 'x', {}, { remaining_fraction: '0.5' }] }] }]) {
  assert.deepEqual(agyWindows(bad, NOW), [], JSON.stringify(bad));
}

const LINE = (name: string, data: unknown) => JSON.stringify({ conversation_id: '', status: 'SUCCESS', response: 'text for people', num_turns: 0, usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 }, command: { name, data } });
assert.deepEqual(agyCommand(LINE('usage', USAGE_DATA), 'usage'), { data: USAGE_DATA });
assert.deepEqual(agyCommand(LINE('credits', { remaining_credits: 0, upgrade_uri: 'https://antigravity.google/g1-upgrade' }), 'credits'), { data: { remaining_credits: 0, upgrade_uri: 'https://antigravity.google/g1-upgrade' } });
// Colours and a progress line before it; the last line that is JSON wins; CRLF.
assert.deepEqual(agyCommand(`\x1b[2K\rLoading usage…\r\n\x1b[32m${LINE('usage', USAGE_DATA)}\x1b[0m\r\n`, 'usage'), { data: USAGE_DATA }, 'ANSI and a progress line');
assert.deepEqual(agyCommand(`{"status":"SUCCESS","command":{"name":"credits","data":{"a":1}}}\n${LINE('usage', USAGE_DATA)}\n`, 'usage'), { data: USAGE_DATA }, 'the last line');
// It failed: its own words.
assert.deepEqual(agyCommand('{"conversation_id":"","status":"ERROR","error":"quota service unavailable"}', 'usage'), { error: 'quota service unavailable' });
assert.deepEqual(agyCommand('{"status":"ERROR"}', 'usage'), { error: 'ERROR' });
assert.deepEqual(agyCommand('{"error":"nothing said of status"}', 'usage'), { error: 'nothing said of status' });
assert.deepEqual(agyCommand('{"foo":1}', 'usage'), { error: 'it failed' });
// An older version answers with the model's own words, with no command in it: said as too old.
const TOO_OLD = /does not say how much of the plan is left\. Update it with agy update/;
assert.match(agyCommand('{"conversation_id":"c1","status":"SUCCESS","response":"I cannot see your usage.","num_turns":1,"usage":{"inputTokens":10}}', 'usage').error!, TOO_OLD);
assert.equal(agyCommand('{"conversation_id":"c1","status":"SUCCESS","response":"x","num_turns":1}', 'usage').data, undefined);
assert.match(agyCommand(LINE('credits', { remaining_credits: 1 }), 'usage').error!, TOO_OLD, 'another command’s answer is no answer');
assert.match(agyCommand(LINE('usage', null), 'usage').error!, TOO_OLD, 'a command with no data');
assert.match(agyCommand(LINE('usage', 'text'), 'usage').error!, TOO_OLD);
// Not JSON at all: no answer ({}), for the caller to say what the program printed.
for (const text of ['', 'something odd happened', '{broken', 'Error: Please sign in\n', '[1,2]']) assert.deepEqual(agyCommand(text, 'usage'), {}, JSON.stringify(text));

// Google's account check (1.5.23 answers /usage so when Google wants the account verified): its page whole, from the answer's
// error or from the line as printed (& written \u0026), or from plain text; only a page of Google's, and only with those words.
const VERIFY_LINK = 'https://accounts.google.com/v3/signin/continue?plt=AKgnsbs_made-up-token&continue=https://developers.google.com/gemini-code-assist/auth/auth_success_gemini&sarp=1&scc=1&flowName=GlifWebSignIn&authuser';
const INELIGIBLE = `Eligibility check failed: Your current account is not eligible for Antigravity. Verify your account to continue.\n\nAlternatively, try signing in with another personal Google account.\n\nPlease verify your account in your browser to continue:\n${VERIFY_LINK}`;
const INELIGIBLE_LINE = JSON.stringify({ conversation_id: '', status: 'ERROR', error: INELIGIBLE }).replace(/&/g, '\\u0026');
assert.equal(agyVerifyUrl(agyCommand(INELIGIBLE_LINE, 'usage').error!), VERIFY_LINK, 'from the answer');
assert.equal(agyVerifyUrl(INELIGIBLE_LINE), VERIFY_LINK, 'from the line as printed');
assert.equal(agyVerifyUrl(`\x1b[31m${INELIGIBLE.replace(/\n/g, '\r\n')}\x1b[0m\r\n`), VERIFY_LINK, 'colours and CRLF');
assert.equal(agyVerifyUrl(`${INELIGIBLE}.`), VERIFY_LINK, 'a full stop after it is no part of it');
assert.equal(agyVerifyUrl('Verify your account to continue: https://example.com/a and https://antigravity.google/verify?x=1'), 'https://antigravity.google/verify?x=1', 'another site of Google’s');
for (const text of ['Please verify your account: https://example.com/verify', 'Please verify your account: https://accounts.google.com.example.com/x', 'Verify your account to continue.', `quota service unavailable, see ${VERIFY_LINK}`, ''])
  assert.equal(agyVerifyUrl(text), undefined, text);

// The models `agy models` lists: each once, with its thinking levels, as the session's options have them.
const LISTED: [string, string][] = [
  ['gemini-4-neon-high', 'Gemini 4 Neon (High)'],
  ['gemini-4-neon-xhigh', 'Gemini 4 Neon (XHigh)'],
  ['gemini-4-neon-medium', 'Gemini 4 Neon (Medium)'],
  ['gemini-4-neon-low', 'Gemini 4 Neon (Low)'],
  ['gemini-4-carbon-medium', 'Gemini 4 Carbon (Medium)'],
  ['gemini-4-carbon-high', 'Gemini 4 Carbon (High)'],
  ['gemini-4-carbon-low', 'Gemini 4 Carbon (Low)'],
  ['gemini-4-hydrogen-high', 'Gemini 4 Hydrogen (High)'],
  ['gemini-4-hydrogen-xhigh', 'Gemini 4 Hydrogen (XHigh)'],
  ['gemini-4-hydrogen-medium', 'Gemini 4 Hydrogen (Medium)'],
  ['gemini-4-hydrogen-low', 'Gemini 4 Hydrogen (Low)'],
  ['gemini-pro-orchestrator-neon', 'Orchestrator (Neon)'],
  ['gemini-pro-orchestrator', 'Orchestrator (Carbon)'],
  ['gemini-pro-orchestrator-argon', 'Orchestrator (Argon)'],
  ['claude-opus-5-5-low', 'Claude Opus 5.5 (Low)'],
  ['claude-opus-5-5-medium', 'Claude Opus 5.5 (Medium)'],
  ['claude-opus-5-5-high', 'Claude Opus 5.5 (High)'],
  ['claude-sonnet-5-5-low', 'Claude Sonnet 5.5 (Low)'],
  ['claude-sonnet-5-5-medium', 'Claude Sonnet 5.5 (Medium)'],
  ['claude-sonnet-5-5-high', 'Claude Sonnet 5.5 (High)'],
];
const MODELS_TEXT = `Fetching available models...\n${LISTED.map(([id, name]) => `${id}\t${name}`).join('\n')}\n`;
const FOUR = ['low', 'medium', 'high', 'xhigh'];
const THREE = ['low', 'medium', 'high'];
const WANT_MODELS = [
  { value: 'gemini-4-neon', label: 'Gemini 4 Neon', efforts: FOUR, isDefault: true, defaultEffort: 'high' },
  { value: 'gemini-4-carbon', label: 'Gemini 4 Carbon', efforts: THREE },
  { value: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', efforts: FOUR },
  { value: 'gemini-pro-orchestrator-neon', label: 'Orchestrator (Neon)', efforts: [], hidden: true },
  { value: 'gemini-pro-orchestrator', label: 'Orchestrator (Carbon)', efforts: [], hidden: true },
  { value: 'gemini-pro-orchestrator-argon', label: 'Orchestrator (Argon)', efforts: [], hidden: true },
  { value: 'claude-opus-5-5', label: 'Claude Opus 5.5', efforts: THREE },
  { value: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', efforts: THREE },
];
assert.deepEqual(agyModels(MODELS_TEXT), WANT_MODELS, '8 models in order; the first is the default, with its level; Orchestrators have none, and are kept out of the menus (hidden)');
assert.deepEqual(agyModels(MODELS_TEXT.replace(/\n/g, '\r\n')), WANT_MODELS, 'CRLF');
assert.deepEqual(agyModels(`\x1b[2mFetching available models...\x1b[0m\n${LISTED.map(([id, name]) => `\x1b[1m${id}\x1b[0m\t${name}`).join('\n')}`).map((m) => m.value), WANT_MODELS.map((m) => m.value), 'colours');
assert.deepEqual(agyModels('gemini-3-pro\ngemini-3-flash\n'), [], 'no tabs: nothing');
assert.deepEqual(agyModels('Fetching available models...\n'), []);
assert.deepEqual(agyModels(''), []);
assert.deepEqual(agyModels('gemini-a-low  Gemini A (Low)\n'), [], 'spaces are no tab');
// Only the Orchestrators are hidden; one listed first stays visible (it is the default).
assert.deepEqual(agyModels(MODELS_TEXT).filter((m) => m.hidden).map((m) => m.value), ['gemini-pro-orchestrator-neon', 'gemini-pro-orchestrator', 'gemini-pro-orchestrator-argon']);
assert.equal(agyModels(MODELS_TEXT).filter((m) => !m.hidden).length, 5);
assert.deepEqual(agyModels('gemini-pro-orchestrator\tOrchestrator (Carbon)\ngemini-4-neon-high\tGemini 4 Neon (High)\n'), [{ value: 'gemini-pro-orchestrator', label: 'Orchestrator (Carbon)', efforts: [], isDefault: true }, { value: 'gemini-4-neon', label: 'Gemini 4 Neon', efforts: ['high'] }], 'an Orchestrator listed first is the default, and visible');
assert.equal(agyModels('gemini-pro-orchestrator\tOrchestrator (Carbon)\n')[0].hidden, undefined);
// A model with no levels in its name stays as it is, and the default has no level to name then.
assert.deepEqual(agyModels('plain-model\tPlain model\nplain-model-high\tPlain model (High)\n'), [{ value: 'plain-model', label: 'Plain model', efforts: ['high'], isDefault: true }], 'a line of a model it has joins it');

assert.equal(agyGroup('gemini-4-neon'), 'gemini');
assert.equal(agyGroup('Gemini-3.8-flash'), 'gemini');
assert.equal(agyGroup('gemini-pro-orchestrator'), 'gemini');
assert.equal(agyGroup('claude-opus-5-5'), '3p');
assert.equal(agyGroup('claude-sonnet-5-5'), '3p');
assert.equal(agyGroup('gpt-5.5'), '3p');
assert.equal(agyGroup(null), null);
assert.equal(agyGroup(undefined), null);
assert.equal(agyGroup(''), null);

// ---- the control, against a made-up agy ------------------------------------------------------------------------------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-antigravity-test-'));
const bin = path.join(tmp, 'bin');
fs.mkdirSync(bin);
const marker = path.join(tmp, 'signed-in');
const mode = path.join(tmp, 'mode');
const log = path.join(tmp, 'calls.log');
fs.writeFileSync(log, '');
// What the program does is read from these files as it starts, so each case can change it.
fs.writeFileSync(
  path.join(bin, 'agy'),
  `#!${process.execPath}
const fs = require('fs');
const a = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)}, a.join(' ') + '\\n');
const mode = fs.existsSync(${JSON.stringify(mode)}) ? fs.readFileSync(${JSON.stringify(mode)}, 'utf8').trim() : '';
const URL = ${JSON.stringify(URL_TEXT)};
// What the other commands print is read from files too: <name>.out, .err and .code.
const rd = (name, dflt) => { const f = ${JSON.stringify(tmp)} + '/' + name; return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : dflt; };
if (a[0] === '--version') { process.stdout.write(rd('version.out', '1.5.21') + '\\n'); process.exit(0); }
if (a[0] === '-p' && (a[1] === '/usage' || a[1] === '/credits')) {
  const n = a[1].slice(1);
  const out = rd(n + '.out', ''), err = rd(n + '.err', '');
  if (out) process.stdout.write(out + '\\n');
  if (err) process.stderr.write(err + '\\n');
  process.exit(Number(rd(n + '.code', '0')));
}
if (a[0] === 'models') {
  if (mode === 'broken') { console.log('something odd happened'); process.exit(2); }
  if (fs.existsSync(${JSON.stringify(marker)})) { process.stdout.write(${JSON.stringify(MODELS_TEXT)} + '\\n'); process.exit(0); }
  console.error('Error: Please sign in to view available models. Launch the CLI without arguments to sign in.');
  process.exit(1);
}
if (a[0] === 'acp' && a[1] === '--login') {
  if (mode === 'early') { console.error('Error: could not reach Google'); process.exit(1); }
  // The link comes in two pieces, as output may.
  process.stdout.write('Open this link in a browser to log in with Google:\\r\\n\\r\\n  ' + URL.slice(0, 80));
  setTimeout(() => {
    process.stdout.write(URL.slice(80) + '\\r\\n\\r\\nThen paste the authorization code, or the full URL of the page you land on, and press Enter:\\r\\n');
    let got = '';
    process.stdin.on('data', (d) => {
      got += d;
      if (!got.includes('\\n')) return;
      const line = got.split('\\n')[0].trim();
      if (line === 'bad') { console.error('Error: authorization code rejected'); process.exit(1); }
      fs.writeFileSync(${JSON.stringify(marker)}, '');
      console.log('Logged in as ' + rd('email', 'test@example.com').trim());
      process.exit(0);
    });
    process.stdin.on('end', () => { console.error('login cancelled: no authorization code was entered'); process.exit(1); });
  }, 150);
} else if (a[0] === 'acp') {
  let buf = '';
  process.stdin.on('data', (d) => {
    buf += d;
    for (let i = buf.indexOf('\\n'); i >= 0; i = buf.indexOf('\\n')) {
      const m = JSON.parse(buf.slice(0, i));
      buf = buf.slice(i + 1);
      fs.appendFileSync(${JSON.stringify(log)}, 'rpc ' + m.method + ' ' + JSON.stringify(m.params) + '\\n');
      if (m.method === 'logout') fs.rmSync(${JSON.stringify(marker)}, { force: true });
      const bad = m.method === 'logout' && mode === 'logout-fails';
      process.stdout.write(JSON.stringify(bad ? { jsonrpc: '2.0', id: m.id, error: { code: -32603, message: 'could not remove the credentials' } } : { jsonrpc: '2.0', id: m.id, result: {} }) + '\\n');
    }
  });
}
`,
  { mode: 0o755 },
);
// The agents' environment (what the control starts programs with) gets the made-up agy first on its PATH, before any real one.
const env = agentBaseEnv();
const realPath = env.PATH;
env.PATH = `${bin}${path.delimiter}${realPath}`;

const calls = () => fs.readFileSync(log, 'utf8').split('\n').filter(Boolean);
const ran = (what: string) => calls().filter((l) => l.startsWith(what)).length;
const setMode = (m: string) => fs.writeFileSync(mode, m);
const until = async (check: () => boolean, what: string, ms = 10_000) => {
  for (const t = Date.now(); !check(); await new Promise((r) => setTimeout(r, 20))) if (Date.now() - t > ms) throw new Error(`waited too long for ${what}`);
};

// What `/usage` and `/credits` print (files the program reads as it starts), as 1.5.21 prints them.
const put = (name: string, text?: string) => (text === undefined ? fs.rmSync(path.join(tmp, name), { force: true }) : fs.writeFileSync(path.join(tmp, name), text));
const setUsage = (out: string, o: { err?: string; code?: number } = {}) => (put('usage.out', out), put('usage.err', o.err), put('usage.code', o.code ? String(o.code) : undefined));
const setCredits = (out: string) => put('credits.out', out);
const setVersion = (v?: string) => put('version.out', v);
const setEmail = (e?: string) => put('email', e);
/** What is left of a window as a fraction, and in how many ms it starts again (null: never used, so no time). */
type Left = [number, number | null];
const iso = (ms: number | null) => (ms == null ? '1970-01-01T00:00:00Z' : new Date(Date.now() + ms).toISOString());
const bucket = (id: string, window: string, [left, ms]: Left) => ({ id, name: window === '5h' ? 'Five Hour Limit Remaining' : 'Weekly Limit Remaining', window, remaining_fraction: left, reset_time: iso(ms) });
const usageLine = (gemini5h: Left, geminiWeekly: Left, third5h: Left, thirdWeekly: Left) =>
  JSON.stringify({
    conversation_id: '',
    status: 'SUCCESS',
    response: 'Plan usage …',
    num_turns: 0,
    usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0 },
    command: {
      name: 'usage',
      data: {
        description: 'Plan usage',
        groups: [
          { name: 'Gemini Models', description: '…', buckets: [bucket('gemini-weekly', 'weekly', geminiWeekly), bucket('gemini-5h', '5h', gemini5h)] },
          { name: 'Claude and GPT models', description: '…', buckets: [bucket('3p-weekly', 'weekly', thirdWeekly), bucket('3p-5h', '5h', third5h)] },
        ],
      },
    },
  });
const creditsLine = (n: number) => JSON.stringify({ conversation_id: '', status: 'SUCCESS', response: '…', num_turns: 0, usage: {}, command: { name: 'credits', data: { remaining_credits: n, upgrade_uri: 'https://antigravity.google/g1-upgrade' } } });
const HOUR = 3600_000;
const DAY = 24 * HOUR;
// Room left everywhere but in the Gemini models' windows a little.
const ROOM = () => usageLine([0.972, 3 * HOUR], [0.978, 7 * DAY], [1, null], [1, null]);
setUsage(ROOM());
setCredits(creditsLine(0));

const db = openDb(path.join(tmp, 'test.db'));
const ctl = antigravityControl(db);
assert.equal(antigravityControl(db), ctl, 'one sign-in, one control');
assert.throws(() => antigravityControl(db, 'some-account'), /removed|own sign-in only/, 'no added accounts, ever');
dropAntigravityControl('some-account');
const seen: string[] = [];
ctl.on('flow', (f: LoginFlow) => seen.push(`flow:${f.state}`));
ctl.on('account', () => seen.push('account'));

// Signed out: said once a minute, however often it is asked, and asked once however many ask at once.
const [s1, s2] = await Promise.all([ctl.account(), ctl.account()]);
assert.deepEqual(s1, { agent: 'antigravity', loggedIn: false });
assert.equal(s2, s1, 'the two asked at once share one run');
assert.equal(ran('models'), 1);
await ctl.account();
assert.equal(ran('models'), 1, 'kept for a minute');
const out = await ctl.usage();
assert.deepEqual([out.ok, out.error, out.windows, out.agent], [false, 'Sign in to Antigravity CLI in Settings → Agents → Accounts.', [], 'antigravity']);
assert.equal(out.signedOut, true);
assert.equal(ran('-p'), 0, 'nothing was read: it is signed out');
assert.equal(ctl.lastUsage, out);
assert.equal(ctl.email, undefined);

// Signing in: the link whole, a code asked for, a bad submission refused, the code accepted, the program done.
const f = await ctl.startLogin();
assert.equal(f.state, 'waiting');
assert.equal(f.url, URL_TEXT, 'the whole link, though it came in two pieces');
assert.equal(f.needsInput, 'code');
assert.equal(f.agent, 'antigravity');
assert.match(f.message ?? '', /paste the code/);
assert.deepEqual(seen, ['flow:waiting']);
assert.throws(() => ctl.submitCode(f.id, '   '), /Paste the code from the page/);
assert.throws(() => ctl.submitCode(f.id, 'x'.repeat(4001)), /Paste the code from the page/);
assert.throws(() => ctl.submitCode('nope', '4/abc'), /no longer running/);
assert.equal(f.state, 'waiting', 'refused pastes change nothing');
const v = ctl.submitCode(f.id, '  4/0AbCd-code  ');
assert.equal(v.state, 'verifying');
assert.equal(v.needsInput, undefined);
await until(() => f.state === 'done', 'the sign-in to finish');
assert.equal(f.message, 'Signed in to Antigravity CLI');
assert.equal(f.error, undefined);
assert.deepEqual(seen, ['flow:waiting', 'flow:verifying', 'flow:done', 'account']);
assert.match(calls().join('\n'), /acp --login/);
assert.equal(ctl.email, 'test@example.com');
assert.throws(() => ctl.submitCode(f.id, '4/0AbCd'), /no longer running/, 'a finished sign-in takes no more');
assert.deepEqual(JSON.parse((db.prepare("select v from kv where k = 'antigravity_signin'").get() as { v: string }).v), { email: 'test@example.com' }, 'kept for the next start');

// The old answer went with the sign-in: asked again, it runs the program and finds it signed in.
const into = await ctl.account();
assert.equal(ran('models'), 2, 'the sign-in cleared the kept answer');
assert.deepEqual(into, { agent: 'antigravity', loggedIn: true, email: 'test@example.com', method: 'Google' });

// A finished sign-in reads what is left of the plan once by itself, for the person who just signed in.
const settled = () => until(() => !(ctl as any).readingPlan, 'the reading of the usage to end');
await settled();
assert.deepEqual([ran('--version'), ran('-p /usage --output-format json'), ran('-p /credits --output-format json')], [1, 1, 1], 'the version, then /usage, then /credits, once each');
assert.deepEqual(calls().filter((l) => l.startsWith('-p') || l.startsWith('--version')), ['--version', '-p /usage --output-format json', '-p /credits --output-format json'], 'in that order');
assert.ok(ctl.readAt! > Date.now() - 20_000);

// Usage itself starts nothing: what was read, who and which plan; a plan from a session is kept.
const before = calls().length;
const u = await ctl.usage();
assert.equal(calls().length, before, 'no program was run for the usage');
assert.deepEqual(u.windows.map((w) => w.id), ['gemini-5h', 'gemini-weekly', '3p-5h', '3p-weekly']);
assert.equal(u.ok, true);
assert.deepEqual(u.account, { email: 'test@example.com' });
assert.equal(u.note, undefined);
assert.equal(u.error, undefined);
assert.equal(u.limited, null);
assert.equal(u.fetchedAt, ctl.readAt, 'the time of the reading, not of the question');
ctl.notePlan({ id: 'g1-pro-tier' });
ctl.notePlan({ id: 'g1-pro-tier' });
assert.deepEqual((await ctl.usage()).account, { email: 'test@example.com', plan: 'Google AI Pro' });
assert.equal((await ctl.account()).plan, 'Google AI Pro', 'the kept answer has it too');
assert.equal(seen.filter((x) => x === 'account').length, 2, 'a plan seen again is no news');
ctl.notePlan({});
assert.equal((await ctl.usage()).account?.plan, 'Google AI Pro', 'a tier with no name leaves it');

// Before any reading: no windows, and a note that says what to do; and no program started to say so.
{
  const fresh = new AntigravityControl(openDb(path.join(tmp, 'fresh.db')));
  const n = calls().length;
  const f = await fresh.usage();
  assert.equal(calls().length, n);
  assert.equal(f.ok, true);
  assert.deepEqual(f.windows, []);
  assert.match(f.note!, /Press Refresh to read how much of your plan is left/);
  assert.equal(f.error, undefined);
  assert.equal(f.limited, null);
  assert.equal(f.credits, undefined);
  assert.equal(fresh.readAt, undefined);
}

// A limit a session ran into: shown while it lasts, forgotten when it has lifted.
const lifts = Date.now() + 3600_000;
ctl.noteLimit({ label: 'Weekly limit', resetsAt: lifts });
assert.deepEqual((await ctl.usage()).limited, { label: 'Weekly limit', resetsAt: lifts });
ctl.noteLimit({ label: 'Weekly limit', resetsAt: Date.now() - 1000 });
assert.equal((await ctl.usage()).limited, null, 'lifted');
assert.equal((await ctl.usage()).limited, null, 'and forgotten');
ctl.noteLimit({ label: 'Rate limit' });
assert.deepEqual((await ctl.usage()).limited, { label: 'Rate limit', resetsAt: null }, 'no time given: it stands for a while');
(ctl as any).limit.at = Date.now() - 7 * 3600_000;
assert.equal((await ctl.usage()).limited, null, 'but not for ever');
assert.equal(calls().length, before, 'still no program run');

// ---- reading the plan's usage because a person looks ------------------------------------------------------------------------------
const heard: AgentUsage[] = [];
const heardAll: AgentUsage[] = [];
ctl.on('usage', (x: AgentUsage) => heard.push(x));
antigravityFlows.on('usage', (x: AgentUsage) => heardAll.push(x));
const savedReading = () => {
  const row = db.prepare("select v from kv where k = 'antigravity_usage'").get() as { v: string } | undefined;
  return row ? JSON.parse(row.v) : undefined;
};
{
  setUsage(ROOM());
  setCredits(creditsLine(0));
  const [v0, u0, c0] = [ran('--version'), ran('-p /usage'), ran('-p /credits')];
  const t0 = Date.now();
  const [r1, r2] = await Promise.all([ctl.readUsage(), ctl.readUsage()]);
  assert.equal(r1, r2, 'two asking at once share one reading');
  assert.deepEqual([ran('--version') - v0, ran('-p /usage') - u0, ran('-p /credits') - c0], [1, 1, 1], 'and the program runs once');
  assert.equal(r1.ok, true);
  assert.deepEqual(r1.windows.map((w) => [w.id, w.label, w.usedPercent, w.windowMinutes, w.model]), [
    ['gemini-5h', '5 hours · Gemini models', 2.8, 300, 'gemini'],
    ['gemini-weekly', 'Weekly · Gemini models', 2.2, 10080, 'gemini'],
    ['3p-5h', '5 hours · Claude and GPT models', 0, 300, '3p'],
    ['3p-weekly', 'Weekly · Claude and GPT models', 0, 10080, '3p'],
  ]);
  assert.deepEqual(r1.windows.map((w) => w.resetsAt != null), [true, true, false, false], 'a reset only where something is used');
  assert.ok(Math.abs(r1.windows[0].resetsAt! - (t0 + 3 * HOUR)) < 5000);
  assert.deepEqual(r1.credits, { balance: '0', hasCredits: false });
  assert.deepEqual(r1.account, { email: 'test@example.com', plan: 'Google AI Pro' }, 'who it is and the plan it knows');
  assert.ok(r1.fetchedAt >= t0 && r1.fetchedAt <= Date.now(), 'when it was read');
  assert.equal(r1.fetchedAt, ctl.readAt);
  assert.equal(r1.note, undefined);
  assert.equal(r1.error, undefined);
  assert.equal(r1.limited, null);
  assert.equal(ctl.lastUsage, r1);
  assert.deepEqual([heard.length, heard[0] === r1, heardAll[0] === r1], [1, true, true], "'usage' is said, here and on the pages' channel");
  // Kept: in the database, and a control that starts afterwards has it with no program run.
  const kept = savedReading();
  assert.equal(kept.at, r1.fetchedAt);
  assert.equal(kept.credits, 0);
  assert.deepEqual(kept.windows, r1.windows);
  const n = calls().length;
  const later = new AntigravityControl(db);
  const lu = await later.usage();
  assert.equal(calls().length, n);
  assert.deepEqual(lu.windows, r1.windows);
  assert.deepEqual([lu.fetchedAt, later.readAt, lu.credits], [r1.fetchedAt, r1.fetchedAt, r1.credits]);

  // Credits left are shown as they are; credits that do not come leave the windows alone.
  setCredits(creditsLine(12.5));
  assert.deepEqual((await ctl.readUsage()).credits, { balance: '12.5', hasCredits: true });
  setCredits('credits are not a thing here');
  const noCredits = await ctl.readUsage();
  assert.equal(noCredits.credits, undefined);
  assert.equal(noCredits.windows.length, 4);
  assert.equal(noCredits.error, undefined);
  setCredits(creditsLine(0));
  assert.equal(heard.length, 3, 'each reading is said');
}

// A window whose reset has passed shows nothing used and no reset: it started again.
{
  setUsage(usageLine([0.5, 1200], [0.5, 7 * DAY], [1, null], [1, null]));
  const r = await ctl.readUsage();
  assert.deepEqual([r.windows[0].usedPercent, r.windows[1].usedPercent], [50, 50]);
  assert.equal(typeof r.windows[0].resetsAt, 'number');
  await new Promise((res) => setTimeout(res, 1400));
  const n = calls().length;
  const w = (await ctl.usage()).windows;
  assert.equal(calls().length, n, 'no run to find that out');
  assert.deepEqual([w[0].usedPercent, w[0].resetsAt], [0, null], 'the 5 hours began again');
  assert.deepEqual([w[1].usedPercent, typeof w[1].resetsAt], [50, 'number'], 'the week did not');
}

// A reading that fails keeps the last windows, with the error; the next good one clears it.
{
  const good = (await ctl.usage()).windows;
  const at = ctl.readAt;
  const sent = heard.length;
  const failing: [string, () => void, RegExp][] = [
    ['the program fails', () => setUsage('', { err: 'boom', code: 1 }), /^Antigravity CLI could not say how much of the plan is left: boom$/],
    ['an error answer', () => setUsage('{"status":"ERROR","error":"quota service unavailable"}'), /left: quota service unavailable$/],
    ['no JSON at all', () => setUsage('something odd happened'), /left: something odd happened$/],
    ['no answer at all', () => setUsage(''), /left: no answer$/],
    ['an old version’s own words', () => setUsage('{"conversation_id":"c","status":"SUCCESS","response":"I do not know","num_turns":1,"usage":{}}'), /does not say how much of the plan is left\. Update it with agy update/],
  ];
  for (const [what, set, error] of failing) {
    set();
    const r = await ctl.readUsage();
    assert.equal(r.ok, true, what);
    assert.match(r.error!, error, what);
    assert.deepEqual(r.windows, good, `${what}: the last windows stay`);
    assert.equal(r.note, undefined, what);
    assert.equal(ctl.readAt, at, `${what}: the kept reading is the old one`);
    assert.equal(savedReading().at, at, what);
    assert.equal((await ctl.usage()).error, r.error, what);
  }
  assert.equal(heard.length, sent, 'a failure is no news to say');
  // A good reading clears the error.
  setUsage(ROOM());
  const ok = await ctl.readUsage();
  assert.equal(ok.error, undefined);
  assert.equal(ok.windows.length, 4);
  assert.ok(ctl.readAt! > at!);
  assert.equal((await ctl.usage()).error, undefined);

  // With nothing ever read, the failure is the note in place of the windows.
  const fresh = new AntigravityControl(openDb(path.join(tmp, 'fresh2.db')));
  setUsage('', { err: 'boom', code: 1 });
  const f = await fresh.readUsage();
  assert.deepEqual(f.windows, []);
  assert.match(f.note!, /could not say how much of the plan is left: boom/);
  assert.equal(f.error, undefined);
  assert.equal(fresh.readAt, undefined);
  setUsage(ROOM());
}

// Google's account check stops a reading: said in plain words with Google's page, the last numbers kept; another failure, a good
// reading or a sign-out clear the page.
{
  const VERIFY = 'Google asks you to verify this account before Antigravity CLI works again.';
  const good = (await ctl.usage()).windows;
  setUsage(INELIGIBLE_LINE, { code: 1 });
  const r = await ctl.readUsage();
  assert.deepEqual([r.ok, r.error, r.verifyUrl, r.note], [true, VERIFY, VERIFY_LINK, undefined]);
  assert.deepEqual(r.windows, good, 'the last numbers stay');
  assert.equal((await ctl.usage()).verifyUrl, VERIFY_LINK, 'kept until the next reading');
  setUsage('', { err: INELIGIBLE, code: 1 });
  assert.equal((await ctl.readUsage()).verifyUrl, VERIFY_LINK, 'printed as plain text');
  setUsage('', { err: 'boom', code: 1 });
  const other = await ctl.readUsage();
  assert.equal(other.verifyUrl, undefined, 'another failure');
  assert.match(other.error!, /left: boom$/);
  setUsage(INELIGIBLE_LINE, { code: 1 });
  await ctl.readUsage();
  setUsage(ROOM());
  const ok = await ctl.readUsage();
  assert.deepEqual([ok.error, ok.verifyUrl, ok.windows.length], [undefined, undefined, 4], 'a good reading');
  // With nothing read before: the note says it, with the page.
  const fresh = new AntigravityControl(openDb(path.join(tmp, 'fresh-verify.db')));
  setUsage(INELIGIBLE_LINE, { code: 1 });
  const f = await fresh.readUsage();
  assert.deepEqual([f.note, f.verifyUrl, f.error, f.windows], [VERIFY, VERIFY_LINK, undefined, []]);
  // Signed out (and in again): the page went with the sign-in.
  fresh.noteSignedOut();
  assert.equal((await fresh.usage()).verifyUrl, undefined);
  setUsage(ROOM());
}

// A prompt to verify the account, from a session the check turned away: a reading that finds Google's page brings its link up
// to date, one that works clears it and its sessions are heard, and one that finds it signed out asks for the sign-in instead.
{
  resetSignIn();
  const heard: string[][] = [];
  onVerified((agent, account, sessions) => heard.push([agent, String(account), ...sessions]));
  setUsage(ROOM());
  await ctl.readUsage();
  assert.deepEqual([signInNeeds(), heard], [[], []], 'nothing asked, nothing to clear');
  needVerify({ agent: 'antigravity', session: 'acp:s1', url: 'https://accounts.google.com/old' });
  setUsage('', { err: 'boom', code: 1 });
  await ctl.readUsage();
  assert.equal(signInNeeds()[0].verify, 'https://accounts.google.com/old', 'another failure changes nothing');
  setUsage(INELIGIBLE_LINE, { code: 1 });
  await ctl.readUsage();
  assert.deepEqual([signInNeeds()[0].verify, signInNeeds()[0].sessions], [VERIFY_LINK, ['acp:s1']], 'the newest link');
  assert.deepEqual(heard, []);
  setUsage(ROOM());
  await ctl.readUsage();
  assert.deepEqual(signInNeeds(), []);
  assert.deepEqual(heard, [['antigravity', 'undefined', 'acp:s1']]);
  needVerify({ agent: 'antigravity', session: 'acp:s2', url: VERIFY_LINK });
  const other = new AntigravityControl(openDb(path.join(tmp, 'verify-out.db')));
  setUsage('', { err: 'Error: Please sign in to view usage.', code: 1 });
  await other.readUsage();
  assert.deepEqual([signInNeeds()[0].verify, signInNeeds()[0].sessions], [undefined, ['acp:s2']]);
  resetSignIn();
  setUsage(ROOM());
}

// Whose reading cleared it: only one asked for on the prompt (Check again, `continue`) is the person's own doing, also when
// the click joins a reading already under way; one that fails counts for nothing afterwards.
{
  resetSignIn();
  const who: boolean[] = [];
  onVerified((_agent, _account, _sessions, byPerson) => who.push(byPerson));
  const ask = () => needVerify({ agent: 'antigravity', session: 'acp:s1', url: VERIFY_LINK });
  setUsage(ROOM());
  ask();
  await ctl.readUsage();
  ask();
  await ctl.readUsage({ continue: true });
  ask();
  const under = ctl.readUsage();
  assert.equal(ctl.readUsage({ continue: true }), under, 'one reading serves both');
  await under;
  assert.deepEqual(who, [false, true, true]);
  for (const fails of [() => setUsage(INELIGIBLE_LINE, { code: 1 }), () => setUsage('', { err: 'boom', code: 1 })]) {
    ask();
    fails();
    await ctl.readUsage({ continue: true });
    setUsage(ROOM());
    await ctl.readUsage();
  }
  assert.deepEqual(who, [false, true, true, false, false]);
  resetSignIn();
}

// An old version (before 1.1.10) answers /usage with the model: never sent it.
{
  const [u0, c0, v0] = [ran('-p /usage'), ran('-p /credits'), ran('--version')];
  const at = ctl.readAt;
  for (const old of ['1.1.9', 'agy 1.0.3', '0.9.12-beta']) {
    setVersion(`${old}`);
    const r = await ctl.readUsage();
    assert.match(r.error!, /does not say how much of the plan is left\. Update it with agy update/, old);
    assert.equal(r.windows.length, 4, `${old}: the windows read before stay`);
    assert.equal(ctl.readAt, at);
  }
  assert.deepEqual([ran('-p /usage') - u0, ran('-p /credits') - c0, ran('--version') - v0], [0, 0, 3], 'asked its version, nothing more');
  // 1.1.10 is the first that answers it.
  setVersion('1.1.10');
  assert.equal((await ctl.readUsage()).error, undefined);
  assert.equal(ran('-p /usage') - u0, 1);
  setVersion('agy 1.5.21 (abcdef)');
  assert.equal((await ctl.readUsage()).error, undefined);
  assert.equal(ran('-p /usage') - u0, 2);
  setVersion();
}

// A limit a session ran into, on the Gemini models: it shows until a reading finds room in the Gemini windows.
{
  const lifts = () => Date.now() + HOUR;
  const room = usageLine([0.9, 2 * HOUR], [0.9, 5 * DAY], [1, null], [1, null]);
  setUsage(room);
  await ctl.readUsage();
  const at = lifts();
  ctl.noteLimit({ label: 'Weekly limit', resetsAt: at, model: 'gemini' });
  assert.deepEqual((await ctl.usage()).limited, { label: 'Weekly limit', resetsAt: at, model: 'gemini' }, 'shown by the question alone');
  await ctl.readUsage();
  assert.equal((await ctl.usage()).limited, null, 'a reading found room in the Gemini windows');
  assert.equal((await ctl.usage()).limited, null, 'and it is forgotten');

  // A Gemini window at 100% keeps it, however often it is read.
  const used = usageLine([0.9, 2 * HOUR], [0, 5 * DAY], [1, null], [1, null]);
  setUsage(used);
  ctl.noteLimit({ label: 'Weekly limit', resetsAt: at, model: 'gemini' });
  for (let i = 0; i < 2; i++) assert.deepEqual((await ctl.readUsage()).limited, { label: 'Weekly limit', resetsAt: at, model: 'gemini' });
  // A window at 100% of the other group's models holds nothing back from them.
  setUsage(usageLine([0.9, 2 * HOUR], [0.9, 5 * DAY], [1, null], [0, 3 * DAY]));
  ctl.noteLimit({ label: 'Weekly limit', resetsAt: at, model: 'gemini' });
  assert.equal((await ctl.readUsage()).limited, null, 'the Claude and GPT window is not the Gemini models’');
  // A limit that does not say its models is held by any window used up, and goes when none is.
  ctl.noteLimit({ label: 'Rate limit', resetsAt: at });
  assert.equal((await ctl.readUsage()).limited?.label, 'Rate limit', 'a window of any group is used up');
  setUsage(room);
  assert.equal((await ctl.readUsage()).limited, null);
  // And the other way: a limit of Claude and GPT models is not lifted by room in the Gemini windows.
  setUsage(usageLine([0.9, 2 * HOUR], [0.9, 5 * DAY], [1, null], [0, 3 * DAY]));
  ctl.noteLimit({ label: 'Weekly limit', resetsAt: at, model: '3p' });
  assert.deepEqual((await ctl.readUsage()).limited, { label: 'Weekly limit', resetsAt: at, model: '3p' });
  setUsage(room);
  assert.equal((await ctl.readUsage()).limited, null);
}

// Every group of models with a window used up is a limit of the plan; one group alone is not.
{
  // Gemini: both windows used up (the week lifts last); Claude and GPT: the 5 hours, which lift first.
  setUsage(usageLine([0, HOUR], [0, 3 * DAY], [0, 2 * HOUR], [0.5, 4 * DAY]));
  const r = await ctl.readUsage();
  const third = r.windows.find((w) => w.id === '3p-5h')!;
  assert.deepEqual(r.limited, { label: '5 hours · Claude and GPT models', resetsAt: third.resetsAt }, 'it lifts with the first group that can run again');
  assert.equal(typeof third.resetsAt, 'number');
  assert.deepEqual((await ctl.usage()).limited, r.limited, 'and the question alone says so too');
  // A group runs again only when all its used-up windows have started again.
  setUsage(usageLine([0, HOUR], [0, 3 * DAY], [0, 5 * DAY], [0, 6 * DAY]));
  const both = await ctl.readUsage();
  assert.equal(both.limited?.label, 'Weekly · Gemini models');
  assert.equal(both.limited?.resetsAt, both.windows.find((w) => w.id === 'gemini-weekly')!.resetsAt, 'the later of the Gemini windows, which is sooner than the Claude and GPT ones');
  // One group alone does not.
  setUsage(usageLine([0, HOUR], [0, 3 * DAY], [1, null], [0.4, 3 * DAY]));
  assert.equal((await ctl.readUsage()).limited, null);
  setUsage(usageLine([0.2, HOUR], [0.2, 3 * DAY], [0, 5 * DAY], [0, 6 * DAY]));
  assert.equal((await ctl.readUsage()).limited, null);
  assert.equal((await ctl.usage()).limited, null);
  setUsage(ROOM());
  await ctl.readUsage();
}
assert.equal(ran('models'), 2, 'none of this asked the program about its sign-in');

// A session found it signed out.
ctl.noteSignedOut();
assert.equal((await ctl.account()).loggedIn, false);
assert.equal((await ctl.usage()).error, 'Sign in to Antigravity CLI in Settings → Agents → Accounts.');
assert.equal(ctl.email, undefined, 'the saved sign-in went');
assert.equal(ran('models'), 2, 'said from what the session found, with no run');

// A wrong code fails the sign-in with what the program said; a program that stops at once fails it too.
setMode('');
const bad = await ctl.startLogin();
ctl.submitCode(bad.id, 'bad');
await until(() => bad.state === 'failed', 'the wrong code to fail');
assert.equal(bad.error, 'Error: authorization code rejected');
assert.equal(bad.needsInput, undefined);
assert.equal(ctl.email, undefined);
setMode('early');
const early = await ctl.startLogin();
assert.equal(early.state, 'failed');
assert.equal(early.url, undefined);
assert.equal(early.error, 'Error: could not reach Google');

// A cancelled sign-in stays cancelled; a new one cancels the one running.
setMode('');
const c1 = await ctl.startLogin();
const c2 = await ctl.startLogin();
assert.equal(c1.state, 'cancelled');
assert.equal(c2.state, 'waiting');
ctl.cancelLogin(c2.id);
assert.equal(c2.state, 'cancelled');
await new Promise((r) => setTimeout(r, 400));
assert.equal(c2.state, 'cancelled', 'the program ending does not change that');
assert.equal(c2.error, undefined);
ctl.cancelLogin('unknown');
const c3 = await ctl.startLogin();
ctl.cancelAll();
assert.equal(c3.state, 'cancelled');

// The minute's memory is forgotten here so each of these asks the program.
const forget = () => ((ctl as any).kept = undefined);

// An answer from `agy models` that is neither one: said as it is, and asked again next time.
setMode('broken');
forget();
const odd = await ctl.account();
assert.equal(odd.loggedIn, false);
assert.equal(odd.error, 'Could not ask Antigravity CLI about its sign-in: something odd happened');
const asked = ran('models');
await ctl.account();
assert.equal(ran('models'), asked + 1, 'not kept');
setMode('');

// Signing out: its agent's logout, then no sign-in anywhere.
const signIn = async () => {
  const f = await ctl.startLogin();
  ctl.submitCode(f.id, '4/ok');
  await until(() => f.state === 'done', 'a sign-in');
  await settled();
};
const usageRuns = ran('-p /usage');
const again = await ctl.startLogin();
ctl.submitCode(again.id, '4/ok');
await until(() => again.state === 'done', 'the second sign-in');
assert.equal((await ctl.account()).loggedIn, true);
assert.equal(ctl.email, 'test@example.com');
// It read the usage once by itself (what was read before the person was found signed out had gone).
await settled();
assert.equal(ran('-p /usage') - usageRuns, 1, 'a finished sign-in reads the usage once');
assert.deepEqual((await ctl.usage()).windows.map((w) => w.id), ['gemini-5h', 'gemini-weekly', '3p-5h', '3p-weekly']);

// The models: the check just made listed them, so asking for them runs nothing; they are asked again after ten minutes, once for
// however many ask.
{
  const m0 = ran('models');
  assert.deepEqual(await ctl.models(), WANT_MODELS);
  assert.equal(ran('models') - m0, 0, 'listed by the sign-in check just made');
  (ctl as any).modelsKept.at = Date.now() - 11 * 60_000;
  const [a, b] = await Promise.all([ctl.models(), ctl.models()]);
  assert.deepEqual(a, WANT_MODELS);
  assert.deepEqual(b, WANT_MODELS);
  await ctl.models();
  forget();
  await ctl.models();
  assert.equal(ran('models') - m0, 1, 'asked once for repeated calls');
}

// The same person signing in again keeps what was read of the plan (and the plan), though the next reading fails; another person
// loses it, and their own plan with it.
ctl.notePlan({ id: 'g1-pro-tier' });
{
  const had = (await ctl.usage()).windows;
  setUsage('', { err: 'boom', code: 1 });
  await signIn();
  const same = await ctl.usage();
  assert.deepEqual(same.windows, had, 'the same email: the reading stays');
  assert.match(same.error!, /left: boom$/);
  assert.deepEqual(same.account, { email: 'test@example.com', plan: 'Google AI Pro' });
  assert.ok(savedReading());

  setEmail('other@example.com');
  const runs = ran('-p /usage');
  await signIn();
  assert.equal(ran('-p /usage') - runs, 1, 'and the sign-in read it for them');
  const other = await ctl.usage();
  assert.deepEqual(other.windows, [], 'another email: the earlier person’s reading is gone');
  assert.equal(other.error, undefined);
  assert.match(other.note!, /could not say how much of the plan is left: boom/);
  assert.deepEqual(other.account, { email: 'other@example.com' }, 'and their plan');
  assert.equal(savedReading(), undefined);
  assert.equal(ctl.readAt, undefined);
  assert.equal(ctl.email, 'other@example.com');

  // A reading for them, and then that a reading that says "sign in" signs it out: nothing kept, no windows.
  setEmail();
  setUsage(ROOM());
  await signIn();
  assert.equal((await ctl.usage()).windows.length, 4);
  assert.equal(ctl.email, 'test@example.com');
  assert.ok(savedReading());
  setUsage('', { err: 'Error: Please sign in to view usage.', code: 1 });
  const m1 = ran('models');
  const out = await ctl.readUsage();
  assert.deepEqual([out.ok, out.signedOut, out.error, out.windows], [false, true, 'Sign in to Antigravity CLI in Settings → Agents → Accounts.', []]);
  assert.equal(savedReading(), undefined, 'the kept reading is gone');
  assert.equal(ctl.readAt, undefined);
  assert.equal(ctl.email, undefined);
  assert.equal((await ctl.account()).loggedIn, false);
  assert.equal(ran('models'), m1, 'said with no run');
  setUsage(ROOM());
  // The program is still signed in as far as it knows: a sign-in puts it right.
  await signIn();
  assert.equal((await ctl.account()).loggedIn, true);
}
await ctl.logout();
assert.ok(calls().some((l) => l.startsWith('rpc logout')), 'the logout call was made');
assert.ok(calls().some((l) => l.startsWith('rpc initialize') && l.includes('"hydor"')), 'after initialize');
assert.equal(fs.existsSync(marker), false);
assert.equal(ctl.email, undefined);
assert.equal(ctl.lastUsage, null);
assert.equal((await ctl.account()).loggedIn, false);
assert.equal((await ctl.usage()).ok, false);
assert.deepEqual(await ctl.models(), [], 'signed out: no models to offer');
// Its agent says it could not: the sign-out did not happen, and the person hears it.
fs.writeFileSync(marker, '');
setMode('logout-fails');
await assert.rejects(ctl.logout(), /could not sign out: could not remove the credentials/);
setMode('');
fs.rmSync(marker, { force: true });

// Not installed: said in words, with the installer; signing out has nothing to do but forget.
env.PATH = path.join(tmp, 'nothing-here');
forget();
const none = await ctl.account();
assert.deepEqual(none, { agent: 'antigravity', loggedIn: false, error: 'Antigravity CLI is not installed: press Sign in in Settings → Agents → Accounts, which installs it.', install: agyInstall() });
assert.equal(agyInstalled(), false, 'agy is not found on this PATH');
assert.match((await new AntigravityControl(openDb(path.join(tmp, 'fresh3.db'))).readUsage()).note!, /not installed/, 'a reading without the program says so');
await ctl.logout();

// Google’s own installer for the computer’s system, as Google’s page gives it (the app does not bundle the program).
assert.deepEqual(agyInstall(), {
  command: process.platform === 'win32' ? 'irm https://antigravity.google/cli/install.ps1 | iex' : 'curl -fsSL https://antigravity.google/cli/install.sh | bash',
  url: 'https://antigravity.google/docs/getting-started?tab=cli',
});

// Signing in without the program runs the installer first, in the background: a made-up curl hands bash a made-up one, which
// puts the made-up agy where the agents' PATH finds it.
if (process.platform !== 'win32') {
  const tools = path.join(tmp, 'tools');
  const target = path.join(tmp, 'home-bin');
  const runs = path.join(tmp, 'installs');
  const bash = ['/bin/bash', '/usr/bin/bash', '/usr/local/bin/bash', '/opt/homebrew/bin/bash'].find((p) => fs.existsSync(p))!;
  fs.mkdirSync(tools);
  fs.mkdirSync(target);
  fs.symlinkSync(bash, path.join(tools, 'bash'));
  const curl = (script: string) => fs.writeFileSync(path.join(tools, 'curl'), `#!${bash}\n${script}\n`, { mode: 0o755 });
  const installs = () => (fs.existsSync(runs) ? fs.readFileSync(runs, 'utf8').split('\n').filter(Boolean) : []);
  // (bash's own words and /bin's programs only: no real agy, and no real curl.)
  env.PATH = [tools, target, '/usr/bin', '/bin'].join(path.delimiter);
  fs.writeFileSync(path.join(tools, 'agy-to-copy'), fs.readFileSync(path.join(bin, 'agy')), { mode: 0o755 });
  const works = `echo "$*" >> '${runs}'; printf '%s\\n' 'echo "Downloading…"; sleep 0.5; cp "${tools}/agy-to-copy" "${target}/agy"; echo "installed"'`;
  curl(works);
  assert.equal(agyInstalled(), false);
  const heard: string[] = [];
  const onFlow = (f: LoginFlow) => heard.push(`${f.id} ${f.state} ${f.installing ? 'installing' : ''}${f.url ? ' link' : ''}`.trim());
  ctl.on('flow', onFlow);
  // The first answer says it is being installed; a second sign-in meanwhile takes over, and one installer does for both.
  const first = await ctl.startLogin();
  assert.deepEqual([first.state, first.installing, first.url], ['starting', true, undefined], 'answered at once');
  const second = await ctl.startLogin();
  assert.deepEqual([first.state, second.state, second.installing], ['cancelled', 'starting', true]);
  await until(() => second.state === 'waiting', 'the link after the installer');
  assert.deepEqual([second.url, second.installing, second.needsInput], [URL_TEXT, undefined, 'code']);
  assert.deepEqual(installs(), ['-fsSL https://antigravity.google/cli/install.sh'], 'Google’s installer, run once');
  assert.ok(heard.includes(`${second.id} waiting  link`), `the pages hear of the link: ${heard.join('; ')}`);
  assert.equal(agyInstalled(), true);
  ctl.submitCode(second.id, '4/0AbCd');
  await until(() => second.state === 'done', 'the sign-in to end');
  assert.equal(ctl.email, 'test@example.com');
  // It is here now: no installer, and the first answer has the link.
  await ctl.logout();
  const again = await ctl.startLogin();
  assert.deepEqual([again.state, again.installing, again.url], ['waiting', undefined, URL_TEXT]);
  ctl.cancelLogin(again.id);
  assert.equal(installs().length, 1);
  // The dialog closed while it installs: the installer finishes, and the program is there for the next time.
  fs.rmSync(path.join(target, 'agy'));
  const left = await ctl.startLogin();
  assert.equal(left.installing, true);
  ctl.cancelLogin(left.id);
  await installAgy();
  await new Promise((r) => setTimeout(r, 100));
  assert.deepEqual([left.state, left.url, agyInstalled(), installs().length], ['cancelled', undefined, true, 2]);
  // It cannot be downloaded, stops halfway, or ends without the program: the sign-in fails, says why, and says that it was the installer.
  fs.rmSync(path.join(target, 'agy'));
  for (const [script, why] of [
    ["echo 'curl: (22) The requested URL returned error: 404' >&2; exit 22", /^Google’s installer did not finish: curl: \(22\) The requested URL returned error: 404$/],
    [`printf '%s\\n' 'echo "✓ Platform detected"; echo "Write Error: Permission denied." >&2; exit 1'`, /^Google’s installer did not finish: Write Error: Permission denied$/],
    [`printf '%s\\n' 'true'`, /^Google’s installer did not finish: the program is not where it puts it$/],
  ] as const) {
    curl(script);
    const f = await ctl.startLogin();
    await until(() => f.state === 'failed', 'the installer to fail');
    assert.match(f.error!, why);
    assert.equal(f.installing, true, 'it was the installer');
  }
  // A program that is there but whose sign-in fails is no installer's fault.
  curl(works);
  setMode('early');
  const early = await ctl.startLogin();
  await until(() => early.state === 'failed', 'the sign-in to fail');
  assert.deepEqual([early.error, early.installing], ['Error: could not reach Google', undefined]);
  setMode('');
  ctl.off('flow', onFlow);
}
env.PATH = `${bin}${path.delimiter}${realPath}`;
assert.equal(agyInstalled(), true, 'the made-up agy is found');
env.PATH = realPath;

console.log('antigravity-test: all passed');
