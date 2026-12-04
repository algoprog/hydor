// Ask about several tabs, in the right column beside the page: the tabs you picked listed as small rows (an × leaves one out),
// what a question about them takes (how many tabs, about how many words, how many are cut, which are left out), the box for the
// question, and then its conversation, as for one page. Nothing leaves the computer before the question is sent: the counts come
// from a local read of the pages (the server's `dry` snapshot), the files are made and given to the agent on send.
import { useEffect, useRef, useState } from 'react';
import { ArrowUp, ExternalLink, RotateCcw, Sparkles, Info, X } from 'lucide-react';
import type { BrowserView } from '@shared/browser';
import { post } from '../../lib/api';
import { MOD } from '../../lib/format';
import { openSession } from '../../lib/nav';
import { AgentIcon } from '../../components/AgentIcon';
import { Button, IconButton, Throbber } from '../../components/ui';
import { tr } from '../../i18n/runtime';
import { Conversation } from '../guide/AskPanel';
import { useAskRun } from '../guide/ask';
import { Starting } from '../pages/AskPage';
import { useTextareaSuggest } from '../suggest/useTextareaSuggest';
import { askAboutTabs, forgetTabsAsk, useBrowserAsk } from './BrowserAsk';
import { tabName } from './browsing';
import { Favicon } from './TabStrip';
import { clearPick, noPick, pickKey, useTabPick } from './tabPick';

interface Counts {
  files: { id: string; chars: number; cut: boolean }[];
  skipped: { id: string; why: string }[];
}

/** Characters of text, said as words (about six to a word), to two figures. */
export function aboutWords(chars: number): number {
  const w = chars / 6;
  if (w < 100) return Math.max(0, Math.round(w / 10) * 10);
  const step = 10 ** (Math.floor(Math.log10(w)) - 1);
  return Math.round(w / step) * step;
}

/** Why a tab was left out, in words. */
const WHY: Record<string, string> = {
  private: 'Left out: it is private',
  closed: 'Left out: it is closed',
  'no-page': 'Left out: it shows no web page',
  empty: 'Left out: it has no text yet',
  unreadable: 'Left out: its page could not be read',
  'too-many': 'Left out: 8 tabs at most',
  'too-long': 'Left out: the other pages already take all a question can hold',
  twice: 'Left out: it was picked twice',
};

const QUICK = ['Compare them', 'Summarise each', 'What do they agree on?'];
const QUICK_WORDS: Record<string, string> = {
  'Compare them': 'Compare these pages: what is the same, what differs, and which is better for what? Answer with a comparison table where it helps.',
  'Summarise each': 'Summarise each page in a few lines, one after the other.',
  'What do they agree on?': 'What do these pages agree on, and where do they disagree?',
};

const tabNameOf = (view: BrowserView, id: string) => {
  const t = view.tabs.find((x) => x.id === id);
  return t ? tabName(t) : '';
};

export function TabsAskPanel({ view }: { view: BrowserView }) {
  const { ids, full, asking } = useTabPick();
  const byTabs = useBrowserAsk((s) => s.byTabs);
  const run = useAskRun();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [counts, setCounts] = useState<Counts | 'error' | null>(null);
  const [left, setLeft] = useState<{ id: string; why: string }[]>([]);
  const ta = useRef<HTMLTextAreaElement>(null);
  const words = useTextareaSuggest(ta, { place: 'other', value: text });
  const at = asking ? byTabs[asking] : undefined;
  const key = at?.key ?? null;
  const rows = ids.map((id) => view.tabs.find((t) => t.id === id)).filter((t): t is BrowserView['tabs'][number] => !!t);
  const k = pickKey(ids);

  // What a question would take: a local read, a moment after the picking stops.
  useEffect(() => {
    if (asking || !ids.length) return;
    setCounts(null);
    let stale = false;
    const timer = window.setTimeout(() => {
      post<Counts>('/api/browser/browsing/tabs/snapshots', { ids, dry: true }).then(
        (c) => !stale && setCounts(c),
        () => !stale && setCounts('error'),
      );
    }, 400);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [k, asking]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!asking) requestAnimationFrame(() => ta.current?.focus());
  }, [asking]);

  const send = async (q: string) => {
    if (!q.trim() || busy || !ids.length || counts === 'error') return;
    setBusy(true);
    const mine = ids;
    // Sending lets go of the picking: the rows are plain again, and the panel keeps the conversation.
    useTabPick.setState({ ...noPick, asking: pickKey(mine) });
    const r = await askAboutTabs(mine, q, run);
    setBusy(false);
    // It did not start: the tabs are picked again and the question is still in its box.
    if (!r.ok) return void useTabPick.setState({ ids: mine, anchor: mine.at(-1) ?? null, asking: null });
    setText('');
    setLeft(r.skipped);
  };

  const newQuestion = () => {
    if (!asking) return;
    const mine = byTabs[asking]?.ids ?? [];
    forgetTabsAsk(asking);
    useTabPick.setState({ ids: mine, anchor: mine.at(-1) ?? null, full: false, asking: null });
    setLeft([]);
  };

  const total = counts && counts !== 'error' ? counts.files.reduce((n, f) => n + f.chars, 0) : 0;
  const cuts = counts && counts !== 'error' ? counts.files.filter((f) => f.cut).length : 0;
  const n = at ? at.ids.length : ids.length;
  const head = n === 1 ? '1 tab' : `${n} tabs`;

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-bg-1">
      <div className="flex h-11 shrink-0 items-center gap-1 border-b border-line pr-2 pl-4">
        <Sparkles size={15} className="mr-1 shrink-0 text-accent" />
        <div className="shrink-0 text-[14px] font-semibold">Ask</div>
        <div className="ml-1.5 min-w-0 flex-1 truncate text-[12.5px] text-fg-3">{head}</div>
        {key && (
          <IconButton label="Open as a session" size="sm" onClick={() => openSession(key)}>
            <ExternalLink size={15} />
          </IconButton>
        )}
        {(key || at?.pending) && (
          <IconButton label="New question" size="sm" onClick={newQuestion}>
            <RotateCcw size={15} />
          </IconButton>
        )}
        <IconButton label="Close" size="sm" onClick={clearPick}>
          <X size={16} />
        </IconButton>
      </div>
      {key ? (
        <>
          {left.length > 0 && (
            <p className="shrink-0 border-b border-line px-4 py-2 text-[12px] text-fg-3">
              {left.length === 1 ? '1 tab was left out: it is private or has no text.' : `${left.length} tabs were left out: they are private or have no text.`}
            </p>
          )}
          <Conversation key={key} sessionKey={key} />
        </>
      ) : at?.pending ? (
        <Starting text={at.pending} />
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-6">
          <div className="text-[13.5px] font-medium">What do you want to know about these pages?</div>
          <ul className="mt-3 flex flex-col gap-0.5" aria-label="The tabs asked about">
            {rows.map((t) => (
              <li key={t.id} className="group flex h-8 items-center gap-2 rounded-lg pr-1 pl-2 hover:bg-bg-2/60">
                <Favicon tab={t} size={14} />
                <span translate="no" className="min-w-0 flex-1 truncate text-[13px] text-fg-2">
                  {tabName(t)}
                </span>
                {counts && counts !== 'error' && counts.files.find((f) => f.id === t.id)?.cut && <span className="shrink-0 rounded-full bg-bg-3 px-1.5 py-px text-[11px] text-fg-3">Shortened</span>}
                <IconButton label="Leave it out" size="sm" onClick={() =>
                    useTabPick.setState((s) => {
                      const rest = s.ids.filter((x) => x !== t.id);
                      return rest.length ? { ids: rest, anchor: rest.at(-1) ?? null, full: false } : { ...noPick, open: false };
                    })
                  }>
                  <X size={13} />
                </IconButton>
              </li>
            ))}
          </ul>
          {full && <div className="mt-1 pl-2 text-[12px] text-warn">8 tabs at most</div>}
          <div aria-live="polite" className="mt-2 flex items-start gap-1.5 pl-2 text-[12px] leading-snug text-fg-3">
            {counts === null ? (
              <>
                <Throbber size={12} className="mt-0.5 shrink-0" />
                <span>Counting what is on the pages…</span>
              </>
            ) : counts === 'error' ? (
              <span>Could not read these tabs. Try again in a moment.</span>
            ) : (
              <>
                <Info size={12} className="mt-0.5 shrink-0" />
                <span>
                  {n === 1 ? `1 tab, about ${aboutWords(total).toLocaleString()} words` : `${n} tabs, about ${aboutWords(total).toLocaleString()} words`}
                  {cuts > 0 && `, ${cuts} cut`}
                </span>
              </>
            )}
          </div>
          {counts && counts !== 'error' && counts.skipped.length > 0 && (
            <ul className="mt-1 flex flex-col gap-0.5 pl-2 text-[12px] leading-snug text-fg-3">
              {counts.skipped.map((x) => (
                <li key={x.id}>
                  <span translate="no">{tabNameOf(view, x.id)}</span> · {WHY[x.why] ?? x.why}
                </li>
              ))}
            </ul>
          )}
          <div className="relative mt-3 rounded-[14px] border border-line-2 bg-bg-2 transition-colors focus-within:border-accent/50">
            <textarea
              ref={ta}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (words.onKeyDown(e)) return;
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  void send(text);
                }
              }}
              rows={4}
              placeholder="For example: which of these is the best choice, and why?"
              aria-label="Your question about these tabs"
              className="block w-full resize-none bg-transparent px-3.5 pt-3 text-[14px] leading-relaxed outline-none placeholder:text-fg-3"
            />
            {words.overlay}
            <div className="flex items-center gap-2 px-2.5 pb-2.5">
              <span className="flex min-w-0 flex-1 items-center gap-1.5 text-[12px] text-fg-3" title="The agent and model picked last on the start page">
                <AgentIcon agent={run.agent} size={13} className="shrink-0" />
                <span translate="no" className="truncate">
                  {run.label}
                </span>
              </span>
              <Button size="sm" variant="primary" disabled={!text.trim() || busy || !ids.length || counts === 'error'} onClick={() => void send(text)} title={`${MOD}Enter`} icon={busy ? <Throbber size={14} /> : <ArrowUp size={14} />}>
                Ask
              </Button>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {QUICK.map((w) => (
              <button
                key={w}
                disabled={busy || !ids.length || counts === 'error'}
                onClick={() => void send(tr(QUICK_WORDS[w]))}
                className="rounded-full border border-line px-3 py-1 text-[12.5px] text-fg-2 transition-colors hover:border-line-2 hover:bg-bg-2 hover:text-fg disabled:pointer-events-none disabled:opacity-45"
              >
                {w}
              </button>
            ))}
          </div>
          <p className="mt-4 text-[12.5px] leading-relaxed text-fg-3">The agent gets a copy of what is on each of these pages, only when you ask. It cannot use the pages themselves.</p>
        </div>
      )}
    </div>
  );
}
