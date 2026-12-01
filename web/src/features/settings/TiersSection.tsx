// Settings → Models → Tiers: the model (and effort) Quick, Standard, Best and Max mean for each program, and how
// sessions use them. A session on Automatic thinks with Best (its main agent may move itself to Max when a problem
// proves too hard), and its main agent hands clear parts to subagents on Standard and Quick; an agent of yours thinks
// with one tier. A Claude Code or Codex not signed in here is greyed, with a line on why; its saved tiers stay. Grok Build
// and Antigravity CLI show once they are among the agents here (a sign-in adds them).
import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { PROGRAM_LABEL, isProgram, programUsable } from '@shared/programs';
import { agentOfProgram, isAddedTierProgram, TIER_PROGRAMS, TIERS, type TeamSettings, type Tier, type TierMap, type TierPick, type TierProgram } from '@shared/tiers';
import { api, put } from '../../lib/api';
import { go } from '../../lib/nav';
import { toastError, useApp } from '../../lib/store';
import { EffortPicker, ModelPicker, useCatalog } from '../../components/AgentPickers';
import { Button, MenuItem, Segmented, Switch, Throbber } from '../../components/ui';
import { Group, MoreMenu, Row } from './kit';
import { useTiers } from '../assistants/agentsState';

interface State {
  tiers: TierMap;
  defaults: TierMap;
  /** Missing on a server from before the team. */
  team?: TeamSettings;
}

/** What each tier is for, in a few words (the longer story is `TIERS`' own hint, behind the (i)). */
const SHORT: Record<Tier, string> = {
  quick: 'Small, clear jobs whose result can be checked',
  standard: 'Clear tasks of medium size',
  best: 'The main agent: plans, leads subagents, checks',
  max: 'The hardest problems',
};

export function TiersSection() {
  const [st, setSt] = useState<State | null>(null);
  const programs = useApp((s) => s.boot?.programs);
  const agents = useApp((s) => s.boot?.acpAgents);
  const usable = (p: TierProgram) => programUsable(programs, p);
  // Grok Build and Antigravity CLI only where they are among the agents here, on a server that has tiers for them.
  const shown = TIER_PROGRAMS.filter((p) => !isAddedTierProgram(p.id) || (agents?.some((a) => a.id === agentOfProgram(p.id).acpAgent) && (!st || !!st.tiers[p.id])));
  const out = shown.map((p) => p.id).filter((p) => !usable(p));
  // Opens on the first program signed in here (Custom always is).
  const [picked, setProgram] = useState<TierProgram | null>(null);
  const program = picked && usable(picked) && shown.some((p) => p.id === picked) ? picked : shown.find((p) => usable(p.id))!.id;
  useEffect(() => {
    api<State>('/api/models/tiers').then(setSt, toastError);
  }, []);
  const save = (body: { tiers?: TierMap; team?: Partial<TeamSettings> }) =>
    put<State>('/api/models/tiers', body).then((r) => {
      setSt(r);
      useTiers.setState({ tiers: r.tiers, team: r.team ?? null });
    }, toastError);
  const set = (p: TierProgram, t: Tier, pick: TierPick) => st && save({ tiers: { ...st.tiers, [p]: { ...st.tiers[p], [t]: pick } } });
  const same = st && JSON.stringify(st.tiers) === JSON.stringify(st.defaults);
  const { agent, acpAgent: acp } = agentOfProgram(program);
  const cat = useCatalog(agent, acp);
  const picker = <Segmented size="sm" value={program} onChange={setProgram} options={shown.map((p) => ({ value: p.id, label: p.label, disabled: !usable(p.id), title: usable(p.id) ? undefined : 'Not set up' }))} />;
  return (
    <>
      <Group
        title="Tiers"
        info="The model each tier means for each program. A session on Automatic thinks with Best, and its main agent may move itself to Max when a problem proves too hard; it hands clear parts to subagents on Standard and Quick. A tier you leave alone follows its program’s newest model."
        actions={
          <>
            {shown.length <= 3 && picker}
            <MoreMenu width={220}>
              {(close) => (
                <MenuItem
                  icon={<RotateCcw size={14} />}
                  disabled={!st || !!same}
                  onClick={() => {
                    close();
                    if (st) void save({ tiers: st.defaults });
                  }}
                >
                  Back to the defaults
                </MenuItem>
              )}
            </MoreMenu>
          </>
        }
      >
        {/* More of them than fit beside the title go on a line of their own. */}
        {shown.length > 3 && <div className="px-3 py-2.5">{picker}</div>}
        {out.map((p) => (
          <Row
            key={p}
            label={isProgram(p) ? PROGRAM_LABEL[p] : p}
            hint="Not set up: sign in to it to set its tiers. Those saved stay as they are."
            control={
              <Button size="sm" variant="secondary" onClick={() => go('/settings?s=accounts')}>
                Set up
              </Button>
            }
          />
        ))}
        {isAddedTierProgram(program) && cat && !cat.models.length && (
          <Row
            label={shown.find((p) => p.id === program)!.label}
            hint="It has not listed its models here: sign in to it to set its tiers. Those saved stay as they are."
            control={
              <Button size="sm" variant="secondary" onClick={() => go('/settings?s=accounts')}>
                Set up
              </Button>
            }
          />
        )}
        {TIERS.map((t) => {
          const pick = st?.tiers[program]?.[t.id];
          return (
            <Row
              key={t.id}
              // By its name among the agents' words ("Max" is also a column's largest value elsewhere).
              label={<span data-i18n="agents">{t.label}</span>}
              hint={
                <>
                  <div>{SHORT[t.id]}</div>
                  {pick && program === 'console' && !pick.model && <div className="mt-0.5">The model the session picked</div>}
                </>
              }
              info={t.hint}
              control={
                !st || !pick ? (
                  <Throbber className="text-fg-3" />
                ) : (
                  <>
                    <ModelPicker agent={agent} acp={acp} value={pick.model ?? null} onChange={(model) => set(program, t.id, { ...pick, model: model ?? undefined })} />
                    {program !== 'console' && (
                      <EffortPicker agent={agent} acp={acp} model={pick.model ?? null} value={pick.effort ?? null} onChange={(effort) => set(program, t.id, { ...pick, effort: effort ?? undefined })} />
                    )}
                  </>
                )
              }
            />
          );
        })}
        {program === 'antigravity' && (
          <p className="px-4 py-3 text-[12.5px] leading-snug text-fg-3">
            A session you start leads subagents on your Google AI plan: Hydor sends them their work and brings back their replies by itself, which Google’s terms allow.{' '}
            <button type="button" className="font-medium text-accent hover:underline" onClick={() => go('/guide/agents-models#antigravity-cli')}>
              What Google’s terms mean here
            </button>
          </p>
        )}
      </Group>
      {st?.team && (
        <Group title="Tiers in sessions">
          <Row
            label="Lead with subagents"
            hint="The main agent plans, hands clear parts to subagents on cheaper tiers, checks them"
            info="A session’s main agent plans, hands clear parts to subagents on cheaper tiers and checks their work, and a subagent asked for with no tier gets Standard. Off: agents work alone unless they choose otherwise, and the start page has no Automatic."
            control={<Switch on={st.team.on} onChange={(on) => save({ team: { on } })} label="Lead with subagents" />}
          />
          <Row
            label="Max for hard problems"
            hint="A main agent on Automatic may move itself to Max"
            info="On Automatic, a session starts on Best, and its main agent may move itself to Max when a problem proves harder than Best can manage (a fix that has failed twice, a cause it cannot find). The conversation says when it does. A request is never sent to Max on its wording alone."
            control={<Switch on={st.team.hard} onChange={(hard) => save({ team: { hard } })} label="Max for hard problems" />}
          />
        </Group>
      )}
    </>
  );
}
