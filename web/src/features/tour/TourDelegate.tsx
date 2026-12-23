// The tour's choice of who does the work: one agent, or a main agent that hands clear parts to subagents on cheaper
// tiers. It is Settings → Models → Tiers → Lead with subagents, off until chosen. The figures are the benchmark's
// (docs/plans/tiers-and-the-team.md): change them here when it is measured again.
import { Bot, Check, Network } from 'lucide-react';
import type { TeamSettings, TierMap } from '@shared/tiers';
import { put } from '../../lib/api';
import { toastError } from '../../lib/store';
import { useTeam, useTiers } from '../assistants/agentsState';

export function TourDelegate() {
  const team = useTeam();
  const on = !!team?.on;
  const pick = (next: boolean) => {
    if (!team || next === on) return;
    // Shown at once; put back when it could not be saved.
    useTiers.setState({ team: { ...team, on: next } });
    put<{ tiers: TierMap; team?: TeamSettings }>('/api/models/tiers', { team: { on: next } }).then(
      (r) => useTiers.setState({ tiers: r.tiers, team: r.team ?? null }),
      (e) => {
        useTiers.setState({ team });
        toastError(e);
      },
    );
  };
  const rows = [
    { value: false, icon: <Bot size={20} />, title: 'One agent does the work', sub: 'It uses the model you pick.' },
    { value: true, icon: <Network size={20} />, title: 'Delegate to cheaper subagents', sub: 'Your main agent plans and checks. Cheaper models do the clear parts.' },
  ];
  return (
    <div>
      <div className="tour-providers" role="radiogroup" aria-labelledby="tour-title">
        {rows.map((r) => (
          <label key={r.title} className="tour-choice">
            <input type="radio" name="tour-delegate" className="sr-only" checked={on === r.value} onChange={() => pick(r.value)} />
            <span className="tour-tile-icon">{r.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="block">{r.title}</span>
              <span className="tour-caption block font-normal text-balance">{r.sub}</span>
            </span>
            <span className="tour-check" aria-hidden>
              {on === r.value && <Check size={13} strokeWidth={3} />}
            </span>
          </label>
        ))}
      </div>
      <p className="mt-4 text-center text-[13px] leading-relaxed text-balance text-fg-3">In our test on 58 coding tasks, delegating cost 18% less and solved 97% of them. The main model alone solved 95%.</p>
    </div>
  );
}
