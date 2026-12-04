// You've seen this before: the address bar's chip when the page in front is close to something of yours (a note, a project's
// document, a saved page or paper, a wiki article, a highlight), and the column beside the page that lists what matched, each
// with Open and Not useful, and at its foot Not on this site and Settings. It is all worked out on this computer, with no model
// and nothing sent (server/browser/seen/). Never in a private tab.
import { useCallback, useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { BookMarked, BookOpen, FileText, Highlighter, Sparkles } from 'lucide-react';
import type { BrowserTab } from '@shared/browser';
import type { SeenMatch, SeenResult, SeenSource, SeenStats, TabSeen } from '@shared/seen';
import { api, enc, post, put } from '../../lib/api';
import { go, openFile } from '../../lib/nav';
import { toastError } from '../../lib/store';
import { Button, cx } from '../../components/ui';
import { tr } from '../../i18n/runtime';
import { goTo, showHighlight, usePrefs } from './browsing';
import { Note, Panel } from './Panel';

const BASE = '/api/browser/browsing/seen';

/** The last press of the chip: which tab. */
export const useSeenUI = create<{ at: number; tab: string }>(() => ({ at: 0, tab: '' }));
export const pressSeen = (tab: string) => useSeenUI.setState((s) => ({ at: s.at + 1, tab }));

export const SeenIcon = Sparkles;

const host = (url: string) => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
};

// ---- the sites with a switch of their own --------------------------------------------------------------------------------

type Site = { host: string; on: boolean };

/** The sites with a switch of their own, as the server keeps them (never anything of a private tab). */
export function useSeenSites(want: boolean) {
  const [sites, setSites] = useState<Site[] | null>(null);
  useEffect(() => {
    if (!want) return;
    let live = true;
    api<{ sites: Site[] }>(`${BASE}/sites`).then((r) => live && setSites(r.sites), () => {});
    return () => void (live = false);
  }, [want]);
  const set = (h: string, on: boolean | null, tab?: string) => put<{ sites: Site[] }>(`${BASE}/sites`, { host: h, on, ...(tab ? { tab } : {}) }).then((r) => setSites(r.sites), toastError);
  return { sites, set };
}

/** The padlock's switch for the tab's site: shown while the feature is on, on a page that may be looked at. */
export function useSeenSite(tab: BrowserTab | undefined) {
  const on = usePrefs((s) => s.prefs?.seenBefore);
  const { sites, set } = useSeenSites(!!tab && !!on);
  const h = tab ? host(tab.url) : '';
  const mine = sites?.find((s) => h === s.host || h.endsWith(`.${s.host}`));
  return { shown: !!tab && !!on && !!h && !!sites, on: mine ? mine.on : true, set: (v: boolean) => void set(h, v ? null : false, tab?.id) };
}

/** What it showed so far, for Browser settings. */
export function useSeenStats(want: boolean) {
  const [stats, setStats] = useState<SeenStats | null>(null);
  useEffect(() => {
    if (!want) return;
    let live = true;
    api<SeenStats>(`${BASE}/stats`).then((r) => live && setStats(r), () => {});
    return () => void (live = false);
  }, [want]);
  return stats;
}

// ---- the chip --------------------------------------------------------------------------------------------------------------

const KIND: Record<SeenSource, { one: string; many: string; icon: typeof FileText }> = {
  notes: { one: 'note', many: 'notes', icon: BookMarked },
  docs: { one: 'document', many: 'documents', icon: FileText },
  wiki: { one: 'wiki article', many: 'wiki articles', icon: BookOpen },
  highlights: { one: 'highlight', many: 'highlights', icon: Highlighter },
};

/** What the chip says: "2 notes · Project X", "a saved page · Papers", "1 highlight". */
export function SeenLabel({ seen }: { seen: TabSeen }) {
  const k = KIND[seen.source];
  // Notes about you and highlights are their own place.
  const place = seen.place && seen.place !== 'Notes' && seen.place !== 'Highlights' ? seen.place : '';
  return (
    <span data-i18n="seen" className="flex min-w-0 items-center gap-1">
      {seen.saved && seen.count === 1 ? <span>a saved page</span> : (<><span className="tnum">{seen.count}</span> <span>{seen.count === 1 ? k.one : k.many}</span></>)}
      {place && (
        <>
          <span aria-hidden>·</span>
          <span translate="no" className="min-w-0 truncate">{place}</span>
        </>
      )}
    </span>
  );
}

export const seenIconFor = (s: SeenSource) => KIND[s].icon;

// ---- the column -------------------------------------------------------------------------------------------------------------

function open(m: SeenMatch) {
  if (m.source === 'notes') return go(`/settings?s=memory&note=${enc(m.ref)}`);
  if (m.source === 'highlights') return void showHighlight(m.ref);
  // A saved page opens as a tab, the page itself; a document or wiki article in its project's files.
  if (m.url) return void goTo(m.url, { newTab: true });
  if (m.path) return openFile(m.path);
}

const WHERE: Record<SeenSource, string> = { notes: 'Note', docs: 'Document', wiki: 'Wiki', highlights: 'Highlight' };

/** A note with no title of its own is named by its first words: they are the passage, which shows below, so the title is left out. */
const titleIsPassage = (m: SeenMatch) => {
  const t = m.title.replace(/(…|\.\.\.)$/, '').trim();
  return !t || m.passage.trim().startsWith(t);
};

function MatchRow({ m, onOpen, onNot }: { m: SeenMatch; onOpen: () => void; onNot: () => void }) {
  return (
    <li className="space-y-1 border-b border-line px-4 py-3">
      {!titleIsPassage(m) && (
        <div className="flex min-w-0 items-baseline gap-1.5">
          <span translate="no" className="min-w-0 truncate text-[13.5px] font-medium">{m.title}</span>
        </div>
      )}
      <div className="flex min-w-0 items-center gap-1 text-[12px] text-fg-3">
        <span>{m.saved ? 'Saved page' : WHERE[m.source]}</span>
        {m.place && m.place !== 'Notes' && m.place !== 'Highlights' && (
          <>
            <span aria-hidden>·</span>
            <span translate="no" className="min-w-0 truncate">{m.place}</span>
          </>
        )}
      </div>
      <p translate="no" className="line-clamp-2 text-[12.5px] leading-snug break-words text-fg-2">{m.passage}</p>
      <div className="flex gap-2 pt-0.5">
        <Button size="sm" variant="secondary" onClick={onOpen}>
          Open
        </Button>
        <Button size="sm" variant="ghost" onClick={onNot}>
          Not useful
        </Button>
      </div>
    </li>
  );
}

export function SeenPanel({ tab, onClose }: { tab: BrowserTab | undefined; onClose: () => void }) {
  const press = useSeenUI();
  const [res, setRes] = useState<SeenResult | null>(null);
  const [error, setError] = useState('');
  const turn = useRef(0);
  const id = press.tab || tab?.id || '';
  const siteSwitch = useSeenSites(true);

  const load = useCallback(async () => {
    const mine = ++turn.current;
    setError('');
    try {
      const r = await post<SeenResult>(`${BASE}/match`, { tab: id });
      if (mine === turn.current) setRes(r);
    } catch (e) {
      if (mine === turn.current) setError((e as Error).message);
    }
  }, [id]);

  // The column is about the page in front: it reads again when the tab goes to another page.
  const url = tab?.url ?? '';
  useEffect(() => {
    setRes(null);
    if (id) void load();
  }, [press.at, id, url]); // eslint-disable-line react-hooks/exhaustive-deps

  const opened = (m: SeenMatch) => {
    void post(`${BASE}/opened`, { tab: id, source: m.source }).catch(() => {});
    open(m);
  };
  const not = async (m: SeenMatch) => {
    setRes((r) => r && { ...r, matches: r.matches.filter((x) => !(x.source === m.source && x.ref === m.ref)) });
    try {
      await post(`${BASE}/mute`, { tab: id, source: m.source, ref: m.ref, ...(m.path ? { path: m.path } : {}) });
    } catch (e) {
      toastError(e);
      void load();
    }
  };
  const off = async () => {
    if (!res?.site) return;
    await siteSwitch.set(res.site, false, id);
    onClose();
  };

  return (
    <Panel title="You’ve seen this before" onClose={onClose}>
      {error ? (
        <Note>{error}</Note>
      ) : !res ? (
        <Note>Looking…</Note>
      ) : res.matches.length === 0 ? (
        <Note>Nothing of yours is close to this page now.</Note>
      ) : (
        <ul>
          {res.matches.map((m) => (
            <MatchRow key={`${m.source}:${m.ref}`} m={m} onOpen={() => opened(m)} onNot={() => void not(m)} />
          ))}
        </ul>
      )}
      <div className={cx('flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-[12.5px]')}>
        {!!res?.site && (
          <button type="button" className="text-accent hover:underline" onClick={() => void off()}>
            Not on this site
          </button>
        )}
        <button type="button" className="text-accent hover:underline" onClick={() => go('/browser?panel=settings')}>
          Settings
        </button>
      </div>
      <Note>{tr('Found on this computer, in your notes, documents, wiki and highlights. Nothing is sent anywhere.')}</Note>
    </Panel>
  );
}
