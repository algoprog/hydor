// Sharing with people (server/spaces/share.ts): a project (its page's menu, its card, its overview's "Shared with"), or
// one kept thing alone (a page's Share menu, a picture's, video's or sound's page, a card's menu). Who it is
// shared with, each with what they may do (View and comment, or Edit), until when and what they did last; and Invite
// someone: their name, what they may do and for how long, which makes their own link, shown once (copy it, or show it
// as a QR code for a phone). Each person's menu changes what they may do or until when, makes them a new link, or stops
// sharing with them; at the bottom, the name they see your comments under. ShareHost.tsx opens it from anywhere.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link2, Lock, MoreHorizontal, Pencil, QrCode, RefreshCw, UserMinus } from 'lucide-react';
import type { MediaKind } from '@shared/media';
import type { PageInfo } from '@shared/pages';
import { initials, SHARE_ROLES, THING_ROLES, type ProjectShare, type ShareActivity, type ShareRole } from '@shared/share';
import type { Space } from '@shared/spaces';
import { PERMISSION_LEVELS, type PermissionLevel, type ResourceGrant, type ResourceKind, type UserView } from '@shared/users';
import { CopyButton } from '../../components/Markdown';
import { Badge, Button, cx, Dialog, IconButton, inputCls, MenuItem, MenuLabel, MenuSep, OptionRow, Picker, Popover, Segmented, Throbber, useConfirm } from '../../components/ui';
import { tr } from '../../i18n/runtime';
import { LOCALE } from '../../i18n/locale';
import { api, del, enc, patch, post, put } from '../../lib/api';
import { ago } from '../../lib/format';
import { onFeatureEvent } from '../../lib/featureEvents';
import { machineBase } from '../../lib/machine';
import { qrCode, qrPath } from '../../lib/qr';
import { toastError, useIsAdmin } from '../../lib/store';
import { go as onGo } from '../../lib/nav';

/** What is shared: a project, one kept thing (a page of any kind, a design, a picture, a video or a sound), or a file/folder. */
export type ShareTarget =
  | { kind: 'project'; space: Pick<Space, 'id' | 'name'> }
  | { kind: 'page'; id: string; title: string; pageKind?: PageInfo['kind']; design?: boolean }
  | { kind: 'media'; id: string; title: string; mediaKind: MediaKind }
  | { kind: 'file' | 'folder'; path: string; title: string };

const isFileTarget = (t: ShareTarget): t is Extract<ShareTarget, { kind: 'file' | 'folder' }> => t.kind === 'file' || t.kind === 'folder';

/** Where its people are kept (the owner's routes). */
export const sharesPath = (t: ShareTarget) =>
  t.kind === 'project'
    ? `/api/projects/${enc(t.space.id)}/shares`
    : t.kind === 'page'
      ? `/api/pages/${enc(t.id)}/shares`
      : t.kind === 'media'
        ? `/api/media/${enc(t.id)}/shares`
        : `/api/files/shares?path=${enc(t.path)}&kind=${t.kind}`;

const createPath = (t: ShareTarget) => (isFileTarget(t) ? '/api/files/shares' : sharesPath(t));
const itemSharePath = (t: ShareTarget, shareId: string) => (isFileTarget(t) ? `/api/files/shares/${enc(shareId)}` : `${sharesPath(t)}/${enc(shareId)}`);

/** The resource an account grant is kept on, or null for what accounts cannot be granted (media). */
const grantResource = (t: ShareTarget): { kind: ResourceKind; id: string } | null =>
  t.kind === 'project' ? { kind: 'project', id: t.space.id } : t.kind === 'page' ? { kind: 'page', id: t.id } : t.kind === 'file' || t.kind === 'folder' ? { kind: t.kind, id: t.path } : null;

const nameOf = (t: ShareTarget) => (t.kind === 'project' ? t.space.name : t.title);

/** What someone may do with a thing, in a line, for the role picked: what View only, View and comment and Edit mean for its kind. */
function whatTheyDo(t: ShareTarget, role: ShareRole): string {
  if (t.kind === 'project') {
    if (role === 'view') return 'They see this project’s documents, sessions, runs and reading list, read only.';
    if (role === 'comment') return 'They see it and comment on its documents under their name.';
    return 'They also change its documents in their editors.';
  }
  if (t.kind === 'file') {
    return role === 'edit' ? 'They can view, download, and edit this file if it is text.' : 'They can view and download this file.';
  }
  if (t.kind === 'folder') {
    return role === 'edit' ? 'They can browse, download, and edit text files inside this folder.' : 'They can browse and download files inside this folder.';
  }
  if (t.kind === 'page' && t.pageKind === 'notebook') return 'A notebook is shared to read: it never runs through a link.';
  if (t.kind === 'page' && t.pageKind === 'board') return 'A board is shared to read: they see its cards as you do, and change nothing.';
  if (role === 'view') return 'They open and read it only; no commenting or editing.';
  const k = t.kind === 'media' ? t.mediaKind : t.kind === 'page' ? (t.design ? 'design' : (t.pageKind ?? 'page')) : 'page';
  if (role === 'comment')
    return ({
      doc: 'They read it, and comment on its words.',
      tex: 'They read it, and comment on its words.',
      slides: 'They see its slides, and comment on them.',
      sheet: 'They read it, and comment on its cells.',
      page: 'They see it, and comment on its words.',
      design: 'They see it, and comment on it.',
      image: 'They see it, and comment on spots of it.',
      video: 'They watch it, and comment on moments of it.',
      audio: 'They listen to it, and comment on moments of it.',
    } as Record<string, string>)[k] ?? '';
  return ({
    doc: 'They also change it, in its editor.',
    tex: 'They also change it where this computer typesets LaTeX shut in (Linux); else they comment.',
    slides: 'They also change it, in its editor.',
    sheet: 'They also change it, in its editor.',
    page: 'They also change its words, pictures and layout; never its code.',
    design: 'They also change it, in the design editor.',
    image: 'They also change it in the picture editor; the one before is kept.',
    video: 'They also change it in the video editor; the one before is kept.',
    audio: 'They also change it in the sound editor; the one before is kept.',
  } as Record<string, string>)[k] ?? '';
}

type Days = '7' | '30' | '0';
const DAYS: { value: Days; label: string }[] = [
  { value: '7', label: 'A week' },
  { value: '30', label: 'A month' },
  { value: '0', label: 'Until you stop it' },
];

/** The people a project or a thing is shared with (at `path`, sharesPath), and the name they see the owner under; kept up to date with the server's news. */
export function useSharesAt(path: string | undefined): { shares: ProjectShare[] | null; owner: string; reload: () => void } {
  const [data, setData] = useState<{ shares: ProjectShare[]; owner: string } | null>(null);
  const load = useMemo(
    () => () => {
      if (!path) return;
      api<{ shares: ProjectShare[]; owner: string }>(path).then(setData, () => {});
    },
    [path],
  );
  useEffect(() => {
    setData(null);
    load();
    return onFeatureEvent('sharing', load);
  }, [load]);
  return { shares: data?.shares ?? null, owner: data?.owner ?? 'Owner', reload: load };
}

/** The people a project is shared with (useSharesAt). */
export const useShares = (space: string | undefined) => useSharesAt(space ? `/api/projects/${enc(space)}/shares` : undefined);

/** A person's mark: their initials in a circle. */
export function PersonMark({ name, size = 28, className }: { name: string; size?: number; className?: string }) {
  return (
    <span
      translate="no"
      className={cx('inline-flex shrink-0 items-center justify-center rounded-full bg-info/15 font-semibold text-info ring-2 ring-panel', className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
    >
      {initials(name)}
    </span>
  );
}

/** What someone did last, in a few words, or when they last opened it. */
export function activityText(sh: ProjectShare): string {
  const a: ShareActivity | undefined = sh.activity;
  if (a) {
    const t = a.title ?? '';
    const what = a.what === 'comment' ? tr(`Commented on “${t}”`) : a.what === 'reply' ? tr(`Replied on “${t}”`) : a.what === 'edit' ? tr(`Changed “${t}”`) : tr(`Read “${t}”`);
    return `${what} · ${ago(a.at)}`;
  }
  return sh.seenAt ? tr(`Opened it ${ago(sh.seenAt)}`) : 'Not opened yet';
}

const until = (sh: ProjectShare) =>
  !sh.expiresAt ? '' : sh.expiresAt < Date.now() ? tr('ended') : tr(`until ${new Date(sh.expiresAt).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })}`);

// ---- the dialog -----------------------------------------------------------------------------------------------

/** A link made now, shown once. */
interface Made {
  name: string;
  url: string;
}

export function ShareDialog({ target, onClose }: { target: ShareTarget; onClose: () => void }) {
  const path = sharesPath(target);
  const fileTarget = isFileTarget(target);
  const { shares, owner, reload } = useSharesAt(path);
  const [audience, setAudience] = useState<'person' | 'anyone'>('person');
  const [name, setName] = useState('');
  const [role, setRole] = useState<ShareRole>(() => (fileTarget ? 'view' : 'comment'));
  const [days, setDays] = useState<Days>('30');
  const [password, setPassword] = useState('');
  const [includeFiles, setIncludeFiles] = useState(false);
  const [busy, setBusy] = useState(false);
  const [made, setMade] = useState<Made | null>(null);
  const admin = useIsAdmin();
  const resource = grantResource(target);
  const [tab, setTab] = useState<'links' | 'accounts'>('links');
  const showAccounts = admin && !!resource && tab === 'accounts';
  const roles = target.kind === 'project' ? SHARE_ROLES : THING_ROLES;
  const roleOptions: { value: ShareRole; label: string }[] = fileTarget
    ? [
        { value: 'view', label: roles.view },
        { value: 'edit', label: roles.edit },
      ]
    : [
        { value: 'view', label: roles.view },
        { value: 'comment', label: roles.comment },
        { value: 'edit', label: roles.edit },
      ];
  const does = whatTheyDo(target, role);
  const linkOf = (token: string) => `${location.origin}${machineBase}/p/${token}`;
  const anonymous = audience === 'anyone';
  const canCreate = anonymous || !!name.trim();
  const invite = async () => {
    if (!canCreate) return;
    setBusy(true);
    try {
      const body: Record<string, unknown> = {
        ...(anonymous ? { anonymous: true, ...(name.trim() ? { name: name.trim() } : {}) } : { name: name.trim() }),
        role,
        days: Number(days) || null,
        ...(password ? { password } : {}),
        ...(target.kind === 'project' && includeFiles ? { includeFiles: true } : {}),
        ...(fileTarget ? { path: target.path, kind: target.kind } : {}),
      };
      const r = await post<{ share: ProjectShare; token: string }>(createPath(target), body);
      setMade({ name: r.share.name, url: linkOf(r.token) });
      setName('');
      setPassword('');
      reload();
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onClose={onClose} title={<span translate="no">{tr(`Share ${nameOf(target)}`)}</span>} width={560}>
      <div className="space-y-4 text-[13.5px]">
        {admin && resource && (
          <Segmented<'links' | 'accounts'>
            size="sm"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'links', label: 'Share links' },
              { value: 'accounts', label: 'Hydor accounts' },
            ]}
          />
        )}
        {showAccounts && resource ? (
          <AccountGrants kind={resource.kind} id={resource.id} onClose={onClose} />
        ) : (
          <>
        {target.kind === 'project' ? (
          <p className="leading-relaxed text-fg-3">
            Share a link to this project. Visitors see its documents, sessions, runs and reading list (and optionally its folder files), without your password, agents, settings or other projects.
          </p>
        ) : fileTarget ? (
          <p className="leading-relaxed text-fg-3">
            Share a link to this {target.kind}. Visitors only see what you share here — never your other files, agents, projects or settings.
          </p>
        ) : (
          <p className="leading-relaxed text-fg-3">
            Share a link to this item alone. Visitors open it without your password; never your agents, your files, your settings or anything else of yours.
          </p>
        )}
        {made ? (
          <MadeLink made={made} onDone={() => setMade(null)} />
        ) : (
          <div className="space-y-3 rounded-xl border border-line bg-bg-1 px-3.5 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[12.5px] font-medium text-fg-2">Create link</div>
              <Segmented<'person' | 'anyone'>
                size="sm"
                value={audience}
                onChange={setAudience}
                options={[
                  { value: 'person', label: 'Specific person' },
                  { value: 'anyone', label: 'Anyone with link' },
                ]}
              />
            </div>
            {!anonymous && (
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void invite()}
                placeholder={tr('Their name')}
                aria-label={tr('Their name')}
                maxLength={60}
                className={cx(inputCls, 'h-9')}
              />
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <Segmented<ShareRole> size="sm" value={role} onChange={setRole} options={roleOptions} />
              <Segmented<Days> size="sm" value={days} onChange={setDays} options={DAYS} />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[180px] flex-1">
                <Lock size={13} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-fg-3" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && void invite()}
                  placeholder={tr('Password (optional)')}
                  aria-label={tr('Password (optional)')}
                  autoComplete="new-password"
                  maxLength={512}
                  className={cx(inputCls, 'h-8.5 pl-8 text-[12.5px]')}
                />
              </div>
              {target.kind === 'project' && (
                <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-fg-2 select-none">
                  <input type="checkbox" checked={includeFiles} onChange={(e) => setIncludeFiles(e.target.checked)} className="h-3.5 w-3.5 rounded border-line accent-accent" />
                  <span>Include project folder files</span>
                </label>
              )}
            </div>
            {does && <p className="text-[12.5px] leading-relaxed text-fg-3">{tr(does)}</p>}
            <div className="flex justify-end">
              <Button size="sm" variant="primary" icon={<Link2 size={14} />} disabled={busy || !canCreate} onClick={() => void invite()}>
                {anonymous ? 'Make link' : 'Make their link'}
              </Button>
            </div>
          </div>
        )}
        {shares === null ? (
          <Throbber className="text-fg-3" />
        ) : shares.length ? (
          <div className="space-y-1 border-t border-line pt-3">
            <div className="text-[12px] font-medium text-fg-3">Shared with</div>
            {shares.map((sh) => (
              <PersonRow
                key={sh.id}
                base={itemSharePath(target, sh.id)}
                target={target}
                roles={roles}
                sh={sh}
                onLink={(token) => setMade({ name: sh.name, url: linkOf(token) })}
                reload={reload}
              />
            ))}
          </div>
        ) : null}
        <OwnerName owner={owner} />
          </>
        )}
      </div>
    </Dialog>
  );
}

/** A link just made: to copy and send, or to show as a QR code. It is not shown again. */
function MadeLink({ made, onDone }: { made: Made; onDone: () => void }) {
  const [qr, setQr] = useState(false);
  const code = useMemo(() => (qr ? qrCode(made.url) : null), [qr, made.url]);
  return (
    <div className="space-y-2.5 rounded-xl border border-accent/30 bg-accent-soft px-3.5 py-3">
      <div className="text-[12.5px] font-medium text-fg-2">{tr(`${made.name}’s link: send it to them. It is shown only now; you can make a new one any time.`)}</div>
      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-md bg-bg-1 px-2 py-1 font-mono text-[12px]" title={made.url}>
          {made.url}
        </code>
        <CopyButton text={made.url} label="Copy the link" />
        <IconButton label={qr ? 'Hide the QR code' : 'Show as a QR code'} size="sm" active={qr} onClick={() => setQr((x) => !x)}>
          <QrCode size={15} />
        </IconButton>
      </div>
      {code && (
        <div className="flex flex-col items-center gap-1.5 pt-1">
          {/* Dark on light whatever the theme, with the quiet zone a reader needs. */}
          <svg viewBox={`-4 -4 ${code.size + 8} ${code.size + 8}`} width={196} height={196} role="img" aria-label={tr('The link as a QR code')} className="rounded-lg" shapeRendering="crispEdges">
            <rect x={-4} y={-4} width={code.size + 8} height={code.size + 8} fill="#ffffff" />
            <path d={qrPath(code)} fill="#000000" />
          </svg>
          <span className="text-[12px] text-fg-3">Point a phone’s camera at it</span>
        </div>
      )}
      <div className="flex justify-end">
        <Button size="sm" variant="ghost" onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  );
}

/** Someone it is shared with: who, what they may do, until when, what they did last, and their menu. */
function PersonRow({
  base,
  target,
  roles,
  sh,
  onLink,
  reload,
}: {
  base: string;
  target: ShareTarget;
  roles: Record<ShareRole, string>;
  sh: ProjectShare;
  onLink: (token: string) => void;
  reload: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [pwInput, setPwInput] = useState('');
  const ref = useRef<HTMLButtonElement>(null);
  const [confirm, confirmNode] = useConfirm();
  const fileTarget = isFileTarget(target);
  const change = async (b: { role?: ShareRole; days?: number | null; password?: string | null; includeFiles?: boolean }) => {
    setOpen(false);
    try {
      await patch(base, b);
      reload();
    } catch (e) {
      toastError(e);
    }
  };
  const again = async () => {
    setOpen(false);
    if (!(await confirm({ title: tr(`A new link for ${sh.name}?`), body: 'The link they have now stops working at once. Send them the new one.', confirm: 'Make a new link' }))) return;
    try {
      const r = await post<{ token: string }>(`${base}/link`);
      onLink(r.token);
      reload();
    } catch (e) {
      toastError(e);
    }
  };
  const stop = async () => {
    setOpen(false);
    if (!(await confirm({ title: tr(`Stop sharing with ${sh.name}?`), body: 'Their link stops working at once. What they wrote stays, under their name.', confirm: 'Stop sharing', danger: true }))) return;
    try {
      await del(base);
      reload();
    } catch (e) {
      toastError(e);
    }
  };
  const ended = !!sh.expiresAt && sh.expiresAt < Date.now();
  const left = sh.expiresAt ? Math.max(0, Math.round((sh.expiresAt - Date.now()) / 86_400_000)) : null;
  return (
    <div className="flex items-center gap-3 py-1.5">
      <PersonMark name={sh.name} size={30} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <span translate="no" className="min-w-0 truncate font-medium">
            {sh.name}
          </span>
          <span className={cx('shrink-0 text-[12px]', ended ? 'text-err' : 'text-fg-3')}>
            {roles[sh.role]}
            {until(sh) && ` · ${until(sh)}`}
          </span>
          {sh.anonymous && <Badge tone="info">Anyone with link</Badge>}
          {sh.passwordProtected && (
            <Badge tone="neutral">
              <Lock size={10} className="mr-1" />
              Password protected
            </Badge>
          )}
          {sh.includeFiles && <Badge tone="neutral">Files</Badge>}
        </div>
        <div className="truncate text-[12px] text-fg-3">{activityText(sh)}</div>
        {pwOpen && (
          <div className="mt-1.5 flex items-center gap-1.5">
            <input
              type="password"
              value={pwInput}
              onChange={(e) => setPwInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && pwInput) {
                  setPwOpen(false);
                  void change({ password: pwInput });
                  setPwInput('');
                }
                if (e.key === 'Escape') {
                  setPwOpen(false);
                  setPwInput('');
                }
              }}
              placeholder={tr('New password')}
              autoFocus
              maxLength={512}
              className={cx(inputCls, 'h-7 flex-1 text-[12px]')}
            />
            <Button
              size="sm"
              variant="secondary"
              disabled={!pwInput}
              onClick={() => {
                setPwOpen(false);
                void change({ password: pwInput });
                setPwInput('');
              }}
              className="h-7"
            >
              Save
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setPwOpen(false);
                setPwInput('');
              }}
              className="h-7"
            >
              Cancel
            </Button>
          </div>
        )}
      </div>
      <IconButton ref={ref} label="More" size="sm" active={open} onClick={() => setOpen((o) => !o)}>
        <MoreHorizontal size={15} />
      </IconButton>
      <Popover anchor={ref} open={open} onClose={() => setOpen(false)} align="end" width={250} title={<span translate="no">{sh.name}</span>}>
        <MenuLabel>What they may do</MenuLabel>
        <MenuItem checked={sh.role === 'view'} onClick={() => void change({ role: 'view' })}>
          {roles.view}
        </MenuItem>
        {!fileTarget && (
          <MenuItem checked={sh.role === 'comment'} onClick={() => void change({ role: 'comment' })}>
            {roles.comment}
          </MenuItem>
        )}
        <MenuItem checked={sh.role === 'edit'} onClick={() => void change({ role: 'edit' })}>
          {roles.edit}
        </MenuItem>
        {target.kind === 'project' && (
          <>
            <MenuSep />
            <MenuItem checked={!!sh.includeFiles} onClick={() => void change({ includeFiles: !sh.includeFiles })}>
              Include project folder files
            </MenuItem>
          </>
        )}
        <MenuSep />
        <MenuLabel>Their link works</MenuLabel>
        <MenuItem checked={left !== null && !ended && left <= 7} onClick={() => void change({ days: 7 })}>
          For a week from now
        </MenuItem>
        <MenuItem checked={left !== null && !ended && left > 7} onClick={() => void change({ days: 30 })}>
          For a month from now
        </MenuItem>
        <MenuItem checked={!sh.expiresAt} onClick={() => void change({ days: null })}>
          Until you stop it
        </MenuItem>
        <MenuSep />
        <MenuItem
          icon={<Lock size={14} />}
          onClick={() => {
            setOpen(false);
            setPwOpen(true);
          }}
        >
          {sh.passwordProtected ? 'Change password' : 'Set password'}
        </MenuItem>
        {sh.passwordProtected && (
          <MenuItem icon={<Lock size={14} />} onClick={() => void change({ password: null })}>
            Remove password
          </MenuItem>
        )}
        <MenuItem icon={<RefreshCw size={14} />} onClick={() => void again()}>
          Make a new link
        </MenuItem>
        <MenuItem icon={<UserMinus size={14} />} danger onClick={() => void stop()}>
          Stop sharing
        </MenuItem>
      </Popover>
      {confirmNode}
    </div>
  );
}

/** The name people see the owner's comments under, to change. */
function OwnerName({ owner }: { owner: string }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(owner);
  useEffect(() => setValue(owner), [owner]);
  const save = async () => {
    try {
      await put('/api/projects/sharing', { owner: value.trim() });
      setEditing(false);
    } catch (e) {
      toastError(e);
    }
  };
  return (
    <div className="flex min-h-8 flex-wrap items-center gap-2 border-t border-line pt-3 text-[12.5px] text-fg-3">
      {editing ? (
        <>
          <span>They see your comments as</span>
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void save();
              if (e.key === 'Escape') setEditing(false);
            }}
            maxLength={60}
            autoFocus
            aria-label={tr('Your name, as they see it')}
            className={cx(inputCls, 'h-7 w-40 text-[12.5px]')}
          />
          <Button size="sm" variant="secondary" onClick={() => void save()} className="h-7">
            Save
          </Button>
        </>
      ) : (
        <>
          <span>
            They see your comments as{' '}
            <span translate="no" className="font-medium text-fg-2">
              {owner}
            </span>
          </span>
          <button type="button" onClick={() => setEditing(true)} className="inline-flex items-center gap-1 text-fg-3 hover:text-fg">
            <Pencil size={12} /> Change
          </button>
        </>
      )}
    </div>
  );
}

const LEVEL_NAMES: Record<PermissionLevel, string> = { view: 'View', comment: 'Comment', edit: 'Edit', manage: 'Manage' };

/** Hydor accounts that may open this project, page, file or folder, and at what level (admins only; /api/grants). */
function AccountGrants({ kind, id, onClose }: { kind: ResourceKind; id: string; onClose: () => void }) {
  const [users, setUsers] = useState<UserView[] | null>(null);
  const [grants, setGrants] = useState<ResourceGrant[] | null>(null);
  const [userId, setUserId] = useState('');
  const [level, setLevel] = useState<PermissionLevel>('view');
  const [busy, setBusy] = useState(false);
  const loadGrants = () => api<{ grants: ResourceGrant[] }>(`/api/grants?kind=${enc(kind)}&id=${enc(id)}`).then((r) => setGrants(r.grants ?? []), (e) => (toastError(e), setGrants([])));
  useEffect(() => {
    api<{ users: UserView[] }>('/api/users').then((r) => setUsers(r.users ?? []), (e) => (toastError(e), setUsers([])));
    void loadGrants();
  }, [kind, id]); // eslint-disable-line react-hooks/exhaustive-deps
  const grant = async (uid: string, lv: PermissionLevel, clearPicker = false) => {
    setBusy(true);
    try {
      await post('/api/grants', { userId: uid, resourceKind: kind, resourceId: id, level: lv });
      await loadGrants();
      if (clearPicker) setUserId('');
    } catch (e) {
      toastError(e);
    } finally {
      setBusy(false);
    }
  };
  const revoke = async (grantId: string) => {
    try {
      await del(`/api/grants/${enc(grantId)}`);
      setGrants((g) => (g ?? []).filter((x) => x.id !== grantId));
    } catch (e) {
      toastError(e);
    }
  };
  if (!users || !grants) return <Throbber className="text-fg-3" />;
  const granted = new Set(grants.map((g) => g.userId));
  const choices = users.filter((u) => u.role !== 'admin' && !u.disabled && !granted.has(u.id));
  const levelOptions = PERMISSION_LEVELS.map((l) => ({ value: l, label: LEVEL_NAMES[l] }));
  const emptyPickLabel = choices.length ? 'Pick an account…' : grants.length ? 'All active accounts have access' : 'No active accounts';
  return (
    <div className="space-y-3">
      <p className="leading-relaxed text-fg-3">Give a Hydor account access to this {kind}. They sign in with their own password; admins always have full access.</p>
      {!users.some((u) => u.role !== 'admin') ? (
        <p className="rounded-xl border border-line bg-bg-1 px-3.5 py-3 text-[12.5px] text-fg-3">
          No user accounts yet.{' '}
          <a
            href="/settings?s=users"
            onClick={(e) => {
              e.preventDefault();
              onClose();
              onGo('/settings?s=users');
            }}
            className="text-fg-2 underline underline-offset-2 hover:text-fg"
          >
            Create user accounts in Settings → Users
          </a>
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-bg-1 p-2.5">
          <Picker
            value={(() => {
              const u = choices.find((x) => x.id === userId);
              return u ? `${u.displayName} (@${u.username})` : tr(emptyPickLabel);
            })()}
            title={tr('Account')}
            width={280}
            translate="no"
            className={cx(inputCls, 'h-8.5 min-w-[10rem] max-w-none flex-1 justify-between text-[12.5px]', !userId && 'text-fg-3')}
          >
            {(close) =>
              choices.map((u) => (
                <OptionRow key={u.id} label={`${u.displayName} (@${u.username})`} selected={u.id === userId} onClick={() => (setUserId(u.id), close())} />
              ))
            }
          </Picker>
          <Segmented<PermissionLevel> size="sm" value={level} onChange={setLevel} options={levelOptions} />
          <Button size="sm" variant="primary" disabled={busy || !userId} onClick={() => void grant(userId, level, true)}>
            Grant access
          </Button>
        </div>
      )}
      {grants.length > 0 && (
        <div className="space-y-1 border-t border-line pt-3">
          <div className="text-[12px] font-medium text-fg-3">Accounts with access</div>
          {grants.map((g) => (
            <div key={g.id} className="flex flex-wrap items-center gap-2.5 py-1.5">
              <PersonMark name={g.displayName || g.username || '?'} size={30} />
              <div className="min-w-0 flex-1">
                <span translate="no" className="block truncate font-medium">{g.displayName || g.username}</span>
                {g.username && <span translate="no" className="block truncate text-[12px] text-fg-3">@{g.username}</span>}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <Segmented<PermissionLevel> size="sm" value={g.level} onChange={(lv) => void grant(g.userId, lv)} options={levelOptions} />
                <IconButton label="Revoke access" size="sm" onClick={() => void revoke(g.id)}>
                  <UserMinus size={15} />
                </IconButton>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

