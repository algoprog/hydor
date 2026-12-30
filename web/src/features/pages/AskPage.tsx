// Asking an agent to change the page or deck open in Pages: say what should change, and where (this slide, every
// slide, the part picked, the whole page). Unsaved changes are saved first so the agent works on them. It starts a
// session with the agent picked last on the start page (`extra.page`: the agent is told which page it is and how to
// change it), its conversation beside the page (over it on a phone, folding away to watch the page change), and
// the page shows the agent's new version as soon as it is saved. Its conversation goes on there, or in Sessions.
// A request may also come ready-made (askNow: a slide made with AI from the gallery): the panel opens and sends it at
// once, as a new conversation, so the person watches it being made. Resolve with AI on comments (common/commentAi.tsx)
// asks the same way, going on with the conversation open here when there is one (after its turn, if its agent is at
// work), or in one of its own for an agent and model picked for the comments, and the panel folds away where it would
// cover the page, so the person watches the comments being resolved.
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { ArrowUp, ArrowUpRight, Eye, SquarePen, Sparkles, X } from 'lucide-react';
import type { MakeExtra } from '@shared/content-asks';
import type { PageInfo } from '@shared/pages';
import { composeInsert } from '../../lib/featureEvents';
import { openSession } from '../../lib/nav';
import { toastError, useSessions } from '../../lib/store';
import { commentStart, forgetWent, sendToSession } from './common/commentAi';
import { AgentIcon } from '../../components/AgentIcon';
import { cx, IconButton, Throbber, useIsMobile } from '../../components/ui';
import { tr } from '../../i18n/runtime';
import { Conversation } from '../guide/AskPanel';
import { askRunNow, startAsked, useAskRun, type RunPick } from '../guide/ask';
import { useTextareaSuggest } from '../suggest/useTextareaSuggest';

/** Where a request is for: its words start the message ("On slide 3 (“Pricing”): "). */
export interface AskScope {
  id: string;
  label: string;
  lead: string;
}

interface AskState {
  /** The panel shows (for the page open). */
  open: boolean;
  /** Folded away on a phone, to watch the page. */
  folded: boolean;
  /** By page: the session asked, and the request while it starts. */
  byPage: Record<string, { key: string | null; pending?: string }>;
  draft: string;
  /** The scope picked, by its id. */
  scope: string;
  /**
   * A request to send at once, without the box (askNow), for the panel of its page, with what it asks to make.
   */
  now: (NowAsk & { prompt: string; n: number }) | null;
}

interface NowAsk {
  page: string;
  /** One of the panel's scopes, whose words start the request. */
  scope?: string;
  /** What it asks to make from the gallery (a slide made with AI), which the agent hears in full (`extra.make`) while the message stays short. */
  make?: MakeExtra;
  /** It goes on in this conversation, which the panel then shows. */
  to?: string | null;
  /** Else a new one, run by this agent and model (left out: as picked last on the start page). */
  pick?: RunPick | null;
  /** It resolves comments: a new conversation starts as those do (commentStart). */
  comments?: boolean;
  /** The panel folds away once the request went, where it would cover the page (a phone, a narrow window). */
  fold?: boolean;
  /** Hears which conversation it went to; null when it did not go. */
  sent?: (key: string | null) => void;
}

export const usePageAsk = create<AskState>(() => ({ open: false, folded: false, byPage: {}, draft: '', scope: '', now: null }));

/** Opens the panel: empty, or with words to send or change first (an "Ask the agent about it"). */
export function openPageAsk(o: { draft?: string; scope?: string } = {}) {
  usePageAsk.setState((s) => ({ open: true, folded: false, draft: o.draft ?? s.draft, scope: o.scope ?? s.scope }));
}
export const closePageAsk = () => usePageAsk.setState({ open: false });

/**
 * Sends a request about the page open at once, without the box: the panel opens with it on its way, as a new
 * conversation (one open goes on in Sessions) unless it says which one it goes on in.
 */
export function askNow(prompt: string, o: NowAsk) {
  usePageAsk.getState().now?.sent?.(null);
  usePageAsk.setState({ open: true, folded: false, now: { ...o, prompt, n: ++askedNow } });
}

/** How many requests askNow was given, and the last one sent: each is sent once, however often the panel shows. */
let askedNow = 0;
let sentNow = 0;

/** Starts the session for a request about the page, its unsaved changes saved first; on failure the words go back in the box. */
function useStartAsk(page: PageInfo, beforeSend: () => Promise<boolean>) {
  const mobile = useIsMobile();
  const run = useAskRun();
  const cwd = useSessions((x) => (page.sessionKey ? x.byKey[page.sessionKey]?.cwd : undefined));
  return async (prompt: string, back: string, o: Pick<NowAsk, 'make' | 'fold' | 'pick' | 'comments'> = {}): Promise<string | null> => {
    try {
      if (!(await beforeSend())) return null;
      usePageAsk.setState((s) => ({ byPage: { ...s.byPage, [page.id]: { key: null, pending: prompt } }, draft: '' }));
      const by = o.pick ? askRunNow(o.pick) : run;
      const c = o.comments ? await commentStart(by) : null;
      const key = await startAsked(by, prompt, { cwd, mode: c?.mode, extra: { page: page.id, ...(o.make ? { make: o.make } : {}), ...c?.extra } });
      usePageAsk.setState((s) => ({ byPage: { ...s.byPage, [page.id]: { key } }, folded: mobile || !!o.fold }));
      return key;
    } catch (e) {
      usePageAsk.setState((s) => ({ byPage: { ...s.byPage, [page.id]: { key: null } }, draft: back }));
      toastError(e);
      return null;
    }
  };
}

/** Goes on with a conversation about the page (unsaved changes saved first): the message after its turn if its agent is at work. */
async function followAsk(page: string, key: string, prompt: string, beforeSend: () => Promise<boolean>, fold: boolean): Promise<string | null> {
  try {
    if (!(await beforeSend())) return null;
    await sendToSession(key, prompt);
    usePageAsk.setState((s) => ({ byPage: { ...s.byPage, [page]: { key } }, folded: fold || s.folded }));
    return key;
  } catch (e) {
    toastError(e);
    return null;
  }
}

type AskKind = 'page' | 'slides' | 'doc' | 'sheet' | 'tex' | 'notebook' | 'diagram' | 'board';
const EXAMPLES: Record<AskKind, string[]> = {
  slides: ['Make the titles shorter and clearer', 'Add a slide with a chart of these numbers', 'Use a darker theme', 'Write speaker notes for every slide', 'Add simple animations to the bullets'],
  page: ['Make it more colourful', 'Add a chart of the numbers', 'Make it easier to use on a phone', 'Fix any mistakes in the words'],
  doc: ['Fix the spelling and grammar', 'Make this section shorter and clearer', 'Add a summary at the top', 'Turn the list into a table', 'Write it in a friendlier tone'],
  sheet: ['Add a total row under the numbers', 'Add a column with each row’s share of the total', 'Sort by the date, newest first', 'Format the money columns as currency', 'Find any mistakes in the formulas'],
  tex: ['Fix the errors so it compiles', 'Add a table of the results', 'Make the abstract shorter', 'Number the equations and refer to them in the text', 'Add a bibliography with these sources'],
  notebook: ['Explain what this cell does', 'Fix the error in this cell', 'Add a chart of the results', 'Add a text cell before each section saying what it does', 'Make it run faster'],
  diagram: ['Add a step for checking the payment', 'Colour the shapes by team', 'Lay it out from left to right', 'Turn it into a swimlane diagram by role', 'Add a legend for the colours'],
  board: ['Bring every card up to date', 'Add a card with this week’s weather', 'Put the charts first, side by side', 'Make the small cards wider', 'Add a card that sums up the others'],
};
const WHAT_CHANGES: Record<AskKind, string> = {
  slides: 'Say what to change, and an agent changes the slides. You see each change here as soon as it is saved.',
  page: 'Say what to change, and an agent changes the page. You see each change here as soon as it is saved.',
  doc: 'Say what to change, and an agent changes the document. You see each change here as soon as it is saved.',
  sheet: 'Say what to change, and an agent changes the spreadsheet. You see each change here as soon as it is saved.',
  tex: 'Say what to change, and an agent changes the LaTeX. You see each change here as soon as it is saved.',
  notebook: 'Ask about the notebook, or say what to change, and an agent answers or changes it. You see each change here as soon as it is saved.',
  diagram: 'Say what to change, and an agent changes the diagram. You see each change here as soon as it is saved.',
  board: 'Say what to add or change, and an agent changes the board’s cards. You see each change here as soon as it is saved.',
};
const PLACEHOLDER: Record<AskKind, string> = {
  slides: 'What should change on the slides?',
  page: 'What should change on the page?',
  doc: 'What should change in the document?',
  sheet: 'What should change in the spreadsheet?',
  tex: 'What should change in the document?',
  notebook: 'What should change, or what do you want to know?',
  diagram: 'What should change in the diagram?',
  board: 'What should the board show, or change?',
};

function Start({ page, scopes, beforeSend }: { page: PageInfo; scopes: AskScope[]; beforeSend: () => Promise<boolean> }) {
  const mobile = useIsMobile();
  const run = useAskRun();
  const start = useStartAsk(page, beforeSend);
  const { draft, scope } = usePageAsk();
  const [text, setText] = useState(draft);
  const [busy, setBusy] = useState(false);
  const ta = useRef<HTMLTextAreaElement>(null);
  const words = useTextareaSuggest(ta, { place: 'other', value: text });
  const picked = scopes.find((s) => s.id === scope) ?? scopes[0];
  useEffect(() => {
    setText(draft);
    if (!mobile || draft) requestAnimationFrame(() => ta.current?.focus());
  }, [draft]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async () => {
    const q = text.trim();
    if (!q || busy) return;
    setBusy(true);
    try {
      await start(`${picked?.lead ?? ''}${q}`, q);
    } finally {
      setBusy(false);
    }
  };
  const kind: AskKind = page.kind ?? 'page';
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-6">
      <p className="text-[13.5px] leading-relaxed text-fg-2">
        {WHAT_CHANGES[kind]}
      </p>
      {scopes.length > 1 && (
        <div className="mt-3.5 flex flex-wrap gap-1.5" role="radiogroup" aria-label="What it is about">
          {scopes.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={picked?.id === s.id}
              onClick={() => usePageAsk.setState({ scope: s.id })}
              className={cx(
                'max-w-full truncate rounded-full border px-3 py-1 text-[12.5px] transition-colors',
                picked?.id === s.id ? 'border-accent/60 bg-accent-soft font-medium text-fg' : 'border-line text-fg-2 hover:border-line-2 hover:bg-bg-1',
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}
      <div className="relative mt-3 rounded-[18px] border border-line-2 bg-panel transition-colors focus-within:border-accent/50">
        <textarea
          ref={ta}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (words.onKeyDown(e)) return;
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !mobile) {
              e.preventDefault();
              void send();
            }
          }}
          rows={3}
          placeholder={PLACEHOLDER[kind]}
          className="block w-full resize-none bg-transparent px-3.5 pt-3 text-[14.5px] leading-relaxed outline-none placeholder:text-fg-3"
        />
        {words.overlay}
        <div className="flex items-center gap-2 px-2.5 pb-2.5">
          <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[12px] text-fg-3" title="The agent and model picked last on the start page">
            <AgentIcon agent={run.agent} size={13} className="shrink-0" />
            <span className="truncate">{run.label}</span>
          </span>
          <button
            onClick={() => void send()}
            disabled={!text.trim() || busy}
            aria-label="Ask"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg transition-opacity disabled:opacity-35"
          >
            {busy ? <Throbber size={15} /> : <ArrowUp size={16} />}
          </button>
        </div>
      </div>
      <div className="mt-5 mb-2 text-[12px] font-medium text-fg-3">For example</div>
      <div className="space-y-1.5">
        {EXAMPLES[kind].map((s) => (
          <button
            key={s}
            onClick={() => (setText(tr(s)), ta.current?.focus())}
            className="block w-full rounded-xl border border-line px-3 py-2 text-left text-[13px] leading-snug text-fg-2 transition-colors hover:border-line-2 hover:bg-bg-1 hover:text-fg"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Starting({ text }: { text: string }) {
  return (
    <div className="min-h-0 flex-1 px-4 pt-5">
      <div translate="no" className="ml-auto w-fit max-w-[85%] rounded-[18px] bg-bg-2 px-3.5 py-2 text-[14px] leading-relaxed whitespace-pre-wrap">
        {text}
      </div>
      <div className="mt-4 flex items-center gap-2 text-[13px] text-fg-3">
        <Throbber size={16} /> Starting the agent
      </div>
    </div>
  );
}

/** The panel: the request box, then the conversation (with the scopes a click puts in the message box). */
export function PageAskPanel({ page, scopes, beforeSend, className }: { page: PageInfo; scopes: AskScope[]; beforeSend: () => Promise<boolean>; className?: string }) {
  const mobile = useIsMobile();
  const at = usePageAsk((s) => s.byPage[page.id]);
  const key = at?.key ?? null;
  // A request made elsewhere (the gallery's Make it): sent once, as the panel opens with it; one for a page no longer open is dropped.
  const now = usePageAsk((s) => s.now);
  const start = useStartAsk(page, beforeSend);
  useEffect(() => {
    if (!now || now.n <= sentNow) return;
    sentNow = now.n;
    usePageAsk.setState({ now: null });
    if (now.page !== page.id) return void now.sent?.(null);
    const words = `${now.scope ? (scopes.find((s) => s.id === now.scope)?.lead ?? '') : ''}${now.prompt}`;
    void (now.to ? followAsk(page.id, now.to, words, beforeSend, !!now.fold) : start(words, now.prompt, now)).then((k) => now.sent?.(k));
  }, [now?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={cx('flex h-full min-h-0 flex-col bg-bg', className)}>
      <div className="flex h-12 shrink-0 items-center gap-1.5 border-b border-line pr-2 pl-4">
        <Sparkles size={16} className="shrink-0 text-accent" />
        <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold">Ask an agent</h2>
        {key && (
          <>
            <IconButton label="A new request" onClick={() => (forgetWent(`page:${page.id}`), usePageAsk.setState((s) => ({ byPage: { ...s.byPage, [page.id]: { key: null } } })))}>
              <SquarePen size={16} />
            </IconButton>
            <IconButton label="Open as a session" onClick={() => openSession(key)}>
              <ArrowUpRight size={17} />
            </IconButton>
          </>
        )}
        {mobile && key && (
          <IconButton label="See the page" onClick={() => usePageAsk.setState({ folded: true })}>
            <Eye size={17} />
          </IconButton>
        )}
        <IconButton label="Close" onClick={closePageAsk}>
          <X size={17} />
        </IconButton>
      </div>
      {key ? (
        <>
          {scopes.length > 0 && (
            <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-line px-3 py-2 [&::-webkit-scrollbar]:hidden">
              <span className="shrink-0 text-[12px] text-fg-3">About</span>
              {scopes.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  title="Put it in the message box"
                  onClick={() => composeInsert(s.lead, key)}
                  className="max-w-[220px] shrink-0 truncate rounded-full border border-line px-2.5 py-0.5 text-[12px] text-fg-2 transition-colors hover:border-line-2 hover:bg-bg-1"
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}
          <Conversation key={key} sessionKey={key} />
        </>
      ) : at?.pending ? (
        <Starting text={at.pending} />
      ) : (
        <Start page={page} scopes={scopes} beforeSend={beforeSend} />
      )}
    </div>
  );
}

/** On a phone, while the panel is folded away: how the agent is doing, and a way back to it. */
export function PageAskPill({ page }: { page: PageInfo }) {
  const key = usePageAsk((s) => s.byPage[page.id]?.key ?? null);
  const live = useSessions((x) => (key ? x.byKey[key]?.live?.status : undefined));
  if (!key) return null;
  const working = live === 'working' || live === 'starting';
  return (
    <button
      type="button"
      onClick={() => usePageAsk.setState({ open: true, folded: false })}
      className="fixed bottom-[calc(16px+var(--safe-bottom))] left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-line-2 bg-elevated px-4 py-2 text-[13px] font-medium shadow-lg"
    >
      {working ? <span className="breathe h-2 w-2 rounded-full bg-busy" /> : <Sparkles size={14} className="text-accent" />}
      {working ? tr('The agent is working on it') : tr('The agent answered')}
    </button>
  );
}
