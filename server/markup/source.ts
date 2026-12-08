// Mark up: where a picked part of a web app being built comes from in the app's own files. The page tells where its framework made the
// part (React's development builds, Vue and Svelte name a file or a script and a line); a script's line is looked up in the source map
// its dev server gives it (an inline one at the end of the module, or a file beside it), and the file that comes out is kept only when it
// lies inside the app's folder and is not a package. Nothing is fetched but from the dev server's own address, whatever the page said.
import fs from 'node:fs';
import path from 'node:path';
import { cleanPart, cleanSourceFile, FRAMES_MAX, MARKS_MAX, type MarkFrame, type MarkSource } from '../../shared/markup.ts';

/** How much of a script or a map is read. */
export const FETCH_MAX = 6_000_000;

export interface SourceMap {
  sources?: string[];
  sourceRoot?: string;
  mappings?: string;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64V = new Map([...B64].map((c, i) => [c, i]));

/** The numbers of one mapping segment (base 64 variable-length quantities). */
export function decodeSegment(seg: string): number[] {
  const out: number[] = [];
  let value = 0;
  let shift = 0;
  for (const ch of seg) {
    const d = B64V.get(ch);
    if (d === undefined) return [];
    value += (d & 31) * 2 ** shift;
    if (d & 32) shift += 5;
    else {
      out.push(value % 2 === 0 ? value / 2 : -(value - 1) / 2);
      value = 0;
      shift = 0;
    }
  }
  return out;
}

/** The original place of a generated one (0-based line and column): the last segment of the line at or before the column. */
export function lookup(map: SourceMap, line: number, col: number): { source: string; line: number; col: number } | null {
  if (!map.mappings || !Array.isArray(map.sources)) return null;
  const lines = map.mappings.split(';');
  if (line < 0 || line >= lines.length) return null;
  let src = 0;
  let oLine = 0;
  let oCol = 0;
  let best: { src: number; line: number; col: number } | null = null;
  for (let li = 0; li <= line; li++) {
    let gen = 0;
    for (const seg of lines[li].split(',')) {
      if (!seg) continue;
      const v = decodeSegment(seg);
      if (!v.length) continue;
      gen += v[0];
      if (v.length >= 4) {
        src += v[1];
        oLine += v[2];
        oCol += v[3];
        if (li === line && gen <= col) best = { src, line: oLine, col: oCol };
      }
    }
  }
  const name = best && map.sources[best.src];
  return best && typeof name === 'string' ? { source: (map.sourceRoot ? `${map.sourceRoot.replace(/\/?$/, '/')}${name}` : name), line: best.line, col: best.col } : null;
}

/** The source map a script points at: inline (data:), or a file beside it, read through `get`. */
export async function mapOf(script: string, scriptPath: string, get: (p: string) => Promise<string | null>): Promise<SourceMap | null> {
  const found = [...script.matchAll(/\/\/[#@]\s*sourceMappingURL=(\S+)\s*$/gm)].pop();
  if (!found) return null;
  const ref = found[1];
  let json: string | null = null;
  const inline = /^data:[^,]*?(;base64)?,(.*)$/s.exec(ref);
  if (inline) json = inline[1] ? Buffer.from(inline[2], 'base64').toString('utf8') : decodeURIComponent(inline[2]);
  else if (!/^[a-z][a-z0-9+.-]*:/i.test(ref) && !ref.startsWith('//')) json = await get(path.posix.join(path.posix.dirname(scriptPath), ref));
  if (!json) return null;
  try {
    const m = JSON.parse(json) as SourceMap;
    return m && typeof m === 'object' && typeof m.mappings === 'string' ? m : null;
  } catch {
    return null;
  }
}

const inside = (folder: string, file: string) => {
  const rel = path.relative(folder, file);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
};

/** A file the app's folder has, as a path inside it (never one in a package folder or outside the folder), from what a framework or a map gave. */
export function inFolder(folder: string, given: string, near?: string): string | null {
  let g = given.replace(/^file:\/\//, '').replace(/[?#].*$/, '');
  try {
    g = decodeURIComponent(g);
  } catch {}
  g = g.replace(/^webpack:\/\/[^/]*\//, '').replace(/^\/@fs\//, '/');
  const root = path.resolve(folder);
  const tries: string[] = [];
  if (path.isAbsolute(g)) {
    tries.push(g, path.join(root, g));
  } else {
    if (near) tries.push(path.join(root, path.posix.join(path.posix.dirname(near), g)));
    tries.push(path.join(root, g));
  }
  for (const t of tries) {
    const f = path.resolve(t);
    if (!inside(root, f) || f.split(path.sep).includes('node_modules')) continue;
    let real: string;
    try {
      real = fs.realpathSync(f);
    } catch {
      continue;
    }
    if (!inside(fs.realpathSync(root), real) || !fs.statSync(real).isFile()) continue;
    return cleanSourceFile(path.relative(root, f).split(path.sep).join('/'));
  }
  return null;
}

export interface SourceAsk {
  /** The app's folder. */
  folder: string;
  /** Reads a path of the dev server (with its query): the text, or null. Only the dev server's own address is ever asked. */
  get: (urlPath: string) => Promise<string | null>;
}

/** The place of the first frame that leads to a file of the app. */
export async function resolveSource(frames: MarkFrame[], ask: SourceAsk): Promise<MarkSource | null> {
  for (const f of frames.slice(0, FRAMES_MAX)) {
    if (f.direct) {
      const file = inFolder(ask.folder, f.url);
      if (file) return { file, line: f.line, ...(f.col ? { col: f.col } : {}) };
      continue;
    }
    let scriptPath: string;
    try {
      const u = new URL(f.url, 'http://dev.invalid');
      scriptPath = u.pathname + u.search;
    } catch {
      continue;
    }
    const script = await ask.get(scriptPath);
    if (script === null) continue;
    const map = await mapOf(script, scriptPath.replace(/\?.*$/, ''), ask.get);
    const at = map && f.line > 0 ? lookup(map, f.line - 1, Math.max(0, f.col - 1)) : null;
    if (at) {
      const file = inFolder(ask.folder, at.source, scriptPath.replace(/\?.*$/, ''));
      if (file) return { file, line: at.line + 1, ...(at.col ? { col: at.col + 1 } : {}) };
    }
    // No map to say where in the file: the script is the file itself (a module the dev server serves as it is), whose line is not to be trusted.
    const plain = inFolder(ask.folder, scriptPath.replace(/\?.*$/, ''));
    if (plain && !map) return { file: plain, line: 0 };
  }
  return null;
}

/** Reads paths from a dev server at `origin` (its own address only), with a time and a size limit. */
export function devGet(origin: string, timeoutMs = 3000): (urlPath: string) => Promise<string | null> {
  return async (urlPath) => {
    if (!urlPath.startsWith('/') || urlPath.startsWith('//')) return null;
    try {
      const r = await fetch(origin + urlPath, { signal: AbortSignal.timeout(timeoutMs), redirect: 'error', headers: { accept: '*/*' } });
      if (!r.ok) return null;
      const len = Number(r.headers.get('content-length'));
      if (len > FETCH_MAX) return null;
      const t = await r.text();
      return t.length > FETCH_MAX ? null : t;
    } catch {
      return null;
    }
  };
}

/** What a page sends to be resolved: for each picked part, its frames. At most MARKS_MAX parts; a part that gives no file gets null. */
export async function resolveParts(parts: unknown, ask: SourceAsk): Promise<(MarkSource | null)[]> {
  const list = Array.isArray(parts) ? parts.slice(0, MARKS_MAX) : [];
  const out: (MarkSource | null)[] = [];
  for (const p of list) {
    const frames = cleanPart({ selector: 'x', frames: (p as { frames?: unknown } | null)?.frames })?.frames ?? [];
    out.push(frames.length ? await resolveSource(frames, ask).catch(() => null) : null);
  }
  return out;
}
