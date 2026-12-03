// The subscriptions view: recurring costs per month and year, by category, the next renewals, and ticks to cancel.
import { useMemo, useState } from 'react';
import { CalendarClock, ExternalLink } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Card, fmtDate, fmtNum, Head, isObj, Md, More, num, Seg, seriesColor, str, textOf, useKept, webLink, yes, type AnswerUiView, type Data } from '../kit';
import { money, Tile } from './money-kit';
import { iso, perMonth, perYear, periodOf, readDay, renewal, type Day, type Period } from './subs-math';

interface Sub {
  name: string;
  price: number;
  period: Period;
  periodText: string;
  category: string;
  anchor: Day | null;
  url: string;
  suggested: boolean;
  note: string;
}

function readSubs(v: unknown): Sub[] {
  return arr(v)
    .filter(isObj)
    .map((x): Sub => {
      const per = str(x.period ?? x.billing ?? x.every ?? x.frequency ?? x.cycle);
      return {
        name: textOf(x, 'name', 'title', 'service') || tr('Subscription'),
        price: num(x.price ?? x.cost ?? x.amount) ?? 0,
        period: periodOf(per),
        periodText: per,
        category: str(x.category ?? x.type ?? x.group).trim(),
        anchor: readDay(str(x.date ?? x.renews ?? x.renewal ?? x.next ?? x.start ?? x.since)),
        url: webLink(x.url ?? x.manage ?? x.manage_url ?? x.cancel_url ?? x.link),
        suggested: yes(x.cancel ?? x.suggest_cancel ?? x.to_cancel),
        note: str(x.note),
      };
    })
    .filter((s) => s.price > 0 || s.name);
}

const PERIOD_WORD: Record<string, () => string> = {
  weekly: () => tr('a week'),
  biweekly: () => tr('every two weeks'),
  monthly: () => tr('a month'),
  bimonthly: () => tr('every two months'),
  quarterly: () => tr('a quarter'),
  semiannual: () => tr('every six months'),
  yearly: () => tr('a year'),
};

const daysText = (n: number) => (n <= 0 ? tr('Today') : n === 1 ? tr('Tomorrow') : tr('in {0} days').replace('{0}', fmtNum(n)));

type Sort = 'cost' | 'renewal' | 'name';

export function Subscriptions({ data, done }: { data: Data; done: boolean }) {
  const cur = str(data.currency) || 'USD';
  const subs = useMemo(() => readSubs(data.items ?? data.subscriptions ?? data.services), [data.items, data.subscriptions, data.services]);
  const [cancelled, setCancelled] = useKept<number[] | null>('cancel', null);
  const [sort, setSort] = useKept<Sort>('sort', 'cost');
  const [open, setOpen] = useState<number | null>(null);
  const t = new Date();
  const today: Day = { y: t.getFullYear(), m: t.getMonth(), d: t.getDate() };
  const off = new Set(cancelled ?? subs.flatMap((s, i) => (s.suggested ? [i] : [])));
  const toggle = (i: number) => done && setCancelled((c) => {
    const cur2 = new Set(c ?? subs.flatMap((s, k) => (s.suggested ? [k] : [])));
    cur2.has(i) ? cur2.delete(i) : cur2.add(i);
    return [...cur2];
  });
  const rows = useMemo(
    () =>
      subs.map((s, i) => ({
        i,
        s,
        year: perYear(s.price, s.period),
        month: perMonth(s.price, s.period),
        next: s.anchor ? renewal(s.anchor, s.period, today) : null,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [subs, today.y, today.m, today.d],
  );
  if (!subs.length) return <Card>{str(data.title) ? <Head title={data.title} /> : null}</Card>;

  const totalYear = rows.reduce((n, r) => n + r.year, 0);
  const totalMonth = totalYear / 12;
  const savedYear = rows.reduce((n, r) => n + (off.has(r.i) ? r.year : 0), 0);
  const keptYear = totalYear - savedYear;
  const sorted = [...rows].sort((a, b) => (sort === 'name' ? a.s.name.localeCompare(b.s.name) : sort === 'renewal' ? (a.next?.days ?? 1e9) - (b.next?.days ?? 1e9) : b.year - a.year));
  const byCat = new Map<string, number>();
  for (const r of rows) byCat.set(r.s.category || tr('Other'), (byCat.get(r.s.category || tr('Other')) ?? 0) + r.year);
  const cats = [...byCat].sort((a, b) => b[1] - a[1]);
  const upcoming = rows.filter((r) => r.next && !off.has(r.i)).sort((a, b) => a.next!.days - b.next!.days);

  return (
    <Card>
      <Head title={data.title} />
      <div className="grid grid-cols-2 gap-2 @lg:grid-cols-3">
        <Tile big label={tr('Each month')} value={money(totalMonth, cur)} sub={tr('{0} subscriptions').replace('{0}', fmtNum(rows.length))} />
        <Tile big label={tr('Each year')} value={money(totalYear, cur, true)} />
        <div className="col-span-2 @lg:col-span-1">
          {off.size > 0 ? (
            <Tile label={tr('If you cancel {0}').replace('{0}', fmtNum(off.size))} value={`−${money(savedYear, cur, true)}`} tone="good" sub={tr('a year saved; {0} a year kept').replace('{0}', money(keptYear, cur, true))} />
          ) : (
            <Tile label={tr('Cancel any?')} value="—" sub={tr('Tick the ones to cancel to see what you would save.')} />
          )}
        </div>
      </div>

      {cats.length > 1 && (
        <div className="mt-5">
          <div className="mb-1.5 aui-h4">{tr('By category, a year')}</div>
          <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-bg-2" role="img" aria-label={cats.map(([c, v]) => `${c} ${money(v, cur, true)}`).join(', ')}>
            {cats.map(([c, v], k) => (
              <span key={c} style={{ width: `${(v / (totalYear || 1)) * 100}%`, background: seriesColor(k) }} className="h-full border-r border-panel last:border-r-0" />
            ))}
          </div>
          <ul className="m-0 mt-2 grid list-none gap-x-4 gap-y-1 p-0 @md:grid-cols-2">
            {cats.map(([c, v], k) => (
              <li key={c} className="flex min-w-0 items-baseline gap-2 text-[13px]">
                <span className="mt-1 inline-block h-2.5 w-2.5 shrink-0 self-start rounded-[3px]" style={{ background: seriesColor(k) }} />
                <span className="min-w-0 grow break-words text-fg-2" translate="no">
                  {c}
                </span>
                <span className="shrink-0 font-semibold tabular-nums">{money(v, cur, true)}</span>
                <span className="w-9 shrink-0 text-right text-[12px] text-fg-3 tabular-nums">{fmtNum((v / (totalYear || 1)) * 100, { maximumFractionDigits: 0 })}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-5 mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="aui-h4">{tr('All of them')}</div>
        <Seg size="sm" options={[{ value: 'cost', label: tr('Cost') }, { value: 'renewal', label: tr('Renewal') }, { value: 'name', label: tr('Name') }]} value={sort} onChange={setSort} />
      </div>
      <ul className="m-0 list-none space-y-1.5 p-0">
        {sorted.map((r) => {
          const gone = off.has(r.i);
          const { s } = r;
          return (
            <li key={r.i} className={cx('rounded-xl border px-3 py-2.5 transition-colors', gone ? 'border-line/60 bg-bg-1' : 'border-line')}>
              <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
                <div className={cx('min-w-0 grow basis-44', gone && 'opacity-60')}>
                  <div className={cx('text-[14px] leading-snug font-medium break-words', gone && 'line-through')} translate="no">
                    {s.name}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-fg-3">
                    {s.category && <span className="rounded-full bg-bg-2 px-2 py-0.5 text-[11.5px] leading-[1.35] font-medium break-words text-fg-2" translate="no">{s.category}</span>}
                    <span>
                      {money(s.price, cur)} {(PERIOD_WORD[s.period.id] ?? PERIOD_WORD.monthly)()}
                    </span>
                  </div>
                </div>
                <div className={cx('shrink-0 text-right', gone && 'opacity-60')}>
                  <div className="text-[14px] font-semibold tabular-nums">{tr('{0} a year').replace('{0}', money(r.year, cur, true))}</div>
                  <div className="text-[12px] text-fg-3 tabular-nums">{tr('{0} a month').replace('{0}', money(r.month, cur))}</div>
                </div>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px]">
                <label className={cx('inline-flex min-h-6 items-center gap-1.5', done ? 'cursor-pointer' : 'opacity-60')}>
                  <input type="checkbox" checked={gone} disabled={!done} onChange={() => toggle(r.i)} className="h-4 w-4 accent-[var(--accent)]" />
                  <span className={gone ? 'font-medium text-ok' : 'text-fg-2'}>{gone ? tr('To cancel') : tr('Cancel')}</span>
                </label>
                {r.next && !gone && (
                  <span className="inline-flex items-center gap-1 text-fg-3">
                    <CalendarClock size={13} className="shrink-0" />
                    {tr('Renews {0}').replace('{0}', fmtDate(iso(r.next.date), 'short'))} · {daysText(r.next.days)}
                  </span>
                )}
                {s.url && (
                  <a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-6 items-center gap-1 text-accent hover:underline">
                    {tr('Manage')}
                    <ExternalLink size={12} className="opacity-70" />
                  </a>
                )}
                {s.note && (
                  <button type="button" onClick={() => setOpen(open === r.i ? null : r.i)} className="min-h-6 text-fg-3 underline decoration-dotted underline-offset-2 hover:text-fg">
                    {tr('Note')}
                  </button>
                )}
              </div>
              {open === r.i && s.note && <Md text={s.note} className="mt-1 text-[12.5px] text-fg-2" />}
            </li>
          );
        })}
      </ul>

      {upcoming.length > 0 && (
        <div className="mt-5">
          <div className="mb-1.5 aui-h4">{tr('Coming up')}</div>
          <More
            items={upcoming}
            n={5}
            className="divide-y divide-line/70 rounded-xl border border-line"
            render={(r) => (
              <div key={r.i} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2 text-[13px]">
                <span className="w-24 shrink-0">
                  <span className="block font-medium">{fmtDate(iso(r.next!.date), 'dayMonth')}</span>
                  <span className="block text-[12px] text-fg-3">{daysText(r.next!.days)}</span>
                </span>
                <span className="min-w-0 grow basis-40 break-words" translate="no">
                  {r.s.name}
                </span>
                <span className="shrink-0 font-semibold tabular-nums">{money(r.s.price, cur)}</span>
              </div>
            )}
          />
        </div>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}

export const SUBS_UIS: Record<string, AnswerUiView> = {
  subscriptions: Subscriptions,
};
