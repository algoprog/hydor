// Links in the browser terminals that a program broke over several rows. A full-screen program (the sign-in screen of `agy`,
// say) draws each row itself: a long link is cut where the row's room ends and goes on in the next row, behind the same
// margin or border. The terminal does not know those rows belong together (it did not wrap them), so the web links addon
// takes the first row for the whole link, and what is copied carries the margins: Google answers half of its sign-in link
// with "Required parameter is missing", and one with spaces in it with "malformed". Here such a link is found whole, for a
// click and for copying. Links on one row, and those the terminal wrapped itself, stay the addon's.
import type { ILink, ILinkProvider, Terminal } from '@xterm/xterm';

/** A row as it shows: its text without the blanks at its end, and each character's column. */
export interface Row {
  text: string;
  cols: number[];
  /** The terminal wrapped it: it goes on from the row above. */
  wrapped: boolean;
}

export interface Screen {
  /** How many columns it has. */
  width: number;
  row(y: number): Row | undefined;
}

/** A link over several rows: rows and columns count from 0, and the end is its last character. */
export interface BrokenLink {
  url: string;
  start: { x: number; y: number };
  end: { x: number; y: number };
}

/** A link this long in rows is none. */
const MAX_ROWS = 60;
/** The blank columns a program may leave between a cut row and the end of its room (its margin or padding). */
const SLACK = 4;
/** From this length on, two rows that end at the same column are taken for cut ones, wherever that column is. */
const LONG = 24;

const BORDER = '│┃║┆┇┊┋╎╏▏▎▍▌▐▕|';
const LEFT = new RegExp(`^\\s*(?:[${BORDER}]\\s*)?`);
const RIGHT = new RegExp(`\\s*(?:[${BORDER}]\\s*)?$`);
const SCHEME = /https?:\/\//i;
// As the web links addon has it: what a link may hold, and what it does not end with.
const PART = /^[^\s"'!*(){}|\\^<>`]+/;
const LINK = /^https?:\/\/[^\s"'!*(){}|\\^<>`]*[^\s"':,.!?{}|\\^~[\]`()<>]/i;

/** A row between its margins and borders: what it says, from which column to which, and the column its room ends at. */
interface Inner {
  row: Row;
  text: string;
  /** Where the text starts in the row's. */
  at: number;
  from: number;
  to: number;
  room: number;
  /** One word and nothing else. */
  lone: boolean;
}

function inner(screen: Screen, y: number): Inner | null {
  const row = screen.row(y);
  if (!row) return null;
  const at = LEFT.exec(row.text)![0].length;
  const tail = RIGHT.exec(row.text)!;
  const end = Math.max(at, tail.index);
  const text = row.text.slice(at, end);
  if (!text) return null;
  const border = tail[0].trim() ? row.cols[end + tail[0].indexOf(tail[0].trim())] : undefined;
  return { row, text, at, from: row.cols[at], to: row.cols[end - 1], room: border ?? screen.width, lone: !/\s/.test(text) };
}

/** What of a link a row may begin with: its first word, up to a bracket or quote that closes the link ("…&state=x1)"). */
const firstPart = (t: string) => PART.exec(t)?.[0] ?? '';
const lastWord = (t: string) => /\S+$/.exec(t)![0];

/** Reads as the rest of a link even with other words after it ("…&state=x1 to sign in"), rather than as one of them. */
const looksLikeRest = (w: string) => w.length > 1 && /[%=&?#/_~+]|\d/.test(w) && !/^\(?\d{1,3}[.):]?$/.test(w);

/** Whether the link that reaches the end of row `a` goes on in row `b`, the next one. `column`: where the link itself starts. */
function goesOn(a: Inner, b: Inner | null, before: Inner | null, column: number, width: number): b is Inner {
  if (!b) return false;
  const part = firstPart(b.text);
  if (!part || SCHEME.test(part)) return false;
  const full = a.to >= width - 1;
  if (b.row.wrapped) return full;
  // The program cut it: the row above is filled to the end of its room, and this one starts behind the same margin.
  const filled = a.room - 1 - a.to <= SLACK || (b.lone && b.to === a.to && b.text.length >= LONG) || (!!before && before.to === a.to);
  if (!filled) return false;
  if (b.from !== a.from && b.from !== column && !(full && b.from === 0)) return false;
  return b.lone || looksLikeRest(part);
}

/** The link that starts at the end of row `y` and goes on in the rows below. */
function linkFrom(screen: Screen, y: number): BrokenLink | null {
  const first = inner(screen, y);
  if (!first) return null;
  const word = lastWord(first.text);
  const scheme = word.search(SCHEME);
  // It has to reach the end of the row.
  if (scheme < 0 || firstPart(word.slice(scheme)) !== word.slice(scheme)) return null;
  const startAt = first.text.length - word.length + scheme;
  const start = { x: first.row.cols[first.at + startAt], y };
  // Each part with where it is on the screen.
  const parts: { text: string; row: Row; at: number; y: number }[] = [{ text: first.text.slice(startAt), row: first.row, at: first.at + startAt, y }];
  let cut = false;
  let before: Inner | null = null;
  for (let a = first, i = y + 1; parts.length < MAX_ROWS; i++) {
    const b = inner(screen, i);
    if (!goesOn(a, b, before, start.x, screen.width)) break;
    const text = firstPart(b.text);
    parts.push({ text, row: b.row, at: b.at, y: i });
    cut ||= !b.row.wrapped;
    if (text !== b.text) break;
    before = a;
    a = b;
  }
  // All of it wrapped by the terminal itself: the addon has it.
  if (!cut) return null;
  const url = LINK.exec(parts.map((p) => p.text).join(''))?.[0];
  if (!url) return null;
  let left = url.length;
  for (const [k, p] of parts.entries()) {
    if (left <= p.text.length) {
      if (!k) return null;
      return { url, start, end: { x: p.row.cols[p.at + left - 1], y: p.y } };
    }
    left -= p.text.length;
  }
  return null;
}

/** The links over several rows that row `y` has a part of. */
export function brokenLinks(screen: Screen, y: number): BrokenLink[] {
  const out: BrokenLink[] = [];
  // One that began above: up over the rows that hold nothing but a part of it, to the one with its start.
  for (let i = y - 1; i >= 0 && y - i < MAX_ROWS; i--) {
    const r = inner(screen, i);
    if (!r) break;
    if (SCHEME.test(lastWord(r.text))) {
      const l = linkFrom(screen, i);
      if (l && l.end.y >= y) out.push(l);
      break;
    }
    if (!r.lone) break;
  }
  const own = linkFrom(screen, y);
  if (own) out.push(own);
  return out;
}

/** The terminal's buffer, as rows. */
export function screenOf(term: Terminal): Screen {
  const buffer = term.buffer.active;
  return {
    width: term.cols,
    row(y) {
      const line = buffer.getLine(y);
      if (!line) return undefined;
      let text = '';
      const cols: number[] = [];
      for (let x = 0; x < line.length; x++) {
        const cell = line.getCell(x);
        // The second half of a wide character has no width of its own.
        if (!cell || !cell.getWidth()) continue;
        const chars = cell.getChars() || ' ';
        text += chars;
        for (let k = 0; k < chars.length; k++) cols.push(x);
      }
      const end = text.trimEnd().length;
      return { text: text.slice(0, end), cols, wrapped: line.isWrapped };
    },
  };
}

/** Offers the links over several rows, whole (to register before the web links addon, whose part of them then gives way). */
export function brokenLinkProvider(term: Terminal, open: (url: string) => void): ILinkProvider {
  return {
    provideLinks(line, callback) {
      const links = brokenLinks(screenOf(term), line - 1).map(
        (l): ILink => ({
          text: l.url,
          range: { start: { x: l.start.x + 1, y: l.start.y + 1 }, end: { x: l.end.x + 1, y: l.end.y + 1 } },
          activate: () => open(l.url),
        }),
      );
      callback(links.length ? links : undefined);
    },
  };
}

/** The link over several rows that is what is selected, whole and without the margins between its rows; null for any other selection. */
export function selectedLink(screen: Screen, selection: string, y: number): string | null {
  if (!/\n/.test(selection)) return null;
  const bare = selection.replace(new RegExp(`[\\s${BORDER}]+`, 'g'), '');
  if (!/^https?:\/\//i.test(bare)) return null;
  // The selection may begin in a blank row above the link.
  for (let i = y; i < y + 4; i++) for (const l of brokenLinks(screen, i)) if (l.url === bare) return l.url;
  return null;
}
