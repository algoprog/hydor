// Native compaction is separate from the retained, readable handoff record. Do not serialize arbitrary
// payloads: modern Codex rollouts can carry encrypted compaction state rather than a readable summary.
import type { TimelineItem } from '../shared/types.ts';

export interface NativeContext {
  agent: 'claude' | 'codex';
  summary: string;
  /** Claude's summary message id, or the number of Codex compaction markers through this one. */
  marker: string | number;
  truncated: boolean;
}

const MAX_SUMMARY = 24_000;

function textContent(value: unknown): string {
  if (typeof value === 'string') return value;
  if (!Array.isArray(value)) return '';
  return value.filter((part) => part && part.type === 'text' && typeof part.text === 'string').map((part) => part.text).join('\n');
}

/** Read JSONL already obtained from the source session. Null means there is no usable latest summary. */
export function nativeContext(agent: 'claude' | 'codex', jsonl: string): NativeContext | null {
  let result: NativeContext | null = null;
  let codexMarkers = 0;
  for (const line of jsonl.split('\n')) {
    if (!line.trim()) continue;
    let record: any;
    try { record = JSON.parse(line); } catch { return null; }
    if (!record || typeof record !== 'object') continue;
    if (agent === 'claude') {
      if (record.type === 'system' && record.subtype === 'compact_boundary') result = null;
      if (record.type !== 'user' || !record.isCompactSummary) continue;
      const text = textContent(record.message?.content).trim();
      result = text && typeof record.uuid === 'string' ? { agent, summary: text.slice(0, MAX_SUMMARY), marker: record.uuid, truncated: text.length > MAX_SUMMARY } : null;
    } else if (record.type === 'compacted') {
      codexMarkers++;
      const text = typeof record.payload?.message === 'string' ? record.payload.message.trim() : '';
      result = text ? { agent, summary: text.slice(0, MAX_SUMMARY), marker: codexMarkers, truncated: text.length > MAX_SUMMARY } : null;
    }
  }
  return result;
}

/** Slice the existing full Hydor timeline after the summary's marker; null if the marker is absent. */
export function nativeContextTail(context: NativeContext, items: TimelineItem[]): TimelineItem[] | null {
  let seen = 0;
  const at = items.findIndex((item) => {
    if (item.kind !== 'system') return false;
    if (context.agent === 'claude') return item.id === context.marker && item.text === 'Conversation summary after compaction';
    // Structured turn events also say "Context compacted"; only rollout records use this id prefix.
    if (item.text !== 'Context compacted' || !item.id.startsWith('compact:')) return false;
    return ++seen === context.marker;
  });
  return at < 0 ? null : items.slice(at + 1);
}
