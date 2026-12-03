// The retirement view: the sum needed, when it is reached, the portfolio growing then drawn down, and the coast number.
import { useMemo } from 'react';
import { Check, Circle } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { XYChart } from '../charts';
import { Card, Chip, fmtNum, Head, Md, num, str, useKept, type AnswerUiView, type Data } from '../kit';
import { currencySign, niceStep, SliderRow } from './data';
import { money, niceCeil, Tile } from './money-kit';
import { plan, type Inputs } from './retire-math';

const yearsWords = (y: number) => {
  const total = Math.round(y * 12);
  const yy = Math.floor(total / 12);
  const mm = total % 12;
  const a = yy === 1 ? tr('1 year') : yy ? tr('{0} years').replace('{0}', fmtNum(yy)) : '';
  const b = mm === 1 ? tr('1 month') : mm ? tr('{0} months').replace('{0}', fmtNum(mm)) : '';
  return [a, b].filter(Boolean).join(' ') || tr('now');
};

const MILESTONES: Record<string, () => string> = {
  '25': () => tr('A quarter of the sum'),
  '50': () => tr('Half of the sum'),
  '75': () => tr('Three quarters of the sum'),
  coast: () => tr('Coast: enough without saving more'),
  full: () => tr('The full sum'),
};

export function Retirement({ data, done }: { data: Data; done: boolean }) {
  const cur = str(data.currency) || 'USD';
  const sign = currencySign(cur);
  const ageGiven = num(data.age);
  const init = {
    savings: num(data.savings ?? data.saved ?? data.portfolio) ?? 0,
    saving: num(data.saving ?? data.saving_per_year ?? data.contribution ?? data.yearly_saving) ?? 0,
    spending: num(data.spending ?? data.annual_spending ?? data.expenses) ?? 0,
    ret: num(data.return ?? data.real_return ?? data.rate) ?? 5,
    rate: num(data.withdrawal_rate ?? data.withdrawal) ?? 4,
    retireAge: num(data.retire_age ?? data.retirement_age),
  };
  const [mine, setMine] = useKept<Partial<typeof init>>('retire', {});
  const v = { ...init, ...mine };
  const set = (k: keyof typeof init) => (n: number) => done && setMine((m) => ({ ...m, [k]: n }));
  const age = ageGiven ?? 35;
  const endAge = num(data.end_age ?? data.life_expectancy) ?? 95;
  const other = num(data.other_income ?? data.pension ?? data.state_pension) ?? 0;
  const inputs: Inputs = { age, savings: v.savings, saving: v.saving, ret: v.ret, spending: v.spending, otherIncome: other, rate: v.rate, retireAge: v.retireAge, endAge: Math.max(endAge, age + 1) };
  const p = useMemo(() => plan(inputs), [age, v.savings, v.saving, v.ret, v.spending, other, v.rate, v.retireAge, endAge]);
  if (!(init.spending > 0) && !(v.spending > 0)) return <Card>{str(data.title) ? <Head title={data.title} /> : null}</Card>;

  const sMax = niceCeil(Math.max(init.savings * 3, 100000));
  const cMax = niceCeil(Math.max(init.saving * 3, 10000));
  const xMax = niceCeil(Math.max(init.spending * 2, 20000));
  const yearly = p.points.filter((x) => Number.isInteger(x.year));
  const label = (a: number) => String(Math.round(a));
  const retireAge = p.retireAge;
  const marks = retireAge !== null ? [{ x: label(Math.ceil(retireAge - 1e-9)), label: tr('Retire') }] : [];
  const reached = p.reachMonths !== null;
  const lasts = p.depletedAge === null;

  return (
    <Card>
      <Head title={data.title} />
      <div className="grid gap-x-8 gap-y-5 @xl:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <SliderRow label={tr('Saved so far')} value={v.savings} min={0} max={Math.max(sMax, v.savings)} step={niceStep(sMax)} onChange={set('savings')} disabled={!done} box prefix={sign} />
          <SliderRow label={tr('Saved each year')} value={v.saving} min={0} max={Math.max(cMax, v.saving)} step={niceStep(cMax)} onChange={set('saving')} disabled={!done} box prefix={sign} />
          <SliderRow label={tr('Spending a year in retirement')} value={v.spending} min={0} max={Math.max(xMax, v.spending)} step={niceStep(xMax)} onChange={set('spending')} disabled={!done} box prefix={sign} />
          <SliderRow label={tr('Return after inflation')} value={v.ret} min={0} max={Math.max(12, Math.ceil(init.ret * 2))} step={0.1} onChange={set('ret')} disabled={!done} box unit="%" />
          <SliderRow label={tr('Withdrawal rate')} value={v.rate} min={1} max={8} step={0.1} onChange={set('rate')} disabled={!done} box unit="%" />
          {init.retireAge !== null && <SliderRow label={tr('Retire at age')} value={v.retireAge ?? init.retireAge} min={Math.min(age + 1, 95)} max={Math.max(80, Math.ceil(init.retireAge))} step={1} onChange={set('retireAge')} disabled={!done} box />}
          <div className="flex flex-wrap gap-1.5 text-[12.5px]">
            {ageGiven === null && <Chip tone="warn">{tr('Age {0} assumed').replace('{0}', String(age))}</Chip>}
            {other > 0 && <Chip>{tr('{0} a year of other income').replace('{0}', money(other, cur, true))}</Chip>}
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-2 content-start gap-2">
          <div className="col-span-2">
            <Tile big label={tr('The sum you need')} value={Number.isFinite(p.need) ? money(p.need, cur, true) : '—'} sub={Number.isFinite(p.need) && v.spending > other ? tr('{0} times your spending, at {1}% a year').replace('{0}', fmtNum(100 / v.rate, { maximumFractionDigits: 1 })).replace('{1}', fmtNum(v.rate)) : undefined} />
          </div>
          <Tile
            label={tr('You reach it at')}
            value={p.reachAge !== null ? tr('age {0}').replace('{0}', fmtNum(Math.floor(p.reachAge + 1e-9))) : tr('not in 100 years')}
            sub={p.reachMonths !== null ? (p.reachMonths === 0 ? tr('you are there already') : tr('in {0}').replace('{0}', yearsWords(p.reachMonths / 12))) : tr('Save more or spend less.')}
            tone={reached ? undefined : 'bad'}
          />
          <Tile
            label={tr('Money lasts')}
            value={lasts ? tr('to age {0}').replace('{0}', fmtNum(endAge)) : tr('until {0}').replace('{0}', fmtNum(Math.floor(p.depletedAge!)))}
            tone={lasts ? 'good' : 'bad'}
            sub={lasts ? tr('{0} left at the end').replace('{0}', money(p.endBalance, cur, true)) : tr('then it runs out: retire later or spend less')}
          />
        </div>
      </div>

      <div className="mt-4 rounded-xl bg-bg-1 px-3.5 py-3 text-[13px]">
        <span className="font-semibold">{tr('Coast number')} </span>
        <span className="font-semibold tabular-nums">{money(p.coast, cur, true)}</span>
        <span className="text-fg-3">
          {' · '}
          {tr('enough today to reach the sum by {0} with no more saving').replace('{0}', tr('age {0}').replace('{0}', fmtNum(p.coastAge)))}
          {'. '}
          {p.coastShare >= 1 ? tr('You have {0} of it: you could stop saving now.').replace('{0}', `${fmtNum(p.coastShare * 100, { maximumFractionDigits: 0 })}%`) : tr('You have {0} of it.').replace('{0}', `${fmtNum(p.coastShare * 100, { maximumFractionDigits: 0 })}%`)}
        </span>
      </div>

      {yearly.length > 1 && (
        <div className="mt-5">
          <div className="mb-1 aui-h4">{tr('The portfolio by age, in today’s money')}</div>
          <XYChart
            kind="line"
            x={yearly.map((x) => label(x.age))}
            series={[
              { name: tr('Portfolio'), values: yearly.map((x) => x.balance) },
              { name: tr('The sum you need'), values: yearly.map(() => (Number.isFinite(p.need) ? p.need : null)) },
            ]}
            prefix={sign}
            min={0}
            marks={marks}
            xLabel={ageGiven === null ? tr('Age (assumed)') : tr('Age')}
            height={230}
          />
        </div>
      )}

      <div className="mt-4">
        <div className="mb-1.5 aui-h4">{tr('Milestones')}</div>
        <ul className="m-0 list-none divide-y divide-line/70 rounded-xl border border-line p-0">
          {p.milestones.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-2 text-[13px]">
              {x.year === 0 ? <Check size={15} className="shrink-0 text-ok" /> : <Circle size={15} className={cx('shrink-0', x.year === null ? 'text-fg-3/50' : 'text-fg-3')} />}
              <span className="min-w-0 grow basis-40">{MILESTONES[x.id]()}</span>
              <span className="ml-auto tabular-nums">
                {x.year === null ? <span className="text-fg-3">{tr('not reached')}</span> : x.year === 0 ? <span className="font-medium text-ok">{tr('now')}</span> : (
                  <>
                    <span className="font-semibold">{tr('age {0}').replace('{0}', fmtNum(Math.floor((x.age ?? age) + 1e-9)))}</span>
                    <span className="ml-2 text-fg-3">{tr('in {0}').replace('{0}', yearsWords(x.year))}</span>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      </div>
      {str(data.note) && <Md text={data.note} className="mt-3 text-[13px] text-fg-2" />}
    </Card>
  );
}

export const RETIRE_UIS: Record<string, AnswerUiView> = {
  retirement: Retirement,
};
