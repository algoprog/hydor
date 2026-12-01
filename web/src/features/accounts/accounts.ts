// The accounts of one program (Claude Code, Codex, Grok Build, Antigravity CLI), all equal: its own sign-in, the one its
// terminal uses, and the ones added in Settings → Accounts. What the start page and a session's account picker list, and
// what the limit notice judges. Pure, so accounts-test.ts runs it; the hook that reads the stores is useAccounts.ts.
import type { AccountAgent, Agent, AgentAccount, AgentUsage } from '@shared/types';
import { OWN_ACCOUNT, ownAccountName, takesAddedAccounts } from '@shared/account-agents';
import { pct, untilText } from '../../lib/format';
import { backAt, firstBack, usedUp } from '../usage/limits';

export interface Account {
  /** OWN_ACCOUNT for the program's own sign-in, else the added account's id. */
  id: string;
  /** What people see: the added account's name, or the own account's email (its name while the email is not known). */
  name: string;
  /** Its usage as last read; null while not read yet. */
  u: AgentUsage | null;
}

/**
 * A program's accounts in order: its own first, then the added ones. The own one is left out while it is signed out and
 * the program has another account (it is not needed then), unless `keepOwn` (a session that still runs on it). Antigravity
 * CLI has only its own.
 */
export function accountsOf(agent: AccountAgent, own: AgentUsage | null, added: AgentAccount[], usage: Record<string, AgentUsage>, o: { keepOwn?: boolean } = {}): Account[] {
  const more = takesAddedAccounts(agent) ? added.filter((a) => a.agent === agent) : [];
  const list: Account[] = more.map((a) => ({ id: a.id, name: a.name, u: usage[a.id] ?? null }));
  if (!(own?.signedOut && more.length && !o.keepOwn)) list.unshift({ id: OWN_ACCOUNT, name: own?.account?.email || ownAccountName(agent), u: own });
  return list;
}

/** A line under an account's name: not signed in, at its limit (and when it comes back), how full it is, or nothing known. */
export function accountHint(a: Account): string | undefined {
  const u = a.u;
  if (!u) return undefined;
  if (u.signedOut) return 'Not signed in';
  if (!u.ok) return undefined;
  if (usedUp(u)) {
    const t = backAt(u);
    return t ? `At its limit · resets ${untilText(t)}` : 'At its limit';
  }
  const used = u.windows.map((w) => w.usedPercent).filter((n): n is number => typeof n === 'number');
  return used.length ? `${pct(Math.max(...used))} used` : 'No plan limits';
}

/**
 * What a limit notice is about, for one account (`account`: its id) or Automatic (''): `target`, the account it names, and
 * `spare`, another signed-in account with usage left. Accounts that are signed out never count. Automatic has a notice only
 * when every signed-in account is at its limit (none while one has usage left, or its reading is not known yet), and then it
 * is about the one whose usage comes back first.
 */
export function limitScope(accounts: Account[], account: string, now = Date.now()): { target: Account | null; spare: Account | null; signedIn: Account[] } {
  const signedIn = accounts.filter((a) => !a.u?.signedOut);
  if (account) return { target: accounts.find((a) => a.id === account) ?? null, spare: signedIn.find((a) => a.id !== account && !usedUp(a.u)) ?? null, signedIn };
  if (!signedIn.length || signedIn.some((a) => !a.u || !usedUp(a.u))) return { target: null, spare: null, signedIn };
  const first = firstBack(signedIn.map((a) => ({ name: a.id, u: a.u })), now);
  return { target: signedIn.find((a) => a.id === first?.name) ?? signedIn.find((a) => a.u?.limited) ?? null, spare: null, signedIn };
}

/**
 * The account last picked on the start page, for a session started from elsewhere (Help, a page, the browser): the program's
 * own (Claude Code or Codex), or an added account of that program; none (Automatic) when nothing was picked or it is gone.
 */
export function rememberedAccount(all: AgentAccount[] | undefined, agent: Agent, account: string | undefined): string | undefined {
  if (account === OWN_ACCOUNT) return agent === 'claude' || agent === 'codex' ? account : undefined;
  return account && all?.some((a) => a.id === account && a.agent === agent) ? account : undefined;
}
