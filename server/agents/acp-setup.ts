// Grok Build and Antigravity CLI are set up when their agent is in Settings → More agents or an account of them was added.
// Until then the Accounts page lists them anyway, with a Sign in that sets them up (server/index.ts): this is the little
// that the server and its tests share, apart from the server.
import type { AccountStatus } from '../../shared/types.ts';
import { acpAccountAgent } from '../../shared/account-agents.ts';
import { addedAccounts } from '../accounts.ts';
import type { DB } from '../db.ts';
import { ACP_PRESETS, acpAgents, saveAcpAgent } from './acp.ts';
import { acpControl, type AcpAccountAgent } from './acp-accounts.ts';
import { agyInstall, agyInstalled } from './antigravity.ts';

/**
 * An ACP agent with accounts (Grok Build, Antigravity CLI) is set up: its agent is added in Settings → More agents (the preset
 * or one of yours that runs its program), or an account of it exists.
 */
export const acpSetUp = (db: DB, agent: AcpAccountAgent) => acpAgents(db).some((a) => acpAccountAgent(a) === agent) || addedAccounts(db).some((a) => a.agent === agent);

/** Adds the agent's preset to Settings → More agents when no agent of its kind is there yet. True when it added it. */
export function setUpAcp(db: DB, agent: AcpAccountAgent): boolean {
  if (acpAgents(db).some((a) => acpAccountAgent(a) === agent)) return false;
  const preset = ACP_PRESETS.find((p) => p.id === agent);
  if (!preset) return false;
  saveAcpAgent(db, preset);
  return true;
}

/**
 * What GET /api/accounts says of one: its sign-in when it is set up, else that it is not (no program is started for that,
 * only a look whether Antigravity CLI's program is on this computer, to say how to install it).
 */
export async function acpStatus(db: DB, agent: AcpAccountAgent): Promise<AccountStatus> {
  if (acpSetUp(db, agent)) return acpControl(db, agent).account();
  return { agent, loggedIn: false, notSetUp: true, ...(agent === 'antigravity' && !agyInstalled() ? { install: agyInstall() } : {}) };
}
