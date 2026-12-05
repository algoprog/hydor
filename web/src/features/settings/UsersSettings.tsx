// Settings → Users: multi-user accounts, roles, capabilities, AI budgets, and resource grants.
import { useCallback, useEffect, useState } from 'react';
import { KeyRound, Pencil, Plus, ShieldCheck, Trash2, UserCheck, UserX } from 'lucide-react';
import {
  DEFAULT_CAPABILITIES,
  PERMISSION_LEVELS,
  RESOURCE_KINDS,
  type PermissionLevel,
  type ResourceGrant,
  type ResourceKind,
  type UserCapabilities,
  type UserRole,
  type UserView,
} from '@shared/users';
import { api, del, enc, patch, post } from '../../lib/api';
import { ago, usd } from '../../lib/format';
import { tr } from '../../i18n/runtime';
import { toast, toastError } from '../../lib/store';
import { Badge, Button, cx, Dialog, IconButton, inputCls, MenuItem, MenuSep, Segmented, Throbber, useConfirm } from '../../components/ui';
import { EmptyRow, Group, MoreMenu, Notice, Row, Select, Stack } from './kit';

const ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Admin',
  member: 'Member',
  viewer: 'Viewer',
};

const ROLE_TONE: Record<UserRole, 'info' | 'neutral'> = {
  admin: 'info',
  member: 'neutral',
  viewer: 'neutral',
};

const LEVEL_LABELS: Record<PermissionLevel, string> = {
  view: 'View',
  comment: 'Comment',
  edit: 'Edit',
  manage: 'Manage',
};

const KIND_LABELS: Record<ResourceKind, string> = {
  project: 'Project',
  page: 'Page',
  file: 'File',
  folder: 'Folder',
  app: 'App',
  session: 'Session',
};

function initialsOf(u: Pick<UserView, 'displayName' | 'username'>): string {
  const src = (u.displayName || u.username || '?').trim();
  const parts = src.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

function budgetSummary(u: UserView): string {
  const spent = usd(u.monthSpendUsd ?? 0);
  const limit = u.capabilities?.monthlyBudgetUsd;
  if (limit === null || limit === undefined) return `${spent} this month · Unlimited budget`;
  return `${spent} / ${usd(limit)} this month`;
}

export function UsersSettings() {
  const [users, setUsers] = useState<UserView[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<UserView | null>(null);
  const [resetting, setResetting] = useState<UserView | null>(null);
  const [grantsUser, setGrantsUser] = useState<UserView | null>(null);
  const [confirm, confirmNode] = useConfirm();

  const reload = useCallback(async () => {
    try {
      const r = await api<{ users: UserView[] }>('/api/users');
      setUsers(r.users ?? []);
    } catch (e) {
      toastError(e);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  const toggleDisabled = async (u: UserView) => {
    const next = !u.disabled;
    try {
      await patch(`/api/users/${enc(u.id)}`, { disabled: next });
      toast(next ? tr(`${u.displayName} was disabled`) : tr(`${u.displayName} was enabled`), 'ok');
      await reload();
    } catch (e) {
      toastError(e);
    }
  };

  const remove = async (u: UserView) => {
    const ok = await confirm({
      title: tr(`Delete ${u.displayName}?`),
      body: tr(`Their account (@${u.username}), active sign-ins, and resource grants will be removed. Projects and files stay untouched.`),
      confirm: 'Delete user',
      danger: true,
    });
    if (!ok) return;
    try {
      await del(`/api/users/${enc(u.id)}`);
      toast(tr(`${u.displayName} was deleted`), 'ok');
      await reload();
    } catch (e) {
      toastError(e);
    }
  };

  return (
    <Stack>
      <Notice tone="info">
        Create accounts for collaborators with per-resource permissions and monthly AI budgets. Non-admin accounts stay isolated from host settings, terminals, memory, and saved secrets.
      </Notice>

      <Group
        title="Users"
        hint="Accounts that can sign in to this Hydor server"
        actions={
          <Button size="sm" variant="secondary" icon={<Plus size={14} />} onClick={() => setCreating(true)}>
            Add user
          </Button>
        }
      >
        {!loaded ? (
          <div className="px-4 py-5">
            <Throbber className="text-fg-3" />
          </div>
        ) : !users.length ? (
          <EmptyRow
            action={
              <Button size="sm" variant="secondary" icon={<Plus size={14} />} onClick={() => setCreating(true)}>
                Add user
              </Button>
            }
          >
            No collaborator accounts yet. Add a user to share specific projects, pages, or folders without sharing full host access.
          </EmptyRow>
        ) : (
          users.map((u) => (
            <Row
              key={u.id}
              icon={
                <span translate="no" className="text-[11.5px] font-semibold tracking-tight text-fg">
                  {initialsOf(u)}
                </span>
              }
              label={
                <span className="inline-flex flex-wrap items-center gap-1.5">
                  <span translate="no" className="font-medium">
                    {u.displayName}
                  </span>
                  <span translate="no" className="text-[12.5px] text-fg-3">
                    @{u.username}
                  </span>
                  <Badge tone={ROLE_TONE[u.role]}>{ROLE_LABELS[u.role]}</Badge>
                  {u.disabled && <Badge tone="err">Disabled</Badge>}
                </span>
              }
              hint={
                <>
                  <span>{budgetSummary(u)}</span>
                  {' · '}
                  <span>{u.lastSeen ? tr(`Last seen ${ago(u.lastSeen)}`) : 'Never signed in'}</span>
                  {typeof u.grantCount === 'number' && u.grantCount > 0 && (
                    <>
                      {' · '}
                      <span>{u.grantCount === 1 ? '1 grant' : `${u.grantCount} grants`}</span>
                    </>
                  )}
                </>
              }
              control={
                <MoreMenu width={240}>
                  {(close) => (
                    <>
                      <MenuItem icon={<Pencil size={14} />} onClick={() => (close(), setEditing(u))}>
                        Edit role & capabilities
                      </MenuItem>
                      <MenuItem icon={<ShieldCheck size={14} />} onClick={() => (close(), setGrantsUser(u))}>
                        Manage grants
                      </MenuItem>
                      <MenuItem icon={<KeyRound size={14} />} onClick={() => (close(), setResetting(u))}>
                        Reset password
                      </MenuItem>
                      <MenuItem
                        icon={u.disabled ? <UserCheck size={14} /> : <UserX size={14} />}
                        onClick={() => (close(), void toggleDisabled(u))}
                      >
                        {u.disabled ? 'Enable account' : 'Disable account'}
                      </MenuItem>
                      <MenuSep />
                      <MenuItem icon={<Trash2 size={14} />} danger onClick={() => (close(), void remove(u))}>
                        Delete user
                      </MenuItem>
                    </>
                  )}
                </MoreMenu>
              }
            />
          ))
        )}
      </Group>

      <UserFormDialog
        open={creating || !!editing}
        user={editing}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        onSaved={() => void reload()}
      />

      <ResetPasswordDialog user={resetting} onClose={() => setResetting(null)} />

      <GrantsDialog
        user={grantsUser}
        onClose={() => setGrantsUser(null)}
        onChanged={() => void reload()}
      />

      {confirmNode}
    </Stack>
  );
}

// ---- Create / Edit User Dialog --------------------------------------------------------------------------------------

function UserFormDialog({
  open,
  user,
  onClose,
  onSaved,
}: {
  open: boolean;
  user: UserView | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const editing = !!user;
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('member');
  const [caps, setCaps] = useState<UserCapabilities>({ ...DEFAULT_CAPABILITIES.member });
  const [budgetStr, setBudgetStr] = useState('10');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (user) {
      setUsername(user.username);
      setDisplayName(user.displayName);
      setPassword('');
      setRole(user.role);
      const nextCaps = { ...DEFAULT_CAPABILITIES[user.role], ...user.capabilities };
      setCaps(nextCaps);
      setBudgetStr(nextCaps.monthlyBudgetUsd == null ? '' : String(nextCaps.monthlyBudgetUsd));
    } else {
      setUsername('');
      setDisplayName('');
      setPassword('');
      setRole('member');
      setCaps({ ...DEFAULT_CAPABILITIES.member });
      setBudgetStr('10');
    }
  }, [open, user]);

  const handleRoleChange = (nextRole: UserRole) => {
    setRole(nextRole);
    const defaults = DEFAULT_CAPABILITIES[nextRole];
    setCaps({ ...defaults });
    setBudgetStr(defaults.monthlyBudgetUsd == null ? '' : String(defaults.monthlyBudgetUsd));
  };

  const toggleCap = (key: 'canCreateProjects' | 'canUseAgents' | 'canRunCommands') => {
    setCaps((c) => ({ ...c, [key]: !c[key] }));
  };

  const parsedBudget = (): number | null => {
    const trimmed = budgetStr.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) && n >= 0 ? n : -1;
  };

  const submit = async () => {
    const budget = parsedBudget();
    if (budget !== null && budget < 0) {
      toast('Monthly budget must be blank or a non-negative number', 'error');
      return;
    }
    const capabilities: UserCapabilities = {
      canCreateProjects: !!caps.canCreateProjects,
      canUseAgents: !!caps.canUseAgents,
      canRunCommands: !!caps.canRunCommands,
      monthlyBudgetUsd: budget,
    };

    setBusy(true);
    try {
      if (editing && user) {
        await patch(`/api/users/${enc(user.id)}`, {
          displayName: displayName.trim(),
          role,
          capabilities,
        });
        toast(tr(`Updated ${displayName.trim()}`), 'ok');
      } else {
        await post('/api/users', {
          username: username.trim().toLowerCase(),
          displayName: displayName.trim(),
          password,
          role,
          capabilities,
        });
        toast(tr(`Created ${displayName.trim()}`), 'ok');
      }
      onSaved();
      onClose();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };

  const ready =
    !busy &&
    displayName.trim().length > 0 &&
    (editing || (username.trim().length >= 2 && password.length >= 10));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editing ? tr(`Edit ${user?.displayName}`) : 'Add user'}
      width={500}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!ready} onClick={() => void submit()}>
            {busy ? 'Saving…' : editing ? 'Save changes' : 'Create user'}
          </Button>
        </>
      }
    >
      <form
        className="space-y-3.5 text-[13px]"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) void submit();
        }}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-fg-2">Username</span>
            <input
              className={cx(inputCls, 'font-mono text-[12.5px]')}
              value={username}
              disabled={editing}
              autoFocus={!editing}
              autoComplete="off"
              spellCheck={false}
              placeholder="alex"
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
            />
            {!editing && <span className="mt-1 block text-[11.5px] text-fg-3">2–32 chars: a-z, 0-9, ., _, -</span>}
          </label>
          <label className="block">
            <span className="mb-1 block text-fg-2">Display name</span>
            <input
              className={inputCls}
              value={displayName}
              autoFocus={editing}
              placeholder="Alex Rivera"
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </label>
        </div>

        {!editing && (
          <label className="block">
            <span className="mb-1 block text-fg-2">Password</span>
            <input
              className={inputCls}
              type="password"
              autoComplete="new-password"
              placeholder="At least 10 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <span className="mt-1 block text-[11.5px] text-fg-3">At least 10 characters.</span>
          </label>
        )}

        <div>
          <span className="mb-1.5 block text-fg-2">Role</span>
          <Segmented<UserRole>
            size="sm"
            value={role}
            onChange={handleRoleChange}
            options={[
              { value: 'admin', label: 'Admin' },
              { value: 'member', label: 'Member' },
              { value: 'viewer', label: 'Viewer' },
            ]}
          />
          <p className="mt-1.5 text-[12px] leading-snug text-fg-3">
            {role === 'admin'
              ? 'Full access to all projects, host settings, terminals, secrets, and user management.'
              : role === 'member'
                ? 'Access only to granted resources and their own isolated workspace.'
                : 'Read-only access to granted resources; no AI or project creation by default.'}
          </p>
        </div>

        <div className="space-y-2 rounded-xl border border-line bg-bg-1 p-3">
          <div className="text-[12.5px] font-medium text-fg-2">Capabilities</div>
          {(
            [
              ['canCreateProjects', 'Create projects', 'Can create new projects inside their allowed workspace'],
              ['canUseAgents', 'Use sandboxed agents', 'Can start AI sessions in their workspace or granted projects'],
              ['canRunCommands', 'Run sandboxed commands', 'Can allow agent shell commands inside their sandbox'],
            ] as const
          ).map(([key, title, desc]) => (
            <label key={key} className="flex cursor-pointer items-start gap-2.5 py-0.5 select-none">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-line-2 accent-accent"
                checked={!!caps[key]}
                onChange={() => toggleCap(key)}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] text-fg">{title}</span>
                <span className="block text-[11.5px] leading-snug text-fg-3">{desc}</span>
              </span>
            </label>
          ))}

          <label className="mt-2 block border-t border-line pt-2.5">
            <span className="mb-1 block text-[12.5px] text-fg-2">Monthly AI budget (USD)</span>
            <input
              className={cx(inputCls, 'font-mono text-[12.5px]')}
              type="number"
              min="0"
              step="0.5"
              placeholder="Unlimited (leave blank)"
              value={budgetStr}
              onChange={(e) => setBudgetStr(e.target.value)}
            />
          </label>
        </div>

        <button type="submit" className="hidden" />
      </form>
    </Dialog>
  );
}

// ---- Reset Password Dialog ------------------------------------------------------------------------------------------

function ResetPasswordDialog({ user, onClose }: { user: UserView | null; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) {
      setPassword('');
      setAgain('');
    }
  }, [user]);

  const submit = async () => {
    if (!user) return;
    if (password !== again) {
      toast('The new passwords differ', 'error');
      return;
    }
    setBusy(true);
    try {
      await post(`/api/users/${enc(user.id)}/password`, { password });
      toast(tr(`Password reset for ${user.displayName}. Their active sign-ins were signed out.`), 'ok');
      onClose();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };

  const ready = !busy && password.length >= 10 && again.length >= 10;

  return (
    <Dialog
      open={!!user}
      onClose={onClose}
      title={user ? tr(`Reset password for ${user.displayName}`) : 'Reset password'}
      width={420}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={!ready} onClick={() => void submit()}>
            {busy ? 'Saving…' : 'Reset password'}
          </Button>
        </>
      }
    >
      <form
        className="space-y-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) void submit();
        }}
      >
        <input
          className={inputCls}
          type="password"
          placeholder="New password"
          aria-label="New password"
          autoComplete="new-password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <input
          className={inputCls}
          type="password"
          placeholder="Repeat new password"
          aria-label="Repeat new password"
          autoComplete="new-password"
          value={again}
          onChange={(e) => setAgain(e.target.value)}
        />
        <p className="text-[12.5px] text-fg-3">At least 10 characters. Signs out this user’s active sessions.</p>
        <button type="submit" className="hidden" />
      </form>
    </Dialog>
  );
}

// ---- Grants Dialog --------------------------------------------------------------------------------------------------

function GrantsDialog({
  user,
  onClose,
  onChanged,
}: {
  user: UserView | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [grants, setGrants] = useState<ResourceGrant[]>([]);
  const [loading, setLoading] = useState(false);
  const [kind, setKind] = useState<ResourceKind>('project');
  const [resourceId, setResourceId] = useState('');
  const [level, setLevel] = useState<PermissionLevel>('view');
  const [adding, setAdding] = useState(false);

  const loadGrants = useCallback(async (uid: string) => {
    setLoading(true);
    try {
      const r = await api<{ grants: ResourceGrant[] }>(`/api/users/${enc(uid)}/grants`);
      setGrants(r.grants ?? []);
    } catch (e) {
      toastError(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    setResourceId('');
    setKind('project');
    setLevel('view');
    void loadGrants(user.id);
  }, [user, loadGrants]);

  const addGrant = async () => {
    if (!user || !resourceId.trim()) return;
    setAdding(true);
    try {
      await post(`/api/users/${enc(user.id)}/grants`, {
        resourceKind: kind,
        resourceId: resourceId.trim(),
        level,
      });
      setResourceId('');
      await loadGrants(user.id);
      onChanged();
    } catch (e) {
      toastError(e);
    } finally {
      setAdding(false);
    }
  };

  const remove = async (grantId: string) => {
    if (!user) return;
    try {
      await del(`/api/users/${enc(user.id)}/grants/${enc(grantId)}`);
      setGrants((g) => g.filter((x) => x.id !== grantId));
      onChanged();
    } catch (e) {
      toastError(e);
    }
  };

  return (
    <Dialog
      open={!!user}
      onClose={onClose}
      title={user ? tr(`Grants for ${user.displayName}`) : 'Resource grants'}
      width={560}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="space-y-4 text-[13px]">
        {user?.role === 'admin' && (
          <Notice tone="info">
            Admins automatically have manage permission on every resource; explicit grants are only needed for members and viewers.
          </Notice>
        )}

        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-bg-1 p-2.5">
          <Select<ResourceKind>
            label="Resource kind"
            value={kind}
            onChange={setKind}
            width={150}
            options={RESOURCE_KINDS.filter((k) => k !== 'app').map((k) => ({ value: k, label: KIND_LABELS[k] }))}
          />
          <input
            className={cx(inputCls, 'h-8 min-w-[10rem] flex-1 font-mono text-[12.5px]')}
            placeholder="Resource ID or path"
            value={resourceId}
            onChange={(e) => setResourceId(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && resourceId.trim() && !adding) {
                e.preventDefault();
                void addGrant();
              }
            }}
          />
          <Select<PermissionLevel>
            label="Permission level"
            value={level}
            onChange={setLevel}
            width={150}
            options={PERMISSION_LEVELS.map((l) => ({ value: l, label: LEVEL_LABELS[l] }))}
          />
          <Button size="sm" variant="primary" disabled={adding || !resourceId.trim()} onClick={() => void addGrant()}>
            Grant
          </Button>
        </div>

        {loading ? (
          <div className="py-6 text-center">
            <Throbber className="text-fg-3" />
          </div>
        ) : !grants.length ? (
          <div className="rounded-xl border border-line bg-panel px-4 py-6 text-center text-fg-3">
            No resource grants yet. Add a grant above or share a project, page, or folder directly.
          </div>
        ) : (
          <div className="divide-y divide-line rounded-xl border border-line bg-panel">
            {grants.map((g) => (
              <div key={g.id} className="flex items-center gap-2.5 px-3.5 py-2.5">
                <Badge tone="neutral">{KIND_LABELS[g.resourceKind] ?? g.resourceKind}</Badge>
                <span translate="no" className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-fg">
                  {g.resourceId}
                </span>
                <Badge tone={g.level === 'manage' ? 'info' : g.level === 'edit' ? 'ok' : 'neutral'}>
                  {LEVEL_LABELS[g.level] ?? g.level}
                </Badge>
                <IconButton label="Remove grant" size="sm" onClick={() => void remove(g.id)}>
                  <Trash2 size={14} />
                </IconButton>
              </div>
            ))}
          </div>
        )}
      </div>
    </Dialog>
  );
}
