// The model arena: on the start page, an option under Options to run the same prompt on one or two more
// models; in each of a match's sessions, a bar to compare their answers; the compare page, where you keep the
// best one; and the board of which models win (Usage → Arena).
import { useMemo, useRef, useState } from 'react';
import { MessagesSquare, Swords } from 'lucide-react';
import type { SessionExtra } from '@shared/features';
import { ARENA_MAX, arenaOf, contenderId, DEBATE_ROUNDS_DEFAULT, DEBATE_ROUNDS_MAX, debateOf, type Contender } from '@shared/arena';
import { programUsable } from '@shared/programs';
import type { SessionSummary } from '@shared/types';
import { AgentIcon } from '../../components/AgentIcon';
import { useCatalog } from '../../components/AgentPickers';
import { cx, inputCls, OptionRow, Popover, Segmented, SettingChip } from '../../components/ui';
import { go } from '../../lib/nav';
import { toast, useApp } from '../../lib/store';
import type { WebFeature } from '../registry';
import { useCostlyMode } from '../tips/ModeExplainer';
import { ComparePage } from './ComparePage';
import { useContenderName } from './names';

const DOCK = 'mx-3 mb-2 flex items-center gap-2 rounded-xl border border-line bg-bg-1 px-3 py-1.5 text-[12.5px] sm:mx-auto sm:w-[calc(100%-48px)] sm:max-w-[800px]';
const LAST = 'naget.arena.v1';

/** The models one can pick: each agent's, a few each, the default first. */
function useChoices(): Contender[] {
  const claude = useCatalog('claude');
  const codex = useCatalog('codex');
  const custom = useCatalog('acp', 'console');
  const acps = useApp((s) => s.boot?.acpAgents) ?? [];
  // A Claude Code or Codex not signed in here is not offered: no match could run on it.
  const programs = useApp((s) => s.boot?.programs);
  return useMemo(() => {
    const out: Contender[] = [];
    const of = (agent: Contender['agent'], cat: typeof claude, acpAgent?: string) => {
      const models = (cat?.models ?? []).filter((m) => m.value !== 'default');
      for (const m of models.slice(0, 5)) out.push({ agent, model: m.value, ...(acpAgent ? { acpAgent } : {}) });
    };
    if (programUsable(programs, 'claude')) of('claude', claude);
    if (programUsable(programs, 'codex')) of('codex', codex);
    of('acp', custom, 'console');
    for (const a of acps.filter((x) => !x.builtin)) out.push({ agent: 'acp', acpAgent: a.id });
    return out;
  }, [claude, codex, custom, acps, programs]);
}

/**
 * On the start page, under Options: one model, or the same prompt on one or two more, side by side (Compare models), or
 * that and then a debate of one to three rounds and a merge, by itself (Debate). Not kept for the next start.
 */
function ArenaStartOption({ value, onChange }: { value: SessionExtra; onChange: (patch: Partial<SessionExtra>) => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const name = useContenderName();
  const choices = useChoices();
  const programs = useApp((s) => s.boot?.programs);
  const picked = arenaOf(value) ?? [];
  const ids = new Set(picked.map(contenderId));
  const debate = debateOf(value);
  const set = (next: Contender[], rounds: number | null = debate) => {
    if (next.length) localStorage.setItem(LAST, JSON.stringify(next));
    onChange(next.length ? { arena: { with: next, ...(rounds ? { debate: rounds } : {}) }, goal: undefined } : { arena: undefined });
  };
  const toggle = (c: Contender) => {
    const id = contenderId(c);
    if (ids.has(id)) set(picked.filter((x) => contenderId(x) !== id));
    else set([...picked, c].slice(-(ARENA_MAX - 1)));
  };
  const turnOn = (rounds: number | null) => {
    let last: Contender[] = [];
    try {
      last = (arenaOf({ arena: { with: JSON.parse(localStorage.getItem(LAST) ?? '[]') } }) ?? []).filter((c) => programUsable(programs, c.agent));
    } catch {}
    set(last.length ? last : choices.slice(0, 1), rounds);
  };
  // Picked for the first time, it is explained before it is on (what it is for, what it costs).
  const { ask, dialog } = useCostlyMode();
  // A long list gets a find field, so the menu still fits on the screen.
  const shown = choices.filter((c) => !q.trim() || name(c).toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8);
  return (
    <>
      <SettingChip
        ref={ref}
        label="Arena"
        icon={<Swords size={14} />}
        value={picked.length ? `${debate ? 'Debate · ' : ''}+${picked.length} model${picked.length === 1 ? '' : 's'}` : 'Off'}
        on={!!picked.length}
        open={open}
        onClick={() => setOpen((o) => !o)}
        title={picked.length ? `The same prompt also goes to ${picked.map(name).join(' and ')}: ${debate ? 'they debate, then one merges the answers, and you keep the best' : 'compare the answers and keep the best'}` : 'One model answers'}
      />
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} width={320} title="Arena">
        <OptionRow label="Off" hint="One model answers" selected={!picked.length} onClick={() => (set([]), setOpen(false))} />
        <OptionRow label="Compare models" hint="The same prompt to more models, side by side" selected={!!picked.length && !debate} onClick={() => (picked.length ? set(picked, null) : ask('arena', () => turnOn(null)))} />
        <OptionRow
          label="Debate"
          icon={<MessagesSquare size={14} />}
          hint="They read each other’s answers and revise, then one merges them"
          selected={!!debate}
          onClick={() => (picked.length ? set(picked, DEBATE_ROUNDS_DEFAULT) : ask('arena', () => turnOn(DEBATE_ROUNDS_DEFAULT)))}
        />
        {!!debate && (
          <div className="mx-1 mt-1 flex items-center gap-2 px-2 pb-1">
            <span className="text-[12px] text-fg-3">Rounds</span>
            <Segmented size="sm" value={String(debate)} onChange={(v) => set(picked, Number(v))} options={Array.from({ length: DEBATE_ROUNDS_MAX }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))} />
          </div>
        )}
        {!!picked.length && (
          <div className="mx-1 mt-1 border-t border-line pt-1.5">
            <div className="px-2 pb-1 text-[11.5px] text-fg-3">Beside the model you picked, also ask (up to {ARENA_MAX - 1}):</div>
            {choices.length > 8 && <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a model" className={cx(inputCls, 'mx-1 mb-1 h-8 w-[calc(100%-8px)] text-[13px]')} />}
            {shown.map((c) => (
              <button
                key={contenderId(c)}
                type="button"
                onClick={() => toggle(c)}
                className={cx('flex h-8 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] transition-colors hover:bg-bg-2', ids.has(contenderId(c)) && 'font-medium text-accent')}
              >
                <AgentIcon agent={c.agent} size={14} name={c.acpAgent === 'console' ? 'Custom' : undefined} />
                <span className="min-w-0 flex-1 truncate">{name(c)}</span>
                <span className={cx('h-3.5 w-3.5 shrink-0 rounded-[4px] ring-1 ring-line-2 ring-inset', ids.has(contenderId(c)) && 'bg-accent ring-accent')} />
              </button>
            ))}
          </div>
        )}
        <div className="mx-1 mt-1 border-t border-line px-2 pt-2 pb-1 text-[12px] leading-snug text-fg-3">
          Each model works in a session of its own, in the same folder (turn on New worktree in a git repository, so each gets its own copy). Keep the best answer; the
          others are archived, and every pick counts toward which models win on your tasks (Usage → Arena).
          {!!debate && ' A debate asks every model once more in each round, and the merge is one more session: roughly twice to three times the cost of comparing. You still decide which answer to keep.'}
        </div>
        {dialog}
      </Popover>
    </>
  );
}

/** In a match's sessions: how many models it is, and the way to compare them. */
function ArenaDock({ s }: { s: SessionSummary }) {
  const id = typeof s.extra?.arena === 'string' ? s.extra.arena : null;
  if (!id) return null;
  return (
    <div className={DOCK}>
      <Swords size={14} className="shrink-0 text-fg-3" />
      <span className="min-w-0 flex-1 truncate text-fg-2">
        <span className="font-medium text-fg">Arena</span>
        <span className="max-sm:hidden"> · the same prompt went to other models</span>
      </span>
      <button type="button" onClick={() => go(`/arena/${id}`)} className="shrink-0 font-medium text-accent hover:underline">
        Compare the answers
      </button>
    </div>
  );
}

/**
 * In a session's options (the message box's chip): whether it is one of an arena's sessions. An arena sends the
 * first message to other models as well, so it is picked when a session starts; a click says so.
 */
function ArenaOption({ s }: { s: SessionSummary }) {
  if (s.extra?.confidential) return null;
  const id = typeof s.extra?.arena === 'string' ? s.extra.arena : null;
  return (
    <SettingChip
      label="Arena"
      icon={<Swords size={14} />}
      value={id ? 'On' : 'Off'}
      on={!!id}
      title="Picked when a session starts: its first message goes to other models too"
      onClick={() => (id ? go(`/arena/${id}`) : toast('The arena is picked when a session starts: its first message goes to other models too. Start a new session with Options → Arena.'))}
    />
  );
}

export const arenaFeature: WebFeature = {
  id: 'arena',
  SessionOptions: ArenaOption,
  StartOptions: ArenaStartOption,
  SessionDock: ArenaDock,
  routes: [{ match: (p) => p.startsWith('/arena/'), Page: ComparePage }],
};
