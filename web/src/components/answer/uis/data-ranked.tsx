// The answer UI for ranked results (search, retrieval or recommendations for a query) with their relevance grades and the
// metrics worked out at a cutoff k (ranking-math.ts); two or more rankers side by side with each item's move marked.
// shared/answer-ui/data.ts has what it takes.
import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Check, CircleHelp, Search, X } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { fill } from './data-math';
import { averagePrecision, ndcgAt, precisionAt, recallAt, reciprocalRank, relevantIn, movesAgainst, type Grade } from './ranking-math';
import { useWidth } from '../charts';
import { arr, Card, Chip, fmtNum, Head, hostOf, isObj, Md, NameLink, num, Seg, str, textOf, useKept, type Data, type Tone } from '../kit';

interface Item {
  key: string;
  title: string;
  snippet: string;
  url: string;
  grade: Grade;
}

function gradeOf(o: Data): Grade {
  const v = o.grade ?? o.relevance ?? o.rel ?? o.relevant ?? o.label;
  if (v === true) return 1;
  if (v === false) return 0;
  const n = num(v);
  if (n !== null) return Math.max(0, n);
  const s = str(v).trim().toLowerCase();
  if (/^(not relevant|irrelevant|no|false|bad|miss)$/.test(s)) return 0;
  if (/^(relevant|yes|true|good|hit)$/.test(s)) return 1;
  return null;
}

interface Ranker {
  name: string;
  items: Item[];
  total: number | null;
}

const METRICS = ['p', 'r', 'mrr', 'ap', 'ndcg'] as const;
type Metric = (typeof METRICS)[number];

const GRADE_TONE: Tone[] = ['neutral', 'warn', 'info', 'good'];

function GradeChip({ grade, graded }: { grade: Grade; graded: boolean }) {
  if (grade === null)
    return (
      <Chip tone="neutral" className="shrink-0" title={tr('Not judged')}>
        <CircleHelp size={12} aria-hidden /> {tr('Not judged')}
      </Chip>
    );
  if (!graded)
    return grade >= 1 ? (
      <Chip tone="good" className="shrink-0">
        <Check size={12} aria-hidden /> {tr('Relevant')}
      </Chip>
    ) : (
      <Chip tone="neutral" className="shrink-0">
        <X size={12} aria-hidden /> {tr('Not relevant')}
      </Chip>
    );
  return (
    <Chip tone={GRADE_TONE[Math.min(3, Math.round(grade))]} className="shrink-0 tabular-nums" title={`${tr('Relevance')} ${grade}`}>
      {tr('Grade')} {fmtNum(grade)}
    </Chip>
  );
}

function Snippet({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;
  const long = text.length > 170;
  return (
    <div className="mt-0.5 text-[12.5px] leading-snug text-fg-2" translate="no">
      <span className={cx(!open && long && 'line-clamp-2')}>{text}</span>
      {long && (
        <button type="button" onClick={() => setOpen(!open)} className="min-h-6 text-[12px] font-medium text-fg-3 hover:text-fg">
          {open ? tr('Less') : tr('More')}
        </button>
      )}
    </div>
  );
}

function Moved({ move }: { move: number | 'new' | undefined }) {
  if (move === undefined || move === 0) return null;
  if (move === 'new')
    return (
      <Chip tone="info" className="shrink-0">
        {tr('New')}
      </Chip>
    );
  return (
    <Chip tone={move > 0 ? 'good' : 'warn'} className="shrink-0 tabular-nums" title={fill(move > 0 ? tr('Up {0} places from the first ranker') : tr('Down {0} places from the first ranker'), String(Math.abs(move)))}>
      {move > 0 ? <ArrowUp size={12} aria-hidden /> : <ArrowDown size={12} aria-hidden />}
      {Math.abs(move)}
    </Chip>
  );
}

function List({ ranker, k, graded, moves }: { ranker: Ranker; k: number; graded: boolean; moves?: (number | 'new')[] }) {
  return (
    <ol className="m-0 list-none p-0">
      {ranker.items.map((it, i) => (
        <li key={i} className={cx(i === k && 'mt-2 border-t border-dashed border-fg-3/60 pt-2', 'flex items-start gap-2.5 border-b border-line/60 py-2 last:border-b-0', i >= k && 'opacity-55')}>
          <span className="w-6 shrink-0 text-right text-[13px] font-semibold text-fg-3 tabular-nums">{i + 1}</span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="min-w-0 grow basis-40 text-[13.5px] leading-snug font-medium break-words" translate="no">
                {it.url ? <NameLink url={it.url}>{it.title}</NameLink> : it.title}
              </span>
              <span className="flex shrink-0 items-center gap-1">
                <Moved move={moves?.[i]} />
                <GradeChip grade={it.grade} graded={graded} />
              </span>
            </div>
            {it.url && (
              <div className="truncate text-[11.5px] text-fg-3" translate="no">
                {hostOf(it.url)}
              </div>
            )}
            <Snippet text={it.snippet} />
          </div>
        </li>
      ))}
      {i0(ranker.items.length, k) && (
        <li className="pt-1 text-[11.5px] text-fg-3" aria-hidden>
          {fill(tr('Metrics count the first {0}; the rest is dimmed.'), String(k))}
        </li>
      )}
    </ol>
  );
}
const i0 = (n: number, k: number) => n > k;

export function RankedResults({ data }: { data: Data }) {
  const dataTotal = num(data.total_relevant ?? data.relevant_total ?? data.total);
  const threshold = Math.max(1, num(data.relevant_from) ?? 1);
  const rankers: Ranker[] = useMemo(() => {
    const raw = arr(data.rankers ?? data.systems).filter(isObj);
    const list = raw.length ? raw : arr(data.results).length ? [{ name: str(data.ranker ?? data.name), results: data.results, total_relevant: undefined }] : [];
    return list.slice(0, 4).map((r, ri) => ({
      name: textOf(r, 'name', 'ranker', 'label') || `${tr('Ranker')} ${ri + 1}`,
      total: num(r.total_relevant ?? r.relevant_total) ?? dataTotal,
      items: arr(r.results ?? r.items).filter(isObj).slice(0, 50).map((o, i) => {
        const title = textOf(o, 'title', 'name', 'heading') || str(o.url) || `${tr('Result')} ${i + 1}`;
        return { key: (str(o.id) || str(o.url) || title).toLowerCase(), title, snippet: textOf(o, 'snippet', 'text', 'description', 'content', 'summary'), url: str(o.url ?? o.link), grade: gradeOf(o) };
      }),
    }));
  }, [data.rankers, data.systems, data.results, data.ranker, data.name, dataTotal]);
  const maxLen = Math.max(0, ...rankers.map((r) => r.items.length));
  const graded = yesGraded(data, rankers);
  const ks = useMemo(() => {
    const set = new Set([1, 3, 5, 10, 20].filter((k) => k <= maxLen));
    const given = num(data.k);
    if (given && given >= 1 && given <= maxLen) set.add(Math.round(given));
    if (set.size === 0 && maxLen > 0) set.add(maxLen);
    return [...set].sort((a, b) => a - b);
  }, [maxLen, data.k]);
  const defaultK = (() => {
    const given = num(data.k);
    if (given && ks.includes(Math.round(given))) return Math.round(given);
    return ks.includes(10) ? 10 : (ks[ks.length - 1] ?? 10);
  })();
  const [kPick, setK] = useKept<number>('k', 0);
  const k = kPick && ks.includes(kPick) ? kPick : defaultK;
  const [shown, setShown] = useState(0);
  const [ref, width] = useWidth<HTMLDivElement>();
  const sideBySide = rankers.length >= 2 && rankers.length <= 3 && width >= 600;

  // The pool every judged item belongs to, for the ideal of nDCG: each by its best grade.
  const pool = useMemo(() => {
    const best = new Map<string, number>();
    rankers.forEach((r) => r.items.forEach((it) => it.grade !== null && best.set(it.key, Math.max(best.get(it.key) ?? 0, it.grade))));
    return [...best.values()];
  }, [rankers]);

  const scores = rankers.map((r) => {
    const gs = r.items.map((i) => i.grade);
    return {
      p: precisionAt(gs, k, threshold),
      r: recallAt(gs, k, r.total, threshold),
      mrr: reciprocalRank(gs, k, threshold),
      ap: averagePrecision(gs, k, r.total, threshold),
      ndcg: ndcgAt(gs, k, rankers.length > 1 ? pool : gs),
      found: relevantIn(gs, k, threshold),
      unjudged: r.items.slice(0, k).filter((i) => i.grade === null).length,
    };
  });
  const names: Record<Metric, { short: string; long: string }> = {
    p: { short: `P@${k}`, long: tr('Precision: relevant results in the top') + ` ${k}` },
    r: { short: `R@${k}`, long: tr('Recall: share of all relevant items found') },
    mrr: { short: 'MRR', long: tr('Reciprocal rank of the first relevant result') },
    ap: { short: 'AP', long: tr('Average precision') },
    ndcg: { short: `nDCG@${k}`, long: tr('Ranking quality, 1 is ideal') },
  };
  const fmt = (m: number | null) => (m === null ? '—' : fmtNum(m, { minimumFractionDigits: 2, maximumFractionDigits: 3 }));
  const base = rankers[0];
  const baseKeys = base?.items.map((i) => i.key) ?? [];

  const metricsTable = rankers.length > 1 && (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[12.5px]">
        <thead>
          <tr className="border-b border-line text-fg-3">
            <th className="py-1 pr-2 text-left font-medium">{tr('Metric')}</th>
            {rankers.map((r, i) => (
              <th key={i} scope="col" className="px-1.5 py-1 text-right font-medium break-words" translate="no">
                {r.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {METRICS.filter((m) => scores.some((s) => s[m] !== null)).map((m) => {
            const vals = scores.map((s) => s[m]);
            const best = Math.max(...vals.map((v) => v ?? -1));
            return (
              <tr key={m} className="border-b border-line/60">
                <th scope="row" className="py-1.5 pr-2 text-left font-medium text-fg-2" title={names[m].long}>
                  {names[m].short}
                </th>
                {vals.map((v, i) => {
                  const delta = i > 0 && v !== null && vals[0] !== null ? v - (vals[0] as number) : null;
                  const top = v !== null && v === best && best >= 0 && new Set(vals).size > 1;
                  return (
                    <td key={i} className={cx('px-1.5 py-1.5 text-right', top && 'font-semibold text-ok')}>
                      {fmt(v)}
                      {top && <span className="sr-only"> ({tr('best')})</span>}
                      {delta !== null && Math.abs(delta) >= 0.0005 && (
                        <div className={cx('text-[11.5px] font-normal', delta > 0 ? 'text-ok' : 'text-warn')}>
                          {delta > 0 ? '+' : '−'}
                          {fmtNum(Math.abs(delta), { maximumFractionDigits: 3 })}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <Card>
      <Head
        title={data.title}
        aside={
          ks.length > 1 ? (
            <div className="flex items-center gap-1.5">
              <span className="text-[12px] text-fg-3">{tr('Cutoff')} k</span>
              <Seg size="sm" options={ks.map((x) => ({ value: x, label: String(x) }))} value={k} onChange={setK} />
            </div>
          ) : undefined
        }
      />
      {str(data.query) && (
        <div className="mb-3 flex items-start gap-2 rounded-lg bg-bg-1 px-3 py-2 text-[13.5px]">
          <Search size={14} className="mt-0.5 shrink-0 text-fg-3" aria-hidden />
          <span className="min-w-0 break-words" translate="no">
            {str(data.query)}
          </span>
        </div>
      )}
      {rankers.length === 1 && (
        <div className="mb-3 grid grid-cols-2 gap-2 @md:grid-cols-5">
          {METRICS.map((m) => {
            const v = scores[0][m];
            const sub = m === 'p' ? fill(tr('{0} of the top {1} relevant'), String(scores[0].found), String(k)) : m === 'r' ? (rankers[0].total ? fill(tr('{0} of {1} relevant found'), String(scores[0].found), String(rankers[0].total)) : tr('needs the total of relevant items')) : m === 'mrr' ? (v ? fill(tr('first relevant at rank {0}'), String(Math.round(1 / v))) : tr('none relevant in the top')) : m === 'ap' ? tr('average precision') : tr('1 is ideal');
            return (
              <div key={m} className="min-w-0 rounded-xl bg-bg-1 px-3 py-2">
                <div className="text-[12px] text-fg-3">{names[m].short}</div>
                <div className="text-[19px] leading-tight font-semibold tabular-nums">{fmt(v)}</div>
                <div className="text-[11.5px] leading-tight break-words text-fg-3">{sub}</div>
              </div>
            );
          })}
        </div>
      )}
      {metricsTable}
      {graded && (
        <div className="my-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-fg-3">
          {[3, 2, 1, 0].map((g) => (
            <span key={g} className="inline-flex items-center gap-1">
              <Chip tone={GRADE_TONE[g]}>
                {tr('Grade')} {g}
              </Chip>
              {g === 3 ? tr('perfect') : g === 2 ? tr('relevant') : g === 1 ? tr('marginal') : tr('not relevant')}
            </span>
          ))}
        </div>
      )}
      <div ref={ref} className={cx(rankers.length > 1 && 'mt-3')}>
        {sideBySide ? (
          <div className={cx('grid gap-x-5', rankers.length === 2 ? 'grid-cols-2' : 'grid-cols-3')}>
            {rankers.map((r, i) => (
              <div key={i} className="min-w-0">
                <div className="mb-1 text-[13px] font-semibold" translate="no">
                  {r.name}
                </div>
                <List ranker={r} k={k} graded={graded} moves={i > 0 ? movesAgainst(baseKeys, r.items.map((x) => x.key)) : undefined} />
              </div>
            ))}
          </div>
        ) : (
          <>
            {rankers.length > 1 && (
              <Seg size="sm" className="mb-2" options={rankers.map((r, i) => ({ value: i, label: <span translate="no">{r.name}</span> }))} value={Math.min(shown, rankers.length - 1)} onChange={setShown} />
            )}
            {rankers[Math.min(shown, rankers.length - 1)] && (
              <List ranker={rankers[Math.min(shown, rankers.length - 1)]} k={k} graded={graded} moves={shown > 0 ? movesAgainst(baseKeys, rankers[shown].items.map((x) => x.key)) : undefined} />
            )}
          </>
        )}
      </div>
      {scores.some((s) => s.unjudged > 0) && <div className="mt-1 text-[12px] text-fg-3">{tr('Results nobody judged count as not relevant.')}</div>}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
      <div className="mt-2 text-[11.5px] text-fg-3">
        {tr('nDCG uses the gain 2^grade − 1 and a log₂ discount; its ideal is the best order of the graded results.')}
      </div>
    </Card>
  );
}

/** Grades above 1 anywhere, or the agent's word for it: the grades are on a scale; else relevant or not. */
function yesGraded(data: Data, rankers: Ranker[]): boolean {
  if (/graded|scale/i.test(str(data.grades)) || data.graded === true) return true;
  if (data.graded === false || /binary/i.test(str(data.grades))) return false;
  return rankers.some((r) => r.items.some((i) => (i.grade ?? 0) > 1));
}
