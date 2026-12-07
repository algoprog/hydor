// Full Custom history is separate from the compacted model view. The cursor is relative to that view.
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import type { ChatMessage } from './llm.ts';

export interface HistoryState {
  messages: ChatMessage[];
  history?: ChatMessage[];
  historyCursor?: number;
  historyEnds?: Record<string, number>;
  compactSummary?: { summary: string; tailFromPromptId?: string };
}

/** Copy new messages before the model view can be pruned or replaced. */
export function archive(s: HistoryState) {
  if (!s.history) { s.history = structuredClone(s.messages); s.historyCursor = s.messages.length; return; }
  const cursor = s.historyCursor ?? 0;
  s.history.push(...structuredClone(s.messages.slice(cursor)));
  s.historyCursor = s.messages.length;
}

/** Record a turn end against the full history, independently of model-view compaction. */
export function archiveEnd(s: HistoryState, id?: string) {
  archive(s);
  if (id) (s.historyEnds ??= {})[id] = s.history!.length;
}

/** Call immediately after replacing the model view, so its synthetic messages are not archived. */
export function rebaseHistory(s: HistoryState) { s.historyCursor = s.messages.length; }

/** Read the latest usable summary for a native ACP session. `stateDir` can point at a test fixture. */
export function readCustomCompaction(acpId: string, stateDir: string): { summary: string; tailFromPromptId?: string } | null {
  if (!/^[\w-]+$/.test(acpId)) return null;
  try {
    const state = JSON.parse(fs.readFileSync(path.join(stateDir, `${acpId}.json`), 'utf8')) as HistoryState;
    const c = state.compactSummary;
    return c && typeof c.summary === 'string' && c.summary.trim() ? { summary: c.summary, ...(typeof c.tailFromPromptId === 'string' ? { tailFromPromptId: c.tailFromPromptId } : {}) } : null;
  } catch { return null; }
}

/** Replace a state file atomically; a failed write leaves the previous state in place. */
export function writeState(file: string, value: unknown) {
  const tmp = `${file}.${crypto.randomUUID()}.tmp`;
  try {
    fs.writeFileSync(tmp, JSON.stringify(value), { mode: 0o600, flag: 'wx' });
    fs.renameSync(tmp, file);
  } finally {
    try { fs.unlinkSync(tmp); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; }
  }
}
