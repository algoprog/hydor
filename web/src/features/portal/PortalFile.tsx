// File & folder viewer/editor in the portal: supports standalone shared files, standalone shared folders,
// and project shares with `includeFiles`. Uses CodeMirror for syntax-highlighted viewing/editing of text
// files (when `role === 'edit'`), inline preview for images/PDF/video/audio, and direct download.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronRight, Download, File, FileCode, FileText, Film, Folder, Image, Music, Save, WrapText } from 'lucide-react';
import type { PortalFileEntry, PortalFileList, PortalFileRead, PortalView } from '@shared/share';
import { Logo } from '../../components/Logo';
import { VideoPlayer } from '../../components/VideoPlayer';
import { Button, cx, Empty, IconButton, Throbber, useConfirm, useIsMobile } from '../../components/ui';
import { tr } from '../../i18n/runtime';
import type { EditorHandle } from '../../lib/codemirror';
import { bytes, timeAgo } from '../../lib/format';
import { toast, toastError } from '../../lib/store';
import { CollabBar } from '../../components/CollabBar';
import { useCollabRoom } from '../../lib/collab';
import { framedPdfWorks } from '../../lib/install';
import { textHash } from '@shared/collab';
import { getGuestName, getShareKey, LinkError, papi, portalFileUrl } from './api';
import { Me } from './PortalPage';

const MEDIA: Record<string, 'image' | 'pdf' | 'video' | 'audio'> = {
  png: 'image',
  jpg: 'image',
  jpeg: 'image',
  gif: 'image',
  webp: 'image',
  svg: 'image',
  ico: 'image',
  bmp: 'image',
  avif: 'image',
  pdf: 'pdf',
  mp4: 'video',
  webm: 'video',
  mov: 'video',
  m4v: 'video',
  mkv: 'video',
  ogv: 'video',
  mp3: 'audio',
  wav: 'audio',
  ogg: 'audio',
  oga: 'audio',
  opus: 'audio',
  m4a: 'audio',
  aac: 'audio',
  flac: 'audio',
  weba: 'audio',
};

const CODE_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|py|rs|go|java|c|cpp|h|hpp|cs|rb|php|sh|bash|zsh|json|yaml|yml|toml|xml|html|htm|css|scss|sql|tex|ltx)$/i;

const isDark = () => document.documentElement.classList.contains('dark');

function fileIcon(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const m = MEDIA[ext];
  if (m === 'image') return <Image size={16} className="shrink-0 text-info" />;
  if (m === 'video') return <Film size={16} className="shrink-0 text-accent" />;
  if (m === 'audio') return <Music size={16} className="shrink-0 text-warn" />;
  if (CODE_EXT.test(name)) return <FileCode size={16} className="shrink-0 text-fg-2" />;
  if (/\.(md|markdown|txt|csv|tsv|pdf|docx?|rtf|log)$/i.test(name)) return <FileText size={16} className="shrink-0 text-fg-2" />;
  return <File size={16} className="shrink-0 text-fg-3" />;
}

export function PortalFile({
  v,
  mode,
  embedded,
  dirPath = '',
  filePath,
  onNavigate,
  onChanged,
}: {
  v: PortalView;
  mode: 'file' | 'folder';
  embedded?: boolean;
  dirPath?: string;
  filePath?: string;
  onNavigate?: (next: { dirPath?: string; filePath?: string }) => void;
  onChanged?: () => void;
}) {
  const [localDir, setLocalDir] = useState(dirPath);
  const [localFile, setLocalFile] = useState<string | undefined>(filePath);
  const activeDir = onNavigate ? dirPath : localDir;
  const activeFile = onNavigate ? filePath : localFile;
  const navigate = useCallback(
    (next: { dirPath?: string; filePath?: string }) => {
      if (onNavigate) onNavigate(next);
      else {
        setLocalDir(next.dirPath ?? '');
        setLocalFile(next.filePath);
      }
    },
    [onNavigate],
  );

  if (mode === 'file' || activeFile !== undefined) {
    const rel = mode === 'file' ? '' : activeFile!;
    const onBack =
      mode === 'folder'
        ? () => {
            const parts = rel.split('/').filter(Boolean);
            parts.pop();
            navigate({ dirPath: activeDir || parts.join('/'), filePath: undefined });
          }
        : undefined;
    return <FileViewer v={v} relPath={rel} embedded={embedded} onBack={onBack} onChanged={onChanged} />;
  }

  return <FolderBrowser v={v} dirPath={activeDir} embedded={embedded} onOpenDir={(p) => navigate({ dirPath: p })} onOpenFile={(p) => navigate({ dirPath: activeDir, filePath: p })} />;
}

function FolderBrowser({
  v,
  dirPath,
  embedded,
  onOpenDir,
  onOpenFile,
}: {
  v: PortalView;
  dirPath: string;
  embedded?: boolean;
  onOpenDir: (relPath: string) => void;
  onOpenFile: (relPath: string) => void;
}) {
  const [list, setList] = useState<PortalFileList | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => {
    setErr(null);
    papi<PortalFileList>(`/files/list${dirPath ? `?path=${encodeURIComponent(dirPath)}` : ''}`).then(
      (r) => {
        setList(r);
        setErr(null);
      },
      (e) => setErr((e as Error).message),
    );
  }, [dirPath]);

  useEffect(() => {
    void load();
  }, [load]);

  const rootTitle = v.thing?.title ?? v.project?.name ?? 'Files';
  const crumbs = dirPath ? dirPath.split('/').filter(Boolean) : [];

  const body = (
    <div className="space-y-3">
      <nav aria-label="Folder path" className="flex flex-wrap items-center gap-1 text-[13px] text-fg-3">
        <button
          type="button"
          onClick={() => onOpenDir('')}
          className={cx('inline-flex items-center gap-1.5 rounded-md px-2 py-1 transition-colors hover:bg-bg-2 hover:text-fg', !crumbs.length && 'font-medium text-fg')}
        >
          <Folder size={14} />
          <span translate="no">{rootTitle}</span>
        </button>
        {crumbs.map((seg, i) => {
          const target = crumbs.slice(0, i + 1).join('/');
          const last = i === crumbs.length - 1;
          return (
            <span key={target} className="inline-flex items-center gap-1">
              <ChevronRight size={13} className="text-fg-3/70" />
              <button
                type="button"
                onClick={() => onOpenDir(target)}
                translate="no"
                className={cx('rounded-md px-2 py-1 transition-colors hover:bg-bg-2 hover:text-fg', last && 'font-medium text-fg')}
              >
                {seg}
              </button>
            </span>
          );
        })}
      </nav>
      {err ? (
        <Empty title="Could not open folder">{err}</Empty>
      ) : !list ? (
        <div className="flex justify-center py-12 text-fg-3">
          <Throbber size={26} />
        </div>
      ) : !list.entries.length ? (
        <Empty icon={<Folder size={22} />} title="Empty folder" />
      ) : (
        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-panel">
          {list.entries.map((e: PortalFileEntry) => (
            <div
              key={e.relPath}
              role="button"
              tabIndex={0}
              onClick={() => (e.type === 'dir' ? onOpenDir(e.relPath) : onOpenFile(e.relPath))}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter' || ev.key === ' ') {
                  ev.preventDefault();
                  if (e.type === 'dir') onOpenDir(e.relPath);
                  else onOpenFile(e.relPath);
                }
              }}
              className="flex cursor-pointer items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-bg-1"
            >
              {e.type === 'dir' ? <Folder size={16} className="shrink-0 text-info" /> : fileIcon(e.name)}
              <span translate="no" className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-fg">
                {e.name}
              </span>
              {e.type === 'file' && (
                <span className="tnum shrink-0 text-[12px] text-fg-3 max-sm:hidden">{bytes(e.size)}</span>
              )}
              <span className="tnum shrink-0 text-[12px] text-fg-3">{timeAgo(e.mtime)}</span>
              {e.type === 'file' && (
                <a
                  href={portalFileUrl(e.relPath, { download: true })}
                  onClick={(ev) => ev.stopPropagation()}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-fg-3 transition-colors hover:bg-bg-2 hover:text-fg"
                  title={tr('Download')}
                  aria-label={tr(`Download ${e.name}`)}
                >
                  <Download size={14} />
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );

  if (embedded) return body;

  return (
    <div className="flex h-full min-h-0 flex-col bg-bg">
      <header className="flex shrink-0 items-center gap-2 border-b border-line px-3 pt-[calc(var(--safe-top)+8px)] pb-2 sm:px-4">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center" title={tr(`Shared with you by ${v.owner}, from Hydor`)}>
          <Logo size={24} />
        </span>
        <div className="min-w-0 flex-1">
          <h1 translate="no" className="truncate text-[15px] font-semibold tracking-tight">
            {rootTitle}
          </h1>
          <div className="truncate text-[11.5px] text-fg-3">{tr(`Shared with you by ${v.owner}`)}</div>
        </div>
        <Me v={v} />
      </header>
      <main className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-[1120px] px-4 py-5 pb-[max(20px,var(--safe-bottom))] sm:px-6">{body}</div>
      </main>
    </div>
  );
}

function FileViewer({
  v,
  relPath,
  embedded,
  onBack,
  onChanged,
}: {
  v: PortalView;
  relPath: string;
  embedded?: boolean;
  onBack?: () => void;
  onChanged?: () => void;
}) {
  const mobile = useIsMobile();
  const [confirm, confirmNode] = useConfirm();
  const [file, setFile] = useState<PortalFileRead | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [wrap, setWrap] = useState(mobile);
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorHandle | null>(null);
  const docRef = useRef('');
  const baseRef = useRef('');
  const mtimeRef = useRef(0);
  const canEdit = v.me.role === 'edit';
  const shareKey = getShareKey();
  const guestName = getGuestName();

  const load = useCallback(async () => {
    setErr(null);
    try {
      const f = await papi<PortalFileRead>(`/files/read${relPath ? `?path=${encodeURIComponent(relPath)}` : ''}`);
      docRef.current = f.content ?? '';
      baseRef.current = f.content ?? '';
      mtimeRef.current = f.mtime;
      setDirty(false);
      setFile(f);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [relPath]);

  useEffect(() => {
    setFile(null);
    void load();
  }, [load]);

  const title = file?.name ?? (relPath ? relPath.split('/').pop()! : v.thing?.title ?? 'File');
  const ext = title.split('.').pop()?.toLowerCase() ?? '';
  const media = MEDIA[ext];
  const isText = !!file && !file.binary && !file.tooLarge && file.content !== null && (!media || (ext === 'svg' && canEdit));

  // Live editing of the same file as the owner and everyone else with it open: room pfile:<relPath> (empty for a single-file share).
  const collab = useCollabRoom({
    room: `pfile:${relPath}`,
    shareKey,
    guestName: guestName || null,
    enabled: isText,
  });
  const collabClient = collab.client;
  // Another editor of this file saved it (the owner, or someone else on a link): its new mtime for this one's next Save
  // (no false conflict), and saved here too when the words are those. (The editor is not opened again for it.)
  useEffect(() => {
    if (!collabClient) return;
    return collabClient.onMessage((m) => {
      if (m.t !== 'file-saved') return;
      const at = m.mtime;
      if (at) mtimeRef.current = at;
      if (textHash(docRef.current) === m.hash) {
        baseRef.current = docRef.current;
        setDirty(false);
      }
    });
  }, [collabClient]);

  const save = useCallback(
    async (force = false) => {
      if (!file || !canEdit || saving) return;
      setSaving(true);
      try {
        const content = docRef.current;
        const r = await papi<{ ok: true; mtime: number; size: number }>('/files/write', {
          method: 'PUT',
          body: {
            ...(relPath ? { path: relPath } : {}),
            content,
            ...(!force ? { expectedMtime: mtimeRef.current } : {}),
            // Written by an editor of the file's live room: its text stays the room's, and the others hear it was saved.
            ...(collabClient ? { live: true } : {}),
          },
        });
        mtimeRef.current = r.mtime;
        baseRef.current = content;
        setFile((prev) => (prev ? { ...prev, mtime: r.mtime, size: r.size, content } : prev));
        setDirty(false);
        toast('Saved', 'ok');
        onChanged?.();
      } catch (e) {
        if (e instanceof LinkError && e.status === 409) {
          if (await confirm({ title: 'File changed on disk', body: 'The file was changed since you opened it. Overwrite with your changes?', confirm: 'Overwrite' })) {
            setSaving(false);
            await save(true);
            return;
          }
        } else {
          toastError(e);
        }
      } finally {
        setSaving(false);
      }
    },
    [file, canEdit, saving, relPath, confirm, onChanged, collabClient],
  );
  const saveRef = useRef(save);
  saveRef.current = save;

  useEffect(() => {
    if (!isText || !collabClient || !host.current) return;
    let alive = true;
    let handle: EditorHandle | null = null;
    Promise.all([import('../../lib/codemirror'), import('../../lib/cm-collab')]).then(async ([{ createEditor }, { collabExtension }]) => {
      if (!alive || !host.current) return;
      handle = await createEditor(host.current, {
        doc: docRef.current,
        path: title,
        dark: isDark(),
        wrap,
        phone: mobile,
        readOnly: !canEdit,
        extraExtensions: [collabExtension(collabClient)],
        onChange: (d) => {
          docRef.current = d;
          setDirty(d !== baseRef.current);
        },
        onSave: () => {
          if (canEdit) void saveRef.current();
        },
      });
      if (!alive) return handle.destroy();
      editor.current = handle;
    });
    const mo = new MutationObserver(() => editor.current?.setDark(isDark()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => {
      alive = false;
      mo.disconnect();
      handle?.destroy();
      editor.current = null;
    };
  }, [isText, title, canEdit, mobile, file?.mtime, collabClient]);

  useEffect(() => {
    editor.current?.setWrap(wrap);
  }, [wrap]);

  const rawUrl = portalFileUrl(relPath, { preview: true });
  const downloadUrl = portalFileUrl(relPath, { download: true });
  const sub = file ? `${bytes(file.size)}${!onBack ? ` · ${tr(`Shared with you by ${v.owner}`)}` : ''}` : undefined;

  const header = (
    <header className={cx('flex shrink-0 items-center gap-1.5 border-b border-line px-2 pb-2 sm:px-3', embedded ? 'pt-2' : 'pt-[calc(var(--safe-top)+8px)]')}>
      {onBack ? (
        <IconButton label="Back to folder" onClick={onBack}>
          <ArrowLeft size={18} />
        </IconButton>
      ) : (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center" title={tr(`Shared with you by ${v.owner}, from Hydor`)}>
          <Logo size={24} />
        </span>
      )}
      <div className="ml-0.5 min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <h1 translate="no" className="truncate text-[15px] font-semibold tracking-tight">
            {title}
          </h1>
          {dirty && <span className="h-2 w-2 shrink-0 rounded-full bg-accent" title="Unsaved changes" />}
        </div>
        {sub && <div className="truncate text-[11.5px] text-fg-3">{sub}</div>}
      </div>
      {isText && (
        <IconButton label={wrap ? 'Disable line wrapping' : 'Wrap lines'} size="sm" active={wrap} onClick={() => setWrap((w) => !w)}>
          <WrapText size={15} />
        </IconButton>
      )}
      {isText && collabClient && <CollabBar connected={collab.connected} peers={collab.peers} self={collab.self} className="mx-1" />}
      {isText && canEdit && (
        <Button size="sm" variant={dirty ? 'primary' : 'secondary'} icon={<Save size={14} />} disabled={!dirty || saving} onClick={() => void save()}>
          {saving ? 'Saving' : 'Save'}
        </Button>
      )}
      <a
        href={downloadUrl}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-bg-1 px-2.5 text-[13px] font-medium text-fg-2 transition-colors hover:bg-bg-2 hover:text-fg"
        aria-label={tr('Download')}
      >
        <Download size={14} />
        <span className="max-sm:hidden">Download</span>
      </a>
      {!embedded && <Me v={v} />}
    </header>
  );

  return (
    <div className={cx('flex min-h-0 flex-col bg-bg', embedded ? 'h-[calc(100vh-200px)] min-h-[420px] overflow-hidden rounded-2xl border border-line' : 'h-full')}>
      {header}
      <div className="relative min-h-0 flex-1">
        {isText && <div ref={host} className="cm-host absolute inset-0" />}
        {err ? (
          <Empty title="Could not open file">{err}</Empty>
        ) : !file ? (
          <div className="flex h-full items-center justify-center text-fg-3">
            <Throbber size={28} />
          </div>
        ) : isText ? null : media ? (
          <div className={cx('flex h-full items-center justify-center overflow-auto bg-bg-1', media === 'video' ? 'p-0 sm:p-3' : 'p-4')}>
            {media === 'image' && (
              <img
                src={`${rawUrl}&t=${file.mtime}`}
                alt={title}
                className="max-h-full max-w-full rounded-lg border border-line bg-[repeating-conic-gradient(var(--bg-2)_0%_25%,var(--bg)_0%_50%)] [background-size:16px_16px] object-contain"
              />
            )}
            {media === 'pdf' &&
              (framedPdfWorks() ? (
                <iframe src={`${rawUrl}&t=${file.mtime}`} title={title} className="h-full w-full rounded-lg border border-line bg-white" />
              ) : (
                // A phone's browser draws only the first page in a frame: its own viewer, in a tab, shows them all.
                <Empty title={title} icon={<FileText size={22} />}>
                  <div className="mt-3 flex flex-wrap justify-center gap-2">
                    <Button variant="primary" onClick={() => window.open(`${rawUrl}&t=${file.mtime}`, '_blank', 'noopener')}>
                      Open the PDF
                    </Button>
                    <Button variant="secondary" icon={<Download size={14} />} onClick={() => window.open(downloadUrl, '_blank', 'noopener')}>
                      Download
                    </Button>
                  </div>
                </Empty>
              ))}
            {media === 'video' && <VideoPlayer key={`${relPath}:${file.mtime}`} src={rawUrl} name={title} downloadUrl={downloadUrl} />}
            {media === 'audio' && <audio src={rawUrl} controls className="w-full max-w-md" />}
          </div>
        ) : file.binary ? (
          <Empty title="Binary file" icon={<Download size={22} />}>
            {bytes(file.size)} — download to open locally.
          </Empty>
        ) : file.tooLarge ? (
          <Empty title="File is too large to preview" icon={<Download size={22} />}>
            {bytes(file.size)} — download to open locally.
          </Empty>
        ) : null}
      </div>
      {confirmNode}
    </div>
  );
}
