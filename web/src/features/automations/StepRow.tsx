// One of the automations' tools as a step among the agent's others (its line reads as the feature's
// `step` says), opening to what it sent and got back.
import { useState } from 'react';
import type { ToolItem } from '@shared/types';
import { StepLine, ToolDetail } from '../session/items';
import { ToolDisclosure } from '../session/ToolDisclosure';

export function StepRow({ item, sessionKey }: { item: ToolItem; sessionKey: string }) {
  const [open, setOpen] = useState(false);
  return (
    <ToolDisclosure open={open} onOpenChange={setOpen} line={<StepLine item={item} />}>
      {() => <ToolDetail t={item.tool} item={item} sessionKey={sessionKey} />}
    </ToolDisclosure>
  );
}
