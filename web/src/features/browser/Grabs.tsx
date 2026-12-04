// Download everything: the sheet beside the page (the files the page links to or shows, the filters, a tick beside each,
// where they go) and the jobs' rows in the Downloads panel. Yours alone, and never of a private tab.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Archive, ChevronDown, Download, File, FileText, Film, FolderDown, FolderOpen, Image, Music, Pause, Play, RefreshCw, Square, X } from 'lucide-react';
import type { BrowserTab } from '@shared/browser';
import { chosen, filterGrab, GRAB_BIG, GRAB_KINDS, grabFinished, grabLive, NO_FILTERS, parseSize, sizeText, ticked, typeOf, type GrabBound, type GrabFile, type GrabFilters, type GrabJob, type GrabKind, type GrabPause } from '@shared/grabs';
import { tr } from '../../i18n/runtime';
import { Button, cx, Empty, IconButton, inputCls, Popover, Switch, Throbber, useConfirm } from '../../components/ui';
import { bytes } from '../../lib/format';
import { SpaceMark } from '../spaces/parts';
import { isWebPage, showDownload } from './browsing';
import { changeJob, closeList, listFilesOf, previewUrl, removeJob, setFilters, startJob, tickFiles, useGrabs, type GrabList } from './grabsState';
import { Note, Panel } from './Panel';
import { revealLabel, canReveal } from '../../lib/reveal';
import { folderStill, PlaceChoices, useSavePlace } from './SaveButton';

const PLACE_KEY = 'wa.browserGrabPlace';
const bare = (url: string) => url.split('#')[0];

const KIND_ICON: Record<GrabKind, typeof File> = { pdf: FileText, picture: Image, video: Film, audio: Music, archive: Archive, document: FileText, other: File };
const KIND_FILTER: Record<(typeof GRAB_KINDS)[number], string> = { pdf: 'PDF', picture: 'Pictures', video: 'Videos', audio: 'Sounds', archive: 'Archives', document: 'Documents' };
const KIND_ONE: Record<GrabKind, string> = { pdf: 'PDF', picture: 'Picture', video: 'Video', audio: 'Sound', archive: 'Archive file', document: 'Document', other: 'File' };

/** Asks before a job over 5 GB. */
function useBigAsk() {
  const [ask, node] = useConfirm();
  return [
    (total: number) => ask({ title: tr(`Download ${bytes(total)}?`), body: tr('These files are over 5 GB in all.'), confirm: tr('Download') }),
    node,
  ] as const;
}

// ---- the sheet --------------------------------------------------------------------------------------------------------

export function GrabPanel({ tab, onClose, onStarted }: { tab: BrowserTab | undefined; onClose: () => void; onStarted: () => void }) {
  const list = useGrabs((s) => s.list);
  const can = !!tab && !tab.private && isWebPage(tab.url);
  useEffect(() => {
    if (!useGrabs.getState().list && can) void listFilesOf(tab!.id);
  }, [tab?.id, can]);
  const close = () => {
    closeList();
    onClose();
  };
  // Scan again lists the tab the list is of: what its page holds now.
  const again = () => list && void listFilesOf(list.tab);
  return (
    <Panel
      title="Download everything"
      onClose={close}
      actions={
        <IconButton label="Scan again" size="sm" disabled={!list || list.state === 'scanning'} onClick={again}>
          <RefreshCw size={15} />
        </IconButton>
      }
    >
      {!list ? (
        <Note>Open a web page in a normal tab to list its files.</Note>
      ) : list.state === 'scanning' ? (
        <div className="flex items-center gap-2.5 px-4 py-4 text-[13px] text-fg-3">
          <Throbber size={16} />
          <span>Listing the page’s files…</span>
        </div>
      ) : list.state === 'failed' ? (
        <div className="px-4 py-3">
          <div translate="no" className="text-[13px] leading-relaxed text-err">
            {list.error}
          </div>
          <Button size="sm" className="mt-3" onClick={again}>
            Scan again
          </Button>
        </div>
      ) : (
        <Files key={list.n} list={list} moved={!!tab && tab.id === list.tab && !!list.page && bare(tab.url) !== bare(list.page.url)} onAgain={again} onStarted={onStarted} />
      )}
    </Panel>
  );
}

function Files({ list, moved, onAgain, onStarted }: { list: GrabList; moved: boolean; onAgain: () => void; onStarted: () => void }) {
  const host = list.page!.host;
  const { files, unknown } = useMemo(() => filterGrab(list.files, list.filters, host), [list.files, list.filters, host]);
  const sel = useMemo(() => chosen(files, list.yours), [files, list.yours]);
  const matched = files.reduce((n, f) => n + (f.size ?? 0), 0);
  const where = useSavePlace(PLACE_KEY);
  const [askBig, bigNode] = useBigAsk();
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    const dir = await folderStill(where);
    const job = await startJob({ tab: list.tab, scan: list.scan!, ids: sel.files.map((f) => f.id), space: where.place.space, ...(dir ? { dir } : {}) }, askBig);
    setBusy(false);
    // Downloads comes in the sheet's place, with the job's row.
    if (job) onStarted();
  };
  if (!list.files.length)
    return (
      <>
        {moved && <Moved onAgain={onAgain} />}
        <Empty icon={<Download size={20} />} title="This page has no files to download">
          Links to files, and the pictures, videos, sounds and PDFs the page holds now, are listed. If it loads more as you scroll, scroll and then scan again.
          <div className="mt-4 flex justify-center">
            <Button size="sm" onClick={onAgain}>
              Scan again
            </Button>
          </div>
        </Empty>
      </>
    );
  const all = sel.files.length === files.length;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        {moved && <Moved onAgain={onAgain} />}
        <div className="flex items-baseline gap-2 px-4 pt-2.5 text-[12px] leading-relaxed text-fg-3">
          <span translate="no" className="min-w-0 flex-1 truncate" title={list.page!.url}>
            {list.page!.title || host}
          </span>
          <span className="tnum shrink-0">{list.files.length === 1 ? '1 file' : `${list.files.length} files`}</span>
        </div>
        {list.more && <div className="px-4 text-[12px] text-warn">The page has more files than a list takes: only the first are listed.</div>}
        <Filters list={list} unknown={unknown} />
        <label className="sticky top-0 z-10 flex cursor-pointer items-center gap-3 border-y border-line bg-bg-1 px-4 py-2 text-[12.5px] text-fg-2">
          <input
            type="checkbox"
            className="h-4 w-4 shrink-0 accent-[var(--accent)]"
            disabled={!files.length}
            checked={!!files.length && all}
            ref={(el) => {
              if (el) el.indeterminate = !all && sel.files.length > 0;
            }}
            // Ticks every file listed, programs too (you asked for all of them), or none.
            onChange={(e) => tickFiles(files.map((f) => f.id), e.target.checked)}
          />
          <span>{sel.files.length === 1 ? '1 ticked' : `${sel.files.length} ticked`}</span>
        </label>
        {!files.length && <Note>No file fits these filters.</Note>}
        <ul>
          {files.map((f) => (
            <Row key={f.id} f={f} list={list} on={ticked(f, list.yours)} />
          ))}
        </ul>
      </div>
      <div className="shrink-0 border-t border-line px-4 py-3">
        <div className="tnum text-[12.5px] text-fg-2" aria-live="polite">
          <span>{files.length === 1 ? `1 matches, ${bytes(matched)}` : `${files.length} match, ${bytes(matched)}`}</span>
          {list.asking > 0 ? <span className="text-fg-3">{` · asking the sizes of ${list.asking} more`}</span> : sel.unknown > 0 && <span className="text-fg-3">{` · ${sel.unknown} of unknown size`}</span>}
        </div>
        {sel.bytes > GRAB_BIG && <div className="mt-1 text-[12px] text-warn">Over 5 GB: you are asked first.</div>}
        <div className="mt-2.5">
          <Place where={where} />
        </div>
        <Button variant="primary" className="mt-2 w-full justify-center" icon={<Download size={15} />} disabled={busy || !sel.files.length} onClick={() => void download()}>
          {!sel.files.length ? 'Download' : sel.files.length === 1 ? `Download 1 file (${bytes(sel.bytes)})` : `Download ${sel.files.length} files (${bytes(sel.bytes)})`}
        </Button>
      </div>
      {bigNode}
    </div>
  );
}

function Moved({ onAgain }: { onAgain: () => void }) {
  return (
    <div className="flex items-center gap-2 border-b border-line bg-bg-2 px-4 py-2 text-[12.5px] text-fg-2">
      <span className="min-w-0 flex-1">The tab shows another page now.</span>
      <Button size="sm" onClick={onAgain}>
        Scan again
      </Button>
    </div>
  );
}

/** Where the files go: the Downloads folder, or a project's folder (or one inside it). */
function Place({ where }: { where: ReturnType<typeof useSavePlace> }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const space = where.place.space ? where.spaces?.find((s) => s.id === where.place.space) : undefined;
  return (
    <>
      <button
        ref={anchor}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cx('press flex h-8.5 w-full items-center gap-2 rounded-[10px] bg-bg-2 px-3 text-[13px] text-fg-2 ring-1 ring-line-2 ring-inset transition hover:bg-bg-3 hover:text-fg', open && '!bg-bg-3 !text-fg')}
      >
        {space ? <SpaceMark s={space} size={15} /> : <FolderDown size={14} className="shrink-0" />}
        <span className="shrink-0 text-fg-3">Save to</span>
        <span className="min-w-0 flex-1 truncate text-left">
          {space ? (
            <span translate="no">{where.folder ? `${space.name} / ${where.folder}` : space.name}</span>
          ) : (
            'Downloads folder'
          )}
        </span>
        <ChevronDown size={13} className="shrink-0" />
      </button>
      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} align="start" width={280}>
        <PlaceChoices
          where={where}
          label="Download to"
          none={{ name: 'Downloads folder', icon: <FolderDown size={14} /> }}
          onChoose={(p) => {
            where.pick(p);
            setOpen(false);
          }}
        />
      </Popover>
    </>
  );
}

function Chip({ on, onClick, children, count }: { on: boolean; onClick: () => void; children: ReactNode; count: number }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cx('press inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] ring-1 ring-inset transition', on ? 'bg-accent/15 text-fg ring-accent/40' : 'text-fg-3 ring-line-2 hover:text-fg')}
    >
      {children}
      <span className="tnum text-[11.5px] text-fg-3">{count}</span>
    </button>
  );
}

/** A bound of a filter, typed: applied as soon as it reads as one; one that does not read is marked and left out. */
function Bound({ label, name, filters, size }: { label: string; name: GrabBound; filters: GrabFilters; size?: boolean }) {
  const [text, setText] = useState(() => (size ? sizeText(filters[name]) : filters[name] === undefined ? '' : String(filters[name])));
  const read = (t: string): number | null | undefined => {
    if (!t.trim()) return undefined;
    if (size) return parseSize(t);
    return /^\s*\d{1,6}\s*$/.test(t) ? Number(t) : null;
  };
  // Cleared from outside (Clear filters).
  useEffect(() => {
    if (filters[name] === undefined && typeof read(text) === 'number') setText('');
  }, [filters[name]]);
  const bad = read(text) === null;
  return (
    <input
      value={text}
      inputMode={size ? 'text' : 'numeric'}
      aria-label={tr(label)}
      title={tr(label)}
      aria-invalid={bad}
      placeholder={size ? tr('e.g. 500 KB') : 'px'}
      onChange={(e) => {
        setText(e.target.value);
        const v = read(e.target.value);
        const next = { ...useGrabs.getState().list!.filters };
        if (v === null || v === undefined) delete next[name];
        else next[name] = v;
        setFilters(next);
      }}
      className={cx(inputCls, 'tnum !h-8 min-w-0 !px-2.5 !text-[13px]', bad && '!border-err')}
    />
  );
}

/** The least and the most of a thing, side by side. */
function Range({ title, min, max, labels, filters, size }: { title: string; min: GrabBound; max: GrabBound; labels: [string, string]; filters: GrabFilters; size?: boolean }) {
  return (
    <>
      <span className="self-center text-[12.5px] text-fg-2">{title}</span>
      <Bound label={labels[0]} name={min} filters={filters} size={size} />
      <Bound label={labels[1]} name={max} filters={filters} size={size} />
    </>
  );
}

function Toggle({ label, on, onChange, children }: { label: string; on: boolean; onChange: (on: boolean) => void; children?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 text-[13px]">
      <span className="min-w-0 flex-1">
        <span>{label}</span>
        {children}
      </span>
      <Switch on={on} label={label} onChange={onChange} />
    </div>
  );
}

function Filters({ list, unknown }: { list: GrabList; unknown: number }) {
  const f = list.filters;
  const counts = new Map<string, number>();
  for (const file of list.files) counts.set(typeOf(file), (counts.get(typeOf(file)) ?? 0) + 1);
  const others = [...counts.keys()].filter((t) => t.startsWith('.')).sort();
  const flip = (t: string) => setFilters({ ...f, off: f.off.includes(t) ? f.off.filter((x) => x !== t) : [...f.off, t] });
  const pictures = list.files.some((x) => x.kind === 'picture');
  const set = JSON.stringify(f) !== JSON.stringify(NO_FILTERS);
  return (
    <div className="space-y-2.5 px-4 pt-2.5 pb-3">
      <div role="group" aria-label={tr('Types')} className="flex flex-wrap gap-1.5">
        {GRAB_KINDS.filter((k) => counts.has(k)).map((k) => (
          <Chip key={k} on={!f.off.includes(k)} count={counts.get(k)!} onClick={() => flip(k)}>
            <span>{KIND_FILTER[k]}</span>
          </Chip>
        ))}
        {others.map((t) => (
          <Chip key={t} on={!f.off.includes(t)} count={counts.get(t)!} onClick={() => flip(t)}>
            {t === '.' ? <span>Other</span> : <span translate="no">{t}</span>}
          </Chip>
        ))}
      </div>
      <div className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)] gap-x-2 gap-y-1.5">
        <span />
        <span aria-hidden className="text-[11.5px] text-fg-3">
          Minimum
        </span>
        <span aria-hidden className="text-[11.5px] text-fg-3">
          Maximum
        </span>
        <Range title="Size" min="minSize" max="maxSize" labels={['Minimum size', 'Maximum size']} filters={f} size />
        {pictures && (
          <>
            <Range title="Picture width" min="minWidth" max="maxWidth" labels={['Minimum width', 'Maximum width']} filters={f} />
            <Range title="Picture height" min="minHeight" max="maxHeight" labels={['Minimum height', 'Maximum height']} filters={f} />
          </>
        )}
      </div>
      <input value={f.words} onChange={(e) => setFilters({ ...f, words: e.target.value })} placeholder={tr('Words in the name')} aria-label={tr('Words in the name')} className={cx(inputCls, '!h-8 !px-2.5 !text-[13px]')} />
      <Toggle label="This site only" on={f.siteOnly} onChange={(siteOnly) => setFilters({ ...f, siteOnly })} />
      <Toggle label="Include unknown sizes" on={f.unknown} onChange={(on) => setFilters({ ...f, unknown: on })}>
        {unknown > 0 && <span className="tnum ml-1.5 text-[12px] text-fg-3">{unknown === 1 ? '(1 file)' : `(${unknown} files)`}</span>}
      </Toggle>
      {set && (
        <button type="button" className="text-[12.5px] text-accent hover:underline" onClick={() => setFilters(NO_FILTERS)}>
          Clear filters
        </button>
      )}
    </div>
  );
}

function Row({ f, list, on }: { f: GrabFile; list: GrabList; on: boolean }) {
  const [noPreview, setNoPreview] = useState(false);
  const Icon = KIND_ICON[f.kind];
  const elsewhere = f.host.replace(/^www\./, '') !== list.page!.host;
  return (
    <li style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 57px' }} className="border-b border-line">
      <label className="flex cursor-pointer items-center gap-3 px-4 py-2 hover:bg-bg-2" title={f.url}>
        <input type="checkbox" checked={on} onChange={(e) => tickFiles([f.id], e.target.checked)} className="h-4 w-4 shrink-0 accent-[var(--accent)]" />
        <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-bg-2 text-fg-3">
          {f.kind === 'picture' && !noPreview ? <img src={previewUrl(list, f.id)} alt="" loading="lazy" decoding="async" onError={() => setNoPreview(true)} className="h-full w-full object-cover" /> : <Icon size={17} />}
        </span>
        <span className="min-w-0 flex-1">
          <span translate="no" className={cx('block truncate text-[13px]', !on && 'text-fg-3')}>
            {f.name}
          </span>
          <span className="tnum flex min-w-0 items-center gap-1.5 text-[11.5px] text-fg-3">
            {f.program && <span className="shrink-0 rounded bg-warn/15 px-1 font-medium text-warn">Program</span>}
            <span className="shrink-0">{f.kind === 'other' && f.ext ? <span translate="no">{f.ext.toUpperCase()}</span> : KIND_ONE[f.kind]}</span>
            <span aria-hidden>·</span>
            <span className="shrink-0">{f.size !== undefined ? bytes(f.size) : list.asking > 0 ? '…' : 'size unknown'}</span>
            {f.width !== undefined && f.height !== undefined && (
              <>
                <span aria-hidden>·</span>
                <span translate="no" className="shrink-0">{`${f.width} × ${f.height}`}</span>
              </>
            )}
            {elsewhere && (
              <>
                <span aria-hidden>·</span>
                <span translate="no" className="truncate">
                  {f.host}
                </span>
              </>
            )}
          </span>
        </span>
      </label>
    </li>
  );
}

// ---- the jobs, in Downloads --------------------------------------------------------------------------------------------

const PAUSED: Record<GrabPause, string> = {
  '': 'Paused',
  you: 'Paused',
  app: 'Paused: the app was closed',
  big: 'Paused: over 5 GB in all',
  disk: 'Paused: no room left on the disk',
  folder: 'Paused: its folder is gone',
};

export function GrabJobs({ jobs }: { jobs: GrabJob[] }) {
  const [askBig, bigNode] = useBigAsk();
  return (
    <>
      {jobs.map((j) => (
        <Job key={j.id} j={j} onChange={(a) => void changeJob(j.id, a, askBig)} />
      ))}
      {bigNode}
    </>
  );
}

function Job({ j, onChange }: { j: GrabJob; onChange: (action: 'pause' | 'resume' | 'stop') => void }) {
  const done = grabFinished(j);
  const share = j.state === 'done' ? 1 : j.total > 0 ? Math.min(1, j.bytes / j.total) : j.files ? done / j.files : 0;
  const live = grabLive(j);
  const notes: string[] = [];
  if (j.there) notes.push(j.there === 1 ? '1 already there' : `${j.there} already there`);
  if (j.copies) notes.push(j.copies === 1 ? '1 copy left out' : `${j.copies} copies left out`);
  if (j.restarted) notes.push(j.restarted === 1 ? '1 had to start over: its site could not resume it' : `${j.restarted} had to start over: their site could not resume them`);
  return (
    <div className="border-b border-line px-4 py-3" data-grab-job={j.id}>
      <div className="flex items-center gap-3">
        <FolderDown size={16} className="shrink-0 text-fg-3" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13.5px]" title={j.page.url}>
            {j.files === 1 ? `1 file from ${j.page.host}` : `${j.files} files from ${j.page.host}`}
          </div>
          <div className="tnum text-[12px] text-fg-3">
            <span>{j.state === 'done' ? (j.saved === 1 ? `1 saved · ${bytes(j.bytes)}` : `${j.saved} saved · ${bytes(j.bytes)}`) : `${done} of ${j.files} · ${bytes(j.bytes)}`}</span>
          </div>
        </div>
        {j.state === 'running' && (
          <IconButton label="Pause" size="sm" onClick={() => onChange('pause')}>
            <Pause size={15} />
          </IconButton>
        )}
        {j.state === 'paused' && (
          <IconButton label="Resume" size="sm" onClick={() => onChange('resume')}>
            <Play size={15} />
          </IconButton>
        )}
        {live && (
          <IconButton label="Stop" size="sm" onClick={() => onChange('stop')}>
            <Square size={14} />
          </IconButton>
        )}
        {!live && (
          <IconButton label="Remove from the list" size="sm" onClick={() => void removeJob(j.id)}>
            <X size={15} />
          </IconButton>
        )}
      </div>
      {live && (
        <div className="mt-2 ml-7 h-1 overflow-hidden rounded-full bg-bg-3" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}>
          <div className={cx('h-full rounded-full transition-[width] duration-500', j.state === 'paused' ? 'bg-fg-3' : 'bg-accent')} style={{ width: `${share * 100}%` }} />
        </div>
      )}
      <div className="mt-1 ml-7 space-y-0.5 text-[12px] leading-snug text-fg-3">
        {j.state === 'paused' && <div className={cx(j.paused && j.paused !== 'you' && 'text-warn')}>{PAUSED[j.paused]}</div>}
        {j.state === 'stopped' && <div>Stopped</div>}
        {!!notes.length && <div className="flex flex-wrap gap-x-2">{notes.map((n) => <span key={n}>{n}</span>)}</div>}
        {j.failed > 0 && (
          <div className="text-err">
            <span>{j.failed === 1 ? '1 failed.' : `${j.failed} failed.`}</span> {j.error && <span>{j.error}</span>}
          </div>
        )}
        <div translate="no" className="truncate text-[11.5px]" title={j.dir}>
          {j.dir}
        </div>
        {j.first && canReveal() && (
          <button type="button" className="inline-flex items-center gap-1.5 pt-0.5 text-accent hover:underline" onClick={() => showDownload(j.first!)}>
            <FolderOpen size={13} />
            <span>{revealLabel()}</span>
          </button>
        )}
      </div>
    </div>
  );
}
