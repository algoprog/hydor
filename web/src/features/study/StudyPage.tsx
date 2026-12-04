// Study (/study): the cards you made from what you read (Quiz me on this page, Make cards from highlights in the Browser),
// in decks, and their review: a card's question, Show answer, then how well you knew it (Again, Hard, Good, Easy), which
// FSRS turns into the day the card comes back (server/study/). Cards stay on this computer. On a phone the same page
// stacks: one card fills the screen, the four grades in a row under it.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Bell, Check, ExternalLink, GraduationCap, Pencil, Play, Search, Trash2 } from 'lucide-react';
import type { StudyCard, StudyDeck, StudyQueue } from '@shared/study';
import { clock } from '@shared/youtube';
import { LOCALE } from '../../i18n/locale';
import { tr } from '../../i18n/runtime';
import { go } from '../../lib/nav';
import { toastError } from '../../lib/store';
import { Button, cx, Empty, IconButton, Throbber, useConfirm } from '../../components/ui';
import { Md } from '../../components/answer/kit';
import { PageHeader } from '../layout/PageHeader';
import { deckCards, dropCard, dropDeck, editCardWords, editDeck, gradeCard, loadStudyDue, openCardPage, studyDecks, studyQueue } from './api';

type Grade = 1 | 2 | 3 | 4;
const GRADE_STYLE: Record<Grade, string> = {
  1: 'text-err ring-err/40 hover:bg-err/10',
  2: 'text-warn ring-warn/40 hover:bg-warn/10',
  3: 'text-ok ring-ok/40 hover:bg-ok/10',
  4: 'text-accent ring-accent/40 hover:bg-accent/10',
};
const GRADE_LABEL: Record<Grade, string> = { 1: 'Again', 2: 'Hard', 3: 'Good', 4: 'Easy' };

const when = (t: number) => new Intl.DateTimeFormat(LOCALE, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(t);
const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};

/** The passage a card came from, with its words in bold, and the way back to the page. */
function Source({ card }: { card: StudyCard }) {
  const [busy, setBusy] = useState(false);
  if (!card.url && !card.quote) return null;
  const open = async () => {
    setBusy(true);
    try {
      const r = await openCardPage(card.id);
      if (r.opened) go('/browser');
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-4 border-t border-line pt-3">
      {card.quote && (
        <blockquote translate="no" className="border-l-2 border-line-2 pl-3 text-[13px] leading-relaxed break-words text-fg-3">
          {card.quote}
        </blockquote>
      )}
      {card.url && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span translate="no" className="min-w-0 truncate text-[12px] text-fg-3">
            {card.title || hostOf(card.url)}
            {card.startS !== null && ` · ${clock(card.startS)}`}
          </span>
          <Button size="sm" variant="ghost" icon={<ExternalLink size={13} />} disabled={busy} onClick={() => void open()}>
            Open the page
          </Button>
        </div>
      )}
    </div>
  );
}

/** Reviewing: the cards of `deck` (all decks when none), one after the other. */
function Review({ deck, onExit }: { deck?: string; onExit: () => void }) {
  const [queue, setQueue] = useState<StudyQueue | null>(null);
  const [todo, setTodo] = useState<StudyCard[]>([]);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void studyQueue(deck).then(
      (q) => {
        if (!live) return;
        setQueue(q);
        setTodo(q.cards);
        setTotal(q.cards.length);
      },
      (e) => live && setFailed(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      live = false;
    };
  }, [deck]);
  const card = todo[0];
  const grade = useCallback(
    async (g: Grade) => {
      if (!card || busy) return;
      setBusy(true);
      try {
        const next = await gradeCard(card.id, g);
        setDone((n) => n + 1);
        // A card on a step of minutes comes back in this sitting, at the end.
        setTodo((t) => (next.due - Date.now() < 20 * 60_000 ? [...t.slice(1), next] : t.slice(1)));
        if (next.due - Date.now() < 20 * 60_000) setTotal((n) => n + 1);
        setShown(false);
      } catch (e) {
        toastError(e);
      } finally {
        setBusy(false);
      }
    },
    [card, busy],
  );
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey || !card) return;
      if (!shown && (e.key === ' ' || e.key === 'Enter')) {
        e.preventDefault();
        setShown(true);
      } else if (shown && /^[1-4]$/.test(e.key)) {
        e.preventDefault();
        void grade(Number(e.key) as Grade);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [card, shown, grade]);
  useEffect(() => {
    if (!card && queue) void loadStudyDue();
  }, [card, queue]);
  if (failed)
    return (
      <div className="px-4 py-10 text-center text-[13.5px] text-err" role="alert">
        {failed}
      </div>
    );
  if (!queue)
    return (
      <div className="flex justify-center py-16 text-fg-3">
        <Throbber size={24} />
      </div>
    );
  if (!card)
    return (
      <Empty icon={<Check size={20} />} title={done ? tr('Done for now: {0} reviewed').replace('{0}', String(done)) : 'Nothing to review right now'}>
        {queue.next ? tr('The next card is due {0}.').replace('{0}', when(queue.next)) : 'Add cards from an article in your Browser: Quiz me on this page.'}
        <div className="mt-4">
          <Button variant="secondary" size="sm" onClick={onExit}>
            Back to the decks
          </Button>
        </div>
      </Empty>
    );
  const position = Math.min(done + 1, total);
  return (
    <div className="mx-auto w-full max-w-[640px] px-4 pt-4 pb-10 sm:px-6">
      <div className="mb-3 flex items-center gap-3 text-[12.5px] text-fg-3">
        <div className="tnum shrink-0">{tr('{0} of {1}').replace('{0}', String(position)).replace('{1}', String(total))}</div>
        <div className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-bg-2" aria-hidden>
          <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} />
        </div>
        <span translate="no" className="max-w-[40%] shrink-0 truncate">
          {card.deckTitle}
        </span>
      </div>
      <article className="rounded-[14px] border border-line bg-bg-1 px-4 py-5 sm:px-6" aria-live="polite">
        <div translate="no" className="text-[16px] leading-relaxed font-medium break-words">
          <Md text={card.front} />
        </div>
        {shown && (
          <>
            <div className="my-4 border-t border-line" />
            <div translate="no" className="text-[15px] leading-relaxed break-words text-fg-2">
              <Md text={card.back} />
            </div>
            <Source card={card} />
          </>
        )}
      </article>
      <div className="mt-4">
        {shown ? (
          <div className="grid grid-cols-4 gap-2" role="group" aria-label="How well did you know it?">
            {([1, 2, 3, 4] as Grade[]).map((g) => (
              <button
                key={g}
                type="button"
                disabled={busy}
                onClick={() => void grade(g)}
                className={cx('flex min-w-0 flex-col items-center gap-0.5 rounded-xl bg-bg-1 px-1 py-2.5 text-[13.5px] font-medium ring-1 transition-colors ring-inset disabled:opacity-50', GRADE_STYLE[g])}
              >
                <span className="max-w-full truncate">{GRADE_LABEL[g]}</span>
                <span className="text-[11px] font-normal text-fg-3" aria-hidden>
                  {g}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <Button variant="primary" className="w-full" onClick={() => setShown(true)}>
            Show answer
          </Button>
        )}
      </div>
      <div className="mt-4 text-center">
        <Button size="sm" variant="ghost" onClick={onExit}>
          Stop for now
        </Button>
      </div>
    </div>
  );
}

/** One card in a deck's list: its words, edited here. */
function CardRow({ card, onChange, onGone }: { card: StudyCard; onChange: (c: StudyCard) => void; onGone: (id: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [front, setFront] = useState(card.front);
  const [back, setBack] = useState(card.back);
  const [busy, setBusy] = useState(false);
  const [ask, confirm] = useConfirm();
  const save = async () => {
    setBusy(true);
    try {
      onChange(await editCardWords(card.id, { front, back }));
      setEditing(false);
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!(await ask({ title: 'Delete this card?', body: 'It leaves the deck and its review history goes with it.', confirm: 'Delete', danger: true }))) return;
    try {
      await dropCard(card.id);
      onGone(card.id);
    } catch (e) {
      toastError(e);
    }
  };
  return (
    <li className="px-4 py-3 sm:px-5">
      {confirm}
      {editing ? (
        <div className="space-y-2">
          <textarea value={front} rows={2} onChange={(e) => setFront(e.target.value)} aria-label="Front of the card" translate="no" className="w-full resize-y rounded-lg border border-line-2 bg-bg-2 px-2.5 py-1.5 text-[13.5px] outline-none focus:border-accent/50" />
          <textarea value={back} rows={3} onChange={(e) => setBack(e.target.value)} aria-label="Back of the card" translate="no" className="w-full resize-y rounded-lg border border-line-2 bg-bg-2 px-2.5 py-1.5 text-[13.5px] outline-none focus:border-accent/50" />
          <div className="flex justify-end gap-1.5">
            <Button size="sm" variant="ghost" onClick={() => (setFront(card.front), setBack(card.back), setEditing(false))}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" disabled={busy || !front.trim() || !back.trim()} onClick={() => void save()}>
              Save
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div translate="no" className="text-[13.5px] leading-snug font-medium break-words">
              <Md text={card.front} />
            </div>
            <div translate="no" className="mt-1 text-[13px] leading-snug break-words text-fg-2">
              <Md text={card.back} />
            </div>
            <div className="tnum mt-1 text-[11.5px] text-fg-3">{card.reps ? `${tr('Due')} ${when(card.due)}` : tr('New')}</div>
          </div>
          <div className="flex shrink-0 items-center">
            <IconButton label="Edit" size="sm" onClick={() => setEditing(true)}>
              <Pencil size={14} />
            </IconButton>
            <IconButton label="Delete" size="sm" onClick={() => void remove()}>
              <Trash2 size={14} />
            </IconButton>
          </div>
        </div>
      )}
    </li>
  );
}

/** The cards of one deck. */
function Cards({ deck, onBack, onReview }: { deck: StudyDeck; onBack: () => void; onReview: () => void }) {
  const [q, setQ] = useState('');
  const [list, setList] = useState<{ cards: StudyCard[]; total: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    let live = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void deckCards(deck.id, q).then((r) => live && setList(r), toastError), q ? 200 : 0);
    return () => {
      live = false;
      clearTimeout(timer.current);
    };
  }, [deck.id, q]);
  return (
    <div className="mx-auto w-full max-w-[720px] pb-12">
      <div className="flex items-center gap-2 px-4 pt-4 sm:px-5">
        <IconButton label="Back" size="sm" onClick={onBack}>
          <ArrowLeft size={16} />
        </IconButton>
        <h2 translate="no" className="min-w-0 flex-1 truncate text-[15px] font-semibold">
          {deck.title}
        </h2>
        <Button size="sm" variant="primary" icon={<Play size={13} />} disabled={!deck.due && !deck.fresh} onClick={onReview}>
          Review
        </Button>
      </div>
      <label className="relative mx-4 mt-3 block sm:mx-5">
        <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-3" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a card" aria-label="Find a card" className="h-9 w-full rounded-xl border border-line bg-panel pr-3 pl-9 text-[14px] outline-none focus:border-accent" />
      </label>
      {list === null ? (
        <div className="flex justify-center py-10 text-fg-3">
          <Throbber size={22} />
        </div>
      ) : !list.cards.length ? (
        <div className="px-4 py-10 text-center text-[13.5px] text-fg-3">{q ? 'No card has those words' : 'No cards in this deck'}</div>
      ) : (
        <ul className="mt-3 divide-y divide-line border-y border-line bg-bg-1 sm:mx-5 sm:rounded-[12px] sm:border">
          {list.cards.map((c) => (
            <CardRow key={c.id} card={c} onChange={(n) => setList((l) => l && { ...l, cards: l.cards.map((x) => (x.id === n.id ? n : x)) })} onGone={(id) => setList((l) => l && { total: l.total - 1, cards: l.cards.filter((x) => x.id !== id) })} />
          ))}
        </ul>
      )}
    </div>
  );
}

/** A deck in the list: its name (renamed here), its counts, Review, and Delete. */
function DeckRow({ deck, onOpen, onReview, onChange, onGone }: { deck: StudyDeck; onOpen: () => void; onReview: () => void; onChange: (d: StudyDeck) => void; onGone: (id: string) => void }) {
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(deck.title);
  const [ask, confirm] = useConfirm();
  const rename = async () => {
    const title = name.trim();
    if (!title || title === deck.title) return setRenaming(false);
    try {
      onChange(await editDeck(deck.id, { title }));
      setRenaming(false);
    } catch (e) {
      toastError(e);
    }
  };
  const remove = async () => {
    if (!(await ask({ title: 'Delete this deck?', body: tr('Its {0} cards and their review history go with it.').replace('{0}', String(deck.cards)), confirm: 'Delete', danger: true }))) return;
    try {
      await dropDeck(deck.id);
      onGone(deck.id);
    } catch (e) {
      toastError(e);
    }
  };
  const waiting = deck.due + deck.fresh;
  return (
    <li className="px-4 py-3 sm:px-5">
      {confirm}
      <div className="flex items-center gap-2">
        {renaming ? (
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => void rename()}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') void rename();
              else if (e.key === 'Escape') (setName(deck.title), setRenaming(false));
            }}
            aria-label="Name of the deck"
            translate="no"
            className="h-8 min-w-0 flex-1 rounded-lg border border-line-2 bg-bg-2 px-2.5 text-[14px] outline-none focus:border-accent/50"
          />
        ) : (
          <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
            <span translate="no" className="block truncate text-[14px] leading-5 font-medium">
              {deck.title}
            </span>
            <span className="tnum block truncate text-[12px] leading-4 text-fg-3">
              {tr(`${deck.cards} card${deck.cards === 1 ? '' : 's'}`)}
              {waiting ? ` · ${tr('{0} to review').replace('{0}', String(waiting))}` : ''}
            </span>
          </button>
        )}
        <div className="flex shrink-0 items-center">
          <IconButton label="Rename" size="sm" onClick={() => (setName(deck.title), setRenaming(true))}>
            <Pencil size={14} />
          </IconButton>
          <IconButton label="Delete" size="sm" onClick={() => void remove()}>
            <Trash2 size={14} />
          </IconButton>
          <Button size="sm" variant={waiting ? 'primary' : 'secondary'} disabled={!waiting} onClick={onReview} className="ml-1">
            Review
          </Button>
        </div>
      </div>
    </li>
  );
}

type View = { at: 'decks' } | { at: 'review'; deck?: string } | { at: 'cards'; deck: string };

export default function StudyPage() {
  const [view, setView] = useState<View>({ at: 'decks' });
  const [decks, setDecks] = useState<StudyDeck[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    void studyDecks().then(
      (r) => (setDecks(r.decks), setError(null)),
      (e) => setError(e instanceof Error ? e.message : String(e)),
    );
  }, []);
  useEffect(() => {
    if (view.at === 'decks') load();
  }, [view.at, load]);
  const due = useMemo(() => (decks ?? []).reduce((n, d) => n + d.due + d.fresh, 0), [decks]);
  const deck = view.at === 'cards' ? decks?.find((d) => d.id === view.deck) : undefined;
  return (
    <div data-i18n="study" className="flex h-full min-h-0 flex-col">
      <PageHeader
        title="Study"
        sub={decks ? (due ? tr('{0} cards to review').replace('{0}', String(due)) : decks.length ? 'Nothing to review right now' : undefined) : undefined}
        actions={
          <IconButton label="Review reminders" onClick={() => go('/settings?s=notifications&find=study')}>
            <Bell size={17} />
          </IconButton>
        }
      />
      <div className="min-h-0 flex-1 overflow-y-auto">
        {view.at === 'review' ? (
          <Review deck={view.deck} onExit={() => setView({ at: 'decks' })} />
        ) : view.at === 'cards' && deck ? (
          <Cards deck={deck} onBack={() => setView({ at: 'decks' })} onReview={() => setView({ at: 'review', deck: deck.id })} />
        ) : error ? (
          <div className="px-4 py-10 text-center text-[13.5px] text-err" role="alert">
            {error}
          </div>
        ) : decks === null ? (
          <div className="flex justify-center py-16 text-fg-3">
            <Throbber size={24} />
          </div>
        ) : !decks.length ? (
          <Empty icon={<GraduationCap size={20} />} title="No cards yet">
            Open an article in your Browser, right-click and choose Quiz me on this page: the cards you keep come here, and come back when it is time to see them again.
            <div className="mt-4">
              <Button variant="secondary" size="sm" onClick={() => go('/browser')}>
                Open the Browser
              </Button>
            </div>
          </Empty>
        ) : (
          <div className="mx-auto w-full max-w-[720px] pb-12">
            {due > 0 && (
              <div className="px-4 pt-4 sm:px-5">
                <Button variant="primary" className="w-full" icon={<Play size={14} />} onClick={() => setView({ at: 'review' })}>
                  {tr('Review {0} cards').replace('{0}', String(due))}
                </Button>
              </div>
            )}
            <ul className="mt-4 divide-y divide-line border-y border-line bg-bg-1 sm:mx-5 sm:rounded-[12px] sm:border">
              {decks.map((d) => (
                <DeckRow
                  key={d.id}
                  deck={d}
                  onOpen={() => setView({ at: 'cards', deck: d.id })}
                  onReview={() => setView({ at: 'review', deck: d.id })}
                  onChange={(n) => setDecks((l) => l && l.map((x) => (x.id === n.id ? { ...x, ...n } : x)))}
                  onGone={(id) => (setDecks((l) => l && l.filter((x) => x.id !== id)), void loadStudyDue())}
                />
              ))}
            </ul>
            <p className="px-4 pt-3 text-[12.5px] leading-relaxed text-fg-3 sm:px-5">Cards stay on this computer. Agents never see them.</p>
          </div>
        )}
      </div>
    </div>
  );
}
