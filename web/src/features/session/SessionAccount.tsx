// In a session's options (the message box's chip): the account it runs as, when its program has more than one
// (Settings → Accounts). Another moves its history there, and its agent starts there with the next message.
import type { SessionSummary } from '@shared/types';
import { OWN_ACCOUNT, accountAgentOf } from '@shared/account-agents';
import { enc, post } from '../../lib/api';
import { toast, toastError, useApp } from '../../lib/store';
import { useAccounts } from '../accounts/useAccounts';
import { AccountPicker } from '../home/AccountPicker';

export function SessionAccount({ s }: { s: SessionSummary }) {
  const acp = useApp((x) => (s.agent === 'acp' ? x.boot?.acpAgents?.find((a) => a.id === s.acpAgent) : undefined));
  // Claude Code, Codex, Grok Build and Antigravity CLI (ACP agents) have accounts; the other ACP agents none.
  const agent = accountAgentOf(s.agent, acp);
  const now = s.account ?? OWN_ACCOUNT;
  // The program's own account, when signed out, is listed only while the session still runs on it.
  const accounts = useAccounts(agent, { keepOwn: now === OWN_ACCOUNT });
  if (!agent || accounts.length < 2) return null;
  const move = (id: string) => {
    if (id === now) return;
    const name = accounts.find((a) => a.id === id)?.name ?? id;
    post(`/api/sessions/${enc(s.key)}/account`, { account: id })
      .then(() => toast(`This session runs as ${name} from your next message`))
      .catch(toastError);
  };
  return <AccountPicker accounts={accounts} value={now} onChange={move} />;
}
