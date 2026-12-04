// Download everything: what a page links to or shows, listed, filtered and downloaded as one job. What the server and the
// pages share: the files a scan lists, the filters (remembered for each site) and what they leave, the jobs.
//
// The desktop app scans the page (desktop/grab-page.cjs, whose table of file endings is the same as GRAB_EXTS here:
// server/browser/grab-test.ts holds them to it), asks for sizes with the tab's own session and downloads with the
// system's downloads (desktop/grab.cjs); the server keeps the jobs and decides what goes when (server/browser/grabs.ts).

/** The kinds a file can be: the first six are filters of their own, any other file is filtered by its ending. */
export const GRAB_KINDS = ['pdf', 'picture', 'video', 'audio', 'archive', 'document'] as const;
export type GrabKind = (typeof GRAB_KINDS)[number] | 'other';

/** The file endings a link counts as a file for, by kind. Links to anything else (a page) are left alone. */
export const GRAB_EXTS: Record<GrabKind, readonly string[]> = {
  pdf: ['pdf'],
  picture: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'avif', 'bmp', 'tif', 'tiff', 'svg', 'ico', 'heic', 'heif', 'jxl'],
  video: ['mp4', 'm4v', 'webm', 'mkv', 'mov', 'avi', 'wmv', 'flv', 'mpg', 'mpeg', 'ogv', '3gp'],
  audio: ['mp3', 'm4a', 'aac', 'ogg', 'oga', 'opus', 'wav', 'flac', 'aiff', 'aif', 'wma', 'mid', 'midi'],
  archive: ['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'tbz2', 'xz', 'txz', 'zst'],
  document: ['doc', 'docx', 'docm', 'dot', 'dotx', 'odt', 'rtf', 'txt', 'md', 'tex', 'xls', 'xlsx', 'xlsm', 'ods', 'csv', 'tsv', 'ppt', 'pptx', 'pps', 'ppsx', 'odp', 'pages', 'numbers', 'key', 'epub', 'mobi', 'azw3', 'djvu', 'ps'],
  other: [
    // programs and installers (they start unticked: GRAB_PROGRAMS)
    'exe', 'msi', 'dmg', 'apk', 'sh', 'bat', 'jar', 'cmd', 'com', 'scr', 'ps1', 'vbs', 'pkg', 'deb', 'rpm', 'appimage', 'msix', 'appx',
    'iso', 'img', 'bin', 'torrent', 'json', 'xml', 'yaml', 'yml', 'sql', 'sqlite', 'db', 'parquet', 'arrow', 'npy', 'npz', 'h5', 'hdf5', 'pkl', 'pt', 'pth', 'onnx', 'safetensors', 'gguf', 'ipynb', 'py', 'bib', 'ris', 'srt', 'vtt', 'ass', 'ics', 'vcf', 'gpx', 'kml', 'kmz', 'stl', 'obj', 'glb', 'gltf', 'fbx', '3mf', 'step', 'dxf', 'dwg', 'ttf', 'otf', 'woff', 'woff2', 'psd', 'ai', 'eps', 'xcf', 'fits', 'dat', 'crx', 'xpi',
  ],
};

/** Program files (and installers): listed, and left unticked until you tick them. */
export const GRAB_PROGRAMS: ReadonlySet<string> = new Set(['exe', 'msi', 'dmg', 'apk', 'sh', 'bat', 'jar', 'cmd', 'com', 'scr', 'ps1', 'vbs', 'pkg', 'deb', 'rpm', 'appimage', 'msix', 'appx']);

const KIND_OF = new Map<string, GrabKind>(Object.entries(GRAB_EXTS).flatMap(([kind, exts]) => exts.map((e) => [e, kind as GrabKind])));

/** A total over this asks first. */
export const GRAB_BIG = 5 * 1024 ** 3;
/** The most files one scan lists, and one job takes. */
export const GRAB_MOST = 2000;
/** The most files one probe request asks about. */
export const GRAB_PROBE_MOST = 24;

/** The ending of a file's name, lower case, without its dot ('' when it has none a file would have). */
export function extOf(name: string): string {
  const m = /\.([a-z0-9]{1,11})$/i.exec(name);
  return m ? m[1].toLowerCase() : '';
}

export const kindOfExt = (ext: string): GrabKind => KIND_OF.get(ext) ?? 'other';
export const isProgram = (ext: string) => GRAB_PROGRAMS.has(ext);

/** One file a scan lists. */
export interface GrabFile {
  /** Its number in the scan, which the probe and the job name it by. */
  id: number;
  url: string;
  name: string;
  ext: string;
  kind: GrabKind;
  host: string;
  program: boolean;
  /** In bytes, once it is known. */
  size?: number;
  /** A picture's own size in pixels, once it is known. */
  width?: number;
  height?: number;
}

/** What asking about a file said. */
export interface GrabProbe {
  id: number;
  size?: number;
  width?: number;
  height?: number;
  /** A better name (the one the site gives the file, or its ending from its type), and what it makes of the file. */
  name?: string;
  ext?: string;
  kind?: GrabKind;
  program?: boolean;
}

export interface GrabScan {
  scan: string;
  page: { url: string; title: string; host: string };
  files: GrabFile[];
  /** There were more files than a list takes. */
  more: boolean;
  /** The filters remembered for this site. */
  filters: GrabFilters;
}

// ---- filters ------------------------------------------------------------------------------------------------------

export interface GrabFilters {
  /** The types switched off: a kind ('pdf', 'picture', 'video', 'audio', 'archive', 'document') or, for any other file, its ending with a dot ('.csv'; '.' for none). */
  off: string[];
  /** In bytes. */
  minSize?: number;
  maxSize?: number;
  /** For pictures, in pixels. */
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
  /** Words that must all be in the name. */
  words: string;
  /** Only files of the page's own site. */
  siteOnly: boolean;
  /** Files whose size (or picture size) a size filter needs and is not known stay in the list. */
  unknown: boolean;
}

export const NO_FILTERS: GrabFilters = { off: [], words: '', siteOnly: false, unknown: false };

const NUMBERS = ['minSize', 'maxSize', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight'] as const;
export type GrabBound = (typeof NUMBERS)[number];

/** A size as you type it in a filter, in bytes: "500 KB", "2.5 MB", "1 GB", "800 B", or a bare number of megabytes; a comma reads as a point. Null: not a size. */
export function parseSize(text: string): number | null {
  const m = /^\s*(\d+(?:[.,]\d+)?|[.,]\d+)\s*([kmgt]?)i?(b?)\s*$/i.exec(text);
  if (!m) return null;
  const unit = m[2] ? 'kmgt'.indexOf(m[2].toLowerCase()) + 1 : m[3] ? 0 : 2;
  return Math.floor(Number(m[1].replace(',', '.')) * 1024 ** unit);
}

/** A bound in bytes as a filter's box shows it: in the largest unit that says it exactly enough. */
export function sizeText(bytes: number | undefined): string {
  if (bytes === undefined) return '';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (i < units.length - 1 && bytes >= 1024 ** (i + 1)) i++;
  const v = bytes / 1024 ** i;
  const text = `${Math.round(v * 100) / 100}`;
  return parseSize(`${text} ${units[i]}`) === bytes ? `${text} ${units[i]}` : `${bytes} B`;
}

/** Filters as sent or kept, checked: anything else is left out. */
export function cleanFilters(v: unknown): GrabFilters {
  const f = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const off = Array.isArray(f.off) ? [...new Set(f.off.filter((x): x is string => typeof x === 'string' && /^(pdf|picture|video|audio|archive|document|\.[a-z0-9]{0,11})$/.test(x)))].slice(0, 200) : [];
  const out: GrabFilters = { off, words: typeof f.words === 'string' ? f.words.slice(0, 200) : '', siteOnly: f.siteOnly === true, unknown: f.unknown === true };
  for (const k of NUMBERS) {
    const n = f[k];
    if (typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1e15) out[k] = Math.floor(n);
  }
  return out;
}

/** The type a file is filtered as: its kind, or its ending. */
export const typeOf = (f: Pick<GrabFile, 'kind' | 'ext'>): string => (f.kind === 'other' ? `.${f.ext}` : f.kind);

/** The last two names of a host (three under co.uk and the like): the site it belongs to. */
export function siteOfHostName(host: string): string {
  const h = host.toLowerCase().replace(/\.$/, '');
  if (/^[\d.]+$/.test(h) || h.includes(':')) return h;
  const p = h.split('.');
  const n = p.length >= 3 && p[p.length - 1].length === 2 && /^(co|com|org|net|ac|gov|edu)$/.test(p[p.length - 2]) ? 3 : 2;
  return p.slice(-n).join('.');
}

export const sameSite = (a: string, b: string) => siteOfHostName(a) === siteOfHostName(b);

/** Where a bound stands for one value: true (inside), false (outside) or null (the value is not known). */
function within(value: number | undefined, min: number | undefined, max: number | undefined): boolean | null {
  if (min === undefined && max === undefined) return true;
  if (value === undefined) return null;
  return (min === undefined || value >= min) && (max === undefined || value <= max);
}

export interface GrabFiltered {
  files: GrabFile[];
  /** The files that fit everything else but whose size, or picture size, a size filter needs and is not known: in `files` only with Include unknown sizes. */
  unknown: number;
}

/** What the filters leave of a scan's files. The picture sizes apply to pictures alone. */
export function filterGrab(files: GrabFile[], filters: GrabFilters, pageHost: string): GrabFiltered {
  const off = new Set(filters.off);
  const words = filters.words.toLowerCase().split(/\s+/).filter(Boolean);
  const out: GrabFile[] = [];
  let unknown = 0;
  for (const f of files) {
    if (off.has(typeOf(f))) continue;
    if (filters.siteOnly && !sameSite(f.host, pageHost)) continue;
    if (words.length) {
      const name = f.name.toLowerCase();
      if (!words.every((w) => name.includes(w))) continue;
    }
    const checks = [within(f.size, filters.minSize, filters.maxSize)];
    if (f.kind === 'picture') checks.push(within(f.width, filters.minWidth, filters.maxWidth), within(f.height, filters.minHeight, filters.maxHeight));
    if (checks.includes(false)) continue;
    if (checks.includes(null)) {
      unknown++;
      if (!filters.unknown) continue;
    }
    out.push(f);
  }
  return { files: out, unknown };
}

/** Whether a file is ticked: all are but program files, unless you said otherwise (`yours`: what you ticked or unticked, by id). */
export const ticked = (f: Pick<GrabFile, 'id' | 'program'>, yours: ReadonlyMap<number, boolean>) => yours.get(f.id) ?? !f.program;

/** The files a download takes: those the filters leave that are ticked, with the bytes known and how many are not. */
export function chosen(files: GrabFile[], yours: ReadonlyMap<number, boolean>): { files: GrabFile[]; bytes: number; unknown: number } {
  const out = files.filter((f) => ticked(f, yours));
  return { files: out, bytes: out.reduce((n, f) => n + (f.size ?? 0), 0), unknown: out.filter((f) => f.size === undefined).length };
}

// ---- jobs ---------------------------------------------------------------------------------------------------------

export type GrabState = 'running' | 'paused' | 'stopped' | 'done';

/**
 * Why a job is paused: you paused it, the app was closed, the files turned out to be over 5 GB in all, the folder's disk
 * has no room, or the folder is gone.
 */
export type GrabPause = '' | 'you' | 'app' | 'big' | 'disk' | 'folder';

export interface GrabJob {
  id: number;
  created: number;
  state: GrabState;
  paused: GrabPause;
  /** The page it came from. */
  page: { url: string; title: string; host: string };
  /** The folder the files go in, and the project it is of (null: the Downloads folder). */
  dir: string;
  space: string | null;
  /** The files of the job, and how they ended. */
  files: number;
  saved: number;
  failed: number;
  /** Skipped: an earlier job saved it into this folder. */
  there: number;
  /** A copy of another file's content, deleted. */
  copies: number;
  /** Files that had to start over: their site could not resume them. */
  restarted: number;
  /** Bytes received so far, and the bytes known in all. */
  bytes: number;
  total: number;
  /** The first file saved (for Show in folder), when there is one. */
  first?: string;
  /** Why the last file that failed did. */
  error?: string;
}

/** The files a job has finished with, one way or another. */
export const grabFinished = (j: GrabJob) => j.saved + j.there + j.copies + j.failed;

/** A job that can still go on. */
export const grabLive = (j: Pick<GrabJob, 'state'>) => j.state === 'running' || j.state === 'paused';
