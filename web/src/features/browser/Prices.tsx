// The price chip at the end of the address box (one of the page chips: PageChips.tsx), on a product page whose price you
// have seen at two different amounts, that you watch, or that a check found cheaper elsewhere: "€289 ↓ €40",
// "Watching · below €300" or "€260 elsewhere". Its popover has the prices recorded on your visits and your watches'
// checks as a line, the lowest and highest, the two alerts (the price below an amount, back in stock), which are ordinary
// watches, and Check this product (ShopCheck.tsx). The history is yours alone: what you saw, never "the price history of
// this product".
import { useEffect, useState, type ReactNode, type RefObject } from 'react';
import { BellRing, ShieldCheck, Tag, TrendingDown, TrendingUp } from 'lucide-react';
import type { BrowserTab } from '@shared/browser';
import { amountOf, formatMoney } from '@shared/money';
import { fiveUnder, type PricePoint, type ProductChoice, type ProductState } from '@shared/prices';
import type { WatchLocator, WatchMode } from '@shared/watch';
import { conditionLine } from '@shared/watch-words';
import type { CheckAnswer } from '@shared/shop-check';
import { sendsWords } from '@shared/shop-words';
import { LOCALE } from '../../i18n/locale';
import { api, del, enc } from '../../lib/api';
import { onFeatureEvent } from '../../lib/featureEvents';
import { go } from '../../lib/nav';
import { Button, cx, inputCls, Popover, Throbber } from '../../components/ui';
import { agoWords, askBefore, pressCheck } from './ShopCheck';
import { createWatch, tryWatch } from './watchesState';

const day = (at: number) => new Date(at).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });

/** What is known of the product on a tab's page, kept current as visits and watches add to it. */
export function useProduct(tab: BrowserTab) {
  const [state, setState] = useState<ProductState | null>(null);
  const [again, setAgain] = useState(0);
  const url = !tab.private && /^https?:/i.test(tab.url) ? tab.url : '';
  useEffect(() => {
    if (!url) return;
    return onFeatureEvent('watch', (e) => {
      const d = (e.data ?? {}) as { product?: string; changed?: string };
      if (d.changed || d.product?.split('#')[0] === url.split('#')[0]) setAgain((n) => n + 1);
    });
  }, [url]);
  useEffect(() => setState(null), [url]);
  useEffect(() => {
    if (!url) return;
    let live = true;
    api<{ product: ProductState | null }>(`/api/browser/browsing/products?url=${enc(url)}`).then(
      (r) => live && setState(r.product),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [url, tab.loadedAt, again]);
  return { state: url ? state : null, forget: () => state && del(`/api/browser/browsing/products/${enc(state.key)}`).then(() => setState(null)) };
}

const W = 312;
const H = 84;

/** The prices recorded, as a line that holds each price until the next one was seen. */
function Chart({ points, currency }: { points: PricePoint[]; currency?: string }) {
  const priced = points.filter((p) => p.price !== undefined && (!currency || p.currency === currency));
  if (priced.length < 2) return null;
  const t0 = priced[0].at;
  const span = Math.max(1, priced.at(-1)!.at - t0);
  const prices = priced.map((p) => p.price!);
  const low = Math.min(...prices);
  const range = Math.max(...prices) - low;
  const x = (p: PricePoint) => 4 + ((p.at - t0) / span) * (W - 8);
  const y = (p: PricePoint) => (range ? 8 + (1 - (p.price! - low) / range) * (H - 16) : H / 2);
  const line = priced.map((p, i) => (i ? `H${x(p).toFixed(1)} V${y(p).toFixed(1)}` : `M${x(p).toFixed(1)} ${y(p).toFixed(1)}`)).join(' ');
  return (
    <div translate="no">
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full text-accent" role="img" aria-label={`${formatMoney(low, currency)} – ${formatMoney(low + range, currency)}`}>
        <path d={line} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
        {priced.slice(-120).map((p, i) => (
          <circle key={`${p.at}-${i}`} cx={x(p)} cy={y(p)} r="2.75" fill="currentColor">
            <title>{`${formatMoney(p.price!, p.currency)} · ${day(p.at)} · ${p.host}`}</title>
          </circle>
        ))}
      </svg>
      <div className="flex justify-between text-[11px] text-fg-3">
        <span>{day(t0)}</span>
        <span>{day(priced.at(-1)!.at)}</span>
      </div>
    </div>
  );
}

const outOfStock = (a?: string) => !!a && !/^(?:InStock|LimitedAvailability|OnlineOnly|InStoreOnly)$/.test(a);

const productLocator = (p: ProductState, choice: ProductChoice, field: 'price' | 'stock'): WatchLocator => ({ kind: 'product', key: p.key, field, ...(choice.offer ? { offer: choice.offer } : {}) });

/** The two alerts: each an ordinary watch of the shop's product data. */
function Alerts({ p }: { p: ProductState }) {
  const [index, setIndex] = useState(p.main);
  const choice = p.choices[index] ?? p.choices[0];
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [made, setMade] = useState<WatchMode | null>(null);
  useEffect(() => setAmount(choice?.price !== undefined ? String(fiveUnder(choice.price)) : ''), [choice?.price]);
  if (!choice) return null;
  const limit = amountOf(amount.trim());
  const add = async (field: 'price' | 'stock', condition: string) => {
    setBusy(true);
    setError(null);
    try {
      const t = await tryWatch({ url: p.url, title: p.name, locator: productLocator(p, choice, field), seen: choice.value, condition });
      await createWatch({ url: t.url, title: t.title, locator: t.locator, condition, every: 60, until: { kind: 'once' }, mode: t.mode, value: t.value });
      setMade(t.mode);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };
  return (
    <div className="space-y-2.5">
      {p.choices.length > 1 && (
        <label className="block text-[12.5px] text-fg-2">
          Which price?
          <select value={index} onChange={(e) => setIndex(Number(e.target.value))} translate="no" className={cx(inputCls, 'mt-1 h-8.5 text-[13px]')}>
            {p.choices.map((c, i) => (
              <option key={i} value={i}>
                {[c.label, c.value].filter(Boolean).join(' · ')}
              </option>
            ))}
          </select>
        </label>
      )}
      {choice.price !== undefined && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (limit !== null && limit > 0) void add('price', `price below ${formatMoney(limit, choice.currency)}`);
          }}
        >
          <div className="mb-1 text-[12.5px] text-fg-2">Tell me when the price is below</div>
          <div className="flex items-center gap-2">
            {choice.currency && (
              <span translate="no" className="shrink-0 text-[12.5px] text-fg-3">
                {choice.currency}
              </span>
            )}
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" aria-label="Tell me when the price is below" className={cx(inputCls, 'tnum h-8.5 min-w-0 flex-1 text-[13px]')} />
            <Button type="submit" size="sm" variant="primary" disabled={busy || limit === null || limit <= 0}>
              Start watching
            </Button>
          </div>
        </form>
      )}
      {outOfStock(choice.availability) && (
        <Button size="sm" variant="secondary" icon={<BellRing size={14} />} disabled={busy} onClick={() => void add('stock', 'back in stock')}>
          Tell me when it’s back in stock
        </Button>
      )}
      {busy && (
        <div className="flex items-center gap-2 text-[12px] text-fg-3">
          <Throbber size={13} /> Checking how Hydor reads it…
        </div>
      )}
      {error && (
        <div role="alert" className="text-[12px] text-err">
          {error}
        </div>
      )}
      {made && <div className="text-[12px] text-ok">{made === 'own' ? 'Watching. It is checked only while this app is open.' : 'Watching. It is checked on Hydor’s server.'}</div>}
    </div>
  );
}

/** The price chip's words, its icon in the list under the padlock (and in the bar when watching), and whether the price fell. */
export function productChip(p: ProductState | null): { icon: ReactNode; inBar: boolean; label: ReactNode; drop: boolean } | null {
  const chip = p?.chip;
  if (!chip) return null;
  if (chip.kind === 'watching')
    return {
      icon: <BellRing size={12} />,
      inBar: true,
      label: (
        <span data-i18n="browser">
          <span>Watching</span> · <span>{chip.watch.condition.rule.kind === 'words' ? chip.watch.condition.text : conditionLine(chip.watch.condition.rule, chip.watch.condition.text)}</span>
        </span>
      ),
      drop: false,
    };
  if (chip.kind === 'elsewhere')
    return {
      icon: <Tag size={12} />,
      inBar: false,
      label: (
        <span data-i18n="browser">
          <span>{`${formatMoney(chip.price, chip.currency)} elsewhere`}</span>
        </span>
      ),
      drop: true,
    };
  return {
    icon: <Tag size={12} />,
    // In the bar the arrow between the price and its change says enough.
    inBar: false,
    label: (
      <span translate="no" className="flex items-center gap-1">
        {formatMoney(chip.price, chip.currency)}
        {chip.change < 0 ? <TrendingDown size={12} /> : <TrendingUp size={12} />}
        {formatMoney(Math.abs(chip.change), chip.currency)}
      </span>
    ),
    drop: chip.change < 0,
  };
}

/** Check this product: the honest shopping check, in the column beside the page, with what a press sends where. */
function Check({ p, target, onClose }: { p: ProductState; target: string; onClose: () => void }) {
  const [before, setBefore] = useState<CheckAnswer | null>(null);
  useEffect(() => {
    let live = true;
    askBefore(p.url).then(
      (r) => live && setBefore(r),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [p.url]);
  return (
    <div className="space-y-1.5 border-t border-line pt-2.5">
      {p.chip?.kind === 'elsewhere' && <div className="text-[12.5px] text-fg-2">{`The last check found the same item for ${formatMoney(p.chip.price, p.chip.currency)} at ${p.chip.host}.`}</div>}
      <Button size="sm" variant="secondary" className="w-full" icon={<ShieldCheck size={14} />} onClick={() => (onClose(), pressCheck(target))}>
        Check this product
      </Button>
      {before && (
        <div className="space-y-0.5 text-[11.5px] leading-snug text-fg-3">
          {before.check ? <div>{before.check.running ? 'A check is under way.' : `Checked ${agoWords(before.check.at)}: it is shown again without new searches.`}</div> : sendsWords(before.sends).map((l) => <div key={l}>{l}</div>)}
        </div>
      )}
    </div>
  );
}

export function ProductPopover({ anchor, open, onClose, p, forget, target }: { anchor: RefObject<HTMLElement | null>; open: boolean; onClose: () => void; p: ProductState; forget: () => void; target: string }) {
  const currency = p.choices[p.main]?.currency ?? p.points.at(-1)?.currency;
  return (
    <Popover anchor={anchor} open={open} onClose={onClose} align="end" width={340}>
      <div data-i18n="browser" className="space-y-3 p-2">
        <div translate="no" className="line-clamp-2 text-[13px] font-medium">
          {p.name}
        </div>
        <Chart points={p.points} currency={currency} />
        {p.low?.price !== undefined && p.high?.price !== undefined && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-fg-3">
            <span className="whitespace-nowrap">
              <span>Lowest price</span>{' '}
              <span translate="no" className="tnum font-medium text-fg">
                {formatMoney(p.low.price, p.low.currency)}
              </span>{' '}
              <span translate="no">{day(p.low.at)}</span>
            </span>
            <span className="whitespace-nowrap">
              <span>Highest price</span>{' '}
              <span translate="no" className="tnum font-medium text-fg">
                {formatMoney(p.high.price, p.high.currency)}
              </span>{' '}
              <span translate="no">{day(p.high.at)}</span>
            </span>
          </div>
        )}
        {p.watches.map((w) => (
          <button key={w.id} type="button" className="flex w-full items-center gap-2 rounded-lg bg-bg-2 px-2.5 py-1.5 text-left text-[12.5px] hover:bg-bg-3" onClick={() => (onClose(), go(`/browser?panel=watches&watch=${enc(w.id)}`))}>
            <BellRing size={13} className="shrink-0 text-fg-3" />
            <span className="min-w-0 flex-1 truncate">{conditionLine(w.condition.rule, w.condition.text)}</span>
            <span className="shrink-0 text-fg-3">{w.state === 'watching' ? 'Watching' : w.state === 'waiting' ? 'Waits for the app' : w.state === 'paused' ? 'Paused' : 'Done'}</span>
          </button>
        ))}
        <Alerts key={p.key} p={p} />
        <Check p={p} target={target} onClose={onClose} />
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-line pt-2 text-[11.5px] text-fg-3">
          <span>{p.visits && p.since ? (p.visits === 1 ? `Recorded by you: 1 visit since ${day(p.since)}` : `Recorded by you: ${p.visits} visits since ${day(p.since)}`) : 'Recorded by your watches'}</span>
          <button type="button" className="ml-auto shrink-0 hover:text-fg" onClick={() => (onClose(), void forget())}>
            Forget this product
          </button>
        </div>
      </div>
    </Popover>
  );
}
