// The AI chat sites in your own browsing: ChatGPT, Claude and Gemini. Each has two switches, off until you turn them on, in
// the padlock popover on its pages and in Browser settings → AI sites. Keep my chats keeps the conversations you open there
// (AiChats.tsx shows them). With Add what Hydor knows on, the address bar has a chip of that name (and the right-click menu in
// a box an item): the column beside the page shows your profile's lines and the notes that fit what you typed, and Insert into
// the box types the block before your words. Nothing is sent for you. The page itself gets nothing of this: the chip, the menu
// and the column are the app's own.
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { BotMessageSquare, BrainCircuit, Copy, RotateCw } from 'lucide-react';
import { adapterFor, AI_BLOCK_DEFAULT, composeBlock, type AiSitesStatus, type AiSiteStatus, type GiveLine, type GivePreview, type GiveResult } from '@shared/ai-sites';
import type { BrowserTab } from '@shared/browser';
import { copyText } from '../../components/answer/uis/writing-text';
import { Button, cx, IconButton, inputCls, Switch, Throbber } from '../../components/ui';
import { tr } from '../../i18n/runtime';
import { api, post, put } from '../../lib/api';
import { toast, toastError } from '../../lib/store';
import { Group, Row, Select } from '../settings/kit';
import { savePrefs, usePrefs } from './browsing';
import { Note, Panel } from './Panel';

// ---- the sites and their switches ----------------------------------------------------------------------------

export const useAiSites = create<{ status: AiSitesStatus | null }>(() => ({ status: null }));
const take = (status: AiSitesStatus) => useAiSites.setState({ status });

let loading: Promise<void> | null = null;
export function loadAiSites(): Promise<void> {
  return (loading ??= api<AiSitesStatus>('/api/browser/browsing/ai-sites/status')
    .then(take, () => {})
    .finally(() => (loading = null)));
}

export async function setAiSite(id: string, patch: { keep?: boolean; give?: boolean }) {
  try {
    take(await put<AiSitesStatus>(`/api/browser/browsing/ai-sites/${id}`, patch));
  } catch (e) {
    toastError(e);
  }
}

/** A site's data was deleted: its switches go with it. */
export async function forgetSiteMemory(host: string) {
  try {
    take(await post<AiSitesStatus>('/api/browser/browsing/site-memory/forget', { host }));
  } catch {}
}

/** The AI chat site a page is on, as the switches know it. */
export function useAiSite(url: string | undefined): AiSiteStatus | null {
  const status = useAiSites((s) => s.status);
  useEffect(() => {
    if (!useAiSites.getState().status) void loadAiSites();
  }, []);
  return status && url ? adapterFor(status.sites, url) : null;
}

/** The chip and the right-click item ask for the column. */
export const useGiveUI = create<{ at: number; tab: string; toggle: boolean }>(() => ({ at: 0, tab: '', toggle: false }));
export const openGive = (tab: string, toggle = false) => useGiveUI.setState((s) => ({ at: s.at + 1, tab, toggle }));

export const GiveIcon = BrainCircuit;

const copyDetails = (s: AiSiteStatus) => void copyText(s.details).then(() => toast('Copied', 'info'));

/** What is wrong with a site's reading, said where its switches are, with the details for an issue. */
function SiteTrouble({ s }: { s: AiSiteStatus }) {
  const what =
    s.keep && s.health.stopped
      ? s.give
        ? tr(`Hydor can’t read ${s.name} right now; Add what Hydor knows still works`)
        : tr(`Hydor can’t read ${s.name} right now`)
      : s.give && s.health.reason === 'no-box'
        ? tr(`Hydor couldn’t find the message box on ${s.name} last time`)
        : null;
  if (!what) return null;
  return (
    <div className="flex items-start gap-2 pt-1 text-[12px] leading-snug text-warn">
      <span className="min-w-0 flex-1">{what}</span>
      <Button size="sm" variant="ghost" onClick={() => copyDetails(s)}>
        Copy details
      </Button>
    </div>
  );
}

function SwitchLine({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-2.5 text-[13px] text-fg-2">
      <span className="min-w-0 flex-1">{label}</span>
      <Switch on={on} label={label} onChange={onChange} />
    </div>
  );
}

/** The padlock popover's rows on an AI chat site. */
export function AiSiteRows({ tab }: { tab: BrowserTab }) {
  const site = useAiSite(tab.url);
  useEffect(() => {
    void loadAiSites();
  }, [tab.id]);
  if (!site || tab.private) return null;
  return (
    <div className="space-y-2 border-t border-line pt-2.5">
      <div className="flex items-center gap-2.5 text-[13px] text-fg-2">
        <BotMessageSquare size={15} className="shrink-0 text-fg-3" />
        <div className="min-w-0 flex-1">
          <SwitchLine label="Keep my chats" on={site.keep} onChange={(v) => void setAiSite(site.id, { keep: v })} />
        </div>
      </div>
      <div className="flex items-center gap-2.5 text-[13px] text-fg-2">
        <GiveIcon size={15} className="shrink-0 text-fg-3" />
        <div className="min-w-0 flex-1">
          <SwitchLine label="Add what Hydor knows" on={site.give} onChange={(v) => void setAiSite(site.id, { give: v })} />
        </div>
      </div>
      <SiteTrouble s={site} />
    </div>
  );
}

const BLOCKS = [600, 1200, 2000, 4000];

/** Browser settings → AI sites. */
export function AiSitesGroup() {
  const status = useAiSites((s) => s.status);
  const prefs = usePrefs((s) => s.prefs);
  useEffect(() => {
    void loadAiSites();
  }, []);
  if (!status) return null;
  const max = prefs?.aiBlockChars ?? AI_BLOCK_DEFAULT;
  const sizes = [...new Set([...BLOCKS, max])].sort((a, b) => a - b);
  return (
    <Group title="AI sites" hint="Each is off until you turn it on. Keep my chats keeps the conversations you open on a site on this computer, where you and your agents can search them. Add what Hydor knows puts your profile and notes into a message when you ask. Nothing is sent for you.">
      {status.sites.map((s) => (
        <Row key={s.id} label={<span translate="no">{s.name}</span>} hint={<span translate="no">{s.host}</span>}>
          <div className="space-y-2 pt-2">
            <SwitchLine label="Keep my chats" on={s.keep} onChange={(v) => void setAiSite(s.id, { keep: v })} />
            <SwitchLine label="Add what Hydor knows" on={s.give} onChange={(v) => void setAiSite(s.id, { give: v })} />
            <SiteTrouble s={s} />
          </div>
        </Row>
      ))}
      <Row
        label="Most characters put into a message"
        hint="What Add what Hydor knows may put into a box"
        control={<Select label="Most characters put into a message" value={String(max)} options={sizes.map((n) => ({ value: String(n), label: <span translate="no">{n.toLocaleString()}</span> }))} onChange={(v) => void savePrefs({ aiBlockChars: Number(v) })} width={140} />}
      />
    </Group>
  );
}

// ---- Add what Hydor knows ------------------------------------------------------------------------------------

function Line({ it, on, onChange }: { it: GiveLine; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 rounded-lg px-2 py-1.5 hover:bg-bg-2">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--accent)]" />
      <span className="min-w-0 flex-1">
        <span translate="no" className="line-clamp-3 text-[13px] leading-snug break-words">
          {it.text}
        </span>
        <span className="block pt-0.5 text-[11.5px] text-fg-3" translate={it.kind === 'note' && it.place !== 'Notes' ? 'no' : undefined}>
          {it.place}
        </span>
      </span>
    </label>
  );
}

const NOT_PUT = 'Couldn’t put it in: copied instead';

export function GivePanel({ tab, onClose }: { tab: BrowserTab | undefined; onClose: () => void }) {
  const site = useAiSite(tab?.url);
  const [data, setData] = useState<GivePreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ticked, setTicked] = useState<Set<number>>(new Set());
  const [block, setBlock] = useState('');
  const [project, setProject] = useState('');
  const [done, setDone] = useState<{ ok: boolean; text: string } | null>(null);
  const asked = useRef(0);
  const usable = !!tab && !tab.private && !!site?.give;

  const blockOf = (d: GivePreview, on: Set<number>) => composeBlock(d.items.filter((i) => on.has(i.id)).map((i) => i.text), d.max);
  const read = async (p = project) => {
    if (!tab || !usable) return;
    const n = ++asked.current;
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      const d = await post<GivePreview>('/api/browser/browsing/ai-sites/give/preview', { tab: tab.id, ...(p ? { project: p } : {}) });
      if (n !== asked.current) return;
      const on = new Set(d.items.filter((i) => i.ticked).map((i) => i.id));
      setData(d);
      setTicked(on);
      setBlock(blockOf(d, on));
    } catch (e) {
      if (n === asked.current) {
        setData(null);
        setError(e instanceof Error ? e.message : String(e));
      }
    } finally {
      if (n === asked.current) setBusy(false);
    }
  };
  // The box is read when the column opens on a tab, and again when you ask.
  const pressed = useGiveUI((s) => s.at);
  useEffect(() => {
    setData(null);
    setProject('');
    void read('');
  }, [tab?.id, usable, pressed]); // eslint-disable-line react-hooks/exhaustive-deps

  const tick = (id: number, v: boolean) => {
    if (!data) return;
    const on = new Set(ticked);
    if (v) on.add(id);
    else on.delete(id);
    setTicked(on);
    setBlock(blockOf(data, on));
    setDone(null);
  };
  const copy = async (text = block) => {
    await copyText(text);
    setDone({ ok: true, text: 'Copied' });
  };
  const insert = async () => {
    if (!tab || !data) return;
    setBusy(true);
    setDone(null);
    try {
      const r = await post<GiveResult>('/api/browser/browsing/ai-sites/give/insert', { tab: tab.id, text: block });
      if (r.ok) setDone({ ok: true, text: 'Put into the box. Read it, then send it yourself.' });
      else {
        await copyText(r.text);
        setDone({ ok: false, text: NOT_PUT });
        void loadAiSites();
      }
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  const over = !!data && block.length > data.max;

  return (
    <Panel
      title="Add what Hydor knows"
      onClose={onClose}
      actions={
        usable && (
          <IconButton label="Read the box again" size="sm" disabled={busy} onClick={() => void read()}>
            <RotateCw size={15} />
          </IconButton>
        )
      }
    >
      {!usable ? (
        <Note>{tab?.private ? 'Nothing runs in a private tab.' : 'This is off for this site. Turn it on in the padlock popover on ChatGPT, Claude or Gemini, or in Browser settings → AI sites.'}</Note>
      ) : error ? (
        <Note>
          <span translate="no">{error}</span>
        </Note>
      ) : !data ? (
        <div className="flex justify-center py-10">
          <Throbber size={24} />
        </div>
      ) : (
        <div className="flex flex-col pb-3">
          {data.empty && <Note>Type a few words in the box, then read it again: your notes that fit them show here.</Note>}
          {data.projects.length > 0 && (
            <div className="flex items-center gap-2 px-4 pt-2 text-[12.5px] text-fg-3">
              <span className="shrink-0">Notes of a project</span>
              <Select
                label="Notes of a project"
                value={project}
                options={[{ value: '', label: 'None' }, ...data.projects.map((p) => ({ value: p.key, label: <span translate="no">{p.name}</span> }))]}
                onChange={(v) => (setProject(v), void read(v))}
                width={190}
              />
            </div>
          )}
          <div className="px-2 pt-2">
            {data.items.map((it) => (
              <Line key={it.id} it={it} on={ticked.has(it.id)} onChange={(v) => tick(it.id, v)} />
            ))}
          </div>
          {!data.items.length && !data.empty && <Note>Nothing in your profile or notes fits what you typed.</Note>}
          <div className="px-4 pt-3">
            <textarea
              value={block}
              onChange={(e) => (setBlock(e.target.value), setDone(null))}
              rows={9}
              aria-label="What will go into the box"
              placeholder="Tick lines above, or write here"
              spellCheck={false}
              translate="no"
              className={cx(inputCls, 'w-full resize-y py-2 text-[12.5px] leading-relaxed')}
            />
            <div className={cx('tnum pt-1 text-right text-[11.5px]', over ? 'text-err' : 'text-fg-3')} translate="no">
              {block.length.toLocaleString()} / {data.max.toLocaleString()}
            </div>
            <p className="pt-1 text-[12.5px] leading-relaxed text-fg-3">{tr(`This goes to ${data.site.host} when you send it.`)}</p>
            <div className="flex flex-wrap items-center gap-2 pt-3">
              <Button size="sm" variant="primary" disabled={busy || over || !block.trim()} onClick={() => void insert()}>
                Insert into the box
              </Button>
              <Button size="sm" icon={<Copy size={13} />} disabled={!block.trim()} onClick={() => void copy()}>
                Copy
              </Button>
            </div>
            {done && (
              <p role="status" className={cx('pt-2 text-[12.5px]', done.ok ? 'text-ok' : 'text-warn')}>
                {done.text}
              </p>
            )}
          </div>
        </div>
      )}
    </Panel>
  );
}
