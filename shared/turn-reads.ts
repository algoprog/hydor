// What a turn read, as the Sources line under its reply shows it next to what the reply cites (shared/citations.ts):
// the pages and documents the agent's reading tools opened (read_page, WebFetch, read_document, knowledge_read,
// browser_read, wiki_read), once each, and which of them the reply does not cite. The tools are told apart by their name
// after the server's ("mcp__hydor__read_page", "hydor: read_page", "hydor.read_page" are all read_page), so Claude Code,
// Codex and the ACP agents are read alike. Pure: no page state, so a test can run it.
import type { ToolInfo } from './types.ts';
import { siteOfUrl } from './citations.ts';
import { parsePage } from './search.ts';

export interface ReadSource {
  /** What makes two reads one: a page's address without its fragment, or a document's path. */
  key: string;
  kind: 'page' | 'document';
  /** The page's address. */
  url?: string;
  /** The document's path, as the agent gave it (or the reference a knowledge base gave it). */
  path?: string;
  /** The page's title, or the document's file name. */
  title: string;
  /** A page's site, or the folder a document is in. */
  where: string;
}

/** A tool's own name: after the server's ("mcp__hydor__read_page", "hydor: read_page", "hydor.read_page"), in lower case. */
export function bareToolName(name: string): string {
  return name.replace(/^.*(?:__|[.:]\s*)/, '').trim().toLowerCase();
}

/** The tools that read a page by its address (input.url). */
const PAGE_TOOLS = new Set(['read_page', 'web_fetch', 'webfetch', 'fetch']);
/** The tools that read a document by its path (input.path, or a knowledge base's reference). */
const DOCUMENT_TOOLS = new Set(['read_document', 'knowledge_read', 'wiki_read']);

/** Whether a tool is one that reads a page or a document. */
export function isReadingTool(name: string): boolean {
  const n = bareToolName(name);
  return PAGE_TOOLS.has(n) || DOCUMENT_TOOLS.has(n) || n === 'browser_read';
}

/** A page's address as one page: no fragment, no www, no trailing slash, http as https, the host in lower case. */
export function pageKey(url: string): string {
  try {
    const u = new URL(url.trim());
    u.hash = '';
    const path = u.pathname.replace(/\/+$/, '');
    return `${u.hostname.replace(/^www\./i, '').toLowerCase()}${path}${u.search}`;
  } catch {
    return url.trim().replace(/#.*$/, '').replace(/\/+$/, '');
  }
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const inputOf = (t: ToolInfo): Record<string, unknown> => {
  const i = t.input;
  if (i && typeof i === 'object') return i as Record<string, unknown>;
  if (typeof i === 'string') {
    try {
      const o = JSON.parse(i);
      if (o && typeof o === 'object') return o as Record<string, unknown>;
    } catch {
      /* not JSON */
    }
  }
  return {};
};
const HTTP = /^https?:\/\/\S+$/i;

/** A page's title from what the tool gave back ("Page: Title" then its address, as read_page writes it), when it did. */
function titleOf(t: ToolInfo, url: string): string {
  const p = parsePage(t.output);
  if (p && p.title && pageKey(p.url) === pageKey(url)) return p.title;
  return '';
}

const baseName = (p: string) => p.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || p;
const folderOf = (p: string) => {
  const parts = p.replace(/[\\/]+$/, '').split(/[\\/]/);
  return parts.length > 1 ? parts.slice(0, -1).join('/') || '/' : '';
};

/** What one step read, when it is a reading step that got something: its page or its document; null otherwise. */
export function readOf(t: ToolInfo): ReadSource | null {
  // A step that failed or was refused read nothing.
  if (t.status === 'error' || t.status === 'declined' || t.status === 'interrupted' || t.error || t.misfit) return null;
  const n = bareToolName(t.name);
  const i = inputOf(t);
  if (PAGE_TOOLS.has(n)) {
    const url = str(i.url) ?? str(i.uri);
    if (!url || !HTTP.test(url)) return null;
    return { key: pageKey(url), kind: 'page', url, title: titleOf(t, url), where: siteOfUrl(url) };
  }
  if (n === 'browser_read') {
    // The open page isn't in the call: only in what it said ("Page: "Title" at https://…" or read_page's own header).
    const m = /Page: "(.*)" at (https?:\/\/\S+)/.exec(t.output ?? '');
    if (m) return { key: pageKey(m[2]), kind: 'page', url: m[2], title: m[1].trim(), where: siteOfUrl(m[2]) };
    const p = parsePage(t.output);
    if (p && HTTP.test(p.url)) return { key: pageKey(p.url), kind: 'page', url: p.url, title: p.title, where: siteOfUrl(p.url) };
    return null;
  }
  if (DOCUMENT_TOOLS.has(n)) {
    let path = str(i.path) ?? str(i.file);
    // knowledge_read by a passage's reference gives the document's path in its first line: "Title (path), passages …".
    if (!path && t.output) path = /^.*\((\/[^()\n]+|[A-Za-z]:[\\/][^()\n]+|[^()\n]+\.[A-Za-z0-9]{1,6})\), passages /.exec(t.output)?.[1];
    if (!path) return null;
    if (HTTP.test(path)) return { key: pageKey(path), kind: 'page', url: path, title: '', where: siteOfUrl(path) };
    return { key: `file:${path}`, kind: 'document', path, title: baseName(path), where: folderOf(path) };
  }
  return null;
}

/** Everything a set of steps read, once each (the first read of a page or a document gives its title), in the order read. */
export function readSources(tools: Iterable<ToolInfo>): ReadSource[] {
  const out = new Map<string, ReadSource>();
  for (const t of tools) {
    const r = readOf(t);
    if (!r) continue;
    const had = out.get(r.key);
    if (!had) out.set(r.key, r);
    else if (!had.title && r.title) had.title = r.title;
  }
  return [...out.values()];
}

export interface ReadSplit {
  /** Every page and document read. */
  total: number;
  /** How many of them the reply cites. */
  cited: number;
  /** The ones it does not, in the order read. */
  uncited: ReadSource[];
}

/**
 * Which of the reads a reply cites. A page is cited when the reply's sources (or those cited elsewhere in the same turn)
 * have its address; a document when the reply names it (its path or its file name), as the knowledge bases' passages are
 * cited ("[leave.md, page 2]").
 */
export function splitReads(reads: ReadSource[], o: { urls?: Iterable<string>; text?: string } = {}): ReadSplit {
  const urls = new Set([...(o.urls ?? [])].map(pageKey));
  const text = o.text ?? '';
  const uncited: ReadSource[] = [];
  for (const r of reads) {
    const cited = r.kind === 'page' ? urls.has(r.key) : !!text && (text.includes(r.path!) || (r.title.length >= 4 && text.includes(r.title)));
    if (!cited) uncited.push(r);
  }
  return { total: reads.length, cited: reads.length - uncited.length, uncited };
}

/** The fewest pages read, none of them cited, for the line to say so. */
export const NONE_CITED_FROM = 3;

/** What the Sources line says of the reads, from how many the reply cites in its own list. */
export type ReadsLine =
  /** " · 8 more read": after the sources it lists. */
  | { kind: 'more'; count: number }
  /** "Read 9 pages · none cited": the reply cites none. */
  | { kind: 'none'; count: number; pages: number; documents: number }
  | null;

export function readsLine(split: ReadSplit, listed: number): ReadsLine {
  if (!split.uncited.length) return null;
  if (listed > 0) return { kind: 'more', count: split.uncited.length };
  if (split.cited === 0 && split.total >= NONE_CITED_FROM) {
    const pages = split.uncited.filter((r) => r.kind === 'page').length;
    return { kind: 'none', count: split.total, pages, documents: split.total - pages };
  }
  return null;
}

/** "Read 9 pages", "Read 4 documents", "Read 5 pages and documents". */
export function readWords(l: Extract<ReadsLine, { kind: 'none' }>): string {
  return l.documents === 0 ? `Read ${l.count} pages` : l.pages === 0 ? `Read ${l.count} documents` : `Read ${l.count} pages and documents`;
}
