// The paycheck view: gross pay to take-home, each deduction, the rates, per year, month, two weeks, week, day or hour.
import { useMemo } from 'react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Card, Chip, fmtNum, Head, isObj, Md, num, Seg, seriesColor, str, textOf, useKept, type AnswerUiView, type Data } from '../kit';
import { money, Tile } from './money-kit';
import { DEFAULT_HOURS, inPeriod, payOf, payPeriodOf, PAY_PERIODS, toYearly, type Hours, type PayPeriod, type Raw } from './paycheck-math';

const LABEL: Record<PayPeriod, () => string> = {
  year: () => tr('Year'),
  month: () => tr('Month'),
  fortnight: () => tr('2 weeks'),
  week: () => tr('Week'),
  day: () => tr('Day'),
  hour: () => tr('Hour'),
};
const AMOUNT_OF: Record<PayPeriod, () => string> = {
  year: () => tr('a year'),
  month: () => tr('a month'),
  fortnight: () => tr('every two weeks'),
  week: () => tr('a week'),
  day: () => tr('a day'),
  hour: () => tr('an hour'),
};

function readRaw(v: unknown, per: PayPeriod, h: Hours): Raw[] {
  return arr(v)
    .filter(isObj)
    .map((x) => {
      const a = num(x.amount ?? x.value ?? x.yearly);
      return { name: textOf(x, 'name', 'label', 'title'), amount: a === null ? null : toYearly(a, per, h), percent: num(x.percent ?? x.pct ?? x.rate), kind: str(x.kind ?? x.type), note: str(x.note) };
    });
}

export function Paycheck({ data }: { data: Data }) {
  const cur = str(data.currency) || 'USD';
  const h: Hours = {
    perWeek: num(data.hours_per_week ?? data.hours) ?? DEFAULT_HOURS.perWeek,
    daysPerWeek: num(data.days_per_week) ?? DEFAULT_HOURS.daysPerWeek,
    weeks: num(data.weeks_per_year ?? data.weeks) ?? DEFAULT_HOURS.weeks,
  };
  const per = payPeriodOf(data.per ?? data.gross_period ?? data.period_of);
  const gross = toYearly(num(data.gross ?? data.gross_pay ?? data.salary) ?? 0, per, h);
  const pay = useMemo(() => payOf(gross, readRaw(data.deductions ?? data.taxes, per, h), readRaw(data.employer ?? data.employer_costs, per, h)), [data.deductions, data.taxes, data.employer, data.employer_costs, gross, per, h.perWeek, h.daysPerWeek, h.weeks]);
  const [mine, setMine] = useKept<PayPeriod | null>('period', null);
  const view: PayPeriod = mine ?? (PAY_PERIODS.includes(payPeriodOf(data.show)) && str(data.show) ? payPeriodOf(data.show) : 'month');
  const marginal = num(data.marginal_rate ?? data.marginal);
  if (!(gross > 0)) return <Card>{str(data.title) ? <Head title={data.title} /> : null}</Card>;
  const at = (yearly: number) => inPeriod(yearly, view, h);
  const m = (yearly: number) => money(at(yearly), cur, view !== 'day' && view !== 'hour');
  const rows = pay.items.map((it, i) => ({ ...it, color: seriesColor(i + 1) }));
  const netColor = seriesColor(0);

  return (
    <Card>
      <Head title={data.title} sub={data.employer_name} />
      <Seg size="sm" className="mb-4" options={PAY_PERIODS.map((p) => ({ value: p, label: LABEL[p]() }))} value={view} onChange={setMine} />
      <div className="grid grid-cols-2 gap-2 @xl:grid-cols-4">
        <div className="col-span-2">
          <Tile big tone="good" label={tr('Take-home pay')} value={m(pay.net)} sub={`${AMOUNT_OF[view]()} · ${tr('of {0} gross').replace('{0}', m(pay.gross))}`} />
        </div>
        <Tile label={tr('Effective rate')} value={`${fmtNum(pay.effective * 100, { maximumFractionDigits: 1 })}%`} sub={tr('of your gross goes to deductions')} />
        <Tile label={tr('Marginal rate')} value={marginal !== null ? `${fmtNum(marginal, { maximumFractionDigits: 1 })}%` : '—'} sub={marginal !== null ? tr('on your next {0} earned').replace('{0}', money(100, cur, true)) : tr('not given')} />
      </div>

      <div className="mt-5">
        <div className="mb-1.5 aui-h4">{tr('From gross to take-home')}</div>
        <div className="flex h-5 w-full overflow-hidden rounded-md bg-bg-2" role="img" aria-label={[...rows.map((r) => `${r.name} ${m(r.amount)}`), `${tr('Take-home pay')} ${m(pay.net)}`].join(', ')}>
          {rows.map((r) => (
            <span key={r.name} style={{ width: `${Math.max(0, (r.amount / pay.gross) * 100)}%`, background: r.color }} className="h-full border-r border-panel" />
          ))}
          <span style={{ width: `${(pay.net / pay.gross) * 100}%`, background: netColor }} className="h-full" />
        </div>
        <ul className="m-0 mt-3 list-none space-y-1 p-0">
          <li className="flex items-baseline gap-2 border-b border-line pb-1.5 text-[13.5px] font-semibold">
            <span className="min-w-0 grow">{tr('Gross pay')}</span>
            <span className="tabular-nums">{m(pay.gross)}</span>
            <span className="w-12 shrink-0 text-right text-[12px] font-normal text-fg-3 tabular-nums">100%</span>
          </li>
          {rows.map((r) => (
            <li key={r.name} className="flex items-baseline gap-2 text-[13px]">
              <span className="mt-1 inline-block h-2.5 w-2.5 shrink-0 self-start rounded-[3px]" style={{ background: r.color }} />
              <span className="min-w-0 grow break-words text-fg-2">
                <span translate="no">{r.name}</span>
                {r.note && <span className="block text-[12px] text-fg-3" translate="no">{r.note}</span>}
              </span>
              <span className="shrink-0 tabular-nums">−{m(r.amount)}</span>
              <span className="w-12 shrink-0 text-right text-[12px] text-fg-3 tabular-nums">{fmtNum(r.share * 100, { maximumFractionDigits: 1 })}%</span>
            </li>
          ))}
          <li className="flex items-baseline gap-2 border-t border-line pt-1.5 text-[13.5px] font-semibold">
            <span className="mt-1 inline-block h-2.5 w-2.5 shrink-0 self-start rounded-[3px]" style={{ background: netColor }} />
            <span className="min-w-0 grow">{tr('Take-home pay')}</span>
            <span className="tabular-nums">{m(pay.net)}</span>
            <span className="w-12 shrink-0 text-right text-[12px] font-normal text-fg-3 tabular-nums">{fmtNum((pay.net / pay.gross) * 100, { maximumFractionDigits: 1 })}%</span>
          </li>
        </ul>
      </div>

      {pay.employer.length > 0 && (
        <div className="mt-5 rounded-xl border border-line px-3 py-2.5">
          <div className="mb-1 aui-h4">{tr('The employer pays on top')}</div>
          <ul className="m-0 list-none space-y-0.5 p-0">
            {pay.employer.map((r) => (
              <li key={r.name} className="flex items-baseline gap-2 text-[13px]">
                <span className="min-w-0 grow break-words text-fg-2" translate="no">
                  {r.name}
                </span>
                <span className="shrink-0 tabular-nums">+{m(r.amount)}</span>
              </li>
            ))}
            <li className={cx('flex items-baseline gap-2 pt-1 text-[13px] font-semibold')}>
              <span className="min-w-0 grow">{tr('Total cost of the job to the employer')}</span>
              <span className="shrink-0 tabular-nums">{m(pay.employerCost)}</span>
            </li>
          </ul>
        </div>
      )}

      {(view === 'hour' || view === 'day' || view === 'fortnight' || view === 'week') && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Chip>{tr('{0} hours a week').replace('{0}', fmtNum(h.perWeek))}</Chip>
          {view === 'day' && <Chip>{tr('{0} days a week').replace('{0}', fmtNum(h.daysPerWeek))}</Chip>}
          <Chip>{tr('{0} weeks a year').replace('{0}', fmtNum(h.weeks))}</Chip>
        </div>
      )}
      {str(data.assumptions ?? data.note) && (
        <div className="mt-3 rounded-lg bg-bg-1 px-3 py-2">
          <div className="mb-0.5 text-[12px] font-semibold text-fg-3">{tr('What was assumed')}</div>
          <Md text={data.assumptions ?? data.note} className="text-[13px] text-fg-2" />
        </div>
      )}
    </Card>
  );
}

export const PAY_UIS: Record<string, AnswerUiView> = {
  paycheck: Paycheck,
};
