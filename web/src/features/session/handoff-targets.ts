// The other agents a conversation can continue in: for the session's menu, and for the notice that its model is paused.
import type { SessionSummary } from '@shared/types';
import { isConfidential } from '@shared/confidential';
import { accountAgentOf } from '@shared/account-agents';
import { sameProgram, sessionPrograms, useCatalog, type ProgramTarget } from '../../components/AgentPickers';
import { useApp, useUsage } from '../../lib/store';
import { accountsOf, limitScope } from '../accounts/accounts';

/**
 * The programs this session can continue in besides its own; none for a confidential or browser-only session, which stays
 * with its agent, for a program's own subagent, or for a Codex session open elsewhere (it is read-only here).
 */
export function useHandoffTargets(s: SessionSummary): ProgramTarget[] {
  const programs = useApp((x) => x.boot?.programs);
  const acpList = useApp((x) => x.boot?.acpAgents);
  const customReady = !!useCatalog('acp', 'console')?.models.length;
  const running = !!s.live && s.live.status !== 'exited';
  if (isConfidential(s.extra) || s.extra?.browserOnly === true || s.subagentOf || (s.agent === 'codex' && !running && s.external)) return [];
  const current = { agent: s.agent, acp: s.acpAgent, acpName: s.acpName };
  return sessionPrograms(programs, acpList, current).filter((p) => !sameProgram(p, current) && !(p.agent === 'acp' && p.acp === 'console' && !customReady));
}

/**
 * Those of them worth offering when Anthropic paused the session's model for its account: not one whose accounts are all at
 * their usage limit, nor Custom while its default model is a Claude one.
 */
export function useOtherAgents(s: SessionSummary): ProgramTarget[] {
  const targets = useHandoffTargets(s);
  const usage = useUsage();
  const added = useApp((x) => x.boot?.accounts);
  const acpList = useApp((x) => x.boot?.acpAgents);
  const custom = useCatalog('acp', 'console');
  const customModel = custom?.models.find((m) => m.isDefault) ?? custom?.models[0];
  return targets.filter((t) => {
    if (t.agent === 'claude') return false;
    if (t.agent === 'acp' && t.acp === 'console') return !/claude|anthropic/i.test(`${customModel?.value ?? ''} ${customModel?.resolved ?? ''} ${customModel?.label ?? ''}`);
    const plan = accountAgentOf(t.agent, t.agent === 'acp' ? acpList?.find((a) => a.id === t.acp) : undefined);
    return !plan || !limitScope(accountsOf(plan, usage[plan], added ?? [], usage.accounts, { keepOwn: true }), '').target;
  });
}
