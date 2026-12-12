// Pull requests and issues shown as chips in messages: how a link or a `#123` is told from the text around it. The page
// and the server both read it, so what the page asks about is what the server will answer (server/pullrequests.ts
// `linkChips`, the page's web/src/lib/chips.ts).

/** What the server knows of a pull request or issue: no more than a chip shows. */
export interface LinkChip {
  kind: 'pr' | 'issue';
  provider: 'github' | 'gitea';
  /** Where it opens: the page on its host. */
  url: string;
  /** The repository on the host, "owner/name". */
  repo: string;
  number: number;
  title: string;
  /** An issue is open or closed; a pull request is also a draft or merged. */
  state: 'open' | 'draft' | 'merged' | 'closed';
  /** A pull request's checks, when the host reports them. */
  checks?: 'pending' | 'success' | 'failure';
}

/** The most addresses and references one request asks about. */
export const CHIP_LIMIT = 40;

export interface IssueUrl {
  /** The host's web address, "https://github.com". */
  web: string;
  owner: string;
  repo: string;
  number: number;
  /** `pull` for a pull request's address (GitHub's /pull/, Gitea's /pulls/), `issue` for an issue's. */
  kind: 'pull' | 'issue';
}

/** A pull request's or issue's address on a host: `https://github.com/owner/repo/pull/12`, `…/issues/7`. */
export function parseIssueUrl(url: string): IssueUrl | null {
  const m = /^(https?:\/\/[^\s/?#]+(?:\/[^\s?#]*?)?)\/([^/\s?#]+)\/([^/\s?#]+)\/(pull|pulls|issues)\/(\d{1,7})(?:[/?#]\S*)?$/.exec(url.trim());
  if (!m) return null;
  return { web: m[1], owner: m[2], repo: m[3], number: Number(m[5]), kind: m[4] === 'issues' ? 'issue' : 'pull' };
}

/** `#123` or `owner/repo#123`, as written. */
export interface IssueRef {
  repo?: string;
  number: number;
}

export function parseIssueRef(s: string): IssueRef | null {
  const m = /^(?:([\w.-]+\/[\w.-]+))?#(\d{1,6})$/.exec(s.trim());
  return m ? { repo: m[1], number: Number(m[2]) } : null;
}

/** A `#123` in running text: not inside a word, an address or an entity (`&#123;`), and not part of a longer word after it. */
export const ISSUE_REF_RE = /(?<![\w&/#.-])(?:[\w.-]+\/[\w.-]+)?#\d{1,6}(?![\w-])/g;

/** The words of a link that name only the thing it links to: its address, `#12`, `PR #12`, `owner/repo#12`, `pull request 12`. */
export function bareWords(words: string, href: string): boolean {
  const w = words.trim();
  if (!w) return true;
  if (w === href || w === href.replace(/^https?:\/\//, '')) return true;
  return /^(?:(?:pr|pull request|pull|issue|merge request)\s*)?(?:[\w.-]+\/[\w.-]+)?#?\d{1,7}$/i.test(w);
}

/** A piece of a message's text: plain, or something that may show as a chip. */
export type TextPart = { text: string } | { text: string; url: string } | { text: string; session: string } | { text: string; ref: string };

/** Splits a message's plain text where it holds a pull request's or issue's address, a session's address or a `#123`. */
export function chipParts(text: string, origin?: string): TextPart[] {
  const re = new RegExp(`${/https?:\/\/[^\s<>()\[\]"']+/.source}|${/(?<![\w/.-])\/s\/[^\s/?#<>()\[\]"']+/.source}|${ISSUE_REF_RE.source}`, 'g');
  const out: TextPart[] = [];
  let at = 0;
  for (const m of text.matchAll(re)) {
    let hit = m[0].replace(/[.,;:!?]+$/, '');
    let part: TextPart | null = null;
    if (/^https?:/.test(hit)) {
      if (parseIssueUrl(hit)) part = { text: hit, url: hit };
      else {
        const s = origin && hit.startsWith(origin + '/s/') ? /^\/s\/([^/?#]+)/.exec(hit.slice(origin.length)) : null;
        if (s) part = { text: hit, session: decodeURIComponent(s[1]) };
      }
    } else if (hit.startsWith('/s/')) {
      part = { text: hit, session: decodeURIComponent(hit.slice(3)) };
    } else {
      part = { text: hit, ref: hit };
    }
    if (!part) continue;
    const start = m.index!;
    if (start > at) out.push({ text: text.slice(at, start) });
    out.push(part);
    at = start + hit.length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}
