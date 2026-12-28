// The guide's text, read from this copy's docs/guide (so it matches the version running and an update brings
// its own), in English or in a translation (docs/guide/<lang>/, topic by topic: one missing or out of step with
// the English shows in English), and found by words, or by meaning too when search by meaning is on (the
// English sections' vectors ship with the app, server/find/shipped-vectors.json).
import fs from 'node:fs';
import path from 'node:path';
import { AGENT_TOPICS, parseTopic, plainText, sectionText, translatedTopic, type GuideSection, type GuideTopic } from '../../shared/guide.ts';
import type { Lang } from '../../shared/i18n.ts';
import { APP_ROOT } from '../config.ts';
import type { DB } from '../db.ts';
import { API_LIST, foundElsewhere, vectorOfText } from '../find/index.ts';
import { meaningOn, queryVector } from '../memory/embed.ts';
import { queryTable, scale, scoreAt } from '../memory/vectors.ts';

export const GUIDE_DIR = path.join(APP_ROOT, 'docs', 'guide');

const read = new Map<Lang, { sig: string; topics: GuideTopic[] }>();

const mtime = (p: string) => {
  try {
    return fs.statSync(p).mtimeMs;
  } catch {
    return 0;
  }
};

/** Every topic, in the files' order, in English or a translation; read again when a file changes. */
export function guideTopics(lang: Lang = 'en'): GuideTopic[] {
  let files: string[] = [];
  try {
    files = fs
      .readdirSync(GUIDE_DIR)
      .filter((f) => /^\d+-[a-z0-9-]+\.md$/.test(f))
      .sort();
  } catch {
    return [];
  }
  const dir = path.join(GUIDE_DIR, lang);
  const sig = files.map((f) => `${f}:${mtime(path.join(GUIDE_DIR, f))}:${lang === 'en' ? 0 : mtime(path.join(dir, f))}`).join('|');
  const had = read.get(lang);
  if (had?.sig === sig) return had.topics;
  const en = lang === 'en' ? null : guideTopics('en');
  const topics = files.map((f, i) => {
    if (!en) return parseTopic(f, fs.readFileSync(path.join(GUIDE_DIR, f), 'utf8'));
    try {
      return translatedTopic(en[i], f, fs.readFileSync(path.join(dir, f), 'utf8')) ?? en[i];
    } catch {
      return en[i];
    }
  });
  read.set(lang, { sig, topics });
  return topics;
}

/** The sections the search box finds (and that ship with vectors): the API is for agents, not there. */
export const guideItems = (): { id: string; text: string }[] =>
  guideTopics()
    .filter((t) => !AGENT_TOPICS.includes(t.id))
    .flatMap((t) => t.sections.map((s) => ({ id: `guide:${t.id}#${s.id}`, text: sectionText(t, s) })));

// ---- finding sections -------------------------------------------------------------------------------

const STOP = new Set(
  'a an and are as at be can do does for from get how i if in into is it its me my of on or so that the their them then there this to up use using want what when where which who why will with you your'.split(' '),
);

/** A word's stem, roughly: "creating", "created", "creates" → "creat". */
const stem = (w: string) => (w.length > 5 ? w.replace(/(ings?|ed|es|s|ly)$/, '') : w.length > 3 ? w.replace(/s$/, '') : w);

const words = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !STOP.has(w))
    .map(stem);

export interface Hit {
  topic: GuideTopic;
  section: GuideSection;
  score: number;
}

interface Doc {
  topic: GuideTopic;
  section: GuideSection;
  title: Map<string, number>;
  body: Map<string, number>;
  len: number;
}

let index: { topics: GuideTopic[]; docs: Doc[]; df: Map<string, number>; avg: number } | null = null;

function count(ws: string[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const w of ws) m.set(w, (m.get(w) ?? 0) + 1);
  return m;
}

function indexOf() {
  const topics = guideTopics();
  if (index?.topics === topics) return index;
  const docs: Doc[] = topics.flatMap((topic) =>
    topic.sections.map((section) => {
      const body = words(plainText(section.text));
      return { topic, section, title: count([...words(section.title), ...words(topic.title)]), body: count(body), len: body.length };
    }),
  );
  const df = new Map<string, number>();
  for (const d of docs) for (const w of new Set([...d.title.keys(), ...d.body.keys()])) df.set(w, (df.get(w) ?? 0) + 1);
  index = { topics, docs, df, avg: docs.reduce((n, d) => n + d.len, 0) / Math.max(1, docs.length) };
  return index;
}

/** Sections by the query's words (BM25, the heading counting thrice), best first. */
export function findByWords(query: string, limit = 8): Hit[] {
  const ix = indexOf();
  const q = [...new Set(words(query))];
  if (!q.length) return [];
  const n = ix.docs.length;
  const out: Hit[] = [];
  for (const d of ix.docs) {
    let score = 0;
    for (const w of q) {
      const tf = (d.body.get(w) ?? 0) + 3 * (d.title.get(w) ?? 0);
      if (!tf) continue;
      const idf = Math.log(1 + (n - (ix.df.get(w) ?? 0) + 0.5) / ((ix.df.get(w) ?? 0) + 0.5));
      score += (idf * tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * (d.len / ix.avg)));
    }
    if (score > 0) out.push({ topic: d.topic, section: d.section, score });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Below this a section is not taken as being about the query (as the search box's own threshold). */
const MIN_SIMILARITY = 0.35;

/** Sections by meaning, when search by meaning is on and answers now (the API topic has no vectors). */
async function findByMeaning(db: DB, query: string, limit: number): Promise<Hit[]> {
  if (!meaningOn(db) || query.trim().length < 3) return [];
  const v = await queryVector(db, query, { wait: false }).catch(() => null);
  if (!v) return [];
  const t = queryTable(v);
  const out: Hit[] = [];
  for (const topic of guideTopics())
    for (const section of AGENT_TOPICS.includes(topic.id) ? [] : topic.sections) {
      const c = vectorOfText(db, sectionText(topic, section));
      if (!c) continue;
      const score = scoreAt(t, c, 0) * scale(c, 0);
      if (score >= MIN_SIMILARITY) out.push({ topic, section, score });
    }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** The section with this id (guideItems; the API's are named the same way). */
function sectionOf(id: string): Omit<Hit, 'score'> | null {
  const [topicId, sectionId] = id.replace(/^guide:/, '').split('#');
  const topic = guideTopics().find((t) => t.id === topicId);
  const section = topic?.sections.find((s) => s.id === sectionId);
  return topic && section ? { topic, section } : null;
}

/**
 * The sections that answer a question: by words and by meaning, the two lists merged by rank; or as Crowler finds them,
 * while it does the searching (server/crowler), the API's too, which have no vectors here.
 */
export async function findSections(db: DB, query: string, limit = 5): Promise<Hit[]> {
  const byCrowler = (await foundElsewhere(query, ['guide', API_LIST], { limit: limit * 2 }))?.map(sectionOf).filter((h) => !!h);
  if (byCrowler?.length) return byCrowler.slice(0, limit).map((h, i) => ({ ...h, score: 1 / (1 + i) }));
  const lists = [findByWords(query, 12), await findByMeaning(db, query, 12)];
  const merged = new Map<string, Hit>();
  for (const list of lists)
    list.forEach((h, i) => {
      const k = `${h.topic.id}#${h.section.id}`;
      const prev = merged.get(k);
      merged.set(k, { ...h, score: (prev?.score ?? 0) + 1 / (20 + i) });
    });
  return [...merged.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}
