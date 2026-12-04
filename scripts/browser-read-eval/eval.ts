// Step 0 of Search everything you've read (docs/plans/browser-features/3-memory-forms.md): does the full text of the pages read
// find them better than their titles? On the person's own corpus (capture.ts) and 50 questions they wrote beforehand, five ways
// of searching are compared:
//   A  today's address bar: words over titles and addresses, meaning over their vectors (findBrowsing)
//   B  the words of the query against the passages (FTS5, bm25)
//   C  the meaning of the query against the passages' vectors, a page by its best passage
//   D  B and C fused by rank, as the feature would do it
//   D′ D with A's ranks fused in
// Per question: recall@5 (an answer page in the first 5) and MRR@10. Then a paired bootstrap over the questions (10,000
// resamples, 95% interval) of D − A in recall@5, overall and by kind of question, and the go rule:
//   go only if D − A ≥ +0.15 with the interval's lower end above 0, no kind of question worse than −0.05, and the topic
//   questions not worse (D ≥ A − 0.02). Anything less is "not clearly", and the answer is stop.
// No threshold or weight is fitted on the questions: the arms are the product's own, with its own constants.
//
//   OUTDIR=dist/dev node scripts/build-server.mjs scripts/browser-read-eval/eval.ts
//   DATA_DIR=/tmp/hydor-read-eval/data node dist/dev/eval.js --db /tmp/hydor-read-eval/corpus.db --questions ~/questions.json [--out ~/report.json]
//   (add --made-up to rehearse on a corpus and questions made up for the test; nothing of yours is read then)
import fs from 'node:fs';
import path from 'node:path';
import { openDb, kvSet, type DB } from '../../server/db.ts';
import { fuse } from '../../server/browser/fuse.ts';
import { historyUrl, plainUrl } from '../../server/browser/history.ts';
import { browsingAlike, fillBrowserVectors } from '../../server/browser/meaning.ts';
import { readOfUrl, readTables, readsStatus } from '../../server/browser/reads/store.ts';
import { searchReads } from '../../server/browser/reads/search.ts';
import { findBrowsing } from '../../server/browser/search.ts';
import { requestVector } from '../../server/memory/embed.ts';
import { VECTOR_MODEL } from '../../server/memory/vectors.ts';

export const STRATA = ['body', 'topic', 'vague', 'language'] as const;
export type Stratum = (typeof STRATA)[number];
/** What the plan asks for: 20 about a detail in the body, 15 about the topic in the person's own words, 10 vague, 5 in another language. */
export const PLANNED: Record<Stratum, number> = { body: 20, topic: 15, vague: 10, language: 5 };
export const ARMS = ['A', 'B', 'C', 'D', 'Dprime'] as const;
export type Arm = (typeof ARMS)[number];

export interface Question {
  id: string;
  stratum: Stratum;
  text: string;
  /** The one to three pages that answer it, by address. */
  answers: string[];
}

export const GO = { gain: 0.15, stratumWorse: -0.05, topicWorse: -0.02 };

// ---- the pure parts ---------------------------------------------------------------------------------------------

/** What two addresses of one page share: no scheme, www., fragment or lone slash at the end. */
export const pageKey = (url: string) => plainUrl((historyUrl(url) ?? url).replace(/#.*$/s, '')).replace(/\/$/, '');

export function metricsOf(ranked: string[], answers: Set<string>): { recall5: number; rr10: number } {
  const keys = ranked.map(pageKey);
  const first = keys.findIndex((k) => answers.has(k));
  return { recall5: first >= 0 && first < 5 ? 1 : 0, rr10: first >= 0 && first < 10 ? 1 / (first + 1) : 0 };
}

/** A small seeded generator, so a report can be made again. */
export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** The mean of paired differences and its 95% percentile interval over `resamples` resamples of the pairs. */
export function bootstrap(diffs: number[], resamples = 10_000, rng: () => number = mulberry32(1)): { mean: number; lo: number; hi: number } {
  if (!diffs.length) return { mean: 0, lo: 0, hi: 0 };
  const n = diffs.length;
  const means = new Float64Array(resamples);
  for (let r = 0; r < resamples; r++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += diffs[Math.floor(rng() * n)];
    means[r] = s / n;
  }
  means.sort();
  return { mean: mean(diffs), lo: means[Math.floor(0.025 * resamples)], hi: means[Math.min(resamples - 1, Math.floor(0.975 * resamples))] };
}

export interface Gap {
  mean: number;
  lo: number;
  hi: number;
  n: number;
}
export interface Verdict {
  verdict: 'GO' | 'STOP';
  reasons: string[];
}

/** The go rule, on D − A in recall@5 overall and by kind of question. */
export function goRule(overall: Gap, strata: Partial<Record<Stratum, Gap>>): Verdict {
  const reasons: string[] = [];
  const f = (x: number) => (x >= 0 ? '+' : '') + x.toFixed(3);
  if (overall.mean < GO.gain) reasons.push(`D − A in recall@5 is ${f(overall.mean)}, under +${GO.gain}`);
  if (!(overall.lo > 0)) reasons.push(`the interval's lower end is ${f(overall.lo)}, not above 0`);
  for (const [k, g] of Object.entries(strata) as [Stratum, Gap][]) if (g.n && g.mean < GO.stratumWorse) reasons.push(`${k} questions are ${f(g.mean)}, worse than ${GO.stratumWorse}`);
  const topic = strata.topic;
  if (topic?.n && topic.mean < GO.topicWorse) reasons.push(`the topic questions are ${f(topic.mean)}: D should be at least A ${GO.topicWorse}`);
  return reasons.length ? { verdict: 'STOP', reasons } : { verdict: 'GO', reasons: [`D − A in recall@5 is ${f(overall.mean)} (95% interval ${f(overall.lo)} to ${f(overall.hi)}), and no kind of question is worse than ${GO.stratumWorse}`] };
}

export function checkQuestions(qs: unknown): Question[] {
  if (!Array.isArray(qs) || !qs.length) throw new Error('The questions file should be a list of { id, stratum, text, answers }.');
  const ids = new Set<string>();
  return qs.map((q, i) => {
    const o = q as Partial<Question>;
    if (typeof o.id !== 'string' || !o.id || ids.has(o.id)) throw new Error(`Question ${i + 1}: a different id each.`);
    ids.add(o.id);
    if (!(STRATA as readonly unknown[]).includes(o.stratum)) throw new Error(`Question ${o.id}: stratum should be one of ${STRATA.join(', ')}.`);
    if (typeof o.text !== 'string' || !o.text.trim()) throw new Error(`Question ${o.id}: write the question.`);
    if (!Array.isArray(o.answers) || o.answers.length < 1 || o.answers.length > 3 || o.answers.some((a) => typeof a !== 'string' || !historyUrl(a))) throw new Error(`Question ${o.id}: one to three answer pages, each an address.`);
    return { id: o.id, stratum: o.stratum as Stratum, text: o.text.trim(), answers: o.answers };
  });
}

// ---- the run ----------------------------------------------------------------------------------------------------

export interface EvalOptions {
  resamples?: number;
  seed?: number;
  /** The least cosine for meaning (the product's own, unless a made-up embedder needs another). */
  min?: number;
  /** Wait this long for the model's vector of a question (ms). */
  vectorWaitMs?: number;
  log?: (s: string) => void;
}

export interface QuestionResult {
  id: string;
  stratum: Stratum;
  /** Per arm: recall@5, MRR@10. */
  arms: Record<Arm, { recall5: number; rr10: number }>;
}

export interface Report {
  questions: number;
  byStratum: Record<Stratum, number>;
  /** The kinds of question that were asked fewer times than planned, or more. */
  planned: Record<Stratum, number>;
  /** The share of answer pages that had text kept, and the answer pages the corpus did not have at all. */
  coverage: { answerPages: number; withText: number; share: number; notInCorpus: number };
  meaning: boolean;
  arms: Record<Arm, { recall5: number; mrr10: number }>;
  recall5ByStratum: Record<Stratum, Record<Arm, number>>;
  gaps: { 'D-A': Gap; 'Dprime-A': Gap; byStratum: Partial<Record<Stratum, Gap>> };
  verdict: Verdict;
  timing: { pages: number; passages: number; embedSeconds: number; embedSecondsPerPage: number; scanMs: number | null };
  perQuestion: QuestionResult[];
}

/** Makes the vectors that wait, and says how long it took. */
async function embedAll(db: DB, log: (s: string) => void): Promise<number> {
  const t = Date.now();
  let made = 0;
  for (;;) {
    const n = await fillBrowserVectors(db, { wait: true, limit: 64 });
    if (n < 0) throw new Error('The embedding model could not answer: turn search by meaning on (Settings → Memory) and check its Python, or the arms that use meaning are empty.');
    if (n === 0) break;
    made += n;
    if (made % 640 < 64) log(`  ${made} vectors made`);
  }
  return (Date.now() - t) / 1000;
}

export async function runEval(db: DB, questions: Question[], o: EvalOptions = {}): Promise<Report> {
  const log = o.log ?? (() => {});
  readTables(db);
  const embedSeconds = await embedAll(db, log);
  const st = readsStatus(db, VECTOR_MODEL);
  // The answers, as pages of the corpus.
  const answerKeys = new Map(questions.map((q) => [q.id, new Set(q.answers.map(pageKey))]));
  const seen = new Set<string>();
  let withText = 0;
  let notInCorpus = 0;
  for (const q of questions)
    for (const a of q.answers) {
      if (seen.has(pageKey(a))) continue;
      seen.add(pageKey(a));
      const r = readOfUrl(db, a);
      if (!r) notInCorpus++;
      else if (r.text) withText++;
    }
  const scans: number[] = [];
  const results: QuestionResult[] = [];
  let meaning = true;
  for (const q of questions) {
    // One vector of the question for every arm.
    const vector = await requestVector(db, q.text, o.vectorWaitMs ?? 20_000);
    if (!vector) meaning = false;
    const urls = (arm: Arm, list: { url?: string }[]) => list.flatMap((x) => (x.url ? [x.url] : []));
    const A = urls('A', await findBrowsing(db, q.text, { kinds: ['history'], vector, top: 10, ...(o.min !== undefined ? { min: o.min } : {}) }));
    const read = async (arm: 'words' | 'meaning' | 'both') => urls('D', await searchReads(db, q.text, { arm, limit: 10, vector, everything: true, waitMs: 0, ...(o.min !== undefined ? { min: o.min } : {}) }));
    const B = await read('words');
    const C = await read('meaning');
    const D = await read('both');
    // D′ is D with the titles' and addresses' order fused in (by pages: keys, then back to the first address given).
    const first = new Map<string, string>();
    for (const u of [...D, ...A]) if (!first.has(pageKey(u))) first.set(pageKey(u), u);
    const Dp = fuse(D.map(pageKey), A.map(pageKey)).map((k) => first.get(k)!);
    const ranked: Record<Arm, string[]> = { A, B, C, D, Dprime: Dp };
    const want = answerKeys.get(q.id)!;
    results.push({ id: q.id, stratum: q.stratum, arms: Object.fromEntries(ARMS.map((a) => [a, metricsOf(ranked[a], want)])) as QuestionResult['arms'] });
    if (vector) {
      const t = performance.now();
      await browsingAlike(db, q.text, ['passage'], { vector, limit: 50, min: 0 });
      scans.push(performance.now() - t);
    }
  }
  const arms = Object.fromEntries(ARMS.map((a) => [a, { recall5: mean(results.map((r) => r.arms[a].recall5)), mrr10: mean(results.map((r) => r.arms[a].rr10)) }])) as Report['arms'];
  const diff = (arm: Arm, rs: QuestionResult[]) => rs.map((r) => r.arms[arm].recall5 - r.arms.A.recall5);
  const rng = mulberry32(o.seed ?? 1);
  const gap = (arm: Arm, rs: QuestionResult[]): Gap => ({ ...bootstrap(diff(arm, rs), o.resamples ?? 10_000, rng), n: rs.length });
  const byStratum: Partial<Record<Stratum, Gap>> = {};
  const recall5ByStratum = {} as Report['recall5ByStratum'];
  for (const s of STRATA) {
    const rs = results.filter((r) => r.stratum === s);
    if (rs.length) byStratum[s] = gap('D', rs);
    recall5ByStratum[s] = Object.fromEntries(ARMS.map((a) => [a, mean(rs.map((r) => r.arms[a].recall5))])) as Record<Arm, number>;
  }
  const overall = gap('D', results);
  const verdict = meaning ? goRule(overall, byStratum) : ({ verdict: 'STOP', reasons: ['the model gave no vector for some questions, so meaning (arms C and D) was not measured: run again with search by meaning on'] } as Verdict);
  const count = Object.fromEntries(STRATA.map((s) => [s, questions.filter((q) => q.stratum === s).length])) as Record<Stratum, number>;
  scans.sort((a, b) => a - b);
  return {
    questions: questions.length,
    byStratum: count,
    planned: PLANNED,
    coverage: { answerPages: seen.size, withText, share: seen.size ? withText / seen.size : 0, notInCorpus },
    meaning,
    arms,
    recall5ByStratum,
    gaps: { 'D-A': overall, 'Dprime-A': gap('Dprime', results), byStratum },
    verdict,
    timing: { pages: st.pages, passages: st.passages, embedSeconds, embedSecondsPerPage: st.pages ? embedSeconds / st.pages : 0, scanMs: scans.length ? scans[Math.floor(scans.length / 2)] : null },
    perQuestion: results,
  };
}

export function summary(r: Report): string {
  const f = (x: number) => x.toFixed(2);
  const g = (x: Gap) => `${x.mean >= 0 ? '+' : ''}${x.mean.toFixed(3)} (95%: ${x.lo.toFixed(3)} to ${x.hi.toFixed(3)}, ${x.n} questions)`;
  const lines = [
    `${r.questions} questions (${STRATA.map((s) => `${r.byStratum[s]} ${s}`).join(', ')}); planned ${STRATA.map((s) => `${PLANNED[s]} ${s}`).join(', ')}.`,
    `Answer pages with text: ${r.coverage.withText} of ${r.coverage.answerPages} (${(r.coverage.share * 100).toFixed(0)}%)${r.coverage.notInCorpus ? `; ${r.coverage.notInCorpus} not in the corpus at all` : ''}.`,
    '',
    'arm        recall@5   MRR@10',
    ...ARMS.map((a) => `${(a === 'Dprime' ? "D′" : a).padEnd(9)}  ${f(r.arms[a].recall5).padStart(7)}   ${f(r.arms[a].mrr10).padStart(7)}`),
    '',
    'recall@5 by kind of question (A → D):',
    ...STRATA.filter((s) => r.byStratum[s]).map((s) => `  ${s.padEnd(9)} ${f(r.recall5ByStratum[s].A)} → ${f(r.recall5ByStratum[s].D)}   D − A ${g(r.gaps.byStratum[s]!)}`),
    '',
    `D − A in recall@5: ${g(r.gaps['D-A'])}`,
    `D′ − A in recall@5: ${g(r.gaps['Dprime-A'])}`,
    '',
    `Verdict: ${r.verdict.verdict}`,
    ...r.verdict.reasons.map((x) => `  - ${x}`),
    '',
    `Measured here: ${r.timing.pages} pages, ${r.timing.passages} passages; embedding ${r.timing.embedSeconds.toFixed(0)} s (${r.timing.embedSecondsPerPage.toFixed(2)} s a page, with their titles); one scan of the passages' vectors ${r.timing.scanMs === null ? 'not measured' : `${r.timing.scanMs.toFixed(0)} ms`}.`,
    ...(r.verdict.verdict === 'GO' ? ['', 'Go: next the read rule is checked on two weeks of real use (the plan: judge 100 random decisions).'] : []),
  ];
  return lines.join('\n');
}

// ---- the command ------------------------------------------------------------------------------------------------

async function main() {
  const argv = process.argv.slice(2);
  const arg = (n: string) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : undefined);
  const madeUp = argv.includes('--made-up');
  if (!process.env.DATA_DIR?.startsWith('/tmp/')) throw new Error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  const dbPath = arg('--db') ?? (madeUp ? path.join(process.env.DATA_DIR, 'made-up.db') : undefined);
  if (!dbPath) throw new Error('--db is the corpus made by capture.ts (a file under /tmp), --questions your questions.');
  if (!path.resolve(dbPath).startsWith('/tmp/')) throw new Error('The corpus holds the words of your pages: keep it under /tmp.');
  const db = openDb(dbPath, { cacheMb: 64 });
  let questions: Question[];
  let min: number | undefined;
  if (madeUp) {
    const { loadMadeUp, setMadeUpEmbedder } = await import('./made-up.ts');
    questions = loadMadeUp(db).questions;
    setMadeUpEmbedder();
    min = 0.1;
  } else {
    const file = arg('--questions');
    if (!file) throw new Error('--questions is your list of questions: [{ "id", "stratum": "body|topic|vague|language", "text", "answers": [address, …] }].');
    questions = checkQuestions(JSON.parse(fs.readFileSync(file, 'utf8')));
    kvSet(db, 'memory.meaning', '1');
  }
  const report = await runEval(db, questions, { min, resamples: Number(arg('--resamples')) || 10_000, seed: Number(arg('--seed')) || 1, log: (s) => console.log(s) });
  console.log(summary(report));
  const out = arg('--out');
  if (out) {
    fs.writeFileSync(out, JSON.stringify(report, null, 2), { mode: 0o600 });
    console.log(`\nThe full report: ${out} (it names your questions: keep it outside the repository).`);
  }
}

if (process.argv[1] && /[\\/]eval\.js$/.test(process.argv[1])) main().catch((e) => (console.error(String((e as Error).message ?? e)), process.exit(1)));
