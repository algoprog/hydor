// The job offers view: two to four offers compared by total pay over several years, year by year as stacked bars.
import { useMemo } from 'react';
import { Check } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Card, Chip, fmtNum, Head, isObj, Md, num, Seg, seriesColor, str, textOf, useKept, type AnswerUiView, type Data } from '../kit';
import { SliderRow } from './data';
import { money } from './money-kit';
import { adjust, best, PARTS, payByYear, sumPart, sumYears, type Offer, type Part } from './offers-math';

const PART_LABEL: Record<Part, () => string> = {
  base: () => tr('Base pay'),
  bonus: () => tr('Bonus'),
  signOn: () => tr('Sign-on'),
  equity: () => tr('Equity'),
  match: () => tr('Retirement match'),
  benefits: () => tr('Benefits'),
  relocation: () => tr('Relocation'),
};

function readOffers(v: unknown): (Offer & { city: string; note: string })[] {
  return arr(v)
    .filter(isObj)
    .map((x) => {
      const eq = isObj(x.equity) ? x.equity : null;
      const vest = str(eq?.vest ?? x.vest ?? 'monthly').toLowerCase();
      return {
        name: textOf(x, 'name', 'company', 'title') || tr('Offer'),
        base: num(x.base ?? x.salary ?? x.base_pay) ?? 0,
        bonusPct: num(x.bonus_pct ?? x.bonus) ?? 0,
        signOn: num(x.sign_on ?? x.signing ?? x.signing_bonus) ?? 0,
        equity: num(eq ? eq.value ?? eq.grant : x.equity ?? x.equity_grant ?? x.grant) ?? 0,
        vestYears: num(eq?.years ?? x.vest_years) ?? 4,
        cliffMonths: num(eq?.cliff_months ?? x.cliff_months ?? x.cliff) ?? 12,
        vest: (/year/.test(vest) ? 'yearly' : /quarter/.test(vest) ? 'quarterly' : 'monthly') as Offer['vest'],
        rsuPerYear: num(x.rsu_per_year ?? x.rsus ?? x.stock_per_year) ?? 0,
        matchPct: num(x.match_pct ?? x.match ?? x.retirement_match) ?? 0,
        benefits: num(x.benefits) ?? 0,
        relocation: num(x.relocation) ?? 0,
        raisePct: num(x.raise_pct ?? x.raise) ?? 0,
        col: num(x.col ?? x.cost_of_living),
        city: str(x.city ?? x.location),
        note: str(x.note),
      };
    })
    .filter((o) => o.base > 0 || o.equity > 0);
}

export function Offers({ data, done }: { data: Data; done: boolean }) {
  const cur = str(data.currency) || 'USD';
  const years = Math.max(1, Math.min(10, Math.round(num(data.years) ?? 4)));
  const offers = useMemo(() => readOffers(data.offers ?? data.items), [data.offers, data.items]);
  const [mine, setMine] = useKept<{ growth?: number; col?: boolean }>('offers', {});
  const growth = mine.growth ?? num(data.equity_growth ?? data.stock_growth) ?? 0;
  const hasCol = offers.some((o) => o.col !== null);
  const useCol = hasCol && (mine.col ?? false);
  const hasStock = offers.some((o) => o.equity > 0 || o.rsuPerYear > 0);
  const calc = useMemo(
    () =>
      offers.map((o) => {
        const ys = payByYear(o, years, growth / 100);
        return useCol ? adjust(ys, o.col) : ys;
      }),
    [offers, years, growth, useCol],
  );
  if (!offers.length) return <Card>{str(data.title) ? <Head title={data.title} /> : null}</Card>;
  const totals = calc.map(sumYears);
  const top = best(totals);
  const max = Math.max(...calc.flatMap((ys) => ys.map((y) => y.total)), 1);
  const used = PARTS.filter((p) => calc.some((ys) => sumPart(ys, p) > 0.5));
  const second = [...totals].sort((a, b) => b - a)[1];

  return (
    <Card>
      <Head title={data.title} />
      <div className="grid gap-x-8 gap-y-3 @xl:grid-cols-2">
        {hasStock && (
          <SliderRow label={tr('Share price after {0} years').replace('{0}', fmtNum(years))} value={growth} min={-50} max={200} step={5} onChange={(n) => done && setMine((m) => ({ ...m, growth: n }))} disabled={!done} text={`${growth > 0 ? '+' : growth < 0 ? '−' : ''}${fmtNum(Math.abs(growth))}%`} />
        )}
        {hasCol && (
          <div className="min-w-0 self-end">
            <Seg size="sm" options={[{ value: 'no', label: tr('Pay as offered') }, { value: 'yes', label: tr('For cost of living') }]} value={useCol ? 'yes' : 'no'} onChange={(v) => done && setMine((m) => ({ ...m, col: v === 'yes' }))} />
          </div>
        )}
      </div>
      {top >= 0 && offers.length > 1 && second !== undefined && (
        <p className="mt-3 mb-1 text-[13.5px]">
          <span className="font-semibold" translate="no">
            {offers[top].name}
          </span>{' '}
          {tr('pays the most: {0} over {1} years, {2} more than the next.').replace('{0}', money(totals[top], cur, true)).replace('{1}', fmtNum(years)).replace('{2}', money(totals[top] - second, cur, true))}
        </p>
      )}
      <div className="mt-2 mb-3 flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-fg-3">
        {used.map((p) => (
          <span key={p} className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-[3px]" style={{ background: seriesColor(PARTS.indexOf(p)) }} />
            {PART_LABEL[p]()}
          </span>
        ))}
      </div>
      <div className="grid gap-3 @2xl:grid-cols-2">
        {offers.map((o, k) => {
          const ys = calc[k];
          const isBest = k === top && offers.length > 1;
          return (
            <div key={k} className={cx('min-w-0 rounded-xl border px-3.5 py-3', isBest ? 'border-accent bg-accent-soft/40' : 'border-line')}>
              <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                <div className="min-w-0 grow basis-36">
                  <div className="text-[14.5px] leading-snug font-semibold break-words" translate="no">
                    {o.name}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {isBest && (
                      <Chip tone="good">
                        <Check size={12} strokeWidth={3} />
                        {tr('Best')}
                      </Chip>
                    )}
                    {o.city && <Chip>{o.city}</Chip>}
                    {useCol && o.col !== null && <Chip>{tr('cost of living {0}').replace('{0}', fmtNum(o.col))}</Chip>}
                  </div>
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <div className="text-[20px] leading-tight font-semibold tracking-tight tabular-nums">{money(totals[k], cur, true)}</div>
                <div className="text-[12px] text-fg-3">{tr('{0} a year on average').replace('{0}', money(totals[k] / years, cur, true))}</div>
              </div>
              <ul className="m-0 mt-2.5 list-none space-y-1 p-0">
                {ys.map((y) => (
                  <li key={y.year} className="flex items-center gap-2 text-[12px]">
                    <span className="w-12 shrink-0 text-fg-3">{tr('Year {0}').replace('{0}', String(y.year))}</span>
                    <span className="flex h-4 min-w-0 grow overflow-hidden rounded-[4px] bg-bg-2" role="img" aria-label={PARTS.filter((p) => y.parts[p] > 0.5).map((p) => `${PART_LABEL[p]()} ${money(y.parts[p], cur, true)}`).join(', ')}>
                      {PARTS.map((p, pi) => (y.parts[p] > 0.5 ? <span key={p} style={{ width: `${(y.parts[p] / max) * 100}%`, background: seriesColor(pi) }} className="h-full border-r border-panel" /> : null))}
                    </span>
                    <span className="w-[4.75rem] shrink-0 text-right font-medium tabular-nums">{money(y.total, cur, true)}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-fg-3">
                {PARTS.filter((p) => sumPart(ys, p) > 0.5).map((p) => (
                  <span key={p}>
                    {PART_LABEL[p]()} <span className="font-medium text-fg-2 tabular-nums">{money(sumPart(ys, p), cur, true)}</span>
                  </span>
                ))}
              </div>
              {o.note && <Md text={o.note} className="mt-2 text-[12.5px] text-fg-2" />}
            </div>
          );
        })}
      </div>
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}

export const OFFERS_UIS: Record<string, AnswerUiView> = {
  offers: Offers,
};
