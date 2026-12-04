// A page fetched to be compared with what it said before: only public addresses (checked again at every redirect),
// bounded in time and size, read in the character set it names, and the lines added and removed between two texts.
// Used by the watchers of scheduled tasks (server/automations/watch.ts) and by the watches of your own browsing
// (server/browser/watch/).
import { assertPublic } from './fetch.ts';

/** The server answered with an error status: what it said, for telling a challenge page or a "slow down" from a plain failure. */
export class FetchRefused extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly headers: Record<string, string>,
    /** The start of the answer's body. */
    readonly body: string,
  ) {
    super(message);
  }
}

export interface PageText {
  /** Where it landed after redirects. */
  url: string;
  status: number;
  type: string;
  text: string;
  headers: Record<string, string>;
}

const ERROR_BODY_MAX = 200_000;

/** A body read up to `max` bytes. */
async function readBody(body: ReadableStream<Uint8Array> | null, max: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of body ?? []) {
    const b = Buffer.from(c as Uint8Array);
    chunks.push(b);
    size += b.length;
    if (size > max) break;
  }
  return Buffer.concat(chunks).subarray(0, max);
}

/** In the character set the header or the page's own <meta> names. */
function decode(body: Buffer, type: string): string {
  const charset = (/charset=["']?([\w-]+)/i.exec(type)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(body.subarray(0, 4096).toString('latin1'))?.[1] ?? 'utf-8').toLowerCase();
  try {
    return new TextDecoder(charset).decode(body);
  } catch {
    return body.toString('utf8');
  }
}

/**
 * A page's body, following redirects itself; only public addresses unless the caller allows this machine's network.
 * Throws `FetchRefused` for an error status.
 */
export async function fetchText(input: string, local?: boolean, maxBytes = 3_000_000, o: { signal?: AbortSignal; userAgent?: string } = {}): Promise<PageText> {
  const signal = o.signal ? AbortSignal.any([AbortSignal.timeout(30_000), o.signal]) : AbortSignal.timeout(30_000);
  let url = new URL(input);
  for (let hop = 0; ; hop++) {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Only http and https addresses');
    if (!local) await assertPublic(url);
    const r = await fetch(url, { redirect: 'manual', signal, headers: { 'user-agent': o.userAgent ?? 'Mozilla/5.0 (compatible; Hydor watcher)', accept: '*/*' } });
    const loc = r.headers.get('location');
    if (r.status >= 300 && r.status < 400 && loc) {
      if (hop >= 8) throw new Error('Too many redirects');
      void r.body?.cancel().catch(() => {});
      url = new URL(loc, url);
      continue;
    }
    const headers = Object.fromEntries(r.headers.entries());
    const type = r.headers.get('content-type') ?? '';
    if (r.status >= 400) {
      const body = await readBody(r.body, ERROR_BODY_MAX).catch(() => Buffer.alloc(0));
      throw new FetchRefused(`${url.host} answered ${r.status} ${r.statusText}`.trim(), r.status, headers, decode(body, type));
    }
    const body = await readBody(r.body, maxBytes);
    return { url: url.toString(), status: r.status, type, text: decode(body, type), headers };
  }
}

/** Lines added and removed between two texts (as sets of lines, which is what a reader notices). */
export function lineDiff(before: string, after: string): { added: string[]; removed: string[] } {
  const a = before.split('\n').filter(Boolean);
  const b = after.split('\n').filter(Boolean);
  const count = (l: string[]) => l.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>());
  const ca = count(a);
  const cb = count(b);
  const added = b.filter((x) => {
    const n = ca.get(x) ?? 0;
    if (n > 0) {
      ca.set(x, n - 1);
      return false;
    }
    return true;
  });
  const removed = a.filter((x) => {
    const n = cb.get(x) ?? 0;
    if (n > 0) {
      cb.set(x, n - 1);
      return false;
    }
    return true;
  });
  return { added, removed };
}

/** A text as compared: each line's spaces gathered, no empty lines. */
export const tidyLines = (s: string): string =>
  s
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
