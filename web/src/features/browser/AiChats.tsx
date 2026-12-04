// AI chats (⋯ → AI chats, /browser?panel=chats): the conversations kept from the AI chat sites that have Keep my chats on, and
// from an export brought in. A list by date with a search box; a chat opens as a reading column, where Remember this saves a
// note you edit first, and Forget this chat takes it out for good.
import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { ArrowLeft, BrainCircuit, ExternalLink, Search, Trash2 } from 'lucide-react';
import { chatSiteName, REMEMBER_MAX, type AiChat, type AiChatFull, type AiChatList, type AiChatMessage } from '@shared/ai-chats';
import { Button, cx, IconButton, inputCls, Throbber, useConfirm } from '../../components/ui';
import { LOCALE } from '../../i18n/locale';
import { api, del, enc, post } from '../../lib/api';
import { onFeatureEvent } from '../../lib/featureEvents';
import { toast, toastError } from '../../lib/store';
import { Select } from '../settings/kit';
import { loadAiSites } from './AiSites';
import { goTo } from './browsing';
import { dayOf } from './History';
import { Note, Panel } from './Panel';

/** The chat the column shows (the search box opens one), and a count that grows when the kept chats change. */
export const useAiChats = create<{ chat: number | null; changed: number }>(() => ({ chat: null, changed: 0 }));
export const showChat = (chat: number | null) => useAiChats.setState({ chat });

let listening = false;
/** Hears that the chats or a site's reading changed, once for the whole app. */
export function listenAiChats() {
  if (listening) return;
  listening = true;
  onFeatureEvent('ai-sites', () => {
    useAiChats.setState((s) => ({ changed: s.changed + 1 }));
    void loadAiSites();
  });
}

const base = '/api/browser/browsing/ai-chats';
const clock = new Intl.DateTimeFormat(LOCALE, { hour: 'numeric', minute: '2-digit' });
const fullDay = new Intl.DateTimeFormat(LOCALE, { year: 'numeric', month: 'long', day: 'numeric' });

function List({ onOpen }: { onOpen: (id: number) => void }) {
  const changed = useAiChats((s) => s.changed);
  const [q, setQ] = useState('');
  const [data, setData] = useState<(AiChatList & { q: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);
  useEffect(() => {
    let live = true;
    const words = q.trim();
    const t = window.setTimeout(
      () =>
        api<AiChatList>(`${base}${words ? `?q=${enc(words)}` : ''}`).then(
          (r) => live && setData({ ...r, q: words }),
          (e) => live && (toastError(e), setData({ chats: [], total: 0, q: words })),
        ),
      words ? 200 : 0,
    );
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [q, changed]);

  const older = async () => {
    if (!data?.next || busy) return;
    setBusy(true);
    try {
      const r = await api<AiChatList>(`${base}?before=${data.next}`);
      setData((d) => d && { ...d, next: r.next, chats: [...d.chats, ...r.chats.filter((x) => !d.chats.some((y) => y.id === x.id))] });
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };

  // By day when listed; what a search found keeps the order of how well it fits.
  const groups = useMemo(() => {
    const now = new Date();
    const out: { day: string; items: AiChat[] }[] = [];
    for (const c of data?.chats ?? []) {
      const day = data?.q ? '' : dayOf(c.updatedAt, now);
      const g = out[out.length - 1];
      if (g?.day === day) g.items.push(c);
      else out.push({ day, items: [c] });
    }
    return out;
  }, [data]);

  return (
    <>
      <div className="relative border-b border-line p-3">
        <Search size={15} className="pointer-events-none absolute top-1/2 left-6 -translate-y-1/2 text-fg-3" />
        <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your AI chats" aria-label="Search your AI chats" translate="no" className={cx(inputCls, 'h-9 pl-9 text-[13.5px]')} />
      </div>
      {!data ? (
        <div className="flex justify-center py-10">
          <Throbber size={24} />
        </div>
      ) : !data.chats.length ? (
        <Note>{data.q ? 'None of your AI chats match.' : 'Nothing here yet. Turn Keep my chats on for a site in Browser settings → AI sites, and the conversations you open there are kept on this computer.'}</Note>
      ) : (
        <div className="pb-3">
          {groups.map((g) => (
            <div key={g.day || 'found'}>
              {g.day && <div className="sticky top-0 z-10 bg-bg-1 px-4 pt-3 pb-1 text-[12px] font-medium text-fg-2">{g.day === 'Today' || g.day === 'Yesterday' ? g.day : <span translate="no">{g.day}</span>}</div>}
              {g.items.map((c) => (
                <button key={c.id} onClick={() => onOpen(c.id)} className="block w-full px-4 py-2 text-left hover:bg-bg-2">
                  <span translate="no" className="block truncate text-[13.5px]">
                    {c.title}
                  </span>
                  <span translate="no" className="block truncate text-[11.5px] text-fg-3">
                    {chatSiteName(c.site)} · {data.q ? fullDay.format(c.updatedAt) : clock.format(c.updatedAt)}
                  </span>
                  <span translate="no" className="line-clamp-2 pt-0.5 text-[12px] leading-snug break-words text-fg-3">
                    {c.line}
                  </span>
                </button>
              ))}
            </div>
          ))}
          {data.next && (
            <div className="flex justify-center p-3">
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void older()}>
                {busy ? 'Loading…' : 'Show older'}
              </Button>
            </div>
          )}
        </div>
      )}
    </>
  );
}

/** The note about to be saved from a message: you read and change it first. */
function RememberForm({ chat, index, start, projects, onDone }: { chat: number; index: number; start: string; projects: AiChatFull['projects']; onDone: () => void }) {
  const [text, setText] = useState(start.slice(0, REMEMBER_MAX));
  const [scope, setScope] = useState('global');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await post(`${base}/${chat}/remember`, { message: index, text: text.trim(), scope });
      toast('Remembered', 'info');
      onDone();
    } catch (e) {
      toastError(e);
      setBusy(false);
    }
  };
  return (
    <div className="mt-2 rounded-lg border border-line bg-bg p-2.5">
      <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, REMEMBER_MAX))} rows={4} autoFocus aria-label="The note to save" translate="no" className={cx(inputCls, 'w-full resize-y py-2 text-[12.5px] leading-relaxed')} />
      <div className="tnum pt-0.5 text-right text-[11.5px] text-fg-3" translate="no">
        {text.length} / {REMEMBER_MAX}
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        {projects.length > 0 && <Select label="Where the note goes" value={scope} options={[{ value: 'global', label: 'Your notes' }, ...projects.map((p) => ({ value: p.key, label: <span translate="no">{p.name}</span> }))]} onChange={setScope} width={170} />}
        <span className="flex-1" />
        <Button size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button size="sm" variant="primary" disabled={busy || !text.trim()} onClick={() => void save()}>
          Save note
        </Button>
      </div>
    </div>
  );
}

function Message({ m, index, site, data }: { m: AiChatMessage; index: number; site: string; data: AiChatFull }) {
  const [note, setNote] = useState<string | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const mine = m.role === 'user';
  /** What you had picked out in this message, else all of it. */
  const picked = () => {
    const s = window.getSelection();
    const t = s && !s.isCollapsed && body.current && body.current.contains(s.anchorNode) && body.current.contains(s.focusNode) ? s.toString() : '';
    return (t || m.text).trim();
  };
  return (
    <div className="group px-4 py-2.5">
      <div className="flex min-h-6 items-center gap-2">
        <span className={cx('text-[11.5px] font-semibold', mine ? 'text-accent' : 'text-fg-2')} translate={mine ? undefined : 'no'}>
          {mine ? 'You' : site}
        </span>
        <span className="flex-1" />
        {note === null && (
          <IconButton label="Remember this" size="sm" onMouseDown={(e) => e.preventDefault()} onClick={() => setNote(picked())} className="opacity-60 group-hover:opacity-100 focus-visible:opacity-100">
            <BrainCircuit size={14} />
          </IconButton>
        )}
      </div>
      <div ref={body} translate="no" className={cx('text-[13px] leading-relaxed break-words whitespace-pre-wrap select-text', mine && 'rounded-lg bg-bg-2 px-3 py-2')}>
        {m.text}
      </div>
      {note !== null && <RememberForm chat={data.chat.id} index={index} start={note} projects={data.projects} onDone={() => setNote(null)} />}
    </div>
  );
}

function Chat({ id, onBack }: { id: number; onBack: () => void }) {
  const changed = useAiChats((s) => s.changed);
  const [data, setData] = useState<AiChatFull | null>(null);
  const [gone, setGone] = useState(false);
  const [confirm, confirmNode] = useConfirm();
  useEffect(() => {
    let live = true;
    api<AiChatFull>(`${base}/${id}`).then(
      (r) => live && (setData(r), setGone(false)),
      () => live && setGone(true),
    );
    return () => {
      live = false;
    };
  }, [id, changed]);
  const forget = async () => {
    if (!(await confirm({ title: 'Forget this chat', body: 'It is deleted from this computer and not kept again, even when you open it. The conversation on its site stays as it is.', confirm: 'Forget', danger: true }))) return;
    try {
      await del(`${base}/${id}`);
      toast('Chat forgotten', 'info');
      onBack();
    } catch (e) {
      toastError(e);
    }
  };
  const site = data ? chatSiteName(data.chat.site.replace(/-export$/, '')) : '';
  return (
    <>
      {confirmNode}
      <div className="sticky top-0 z-10 flex items-center gap-1 border-b border-line bg-bg-1 py-1.5 pr-2 pl-2">
        <Button size="sm" variant="ghost" icon={<ArrowLeft size={14} />} onClick={onBack}>
          All chats
        </Button>
        <span className="flex-1" />
        {data?.chat.url && (
          <IconButton label="Open it on its site" size="sm" onClick={() => void goTo(data.chat.url, { newTab: true })}>
            <ExternalLink size={14} />
          </IconButton>
        )}
        {data && !gone && (
          <IconButton label="Forget this chat" size="sm" onClick={() => void forget()}>
            <Trash2 size={14} />
          </IconButton>
        )}
      </div>
      {gone ? (
        <Note>This chat is no longer kept.</Note>
      ) : !data ? (
        <div className="flex justify-center py-10">
          <Throbber size={24} />
        </div>
      ) : (
        <div className="pb-4">
          <div className="px-4 pt-3 pb-1">
            <div translate="no" className="text-[15px] leading-snug font-semibold break-words">
              {data.chat.title}
            </div>
            <div translate="no" className="pt-0.5 text-[12px] text-fg-3">
              {chatSiteName(data.chat.site)} · {fullDay.format(data.chat.updatedAt)}
            </div>
          </div>
          {data.messages.map((m, i) => (
            <Message key={i} m={m} index={i} site={site} data={data} />
          ))}
        </div>
      )}
    </>
  );
}

export function AiChatsPanel({ onClose }: { onClose: () => void }) {
  const chat = useAiChats((s) => s.chat);
  useEffect(() => listenAiChats(), []);
  return (
    <Panel title="AI chats" onClose={onClose} width={420}>
      {chat === null ? <List onOpen={showChat} /> : <Chat key={chat} id={chat} onBack={() => showChat(null)} />}
    </Panel>
  );
}
