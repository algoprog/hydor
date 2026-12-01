// The machines a schedule can move to, for the menus that offer it and the dialog that does it: those of Settings → Machines
// (a schedule runs agents there, so only a machine this server can open: not one that only uses this server), and this server's
// own on another machine's pages.
import { useMemo } from 'react';
import { tr } from '../../i18n/runtime';
import { machineId } from '../../lib/machine';
import { useMachines } from '../../lib/machines';
import { machineDot } from '../machines/MachineSwitcher';

/** A machine a schedule can go to: '' is this server's own (when the page shows another machine). */
export interface MoveTarget {
  ref: string;
  name: string;
  dot: string;
  /** Why it cannot be picked now. */
  off?: string;
}

export function useMoveTargets(): MoveTarget[] {
  const self = useMachines((s) => s.self);
  const list = useMachines((s) => s.list);
  const loaded = useMachines((s) => s.loaded);
  return useMemo(() => {
    if (!loaded) return [];
    const out: MoveTarget[] = [];
    if (machineId && self) out.push({ ref: '', name: self.host, dot: 'bg-ok' });
    for (const m of list) {
      if (m.id === machineId) continue;
      const off = m.status.state === 'offline' ? (m.status.restarting ? tr('Restarting') : tr('Not reachable')) : undefined;
      out.push({ ref: m.id, name: m.name, dot: machineDot(m.status), off });
    }
    return out;
  }, [loaded, self, list]);
}
