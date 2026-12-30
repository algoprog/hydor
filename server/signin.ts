// Accounts found signed out when the app needed them, and the prompts to sign in to them again. A helper call on
// Automatic (oneshot.ts) or a session's turn (sessions.ts) that a program turns away for its sign-in ("Not logged in ·
// Please run /login", "401 Unauthorized") marks the account signed out: helper calls pass over it for a while, and a
// session moves to another account with usage left (Switch accounts at a limit). Only when nothing else could do the
// work (no other account of the program, and for background work none of Custom's models either) is the user asked to
// sign in again: a prompt on every page, and a banner in a session it stopped, until the account is signed in again
// or they choose Not now. A sign-in (the prompt's own button, Settings → Agents → Accounts, or the program's own login
// in a terminal, noticed at the next call that gets through) clears it, and the sessions it stopped continue.
// A maker may also ask for a signed-in account to be verified (Google's account check, on Antigravity CLI): the same
// prompt then links to the maker's page (needVerify), and the sessions it stopped continue once a reading says the
// account works again (markVerified). Both say whether the person's own action fixed the account (byPerson): an
// Antigravity CLI session continues by itself only then, and otherwise waits for their message.
// A Claude sign-in that is about to end by itself, or has, is asked about whether anything needs it or not
// (signin-ends.ts): those reminders join the prompts here (showReminders).
import type { AccountAgent, ServerEvent, SignInNeed } from '../shared/types.ts';
import { ownAccountName } from '../shared/account-agents.ts';

/** How long a signed-out account is passed over before it is tried again (a sign-in made outside the app shows then). */
export const SIGNED_OUT_MS = 15 * 60_000;
/** How long Not now hides the prompt on every page. */
export const NOT_NOW_MS = 60 * 60_000;

/**
 * Whether a program's refusal is about its sign-in: Claude Code's "Not logged in · Please run /login" or "Failed to
 * authenticate. API Error: 401 …", Codex's "401 Unauthorized: Missing bearer …" or its turn error "unauthorized",
 * Grok Build's "not authenticated", Antigravity CLI's "Please sign in to view available models", "Authentication required" or
 * "stored credentials are expired or revoked".
 */
export function signedOutText(agent: AccountAgent, text: string): boolean {
  if (!text) return false;
  if (agent === 'claude')
    return /not logged in|please run \/login|failed to authenticate|invalid api key|oauth (?:access )?token (?:is invalid|has expired|expired|(?:has been |was )?revoked)|authentication_error|\b401\b/i.test(text);
  if (agent === 'codex') return /\b401\b|unauthori[sz]ed|not (?:logged|signed) in|(?:log|sign) ?in again|please (?:log|sign) ?in|refresh[_ ]token|token (?:has )?expired|missing bearer/i.test(text);
  if (agent === 'antigravity')
    return /please sign in|sign in to view|authentication (?:required|expired)|not (?:authenticated|logged|signed) (?:in|into)|log back in|credentials (?:are |have )?(?:expired|revoked)|expired or revoked|\b401\b|unauthori[sz]ed/i.test(text);
  return /not (?:authenticated|logged in|signed in)|\b401\b|unauthori[sz]ed/i.test(text);
}

const keyOf = (agent: AccountAgent, account?: string | null) => `${agent}:${account ?? ''}`;

/** Signed-out marks: when each was found, and what the program said. */
const out = new Map<string, { at: number; detail?: string }>();
/** What each account's program said last of its sign-in, when asked without a model's turn (its status, its usage). */
const said = new Map<string, boolean>();
/** The prompts, by account. */
const needs = new Map<string, SignInNeed>();
/** `byPerson`: the person's own doing fixed the account (a sign-in they finished, Check again on the prompt); false when Hydor only noticed. */
type SignedIn = (agent: AccountAgent, account: string | undefined, sessions: string[], byPerson: boolean) => void;
const listeners = new Set<SignedIn>();
const verified = new Set<SignedIn>();

let send: (e: ServerEvent) => void = () => {};
let nameOf: (agent: AccountAgent, account: string | undefined) => string = (agent, account) => (account ? 'an added account' : ownAccountName(agent));
let signedInBefore: (agent: AccountAgent) => boolean = () => true;

/** The server's broadcast, how accounts are named, and which programs were ever signed in here (index.ts). */
export function initSignIn(o: { broadcast: (e: ServerEvent) => void; nameOf: (agent: AccountAgent, account: string | undefined) => string; signedInBefore?: (agent: AccountAgent) => boolean }) {
  send = o.broadcast;
  nameOf = o.nameOf;
  signedInBefore = o.signedInBefore ?? (() => true);
}

const tell = () => send({ t: 'signin', needs: signInNeeds() });

/** Sign-ins that end by themselves (signin-ends.ts): what they add to the prompts, and what they hear of the accounts. */
export interface Reminders {
  /** The ones to show, as prompts with no session and no background work. */
  list: () => SignInNeed[];
  /** The account was found signed out: by a call it turned away, or by what its program says of it. */
  foundOut: (agent: AccountAgent, account: string | undefined) => void;
  /** The account is signed in again: true when a reminder went with that. */
  signedIn: (agent: AccountAgent, account: string | undefined, byPerson: boolean) => boolean;
  /** Not now on the account's prompt: true when there was a reminder. */
  notNow: (agent: AccountAgent, account: string | undefined) => boolean;
}
let reminders: Reminders | null = null;

/** The reminders join the prompts from now on; `changed` tells every page once they differ. */
export function showReminders(r: Reminders | null): { changed: () => void } {
  reminders = r;
  return { changed: tell };
}

/** The program turned the account away for its sign-in: it is passed over for a while. */
export function markSignedOut(agent: AccountAgent, account: string | undefined, detail?: string) {
  const known = isSignedOut(agent, account);
  out.set(keyOf(agent, account), { at: Date.now(), ...(detail ? { detail: detail.slice(0, 300) } : {}) });
  if (!known) reminders?.foundOut(agent, account);
}

/**
 * An account's program said whether it is signed in (its status, or its usage reading). One that says it is not is passed
 * over until it says otherwise. One that says it is, after saying it was not, was signed in outside the app: its mark and
 * its prompt go, as after a sign-in here. (A revoked sign-in still looks signed in on this computer, so a reading alone
 * does not take away the mark of a refusal.)
 */
export function noteSignIn(agent: AccountAgent, account: string | undefined, signedIn: boolean) {
  const k = keyOf(agent, account);
  const was = said.get(k);
  said.set(k, signedIn);
  if (signedIn && was === false) markSignedIn(agent, account);
  if (!signedIn && was !== false) reminders?.foundOut(agent, account);
}

/** Whether the account is signed out: its program said so when last asked, or turned it away lately (SIGNED_OUT_MS). Nothing is started on it. */
export function isSignedOut(agent: AccountAgent, account: string | undefined): boolean {
  if (said.get(keyOf(agent, account)) === false) return true;
  const o = out.get(keyOf(agent, account));
  if (!o) return false;
  if (Date.now() - o.at < SIGNED_OUT_MS) return true;
  out.delete(keyOf(agent, account));
  return false;
}

/** Every account marked signed out lately, or that a prompt asks to sign in to. */
export function signedOutAccounts(): { agent: AccountAgent; account: string | undefined }[] {
  // (A prompt to verify an account is not one to sign in to it: that account is signed in.)
  const keys = new Set([...[...out.keys()].filter((k) => isSignedOut(...split(k))), ...[...needs].filter(([, n]) => !n.verify).map(([k]) => k)]);
  return [...keys].map((k) => {
    const [agent, account] = split(k);
    return { agent, account };
  });
}

function split(k: string): [AccountAgent, string | undefined] {
  const i = k.indexOf(':');
  return [k.slice(0, i) as AccountAgent, k.slice(i + 1) || undefined];
}

/**
 * The account is signed in again (a call on it got through, or its status says so): its mark and its prompt go (a
 * prompt to verify it too: a new sign-in may be another account), and the listeners hear which sessions it had stopped.
 * Nothing happens for an account that was neither. `byPerson`: the person finished a sign-in (not only noticed).
 */
export function markSignedIn(agent: AccountAgent, account: string | undefined, o: { byPerson?: boolean } = {}) {
  const k = keyOf(agent, account);
  if (said.get(k) === false) said.set(k, true);
  const had = out.delete(k);
  const need = needs.get(k);
  needs.delete(k);
  const reminded = !!reminders?.signedIn(agent, account, !!o.byPerson);
  if (need || reminded) tell();
  if (had || need) for (const f of listeners) f(agent, account, need?.sessions ?? [], !!o.byPerson);
}

/** Hears each account signed in again, with the sessions its sign-out stopped (sessions.ts continues them). */
export function onSignedIn(f: SignedIn): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

/**
 * Nothing else could do the work: asks the user to sign in to the account again. `session`: a session it stopped (it
 * continues once the account is signed in); else background work needed it, `task` saying what when known. Not now
 * keeps the prompt on every page hidden for background work; a session it stops shows it again.
 */
export function needSignIn(n: { agent: AccountAgent; account?: string; session?: string; task?: string }) {
  const k = keyOf(n.agent, n.account);
  markSignedOut(n.agent, n.account);
  const was = needs.get(k);
  const sessions = [...new Set([...(was?.sessions ?? []), ...(n.session ? [n.session] : [])])];
  const hiddenUntil = n.session ? undefined : was?.hiddenUntil;
  const task = n.session ? was?.task : (n.task ?? was?.task);
  needs.set(k, {
    agent: n.agent,
    ...(n.account ? { account: n.account } : {}),
    name: nameOf(n.agent, n.account),
    background: !!was?.background || !n.session,
    ...(task ? { task } : {}),
    sessions,
    at: Date.now(),
    ...(hiddenUntil && hiddenUntil > Date.now() ? { hiddenUntil } : {}),
    ...(signedInBefore(n.agent) ? {} : { first: true }),
  });
  tell();
}

/**
 * The maker asks for the account, signed in, to be verified at `url` before its program works again: a prompt like the one
 * to sign in, with that page on it. `session`: a session it stopped (it continues once the account is verified). A prompt
 * to sign in to the same account wins over it: the session then waits for the sign-in. Without a session it only brings a
 * prompt's link up to date, or raises one for background work.
 */
export function needVerify(n: { agent: AccountAgent; account?: string; session?: string; url: string }) {
  const k = keyOf(n.agent, n.account);
  const was = needs.get(k);
  const sessions = [...new Set([...(was?.sessions ?? []), ...(n.session ? [n.session] : [])])];
  const hiddenUntil = n.session ? undefined : was?.hiddenUntil;
  if (was && !was.verify) needs.set(k, { ...was, sessions, hiddenUntil, ...(n.session ? { at: Date.now() } : {}) });
  else
    needs.set(k, {
      agent: n.agent,
      ...(n.account ? { account: n.account } : {}),
      name: nameOf(n.agent, n.account),
      background: was ? was.background : !n.session,
      sessions,
      at: was && !n.session ? was.at : Date.now(),
      ...(hiddenUntil && hiddenUntil > Date.now() ? { hiddenUntil } : {}),
      verify: n.url,
    });
  tell();
}

/** The prompt to verify an account, when there is one. */
export function verifyNeed(agent: AccountAgent, account: string | undefined): SignInNeed | undefined {
  const n = needs.get(keyOf(agent, account));
  return n?.verify ? n : undefined;
}

/**
 * The account works again after the maker asked for it to be verified: that prompt goes, and the listeners of onVerified
 * hear which sessions it had stopped. Nothing happens without one (a prompt to sign in stays). `byPerson`: the reading
 * that says so is one the person asked for on the prompt (Check again).
 */
export function markVerified(agent: AccountAgent, account: string | undefined, o: { byPerson?: boolean } = {}) {
  const need = verifyNeed(agent, account);
  if (!need) return;
  needs.delete(keyOf(agent, account));
  tell();
  for (const f of verified) f(agent, account, need.sessions, !!o.byPerson);
}

/** Hears each account verified, with the sessions the check stopped (sessions.ts continues them). */
export function onVerified(f: SignedIn): () => void {
  verified.add(f);
  return () => verified.delete(f);
}

/** A session no longer waits on its account's sign-in (it moved to another account, was deleted, or you sent it on). */
export function dropSignInSession(session: string) {
  let changed = false;
  for (const [k, n] of needs) {
    if (!n.sessions.includes(session)) continue;
    const sessions = n.sessions.filter((s) => s !== session);
    if (!sessions.length && !n.background) needs.delete(k);
    else needs.set(k, { ...n, sessions });
    changed = true;
  }
  if (changed) tell();
}

/**
 * Background work got done (an account or one of Custom's models answered): the prompts it raised go, as nothing waits
 * on them now; one a session it stopped raised stays for that session.
 */
export function backgroundDone() {
  let changed = false;
  for (const [k, n] of needs) {
    if (!n.background) continue;
    if (n.sessions.length) {
      const { task: _task, ...rest } = n;
      needs.set(k, { ...rest, background: false });
    } else needs.delete(k);
    changed = true;
  }
  if (changed) tell();
}

/** Not now: the prompt on every page stays hidden for an hour (a session it stops shows it again); a reminder for a day. */
export function dismissSignIn(agent: AccountAgent, account: string | undefined) {
  const n = needs.get(keyOf(agent, account));
  if (n) needs.set(keyOf(agent, account), { ...n, hiddenUntil: Date.now() + NOT_NOW_MS });
  const reminded = !!reminders?.notNow(agent, account);
  if (n || reminded) tell();
}

/**
 * The prompts, the newest first, one for each account. A prompt that a session or background work raised says why the sign-in
 * ended when that is known, and wins over the reminder; one to verify the account stays as it is.
 */
export function signInNeeds(): SignInNeed[] {
  const all = new Map(needs);
  for (const r of reminders?.list() ?? []) {
    const k = keyOf(r.agent, r.account);
    const n = needs.get(k);
    if (!n) all.set(k, r);
    else if (r.ended && !n.verify) all.set(k, { ...n, ended: r.ended, ...(r.email ? { email: r.email } : {}) });
  }
  return [...all.values()].sort((a, b) => b.at - a.at);
}

/** For tests: forgets every mark and prompt. */
export function resetSignIn() {
  out.clear();
  said.clear();
  needs.clear();
  listeners.clear();
  verified.clear();
  reminders = null;
}

/** The account as people know it (an added one's name, the program's own by its email when known), as the prompt names it. */
export const accountLabel = (agent: AccountAgent, account: string | undefined): string => nameOf(agent, account);
