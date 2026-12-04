// The honest shopping check in the column beside a product page (Check this product, in the price chip's popover or the
// page's right-click menu, never in a private tab): the same item at other shops, what owners and reviewers say with their
// sources and quoted lines, known faults and recalls, and what the reviews' numbers show. The parts fill in as they
// arrive. No score and no grade; the words of the signals and of the foot are fixed in shared/shop-words.ts.
import { useEffect, type ReactNode } from 'react';
import { create } from 'zustand';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import type { BrowserTab } from '@shared/browser';
import { highlightKey } from '@shared/highlights';
import { formatMoney } from '@shared/money';
import type { CheckAnswer, CheckPart, CheckPoint, CheckSends, ShopCheck, ShopFound } from '@shared/shop-check';
import { droppedWords, LINKS_LINE, sendsWords, signalWords, usedWords } from '@shared/shop-words';
import { LOCALE } from '../../i18n/locale';
import { api, enc, post } from '../../lib/api';
import { onFeatureEvent } from '../../lib/featureEvents';
import { Button, Throbber } from '../../components/ui';
import { newTab } from './browsing';
import { Note, Panel } from './Panel';

const PATH = '/api/browser/browsing/products/check';

interface CheckUI {
  /** Counts the presses, so that each one opens the column. */
  at: number;
  /** The product the column shows. */
  key: string;
  checks: Record<string, ShopCheck>;
  sends: CheckSends | null;
  pending: boolean;
  error: string;
}

export const useCheckUI = create<CheckUI>(() => ({ at: 0, key: '', checks: {}, sends: null, pending: false, error: '' }));

/** Keeps the newer state of a check: an answer to a request may arrive after the news that it has finished. */
function keep(check: ShopCheck) {
  useCheckUI.setState((s) => {
    const had = s.checks[check.key];
    if (had && (had.at > check.at || (had.at === check.at && !had.running && check.running))) return {};
    return { checks: { ...s.checks, [check.key]: check } };
  });
}

let listening = false;
function listen() {
  if (listening) return;
  listening = true;
  onFeatureEvent('shopcheck', (e) => {
    const d = e.data as { check?: ShopCheck } | undefined;
    if (d?.check) keep(d.check);
  });
}

let asked = 0;
async function ask(body: { target?: string; key?: string; again?: boolean }) {
  listen();
  const mine = ++asked;
  useCheckUI.setState({ pending: true, error: '' });
  try {
    const r = await post<CheckAnswer>(PATH, body);
    if (r.check) keep(r.check);
    if (mine === asked) useCheckUI.setState({ pending: false, sends: r.sends, ...(r.check ? { key: r.check.key } : {}) });
  } catch (e) {
    if (mine === asked) useCheckUI.setState({ pending: false, error: e instanceof Error ? e.message : String(e) });
  }
}

/** Check this product: opens the column and checks the product on the tab's page (a check kept from the last 7 days is shown as it is). */
export function pressCheck(target: string) {
  useCheckUI.setState((s) => ({ at: s.at + 1, key: '' }));
  void ask({ target });
}

/** What is known before a press: the page's check, if one is kept, and what a press would send where. */
export const askBefore = (url: string) => api<CheckAnswer>(`${PATH}?url=${enc(url)}`);

/** How long ago, in the language's own words ("2 days ago"). */
export function agoWords(at: number, now = Date.now()): string {
  const f = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });
  const minutes = Math.round((now - at) / 60_000);
  if (minutes < 60) return f.format(-minutes, 'minute');
  if (minutes < 36 * 60) return f.format(-Math.round(minutes / 60), 'hour');
  return f.format(-Math.round(minutes / 1440), 'day');
}

const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function Link({ url, children, className }: { url: string; children: ReactNode; className?: string }) {
  return (
    <a href={url} title={url} rel="noreferrer" className={className ?? 'text-accent hover:underline'} onClick={(e) => (e.preventDefault(), void newTab(url))}>
      {children}
    </a>
  );
}

const STOCK: Record<string, string> = {
  InStock: 'In stock',
  OutOfStock: 'Out of stock',
  PreOrder: 'Pre-order',
  PreSale: 'Pre-order',
  BackOrder: 'Back order',
  SoldOut: 'Sold out',
  Discontinued: 'Discontinued',
  LimitedAvailability: 'Limited stock',
  OnlineOnly: 'Sold online only',
  InStoreOnly: 'Sold in shops only',
};
const CONDITION: Record<string, string> = { Used: 'Used', Refurbished: 'Refurbished', Damaged: 'Damaged' };

function Progress({ part }: { part: CheckPart }) {
  const words =
    part.step === 'search'
      ? 'Searching…'
      : part.step === 'read'
        ? part.total
          ? `Reading pages: ${part.done ?? 0} of ${part.total}`
          : 'Reading pages…'
        : part.step === 'write'
          ? 'Writing the points…'
          : part.step === 'recalls'
            ? 'Asking the recall list…'
            : part.step === 'count'
              ? 'Counting…'
              : 'Working…';
  return (
    <div role="status" className="flex items-center gap-2 text-[12.5px] text-fg-3">
      <Throbber size={13} />
      <span>{words}</span>
    </div>
  );
}

function Part({ title, part, children }: { title: string; part: CheckPart; children: ReactNode }) {
  return (
    <section className="space-y-2 border-t border-line px-4 py-3" aria-label={title} aria-busy={part.state === 'working'}>
      <h3 className="text-[13px] font-semibold">{title}</h3>
      {children}
      {part.state === 'working' && <Progress part={part} />}
      {part.state === 'failed' && (
        <div role="alert" className="flex items-start gap-1.5 text-[12.5px] text-fg-2">
          <AlertTriangle size={13} className="mt-0.5 shrink-0 text-warn" />
          <span>{part.error ?? 'This part could not be done.'}</span>
        </div>
      )}
    </section>
  );
}

function Shop({ s }: { s: ShopFound }) {
  return (
    <li className="space-y-0.5">
      <div className="flex items-baseline justify-between gap-3 text-[13px]">
        <span translate="no" className="min-w-0 truncate">
          <Link url={s.url}>{s.host}</Link>
        </span>
        {s.read && s.price !== undefined ? (
          <span className="tnum shrink-0 font-medium">
            {s.from ? <span>{`from ${formatMoney(s.price, s.currency)}`}</span> : <span translate="no">{formatMoney(s.price, s.currency)}</span>}
          </span>
        ) : (
          <span className="shrink-0 text-[12px] text-fg-3">price not read</span>
        )}
      </div>
      <div translate="no" className="line-clamp-1 text-[12px] text-fg-3">
        {s.title}
      </div>
      {(s.match === 'probably' || s.condition || s.availability) && (
        <div className="flex flex-wrap gap-x-2 text-[12px] text-fg-3">
          {s.match === 'probably' && <span className="text-warn">Probably the same item</span>}
          {s.condition && <span>{CONDITION[s.condition] ?? s.condition}</span>}
          {s.availability && STOCK[s.availability] && <span>{STOCK[s.availability]}</span>}
        </div>
      )}
    </li>
  );
}

function Points({ points, check }: { points: CheckPoint[]; check: ShopCheck }) {
  return (
    <ul className="space-y-2.5">
      {points.map((p, i) => {
        const source = check.sources.find((s) => s.n === p.source);
        return (
          <li key={`${p.source}-${i}`} className="space-y-1">
            <div translate="no" className="text-[13px] leading-snug">
              {p.text}
            </div>
            <blockquote translate="no" className="border-l-2 border-line pl-2 text-[12px] leading-snug text-fg-3">
              “{p.quote.replace(/^[“"]|[”"]$/g, '')}”
            </blockquote>
            {source && (
              <div className="flex min-w-0 flex-wrap gap-x-2 text-[12px] text-fg-3">
                <span translate="no" className="min-w-0 truncate">
                  <Link url={source.url}>{source.host}</Link>
                </span>
                {source.excerpt && <span>quoted from the search’s excerpt</span>}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

const Quiet = ({ children }: { children: ReactNode }) => <div className="text-[12.5px] leading-snug text-fg-3">{children}</div>;

function Result({ check, sends }: { check: ShopCheck; sends: CheckSends | null }) {
  const { parts, product } = check;
  const signals = signalWords(check.signals, day);
  return (
    <>
      <Part title="Same item elsewhere" part={parts.shops}>
        {check.shops.length > 0 && (
          <ul className="space-y-2.5">
            {check.shops.map((s) => (
              <Shop key={s.url} s={s} />
            ))}
          </ul>
        )}
        {parts.shops.state === 'done' && !check.shops.length && <Quiet>No other shop with this item was found.</Quiet>}
        {product.price !== undefined && check.shops.some((s) => s.price !== undefined) && (
          <Quiet>
            <span>{`On the page you checked: ${formatMoney(product.price, product.currency)}.`}</span> <span>Prices are as each shop writes them; delivery is not counted and no currency is converted.</span>
          </Quiet>
        )}
      </Part>
      <Part title="What owners say" part={parts.owners}>
        {check.owners.length > 0 && <Points points={check.owners} check={check} />}
        {parts.owners.state === 'done' && !check.owners.length && <Quiet>No points with a quote from owners or reviewers were found.</Quiet>}
      </Part>
      <Part title="Known faults and recalls" part={parts.faults}>
        {check.recalls.length > 0 && (
          <ul className="space-y-2">
            {check.recalls.map((r) => (
              <li key={r.url} className="rounded-lg bg-bg-2 px-2.5 py-2 text-[12.5px] leading-snug">
                <div className="mb-0.5 flex flex-wrap gap-x-2 text-[11.5px] text-warn">
                  <span>Recall in the US (CPSC)</span>
                  {r.date && <span translate="no">{day(r.date)}</span>}
                </div>
                <div translate="no">
                  <Link url={r.url}>{r.title}</Link>
                </div>
                {r.hazard && (
                  <div translate="no" className="mt-0.5 text-fg-3">
                    {r.hazard}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {check.recallList === 'asked' && !check.recalls.length && <Quiet>No recall of this brand and model was found in the US recall list (CPSC).</Quiet>}
        {check.recallList === 'no-brand' && <Quiet>The US recall list was not asked: the page names no brand.</Quiet>}
        {check.recallList === 'failed' && <Quiet>The US recall list (CPSC) did not answer.</Quiet>}
        {check.faults.length > 0 && <Points points={check.faults} check={check} />}
        {parts.faults.state === 'done' && !check.faults.length && <Quiet>The search found no fault with a quote to show. That does not show that there is none.</Quiet>}
        {parts.faults.state !== 'working' && <Quiet>Recalls in other regions are looked for by search only.</Quiet>}
      </Part>
      <Part title="Do the reviews look real?" part={parts.signals}>
        <Quiet>These are counts, not a verdict.</Quiet>
        {signals.map((s) => (
          <div key={s.id} data-signal={s.id} className="space-y-1">
            <div className="text-[12.5px] font-medium">{s.title}</div>
            {s.numbers.map((n) => (
              <div key={n} className={s.enough ? 'text-[12.5px] leading-snug text-fg-2' : 'text-[12.5px] leading-snug text-fg-3'}>
                {n}
              </div>
            ))}
            {s.meaning && <Quiet>{s.meaning}</Quiet>}
          </div>
        ))}
      </Part>
      <footer className="space-y-1.5 border-t border-line px-4 py-3 text-[11.5px] leading-relaxed text-fg-3">
        <div>{LINKS_LINE}</div>
        {droppedWords(check.dropped).map((l) => (
          <div key={l}>{l}</div>
        ))}
        <div className="flex flex-wrap gap-x-2">
          {usedWords(check.used).map((l) => (
            <span key={l}>{l}</span>
          ))}
        </div>
        {sends && sendsWords(sends).map((l) => <div key={l}>{l}</div>)}
      </footer>
    </>
  );
}

export function ShopCheckPanel({ tab, onClose }: { tab: BrowserTab | undefined; onClose: () => void }) {
  const { key, checks, sends, pending, error } = useCheckUI();
  const check = key ? checks[key] : undefined;
  useEffect(listen, []);
  // The server may have gone on while no news reached this page: what it has now is asked for.
  useEffect(() => {
    if (!key) return;
    let live = true;
    api<CheckAnswer>(`${PATH}?key=${enc(key)}`).then(
      (r) => {
        if (!live) return;
        if (r.check) keep(r.check);
        useCheckUI.setState({ sends: r.sends });
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [key]);
  const again = () => {
    if (!check) return;
    // Its page is the one in front: it is read again from the tab; else the product is checked from what is known of it.
    const here = tab && !tab.private && highlightKey(tab.url) === highlightKey(check.product.url) ? tab.id : undefined;
    void ask({ ...(here ? { target: here } : {}), key: check.key, again: true });
  };
  return (
    <Panel title="Product check" onClose={onClose} width={380}>
      <div data-i18n="browser">
        {error && (
          <div role="alert" className="px-4 py-3 text-[12.5px] text-err">
            {error}
          </div>
        )}
        {!check && pending && (
          <div role="status" className="flex items-center gap-2 px-4 py-3 text-[12.5px] text-fg-3">
            <Throbber size={13} />
            <span>Reading the page…</span>
          </div>
        )}
        {!check && !pending && !error && <Note>Press Check this product on a product page, in the price chip or the page’s right-click menu.</Note>}
        {check && (
          <>
            <div className="space-y-1.5 px-4 py-3">
              <div translate="no" className="line-clamp-3 text-[14px] leading-snug font-semibold">
                {check.product.name}
              </div>
              <div translate="no" className="text-[12px] text-fg-3">
                {check.product.host}
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[12px] text-fg-3">{check.running ? 'Checking now' : `Checked ${agoWords(check.at)}`}</span>
                <Button size="sm" variant="secondary" icon={<RefreshCw size={13} />} disabled={check.running || pending} onClick={again}>
                  Check again
                </Button>
              </div>
            </div>
            <Result check={check} sends={sends} />
          </>
        )}
      </div>
    </Panel>
  );
}
