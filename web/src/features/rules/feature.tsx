// Rules (parts.tsx): Settings → Capabilities → Rules, a session's Rules (its menu's Session settings and its Options),
// the dialog they open (kept with the session's page so it outlives the menu), and the quiet line a Block or an Ask
// leaves in the conversation. An agent's page and a project's page hold their own (AgentEditor, SpacePage).
import { Shield } from 'lucide-react';
import { create } from 'zustand';
import type { SessionSummary } from '@shared/types';
import { MenuItem, SettingChip } from '../../components/ui';
import type { WebFeature } from '../registry';
import { RuleNoteView, RulesSettings, SessionRulesDialog, useSessionRules } from './parts';

/** The session whose rules are open, if any. */
const useDialog = create<{ key: string | null }>(() => ({ key: null }));

function RulesMenuItem({ s, close }: { s: SessionSummary; close: () => void }) {
  return (
    <MenuItem icon={<Shield size={15} />} onClick={() => (close(), useDialog.setState({ key: s.key }))}>
      Rules
    </MenuItem>
  );
}

function RulesDock({ s }: { s: SessionSummary }) {
  const key = useDialog((x) => x.key);
  if (key !== s.key) return null;
  return <SessionRulesDialog open sessionKey={s.key} cwd={s.cwd} onClose={() => useDialog.setState({ key: null })} />;
}

/** In a session's options (the message box's chip): how many rules reach it, and whether any is not enforced. */
function RulesOption({ s }: { s: SessionSummary }) {
  const v = useSessionRules(s.key);
  const n = v?.rules.filter((r) => r.on).length ?? 0;
  const gaps = v?.rules.some((r) => r.on && !r.reach.enforced);
  return (
    <SettingChip
      label="Rules"
      icon={<Shield size={14} />}
      value={!v ? '…' : !n ? 'None' : gaps ? `${n} · not all enforced here` : n === 1 ? '1 rule' : `${n} rules`}
      on={n > 0}
      onClick={() => useDialog.setState({ key: s.key })}
      title="What agents may do here: Allow, Ask or Block, checked before every step"
    />
  );
}

export const rulesFeature: WebFeature = {
  id: 'rules',
  settings: [
    {
      id: 'rules',
      label: 'Rules',
      icon: Shield,
      sub: 'What agents may do: allow, ask first or block, by command, file, app or website',
      Body: RulesSettings,
    },
  ],
  noteViews: { rule: RuleNoteView },
  SessionMenu: RulesMenuItem,
  sessionMenuPart: 'settings',
  SessionDock: RulesDock,
  SessionOptions: RulesOption,
};
