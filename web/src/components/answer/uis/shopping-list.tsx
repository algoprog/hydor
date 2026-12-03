// The answer UI shopping-list (shared/answer-ui/shopping.ts has what it takes); registered with the others in shopping.tsx.
import { useState } from 'react';
import { Eye, EyeOff, RotateCcw } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Copy, fmtMoney, fmtNum, Head, isObj, Md, NameLink, num, Section, Seg, str, textOf, TONE, useKept, yes, type AnswerUiView, type Data } from '../kit';
import { groupBy, listText, qtyOf, totalsOf, type ShopLine } from './shopping-math';

interface Row extends ShopLine {
  key: string;
  url: string;
}

const money = (n: number, currency: string) => fmtMoney(n, currency, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function ShoppingList({ data, done }: { data: Data; done: boolean }) {
  const currency = str(data.currency);
  const [got, setGot] = useKept<Record<string, boolean>>('got', {});
  const [hide, setHide] = useKept<boolean>('hide', false);
  const base: Row[] = arr(data.items ?? data.lines ?? data.list)
    .map((x, i): Row | null => {
      const o = isObj(x) ? x : { name: str(x) };
      const name = textOf(o, 'name', 'item', 'title', 'text');
      if (!name) return null;
      return { key: `${i}:${name}`, name, qty: qtyOf(o.qty ?? o.quantity ?? o.amount), unit: str(o.unit), price: num(o.price), section: str(o.section ?? o.aisle ?? o.category), store: str(o.store ?? o.shop), recipe: str(o.recipe ?? o.for), note: str(o.note), got: yes(o.got ?? o.done ?? o.checked), url: str(o.url ?? o.link) };
    })
    .filter((x): x is Row => x !== null);
  const rows = base.map((r) => ({ ...r, got: got[r.key] ?? r.got }));
  const sections = new Set(rows.map((r) => r.section).filter(Boolean));
  const stores = new Set(rows.map((r) => r.store).filter(Boolean));
  const both = sections.size > 0 && stores.size > 0 && (sections.size > 1 || stores.size > 1);
  const preferred: 'section' | 'store' = /^store|shop/i.test(str(data.groupBy ?? data.group_by)) ? 'store' : /^section|aisle/i.test(str(data.groupBy ?? data.group_by)) ? 'section' : sections.size === 0 && stores.size > 0 ? 'store' : 'section';
  const [by, setBy] = useState<'section' | 'store'>(preferred);
  const group: 'section' | 'store' = !both ? (sections.size === 0 && stores.size > 0 ? 'store' : 'section') : by;
  const recipes = [...new Set(rows.map((r) => r.recipe).filter(Boolean))];
  const [recipe, setRecipe] = useState('');
  const picked = recipe && recipes.includes(recipe) ? recipe : '';
  const visible = rows.filter((r) => (!picked || r.recipe === picked) && !(hide && r.got));
  const groups = groupBy(visible, group, tr('Other'));
  const all = totalsOf(rows.filter((r) => !picked || r.recipe === picked));
  const say = (n: number) => money(n, currency);
  const text = () => listText(str(data.title), groupBy(rows, group, tr('Other')), say);
  const tick = (r: Row) => setGot((x) => ({ ...x, [r.key]: !r.got }));
  const priceless = all.lines - all.priced;
  return (
    <Card>
      <Head
        title={data.title}
        aside={
          done && rows.length > 0 ? (
            <span className="flex items-center gap-0.5">
              {Object.keys(got).length > 0 && <Btn title={tr('Reset')} icon={<RotateCcw size={14} />} onClick={() => setGot({})} />}
              {all.gotLines > 0 && <Btn title={hide ? tr('Show bought items') : tr('Hide bought items')} icon={hide ? <Eye size={14} /> : <EyeOff size={14} />} onClick={() => setHide(!hide)} />}
              <Copy text={text} label={tr('Copy as text')} />
            </span>
          ) : undefined
        }
      />
      {(both || recipes.length > 1) && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {both && (
            <Seg
              size="sm"
              value={group}
              onChange={setBy}
              options={[
                { value: 'section', label: tr('By section') },
                { value: 'store', label: tr('By store') },
              ]}
            />
          )}
          {recipes.length > 1 && (
            <div className="flex min-w-0 flex-wrap gap-1.5">
              {['', ...recipes].map((r) => (
                <button key={r || 'all'} type="button" aria-pressed={picked === r} onClick={() => setRecipe(r)} className={cx('inline-flex min-h-6 items-center rounded-full border px-2.5 text-[12px] font-medium', picked === r ? 'border-accent/50 bg-accent-soft text-accent' : 'border-line text-fg-3 hover:bg-bg-2')}>
                  {r ? <span translate="no">{r}</span> : tr('All')}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
      {all.lines > 0 && (
        <div className="mb-4 grid grid-cols-3 gap-2 text-center @sm:gap-3">
          {(
            [
              [tr('Left to buy'), all.left, 'text-fg'],
              [tr('In the basket'), all.got, 'text-ok'],
              [tr('Total'), all.all, 'text-fg-2'],
            ] as const
          ).map(([label, v, cls]) => (
            <div key={label} className="min-w-0 rounded-xl bg-bg-1 px-2 py-2">
              <div className="text-[11.5px] leading-tight text-fg-3">{label}</div>
              <div className={cx('text-[15px] font-semibold tabular-nums @sm:text-[17px]', cls)}>{all.priced ? say(v) : '–'}</div>
            </div>
          ))}
          <div className="col-span-3 text-left text-[12px] text-fg-3 tabular-nums">
            {tr('{0} of {1} items').replace('{0}', String(all.gotLines)).replace('{1}', String(all.lines))}
            {priceless > 0 && all.priced > 0 && ` · ${tr('{0} without a price are not counted').replace('{0}', String(priceless))}`}
          </div>
        </div>
      )}
      <div className="grid gap-x-6 gap-y-4 @2xl:grid-cols-2">
        {groups.map((g, gi) => {
          const t = totalsOf(g.lines);
          return (
            <Section key={gi} title={<span translate="no">{g.name}</span>} aside={<span className="text-[11.5px] text-fg-3 tabular-nums">{t.priced ? `${say(t.all)} · ` : ''}{`${t.gotLines}/${t.lines}`}</span>}>
              <ul className="m-0 list-none space-y-0.5 p-0">
                {g.lines.map((r) => (
                  <li key={r.key}>
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-md px-1 py-1.5 text-[13.5px] hover:bg-bg-1">
                      <input type="checkbox" checked={r.got} disabled={!done} onChange={() => tick(r)} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]" />
                      <span className="min-w-0 grow basis-32">
                        <span className={cx(r.got && 'text-fg-3 line-through decoration-line-2')} translate="no">
                          {r.qty !== null && <span className="mr-1 font-semibold tabular-nums">{r.unit ? `${fmtNum(r.qty, { maximumFractionDigits: 2 })} ${r.unit}` : `${fmtNum(r.qty, { maximumFractionDigits: 2 })} ×`}</span>}
                          {r.url ? <NameLink url={r.url}>{r.name}</NameLink> : r.name}
                        </span>
                        {(r.note || (r.recipe && !picked) || (group === 'section' && r.store && stores.size > 1) || (group === 'store' && r.section && sections.size > 1)) && (
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-fg-3">
                            {r.note && <Md text={r.note} inline />}
                            {group === 'section' && r.store && stores.size > 1 && <span translate="no">{r.store}</span>}
                            {group === 'store' && r.section && sections.size > 1 && <span translate="no">{r.section}</span>}
                            {r.recipe && !picked && (
                              <span className={cx('max-w-full rounded-full px-2 py-0.5 text-[11px] leading-[1.35] font-medium break-words', TONE.info)} translate="no">
                                {r.recipe}
                              </span>
                            )}
                          </span>
                        )}
                      </span>
                      {r.price !== null && <span className={cx('shrink-0 text-[13px] tabular-nums', r.got ? 'text-fg-3' : 'font-medium')}>{say(r.price)}</span>}
                    </label>
                  </li>
                ))}
              </ul>
            </Section>
          );
        })}
      </div>
      {groups.length === 0 && rows.length > 0 && <div className="rounded-xl bg-bg-1 px-3 py-3 text-[13px] text-fg-3">{tr('Everything is in the basket.')}</div>}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[12.5px] text-fg-3" />}
    </Card>
  );
}

export const SHOPPING_LIST_UIS: Record<string, AnswerUiView> = {
  'shopping-list': ShoppingList,
};
