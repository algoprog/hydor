// Rules in the pages (server/rules): what agents may do, by target. Settings → Capabilities → Rules holds everyone's
// rules and lists the others; an agent's page, a project's Rules tab and a session's Options hold their own. A rule is
// written in words, then shown back as Hydor reads it, with examples it would and would not match, before it is saved.
// Also here: the Test a rule box, the quiet line a Block or an Ask leaves in a session, the rule on an approval card,
// and the card's offer to make a rule of a step allowed again and again.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Bot, FlaskConical, FolderKanban, MessageSquare, ShieldBan, ShieldCheck, ShieldQuestion, Trash2, TriangleAlert, Users } from 'lucide-react';
import {
  targetPieces,
  type RuleAction,
  type RuleDraft,
  type RuleExample,
  type RuleLayer,
  type RuleNote,
  type RuleOffer,
  type RuleReach,
  type RuleRef,
  type RuleTarget,
  type RuleVerdict,
  type Rule,
} from '@shared/rules';
import type { SessionNote } from '@shared/features';
import { api, del, enc, post, put } from '../../lib/api';
import { useFeatureEvent } from '../../lib/featureEvents';
import { go, openSession, projectHref } from '../../lib/nav';
import { toast, toastError } from '../../lib/store';
import { Badge, Button, cx, Dialog, IconButton, inputCls, Segmented, Switch, Throbber, useConfirm } from '../../components/ui';
import { EmptyRow, Group, Select, Stack } from '../settings/kit';

/** A rule as the server shows it: in words, with where it is not enforced, and its agent's, project's or session's name. */
export interface RuleView extends Rule {
  text: string;
  gaps: { program: string; why: string }[];
  scopeName?: string;
  /** In a session's list: whether its program enforces it now. */
  reach?: RuleReach;
}

type Draft = RuleDraft & { text: string };
type Example = RuleExample & { unsure?: boolean };

export const ACTION_ICON = {
  allow: ShieldCheck,
  ask: ShieldQuestion,
  block: ShieldBan,
} as const;
const ACTION_TONE = { allow: 'ok', ask: 'warn', block: 'err' } as const;
const ACTION_WORD: Record<RuleAction, string> = {
  allow: 'Allow',
  ask: 'Ask',
  block: 'Block',
};
const ACTION_HINT: Record<RuleAction, string> = {
  allow: 'Goes ahead without asking',
  ask: 'Waits for your OK',
  block: 'Never done',
};

const LAYER_WORD: Record<RuleLayer, string> = {
  everyone: 'Every session',
  agent: 'This agent',
  project: 'This project',
  session: 'This session',
};
const LAYER_ICON: Record<RuleLayer, ReactNode> = {
  everyone: <Users size={13} />,
  agent: <Bot size={13} />,
  project: <FolderKanban size={13} />,
  session: <MessageSquare size={13} />,
};

/** Where a rule comes from, by name where it has one. */
function layerName(r: { layer: RuleLayer; scopeName?: string }): ReactNode {
  if (r.layer === 'everyone') return 'Every session';
  if (r.scopeName) return <span translate="no">{r.scopeName}</span>;
  return LAYER_WORD[r.layer];
}

export function ActionBadge({ action }: { action: RuleAction }) {
  const I = ACTION_ICON[action];
  return (
    <Badge tone={ACTION_TONE[action]} className="gap-1">
      <I size={11} />
      {ACTION_WORD[action]}
    </Badge>
  );
}

/** The rule's structure in plain words: each target a row of pieces (what, where, except), the targets joined by "or". */
export function RulePieces({ targets, className }: { targets: RuleTarget[]; className?: string }) {
  return (
    <div className={cx('space-y-1', className)}>
      {targets.map((t, i) => (
        <div key={i} className="flex flex-wrap items-center gap-1.5 text-[12.5px]">
          {i > 0 && <span className="text-fg-3">or</span>}
          {targetPieces(t).map((p, j) => (
            <span key={j} className="inline-flex max-w-full min-w-0 items-baseline gap-1 rounded-md bg-bg-2 px-2 py-0.5">
              <span className={p.value ? 'shrink-0 text-fg-3' : 'text-fg-2'}>{p.label}</span>
              {p.value && (
                <span translate="no" className="min-w-0 truncate font-mono text-[12px] text-fg">
                  {p.value}
                </span>
              )}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Where a rule is not enforced, and why: a quiet warning under it. */
function Gaps({ gaps }: { gaps: { program: string; why: string }[] }) {
  const [open, setOpen] = useState(false);
  if (!gaps.length) return null;
  return (
    <div className="text-[12px] leading-snug">
      <button type="button" onClick={() => setOpen((o) => !o)} className="inline-flex items-center gap-1 text-warn hover:underline">
        <TriangleAlert size={12} className="shrink-0" />
        <span>Not enforced here:</span>
        <span translate="no">{gaps.map((g) => g.program).join(', ')}</span>
      </button>
      {open && (
        <ul className="mt-1 space-y-1 pl-4 text-fg-3">
          {gaps.map((g) => (
            <li key={g.program}>
              <span translate="no" className="text-fg-2">
                {g.program}
              </span>
              : {g.why}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---- the lists -------------------------------------------------------------------------------------------------

/** The rules of a layer (and its scope), read again when any rule changes. */
export function useRules(layer?: RuleLayer, scope?: string): [RuleView[] | null, () => void] {
  const [rules, setRules] = useState<RuleView[] | null>(null);
  const q = new URLSearchParams({
    ...(layer ? { layer } : {}),
    ...(layer && scope !== undefined ? { scope } : {}),
  }).toString();
  const load = () => {
    api<{ rules: RuleView[] }>(`/api/rules${q ? `?${q}` : ''}`).then((r) => setRules(r.rules), toastError);
  };
  useEffect(load, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  useFeatureEvent('rules', load);
  return [rules, load];
}

/** How many rules a layer has, for a summary line. */
export function RulesCount({ layer, scope }: { layer: RuleLayer; scope: string }) {
  const [rules] = useRules(layer, scope);
  const n = rules?.filter((r) => r.on).length ?? 0;
  return <span>{!rules ? '…' : !n ? 'None yet' : n === 1 ? '1 rule' : `${n} rules`}</span>;
}

/** One rule: what happens, the words it was written in, how Hydor reads it, where it is not enforced; on or off, delete. */
function RuleRow({ r, from, editable = true, reach }: { r: RuleView; from?: ReactNode; editable?: boolean; reach?: RuleReach }) {
  const [confirm, confirmNode] = useConfirm();
  const [busy, setBusy] = useState(false);
  const toggle = async (on: boolean) => {
    setBusy(true);
    try {
      await put(`/api/rules/${enc(r.id)}`, { on });
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (
      !(await confirm({
        title: 'Delete this rule?',
        body: <span translate="no">{r.words || r.text}</span>,
        confirm: 'Delete',
        danger: true,
      }))
    )
      return;
    try {
      await del(`/api/rules/${enc(r.id)}`);
    } catch (e) {
      toastError(e);
    }
  };
  return (
    <div className={cx('flex items-start gap-3 px-3.5 py-3', !r.on && 'opacity-60')}>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <ActionBadge action={r.action} />
          <span translate="no" className="min-w-0 text-[14px] leading-snug text-fg">
            {r.words || r.text}
          </span>
        </div>
        <RulePieces targets={r.targets} />
        {from && <div className="flex items-center gap-1 text-[12px] text-fg-3">{from}</div>}
        {reach && !reach.enforced ? (
          <div className="flex items-start gap-1 text-[12px] leading-snug text-warn">
            <TriangleAlert size={12} className="mt-0.5 shrink-0" />
            <span>
              <span className="font-medium">Not enforced here.</span> {reach.why}
            </span>
          </div>
        ) : (
          !reach && <Gaps gaps={r.gaps} />
        )}
      </div>
      {editable && (
        <div className="flex shrink-0 items-center gap-1">
          <Switch on={r.on} onChange={toggle} disabled={busy} label={r.on ? 'On: checked before every step' : 'Off: kept, but not checked'} />
          <IconButton label="Delete" size="sm" onClick={remove}>
            <Trash2 size={14} />
          </IconButton>
        </div>
      )}
      {confirmNode}
    </div>
  );
}

/** A layer's rules, the box to write a new one in words, and the Test a rule box. */
export function RulesPanel({ layer, scope = '', cwd, sessionKey, intro }: { layer: RuleLayer; scope?: string; cwd?: string; sessionKey?: string; intro?: ReactNode }) {
  const [rules] = useRules(layer, scope);
  return (
    <div data-i18n="rules">
      <Stack>
        <Group title="Rules" hint={intro}>
          {!rules ? (
            <div className="flex justify-center py-6 text-fg-3">
              <Throbber />
            </div>
          ) : !rules.length ? (
            <EmptyRow>No rules here yet. Write one below.</EmptyRow>
          ) : (
            rules.map((r) => <RuleRow key={r.id} r={r} />)
          )}
        </Group>
        <Group title="New rule" hint="Say what agents may or may not do, in your own words. Hydor shows it back before it counts.">
          <RuleComposer layer={layer} scope={scope} cwd={cwd} />
        </Group>
        <Group title="Test a rule" hint="A command, a file, a tool call or a web address: what your rules would do with it.">
          <RuleTester layer={layer} scope={scope} cwd={cwd} sessionKey={sessionKey} />
        </Group>
      </Stack>
    </div>
  );
}

// ---- words to a rule ---------------------------------------------------------------------------------------------

const IDEAS = ['Never push to main in owner/repo', 'Ask before sending any email', 'Drive: only change files the agent made', 'Never delete files outside the session folder', 'Always allow npm test'];

function ExampleList({ title, items, tone }: { title: string; items: Example[]; tone: 'match' | 'no' }) {
  return (
    <div className="min-w-0 flex-1 basis-56">
      <div className="mb-1 text-[12px] font-medium text-fg-2">{title}</div>
      {!items.length ? (
        <div className="text-[12px] text-fg-3">None</div>
      ) : (
        <ul className="space-y-1">
          {items.map((e) => (
            <li key={e.text} className="flex items-start gap-1.5 text-[12.5px]">
              <span className={cx('mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full', tone === 'match' ? 'bg-accent' : 'bg-fg-3/60')} />
              <span className="min-w-0">
                <code translate="no" className="font-mono text-[12px] break-all text-fg">
                  {e.text}
                </code>
                {e.unsure && <span className="ml-1.5 text-fg-3">(it may apply: it asks)</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The rule as Hydor reads it, with what it would match and not: the shown-back step before it is saved. */
export function DraftView({ draft, onAction, busy }: { draft: Draft; onAction?: (a: RuleAction) => void; busy?: boolean }) {
  return (
    <div className="space-y-3">
      {onAction && (
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            size="sm"
            value={draft.action}
            onChange={(a) => !busy && onAction(a)}
            options={(['allow', 'ask', 'block'] as RuleAction[]).map((a) => {
              const I = ACTION_ICON[a];
              return {
                value: a,
                label: ACTION_WORD[a],
                icon: <I size={13} />,
                title: ACTION_HINT[a],
              };
            })}
          />
          <span className="text-[12px] text-fg-3">{ACTION_HINT[draft.action]}</span>
        </div>
      )}
      <RulePieces targets={draft.targets} />
      {draft.unsure && (
        <div className="flex items-start gap-1.5 text-[12.5px] leading-snug text-warn">
          <TriangleAlert size={13} className="mt-0.5 shrink-0" />
          <span translate="no">{draft.unsure}</span>
        </div>
      )}
      <div className="flex flex-wrap gap-x-6 gap-y-3 rounded-lg border border-line bg-bg-1 px-3 py-2.5">
        <ExampleList title="Would match" items={draft.examples.match} tone="match" />
        <ExampleList title="Would not match" items={draft.examples.noMatch} tone="no" />
      </div>
    </div>
  );
}

/** Words → the rule shown back → saved. */
export function RuleComposer({ layer, scope = '', cwd, onSaved }: { layer: RuleLayer; scope?: string; cwd?: string; onSaved?: () => void }) {
  const [words, setWords] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const make = async () => {
    if (!words.trim()) return;
    setBusy(true);
    try {
      setDraft(
        await post<Draft>('/api/rules/draft', {
          words: words.trim(),
          ...(cwd ? { cwd } : {}),
        }),
      );
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  // Another action: the examples sorted again, since an Allow covers a step only when all of it is covered.
  const reaction = async (action: RuleAction) => {
    if (!draft) return;
    setBusy(true);
    try {
      const r = await post<{ examples: Draft['examples'] }>('/api/rules/examples', { action, targets: draft.targets, ...(cwd ? { cwd } : {}) });
      setDraft({ ...draft, action, examples: r.examples });
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (!draft) return;
    setBusy(true);
    try {
      await post('/api/rules', {
        layer,
        scope,
        action: draft.action,
        words: words.trim(),
        targets: draft.targets,
      });
      setWords('');
      setDraft(null);
      toast('Rule saved: every step is checked against it from now on', 'ok');
      onSaved?.();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3 p-3">
      {!draft ? (
        <>
          <textarea
            rows={2}
            maxLength={400}
            value={words}
            onChange={(e) => setWords(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void make();
              }
            }}
            placeholder="Never push to main in algoprog/hydor"
            aria-label="The rule, in your words"
            className={cx(inputCls, 'h-auto resize-y py-2 text-[13.5px] leading-relaxed')}
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {!words.trim() &&
              IDEAS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setWords(t)}
                  className="rounded-full border border-line px-2.5 py-0.5 text-[12px] text-fg-2 transition-colors hover:border-accent/50 hover:text-fg"
                >
                  {t}
                </button>
              ))}
            <Button size="sm" variant="primary" className="ml-auto" disabled={busy || !words.trim()} onClick={make}>
              {busy ? <Throbber size={13} /> : null}
              Make the rule
            </Button>
          </div>
        </>
      ) : (
        <>
          <div className="space-y-0.5">
            <div className="text-[12px] text-fg-3">How Hydor reads it</div>
            <div translate="no" className="text-[13.5px] text-fg">
              “{words.trim()}”
            </div>
          </div>
          <DraftView draft={draft} onAction={reaction} busy={busy} />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setDraft(null)}>
              Change the words
            </Button>
            <Button size="sm" variant="primary" disabled={busy} onClick={save}>
              Save rule
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

// ---- Test a rule ------------------------------------------------------------------------------------------------

interface Tested {
  verdict: RuleVerdict;
  call: string;
  rules: number;
}

export function VerdictLine({ v, call }: { v: RuleVerdict; call: string }) {
  const I = v.action ? ACTION_ICON[v.action] : ShieldCheck;
  const head = !v.action
    ? 'No rule applies: the agent’s own permissions decide'
    : v.action === 'block'
      ? 'Blocked'
      : v.action === 'ask'
        ? v.unsure
          ? 'Asks first: a Block may apply'
          : 'Asks first'
        : 'Allowed without asking';
  return (
    <div className="space-y-1.5 rounded-lg border border-line bg-bg-1 px-3 py-2.5">
      <div className={cx('flex items-center gap-2 text-[13.5px] font-medium', v.action === 'block' ? 'text-err' : v.action === 'ask' ? 'text-warn' : v.action === 'allow' ? 'text-ok' : 'text-fg-2')}>
        <I size={15} className="shrink-0" />
        {head}
      </div>
      {v.rule && (
        <div className="flex flex-wrap items-baseline gap-x-1.5 text-[12.5px] text-fg-2">
          <span>By the rule</span>
          <span translate="no" className="text-fg">
            “{v.rule.words}”
          </span>
          <span className="text-fg-3">{LAYER_WORD[v.rule.layer]}</span>
        </div>
      )}
      {/* The part that decided it, when it is not the whole step (one command of several, a reason the step was not clear). */}
      {v.why && v.why.trim() !== call.trim() && (
        <div className="text-[12px] text-fg-3">
          Why: <span translate="no">{v.why}</span>
        </div>
      )}
      <div className="text-[12px] text-fg-3">
        Read as:{' '}
        <code translate="no" className="font-mono break-all text-fg-2">
          {call}
        </code>
      </div>
    </div>
  );
}

/** A step in, the verdict and the rule behind it out: with the rules of this layer and those above it. */
export function RuleTester({ layer, scope = '', cwd, sessionKey }: { layer: RuleLayer; scope?: string; cwd?: string; sessionKey?: string }) {
  const [text, setText] = useState('');
  const [out, setOut] = useState<Tested | null>(null);
  const [busy, setBusy] = useState(false);
  const test = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try {
      const body = {
        text: text.trim(),
        ...(cwd ? { cwd } : {}),
        ...(sessionKey ? { key: sessionKey } : layer === 'agent' ? { agent: scope } : layer === 'project' ? { project: scope } : {}),
      };
      setOut(await post<Tested>('/api/rules/test', body));
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-2.5 p-3">
      <div className="flex gap-2">
        <input
          value={text}
          onChange={(e) => (setText(e.target.value), setOut(null))}
          onKeyDown={(e) => e.key === 'Enter' && void test()}
          placeholder="git push origin main   ·   write ~/.ssh/config   ·   gmail: send_email {}   ·   https://…"
          aria-label="A step to test"
          className={cx(inputCls, 'min-w-0 flex-1 font-mono text-[12.5px]')}
        />
        <Button size="sm" variant="secondary" disabled={busy || !text.trim()} onClick={test}>
          <FlaskConical size={14} />
          Test
        </Button>
      </div>
      {out && <VerdictLine v={out.verdict} call={out.call} />}
    </div>
  );
}

// ---- Settings → Capabilities → Rules ---------------------------------------------------------------------------

const OTHERS: { layer: RuleLayer; title: string }[] = [
  { layer: 'agent', title: 'For an agent' },
  { layer: 'project', title: 'For a project' },
  { layer: 'session', title: 'For one session' },
];

function openScope(r: RuleView) {
  if (r.layer === 'agent') go(`/agents/${enc(r.scope)}`);
  else if (r.layer === 'project') go(projectHref(r.scope, 'rules'));
  else if (r.layer === 'session') openSession(r.scope);
}

export function RulesSettings() {
  const [all] = useRules();
  return (
    <div data-i18n="rules">
      <Stack>
        <RulesPanel
          layer="everyone"
          intro={
            <>
              Every agent in every session keeps to these. Where several rules apply, the strictest wins: <b>Block</b> over <b>Ask</b> over <b>Allow</b>.
            </>
          }
        />
        {OTHERS.map(({ layer, title }) => {
          const rows = (all ?? []).filter((r) => r.layer === layer);
          if (!rows.length) return null;
          return (
            <Group key={layer} title={title} hint="Changed where they belong: open one to see its page">
              {rows.map((r) => (
                <RuleRow
                  key={r.id}
                  r={r}
                  from={
                    <button type="button" onClick={() => openScope(r)} className="inline-flex items-center gap-1 text-accent hover:underline">
                      {LAYER_ICON[r.layer]}
                      {layerName(r)}
                    </button>
                  }
                />
              ))}
            </Group>
          );
        })}
      </Stack>
    </div>
  );
}

// ---- a session's rules ----------------------------------------------------------------------------------------

interface SessionRules {
  rules: (RuleView & { reach: RuleReach })[];
  program?: string;
  layers: {
    agent?: { id: string; name: string };
    projects: { id: string; name: string }[];
  };
}

export function useSessionRules(key: string | null): SessionRules | null {
  const [v, setV] = useState<SessionRules | null>(null);
  const load = () => {
    if (key) api<SessionRules>(`/api/sessions/${enc(key)}/rules`).then(setV, () => setV(null));
  };
  useEffect(load, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useFeatureEvent('rules', load);
  return v;
}

/** Every rule that reaches a session (whether its program enforces each), and its own rules to add. */
export function SessionRulesDialog({ sessionKey, cwd, open, onClose }: { sessionKey: string; cwd?: string; open: boolean; onClose: () => void }) {
  const v = useSessionRules(open ? sessionKey : null);
  const mine = (v?.rules ?? []).filter((r) => r.layer === 'session');
  const above = (v?.rules ?? []).filter((r) => r.layer !== 'session');
  const unenforced = (v?.rules ?? []).filter((r) => !r.reach.enforced).length;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      width={680}
      part="rules"
      title="Rules"
      footer={
        <>
          <Button size="sm" variant="ghost" className="mr-auto" onClick={() => (onClose(), go('/settings?s=rules'))}>
            Every session’s rules
          </Button>
          <Button size="sm" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      {!v ? (
        <div className="flex justify-center py-8 text-fg-3">
          <Throbber />
        </div>
      ) : (
        <div className="space-y-5">
          <p className="text-[12.5px] leading-snug text-fg-3">
            Hydor checks each step against these before it runs. The strictest wins: <b>Block</b> over <b>Ask</b> over <b>Allow</b>.
            {unenforced > 0 && v.program && (
              <>
                {' '}
                <span className="text-warn">{unenforced === 1 ? `${v.program} cannot enforce one of them here.` : `${v.program} cannot enforce ${unenforced} of them here.`}</span>
              </>
            )}
          </p>
          <Group title="This session’s own">{!mine.length ? <EmptyRow>None yet: write one below.</EmptyRow> : mine.map((r) => <RuleRow key={r.id} r={r} reach={r.reach} />)}</Group>
          {above.length > 0 && (
            <Group title="From every session, its agent and its projects" hint="Change these where they belong">
              {above.map((r) => (
                <RuleRow
                  key={r.id}
                  r={r}
                  reach={r.reach}
                  editable={false}
                  from={
                    <span className="inline-flex items-center gap-1">
                      {LAYER_ICON[r.layer]}
                      {r.layer === 'agent' ? (
                        <span translate="no">{v.layers.agent?.name ?? r.scopeName}</span>
                      ) : r.layer === 'project' ? (
                        <span translate="no">{v.layers.projects.find((p) => p.id === r.scope)?.name ?? r.scopeName}</span>
                      ) : (
                        'Every session'
                      )}
                    </span>
                  }
                />
              ))}
            </Group>
          )}
          <Group title="New rule for this session">
            <RuleComposer layer="session" scope={sessionKey} cwd={cwd} />
          </Group>
          <Group title="Test a rule">
            <RuleTester layer="session" scope={sessionKey} sessionKey={sessionKey} cwd={cwd} />
          </Group>
        </div>
      )}
    </Dialog>
  );
}

// ---- in the conversation ----------------------------------------------------------------------------------------

/** The quiet line a Block or an Ask leaves under its turn. */
export function RuleNoteView({ note }: { note: SessionNote; sessionKey: string }) {
  const d = note.data as RuleNote;
  if (!d?.rule) return null;
  const I = ACTION_ICON[d.action];
  return (
    <div data-i18n="rules" className="mt-2 flex min-w-0 items-center gap-1.5 text-[12.5px] text-fg-3">
      <I size={13} className={cx('shrink-0', d.action === 'block' ? 'text-err/80' : 'text-warn/80')} />
      <span className="shrink-0">{d.action === 'block' ? 'Blocked by your rule' : d.unsure ? 'Asked first: your rule may apply' : 'Asked first by your rule'}</span>
      <span translate="no" className="min-w-0 truncate text-fg-2">
        “{d.rule.words}”
      </span>
      {d.call && (
        <code translate="no" className="hidden min-w-0 max-w-[40%] truncate font-mono text-[11.5px] sm:inline">
          {d.call}
        </code>
      )}
    </div>
  );
}

/** On an approval card: the rule that asks. */
export function RuleMark({ rule }: { rule: RuleRef & { unsure?: boolean } }) {
  const I = ACTION_ICON[rule.action];
  return (
    <div data-i18n="rules" className="flex items-start gap-1.5 text-[12.5px] leading-snug text-fg-2">
      <I size={14} className="mt-px shrink-0 text-warn" />
      <span>
        {rule.unsure ? 'Your rule may apply, so it asks: ' : rule.action === 'block' ? 'Your rule blocks this: ' : 'Your rule asks first: '}
        <span translate="no" className="text-fg">
          “{rule.words}”
        </span>{' '}
        <span className="text-fg-3">({LAYER_WORD[rule.layer]})</span>
      </span>
    </div>
  );
}

/** On an approval card: after the same kind of step was allowed again and again, an offer to make it a rule. */
export function RuleOfferBox({ offer, sessionKey, onAllow, busy }: { offer: RuleOffer; sessionKey: string; onAllow: () => void; busy?: boolean }) {
  const [gone, setGone] = useState(false);
  const [layer, setLayer] = useState<string>('everyone');
  const [saving, setSaving] = useState(false);
  const v = useSessionRules(gone ? null : sessionKey);
  const asked = useRef(false);
  if (gone) return null;
  const places = [
    { value: 'everyone', label: 'Every session' },
    ...(v?.layers.agent
      ? [
          {
            value: `agent:${v.layers.agent.id}`,
            label: <span translate="no">{v.layers.agent.name}</span>,
          },
        ]
      : []),
    ...(v?.layers.projects ?? []).map((p) => ({
      value: `project:${p.id}`,
      label: <span translate="no">{p.name}</span>,
    })),
    { value: `session:${sessionKey}`, label: 'This session' },
  ];
  const make = async () => {
    if (asked.current) return;
    asked.current = true;
    setSaving(true);
    const [l, ...rest] = layer.split(':');
    try {
      await post('/api/rules', {
        layer: l,
        scope: rest.join(':'),
        action: 'allow',
        words: offer.words,
        targets: offer.targets,
      });
      toast('Rule saved: steps like this go ahead without asking', 'ok');
      setGone(true);
      onAllow();
    } catch (e) {
      asked.current = false;
      toastError(e);
    } finally {
      setSaving(false);
    }
  };
  const dismiss = async () => {
    setGone(true);
    try {
      await post('/api/rules/offers/dismiss', { kind: offer.kind });
    } catch {}
  };
  return (
    <div data-tip="rules" data-i18n="rules" className="space-y-2 rounded-lg border border-accent/30 bg-accent/[0.06] px-3 py-2.5">
      <div className="flex items-start gap-1.5 text-[12.5px] leading-snug text-fg-2">
        <ShieldCheck size={14} className="mt-px shrink-0 text-accent" />
        <span>
          <span>{`You allowed steps like this ${offer.times} times. Allow them from now on?`}</span>{' '}
          <span translate="no" className="text-fg">
            “{offer.words}”
          </span>
        </span>
      </div>
      <RulePieces targets={offer.targets} />
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[12px] text-fg-3">For</span>
        <Select label="Where the rule counts" value={layer} onChange={setLayer} options={places} width={240} />
        <Button size="sm" variant="primary" disabled={busy || saving} onClick={make}>
          Allow and make it a rule
        </Button>
        <Button size="sm" variant="ghost" disabled={saving} onClick={dismiss}>
          Don’t offer again
        </Button>
      </div>
    </div>
  );
}
