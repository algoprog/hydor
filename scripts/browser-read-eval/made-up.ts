// A corpus and questions made up to rehearse the step-0 scripts end to end (eval.ts --made-up, reads-eval-test.ts): 60 pages
// (12 topics of 5; two topics in Greek), 20 questions (8 about a detail only a body has, 6 about the topic, 4 vague, 2 in
// Greek), and a stand-in for the embedding model that makes a vector of a text's words. Nothing here is real: it shows the
// scripts run and that the go rule says GO when bodies hold what the titles lack and STOP when they do not.
//   'bodies': generic titles ("Notes: cooking, part 3"); each body holds one detail with a made-up word, and the body questions ask for it.
//   'titles': the made-up word is in the title and the body is the same filler everywhere, so full text cannot help.
import type { DB } from '../../server/db.ts';
import { kvSet } from '../../server/db.ts';
import { setEmbedderForTests } from '../../server/memory/embed.ts';
import { addVisit, table as historyTable } from '../../server/browser/history.ts';
import { readTables, saveRead } from '../../server/browser/reads/store.ts';
import { PREFS_KEY } from '../../server/browser/reads/switch.ts';
import { mulberry32, type Question } from './eval.ts';

const TOPICS = ['cooking', 'astronomy', 'gardening', 'cycling', 'compilers', 'chess', 'photography', 'sailing', 'pottery', 'chemistry'];
const GREEK_TOPICS = ['μαγειρική', 'αστρονομία'];
const SYL = 'ka ro mi tu ve lo sa ne di pu fo ba ze hi'.split(' ');
const GSYL = 'κα ρο μι του βε λο σα νε δι πυ φο μπα'.split(' ');
const DAY = 24 * 3600 * 1000;
export const MADE_UP_NOW = Date.parse('2026-12-03T10:00:00Z');

const FILLER = 'The page goes on for a while with ordinary sentences about the weather, the timetable and a long list of other things people write. ';
const GFILLER = 'Η σελίδα συνεχίζει για αρκετή ώρα με συνηθισμένες προτάσεις για τον καιρό και τα δρομολόγια και πολλά άλλα πράγματα που γράφουν οι άνθρωποι. ';
const FILLER_WORDS = new Set((FILLER + GFILLER).toLowerCase().match(/[\p{L}\p{N}]+/gu));

/** A made-up vector of a text: its words (4 letters or more, not the filler's), unit length. Texts that share words are close. */
export function unit(t: string): Float32Array {
  const v = new Float32Array(768);
  for (const w of t.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    if (w.length < 4 || FILLER_WORDS.has(w)) continue;
    let h = 7;
    for (const c of w) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    v[h % 768] += 1;
  }
  const norm = Math.hypot(...v) || 1;
  return v.map((x) => x / norm) as Float32Array;
}

/** Puts the stand-in where the model goes (setEmbedderForTests(null) takes it away). */
export const setMadeUpEmbedder = () => setEmbedderForTests(async (texts) => texts.map(unit));

export interface MadeUpPage {
  url: string;
  title: string;
  text: string;
  topic: string;
  coined: string;
  greek: boolean;
}

export function madeUpPages(variant: 'bodies' | 'titles' = 'bodies'): MadeUpPage[] {
  const rng = mulberry32(42);
  const used = new Set<string>();
  const coin = (syl: string[]) => {
    for (;;) {
      const w = Array.from({ length: 3 }, () => syl[Math.floor(rng() * syl.length)]).join('');
      if (!used.has(w)) return used.add(w), w;
    }
  };
  const pages: MadeUpPage[] = [];
  [...TOPICS, ...GREEK_TOPICS].forEach((topic, ti) => {
    const greek = ti >= TOPICS.length;
    for (let part = 1; part <= 5; part++) {
      const coined = coin(greek ? GSYL : SYL);
      const n = 10 + Math.floor(rng() * 80);
      const slug = `${greek ? 'g' : 'p'}${ti}-${part}`;
      const about = greek ? `Αυτή η σελίδα είναι για ${topic}. ` : `This page is about ${topic}. `;
      const detail =
        variant === 'bodies'
          ? greek
            ? `Η ρύθμιση ${coined} είναι ${n} στο μέρος ${part}.`
            : `The ${coined} setting is ${n} in part ${part}.`
          : '';
      const filler = (greek ? GFILLER : FILLER).repeat(5);
      const text = variant === 'bodies' ? `${about}${filler}\n${detail}\n${filler}` : `${filler}\n${filler}`;
      const title = variant === 'bodies' ? (greek ? `Σημειώσεις: ${topic}, μέρος ${part}` : `Notes: ${topic}, part ${part}`) : greek ? `${topic} ${coined} μέρος ${part}` : `${topic} ${coined} part ${part}`;
      pages.push({ url: `https://notes${ti}.example.org/${slug}`, title, text, topic, coined, greek });
    }
  });
  return pages;
}

export function madeUpQuestions(pages: MadeUpPage[]): Question[] {
  const at = (ti: number, part: number) => pages[ti * 5 + part - 1];
  const qs: Question[] = [];
  const add = (stratum: Question['stratum'], text: string, p: MadeUpPage) => qs.push({ id: `q${qs.length + 1}`, stratum, text, answers: [p.url] });
  // 8 about a detail of the body (the made-up word, as a person remembers a name or a number).
  for (const [ti, part] of [[0, 2], [1, 4], [2, 1], [3, 5], [4, 3], [5, 2], [6, 4], [7, 1]]) add('body', `what was the ${at(ti, part).coined} setting`, at(ti, part));
  // 6 about the topic, in words the title and the body both have.
  for (const [ti, part] of [[0, 3], [1, 1], [2, 5], [3, 2], [8, 3], [9, 4]]) add('topic', `notes about ${at(ti, part).topic} part ${part}`, at(ti, part));
  // 4 vague: the topic and half a remembered word.
  for (const [ti, part] of [[4, 1], [5, 5], [6, 2], [7, 3]]) add('vague', `that ${at(ti, part).topic} page with the ${at(ti, part).coined} thing`, at(ti, part));
  // 2 in Greek.
  for (const [ti, part] of [[10, 2], [11, 4]]) add('language', `ποια ήταν η ρύθμιση ${at(ti, part).coined}`, at(ti, part));
  return qs;
}

/** Puts the made-up pages in a database as read (history rows, text, passages), and returns the questions. */
export function loadMadeUp(db: DB, variant: 'bodies' | 'titles' = 'bodies'): { pages: MadeUpPage[]; questions: Question[] } {
  kvSet(db, PREFS_KEY, JSON.stringify({ rememberPages: true, rememberNever: [] }));
  historyTable(db);
  readTables(db);
  const pages = madeUpPages(variant);
  pages.forEach((p, i) => {
    const t = MADE_UP_NOW - (60 - i) * DAY;
    addVisit(db, p.url, p.title, false, t);
    saveRead(db, { url: p.url, title: p.title, text: p.text, why: 'dwell' }, t + 1000);
  });
  // The questions for 'titles' ask for the word that only the title has.
  const questions = madeUpQuestions(pages);
  return { pages, questions };
}
