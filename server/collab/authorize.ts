// Unified room authorizer for `/ws/collab`: authorizes both signed-in Hydor users (owner and
// multi-user accounts via RBAC) and `/p/<token>` share portal visitors (named or anonymous links,
// including password-protected links via `shareKey`). Also resolves portal relative file rooms
// (`pfile:<relPath>`) to canonical `file:<absRealPath>` rooms without leaking host paths to guests.
import fs from 'node:fs';
import path from 'node:path';
import type { FastifyRequest } from 'fastify';
import { hasLevel, type AuthStateUser } from '../../shared/users.ts';
import type { DB } from '../db.ts';
import { pageInfo } from '../pages/store.ts';
import { cleanName, openShare, ownerName, verifyShareKey } from '../spaces/share.ts';
import { pagePermission, pathPermission } from '../users/rbac.ts';
import { parseRoomId, type CollabAuthorizer, type CollabRole } from './rooms.ts';

function isInside(root: string, target: string): boolean {
  return target === root || target.startsWith(root.endsWith(path.sep) ? root : root + path.sep);
}

function mapPermToRole(level: string | null): CollabRole | null {
  if (!level) return null;
  if (level === 'manage' || level === 'edit') return 'edit';
  if (level === 'comment') return 'comment';
  return 'view';
}

export function createCollabAuthorizer(
  db: DB,
  resolveUser: (req: FastifyRequest) => AuthStateUser | null,
): CollabAuthorizer {
  return (roomId, authReq) => {
    const isPortalFile = roomId.startsWith('pfile:');

    // 1. Share portal token path (/p/<token>)
    const shareToken = authReq.shareToken?.trim();
    if (shareToken) {
      const opened = openShare(db, shareToken);
      if (!opened) return { ok: false, name: 'Anonymous', role: 'view', error: 'Invalid share link' };
      if ('gone' in opened) return { ok: false, name: 'Anonymous', role: 'view', error: opened.gone };
      const { share } = opened;
      if (share.passwordProtected && !verifyShareKey(db, share.id, authReq.shareKey)) {
        return { ok: false, name: 'Anonymous', role: 'view', error: 'Password unlock required' };
      }

      const displayName = share.anonymous ? cleanName(authReq.name) || 'Anonymous' : share.name;
      const role: CollabRole = share.role === 'edit' ? 'edit' : share.role === 'comment' ? 'comment' : 'view';

      if (isPortalFile) {
        const relRaw = roomId.slice('pfile:'.length);
        if (relRaw.includes('\0') || relRaw.startsWith('/') || relRaw.startsWith('\\') || /^[a-zA-Z]:/.test(relRaw)) {
          return { ok: false, name: displayName, role: 'view', error: 'Invalid relative file path' };
        }
        const segs = relRaw.split('/').filter((s) => s && s !== '.');
        if (segs.some((s) => s === '..' || s.startsWith('.'))) {
          return { ok: false, name: displayName, role: 'view', error: 'Path not allowed' };
        }

        let rootPath: string | null = null;
        let isSingleFile = false;
        if ('file' in opened) {
          rootPath = opened.file.path;
          isSingleFile = true;
        } else if ('folder' in opened) {
          rootPath = opened.folder.path;
        } else if ('space' in opened && share.includeFiles) {
          rootPath = opened.space.folder;
        }
        if (!rootPath) return { ok: false, name: displayName, role: 'view', error: 'Files are not shared on this link' };

        try {
          const realRoot = fs.realpathSync(rootPath);
          const candidate = isSingleFile ? realRoot : path.resolve(realRoot, ...segs);
          const realTarget = fs.realpathSync(candidate);
          const ok = isSingleFile ? realTarget === realRoot : isInside(realRoot, realTarget);
          if (!ok || !fs.statSync(realTarget).isFile()) {
            return { ok: false, name: displayName, role: 'view', error: 'File outside share scope' };
          }
          const rel = path.relative(realRoot, realTarget);
          if (rel && rel.split(path.sep).some((s) => s.startsWith('.'))) {
            return { ok: false, name: displayName, role: 'view', error: 'Hidden files cannot be accessed' };
          }
          return { ok: true, userId: `share:${share.id}`, name: displayName, role, roomId: `file:${realTarget}` };
        } catch {
          return { ok: false, name: displayName, role: 'view', error: 'File not found' };
        }
      }

      const parsed = parseRoomId(roomId);
      if (!parsed) return { ok: false, name: displayName, role: 'view', error: 'Invalid room' };

      if (parsed.kind === 'page' || parsed.kind === 'tex') {
        const page = pageInfo(db, parsed.target);
        if (!page || page.app) return { ok: false, name: displayName, role: 'view', error: 'Document not found' };
        const allowed =
          ('space' in opened && page.space === opened.space.id) ||
          ('page' in opened && opened.page.id === page.id);
        if (!allowed) return { ok: false, name: displayName, role: 'view', error: 'Document not in share scope' };
        const effectiveRole: CollabRole = page.locked ? 'view' : role;
        return { ok: true, userId: `share:${share.id}`, name: displayName, role: effectiveRole };
      }

      return { ok: false, name: displayName, role: 'view', error: 'Use relative portal file rooms for shared files' };
    }

    // 2. Signed-in Hydor user (owner or multi-user account)
    const fastifyReq = authReq.rawRequest as FastifyRequest | undefined;
    const user = fastifyReq ? resolveUser(fastifyReq) : null;
    if (!user) return { ok: false, name: 'Anonymous', role: 'view', error: 'Sign in required' };
    const name = user.isOwner ? ownerName(db) : user.displayName || user.username;

    const parsed = parseRoomId(roomId);
    if (!parsed) return { ok: false, name, role: 'view', error: 'Invalid room' };

    if (parsed.kind === 'page' || parsed.kind === 'tex') {
      const page = pageInfo(db, parsed.target);
      if (!page) return { ok: false, name, role: 'view', error: 'Document not found' };
      const level = pagePermission(db, user, page.id);
      const role = mapPermToRole(level);
      if (!role) return { ok: false, name, role: 'view', error: 'Permission denied' };
      return { ok: true, userId: user.id, name, role: page.locked ? 'view' : role };
    }

    // file:<path>
    const level = pathPermission(db, user, parsed.target);
    if (!hasLevel(level, 'view')) return { ok: false, name, role: 'view', error: 'Permission denied' };
    let canonicalTarget = parsed.target;
    try {
      canonicalTarget = fs.realpathSync(parsed.target);
    } catch {}
    return {
      ok: true,
      userId: user.id,
      name,
      role: mapPermToRole(level) ?? 'view',
      roomId: `file:${canonicalTarget}`,
    };
  };
}
