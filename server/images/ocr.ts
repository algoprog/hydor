// Reading the text in a picture (the Browser's image tools, server/browser/image-tools.ts): what the worker's `ocr` op
// finds (local.ts ocrHere) put in order, in the language the person asked for or that the words themselves show.
//
// Detection runs once. Recognition runs with PP-OCRv6's own recognizer (English, Chinese, Japanese and the Latin-script
// languages), which writes some letters of another script wrongly but still writes them: Greek, Cyrillic, Arabic or Korean
// letters in a line say which script it is in. Lines that are empty, doubtful or show such letters are read again, on the
// boxes already found, with that script's recognizer (and with the page's or the app's language when that is another
// script and the first reading was weak), and each line keeps the reading the model is surer of. A language picked by the
// person skips all of that: one recognizer, local and quick.
import { OCR_MODELS, READ_LANGS, recOf, scriptLetters, scriptOfLang, DEFAULT_TIER, type ReadLang, type Script, type Tier } from './ocr-models.ts';
import type { OcrRaw } from './local.ts';

/** One line read: its words, its box in the picture's pixels, and how sure the model is (0 to 1). */
export interface TextLine {
  text: string;
  box: [x: number, y: number, w: number, h: number];
  conf: number;
}

export interface TextAnswer {
  /** The lines in reading order, one to a line (boxes on one row are joined by a space). */
  text: string;
  lines: TextLine[];
  /** The recognizers used, as the person reads them ("PP-OCRv6 small", "PP-OCRv6 small, PP-OCRv5 Greek"). */
  model: string;
  /** What it read with: "latin" or a script, or the several of them. */
  scripts: Script[];
  /** The language asked for ("auto" or a recognizer). */
  lang: ReadLang;
  ms: number;
  /** The picture's size. */
  w: number;
  h: number;
  /** The average sureness (0 to 1), and whether it is low enough to say so. */
  conf: number;
  low: boolean;
}

/** The text reader, as local.ts lends it. */
export interface OcrHere {
  ready(): boolean;
  canSetUp(): boolean;
  read(img: Buffer, o: { script: Script; tier: Tier; boxes?: number[][][]; signal?: AbortSignal }): Promise<OcrRaw>;
}

/** Lines of at least this many characters, side by side, are columns of prose, whatever their pitch; shorter ones that line up are a table's cells. */
const LONG_LINE = 24;

/** Under this a reading is said to be weak. */
export const LOW = 0.7;
/** A line surer than this, with words in it, is taken as read right. */
export const SURE = 0.9;
/** A line is sparse when it holds fewer than this many characters for each line height of its width (words are about 0.5 for Latin letters, 1 for Chinese and Japanese). */
const SPARSE = 0.2;

export function langOf(v: unknown): ReadLang {
  if (v === undefined || v === null || v === '') return 'auto';
  if ((READ_LANGS as readonly string[]).includes(String(v))) return v as ReadLang;
  throw new Error(`lang: ${READ_LANGS.join(', ')}`);
}

const rect = (box: number[][]): TextLine['box'] => {
  const xs = box.map((p) => p[0]);
  const ys = box.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return [x, y, Math.max(...xs) - x, Math.max(...ys) - y];
};

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);

// ---- reading order ------------------------------------------------------------------------------------------------

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

/** Two lines are on one row when their middles are less than half a line apart. */
const sameRow = (a: TextLine, b: TextLine) => Math.abs(a.box[1] + a.box[3] / 2 - (b.box[1] + b.box[3] / 2)) < Math.min(a.box[3], b.box[3]) * 0.5;

/** Lines top to bottom, those of one row left to right. */
function byRows(lines: TextLine[]): TextLine[] {
  const out: TextLine[] = [];
  for (const l of [...lines].sort((a, b) => a.box[1] + a.box[3] / 2 - (b.box[1] + b.box[3] / 2))) {
    // Into the row of the last line that shares it.
    const last = out[out.length - 1];
    if (last && sameRow(last, l)) {
      let at = out.length;
      while (at > 0 && sameRow(out[at - 1], l) && out[at - 1].box[0] > l.box[0]) at--;
      out.splice(at, 0, l);
    } else out.push(l);
  }
  return out;
}

/**
 * The lines in the order a person reads them: top to bottom, and where the picture has columns (text side by side with a
 * gap no line crosses, each column several lines, not a table whose rows line up), a column after the other, its lines
 * between a full-width line above and the next one below kept in place. A table, a menu or a sign is read row by row.
 */
export function readingOrder(lines: TextLine[], width: number): TextLine[] {
  const live = lines.filter((l) => l.text.trim() !== '');
  if (live.length < 2) return live;
  const h = median(live.map((l) => l.box[3])) || 10;
  const wide = (l: TextLine) => l.box[2] >= width * 0.6;
  const bands: TextLine[][] = [[]];
  const order: (TextLine | number)[] = [];
  for (const l of byRows(live)) {
    if (wide(l)) {
      order.push(bands.length - 1, l);
      bands.push([]);
    } else bands[bands.length - 1].push(l);
  }
  order.push(bands.length - 1);
  const out: TextLine[] = [];
  for (const o of order) {
    if (typeof o !== 'number') out.push(o);
    else out.push(...inColumns(bands[o], width, h));
  }
  return out;
}

/** The lines of a band, column after column when it has columns, else row after row. */
function inColumns(band: TextLine[], width: number, h: number): TextLine[] {
  if (band.length < 6) return byRows(band);
  const gap = Math.max(1.5 * h, width * 0.02);
  // The x ranges no line crosses are the gutters.
  const spans = band.map((l) => [l.box[0], l.box[0] + l.box[2]] as [number, number]).sort((a, b) => a[0] - b[0]);
  const cols: [number, number][] = [];
  for (const [a, b] of spans) {
    const last = cols[cols.length - 1];
    if (last && a - last[1] < gap) last[1] = Math.max(last[1], b);
    else cols.push([a, b]);
  }
  if (cols.length < 2) return byRows(band);
  const column = (l: TextLine) => cols.findIndex(([a, b]) => l.box[0] + l.box[2] / 2 >= a && l.box[0] + l.box[2] / 2 <= b);
  const groups = cols.map(() => [] as TextLine[]);
  for (const l of band) groups[Math.max(0, column(l))].push(l);
  // Columns hold several lines each; a table has a few per cell column, and its rows line up across them.
  if (groups.some((g) => g.length < 3)) return byRows(band);
  const rows = byRows(band);
  let aligned = 0;
  for (let i = 0; i < rows.length - 1; i++) if (sameRow(rows[i], rows[i + 1]) && column(rows[i]) !== column(rows[i + 1])) aligned++;
  // Short cells that line up are a table; long lines that happen to share a line pitch (two columns of prose) are not.
  const long = median(band.map((l) => l.text.trim().length)) >= LONG_LINE;
  if (aligned >= Math.max(2, band.length * 0.25) && !long) return rows;
  return groups.flatMap((g) => byRows(g));
}

/** The words of lines in order: one line of text for each row, the boxes of a row joined by a space. */
export function joinLines(lines: TextLine[]): string {
  const rows: string[] = [];
  let prev: TextLine | null = null;
  for (const l of lines) {
    const t = l.text.trim();
    if (!t) continue;
    if (prev && sameRow(prev, l) && l.box[0] >= prev.box[0]) rows[rows.length - 1] += ` ${t}`;
    else rows.push(t);
    prev = l;
  }
  return rows.join('\n');
}

// ---- reading ------------------------------------------------------------------------------------------------------

/** A line the Latin recognizer could not read: nothing in it, or far fewer characters than its box has room for (it writes punctuation and spaces for letters it does not know). */
function sparse(l: TextLine): boolean {
  const room = l.box[2] / Math.max(1, l.box[3]);
  if (room < 2.5) return !l.text.trim() && room >= 1.2;
  return l.text.replace(/\s/g, '').length < SPARSE * room;
}

/** The scripts whose recognizers would read these lines better: the letters in them, those that show most first. */
function scriptsShown(lines: TextLine[]): Exclude<Script, 'latin'>[] {
  const total: Partial<Record<Exclude<Script, 'latin'>, number>> = {};
  for (const l of lines) {
    const n = scriptLetters(l.text);
    // One stray letter of another script in a line of Latin ones is a misreading, not a script.
    for (const [s, c] of Object.entries(n) as [Exclude<Script, 'latin'>, number][]) if (c >= 2 || l.text.trim().length <= 3) total[s] = (total[s] ?? 0) + c;
  }
  return (Object.entries(total) as [Exclude<Script, 'latin'>, number][]).sort((a, b) => b[1] - a[1]).map(([s]) => s);
}

/** The scripts tried when the Latin recognizer could read little and nothing says which script it is: one after the other, until one reads. */
const BLIND: Exclude<Script, 'latin'>[] = ['cyrillic', 'el', 'ko', 'ar'];

export interface ReadAsk {
  /** A recognizer to use ("auto": find out). */
  lang?: unknown;
  /** The page's language and the app's, as codes ("el", "ru"…), for lines the first reading could not read. */
  hints?: unknown;
  tier?: Tier;
  signal?: AbortSignal;
}

type Read = TextLine & { by: Script; bad: boolean };

/** The text in a picture, read on this computer. */
export async function readText(img: Buffer, ask: ReadAsk, here: OcrHere): Promise<TextAnswer> {
  const lang = langOf(ask.lang);
  const tier = ask.tier ?? DEFAULT_TIER;
  const t0 = Date.now();
  const first: Script = lang === 'auto' ? 'latin' : lang;
  const raw = await here.read(img, { script: first, tier, signal: ask.signal });
  const lines: Read[] = raw.lines.map((l) => {
    const line = { text: l.text, box: rect(l.box), conf: l.conf };
    return { ...line, by: first, bad: sparse(line) };
  });
  const boxes = raw.lines.map((l) => l.box);
  const used = new Set<Script>([first]);
  /** Reads every line with another script's recognizer, on the boxes found; a line keeps the reading that is surer (or that replaces one that could not read). Whether it read the lines that could not be read. */
  const reread = async (script: Script) => {
    const more = await here.read(img, { script, tier, boxes, signal: ask.signal });
    used.add(script);
    let fixed = 0;
    let wanted = 0;
    lines.forEach((l, i) => {
      const r = more.lines[i];
      if (l.bad) wanted++;
      if (!r || !r.text.trim()) return;
      if ((l.bad && r.conf >= 0.6) || r.conf > l.conf + 0.01) {
        if (l.bad) fixed++;
        lines[i] = { text: r.text, box: l.box, conf: r.conf, by: script, bad: false };
      }
    });
    return wanted === 0 || fixed >= wanted * 0.5;
  };
  if (lang === 'auto' && lines.length) {
    const hints = (Array.isArray(ask.hints) ? ask.hints : []).map((h) => scriptOfLang(String(h))).filter((s): s is Exclude<Script, 'latin'> => !!s);
    const shown = scriptsShown(lines);
    const badCount = lines.filter((l) => l.bad).length;
    const weak = mean(lines.map((l) => l.conf)) < 0.6 || lines.some((l) => !l.text.trim() || l.conf < SURE) || badCount > 0;
    const evidence = [...new Set([...shown, ...(weak ? hints : [])])].slice(0, 2);
    for (const script of evidence) await reread(script);
    // Little could be read and nothing says in what script: each in turn, stopping at the first that reads what was missing.
    if (!evidence.length && badCount >= 2 && badCount >= lines.length * 0.4) {
      for (const script of BLIND) if (await reread(script)) break;
    }
  }
  const ordered = readingOrder(lines, raw.w);
  const conf = mean(ordered.map((l) => l.conf));
  const scripts = [...used].filter((s) => s === 'latin' || lines.some((l) => l.by === s));
  const model = [...new Set(scripts.map((s) => recOf(s, tier).label))].join(', ');
  return {
    text: joinLines(ordered),
    lines: ordered.map(({ text, box, conf }) => ({ text, box, conf })),
    model: model || OCR_MODELS.tiers[tier].label,
    scripts,
    lang,
    ms: Date.now() - t0,
    w: raw.w,
    h: raw.h,
    conf: Math.round(conf * 1000) / 1000,
    low: ordered.length > 0 && conf < LOW,
  };
}
