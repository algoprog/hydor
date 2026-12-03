// The answer UI "tier-list": items sorted into tiers (S to D, or the agent's own), each with a reason on a tap; the user moves
// items between tiers, starts over from the agent's list and sends their own (shared/answer-ui/compare.ts has what it takes).
import { useMemo, useState } from 'react';
import { RotateCcw, Send } from 'lucide-react';
import { tr } from '../../../i18n/runtime';
import { cx } from '../../ui';
import { arr, Btn, Card, Head, isObj, Md, NameLink, Pic, SentNote, seriesColor, str, textOf, TONE_FILL, toneOf, useAsk, useKept, usePicsOk, type AnswerUiView, type Composed, type Data } from '../kit';
import { arrange, cleanMoves, parseTiers, tierIndex, tierText, type TierDef } from './tier-math';

const mix = (color: string, pct: number, base = 'var(--panel)') => `color-mix(in srgb, ${color} ${pct}%, ${base})`;

/** A tier's colour: its own (a tone word or a hex colour), else one of the house palette's by its place. */
function tierColor(t: TierDef, i: number): string {
  if (/^#[0-9a-f]{3,8}$/i.test(t.color)) return t.color;
  const tone = toneOf(t.color);
  return tone !== 'neutral' ? TONE_FILL[tone] : seriesColor(i);
}

interface Item {
  name: string;
  tier: number;
  image: unknown;
  note: string;
  url: unknown;
}

/** The items, from a list with a tier each or from tiers that hold their items; and the tiers. */
function read(data: Data): { tiers: TierDef[]; items: Item[] } {
  const raw = arr(data.tiers);
  const tiers = parseTiers(raw);
  const given = tiers.length === raw.length ? raw : [];
  const nested = given.flatMap((t, i) => (isObj(t) ? arr(t.items).map((x) => ({ x, tier: i })) : []));
  const flat = arr(data.items ?? data.entries ?? data.things).map((x) => ({ x, tier: null as number | null }));
  const items = [...nested, ...flat].map(({ x, tier }) => {
    const o = isObj(x) ? x : { name: str(x) };
    return { name: textOf(o, 'name', 'title', 'label'), tier: tier ?? tierIndex(tiers, o.tier ?? o.rank ?? o.grade), image: o.image, note: str(o.note ?? o.reason ?? o.why ?? o.description), url: o.url };
  });
  return { tiers, items: items.filter((i) => i.name) };
}

function TierList({ data, done }: { data: Data; done: boolean }) {
  const { tiers, items } = useMemo(() => read(data), [data]);
  const [kept, setMoved] = useKept<Record<string, number>>('moved', {});
  const [sent, setSent] = useKept<Composed | boolean>('sent', false);
  const [at, setAt] = useState<number | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const ask = useAsk();
  const picOks = usePicsOk(items.map((i) => i.image));
  const tierOf = items.map((i) => i.tier);
  const moved = cleanMoves(tierOf, isObj(kept) ? (kept as Record<string, number>) : {});
  const rows = arrange(tierOf, moved, tiers.length);
  const changed = Object.keys(moved).length > 0;
  const sel = at !== null && at < items.length ? at : null;
  const selTier = sel === null ? -1 : rows.findIndex((r) => r.includes(sel));
  const canUnsort = tierOf.some((t) => t < 0);

  const move = (i: number, to: number) => {
    if (!done || i >= items.length) return;
    setSent(false);
    setMoved((m) => cleanMoves(tierOf, { ...(isObj(m) ? m : {}), [i]: to }));
  };
  const send = () => {
    const how = ask(`${tr('My tier list:')}\n${tierText(tiers, rows, items.map((i) => i.name), tr('Not sorted'))}`, { send: true });
    if (how) setSent(how);
  };
  const tile = (i: number) => {
    const it = items[i];
    const on = sel === i;
    const pic = picOks[i] && str(it.image);
    return (
      <button
        key={i}
        type="button"
        aria-pressed={on}
        draggable={done}
        onDragStart={(e) => {
          setDrag(i);
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(i));
        }}
        onDragEnd={() => {
          setDrag(null);
          setOver(null);
        }}
        onClick={() => setAt(on ? null : i)}
        className={cx(
          'min-w-0 rounded-lg border text-center transition-colors',
          pic ? 'flex w-[68px] flex-col items-center gap-1 p-1' : 'max-w-full min-h-7 px-2.5 py-1 text-[12.5px] font-medium',
          done && 'cursor-grab',
          drag === i && 'opacity-40',
          on ? 'border-accent bg-accent-soft ring-1 ring-accent' : 'border-line bg-panel hover:border-line-2 hover:bg-bg-1',
        )}
      >
        {pic && <Pic src={it.image} alt={it.name} zoom={false} className="h-14 w-14 rounded-md" />}
        <span className={cx('min-w-0 break-words [overflow-wrap:anywhere]', pic && 'text-[11px] leading-tight font-medium')} translate="no">
          {it.name}
        </span>
      </button>
    );
  };

  return (
    <Card>
      <Head title={data.title} sub={data.subtitle} aside={done && changed ? <Btn icon={<RotateCcw size={13} />} onClick={() => { setMoved({}); setSent(false); }}>{tr('Reset to the list')}</Btn> : undefined} />
      <div className="space-y-1.5">
        {rows.map((r, t) => {
          const isNone = t === tiers.length;
          if (isNone && !r.length) return null;
          const c = isNone ? 'var(--fg-3)' : tierColor(tiers[t], t);
          return (
            <div
              key={t}
              onDragOver={(e) => {
                if (drag === null) return;
                e.preventDefault();
                setOver(t);
              }}
              onDragLeave={() => setOver((o) => (o === t ? null : o))}
              onDrop={(e) => {
                e.preventDefault();
                if (drag !== null) move(drag, isNone ? -1 : t);
                setDrag(null);
                setOver(null);
              }}
              className={cx('flex items-stretch overflow-hidden rounded-xl border transition-colors', over === t ? 'border-accent' : 'border-line')}
              style={{ background: over === t ? mix('var(--accent)', 8) : undefined }}
            >
              <div className="grid w-12 shrink-0 place-items-center px-1 py-2 text-center text-[14px] leading-tight font-bold break-words [overflow-wrap:anywhere] @sm:w-[72px] @sm:text-[16px]" style={{ background: mix(c, 30), borderRight: `3px solid ${c}` }} translate="no">
                {isNone ? tr('Not sorted') : tiers[t].label}
              </div>
              <div className="flex min-h-[52px] min-w-0 flex-1 flex-wrap content-center items-center gap-1.5 p-1.5">
                {r.map(tile)}
                {!r.length && <span className="self-center px-1 text-[12px] text-fg-3">{done ? tr('Nothing here yet') : ''}</span>}
              </div>
            </div>
          );
        })}
      </div>
      {sel !== null && (
        <div className="mt-3 rounded-xl border border-line bg-bg-1 p-3">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <NameLink url={items[sel].url} className="font-semibold">
              {items[sel].name}
            </NameLink>
            <span className="text-[12px] text-fg-3">{selTier >= 0 && selTier < tiers.length ? `${tr('Tier')} ${tiers[selTier].label}` : tr('Not sorted')}</span>
          </div>
          {items[sel].note ? <Md text={items[sel].note} className="mt-1 text-[13px] text-fg-2" /> : <div className="mt-1 text-[12.5px] text-fg-3">{tr('No reason given.')}</div>}
          {done && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span className="text-[12px] text-fg-3">{tr('Move to')}</span>
              {tiers.map((t, k) => (
                <button
                  key={k}
                  type="button"
                  disabled={selTier === k}
                  onClick={() => move(sel, k)}
                  className={cx('inline-flex min-h-7 min-w-7 items-center justify-center gap-1 rounded-md border px-2 text-[12.5px] font-semibold transition-colors', selTier === k ? 'border-accent bg-accent-soft opacity-70' : 'border-line bg-panel hover:bg-bg-2')}
                  style={selTier === k ? undefined : { borderLeft: `3px solid ${tierColor(t, k)}` }}
                  translate="no"
                >
                  {t.label}
                </button>
              ))}
              {canUnsort && (
                <button type="button" disabled={selTier === tiers.length} onClick={() => move(sel, -1)} className="inline-flex min-h-7 items-center rounded-md border border-line bg-panel px-2 text-[12.5px] font-medium transition-colors hover:bg-bg-2 disabled:opacity-60">
                  {tr('Not sorted')}
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {done && items.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <span className="min-w-0 grow basis-48 text-[12px] text-fg-3">{sel === null ? tr('Tap an item for its reason, then a tier to move it. On a computer you can drag it.') : ''}</span>
          <div className="flex flex-wrap items-center justify-end gap-3">
            {changed && <SentNote how={sent} />}
            <Btn primary icon={<Send size={14} />} onClick={send}>
              {tr('Send my tier list')}
            </Btn>
          </div>
        </div>
      )}
      {str(data.note) && <Md text={data.note} className="mt-3 text-[12.5px] text-fg-3" />}
    </Card>
  );
}

export const COMPARE_TIERS_UIS: Record<string, AnswerUiView> = {
  'tier-list': TierList,
};
