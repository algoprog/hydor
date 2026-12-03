// Which of the documents the server found changed in a session's folder while a turn ran (GET /api/fs/made) are that
// turn's own (TurnDocs.tsx shows them as cards under its reply, and the last turn's only one opens beside the
// conversation). Other sessions may work in the same folder at the same time, so a change there proves nothing by
// itself. A document counts when:
// - the turn's calls or its agent's replies name it: its file name, or its name with another document's ending
//   (main.tex makes main.pdf, report.md is made into report.docx), standing as a file name ("rows" in a reply is not
//   ROWS.md, and "summary.docx" is not in "my-summary.docx"); a name given with its folder (docs/README.md, a whole
//   path, a link) is that folder's file only, and a name alone (README.md) that of the session's folder, of a folder
//   the turn changed files in, or of one it names (cd models/x), not every README.md of the project;
// - a call's output says it wrote it ("Wrote report.docx", "Output written on main.pdf", a helper's "Updated
//   docs/x.md"): a name in a listing (ls, find, git status) is a file that is there, not one the turn made;
// - it changed while one of the turn's calls ran, in a folder that call names, itself or by a file in it (a script run
//   with --out reports/ writes reports/summary.pdf, python analysis/plot.py writes analysis/figure.pdf). Beside the
//   turn's files at any time is not enough: a turn that waits for hours would take what other sessions write there.
// Calls that only read or look (Read, Grep), and the briefs handed to helpers (which name what to read as much as what
// to write), name files they did not make, so their names do not count (TurnDocs.tsx leaves them out).
import { basename, dirname } from '../../lib/format';

/** What a turn did, as clues to the documents it made. */
export interface MadeClues {
  /** What its calls ran (commands, paths, inputs) and what its agent said, in lower case. */
  named: string;
  /** The lines of its calls' outputs that say something was written, in lower case. */
  wrote: string;
  /** The folders of the files its tools changed. */
  dirs: Set<string>;
  /** Its calls: when each ran (ms), and what it ran (in lower case). */
  calls: { from: number; to: number; text: string }[];
  /** The session's folder. */
  cwd?: string;
}

/** Endings the same document is also written in: its source, or what is made of it. */
const FORMS = ['md', 'markdown', 'rmd', 'qmd', 'tex', 'typ', 'ipynb', 'html', 'htm', 'csv', 'tsv', 'pdf', 'docx', 'doc', 'odt', 'rtf', 'xlsx', 'xls', 'ods', 'pptx', 'ppt', 'odp', 'epub'];

/** A line of output that says a file was written. */
const WROTE = /(?:^|[\s[(*-])(?:wrote|written|writing|rewrote|rewritten|saved|saving|created|creating|generated|exported|exporting|updated|edited|appended|added)(?=[\s:*]|$)/i;

/** The lines of a call's output that say something was written. */
export const writeLines = (output: string): string =>
  output
    .split('\n')
    .filter((l) => WROTE.test(l))
    .join('\n');

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** What ends the path a name is written with, going back from the name: a space, a quote, a bracket, an = or a :. */
const PATH_END = /[\s"'`()[\]<>{},;=|&:]/;

/**
 * The folders written before a name, as they say where it is: "docs/", "/w/out/", "~/w/out/" (as "/w/out/"); none
 * (''), for a name alone, after ./ or ../, or in the home folder (~/).
 */
function folderOf(written: string): string {
  let w = written.replace(/\\/g, '/');
  while (/^\.\.?\//.test(w)) w = w.replace(/^\.\.?\//, '');
  if (w === '~/') return '';
  return w.replace(/^~(?=\/)/, '');
}

/** Whether folders written before a name are those of the file: a relative path the end of its folder, a whole one all of it. */
function sameFolder(w: string, path: string): boolean {
  const dir = `${dirname(path).toLowerCase().replace(/\\/g, '/').replace(/\/$/, '')}/`;
  return dir === w || (w !== '/' && dir.endsWith(w.startsWith('/') ? w : `/${w}`));
}

/** After a name or a folder: its end, or the end of a sentence. */
const NAME_ENDS = '(?![\\p{L}\\p{N}_-]|\\.[\\p{L}\\p{N}_])';

/**
 * Whether a text (in lower case) names a document file, by its name or its name with another document's ending, standing
 * as a file name: 'folder' when written with folders that are the file's, 'name' when written alone.
 */
export function namesDoc(text: string, path: string): 'folder' | 'name' | false {
  const name = basename(path).toLowerCase();
  const dot = name.lastIndexOf('.');
  if (dot <= 0 || !text) return false;
  const stem = name.slice(0, dot);
  if (!text.includes(stem)) return false;
  const ends = [...new Set([name.slice(dot + 1), ...FORMS])].map(esc).join('|');
  // Not inside another name: nothing of a name just before it, and after its ending only the end of a sentence.
  const re = new RegExp(`(?:^|[^\\p{L}\\p{N}_.-])(${esc(stem)}\\.(?:${ends}))${NAME_ENDS}`, 'gu');
  let alone = false;
  for (const m of text.matchAll(re)) {
    const at = m.index + m[0].length - m[1].length;
    let from = at;
    while (from > 0 && !PATH_END.test(text[from - 1])) from--;
    const w = folderOf(text.slice(from, at));
    if (!w) alone = true;
    else if (sameFolder(w, path)) return 'folder';
  }
  return alone ? 'name' : false;
}

/**
 * Whether a text (in lower case) names a folder, as a whole path or from the session's folder: itself (cd models/x,
 * --out models/x/) or a file in it (models/x/plot.py), not a folder in it (models/x/y is not models/x).
 */
function namesFolder(text: string, dir: string, cwd: string | undefined): boolean {
  const d = dir.toLowerCase().replace(/\/$/, '');
  const c = cwd?.toLowerCase().replace(/\/$/, '');
  for (const w of [d, ...(c && d.startsWith(`${c}/`) ? [d.slice(c.length + 1)] : [])]) {
    if (!w) continue;
    for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) {
      if (i > 0 && !PATH_END.test(text[i - 1]) && text[i - 1] !== '/') continue;
      let j = i + w.length;
      while (j < text.length && !PATH_END.test(text[j])) j++;
      // What follows it in the same path: nothing, a / (and the end of a sentence), or a file's name (with an ending).
      const rest = text.slice(i + w.length, j).replace(/[.,;!?]+$/, '');
      if (!rest || rest === '/' || (rest[0] === '/' && !rest.includes('/', 1) && /\.[\p{L}\p{N}_]+$/u.test(rest))) return true;
    }
  }
  return false;
}

/** Whether a document changed in the session's folder at `mtime`, while the turn ran, is the turn's own. */
export function madeByTurn(path: string, mtime: number, clues: MadeClues, slack: number): boolean {
  const dir = dirname(path);
  const by = [namesDoc(clues.named, path), namesDoc(clues.wrote, path)];
  if (by.includes('folder')) return true;
  // A name alone: a file of the session's folder, of one the turn changed files in, or of one it names.
  const near = () => (!!clues.cwd && dir === clues.cwd.replace(/\/$/, '')) || clues.dirs.has(dir) || namesFolder(clues.named, dir, clues.cwd);
  if (by.includes('name') && near()) return true;
  // Changed while a call ran, in the folder that call names.
  return clues.calls.some((c) => mtime >= c.from - slack && mtime <= c.to + slack && namesFolder(c.text, dir, clues.cwd));
}
