// The crossword (learn.tsx's `crossword`): the grid laid out by crossword-layout.ts, typed in place (arrows, taps that
// switch direction), a bar with the clue being filled, checking and revealing, and the letters kept on this device.
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Check, CheckCheck, ChevronLeft, ChevronRight, Eye, LayoutList, PartyPopper, RotateCcw } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Head, isObj, Md, Meter, num, str, useKept, type Data } from '../kit';
import { cellsOf, enumeration, gridLetters, key, layoutCrossword, step, type Dir, type Placed } from './crossword-layout';

const fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((t, x, i) => t.replace(`{${i}}`, String(x)), s);
const mix = (color: string, pct: number, base = 'var(--panel)') => `color-mix(in srgb, ${color} ${pct}%, ${base})`;

/** What checking or revealing left on a cell. */
type Mark = 'ok' | 'bad' | 'shown';

function wordsOf(data: Data) {
  return arr(data.words ?? data.entries ?? data.clues)
    .map((x) => (isObj(x) ? x : { word: x }))
    .map((x) => ({ word: str(x.word ?? x.answer), clue: str(x.clue ?? x.hint ?? x.definition), row: num(x.row), col: num(x.col), dir: str(x.dir ?? x.direction) }))
    .filter((x) => x.word);
}

const dirName = (d: Dir) => (d === 'across' ? tr('Across') : tr('Down'));
const rec = <T,>(v: unknown): Record<string, T> => (isObj(v) ? (v as Record<string, T>) : {});

export function Crossword({ data, done }: { data: Data; done: boolean }) {
  const words = wordsOf(data);
  const sig = JSON.stringify(words.map((w) => [w.word, w.row, w.col, w.dir]));
  // Laid out once the block is whole: a grid that moved with every word arriving would be no use.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const layout = useMemo(() => (done ? layoutCrossword(words) : null), [sig, done]);
  const [lettersRaw, setLetters] = useKept<Record<string, string>>('letters', {});
  const [marksRaw, setMarks] = useKept<Record<string, Mark>>('marks', {});
  const letters = rec<string>(lettersRaw);
  const marks = rec<Mark>(marksRaw);
  const [at, setAt] = useState<{ cell: string; dir: Dir } | null>(null);
  const [focused, setFocused] = useState(false);
  const [clues, setClues] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const model = useMemo(() => {
    const solution = new Map<string, string>();
    const numbers = new Map<string, number>();
    const through = new Map<string, Partial<Record<Dir, number>>>();
    layout?.words.forEach((w, n) => {
      numbers.set(key(w.row, w.col), w.num);
      cellsOf(w).forEach((k, i) => {
        solution.set(k, w.letters[i]);
        through.set(k, { ...through.get(k), [w.dir]: n });
      });
    });
    const latin = [...solution.values()].some((l) => /\p{Script=Latin}/u.test(l));
    return { solution, numbers, through, latin };
  }, [layout]);
  useEffect(() => setAt(null), [layout]);

  const head = <Head title={data.title} aside={layout && layout.words.length > 0 ? <span className="text-[12px] whitespace-nowrap text-fg-3 tabular-nums">{fill(tr('{0} of {1} words filled'), layout.words.filter((w) => cellsOf(w).every((k) => letters[k])).length, layout.words.length)}</span> : undefined} />;
  if (!layout || !layout.words.length)
    return (
      <Card>
        {head}
        <ol className="m-0 list-decimal space-y-1 pl-5 text-[13.5px] text-fg-2">
          {words.map((w, i) => (
            <li key={i}>
              <Md text={w.clue} inline /> {gridLetters(w.word).length > 0 && <span className="text-fg-3">({enumeration(w.word)})</span>}
            </li>
          ))}
        </ol>
      </Card>
    );

  const { rows, cols } = layout;
  const first = layout.words[0];
  const now = at && model.solution.has(at.cell) ? at : { cell: key(first.row, first.col), dir: first.dir };
  const dir: Dir = model.through.get(now.cell)?.[now.dir] !== undefined ? now.dir : now.dir === 'across' ? 'down' : 'across';
  const wordAt = model.through.get(now.cell)![dir]!;
  const word = layout.words[wordAt];
  const wordCells = cellsOf(word);
  const pos = wordCells.indexOf(now.cell);
  const [nowR, nowC] = now.cell.split(',').map(Number);
  const clueOf = (w: Placed) => words[w.i]?.clue ?? '';

  const cells = [...model.solution.keys()];
  const solved = cells.every((k) => letters[k] === model.solution.get(k));
  const filled = cells.filter((k) => letters[k]).length;
  const allFilled = filled === cells.length;

  const focus = () => input.current?.focus({ preventScroll: true });
  const go = (cell: string, d: Dir = dir) => setAt({ cell, dir: d });
  const goWord = (n: number) => {
    const w = layout.words[(n + layout.words.length) % layout.words.length];
    const list = cellsOf(w);
    go(list.find((k) => !letters[k]) ?? list[0], w.dir);
  };
  const locked = (k: string) => marks[k] === 'ok' || marks[k] === 'shown';
  const write = (changes: Record<string, string>) => {
    setLetters((p) => {
      const next = { ...rec<string>(p) };
      for (const [k, v] of Object.entries(changes))
        if (v) next[k] = v;
        else delete next[k];
      return next;
    });
    setMarks((p) => {
      const next = { ...rec<Mark>(p) };
      for (const k of Object.keys(changes)) delete next[k];
      return next;
    });
  };
  const type = (typed: string[]) => {
    let i = pos;
    const changes: Record<string, string> = {};
    for (const l of typed) {
      const k = wordCells[i];
      if (!locked(k)) changes[k] = l;
      if (i < wordCells.length - 1) i++;
      else break;
    }
    if (Object.keys(changes).length) write(changes);
    go(wordCells[i]);
  };
  const erase = () => {
    if (letters[now.cell] && !locked(now.cell)) write({ [now.cell]: '' });
    else if (pos > 0) {
      const k = wordCells[pos - 1];
      if (!locked(k)) write({ [k]: '' });
      go(k);
    }
  };
  const arrow = (d: Dir, by: number) => {
    // The first press across the way the word runs only turns to it.
    if (d !== dir && model.through.get(now.cell)?.[d] !== undefined) return go(now.cell, d);
    const [dr, dc] = step(d);
    for (let n = 1; n < Math.max(rows, cols); n++) {
      const k = key(nowR + dr * n * by, nowC + dc * n * by);
      if (model.solution.has(k)) return go(k, d);
    }
  };
  const turn = () => {
    const other: Dir = dir === 'across' ? 'down' : 'across';
    if (model.through.get(now.cell)?.[other] !== undefined) go(now.cell, other);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === 'ArrowLeft') arrow('across', -1);
    else if (k === 'ArrowRight') arrow('across', 1);
    else if (k === 'ArrowUp') arrow('down', -1);
    else if (k === 'ArrowDown') arrow('down', 1);
    else if (k === 'Backspace') erase();
    else if (k === 'Delete') {
      if (!locked(now.cell)) write({ [now.cell]: '' });
    } else if (k === ' ') turn();
    else if (k === 'Home') go(wordCells[0]);
    else if (k === 'End') go(wordCells[wordCells.length - 1]);
    else if (k === 'Enter') goWord(wordAt + (e.shiftKey ? -1 : 1));
    // Tab goes from clue to clue, and past the first or last leaves the puzzle, as anywhere.
    else if (k === 'Tab' && (e.shiftKey ? wordAt > 0 : wordAt < layout.words.length - 1)) goWord(wordAt + (e.shiftKey ? -1 : 1));
    else if (k === 'Escape') input.current?.blur();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  /** What was put in the hidden field (it holds one space, so that a phone's delete key has something to take). */
  const take = (el: HTMLInputElement) => {
    const v = el.value;
    el.value = ' ';
    if (!v.length) return erase();
    const typed = gridLetters(v);
    if (typed.length) type(typed);
  };
  const onInput = (e: FormEvent<HTMLInputElement>) => {
    // A script written through an input method is taken once composed.
    if (!model.latin && (e.nativeEvent as InputEvent).isComposing) return;
    take(e.currentTarget);
  };

  const tap = (k: string) => {
    const t = model.through.get(k)!;
    if (focused && k === now.cell) turn();
    else {
      const other: Dir = dir === 'across' ? 'down' : 'across';
      const starts = (d: Dir) => t[d] !== undefined && cellsOf(layout.words[t[d]!])[0] === k;
      // The way being filled, unless only a word the other way runs through the cell, or only that one starts there.
      go(k, t[dir] === undefined || (starts(other) && !starts(dir)) ? other : dir);
    }
    focus();
  };

  const check = (list: string[]) => {
    setMarks((p) => {
      const next = { ...rec<Mark>(p) };
      for (const k of list) if (letters[k] && next[k] !== 'shown') next[k] = letters[k] === model.solution.get(k) ? 'ok' : 'bad';
      return next;
    });
    focus();
  };
  const reveal = (list: string[]) => {
    const wrong = list.filter((k) => letters[k] !== model.solution.get(k));
    setLetters((p) => ({ ...rec<string>(p), ...Object.fromEntries(wrong.map((k) => [k, model.solution.get(k)!])) }));
    setMarks((p) => ({ ...rec<Mark>(p), ...Object.fromEntries(wrong.map((k) => [k, 'shown' as Mark])) }));
    focus();
  };
  const reset = () => {
    setLetters({});
    setMarks({});
    goWord(0);
  };

  const clueList = (d: Dir) => {
    const list = layout.words.map((w, n) => ({ w, n })).filter((x) => x.w.dir === d);
    if (!list.length) return null;
    return (
      <section className="min-w-0">
        <h4 className="aui-h4 mb-1.5">{dirName(d)}</h4>
        <ol className="m-0 list-none space-y-px p-0">
          {list.map(({ w, n }) => {
            const full = cellsOf(w).every((k) => letters[k]);
            return (
              <li key={n}>
                <button
                  type="button"
                  onClick={() => {
                    goWord(n);
                    focus();
                  }}
                  aria-current={n === wordAt || undefined}
                  className={cx('flex min-h-7 w-full gap-2 rounded-md px-1.5 py-1 text-left text-[13px] leading-snug transition-colors', n === wordAt ? 'bg-accent-soft text-fg' : 'hover:bg-bg-2', full && n !== wordAt && 'text-fg-3')}
                >
                  <span className="w-5 shrink-0 text-right font-semibold tabular-nums">{w.num}</span>
                  <span className="min-w-0">
                    <Md text={clueOf(w)} inline /> <span className="whitespace-nowrap text-fg-3">({enumeration(words[w.i].word)})</span>
                  </span>
                  {full && <Check size={13} className="mt-0.5 ml-auto shrink-0 text-fg-3" aria-label={tr('Filled')} />}
                </button>
              </li>
            );
          })}
        </ol>
      </section>
    );
  };

  return (
    <Card>
      {head}
      <div className="mb-3 flex min-w-0 items-center gap-1.5 rounded-xl bg-bg-1 p-1.5">
        <Btn icon={<ChevronLeft size={15} />} title={tr('Previous clue')} onClick={() => (goWord(wordAt - 1), focus())} />
        <button type="button" onClick={() => (turn(), focus())} className="min-h-8 min-w-0 flex-1 px-1 py-1 text-center text-[13.5px] leading-snug" aria-live="polite">
          <span className="mr-1.5 font-semibold whitespace-nowrap text-accent">
            {word.num} {dirName(word.dir)}
          </span>
          <Md text={clueOf(word)} inline /> <span className="whitespace-nowrap text-fg-3">({enumeration(words[word.i].word)})</span>
        </button>
        <Btn icon={<ChevronRight size={15} />} title={tr('Next clue')} onClick={() => (goWord(wordAt + 1), focus())} />
      </div>
      <div className="overflow-x-auto pb-1">
        <div className="mx-auto" style={{ width: `min(100%, ${cols * 38}px)`, minWidth: cols * 21, containerType: 'inline-size' }}>
          <div className="relative grid gap-[2px]" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {Array.from({ length: rows * cols }, (_, n) => {
              const r = Math.floor(n / cols);
              const c = n % cols;
              const k = key(r, c);
              if (!model.solution.has(k)) return <span key={k} className="aspect-square" aria-hidden />;
              const active = k === now.cell;
              const inWord = wordCells.includes(k);
              const mark = marks[k];
              const number = model.numbers.get(k);
              return (
                <button
                  key={k}
                  type="button"
                  tabIndex={-1}
                  onClick={() => tap(k)}
                  aria-label={`${fill(tr('Row {0}, column {1}'), r + 1, c + 1)}${letters[k] ? `: ${letters[k]}` : ''}`}
                  className={cx('relative aspect-square min-w-0 rounded-[3px] border leading-none font-semibold uppercase select-none', active ? 'border-accent' : inWord ? 'border-accent/50' : 'border-line-2')}
                  style={{
                    fontSize: `calc(100cqw / ${cols} * 0.52)`,
                    background: mark === 'bad' ? mix('var(--err)', 18) : active ? mix('var(--accent)', focused ? 42 : 28) : inWord ? mix('var(--accent)', 14) : solved ? mix('var(--ok)', 12) : 'var(--bg-1)',
                    color: mark === 'bad' ? 'var(--err)' : mark === 'ok' ? 'var(--ok)' : mark === 'shown' ? 'var(--info)' : 'var(--fg)',
                    boxShadow: active && focused ? '0 0 0 1.5px var(--accent)' : undefined,
                  }}
                >
                  {number !== undefined && (
                    <span className="absolute top-[6%] left-[8%] font-medium text-fg-3 tabular-nums" style={{ fontSize: `max(9px, calc(100cqw / ${cols} * 0.25))` }}>
                      {number}
                    </span>
                  )}
                  <span className="absolute inset-x-0 bottom-[14%]">{letters[k] ?? ''}</span>
                </button>
              );
            })}
            {/* Where the keys go: over the cell being filled, so a phone's keyboard opens without the page jumping away. */}
            <input
              ref={input}
              defaultValue=" "
              onKeyDown={onKey}
              onInput={onInput}
              onCompositionEnd={(e) => !model.latin && take(e.currentTarget)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              aria-label={`${word.num} ${dirName(word.dir)}: ${clueOf(word)} (${fill(tr('letter {0} of {1}'), pos + 1, wordCells.length)})`}
              autoCapitalize="characters"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              className="pointer-events-none absolute border-0 bg-transparent p-0 text-[16px] text-transparent caret-transparent opacity-0 outline-none"
              style={{ left: `${(nowC / cols) * 100}%`, top: `${(nowR / rows) * 100}%`, width: `${100 / cols}%`, height: `${100 / rows}%` }}
            />
          </div>
        </div>
      </div>
      {solved ? (
        <div className="mt-3 flex items-center gap-2.5 rounded-xl bg-ok/12 px-3 py-2.5 text-[13.5px] font-semibold text-ok" role="status">
          <PartyPopper size={16} />
          {Object.values(marks).includes('shown') ? tr('Complete') : tr('Solved. Well done!')}
        </div>
      ) : (
        <div className="mt-3 flex items-center gap-3">
          <Meter value={filled} max={cells.length} thin className="flex-1" tone="accent" />
          {allFilled && (
            <span className="text-[12.5px] font-medium text-warn" role="status">
              {tr('Something is not right yet')}
            </span>
          )}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Btn icon={<Check size={13} />} disabled={solved || !wordCells.some((k) => letters[k])} onClick={() => check(wordCells)}>
          {tr('Check word')}
        </Btn>
        <Btn icon={<CheckCheck size={13} />} disabled={solved || !filled} onClick={() => check(cells)}>
          {tr('Check grid')}
        </Btn>
        <Btn icon={<Eye size={13} />} disabled={letters[now.cell] === model.solution.get(now.cell)} onClick={() => reveal([now.cell])}>
          {tr('Reveal letter')}
        </Btn>
        <Btn icon={<Eye size={13} />} disabled={wordCells.every((k) => letters[k] === model.solution.get(k))} onClick={() => reveal(wordCells)}>
          {tr('Reveal word')}
        </Btn>
        <Btn icon={<RotateCcw size={13} />} title={tr('Start again')} disabled={!filled} onClick={reset} />
        <Btn icon={<LayoutList size={13} />} onClick={() => setClues((v) => !v)} className="@lg:hidden">
          {clues ? tr('Hide clues') : tr('All clues')}
        </Btn>
      </div>
      <div className={cx('mt-3.5 gap-x-5 gap-y-3 border-t border-line pt-3.5 @lg:grid @lg:grid-cols-2', clues ? 'grid' : 'hidden')}>
        {clueList('across')}
        {clueList('down')}
      </div>
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-3" />}
    </Card>
  );
}
