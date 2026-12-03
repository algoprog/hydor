// The fill-in template view: a text with {placeholders}, fields to fill above it, a live preview, copy and send.
import { useId, useMemo, useState } from 'react';
import { Check, Mail, Send, TriangleAlert } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Chip, fmtDate, fmtNum, Head, isObj, SentNote, str, TONE, textOf, useAsk, useKept, words, yes, type AnswerUiView, type Composed, type Data } from '../kit';
import { CopyWords } from './writing-copy';
import { fill, keyOf, parse, placeholders } from './template-math';

type Kind = 'text' | 'long' | 'number' | 'date' | 'choice';

interface Field {
  key: string;
  label: string;
  kind: Kind;
  options: string[];
  initial: string;
  hint: string;
  optional: boolean;
}

const BOX = 'w-full min-w-0 rounded-lg border border-line-2 bg-bg-1 px-3 text-[14px] text-fg outline-none transition-colors placeholder:text-fg-3 focus:border-accent focus:bg-panel disabled:opacity-70';

function kindOf(v: unknown, options: string[]): Kind {
  const t = str(v).toLowerCase();
  if (/long|multi|paragraph|textarea|area/.test(t)) return 'long';
  if (/num|amount|integer|count|price/.test(t)) return 'number';
  if (/date|day/.test(t)) return 'date';
  if (/choice|select|option|enum|pick|radio/.test(t) || options.length) return 'choice';
  return 'text';
}

const capital = (s: string) => (s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s);

/** The fields of the template: each placeholder in order, with what the agent said of it (matched by key or label). */
function fieldsOf(data: Data, names: { key: string; name: string }[]): Field[] {
  const declared = arr(data.fields).filter(isObj);
  const find = (key: string) => declared.find((f) => [f.key, f.name, f.label, f.id].some((k) => keyOf(str(k)) === key && str(k)));
  const rank = (key: string) => {
    const i = declared.findIndex((f) => [f.key, f.name, f.label, f.id].some((k) => str(k) && keyOf(str(k)) === key));
    return i < 0 ? 1e6 : i;
  };
  return [...names].sort((a, b) => rank(a.key) - rank(b.key)).map(({ key, name }) => {
    const f = find(key);
    const options = f ? words(f.options ?? f.choices ?? f.values) : [];
    return {
      key,
      label: capital((f && textOf(f, 'label', 'name', 'key')) || name.replace(/[_-]+/g, ' ')),
      kind: f ? kindOf(f.type ?? f.kind, options) : 'text',
      options,
      initial: f ? str(f.value ?? f.default ?? f.initial) : '',
      hint: f ? str(f.hint ?? f.placeholder ?? f.example) : '',
      optional: f ? yes(f.optional) : false,
    };
  });
}

const mailto = (to: string, subject: string, body: string) => `mailto:${encodeURIComponent(to).replace(/%2C/g, ',').replace(/%40/g, '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

export function Template({ data, done }: { data: Data; done: boolean }) {
  const id = useId();
  const template = str(data.template ?? data.text ?? data.body);
  const to = str(data.to);
  const subjectT = str(data.subject);
  const subjectSegs = useMemo(() => parse(subjectT), [subjectT]);
  const bodySegs = useMemo(() => parse(template), [template]);
  const [mine, setMine] = useKept<Record<string, string>>('values', {});
  const [sent, setSent] = useState<Composed | boolean | null>(null);
  const ask = useAsk();
  const names = useMemo(() => placeholders([...subjectSegs, ...bodySegs]), [subjectSegs, bodySegs]);
  const fields = useMemo(() => fieldsOf(data, names), [data.fields, names]);
  const values = useMemo(() => {
    const v: Record<string, string> = {};
    for (const f of fields) v[f.key] = mine[f.key] ?? f.initial;
    return v;
  }, [fields, mine]);
  const shown = useMemo(() => {
    const v: Record<string, string> = {};
    for (const f of fields) v[f.key] = f.kind === 'date' && values[f.key] ? fmtDate(values[f.key], 'medium') : values[f.key];
    return v;
  }, [fields, values]);
  const optional = useMemo(() => new Set(fields.filter((f) => f.optional).map((f) => f.key)), [fields]);
  const body = useMemo(() => fill(bodySegs, shown, optional), [bodySegs, shown, optional]);
  const subject = useMemo(() => fill(subjectSegs, shown, optional), [subjectSegs, shown, optional]);
  const bodyPieces = body.pieces;
  const bodyText = body.text;
  const subjectText = subject.text;
  const missing = [...new Set([...subject.missing, ...body.missing])];
  if (!template.trim()) return <Card>{str(data.title) ? <Head title={data.title} /> : null}</Card>;
  const set = (key: string, v: string) => done && setMine((m) => ({ ...m, [key]: v }));
  const focus = (key: string) => document.getElementById(`${id}-${key}`)?.focus();

  return (
    <Card>
      <Head kicker={data.kind} title={data.title} />
      {fields.length > 0 && (
        <div className="grid gap-x-4 gap-y-3 @md:grid-cols-2">
          {fields.map((f) => (
            <div key={f.key} className={cx('min-w-0', f.kind === 'long' && '@md:col-span-2')}>
              <label htmlFor={`${id}-${f.key}`} className="mb-1 flex items-baseline justify-between gap-2 text-[12.5px] font-medium text-fg-2">
                <span className="min-w-0 break-words" translate="no">
                  {f.label}
                </span>
                {f.optional && <span className="shrink-0 font-normal text-fg-3">{tr('optional')}</span>}
              </label>
              {f.kind === 'long' ? (
                <textarea id={`${id}-${f.key}`} rows={3} value={values[f.key]} disabled={!done} placeholder={f.hint || undefined} onChange={(e) => set(f.key, e.target.value)} className={cx(BOX, 'resize-y py-2 leading-snug')} />
              ) : f.kind === 'choice' ? (
                <div id={`${id}-${f.key}`} role="radiogroup" aria-label={f.label} className="flex flex-wrap gap-1.5">
                  {f.options.map((o) => (
                    <button
                      key={o}
                      type="button"
                      role="radio"
                      aria-checked={values[f.key] === o}
                      disabled={!done}
                      onClick={() => set(f.key, values[f.key] === o ? '' : o)}
                      className={cx('min-h-7 rounded-lg border px-2.5 py-1 text-[13px] transition-colors', values[f.key] === o ? 'border-accent bg-accent-soft font-medium text-fg' : 'border-line bg-panel text-fg-2 hover:bg-bg-2')}
                    >
                      <span translate="no">{o}</span>
                    </button>
                  ))}
                </div>
              ) : f.kind === 'date' ? (
                <input id={`${id}-${f.key}`} type="date" value={values[f.key]} disabled={!done} onChange={(e) => set(f.key, e.target.value)} className={cx(BOX, 'h-9 max-w-52')} />
              ) : f.kind === 'number' ? (
                <input id={`${id}-${f.key}`} type="text" inputMode="decimal" value={values[f.key]} disabled={!done} placeholder={f.hint || undefined} onChange={(e) => set(f.key, e.target.value)} className={cx(BOX, 'h-9 max-w-52 tabular-nums')} />
              ) : (
                <input id={`${id}-${f.key}`} type="text" value={values[f.key]} disabled={!done} placeholder={f.hint || undefined} onChange={(e) => set(f.key, e.target.value)} className={cx(BOX, 'h-9')} />
              )}
            </div>
          ))}
        </div>
      )}

      <div className="mt-4 mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="aui-h4">{tr('Preview')}</div>
        {missing.length > 0 ? (
          <Chip tone="warn">
            <TriangleAlert size={12} />
            {missing.length === 1 ? tr('1 field still empty') : tr('{0} fields still empty').replace('{0}', fmtNum(missing.length))}
          </Chip>
        ) : (
          <Chip tone="good">
            <Check size={12} strokeWidth={3} />
            {tr('All filled in')}
          </Chip>
        )}
      </div>
      <div className="rounded-xl border border-line bg-bg-1 px-3.5 py-3 text-[14px] leading-relaxed break-words whitespace-pre-wrap" translate="no">
        {(to || subjectT) && (
          <div className="mb-2 border-b border-line pb-2 text-[13px] whitespace-normal text-fg-2">
            {to && (
              <div>
                <span className="text-fg-3">{tr('To')}: </span>
                {to}
              </div>
            )}
            {subjectT && (
              <div>
                <span className="text-fg-3">{tr('Subject')}: </span>
                {subjectText}
              </div>
            )}
          </div>
        )}
        {bodyPieces.map((p, k) =>
          p.state === 'filled' ? (
            <mark key={k} className="rounded-[4px] bg-accent-soft px-0.5 text-fg [box-decoration-break:clone]">
              {p.text}
            </mark>
          ) : p.state === 'missing' ? (
            <button key={k} type="button" onClick={() => focus(p.key!)} title={tr('Fill this in')} className={cx('rounded-[4px] px-0.5 align-baseline font-medium underline decoration-dashed underline-offset-2 [box-decoration-break:clone]', TONE.warn)}>
              {p.text}
            </button>
          ) : (
            <span key={k}>{p.text}</span>
          ),
        )}
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <CopyWords text={() => bodyText} label={tr('Copy the text')} primary />
        {(to || subjectT) && (
          <a href={mailto(to, subjectText, bodyText)} className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-panel px-3 text-[12.5px] font-medium text-fg transition-colors hover:bg-bg-2">
            <Mail size={14} />
            {tr('Open in mail')}
          </a>
        )}
        {done && (
          <Btn icon={<Send size={14} />} onClick={() => setSent(ask(`${tr('Here is the finished text. Use it as it is, or improve it:')}\n\n${bodyText}`, { send: false }) ?? false)}>
            {tr('Send to the agent')}
          </Btn>
        )}
        {sent ? <SentNote how={sent} /> : null}
        {Object.keys(mine).length > 0 && done && (
          <Btn className="ml-auto" onClick={() => (setMine({}), setSent(null))}>
            {tr('Clear the fields')}
          </Btn>
        )}
      </div>
    </Card>
  );
}

export const TEMPLATE_UIS: Record<string, AnswerUiView> = {
  template: Template,
};
