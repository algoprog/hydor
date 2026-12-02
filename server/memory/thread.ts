// What a later message is searched with: the message itself and the conversation around it. A reply like "and the
// second one?" says little alone, so the meaning vector of a request is
// normalize(ctxWeight · v_message + (1 − ctxWeight) · v_thread), where the thread is the session's title, its first
// request and the request before this one (a message from the session's lead counts as one). Words and exact names come
// from the message alone. A message that asks nothing (typed.ts requestText: a subagent's reply, a notification, a
// continuation) is not searched at all.
import type { DB } from '../db.ts';
import type { Deps } from '../features/types.ts';
import { requestVector } from './embed.ts';
import { memoryTuning } from './search.ts';
import { words } from './store.ts';
import { isReply, requestText } from './typed.ts';

/** How much of each part of the thread is embedded. */
export const THREAD_TITLE_CHARS = 200;
export const THREAD_FIRST_CHARS = 1500;
export const THREAD_LAST_CHARS = 800;
/** A message of fewer words than this is not searched by meaning, only by the exact names it holds. */
export const MIN_MEANING_WORDS = 3;

/** The latest typed message of each session, as memory last saw it (the next message's "previous"). */
const lastTyped = new Map<string, string>();
const LAST_KEPT = 500;

/** Remembers a session's latest typed message. */
export function noteTyped(key: string, typed: string) {
  if (!typed) return;
  lastTyped.delete(key);
  lastTyped.set(key, typed);
  if (lastTyped.size > LAST_KEPT) lastTyped.delete(lastTyped.keys().next().value!);
}

/** For tests: forget what was seen. */
export const forgetTyped = () => lastTyped.clear();

const cut = (t: string, n: number) => (t.length > n ? t.slice(0, n) : t);

/** A session's typed messages in order, from its timeline (none when it cannot be read). */
export async function typedMessages(d: Pick<Deps, 'sessions'>, key?: string): Promise<string[]> {
  if (!key) return [];
  try {
    const items = (await d.sessions.timeline(key)).parser.items;
    const out: string[] = [];
    for (const it of items) if (it.kind === 'user' && !it.meta && it.text.trim()) {
      const t = requestText(it.text);
      if (t) out.push(t);
    }
    return out;
  } catch {
    return [];
  }
}

/** The latest typed message of a session (not the one in `except`), for resumes and the notes of a conversation's block. */
export async function lastTypedMessage(d: Pick<Deps, 'sessions'>, key?: string, except?: string): Promise<string | undefined> {
  const all = await typedMessages(d, key);
  for (let i = all.length - 1; i >= 0; i--) if (!except || all[i].trim() !== except.trim()) return cut(all[i], 2000);
  return undefined;
}

/**
 * The thread's text: the session's title, its first typed message and `previous` (else the typed message before `typed`,
 * else the latest one). '' when there is nothing but the message itself.
 */
export async function threadText(d: Pick<Deps, 'sessions'>, key: string | undefined, o: { typed?: string; previous?: string } = {}): Promise<string> {
  if (!key) return '';
  const all = await typedMessages(d, key);
  const title = (d.sessions.summary(key)?.title ?? '').trim();
  const first = all[0] ?? '';
  let previous = o.previous;
  if (previous == null) {
    for (let i = all.length - 1; i >= 0; i--)
      if (!o.typed || all[i].trim() !== o.typed.trim()) {
        previous = all[i];
        break;
      }
  }
  const parts = [cut(title, THREAD_TITLE_CHARS), cut(first, THREAD_FIRST_CHARS), previous && previous.trim() !== first.trim() ? cut(previous, THREAD_LAST_CHARS) : ''];
  return parts.filter((p) => p.trim()).join('\n');
}

/** The mix of two vectors, of length one. */
export function mixVectors(a: Float32Array, b: Float32Array, weightA: number): Float32Array {
  const out = new Float32Array(a.length);
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    out[i] = weightA * a[i] + (1 - weightA) * b[i];
    sum += out[i] * out[i];
  }
  const n = Math.sqrt(sum) || 1;
  for (let i = 0; i < out.length; i++) out[i] /= n;
  return out;
}

export interface MessageQuery {
  /** What the person typed: the words and exact names to search by ('' when nothing was typed). */
  typed: string;
  /** The vector to search by meaning with; null when there is none (too few words, nothing typed, or no model). */
  vector: Float32Array | null;
}

/**
 * What to search with for a message of a session: its typed part, and its meaning vector mixed with the thread's.
 * Records the message as the session's latest typed one, so the next message's thread has it as "previous".
 */
export async function messageQuery(db: DB, d: Pick<Deps, 'sessions'>, key: string | undefined, text: string): Promise<MessageQuery> {
  const typed = requestText(text);
  if (!typed) return { typed: '', vector: null };
  const previous = key ? lastTyped.get(key) : undefined;
  if (key) noteTyped(key, typed);
  if (words(typed).length < MIN_MEANING_WORDS) return { typed, vector: null };
  const own = await requestVector(db, typed);
  if (!own) return { typed, vector: null };
  // A subagent's reply is searched by what it says (replyCtxWeight 1): the lead's thread mixed in made it find less.
  const w = isReply(text) ? memoryTuning.replyCtxWeight : memoryTuning.ctxWeight;
  if (w >= 1) return { typed, vector: own };
  const thread = await threadText(d, key, { typed, previous });
  if (!thread) return { typed, vector: own };
  const around = await requestVector(db, thread);
  return { typed, vector: around ? mixVectors(own, around, w) : own };
}
