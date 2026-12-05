// A shared project's own calls (server/spaces/portal.ts): under /p-api/<token>, the token being the permission. They
// send no cookies: the link alone says who is asking, whoever else may be signed in in this browser.
import { machineBase, portalToken } from '../../lib/machine';

export const BASE = `${machineBase}/p-api/${portalToken ?? ''}`;

const SHARE_KEY_PREFIX = 'hydor.portal.key.';
const GUEST_NAME_KEY = 'hydor.portal.guestName';

export function getShareKey(): string | null {
  if (!portalToken) return null;
  try {
    return sessionStorage.getItem(SHARE_KEY_PREFIX + portalToken);
  } catch {
    return null;
  }
}

export function setShareKey(key: string | null) {
  if (!portalToken) return;
  try {
    if (key) sessionStorage.setItem(SHARE_KEY_PREFIX + portalToken, key);
    else sessionStorage.removeItem(SHARE_KEY_PREFIX + portalToken);
  } catch {}
}

export function getGuestName(): string {
  try {
    return localStorage.getItem(GUEST_NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setGuestName(name: string) {
  try {
    const clean = name.trim().slice(0, 60);
    if (clean) localStorage.setItem(GUEST_NAME_KEY, clean);
    else localStorage.removeItem(GUEST_NAME_KEY);
  } catch {}
}

export function portalHeaders(): Record<string, string> {
  const h: Record<string, string> = {};
  const key = getShareKey();
  if (key) h['X-Hydor-Share-Key'] = key;
  const guest = getGuestName();
  if (guest) h['X-Hydor-Guest-Name'] = guest;
  return h;
}

/** Appends the session unlock key to a direct asset/media/file URL when the link is password-protected. */
export function portalUrl(path: string): string {
  const key = getShareKey();
  if (!key) return `${BASE}${path}`;
  return `${BASE}${path}${path.includes('?') ? '&' : '?'}key=${encodeURIComponent(key)}`;
}

/** Direct download/preview URL for a shared file or a file inside a shared folder. */
export function portalFileUrl(relPath: string, o?: { download?: boolean; preview?: boolean }): string {
  const q = new URLSearchParams();
  if (relPath) q.set('path', relPath);
  if (o?.download) q.set('download', '1');
  if (o?.preview) q.set('preview', '1');
  const key = getShareKey();
  if (key) q.set('key', key);
  const s = q.toString();
  return `${BASE}/files/raw${s ? `?${s}` : ''}`;
}

export class LinkError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** A call of the link's own routes: `path` after /p-api/<token> ("", "/items/<id>"…). */
export async function papi<T>(path: string, o: { method?: string; body?: unknown } = {}): Promise<T> {
  const method = o.method ?? (o.body !== undefined ? 'POST' : 'GET');
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...portalHeaders(),
      ...(o.body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    body: o.body !== undefined ? JSON.stringify(o.body) : undefined,
    credentials: 'omit',
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && data?.locked) {
      setShareKey(null);
      window.dispatchEvent(new Event('portal:locked'));
    }
    throw new LinkError(data?.error ?? `${res.status} ${res.statusText}`, res.status);
  }
  // Not an answer of the link's (the app's own page came back): it opens nothing.
  if (data === null) throw new LinkError('This link does not open anything.', 404);
  return data as T;
}
