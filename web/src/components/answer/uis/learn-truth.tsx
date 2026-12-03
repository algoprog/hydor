// The answer UI for a truth table: a logic expression read in the browser (learn-logic-math.ts), every row of its inputs,
// the result, whether it is a tautology, its minterms and a short sum of products, and two expressions checked for
// equivalence (shared/answer-ui/learn.ts has what it takes). The expression can be edited.
import { useMemo, useRef, type ReactNode } from 'react';
import { Check, GitCompareArrows, Plus, RotateCcw, TriangleAlert, X } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { Btn, Card, Chip, Copy, Head, Md, Seg, str, useKept, type Data } from '../kit';
import { fill } from './data-math';
import { analyse, compare, LogicError, MAX_VARS, type Analysis, type Comparison } from './learn-logic-math';

const SIGNS: [string, string][] = [
  ['¬', 'not'],
  ['∧', 'and'],
  ['∨', 'or'],
  ['⊕', 'xor'],
  ['→', 'implies'],
  ['↔', 'if and only if'],
  ['(', ''],
  [')', ''],
];

type Shown = { ok: true; a: Analysis; c: Comparison | null } | { ok: false; message: string; at: number } | null;

function work(first: string, second: string | null): Shown {
  if (!first.trim()) return null;
  try {
    const a = analyse(first);
    const c = second && second.trim() ? compare(first, second) : null;
    return { ok: true, a, c };
  } catch (e) {
    if (e instanceof LogicError) return { ok: false, message: e.message, at: e.at };
    throw e;
  }
}

function Input({ label, value, onChange, disabled, inputRef }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean; inputRef?: React.Ref<HTMLInputElement> }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[12px] font-medium text-fg-3">{label}</span>
      <input
        ref={inputRef}
        type="text"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        className="h-10 w-full min-w-0 rounded-lg border border-line bg-bg-1 px-3 font-mono text-[14px] outline-none focus:border-accent disabled:opacity-70"
      />
    </label>
  );
}

/** An error of the logic module in the app's language. */
function say(message: string): string {
  const m = /^(?:That has|Together they have) (\d+) variables/.exec(message);
  if (m) return fill(tr('That has {0} variables: up to {1} fit in a table'), m[1], String(MAX_VARS));
  const fixed: Record<string, () => string> = {
    'Nothing to work out yet': () => tr('Nothing to work out yet'),
    'The expression ends too soon': () => tr('The expression ends too soon'),
    'A bracket is not closed': () => tr('A bracket is not closed'),
    'A bracket has nothing in it': () => tr('A bracket has nothing in it'),
    'An operator needs something before it': () => tr('An operator needs something before it'),
    'A bracket is closed that was never opened': () => tr('A bracket is closed that was never opened'),
    'Two names side by side need an operator between them': () => tr('Two names side by side need an operator between them'),
    'An operator is out of place': () => tr('An operator is out of place'),
  };
  const sign = /^Unexpected “(.*)”$/.exec(message);
  if (sign) return fill(tr('Unexpected “{0}”'), sign[1]);
  return fixed[message]?.() ?? message;
}

const bit = (v: boolean, letters: boolean) => (letters ? (v ? 'T' : 'F') : v ? '1' : '0');

/** One value in the table: coloured, and always the letter or digit too. */
function Cell({ v, letters, strong, mark }: { v: boolean; letters: boolean; strong?: boolean; mark?: boolean }) {
  return <td className={cx('px-2.5 py-1 text-center font-mono text-[13px] tabular-nums', v ? 'bg-ok/12 text-ok' : 'text-fg-3', strong && 'font-bold', mark && 'bg-warn/15')}>{bit(v, letters)}</td>;
}

function Head1({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <th scope="col" className={cx('sticky top-0 z-[1] bg-bg-2 px-2.5 py-1.5 text-center font-mono text-[12.5px] font-semibold whitespace-nowrap', className)}>
      {children}
    </th>
  );
}

function Table({ a, parts, letters }: { a: Analysis; parts: boolean; letters: boolean }) {
  // The last column is the whole expression, which is the result: the parts are the ones before it.
  const partCols = a.columns.length > 1 && parts ? a.columns.slice(0, -1) : [];
  return (
    <div className={cx('overflow-auto rounded-lg border border-line', a.rows.length > 16 && 'max-h-[26rem]')}>
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr>
            {a.vars.map((v, i) => (
              <Head1 key={v} className={i === a.vars.length - 1 ? 'border-r border-line' : undefined}>
                {v}
              </Head1>
            ))}
            {partCols.map((c, i) => (
              <Head1 key={i} className="font-normal text-fg-2">
                {c}
              </Head1>
            ))}
            <Head1 className="border-l border-line text-accent">{a.columns[a.columns.length - 1]}</Head1>
          </tr>
        </thead>
        <tbody>
          {a.rows.map((r) => (
            <tr key={r.index} className="border-t border-line">
              {r.inputs.map((v, i) => (
                <td key={i} className={cx('px-2.5 py-1 text-center font-mono text-[13px] tabular-nums', i === r.inputs.length - 1 && 'border-r border-line')}>
                  {bit(v, letters)}
                </td>
              ))}
              {partCols.map((_, i) => (
                <Cell key={i} v={r.parts[i]} letters={letters} />
              ))}
              <Cell v={r.out} letters={letters} strong mark={false} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Compared({ c, a, b, letters }: { c: Comparison; a: string; b: string; letters: boolean }) {
  return (
    <div className={cx('overflow-auto rounded-lg border border-line', c.rows.length > 16 && 'max-h-[26rem]')}>
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr>
            {c.vars.map((v, i) => (
              <Head1 key={v} className={i === c.vars.length - 1 ? 'border-r border-line' : undefined}>
                {v}
              </Head1>
            ))}
            <Head1 className="text-accent">{a}</Head1>
            <Head1 className="text-accent">{b}</Head1>
            <Head1 className="border-l border-line">{tr('Same?')}</Head1>
          </tr>
        </thead>
        <tbody>
          {c.rows.map((r) => (
            <tr key={r.index} className={cx('border-t border-line', r.differs && 'bg-warn/10')}>
              {r.inputs.map((v, i) => (
                <td key={i} className={cx('px-2.5 py-1 text-center font-mono text-[13px] tabular-nums', i === r.inputs.length - 1 && 'border-r border-line')}>
                  {bit(v, letters)}
                </td>
              ))}
              <Cell v={r.a} letters={letters} strong />
              <Cell v={r.b} letters={letters} strong />
              <td className={cx('border-l border-line px-2.5 py-1 text-center', r.differs ? 'text-warn' : 'text-ok')}>
                {r.differs ? (
                  <span className="inline-flex items-center gap-1 text-[12.5px] font-semibold">
                    <X size={13} aria-hidden />
                    {tr('Differs')}
                  </span>
                ) : (
                  <Check size={14} className="inline" aria-label={tr('Same')} />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TruthTable({ data, done }: { data: Data; done: boolean }) {
  const given = str(data.expression ?? data.expr ?? data.formula);
  const givenB = str(data.compare ?? data.compare_with ?? data.other);
  const [edited, setEdited] = useKept<string | null>('expr', null);
  const [editedB, setEditedB] = useKept<string | null>('other', null);
  const [comparing, setComparing] = useKept<boolean | null>('comparing', null);
  const [parts, setParts] = useKept<boolean>('parts', true);
  const [letters, setLetters] = useKept<boolean>('letters', false);
  const input = useRef<HTMLInputElement>(null);
  const second = editedB ?? givenB;
  const on = comparing ?? !!givenB;
  const text = edited ?? given;
  const shown = useMemo(() => work(text, on ? second : null), [text, on, second]);
  const changed = edited !== null || editedB !== null || comparing !== null;
  const insert = (s: string) => {
    const el = input.current;
    const at = el ? [el.selectionStart ?? text.length, el.selectionEnd ?? text.length] : [text.length, text.length];
    const padded = /^[()]$/.test(s) ? s : ` ${s} `;
    const next = text.slice(0, at[0]) + padded + text.slice(at[1]);
    setEdited(next);
    const pos = at[0] + padded.length;
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(pos, pos);
    });
  };
  const a = shown && shown.ok ? shown.a : null;
  const c = shown && shown.ok ? shown.c : null;
  const kindChip = a ? (a.kind === 'tautology' ? <Chip tone="good">{tr('Tautology: always true')}</Chip> : a.kind === 'contradiction' ? <Chip tone="bad">{tr('Contradiction: never true')}</Chip> : <Chip tone="info">{tr('Satisfiable: true for some inputs')}</Chip>) : null;
  const mintermText = a ? (a.minterms.length ? `Σm(${a.minterms.join(', ')})` : '—') : '';
  return (
    <Card>
      <Head title={data.title} sub={data.subtitle ?? data.intro} />
      <div className={cx('grid gap-3', on && '@lg:grid-cols-2')}>
        <Input label={on ? tr('First expression') : tr('Expression')} value={text} onChange={setEdited} disabled={!done} inputRef={input} />
        {on && <Input label={tr('Second expression')} value={second} onChange={setEditedB} disabled={!done} />}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {SIGNS.map(([s, name]) => (
          <button key={s} type="button" disabled={!done} onClick={() => insert(s)} title={name || undefined} aria-label={name ? `${s} ${name}` : s} className="grid h-8 min-w-8 place-items-center rounded-md border border-line bg-panel px-1.5 font-mono text-[14px] hover:bg-bg-2 disabled:opacity-50">
            {s}
          </button>
        ))}
        <span className="mx-1 h-5 w-px bg-line" aria-hidden />
        {on ? (
          <Btn onClick={() => setComparing(false)} icon={<X size={13} />}>
            {tr('One expression')}
          </Btn>
        ) : (
          <Btn onClick={() => setComparing(true)} icon={<Plus size={13} />}>
            {tr('Compare with another')}
          </Btn>
        )}
        {changed && (
          <Btn
            onClick={() => {
              setEdited(null);
              setEditedB(null);
              setComparing(null);
            }}
            icon={<RotateCcw size={13} />}
          >
            {tr('Reset')}
          </Btn>
        )}
      </div>
      {shown && !shown.ok && done && (
        <div className="mt-3 flex items-start gap-2 rounded-lg bg-warn/12 px-3 py-2 text-[13px] text-warn" role="alert">
          <TriangleAlert size={15} className="mt-0.5 shrink-0" aria-hidden />
          <span className="min-w-0">
            {say(shown.message)}
            {shown.at > 0 && shown.at < text.length ? <span className="font-mono"> {fill(tr('(near “{0}”)'), text.slice(shown.at, shown.at + 6).trim())}</span> : null}
          </span>
        </div>
      )}
      {!text.trim() && done && <div className="mt-3 text-[13px] text-fg-3">{tr('Type an expression, like  P ∧ (Q ∨ ¬R)  or  A xor B.')}</div>}
      {a && (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {!c && kindChip}
            {!c && <span className="text-[12.5px] text-fg-3 tabular-nums">{fill(tr('{0} of {1} rows true'), String(a.minterms.length), String(a.rows.length))}</span>}
            <span className="ml-auto flex flex-wrap items-center gap-2">
              {a.columns.length > 1 && (
                <label className="inline-flex min-h-6 cursor-pointer items-center gap-1.5 text-[12.5px] text-fg-2">
                  <input type="checkbox" checked={parts} onChange={(e) => setParts(e.target.checked)} className="h-3.5 w-3.5 accent-[var(--accent)]" />
                  {tr('Show the parts')}
                </label>
              )}
              <Seg
                size="sm"
                value={letters ? 'tf' : 'bin'}
                onChange={(v) => setLetters(v === 'tf')}
                options={[
                  { value: 'bin', label: '1 / 0' },
                  { value: 'tf', label: 'T / F' },
                ]}
              />
            </span>
          </div>
          {c ? (
            <>
              <div className={cx('flex items-start gap-2 rounded-lg px-3 py-2 text-[13.5px]', c.equivalent ? 'bg-ok/12 text-ok' : 'bg-warn/12 text-warn')}>
                {c.equivalent ? <Check size={16} className="mt-0.5 shrink-0" aria-hidden /> : <GitCompareArrows size={16} className="mt-0.5 shrink-0" aria-hidden />}
                <span className="min-w-0 font-medium">
                  {c.equivalent ? tr('Equivalent: they give the same answer for every input.') : fill(tr('Not equivalent: they differ in {0} of {1} rows (marked).'), String(c.differing.length), String(c.rows.length))}
                </span>
              </div>
              <Compared c={c} a={a.text} b={second.trim() ? compareText(second) : ''} letters={letters} />
            </>
          ) : (
            <Table a={a} parts={parts} letters={letters} />
          )}
          {!c && (
            <dl className="m-0 grid gap-x-6 gap-y-2.5 text-[13px] @md:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-[11.5px] font-medium text-fg-3">{tr('Minterms (rows that are true)')}</dt>
                <dd className="m-0 font-mono">{mintermText}</dd>
              </div>
              <div className="min-w-0">
                <dt className="text-[11.5px] font-medium text-fg-3">{tr('Rows that are false')}</dt>
                <dd className="m-0 font-mono">{a.maxterms.length ? `ΠM(${a.maxterms.join(', ')})` : '—'}</dd>
              </div>
              <div className="min-w-0 @md:col-span-2">
                <dt className="flex items-center gap-1 text-[11.5px] font-medium text-fg-3">
                  {tr('Sum of products')}
                  <Copy text={a.sop} />
                </dt>
                <dd className="m-0 font-mono break-words">{a.sop}</dd>
              </div>
              {a.simplified !== a.sop && (
                <div className="min-w-0 @md:col-span-2">
                  <dt className="flex items-center gap-1 text-[11.5px] font-medium text-fg-3">
                    {tr('Simplified')}
                    <Copy text={a.simplified} />
                  </dt>
                  <dd className="m-0 font-mono break-words">{a.simplified}</dd>
                </div>
              )}
            </dl>
          )}
          <div className="text-[12px] text-fg-3">{fill(tr('Up to {0} variables. Words, symbols and code all work: and, ∧, &&; or, ∨, ||; not, ¬, !; xor, ⊕, ^; implies, →, ->; iff, ↔, <->.'), String(MAX_VARS))}</div>
        </div>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}

/** A second expression as written with the logic symbols, for the table's heading (what it says when it cannot be read). */
function compareText(src: string): string {
  try {
    return analyse(src).text;
  } catch {
    return src;
  }
}
