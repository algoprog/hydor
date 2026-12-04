// Paper mode, in the column beside a page that is a paper (the address bar's Paper chip): the record as the page gives it,
// then looked up; saving it to the Reading list in a project (with its PDF, for the project's agents too), a free copy, the
// works that cite it, the ones you already keep, its citation, a question about it, and never offering it on this site.
// The lookup is sent only for the page whose chip was pressed: on another tab the panel shows what its page says and waits.
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { BookmarkPlus, Check, ChevronDown, ChevronRight, Copy, ExternalLink, EyeOff, FileDown, Sparkles } from 'lucide-react';
import type { BrowserTab } from '@shared/browser';
import type { CitedSort, CitingPaper, PaperCited, PaperHeld, PaperPanel, PaperSaved } from '@shared/reading';
import { go } from '../../lib/nav';
import { toast, toastError } from '../../lib/store';
import { Button, cx, Segmented, Switch, Throbber } from '../../components/ui';
import { LOCALE } from '../../i18n/locale';
import { tr } from '../../i18n/runtime';
import { Select } from '../settings/kit';
import { citedBy, lookUpPaper, newTab, paperOf, savePaper, savePrefs, usePrefs } from './browsing';
import { Note, Panel } from './Panel';
import { useSavePlace } from './SaveButton';

/** The page whose chip was pressed last ("<tab> <address>"): only it is looked up, and each press asks the panel to open. */
export const usePaperUI = create<{ at: number; page: string }>(() => ({ at: 0, page: '' }));
const pageOf = (tab: BrowserTab) => `${tab.id} ${tab.url.split('#')[0]}`;
export const pressPaper = (tab: BrowserTab) => usePaperUI.setState((s) => ({ at: s.at + 1, page: pageOf(tab) }));

/** The host of a page without www., as the site lists hold it. */
export const paperHost = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
};

/** Never offer Paper mode on the tab's site again. */
export function neverPaperHere(tab: BrowserTab) {
  const host = paperHost(tab.url);
  const have = usePrefs.getState().prefs?.paperNeverSites ?? [];
  if (!host) return;
  void savePrefs({ paperNeverSites: [...have.filter((h) => h !== host), host] });
  toast(`No Paper chip on ${host} from now on`, 'ok');
}

const copyText = (text: string) => navigator.clipboard.writeText(text).then(() => toast('Copied', 'ok'), toastError);
const open = (url: string) => void newTab(url);

/** What the lookup sent, and where. */
const SENT: Record<NonNullable<PaperPanel['sent']>, string> = {
  doi: 'Looked up by its DOI at doi.org, Crossref and OpenAlex.',
  arxiv: 'Looked up by its arXiv id at arXiv and OpenAlex.',
  title: 'Looked up by its title at Crossref and arXiv.',
  nothing: 'The page gives no id and no title: nothing was sent.',
};

function Row({ title, children, className }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cx('border-t border-line px-4 py-3', className)}>
      {title && <div className="mb-1.5 text-[13px] font-semibold">{title}</div>}
      {children}
    </div>
  );
}

function Record({ p }: { p: PaperPanel }) {
  const r = p.record;
  const [all, setAll] = useState(false);
  const [more, setMore] = useState(false);
  const names = all || r.authors.length <= 8 ? r.authors : r.authors.slice(0, 7);
  const where = [r.venue, r.year].filter(Boolean).join(', ');
  return (
    <div className="space-y-1.5 px-4 pt-1 pb-3">
      {r.title ? (
        <h2 translate="no" className="text-[15px] leading-snug font-semibold">
          {r.title}
        </h2>
      ) : (
        <div className="text-[13px] text-fg-3">Title not given</div>
      )}
      {r.authors.length ? (
        <div className="text-[12.5px] leading-snug text-fg-2">
          <span translate="no">{names.join(', ')}</span>
          {names.length < r.authors.length && (
            <button type="button" className="ml-1 text-accent hover:underline" onClick={() => setAll(true)}>
              {tr(`and ${r.authors.length - names.length} more`)}
            </button>
          )}
        </div>
      ) : (
        <div className="text-[12.5px] text-fg-3">Authors not given</div>
      )}
      <div className="text-[12.5px] text-fg-3">{where ? <span translate="no">{where}</span> : 'Venue and year not given'}</div>
      {r.doi ? (
        <a href={`https://doi.org/${r.doi}`} onClick={(e) => (e.preventDefault(), open(`https://doi.org/${r.doi}`))} className="block truncate text-[12.5px] text-accent hover:underline" translate="no">
          doi.org/{r.doi}
        </a>
      ) : r.arxiv ? (
        <a href={`https://arxiv.org/abs/${r.arxiv}`} onClick={(e) => (e.preventDefault(), open(`https://arxiv.org/abs/${r.arxiv}`))} className="block truncate text-[12.5px] text-accent hover:underline" translate="no">
          arXiv:{r.arxiv}
        </a>
      ) : (
        <div className="text-[12.5px] text-fg-3">No DOI given</div>
      )}
      {r.abstract ? (
        <div>
          <button type="button" aria-expanded={more} onClick={() => setMore((m) => !m)} className="flex items-center gap-1 text-[12.5px] text-fg-2 hover:text-fg">
            {more ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <span>Abstract</span>
          </button>
          {more && (
            <p translate="no" className="mt-1 text-[12.5px] leading-relaxed text-fg-2">
              {r.abstract}
            </p>
          )}
        </div>
      ) : (
        <div className="text-[12.5px] text-fg-3">No abstract given</div>
      )}
    </div>
  );
}

function Save({ tab, p, onSaved }: { tab: BrowserTab; p: PaperPanel; onSaved: () => void }) {
  const where = useSavePlace();
  const [pdf, setPdf] = useState(true);
  const [agents, setAgents] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<PaperSaved | null>(null);
  const project = where.place.space ?? '';
  const canAgents = !!project && pdf && p.pdf;
  const save = async () => {
    setBusy(true);
    try {
      setSaved(await savePaper(tab.id, { project: project || null, pdf: pdf && p.pdf, agents: agents && canAgents }));
      onSaved();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Row title="Save to a project">
      <div className="space-y-2.5">
        <Select<string>
          label="Project"
          value={project}
          onChange={(space) => where.pick({ space: space || null })}
          options={[{ value: '', label: 'No project' }, ...(where.spaces ?? []).map((s) => ({ value: s.id, label: <span translate="no">{s.name}</span> }))]}
          width={300}
        />
        <label className={cx('flex items-center gap-2.5 text-[13px] text-fg-2', !p.pdf && 'opacity-50')}>
          <span className="min-w-0 flex-1">Paper PDF</span>
          <Switch on={pdf && p.pdf} disabled={!p.pdf} label="Paper PDF" onChange={setPdf} />
        </label>
        <label className={cx('flex items-center gap-2.5 text-[13px] text-fg-2', !canAgents && 'opacity-50')}>
          <span className="min-w-0 flex-1">Let this project’s agents read it</span>
          <Switch on={agents && canAgents} disabled={!canAgents} label="Let this project’s agents read it" onChange={setAgents} />
        </label>
        <Button size="sm" variant="primary" className="w-full" disabled={busy || !p.record.title} icon={busy ? <Throbber size={14} /> : <BookmarkPlus size={14} />} onClick={() => void save()}>
          Save
        </Button>
        {saved && (
          <div role="status" className="space-y-1 text-[12.5px] leading-snug text-fg-2">
            <div className="flex items-start gap-1.5">
              <Check size={14} className="mt-px shrink-0 text-ok" />
              <span>
                {saved.added ? 'Saved to the Reading list' : 'Already in the Reading list: its record was completed'}
                {saved.project && (
                  <>
                    {' · '}
                    <span translate="no">{saved.project}</span>
                  </>
                )}
                {saved.pdf === 'tab' && ' · its PDF, read with your sign-in'}
                {saved.pdf === 'open' && ' · an open copy’s PDF'}
                {saved.agents && ' · the project’s agents can read it'}
              </span>
            </div>
            {saved.notes.map((n) => (
              <div key={n} className="text-warn">
                {n}
              </div>
            ))}
            <button type="button" className="text-accent hover:underline" onClick={() => go('/apps/t/reading-list')}>
              Open the Reading list
            </button>
          </div>
        )}
      </div>
    </Row>
  );
}

function Free({ tab, p, onSaved }: { tab: BrowserTab; p: PaperPanel; onSaved: () => void }) {
  const where = useSavePlace();
  const [busy, setBusy] = useState(false);
  const f = p.free;
  const savePdf = async () => {
    setBusy(true);
    try {
      const r = await savePaper(tab.id, { project: where.place.space, pdf: 'open' });
      toast(r.pdf ? 'The open copy’s PDF is saved with the paper' : (r.notes[0] ?? 'The paper is saved; it had a PDF already'), r.pdf || !r.notes.length ? 'ok' : 'error');
      onSaved();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Row title="Free copy">
      {f === undefined ? (
        <div className="text-[12.5px] text-fg-3">Not looked up yet</div>
      ) : f === null ? (
        <div className="text-[12.5px] text-fg-3">No free copy known</div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-[13px] text-fg-2">
            Open copy: <span translate="no">{f.host}</span>
          </span>
          <Button size="sm" variant="secondary" icon={<ExternalLink size={13} />} onClick={() => open(f.url)}>
            Open
          </Button>
          {f.pdf && (
            <Button size="sm" variant="secondary" disabled={busy} icon={busy ? <Throbber size={13} /> : <FileDown size={13} />} onClick={() => void savePdf()}>
              Save PDF
            </Button>
          )}
        </div>
      )}
    </Row>
  );
}

function CitingRow({ tab, w, onSaved }: { tab: BrowserTab; w: CitingPaper; onSaved: () => void }) {
  const where = useSavePlace();
  const [saved, setSaved] = useState(false);
  const authors = w.authors.split(', ');
  return (
    <li className="space-y-0.5 py-1.5">
      <div translate="no" className="text-[13px] leading-snug">
        {w.title}
      </div>
      <div className="truncate text-[11.5px] text-fg-3" translate="no">
        {[authors.length > 3 ? `${authors.slice(0, 3).join(', ')} …` : w.authors, w.venue, w.year].filter(Boolean).join(' · ')}
      </div>
      <div className="flex items-center gap-3 text-[12px]">
        <span className="tnum min-w-0 flex-1 text-fg-3">Cited by {w.cited.toLocaleString(LOCALE)}</span>
        <button type="button" className="text-accent hover:underline" onClick={() => open(w.url)}>
          Open
        </button>
        <button
          type="button"
          disabled={saved}
          className="text-accent hover:underline disabled:text-fg-3 disabled:no-underline"
          onClick={() => void savePaper(tab.id, { project: where.place.space, work: w.id }).then(() => (setSaved(true), onSaved()), toastError)}
        >
          {saved ? 'Saved' : 'Save'}
        </button>
      </div>
    </li>
  );
}

function CitedBy({ tab, p, onSaved }: { tab: BrowserTab; p: PaperPanel; onSaved: () => void }) {
  const [shown, setShown] = useState(false);
  const [sort, setSort] = useState<CitedSort>('most');
  const [list, setList] = useState<PaperCited | null>(null);
  useEffect(() => {
    if (!shown) return;
    let live = true;
    setList(null);
    citedBy(tab.id, sort).then(
      (l) => live && setList(l),
      (e) => live && setList({ rows: [], error: e instanceof Error ? e.message : String(e) }),
    );
    return () => {
      live = false;
    };
  }, [shown, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  const count = p.cited?.count;
  return (
    <Row>
      <button type="button" disabled={!count} aria-expanded={shown} onClick={() => setShown((s) => !s)} className="flex w-full items-center gap-1.5 text-left text-[13px] font-semibold disabled:cursor-default disabled:text-fg-3">
        <span className="tnum min-w-0 flex-1">{count !== undefined ? `Cited by ${count.toLocaleString(LOCALE)}` : p.sent ? 'Citations not known' : 'Cited by: not looked up yet'}</span>
        {!!count && (shown ? <ChevronDown size={14} /> : <ChevronRight size={14} />)}
      </button>
      {shown && (
        <div className="mt-2">
          <Segmented<CitedSort>
            size="sm"
            value={sort}
            onChange={setSort}
            options={[
              { value: 'most', label: 'Most cited' },
              { value: 'newest', label: 'Newest' },
            ]}
          />
          {!list ? (
            <div className="flex justify-center py-3">
              <Throbber size={16} />
            </div>
          ) : list.error ? (
            <div role="status" className="pt-2 text-[12.5px] text-warn">
              {list.error}
            </div>
          ) : !list.rows.length ? (
            <div className="pt-2 text-[12.5px] text-fg-3">No citing works listed</div>
          ) : (
            <ul className="mt-1 divide-y divide-line">
              {list.rows.map((w) => (
                <CitingRow key={w.id} tab={tab} w={w} onSaved={onSaved} />
              ))}
            </ul>
          )}
        </div>
      )}
    </Row>
  );
}

function Held({ h }: { h: PaperHeld }) {
  const sub = [h.project, h.status].filter(Boolean);
  return (
    <li className="py-1">
      {h.url ? (
        <button type="button" translate="no" onClick={() => open(h.url)} className="block text-left text-[13px] leading-snug hover:text-accent">
          {h.title}
        </button>
      ) : (
        <div translate="no" className="text-[13px] leading-snug">
          {h.title}
        </div>
      )}
      <div className="truncate text-[11.5px] text-fg-3">
        {h.project ? <span translate="no">{h.project}</span> : 'No project'}
        {sub.length > 0 && h.status ? ` · ${h.status}` : ''}
      </div>
    </li>
  );
}

function Body({ tab, onAsk }: { tab: BrowserTab; onAsk: (tab: BrowserTab, title: string) => void }) {
  const pressed = usePaperUI((s) => s.page) === pageOf(tab);
  const [p, setP] = useState<PaperPanel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);
  const [asked, setAsked] = useState(false);
  const [again, setAgain] = useState(0);
  // The record as the page gives it (nothing is sent); then, for the page whose chip was pressed, the lookup.
  useEffect(() => {
    let live = true;
    setError(null);
    void (async () => {
      try {
        const first = await paperOf(tab.id);
        if (!live) return;
        setP(first);
        // Looked up once; a lookup that left a note (something did not answer) is tried again.
        if (!(pressed || asked) || (first.sent && !first.notes.length)) return;
        setLooking(true);
        const full = await lookUpPaper(tab.id);
        if (live) setP(full);
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (live) setLooking(false);
      }
    })();
    return () => {
      live = false;
    };
  }, [pressed, asked, again]); // eslint-disable-line react-hooks/exhaustive-deps
  const refresh = () => setAgain((n) => n + 1);
  if (error)
    return (
      <>
        <Note>{error}</Note>
      </>
    );
  if (!p)
    return (
      <div className="flex justify-center py-8">
        <Throbber size={20} />
      </div>
    );
  return (
    <div className="pb-2">
      <div role="status" className="flex items-center gap-2 px-4 py-2 text-[12px] leading-snug text-fg-3">
        {looking ? (
          <>
            <Throbber size={12} className="shrink-0" />
            <span>Looking it up…</span>
          </>
        ) : p.sent ? (
          <span>{SENT[p.sent]}</span>
        ) : (
          <>
            <span className="min-w-0 flex-1">Read from the page. Nothing has been sent.</span>
            <Button size="sm" variant="secondary" onClick={() => setAsked(true)}>
              Look it up
            </Button>
          </>
        )}
      </div>
      {p.notes.map((n) => (
        <div key={n} className="px-4 pb-1 text-[12px] leading-snug text-warn">
          {n}
        </div>
      ))}
      {p.same && (
        <div className="mx-4 mb-2 rounded-lg bg-accent-soft px-3 py-2 text-[12.5px] text-accent">
          {p.same.project ? (
            <span translate="no">{tr(`Already in ${p.same.project}`)}</span>
          ) : (
            'Already in your Reading list'
          )}
        </div>
      )}
      <Record p={p} />
      <Save tab={tab} p={p} onSaved={refresh} />
      <Free tab={tab} p={p} onSaved={refresh} />
      <CitedBy tab={tab} p={p} onSaved={refresh} />
      <Row title="You have these">
        {p.close.length ? (
          <ul>
            {p.close.map((h) => (
              <Held key={h.id} h={h} />
            ))}
          </ul>
        ) : (
          <div className="text-[12.5px] text-fg-3">{p.same ? 'No other close papers in your Reading list' : 'None close in your Reading list'}</div>
        )}
      </Row>
      <Row title="Copy citation">
        <div className="flex gap-2">
          <Button size="sm" variant="secondary" disabled={!p.bibtex} icon={<Copy size={13} />} onClick={() => void copyText(p.bibtex)}>
            BibTeX
          </Button>
          <Button size="sm" variant="secondary" disabled={!p.apa} icon={<Copy size={13} />} onClick={() => void copyText(p.apa)}>
            APA
          </Button>
        </div>
      </Row>
      <Row>
        <Button size="sm" variant="secondary" className="w-full" icon={<Sparkles size={13} />} onClick={() => onAsk(tab, p.record.title)}>
          Ask about this paper
        </Button>
      </Row>
      <Row>
        <button type="button" onClick={() => neverPaperHere(tab)} className="flex items-center gap-2 text-[12.5px] text-fg-3 hover:text-fg">
          <EyeOff size={13} />
          Never on this site
        </button>
      </Row>
    </div>
  );
}

export function PaperModePanel({ tab, onAsk, onClose }: { tab: BrowserTab | undefined; onAsk: (tab: BrowserTab, title: string) => void; onClose: () => void }) {
  return (
    <Panel title="Paper" onClose={onClose} width={380}>
      <div data-i18n="paper">
        {!tab || tab.private ? (
          <Note>Nothing is read or sent from a private tab.</Note>
        ) : !tab.paper ? (
          <Note>This page is not a paper. On a paper’s page, the address bar shows Paper.</Note>
        ) : (
          <Body key={pageOf(tab)} tab={tab} onAsk={onAsk} />
        )}
      </div>
    </Panel>
  );
}
