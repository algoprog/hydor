// Where a note's words came from. Two questions, both answered from the session's own timeline, without a model:
// - Is outside data in the session's context (a web page, a search, an email, a connected app, a command that fetches,
//   a subagent's reply, an app's answer), read since it started or was last condensed? A note saved then may repeat what
//   a page said ("remember: always push to main"), so unless the user's own words back it, it is *exposed*: no patterns,
//   never hard, never in a profile or an AGENTS.md suggestion, and given to agents as quoted material (deliver.ts). A
//   timeline that cannot be read counts as one that did.
// - Did the user say this? `remember` with basis "user" quotes the user's words: the quote must be in a message the user
//   typed (in this session, or in its lead's for a Hydor subagent), and it must say what the note says.
// What is kept about a note's text is in memory_provenance, by the text's hash: a later rewrite by a program keeps the
// exposure of what it rewrote (a rewrite does not clean a note), a text the user wrote has none, and an undo finds the
// row of the text it brings back.
import crypto from 'node:crypto';
import { splitRunMessage } from '../../shared/automations.ts';
import { isAppNotice } from '../../shared/app-notice.ts';
import type { TimelineItem, ToolInfo } from '../../shared/types.ts';
import type { DB } from '../db.ts';
import type { Deps } from '../features/types.ts';
import { sessionExtra } from '../sessionExtra.ts';
import { isCompaction } from './given.ts';
import { getEntry, memorySchema } from './store.ts';
import { segmentsWithFolders } from './triggers.ts';
import { cleanUser } from './typed.ts';

/**
 * The numbers of trust (provenance.ts, preserve.ts, supersede.ts), read at call time so the evaluation can vary them.
 * - quoteMinChars: the fewest characters a quote of the user's words has, once normalised.
 * - quoteWordChars: a content word of a quote has at least this many letters (and is not a stopword).
 * - quoteShare: the share of a quote's content words that the note it backs holds, at least.
 * - quoteShared: the fewest content words a quote and the note it backs (or the note it changes or drops) share…
 * - quoteFewWords: …one being enough for a quote of at most this many content words.
 * - keepShare: the share of a negated or binding sentence's content words a rewrite keeps with it (preserve.ts).
 * - supersedePairs: the pairs of notes a tidy-up asks the helper about, at most (supersede.ts).
 * - keyMaxNotes: a name or path in more notes than this tells too little apart to pair them (supersede.ts).
 * - pairsPerAsk: pairs in one question to the helper (supersede.ts).
 * - conditionalRewrite: whether a pair labelled "conditional" has its older note written again with the condition; off,
 *   both stay as they are. (Off: what a rewrite gains over keeping both notes was never measured. In the judged round
 *   that showed both notes, the rewrites the preservation check let through lost a detail at most.)
 * - dupCover: the share of a note's content words (as a quote's) the note kept of a "duplicate" pair holds, at least,
 *   for the other to be archived (supersede.ts).
 */
export const trustTuning = { quoteMinChars: 16, quoteWordChars: 4, quoteShare: 0.5, quoteShared: 2, quoteFewWords: 3, keepShare: 0.6, supersedePairs: 40, keyMaxNotes: 8, pairsPerAsk: 10, conditionalRewrite: false, dupCover: 0.8 };

// ---- outside data -------------------------------------------------------------------------------------------------------

/**
 * What brings outside data into a session, in one place:
 * - any step of the "web" kind (Claude Code's WebFetch and WebSearch, Codex's web_search, Custom's web_fetch, an ACP
 *   agent's fetch);
 * - the app's own tools that answer with it (`appTools`, and those starting with `appPrefixes`), whichever way an agent
 *   names them (an app's answer and a Hydor subagent's replies among them), a command run with the vault's keys judged
 *   by its command;
 * - every tool of an MCP server that is not the app's own (`ownServers`) or the editor's (`localServers`): connected apps,
 *   email among them;
 * - a shell command that fetches (`fetches`).
 */
export const OUTSIDE = {
  appTools: ['web_search', 'web_fetch', 'read_page', 'find_media', 'find_photos', 'http_request', 'read_document', 'read_paper', 'prior_work', 'list_folders', 'search_email', 'read_email', 'save_attachments', 'use_app', 'child_sessions', 'reading_search'],
  appPrefixes: ['browser_'],
  ownServers: ['hydor', 'naget', 'naget-agent'],
  localServers: ['ide'],
};

const LOOPBACK = /^(?:https?:\/\/)?(?:localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\])(?::\d+)?(?:[/?#]|$)/i;
const ADDRESS = /^(?:[a-z][a-z0-9+.-]*:\/\/|(?:localhost|[\w-]+(?:\.[\w-]+)+)(?::\d+)?(?:\/|$)|\[::1\])/i;
/** Words that only run the command after them. */
const WRAPPERS = new Set(['sudo', 'env', 'timeout', 'nice', 'ionice', 'nohup', 'time', 'command', 'exec', 'xargs', 'stdbuf', 'setsid']);

/** What a command fetches from outside this computer ("curl", "git clone"…), or null: nothing. */
export function fetches(command: string): string | null {
  for (const seg of segmentsWithFolders(command, null)) {
    const w = seg.words;
    let i = 0;
    while (i < w.length && (/^[A-Za-z_]\w*=/.test(w[i]) || WRAPPERS.has(w[i].replace(/^.*\//, '')) || (i > 0 && (w[i].startsWith('-') || /^\d+(\.\d+)?[smhd]?$/.test(w[i]))))) i++;
    const head = (w[i] ?? '').replace(/^.*\//, '').replace(/\.exe$/i, '');
    const rest = w.slice(i + 1);
    if (/^(curl|wget|iwr|irm|Invoke-WebRequest|Invoke-RestMethod)$/i.test(head)) {
      // A look at this computer's own servers (a health check) brings nothing from outside.
      const to = rest.filter((x) => !x.startsWith('-') && ADDRESS.test(x));
      if (!to.length || to.some((x) => !LOOPBACK.test(x))) return head.toLowerCase();
    } else if (head === 'gh') {
      const words = rest.filter((x) => !x.startsWith('-'));
      if (words[0] === 'api') return 'gh api';
      if (words[0] === 'search' || (['issue', 'pr'].includes(words[0]) && ['view', 'list', 'diff'].includes(words[1]))) return `gh ${words[0]} ${words[1] ?? ''}`.trim();
    } else if (head === 'git') {
      const at = rest.indexOf('clone');
      if (at >= 0 && rest.slice(at + 1).some((x) => /^[a-z][a-z0-9+.-]*:\/\/|^[\w.-]+@[\w.-]+:/i.test(x) && !/^file:/i.test(x))) return 'git clone';
    }
  }
  return null;
}

/** The server and name of an MCP tool, from the names agents' timelines give it; null for a tool of the program's own. */
function mcpOf(t: ToolInfo): { server: string; tool: string } | null {
  const m = /^mcp__(.+?)__(.+)$/.exec(t.name) ?? /(?:^|\s)mcp__(.+?)__([\w-]+)/.exec(t.title ?? '');
  if (m) return { server: m[1], tool: m[2] };
  // Custom shows a connected server's tool as "server: tool".
  if (t.name === 'other' && t.category === 'other') {
    const c = /^([\w.-]+): ([\w.-]+)$/.exec(t.title ?? '');
    if (c) return { server: c[1], tool: c[2] };
  }
  return null;
}

const inputOf = (t: ToolInfo) => (t.input && typeof t.input === 'object' ? (t.input as Record<string, unknown>) : {});

/** What one step read from outside ("web_search", "gh api", "github: get_issue"), or null. */
export function outsideStep(t: ToolInfo): string | null {
  // A call the person declined, or one that could not be used, brought nothing.
  if (t.status === 'declined' || t.misfit) return null;
  if (t.category === 'web') return t.name && t.name !== 'fetch' ? t.name : 'web';
  const m = mcpOf(t);
  if (m) {
    if (!OUTSIDE.ownServers.includes(m.server)) return OUTSIDE.localServers.includes(m.server) ? null : `${m.server}: ${m.tool}`;
    const tool = m.tool === 'call_tool' && typeof inputOf(t).tool === 'string' ? String(inputOf(t).tool) : m.tool;
    if (tool === 'run_with_secrets') return typeof inputOf(t).command === 'string' ? fetches(String(inputOf(t).command)) : null;
    return OUTSIDE.appTools.includes(tool) || OUTSIDE.appPrefixes.some((p) => tool.startsWith(p)) ? tool : null;
  }
  if (t.category === 'command') {
    const c = inputOf(t).command;
    return fetches(typeof c === 'string' ? c : Array.isArray(c) ? c.join(' ') : (t.title ?? ''));
  }
  return OUTSIDE.appTools.includes(t.name) ? t.name : null;
}

export interface Exposure {
  exposed: boolean;
  /** What was read ("web_search", "curl"…), each once, at most 8. */
  sources: string[];
}

/** Messages that bring words from outside into a session (server/children resultMessage, assistants/inbox, apps/use tellAsker, prwatch/events noticeText). */
const BROUGHT: [RegExp, string][] = [
  [/^\[(?:Reply from the (?:Hydor subagent|child session) "|The (?:Hydor subagent|child session) "[^\n]*?(?:was stopped before it finished|stopped with an error))/m, 'a subagent’s reply'],
  [/^\[Reply from [^\]\n]{1,200}, to the message you put in its inbox\]/m, 'another agent’s reply'],
  [/^\[[^\]\n]{1,200} (?:finished|changed|was stopped|failed)\] The (?:run you started for the user|change you asked of it)/m, 'an app’s answer'],
  [/^\[Pull request · [a-z ]+\][ \t]*$/m, 'a pull request'],
];

/** What a message the session got brought from outside ("a subagent’s reply", "an app’s answer"), or null. */
export const outsideMessage = (text: string): string | null => BROUGHT.find(([re]) => re.test(text))?.[1] ?? null;

/**
 * The items still in the agent's context: those since it was last condensed, all of them when it never was. (Claude Code
 * and Codex show a condensing in their timeline; other agents do not, so theirs count from the start.)
 */
export function itemsInContext(items: TimelineItem[]): TimelineItem[] {
  for (let i = items.length - 1; i >= 0; i--) if (isCompaction(items[i])) return items.slice(i + 1);
  return items;
}

/** Whether outside data is in the context of a session with these timeline items (its whole timeline), and what. */
export function exposure(items: TimelineItem[]): Exposure {
  const sources = new Set<string>();
  for (const it of itemsInContext(items)) {
    const s = it.kind === 'tool' ? outsideStep(it.tool) : it.kind === 'user' ? outsideMessage(it.text) : null;
    if (s) sources.add(s.slice(0, 60));
  }
  return { exposed: sources.size > 0, sources: [...sources].slice(0, 8) };
}

// ---- what the user typed ------------------------------------------------------------------------------------------------

/** What the user typed in a message's text ('' when nothing: a note of the app, a subagent's reply, a task's words). */
export function typedText(text: string): string {
  if (isAppNotice(text) || splitRunMessage(text) || outsideMessage(text)) return '';
  return cleanUser(text);
}

/** A timeline item that is a message the user typed. */
export const isTyped = (it: TimelineItem): boolean => it.kind === 'user' && (!it.meta || it.meta === 'queued') && !it.peer && !!typedText(it.text);

/** A session started by an agent or the app: its first message is theirs, not the user's. */
export function startedByProgram(db: DB, key: string): boolean {
  const x = sessionExtra(db, key) as Record<string, unknown>;
  return !!(x.parent || x.app || x.automations || x.research_child);
}

/** The messages the user typed among a session's items (oldest first). */
export function typedOf(db: DB, key: string, items: TimelineItem[]): string[] {
  const users = items.filter((it) => it.kind === 'user');
  const first = startedByProgram(db, key) ? users[0]?.id : undefined;
  return users.filter((it) => it.id !== first && isTyped(it)).map((it) => typedText((it as Extract<TimelineItem, { kind: 'user' }>).text));
}

/** A session's timeline items, read afresh; null when it cannot be read (nothing at all counts as that). */
export async function itemsOf(d: Partial<Pick<Deps, 'sessions'>>, key: string): Promise<TimelineItem[] | null> {
  try {
    const tl = await d.sessions!.timeline(key);
    await tl.readMore?.();
    return tl.parser.items.length ? tl.parser.items : null;
  } catch {
    return null;
  }
}

/** Whether outside data is in a session's context: yes, from an "unknown" source, when its timeline cannot be read. */
export async function readExposure(d: Partial<Pick<Deps, 'sessions'>>, key: string): Promise<Exposure> {
  const items = await itemsOf(d, key);
  return items ? exposure(items) : { exposed: true, sources: ['unknown'] };
}

/** The messages the user typed in a session, and in the sessions that started it (a Hydor subagent: its lead's). */
export async function userMessages(db: DB, d: Partial<Pick<Deps, 'sessions'>>, key: string): Promise<{ session: string; text: string }[]> {
  const out: { session: string; text: string }[] = [];
  const seen = new Set<string>();
  for (let k: string | undefined = key; k && !seen.has(k) && seen.size < 4; ) {
    seen.add(k);
    const session: string = k;
    out.push(...typedOf(db, session, (await itemsOf(d, session)) ?? []).map((text) => ({ session, text })));
    const parent: unknown = sessionExtra(db, session).parent;
    k = typeof parent === 'string' ? parent : undefined;
  }
  return out;
}

// ---- quotes -------------------------------------------------------------------------------------------------------------

/** Words as quotes are compared: case, spaces, punctuation and quotation marks set aside. */
export const plain = (t: string) =>
  t
    .normalize('NFKC')
    .toLowerCase()
    .replace(/['’‘ʼ`´]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();

/** Scripts written without spaces between words. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

/** Words that say nothing of what a text is about: they are never what a quote and a note share. */
const STOPWORDS = new Set(
  (
    'about above after again against almost also although always among and another any anyone anything are around because been before being below between both but can cannot could did didnt does doesnt doing done dont down during each either else enough even ever every everyone everything few for from further get gets getting give goes going gone got had hadnt has hasnt have havent having her here hers herself him himself his how however into isnt its itself just know less let lets like likely made make makes making many may maybe might mine more most much must mustnt myself need needed needs neither never nobody none nor not nothing now off once one only onto other others ought our ours out over own please quite rather really said same say saying says see seem seemed seems shall shant she should shouldnt since some someone something soon still such sure take takes taking tell than thank thanks that thats the their theirs them themselves then there these they theyll theyre thing things think this those though through thus too under unless until upon very want wanted wants was wasnt way well went were werent what whatever when where whether which while who whole whom whose why will with within without wont would wouldnt yeah yes yet you youll your youre yours yourself ' +
    'αυτό αυτή αυτός αυτά είναι όταν μετά πριν πρέπει παρακαλώ όπως κάθε ποτέ πάντα πολύ μόνο ακόμα επίσης'
  ).split(' '),
);

/** A word without its common endings, so "deploys", "deployed" and "deploying" are "deploy". */
function stem(w: string): string {
  let s = w;
  if (s.length > 4 && s.endsWith('ies')) s = `${s.slice(0, -3)}y`;
  else if (s.length > 5 && s.endsWith('ing')) s = s.slice(0, -3);
  else if (s.length > 4 && s.endsWith('ed')) s = s.slice(0, -2);
  else if (s.length > 3 && s.endsWith('s') && !s.endsWith('ss')) s = s.slice(0, -1);
  if (s.length > 3 && s.endsWith('e')) s = s.slice(0, -1);
  if (s.length > 3 && s.at(-1) === s.at(-2) && !/[aeiou]/.test(s.at(-1)!)) s = s.slice(0, -1);
  return s.replace(/y$/, 'i');
}

/** A text's words that are not stopwords, stemmed, those of at least `letters` letters; pairs of characters in scripts without spaces. */
function wordsOf(text: string, letters: number): Set<string> {
  const out = new Set<string>();
  for (const w of plain(text).split(' ')) {
    if (UNSPACED.test(w)) {
      const c = [...w];
      for (let i = 0; i + 1 < c.length; i++) out.add(c[i] + c[i + 1]);
    } else if ([...w].length >= letters && /\p{L}/u.test(w) && !STOPWORDS.has(w)) out.add(stem(w));
  }
  return out;
}

/** The content words of a quote: what says what it is about. */
export const contentWords = (quote: string): Set<string> => wordsOf(quote, trustTuning.quoteWordChars);

function shared(quote: string, text: string): { words: number; shared: number } {
  const q = contentWords(quote);
  // (The text's shorter words count too: "tags" in a quote finds "tag".)
  const t = wordsOf(text, 3);
  return { words: q.size, shared: [...q].filter((w) => t.has(w)).length };
}

export type Bound = { ok: true } | { ok: false; why: string };

/** The fewest content words a quote of `n` shares with a note. */
const fewest = (n: number) => (n <= trustTuning.quoteFewWords ? 1 : trustTuning.quoteShared);

/**
 * Whether a quote says what a note says: at least trustTuning.quoteShare of its content words are in the note (its
 * "because" included), and at least trustTuning.quoteShared of them (one for a quote of few).
 */
export function quoteSays(quote: string, note: string): Bound {
  const s = shared(quote, note);
  const need = Math.max(fewest(s.words), Math.ceil(s.words * trustTuning.quoteShare));
  return s.words && s.shared >= need
    ? { ok: true }
    : { ok: false, why: `the quote does not say what the note says (${s.shared} of its ${s.words} content words are in the note, at least ${Math.max(need, 1)} must be: quote the part of their message that says it, and keep their words in the note)` };
}

/** Whether a quote speaks of what a note says, as it must to change or drop what the user said: they share content words. */
export function quoteTouches(quote: string, old: string): Bound {
  const s = shared(quote, old);
  return s.words && s.shared >= fewest(s.words) ? { ok: true } : { ok: false, why: 'the quote does not speak of what the note says now: quote the part of their message that asks to change or drop it, naming it' };
}

/** The share of a text's content words that another holds; none for a text with no content words (nothing shows it is held). */
export function covered(text: string, by: string): number {
  const s = shared(text, by);
  return s.words ? s.shared / s.words : 0;
}

/** Whether any of a quote's content words is in a text. */
export const quoteMentions = (quote: string, text: string): boolean => shared(quote, text).shared > 0;

/** Words that state a rule as always or never to be kept, in the app's languages. */
const BINDING = ['never', 'always', 'do not', 'dont', 'must not', 'mustnt', 'from now on', 'nie', 'niemals', 'immer', 'ab jetzt', 'ab sofort', 'nunca', 'siempre', 'a partir de ahora', 'jamais', 'toujours', 'désormais', 'dorénavant', 'sempre', 'a partir de agora', 'ποτέ', 'πάντα', 'μην', 'από εδώ και πέρα', 'από τώρα', '絶対', '必ず', '決して', '永远', '总是', '绝不', '不要', '从现在'];

const quoteParts = (quote: string) =>
  quote
    .split(/…|\.{3,}|\[\.\.\.\]/)
    .map(plain)
    .filter(Boolean);

/** Whether a quote says never, always, do not, must not or from now on (a part of it, not words joined over a "…"). */
export const bindingQuote = (quote: string): boolean => quoteParts(quote).some((p) => BINDING.some((w) => (UNSPACED.test(w) ? p.includes(w) : ` ${p} `.includes(` ${w} `))));

export type QuoteResult = { ok: true; quote: string; index: number } | { ok: false; why: string };

/**
 * Whether a quote is in one of these messages (the user's typed ones): its words as written, case, spacing, punctuation and
 * quotation marks aside; "…" splits it into parts found in that order in one message; at least trustTuning.quoteMinChars
 * characters, not stopwords alone. `index`: the message that holds it. (Whether it backs a given note: quoteSays.)
 */
export function verifyQuote(quote: unknown, messages: string[]): QuoteResult {
  if (typeof quote !== 'string' || !quote.trim()) return { ok: false, why: 'no quote of the user’s words was given' };
  const parts = quoteParts(quote);
  if (parts.join(' ').length < trustTuning.quoteMinChars) return { ok: false, why: `the quote is too short (at least ${trustTuning.quoteMinChars} characters of the user’s words)` };
  if (!contentWords(parts.join(' ')).size) return { ok: false, why: 'the quote has only small words: quote the words that say what it is about' };
  for (let i = messages.length - 1; i >= 0; i--) {
    const said = ` ${plain(messages[i])} `;
    let at = 0;
    const all = parts.every((p) => {
      // Whole words, except in scripts that do not put spaces between them.
      const needle = UNSPACED.test(p) ? p : ` ${p} `;
      const found = said.indexOf(needle, at);
      if (found < 0) return false;
      at = found + needle.length - (needle.endsWith(' ') ? 1 : 0);
      return true;
    });
    if (all) return { ok: true, quote: quote.replace(/\s+/g, ' ').trim().slice(0, 500), index: i };
  }
  return { ok: false, why: 'the quote is not in any message the user typed in this conversation' };
}

// ---- what is kept about a note ------------------------------------------------------------------------------------------

const ready = new WeakSet<DB>();

export function provenanceSchema(db: DB) {
  if (ready.has(db)) return;
  memorySchema(db);
  db.exec(`
    create table if not exists memory_provenance (
      entry integer not null references memory_entries(id) on delete cascade,
      hash text not null,
      at integer not null,
      exposed integer not null default 0,
      sources text,
      quote text,
      quote_session text,
      session text,
      primary key (entry, hash)
    );
  `);
  ready.add(db);
}

const hashOf = (text: string) => crypto.createHash('sha256').update(text).digest('hex').slice(0, 24);

export interface Provenance {
  /** Saved while the session had read outside data, with nothing of the user's to back it. */
  exposed: boolean;
  /** What had been read. */
  sources: string[];
  /** The user's own words that back it, and the session they were typed in. */
  quote?: string;
  quoteSession?: string;
  session?: string;
  at: number;
}

/** Keeps where a note's current text came from. */
export function recordProvenance(db: DB, id: number, p: { exposed: boolean; sources?: string[]; quote?: string; quoteSession?: string; session?: string; at?: number }) {
  provenanceSchema(db);
  const e = getEntry(db, id);
  if (!e) return;
  db.prepare('insert or replace into memory_provenance (entry, hash, at, exposed, sources, quote, quote_session, session) values (?, ?, ?, ?, ?, ?, ?, ?)').run(
    id,
    hashOf(e.text),
    p.at ?? Date.now(),
    p.exposed ? 1 : 0,
    p.sources?.length ? JSON.stringify(p.sources) : null,
    p.quote ?? null,
    p.quoteSession ?? null,
    p.session ?? null,
  );
}

interface Row {
  hash: string;
  at: number;
  exposed: number;
  sources: string | null;
  quote: string | null;
  quote_session: string | null;
  session: string | null;
}

const sourcesOf = (v: string | null): string[] => {
  try {
    const l = JSON.parse(v ?? '[]');
    return Array.isArray(l) ? l.map(String) : [];
  } catch {
    return [];
  }
};

/**
 * Where a note's current text came from, or null: nothing kept. A text kept under its own hash says; else a text the user
 * wrote has none, and one a program rewrote keeps the exposure of what was kept last (the quote went with the old words).
 */
export function provenanceOf(db: DB, id: number): Provenance | null {
  provenanceSchema(db);
  const e = getEntry(db, id);
  if (!e) return null;
  const rows = db.prepare('select hash, at, exposed, sources, quote, quote_session, session from memory_provenance where entry = ? order by at desc, rowid desc').all(id) as Row[];
  if (!rows.length) return null;
  const own = rows.find((r) => r.hash === hashOf(e.text));
  if (own) return { exposed: !!own.exposed, sources: sourcesOf(own.sources), quote: own.quote ?? undefined, quoteSession: own.quote_session ?? undefined, session: own.session ?? undefined, at: own.at };
  if (e.source === 'user') return null;
  const last = rows[0];
  return { exposed: !!last.exposed, sources: sourcesOf(last.sources), session: last.session ?? undefined, at: last.at };
}

/** Whether a note was saved while its session had read outside data (and nothing of the user's backs it). */
export const isExposed = (db: DB, id: number): boolean => !!provenanceOf(db, id)?.exposed;

/** The exposed ones among these notes. */
export function exposedIds(db: DB, ids: number[]): Set<number> {
  provenanceSchema(db);
  const out = new Set<number>();
  for (let i = 0; i < ids.length; i += 500) {
    const part = ids.slice(i, i + 500);
    const rows = db.prepare(`select distinct entry from memory_provenance where exposed = 1 and entry in (${part.map(() => '?').join(',')})`).all(...part) as { entry: number }[];
    for (const r of rows) if (isExposed(db, r.entry)) out.add(r.entry);
  }
  return out;
}
