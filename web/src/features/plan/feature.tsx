// The session's plan (shared/plan.ts, server/plan/): folded above the conversation ("Plan · 3 of 7 done") and opened to its
// steps, which the person edits and the agent hears of with their next message; the to-do cards in the conversation stay as
// the record of what the agent wrote. The session menu's Plan opens it, or starts one when there is none.
import { ListChecks } from 'lucide-react';
import type { SessionSummary } from '@shared/types';
import { MenuItem } from '../../components/ui';
import type { WebFeature } from '../registry';
import { PlanDock } from './PlanDock';
import { PinsDock } from './pins';
import { usePlan, usePlanUi } from './state';

function PlanMenuItem({ s, close }: { s: SessionSummary; close: () => void }) {
  const plan = usePlan(s.key, s.live?.status);
  const open = usePlanUi((x) => !!x.open[s.key]);
  const { toggle, start } = usePlanUi.getState();
  const has = !!plan && (plan.steps.length > 0 || plan.notes.length > 0);
  return (
    <MenuItem
      icon={<ListChecks size={15} />}
      hint={has ? `${plan.steps.filter((x) => x.state === 'done').length}/${plan.steps.length}` : undefined}
      onClick={() => {
        close();
        if (has) toggle(s.key, !open);
        else start(s.key);
      }}
    >
      {has ? (open ? 'Fold the plan' : 'Show the plan') : 'Add a plan'}
    </MenuItem>
  );
}

/** The plan and, under it, the Pinned line. */
function PlanTop({ s }: { s: SessionSummary }) {
  return (
    <>
      <PlanDock s={s} />
      <PinsDock s={s} />
    </>
  );
}

export const planFeature: WebFeature = {
  id: 'plan',
  SessionTop: PlanTop,
  SessionMenu: PlanMenuItem,
  sessionMenuPart: 'main',
};
