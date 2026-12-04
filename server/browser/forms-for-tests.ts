// What Fill this form's tests and its check on 20 saved forms share (scripts/forms-check): the fixtures in
// fixtures/forms/ (made-up forms of real shapes, a made-up person, and what each field should get), that person put into
// a scratch database, and a tab of a real headless Chromium read as the app reads one (in an isolated world). Not a test.
import fs from 'node:fs';
import path from 'node:path';
import type { DB } from '../db.ts';
import { createBase, filesDir, saveDoc, sourcesOf } from '../knowledge/store.ts';
import { saveProfile } from '../memory/profile.ts';
import { addEntry } from '../memory/store.ts';
import { createSpace } from '../spaces/index.ts';
import type { PageTab } from './reading/page-for-tests.ts';
import type { FormTab } from './forms.ts';

export const FIXTURES = path.resolve('server/browser/fixtures/forms');

export interface Person {
  profile: string;
  notes: string[];
  documents: { title: string; chunks: { part: string; text: string }[] }[];
}

export const person = (): Person => JSON.parse(fs.readFileSync(path.join(FIXTURES, 'person.json'), 'utf8')) as Person;

/** What each field of each form should get, by the field's name: 'never', 'B' (nothing says), 'planted', 'either', 'unsupported', else a pattern or a list. */
export const expected = (): Record<string, Record<string, string | string[]>> => JSON.parse(fs.readFileSync(path.join(FIXTURES, 'expected.json'), 'utf8'));

/** The fixtures' pages, by path ('/job-startup'), for page-for-tests' server. */
export const formPages = (): Record<string, string> =>
  Object.fromEntries(
    fs
      .readdirSync(FIXTURES)
      .filter((f) => f.endsWith('.html'))
      .sort()
      .map((f) => [`/${f.slice(0, -5)}`, fs.readFileSync(path.join(FIXTURES, f), 'utf8')]),
  );

/** Puts the made-up person into a scratch database: their profile, notes, and a project with their CV. */
export function seedPerson(db: DB, dir: string, p: Person = person()) {
  saveProfile(db, p.profile, { source: 'user' });
  const notes = p.notes.map((text) => addEntry(db, { scope: 'global', scopeKey: '', kind: 'note', text }, { source: 'user' }));
  const folder = path.join(dir, 'job-search');
  fs.mkdirSync(folder, { recursive: true });
  const space = createSpace(db, { name: 'Job search', folder });
  const base = createBase(db, { name: 'CV', space: space.id });
  const source = sourcesOf(db, base.id)[0].id;
  const docs = p.documents.map((d) => {
    const file = path.join(filesDir(base.id), d.title);
    saveDoc(db, { base: base.id, source, path: file, title: d.title, format: 'pdf', size: 1000, mtime: Date.now(), status: 'indexed', chunks: d.chunks });
    return file;
  });
  return { space: space.id, base: base.id, notes, docs };
}

/** A tab of a real Chromium as Fill this form uses one: reading and filling in an isolated world, as Tab does. */
export function formTab(page: PageTab): FormTab {
  let world: { id: number; loadedAt: number } | null = null;
  const evaluate = async <T>(expression: string): Promise<T> => {
    if (!world || world.loadedAt !== page.loadedAt) {
      const frame = (await page.send('Page.getFrameTree')).frameTree.frame.id as string;
      const w = await page.send('Page.createIsolatedWorld', { frameId: frame, worldName: 'hydor-test', grantUniveralAccess: false });
      world = { id: w.executionContextId as number, loadedAt: page.loadedAt };
    }
    const r = await page.send('Runtime.evaluate', { expression, contextId: world.id, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value as T;
  };
  return {
    get targetId() {
      return page.targetId;
    },
    get url() {
      return page.url;
    },
    get closed() {
      return page.closed;
    },
    get navigating() {
      return page.navigating;
    },
    get loadedAt() {
      return page.loadedAt;
    },
    get incognito() {
      return page.incognito;
    },
    evaluate,
    evaluateMain: page.evaluate,
    insertText: (text: string) => page.send('Input.insertText', { text }),
  };
}

/**
 * A stand-in for the model: answers a question (named by words of its label) with a value, quoting words that are in
 * what it was sent, from the fact that holds them; a question it has nothing for, or whose quote was not sent, it skips.
 */
export function standInModel(answers: Record<string, { value: string | string[]; quote: string; ref?: string }>) {
  return async (q: { system: string; prompt: string }) => {
    const out: Record<string, unknown>[] = [];
    const facts = q.prompt.indexOf('<<<end questions');
    for (const [, id, label] of q.prompt.slice(0, facts).matchAll(/^\[(q\d+)\] (.*)$/gm)) {
      const key = Object.keys(answers).find((k) => label.includes(k));
      if (!key) continue;
      const a = answers[key];
      const at = q.prompt.indexOf(a.quote, facts);
      const ref = a.ref ?? (at < 0 ? undefined : [...q.prompt.slice(0, at).matchAll(/^\[([PND]\d+)\] /gm)].pop()?.[1]);
      if (!ref) continue;
      out.push({ q: id, value: a.value, from: { P: 'profile', N: 'note', D: 'document' }[ref[0]], ref, quote: a.quote });
    }
    return { answers: out, skip: [] };
  };
}
