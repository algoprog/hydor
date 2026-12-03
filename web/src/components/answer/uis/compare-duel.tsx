// The answer UI "this-or-that": the user's favourite among 3 to 16 options, found by picking one of two at a time (the
// questions are duel-math.ts's), then their ranking, which they can send (shared/answer-ui/compare.ts has what it takes).
import { useMemo } from 'react';
import { RotateCcw, Send, Trophy, Undo2 } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Head, isObj, Md, Meter, NameLink, Pic, SentNote, str, textOf, useAsk, useKept, usePicsOk, type AnswerUiView, type Composed, type Data } from '../kit';
import { flipped, rankingText, replay } from './duel-math';

interface Option {
  name: string;
  image: unknown;
  note: string;
  url: unknown;
}

function Side({ o, ok, onPick, disabled, label }: { o: Option; ok: boolean; onPick: () => void; disabled: boolean; label: string }) {
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={disabled}
      aria-label={`${label}: ${o.name}`}
      className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-panel text-left transition-colors hover:border-accent hover:bg-accent-soft focus-visible:border-accent disabled:pointer-events-none"
    >
      {ok && <Pic src={o.image} alt="" zoom={false} className="aspect-[4/3] w-full rounded-none" />}
      <span className="flex min-w-0 flex-col gap-0.5 p-3">
        <span className="font-semibold break-words [overflow-wrap:anywhere]" translate="no">
          {o.name}
        </span>
        {o.note && <Md text={o.note} className="text-[12.5px] break-words text-fg-3" />}
      </span>
    </button>
  );
}

function ThisOrThat({ data, done }: { data: Data; done: boolean }) {
  const options: Option[] = useMemo(
    () =>
      arr(data.options ?? data.items ?? data.choices)
        .map((x) => {
          const o = isObj(x) ? x : { name: str(x) };
          return { name: textOf(o, 'name', 'title', 'label'), image: o.image, note: str(o.note ?? o.description), url: o.url };
        })
        .filter((o) => o.name)
        .slice(0, 16),
    [data.options, data.items, data.choices],
  );
  const n = options.length;
  const [kept, setAnswers] = useKept<boolean[]>('answers', []);
  const [sent, setSent] = useKept<Composed | boolean>('sent', false);
  const ask = useAsk();
  const picOks = usePicsOk(options.map((o) => o.image));
  const answers = Array.isArray(kept) ? kept.filter((x) => typeof x === 'boolean') : [];
  const duel = replay(n, answers);
  const asked = duel.asked;
  const finished = done && n >= 2 && !duel.next;
  const names = options.map((o) => o.name);

  const answer = (placedWins: boolean) => setAnswers([...answers.slice(0, asked), placedWins]);
  const undo = () => {
    setSent(false);
    setAnswers(answers.slice(0, Math.max(0, asked - 1)));
  };
  const restart = () => {
    setSent(false);
    setAnswers([]);
  };
  const send = () => {
    const how = ask(`${tr('My ranking:')}\n${rankingText(duel.ranked, names)}`, { send: true });
    if (how) setSent(how);
  };

  if (n < 2) {
    return (
      <Card>
        <Head title={data.title ?? data.question} />
        <div className="text-[13px] text-fg-3">{done ? tr('Needs at least two options.') : ''}</div>
      </Card>
    );
  }

  const top = duel.ranked[0];
  const pair = duel.next ? (flipped(duel.next.item, duel.next.against) ? [duel.next.against, duel.next.item] : [duel.next.item, duel.next.against]) : [];
  return (
    <Card>
      <Head title={data.title ?? data.question} sub={!finished && done ? tr('Pick the one you like more. Each pick narrows it down.') : undefined} />
      {!finished && (
        <>
          <div className="mb-3 flex items-center gap-3">
            <Meter value={asked} max={Math.max(1, asked + duel.left)} className="flex-1" />
            <span className="text-[12px] whitespace-nowrap text-fg-3 tabular-nums">{tr('Pick {0} of up to {1}').replace('{0}', String(Math.min(asked + 1, asked + duel.left))).replace('{1}', String(asked + duel.left))}</span>
          </div>
          {duel.next && (
            <div className="grid items-stretch gap-2 @sm:grid-cols-[1fr_auto_1fr] @sm:gap-3">
              {[0, 1, 2].map((k) => {
                if (k === 1)
                  return (
                    <span key="or" className="self-center justify-self-center text-[12px] font-semibold text-fg-3">
                      {tr('or')}
                    </span>
                  );
                const i = pair[k === 0 ? 0 : 1];
                return <Side key={`${asked}-${i}`} o={options[i]} ok={!!picOks[i] && !!str(options[i].image)} disabled={!done} label={tr('Pick')} onPick={() => answer(i === duel.next!.item)} />;
              })}
            </div>
          )}
        </>
      )}
      {finished && (
        <>
          <ol className="m-0 list-none space-y-1.5 p-0">
            {duel.ranked.map((i, r) => (
              <li key={i} className={cx('flex items-center gap-3 rounded-lg border px-3 py-2', r === 0 ? 'border-accent bg-accent-soft' : 'border-line')}>
                <span className={cx('w-6 shrink-0 text-center text-[15px] font-semibold tabular-nums', r === 0 ? 'text-accent' : 'text-fg-3')}>{r === 0 ? <Trophy size={16} className="mx-auto" aria-label={tr('Your favourite')} /> : r + 1}</span>
                {picOks[i] && str(options[i].image) && <Pic src={options[i].image} alt={options[i].name} zoom={false} className="h-9 w-12 shrink-0 rounded-md" />}
                <div className="min-w-0 flex-1">
                  <NameLink url={options[i].url} className="font-semibold">
                    {options[i].name}
                  </NameLink>
                  {options[i].note && <Md text={options[i].note} inline className="block text-[12.5px] break-words text-fg-3" />}
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-1 text-[12px] text-fg-3">{tr('{0} picks').replace('{0}', String(asked))}</div>
        </>
      )}
      {done && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex flex-wrap gap-2">
            <Btn icon={<Undo2 size={14} />} onClick={undo} disabled={!asked}>
              {tr('Undo')}
            </Btn>
            {asked > 0 && (
              <Btn icon={<RotateCcw size={13} />} onClick={restart}>
                {tr('Start again')}
              </Btn>
            )}
          </div>
          {finished && (
            <div className="flex flex-wrap items-center justify-end gap-3">
              <SentNote how={sent} />
              <Btn primary icon={<Send size={14} />} onClick={send}>
                {tr('Send my ranking')}
              </Btn>
            </div>
          )}
        </div>
      )}
      {finished && top !== undefined && str(data.note) && <Md text={data.note} className="mt-3 text-[12.5px] text-fg-3" />}
    </Card>
  );
}

export const COMPARE_DUEL_UIS: Record<string, AnswerUiView> = {
  'this-or-that': ThisOrThat,
};
