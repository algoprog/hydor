// The platforms, lengths and times behind the content-calendar UI (plans-content.tsx): plain functions of what the agent
// wrote, so the length against a platform's limit, the time in the reader's zone and "the next post" are right.
import { DAY_MS, dayNum, instantIn, parseDay, validZone, wallIn } from './plans-logic';

export interface Platform {
  id: string;
  label: string;
  /** The two or three letters in its badge. */
  abbr: string;
  /** The most characters a post may have; null where it has no such limit that matters. */
  limit: number | null;
}

const P = (id: string, label: string, abbr: string, limit: number | null, ...aka: string[]): [Platform, string[]] => [{ id, label, abbr, limit }, [id, label.toLowerCase(), ...aka]];
const KNOWN = [
  P('x', 'X', 'X', 280, 'twitter', 'x.com', 'tweet'),
  P('linkedin', 'LinkedIn', 'in', 3000, 'li'),
  P('instagram', 'Instagram', 'IG', 2200, 'ig', 'insta'),
  P('threads', 'Threads', '@', 500),
  P('bluesky', 'Bluesky', 'Bs', 300, 'bsky'),
  P('mastodon', 'Mastodon', 'Ma', 500),
  P('reddit', 'Reddit', 'Re', 300, 'r/'),
  P('hn', 'Hacker News', 'HN', 80, 'hackernews', 'hacker-news', 'show hn', 'ycombinator'),
  P('youtube', 'YouTube', 'YT', 100, 'yt', 'shorts'),
  P('tiktok', 'TikTok', 'TT', 2200),
  P('facebook', 'Facebook', 'Fb', null, 'fb'),
  P('newsletter', 'Newsletter', 'NL', null, 'email', 'mail', 'substack', 'mailchimp'),
  P('blog', 'Blog', 'Bl', null, 'website', 'medium', 'article', 'site'),
];

/** The platform an agent names ("Twitter", "hacker news", "LinkedIn"); one it does not know keeps its own name and has no limit. */
export function platformOf(v: unknown): Platform {
  const name = (typeof v === 'string' ? v : '').trim();
  const t = name.toLowerCase();
  for (const [p, aka] of KNOWN) if (aka.includes(t) || (t.length > 3 && aka.some((a) => a.length > 3 && t.startsWith(a)))) return p;
  return { id: t.replace(/[^\p{L}\p{N}]+/gu, '-') || 'other', label: name || 'Other', abbr: (name.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2) || '·').replace(/^./, (c) => c.toUpperCase()), limit: null };
}

const URL_RE = /https?:\/\/[^\s]+/g;
const graphemes = (s: string): number => {
  try {
    return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].length;
  } catch {
    return [...s].length;
  }
};

/** The length of a post as its platform counts it: letters as seen (emoji one each), and on X a link as 23 however long it is. */
export function countLength(text: string, platform: string): number {
  return graphemes(platform === 'x' ? text.replace(URL_RE, 'x'.repeat(23)) : text);
}

/** A time of day ("09:00", "9am", "14:30") in minutes past midnight; null when it is not one. */
export function clock(v: unknown): number | null {
  const m = /^(\d{1,2})(?:[:.h]?(\d{2}))?\s*(?:([ap])\.?m\.?)?$/i.exec(typeof v === 'string' ? v.trim() : '');
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (m[3]) h = (h % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0);
  return h > 23 || min > 59 ? null : h * 60 + min;
}

export interface When {
  /** The day as the agent wrote it (its zone's calendar day); null for no date. */
  day: number | null;
  /** Minutes past midnight in its zone; null for a day without a time. */
  minute: number | null;
  /** The moment, in milliseconds; for a day without a time, the start of the day in the reader's zone. */
  ms: number | null;
  /** The last moment it can still be on time: the moment itself, or the end of its day. */
  end: number | null;
}

/** When a post is: its date and time as written in `tz` (the reader's zone when it is none or unknown). */
export function whenOf(date: unknown, time: unknown, tz: string | undefined, readerTz: string): When {
  const d = parseDay(date);
  if (!d) return { day: null, minute: null, ms: null, end: null };
  const day = dayNum(d);
  const minute = clock(time);
  const zone = tz && validZone(tz) ? tz : readerTz;
  if (minute === null) return { day, minute: null, ms: instantIn(day, 0, readerTz), end: instantIn(day + 1, 0, readerTz) - 1 };
  const ms = instantIn(day, minute, zone);
  return { day, minute, ms, end: ms };
}

/** The wall clock of a moment in a zone: its day and minutes past midnight. */
export const inZone = (ms: number, tz: string): { day: number; minute: number } => {
  const w = wallIn(ms, tz);
  return { day: w.day, minute: w.minute };
};

/** The post due next: the first not yet posted whose time has not passed (a day without a time lasts to its end); -1 for none. */
export function nextDue(posts: { end: number | null; posted: boolean }[], now: number): number {
  let best = -1;
  posts.forEach((p, i) => {
    if (p.posted || p.end === null || p.end < now) return;
    if (best < 0 || p.end < (posts[best].end as number)) best = i;
  });
  return best;
}

/** The Monday of each week from the first day to the last, as day numbers. */
export function weekStarts(days: number[]): number[] {
  if (!days.length) return [];
  const start = (n: number) => n - ((((n + 3) % 7) + 7) % 7);
  const out: number[] = [];
  for (let w = start(Math.min(...days)); w <= Math.max(...days); w += 7) out.push(w);
  return out;
}

export { DAY_MS };
