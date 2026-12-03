// The debt payoff view: several debts and an extra amount a month, paid off by avalanche, snowball or minimums only.
import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Flame, Snowflake, TriangleAlert } from 'lucide-react';
import { LOCALE } from '../../../i18n/locale';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { XYChart } from '../charts';
import { arr, Card, Chip, fmtNum, Head, isObj, Md, num, Seg, str, textOf, TONE, useKept, type AnswerUiView, type Data } from '../kit';
import { currencySign, niceStep, SliderRow } from './data';
import { monthAt, sample, simulate, span, type Debt, type Strategy } from './debt-math';
import { money, niceCeil, Tile } from './money-kit';

const STRATEGIES: Strategy[] = ['avalanche', 'snowball', 'minimum'];

const readStrategy = (v: unknown): Strategy => {
  const t = str(v).toLowerCase();
  return /snow|small/.test(t) ? 'snowball' : /min/.test(t) ? 'minimum' : 'avalanche';
};

function readDebts(v: unknown): Debt[] {
  return arr(v)
    .filter(isObj)
    .map((d) => ({
      name: textOf(d, 'name', 'title', 'label') || tr('Debt'),
      balance: num(d.balance ?? d.owed ?? d.amount ?? d.principal) ?? 0,
      rate: num(d.rate ?? d.apr ?? d.interest) ?? 0,
      minimum: num(d.minimum ?? d.min ?? d.min_payment ?? d.payment) ?? 0,
    }))
    .filter((d) => d.balance > 0);
}

const monthLabel = (y: number, m: number, long = false) => {
  try {
    return new Intl.DateTimeFormat(LOCALE, long ? { month: 'long', year: 'numeric' } : { month: 'short', year: '2-digit' }).format(new Date(y, m, 15));
  } catch {
    return `${m + 1}/${y}`;
  }
};

/** A length of time as "2 years 3 months". */
function spanWords(months: number): string {
  const { years, months: m } = span(months);
  const ys = years === 1 ? tr('1 year') : years ? tr('{0} years').replace('{0}', fmtNum(years)) : '';
  const ms = m === 1 ? tr('1 month') : m ? tr('{0} months').replace('{0}', fmtNum(m)) : '';
  return [ys, ms].filter(Boolean).join(' ') || tr('{0} months').replace('{0}', '0');
}

const NAMES: Record<Strategy, () => string> = {
  avalanche: () => tr('Avalanche'),
  snowball: () => tr('Snowball'),
  minimum: () => tr('Minimums only'),
};
const ABOUT: Record<Strategy, () => string> = {
  avalanche: () => tr('Extra money goes to the highest rate first: the least interest.'),
  snowball: () => tr('Extra money goes to the smallest balance first: quick wins that keep you going.'),
  minimum: () => tr('Only the minimums, and a closed debt’s payment is not passed on: the baseline.'),
};

export function DebtPayoff({ data, done }: { data: Data; done: boolean }) {
  const cur = str(data.currency) || 'USD';
  const sign = currencySign(cur);
  const debts = useMemo(() => readDebts(data.debts ?? data.items ?? data.loans), [data.debts, data.items, data.loans]);
  const startExtra = num(data.extra ?? data.extra_payment ?? data.extra_per_month) ?? 0;
  const [mine, setMine] = useKept<{ extra?: number; strategy?: Strategy }>('debt', {});
  const [table, setTable] = useState(false);
  const extra = mine.extra ?? startExtra;
  const strategy = mine.strategy ?? readStrategy(data.strategy);
  const sumMin = debts.reduce((s, d) => s + d.minimum, 0);
  const plan = useMemo(() => simulate(debts, extra, strategy), [debts, extra, strategy]);
  const base = useMemo(() => simulate(debts, 0, 'minimum'), [debts]);
  const now = new Date();
  const m0 = /^(\d{4})-(\d{2})/.exec(str(data.start));
  const start = m0 ? { year: Number(m0[1]), month: Number(m0[2]) - 1 } : { year: now.getFullYear(), month: now.getMonth() };
  const dateOf = (n: number) => monthAt(start, n);
  const title = <Head title={data.title} />;
  if (!debts.length) return <Card>{str(data.title) ? title : null}</Card>;

  const eMax = niceCeil(Math.max(startExtra * 3, sumMin, 100));
  const owed = debts.reduce((s, d) => s + d.balance, 0);
  const saved = base.interest - plan.interest;
  const finish = plan.done ? dateOf(plan.months) : null;
  const closing = [...plan.closed].sort((a, b) => a.month - b.month);
  const pts = sample(plan.rows, 48);
  const series = debts.length <= 6 ? debts.map((d, i) => ({ name: d.name, values: pts.map((r) => r.balances[i]) })) : [{ name: tr('All debts'), values: pts.map((r) => r.total) }];
  const labelOf = (n: number) => {
    const d = dateOf(Math.max(1, n));
    return monthLabel(d.year, d.month);
  };
  const shown = table ? plan.rows.slice(1) : plan.rows.slice(1, 13);

  return (
    <Card>
      {title}
      <Seg
        size="sm"
        className="mb-1.5"
        options={STRATEGIES.map((s) => ({ value: s, label: NAMES[s]() }))}
        value={strategy}
        onChange={(s) => done && setMine((m) => ({ ...m, strategy: s }))}
      />
      <p className="mb-4 flex items-start gap-1.5 text-[12.5px] text-fg-3">
        {strategy === 'snowball' ? <Snowflake size={14} className="mt-0.5 shrink-0" /> : strategy === 'avalanche' ? <Flame size={14} className="mt-0.5 shrink-0" /> : null}
        <span className="min-w-0">{ABOUT[strategy]()}</span>
      </p>
      <div className="grid gap-x-8 gap-y-5 @xl:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <SliderRow label={tr('Extra each month')} value={extra} min={0} max={Math.max(eMax, extra)} step={niceStep(eMax)} onChange={(n) => done && setMine((m) => ({ ...m, extra: n }))} disabled={!done || strategy === 'minimum'} box prefix={sign} />
          <div className="text-[12.5px] text-fg-3">
            {tr('{0} owed in all; minimums add up to {1} a month.').replace('{0}', money(owed, cur, true)).replace('{1}', money(sumMin, cur))}
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-2 content-start gap-2">
          <div className="col-span-2">
            <Tile
              big
              label={tr('Debt-free')}
              value={finish ? monthLabel(finish.year, finish.month, true) : tr('Not on these payments')}
              sub={finish ? tr('in {0}').replace('{0}', spanWords(plan.months)) : undefined}
            />
          </div>
          <Tile label={tr('Total interest')} value={money(plan.interest, cur, true)} sub={tr('{0} paid in all').replace('{0}', money(plan.paid, cur, true))} />
          {strategy !== 'minimum' && plan.done ? (
            <Tile
              label={tr('Interest saved')}
              value={base.done || saved > 0 ? money(Math.max(0, saved), cur, true) : '—'}
              tone={saved > 0 ? 'good' : undefined}
              sub={base.done ? (base.months > plan.months ? tr('against minimums only, and {0} sooner').replace('{0}', spanWords(base.months - plan.months)) : tr('against minimums only')) : tr('Minimums alone never clear it')}
            />
          ) : (
            <Tile label={tr('Months')} value={fmtNum(plan.months)} />
          )}
        </div>
      </div>
      {!plan.done && (
        <p className={cx('mt-3 flex items-start gap-1.5 rounded-lg px-3 py-2 text-[12.5px]', TONE.warn)}>
          <TriangleAlert size={14} className="mt-0.5 shrink-0" />
          <span className="min-w-0 text-fg-2">
            {tr('The payments do not cover the interest on {0}: it never closes. Raise the extra amount.').replace('{0}', plan.open.map((i) => debts[i].name).join(', '))}
          </span>
        </p>
      )}
      {closing.length > 0 && (
        <div className="mt-5">
          <div className="mb-1.5 aui-h4">{tr('The order they close')}</div>
          <ol className="m-0 list-none space-y-1.5 p-0">
            {closing.map((c, k) => {
              const d = debts[c.index];
              const when = dateOf(c.month);
              return (
                <li key={c.index} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line px-3 py-2">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-bg-2 text-[12px] font-semibold text-fg-3">{k + 1}</span>
                  <span className="min-w-0 grow basis-32 text-[13.5px] font-medium break-words" translate="no">
                    {d.name}
                  </span>
                  <Chip>{tr('{0}% a year').replace('{0}', fmtNum(d.rate))}</Chip>
                  <span className="ml-auto text-[13px] tabular-nums">
                    <span className="font-semibold">{monthLabel(when.year, when.month, true)}</span>
                    <span className="ml-2 text-fg-3">{tr('month {0}').replace('{0}', fmtNum(c.month))}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
      {pts.length > 1 && (
        <div className="mt-5">
          <div className="mb-1 aui-h4">{tr('What is owed')}</div>
          <XYChart kind="line" x={pts.map((r) => labelOf(r.n))} series={series} prefix={sign} min={0} height={210} />
        </div>
      )}
      {plan.rows.length > 1 && (
        <div className="mt-3">
          <button type="button" onClick={() => setTable((t) => !t)} className="inline-flex min-h-6 items-center gap-1 text-[12.5px] font-medium text-fg-3 transition-colors hover:text-fg">
            {table ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
            {table ? tr('Show only the first months') : tr('Month by month')}
          </button>
          <div className="mt-2 max-h-72 overflow-auto rounded-lg border border-line">
            <table className="w-full border-collapse text-[12.5px] tabular-nums">
              <thead className="sticky top-0 z-10 bg-bg-1">
                <tr>
                  <th className="sticky left-0 bg-bg-1 px-2.5 py-1.5 text-left font-medium text-fg-3">{tr('Month')}</th>
                  <th className="px-2.5 py-1.5 text-right font-medium text-fg-3">{tr('Paid')}</th>
                  <th className="px-2.5 py-1.5 text-right font-medium text-fg-3">{tr('Interest')}</th>
                  <th className="px-2.5 py-1.5 text-right font-medium text-fg-3">{tr('Owed')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const d = dateOf(r.n);
                  return (
                    <tr key={r.n} className="border-t border-line/70">
                      <td className="sticky left-0 bg-panel px-2.5 py-1 text-fg-2">
                        <div className="whitespace-nowrap">{monthLabel(d.year, d.month)}</div>
                        {r.target >= 0 && strategy !== 'minimum' && (
                          <div className="max-w-[11rem] break-words text-[11px] text-fg-3" translate="no">
                            → {debts[r.target].name}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-1 text-right">{money(r.paid, cur)}</td>
                      <td className="px-2.5 py-1 text-right">{money(r.interest, cur)}</td>
                      <td className={cx('px-2.5 py-1 text-right font-medium', r.total <= 0 && 'text-ok')}>{money(r.total, cur, true)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}

export const DEBT_UIS: Record<string, AnswerUiView> = {
  'debt-payoff': DebtPayoff,
};
