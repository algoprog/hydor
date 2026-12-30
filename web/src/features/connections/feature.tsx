// Connections: services signed in once for every agent, and the vault for keys. The Apps page has them beside the agent
// apps (/apps/connected, ConnectedApps.tsx), each service with a page of its own (/apps/connected/<id>, ServicePage.tsx);
// a session's menu turns them on or off for it, and an agent asking for a key shows its card in the conversation.
import { keysCardOf } from '@shared/keys';
import type { ToolInfo } from '@shared/types';
import { StepRow } from '../automations/StepRow';
import type { WebFeature } from '../registry';
import { KeysRow } from './KeysRow';
import { SecretCard } from './SecretCard';
import { SessionAppsDialog, SessionAppsItem } from './SessionApps';

const commandOf = (t: ToolInfo) => {
  const c = (t.input as { command?: unknown } | undefined)?.command;
  return typeof c === 'string' && c.trim() ? c.trim().split('\n')[0] : 'a command';
};

export const connectionsFeature: WebFeature = {
  id: 'connections',
  // An agent asking for a key: a card outside the folded work, since it needs you. A command run with keys
  // reads and counts as the agent's other commands.
  toolViews: {
    request_secret: { place: 'attention', failed: 'Could not ask for the key', Row: SecretCard },
    run_with_secrets: { Row: StepRow, step: (t: ToolInfo) => ({ category: 'command', verb: t.status === 'running' || t.status === 'pending' ? 'Running' : 'Ran', title: commandOf(t) }) },
  },
  // A web app's keys card, put up by webapp_keys or before a launch.
  matchTool: (t) => (/webapp_(keys|launch)$/.test(t.name) && keysCardOf(t.output) ? { place: 'attention', Row: KeysRow } : undefined),
  // A confidential session reaches no connected app.
  SessionMenu: (p) => (p.s.extra?.confidential ? null : <SessionAppsItem {...p} />),
  sessionMenuPart: 'settings',
  SessionDock: SessionAppsDialog,
};
