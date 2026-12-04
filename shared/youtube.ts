// YouTube's watch pages, by address: whether a page is one (Quiz me reads its captions instead of an article), and the
// address of a moment in it (a card made from the captions opens there).

/** The video's id when the address is a YouTube watch page, else null. */
export function youtubeWatchId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (!/^(www\.|m\.)?youtube\.com$/i.test(u.hostname) || u.pathname !== '/watch') return null;
    const v = u.searchParams.get('v');
    return v && /^[\w-]{6,20}$/.test(v) ? v : null;
  } catch {
    return null;
  }
}

/** The address of a video at a second: `…&t=83s`, the time replaced when it has one. */
export function youtubeAt(url: string, seconds: number): string {
  try {
    const u = new URL(url);
    u.searchParams.set('t', `${Math.max(0, Math.floor(seconds))}s`);
    return u.toString();
  } catch {
    return url;
  }
}

/** A second as a clock: 83 is 1:23, 3725 is 1:02:05. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}
