// Remember what pages say, in the Browser page: the state and the switch of each site (the padlock popover's row), and
// Browser settings → Pages → Remember what pages say with what is kept, the sites never remembered and a way to forget it all.
// What the server keeps and finds is server/browser/reads/; the address bar's passage line is Omnibox.tsx, the search box's
// Pages you read group is palette/CommandPalette.tsx, and Forget this page's text is in the History panel's ⋯ menu.
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { FileText } from 'lucide-react';
import type { BrowserTab } from '@shared/browser';
import type { ReadsSite, ReadsStatus } from '@shared/reads';
import { Button, Switch, useConfirm } from '../../components/ui';
import { LOCALE } from '../../i18n/locale';
import { tr } from '../../i18n/runtime';
import { api, del, post, put } from '../../lib/api';
import { toast, toastError } from '../../lib/store';
import { Row } from '../settings/kit';
import { savePrefs, usePrefs } from './browsing';
import { Chips } from './TranslationSettings';

export const useReads = create<{ status: ReadsStatus | null }>(() => ({ status: null }));
const take = (status: ReadsStatus) => useReads.setState({ status });

let loading: Promise<void> | null = null;
export function loadReads(): Promise<void> {
  return (loading ??= api<ReadsStatus>('/api/browser/browsing/reads/status')
    .then(take, () => {})
    .finally(() => (loading = null)));
}

/** A site's own switch: true or false, or null to go back to what the list of sites never remembered says. */
export async function setReadsSite(host: string, on: boolean | null) {
  try {
    take(await put<ReadsStatus>('/api/browser/browsing/reads/site', { host, on }));
  } catch (e) {
    toastError(e);
  }
}

/** Forget this page's text (the page is not kept again); true when the server did. */
export async function forgetPageText(url: string): Promise<boolean> {
  try {
    await post('/api/browser/browsing/reads/forget', { url });
    void loadReads();
    toast('Forgot this page’s text', 'info');
    return true;
  } catch (e) {
    toastError(e);
    return false;
  }
}

/** The list's groups by name, as the app's own words (the server's names are English). */
const groupName = (g: { id: string; name: string }) =>
  ({ mail: tr('Mail'), banking: tr('Banking and payments'), health: tr('Health records'), tax: tr('Tax and government accounts'), chat: tr('Other people’s chat apps'), passwords: tr('Password managers'), accounts: tr('Account and sign-in pages') })[g.id] ?? g.name;

const count = (n: number) => n.toLocaleString(LOCALE);
const size = (b: number) => (b >= 1 << 20 ? `${(b / (1 << 20)).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** The padlock popover's row on a website: whether its pages are remembered, with the site's own switch. */
export function ReadsSiteRow({ tab }: { tab: BrowserTab }) {
  const [site, setSite] = useState<ReadsSite | null>(null);
  const status = useReads((s) => s.status);
  useEffect(() => {
    if (tab.private || !/^https?:/i.test(tab.url)) return setSite(null);
    let live = true;
    api<ReadsSite>(`/api/browser/browsing/reads/site?tab=${encodeURIComponent(tab.id)}`).then(
      (r) => live && setSite(r),
      () => live && setSite(null),
    );
    return () => void (live = false);
  }, [tab.id, tab.url, tab.private, status]);
  useEffect(() => void loadReads(), []);
  if (!site || site.state === 'private' || site.state === 'page') return null;
  const never = site.state === 'never';
  // Where the list holds the site back, the switch says it is on only when the person turned it on.
  const on = site.remembered;
  const label = 'Remember what this site’s pages say';
  const note =
    site.state === 'setting-off'
      ? 'Off for every site: turn it on in Browser settings → Pages'
      : never && (site.group === 'local' || site.group === 'ai')
        ? site.group === 'local'
          ? 'Pages on this computer and its network are never remembered'
          : 'AI chat sites keep their chats apart: Keep my chats'
        : never
          ? 'This kind of site is never remembered unless you turn it on here'
          : null;
  const fixed = never && (site.group === 'local' || site.group === 'ai');
  return (
    <div className="space-y-1 border-t border-line pt-2.5">
      <div className="flex items-center gap-2.5 text-[13px] text-fg-2">
        <FileText size={15} className="shrink-0 text-fg-3" />
        <span className="min-w-0 flex-1">{label}</span>
        <Switch on={on} label={label} disabled={fixed || site.state === 'setting-off'} onChange={(v) => void setReadsSite(site.host, v)} />
      </div>
      {note && <div className="pl-[25px] text-[12px] leading-snug text-fg-3">{note}</div>}
    </div>
  );
}

/** Browser settings → Pages: the switch, what is kept, the sites never remembered, and Forget all page text. */
export function ReadsRows() {
  const prefs = usePrefs((s) => s.prefs);
  const status = useReads((s) => s.status);
  const [confirm, confirmNode] = useConfirm();
  const [busy, setBusy] = useState(false);
  const [site, setSite] = useState('');
  useEffect(() => void loadReads(), [prefs?.rememberPages]);
  if (!prefs) return null;
  const added = prefs.rememberNever ?? [];
  const addSite = () => {
    const h = site.trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/^www\./, '').replace(/[/?#:].*$/, '');
    if (!h || !h.includes('.') || added.includes(h)) return setSite('');
    setSite('');
    void savePrefs({ rememberNever: [...added, h] });
  };
  const forgetAll = async () => {
    const ok = await confirm({ title: 'Forget all page text', body: 'Delete the words of every page Hydor remembered. Your history stays, and pages you read from now on are remembered again.', confirm: 'Forget', danger: true });
    if (!ok) return;
    setBusy(true);
    try {
      take(await del<ReadsStatus>('/api/browser/browsing/reads'));
      toast('Forgot all page text', 'info');
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  const groups = status?.never.groups ?? [];
  const own = status?.sites ?? [];
  return (
    <>
      <Row
        label="Remember what pages say"
        hint="Off at first. On: the words of the pages you read (about 30 seconds on one, or a quarter scrolled) are kept on this computer, so the address bar and the search box find a page by what it said. Nothing is sent anywhere. Mail, banking, health and the like are never kept."
        control={<Switch on={prefs.rememberPages} label="Remember what pages say" onChange={(v) => void savePrefs({ rememberPages: v })} />}
      />
      {prefs.rememberPages && status && (
        <>
          <Row
            label="What is kept"
            hint={
              status.pages
                ? `${tr(`Pages kept: ${count(status.pages)} (${count(status.withText)} with text), passages: ${count(status.passages)}, text: ${size(status.bytes)}`)}${status.vectorsWaiting ? `. ${tr(`${count(status.vectorsWaiting)} passages wait to be searched by meaning`)}` : ''}`
                : 'Nothing yet: pages you read from now on are kept'
            }
            control={
              <Button size="sm" variant="secondary" disabled={busy || !status.pages} onClick={() => void forgetAll()}>
                Forget all page text
              </Button>
            }
          />
          <Row label="Sites never remembered" hint="These kinds of site, and local addresses, are never kept unless you turn a site on in its padlock.">
            <div className="space-y-2.5">
              <div className="text-[12.5px] leading-snug text-fg-2">{groups.map(groupName).join(' · ')}</div>
              <Chips items={added.map((h) => ({ id: h, text: h }))} label={(t) => `Remember ${t} again`} onRemove={(h) => void savePrefs({ rememberNever: added.filter((x) => x !== h) })} none="No sites of your own" />
              <div className="flex items-center gap-2">
                <input
                  value={site}
                  onChange={(e) => setSite(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addSite()}
                  placeholder="example.com"
                  spellCheck={false}
                  aria-label="A site to never remember"
                  translate="no"
                  className="h-8 min-w-0 flex-1 rounded-lg bg-bg-2 px-2.5 text-[13px] ring-1 ring-line-2 outline-none ring-inset focus:ring-accent"
                />
                <Button size="sm" variant="secondary" disabled={!site.trim()} onClick={addSite}>
                  Add
                </Button>
              </div>
            </div>
          </Row>
          {own.length > 0 && (
            <Row label="Sites with a switch of their own" hint="Set from a site’s padlock. The × goes back to what the list says.">
              <Chips items={own.map((s) => ({ id: s.host, text: `${s.host} · ${s.on ? tr('on') : tr('off')}` }))} label={(t) => `Go back to the list for ${t.split(' · ')[0]}`} onRemove={(h) => void setReadsSite(h, null)} />
            </Row>
          )}
        </>
      )}
      {confirmNode}
    </>
  );
}
