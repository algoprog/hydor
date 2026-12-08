// The session's plan above its conversation (shared/plan.ts, server/plan/): folded to one line ("Plan · 3 of 7 done") and
// opened to its steps. The person adds, rewords, reorders and removes steps and sets their states; the agent hears of it
// with their next message. A goal's rounds are steps the goal keeps.
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, ChevronDown, CircleAlert, History, ListChecks, Plus, Target, Trash2, X } from 'lucide-react';
import { currentStep, planCount, planLine, STEP_STATES, type Plan, type PlanStep, type PlanVersion, type StepState } from '@shared/plan';
import type { SessionSummary } from '@shared/types';
import { LOCALE } from '../../i18n/locale';
import { ago } from '../../lib/format';
import { cx, IconButton, inputCls, Popover, useConfirm } from '../../components/ui';
import { planApi, usePlan, usePlanUi } from './state';

/** The states in words, as the dictionaries have them. */
const STATE_LABEL: Record<StepState, string> = { todo: 'To do', working: 'Working', done: 'Done', needs_you: 'Needs you', failed: 'Failed' };

/** The round mark of a state: the same circle as the to-do cards in the conversation, with a glyph for the states they lack. */
function Mark({ state }: { state: StepState }) {
  return (
    <span
      className={cx(
        'flex h-4 w-4 shrink-0 items-center justify-center rounded-full border transition-colors duration-300',
        state === 'done' && 'border-ok bg-ok text-bg',
        state === 'working' && 'border-busy',
        state === 'todo' && 'border-line-2',
        state === 'needs_you' && 'border-warn bg-warn/15 text-warn',
        state === 'failed' && 'border-err bg-err/15 text-err',
      )}
    >
      {state === 'done' && <Check size={10} strokeWidth={3.5} />}
      {state === 'working' && <span className="h-1.5 w-1.5 rounded-full bg-busy" />}
      {state === 'needs_you' && <CircleAlert size={10} strokeWidth={3} />}
      {state === 'failed' && <X size={10} strokeWidth={3.5} />}
    </span>
  );
}

/** A step's state: its mark, and a list of the five states over it (a native one, so a phone picks as it picks anything). */
function StateSelect({ step, onPick, disabled }: { step: PlanStep; onPick: (s: StepState) => void; disabled?: boolean }) {
  return (
    <span className="relative mt-[3px] flex h-5 w-5 shrink-0 items-center justify-center">
      <Mark state={step.state} />
      {!disabled && (
        <select
          aria-label={`State of the step ${step.text}`}
          title={STATE_LABEL[step.state]}
          value={step.state}
          onChange={(e) => onPick(e.target.value as StepState)}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        >
          {STEP_STATES.map((s) => (
            <option key={s} value={s}>
              {STATE_LABEL[s]}
            </option>
          ))}
        </select>
      )}
    </span>
  );
}

function StepRow({ k, step, plan }: { k: string; step: PlanStep; plan: Plan }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(step.text);
  const [note, setNote] = useState(false);
  const goal = step.round != null;
  const own = plan.steps.filter((x) => x.round == null);
  const at = own.findIndex((x) => x.id === step.id);
  const commit = () => {
    setEditing(false);
    const t = text.trim();
    if (t && t !== step.text) void planApi.edit(k, step.id, { text: t });
    else setText(step.text);
  };
  return (
    <li className="group flex items-start gap-2 rounded-lg px-1 py-1 hover:bg-bg-2/60 focus-within:bg-bg-2/60">
      <StateSelect step={step} disabled={goal} onPick={(s) => void planApi.edit(k, step.id, { state: s })} />
      <div className="min-w-0 flex-1 text-[13.5px] leading-snug">
        {editing ? (
          <input
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit();
              if (e.key === 'Escape') (setText(step.text), setEditing(false));
            }}
            className={cx(inputCls, 'h-7 px-2 text-[13.5px]')}
            aria-label="The step"
          />
        ) : (
          <button
            type="button"
            translate="no"
            disabled={goal}
            onClick={() => (setText(step.text), setEditing(true))}
            title={goal ? 'A round of the goal: the goal keeps it' : 'Click to reword'}
            className={cx('block w-full cursor-text text-left disabled:cursor-default', step.state === 'done' && 'text-fg-3 line-through', step.state === 'working' && 'font-medium')}
          >
            {step.text}
          </button>
        )}
        {(step.note || note) && !editing && (
          <div className="mt-0.5 text-[12.5px] text-fg-3">
            {note ? (
              <input
                autoFocus
                defaultValue={step.note ?? ''}
                placeholder="A note on this step"
                aria-label="A note on this step"
                onBlur={(e) => {
                  setNote(false);
                  if (e.target.value.trim() !== (step.note ?? '')) void planApi.edit(k, step.id, { note: e.target.value.trim() });
                }}
                onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                className={cx(inputCls, 'h-7 px-2 text-[12.5px]')}
              />
            ) : (
              <span translate="no">{step.note}</span>
            )}
          </div>
        )}
      </div>
      {goal ? (
        <span className="mt-0.5 flex shrink-0 items-center gap-1 text-[11.5px] text-fg-3" title="A round of the goal: the goal keeps it">
          <Target size={12} /> Goal
        </span>
      ) : (
        <span className="flex shrink-0 items-center opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 max-sm:opacity-100">
          {!step.note && !note && (
            <IconButton label="Add a note to this step" size="sm" onClick={() => setNote(true)}>
              <Plus size={13} />
            </IconButton>
          )}
          <IconButton label="Move up" size="sm" disabled={at <= 0} onClick={() => void planApi.move(k, step.id, at - 1)}>
            <ArrowUp size={13} />
          </IconButton>
          <IconButton label="Move down" size="sm" disabled={at >= own.length - 1} onClick={() => void planApi.move(k, step.id, at + 1)}>
            <ArrowDown size={13} />
          </IconButton>
          <IconButton label="Remove this step" size="sm" onClick={() => void planApi.remove(k, step.id)}>
            <X size={13} />
          </IconButton>
        </span>
      )}
    </li>
  );
}

const when = (at: number) => new Date(at).toLocaleString(LOCALE, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const who: Record<string, string> = { you: 'You', agent: 'The agent', goal: 'The goal' };

/** The plan's earlier versions: who changed what, and a button to put one back. */
function Versions({ k, plan, anchor, onClose }: { k: string; plan: Plan; anchor: React.RefObject<HTMLElement | null>; onClose: () => void }) {
  const [list, setList] = useState<Omit<PlanVersion, 'steps' | 'notes'>[] | null>(null);
  useEffect(() => {
    let live = true;
    planApi
      .versions(k)
      .then((v) => live && setList(v))
      .catch(() => live && setList([]));
    return () => {
      live = false;
    };
  }, [k, plan.version]);
  return (
    <Popover anchor={anchor} open onClose={onClose} width={360} title="Earlier versions" align="end">
      <div className="max-h-[320px] overflow-y-auto p-1">
        {list == null ? (
          <div className="px-3 py-3 text-[13px] text-fg-3">Loading…</div>
        ) : (
          list.map((v) => (
            <div key={v.version} className="flex items-start gap-2 rounded-lg px-2.5 py-2 text-[13px] hover:bg-bg-2">
              <div className="min-w-0 flex-1">
                <div translate="no" className="leading-snug">
                  {v.summary}
                </div>
                <div className="mt-0.5 text-[11.5px] text-fg-3">
                  {who[v.by]} · {when(v.at)}
                </div>
              </div>
              {v.version === plan.version ? (
                <span className="mt-0.5 shrink-0 text-[11.5px] text-fg-3">Now</span>
              ) : (
                <button
                  type="button"
                  className="mt-0.5 shrink-0 text-[12px] font-medium text-accent hover:underline"
                  onClick={async () => {
                    await planApi.restore(k, v.version);
                    onClose();
                  }}
                >
                  Go back to it
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </Popover>
  );
}

export function PlanDock({ s }: { s: SessionSummary }) {
  const k = s.key;
  const plan = usePlan(k, s.live?.status);
  const open = usePlanUi((x) => !!x.open[k]);
  const starting = usePlanUi((x) => !!x.starting[k]);
  const toggle = usePlanUi((x) => x.toggle);
  const done = usePlanUi((x) => x.done);
  const [draft, setDraft] = useState('');
  const [versions, setVersions] = useState(false);
  const versionsBtn = useRef<HTMLButtonElement>(null);
  const addRef = useRef<HTMLInputElement>(null);
  const [confirm, confirmNode] = useConfirm();
  const has = !!plan && (plan.steps.length > 0 || plan.notes.length > 0);
  useEffect(() => {
    if (open && starting) addRef.current?.focus();
  }, [open, starting]);
  if (!has && !starting) return null;
  const steps = plan?.steps ?? [];
  const { done: n, total } = planCount(steps);
  const now = currentStep(steps);
  const add = async () => {
    const t = draft.trim();
    if (!t) return;
    setDraft('');
    done(k);
    await planApi.add(k, t);
    addRef.current?.focus();
  };
  return (
    <div data-tip="plan" className="mx-3 mt-2 shrink-0 sm:mx-auto sm:w-[calc(100%-48px)] sm:max-w-[800px]">
      <div className="rounded-xl border border-line bg-bg-1 text-[13px]">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => toggle(k)}
          className="flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left hover:bg-bg-2/50"
        >
          <ListChecks size={14} className="shrink-0 text-fg-3" />
          <span className="shrink-0 font-medium text-fg-2">{planLine(steps)}</span>
          {total > 0 && (
            <span className="h-1.5 w-12 shrink-0 overflow-hidden rounded-full bg-bg-3 max-sm:hidden" aria-hidden>
              <span className="block h-full rounded-full bg-ok transition-[width] duration-500" style={{ width: `${(n / total) * 100}%` }} />
            </span>
          )}
          {!open && now && (
            <span translate="no" className="min-w-0 flex-1 truncate text-fg-3">
              · {now.text}
            </span>
          )}
          {open && <span className="flex-1" />}
          {plan?.unseen && !open && <span className="shrink-0 text-[11.5px] text-warn max-sm:hidden">Your changes reach the agent with your next message</span>}
          <ChevronDown size={14} className={cx('shrink-0 text-fg-3 transition-transform', open && 'rotate-180')} />
        </button>
        {open && (
          <div className="anim-expand border-t border-line px-2 pt-1.5 pb-2">
            {steps.length > 0 && (
              <ul className="max-h-[min(42vh,380px)] space-y-0.5 overflow-y-auto pr-0.5">
                {steps.map((x) => (
                  <StepRow key={x.id} k={k} step={x} plan={plan!} />
                ))}
              </ul>
            )}
            {plan && plan.notes.length > 0 && (
              <div className="mx-1 mt-2 space-y-1 border-t border-line pt-2 text-[12.5px] text-fg-3">
                {plan.notes.slice(-4).map((x, i) => (
                  <div key={`${x.at}-${i}`} className="flex gap-2">
                    <span className="shrink-0">{who[x.by]}:</span>
                    <span translate="no" className="min-w-0 flex-1">
                      {x.text}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-1.5 flex items-center gap-1.5 px-1">
              <input
                ref={addRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void add()}
                placeholder={steps.length ? 'Add a step' : 'Add the first step of the plan'}
                aria-label="Add a step"
                className={cx(inputCls, 'h-8 flex-1 text-[13.5px]')}
              />
              <IconButton label="Add a step" size="sm" disabled={!draft.trim()} onClick={() => void add()}>
                <Plus size={15} />
              </IconButton>
              {has && (
                <>
                  <IconButton ref={versionsBtn} label="Earlier versions" size="sm" active={versions} onClick={() => setVersions((v) => !v)}>
                    <History size={14} />
                  </IconButton>
                  <IconButton
                    label="Clear the plan"
                    size="sm"
                    onClick={async () => {
                      if (await confirm({ title: 'Clear the plan?', body: 'Its steps, notes and earlier versions are removed. The agent’s own to-do list in the conversation stays.', confirm: 'Clear', danger: true })) void planApi.clear(k);
                    }}
                  >
                    <Trash2 size={14} />
                  </IconButton>
                </>
              )}
            </div>
            {plan?.unseen && <div className="mt-1.5 px-2 text-[12px] text-warn">Your changes reach the agent with your next message.</div>}
            {plan && has && plan.updated > 0 && <div className="mt-1 px-2 text-[11.5px] text-fg-3">Changed {ago(plan.updated)}</div>}
          </div>
        )}
        {versions && plan && <Versions k={k} plan={plan} anchor={versionsBtn} onClose={() => setVersions(false)} />}
      </div>
      {confirmNode}
    </div>
  );
}
