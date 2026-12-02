// The answer UI for what people said, grouped into themes (shared/answer-ui/data.ts has what it takes).
import { useState } from 'react';
import { ChevronDown, Lightbulb } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Card, Chip, fmtNum, Head, isObj, Md, NameLink, num, obj, Seg, str, textOf, useAui, useKept, type Data, type Tone } from '../kit';
import { fill, sentimentOfSplit, sentimentWord, type Sentiment } from './data-math';

const ORDER: Sentiment[] = ['positive', 'negative', 'mixed', 'neutral'];
const NAME: Record<Sentiment, () => string> = { positive: () => tr('Positive'), negative: () => tr('Negative'), mixed: () => tr('Mixed'), neutral: () => tr('Neutral') };
const TONES: Record<Sentiment, Tone> = { positive: 'good', negative: 'bad', mixed: 'warn', neutral: 'neutral' };
const BAR: Record<Sentiment, string> = { positive: 'var(--ok)', negative: 'var(--err)', mixed: 'var(--warn)', neutral: 'var(--fg-3)' };

interface Theme {
  i: number;
  name: string;
  count: number | null;
  sentiment: Sentiment | null;
  split: { sentiment: Sentiment; n: number }[];
  summary: string;
  action: string;
  quotes: { text: string; who: string; url: string }[];
}

function themeOf(o: Data, i: number): Theme {
  const [positive, negative, neutral] = [num(o.positive), num(o.negative), num(o.neutral)].map((x) => Math.max(0, x ?? 0));
  const parts = positive + negative + neutral;
  return {
    i,
    name: textOf(o, 'name', 'theme', 'title', 'label'),
    count: num(o.count ?? o.mentions) ?? (parts > 0 ? parts : null),
    sentiment: sentimentWord(o.sentiment) ?? sentimentOfSplit(positive, negative, neutral),
    split: parts > 0 ? ([{ sentiment: 'positive', n: positive }, { sentiment: 'neutral', n: neutral }, { sentiment: 'negative', n: negative }] as const).filter((p) => p.n > 0) : [],
    summary: str(o.summary ?? o.description),
    action: str(o.action),
    quotes: arr(o.quotes ?? o.examples)
      .map((q) => (isObj(q) ? { text: textOf(q, 'text', 'quote'), who: str(q.who ?? q.author ?? q.by), url: str(q.url) } : { text: textOf(q), who: '', url: '' }))
      .filter((q) => q.text),
  };
}

function Quote({ q, color }: { q: Theme['quotes'][number]; color: string }) {
  return (
    <blockquote className="m-0 border-l-2 pl-2.5" style={{ borderColor: color }}>
      <span className="text-[13px] text-fg-2 italic" translate="no">
        “{q.text}”
      </span>
      {(q.who || q.url) && (
        <span className="ml-1.5 text-[11.5px] whitespace-nowrap text-fg-3" translate="no">
          <NameLink url={q.url}>{q.who || undefined}</NameLink>
        </span>
      )}
    </blockquote>
  );
}

function ThemeBlock({ t, most, total }: { t: Theme; most: number; total: number | null }) {
  const [all, setAll] = useState(false);
  const color = BAR[t.sentiment ?? 'neutral'];
  const quotes = all ? t.quotes : t.quotes.slice(0, 1);
  const parts = t.split.reduce((a, p) => a + p.n, 0);
  return (
    <li className="border-t border-line/70 py-3 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-[14px] font-semibold" translate="no">
            {t.name}
          </span>
          {t.sentiment && <Chip tone={TONES[t.sentiment]}>{NAME[t.sentiment]()}</Chip>}
        </div>
        {t.count !== null && (
          <div className="shrink-0 text-[13px] tabular-nums">
            <b className="font-semibold">{fmtNum(t.count)}</b>
            {total !== null && total > 0 && <span className="ml-1.5 text-fg-3">{fmtNum(Math.min(1, t.count / total) * 100, { maximumFractionDigits: 0 })}%</span>}
          </div>
        )}
      </div>
      {t.count !== null && most > 0 && (
        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-bg-2">
          <div className="flex h-full overflow-hidden rounded-full transition-[width] duration-300" style={{ width: `${Math.min(1, t.count / most) * 100}%` }}>
            {parts > 0 ? (
              t.split.map((p) => <span key={p.sentiment} title={`${NAME[p.sentiment]()}: ${fmtNum(p.n)}`} className="h-full" style={{ width: `${(p.n / parts) * 100}%`, background: BAR[p.sentiment], boxShadow: 'inset -1px 0 0 var(--panel)' }} />)
            ) : (
              <span className="h-full w-full" style={{ background: color }} />
            )}
          </div>
        </div>
      )}
      {parts > 0 && (
        <div className="mt-1 flex flex-wrap gap-x-3 text-[11.5px] text-fg-3 tabular-nums">
          {t.split.map((p) => (
            <span key={p.sentiment} className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: BAR[p.sentiment] }} />
              {fmtNum(p.n)} {NAME[p.sentiment]().toLocaleLowerCase()}
            </span>
          ))}
        </div>
      )}
      {t.summary && <Md text={t.summary} className="mt-1.5 text-[13.5px]" />}
      {quotes.length > 0 && (
        <div className="mt-2 flex flex-col gap-1.5">
          {quotes.map((q, i) => (
            <Quote key={i} q={q} color={color} />
          ))}
          {t.quotes.length > 1 && (
            <button type="button" aria-expanded={all} onClick={() => setAll((a) => !a)} className="inline-flex items-center gap-1 self-start text-[12px] font-medium text-fg-3 transition-colors hover:text-fg">
              <ChevronDown size={13} className={cx('transition-transform', all && 'rotate-180')} />
              {all ? tr('Fewer quotes') : t.quotes.length === 2 ? tr('One more quote') : fill(tr('{0} more quotes'), fmtNum(t.quotes.length - 1))}
            </button>
          )}
        </div>
      )}
      {t.action && (
        <div className="mt-2 flex gap-2 rounded-lg bg-accent-soft px-2.5 py-1.5 text-[13px]">
          <Lightbulb size={14} className="mt-0.5 shrink-0 text-accent" />
          <Md text={t.action} className="min-w-0" />
        </div>
      )}
    </li>
  );
}

export function Themes({ data }: { data: Data }) {
  const { done } = useAui();
  const themes = arr(data.themes ?? data.items)
    .filter(isObj)
    .map(themeOf)
    .filter((t) => t.name);
  const total = num(data.total);
  const unit = str(data.unit) || tr('responses');
  const [kept, setFilter] = useKept<Sentiment | 'all'>('filter', 'all');
  const present = ORDER.filter((s) => themes.some((t) => t.sentiment === s));
  const filter = kept !== 'all' && present.includes(kept) ? kept : 'all';
  // The most mentioned first, once they are all there.
  const sorted = done ? [...themes].sort((a, b) => (b.count ?? -1) - (a.count ?? -1)) : themes;
  const shown = sorted.filter((t) => filter === 'all' || t.sentiment === filter);
  const most = themes.reduce((m, t) => Math.max(m, t.count ?? 0), 0);
  return (
    <Card>
      <Head title={data.title} sub={total !== null ? fill(tr('{0} {1}'), fmtNum(total), unit) : undefined} />
      {present.length > 1 && (
        <Seg
          size="sm"
          className="mb-3 flex-wrap"
          options={[
            { value: 'all' as Sentiment | 'all', label: `${tr('All')} ${fmtNum(themes.length)}` },
            ...present.map((s) => ({
              value: s as Sentiment | 'all',
              label: (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ background: BAR[s] }} />
                  {NAME[s]()} {fmtNum(themes.filter((t) => t.sentiment === s).length)}
                </span>
              ),
            })),
          ]}
          value={filter}
          onChange={setFilter}
        />
      )}
      {shown.length > 0 && (
        <ul className="m-0 list-none p-0">
          {shown.map((t) => (
            <ThemeBlock key={t.i} t={t} most={most} total={total} />
          ))}
        </ul>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
      {str(obj(data.source).name) && (
        <div className="mt-2 text-[11.5px] text-fg-3">
          {tr('Source')}: <NameLink url={obj(data.source).url}>{str(obj(data.source).name)}</NameLink>
        </div>
      )}
    </Card>
  );
}
