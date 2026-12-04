// Quiz me on this page, in the column beside the page (the right-click menu's Quiz me on this page, reader view's Aa panel, and
// Make cards in Highlights): cards and five questions made from the article, each with the passage it came from, ticked to be
// added to a deck on the Study page; Take the quiz plays the questions here, and a wrong answer has Add as a card. The
// article's text goes to the helper model only on the press that opened this, and the first line says so. Cards from highlights
// come the same way, from your words and notes.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { Check, ChevronDown, ChevronRight, Crosshair, GraduationCap, Pencil, Play, RotateCcw, Square } from 'lucide-react';
import type { BrowserTab } from '@shared/browser';
import type { NewCard, QuizCard, QuizQuestion, QuizResult, QuizState } from '@shared/study';
import { go } from '../../lib/nav';
import { toast, toastError } from '../../lib/store';
import { Button, cx, Throbber } from '../../components/ui';
import { clock } from '@shared/youtube';
import { LOCALE } from '../../i18n/locale';
import { tr } from '../../i18n/runtime';
import { Select } from '../settings/kit';
import { addCardsTo, cardsFromHighlights, newDeck, saveStudySettings, studyDecks, studySettings, type StudyDeck } from '../study/api';
import { quizOf, showQuizItem, startQuiz, stopQuiz } from './browsing';
import { Note, Panel } from './Panel';
import { useSavePlace } from './SaveButton';

const Md = lazy(() => import('../../components/answer/kit').then((m) => ({ default: m.Md })));
const CardView = lazy(() => import('../../components/answer/AnswerUi').then((m) => ({ default: m.CardView })));

/** What was pressed last: a page's article ("<tab> <address>"), or highlights (their ids and what to call them). Each press asks the panel to open. */
interface Press {
  at: number;
  page: string;
  highlights?: { ids: string[]; label: string; count: number };
}
export const useQuizUI = create<Press>(() => ({ at: 0, page: '' }));
/** The last press a panel acted on (a panel that opens again later does not send the same press twice). */
let taken = 0;
const pageOf = (tab: Pick<BrowserTab, 'id' | 'url'>) => `${tab.id} ${tab.url.split('#')[0]}`;
export const pressQuiz = (tab: Pick<BrowserTab, 'id' | 'url'>) => useQuizUI.setState((s) => ({ at: s.at + 1, page: pageOf(tab), highlights: undefined }));
/** Make cards from highlights: the panel makes them as soon as it opens (the press is the send). */
export const pressMakeCards = (tab: Pick<BrowserTab, 'id' | 'url'> | undefined, h: { ids: string[]; label: string }) =>
  useQuizUI.setState((s) => ({ at: s.at + 1, page: tab ? pageOf(tab) : '', highlights: { ...h, count: h.ids.length } }));

const hourName = (h: number) => new Date(2024, 0, 1, h).toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' });
const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

/** A card's words as it will be kept, from what the panel shows (edited or not). */
interface Row {
  card: QuizCard;
  front: string;
  back: string;
  on: boolean;
  editing: boolean;
}

/** The passage with the quote in bold. */
function Passage({ text, quote }: { text: string; quote: string }) {
  const at = quote ? text.indexOf(quote) : -1;
  return (
    <p translate="no" className="mt-1.5 border-l-2 border-line-2 pl-2.5 text-[12px] leading-relaxed text-fg-3">
      {at < 0 ? (
        text
      ) : (
        <>
          {text.slice(0, at)}
          <strong className="font-semibold text-fg-2">{quote}</strong>
          {text.slice(at + quote.length)}
        </>
      )}
    </p>
  );
}

function CardRow({ row, onChange, onShow, canShow }: { row: Row; onChange: (r: Partial<Row>) => void; onShow: () => void; canShow: boolean }) {
  const [more, setMore] = useState(false);
  const { card } = row;
  return (
    <li className={cx('px-4 py-3', !row.on && 'opacity-60')}>
      <div className="flex items-start gap-2.5">
        <button
          type="button"
          role="checkbox"
          aria-checked={row.on}
          aria-label={row.on ? 'Leave this card out' : 'Add this card'}
          onClick={() => onChange({ on: !row.on })}
          className={cx('mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[5px] border', row.on ? 'border-accent bg-accent text-accent-fg' : 'border-line-2 bg-bg-2')}
        >
          {row.on && <Check size={12} strokeWidth={3} />}
        </button>
        <div className="min-w-0 flex-1">
          <div className="mb-1 text-[11px] font-medium tracking-wide text-fg-3 uppercase">{card.kind === 'cloze' ? 'Gap' : 'Question'}</div>
          {row.editing ? (
            <div className="space-y-1.5">
              <textarea
                value={row.front}
                rows={2}
                onChange={(e) => onChange({ front: e.target.value })}
                aria-label="Front of the card"
                translate="no"
                className="w-full resize-y rounded-lg border border-line-2 bg-bg-2 px-2.5 py-1.5 text-[13px] outline-none focus:border-accent/50"
              />
              <textarea
                value={row.back}
                rows={2}
                onChange={(e) => onChange({ back: e.target.value })}
                aria-label="Back of the card"
                translate="no"
                className="w-full resize-y rounded-lg border border-line-2 bg-bg-2 px-2.5 py-1.5 text-[13px] outline-none focus:border-accent/50"
              />
            </div>
          ) : (
            <>
              <Suspense fallback={<div className="text-[13.5px] leading-snug font-medium">{row.front}</div>}>
                <div translate="no" className="text-[13.5px] leading-snug font-medium break-words">
                  <Md text={row.front} />
                </div>
                <div translate="no" className="mt-1 text-[13px] leading-snug break-words text-fg-2">
                  <Md text={row.back} />
                </div>
              </Suspense>
            </>
          )}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
            <button type="button" aria-expanded={more} onClick={() => setMore((m) => !m)} className="flex items-center gap-1 text-[12px] text-fg-3 hover:text-fg">
              {more ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              <span>From the page</span>
              {card.startS !== undefined && <span translate="no">{`· ${clock(card.startS)}`}</span>}
            </button>
            {canShow && card.startS === undefined && (
              <button type="button" onClick={onShow} className="flex items-center gap-1 text-[12px] text-fg-3 hover:text-fg">
                <Crosshair size={13} />
                <span>Show in page</span>
              </button>
            )}
            <button type="button" onClick={() => onChange({ editing: !row.editing })} className="flex items-center gap-1 text-[12px] text-fg-3 hover:text-fg">
              <Pencil size={13} />
              <span>{row.editing ? 'Done' : 'Edit'}</span>
            </button>
          </div>
          {more && <Passage text={card.text} quote={card.quote} />}
        </div>
      </div>
    </li>
  );
}

/** What a question becomes as a card: the question, then the right answer and why. */
function questionCard(q: QuizQuestion, page: { url: string; title: string }): NewCard {
  const right = q.options[q.answer];
  return { kind: 'qa', front: q.q, back: q.explain ? `${right}\n\n${q.explain}` : right, url: page.url, title: page.title, quote: q.quote, prefix: q.prefix, suffix: q.suffix, startS: q.startS ?? null };
}

/** The questions as the quiz card has them. */
const quizData = (result: QuizResult) => ({
  title: result.title,
  questions: result.questions.map((q) => ({ q: q.q, options: q.options, answer: q.answer, explain: q.explain })),
});

/** Where the cards go: a deck (the last used for this site, or a new one named after the page), and for a new one a project. */
function useDeckChoice(page: { url: string; title: string }) {
  const where = useSavePlace();
  const [decks, setDecks] = useState<StudyDeck[] | null>(null);
  const [deck, setDeck] = useState<string>('new');
  const [name, setName] = useState((page.title || hostOf(page.url) || 'Cards').slice(0, 100));
  const [project, setProject] = useState<string>(where.place.space ?? '');
  const site = hostOf(page.url);
  useEffect(() => {
    let live = true;
    void studyDecks(site).then((r) => {
      if (!live) return;
      setDecks(r.decks);
      setDeck(r.last ?? 'new');
    }, toastError);
    return () => {
      live = false;
    };
  }, [site]);
  /** The deck to add to: made when it is a new one. */
  const ensure = async (): Promise<StudyDeck> => {
    const have = deck === 'new' ? undefined : decks?.find((d) => d.id === deck);
    if (have) return have;
    const made = await newDeck(name.trim() || 'Cards', project || null);
    setDecks((ds) => [made, ...(ds ?? [])]);
    setDeck(made.id);
    return made;
  };
  return { where, decks, deck, setDeck, name, setName, project, setProject, ensure };
}

function Quiz({ result, page, tabId, onAgain }: { result: QuizResult; page: { url: string; title: string }; tabId?: string; onAgain: () => void }) {
  const [rows, setRows] = useState<Row[]>(() => result.cards.map((card) => ({ card, front: card.front, back: card.back, on: true, editing: false })));
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ added: number; skipped: number; deck: string } | null>(null);
  // After the first deck there is, a line offers the reminder (off at first).
  const [offer, setOffer] = useState<'ask' | 'on' | null>(null);
  const choice = useDeckChoice(page);
  const picked = rows.filter((r) => r.on);
  const setRow = (i: number, p: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const cardOf = (r: Row): NewCard => ({ kind: r.card.kind, front: r.front.trim(), back: r.back.trim(), url: r.card.url ?? page.url, title: r.card.title ?? page.title, quote: r.card.quote, prefix: r.card.prefix, suffix: r.card.suffix, startS: r.card.startS ?? null });
  const add = async () => {
    setBusy(true);
    try {
      const first = !choice.decks?.length;
      const d = await choice.ensure();
      const r = await addCardsTo(d.id, picked.map(cardOf));
      setDone({ added: r.added, skipped: r.skipped, deck: d.title });
      if (first && r.added) void studySettings().then((st) => !st.remind && setOffer('ask'), () => {});
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  const addQuestion = async (i: number) => {
    try {
      const d = await choice.ensure();
      const r = await addCardsTo(d.id, [questionCard(result.questions[i], page)]);
      toast(r.added ? `Added to ${d.title}` : 'That card is in the deck already', 'ok');
    } catch (e) {
      toastError(e);
    }
  };
  const canShow = !!tabId;
  const deckOptions = [...(choice.decks ?? []).map((d) => ({ value: d.id, label: <span translate="no">{d.title}</span> })), { value: 'new', label: <span>New deck</span> }];
  const projectOptions = [{ value: '', label: 'No project' }, ...(choice.where.spaces ?? []).map((s) => ({ value: s.id, label: <span translate="no">{s.name}</span> }))];
  const left = result.dropped.cards + result.dropped.questions;
  // Items from a video’s captions carry the second their passage starts at.
  const video = [...result.cards, ...result.questions].some((x) => x.startS !== undefined);
  const [hour, setHour] = useState(9);
  useEffect(() => {
    void studySettings().then((st) => setHour(st.hour), () => {});
  }, []);
  return (
    <>
      <div className="px-4 pt-3 pb-2 text-[12.5px] leading-snug text-fg-3" role="status">
        <div>{tr(video ? 'The video’s captions went to {0}.' : 'The article’s text went to {0}.').replace('{0}', result.model)}</div>
        <div className="tnum mt-0.5">
          {tr('{0} cards and {1} questions').replace('{0}', String(result.cards.length)).replace('{1}', String(result.questions.length))}
          {result.parts > 1 && ` · ${tr('read in {0} parts').replace('{0}', String(result.parts))}`}
          {result.cut ? ` · ${tr('the end of a long page was left out')}` : ''}
          {left > 0 && ` · ${tr('{0} left out: their quote is not on the page').replace('{0}', String(left))}`}
        </div>
      </div>
      {result.cards.length > 0 && (
        <ul className="divide-y divide-line border-y border-line">
          {rows.map((r, i) => (
            <CardRow key={r.card.id} row={r} onChange={(p) => setRow(i, p)} onShow={() => void showQuizItem(tabId!, r.card.id).catch(toastError)} canShow={canShow} />
          ))}
        </ul>
      )}
      <div className="space-y-2.5 px-4 py-3">
        {picked.length > 0 && (
          <>
            <div className="text-[13px] font-semibold">Add to deck</div>
            <Select<string> label="Deck" value={choice.deck} options={deckOptions} onChange={choice.setDeck} width={220} />
            {choice.deck === 'new' && (
              <div className="space-y-2">
                <input
                  value={choice.name}
                  onChange={(e) => choice.setName(e.target.value)}
                  aria-label="Name of the new deck"
                  translate="no"
                  className="h-9 w-full rounded-lg border border-line-2 bg-bg-2 px-2.5 text-[13px] outline-none focus:border-accent/50"
                />
                <div className="flex items-center gap-2 text-[13px] text-fg-2">
                  <span className="shrink-0">Project</span>
                  <Select<string> label="Project" value={choice.project} options={projectOptions} onChange={choice.setProject} width={200} />
                </div>
              </div>
            )}
            <Button variant="primary" size="sm" disabled={busy || !picked.length || (choice.deck === 'new' && !choice.name.trim())} onClick={() => void add()}>
              {picked.length === 1 ? 'Add 1 card' : tr('Add {0} cards').replace('{0}', String(picked.length))}
            </Button>
          </>
        )}
        {done && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-fg-2" role="status">
            <Check size={14} className="text-ok" />
            <span translate="no" className="min-w-0">
              {tr('Added {0} to {1}').replace('{0}', String(done.added)).replace('{1}', done.deck)}
              {done.skipped ? ` · ${tr('{0} already there').replace('{0}', String(done.skipped))}` : ''}
            </span>
            <button type="button" onClick={() => go('/study')} className="font-medium text-accent hover:underline">
              Open Study
            </button>
          </div>
        )}
      </div>
      {offer && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-4 pb-3 text-[12.5px] text-fg-2" role="status">
          {offer === 'on' ? (
            <span>{tr('Reminders are on: a note a day at {0}.').replace('{0}', hourName(hour))}</span>
          ) : (
            <>
              <span className="min-w-0">{tr('Remind me when cards are due: a note a day at {0}, with 5 cards or more.').replace('{0}', hourName(hour))}</span>
              <Button size="sm" variant="secondary" onClick={() => void saveStudySettings({ remind: true }).then(() => setOffer('on'), toastError)}>
                Remind me
              </Button>
            </>
          )}
        </div>
      )}
      {result.questions.length > 0 && (
        <div className="border-t border-line px-4 py-3">
          {playing ? (
            <Suspense fallback={<Throbber className="text-fg-3" />}>
              <CardView
                name="quiz"
                data={quizData(result)}
                info={{
                  done: true,
                  keep: '',
                  demo: true,
                  quiz: {
                    missed: (i) => (
                      <button type="button" onClick={() => void addQuestion(i)} className="mt-2 flex items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
                        <GraduationCap size={14} />
                        <span>Add as a card</span>
                      </button>
                    ),
                  },
                }}
              />
              <Button size="sm" variant="ghost" icon={<RotateCcw size={13} />} className="mt-2" onClick={() => (setPlaying(false), setTimeout(() => setPlaying(true), 0))}>
                Start again
              </Button>
            </Suspense>
          ) : (
            <Button size="sm" variant="secondary" icon={<Play size={13} />} onClick={() => setPlaying(true)}>
              Take the quiz
            </Button>
          )}
        </div>
      )}
      <div className="px-4 pb-3">
        <Button size="sm" variant="ghost" onClick={onAgain}>
          Make them again
        </Button>
      </div>
    </>
  );
}

/** Quiz me, in the column: from the tab's article, or from highlights. */
export function QuizPanel({ tab, onClose }: { tab?: BrowserTab; onClose: () => void }) {
  const press = useQuizUI();
  const h = press.highlights;
  const here = tab ? pageOf(tab) : '';
  const [state, setState] = useState<QuizState | null>(null);
  const [fromHighlights, setFromHighlights] = useState<{ result?: QuizResult; error?: string; working: boolean } | null>(null);
  const [model, setModel] = useState('');
  // The first line says where the words go: the model's name, before anything is sent.
  useEffect(() => {
    void studySettings().then((s) => setModel(s.model), () => {});
  }, []);
  const job = tab?.reading?.kind === 'quiz' ? tab.reading : undefined;
  // What the tab's job made, read again whenever its state changes (a page of its own, not another's).
  useEffect(() => {
    if (!tab || h) return;
    let live = true;
    void quizOf(tab.id).then((s) => live && setState(s), () => live && setState(null));
    return () => {
      live = false;
    };
  }, [tab?.id, tab?.url, job?.state, h]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = () => {
    if (!tab) return;
    setState({ state: 'working', model });
    void startQuiz(tab.id).then(setState, (e) => (toastError(e), setState(null)));
  };
  const makeFromHighlights = () => {
    if (!h) return;
    setFromHighlights({ working: true });
    cardsFromHighlights(h.ids).then(
      (result) => setFromHighlights({ result, working: false }),
      (e) => setFromHighlights({ error: e instanceof Error ? e.message : String(e), working: false }),
    );
  };
  // The press that opened the panel is the one that sends, once: a press seen already (the panel opened again later) sends nothing.
  useEffect(() => {
    if (!press.at || press.at === taken) return;
    if (h) {
      taken = press.at;
      makeFromHighlights();
      return;
    }
    if (!tab || press.page !== here) {
      taken = press.at;
      return;
    }
    if (!state) return;
    taken = press.at;
    if (state.state === 'none') start();
  }, [press.at, press.page, here, state?.state, h]); // eslint-disable-line react-hooks/exhaustive-deps
  const working = h ? !!fromHighlights?.working : state?.state === 'working';
  const result = h ? fromHighlights?.result : state?.result;
  const error = h ? fromHighlights?.error : state?.state === 'failed' ? state.error : undefined;
  const page = useMemo(() => (h ? { url: result?.url ?? '', title: result?.title ?? h.label } : { url: tab?.url.split('#')[0] ?? '', title: tab?.title ?? '' }), [h, result, tab?.url, tab?.title]);
  const name = state?.model || job?.model || model || 'the helper model';
  const total = job?.total ?? 0;
  const stepLine = job?.step === 'asking' ? (total > 1 ? tr('Asking {0}… part {1} of {2}').replace('{0}', name).replace('{1}', String(Math.min(total, (job.done ?? 0) + 1))).replace('{2}', String(total)) : tr('Asking {0}…').replace('{0}', name)) : tr('Reading the page…');
  return (
    <Panel title="Quiz me" onClose={onClose}>
      <div translate="no" className="truncate px-4 pt-3 text-[12px] text-fg-3">
        {page.title || page.url}
      </div>
      {working ? (
        <div className="space-y-3 px-4 py-4" role="status">
          <div className="flex items-center gap-2.5 text-[13px] text-fg-2">
            <Throbber size={16} className="shrink-0" />
            <span className="min-w-0">{h ? tr('Asking {0}…').replace('{0}', name) : stepLine}</span>
          </div>
          <div className="text-[12.5px] text-fg-3">{h ? tr('The words of {0} highlights and your notes went to {1}.').replace('{0}', String(h.count)).replace('{1}', name) : tr('The article’s text went to {0}.').replace('{0}', name)}</div>
          {!h && tab && (
            <Button size="sm" variant="secondary" icon={<Square size={12} />} onClick={() => void stopQuiz(tab.id).then(() => setState({ state: 'none', model: name }))}>
              Stop
            </Button>
          )}
        </div>
      ) : result ? (
        <Quiz
          key={`${result.url}\u0000${result.cards.map((c) => c.id + c.front).join()}`}
          result={result}
          page={page}
          tabId={h ? undefined : tab?.id}
          onAgain={() => (h ? makeFromHighlights() : (setState({ state: 'none', model: name }), start()))}
        />
      ) : (
        <div className="space-y-3 px-4 py-4">
          {error && (
            <p className="text-[13px] leading-snug text-err" role="alert">
              {error}
            </p>
          )}
          {h ? (
            <>
              <p className="text-[13px] leading-snug text-fg-2">{tr('Make cards from the words and notes of {0} highlights.').replace('{0}', String(h.count))}</p>
              <Button variant="primary" size="sm" onClick={makeFromHighlights}>
                Make cards
              </Button>
              <p className="text-[12.5px] leading-snug text-fg-3">{tr('The words of {0} highlights and your notes go to {1}.').replace('{0}', String(h.count)).replace('{1}', name)}</p>
            </>
          ) : (
            <>
              <p className="text-[13px] leading-snug text-fg-2">Make cards and a short quiz from this page’s article, to keep and review on the Study page.</p>
              <Button variant="primary" size="sm" disabled={!tab || tab.private} onClick={start}>
                {error ? 'Try again' : 'Quiz me on this page'}
              </Button>
              <p className="text-[12.5px] leading-snug text-fg-3">{tr('The article’s text (up to 12,000 characters) goes to {0}.').replace('{0}', name)}</p>
            </>
          )}
        </div>
      )}
      <Note>Cards stay on this computer, in Study. Agents never see them.</Note>
    </Panel>
  );
}

/** The helper model's name, for the sentences that say where words go. */
export function useHelperModel() {
  const [model, setModel] = useState('');
  useEffect(() => {
    void studySettings().then((s) => setModel(s.model), () => {});
  }, []);
  return model || 'the helper model';
}

/** Make cards from highlights: the button, and under it the sentence that says whose words go where. A press opens the Quiz column and sends. */
export function MakeCards({ tab, ids, label }: { tab?: Pick<BrowserTab, 'id' | 'url'>; ids: string[]; label: string }) {
  const model = useHelperModel();
  return (
    <div className="px-4 py-2.5">
      <Button size="sm" variant="secondary" icon={<GraduationCap size={14} />} disabled={!ids.length} onClick={() => (pressMakeCards(tab, { ids, label }), tab === undefined && go('/browser?panel=quiz'))}>
        Make cards
      </Button>
      <p className="mt-1.5 text-[12.5px] leading-snug text-fg-3">{tr('The words of {0} highlights and your notes go to {1}.').replace('{0}', String(ids.length)).replace('{1}', model)}</p>
    </div>
  );
}
