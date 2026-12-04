// Add what Hydor knows: on your press, the words in an AI site's message box are read, your profile's lines and notes that fit
// them are found on this computer, and the block you pick is typed at the start of the box. Nothing is sent: no key is pressed,
// nothing is clicked, and no adapter names a send button. No network request is made here.
import { GIVE_TICKED, type AiAdapter, type GiveLine, type GivePreview, type GiveResult } from '../../../shared/ai-sites.ts';
import { HttpError } from '../../auth.ts';
import { redact } from '../../connections/vault.ts';
import type { DB } from '../../db.ts';
import { userProfile } from '../../memory/profile.ts';
import { redactSecrets } from '../../memory/secrets.ts';
import { matchLines, matchLocal, matchVector, noteProjects } from '../local-match.ts';
import { rememberable } from '../rememberable.ts';
import { boxMissing } from './health.ts';
import { boxScript, type BoxRead } from './reader-script.ts';

/** What Give needs of a tab (a Tab is one). */
export interface GivePage {
  url: string;
  incognito: boolean;
  evaluate<T>(expression: string): Promise<T>;
  insertText(text: string): Promise<'ok' | 'dialog'>;
}

export interface GiveDeps {
  db: DB;
  adapters: () => AiAdapter[];
  max: () => number;
  /** How long the page gets to take in what was typed, before it is read back (ms). */
  settle?: number;
}

const PROFILE_LINES = 5;
const NOTE_LINES = 10;
const TYPED_MAX = 2000;
const LINE_MAX = 600;

/** A text with every key and every vault value taken out: what may go into a box. */
export const forTheBox = (text: string) => redact(redactSecrets(text));

function siteOf(d: GiveDeps, page: GivePage): AiAdapter {
  const r = rememberable(d.db, page, 'ai-give', d.adapters());
  if (r.ok) return r.adapter;
  if (r.why === 'private') throw new HttpError(409, 'Nothing runs in a private tab');
  throw new HttpError(409, r.why === 'off' ? 'Add what Hydor knows is off for this site' : 'This page is not an AI chat site Hydor knows');
}

const readBox = async (page: GivePage, a: AiAdapter, act: 'read' | 'focus') => page.evaluate<BoxRead>(boxScript(a, act));

/** The profile's lines: its text without headings, list marks or empty lines. */
export function profileLines(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim())
    .filter((l) => l && !/^#/.test(l));
}

const cut = (s: string) => (s.length > LINE_MAX ? `${s.slice(0, LINE_MAX - 1).trimEnd()}…` : s);

export async function givePreview(d: GiveDeps, page: GivePage, o: { project?: string } = {}): Promise<GivePreview> {
  const a = siteOf(d, page);
  const projects = noteProjects(d.db);
  const project = o.project && projects.some((p) => p.key === o.project) ? o.project : undefined;
  const box = await readBox(page, a, 'read');
  if (!box.found) {
    boxMissing(d.db, a);
    throw new HttpError(409, `Hydor can’t find the message box on this ${a.name} page`);
  }
  const typed = box.text.trim().slice(0, TYPED_MAX);
  const vector = typed ? await matchVector(d.db, typed) : null;
  const lines = profileLines(userProfile(d.db)?.text ?? '');
  // The lines that fit what was typed; with nothing typed, or none that fits, the first lines, unticked.
  const fit = typed ? await matchLines(d.db, typed, lines, vector, PROFILE_LINES) : [];
  const shown = fit.length ? fit : lines.slice(0, PROFILE_LINES).map((_, i) => i);
  const items: GiveLine[] = shown.map((i) => ({ id: -(i + 1), kind: 'profile', text: cut(forTheBox(lines[i])), place: 'Your profile', ticked: fit.length > 0 }));
  if (typed) {
    const notes = await matchLocal(d.db, typed, { sources: ['notes'], project, limit: NOTE_LINES, vector });
    for (const n of notes) items.push({ id: Number(n.ref), kind: 'note', text: cut(forTheBox(n.passage)), place: n.place, ticked: true });
  }
  let ticked = 0;
  for (const it of items) it.ticked = it.ticked && ticked++ < GIVE_TICKED;
  return { site: { id: a.id, name: a.name, host: a.hosts[0] }, empty: !typed, items, projects, ...(project ? { project } : {}), max: d.max() };
}

/** Spaces and line breaks aside: a rich editor splits lines into paragraphs of its own. */
const squash = (s: string) => s.replace(/[\s​﻿]+/g, '');

/** Types the block at the start of the message box, and reads the box back. Anything else is left to you to copy. */
export async function giveInsert(d: GiveDeps, page: GivePage, o: { text: string }): Promise<GiveResult> {
  const a = siteOf(d, page);
  if (typeof o.text !== 'string' || !o.text.trim()) throw new HttpError(400, 'text should be the block to put in');
  const text = forTheBox(o.text.replace(/\r\n?/g, '\n')).trim();
  const max = d.max();
  if (text.length > max) throw new HttpError(400, `The block is ${text.length.toLocaleString('en')} characters, and at most ${max.toLocaleString('en')} go in (Browser settings → AI sites)`);
  const box = await readBox(page, a, 'focus');
  if (!box.found) {
    boxMissing(d.db, a);
    return { ok: false, text, why: 'no-box' };
  }
  if (!box.focused) return { ok: false, text, why: 'no-box' };
  const typed = await page.insertText(box.text.trim() ? `${text}\n\n` : text);
  if (typed === 'dialog') return { ok: false, text, why: 'dialog' };
  await new Promise((r) => setTimeout(r, d.settle ?? 150));
  const after = await readBox(page, a, 'read');
  return after.found && squash(after.text).startsWith(squash(text)) ? { ok: true } : { ok: false, text, why: 'mismatch' };
}
