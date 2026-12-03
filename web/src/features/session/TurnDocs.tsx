// The documents a turn made or changed (a report, a paper, a PDF, a Word, Excel or PowerPoint file, LaTeX, a notebook, a
// Markdown write-up), as cards under its reply: every time, whether or not the agent handed them over with present_files.
// They come from what its tools changed, and from the documents the server found changed in the session's folder while the
// turn ran (GET /api/fs/made) that the turn plausibly made (turnMade.ts: other sessions may write in the same folder).
import { useEffect, useState } from 'react';
import { isMadeDoc } from '@shared/documents';
import type { FileChange, TimelineItem, TurnItem } from '@shared/types';
import { api } from '../../lib/api';
import { dirname } from '../../lib/format';
import { Card, cardsGrid, FileCard, presentedPaths, useFileStats } from '../documents/FileCards';
import { resolveIn } from '../documents/fileTypes';
import { nagetTool } from '../registry';
import { madeByTurn, writeLines, type MadeClues } from './turnMade';

/** A document the server found changed within a span of time. */
export interface MadeFile {
  path: string;
  size: number;
  mtime: number;
  born?: number;
}

/** The parts of a turn (Timeline's Segment) that tell what it made. */
export interface TurnLike {
  prompt?: TimelineItem;
  notice?: TimelineItem;
  work: TimelineItem[];
  answer: TimelineItem[];
  attention: TimelineItem[];
  end?: TurnItem;
}

export interface TurnFiles {
  /** Every file its tools changed, as absolute paths (a moved one by its new place), each once. */
  changed: string[];
  /** The files its present_files calls hand over. */
  handed: string[];
  /** The documents to show as cards. */
  docs: Card[];
}

/** How long after a turn ends a file's change still counts as the turn's (the file system's clock and the app's differ a little). */
export const SLACK = 5000;
/** How long after a turn ended its documents are still offered to the panel beside the conversation (a session opened later shows its cards only). */
export const OFFER_MS = 20_000;
/** At most this much of a tool call's input, and of its output, is searched for the names of files. */
const INPUT_CHARS = 20_000;
/** The app's tools that hand a helper session its brief. */
const BRIEFS = new Set(['start_child_session', 'message_child']);
const NONE: MadeFile[] = [];

/** When the turn started. */
export const startOf = (t: TurnLike): number | undefined => t.prompt?.ts ?? t.notice?.ts ?? t.work[0]?.ts;

const cache = new WeakMap<object, { finished: boolean; cwd?: string; home?: string; made: MadeFile[]; out: TurnFiles }>();

/** What a turn made: for a finished one, its documents as cards; for any, the files it changed and handed over. Kept for as long as its parts are. */
export function turnFiles(t: TurnLike, finished: boolean, cwd: string | undefined, home: string | undefined, made: MadeFile[] = NONE): TurnFiles {
  const hit = cache.get(t);
  if (hit && hit.finished === finished && hit.cwd === cwd && hit.home === home && hit.made === made) return hit.out;
  const out = compute(t, finished, cwd, home, made);
  cache.set(t, { finished, cwd, home, made, out });
  return out;
}

function compute(t: TurnLike, finished: boolean, cwd: string | undefined, home: string | undefined, made: MadeFile[]): TurnFiles {
  const items = [...t.work, ...t.answer, ...t.attention];
  // What its tools changed, in the order they did: created, or only changed.
  const changes = new Map<string, { created: boolean; deleted: boolean }>();
  const dirs = new Set<string>();
  const handed: string[] = [];
  const named: string[] = [];
  const wrote: string[] = [];
  const calls: MadeClues['calls'] = [];
  for (const it of items) {
    if (it.kind === 'assistant') named.push(it.text);
    if (it.kind !== 'tool') continue;
    if (it.tool.status === 'error' || it.tool.status === 'declined' || it.tool.status === 'interrupted') continue;
    if (nagetTool(it.tool.name) === 'present_files') handed.push(...presentedPaths(it, cwd, home));
    if (finished) {
      // The history keeps little of a call's input (a command or a path as its title, no input), so its title, subtitle
      // and label count too. A call that only reads or looks, and a brief handed to a helper (what to read as much as what
      // to write), name files they did not make; an output counts only where it says it wrote something (a listing names
      // what is there, another session's files too), a helper's reply included.
      const t = it.tool;
      if (t.output) wrote.push(writeLines(t.output.slice(0, INPUT_CHARS)));
      const brief = t.category === 'task' || t.category === 'message' || BRIEFS.has(nagetTool(t.name) ?? '');
      if (t.category !== 'read' && t.category !== 'search' && !brief) {
        let json = '';
        try {
          json = t.input == null ? '' : (JSON.stringify(t.input) ?? '').slice(0, INPUT_CHARS);
        } catch {}
        const text = [t.title, t.subtitle, t.label, json].filter(Boolean).join('\n');
        named.push(text);
        if (it.ts != null) calls.push({ from: it.ts, to: it.ts + (t.durationMs ?? 0), text: text.toLowerCase() });
      }
    }
    for (const f of (it.tool.files ?? []) as FileChange[]) {
      const p = resolveIn(f.op === 'move' && f.movePath ? f.movePath : f.path, cwd, home);
      const was = changes.get(p);
      changes.set(p, { created: was ? was.created : f.op === 'create', deleted: f.op === 'delete' });
      dirs.add(dirname(p));
    }
  }
  const changedList = [...changes].filter(([, c]) => !c.deleted).map(([p]) => p);
  const out: TurnFiles = { changed: changedList, handed, docs: [] };
  if (!finished) return out;

  const docs = new Map<string, Card>();
  for (const [p, c] of changes) if (!c.deleted && isMadeDoc(p)) docs.set(p, { path: p, note: c.created ? 'New' : 'Updated' });
  const start = startOf(t);
  const end = t.end?.ts;
  if (start != null && end != null && made.length) {
    const clues: MadeClues = { named: named.join('\n').toLowerCase(), wrote: wrote.join('\n').toLowerCase(), dirs, calls, cwd };
    for (const f of made) {
      if (docs.has(f.path) || f.mtime < start || f.mtime > end + SLACK) continue;
      // Other sessions may write in the same folder at the same time: only what this turn shows it made is its.
      if (!madeByTurn(f.path, f.mtime, clues, SLACK)) continue;
      docs.set(f.path, { path: f.path, note: f.born != null && f.born >= start ? 'New' : 'Updated' });
    }
  }
  for (const p of handed) docs.delete(p);
  out.docs = [...docs.values()].sort((a, b) => source(a.path) - source(b.path));
  return out;
}

/** What it made to be read (a PDF, a Word file, slides) before the sources it was made from (LaTeX, Markdown, tables). */
const source = (p: string) => (/\.(tex|md|markdown|csv|tsv)$/i.test(p) ? 1 : 0);

/** A document among a turn's files: handed over (present_files) or not, and the saved page it is a copy of (export_page). */
export interface DocFile {
  path: string;
  handed?: boolean;
  page?: string;
}

/**
 * The documents among a turn's files, for the panel beside the conversation (pages/Canvas.tsx: a turn's only document
 * opens there by itself). While the turn runs: those its steps that have run changed, and those it handed over
 * (`handed`). Once it has ended: its cards (`docs`) and what it handed over. A file export_page wrote is the saved
 * page it came from in another form (`page`), not a second document. What was made to be read comes first.
 */
export function turnDocFiles(t: TurnLike, finished: boolean, docs: Card[], cwd: string | undefined, home: string | undefined): DocFile[] {
  const out = new Map<string, DocFile>();
  const exported = new Map<string, string>();
  if (finished) for (const c of docs) out.set(c.path, { path: c.path });
  for (const it of [...t.work, ...t.answer, ...t.attention]) {
    if (it.kind !== 'tool' || it.tool.status !== 'ok') continue;
    const bare = nagetTool(it.tool.name);
    if (bare === 'export_page') {
      // "Wrote <file> (12 KB)." is what the tool answers; the page is the one it was asked for.
      const id = (it.tool.input as { id?: unknown } | undefined)?.id;
      const file = /^Wrote (.+) \(\d+ KB\)\./.exec(it.tool.output ?? '')?.[1];
      if (typeof id === 'string' && file) exported.set(resolveIn(file, cwd, home), id.trim());
      continue;
    }
    if (bare === 'present_files') {
      for (const p of presentedPaths(it, cwd, home)) if (isMadeDoc(p)) out.set(p, { path: p, handed: true });
      continue;
    }
    if (finished) continue;
    for (const f of (it.tool.files ?? []) as FileChange[]) {
      const p = resolveIn(f.op === 'move' && f.movePath ? f.movePath : f.path, cwd, home);
      // A file the turn made and took away again (a scratch one) is none of its documents.
      if (f.op === 'delete') out.delete(p);
      else if (isMadeDoc(p) && !out.has(p)) out.set(p, { path: p });
    }
  }
  for (const [p, page] of exported) if (out.has(p)) out.set(p, { ...out.get(p)!, page });
  return [...out.values()].sort((a, b) => source(a.path) - source(b.path));
}

const SHOWN = 4;

/** A finished turn's documents, under its reply: the first few, and the rest on a click. */
export function TurnDocs({ docs, sessionKey }: { docs: Card[]; sessionKey: string }) {
  const [all, setAll] = useState(false);
  const [gone, setGone] = useState<Set<string>>(new Set());
  const list = docs.filter((c) => !gone.has(c.path));
  const shown = all ? list : list.slice(0, SHOWN);
  const stats = useFileStats(shown.map((c) => c.path));
  // A file that is no longer there (a scratch file taken away later) is not shown.
  const missing = shown.filter((c) => stats[c.path] && !stats[c.path]!.exists).map((c) => c.path);
  useEffect(() => {
    if (missing.length) setGone((g) => new Set([...g, ...missing]));
  }, [missing.join('\n')]);
  if (!shown.length) return null;
  const more = list.length - SHOWN;
  return (
    <div>
      <div data-tip="files-made" className={cardsGrid(shown.length)}>
        {shown.map((c) => (
          <FileCard key={c.path} card={c} stat={stats[c.path]} sessionKey={sessionKey} />
        ))}
      </div>
      {more > 0 && (
        <button onClick={() => setAll((a) => !a)} className="rounded-lg px-2.5 py-1 text-left text-[12.5px] text-fg-3 transition-colors hover:bg-bg-2 hover:text-fg-2">
          {all ? 'Show fewer' : more === 1 ? 'Show 1 more document' : `Show ${more.toLocaleString()} more documents`}
        </button>
      )}
    </div>
  );
}

// The made documents of a session's finished turns: one fetch for them all, on its folder, from the first turn's start to
// the last one's end. Made again when another turn finishes (or the folder changes); the answers are kept by their span.
const fetched = new Map<string, MadeFile[]>();

export function useMadeFiles(cwd: string | undefined, since: number | undefined, until: number | undefined): MadeFile[] {
  const key = cwd && since != null && until != null ? `${cwd}|${since}|${until}` : '';
  const [got, setGot] = useState<{ cwd?: string; files: MadeFile[] }>({ files: NONE });
  useEffect(() => {
    if (!key) return;
    const hit = fetched.get(key);
    if (hit) {
      setGot((g) => (g.files === hit ? g : { cwd, files: hit }));
      return;
    }
    let alive = true;
    api<{ files: MadeFile[] }>(`/api/fs/made?dir=${encodeURIComponent(cwd!)}&since=${since}&until=${until}`)
      .then((r) => {
        if (fetched.size >= 50) fetched.delete(fetched.keys().next().value!);
        fetched.set(key, r.files);
        if (alive) setGot({ cwd, files: r.files });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [key]);
  return got.cwd === cwd ? got.files : NONE;
}
