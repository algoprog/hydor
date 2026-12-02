// Reads what memory delivered (the text of a request block or a "newly relevant" addition) into items: notes, pointers
// (`#id · title` lines: a note that nearly bore on the request, `p:<id>`), wiki lines and skill hints, each with a key that is the same in every variant, so deliveries can be pooled and compared.
import type { Item, NoteRec } from './common.ts';

const WIKI_HEAD = 'From this project’s wiki (wiki_read opens one):';
const POINTER_HEAD = 'Also possibly related (recall #id for the full note):';
const SKILL_HEAD = 'Skills that fit this task, found by its first message';
const NOTE_ID = /\s*\[#(\d+)(?:,[^\]]*)?\]\s*$/;

/** The wiki article's path in a line "- title — summary (area · wiki/…md)". */
export const wikiPathOf = (line: string): string | null => /\(([^()]*?)\s*(wiki\/[^\s()]+\.md)\)/.exec(line)?.[2] ?? /\((wiki\/[^\s()]+\.md)\)/.exec(line)?.[1] ?? null;

/** Items of a block of delivered text. `byId`: the notes, to say whose scope each is. */
export function parseItems(text: string, byId: Map<number, NoteRec>): Item[] {
  const out: Item[] = [];
  let part: 'notes' | 'wiki' | 'skills' | 'pointers' = 'notes';
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    if (line.startsWith(WIKI_HEAD)) {
      part = 'wiki';
      continue;
    }
    if (line.startsWith(SKILL_HEAD)) {
      part = 'skills';
      continue;
    }
    if (line.startsWith(POINTER_HEAD)) {
      part = 'pointers';
      continue;
    }
    if (part === 'pointers') {
      const m = /^#(\d+) · (.*)$/.exec(line);
      if (m) {
        out.push({ key: `p:${m[1]}`, type: 'pointer', text: m[2], id: Number(m[1]), scope: byId.get(Number(m[1]))?.scope });
        continue;
      }
    }
    if (!line.startsWith('- ')) {
      // A blank line, a place's title or a heading: back to notes unless it is the start of a wiki or skills part.
      if (!line.trim() || /^(From memory|About the user:|This project \(|This session so far:|Kept by the helper)/.test(line)) part = 'notes';
      continue;
    }
    const body = line.slice(2);
    if (part === 'wiki') {
      const p = wikiPathOf(body);
      if (p) out.push({ key: `w:${p}`, type: 'wiki', text: body });
    } else if (part === 'skills') {
      const name = body.split(':')[0].trim();
      out.push({ key: `s:${name}`, type: 'skill', text: body });
    } else {
      const m = NOTE_ID.exec(body);
      if (!m) continue;
      const id = Number(m[1]);
      out.push({ key: `n:${id}`, type: 'note', id, text: body.replace(NOTE_ID, '').trim(), scope: byId.get(id)?.scope });
    }
  }
  return out;
}
