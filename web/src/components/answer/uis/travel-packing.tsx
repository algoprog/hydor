// The answer UI packing-list (shared/answer-ui/travel.ts has what it takes); registered with the others in travel.tsx.
import { Check, Minus, Plus, RotateCcw, Weight } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Copy, fmtNum, Head, isObj, Md, Meter, num, Section, str, textOf, useKept, yes, type AnswerUiView, type Data } from '../kit';
import { gramsOf, inUnit, limitOf, packingText, quantityFor, shows, totalsOf, type Line } from './packing-math';

interface Entry extends Line {
  key: string;
  note: string;
  group: number;
  options: string[];
  given: boolean;
}

const norm = (s: string) => s.trim().toLowerCase();

function Packing({ data, done }: { data: Data; done: boolean }) {
  const days0 = Math.max(1, Math.min(60, Math.round(num(data.days ?? data.nights) ?? 7)));
  const [days, setDays] = useKept<number>('days', days0);
  const [ticks, setTicks] = useKept<Record<string, boolean>>('packed', {});
  const options = arr(data.options ?? data.activities ?? data.conditions)
    .map((o) => (isObj(o) ? o : { label: str(o) }))
    .map((o, i) => ({ id: str(o.id) || textOf(o, 'label', 'name') || String(i), label: textOf(o, 'label', 'name', 'id'), on: o.on === undefined ? true : yes(o.on) }))
    .filter((o) => o.label);
  const [off, setOff] = useKept<Record<string, boolean>>('options', Object.fromEntries(options.map((o) => [o.id, !o.on])));
  const on = new Set<string>();
  for (const o of options) if (!off[o.id]) (on.add(norm(o.id)), on.add(norm(o.label)));
  const known = new Set<string>(options.flatMap((o) => [norm(o.id), norm(o.label)]));
  const limit = limitOf(data.limit ?? data.luggageLimit ?? data.maxWeight);
  const groups = arr(data.groups ?? data.sections ?? data.categories).map((g, gi) => {
    const name = isObj(g) ? textOf(g, 'name', 'title', 'group') : '';
    const items = arr(isObj(g) ? g.items : []);
    const entries: Entry[] = [];
    items.forEach((x, ii) => {
      const o = isObj(x) ? x : { name: str(x) };
      const label = textOf(o, 'name', 'item', 'title', 'text');
      if (!label) return;
      const forOptions = arr(o.for ?? o.when ?? o.if).map((v) => norm(str(v))).filter(Boolean);
      // An item for options the card lists shows when any of them is on; one for an option it does not list always shows.
      const mine = forOptions.filter((f) => known.has(f));
      if (mine.length && !shows(mine, on)) return;
      const perDay = Math.max(0, num(o.perDay ?? o.per_day) ?? 0);
      const qty = Math.max(0, num(o.qty ?? o.quantity ?? o.count) ?? (perDay > 0 ? 0 : 1));
      const max = num(o.max ?? o.cap);
      const q = quantityFor({ qty, perDay, max: max !== null && max >= 1 ? max : null }, days);
      const key = `${gi}:${label}`;
      entries.push({ key, name: label, qty: q, grams: gramsOf(o.weight ?? o.grams), packed: !!(ticks[key] ?? yes(o.packed)), note: str(o.note), group: gi, options: forOptions, given: yes(o.packed) });
    });
    return { name, entries };
  });
  const lines = groups.flatMap((g) => g.entries);
  const t = totalsOf(lines);
  const over = limit ? t.grams - limit.grams : 0;
  const unit = limit?.unit ?? 'kg';
  const toggle = (e: Entry) => setTicks((x) => ({ ...x, [e.key]: !e.packed }));
  const text = () => packingText(str(data.title), days, groups.map((g) => ({ name: g.name, lines: g.entries.map((e) => ({ ...e, note: e.note })) })), (l) => (l as Entry).packed);
  const anyWeight = lines.some((l) => l.grams !== null);
  const changed = days !== days0 || Object.keys(ticks).length > 0 || options.some((o) => !!off[o.id] === o.on);
  return (
    <Card>
      <Head
        title={data.title}
        aside={
          done && lines.length > 0 ? (
            <span className="flex items-center gap-0.5">
              {changed && (
                <Btn
                  title={tr('Reset')}
                  icon={<RotateCcw size={14} />}
                  onClick={() => {
                    setTicks({});
                    setDays(days0);
                    setOff(Object.fromEntries(options.map((o) => [o.id, !o.on])));
                  }}
                />
              )}
              <Copy text={text} label={tr('Copy as text')} />
            </span>
          ) : undefined
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-medium">{tr('Trip length')}</span>
          <span className="inline-flex items-center rounded-lg border border-line">
            <button type="button" aria-label={tr('Fewer days')} disabled={days <= 1} onClick={() => setDays(Math.max(1, days - 1))} className="flex h-8 w-8 items-center justify-center rounded-l-lg text-fg-2 hover:bg-bg-2 disabled:opacity-40">
              <Minus size={14} />
            </button>
            <span className="min-w-[4.5rem] px-1 text-center text-[13px] font-semibold tabular-nums">{days === 1 ? tr('1 day') : tr('{0} days').replace('{0}', String(days))}</span>
            <button type="button" aria-label={tr('More days')} disabled={days >= 60} onClick={() => setDays(Math.min(60, days + 1))} className="flex h-8 w-8 items-center justify-center rounded-r-lg text-fg-2 hover:bg-bg-2 disabled:opacity-40">
              <Plus size={14} />
            </button>
          </span>
        </div>
        {options.length > 0 && (
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {options.map((o) => {
              const isOn = !off[o.id];
              return (
                <button
                  key={o.id}
                  type="button"
                  aria-pressed={isOn}
                  onClick={() => setOff((x) => ({ ...x, [o.id]: isOn }))}
                  className={cx('inline-flex min-h-7 items-center gap-1 rounded-full border px-2.5 text-[12.5px] font-medium transition-colors', isOn ? 'border-accent/50 bg-accent-soft text-accent' : 'border-line text-fg-3 hover:bg-bg-2')}
                >
                  {isOn && <Check size={12} strokeWidth={2.5} />}
                  <span translate="no">{o.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      {t.count > 0 && (
        <div className="mb-3 flex items-center gap-3">
          <Meter value={t.packed} max={t.count} tone={t.packed === t.count ? 'good' : undefined} className="flex-1" />
          <span className="text-[12px] whitespace-nowrap text-fg-3 tabular-nums">{tr('{0} of {1} packed').replace('{0}', String(t.packed)).replace('{1}', String(t.count))}</span>
        </div>
      )}
      {anyWeight && (
        <div className="mb-4 rounded-xl bg-bg-1 px-3 py-2.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <span className="flex items-center gap-1.5 text-[13px] font-medium">
              <Weight size={14} className="text-fg-3" />
              {tr('Weight')}
            </span>
            <span className="text-[13px] tabular-nums">
              <span className="font-semibold">{`${fmtNum(inUnit(t.grams, unit))} ${unit}`}</span>
              {limit && <span className="text-fg-3">{` / ${fmtNum(inUnit(limit.grams, unit))} ${unit}`}</span>}
            </span>
          </div>
          {limit && <Meter value={t.grams} max={limit.grams} tone={over > 0 ? 'warn' : 'good'} className="mt-1.5" />}
          <div className="mt-1 text-[12px] text-fg-3">
            {limit ? (over > 0 ? tr('{0} {1} over the limit: leave something out or wear it.').replace('{0}', fmtNum(inUnit(over, unit))).replace('{1}', unit) : tr('{0} {1} to spare.').replace('{0}', fmtNum(inUnit(-over, unit))).replace('{1}', unit)) : ''}
            {t.unweighed > 0 && ` ${tr('{0} items have no weight given and are not counted.').replace('{0}', String(t.unweighed))}`}
          </div>
        </div>
      )}
      <div className="grid gap-x-6 gap-y-4 @xl:grid-cols-2">
        {groups.map((g, gi) =>
          g.entries.length ? (
            <Section key={gi} title={g.name ? <span translate="no">{g.name}</span> : undefined} aside={g.name ? <span className="text-[11.5px] text-fg-3 tabular-nums">{`${g.entries.filter((e) => e.packed).length}/${g.entries.length}`}</span> : undefined}>
              <ul className="m-0 list-none space-y-0.5 p-0">
                {g.entries.map((e) => (
                  <li key={e.key}>
                    <label className="flex cursor-pointer items-start gap-2.5 rounded-md px-1 py-1.5 text-[13.5px] hover:bg-bg-1">
                      <input type="checkbox" checked={e.packed} disabled={!done} onChange={() => toggle(e)} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]" />
                      <span className="min-w-0 grow basis-32">
                        <span className={cx(e.packed && 'text-fg-3 line-through decoration-line-2')} translate="no">
                          {e.qty > 1 && <span className="mr-1 font-semibold tabular-nums">{`${e.qty} ×`}</span>}
                          {e.name}
                        </span>
                        {e.note && (
                          <span className="block text-[12px] text-fg-3" translate="no">
                            {e.note}
                          </span>
                        )}
                      </span>
                      {e.grams !== null && <span className="shrink-0 pt-px text-[11.5px] text-fg-3 tabular-nums">{e.grams * e.qty >= 1000 ? `${fmtNum(Math.round(e.grams * e.qty / 100) / 10)} kg` : `${fmtNum(Math.round(e.grams * e.qty))} g`}</span>}
                    </label>
                  </li>
                ))}
              </ul>
            </Section>
          ) : null,
        )}
      </div>
      {str(data.note) && <Md text={data.note} className="mt-3 text-[12.5px] text-fg-3" />}
    </Card>
  );
}

export const TRAVEL_PACKING_UIS: Record<string, AnswerUiView> = {
  'packing-list': Packing,
};
