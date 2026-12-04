// Check this page's claims in the column beside an article (Check claims, in the page's right-click menu or at the foot of
// reader view's Aa panel; never in a private tab): the claims worth checking, each with the article's words, the evidence
// from other sites (a quote, the site, its date, a link the search gave) and last a line, Supported, Disputed or Not enough
// evidence, which the server sets from verified quotes and never the model. The claims are underlined in the page too
// (solid, wavy, dotted). A card says what is sent where before the first check. Nothing here is a rating or a ruling.
import { useEffect, type ReactNode } from 'react';
import { create } from 'zustand';
import { AlertTriangle, Eye, ListChecks, RefreshCw, Search, Telescope } from 'lucide-react';
import type { BrowserTab } from '@shared/browser';
import { CLAIM_LABEL_WORDS, COVERAGE_BUTTON, digInputs, type CheckedClaim, type ClaimCheck, type ClaimEvidence, type ClaimLabel, type ClaimsAnswer, type ClaimSends } from '@shared/claims';
import { highlightKey } from '@shared/highlights';
import { LOCALE } from '../../i18n/locale';
import { api, del, enc, post } from '../../lib/api';
import { onFeatureEvent } from '../../lib/featureEvents';
import { go } from '../../lib/nav';
import { toastError } from '../../lib/store';
import { Button, cx, Throbber } from '../../components/ui';
import { newTab, takeView } from './browsing';
import { Note, Panel } from './Panel';
import { agoWords } from './ShopCheck';

const NOTED = 'hydor.claims.noted';
const noted = () => {
  try {
    return localStorage.getItem(NOTED) === '1';
  } catch {
    return false;
  }
};

interface Dig {
  run: string;
  status: string;
}

interface ClaimsUI {
  /** Counts the presses, so that each one opens the column. */
  at: number;
  /** The claim a right-click on an underline asked for. */
  focus: { id: string; n: number } | null;
  checks: Record<string, ClaimCheck>;
  sends: ClaimSends | null;
  /** The card before the first check: the tab it is for. */
  asking: string;
  pending: boolean;
  error: string;
  digs: Record<string, Dig>;
}

export const useClaimsUI = create<ClaimsUI>(() => ({ at: 0, focus: null, checks: {}, sends: null, asking: '', pending: false, error: '', digs: {} }));

/** Keeps the newer state of a check: an answer to a request may arrive after the news that it has finished. */
function keep(check: ClaimCheck) {
  useClaimsUI.setState((s) => {
    const had = s.checks[check.page];
    if (had && (had.at > check.at || (had.at === check.at && !had.running && check.running))) return {};
    return { checks: { ...s.checks, [check.page]: check } };
  });
}

let listening = false;
function listen() {
  if (listening) return;
  listening = true;
  onFeatureEvent('claims', (e) => {
    const d = e.data as { check?: ClaimCheck } | undefined;
    if (d?.check) keep(d.check);
  });
}

const base = (id: string) => `/api/browser/browsing/tabs/${enc(id)}/claims`;

function take(r: ClaimsAnswer) {
  if (r.check) keep(r.check);
  useClaimsUI.setState({ sends: r.sends });
}

async function start(id: string, again = false) {
  listen();
  useClaimsUI.setState({ pending: true, error: '', asking: '' });
  try {
    take(await post<ClaimsAnswer>(base(id), again ? { again: true } : {}));
  } catch (e) {
    useClaimsUI.setState({ error: e instanceof Error ? e.message : String(e) });
  } finally {
    useClaimsUI.setState({ pending: false });
  }
}

/** Check claims: opens the column; a check kept for these words is shown again, else the first time a card says what is sent where. */
export async function pressClaims(tabId: string) {
  listen();
  useClaimsUI.setState((s) => ({ at: s.at + 1, error: '', asking: '', focus: s.focus }));
  try {
    const r = await api<ClaimsAnswer>(base(tabId));
    take(r);
    if (r.check || noted()) return void start(tabId);
    useClaimsUI.setState({ asking: tabId });
  } catch (e) {
    useClaimsUI.setState({ error: e instanceof Error ? e.message : String(e) });
  }
}

/** A right-click on an underline: Show this check. */
export function showClaim(tabId: string, id: string) {
  useClaimsUI.setState((s) => ({ at: s.at + 1, focus: { id, n: (s.focus?.n ?? 0) + 1 } }));
  void api<ClaimsAnswer>(base(tabId)).then(take, () => {});
}

const stop = (id: string) => del<{ view: Parameters<typeof takeView>[0] }>(base(id)).then((r) => takeView(r.view), toastError);

const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function Link({ url, children }: { url: string; children: ReactNode }) {
  return (
    <a href={url} title={url} rel="noreferrer" className="text-accent hover:underline" onClick={(e) => (e.preventDefault(), void newTab(url))}>
      {children}
    </a>
  );
}

const Quiet = ({ children }: { children: ReactNode }) => <div className="text-[12.5px] leading-snug text-fg-3">{children}</div>;

/** The three results, with the line each one is underlined with in the page (colour is not the only sign). */
const LABEL: Record<ClaimLabel, { line: 'solid' | 'wavy' | 'dotted'; color: string }> = {
  supported: { line: 'solid', color: '#2f9e44' },
  disputed: { line: 'wavy', color: '#e8590c' },
  unclear: { line: 'dotted', color: '#868e96' },
};

const siteList = (sites: string[]) => sites.join(', ');

/** Why a claim got its label, in words (the server worked it out from the evidence). */
function whyWords(c: CheckedClaim): string {
  const w = c.why;
  if (!w) return '';
  switch (w.id) {
    case 'supported':
      return `Two sites say the same, in their own words: ${siteList(w.sites)}.`;
    case 'disputed':
      return w.sites.length === 1 ? `${siteList(w.sites)} says something different.` : `${siteList(w.sites)} say something different.`;
    case 'disputed-and-supported':
      return w.sites.length === 1 ? `${siteList(w.sites)} says something different, while other sites say the same.` : `${siteList(w.sites)} say something different, while other sites say the same.`;
    case 'one-site':
      return `Only one site says the same (${siteList(w.sites)}); two are needed.`;
    case 'few-results':
      return 'Fewer than two other sites with a usable result were found.';
    default:
      return 'No result had words that say the same or something different.';
  }
}

function Evidence({ e }: { e: ClaimEvidence }) {
  return (
    <li className="space-y-0.5">
      <blockquote translate="no" className="border-l-2 border-line pl-2 text-[12.5px] leading-snug text-fg-2">
        “{e.quote}”
      </blockquote>
      <div className="flex min-w-0 flex-wrap gap-x-2 text-[12px] text-fg-3">
        <span translate="no" className="min-w-0 truncate">
          <Link url={e.url}>{e.site}</Link>
        </span>
        {e.date && <span translate="no">{day(e.date)}</span>}
        <span className={e.stance === 'against' ? 'text-warn' : ''}>{e.stance === 'against' ? 'Says something different' : 'Says the same'}</span>
      </div>
    </li>
  );
}

function Dive({ page, c, check }: { page: string; c: CheckedClaim; check: ClaimCheck }) {
  const key = `${page}#${c.id}`;
  const dig = useClaimsUI((s) => s.digs[key]);
  const active = dig && ['queued', 'starting', 'running', 'waiting'].includes(dig.status);
  useEffect(() => {
    if (!dig || !active) return;
    const t = setInterval(
      () =>
        void api<{ run: { status: string } }>(`/api/apps/runs/${enc(dig.run)}`).then(
          (r) => useClaimsUI.setState((s) => ({ digs: { ...s.digs, [key]: { run: dig.run, status: r.run.status } } })),
          () => {},
        ),
      5000,
    );
    return () => clearInterval(t);
  }, [dig?.run, active]); // eslint-disable-line react-hooks/exhaustive-deps
  const press = async () => {
    try {
      const r = await post<{ run: { id: string; status: string } }>('/api/apps/tpl:deep-research/runs', { inputs: digInputs(check, c) });
      useClaimsUI.setState((s) => ({ digs: { ...s.digs, [key]: { run: r.run.id, status: r.run.status } } }));
    } catch (e) {
      toastError(e);
    }
  };
  return (
    <div className="space-y-1">
      {!dig && (
        <Button size="sm" variant="secondary" icon={<Telescope size={13} />} onClick={() => void press()}>
          Dig deeper
        </Button>
      )}
      {active && (
        <div role="status" className="flex items-center gap-2 text-[12.5px] text-fg-3">
          <Throbber size={13} />
          <span>Researching it…</span>
        </div>
      )}
      {dig && !active && (
        <div className="flex items-center gap-2 text-[12.5px]">
          {dig.status === 'done' ? (
            <button type="button" className="text-accent hover:underline" onClick={() => go(`/apps/runs/${dig.run}`)}>
              Open the report
            </button>
          ) : (
            <span className="text-err">The report did not finish</span>
          )}
        </div>
      )}
      {!dig && <Quiet>Several minutes, many model calls; sends the claim, the page’s title and site.</Quiet>}
    </div>
  );
}

function Card({ page, c, check, tab }: { page: string; c: CheckedClaim; check: ClaimCheck; tab: BrowserTab | undefined }) {
  const focus = useClaimsUI((s) => s.focus);
  const here = focus?.id === c.id;
  useEffect(() => {
    if (here) document.getElementById(`claim-${c.id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [here, focus?.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const said = c.evidence.filter((e) => e.stance && e.quote);
  const rest = c.evidence.length - said.length;
  const l = c.label ? LABEL[c.label] : null;
  return (
    <section id={`claim-${c.id}`} data-claim={c.id} data-label={c.label ?? c.state} className={cx('space-y-2 border-t border-line px-4 py-3', here && 'bg-bg-2')} aria-label={c.claim}>
      <div translate="no" className="text-[13.5px] leading-snug font-medium">
        {c.claim}
      </div>
      <div className="space-y-0.5">
        <div className="text-[11.5px] text-fg-3">In the article</div>
        <div translate="no" className="text-[12.5px] leading-snug text-fg-3">
          “{c.quote}”
        </div>
      </div>
      {said.length > 0 && (
        <ul className="space-y-2">
          {said.map((e) => (
            <Evidence key={e.n} e={e} />
          ))}
        </ul>
      )}
      {c.state === 'done' && rest > 0 && (
        <Quiet>{said.length ? `${rest} more ${rest === 1 ? 'result' : 'results'} had nothing to quote.` : `${rest} ${rest === 1 ? 'result' : 'results'} found, none with words to quote.`}</Quiet>
      )}
      {c.state === 'done' && (c.left.own > 0 || c.left.copies > 0) && <Quiet>{`Left out: ${[c.left.own ? `${c.left.own} from the page’s own site` : '', c.left.copies ? `${c.left.copies} repeating the article` : ''].filter(Boolean).join(', ')}.`}</Quiet>}
      {(c.state === 'waiting' || c.state === 'searching' || c.state === 'weighing') && (
        <div role="status" className="flex items-center gap-2 text-[12.5px] text-fg-3">
          <Throbber size={13} />
          <span>{c.state === 'waiting' ? 'Waiting…' : c.state === 'searching' ? 'Searching other sites…' : 'Weighing what was found…'}</span>
        </div>
      )}
      {c.state === 'unchecked' && (
        <div role="alert" className="flex items-start gap-1.5 text-[12.5px] text-fg-2">
          <AlertTriangle size={13} className="mt-0.5 shrink-0 text-warn" />
          <span>{c.unchecked === 'credits' ? 'Not checked: the search allowance ran out.' : `Not checked: ${c.unchecked ?? 'it could not be looked up'}`}</span>
        </div>
      )}
      {c.label && l && (
        <div className="space-y-0.5" role="status">
          <div className="text-[13px] font-semibold">
            <span style={{ textDecorationLine: 'underline', textDecorationStyle: l.line, textDecorationColor: l.color, textDecorationThickness: '2px', textUnderlineOffset: '4px' }}>{CLAIM_LABEL_WORDS[c.label]}</span>
          </div>
          <Quiet>{whyWords(c)}</Quiet>
          {c.note && <Quiet>{`The model’s note: ${c.note}`}</Quiet>}
        </div>
      )}
      {(c.state === 'done' || c.state === 'unchecked') && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-0.5">
          {c.label && tab && (
            <button type="button" className="flex items-center gap-1 text-[12.5px] text-accent hover:underline" onClick={() => void post(`${base(tab.id)}/show`, { claim: c.id }).catch(toastError)}>
              <Eye size={13} />
              Show in page
            </button>
          )}
        </div>
      )}
      {c.state === 'done' && <Dive page={page} c={c} check={check} />}
    </section>
  );
}

function Progress({ check, tab }: { check: ClaimCheck; tab: BrowserTab | undefined }) {
  const r = tab?.reading?.kind === 'claims' ? tab.reading : undefined;
  const step = check.step ?? r?.step ?? 'reading';
  const done = check.done ?? r?.done ?? 0;
  const total = check.total ?? r?.total ?? 0;
  const words = step === 'picking' ? 'Picking claims…' : step === 'searching' ? `Searching ${Math.min(done + 1, total)} of ${total}` : step === 'weighing' ? `Weighing ${Math.min(done + 1, total)} of ${total}` : 'Reading…';
  return (
    <div role="status" className="flex items-center gap-2 px-4 py-3 text-[12.5px] text-fg-3">
      <Throbber size={13} />
      <span className="tnum min-w-0 flex-1">{words}</span>
      {tab && (
        <Button size="sm" variant="secondary" onClick={() => void stop(tab.id)}>
          Stop
        </Button>
      )}
    </div>
  );
}

function Coverage({ check, tab, sends }: { check: ClaimCheck; tab: BrowserTab | undefined; sends: ClaimSends | null }) {
  const cov = check.coverage;
  const busy = cov?.state === 'working';
  const press = () => tab && void post<ClaimsAnswer>(`${base(tab.id)}/coverage`, {}).then(take, toastError);
  return (
    <section className="space-y-2 border-t border-line px-4 py-3" aria-label="How others cover it">
      <h3 className="text-[13px] font-semibold">How others cover it</h3>
      {!cov && (
        <>
          <Button size="sm" variant="secondary" icon={<Search size={13} />} disabled={!tab} onClick={press}>
            How others cover it
          </Button>
          <Quiet>{`Searches the story “${check.story}” on ${sends?.search ?? check.search}, without ${check.site}, then asks ${sends?.model ?? check.model} for a line on each result: one search, one model call.`}</Quiet>
        </>
      )}
      {busy && (
        <div role="status" className="flex items-center gap-2 text-[12.5px] text-fg-3">
          <Throbber size={13} />
          <span>Looking for the same story…</span>
        </div>
      )}
      {cov?.state === 'failed' && (
        <div role="alert" className="flex items-start gap-1.5 text-[12.5px] text-fg-2">
          <AlertTriangle size={13} className="mt-0.5 shrink-0 text-warn" />
          <span>{cov.error === 'credits' ? 'The search allowance ran out.' : (cov.error ?? 'The search failed.')}</span>
        </div>
      )}
      {cov?.state === 'done' && (
        <>
          {cov.items.length > 0 && (
            <ul className="space-y-2.5">
              {cov.items.map((i) => (
                <li key={i.url} className="space-y-0.5">
                  <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-[12.5px]">
                    <span translate="no" className="font-medium">
                      <Link url={i.url}>{i.site}</Link>
                    </span>
                    {i.date && (
                      <span translate="no" className="text-[12px] text-fg-3">
                        {day(i.date)}
                      </span>
                    )}
                  </div>
                  <div translate="no" className="text-[13px] leading-snug">
                    {i.line}
                  </div>
                  <blockquote translate="no" className="border-l-2 border-line pl-2 text-[12px] leading-snug text-fg-3">
                    “{i.quote}”
                  </blockquote>
                </li>
              ))}
            </ul>
          )}
          {!cov.items.length && <Quiet>No other outlet with the same story was found in the days around this article.</Quiet>}
          <Quiet>Each line is the model’s; the quote under it is the outlet’s own words. There is no rating of any outlet.</Quiet>
        </>
      )}
    </section>
  );
}

function Foot({ check }: { check: ClaimCheck }) {
  return (
    <footer className="space-y-1.5 border-t border-line px-4 py-3 text-[11.5px] leading-relaxed text-fg-3">
      <div>This is a search of other pages, not a ruling.</div>
      <div>{`The article’s text went to ${check.model}. Each claim and what was found for it went on to ${check.model}; only the claim’s words went to ${check.search}, never ${check.site}.`}</div>
      <div className="flex flex-wrap gap-x-2 tnum">
        <span>{`${check.used.calls} model ${check.used.calls === 1 ? 'call' : 'calls'}`}</span>
        <span>{`${check.used.searches} ${check.used.searches === 1 ? 'search' : 'searches'}`}</span>
        {check.credits !== undefined && <span>{`${Math.round(check.credits * 10) / 10} search credits`}</span>}
      </div>
    </footer>
  );
}

function FirstCard({ sends, tabId }: { sends: ClaimSends | null; tabId: string }) {
  return (
    <div className="m-4 space-y-3 rounded-xl border border-line bg-bg-2 p-3.5" role="group" aria-label="Before the first check">
      <div className="text-[13px] leading-relaxed">
        {`The article’s text goes to ${sends?.model ?? 'the helper model'}; up to eight claims are searched on ${sends?.search ?? 'your search provider'}, without ${sends?.site || 'the page’s own site'}. About 10 model calls and 10 searches.`}
      </div>
      <div className="text-[12px] leading-snug text-fg-3">Nothing runs unless you press. The result is a search of other pages, not a ruling.</div>
      <div className="flex gap-2">
        <Button
          size="sm"
          onClick={() => {
            try {
              localStorage.setItem(NOTED, '1');
            } catch {
              // Not kept: the card comes again next time.
            }
            void start(tabId);
          }}
        >
          Check claims
        </Button>
        <Button size="sm" variant="secondary" onClick={() => useClaimsUI.setState({ asking: '' })}>
          Not now
        </Button>
      </div>
    </div>
  );
}

/** The foot of reader view's Aa panel: Check claims, with what it sends where. */
export function ReaderClaims({ tab }: { tab: BrowserTab }) {
  const sends = useClaimsUI((s) => s.sends);
  return (
    <div className="space-y-1.5 border-t border-line pt-3" data-i18n="browser">
      <Button size="sm" variant="secondary" icon={<ListChecks size={13} />} onClick={() => void pressClaims(tab.id)}>
        Check claims
      </Button>
      <div className="text-[12px] leading-snug text-fg-3">{`Sends the article’s text to ${sends?.model ?? 'the helper model'} and each claim’s words to ${sends?.search ?? 'your search provider'}, when you press.`}</div>
    </div>
  );
}

export function ClaimsPanel({ tab, onClose }: { tab: BrowserTab | undefined; onClose: () => void }) {
  const { checks, sends, asking, pending, error } = useClaimsUI();
  const page = tab ? highlightKey(tab.url) : null;
  const check = page ? checks[page] : undefined;
  useEffect(listen, []);
  // The server may have gone on while no news reached this page: what it has now is asked for.
  useEffect(() => {
    if (!tab || tab.private) return;
    let live = true;
    api<ClaimsAnswer>(base(tab.id)).then((r) => live && take(r), () => {});
    return () => {
      live = false;
    };
  }, [tab?.id, tab?.url]); // eslint-disable-line react-hooks/exhaustive-deps
  const again = () => tab && void start(tab.id, true);
  const unchecked = check?.claims.filter((c) => c.state === 'unchecked') ?? [];
  return (
    <Panel title="Check claims" onClose={onClose} width={400}>
      <div data-i18n="browser">
        {error && (
          <div role="alert" className="px-4 py-3 text-[12.5px] text-err">
            {error}
          </div>
        )}
        {tab?.reading?.kind === 'claims' && tab.reading.state === 'failed' && !check?.running && (
          <div role="alert" className="px-4 py-3 text-[12.5px] text-err">
            {tab.reading.error}
          </div>
        )}
        {asking && tab && asking === tab.id && !check && <FirstCard sends={sends} tabId={tab.id} />}
        {!check && !asking && !pending && !error && (
          <div className="space-y-3 pb-3">
            <Note>Picks the claims in an article worth checking, looks for evidence on other sites and shows what the sources say. It never runs by itself.</Note>
            {tab && !tab.private && (
              <div className="px-4">
                <Button size="sm" onClick={() => void pressClaims(tab.id)}>
                  Check claims
                </Button>
              </div>
            )}
          </div>
        )}
        {!check && pending && (
          <div role="status" className="flex items-center gap-2 px-4 py-3 text-[12.5px] text-fg-3">
            <Throbber size={13} />
            <span>Reading…</span>
          </div>
        )}
        {check && (
          <>
            <div className="space-y-1.5 px-4 py-3">
              <div translate="no" className="line-clamp-2 text-[14px] leading-snug font-semibold">
                {check.title || check.site}
              </div>
              <div translate="no" className="text-[12px] text-fg-3">
                {check.site}
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[12px] text-fg-3">{check.running ? 'Checking now' : `Checked ${agoWords(check.at)}`}</span>
                {!check.running && (
                  <Button size="sm" variant="secondary" icon={<RefreshCw size={13} />} disabled={pending} onClick={again}>
                    Check again
                  </Button>
                )}
              </div>
            </div>
            {check.running && <Progress check={check} tab={tab} />}
            {!check.running && check.stopped === 'credits' && (
              <div role="alert" className="mx-4 mb-3 flex items-start gap-1.5 rounded-lg bg-bg-2 px-2.5 py-2 text-[12.5px] leading-snug">
                <AlertTriangle size={13} className="mt-0.5 shrink-0 text-warn" />
                <span>
                  {`${check.search}’s allowance ran out, so the check stopped. Not checked: ${unchecked.map((c) => c.claim).join(' · ') || 'nothing'}`}
                </span>
              </div>
            )}
            {!check.running && check.stopped !== 'credits' && check.stoppedWhy && !check.claims.length && (
              <div role="alert" className="px-4 pb-3 text-[12.5px] text-err">
                {check.stoppedWhy}
              </div>
            )}
            {!check.running && !check.claims.length && !check.stoppedWhy && <Note>No claim worth checking was found in this article: opinions, forecasts and what the article already cites a source for are left out.</Note>}
            {check.claims.map((c) => (
              <Card key={c.id} page={check.page} c={c} check={check} tab={tab} />
            ))}
            {!check.running && COVERAGE_BUTTON && <Coverage check={check} tab={tab} sends={sends} />}
            {!check.running && <Foot check={check} />}
          </>
        )}
      </div>
    </Panel>
  );
}
