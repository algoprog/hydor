// The active wiki and its sources, using the same content boundaries as the wiki's own file tools.
import fs from 'node:fs';
import path from 'node:path';
import { HttpError } from '../auth.ts';
import type { DB } from '../db.ts';
import { wikiRelativeParts, withWikiWriteLock } from '../wiki/core.ts';
import { wikiMemoryOn, wikiRoot } from '../wiki/roots.ts';

export interface PortableWikiFile {
  path: string;
  base64: string;
}

export const PORTABLE_BODY_LIMIT = 64 * 1024 * 1024;
export const PORTABLE_BUNDLE_LIMIT = PORTABLE_BODY_LIMIT - 1024 * 1024;

function partsOf(relative: string): string[] {
  const parts = wikiRelativeParts(relative);
  if (relative.length > 4000 || parts.length > 64 || parts.some((part) =>
    /[<>:"|?*\x00-\x1f\x7f]|[. ]$/.test(part) || part.toLowerCase() === 'node_modules' ||
    /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(part) || Buffer.byteLength(part) > 255
  )) throw new Error('Invalid portable wiki path');
  return parts;
}

/** Validate the whole tree, including case collisions and file/directory collisions on another filesystem. */
export function readPortableWiki(value: unknown): PortableWikiFile[] {
  if (!Array.isArray(value)) throw new HttpError(400, 'Expected a list of wiki files');
  const names = new Map<string, { path: string; file: boolean }>();
  return value.map((item) => {
    if (!item || typeof item.path !== 'string' || typeof item.base64 !== 'string') throw new HttpError(400, 'Invalid wiki file');
    const { path: relative, base64 } = item;
    let parts: string[];
    try { parts = partsOf(relative); } catch { throw new HttpError(400, 'Invalid portable wiki path'); }
    let prefix = '';
    for (let i = 0; i < parts.length; i++) {
      prefix += (i ? '/' : '') + parts[i];
      const key = prefix.normalize('NFC').toLowerCase();
      const seen = names.get(key);
      const file = i === parts.length - 1;
      if (seen && (seen.path !== prefix || seen.file || file)) throw new HttpError(400, 'Conflicting paths in the wiki backup');
      names.set(key, { path: prefix, file });
    }
    if (Buffer.from(base64, 'base64').toString('base64') !== base64) throw new HttpError(400, 'Invalid wiki file contents');
    return { path: relative, base64 };
  });
}

function stat(file: string): fs.Stats | undefined {
  try { return fs.lstatSync(file); } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
}

function readRegular(file: string, entry: fs.Stats, budget: { bytes: number }): Buffer {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0) | (fs.constants.O_NONBLOCK ?? 0));
  try {
    const opened = fs.fstatSync(fd);
    if (!opened.isFile() || opened.dev !== entry.dev || opened.ino !== entry.ino) throw new Error('Wiki changed while reading');
    const encodedSize = 4 * Math.ceil(opened.size / 3);
    budget.bytes -= encodedSize;
    if (budget.bytes < 0) throw new HttpError(413, 'The memory backup exceeds 64 MiB. Export one project at a time.');
    // A file that grows mid-read must stay within the byte limit too.
    const bytes = Buffer.allocUnsafe(opened.size + 1);
    let offset = 0;
    for (let count: number; offset < bytes.length && (count = fs.readSync(fd, bytes, offset, bytes.length - offset, offset)); ) offset += count;
    if (offset !== opened.size || fs.fstatSync(fd).mtimeMs !== opened.mtimeMs) throw new Error('Wiki changed while reading');
    return bytes.subarray(0, offset);
  } finally {
    fs.closeSync(fd);
  }
}

/** Never traverse sibling projects, knowledge bases, hidden state, or symlinks. */
function scan(root: string, budget: { bytes: number }, strict: boolean): PortableWikiFile[] {
  const result: PortableWikiFile[] = [];
  const walk = (relative: string) => {
    const folder = path.join(root, relative);
    const entries = fs.readdirSync(folder, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name.toLowerCase() === 'node_modules') continue;
      const name = relative ? relative + '/' + entry.name : entry.name;
      const directory = ['wiki', 'raw', 'output', 'output/projects', 'output/evidence'].includes(name) ||
        /^(?:wiki|raw|output\/(?:projects|evidence))\//.test(name);
      const file = /^(?:wiki|raw)\//.test(name) ||
        /^output\/(?:projects|evidence)\/[^/]+\/.+\.md$/i.test(name) ||
        !relative && /\.md$/i.test(name);
      if (!file && !directory) continue;
      const location = path.join(root, name);
      const info = stat(location);
      if (!info) throw new Error('Wiki changed while reading');
      if (info.isDirectory() && directory) {
        if (name.split('/').length >= 64 || fs.realpathSync(location) !== location) throw new Error('Unsafe wiki folder');
        walk(name);
      } else if (info.isFile() && file) {
        try { partsOf(name); } catch {
          throw new Error(`This wiki file name is not portable: ${JSON.stringify(name)}`);
        }
        result.push({ path: name, base64: readRegular(location, info, budget).toString('base64') });
      } else if (strict && (!info.isDirectory() || file && !directory)) {
        throw new Error('The destination wiki contains an unsafe path');
      }
    }
  };
  walk('');
  return result;
}

export function exportPortableWiki(db: DB, project: string | null, budget: { bytes: number }): PortableWikiFile[] {
  const root = wikiRoot(db, project, { includeDisabled: true });
  if (!root) return [];
  try {
    // Make sure every backup this installation emits can also be read on another filesystem.
    return readPortableWiki(scan(root, budget, false));
  } catch (e) {
    if (e instanceof HttpError && e.status === 413) throw e;
    throw new HttpError(422, `Could not back up the wiki: ${(e as Error).message}`);
  }
}

function makeParents(root: string, relative: string, created: string[]) {
  let current = root;
  for (const part of relative.split('/').slice(0, -1)) {
    current = path.join(current, part);
    const st = stat(current);
    if (!st) {
      fs.mkdirSync(current, { mode: 0o700 });
      created.push(current);
    } else if (!st.isDirectory() || fs.realpathSync(current) !== current) {
      throw new Error('The destination wiki contains an unsafe folder');
    }
  }
}

function publish(root: string, files: PortableWikiFile[]) {
  const stage = fs.mkdtempSync(path.join(root, '.hydor-memory-'));
  const made: string[] = [];
  const installed: { path: string; staged: string }[] = [];
  try {
    for (const file of files) {
      const staged = path.join(stage, file.path);
      fs.mkdirSync(path.dirname(staged), { recursive: true, mode: 0o700 });
      fs.writeFileSync(staged, Buffer.from(file.base64, 'base64'), { flag: 'wx', mode: 0o600 });
    }
    // Use exclusive creation even with the cooperative lock, so an independent write cannot be overwritten.
    for (const file of files) {
      makeParents(root, file.path, made);
      const target = path.join(root, file.path);
      const staged = path.join(stage, file.path);
      fs.linkSync(staged, target);
      installed.push({ path: target, staged });
    }
  } catch (e) {
    for (const file of installed.reverse()) {
      const live = stat(file.path);
      const staged = fs.lstatSync(file.staged);
      if (live?.dev === staged.dev && live.ino === staged.ino && fs.realpathSync(path.dirname(file.path)) === path.dirname(file.path)) fs.unlinkSync(file.path);
    }
    for (const dir of made.reverse()) {
      try { fs.rmdirSync(dir); } catch (err) {
        if (!['ENOENT', 'ENOTEMPTY'].includes((err as NodeJS.ErrnoException).code ?? '')) throw err;
      }
    }
    throw e;
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}

export function restorePortableWiki(db: DB, project: string | null, files: PortableWikiFile[]): { root?: string; conflict?: string } {
  if (!files.length) return {};
  if (!wikiMemoryOn(db, project)) return { conflict: 'wiki memory is disabled' };
  try {
    const root = wikiRoot(db, project) ?? wikiRoot(db, project, { create: true });
    if (!root) return { conflict: 'the wiki folder is unavailable' };
    return withWikiWriteLock(root, () => {
      const incoming = new Map(files.map((file) => [file.path, file.base64]));
      const current = scan(root, { bytes: PORTABLE_BUNDLE_LIMIT }, true);
      if (current.length) {
        return current.length === incoming.size && current.every((file) => incoming.get(file.path) === file.base64)
          ? {} : { conflict: 'the existing wiki differs from the backup' };
      }
      publish(root, files);
      return { root };
    });
  } catch (e) {
    return { conflict: e instanceof HttpError && e.status === 413 ? 'the existing wiki is too large to compare' : (e as Error).message };
  }
}
