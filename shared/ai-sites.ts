// The AI chat sites Hydor knows (ChatGPT, Claude, Gemini): their adapters (catalog/ai-sites/, data only), which page is
// which site and conversation, and the block that Add what Hydor knows puts into a message box. Shared by the server and
// the Browser page.
import { safeAiSelector } from './ai-selector.ts';

export type AiRole = 'user' | 'assistant';

export interface AiTurn {
  role: AiRole;
  selector: string;
  text?: string[];
  id?: string;
}

export interface AiLayout {
  name: string;
  verified: boolean;
  turns: AiTurn[];
}

export interface AiAdapter {
  id: string;
  name: string;
  version: number;
  verified: boolean;
  checked: string;
  note?: string;
  /** The first host names the site's switches (browser.site-memory). */
  hosts: string[];
  conversation: string;
  box: string[];
  temporary: { url: string[]; selectors: string[] };
  answering: string[];
  layouts: AiLayout[];
  drop?: string[];
  titleSuffix?: string[];
}

/** The sites that ship with the app. A newer copy of one is fetched from the repository; a new site comes with a release. */
export const AI_SITE_IDS = ['chatgpt', 'claude', 'gemini'] as const;

const regexOk = (x: string) => {
  try {
    new RegExp(x);
    return true;
  } catch {
    return false;
  }
};

/**
 * What is wrong with an adapter, if anything: the rules the app relies on (catalog/ai-sites/schema.json says the shape, and
 * scripts/check-catalog.mjs checks the same). A copy fetched from the repository passes this before it is used.
 */
export function adapterProblems(x: unknown): string[] {
  const a = x as AiAdapter;
  const out: string[] = [];
  const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
  if (!obj(a)) return ['not an object'];
  const str = (v: unknown, max: number) => typeof v === 'string' && v.length > 0 && v.length <= max;
  if (!str(a.id, 31) || !/^[a-z][a-z0-9-]+$/.test(a.id)) out.push('id: a lower-case id');
  if (!str(a.name, 40)) out.push('name: missing');
  if (!Number.isInteger(a.version)) out.push('version: a whole number');
  if (typeof a.verified !== 'boolean') out.push('verified: true or false');
  if (!str(a.checked, 10)) out.push('checked: a date');
  if (!Array.isArray(a.hosts) || !a.hosts.length || a.hosts.length > 6 || !a.hosts.every((h) => str(h, 100) && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h))) out.push('hosts: a list of host names');
  if (!str(a.conversation, 200) || !regexOk(a.conversation)) out.push('conversation: a regular expression');
  const selectors = (v: unknown, at: string, max: number) => {
    if (!Array.isArray(v) || v.length > max) return void out.push(`${at}: a list of at most ${max} selectors`);
    for (const s of v) {
      if (!safeAiSelector(s)) out.push(`${at}: "${s}" is not a selector of the subset`);
      // Nothing is ever sent for the person: an adapter has no way to point at a send button.
      else if (/send|submit/i.test(s)) out.push(`${at}: "${s}" may point at a send button`);
    }
  };
  selectors(a.box, 'box', 8);
  if (Array.isArray(a.box) && a.box.some((s) => typeof s === 'string' && /(^|[\s>])button\b/i.test(s))) out.push('box: a button is not a message box');
  if (!obj(a.temporary) || !Array.isArray(a.temporary.url) || !a.temporary.url.every((u) => str(u, 200) && regexOk(u as string))) out.push('temporary.url: a list of regular expressions');
  else selectors(a.temporary.selectors, 'temporary.selectors', 8);
  selectors(a.answering, 'answering', 8);
  if (a.drop !== undefined) selectors(a.drop, 'drop', 12);
  if (a.titleSuffix !== undefined && (!Array.isArray(a.titleSuffix) || !a.titleSuffix.every((s) => str(s, 60)))) out.push('titleSuffix: a list of endings');
  if (!Array.isArray(a.layouts) || !a.layouts.length || a.layouts.length > 6) out.push('layouts: one to six');
  else
    a.layouts.forEach((l, i) => {
      if (!obj(l) || !str(l.name, 40) || typeof l.verified !== 'boolean' || !Array.isArray(l.turns) || !l.turns.length || l.turns.length > 8) return void out.push(`layouts[${i}]: a name, verified and turns`);
      l.turns.forEach((t: AiTurn, j: number) => {
        const at = `layouts[${i}].turns[${j}]`;
        if (t.role !== 'user' && t.role !== 'assistant') out.push(`${at}.role: user or assistant`);
        selectors([t.selector], `${at}.selector`, 1);
        if (t.text !== undefined) selectors(t.text, `${at}.text`, 6);
        if (t.id !== undefined && !/^[A-Za-z][A-Za-z0-9-]{0,40}$/.test(t.id)) out.push(`${at}.id: an attribute name`);
      });
    });
  return out;
}

const parsed = (url: string): URL | null => {
  try {
    return new URL(url);
  } catch {
    return null;
  }
};

/** The adapter of the site an address is on (https only). */
export function adapterFor<T extends { hosts: string[] }>(adapters: T[], url: string): T | null {
  const u = parsed(url);
  if (!u || u.protocol !== 'https:') return null;
  const host = u.hostname.replace(/^www\./, '');
  return adapters.find((a) => a.hosts.includes(host)) ?? null;
}

/** The conversation an address shows, by its id; null for any other page of the site (a new chat, settings, a shared copy). */
export function conversationOf(adapter: Pick<AiAdapter, 'conversation'>, url: string): string | null {
  const u = parsed(url);
  if (!u) return null;
  const m = new RegExp(adapter.conversation).exec(u.pathname);
  return m?.[1] ?? null;
}

/** An address a temporary (incognito) chat has. */
export const temporaryUrl = (adapter: Pick<AiAdapter, 'temporary'>, url: string) => adapter.temporary.url.some((r) => new RegExp(r).test(url));

// ---- what the Browser page is told ---------------------------------------------------------------------------------

/** Why a site's chats are not being read, when they are not. */
export interface AiSiteHealth {
  /** Keep is stopped for the site: its reader found no messages three times in a row on a page with a message box. */
  stopped: boolean;
  /** The last thing that went wrong, if anything did since the last good read. */
  reason?: 'no-messages' | 'no-box';
  at?: number;
}

export interface AiSiteStatus {
  id: string;
  name: string;
  /** The host the switches are kept under. */
  host: string;
  hosts: string[];
  version: number;
  verified: boolean;
  keep: boolean;
  give: boolean;
  health: AiSiteHealth;
  /** What Copy details puts on the clipboard: the adapter and what failed, no address, id or word of any chat. */
  details: string;
}

export interface AiSitesStatus {
  sites: AiSiteStatus[];
  /** The most characters Add what Hydor knows may put into a box. */
  blockMax: number;
  /** How many AI chats are kept. */
  chats: number;
}

export const AI_BLOCK_DEFAULT = 1200;
export const AI_BLOCK_MIN = 200;
export const AI_BLOCK_MAX = 4000;

// ---- Add what Hydor knows -----------------------------------------------------------------------------------------

export interface GiveLine {
  /** A note's id, or a negative number for a line of the profile. */
  id: number;
  kind: 'profile' | 'note';
  text: string;
  /** "Your profile", "Notes" (about you) or the project's name. */
  place: string;
  ticked: boolean;
}

export interface GivePreview {
  site: { id: string; name: string; host: string };
  /** The box was empty: nothing to match against yet. */
  empty: boolean;
  items: GiveLine[];
  /** The projects whose notes can be picked, and the one these include (none by default). */
  projects: { key: string; name: string }[];
  project?: string;
  max: number;
}

export type GiveResult = { ok: true } | { ok: false; text: string; why: 'no-box' | 'mismatch' | 'dialog' };

export const GIVE_HEADER = 'Context about me, from Hydor (edit or delete before sending):';
/** How many ticked at first. */
export const GIVE_TICKED = 5;

/** A line of the block: one line, no list marker of its own. */
export const giveLine = (text: string) => text.replace(/\s+/g, ' ').replace(/^\s*[-*•]\s+/, '').trim();

/** The block as it will go in: the header and a line for each, as many whole lines as fit in `max` characters. Empty when none does. */
export function composeBlock(lines: string[], max: number): string {
  let out = GIVE_HEADER;
  let n = 0;
  for (const raw of lines) {
    const line = giveLine(raw);
    if (!line || out.length + 3 + line.length > max) continue;
    out += `\n- ${line}`;
    n++;
  }
  return n ? out : '';
}
