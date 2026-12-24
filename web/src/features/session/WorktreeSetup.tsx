// A worktree's commands (server/worktree-setup) as the person sees them: the card a new session shows while its first
// message waits for the setup, and the setup and the dev server in the session's Worktree window.
import { useCallback, useEffect, useRef, useState } from 'react';
import { FolderCog, Play, RotateCcw, Server, Square } from 'lucide-react';
import type { ApprovalRequest } from '@shared/types';
import { COMMAND_FIELDS, WORKTREE_FILE, type WorktreeCommands, type WorktreeSetupView, type WorktreeStep } from '@shared/worktree-setup';
import { api, enc, post } from '../../lib/api';
import { openSession } from '../../lib/nav';
import { toastError } from '../../lib/store';
import { Button, cx, Throbber } from '../../components/ui';
import { NoticeRow } from '../../components/NoticeRow';
import { tr } from '../../i18n/runtime';

export const COMMAND_LABEL: Record<(typeof COMMAND_FIELDS)[number], string> = { setup: 'Setup', start: 'Dev server', cleanup: 'Clean-up' };

/** A worktree's commands and how they stand, read again while one of them runs. */
export function useWorktreeSetup(sessionKey: string, base?: string, on = true) {
  const [view, setView] = useState<WorktreeSetupView | null>(null);
  const load = useCallback(
    () =>
      api<{ setup: WorktreeSetupView | null }>(`/api/sessions/${enc(sessionKey)}/worktree/setup`, { base }).then(
        (r) => setView(r.setup),
        () => {},
      ),
    [sessionKey, base],
  );
  useEffect(() => {
    if (!on) return;
    void load();
    const t = setInterval(() => document.visibilityState === 'visible' && void load(), 1500);
    return () => clearInterval(t);
  }, [load, on]);
  return { view, setView, load };
}

/** The end of what a command printed, kept at its last line while it grows. */
function Output({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [text]);
  if (!text) return null;
  return (
    <pre ref={ref} translate="no" className={cx('overflow-auto rounded-lg bg-bg-1 px-3 py-2 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap text-fg-2', className ?? 'max-h-40')}>
      {text}
    </pre>
  );
}

export function CommandList({ commands }: { commands: WorktreeCommands }) {
  return (
    <dl className="space-y-2">
      {COMMAND_FIELDS.filter((k) => commands[k]).map((k) => (
        <div key={k}>
          <dt className="text-[12px] text-fg-3">{COMMAND_LABEL[k]}</dt>
          <dd translate="no" className="mt-0.5 rounded-lg bg-bg-1 px-3 py-2 font-mono text-[12px] leading-relaxed break-words whitespace-pre-wrap text-fg">
            {commands[k]}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const BTN = 'inline-flex min-h-11 w-full items-center justify-center rounded-[10px] px-4 text-[13.5px] font-medium transition duration-150 select-none active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 min-[480px]:min-h-9 min-[480px]:w-auto';
const PRIMARY = `${BTN} bg-accent text-accent-fg hover:opacity-90`;
const PLAIN = `${BTN} bg-bg-2 text-fg ring-1 ring-line-2 ring-inset hover:bg-bg-3`;

/** The card while the first message waits: the repository's commands to allow, the setup as it runs, or how it failed. */
export function WorktreeSetupCard({ a, sessionKey, id, base, onDone }: { a: ApprovalRequest; sessionKey: string; id?: string; base?: string; onDone?: () => void }) {
  const s = a.setup!;
  const [busy, setBusy] = useState(false);
  const { view } = useWorktreeSetup(sessionKey, base, s.state === 'running');
  const choose = async (decision: string) => {
    setBusy(true);
    try {
      const r = await api<{ key?: string }>(`/api/sessions/${enc(sessionKey)}/approvals/${enc(a.id)}`, { method: 'POST', base, body: { decision } });
      if (r?.key) openSession(r.key);
      onDone?.();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  const needs = s.state !== 'running';
  const title = s.state === 'ask' ? 'Run the repository’s setup commands?' : s.state === 'failed' ? 'Setting up the worktree failed' : 'Setting up the worktree';
  return (
    <div id={id} className={cx('anim-pop my-2 overflow-hidden rounded-xl border bg-panel', needs ? 'border-warn/45 shadow-[0_0_0_3px_color-mix(in_srgb,var(--warn)_10%,transparent)]' : 'border-line-2')}>
      <div className={cx('flex items-center gap-2 border-b border-line px-3 py-2', needs ? 'bg-warn/8' : 'bg-bg-1')}>
        {needs ? <FolderCog size={15} className="shrink-0 text-warn" /> : <Throbber />}
        <div className="min-w-0 flex-1 text-[13px] leading-snug font-medium">{title}</div>
      </div>
      <div className="space-y-3 px-3 py-3">
        {s.state === 'ask' && (
          <>
            <p className="text-[13.5px] leading-snug">{tr(`This repository keeps commands for new worktrees in ${WORKTREE_FILE}. They run on this computer as you, so read them first. You are asked again only when they change.`)}</p>
            <CommandList commands={s.commands} />
            <div className="flex flex-col gap-2 min-[480px]:flex-row min-[480px]:flex-wrap">
              <button type="button" className={PRIMARY} disabled={busy} onClick={() => choose('run')}>
                Run them, then start
              </button>
              <button type="button" className={PLAIN} disabled={busy} onClick={() => choose('skip')}>
                Start without them
              </button>
            </div>
          </>
        )}
        {s.state === 'running' && (
          <>
            <p className="text-[13.5px] leading-snug">The agent gets your message when this is done.</p>
            <CommandList commands={{ setup: s.commands.setup }} />
            <Output text={view?.setup?.output ?? s.output ?? ''} />
            <div className="flex flex-col gap-2 min-[480px]:flex-row min-[480px]:flex-wrap">
              <button type="button" className={PLAIN} disabled={busy} onClick={() => choose('now')}>
                Start now
              </button>
              <button type="button" className={cx(BTN, 'text-fg-2 hover:bg-bg-2 hover:text-fg')} disabled={busy} onClick={() => choose('stop')}>
                Stop the setup
              </button>
            </div>
          </>
        )}
        {s.state === 'failed' && (
          <>
            <p className="text-[13.5px] leading-snug">{tr(`It ended with exit code ${s.code ?? 1}. Start anyway, and the agent is told where to read what went wrong.`)}</p>
            <CommandList commands={{ setup: s.commands.setup }} />
            <Output text={s.output ?? ''} />
            <div className="flex flex-col gap-2 min-[480px]:flex-row min-[480px]:flex-wrap">
              <button type="button" className={PRIMARY} disabled={busy} onClick={() => choose('retry')}>
                Try again
              </button>
              <button type="button" className={PLAIN} disabled={busy} onClick={() => choose('now')}>
                Start anyway
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const STATE: Record<WorktreeStep['state'], { label: string; cls: string }> = {
  running: { label: 'Running', cls: 'text-busy' },
  done: { label: 'Done', cls: 'text-ok' },
  failed: { label: 'Failed', cls: 'text-err' },
  stopped: { label: 'Stopped', cls: 'text-fg-3' },
};

/** The setup and the dev server in the session's Worktree window. Nothing when the project has no commands for them. */
export function WorktreeSetupPanel({ sessionKey }: { sessionKey: string }) {
  const { view, setView } = useWorktreeSetup(sessionKey);
  const [open, setOpen] = useState<'setup' | 'start' | null>(null);
  if (!view || !(view.commands.setup || view.commands.start)) return null;
  const act = (action: string) => post<{ setup: WorktreeSetupView }>(`/api/sessions/${enc(sessionKey)}/worktree/setup`, { action }).then((r) => setView(r.setup), toastError);
  const row = (k: 'setup' | 'start') => {
    if (!view.commands[k]) return null;
    const s = view[k];
    const running = s?.state === 'running';
    const st = s && STATE[s.state];
    return (
      <div key={k} className="px-3.5 py-2.5">
        <div className="flex items-center gap-2.5">
          {k === 'setup' ? <FolderCog size={15} className="shrink-0 text-fg-3" /> : <Server size={15} className="shrink-0 text-fg-3" />}
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-medium">{COMMAND_LABEL[k]}</span>
              <span className={cx('text-[12px]', st?.cls ?? 'text-fg-3')}>{st?.label ?? 'Not started'}</span>
              {k === 'start' && running && (
                <a href={`http://localhost:${view.port}`} target="_blank" rel="noreferrer" title="HYDOR_PORT" className="text-[12px] text-accent hover:underline" translate="no">
                  localhost:{view.port}
                </a>
              )}
            </span>
            <span translate="no" className="block truncate font-mono text-[11.5px] text-fg-3" title={view.commands[k]}>
              {view.commands[k]!.split('\n').join(' && ')}
            </span>
          </span>
          {s?.output && (
            <Button size="sm" variant="ghost" onClick={() => setOpen(open === k ? null : k)} aria-expanded={open === k}>
              {open === k ? 'Hide output' : 'Output'}
            </Button>
          )}
          {k === 'start' ? (
            <Button size="sm" variant="secondary" icon={running ? <Square size={12} /> : <Play size={12} />} onClick={() => void act(running ? 'stop' : 'start')}>
              {running ? 'Stop' : 'Start'}
            </Button>
          ) : (
            <Button size="sm" variant="secondary" icon={<RotateCcw size={12} />} disabled={running} onClick={() => void act('setup')}>
              Run again
            </Button>
          )}
        </div>
        {open === k && s && <Output text={s.output} className="mt-2 max-h-56" />}
      </div>
    );
  };
  return <div className="divide-y divide-line rounded-xl border border-line text-[13px]">{(['setup', 'start'] as const).map(row)}</div>;
}

export function SetupNoticeLabel() {
  return (
    <>
      <span className="font-medium text-fg">Worktree</span>
      {' · '}
      <span>Setup failed</span>
    </>
  );
}

export const SetupNotice = ({ ts, body }: { ts?: number; body: string }) => <NoticeRow icon={FolderCog} label={<SetupNoticeLabel />} from="Sent by the worktree’s setup" ts={ts} body={body} />;
