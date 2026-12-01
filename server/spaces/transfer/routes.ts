// The endpoint routes for sending a project to another machine: what it would carry, the bundle that carries it, where one
// arriving would go, making a project from a bundle, leaving after a move, and whether a folder here is the one another machine
// has (shared.ts), with the project of it here (shared/transfer.ts has the shapes; the hub that drives them is hub.ts). A machine's
// access token already allows all of these there; paths are checked anyway.
import { Readable } from 'node:stream';
import type { SendHow } from '../../../shared/transfer.ts';
import { HttpError } from '../../auth.ts';
import { config } from '../../config.ts';
import type { Feature } from '../../features/types.ts';
import { arrivalPlace, arrive, leave } from './arrive.ts';
import { carryBundle, carryPlan, type CarryOptions } from './carry.ts';
import { dropMark, joinShared, lookMark, putMark, type JoinRequest, type LookRequest } from './shared.ts';
import { BundleError } from './stream.ts';

type Query = Record<string, string | undefined>;

/** A query value that is a JSON list of strings, or undefined. */
function listOf(v: string | undefined): string[] | undefined {
  if (!v) return undefined;
  try {
    const a = JSON.parse(v);
    if (Array.isArray(a) && a.every((x) => typeof x === 'string')) return a;
  } catch {}
  throw new HttpError(400, 'also: a JSON list of folders');
}

export const projectTransfer: Feature = {
  id: 'project-transfer',
  routes(d) {
    const id = (req: { params: unknown }) => String((req.params as { id: string }).id);
    const query = (req: { query: unknown }) => (req.query ?? {}) as Query;
    const carryOptions = (req: { query: unknown }): CarryOptions => ({ leaveOut: query(req).leaveOut !== '0', also: query(req).also === '1' });

    // What it would carry: its folder's files, what is left out and why, and what else goes with it (nothing is read).
    d.app.get('/api/projects/:id/carry', async (req) => carryPlan(d.db, id(req), carryOptions(req)));
    // The bundle that carries it: a stream the receiving machine's POST /api/projects/arrive reads (not compressed again).
    d.app.get('/api/projects/:id/carry/bundle', { compress: false } as object, async (req, reply) => {
      const stream = await carryBundle(d.db, id(req), carryOptions(req));
      return reply.header('content-type', 'application/x-hydor-bundle').header('cache-control', 'no-store').send(stream);
    });
    // Where a project arriving would go here (static: it is not a project's id).
    d.app.get('/api/projects/arrival', async (req) => {
      const q = query(req);
      try {
        return arrivalPlace(d.db, { name: q.name, rel: q.rel, also: listOf(q.also) }, config.version);
      } catch (e) {
        if (e instanceof BundleError) throw new HttpError(400, `rel: ${e.message}`);
        throw e;
      }
    });
    // Makes a project from a bundle (the body is the bundle as it is: server/index.ts leaves application/octet-stream a stream).
    d.app.post('/api/projects/arrive', async (req, reply) => {
      const q = query(req);
      const body = req.body as unknown;
      if (!(body instanceof Readable)) throw new HttpError(415, 'The body is the bundle itself: send it as application/octet-stream');
      const ac = new AbortController();
      // The sender went away before the end: what was staged goes.
      req.raw.once('close', () => {
        if (!req.raw.complete) ac.abort();
      });
      try {
        return await arrive(d, body, { folder: String(q.folder ?? ''), how: (q.how ?? 'copy') as SendHow, from: String(q.from ?? '').slice(0, 80) || 'another machine', also: listOf(q.also), signal: ac.signal });
      } catch (e) {
        if (e instanceof BundleError) throw new HttpError(400, `The bundle is broken: ${e.message}`);
        throw e;
      } finally {
        void reply;
      }
    });
    // Whether a folder here is one that another machine has too: a file put in it for a moment, taken away, looked for; and the
    // project of such a folder here, made when there is none (static: `shared` is not a project's id).
    const body = <T>(req: { body: unknown }) => (req.body && typeof req.body === 'object' ? req.body : {}) as T;
    d.app.post('/api/projects/shared/mark', async (req) => {
      const b = body<{ folder?: unknown; name?: unknown; text?: unknown }>(req);
      return putMark(b.folder, b.name, b.text);
    });
    d.app.post('/api/projects/shared/unmark', async (req) => {
      const b = body<{ folder?: unknown; name?: unknown }>(req);
      await dropMark(b.folder, b.name);
      return { ok: true };
    });
    d.app.post('/api/projects/shared/look', async (req) => lookMark(d, body<LookRequest>(req)));
    d.app.post('/api/projects/shared/join', async (req) => joinShared(d, body<JoinRequest>(req)));
    // A moved project leaves: deleted here, its folder in the Trash.
    d.app.post('/api/projects/:id/leave', async (req) => leave(d, id(req), (req.body ?? {}) as { to?: string }));
  },
};
