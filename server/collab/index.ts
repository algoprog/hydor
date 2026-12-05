// Collaboration server entry point: shared CollabHub singleton, default file/page/tex I/O,
// and Fastify WebSocket + status routes (`/ws/collab`, `/api/collab/rooms`).
import fs from 'node:fs/promises';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { TexDoc } from '../../shared/latex.ts';
import type { DB } from '../db.ts';
import { mustKind } from '../pages/kinds.ts';
import { addVersion, pageInfo, pageModel, pageSource } from '../pages/store.ts';
import {
  CollabHub,
  collabTables,
  parseRoomId,
  type CollabAuthorizer,
  type CollabAuthResult,
  type CollabPeerInfo,
  type CollabRole,
  type CollabSocket,
  type RoomLoader,
  type RoomSaver,
  type RoomSnapshot,
  type RoomSummary,
} from './rooms.ts';

export {
  CollabHub,
  collabTables,
  parseRoomId,
  type CollabAuthorizer,
  type CollabAuthResult,
  type CollabPeerInfo,
  type CollabRole,
  type CollabSocket,
  type RoomLoader,
  type RoomSaver,
  type RoomSnapshot,
  type RoomSummary,
};

export const collabHub = new CollabHub();

/** Default room loader & saver: files on disk (`file:`, read only: their editors write them) and kept pages (`page:`, `tex:`). */
export function createDefaultRoomIO(db: DB): { loader: RoomLoader; saver: RoomSaver } {
  const loader: RoomLoader = async (roomId) => {
    const parsed = parseRoomId(roomId);
    if (!parsed) return null;

    if (parsed.kind === 'file') {
      try {
        // Its lines as its editors have them (they keep the file's own line ends for its Save).
        const text = (await fs.readFile(parsed.target, 'utf8')).replace(/\r\n/g, '\n');
        return { kind: 'file', text };
      } catch {
        return null;
      }
    }

    if (parsed.kind === 'page') {
      const info = pageInfo(db, parsed.target);
      const src = pageSource(db, parsed.target);
      if (!info || !src) return null;
      const kind = info.kind ?? 'page';
      if (kind === 'page') return { kind: 'page', text: src.text };
      return { kind: 'page', model: mustKind(kind).read(src.text) };
    }

    // tex:<pageId>:<filename>
    const info = pageInfo(db, parsed.target);
    if (!info || info.kind !== 'tex') return null;
    const tex = pageModel(db, parsed.target) as TexDoc | null;
    if (!tex) return null;
    if (parsed.filename === 'main.tex') return { kind: 'tex', text: tex.main ?? '' };
    const f = (tex.files ?? []).find((x) => x.name === parsed.filename);
    if (!f) return null;
    return { kind: 'tex', text: f.text };
  };

  const saver: RoomSaver = async (roomId, state) => {
    const parsed = parseRoomId(roomId);
    if (!parsed) return;

    // A file is written only by its editor's Save (PUT /api/fs/write, a shared link's write), never by its room.
    if (parsed.kind === 'file') return;

    // A stretch of live editing is one version: its saves (same `turn`) fold into it (server/pages/store.ts).
    const turn = state.turn ? { turn: state.turn } : {};
    if (parsed.kind === 'page') {
      const info = pageInfo(db, parsed.target);
      if (!info) return;
      const who = state.lastWho;
      if ((info.kind ?? 'page') === 'page') {
        addVersion(db, parsed.target, { html: state.text ?? '', by: 'edit', ...turn, ...(who ? { who } : {}) });
      } else {
        addVersion(db, parsed.target, { model: state.model, by: 'edit', ...turn, ...(who ? { who } : {}) });
      }
      return;
    }

    // tex:<pageId>:<filename>
    const tex = pageModel(db, parsed.target) as TexDoc | null;
    if (!tex) return;
    const text = state.text ?? '';
    const updated: TexDoc =
      parsed.filename === 'main.tex'
        ? { ...tex, main: text }
        : {
            ...tex,
            files: (tex.files ?? []).map((f) => (f.name === parsed.filename ? { ...f, text } : f)),
          };
    addVersion(db, parsed.target, { model: updated, by: 'edit', ...turn, ...(state.lastWho ? { who: state.lastWho } : {}) });
  };

  return { loader, saver };
}

const defaultAuthorizer: CollabAuthorizer = () => ({
  ok: false,
  name: 'Anonymous',
  role: 'view',
  error: 'Collaboration authorizer not configured',
});

export interface RegisterCollabOptions {
  io?: { loader: RoomLoader; saver: RoomSaver };
  isAuthenticated?: (req: FastifyRequest) => boolean;
}

/**
 * Registers `/ws/collab` (WebSocket room endpoint) and `GET /api/collab/rooms` on a Fastify instance.
 * `authorize` controls room access for both signed-in Hydor users and `/p/<token>` share portal guests.
 */
export function registerCollabRoutes(
  app: FastifyInstance,
  db: DB,
  authorize: CollabAuthorizer = defaultAuthorizer,
  options: RegisterCollabOptions = {},
) {
  collabHub.init(db);
  const io = options.io ?? createDefaultRoomIO(db);

  app.get('/ws/collab', { websocket: true }, async (ws, req) => {
    const q = (req.query ?? {}) as Record<string, string | undefined>;
    const roomId = typeof q.room === 'string' ? q.room.trim() : '';
    const socket = ws as unknown as CollabSocket;

    const isPortalFile = roomId.startsWith('pfile:');
    if (!roomId || (!isPortalFile && !parseRoomId(roomId))) {
      if (socket.readyState === 1) socket.send(JSON.stringify({ t: 'error', error: 'Invalid or missing room' }));
      socket.close(1008, 'Invalid room');
      return;
    }

    let auth: CollabAuthResult;
    try {
      auth = await authorize(roomId, {
        userId: q.userId,
        name: q.guestName ?? q.name,
        shareToken: q.shareToken ?? q.token,
        shareKey: q.shareKey ?? q.key,
        cookieHeader: req.headers.cookie,
        headers: req.headers,
        query: q,
        rawRequest: req,
      });
    } catch (e) {
      const msg = (e as Error).message || 'Authorization error';
      if (socket.readyState === 1) socket.send(JSON.stringify({ t: 'error', error: msg }));
      socket.close(1008, msg);
      return;
    }

    if (!auth.ok) {
      const msg = auth.error ?? 'Unauthorized';
      if (socket.readyState === 1) socket.send(JSON.stringify({ t: 'error', error: msg }));
      socket.close(1008, msg);
      return;
    }

    const effectiveRoomId = auth.roomId ?? roomId;
    if (!parseRoomId(effectiveRoomId)) {
      if (socket.readyState === 1) socket.send(JSON.stringify({ t: 'error', error: 'Invalid resolved room' }));
      socket.close(1008, 'Invalid room');
      return;
    }

    await collabHub.attachSocket(
      socket,
      effectiveRoomId,
      { userId: auth.userId, name: auth.name, role: auth.role, color: auth.color, ...(typeof q.clientId === 'string' && q.clientId ? { clientId: q.clientId.slice(0, 64) } : {}) },
      io.loader,
      io.saver,
    );
  });

  app.get('/api/collab/rooms', async (req, reply) => {
    if (options.isAuthenticated && !options.isAuthenticated(req)) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }
    return { rooms: collabHub.listRooms() };
  });
}
