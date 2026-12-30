// Comments resolved with AI: Resolve with AI on a comment, on all the open ones at the top of an editor's comments, or
// Ask AI as a new comment is written, sends a request at once (nothing to type) to the agent of the place the editor is
// in: Pages' Ask panel, the conversation the page or LaTeX file is beside, or Files' Ask panel for a LaTeX file. Another
// agent or model can be picked for it (WhoPicker, at the top of the comments and beside Ask AI; Resolve with… in a comment's menu, for
// that one alone): its requests go on in a conversation of its own (comment-who.ts). The agent makes the
// change each comment asks for and, in the same save, replies to it saying what it changed and resolves it; a comment
// that only asks something gets an answer and stays open. The request (shared/comment-asks.ts) names each comment by
// its id, where it is, the words it is on, what it says and its replies, so the agent finds it with get_page. While the
// agent works (and while the request waits its turn behind another), the comments it is about say so, and the row at
// the top counts them.
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { ChevronDown, Sparkles } from 'lucide-react';
import { assistantExtra, DEFAULT_ASSISTANT } from '@shared/assistants';
import { isConfidential } from '@shared/confidential';
import { sameProgram, sessionPrograms } from '@shared/programs';
import type { SessionSummary } from '@shared/types';
import { post } from '../../../lib/api';
import { openSession } from '../../../lib/nav';
import { saveStart, startSettings } from '../../../lib/start';
import { toastError, useApp, useSessions, useToasts } from '../../../lib/store';
import { AgentIcon, agentName } from '../../../components/AgentIcon';
import { catalogNow, ModelMenu, modelLabel, namedModel, useCatalog } from '../../../components/AgentPickers';
import { cx, MenuSep, OptionRow, Popover, Switch } from '../../../components/ui';
import { assistantIn, useAssistants } from '../../assistants/state';
import { tr } from '../../../i18n/runtime';
import { askRunNow, startAsked, useAskRun, type AskRun, type RunPick } from '../../guide/ask';
import { accessFits, commentMode, goesOnIn, keptPick, readPick, wentTo, type KeptPick, type Went } from './comment-who';

/** What an editor gets from the place it is in: how to ask an agent, and the comments an agent is at work on now. */
export interface CommentAi {
  /**
   * Sends the request now (the place saves unsaved changes first), about the comments with these ids. `once`: with this
   * agent and model for this request alone (null: the place's own), whatever is picked.
   */
  ask: (prompt: string, ids: string[], once?: RunPick | null) => void;
  /** The ids of the comments an agent is at work on (or that wait their turn). */
  busy: ReadonlySet<string>;
}

/** Sends a message to a conversation: after its turn when its agent is at work, else now. */
export async function sendToSession(key: string, text: string) {
  await post(`/api/sessions/${encodeURIComponent(key)}/${atWork(useSessions.getState().byKey[key]) ? 'queue' : 'message'}`, { text });
}

/**
 * What a session started to resolve comments starts with, wherever they are: full access (unless turned off in the
 * menu), the General agent with its connections, and the mark that keeps it out of the sidebar (offSidebar).
 */
export async function commentStart(run: Pick<AskRun, 'agent' | 'acp'>): Promise<{ mode?: string; extra: Record<string, unknown> }> {
  const known = useAssistants.getState();
  if (!known.state) await known.load().catch(() => {});
  const general = assistantIn(useAssistants.getState().state, DEFAULT_ASSISTANT);
  return { mode: commentMode(run, !!startSettings().commentsAsk), extra: { comments: true, ...assistantExtra(general ?? { id: DEFAULT_ASSISTANT }) } };
}

/** Starts one, about a page or a file (`extra`); its key. */
export async function startForComments(run: AskRun, prompt: string, o: { cwd?: string; extra: Record<string, unknown> }): Promise<string> {
  const c = await commentStart(run);
  return startAsked(run, prompt, { cwd: o.cwd, mode: c.mode, extra: { ...o.extra, ...c.extra } });
}

/** Starts a session about the comments with nothing here to show it (no Ask panel): a notice says so, with Open. */
export async function askApart(prompt: string, pick: RunPick | null, o: { cwd?: string; extra: Record<string, unknown> }): Promise<string> {
  const run = askRunNow(pick);
  const at = await startForComments(run, prompt, o);
  useToasts.getState().push('info', tr('The comments went to a session of their own.'), { label: tr('Open'), run: () => openSession(at) }, run.label);
  return at;
}

/**
 * Beside the conversation `key`: into the conversation `to` (`named`, in front, says to that one what the request is
 * about, as it may be about several things), or, when that is null, as a session of its own run by `pick`.
 */
export async function askBeside(key: string, prompt: string, o: { pick: RunPick | null; to: string | null; named: string; cwd?: string; extra: Record<string, unknown> }): Promise<string> {
  if (o.to) {
    await sendToSession(o.to, o.to === key ? `${o.named}${prompt}` : prompt);
    return o.to;
  }
  const space = useSessions.getState().byKey[key]?.extra?.space;
  return askApart(prompt, o.pick, { cwd: o.cwd, extra: { ...o.extra, ...(space ? { space } : {}) } });
}

const atWork = (s: SessionSummary | undefined) => {
  const st = s?.live?.status;
  return st === 'working' || st === 'starting' || st === 'waiting';
};

// ---- who resolves them --------------------------------------------------------------------------------------------

/** An agent and model as they are shown. */
interface Shown extends RunPick {
  name?: string;
  /** "Claude Code · Opus 5.6". */
  label: string;
}

/** Who resolves the comments of a place, and how to pick another. */
export interface CommentWho {
  /** The agent and model picked; null: the place's own. */
  pick: RunPick | null;
  /** Who it comes to now. */
  now: Shown;
  /** The place's own: what it is, and who that comes to. */
  own: { label: string; now: Shown };
  set: (pick: RunPick | null) => void;
}

/** What the comments of an editor pick with; null where there is no choice (a confidential conversation, an older version). */
export const CommentWhoContext = createContext<CommentWho | null>(null);

/** The conversations requests went to, by place. */
const useWent = create<Record<string, Went>>(() => ({}));

/** A new request asked for in a place's Ask panel: its next comments start afresh too. */
export const forgetWent = (where: string) => useWent.setState((x) => ({ ...x, [where]: {} }));

const sessionModel = (s: SessionSummary) => s.live?.model ?? s.model ?? null;

/** Whether a conversation still runs on what was picked (yes while the page does not know its model yet). */
function runsOn(key: string, pick: RunPick | null): boolean {
  const s = useSessions.getState().byKey[key];
  if (!s || !pick) return true;
  if (!sameProgram({ agent: s.agent, acp: s.acpAgent }, { agent: pick.agent, acp: pick.acp ?? undefined })) return false;
  const model = sessionModel(s);
  const cat = catalogNow(pick.agent, pick.acp ?? undefined);
  return !model || !cat?.models.length || namedModel(cat, model) === namedModel(cat, pick.model);
}

function useShown(pick: RunPick | null): Shown {
  const run = useAskRun(pick);
  const name = useApp((s) => (run.agent === 'acp' ? s.boot?.acpAgents.find((a) => a.id === run.acp)?.name : undefined));
  return useMemo(() => ({ agent: run.agent, acp: run.acp, model: run.model, name, label: run.label }), [run.agent, run.acp, run.model, run.label, name]);
}

/** Who a conversation runs on; null for none. */
function useShownSession(key: string | null, or: Shown): Shown | null {
  const s = useSessions((x) => (key ? x.byKey[key] : undefined));
  const agent = s?.agent ?? or.agent;
  const acp = (s ? s.acpAgent : or.acp) ?? null;
  const cat = useCatalog(agent, acp ?? undefined);
  const model = s ? sessionModel(s) : null;
  const name = s?.acpName;
  const label = `${agentName(agent, name)} · ${modelLabel(cat, model)}`;
  return useMemo(() => (s ? { agent, acp, model, name, label } : null), [!s, agent, acp, model, name, label]);
}

/** In the Library and in Files, whose Ask panel requests go through: the pick is kept with the start page's, on every device. */
export function usePanelWho(where: string, current: string | null): CommentWho {
  const kept = useApp((s) => s.boot?.start?.comments);
  const acps = useApp((s) => s.boot?.acpAgents);
  const pick = useMemo(() => readPick(kept, acps), [kept, acps]);
  const went = useWent((x) => x[where]);
  const picked = useShown(pick);
  const last = useShown(null);
  const talk = useShownSession(goesOnIn(null, current, went ?? {}, () => true), last);
  return useMemo(
    () => ({
      pick,
      now: pick ? picked : (talk ?? last),
      own: talk ? { label: 'The conversation in the Ask panel', now: talk } : { label: 'As on the start page', now: last },
      set: (p) => saveStart({ comments: p && keptPick(p) }),
    }),
    [pick, picked, last, talk],
  );
}

const TALKS_KEY = 'wa.comments.who';
/** The picks made beside conversations, by conversation, in this browser: the latest 60. */
const useTalks = create<Record<string, KeptPick>>(() => {
  try {
    return JSON.parse(localStorage.getItem(TALKS_KEY) ?? '{}') as Record<string, KeptPick>;
  } catch {
    return {};
  }
});
function keepTalk(key: string, p: RunPick | null) {
  const { [key]: _was, ...rest } = useTalks.getState();
  const next = p ? { ...rest, [key]: keptPick(p) } : rest;
  useTalks.setState(next, true);
  try {
    localStorage.setItem(TALKS_KEY, JSON.stringify(Object.fromEntries(Object.entries(next).slice(-60))));
  } catch {
    // Private windows: it lasts as long as the page.
  }
}

/** Beside a conversation: that conversation, unless another is picked there. None for a confidential one, which its comments never leave. */
export function useTalkWho(key: string | null): CommentWho | null {
  const kept = useTalks((x) => (key ? x[key] : undefined));
  const acps = useApp((s) => s.boot?.acpAgents);
  const closed = useSessions((x) => !key || !x.byKey[key] || isConfidential(x.byKey[key].extra));
  const pick = useMemo(() => (closed ? null : readPick(kept, acps)), [closed, kept, acps]);
  const picked = useShown(pick);
  const talk = useShownSession(key, picked);
  return useMemo(() => (closed || !talk ? null : { pick, now: pick ? picked : talk, own: { label: 'This conversation', now: talk }, set: (p) => keepTalk(key!, p) }), [closed, key, pick, picked, talk]);
}

// ---- asking ------------------------------------------------------------------------------------------------------

/** A request on its way or being worked on: its comments, when it went, and its conversation (null until it has one). */
interface Asked {
  n: number;
  ids: string[];
  at: number;
  key: string | null;
}

/** The comments asked about, by the place they are in ("page:<id>", "file:<path>"…). */
const useAsked = create<Record<string, Asked[]>>(() => ({}));
let asks = 0;
const setAsked = (where: string, f: (l: Asked[]) => Asked[]) => useAsked.setState((x) => ({ ...x, [where]: f(x[where] ?? []) }));

/** Requests of a place go one at a time, so a second one finds the conversation the first started. */
const line = new Map<string, Promise<void>>();
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** An ask counts as at work this long before its conversation shows it is (a session starting, a message on its way). */
const FRESH_MS = 8000;

/**
 * The place's side of it: `where` names the page or file (null: no AI here, such as an older version); `current` is the
 * conversation it shows; `send` saves unsaved changes, then sends the request to the conversation `to`, or starts one
 * run by `pick` (null: the place's own agent) when that is null, and gives the conversation it went to (null: it did
 * not go). The comments asked about are at work while that conversation is (or has messages waiting), and for a few
 * seconds after, before it shows; once it stops, they are forgotten.
 */
export function useCommentAi(
  where: string | null,
  who: CommentWho | null,
  current: () => string | null,
  send: (prompt: string, pick: RunPick | null, to: string | null) => Promise<string | null>,
): CommentAi | undefined {
  const asked = useAsked((x) => (where ? x[where] : undefined));
  const work = useSessions((x) =>
    (asked ?? [])
      .map((a) => {
        const s = a.key ? x.byKey[a.key] : undefined;
        return !a.key || atWork(s) || (!!s?.queue?.length && !s.queueHeld) ? '1' : '0';
      })
      .join(''),
  );
  const [, tick] = useState(0);
  const now = Date.now();
  const left = (asked ?? []).filter((a, i) => work[i] === '1' || now - a.at < FRESH_MS);
  const ids = left.map((a) => a.n).join();
  // Seen again once the fresh time of the last one is over, to drop them when nothing is at work by then.
  const last = Math.max(0, ...left.map((a) => a.at));
  useEffect(() => {
    if (!last || Date.now() - last >= FRESH_MS) return;
    const t = setTimeout(() => tick((n) => n + 1), FRESH_MS + 50 - (Date.now() - last));
    return () => clearTimeout(t);
  }, [last]);
  useEffect(() => {
    if (where && asked && asked.length > left.length) {
      const keep = new Set(left.map((a) => a.n));
      const seen = new Set(asked.map((a) => a.n));
      setAsked(where, (l) => l.filter((a) => keep.has(a.n) || !seen.has(a.n)));
    }
  }, [where, asked, ids]); // eslint-disable-line react-hooks/exhaustive-deps
  const busy = useMemo(() => new Set(left.flatMap((a) => a.ids)), [ids]); // eslint-disable-line react-hooks/exhaustive-deps
  const place = useRef({ current, send });
  place.current = { current, send };
  const pick = who?.pick ?? null;
  return useMemo(() => {
    if (!where) return undefined;
    return {
      busy,
      ask: (prompt: string, ids: string[], once?: RunPick | null) => {
        const by = once === undefined ? pick : once;
        const n = ++asks;
        setAsked(where, (l) => [...l, { n, ids, at: Date.now(), key: null }]);
        const go = async () => {
          let key: string | null = null;
          try {
            // Once the editor has drawn again: a comment just added is then among the changes the place saves first.
            await sleep(50);
            const on = goesOnIn(by, place.current.current(), useWent.getState()[where] ?? {}, (k) => runsOn(k, by));
            // Beside a conversation with nothing picked, it is that conversation whatever its access.
            const fits = !on || (!by && where.startsWith('chat:')) || accessFits(useSessions.getState().byKey[on], !!startSettings().commentsAsk);
            const to = fits ? on : null;
            key = await place.current.send(prompt, by, to);
            const at = key;
            if (at) useWent.setState((x) => ({ ...x, [where]: wentTo(x[where] ?? {}, by, at, to === null) }));
          } catch (e) {
            toastError(e);
          }
          setAsked(where, (l) => (key ? l.map((a) => (a.n === n ? { ...a, key, at: Date.now() } : a)) : l.filter((a) => a.n !== n)));
        };
        // One that never comes back (its page left meanwhile) holds the next ones back for a moment only.
        line.set(where, Promise.race([line.get(where) ?? Promise.resolve(), sleep(20_000)]).then(go));
      },
    };
  }, [where, pick, busy]);
}

// ---- what the comments show --------------------------------------------------------------------------------------

/** The menu that picks who resolves comments: the place's own first, then every agent's models. */
export function WhoMenu({ who, onPick, onClose }: { who: CommentWho; onPick: (pick: RunPick | null) => void; onClose: () => void }) {
  const at = who.pick ?? who.own.now;
  const programs = useApp((s) => s.boot?.programs);
  const acps = useApp((s) => s.boot?.acpAgents);
  const list = useMemo(() => sessionPrograms(programs, acps, { agent: at.agent, acp: at.acp ?? undefined, acpName: who.now.name }), [programs, acps, at.agent, at.acp, who.now.name]);
  const c = useCatalog(at.agent, at.acp ?? undefined);
  const ask = useApp((s) => !!s.boot?.start?.commentsAsk);
  return (
    // A click in it is not one on the comment it was opened from (which would pick its words, and take the keys with it).
    <div data-keeps-editing onClick={(e) => e.stopPropagation()}>
      <OptionRow icon={<AgentIcon agent={who.own.now.agent} name={who.own.now.name} size={14} />} label={who.own.label} hint={who.own.now.label} selected={!who.pick} onClick={() => onPick(null)} />
      <MenuSep />
      <ModelMenu
        agent={at.agent}
        acp={at.acp ?? undefined}
        c={c}
        value={at.model}
        marked={!!who.pick}
        programs={list}
        onPick={(model) => onPick({ agent: at.agent, acp: at.acp, model })}
        onSwitch={(t, model) => onPick({ agent: t.agent, acp: t.acp ?? null, model })}
        onClose={onClose}
      />
      {commentMode(at, false) && (
        <>
          <MenuSep />
          <div className="flex items-center gap-3 px-2.5 py-1.5">
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] text-fg">Full access</span>
              <span className="block text-[12px] leading-snug text-fg-3">A session started for comments works without asking you first.</span>
            </span>
            <Switch label="Full access" on={!ask} onChange={(v) => saveStart({ commentsAsk: v ? null : true })} />
          </div>
        </>
      )}
    </div>
  );
}

/** Who resolves the comments here, and a menu to pick another: a line of its own, or (`small`) an arrow beside Ask AI. */
export function WhoPicker({ small, className }: { small?: boolean; className?: string }) {
  const who = useContext(CommentWhoContext);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  if (!who) return null;
  const close = () => setOpen(false);
  return (
    <>
      <button
        ref={ref}
        type="button"
        aria-label="Pick the agent and model"
        aria-haspopup="menu"
        aria-expanded={open}
        title={who.now.label}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        className={cx(
          'flex items-center text-fg-3 transition-colors hover:text-fg',
          small ? '-ml-2 h-7 w-5 shrink-0 justify-center rounded-lg hover:bg-bg-2 max-md:ml-0 max-md:h-8 max-md:w-8' : 'min-w-0 gap-1.5 text-left text-[12px] leading-snug',
          open && 'text-fg',
          className,
        )}
      >
        {!small && <AgentIcon agent={who.now.agent} name={who.now.name} size={13} className="shrink-0" />}
        {!small && <span className="min-w-0 flex-1 truncate">{who.now.label}</span>}
        <ChevronDown size={13} className="shrink-0 opacity-70" />
      </button>
      <Popover anchor={ref} open={open} onClose={close} width={310} title="Resolve comments with">
        <WhoMenu
          who={who}
          onClose={close}
          onPick={(p) => {
            who.set(p);
            close();
          }}
        />
      </Popover>
    </>
  );
}

/** That an agent is at work on comments: a quiet line with a breathing dot. */
export function AiWorking({ n, className }: { n?: number; className?: string }) {
  return (
    <div className={cx('flex min-w-0 items-center gap-2 text-[12.5px] leading-snug text-fg-2', className)}>
      <span className="breathe h-1.5 w-1.5 shrink-0 rounded-full bg-busy" />
      <span className="min-w-0">{n === undefined ? 'AI is working on this' : `AI is working on ${n} comment${n === 1 ? '' : 's'}`}</span>
    </div>
  );
}

/**
 * The top of an editor's comments: Resolve with AI for the open comments no agent is at work on (`open` of them), with
 * who does it, and how many an agent is at work on (`busy`). Nothing when neither.
 */
export function AiResolveAll({ open, busy, onAsk, className }: { open: number; busy: number; onAsk?: () => void; className?: string }) {
  if (!onAsk || (open <= 0 && busy <= 0)) return null;
  return (
    <div className={cx('space-y-1.5', className)}>
      {busy > 0 && <AiWorking n={busy} className="min-h-8 px-2 py-1" />}
      {open > 0 && (
        <div className="overflow-hidden rounded-lg border border-accent/25 bg-accent-soft/50 transition-colors hover:border-accent/45">
          <button
            type="button"
            onClick={onAsk}
            title="An agent makes the change each comment asks for, replies to it and resolves it"
            className="flex min-h-8 w-full min-w-0 items-center gap-1.5 px-2.5 py-1.5 text-left text-[12.5px] leading-snug font-medium text-fg transition-colors hover:bg-accent-soft"
          >
            <Sparkles size={14} className="shrink-0 text-accent" />
            <span className="min-w-0">{`Resolve ${open} comment${open === 1 ? '' : 's'} with AI`}</span>
          </button>
          <WhoPicker className="min-h-7 w-full border-t border-accent/15 px-2.5 py-1 hover:bg-accent-soft max-md:min-h-9" />
        </div>
      )}
    </div>
  );
}
