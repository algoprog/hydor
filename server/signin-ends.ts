// Claude ends every sign-in about four weeks after it was made. Using it does not move the date and neither does renewing its
// token (Claude Code does that by itself): only signing in again does. Claude Code says when it ends (`claude auth status`:
// loginExpiresAt, the latest; it can be up to three days sooner). So that a sign-out is no surprise, each Claude account's date
// is followed here. From five days before it, a card on every page asks to sign in again, with one notification; once a
// sign-in has ended, another card and notification say so at once, also while other accounts carry the work on (signin.ts asks
// only when nothing else can). Not now brings a card back a day later; a second Not now on an account that is signed out, and
// it stops asking. An account someone signed out, here or with `claude auth logout`, is not asked about: Claude Code forgets
// whose it was then, so its status has no `ended`.
import { DAY_MS, EARLY_MS, endsSoon, endsText, SOON_MS } from '../shared/signin-end.ts';
import type { AccountAgent, AccountStatus, SignInEnd, SignInNeed } from '../shared/types.ts';
import { kvGet, kvSet, type DB } from './db.ts';
import { showReminders } from './signin.ts';

/** What is kept of an account's sign-in, across restarts: a card and its notification come once for each sign-in. */
interface Kept {
  /** The latest it ends, as Claude Code last said. */
  endsAt?: number;
  email?: string;
  /** Asked to sign in again before it ends, since when. */
  soon?: { at: number; hiddenUntil?: number };
  /** Found ended by itself: when, why, and how often the card still comes back after Not now (`quiet`: it does not ask any more). */
  ended?: { at: number; why: SignInEnd; hiddenUntil?: number; again: number; quiet?: true };
  /** Signed out here by the person: nothing is asked until it is signed in again. */
  left?: true;
}

/** What a notification is about: the accounts that end soon, or have ended, as people know them. */
export interface EndNotice {
  kind: 'soon' | 'ended';
  accounts: { name: string; endsAt?: number; why?: SignInEnd }[];
}

export interface EndDeps {
  db: DB;
  /** Claude's accounts: undefined for its own sign-in, then the added ones. */
  accounts: () => (string | undefined)[];
  /** One account's sign-in as Claude Code says it now. */
  status: (account: string | undefined) => Promise<AccountStatus>;
  nameOf: (account: string | undefined) => string;
  /** Tells the person where they are not looking at the app: their phone, the desktop app. */
  notify: (n: EndNotice) => void;
}

/**
 * How often an account's sign-in is read: `far` from its end, `near` it (or once it has ended), and when it can end any time
 * (`last`). `recheck`: how soon after the app hears it is signed out. `sure` and `unsure`: a sign-in that seems to have ended
 * is read again after this long before anything is said, longer when its time had not come (a Mac's locked Keychain, or
 * another Claude Code at work on the token, reads as signed out for a while). `gather`: accounts found within it share a
 * notification. Tests shorten these.
 */
export const endWaits = { tick: 5 * 60_000, first: 10_000, far: 6 * 3600_000, near: 3600_000, last: 15 * 60_000, recheck: 2_000, sure: 20_000, unsure: 5 * 60_000, gather: 3_000 };

const KEY = 'claude_signin_ends';
let deps: EndDeps | null = null;
let kept: Record<string, Kept> = {};
let changed = () => {};
/** When each account's sign-in was last read, since the app started: a card shows only once its account was read. */
const readAt = new Map<string, number>();
/** When each was last asked for here, also when no answer came (Claude Code not installed, no way out to the internet). */
const askedAt = new Map<string, number>();
/** Sign-ins that seem to have ended, since when: said once a later reading agrees. */
const doubt = new Map<string, number>();
const planned = new Map<string, { at: number; timer: NodeJS.Timeout }>();
let said: Record<EndNotice['kind'], string[]> = { soon: [], ended: [] };
let timers: NodeJS.Timeout[] = [];

// The program's own sign-in has an empty key.
const keyOf = (account: string | undefined) => account ?? '';
const accountOf = (k: string) => k || undefined;

function put(k: string, r: Kept | null) {
  const before = JSON.stringify(kept[k] ?? null);
  if (before === JSON.stringify(r)) return;
  if (r) kept[k] = r;
  else delete kept[k];
  kvSet(deps!.db, KEY, JSON.stringify(kept));
}

/** Follows the Claude accounts' sign-ins from now on; the function it returns ends that. */
export function initSignInEnds(d: EndDeps): () => void {
  deps = d;
  try {
    kept = JSON.parse(kvGet(d.db, KEY) ?? '{}') ?? {};
  } catch {
    kept = {};
  }
  changed = showReminders({ list, foundOut, signedIn, notNow }).changed;
  timers = [setTimeout(() => void round(), endWaits.first), setInterval(() => void round(), endWaits.tick)];
  for (const t of timers) t.unref();
  return () => {
    for (const t of [...timers, ...[...planned.values()].map((p) => p.timer), ...(telling ? [telling] : [])]) clearTimeout(t);
    timers = [];
    telling = null;
    planned.clear();
    readAt.clear();
    askedAt.clear();
    doubt.clear();
    said = { soon: [], ended: [] };
    kept = {};
    deps = null;
  };
}

/** Whether the account's sign-in is to be read again: more often as its end comes nearer, and never more than every `last`. */
function due(k: string, now: number): boolean {
  if (now - (askedAt.get(k) ?? -Infinity) < endWaits.last) return false;
  const at = readAt.get(k) ?? -Infinity;
  const r = kept[k];
  if (r?.ended) return now - at >= endWaits.near;
  const left = r?.endsAt === undefined ? Infinity : r.endsAt - now;
  // Its reminder is due: read first, as it may have been signed in again elsewhere.
  if (left <= SOON_MS && !r?.soon) return true;
  return now - at >= (left <= EARLY_MS ? endWaits.last : left <= SOON_MS ? endWaits.near : endWaits.far);
}

let going = false;
/** Reads the accounts that are due, one after another; what is kept of accounts that are gone is forgotten. */
async function round() {
  if (going || !deps) return;
  going = true;
  try {
    const all = deps.accounts();
    for (const k of Object.keys(kept)) if (!all.some((a) => keyOf(a) === k)) forgetSignInEnd(accountOf(k));
    for (const a of all) if (due(keyOf(a), Date.now())) await read(a);
  } finally {
    going = false;
  }
}

async function read(account: string | undefined) {
  askedAt.set(keyOf(account), Date.now());
  const s = await deps?.status(account).catch(() => null);
  if (s) noteStatus(account, s);
}

/** Reads the account's sign-in in a while (sooner than one planned already wins). */
function plan(account: string | undefined, ms: number) {
  const k = keyOf(account);
  const at = Date.now() + ms;
  const was = planned.get(k);
  if (was && was.at <= at) return;
  if (was) clearTimeout(was.timer);
  const timer = setTimeout(() => {
    planned.delete(k);
    void read(account);
  }, ms);
  timer.unref();
  planned.set(k, { at, timer });
}

/** What Claude Code says of an account's sign-in, whoever asked it: its end is kept, and asked about when it is near or has come. */
export function noteStatus(account: string | undefined, s: AccountStatus) {
  // A check that could not be made says nothing.
  if (!deps || s.agent !== 'claude' || s.error) return;
  const k = keyOf(account);
  const now = Date.now();
  const was = kept[k];
  const first = !readAt.has(k);
  const before = JSON.stringify(shown(k));
  readAt.set(k, now);
  if (s.loggedIn) {
    doubt.delete(k);
    // Another sign-in than the one kept, when it ends days later than that: nothing has been said of it yet.
    const same = !was?.ended && !was?.left && (was?.endsAt === undefined || s.endsAt === undefined || s.endsAt - was.endsAt < DAY_MS);
    const near = endsSoon(s.endsAt, now);
    const soon = near ? ((same ? was?.soon : undefined) ?? { at: now }) : undefined;
    put(k, { ...(s.endsAt ? { endsAt: s.endsAt } : {}), ...(s.email ? { email: s.email } : {}), ...(soon ? { soon } : {}) });
    if (soon && soon.at === now) say('soon', k);
  } else if (!s.ended || was?.left) {
    // Signed out by someone, or never signed in.
    doubt.delete(k);
    if (!was?.left) put(k, null);
  } else if (!was?.ended) {
    const itsTime = was?.endsAt !== undefined && was.endsAt - EARLY_MS <= now;
    if (s.ended !== 'limit') {
      // Claude Code does not say why: a second reading has to agree.
      const wait = itsTime ? endWaits.sure : endWaits.unsure;
      const since = doubt.get(k) ?? now;
      doubt.set(k, since);
      if (now - since < wait) {
        plan(account, wait - (now - since));
        return;
      }
    }
    doubt.delete(k);
    // One that had ended before the app first saw this account is no news: a card, with no notification, and one Not now ends it.
    put(k, { ...(was?.endsAt ? { endsAt: was.endsAt } : {}), email: s.email ?? was?.email, ended: { at: now, why: s.ended === 'limit' || itsTime ? 'limit' : 'other', again: was ? 1 : 0 } });
    if (was) say('ended', k);
  }
  if (first || JSON.stringify(shown(k)) !== before) changed();
}

/** Nothing is kept of the account any more: it was removed. */
export function forgetSignInEnd(account: string | undefined) {
  if (!deps) return;
  const k = keyOf(account);
  const on = !!shown(k);
  readAt.delete(k);
  askedAt.delete(k);
  doubt.delete(k);
  clearTimeout(planned.get(k)?.timer);
  planned.delete(k);
  put(k, null);
  if (on) changed();
}

/** The person signs the account out here: nothing is asked about it until it is signed in again. */
export function signedOutHere(account: string | undefined) {
  if (!deps) return;
  const k = keyOf(account);
  const on = !!shown(k);
  doubt.delete(k);
  put(k, { left: true });
  if (on) changed();
}

/** The account's card, when it has one. */
function shown(k: string): SignInNeed | null {
  const r = kept[k];
  const on = r?.ended ?? r?.soon;
  if (!deps || !on || r?.ended?.quiet || !readAt.has(k)) return null;
  const account = accountOf(k);
  return {
    agent: 'claude',
    ...(account ? { account } : {}),
    name: deps.nameOf(account),
    background: false,
    sessions: [],
    at: on.at,
    ...(on.hiddenUntil && on.hiddenUntil > Date.now() ? { hiddenUntil: on.hiddenUntil } : {}),
    ...(r!.email ? { email: r!.email } : {}),
    ...(r!.ended ? { ended: r!.ended.why } : { endsAt: r!.endsAt! }),
  };
}

// ---- what the prompts ask of it (signin.ts) ------------------------------------------------------------

const list = () => [...readAt.keys()].flatMap((k) => shown(k) ?? []);

function foundOut(agent: AccountAgent, account: string | undefined) {
  // One that is known to have ended is read now and then; one read a moment ago says it is so.
  if (agent === 'claude' && !kept[keyOf(account)]?.ended) plan(account, endWaits.recheck);
}

function signedIn(agent: AccountAgent, account: string | undefined, byPerson: boolean): boolean {
  if (agent !== 'claude') return false;
  const k = keyOf(account);
  const ended = !!kept[k]?.ended;
  const on = ended && !!shown(k);
  if (ended) put(k, null);
  // Its status says when this sign-in ends. (One that was about to end keeps its card until then: a call that got through does
  // not make the sign-in a new one.)
  if (ended || byPerson) plan(account, endWaits.recheck);
  return on;
}

function notNow(agent: AccountAgent, account: string | undefined): boolean {
  const k = keyOf(account);
  const r = kept[k];
  if (agent !== 'claude' || !shown(k) || !r) return false;
  const hiddenUntil = Date.now() + DAY_MS;
  if (r.ended) put(k, { ...r, ended: r.ended.again > 0 ? { ...r.ended, hiddenUntil, again: r.ended.again - 1 } : { ...r.ended, quiet: true } });
  else put(k, { ...r, soon: { ...r.soon!, hiddenUntil } });
  return true;
}

// ---- notifications -------------------------------------------------------------------------------------

let telling: NodeJS.Timeout | null = null;
/** One notification for the accounts found within a few seconds of each other. */
function say(kind: EndNotice['kind'], k: string) {
  said[kind].push(k);
  if (telling) return;
  telling = setTimeout(() => {
    telling = null;
    const now = said;
    said = { soon: [], ended: [] };
    for (const what of ['ended', 'soon'] as const) {
      // Signed in again meanwhile: nothing to say.
      const accounts = now[what].filter((x) => kept[x]?.[what]).map((x) => ({ name: deps!.nameOf(accountOf(x)), endsAt: kept[x].endsAt, why: kept[x].ended?.why }));
      if (accounts.length) deps?.notify({ kind: what, accounts });
    }
  }, endWaits.gather);
  telling.unref();
}

/** The notification's words, in the user's language (`tr`). Names go in quotes: they are never taken for the app's own words. */
export function endNotice(n: EndNotice, tr: (s: string) => string, now = Date.now()): { title: string; body: string } {
  const [a] = n.accounts;
  const where = tr('Sign in again in Settings → Agents → Accounts.');
  if (n.accounts.length > 1) {
    const names = n.accounts.map((x) => `“${x.name}”`).join(', ');
    return { title: n.kind === 'soon' ? tr(`${n.accounts.length} Claude accounts sign out soon`) : tr(`${n.accounts.length} Claude accounts are signed out`), body: `${names}. ${where}` };
  }
  if (n.kind === 'soon') return { title: tr(`Claude account “${a.name}” signs out soon`), body: `${tr(endsText(a.endsAt ?? now, now))} ${where}` };
  return { title: tr(`Claude account “${a.name}” is signed out`), body: a.why === 'limit' ? `${tr('Claude ends each sign-in after about four weeks.')} ${where}` : where };
}
