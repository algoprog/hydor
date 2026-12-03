// The answer UI unit-price (shared/answer-ui/shopping.ts has what it takes); registered with the others in shopping.tsx.
import { Check } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Card, Chip, fmtMoney, fmtNum, Head, isObj, Md, NameLink, num, Seg, str, textOf, useKept, type AnswerUiView, type Data } from '../kit';
import { costFor, defaultPer, packBase, parseDeal, parseSize, perBase, perUnitsFor, rank, sizeOf, type Dim, type Offer, type PerUnit } from './unit-price-math';

interface Row extends Offer {
  name: string;
  store: string;
  url: string;
  note: string;
  dealText: string;
  sizeText: string;
  group: string;
}

const money = (n: number, currency: string, digits = 2) => fmtMoney(n, currency, { minimumFractionDigits: digits, maximumFractionDigits: digits });
/** A price per unit with enough digits that a tiny one does not round to nothing. */
const unitMoney = (n: number, currency: string) => money(n, currency, n < 0.1 ? 3 : 2);

const DIM_NAME: Record<Dim, () => string> = { mass: () => tr('By weight'), volume: () => tr('By volume'), length: () => tr('By length'), count: () => tr('By count') };

/** Units to type an amount in, by kind of unit. */
const NEED_UNITS: Record<Exclude<Dim, 'count'>, string[]> = { mass: ['g', 'kg', 'oz', 'lb'], volume: ['ml', 'l', 'fl oz', 'gal'], length: ['cm', 'm', 'ft'] };

function perLabel(per: PerUnit, thing: string): string {
  if (per.dim === 'count') return per.base === 1 ? thing || tr('item') : `${per.base} ${thing ? `${thing}s` : tr('items')}`;
  return per.label;
}

function Group({ gk, dim, thing, rows, currency, need0 }: { gk: string; dim: Dim; thing: string; rows: Row[]; currency: string; need0?: { amount: string; unit: string } }) {
  const ranked = rank(rows);
  const best = ranked[0];
  const imperial = rows.filter((r) => r.size.imperial).length > rows.length / 2;
  const [perKey, setPerKey] = useKept<string>(`per:${gk}`, defaultPer(dim, imperial, best.perBase).key);
  const choices = perUnitsFor(dim);
  const per = choices.find((p) => p.key === perKey) ?? defaultPer(dim, imperial, best.perBase);
  const [need, setNeed] = useKept<{ amount: string; unit: string }>(`need:${gk}`, need0 ?? { amount: '', unit: dim === 'count' ? thing || 'count' : (imperial ? { mass: 'lb', volume: 'fl oz', length: 'ft' }[dim] : { mass: 'kg', volume: 'l', length: 'm' }[dim]) });
  const amount = num(need.amount.replace(',', '.'));
  const needSize = amount && amount > 0 ? sizeOf(amount, dim === 'count' ? thing || 'count' : need.unit) : null;
  const needBase = needSize && needSize.dim === dim ? needSize.base : null;
  const costs = needBase ? rows.map((r) => costFor(r, needBase)) : null;
  let cheapestFor = -1;
  if (costs) costs.forEach((c, i) => (cheapestFor < 0 || c.cost < costs[cheapestFor].cost - 1e-9 || (Math.abs(c.cost - costs[cheapestFor].cost) < 1e-9 && c.leftover < costs[cheapestFor].leftover) ? (cheapestFor = i) : null));
  const ppu = (r: Row) => perBase(r) * per.base;
  const widest = Math.max(...ranked.map((x) => x.perBase));
  const label = perLabel(per, thing);
  const sameBest = best && ranked.filter((x) => Math.abs(x.perBase - best.perBase) < 1e-12).length;
  return (
    <div className="mb-4 last:mb-0">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h4 className="aui-h4">{dim === 'count' ? (thing ? tr('Per {0}').replace('{0}', thing) : DIM_NAME.count()) : DIM_NAME[dim]()}</h4>
        {choices.length > 1 && <Seg size="sm" value={per.key} onChange={setPerKey} options={choices.map((c) => ({ value: c.key, label: <span className="inline-block min-w-3 text-center">{perLabel(c, thing)}</span> }))} />}
      </div>
      <ul className="m-0 list-none space-y-2 p-0">
        {ranked.map((x, rank_) => {
          const r = rows[x.index];
          const isBest = Math.abs(x.perBase - best.perBase) < 1e-12;
          const c = costs?.[x.index];
          return (
            <li key={x.index} className={cx('rounded-xl border px-3 py-2.5', isBest ? 'border-ok/50 bg-ok/5' : 'border-line')}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <div className="min-w-0 grow basis-40">
                  <div className="font-medium break-words" translate="no">
                    {r.url ? <NameLink url={r.url}>{r.name}</NameLink> : r.name}
                  </div>
                  <div className="text-[12px] text-fg-3" translate="no">
                    {[r.store, r.sizeText].filter(Boolean).join(' · ')}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-[17px] leading-tight font-semibold tabular-nums">
                    {unitMoney(ppu(r), currency)}
                    <span className="ml-1 text-[12px] font-normal text-fg-3">{`/ ${label}`}</span>
                  </div>
                </div>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-bg-3" aria-hidden>
                <span className="block h-full rounded-full" style={{ width: `${Math.max(6, (x.perBase / widest) * 100)}%`, background: isBest ? 'var(--ok)' : 'var(--fg-3)', opacity: isBest ? 0.8 : 0.45 }} />
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px]">
                <span className="tabular-nums text-fg-2">{money(r.price, currency)}</span>
                {r.dealText && <Chip tone="info"><span translate="no">{r.dealText}</span></Chip>}
                {isBest ? (
                  <Chip tone="good">
                    <Check size={11} strokeWidth={2.5} />
                    {sameBest && sameBest > 1 ? tr('Cheapest (tied)') : tr('Cheapest per unit')}
                  </Chip>
                ) : (
                  <span className="font-medium tabular-nums text-fg-2">{tr('{0} more per unit').replace('{0}', `+${fmtNum(Math.round(x.moreThanBest * 100))}%`)}</span>
                )}
                {costs && cheapestFor === x.index && (
                  <Chip tone="accent">
                    <Check size={11} strokeWidth={2.5} />
                    {tr('Cheapest for this amount')}
                  </Chip>
                )}
                {rank_ === 0 && r.note && <span className="text-fg-3" translate="no">{r.note}</span>}
                {rank_ > 0 && r.note && <span className="text-fg-3" translate="no">{r.note}</span>}
              </div>
              {c && (
                <div className="mt-1.5 rounded-lg bg-bg-1 px-2.5 py-1.5 text-[12.5px] tabular-nums">
                  <span className="font-semibold">{money(c.cost, currency)}</span>
                  <span className="text-fg-3">{` · ${c.packs === 1 ? tr('1 pack') : tr('{0} packs').replace('{0}', String(c.packs))}`}</span>
                  {c.leftover > packBase(r) * 0.005 && <span className="text-fg-3">{` · ${tr('{0} left over').replace('{0}', leftText(c.leftover, dim, per, thing))}`}</span>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="mt-3 rounded-xl bg-bg-1 px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <label htmlFor={`need-${gk}`} className="text-[13px] font-medium">
            {tr('How much do you need?')}
          </label>
          <span className="inline-flex items-center gap-1.5">
            <input
              id={`need-${gk}`}
              value={need.amount}
              inputMode="decimal"
              placeholder="0"
              onChange={(e) => setNeed((n) => ({ ...n, amount: e.target.value }))}
              className="h-9 w-24 rounded-lg border border-line bg-panel px-2.5 text-[15px] font-semibold tabular-nums"
            />
            {dim === 'count' ? (
              <span className="text-[13px] text-fg-3" translate="no">
                {thing ? `${thing}s` : tr('items')}
              </span>
            ) : (
              <select aria-label={tr('Unit')} value={need.unit} onChange={(e) => setNeed((n) => ({ ...n, unit: e.target.value }))} className="h-9 rounded-lg border border-line bg-panel px-2 text-[14px]">
                {NEED_UNITS[dim].map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            )}
          </span>
        </div>
        <div className="mt-1 text-[12px] text-fg-3">{needBase ? tr('What it costs to buy at least that much, in whole packs.') : tr('Type an amount to see what it costs each way, in whole packs.')}</div>
      </div>
    </div>
  );
}

/** What is left over, in the unit the price is shown in, or in the pack's own: "0.5 l". */
function leftText(base: number, dim: Dim, per: PerUnit, thing: string): string {
  if (dim === 'count') return `${fmtNum(Math.round(base * 10) / 10)} ${thing ? `${thing}s` : tr('items')}`;
  const v = base / per.base;
  const unit = per.label;
  return `${fmtNum(Math.round(v * 100) / 100)} ${unit}`;
}

function UnitPrice({ data }: { data: Data }) {
  const currency = str(data.currency);
  const rows: Row[] = arr(data.offers ?? data.items ?? data.options)
    .map((x): Row | null => {
      if (!isObj(x)) return null;
      const price = num(x.price);
      const parsed = parseSize(x.size ?? x.amount ?? x.quantity, x.unit, x.packs ?? x.count);
      if (price === null || price <= 0 || !parsed) return null;
      const name = textOf(x, 'name', 'title', 'item') || str(x.store) || tr('Option');
      const deal = parseDeal(x.deal ?? x.offer ?? x.promo);
      const sizeStr = typeof x.size === 'string' ? x.size.trim() : `${fmtNum(num(x.size) ?? 0)}${str(x.unit) ? ` ${str(x.unit)}` : ''}`;
      const sizeText = parsed.packs > 1 && !/[x×*]/i.test(sizeStr) ? `${parsed.packs} × ${sizeStr}` : sizeStr;
      const group = parsed.size.dim === 'count' ? `count:${parsed.size.thing}` : parsed.size.dim;
      return { name, store: str(x.store), url: str(x.url ?? x.link), note: str(x.note), dealText: deal ? str(x.deal ?? x.offer ?? x.promo) : '', sizeText, price, size: parsed.size, packs: parsed.packs, deal, group };
    })
    .filter((x): x is Row => x !== null);
  const groups: { key: string; dim: Dim; thing: string; rows: Row[] }[] = [];
  for (const r of rows) {
    let g = groups.find((x) => x.key === r.group);
    if (!g) groups.push((g = { key: r.group, dim: r.size.dim, thing: r.size.thing, rows: [] }));
    g.rows.push(r);
  }
  const need0 = isObj(data.need) ? { amount: str(data.need.amount ?? data.need.quantity), unit: str(data.need.unit) } : undefined;
  const needGroup = need0 ? groups.find((g) => g.dim !== 'count' ? sizeOf(1, need0.unit)?.dim === g.dim : (sizeOf(1, need0.unit)?.thing ?? '#') === g.thing && sizeOf(1, need0.unit)?.dim === 'count') ?? (groups.length === 1 ? groups[0] : undefined) : undefined;
  return (
    <Card>
      <Head title={data.title} sub={data.product} />
      {groups.map((g) => (
        <Group key={g.key} gk={g.key} dim={g.dim} thing={g.thing} rows={g.rows} currency={currency} need0={needGroup === g && need0 && need0.amount ? need0 : undefined} />
      ))}
      {groups.length > 1 && <div className="mb-2 text-[12px] text-fg-3">{tr('These sizes are in different kinds of unit (weight, volume, count), so they cannot be compared with each other.')}</div>}
      {str(data.note) && <Md text={data.note} className="mt-1 text-[12.5px] text-fg-3" />}
    </Card>
  );
}

export const SHOPPING_UNIT_PRICE_UIS: Record<string, AnswerUiView> = {
  'unit-price': UnitPrice,
};
