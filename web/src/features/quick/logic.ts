// The quick window's logic, apart from how it looks (QuickPage.tsx): what a key does, what a message carries when it starts
// a session or asks the helper model, what a quick answer becomes when it is opened as a session, and which files a quick
// answer can read. Plain functions, checked in logic-test.ts.
import type { Agent } from '@shared/types';

/** The quick window's page: the desktop app shows it in its small floating window. */
export const QUICK_PATH = '/quick';
export const isQuickPage = (pathname: string = location.pathname): boolean => pathname === QUICK_PATH || pathname === `${QUICK_PATH}/`;

export type KeyAction = 'start' | 'ask' | 'close' | null;

/**
 * What a key does in the message box: Enter starts a session, Alt+Enter asks the helper model, Esc closes the window;
 * Shift+Enter is a new line (null: the box keeps it), and a key that is still composing a word (an input method) is
 * left alone. Ctrl or ⌘ with Enter starts too, as it does in the session's own box.
 */
export function keyAction(e: { key: string; shiftKey?: boolean; altKey?: boolean; ctrlKey?: boolean; metaKey?: boolean; isComposing?: boolean; keyCode?: number }): KeyAction {
  if (e.isComposing || e.keyCode === 229) return null;
  if (e.key === 'Escape') return 'close';
  if (e.key !== 'Enter' || e.shiftKey) return null;
  return e.altKey ? 'ask' : 'start';
}

/** A picture that came along (the clipboard's, or a screenshot): base64 PNG. */
export interface Picture {
  data: string;
  name: string;
}
export interface BroughtFile {
  path: string;
  name: string;
  dir?: boolean;
}

/** What the chips hold: which of the clipboard's things are on, the screenshot taken, the files. */
export interface Brought {
  /** The clipboard's text and picture, as they were when the window opened; each is on or off. */
  clipboard: { text: string; image: string | null; useText: boolean; useImage: boolean };
  shot: Picture | null;
  files: BroughtFile[];
}

export const noBrought = (): Brought => ({ clipboard: { text: '', image: null, useText: false, useImage: false }, shot: null, files: [] });

/** The clipboard's text up to this long goes in the message; longer goes as a file, so the message stays readable. */
export const INLINE_CLIPBOARD = 20_000;

const fence = (s: string) => {
  const longest = Math.max(2, ...(s.match(/`+/g) ?? []).map((m) => m.length));
  const f = '`'.repeat(longest + 1);
  return `${f}\n${s}\n${f}`;
};

const utf8Base64 = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

/** The clipboard's words that come along, or null: on, and with something in it. */
const clipText = (b: Brought) => (b.clipboard.useText && b.clipboard.text.trim() ? b.clipboard.text : null);

/** The pictures that come along: the clipboard's, and the screenshot. */
export function pictures(b: Brought): { mediaType: string; data: string; name: string }[] {
  const out: { mediaType: string; data: string; name: string }[] = [];
  if (b.clipboard.useImage && b.clipboard.image) out.push({ mediaType: 'image/png', data: b.clipboard.image, name: 'Clipboard.png' });
  if (b.shot) out.push({ mediaType: 'image/png', data: b.shot.data, name: b.shot.name });
  return out;
}

/** Whether anything comes along. */
export const hasBrought = (b: Brought): boolean => !!clipText(b) || pictures(b).length > 0 || b.files.length > 0;

/** A random id for one press of Start, as the start page makes (the server makes one session for it however often it is sent). */
export function startId(random: () => number = Math.random): string {
  let id = 'new-';
  while (id.length < 16) id += Math.floor(random() * 36).toString(36);
  return id;
}

export interface StartPick {
  agent: Agent;
  acp: string | null;
  model: string | null;
  account: string;
  /** The project's folder and id, or the home folder with no project. */
  cwd: string;
  space: string | null;
}

/** The message that starts a session: the words, the clipboard's text in them (or as a file when long), pictures, files by their paths. */
export function startBody(text: string, pick: StartPick, b: Brought, id: string): Record<string, unknown> {
  const clip = clipText(b);
  const inline = clip !== null && clip.length <= INLINE_CLIPBOARD;
  const prompt = inline ? `${text.trim()}\n\nFrom the clipboard:\n${fence(clip)}` : text.trim();
  const files = clip !== null && !inline ? [{ name: 'Clipboard.txt', data: utf8Base64(clip) }] : [];
  return {
    agent: pick.agent,
    ...(pick.agent === 'acp' ? { acpAgent: pick.acp } : {}),
    prompt,
    model: pick.model ?? undefined,
    account: pick.account || undefined,
    cwd: pick.cwd,
    // Quick: nobody watches it start, so its Finished notice goes out however short its turn.
    extra: { quick: true, ...(pick.space ? { space: pick.space } : {}) },
    images: pictures(b),
    files,
    paths: b.files.map((f) => f.path),
    startId: id,
  };
}

/** Files whose words a quick answer reads (the helper model has no files of its own). */
export const READABLE = /\.(txt|md|markdown|csv|tsv|json|jsonl|ya?ml|toml|ini|cfg|log|xml|html?|css|scss|js|jsx|mjs|cjs|ts|tsx|py|rb|go|rs|java|kt|swift|c|h|cc|cpp|hpp|cs|php|sh|bash|zsh|sql|tex|bib|rst|r|lua|pl)$/i;
/** The most of a file a quick answer reads, in bytes. */
export const READ_MAX = 200_000;

/** The files among these a quick answer cannot read (folders, other kinds): they need a session. */
export const unreadable = (files: BroughtFile[]): BroughtFile[] => files.filter((f) => f.dir || !READABLE.test(f.name));

/** The question for the helper model: the words, the clipboard's text, the readable files' words (`texts`, by path), pictures. */
export function askBody(text: string, b: Brought, texts: Record<string, string> = {}): Record<string, unknown> {
  const clip = clipText(b);
  const files = b.files.filter((f) => typeof texts[f.path] === 'string').map((f) => ({ name: f.name, text: texts[f.path] }));
  const images = pictures(b).map(({ mediaType, data }) => ({ mediaType, data }));
  return { prompt: text.trim(), ...(clip !== null ? { clipboard: clip } : {}), ...(files.length ? { files } : {}), ...(images.length ? { images } : {}) };
}

/** What opening a quick answer as a session sends: the question, and the answer to carry on from, with what came along. */
export function sessionFromAnswer(text: string, answer: string, pick: StartPick, b: Brought, id: string): Record<string, unknown> {
  const body = startBody(text, pick, b, id);
  body.prompt = `${body.prompt}\n\nA quick answer was already given to this; carry on from it, and correct it if it is wrong:\n${fence(answer)}`;
  // Opened in front: someone is looking at it.
  body.extra = { ...(body.extra as object), quick: undefined };
  return body;
}

/** Why a message cannot start yet, in words, or null. */
export function notReady(text: string, agentSetUp: boolean, agentName: string): string | null {
  if (!text.trim()) return 'Write something first';
  if (!agentSetUp) return `${agentName} is not set up: pick another agent, or set it up in Settings → Agents`;
  return null;
}

/** The first line of a message, short, for the notification that says it did not start. */
export const firstLine = (s: string, n = 60): string => {
  const l = s.trim().split(/\r?\n/)[0] ?? '';
  return l.length > n ? `${l.slice(0, n - 1)}…` : l;
};
