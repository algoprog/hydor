// The form card (compare.tsx's `form`): several questions answered in place before the agent helps, each by the control
// its kind takes, the answers kept on this device and sent as one message, a line per question.
import { useId, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Check, RotateCcw, Send } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, fmtDate, fmtNum, Head, isObj, Md, num, SentNote, str, textOf, useAsk, useKept, words, yes, type Composed, type Data } from '../kit';

type Kind = 'text' | 'long' | 'number' | 'choice' | 'multi' | 'yesno' | 'scale' | 'date' | 'rank';
interface Option {
  label: string;
  note: string;
}
interface Question {
  q: string;
  kind: Kind;
  required: boolean;
  hint: string;
  options: Option[];
  other: boolean;
  unit: string;
  min: number | null;
  max: number | null;
  ends: string[];
  placeholder: string;
  value: unknown;
}
/** An answer as it is kept: words (text, number, date, one choice, yes or no, a scale's number), or a list (several choices, a ranking). */
type Value = string | string[];
/** What was typed in a question's "other" box, and whether it is picked. */
interface Other {
  on: boolean;
  text: string;
}

const fill = (s: string, ...v: (string | number)[]) => v.reduce<string>((t, x, i) => t.replace(`{${i}}`, String(x)), s);

function kindOf(v: unknown, options: number): Kind {
  const t = str(v).toLowerCase().replace(/[^a-z]/g, '');
  if (/^(long|longtext|textarea|paragraph)/.test(t)) return 'long';
  if (/^(number|numeric|integer|amount)/.test(t)) return 'number';
  if (/^(multi|multiple|checkbox|several|many)/.test(t)) return options ? 'multi' : 'text';
  if (/^(choice|single|radio|select|one)/.test(t)) return options ? 'choice' : 'text';
  if (/^(yesno|boolean|bool|yn)/.test(t)) return 'yesno';
  if (/^(scale|rating|likert|slider)/.test(t)) return 'scale';
  if (/^date/.test(t)) return 'date';
  if (/^(rank|ranking|order|sort)/.test(t)) return options > 1 ? 'rank' : 'text';
  return options && t !== 'text' ? 'choice' : 'text';
}

function questionsOf(data: Data): Question[] {
  return arr(data.questions ?? data.fields ?? data.items)
    .map((x) => (isObj(x) ? x : { question: x }))
    .map((x) => {
      const options = arr(x.options ?? x.choices)
        .map((o) => ({ label: textOf(o, 'label', 'title', 'name', 'text', 'value'), note: isObj(o) ? str(o.note ?? o.description) : '' }))
        .filter((o) => o.label);
      const kind = kindOf(x.type ?? x.kind, options.length);
      return {
        q: str(x.question ?? x.label ?? x.q ?? x.title ?? x.text),
        kind,
        required: yes(x.required),
        hint: str(x.hint ?? x.help ?? x.note),
        options,
        other: yes(x.other ?? x.allowOther),
        unit: str(x.unit),
        min: num(x.min),
        max: num(x.max),
        ends: words(x.ends ?? x.labels),
        placeholder: str(x.placeholder),
        value: x.value ?? x.default,
      };
    })
    .filter((x) => x.q);
}

/** The numbers of a scale: 1 to 5 unless told, never more than eleven. */
function scaleOf(q: Question): number[] {
  const lo = Math.round(q.min ?? ((q.max ?? 5) === 10 ? 0 : 1));
  const hi = Math.min(lo + 10, Math.max(lo + 1, Math.round(q.max ?? 5)));
  return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
}

/** What the question starts with: the suggested answer, in the form its kind keeps. */
function suggested(q: Question): Value {
  const v = q.value;
  const known = (s: string) => q.options.find((o) => o.label.toLowerCase() === s.toLowerCase())?.label;
  if (q.kind === 'multi') return words(v).map((s) => known(s) ?? '').filter(Boolean);
  if (q.kind === 'rank') {
    const first = words(v).map((s) => known(s) ?? '').filter(Boolean);
    return [...new Set([...first, ...q.options.map((o) => o.label)])];
  }
  if (v === undefined || v === null) return '';
  if (q.kind === 'yesno') return typeof v === 'boolean' || str(v) ? (yes(v) ? 'yes' : 'no') : '';
  if (q.kind === 'choice') return known(str(v)) ?? '';
  return str(v);
}

/** A ranking as kept, brought up to the options there are now. */
const rankOf = (q: Question, v: Value | undefined): string[] => {
  const all = q.options.map((o) => o.label);
  const have = Array.isArray(v) ? v.filter((x) => all.includes(x)) : (suggested(q) as string[]);
  return [...new Set([...have, ...all])];
};

const numberOk = (q: Question, s: string) => {
  const n = num(s.replace(',', '.')) ?? num(s);
  return n !== null && (q.min === null || n >= q.min) && (q.max === null || n <= q.max);
};

/** The answer as a line of the message says it; '' when there is none. */
function said(q: Question, v: Value | undefined, other: Other | undefined, ordered: boolean): string {
  const extra = q.other && other?.on ? other.text.trim() : '';
  if (q.kind === 'rank') return ordered ? rankOf(q, v).map((x, i) => `${i + 1}. ${x}`).join(', ') : '';
  const value = v ?? suggested(q);
  if (q.kind === 'multi') return [...(Array.isArray(value) ? value : []), ...(extra ? [extra] : [])].join(', ');
  if (extra) return extra;
  const s = typeof value === 'string' ? value.trim() : '';
  if (!s) return '';
  if (q.kind === 'yesno') return s === 'yes' ? tr('Yes') : tr('No');
  if (q.kind === 'scale') return fill(tr('{0} out of {1}'), s, scaleOf(q).at(-1)!);
  if (q.kind === 'number') return numberOk(q, s) ? `${s}${q.unit ? ` ${q.unit}` : ''}` : '';
  if (q.kind === 'date') return `${fmtDate(s)} (${s})`;
  return s;
}

const BOX = 'w-full min-w-0 rounded-lg border border-line-2 bg-bg-1 px-3 text-[14px] text-fg outline-none transition-colors placeholder:text-fg-3 focus:border-accent focus:bg-panel disabled:opacity-70';

function Pill({ on, onClick, disabled, children, multiple, title }: { on: boolean; onClick: () => void; disabled?: boolean; children: ReactNode; multiple?: boolean; title?: string }) {
  return (
    <button
      type="button"
      role={multiple ? 'checkbox' : 'radio'}
      aria-checked={on}
      disabled={disabled}
      onClick={onClick}
      title={title}
      className={cx(
        'inline-flex max-w-full items-center gap-2 rounded-xl border px-3 py-1.5 text-left text-[13.5px] leading-snug transition-colors disabled:cursor-default',
        on ? 'border-accent bg-accent-soft text-fg ring-1 ring-accent' : 'border-line bg-panel text-fg hover:border-line-2 hover:bg-bg-1',
      )}
    >
      <span aria-hidden className={cx('grid h-4 w-4 shrink-0 place-items-center border-2', multiple ? 'rounded-[4px]' : 'rounded-full', on ? 'border-accent bg-accent text-accent-fg' : 'border-line-2')}>
        {on && <Check size={10} strokeWidth={4} />}
      </span>
      <span className="min-w-0">{children}</span>
    </button>
  );
}

export function FormUi({ data, done }: { data: Data; done: boolean }) {
  const qs = questionsOf(data);
  const [valuesRaw, setValues] = useKept<Record<number, Value>>('values', {});
  const [othersRaw, setOthers] = useKept<Record<number, Other>>('others', {});
  const [orderedRaw, setOrdered] = useKept<Record<number, boolean>>('ordered', {});
  const [sent, setSent] = useKept<Composed | boolean>('sent', false);
  const [tried, setTried] = useState(false);
  const ask = useAsk();
  const id = useId();
  const values: Record<number, Value> = isObj(valuesRaw) ? valuesRaw : {};
  const others: Record<number, Other> = isObj(othersRaw) ? othersRaw : {};
  const ordered: Record<number, boolean> = isObj(orderedRaw) ? orderedRaw : {};
  const valueOf = (i: number) => values[i] ?? suggested(qs[i]);
  const put = (i: number, v: Value) => {
    setSent(false);
    setValues((p) => ({ ...(isObj(p) ? p : {}), [i]: v }));
  };
  const putOther = (i: number, o: Other) => {
    setSent(false);
    setOthers((p) => ({ ...(isObj(p) ? p : {}), [i]: o }));
  };
  // A ranking counts once it was touched, or the order was said to be right (a value suggested counts as it is).
  const isOrdered = (i: number) => !!ordered[i] || words(qs[i].value).length > 0;
  const keepOrder = (i: number, list: string[]) => {
    put(i, list);
    setOrdered((p) => ({ ...(isObj(p) ? p : {}), [i]: true }));
  };
  const lines = qs.map((q, i) => said(q, values[i], others[i], isOrdered(i)));
  const badNumber = (i: number) => qs[i].kind === 'number' && !!str(valueOf(i)).trim() && !numberOk(qs[i], str(valueOf(i)));
  const missing = qs.map((q, i) => (q.required && !lines[i] ? i : -1)).filter((i) => i >= 0);
  const wrong = qs.map((_, i) => (badNumber(i) ? i : -1)).filter((i) => i >= 0);
  const answered = lines.filter(Boolean).length;
  const send = () => {
    if (!done) return;
    if (missing.length || wrong.length || !answered) {
      setTried(true);
      return;
    }
    const text = [
      str(data.title) ? fill(tr('My answers to “{0}”:'), str(data.title)) : tr('My answers:'),
      ...qs.map((q, i) => `- ${q.q.replace(/\s+/g, ' ')}${/[?:.!;]$/.test(q.q.trim()) ? '' : ':'} ${lines[i] ? lines[i].replace(/\s*\n+\s*/g, ' / ') : tr('(no answer)')}`),
    ].join('\n');
    const how = ask(text, { send: true });
    if (how) setSent(how);
  };
  const reset = () => {
    setValues({});
    setOthers({});
    setOrdered({});
    setSent(false);
    setTried(false);
  };
  const touched = Object.keys(values).length + Object.keys(others).length > 0;
  const anyRequired = qs.some((q) => q.required);

  const control = (q: Question, i: number) => {
    const v = valueOf(i);
    const s = typeof v === 'string' ? v : '';
    const labelled = { 'aria-labelledby': `${id}q${i}` };
    const other = others[i] ?? { on: false, text: '' };
    if (q.kind === 'long') return <textarea {...labelled} value={s} disabled={!done} rows={3} placeholder={q.placeholder || undefined} onChange={(e) => put(i, e.target.value)} className={cx(BOX, 'resize-y py-2 leading-snug')} />;
    if (q.kind === 'text') return <input {...labelled} value={s} disabled={!done} placeholder={q.placeholder || undefined} onChange={(e) => put(i, e.target.value)} className={cx(BOX, 'h-9')} />;
    if (q.kind === 'date') return <input {...labelled} type="date" value={s} disabled={!done} onChange={(e) => put(i, e.target.value)} className={cx(BOX, 'h-9 max-w-52')} />;
    if (q.kind === 'number')
      return (
        <div>
          <div className="flex max-w-64 items-center gap-2">
            <input {...labelled} inputMode="decimal" value={s} disabled={!done} placeholder={q.placeholder || undefined} onChange={(e) => put(i, e.target.value)} aria-invalid={badNumber(i)} className={cx(BOX, 'h-9 tabular-nums', badNumber(i) && 'border-err/60')} />
            {q.unit && <span className="shrink-0 text-[13.5px] text-fg-3">{q.unit}</span>}
          </div>
          {badNumber(i) && (
            <div className="mt-1 text-[12px] text-err">
              {q.min !== null && q.max !== null
                ? fill(tr('A number from {0} to {1}'), fmtNum(q.min), fmtNum(q.max))
                : q.min !== null
                  ? fill(tr('A number, at least {0}'), fmtNum(q.min))
                  : q.max !== null
                    ? fill(tr('A number, at most {0}'), fmtNum(q.max))
                    : tr('A number')}
            </div>
          )}
        </div>
      );
    if (q.kind === 'yesno')
      return (
        <div role="radiogroup" {...labelled} className="flex flex-wrap gap-2">
          {(['yes', 'no'] as const).map((x) => (
            <Pill key={x} on={s === x} disabled={!done} onClick={() => put(i, s === x ? '' : x)}>
              {x === 'yes' ? tr('Yes') : tr('No')}
            </Pill>
          ))}
        </div>
      );
    if (q.kind === 'scale') {
      const steps = scaleOf(q);
      return (
        <div className="max-w-md">
          {/* A long scale closes up on a phone, so each step stays wide enough to tap. */}
          <div role="radiogroup" {...labelled} className={cx('grid gap-1', steps.length > 8 && '@max-sm:gap-0.5')} style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
            {steps.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={s === String(n)}
                disabled={!done}
                onClick={() => put(i, s === String(n) ? '' : String(n))}
                className={cx('h-9 min-w-0 rounded-lg border text-[13px] font-medium tabular-nums transition-colors disabled:cursor-default', s === String(n) ? 'border-accent bg-accent text-accent-fg' : 'border-line bg-panel text-fg hover:border-line-2 hover:bg-bg-1')}
              >
                {n}
              </button>
            ))}
          </div>
          {q.ends.length > 0 && (
            <div className="mt-1 flex justify-between gap-3 text-[12px] text-fg-3">
              <span className="min-w-0">{q.ends[0]}</span>
              <span className="min-w-0 text-right">{q.ends.length > 1 ? q.ends[q.ends.length - 1] : ''}</span>
            </div>
          )}
        </div>
      );
    }
    if (q.kind === 'rank') {
      const list = rankOf(q, values[i]);
      const move = (at: number, by: number) => {
        const next = [...list];
        const [x] = next.splice(at, 1);
        next.splice(at + by, 0, x);
        keepOrder(i, next);
      };
      return (
        <div className="max-w-lg">
          <ol {...labelled} className="m-0 list-none space-y-1.5 p-0">
            {list.map((x, at) => {
              const note = q.options.find((o) => o.label === x)?.note;
              return (
                <li key={x} className="flex min-w-0 items-center gap-2.5 rounded-xl border border-line bg-panel py-1 pr-1 pl-2.5">
                  <span className={cx('grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-semibold tabular-nums', isOrdered(i) ? 'bg-accent-soft text-accent' : 'bg-bg-2 text-fg-3')}>{at + 1}</span>
                  <span className="min-w-0 flex-1 py-1 text-[13.5px] leading-snug">
                    {x}
                    {note && <span className="block text-[12px] text-fg-3">{note}</span>}
                  </span>
                  <Btn icon={<ArrowUp size={14} />} title={fill(tr('Move {0} up'), x)} disabled={!done || at === 0} onClick={() => move(at, -1)} />
                  <Btn icon={<ArrowDown size={14} />} title={fill(tr('Move {0} down'), x)} disabled={!done || at === list.length - 1} onClick={() => move(at, 1)} />
                </li>
              );
            })}
          </ol>
          {done && !isOrdered(i) && (
            <button type="button" onClick={() => keepOrder(i, list)} className="mt-1 inline-flex min-h-6 items-center gap-1 text-[12.5px] font-medium text-accent hover:underline">
              <Check size={13} />
              {tr('This order is right')}
            </button>
          )}
        </div>
      );
    }
    const multiple = q.kind === 'multi';
    const picked = multiple ? (Array.isArray(v) ? v : []) : s ? [s] : [];
    return (
      <div>
        <div role={multiple ? 'group' : 'radiogroup'} {...labelled} className="flex flex-wrap gap-2">
          {q.options.map((o) => {
            const on = picked.includes(o.label) && !(!multiple && other.on);
            return (
              <Pill
                key={o.label}
                multiple={multiple}
                on={on}
                disabled={!done}
                title={o.note || undefined}
                onClick={() => {
                  if (multiple) put(i, on ? picked.filter((x) => x !== o.label) : q.options.map((x) => x.label).filter((x) => x === o.label || picked.includes(x)));
                  else {
                    put(i, on ? '' : o.label);
                    if (other.on) putOther(i, { ...other, on: false });
                  }
                }}
              >
                {o.label}
                {o.note && <span className="block text-[12px] text-fg-3">{o.note}</span>}
              </Pill>
            );
          })}
          {q.other && (
            <Pill
              multiple={multiple}
              on={other.on}
              disabled={!done}
              onClick={() => {
                putOther(i, { ...other, on: !other.on });
                if (!multiple) put(i, '');
              }}
            >
              {tr('Other')}
            </Pill>
          )}
        </div>
        {q.other && other.on && <input autoFocus value={other.text} disabled={!done} aria-label={tr('Your own answer')} placeholder={tr('Your own answer')} onChange={(e) => putOther(i, { on: true, text: e.target.value })} className={cx(BOX, 'mt-2 h-9 max-w-md')} />}
      </div>
    );
  };

  return (
    <Card>
      <Head title={data.title} sub={data.intro ?? data.description} aside={done && qs.length > 1 ? <span className="text-[12px] whitespace-nowrap text-fg-3 tabular-nums">{fill(tr('{0} of {1} answered'), answered, qs.length)}</span> : undefined} />
      <div className="divide-y divide-line">
        {qs.map((q, i) => {
          const flag = tried && (missing.includes(i) || wrong.includes(i));
          return (
            <div key={i} className="min-w-0 py-3.5 first:pt-0 last:pb-0">
              <div id={`${id}q${i}`} className="mb-2 flex min-w-0 items-baseline gap-2">
                <span className={cx('shrink-0 text-[12px] font-semibold tabular-nums', flag ? 'text-err' : 'text-fg-3')}>{i + 1}</span>
                <div className="min-w-0">
                  <span className="text-[14px] font-semibold">
                    <Md text={q.q} inline />
                  </span>
                  {q.required && (
                    <span className="text-err" title={tr('Required')} aria-label={tr('Required')}>
                      {'\u00a0*'}
                    </span>
                  )}
                  {q.hint && <Md text={q.hint} className="text-[12.5px] text-fg-3" />}
                </div>
              </div>
              <div className="pl-0 @md:pl-4">{control(q, i)}</div>
              {flag && missing.includes(i) && <div className="mt-1.5 text-[12px] text-err @md:pl-4">{q.kind === 'rank' ? tr('Move one, or confirm the order') : tr('This one is needed')}</div>}
            </div>
          );
        })}
      </div>
      {done && qs.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-end gap-3 border-t border-line pt-3.5">
          <span className={cx('mr-auto text-[12.5px]', tried && (missing.length || wrong.length || !answered) ? 'text-err' : 'text-fg-3')}>
            {missing.length === 1 ? tr('1 required question left') : missing.length ? fill(tr('{0} required questions left'), missing.length) : wrong.length ? tr('Check the marked answers') : !answered ? tr('Answer at least one question') : anyRequired ? tr('All required questions answered') : ''}
          </span>
          <SentNote how={sent} />
          {touched && <Btn icon={<RotateCcw size={13} />} title={tr('Clear my answers')} onClick={reset} />}
          <Btn primary icon={<Send size={14} />} onClick={send}>
            {tr('Send my answers')}
          </Btn>
        </div>
      )}
    </Card>
  );
}

