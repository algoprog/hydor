// A project's settings → Worktrees: the commands that set up a worktree made for one of its sessions, start its dev server
// and clean up after it, and those the repository keeps of its own, to allow (server/worktree-setup).
import { useEffect, useState } from 'react';
import type { Space } from '@shared/spaces';
import { COMMAND_FIELDS, MAX_COMMANDS, WORKTREE_FILE, type RepositoryCommands, type WorktreeCommands as Commands } from '@shared/worktree-setup';
import { api, enc, patch, put } from '../../lib/api';
import { toastError } from '../../lib/store';
import { Button, cx, inputCls, Segmented } from '../../components/ui';
import { tr } from '../../i18n/runtime';
import { CommandList } from '../session/WorktreeSetup';

const FIELD: Record<(typeof COMMAND_FIELDS)[number], { label: string; sub: string; placeholder: string }> = {
  setup: { label: 'Setup', sub: 'When a worktree is made. The first command that fails stops it.', placeholder: 'npm ci\ncp "$HYDOR_REPO/.env" .' },
  start: { label: 'Dev server', sub: 'Started after the setup and left running. HYDOR_PORT is a free port, another one for each worktree.', placeholder: 'npm run dev -- --port $HYDOR_PORT' },
  cleanup: { label: 'Clean-up', sub: 'When the session is archived or its worktree removed. The dev server stops by itself.', placeholder: 'docker compose down' },
};

interface Loaded {
  git: boolean;
  own: Commands | null;
  repository: RepositoryCommands | null;
  /** What is wrong with the repository's file. */
  problem?: string;
}

/** What a project's worktrees run, once read; null where it has none to set: outside a git repository, a group, or not an admin's. */
export function useWorktreeCommands(s: Space, on: boolean): Loaded | null {
  const [d, setD] = useState<Loaded | null>(null);
  useEffect(() => {
    setD(null);
    if (on) api<Loaded>(`/api/projects/${enc(s.id)}/worktree`).then(setD, () => {});
  }, [s.id, on]);
  return d?.git ? d : null;
}

export function WorktreeCommands({ s, loaded, onSaved }: { s: Space; loaded: Loaded; onSaved: (next: Space) => void }) {
  const [theirs, setTheirs] = useState(loaded.repository);
  const own = s.worktree ?? {};
  const [form, setForm] = useState<Commands>(own);
  const key = JSON.stringify(own);
  useEffect(() => setForm(JSON.parse(key) as Commands), [key]);
  const save = async (next: Commands) => {
    try {
      onSaved(await patch<Space>(`/api/projects/${enc(s.id)}`, { worktree: next }));
    } catch (e) {
      toastError(e);
    }
  };
  const allow = async (r: RepositoryCommands, yes: boolean) => {
    try {
      const a = await put<{ repository: RepositoryCommands }>(`/api/projects/${enc(s.id)}/worktree/repository`, { hash: r.hash, allow: yes });
      setTheirs(a.repository);
    } catch (e) {
      toastError(e);
    }
  };
  const dirty = COMMAND_FIELDS.some((k) => (form[k] ?? '').trim() !== (own[k] ?? ''));
  return (
    <>
      {COMMAND_FIELDS.map((k) => (
        <label key={k} className="block">
          <span className="block text-[12.5px] text-fg-2">{FIELD[k].label}</span>
          <span className="mb-1 block text-[12px] leading-snug text-fg-3">{FIELD[k].sub}</span>
          <textarea
            rows={k === 'setup' ? 3 : 2}
            maxLength={MAX_COMMANDS}
            spellCheck={false}
            className={cx(inputCls, 'h-auto min-h-9 resize-y py-2 font-mono text-[12.5px] leading-relaxed')}
            value={form[k] ?? ''}
            onChange={(e) => setForm({ ...form, [k]: e.target.value })}
            placeholder={theirs?.allowed && theirs.commands[k] ? theirs.commands[k] : FIELD[k].placeholder}
          />
        </label>
      ))}
      {dirty && (
        <div className="flex gap-2">
          <Button size="sm" variant="primary" onClick={() => void save({ ...form, wait: own.wait })}>
            Save the commands
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setForm(own)}>
            Undo changes
          </Button>
        </div>
      )}
      <div>
        <span className="mb-1.5 block text-[12.5px] text-fg-2">The agent starts</span>
        <Segmented
          size="sm"
          value={own.wait === false ? 'now' : 'after'}
          onChange={(v) => void save({ ...own, wait: v === 'now' ? false : undefined })}
          options={[
            { value: 'after', label: 'When the setup is done' },
            { value: 'now', label: 'Alongside the setup' },
          ]}
        />
      </div>
      {loaded.problem && (
        <p className="text-[12.5px] leading-snug text-warn">
          {tr(`${WORKTREE_FILE} in the repository is not used:`)} {loaded.problem}
        </p>
      )}
      {theirs && (
        <div className="space-y-2.5 rounded-xl border border-line px-3.5 py-3">
          <div className="text-[13px] font-medium">{tr(`From the repository: ${WORKTREE_FILE}`)}</div>
          <CommandList commands={theirs.commands} />
          <p className="text-[12.5px] leading-snug text-fg-3">
            {theirs.allowed ? 'Allowed. A field left empty above uses these. You are asked again when they change.' : 'They run on this computer as you, once you allow them. What you write above goes first.'}
          </p>
          <Button size="sm" variant={theirs.allowed ? 'ghost' : 'secondary'} onClick={() => void allow(theirs, !theirs.allowed)}>
            {theirs.allowed ? 'Do not run them' : 'Allow these commands'}
          </Button>
        </div>
      )}
    </>
  );
}
