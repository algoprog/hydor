// Clean search results in your own browser: the lists of sites to never show and to show first, the layouts the app reads results
// pages by, and the "N hidden" chip in the address bar. The desktop app does the hiding inside the page (desktop/tweaks-preload.cjs);
// this page keeps the lists with the server and shows what the app counted.
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { Plus, Trash2 } from 'lucide-react';
import type { SerpMode, SerpState } from '@shared/serp';
import type { TweakInfo } from '@shared/tweaks';
import type { BrowserTab } from '@shared/browser';
import { api, del, enc, post, put } from '../../lib/api';
import { toast, toastError, useToasts } from '../../lib/store';
import { Button, cx, IconButton, inputCls, Switch, Throbber } from '../../components/ui';
import { Group, Row } from '../settings/kit';
import { LOCALE } from '../../i18n/locale';
import { desktopBrowser, savePrefs, usePrefs, useTabState } from './browsing';
import { Chips } from './TranslationSettings';
import { changeTweak, listTweaks, removeTweak, useTweakChanges } from './tweaks';

// ---- the lists and the switches, as the server has them ----------------------------------------------------------

export const useSerp = create<{ state: SerpState | null }>(() => ({ state: null }));

export async function loadSerp() {
  try {
    useSerp.setState({ state: await api<SerpState>('/api/browser/browsing/serp') });
  } catch {}
}

const take = (r: SerpState) => useSerp.setState({ state: { settings: r.settings, never: r.never, first: r.first, layouts: r.layouts, max: r.max } });

export async function saveSerp(p: Partial<SerpState['settings']>): Promise<boolean> {
  try {
    take(await put<SerpState>('/api/browser/browsing/serp', p));
    return true;
  } catch (e) {
    toastError(e);
    return false;
  }
}

/** Puts a site (or many, as text) in one list; how many were added. */
export async function addSerpSites(mode: SerpMode, o: { site: string } | { text: string }): Promise<number | null> {
  try {
    const r = await post<SerpState & { added: number; skipped: number }>('/api/browser/browsing/serp/sites', { mode, ...o });
    take(r);
    return r.added;
  } catch (e) {
    toastError(e);
    return null;
  }
}

export async function removeSerpSite(site: string): Promise<boolean> {
  try {
    take(await del<SerpState>(`/api/browser/browsing/serp/sites/${enc(site)}`));
    return true;
  } catch (e) {
    toastError(e);
    return false;
  }
}

/** What the right-click menu of a results page asked: a site into a list, with a way back. */
export async function serpSiteCommand(site: string, mode: SerpMode) {
  const before = useSerp.getState().state;
  const was: SerpMode | null = before?.never.includes(site) ? 'never' : before?.first.includes(site) ? 'first' : null;
  if ((await addSerpSites(mode, { site })) === null) return;
  const undo = async () => {
    if (was) await addSerpSites(was, { site });
    else await removeSerpSite(site);
  };
  useToasts.getState().push('ok', mode === 'never' ? `${site} will not show in search results` : `${site} shows first in search results`, { label: 'Undo', run: () => void undo() });
}

// ---- the chip in the address bar ---------------------------------------------------------------------------------

/** What the "N hidden" chip says of a tab (PageChips.tsx draws it): null while its page hides nothing, or without the desktop app. */
export function useSerpHidden(tab: BrowserTab): { hidden: number; revealed: boolean; action: string } | null {
  const hidden = useTabState((s) => s.byTab[tab.id]?.serpHidden) ?? 0;
  const revealed = useTabState((s) => s.byTab[tab.id]?.serpRevealed) ?? false;
  if (!desktopBrowser()?.serpReveal || (hidden < 1 && !revealed)) return null;
  const action = revealed ? 'Hide the results again' : hidden === 1 ? 'Show the 1 hidden result' : `Show the ${hidden} hidden results`;
  return { hidden, revealed, action };
}

/** The chip pressed: the hidden results show dimmed where they were, and pressed again they are hidden. */
export function toggleSerpReveal(tab: string) {
  void desktopBrowser()?.serpReveal?.(tab, !useTabState.getState().byTab[tab]?.serpRevealed);
}

// ---- Browser settings → Search → Search results --------------------------------------------------------------------

/** A list of sites to add to, remove from, import and export. */
function SiteList({ mode, title, hint, none, sites, max }: { mode: SerpMode; title: string; hint: string; none: string; sites: string[]; max: number }) {
  const [draft, setDraft] = useState('');
  const [importing, setImporting] = useState(false);
  const [text, setText] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const add = async () => {
    const s = draft.trim();
    if (!s) return;
    if ((await addSerpSites(mode, { site: s })) !== null) setDraft('');
  };
  const importText = async (t: string) => {
    const n = await addSerpSites(mode, { text: t });
    if (n === null) return;
    toast(n === 1 ? '1 site added' : `${n} sites added`);
    setText('');
    setImporting(false);
  };
  const exportList = async () => {
    try {
      const r = await api<{ text: string }>(`/api/browser/browsing/serp/export?mode=${mode}`);
      const url = URL.createObjectURL(new Blob([r.text], { type: 'text/plain' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = mode === 'never' ? 'never-show.txt' : 'show-first.txt';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      toastError(e);
    }
  };
  return (
    <Row label={title} hint={hint}>
      <div className="mt-2 space-y-2">
        <Chips items={sites.map((s) => ({ id: s, text: s }))} label={(s) => `Remove ${s}`} onRemove={(s) => void removeSerpSite(s)} none={none} />
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void add()}
            placeholder="example.com"
            spellCheck={false}
            aria-label={`Add a site to ${title}`}
            translate="no"
            className={cx(inputCls, 'min-w-0 sm:max-w-64 sm:flex-1')}
          />
          <Button size="sm" variant="secondary" icon={<Plus size={14} />} disabled={!draft.trim() || sites.length >= max} onClick={() => void add()}>
            Add
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setImporting((o) => !o)}>
            Import
          </Button>
          <Button size="sm" variant="secondary" disabled={!sites.length} onClick={() => void exportList()}>
            Export
          </Button>
        </div>
        {importing && (
          <div className="space-y-2">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={'example.com\n*://*.example.org/*'}
              rows={5}
              spellCheck={false}
              aria-label={`Sites to add to ${title}, one on each line`}
              translate="no"
              className={cx(inputCls, 'h-auto resize-y py-2 font-mono text-[12.5px]')}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" disabled={!text.trim()} onClick={() => void importText(text)}>
                Add these sites
              </Button>
              <Button size="sm" variant="secondary" onClick={() => file.current?.click()}>
                From a file…
              </Button>
              <input
                ref={file}
                type="file"
                accept=".txt,text/plain"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) void f.text().then(importText);
                }}
              />
              <span className="text-[12px] text-fg-3">One site on each line; a uBlacklist list works as it is.</span>
            </div>
          </div>
        )}
      </div>
    </Row>
  );
}

const when = (ms: number) => new Date(ms).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });

/** The layouts the app reads each engine's results page by, and a button to ask for newer ones. */
function Layouts({ layouts }: { layouts: SerpState['layouts'] }) {
  const [busy, setBusy] = useState(false);
  const update = async () => {
    setBusy(true);
    try {
      const r = await post<{ result: { fetched: string[]; unchanged: string[]; failed: string[] } }>('/api/browser/browsing/serp/layouts/update', {});
      await loadSerp();
      toast(r.result.failed.length && !r.result.fetched.length ? 'The layouts could not be checked now' : r.result.fetched.length ? 'Search engine layouts updated' : 'The layouts are up to date', r.result.failed.length && !r.result.fetched.length ? 'error' : 'info');
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  const checked = Math.max(0, ...layouts.map((l) => l.checkedAt ?? 0));
  return (
    <Row
      label="Search engine layouts"
      hint={checked ? `How each search engine’s results page is read. Checked ${when(checked)}.` : 'How each search engine’s results page is read. The app looks for newer ones now and then.'}
      control={
        <Button size="sm" variant="secondary" disabled={busy} icon={busy ? <Throbber size={12} /> : undefined} onClick={() => void update()}>
          Update now
        </Button>
      }
    >
      <ul className="mt-2 space-y-1">
        {layouts.map((l) => (
          <li key={l.engine} className="flex min-h-7 flex-wrap items-center gap-x-2 text-[13px]">
            <span translate="no" className="min-w-0">
              {l.name}
            </span>
            <span translate="no" className="tnum rounded-md bg-bg-3 px-1.5 py-0.5 text-[12px] text-fg-2">
              v{l.version}
            </span>
            {l.stale && <span className="rounded-full bg-warn/15 px-2 py-0.5 text-[11.5px] text-warn">May be out of date</span>}
          </li>
        ))}
      </ul>
    </Row>
  );
}

/** The Search results group of Browser settings. */
export function SearchResultsGroup() {
  const state = useSerp((s) => s.state);
  useEffect(() => void loadSerp(), []);
  if (!state) return null;
  const s = state.settings;
  const sw = (key: keyof SerpState['settings'], label: string) => <Switch on={s[key]} label={label} onChange={(v) => void saveSerp({ [key]: v })} />;
  return (
    <Group title="Search results">
      <Row
        label="Hide AI overviews"
        hint="Google’s searches from the address bar ask for its plain web results, and the AI boxes of other search engines are hidden. DuckDuckGo’s Search Assist is turned off in its own settings, not here."
        control={sw('hideAi', 'Hide AI overviews')}
      />
      <Row label="Hide sponsored results" hint="Hides the ads at the top of results pages, whatever the ad blocker is set to" control={sw('hideSponsored', 'Hide sponsored results')} />
      <SiteList mode="never" title="Never show these sites" hint="Hidden in the results pages of Google, Bing, DuckDuckGo, Brave, Ecosia and Startpage. Right-click a result to add its site; a private tab uses the list too and never adds to it." none="No sites yet" sites={state.never} max={state.max} />
      <SiteList mode="first" title="Show these sites first" hint="Moved to the top of the results, in the order they came" none="No sites yet" sites={state.first} max={state.max} />
      <Row label="Leave blocked sites out of agents’ web searches" hint="Agents see fewer results and are told only how many were left out, never which sites" control={sw('agents', 'Leave blocked sites out of agents’ web searches')} />
      <Row label="Leave blocked sites out of the address bar’s suggestions" hint="Pages of those sites are not suggested from your history; bookmarks and open tabs still are" control={sw('suggest', 'Leave blocked sites out of the address bar’s suggestions')} />
      <Layouts layouts={state.layouts} />
    </Group>
  );
}

/** The sites a tweak is for, from its address patterns. */
const sitesOf = (t: TweakInfo) => [...new Set(t.matches.map((m) => m.replace(/^[a-z*]+:\/\//, '').replace(/\/.*$/, '')))].join(', ');

/**
 * The Site tweaks group: one switch for everything that changes how a site looks or works inside a page (the padlock has one for each
 * site), then every tweak of your own (Change this site…), each with its switch and Delete.
 */
export function SiteTweaksGroup() {
  const prefs = usePrefs((s) => s.prefs);
  const [mine, setMine] = useState<TweakInfo[] | null>(null);
  const changes = useTweakChanges((s) => s.n);
  useEffect(() => {
    let live = true;
    listTweaks().then(
      (r) => live && setMine(r.tweaks.filter((t) => t.source === 'words' || t.source === 'picker')),
      () => live && setMine([]),
    );
    return () => void (live = false);
  }, [changes]);
  if (!prefs) return null;
  return (
    <Group title="Site tweaks">
      <Row
        label="Run site tweaks"
        hint="Changes to how a site looks inside its pages: your own tweaks, and hiding results you chose to hide. Turning this off puts every site back as it was sent."
        control={<Switch on={prefs.siteTweaks} label="Run site tweaks" onChange={(v) => void savePrefs({ siteTweaks: v })} />}
      />
      {mine?.length === 0 && <div className="px-4 py-3 text-[12.5px] leading-snug text-fg-3">None of your own yet: click the padlock on a page, then Change this site….</div>}
      {mine?.map((t) => (
        <Row
          key={t.id}
          label={<span translate="no">{t.name}</span>}
          hint={
            <span translate="no" className="break-all">
              {sitesOf(t)}
            </span>
          }
          control={
            <span className="flex items-center gap-1.5">
              <Switch on={t.enabled !== false} label={t.name ?? 'Tweak'} onChange={(v) => void changeTweak(t.id, { enabled: v })} />
              <IconButton label="Delete" size="sm" onClick={() => void removeTweak(t.id)}>
                <Trash2 size={14} />
              </IconButton>
            </span>
          }
        />
      ))}
    </Group>
  );
}
