// Checks for Claude sign-ins that end by themselves (signin-ends.ts): the card and the notification before one ends and once it
// has, what Not now does, what is asked about and what is not (an account signed out on purpose, a reading that fails or is
// wrong for a moment), how they join the prompts of signin.ts, and how often the accounts are read. Also what Claude Code's
// control says of a sign-in (agents/control.ts), with a small made-up `claude` in its place: its end, that it ended by itself,
// the email filled in when the same account signs in again, and that a slow check is not cut off. Build and run with a scratch
// data folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/signin-ends-test.ts
//   DATA_DIR=/tmp/hydor-test-signin-ends node dist/dev/signin-ends-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AccountStatus, LoginFlow, ServerEvent } from '../shared/types.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-signin-ends-test-'));
// A made-up Claude Code: `auth status` prints status.json of its config folder (after a wait it names), `auth login` notes how it was
// asked, shows a link and signs in as whoever the pasted code says.
const claudeBin = path.join(tmp, 'claude');
fs.writeFileSync(
  claudeBin,
  `#!/usr/bin/env node
const fs = require('fs'), path = require('path');
const dir = process.env.CLAUDE_CONFIG_DIR;
const a = process.argv.slice(2);
if (a[1] === 'status') {
  const wait = Number(process.env.FAKE_WAIT || 0);
  setTimeout(() => {
    if (wait) fs.writeFileSync(path.join(dir, 'renewed'), 'yes');
    const s = fs.readFileSync(path.join(dir, 'status.json'), 'utf8');
    process.stdout.write(s);
    process.exit(JSON.parse(s).loggedIn ? 0 : 1);
  }, wait);
} else if (a[1] === 'login') {
  fs.writeFileSync(path.join(dir, 'asked.json'), JSON.stringify(a));
  console.log('Visit: https://claude.example/oauth/authorize?x=1');
  process.stdin.on('data', (d) => {
    const email = String(d).trim();
    if (!email) return;
    fs.writeFileSync(path.join(dir, '.claude.json'), JSON.stringify({ oauthAccount: { emailAddress: email } }));
    process.exit(0);
  });
} else process.exit(1);
`,
  { mode: 0o755 },
);
process.env.CLAUDE_BIN = claudeBin;
process.env.CUDA_VISIBLE_DEVICES = '';

const { openDb } = await import('./db.ts');
const signin = await import('./signin.ts');
const ends = await import('./signin-ends.ts');
const { DAY_MS: DAY, daysLeft, endsText } = await import('../shared/signin-end.ts');
const { ClaudeControl, execWaits, loginEmail, publicFlow } = await import('./agents/control.ts');
const { paths } = await import('./config.ts');
// Where the programs are asked from: the app makes it when it starts.
fs.mkdirSync(paths.probe, { recursive: true });

const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Waits for something to come true, a second or so at most. */
const until = async (what: string, ok: () => boolean) => {
  for (let i = 0; i < 150 && !ok(); i++) await sleep(10);
  assert.ok(ok(), what);
};

const HOUR = 3600_000;
const T0 = Date.parse('2026-12-01T11:00:00Z');
let now = T0;
Date.now = () => now;

const usual = { ...ends.endWaits };
let nth = 0;

/** The app as it starts: two added accounts besides the program's own, each saying of its sign-in what \`says\` holds. */
function start(o: { db?: ReturnType<typeof openDb>; accounts?: (string | undefined)[]; waits?: Partial<typeof ends.endWaits> } = {}) {
  signin.resetSignIn();
  // No reading by itself unless a test wants them: what is asked of the module is what is checked.
  Object.assign(ends.endWaits, usual, { tick: 1e9, first: 1e9, recheck: 5, gather: 5 }, o.waits);
  const db = o.db ?? openDb(path.join(tmp, `test-${++nth}.db`));
  const events: ServerEvent[] = [];
  const notices: { title: string; body: string }[] = [];
  const asked: string[] = [];
  const names: Record<string, string> = { '': 'me@example.com', work: 'Work', uni: 'University' };
  const says: Record<string, AccountStatus> = {};
  const accounts = o.accounts ?? [undefined, 'work', 'uni'];
  signin.initSignIn({ broadcast: (e) => events.push(e), nameOf: (_, account) => names[account ?? ''] ?? 'unknown' });
  const stop = ends.initSignInEnds({
    db,
    accounts: () => accounts,
    status: async (account) => {
      asked.push(account ?? 'own');
      return says[account ?? ''] ?? { agent: 'claude', loggedIn: false };
    },
    nameOf: (account) => names[account ?? ''] ?? 'unknown',
    notify: (n) => notices.push(ends.endNotice(n, (s) => s, now)),
  });
  return { db, events, notices, asked, says, accounts, stop, card: (account?: string) => signin.signInNeeds().find((n) => n.agent === 'claude' && (n.account ?? undefined) === account) };
}
const inAs = (email: string, endsAt?: number): AccountStatus => ({ agent: 'claude', loggedIn: true, email, plan: 'max', method: 'claude.ai', ...(endsAt ? { endsAt } : {}) });
const over = (email: string, ended: 'limit' | 'other' = 'limit'): AccountStatus => ({ agent: 'claude', loggedIn: false, email, ended });
const signedOut: AccountStatus = { agent: 'claude', loggedIn: false };

// ---- the words -----------------------------------------------------------------------------------------

test('how long is left is said as days, and never later than it can be', () => {
  const at = (days: number) => endsText(T0 + days * DAY, T0);
  assert.equal(at(5), 'Its sign-in ends in 2 to 5 days.');
  assert.equal(at(4.9), 'Its sign-in ends in 2 to 5 days.', 'an hour or two after the card comes too');
  assert.equal(at(4.2), 'Its sign-in ends in 1 to 5 days.');
  assert.equal(at(3.5), 'Its sign-in ends within 4 days.', 'it can end later today');
  assert.equal(at(2), 'Its sign-in ends within 2 days.');
  assert.equal(at(0.5), 'Its sign-in ends within a day.');
  assert.equal(at(0), 'Its sign-in ends any moment now.');
  assert.equal(at(-1), 'Its sign-in ends any moment now.');
  assert.deepEqual(daysLeft(T0 + 28 * DAY, T0), { from: 25, to: 28 });
});

test('a notification names the account, and says when and why', () => {
  const tr = (s: string) => s;
  assert.deepEqual(ends.endNotice({ kind: 'soon', accounts: [{ name: 'Work', endsAt: T0 + 5 * DAY }] }, tr, T0), {
    title: 'Claude account “Work” signs out soon',
    body: 'Its sign-in ends in 2 to 5 days. Sign in again in Settings → Agents → Accounts.',
  });
  assert.deepEqual(ends.endNotice({ kind: 'ended', accounts: [{ name: 'Work', why: 'limit' }] }, tr, T0), {
    title: 'Claude account “Work” is signed out',
    body: 'Claude ends each sign-in after about four weeks. Sign in again in Settings → Agents → Accounts.',
  });
  assert.equal(ends.endNotice({ kind: 'ended', accounts: [{ name: 'Work', why: 'other' }] }, tr, T0).body, 'Sign in again in Settings → Agents → Accounts.', 'no reason made up');
  assert.deepEqual(ends.endNotice({ kind: 'soon', accounts: [{ name: 'Work' }, { name: 'University' }] }, tr, T0), {
    title: '2 Claude accounts sign out soon',
    body: '“Work”, “University”. Sign in again in Settings → Agents → Accounts.',
  });
});

// ---- before it ends ------------------------------------------------------------------------------------

test('a sign-in that ends in weeks asks nothing; five days before, a card and one notification', async () => {
  now = T0;
  const a = start();
  const endsAt = T0 + 28 * DAY;
  ends.noteStatus('work', inAs('alex@work.example', endsAt));
  assert.equal(a.card('work'), undefined);
  now = endsAt - 5 * DAY - HOUR;
  ends.noteStatus('work', inAs('alex@work.example', endsAt));
  assert.equal(a.card('work'), undefined, 'not yet');
  now = endsAt - 5 * DAY + HOUR;
  ends.noteStatus('work', inAs('alex@work.example', endsAt));
  assert.deepEqual(a.card('work'), { agent: 'claude', account: 'work', name: 'Work', background: false, sessions: [], at: now, email: 'alex@work.example', endsAt });
  assert.equal(a.events.at(-1)?.t, 'signin', 'every page is told');
  assert.equal(signin.isSignedOut('claude', 'work'), false, 'it is signed in: sessions still run on it');
  assert.deepEqual(signin.signedOutAccounts(), []);
  await until('one notification', () => a.notices.length === 1);
  assert.equal(a.notices[0].title, 'Claude account “Work” signs out soon');
  // Read again, or the app started again: the same card, no other notification.
  ends.noteStatus('work', inAs('alex@work.example', endsAt + 5000));
  a.stop();
  const b = start({ db: a.db });
  assert.equal(b.card('work'), undefined, 'nothing until the account was read: it may have been signed in again meanwhile');
  now += HOUR;
  ends.noteStatus('work', inAs('alex@work.example', endsAt));
  assert.equal(b.card('work')?.endsAt, endsAt);
  await sleep(30);
  assert.deepEqual([a.notices.length, b.notices.length], [1, 0]);
  b.stop();
});

test('Not now hides it for a day; a call that gets through does not end it; signing in again does', async () => {
  now = T0;
  const a = start();
  const endsAt = T0 + 4.5 * DAY;
  ends.noteStatus('work', inAs('alex@work.example', endsAt));
  signin.dismissSignIn('claude', 'work');
  assert.equal(a.card('work')?.hiddenUntil, T0 + DAY);
  now = T0 + DAY + 1;
  assert.equal(a.card('work')?.hiddenUntil, undefined, 'back the next day');
  signin.dismissSignIn('claude', 'work');
  assert.equal(a.card('work')?.hiddenUntil, now + DAY, 'as often as it takes: it has not ended yet');
  now += DAY + 1;
  signin.markSignedIn('claude', 'work');
  assert.ok(a.card('work'), 'the helper got an answer from it: the same sign-in still');
  // Signed in again here: its status says when the new one ends.
  a.says.work = inAs('alex@work.example', now + 28 * DAY);
  signin.markSignedIn('claude', 'work', { byPerson: true });
  await until('the card goes once its status is read', () => !a.card('work'));
  // The next one ends too, and is asked about anew.
  now += 24 * DAY;
  ends.noteStatus('work', a.says.work);
  assert.ok(a.card('work'));
  assert.equal(a.card('work')?.hiddenUntil, undefined);
  await until('and told anew', () => a.notices.length === 2);
  a.stop();
});

test('several found together share a notification, and one signed in again meanwhile is left out', async () => {
  now = T0;
  const a = start({ waits: { gather: 40 } });
  ends.noteStatus('work', inAs('alex@work.example', T0 + 4 * DAY));
  ends.noteStatus('uni', inAs('alex@university.example', T0 + 4 * DAY));
  ends.noteStatus(undefined, inAs('me@example.com', T0 + 4 * DAY));
  ends.noteStatus('uni', inAs('alex@university.example', T0 + 28 * DAY));
  await until('told', () => a.notices.length > 0);
  assert.deepEqual(a.notices.map((n) => [n.title, n.body]), [['2 Claude accounts sign out soon', '“Work”, “me@example.com”. Sign in again in Settings → Agents → Accounts.']]);
  assert.deepEqual([a.card(undefined)?.name, a.card(undefined)?.email], ['me@example.com', 'me@example.com'], 'its own sign-in is named by its email');
  a.stop();
});

// ---- once it has ended ---------------------------------------------------------------------------------

test('ended by the time limit: said at once, with why, though other accounts carry on; two Not nows and it stops', async () => {
  now = T0;
  const a = start();
  ends.noteStatus('work', inAs('alex@work.example', T0 + 28 * DAY));
  ends.noteStatus('uni', inAs('alex@university.example', T0 + 28 * DAY));
  now = T0 + 26 * DAY;
  // A usage reading finds it signed out: its status is read, and says why.
  a.says.work = over('alex@work.example');
  signin.noteSignIn('claude', 'work', false);
  await until('the card is up', () => !!a.card('work'));
  assert.deepEqual(a.card('work'), { agent: 'claude', account: 'work', name: 'Work', background: false, sessions: [], at: now, email: 'alex@work.example', ended: 'limit' });
  assert.equal(a.card('uni'), undefined);
  await until('told', () => a.notices.length === 1);
  assert.equal(a.notices[0].title, 'Claude account “Work” is signed out');
  signin.dismissSignIn('claude', 'work');
  assert.equal(a.card('work')?.hiddenUntil, now + DAY);
  now += DAY + 1;
  ends.noteStatus('work', over('alex@work.example'));
  assert.equal(a.card('work')?.hiddenUntil, undefined, 'back a day later');
  signin.dismissSignIn('claude', 'work');
  assert.equal(a.card('work'), undefined, 'a second Not now: no more');
  now += 30 * DAY;
  ends.noteStatus('work', over('alex@work.example'));
  assert.equal(a.card('work'), undefined);
  a.stop();
  const b = start({ db: a.db });
  ends.noteStatus('work', over('alex@work.example'));
  assert.equal(b.card('work'), undefined, 'nor after the app starts again');
  // A session it stops still asks (signin.ts), and says why.
  signin.needSignIn({ agent: 'claude', account: 'work', session: 'claude:s1' });
  assert.deepEqual(b.card('work')?.sessions, ['claude:s1']);
  await sleep(30);
  assert.deepEqual([a.notices.length, b.notices.length], [1, 0]);
  b.stop();
});

test('signed in again after it ended: the card goes at once, and the next sign-in is followed', async () => {
  now = T0;
  const a = start();
  ends.noteStatus('work', inAs('alex@work.example', T0 + DAY));
  now = T0 + DAY;
  ends.noteStatus('work', over('alex@work.example'));
  assert.equal(a.card('work')?.ended, 'limit');
  a.says.work = inAs('alex@work.example', now + 28 * DAY);
  signin.markSignedIn('claude', 'work', { byPerson: true });
  assert.equal(a.card('work'), undefined);
  assert.equal((a.events.at(-1) as Extract<ServerEvent, { t: 'signin' }>).needs.length, 0, 'the pages hear it goes');
  await until('its status is read', () => a.asked.includes('work'));
  now += 24 * DAY;
  ends.noteStatus('work', a.says.work);
  assert.equal(a.card('work')?.endsAt, a.says.work.endsAt);
  a.stop();
});

test('ended without a reason: a second reading has to agree, sooner when its time had come', async () => {
  now = T0;
  const a = start({ waits: { unsure: 60, sure: 20 } });
  ends.noteStatus('work', inAs('alex@work.example', T0 + 28 * DAY));
  // Weeks early: a Mac's locked Keychain, say. The second reading says it is signed in: nothing was ever said.
  a.says.work = inAs('alex@work.example', T0 + 28 * DAY);
  now += HOUR;
  ends.noteStatus('work', over('alex@work.example', 'other'));
  assert.equal(a.card('work'), undefined, 'in doubt');
  await until('read again', () => a.asked.length === 1);
  assert.equal(a.card('work'), undefined);
  // It still says so after the wait: it did end, for a reason that is not known.
  a.says.work = over('alex@work.example', 'other');
  ends.noteStatus('work', a.says.work);
  assert.equal(a.card('work'), undefined, 'in doubt anew');
  now += 60;
  await until('said once the second reading agrees', () => a.card('work')?.ended === 'other');
  await until('told', () => a.notices.length === 1);
  assert.equal(a.notices[0].body, 'Sign in again in Settings → Agents → Accounts.');
  // In the days in which it can end, it is its time limit, also when Claude Code does not say so.
  ends.noteStatus('uni', inAs('alex@university.example', now + 2 * DAY));
  a.says.uni = over('alex@university.example', 'other');
  ends.noteStatus('uni', a.says.uni);
  now += 20;
  await until('sooner', () => a.card('uni')?.ended === 'limit');
  a.stop();
});

test('signed out on purpose, never signed in, removed, or a check that failed: nothing is asked', async () => {
  now = T0;
  const a = start();
  // With `claude auth logout` in a terminal: Claude Code forgets whose it was.
  ends.noteStatus('work', inAs('alex@work.example', T0 + 4 * DAY));
  assert.ok(a.card('work'));
  ends.noteStatus('work', signedOut);
  assert.equal(a.card('work'), undefined);
  // Here: also if Claude Code still said whose it was.
  ends.noteStatus('work', inAs('alex@work.example', T0 + 4 * DAY));
  ends.signedOutHere('work');
  assert.equal(a.card('work'), undefined);
  ends.noteStatus('work', over('alex@work.example'));
  assert.equal(a.card('work'), undefined, 'the person signed it out');
  ends.noteStatus('work', inAs('alex@work.example', T0 + 28 * DAY));
  now = T0 + 28 * DAY;
  ends.noteStatus('work', over('alex@work.example'));
  assert.equal(a.card('work')?.ended, 'limit', 'signed in again since, it is followed again');
  // Removed: its card goes with it.
  ends.forgetSignInEnd('work');
  assert.equal(a.card('work'), undefined);
  ends.noteStatus('uni', signedOut);
  ends.noteStatus('uni', { agent: 'claude', loggedIn: false, error: 'Claude Code did not answer in time (timed out)', email: 'x@y.example', ended: 'limit' });
  ends.noteStatus('uni', { agent: 'codex', loggedIn: false, email: 'x@y.example', ended: 'limit' });
  assert.deepEqual(signin.signInNeeds(), []);
  a.stop();
});

test('one that had ended before the app first saw it: a card, no notification, and one Not now is enough', async () => {
  now = T0;
  const a = start();
  ends.noteStatus('uni', over('alex@university.example'));
  assert.equal(a.card('uni')?.ended, 'limit');
  await sleep(30);
  assert.equal(a.notices.length, 0, 'old news');
  signin.dismissSignIn('claude', 'uni');
  assert.equal(a.card('uni'), undefined);
  a.stop();
});

// ---- together with the prompts of signin.ts --------------------------------------------------------------

test('a session it stopped joins the card, which says why; the session moves on, and Not now still holds', () => {
  now = T0;
  const a = start();
  ends.noteStatus('work', inAs('alex@work.example', T0 + DAY));
  ends.noteStatus('work', over('alex@work.example'));
  signin.needSignIn({ agent: 'claude', account: 'work', session: 'claude:s1' });
  assert.equal(signin.signInNeeds().length, 1, 'one card for the account');
  assert.deepEqual([a.card('work')?.sessions, a.card('work')?.ended, a.card('work')?.email], [['claude:s1'], 'limit', 'alex@work.example']);
  signin.dismissSignIn('claude', 'work');
  assert.equal(a.card('work')?.hiddenUntil, now + signin.NOT_NOW_MS, 'a session waits for it: an hour');
  signin.dropSignInSession('claude:s1');
  assert.deepEqual([a.card('work')?.sessions, a.card('work')?.hiddenUntil], [[], now + DAY], 'nothing waits for it: a day');
  // An account that ends soon and is turned away is signed out as far as the app knows: it does not say "ends soon".
  ends.noteStatus('uni', inAs('alex@university.example', T0 + 2 * DAY));
  signin.needSignIn({ agent: 'claude', account: 'uni', task: 'titles' });
  assert.equal(a.card('uni')?.endsAt, undefined);
  assert.equal(a.card('uni')?.task, 'titles');
  // Other programs' prompts are as before.
  signin.needSignIn({ agent: 'codex', session: 'codex:s2' });
  signin.dismissSignIn('codex', undefined);
  assert.equal(signin.signInNeeds().find((n) => n.agent === 'codex')?.hiddenUntil, now + signin.NOT_NOW_MS);
  a.stop();
});

// ---- how often the accounts are read ---------------------------------------------------------------------

test('accounts are read when the app starts, then more often as their end comes nearer', async () => {
  now = T0;
  const a = start({ accounts: ['work'], waits: { first: 5, tick: 10 } });
  const reads = async (after: number) => {
    now += after;
    const n = a.asked.length;
    await sleep(60);
    return a.asked.length - n;
  };
  a.says.work = inAs('alex@work.example', T0 + 28 * DAY);
  assert.equal(await reads(0), 1, 'once, at the start');
  assert.equal(await reads(3 * HOUR), 0, 'its end is weeks away');
  assert.equal(await reads(3 * HOUR), 1);
  now = T0 + 23 * DAY - HOUR;
  await sleep(60);
  assert.equal(a.card('work'), undefined);
  assert.equal(await reads(HOUR + 1), 1, 'its reminder is due: read first');
  assert.ok(a.card('work'));
  assert.equal(await reads(HOUR / 2), 0);
  assert.equal(await reads(HOUR / 2), 1, 'every hour now');
  now = T0 + 25 * DAY + 1;
  await sleep(60);
  assert.equal(await reads(15 * 60_000), 1, 'it can end any time: every quarter of an hour');
  // No answer (Claude Code is not installed): not asked at every turn.
  a.says.work = { agent: 'claude', loggedIn: false, error: 'Claude Code is not installed yet' };
  assert.equal(await reads(15 * 60_000), 1);
  assert.equal(await reads(5 * 60_000), 0);
  assert.ok(a.card('work'), 'what was known stands');
  // Removed elsewhere: forgotten.
  a.accounts.length = 0;
  await sleep(40);
  assert.equal(a.card('work'), undefined);
  a.stop();
});

// ---- Claude Code's own words (agents/control.ts) -----------------------------------------------------------

const folder = (name: string, status: object, files: Record<string, object> = {}) => {
  const dir = path.join(tmp, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'status.json'), JSON.stringify(status));
  for (const [f, v] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), JSON.stringify(v));
  return dir;
};
const whose = (email: string) => ({ '.claude.json': { oauthAccount: { emailAddress: email } } });

test('a status says when the sign-in ends, and that one ended by itself', async () => {
  const status = (dir: string) => new ClaudeControl({ CLAUDE_CONFIG_DIR: dir }).account();
  const on = { loggedIn: true, authMethod: 'claude.ai', email: 'alex@work.example', subscriptionType: 'max', orgName: 'Work' };
  assert.deepEqual(await status(folder('in', { ...on, loginExpiresAt: '2027-01-22T14:58:40.926Z' }, whose('alex@work.example'))), {
    agent: 'claude',
    loggedIn: true,
    email: 'alex@work.example',
    plan: 'max',
    method: 'claude.ai',
    detail: 'Work',
    endsAt: Date.parse('2027-01-22T14:58:40.926Z'),
  });
  assert.equal('endsAt' in (await status(folder('older', on))), false, 'an older Claude Code, or an API key: no date');
  const off = { loggedIn: false, authMethod: 'none', loginExpiresAt: null };
  assert.deepEqual(await status(folder('limit', off, { ...whose('alex@work.example'), '.credentials.json': { claudeAiOauth: { accessToken: '', refreshToken: '', expiresAt: 0, loginEnded: 'time_limit' } } })), {
    agent: 'claude',
    loggedIn: false,
    email: 'alex@work.example',
    ended: 'limit',
  });
  assert.equal((await status(folder('other', off, whose('alex@work.example')))).ended, 'other');
  const out = await status(folder('out', off, { '.claude.json': {} }));
  assert.deepEqual([out.loggedIn, out.ended, out.email], [false, undefined, undefined], 'signed out on purpose');
});

test('the same account again: its email is filled in, and another one is noticed', async () => {
  const dir = folder('again', { loggedIn: false }, whose('alex@work.example'));
  const c = new ClaudeControl({ CLAUDE_CONFIG_DIR: dir });
  const asked = () => JSON.parse(fs.readFileSync(path.join(dir, 'asked.json'), 'utf8')) as string[];
  const signInAs = async (email: string, again: boolean): Promise<LoginFlow> => {
    const f = await c.startLogin('claudeai', { again });
    await until('the link', () => !!f.url);
    c.submitCode(f.id, email);
    await until('signed in', () => f.state === 'done');
    return publicFlow(f);
  };
  let f = await signInAs('Alex@Work.example', true);
  assert.deepEqual(asked(), ['auth', 'login', '--claudeai', '--email', 'alex@work.example']);
  assert.deepEqual([f.email, f.as], ['alex@work.example', undefined]);
  f = await signInAs('sam@home.example', true);
  assert.deepEqual([f.email, f.as], ['Alex@Work.example', 'sam@home.example'], 'the browser was signed in to another Claude account');
  f = await signInAs('alex@work.example', false);
  assert.deepEqual(asked(), ['auth', 'login', '--claudeai'], 'switching to another account: nothing filled in');
  assert.deepEqual([f.email, f.as], [undefined, undefined]);
  assert.equal(loginEmail('a.b+c_d@mail.example'), 'a.b+c_d@mail.example');
  for (const odd of ['--console', '-x@y.z', 'a b@c.d', 'a"&calc@c.d', '%PATH%@c.d', 'none', '', undefined, 7]) assert.equal(loginEmail(odd), undefined, String(odd));
});

test('a check that takes long is given up on, not cut off: Claude Code may be renewing the sign-in', async () => {
  const dir = folder('slow', { loggedIn: true });
  Object.assign(execWaits, { answer: 150, stop: 5000 });
  const s = await new ClaudeControl({ CLAUDE_CONFIG_DIR: dir, FAKE_WAIT: '600' }).account();
  assert.match(s.error ?? '', /timed out/);
  assert.equal(fs.existsSync(path.join(dir, 'renewed')), false);
  await until('it went on to the end', () => fs.existsSync(path.join(dir, 'renewed')));
  Object.assign(execWaits, { answer: 5000, stop: 300 });
  fs.rmSync(path.join(dir, 'renewed'));
  await new ClaudeControl({ CLAUDE_CONFIG_DIR: dir, FAKE_WAIT: '1500' }).account();
  await sleep(200);
  assert.equal(fs.existsSync(path.join(dir, 'renewed')), false, 'one that never ends is stopped in the end');
});

let passed = 0;
let failed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`✓ ${name}`);
  } catch (e) {
    failed++;
    console.error(`✗ ${name}\n${(e as Error).stack ?? e}`);
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${passed} passed${failed ? `, ${failed} failed` : ''}`);
process.exit(failed ? 1 : 0);
