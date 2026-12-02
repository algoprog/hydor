// Tap to reveal (summary.tsx's `reveal`): riddles, punchlines, spoilers and answers to check yourself, hidden until
// tapped, with hints one at a time, reveal or hide all, and a count of those seen.
import { Eye, EyeOff, Lightbulb, RotateCcw } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Head, isObj, Md, Meter, num, Pic, str, useKept, type Data } from '../kit';

const fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((t, x, i) => t.replace(`{${i}}`, String(x)), s);
const rec = <T,>(v: unknown): Record<number, T> => (isObj(v) ? (v as Record<number, T>) : {});

export function Reveal({ data, done }: { data: Data; done: boolean }) {
  const items = arr(data.items ?? data.riddles ?? data.questions)
    .map((x) => (isObj(x) ? x : { prompt: x }))
    .map((x) => ({
      prompt: str(x.prompt ?? x.question ?? x.q ?? x.riddle ?? x.setup ?? x.title ?? x.text),
      answer: str(x.answer ?? x.a ?? x.punchline ?? x.reveal ?? x.spoiler ?? x.solution),
      hints: arr(x.hints ?? (x.hint ? [x.hint] : []))
        .map((h) => str(h))
        .filter(Boolean),
      label: str(x.label),
      note: str(x.note ?? x.explanation),
      image: str(x.image),
    }))
    .filter((x) => x.prompt || x.answer || x.image);
  const [openRaw, setOpen] = useKept<Record<number, boolean>>('open', {});
  const [seenRaw, setSeen] = useKept<Record<number, boolean>>('seen', {});
  const [hintsRaw, setHints] = useKept<Record<number, number>>('hints', {});
  const open = rec<boolean>(openRaw);
  const seen = rec<boolean>(seenRaw);
  const hints = rec<number>(hintsRaw);
  const total = items.length;
  const nSeen = items.filter((_, i) => seen[i]).length;
  const allOpen = total > 0 && items.every((x, i) => !x.answer || open[i]);
  const show = (i: number, on: boolean) => {
    setOpen((p) => ({ ...rec<boolean>(p), [i]: on }));
    if (on) setSeen((p) => ({ ...rec<boolean>(p), [i]: true }));
  };
  const toggleAll = () => {
    const on = !allOpen;
    setOpen(Object.fromEntries(items.map((_, i) => [i, on])));
    if (on) setSeen(Object.fromEntries(items.map((_, i) => [i, true])));
  };
  const reset = () => {
    setOpen({});
    setSeen({});
    setHints({});
  };
  const button = str(data.button);
  return (
    <Card>
      <Head
        title={data.title}
        sub={data.intro}
        aside={
          done && total > 1 ? (
            <Btn icon={allOpen ? <EyeOff size={14} /> : <Eye size={14} />} onClick={toggleAll}>
              {allOpen ? tr('Hide all') : tr('Reveal all')}
            </Btn>
          ) : undefined
        }
      />
      <ol className="m-0 list-none space-y-2.5 p-0">
        {items.map((x, i) => {
          const on = !!open[i];
          const nh = Math.min(x.hints.length, Math.max(0, Math.floor(num(hints[i]) ?? 0)));
          return (
            <li key={i} className={cx('min-w-0 rounded-xl border p-3 transition-colors', on ? 'border-line-2 bg-bg-1' : 'border-line')}>
              <div className="flex min-w-0 gap-2.5">
                {total > 1 && <span className={cx('mt-px grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold tabular-nums', seen[i] ? 'bg-accent-soft text-accent' : 'bg-bg-2 text-fg-3')}>{i + 1}</span>}
                <div className="min-w-0 flex-1">
                  {x.label && <div className="text-[11.5px] font-semibold tracking-wide text-fg-3 uppercase">{x.label}</div>}
                  <Md text={x.prompt} className="text-[14.5px] leading-snug font-medium" />
                  {x.image && <Pic src={x.image} alt="" fit="contain" className="mt-2 max-h-64 w-full max-w-md rounded-lg" />}
                  {nh > 0 && (
                    <ul className="m-0 mt-2 list-none space-y-1 p-0">
                      {x.hints.slice(0, nh).map((h, k) => (
                        <li key={k} className="flex gap-2 text-[13px] text-fg-2">
                          <Lightbulb size={14} className="mt-[3px] shrink-0 text-warn" aria-label={tr('Hint')} />
                          <Md text={h} className="min-w-0" />
                        </li>
                      ))}
                    </ul>
                  )}
                  {on && (
                    <div className="aui-flash mt-2 rounded-lg border border-accent/30 bg-accent-soft px-3 py-2" aria-live="polite">
                      <Md text={x.answer} className="text-[14.5px]" />
                      {x.note && <Md text={x.note} className="mt-1 text-[12.5px] text-fg-2" />}
                    </div>
                  )}
                  {x.answer && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {on ? (
                        <button type="button" onClick={() => show(i, false)} className="inline-flex items-center gap-1.5 text-[12px] font-medium text-fg-3 transition-colors hover:text-fg">
                          <EyeOff size={13} />
                          {tr('Hide')}
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!done}
                          aria-expanded={false}
                          onClick={() => show(i, true)}
                          className="flex min-h-9 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-line-2 px-3 py-1.5 text-[13px] font-medium text-accent transition-colors hover:border-accent hover:bg-accent-soft disabled:pointer-events-none disabled:opacity-60 @md:w-auto @md:min-w-52"
                        >
                          <Eye size={14} />
                          {button || tr('Tap to reveal')}
                        </button>
                      )}
                      {!on && nh < x.hints.length && (
                        <Btn icon={<Lightbulb size={13} />} disabled={!done} onClick={() => setHints((p) => ({ ...rec<number>(p), [i]: nh + 1 }))} className="w-full @md:w-auto">
                          {x.hints.length > 1 ? fill(tr('Hint {0} of {1}'), nh + 1, x.hints.length) : tr('Hint')}
                        </Btn>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {done && total > 1 && (
        <div className="mt-3 flex items-center gap-3">
          <Meter value={nSeen} max={total} thin className="flex-1" tone={nSeen === total ? 'good' : 'accent'} />
          <span className="shrink-0 text-[12px] text-fg-3 tabular-nums">{fill(tr('{0} of {1} seen'), nSeen, total)}</span>
          {(nSeen > 0 || Object.keys(hints).length > 0) && <Btn icon={<RotateCcw size={13} />} title={tr('Start again')} onClick={reset} />}
        </div>
      )}
    </Card>
  );
}
