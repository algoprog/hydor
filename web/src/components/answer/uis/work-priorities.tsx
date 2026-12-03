// The answer UI "priorities": ideas, features or fixes scored by impact and effort (or ICE, or RICE), sorted by the score
// worked out from the numbers, with a verdict, a reason and evidence for each, a 2×2 view and steppers that change the numbers
// with the order following (shared/answer-ui/work.ts has what it takes).
import { useMemo } from 'react';
import { Minus, Plus, RotateCcw, Send } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Chip, fmtNum, Head, isObj, Md, NameLink, num, Seg, SentNote, str, textOf, useAsk, useKept, type AnswerUiView, type Composed, type Data, type Tone } from '../kit';
import { byScore, FIELDS, fraction, methodOf, parseVerdict, quadOf, scaleOf, scoreOf, stepped, verdictOfQuad, type Field, type Inputs, type Method, type Quad, type Verdict } from './priorities-math';
import { plainLine } from './work-bits';

interface Item {
  name: string;
  given: Inputs;
  verdict: Verdict | null;
  reason: string;
  evidence: string;
  url: unknown;
}

const NONE: Inputs = { impact: null, effort: null, reach: null, confidence: null, ease: null };
const VERDICT_TONE: Record<Verdict, Tone> = { now: 'good', next: 'info', later: 'neutral', drop: 'bad' };
const VERDICT_LABEL: Record<Verdict, () => string> = { now: () => tr('Do now'), next: () => tr('Next'), later: () => tr('Later'), drop: () => tr('Drop') };
const QUAD_LABEL: Record<Quad, () => string> = { 'quick-win': () => tr('Quick wins'), 'big-bet': () => tr('Big bets'), 'fill-in': () => tr('Fill-ins'), 'time-sink': () => tr('Time sinks') };
const FIELD_LABEL: Record<Field, () => string> = { impact: () => tr('Impact'), effort: () => tr('Effort'), reach: () => tr('Reach'), confidence: () => tr('Confidence'), ease: () => tr('Ease') };
const METHOD_LABEL: Record<Method, () => string> = { 'impact-effort': () => tr('Score: impact ÷ effort'), ice: () => tr('Score: ICE (impact × confidence × ease)'), rice: () => tr('Score: RICE (reach × impact × confidence ÷ effort)') };

const evidenceText = (v: unknown): string => (Array.isArray(v) ? arr(v).map((x) => textOf(x, 'text', 'title', 'name')).filter(Boolean).join(' · ') : str(v));

function read(data: Data): { items: Item[]; method: Method; scale: number } {
  const method = methodOf(data.method ?? data.framework ?? data.scoring);
  const raw = arr(data.items ?? data.ideas ?? data.features ?? data.issues).filter(isObj);
  const items = raw
    .map((o): Item => ({
      name: textOf(o, 'name', 'title', 'idea', 'feature'),
      given: { impact: num(o.impact ?? o.value), effort: num(o.effort ?? o.cost), reach: num(o.reach), confidence: num(o.confidence), ease: num(o.ease) },
      verdict: parseVerdict(o.verdict ?? o.decision ?? o.call),
      reason: str(o.reason ?? o.why ?? o.note),
      evidence: evidenceText(o.evidence ?? o.data ?? o.source),
      url: o.url,
    }))
    .filter((x) => x.name);
  const scale = scaleOf(data.scale, items.flatMap((x) => [x.given.impact, x.given.effort, ...(method === 'ice' ? [x.given.ease] : [])]));
  return { items, method, scale };
}

/** The impact and the effort a quadrant looks at: ICE has no effort, so its ease turned round stands for it. */
const axes = (method: Method, v: Inputs, scale: number): [number | null, number | null] => [v.impact, method === 'ice' ? (v.ease === null ? null : scale + 1 - v.ease) : v.effort];

const shown = (f: Field, v: number) => (f === 'confidence' ? `${fmtNum(fraction(v) * 100)}%` : fmtNum(v, { maximumFractionDigits: 1 }));

function Stepper({ field, value, scale, onChange, label }: { field: Field; value: number | null; scale: number; onChange: (v: number) => void; label: string }) {
  const at = value ?? 0;
  return (
    <span className="inline-flex items-center gap-1 text-[12px]">
      <span className="text-fg-3">{label}</span>
      <button type="button" aria-label={`${label} −`} onClick={() => onChange(stepped(field, at, -1, scale))} className="grid h-6 w-6 place-items-center rounded-md border border-line bg-panel hover:bg-bg-2">
        <Minus size={12} />
      </button>
      <span className="min-w-8 text-center font-semibold tabular-nums">{value === null ? '–' : shown(field, value)}</span>
      <button type="button" aria-label={`${label} +`} onClick={() => onChange(stepped(field, at, 1, scale))} className="grid h-6 w-6 place-items-center rounded-md border border-line bg-panel hover:bg-bg-2">
        <Plus size={12} />
      </button>
    </span>
  );
}

function Priorities({ data, done }: { data: Data; done: boolean }) {
  const { items, method, scale } = useMemo(() => read(data), [data]);
  const [kept, setEdits] = useKept<Record<string, Partial<Inputs>>>('edits', {});
  const [view, setView] = useKept<'list' | 'matrix'>('view', 'list');
  const [sent, setSent] = useKept<Composed | boolean>('sent', false);
  const ask = useAsk();
  const edits = isObj(kept) ? (kept as Record<string, Partial<Inputs>>) : {};
  const fields = FIELDS[method];
  const rows = items.map((it, i) => {
    const e = isObj(edits[i]) ? edits[i] : {};
    const v: Inputs = { ...NONE, ...it.given, ...e };
    const edited = Object.keys(e).length > 0;
    const [imp, eff] = axes(method, v, scale);
    const quad = quadOf(imp, eff, scale);
    const verdict = (!edited && it.verdict) || verdictOfQuad(quad) || it.verdict;
    return { it, i, v, edited, score: scoreOf(method, v, scale), quad, verdict };
  });
  const order = byScore(rows.map((r) => r.score));
  const changed = rows.some((r) => r.edited);
  const set = (i: number, f: Field, x: number) => {
    setSent(false);
    setEdits({ ...edits, [i]: { ...(isObj(edits[i]) ? edits[i] : {}), [f]: x } });
  };
  const scoreText = (s: number | null) => (s === null ? '–' : fmtNum(s, { maximumFractionDigits: s >= 100 ? 0 : 1 }));
  const text = () =>
    order
      .map((k, n) => {
        const r = rows[k];
        return `${n + 1}. ${plainLine(r.it.name)} — ${tr('score')} ${scoreText(r.score)}${r.verdict ? ` (${VERDICT_LABEL[r.verdict]()})` : ''}${r.edited ? `: ${fields.map((f) => `${FIELD_LABEL[f]()} ${r.v[f] === null ? '–' : shown(f, r.v[f] as number)}`).join(', ')}` : ''}`;
      })
      .join('\n');
  const send = () => {
    const how = ask(`${tr('My priorities:')}\n${text()}`, { send: true });
    if (how) setSent(how);
  };
  const rank = (k: number) => order.indexOf(k) + 1;
  const quads: { q: Quad; hi: boolean; lo: boolean }[] = [
    { q: 'quick-win', hi: true, lo: true },
    { q: 'big-bet', hi: true, lo: false },
    { q: 'fill-in', hi: false, lo: true },
    { q: 'time-sink', hi: false, lo: false },
  ];
  return (
    <Card>
      <Head
        title={data.title}
        sub={METHOD_LABEL[method]()}
        aside={
          <span className="flex flex-wrap items-center justify-end gap-2">
            {changed && done && (
              <Btn icon={<RotateCcw size={13} />} onClick={() => { setEdits({}); setSent(false); }}>
                {tr('Reset')}
              </Btn>
            )}
            <Seg
              size="sm"
              value={view}
              onChange={setView}
              options={[
                { value: 'list', label: tr('List') },
                { value: 'matrix', label: tr('2×2') },
              ]}
            />
          </span>
        }
      />
      {view === 'list' ? (
        <ol className="m-0 list-none space-y-2 p-0">
          {order.map((k) => {
            const r = rows[k];
            return (
              <li key={k} className="rounded-xl border border-line p-3">
                <div className="flex items-start gap-2.5">
                  <span className="w-5 shrink-0 pt-0.5 text-center text-[14px] font-semibold text-fg-3 tabular-nums">{rank(k)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                      <NameLink url={r.it.url} className="font-semibold">
                        {r.it.name}
                      </NameLink>
                      {r.verdict && <Chip tone={VERDICT_TONE[r.verdict]}>{VERDICT_LABEL[r.verdict]()}</Chip>}
                      {r.quad && <span className="text-[11.5px] text-fg-3">{QUAD_LABEL[r.quad]()}</span>}
                      {r.edited && <Chip tone="info">{tr('Edited')}</Chip>}
                    </div>
                    {r.it.reason && <Md text={r.it.reason} className="mt-1 text-[13px] break-words text-fg-2" />}
                    {r.it.evidence && (
                      <div className="mt-1 text-[12px] text-fg-3">
                        <span className="font-semibold">{tr('Evidence')}</span> <Md text={r.it.evidence} inline />
                      </div>
                    )}
                  </div>
                  <span className="shrink-0 text-right">
                    <span className="block text-[17px] leading-tight font-semibold tabular-nums">{scoreText(r.score)}</span>
                    <span className="block text-[10.5px] text-fg-3">{tr('score')}</span>
                  </span>
                </div>
                {done && (
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 pl-[30px]">
                    {fields.map((f) => (
                      <Stepper key={f} field={f} value={r.v[f]} scale={scale} label={FIELD_LABEL[f]()} onChange={(x) => set(k, f, x)} />
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <div>
          <div className="mb-1 grid grid-cols-2 gap-2 pl-0 text-center text-[11.5px] font-semibold text-fg-3">
            <span>{tr('Less effort')}</span>
            <span>{tr('More effort')}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {[0, 1, 2, 3].map((n) => {
              const { q, hi } = quads[n];
              const list = order.filter((k) => rows[k].quad === q);
              const verdict = verdictOfQuad(q) as Verdict;
              return (
                <div key={q} className="min-h-24 min-w-0 rounded-xl border border-line p-2" style={{ background: `color-mix(in srgb, ${verdict === 'now' ? 'var(--ok)' : verdict === 'next' ? 'var(--info)' : verdict === 'drop' ? 'var(--err)' : 'var(--fg-3)'} 9%, var(--panel))` }}>
                  <div className="mb-1.5 text-[12px] font-semibold">
                    {QUAD_LABEL[q]()}
                    <span className="block text-[11px] font-normal text-fg-3">{hi ? tr('High impact') : tr('Low impact')}</span>
                  </div>
                  <ul className="m-0 flex list-none flex-wrap gap-1 p-0">
                    {list.map((k) => (
                      <li key={k} className="inline-flex max-w-full items-baseline gap-1 rounded-md border border-line bg-panel px-1.5 py-0.5 text-[12px] leading-snug">
                        <span className="font-semibold text-fg-3 tabular-nums">{rank(k)}</span>
                        <span className="break-words [overflow-wrap:anywhere]" translate="no">
                          {rows[k].it.name}
                        </span>
                      </li>
                    ))}
                    {!list.length && <li className="text-[12px] text-fg-3">{tr('Nothing here')}</li>}
                  </ul>
                </div>
              );
            })}
          </div>
          {rows.some((r) => !r.quad) && (
            <div className="mt-2 text-[12px] text-fg-3">
              {tr('Not placed (a number is missing):')} {rows.filter((r) => !r.quad).map((r) => r.it.name).join(', ')}
            </div>
          )}
        </div>
      )}
      {done && items.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
          {changed && <SentNote how={sent} />}
          <Btn primary icon={<Send size={14} />} onClick={send}>
            {tr('Send my priorities')}
          </Btn>
        </div>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[12.5px] text-fg-3" />}
    </Card>
  );
}

export const WORK_PRIORITIES_UIS: Record<string, AnswerUiView> = {
  priorities: Priorities,
};
