// The readability view: scores, counts and times for a text worked out in the browser, with long sentences, hard words and
// likely passive voice marked in it, a grade for each paragraph, and the text editable to see them change.
import { useDeferredValue, useMemo, useState } from 'react';
import { Pencil, Eye, RotateCcw } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { Btn, Card, Chip, fmtNum, Head, Md, Meter, num, str, TONE, useKept, type AnswerUiView, type Data, type Tone } from '../kit';
import { analyze, easeBand, LONG_SENTENCE, looksEnglish, type Analysis } from './readability-math';

const BAND: Record<string, () => string> = {
  'very-easy': () => tr('Very easy'),
  easy: () => tr('Easy'),
  'fairly-easy': () => tr('Fairly easy'),
  plain: () => tr('Plain English'),
  'fairly-difficult': () => tr('Fairly difficult'),
  difficult: () => tr('Difficult'),
  'very-difficult': () => tr('Very difficult'),
};

const gradeTone = (g: number | null): Tone => (g === null ? 'neutral' : g <= 8 ? 'good' : g <= 12 ? 'info' : g <= 16 ? 'warn' : 'bad');
const easeTone = (s: number | null): Tone => (s === null ? 'neutral' : s >= 70 ? 'good' : s >= 60 ? 'info' : s >= 40 ? 'warn' : 'bad');
const one = (n: number | null) => (n === null ? '—' : fmtNum(n, { maximumFractionDigits: 1, minimumFractionDigits: 1 }));

function duration(minutes: number): string {
  const s = Math.round(minutes * 60);
  if (s < 60) return tr('{0} s').replace('{0}', fmtNum(s));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return r ? tr('{0} min {1} s').replace('{0}', fmtNum(m)).replace('{1}', fmtNum(r)) : tr('{0} min').replace('{0}', fmtNum(m));
}

function Score({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone: Tone }) {
  return (
    <div className="min-w-0 rounded-xl bg-bg-1 px-3.5 py-3">
      <div className="text-[12.5px] text-fg-3">{label}</div>
      <div className="mt-0.5 flex items-center gap-2">
        <span className="text-[24px] leading-tight font-semibold tracking-tight tabular-nums">{value}</span>
        <span className={cx('h-2.5 w-2.5 shrink-0 rounded-full', tone === 'neutral' ? 'bg-fg-3' : tone === 'good' ? 'bg-ok' : tone === 'warn' ? 'bg-warn' : tone === 'bad' ? 'bg-err' : 'bg-info')} aria-hidden />
      </div>
      {sub && <div className="mt-0.5 text-[12px] leading-snug text-fg-3">{sub}</div>}
    </div>
  );
}

interface Marks {
  long: boolean;
  hard: boolean;
  passive: boolean;
}

const M_LONG = 'rounded-[3px] bg-warn/15 [box-decoration-break:clone]';
const M_HARD = 'font-semibold underline decoration-accent decoration-dotted decoration-2 underline-offset-[3px]';
const M_PASSIVE = 'border-b-2 border-dashed border-info bg-info/10';

/** The text as sentences with their marks: a long sentence as a whole, hard words and passive stretches inside it. */
function MarkedText({ text, a, marks }: { text: string; a: Analysis; marks: Marks }) {
  const out: React.ReactNode[] = [];
  let at = 0;
  a.sentences.forEach((s, i) => {
    if (s.start > at) out.push(text.slice(at, s.start));
    const long = marks.long && s.words.length > LONG_SENTENCE;
    // Cut points where a hard word or a passive stretch starts or ends.
    const cuts = new Set<number>([s.start, s.end]);
    if (marks.hard) for (const w of s.words) if (w.hard) (cuts.add(w.start), cuts.add(w.end));
    if (marks.passive) for (const [x, y] of s.passive) (cuts.add(x), cuts.add(y));
    const pts = [...cuts].sort((x, y) => x - y);
    const inner = pts.slice(0, -1).map((x, k) => {
      const y = pts[k + 1];
      const hard = marks.hard && s.words.some((w) => w.hard && w.start <= x && w.end >= y);
      const passive = marks.passive && s.passive.some(([p, q]) => p <= x && q >= y);
      const piece = text.slice(x, y);
      return hard || passive ? (
        <span key={k} className={cx(hard && M_HARD, passive && M_PASSIVE)}>
          {piece}
        </span>
      ) : (
        piece
      );
    });
    out.push(
      long ? (
        <span key={i} className={M_LONG} title={tr('{0} words').replace('{0}', String(s.words.length))}>
          {inner}
        </span>
      ) : (
        <span key={i}>{inner}</span>
      ),
    );
    at = s.end;
  });
  if (at < text.length) out.push(text.slice(at));
  return (
    <div className="text-[14px] leading-[1.75] break-words whitespace-pre-wrap" translate="no">
      {out}
    </div>
  );
}

export function Readability({ data, done }: { data: Data; done: boolean }) {
  const given = str(data.text ?? data.body ?? data.content);
  const [edited, setEdited] = useKept<string | null>('text', null);
  const [marks, setMarks] = useKept<Marks>('marks', { long: true, hard: true, passive: true });
  const [editing, setEditing] = useState(false);
  const text = edited ?? given;
  const deferred = useDeferredValue(text);
  const a = useMemo(() => analyze(deferred), [deferred]);
  const target = num(data.target_grade ?? data.target);
  const lang = str(data.language ?? data.lang).trim().toLowerCase();
  const english = lang ? /^en/.test(lang) || lang === 'english' : looksEnglish(deferred);
  if (!given.trim() && edited === null) return <Card>{str(data.title) ? <Head title={data.title} /> : null}</Card>;
  const band = easeBand(a.flesch);
  const toggle = (k: keyof Marks) => setMarks((m) => ({ ...m, [k]: !m[k] }));
  const avg = a.sentences.length ? a.words / a.sentences.length : 0;

  return (
    <Card>
      <Head title={data.title} sub={str(data.source)} />
      {!english && (
        <p className={cx('mb-3 rounded-lg px-3 py-2 text-[12.5px]', TONE.warn)}>
          <span className="text-fg-2">{tr('These formulas are made for English, and the syllables are counted by English rules: for other languages the scores are only rough.')}</span>
        </p>
      )}
      <div className="grid grid-cols-2 gap-2 @2xl:grid-cols-4">
        <Score label={tr('Reading ease')} value={a.flesch === null ? '—' : fmtNum(a.flesch, { maximumFractionDigits: 0 })} sub={band ? `${BAND[band]()} · ${tr('0 to 100, higher is easier')}` : undefined} tone={easeTone(a.flesch)} />
        <Score
          label={tr('Reading grade')}
          value={one(a.grade)}
          sub={target !== null && a.grade !== null ? (a.grade <= target + 0.05 ? tr('within your target of {0}').replace('{0}', fmtNum(target)) : tr('{0} above your target of {1}').replace('{0}', one(a.grade - target)).replace('{1}', fmtNum(target))) : tr('Flesch–Kincaid, US school grade')}
          tone={target !== null && a.grade !== null ? (a.grade <= target + 0.05 ? 'good' : a.grade <= target + 3 ? 'warn' : 'bad') : gradeTone(a.grade)}
        />
        <Score label={tr('Gunning fog')} value={one(a.fog)} sub={tr('years of schooling')} tone={gradeTone(a.fog)} />
        <Score label="SMOG" value={one(a.smog)} sub={a.sentences.length < 30 ? tr('rough: made for 30 sentences') : tr('years of schooling')} tone={gradeTone(a.smog)} />
      </div>

      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-fg-2">
        <span>
          <span className="font-semibold tabular-nums">{fmtNum(a.words)}</span> {tr('words')}
        </span>
        <span>
          <span className="font-semibold tabular-nums">{fmtNum(a.sentences.length)}</span> {tr('sentences')}
        </span>
        <span>
          <span className="font-semibold tabular-nums">{fmtNum(avg, { maximumFractionDigits: 1 })}</span> {tr('words a sentence')}
        </span>
        <span>
          <span className="font-semibold tabular-nums">{duration(a.readMinutes)}</span> {tr('to read')}
        </span>
        <span>
          <span className="font-semibold tabular-nums">{duration(a.speakMinutes)}</span> {tr('to say aloud')}
        </span>
      </div>

      <div className="mt-4 mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={tr('What to mark in the text')}>
          {([
            ['long', tr('Long sentences'), a.long.length, M_LONG],
            ['hard', tr('Hard words'), a.hard, M_HARD],
            ['passive', tr('Passive voice'), a.passive, M_PASSIVE],
          ] as const).map(([k, label, n, style]) => (
            <button
              key={k}
              type="button"
              aria-pressed={marks[k]}
              onClick={() => toggle(k)}
              className={cx('inline-flex min-h-7 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[12.5px] transition-colors', marks[k] ? 'border-accent bg-accent-soft font-medium text-fg' : 'border-line bg-panel text-fg-3 hover:bg-bg-2')}
            >
              <span className={cx('px-1', style)}>{k === 'long' ? 'Aa' : k === 'hard' ? 'Abc' : 'is done'}</span>
              {label}
              <span className="font-semibold tabular-nums">{fmtNum(n)}</span>
            </button>
          ))}
        </div>
        {done && (
          <div className="flex items-center gap-2">
            {edited !== null && (
              <Btn
                icon={<RotateCcw size={14} />}
                onClick={() => {
                  setEdited(null);
                  setEditing(false);
                }}
              >
                {tr('Back to the original')}
              </Btn>
            )}
            <Btn icon={editing ? <Eye size={14} /> : <Pencil size={14} />} onClick={() => setEditing((e) => !e)}>
              {editing ? tr('Show the marks') : tr('Edit the text')}
            </Btn>
          </div>
        )}
      </div>
      <div className="rounded-xl border border-line bg-bg-1 px-3.5 py-3">
        {editing ? (
          <textarea
            translate="no"
            value={text}
            onChange={(e) => setEdited(e.target.value)}
            rows={Math.min(18, Math.max(6, text.split('\n').length + 2))}
            aria-label={tr('The text')}
            className="block w-full resize-y rounded-lg bg-transparent text-[14px] leading-[1.75] text-fg outline-none"
          />
        ) : (
          <MarkedText text={deferred} a={a} marks={marks} />
        )}
      </div>
      <p className="mt-1.5 text-[12px] text-fg-3">
        {tr('A sentence over {0} words is long. A hard word has three syllables or more, and is not a name or a compound. Passive voice is guessed from a form of “to be” and a past participle, so check it.').replace('{0}', String(LONG_SENTENCE))}
      </p>

      {a.paragraphs.length > 1 && (
        <div className="mt-4">
          <div className="mb-1.5 aui-h4">{tr('Each paragraph')}</div>
          <ul className="m-0 list-none divide-y divide-line/70 rounded-xl border border-line p-0">
            {a.paragraphs.map((p, i) => (
              <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-[13px]">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-bg-2 text-[12px] font-semibold text-fg-3">{i + 1}</span>
                <span className="min-w-0 grow basis-40 break-words text-fg-2" translate="no">
                  {excerpt(deferred.slice(p.start, p.end))}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <Meter value={p.grade === null ? 0 : Math.max(0, p.grade)} max={20} tone={gradeTone(p.grade)} className="w-20" thin />
                  <span className="w-20 text-right tabular-nums">
                    <span className="font-semibold">{one(p.grade)}</span>
                    <span className="ml-1 text-[12px] text-fg-3">{tr('grade')}</span>
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-1.5">
        {a.words > 0 && a.polysyllables > 0 && <Chip>{tr('{0} words of three syllables or more').replace('{0}', fmtNum(a.polysyllables))}</Chip>}
      </div>
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}

const excerpt = (s: string) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > 70 ? `${t.slice(0, 69)}…` : t;
};

export const READABILITY_UIS: Record<string, AnswerUiView> = {
  readability: Readability,
};
