// Portal file access for shared files, shared folders, and project shares with `includeFiles: true`.
// Strict path containment: every root and sub-path is resolved via fs.realpathSync and verified to stay
// strictly equal to or inside the shared root. Symlinks escaping the root, `.git`, and hidden dotfiles are
// blocked, and absolute host paths are never returned to portal clients.
import fs from 'node:fs';
import path from 'node:path';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { PortalFileEntry, PortalFileList, PortalFileRead } from '../../shared/share.ts';
import { HttpError } from '../auth.ts';
import type { Deps } from '../features/types.ts';
import { collabHub } from '../collab/index.ts';
import { byteRange, isPdf, looksBinary, mimeFor, writeFile } from '../files.ts';
import { noteActivity } from './share.ts';
import { personOf, take, type Person } from './portal.ts';

const MAX_TEXT = 10 * 1024 * 1024;
const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
const quiet = (reply: FastifyReply) => reply.header('Cache-Control', 'no-store').header('X-Robots-Tag', 'noindex, nofollow');

function fileRoot(p: Person): { kind: 'file' | 'folder'; root: string } {
  if (p.scope.kind === 'file') {
    let real: string;
    try {
      real = fs.realpathSync(p.scope.file.path);
      if (!fs.statSync(real).isFile()) throw new Error('not file');
    } catch {
      throw new HttpError(410, 'This is no longer shared: it was deleted.');
    }
    return { kind: 'file', root: real };
  }
  const raw =
    p.scope.kind === 'folder'
      ? p.scope.folder.path
      : p.scope.kind === 'project' && p.share.includeFiles
        ? p.scope.space.folder
        : null;
  if (!raw) throw new HttpError(403, 'Files are not included in this share');
  let real: string;
  try {
    real = fs.realpathSync(raw);
    if (!fs.statSync(real).isDirectory()) throw new Error('not dir');
  } catch {
    throw new HttpError(410, 'This folder is no longer available.');
  }
  return { kind: 'folder', root: real };
}

function isInside(root: string, target: string): boolean {
  return target === root || target.startsWith(root.endsWith(path.sep) ? root : root + path.sep);
}

function hasHiddenSegment(rel: string): boolean {
  if (!rel) return false;
  return rel.split(path.sep).some((s) => s.length > 0 && s.startsWith('.'));
}

interface ResolvedTarget {
  full: string;
  relPath: string;
  exists: boolean;
}

/**
 * Resolves `relIn` inside `root` with strict realpath containment.
 * Blocks absolute paths, `..` traversal, symlinks escaping `root`, `.git`, and hidden dotfiles.
 */
function resolveInside(root: string, relIn: unknown, opts: { allowCreate?: boolean } = {}): ResolvedTarget {
  const raw = String(relIn ?? '').trim();
  if (raw.includes('\0')) throw new HttpError(400, 'Invalid path');
  if (raw.startsWith('/') || raw.startsWith('\\') || /^[a-zA-Z]:/.test(raw) || raw.includes('\\')) {
    throw new HttpError(403, 'Access denied: path must be relative');
  }
  const segs: string[] = [];
  for (const s of raw.split('/')) {
    if (!s || s === '.') continue;
    if (s === '..') throw new HttpError(403, 'Access denied: path outside shared folder');
    if (s.startsWith('.')) throw new HttpError(403, 'Access denied: hidden files are not accessible');
    segs.push(s);
  }
  const candidate = segs.length ? path.resolve(root, ...segs) : root;
  if (!isInside(root, candidate)) throw new HttpError(403, 'Access denied: path outside shared folder');

  const lstat = fs.lstatSync(candidate, { throwIfNoEntry: false });
  if (lstat) {
    let real: string;
    try {
      real = fs.realpathSync(candidate);
    } catch {
      throw new HttpError(403, 'Access denied');
    }
    if (!isInside(root, real)) throw new HttpError(403, 'Access denied: symlink points outside shared folder');
    const realRel = path.relative(root, real);
    if (hasHiddenSegment(realRel)) throw new HttpError(403, 'Access denied: hidden files are not accessible');
    return { full: real, relPath: segs.join('/'), exists: true };
  }

  if (!opts.allowCreate) throw new HttpError(404, 'Not found');

  // Walk up to find the deepest existing ancestor and verify it resolves strictly inside `root`.
  let anc = path.dirname(candidate);
  while (anc !== root && isInside(root, anc)) {
    const ast = fs.lstatSync(anc, { throwIfNoEntry: false });
    if (ast) break;
    anc = path.dirname(anc);
  }
  if (!isInside(root, anc)) throw new HttpError(403, 'Access denied: path outside shared folder');
  let realAnc: string;
  try {
    realAnc = fs.realpathSync(anc);
  } catch {
    throw new HttpError(403, 'Access denied');
  }
  if (!isInside(root, realAnc)) throw new HttpError(403, 'Access denied: symlink points outside shared folder');
  const ancRel = path.relative(root, realAnc);
  if (hasHiddenSegment(ancRel)) throw new HttpError(403, 'Access denied: hidden files are not accessible');

  const tail = path.relative(anc, candidate);
  if (tail.split(path.sep).some((s) => s === '..' || (s.length > 0 && s.startsWith('.')))) {
    throw new HttpError(403, 'Access denied');
  }
  const finalTarget = tail ? path.join(realAnc, tail) : realAnc;
  if (!isInside(root, finalTarget)) throw new HttpError(403, 'Access denied');
  return { full: finalTarget, relPath: segs.join('/'), exists: false };
}

function resolveFileTarget(p: Person, relIn: unknown, opts: { allowCreate?: boolean } = {}): ResolvedTarget {
  const { kind, root } = fileRoot(p);
  if (kind === 'file') {
    const raw = String(relIn ?? '').trim();
    const base = path.basename(root);
    if (raw && raw !== '.' && raw !== base) {
      throw new HttpError(403, 'This link opens a single file only');
    }
    return { full: root, relPath: '', exists: true };
  }
  const target = resolveInside(root, relIn, opts);
  if (!target.relPath) throw new HttpError(400, 'Specify a file path');
  return target;
}

export function portalFileRoutes(d: Deps) {
  const { app, db } = d;
  const person = (req: FastifyRequest, write = false, allowQueryKey = false) => personOf(db, req, write, allowQueryKey);

  app.get('/p-api/:token/files/list', async (req, reply): Promise<PortalFileList> => {
    const p = person(req);
    quiet(reply);
    const { kind, root } = fileRoot(p);
    if (kind === 'file') throw new HttpError(400, 'This link opens a single file, not a folder');
    const q = req.query as { path?: string };
    const dir = resolveInside(root, q.path);
    const st = await fs.promises.stat(dir.full).catch(() => null);
    if (!st) throw new HttpError(404, 'Folder not found');
    if (!st.isDirectory()) throw new HttpError(400, 'That is a file, not a folder');

    const ents = await fs.promises.readdir(dir.full, { withFileTypes: true }).catch(() => {
      throw new HttpError(403, 'Cannot read folder');
    });
    const entries: PortalFileEntry[] = [];
    for (const e of ents.slice(0, 10_000)) {
      if (e.name.startsWith('.')) continue;
      const entryPath = path.join(dir.full, e.name);
      let realEntry: string;
      let est: fs.Stats;
      try {
        realEntry = fs.realpathSync(entryPath);
        est = fs.statSync(realEntry);
      } catch {
        continue;
      }
      if (!isInside(root, realEntry)) continue;
      if (hasHiddenSegment(path.relative(root, realEntry))) continue;
      if (!est.isDirectory() && !est.isFile()) continue;
      const relPath = dir.relPath ? `${dir.relPath}/${e.name}` : e.name;
      entries.push({
        name: e.name,
        relPath,
        type: est.isDirectory() ? 'dir' : 'file',
        size: est.isDirectory() ? 0 : est.size,
        mtime: Math.floor(est.mtimeMs),
      });
    }
    entries.sort((a, b) => {
      const ad = a.type === 'dir' ? 0 : 1;
      const bd = b.type === 'dir' ? 0 : 1;
      return ad - bd || collator.compare(a.name, b.name);
    });
    return { relPath: dir.relPath, entries };
  });

  app.get('/p-api/:token/files/read', async (req, reply): Promise<PortalFileRead> => {
    const p = person(req);
    quiet(reply);
    const q = req.query as { path?: string };
    const target = resolveFileTarget(p, q.path);
    const st = await fs.promises.stat(target.full).catch(() => null);
    if (!st) throw new HttpError(404, 'File not found');
    if (st.isDirectory()) throw new HttpError(400, 'That is a folder');

    const name = path.basename(target.full);
    const read = p.share.activity;
    const actId = target.relPath || name;
    if (!read || read.page !== actId || Date.now() - read.at > 10 * 60_000) {
      noteActivity(db, p.share.id, 'read', { id: actId, title: name });
    }

    const base = {
      relPath: target.relPath,
      name,
      size: st.size,
      mtime: Math.floor(st.mtimeMs),
      mime: mimeFor(target.full),
    };
    if (st.size > MAX_TEXT) return { ...base, binary: false, tooLarge: true, content: null };
    const buf = await fs.promises.readFile(target.full);
    if (looksBinary(target.full, buf)) return { ...base, binary: true, tooLarge: false, content: null };
    return { ...base, binary: false, tooLarge: false, content: buf.toString('utf8') };
  });

  app.get('/p-api/:token/files/raw', async (req, reply) => {
    const p = person(req, false, true);
    const q = req.query as { path?: string; download?: string; preview?: string };
    const target = resolveFileTarget(p, q.path);
    const st = await fs.promises.stat(target.full).catch(() => null);
    if (!st || !st.isFile()) throw new HttpError(404, 'File not found');

    const name = path.basename(target.full);
    const ext = path.extname(target.full).slice(1).toLowerCase();
    const isHtmlOrSvg = ext === 'html' || ext === 'htm' || ext === 'svg' || ext === 'xhtml';
    const download = q.download === '1';

    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Robots-Tag', 'noindex, nofollow');
    reply.header('Cache-Control', 'private, no-store');
    reply.header('Content-Security-Policy', "sandbox; default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'");
    reply.header('Content-Type', download ? 'application/octet-stream' : mimeFor(target.full));
    if (download || (isHtmlOrSvg && q.preview !== '1')) {
      reply.header('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}`);
    }
    reply.header('Accept-Ranges', 'bytes');

    const range = byteRange(req.headers.range, st.size);
    if (range === 'bad') return reply.code(416).header('Content-Range', `bytes */${st.size}`).send();
    if (range !== 'all') {
      reply.code(206).header('Content-Range', `bytes ${range.start}-${range.end}/${st.size}`).header('Content-Length', range.end - range.start + 1);
      return reply.send(fs.createReadStream(target.full, { start: range.start, end: range.end }));
    }
    reply.header('Content-Length', st.size);
    return reply.send(fs.createReadStream(target.full));
  });

  app.put('/p-api/:token/files/write', { bodyLimit: 12 * 1024 * 1024 }, async (req, reply) => {
    const p = person(req, true);
    quiet(reply);
    if (p.share.role !== 'edit') throw new HttpError(403, 'This link does not allow editing files');
    take(p, 'save', 240, 'That is a lot of saves in an hour.');
    const b = (req.body && typeof req.body === 'object' ? req.body : {}) as { path?: unknown; content?: unknown; expectedMtime?: unknown; live?: unknown };
    if (typeof b.content !== 'string') throw new HttpError(400, 'Missing content');
    if (Buffer.byteLength(b.content, 'utf8') > MAX_TEXT) throw new HttpError(400, 'File is too large (max 10 MB)');
    const contentBuf = Buffer.from(b.content, 'utf8');
    if (contentBuf.subarray(0, 8000).includes(0)) throw new HttpError(400, 'Binary content cannot be saved as text');

    const target = resolveFileTarget(p, b.path, { allowCreate: true });
    if (isPdf(target.full, contentBuf)) throw new HttpError(400, 'PDF files cannot be edited as text');

    if (target.exists) {
      const st = await fs.promises.stat(target.full).catch(() => null);
      if (!st) throw new HttpError(404, 'File not found');
      if (st.isDirectory()) throw new HttpError(400, 'That is a folder');
      if (st.size > MAX_TEXT) throw new HttpError(400, 'File is too large to edit');
      const curBuf = await fs.promises.readFile(target.full);
      if (looksBinary(target.full, curBuf)) throw new HttpError(400, 'Binary and PDF files cannot be edited as text');
    }

    const expectedMtime = typeof b.expectedMtime === 'number' && Number.isFinite(b.expectedMtime) ? b.expectedMtime : undefined;
    const saved = await writeFile(target.full, b.content, { expectedMtime });
    // The file's live room takes the words as saved, and the others editing it hear it was saved.
    let canonical = saved.path;
    try {
      canonical = fs.realpathSync(saved.path);
    } catch {}
    collabHub.notifyExternalText(`file:${canonical}`, b.content, { mtime: saved.mtime, by: p.who.name, fromRoom: b.live === true });
    const name = path.basename(target.full);
    noteActivity(db, p.share.id, 'edit', { id: target.relPath || name, title: name });
    d.broadcast({ t: 'feature', id: 'sharing', data: { activity: true } });
    return { ok: true, relPath: target.relPath, mtime: saved.mtime, size: saved.size };
  });
}
