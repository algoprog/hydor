// Change this site… as the Browser page asks for it: the server's routes (server/browser/tweaks-routes.ts), the desktop app's part on a tab
// (the map, the trial and the picker), and what the column beside the page was asked to open with. Nothing of a private tab goes anywhere:
// the buttons are not there for one, and the server and the app refuse it too.
import { create } from 'zustand';
import type { BrowserTab } from '@shared/browser';
import { cleanPageMap, mapBytes, mapText, type PageMap } from '@shared/tweak-map';
import type { StoredRule, Tweak, TweakDraft, TweakInfo, TweakTrial, TweakWritten } from '@shared/tweaks';
import { api, del, enc, patch, post } from '../../lib/api';
import { toastError } from '../../lib/store';
import { desktopBrowser, ownBrowserHere } from './browsing';

const BASE = '/api/browser/browsing/tweaks';

/** Whether this tab's page can be changed from here: your own tab in the desktop app, on a web page, not private. */
export const canChange = (tab: BrowserTab | undefined): tab is BrowserTab => !!tab && !tab.private && /^https?:/i.test(tab.url) && ownBrowserHere() && !!desktopBrowser()?.pageMap;

/** The column's request: what it opens with, for which tab (`at` counts the presses, so each one opens it). */
export const useTweakUI = create<{ at: number; mode: 'new' | 'words' | 'rewrite'; tab: string; id?: string }>(() => ({ at: 0, mode: 'new', tab: '' }));
export const openTweaks = (tab: BrowserTab, mode: 'new' | 'words' | 'rewrite', id?: string) => useTweakUI.setState((s) => ({ at: s.at + 1, mode, tab: tab.id, id }));

/** Counts the changes to your tweaks, so every list of them reads again. */
export const useTweakChanges = create<{ n: number }>(() => ({ n: 0 }));
const changed = () => useTweakChanges.setState((s) => ({ n: s.n + 1 }));

/** What was typed for a tab's page and not yet kept: it stays when the column closes or you look at another tab. */
export const typed = new Map<string, string>();

export interface TweakList {
  on: boolean;
  offSites: string[];
  siteOn?: boolean;
  tweaks: TweakInfo[];
  writer?: { model: string; again: string; local: boolean };
}

/** Every tweak, or one site's (`host`); `tab`: the tab that asks (the server refuses a private one). */
export const listTweaks = (host?: string, tab?: string) => {
  const q = [host ? `host=${enc(host)}` : '', tab ? `tab=${enc(tab)}` : ''].filter(Boolean).join('&');
  return api<TweakList>(q ? `${BASE}?${q}` : BASE);
};
export const getTweak = (id: string) => api<{ tweak: Tweak }>(`${BASE}/${enc(id)}`).then((r) => r.tweak);

export async function changeTweak(id: string, o: { enabled?: boolean; name?: string }): Promise<void> {
  await patch(`${BASE}/${enc(id)}`, o).catch(toastError);
  changed();
}
export async function removeTweak(id: string): Promise<void> {
  await del(`${BASE}/${enc(id)}`).catch(toastError);
  changed();
}

export const writeTweak = (o: { tab: string; url: string; words: string; map: PageMap; picked?: Picked; replace?: string }) => post<TweakWritten>(`${BASE}/write`, o);
export const retryTweak = (tab: string, press: string) => post<TweakWritten>(`${BASE}/write`, { tab, retry: press });
export const rewriteTweak = (id: string, o: { tab: string; url: string; map: PageMap }) => post<TweakWritten>(`${BASE}/${enc(id)}/rewrite`, o);
/** A part picked on the page as a draft, without a model. */
export const draftPicked = (o: { tab: string; url: string; rules: StoredRule[]; replace?: string }) => post<{ draft: TweakDraft }>(`${BASE}/draft`, o).then((r) => r.draft);
export async function keepTweak(tab: string, draft: TweakDraft): Promise<Tweak> {
  const r = await post<{ tweak: Tweak }>(BASE, { tab, draft });
  changed();
  return r.tweak;
}

/** A part picked on the page (the picker's answer): its selector, a few words for it, and the elements it is in, innermost first. */
export interface Picked {
  selector: string;
  what: string;
  chain: unknown[];
}

/** The page's map as the server will read it, with its text (what is sent) and size; null when the page gave none. */
export async function mapOfPage(tab: string, without?: string, picked?: Picked): Promise<{ map: PageMap; text: string; kb: number } | null> {
  const raw = await desktopBrowser()?.pageMap?.(tab, without ? { without } : undefined);
  const map = cleanPageMap(raw);
  if (!map) return null;
  const shown = picked ? (cleanPageMap({ ...(raw as object), picked: picked.chain, pickedSelector: picked.selector }) ?? map) : map;
  const text = mapText(shown);
  return { map, text, kb: Math.max(1, Math.round(mapBytes(text) / 1024)) };
}

export const tryOnTab = (tab: string, draft: TweakDraft): Promise<TweakTrial | null> => desktopBrowser()?.tweakTrial?.(tab, draft.compiled, draft.replace ? { without: draft.replace } : undefined) ?? Promise.resolve(null);
export const undoOnTab = (tab: string) => void desktopBrowser()?.tweakUndo?.(tab);

/** A draft without the rules the trial refused. */
export function without(draft: TweakDraft, refused: number[]): TweakDraft {
  if (!refused.length) return draft;
  const keep = (_: unknown, i: number) => !refused.includes(i);
  return { ...draft, rules: draft.rules.filter(keep), compiled: draft.compiled.filter(keep) };
}

/** The parts a list of rules is about, split into what is hidden and what is restyled, each by its few words (a selector when it has none). */
export function partsOf(rules: StoredRule[]): { hidden: string[]; styled: string[] } {
  const name = (r: StoredRule) => r.what || (r.kind === 'hide' ? r.selectors[0] : r.kind === 'css' ? r.css.split('{')[0].trim().slice(0, 40) : r.kind);
  return { hidden: rules.filter((r) => r.kind === 'hide').map(name), styled: rules.filter((r) => r.kind !== 'hide').map(name) };
}

/** The rules as code, for Show the code. */
export const codeOf = (rules: StoredRule[]): string =>
  rules
    .map((r) => `${r.what ? `/* ${r.what.replace(/\*\//g, '* /')} */\n` : ''}${r.kind === 'hide' ? `${r.selectors.join(',\n')} {\n  display: none;\n}` : r.kind === 'css' ? r.css : JSON.stringify(r)}`)
    .join('\n\n');
