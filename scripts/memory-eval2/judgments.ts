// The judgments store and the keys that tie an item to a message: every judgment is {tid, score} with
// tid = hash of the message id and the item key, so the same item at the same message is judged once whichever variants
// delivered it. Files: OUT/judgments/judgments.jsonl (what judges and the audit gave), OUT/judgments/task-map.jsonl (tid to message
// and item, never shown to a judge).
import fs from 'node:fs';
import path from 'node:path';
import { OUT, sha, type Delivery, type Item, type Msg, type SessionRec } from './common.ts';

export const tidOf = (mid: string, key: string) => `t_${sha(`${mid}|${key}`)}`;
/** The key a delivered item is judged under: a pointer (`p:<id>`) as the note it points to (`n:<id>`), judged by its full text; the rest by their own key. */
export const judgeKey = (it: Pick<Item, 'type' | 'key' | 'id'>) => (it.type === 'pointer' ? `n:${it.id}` : it.key);
export const JUDG_DIR = path.join(OUT, 'judgments');
export const JUDG_FILE = path.join(JUDG_DIR, 'judgments.jsonl');

export interface Judgment {
  tid: string;
  score: 0 | 1 | 2;
  /** Where it came from: 'audit' (the earlier hand judgments) or a judge's name. */
  by: string;
}

/**
 * Every mark given so far: judgments.jsonl, and the judges' own output files (OUT/judgments/out-*.jsonl, lines {tid, score}), which
 * count as marks too (a later file wins). `by` says where a mark came from.
 */
export function loadJudgments(file = JUDG_FILE): Map<string, Judgment> {
  const out = new Map<string, Judgment>();
  const read = (f: string, by?: string) => {
    if (!fs.existsSync(f)) return;
    for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
      if (!l.trim()) continue;
      const j = JSON.parse(l) as Judgment;
      if (typeof j.tid === 'string' && (j.score === 0 || j.score === 1 || j.score === 2)) out.set(j.tid, { ...j, by: j.by ?? by ?? 'judge' });
    }
  };
  read(file);
  const dir = path.dirname(file);
  if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir).filter((f) => /^out-.*\.jsonl$/.test(f)).sort()) read(path.join(dir, f), f);
  return out;
}

export interface RunRow extends Delivery {
  set: string;
  label: string;
  i: number;
  origin: string;
  via: string;
  ts: number;
}

export function loadRun(label: string): RunRow[] {
  const f = path.join(OUT, 'runs', label, 'deliveries.jsonl');
  if (!fs.existsSync(f)) throw new Error(`no run ${label}: ${f}`);
  return fs
    .readFileSync(f, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l));
}

/** Where a message sits: its session and the message itself. */
export function indexMessages(sessions: SessionRec[]): Map<string, { s: SessionRec; m: Msg }> {
  const out = new Map<string, { s: SessionRec; m: Msg }>();
  for (const s of sessions) for (const m of s.msgs) out.set(`${s.label}:${m.i}`, { s, m });
  return out;
}

/** The group a message belongs to in the tables: first, later (typed, option clicks included), resume, injected. */
export const groupOf = (origin: string): 'first' | 'later' | 'resume' | 'injected' => (origin === 'first' ? 'first' : origin === 'resume' ? 'resume' : origin === 'injected' ? 'injected' : 'later');
