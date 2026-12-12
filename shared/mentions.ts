// Addressing other sessions in a message with & (server/children/mentions.ts, web/src/components/ComposerMenu.tsx): the
// person writes `&<short title>` in the message box, and on send the message goes to this session's agent as usual and a
// copy goes to each named session as the person's own message. What the two sides share: the words of the chip, where
// `&` is plain text (inside code), the limit, and the line that goes with the message to this session's own agent (who
// else got it, with the ids the page's marks under the message follow).

/** The most sessions one message may name. */
export const MENTION_MAX = 5;

/** A session the person named: the token written in the box (`&Pinned-messages`) and who it stands for. */
export interface Mention {
  /** What is written after the &: the title's words joined with hyphens, cut short. */
  token: string;
  /** The session's key, or `agent:<id>` for one of the person's agents that keeps one conversation (Agents page). */
  key: string;
  title: string;
}

/** How long a chip's words are before they are cut. */
const TOKEN_MAX = 24;

/** A title as the words of a chip: its words joined with hyphens, without what would end the token or end the sentence round it. */
export function tokenOf(title: string, taken: Iterable<string> = []): string {
  const words =
    title
      .normalize('NFKC')
      .replace(/[&`<>"“”]+/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .join('-')
      .replace(/^[-.,;:!?()[\]{}'’]+|[-.,;:!?()[\]{}'’]+$/g, '') || 'session';
  // Cut at a word's end when it can be, not in the middle of one.
  let base = words;
  if (base.length > TOKEN_MAX) {
    const cut = base.slice(0, TOKEN_MAX + 1);
    const at = cut.lastIndexOf('-');
    base = (at >= 8 ? cut.slice(0, at) : base.slice(0, TOKEN_MAX)).replace(/[-.,;:!?]+$/, '');
  }
  const used = new Set([...taken].map((t) => t.toLowerCase()));
  if (!used.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) {
    const t = `${base.slice(0, Math.max(1, TOKEN_MAX - String(n).length - 1))}-${n}`;
    if (!used.has(t.toLowerCase())) return t;
  }
}

/** Whether the end of `before` (the text up to the caret, or a position) is inside code: an open fence or an open backtick. */
export function inCode(before: string): boolean {
  // A fenced block: an odd number of ``` fences before it.
  const fences = before.match(/```/g)?.length ?? 0;
  if (fences % 2 === 1) return true;
  // Inline code: an odd number of single backticks on its line outside the fenced blocks.
  const line = before.replace(/```[\s\S]*?```/g, '').split('\n').pop() ?? '';
  return ((line.match(/`/g)?.length ?? 0) % 2) === 1;
}

/** The `&word` the caret ends in, if it is one that opens the picker (after a space or the start, outside code); `start` is where the & is. */
export function openMention(before: string): { start: number; query: string } | null {
  const m = /(^|\s)&([^\s&`]*)$/.exec(before);
  if (!m) return null;
  const start = before.length - m[2].length - 1;
  return inCode(before.slice(0, start + 1)) ? null : { start, query: m[2] };
}

/** Where a chip's words stand in a text: after a space, an opening bracket or the start, and before a space, the end or punctuation. */
const chipRe = (token: string, flags: string) => new RegExp(`(^|[\\s(])&${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[\\s.,;:!?)])`, flags);

/** The text without a chip's words (and the space after them): what taking the chip back leaves in the box. */
export const withoutMention = (text: string, m: Mention): string => text.replace(new RegExp(`${chipRe(m.token, 'u').source}[ \\t]?`, 'u'), '$1');

/**
 * Which of the chips picked are still written in `text` as a word of their own (`&token`, then a space, the end or
 * punctuation) outside code, in the order they are written. A chip whose words were edited or deleted names no one.
 */
export function mentionsIn(text: string, picked: Mention[]): Mention[] {
  const found: { at: number; m: Mention }[] = [];
  for (const m of picked) {
    const re = chipRe(m.token, 'giu');
    for (let x = re.exec(text); x; x = re.exec(text)) {
      const at = x.index + x[1].length;
      if (!inCode(text.slice(0, at + 1))) {
        found.push({ at, m });
        break;
      }
    }
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.m);
}

// ---- the line that goes with the message to this session's own agent -------------------------------------------------------

/** One copy sent on: the message's id (the mark under the person's message follows it), who got it, and its title. */
export interface CopySent {
  id: string;
  key: string;
  title: string;
}

const ALSO = 'hydor-also-sent';

/** The attribute-safe, tag-safe JSON of the copies. */
const json = (list: CopySent[]) => JSON.stringify(list.map((c) => ({ id: c.id, key: c.key, title: c.title.slice(0, 200) }))).replace(/</g, '\\u003c');

/** What goes after the person's words to this session's agent: who else got them, in a form the page reads back (and hides). '' when none. */
export function alsoSentText(list: CopySent[]): string {
  if (!list.length) return '';
  const names = list.map((c) => `“${c.title.replace(/[“”\r\n]+/g, ' ').trim().slice(0, 120) || 'Untitled session'}”`).join(', ');
  return `\n\n<${ALSO}>${json(list)}</${ALSO}>\nThe user also addressed this message, with &, to the sessions ${names}: each got a copy as the user's own message. When the turn it started ends, that session's last reply comes back to you as a message from it.`;
}

/** The message without the line `alsoSentText` added (the attached files the app lists after it stay), and the copies it names. */
export function splitAlsoSent(text: string): { text: string; sent: CopySent[] } {
  const m = new RegExp(`\\n*<${ALSO}>(\\[[^\\n]*?\\])</${ALSO}>(?:\\n[^\\n]*)?(?=(?:\\n+Attached files:\\n(?:- [^\\n]+\\n?)+)?$)`).exec(text);
  if (!m) return { text, sent: [] };
  try {
    const list = (JSON.parse(m[1]) as Partial<CopySent>[]).filter((c) => typeof c?.id === 'string' && typeof c.key === 'string');
    return { text: text.slice(0, m.index) + text.slice(m.index + m[0].length), sent: list.map((c) => ({ id: c.id!, key: c.key!, title: typeof c.title === 'string' ? c.title : '' })) };
  } catch {
    return { text, sent: [] };
  }
}
