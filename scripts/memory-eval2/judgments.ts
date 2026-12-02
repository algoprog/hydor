// The judgments store and the keys that tie an item to a message: every judgment is {tid, score} with
// tid = hash of the message id and the item key, so the same item at the same message is judged once whichever variants
// delivered it. Files: OUT/judgments/judgments.jsonl (what judges and the audit gave), OUT/judgments/task-map.jsonl (tid to message
// and item, never shown to a judge).
import fs from 'node:fs';
import path from 'node:path';
import { OUT, sha, type Delivery, type Msg, type SessionRec } from './common.ts';

export const tidOf = (mid: string, key: string) => `t_${sha(`${mid}|${key}`)}`;
export const JUDG_DIR = path.join(OUT, 'judgments');
export const JUDG_FILE = path.join(JUDG_DIR, 'judgments.jsonl');

export interface Judgment {
  tid: string;
  score: 0 | 1 | 2;
  /** Where it came from: 'audit' (the earlier hand judgments) or a judge's name. */
  by: string;
}

export function loadJudgments(file = JUDG_FILE): Map<string, Judgment> {
  const out = new Map<string, Judgment>();
  if (!fs.existsSync(file)) return out;
  for (const l of fs.readFileSync(file, 'utf8').split('\n')) if (l.trim()) out.set((JSON.parse(l) as Judgment).tid, JSON.parse(l));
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
