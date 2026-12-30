// A connected account: how it stands, whether every session has it, and what can be done with it (test it, sign in again,
// disconnect, choose its tools). The list of them in Apps → Connected apps shows a row each; the service's own page
// (ServicePage.tsx) the whole of it.
import { useMemo, useState } from 'react';
import { ChevronRight, CircleAlert, CircleCheck, Search, ShieldCheck } from 'lucide-react';
import type { ToolState } from '@shared/outbox';
import type { ConnectionView } from '@shared/connections';
import { del, enc, patch, post } from '../../lib/api';
import { ago } from '../../lib/format';
import { go } from '../../lib/nav';
import { toast, toastError, useUI } from '../../lib/store';
import { Badge, cx, inputCls, Segmented, Switch, useConfirm } from '../../components/ui';
import { tr, trWith } from '../../i18n/runtime';
import { AppIcon, serviceName, useConn } from './store';

export type StatusTone = 'ok' | 'warn' | 'err' | 'muted';

export function statusLine(c: ConnectionView): { text: string; tone: StatusTone } {
  if (c.status === 'signin') return { text: 'Signed out', tone: 'warn' };
  if (c.status === 'error') return { text: c.error ? `Not working: ${tr(c.error)}` : 'Not working', tone: 'err' };
  if (c.status === 'untested') return { text: 'Not tested yet', tone: 'muted' };
  return { text: c.testedAt ? `Works, checked ${ago(c.testedAt)}` : 'Works', tone: 'ok' };
}

/** "12 of 14 tools on", "3 ask first". */
export function toolsLine(c: ConnectionView): string {
  if (!c.tools?.length) return '';
  const ask = c.tools.filter((t) => t.state === 'ask').length;
  return [`${c.tools.filter((t) => t.on).length} of ${c.tools.length} tools on`, ask ? `${ask} ask first` : ''].filter(Boolean).join(' · ');
}

export function Status({ c, className }: { c: ConnectionView; className?: string }) {
  const st = statusLine(c);
  return (
    <span className={cx('flex min-w-0 items-start gap-1.5', st.tone === 'warn' ? 'text-warn' : st.tone === 'err' ? 'text-err' : 'text-fg-3', className)}>
      {st.tone === 'ok' ? <CircleCheck size={14} className="mt-0.5 shrink-0 text-ok" aria-hidden /> : st.tone === 'muted' ? null : <CircleAlert size={14} className="mt-0.5 shrink-0" aria-hidden />}
      <span className="min-w-0 wrap-anywhere">{st.text}</span>
    </span>
  );
}

/** What can be done with it, from its row or its page. */
export function useConnection(c: ConnectionView | undefined) {
  const [testing, setTesting] = useState(false);
  const [confirm, confirmNode] = useConfirm();
  const reload = () => useConn.getState().load();
  const test = async () => {
    if (!c) return;
    setTesting(true);
    try {
      const r = await post<{ ok: boolean; tools?: number; error?: string }>(`/api/connections/${enc(c.id)}/test`);
      if (r.ok) toast(trWith('{0} works: {1} tools', serviceName(c), r.tools ?? 0), 'ok');
      else toast(`${serviceName(c)}: ${tr(r.error ?? '')}`, 'error');
      await reload();
    } catch (e) {
      toastError(e);
    } finally {
      setTesting(false);
    }
  };
  const set = async (p: { enabled?: boolean; tools?: Record<string, boolean | 'ask'> }) => {
    if (!c) return;
    await patch(`/api/connections/${enc(c.id)}`, p).catch(toastError);
    await reload();
  };
  const disconnect = async () => {
    if (!c || !(await confirm({ title: trWith('Disconnect {0}?', serviceName(c)), body: 'Its sign-in or key is deleted here, and agents stop getting its tools.', confirm: 'Disconnect', danger: true }))) return;
    await del(`/api/connections/${enc(c.id)}`).catch(toastError);
    await reload();
  };
  return { testing, test, set, disconnect, confirmNode };
}

/** Its row in the list: a click opens its page; the switch and Sign in again work from here. */
export function ConnectionRow({ c, path, onConnect }: { c: ConnectionView; path: string; onConnect: () => void }) {
  const { set } = useConnection(c);
  const tools = c.status === 'ok' ? toolsLine(c) : '';
  return (
    <li className="relative flex items-center gap-3 px-3.5 py-3 hover:bg-bg-1">
      <button type="button" aria-label={serviceName(c)} onClick={() => go(path)} className="absolute inset-0 cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent" />
      <span className="pointer-events-none">
        <AppIcon app={c.app} size={38} />
      </span>
      <span className="pointer-events-none min-w-0 flex-1">
        <span className="flex min-w-0 items-baseline gap-2">
          <span translate="no" className="truncate text-[14px] font-semibold">{serviceName(c)}</span>
          {c.hint && <span translate="no" className="truncate text-[12.5px] text-fg-3">{c.hint}</span>}
        </span>
        <span className="flex min-w-0 flex-wrap gap-x-2 text-[12.5px] leading-snug">
          <Status c={c} className="line-clamp-1" />
          {tools && <span className="text-fg-3 max-sm:hidden">{tools}</span>}
        </span>
      </span>
      {c.status === 'signin' && (
        <button type="button" onClick={onConnect} className="press relative inline-flex h-8 shrink-0 items-center rounded-lg bg-warn/15 px-3 text-[12.5px] font-semibold text-warn hover:bg-warn/25">
          Sign in again
        </button>
      )}
      <label className="relative flex shrink-0 cursor-pointer items-center gap-2 text-[12.5px] text-fg-3">
        <span className="max-sm:hidden">Every session</span>
        <Switch on={c.enabled} onChange={(on) => set({ enabled: on })} label={trWith(c.enabled ? '{0} is on for every session' : '{0} is off unless a session turns it on', serviceName(c))} />
      </label>
      <ChevronRight size={16} aria-hidden className="pointer-events-none shrink-0 text-fg-3" />
    </li>
  );
}

/** From this many tools on, a box finds one. */
const FIND_FROM = 10;

/**
 * A tool's name as words: "notion-create-pages" of Notion is "Create pages", "getJiraIssue" "Get Jira Issue". Agents and
 * Settings use the name itself, shown to those who asked for technical details, and in the tooltip.
 */
export function toolWords(name: string, service: string): string {
  const words = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[\s._/:-]+/).filter(Boolean);
  if (words.length > 1 && words[0].toLowerCase() === service.toLowerCase()) words.shift();
  const said = words.join(' ');
  return said ? said[0].toUpperCase() + said.slice(1) : name;
}

/** Its tools: each used freely, asked about first, or not at all. */
export function ToolList({ c, set }: { c: ConnectionView; set: (p: { tools: Record<string, boolean | 'ask'> }) => void }) {
  const technical = useUI((s) => s.technicalDetails);
  const [q, setQ] = useState('');
  const tools = c.tools ?? [];
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return tools.filter((t) => words.every((w) => `${t.name} ${toolWords(t.name, c.id)} ${t.description ?? ''}`.toLowerCase().includes(w)));
  }, [tools, q, c.id]);
  return (
    <div>
      {tools.length >= FIND_FROM && (
        <div className="relative border-b border-line p-2.5">
          <Search size={15} aria-hidden className="pointer-events-none absolute top-1/2 left-5 -translate-y-1/2 text-fg-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} type="search" aria-label="Find a tool" placeholder="Find a tool" className={cx(inputCls, 'pl-8.5 text-[16px] sm:text-[13.5px]')} />
        </div>
      )}
      {c.askOffer && c.askOffer.length > 0 && (
        <button
          type="button"
          onClick={() => set({ tools: Object.fromEntries(c.askOffer!.map((n) => [n, 'ask' as const])) })}
          className="flex w-full items-start gap-2 border-b border-line px-4 py-2.5 text-left text-[13px] leading-snug text-accent hover:bg-bg-1 sm:px-5"
        >
          <ShieldCheck size={15} className="mt-px shrink-0" aria-hidden />
          <span>{c.askOffer.length === 1 ? 'Ask first for the tool that sends, posts, deletes or pays' : `Ask first for the ${c.askOffer.length} tools that send, post, delete or pay`}</span>
        </button>
      )}
      <ul className="divide-y divide-line">
        {shown.map((t) => (
          <li key={t.name} className="flex flex-wrap items-start gap-x-3 gap-y-1.5 px-4 py-2.5 sm:px-5">
            <div className="min-w-0 flex-1 basis-[220px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span translate="no" title={t.name} className={technical ? 'font-mono text-[12.5px] break-all' : 'text-[13.5px] font-medium wrap-anywhere'}>
                  {technical ? t.name : toolWords(t.name, c.id)}
                </span>
                {t.outside && (
                  <Badge tone="warn" className="!text-[10.5px]">
                    <span title="It sends, posts, deletes or pays: something others see, or that can’t be undone">acts outside</span>
                  </Badge>
                )}
              </div>
              {t.description && (
                <div translate="no" className="line-clamp-2 text-[12.5px] leading-snug text-fg-3">
                  {t.description}
                </div>
              )}
            </div>
            <Segmented<ToolState>
              size="sm"
              label={t.name}
              value={t.state}
              onChange={(v) => v !== t.state && set({ tools: { [t.name]: v === 'ask' ? 'ask' : v === 'on' } })}
              options={[
                { value: 'on', label: 'On' },
                { value: 'ask', label: 'Ask first' },
                { value: 'off', label: 'Off' },
              ]}
            />
          </li>
        ))}
        {!shown.length && <li className="px-4 py-6 text-center text-[13px] text-fg-3">No tool matches</li>}
      </ul>
    </div>
  );
}
