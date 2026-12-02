// E7, the prior: which note will be used next? AUC of "used within 14 days" for today's boost, ACT-R's activation and the use
// count, from the uses the sessions recorded.
//   node e7-prior.js [--days 14] [--boot 500]          OUT/e7-events.jsonl, OUT/report/e7-prior.{md,json}
// Events (all top-level sessions since memory began, from the transcripts, with their times):
//   used      a note the session was given that the agent then used, by the app's own test (given.ts seeUses: cited as #id, or its
//             steps worked on an anchored file or held a span the note writes in backticks), or a note a recall returned that
//             the agent then cited
//   replaced  a `remember` call that replaces it (`replaces`)
//   shown     a `recall` result lists it (what the app's `hits` count)
// The label's events are used and replaced; the counters, as the app keeps them, count a hit (shown, replaced) as a use too. Snapshots are the starts of the sessions (their first typed message): for each, the
// notes that were alive then and apply to the session (the user's own, and its project's), with the counters the events up to
// then give. Label: used (cited or replaced) in any session within the next 14 days. Only snapshots whose 14 days are over
// when the data ends count. Scores: boost (search.ts, as the app has it today: freshness of the last change or hit, and hits),
// ACT-R activation (Petrov's hybrid approximation, d = 0.5, `actrActivation` below: written to match WS-C's prior.ts; switch to it
// once merged), and the use count. AUC is computed over all pairs pooled, with a bootstrap over sessions.
// Caveat: a note can be used only if it was given or looked up, and that depended on the ranking (which boost is part of):
// the label is partly shaped by the score it tests. The numbers say how well each score ranks what was used, not what would be used.
import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { assertCopy, DB_COPY, OUT, aliveAt, readJson, readJsonl, rng, versionAt, writeJson, writeJsonl, type NoteRec } from './common.ts';
import { readTranscript } from './transcript.ts';
import { boost, memoryTuning } from '../../server/memory/search.ts';
import { prior } from './optional.ts';

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const DAY = 86400_000;
const DAYS = Number(arg('days', '14'));
const BOOT = Number(arg('boot', '500'));

// ---- the scores -------------------------------------------------------------------------------------------------------

/** What a note's history gives the scores at a moment. */
export interface Counters {
  createdAt: number;
  updatedAt: number;
  uses: number;
  hits: number;
  usedAt?: number;
  hitAt?: number;
}

/**
 * ACT-R base-level activation with Petrov's hybrid approximation of n uses over a lifetime L (days), the last one t1 days ago:
 * B = ln( t1^-d + (n - 1) (L^(1-d) - t1^(1-d)) / ((1 - d) (L - t1)) ), d = 0.5. n = uses + hits + 1 (the creation counts as
 * one); the last use is the later of used_at and hit_at (the creation when it was never used); the lifetime runs from created_at.
 * Times in days, at least a minute (so the activation of a note used just now is finite).
 */
export function actrActivation(e: Counters, now: number, d = 0.5): number {
  const MIN = 1 / 1440;
  const L = Math.max(MIN, (now - e.createdAt) / DAY);
  const n = Math.max(1, e.uses + e.hits + 1);
  const last = Math.max(e.usedAt ?? 0, e.hitAt ?? 0, e.createdAt);
  const t1 = Math.min(L, Math.max(MIN, (now - last) / DAY));
  const tail = n > 1 && L - t1 > 1e-9 ? ((n - 1) * (Math.pow(L, 1 - d) - Math.pow(t1, 1 - d))) / ((1 - d) * (L - t1)) : n > 1 ? (n - 1) * Math.pow(t1, -d) : 0;
  return Math.log(Math.pow(t1, -d) + tail);
}

/** The code's activation (prior.ts) for the counters; this script's own formula where the build has no prior.ts. */
const codeActr = (c: Counters, now: number): number =>
  prior?.actrActivation
    ? prior.actrActivation({ createdAt: c.createdAt, lastAt: c.usedAt != null || c.hitAt != null ? Math.max(c.usedAt ?? 0, c.hitAt ?? 0) : null, uses: c.uses, hits: c.hits }, now)
    : actrActivation(c, now);

/** The area under the ROC curve (ties share their rank), with the labels 1 and 0. */
export function auc(scores: number[], labels: number[]): number {
  const idx = scores.map((_, i) => i).sort((a, b) => scores[a] - scores[b]);
  let rankSumPos = 0;
  let pos = 0;
  for (let i = 0; i < idx.length; ) {
    let j = i;
    while (j + 1 < idx.length && scores[idx[j + 1]] === scores[idx[i]]) j++;
    const rank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) if (labels[idx[k]]) (rankSumPos += rank), pos++;
    i = j + 1;
  }
  const neg = idx.length - pos;
  return pos && neg ? (rankSumPos - (pos * (pos + 1)) / 2) / (pos * neg) : NaN;
}

// ---- the events -------------------------------------------------------------------------------------------------------

/**
 * used      a note the session was given (a reminder at a message) that the agent then used, as the app counts it (given.ts
 *           seeUses): named as #id in its text, or its steps worked on a file the note is anchored to or held a span the note
 *           writes in backticks; or a note a recall returned that the agent then named as #id. The first time in a session.
 * shown     a `recall` result lists the note (the app's markHit: a hit, and a use)
 * replaced  a `remember` call replaces it (also a hit and a use)
 * Label events are used and replaced: a recall that only listed a note is not yet a use of it.
 */
interface Ev {
  ts: number;
  note: number;
  kind: 'used' | 'shown' | 'replaced';
  key: string;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const holds = (text: string, name: string) => text.includes(name) && new RegExp(`(?<![\\w.-])${escape(name)}(?![\\w-])`).test(text);
/** given.ts `cites`: an agent cites a note by its number: #123 or [#123]. */
const cites = (text: string, id: number) => text.includes(`#${id}`) && new RegExp(`(?<![\\w&/])#${id}(?!\\d)`).test(text);
const spansOf = (text: string) => [...text.matchAll(/`([^`\n]{4,160})`/g)].map((m) => m[1].trim()).filter((x) => x.length >= 4);
const namesPath = (did: string, p: string) => {
  const clean = p.replace(/\/$/, '');
  if (!clean) return false;
  if (holds(did, clean)) return true;
  const base = path.posix.basename(clean);
  return !p.endsWith('/') && base.length >= 6 && holds(did, base);
};

function eventsOf(file: string, ctx: { noteAt: (id: number, ts: number) => string | null; anchors: Map<number, string[]> }): Ev[] {
  const t = readTranscript(file);
  if (!t) return [];
  const out: Ev[] = [];
  /** Notes given in a reminder, not used yet: id → when. And notes a recall returned: cited only. */
  const given = new Map<number, number>();
  for (const m of t.msgs) for (const id of m.hist.notes) if (!given.has(id)) given.set(id, m.ts);
  const recalled = new Map<number, number>();
  for (const r of t.recalls)
    for (const id of r.shown) {
      out.push({ ts: r.ts, note: id, kind: 'shown', key: '' });
      if (!recalled.has(id)) recalled.set(id, r.ts);
    }
  for (const r of t.remembers) {
    const rep = r.input.replaces;
    const ids = (Array.isArray(rep) ? rep : rep == null ? [] : [rep]).map((x) => Number(String(x).replace(/\D/g, ''))).filter((n) => n > 0);
    for (const id of ids) out.push({ ts: r.ts, note: id, kind: 'replaced', key: '' });
  }
  const done = new Set<number>();
  const spans = new Map<number, string[]>();
  const spansFor = (id: number, ts: number) => {
    if (!spans.has(id)) spans.set(id, spansOf(ctx.noteAt(id, ts) ?? ''));
    return spans.get(id)!;
  };
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.includes('"assistant"')) continue;
    let o: any;
    try {
      o = JSON.parse(line);
    } catch {
      continue;
    }
    if (o.isSidechain || o.type !== 'assistant' || !Array.isArray(o.message?.content)) continue;
    const ts = Date.parse(o.timestamp);
    let said = '';
    let did = '';
    for (const b of o.message.content) {
      if (b?.type === 'text' && typeof b.text === 'string') said += `${b.text}\n`;
      else if (b?.type === 'tool_use') did += `${b.name === 'Bash' ? String(b.input?.command ?? '') : JSON.stringify(b.input ?? {}).slice(0, 20_000)}\n`;
    }
    if (!said && !did) continue;
    for (const [id, at] of given) {
      if (done.has(id) || at > ts) continue;
      if ((said && cites(said, id)) || (did && ((ctx.anchors.get(id) ?? []).some((p) => namesPath(did, p)) || spansFor(id, ts).some((x) => did.includes(x))))) {
        done.add(id);
        out.push({ ts, note: id, kind: 'used', key: '' });
      }
    }
    if (said)
      for (const [id, at] of recalled) {
        if (done.has(id) || at > ts) continue;
        if (cites(said, id)) {
          done.add(id);
          out.push({ ts, note: id, kind: 'used', key: '' });
        }
      }
  }
  return out;
}

assertCopy(DB_COPY);
const db = new Database(DB_COPY, { readonly: true });
const pathOf = new Map((db.prepare('select key, path from sessions').all() as { key: string; path: string }[]).map((r) => [r.key, r.path]));
const typed = readJsonl<{ ts: number; key: string; n: number; repo: string; project: string }>(path.join(OUT, 'typed.jsonl'));
const starts = typed.filter((t) => t.n === 0);
const notes = readJson<NoteRec[]>(path.join(OUT, 'notes.json')).filter((n) => n.kind === 'note');

const anchors = new Map<number, string[]>();
for (const r of db.prepare('select entry, path from memory_anchors').all() as { entry: number; path: string }[]) anchors.set(r.entry, [...(anchors.get(r.entry) ?? []), r.path]);
const noteById = new Map(notes.map((n) => [n.id, n]));
const ctx = { anchors, noteAt: (id: number, ts: number) => (noteById.has(id) ? noteById.get(id)!.versions[versionAt(noteById.get(id)!, ts)].text : null) };
const eventsFile = path.join(OUT, 'e7-events.jsonl');
let events: Ev[];
if (fs.existsSync(eventsFile) && !process.argv.includes('--again')) events = readJsonl<Ev>(eventsFile);
else {
  events = [];
  for (const s of starts) {
    const f = pathOf.get(s.key);
    if (!f || !fs.existsSync(f)) continue;
    for (const e of eventsOf(f, ctx)) events.push({ ...e, key: s.key });
  }
  events.sort((a, b) => a.ts - b.ts);
  writeJsonl(eventsFile, events);
}
const byKind = (k: Ev['kind']) => events.filter((e) => e.kind === k).length;
console.log(`${starts.length} sessions, ${events.length} events: used ${byKind('used')}, replaced ${byKind('replaced')}, shown ${byKind('shown')}`);

// ---- snapshots --------------------------------------------------------------------------------------------------------

const END = Math.max(...events.map((e) => e.ts));
const useEv = events.filter((e) => e.kind !== 'shown');  // the label's events: used and replaced
const byNote = new Map<number, Ev[]>();
for (const e of events) (byNote.get(e.note) ?? byNote.set(e.note, []).get(e.note)!).push(e);
const usesOf = new Map<number, number[]>();
for (const e of useEv) (usesOf.get(e.note) ?? usesOf.set(e.note, []).get(e.note)!).push(e.ts);

interface Pair {
  session: number;
  note: number;
  y: number;
  boost: number;
  /** search.ts `boost` with memoryTuning.prior 'actr': the ranking multiplier the build gives (1 + 0.5·σ(B − B0)). */
  actr: number;
  /** The activation itself, prior.ts `actrActivation` (the multiplier is a monotone function of it: the same ranking, up to ties). */
  actrAct: number;
  uses: number;
  usedOnly: number;
}
const pairs: Pair[] = [];
let snapshots = 0;
starts.forEach((s, si) => {
  if (s.ts + DAYS * DAY > END) return;
  snapshots++;
  for (const n of notes) {
    if (!aliveAt(n, s.ts)) continue;
    if (!(n.scope === 'global' || (n.scope === 'repo' && n.scopeKey === s.repo))) continue;
    const evs = byNote.get(n.id) ?? [];
    // As the app counts: a hit (a recall that listed it, or a replace) is a use as well; a hit's time is its hit_at.
    const before = evs.filter((e) => e.ts < s.ts);
    const hitsBefore = before.filter((e) => e.kind !== 'used');
    const c: Counters = {
      createdAt: n.created,
      updatedAt: n.versions[versionAt(n, s.ts)].at,
      uses: before.length,
      hits: hitsBefore.length,
      usedAt: before.at(-1)?.ts,
      hitAt: hitsBefore.at(-1)?.ts,
    };
    const y = (usesOf.get(n.id) ?? []).some((t) => t > s.ts && t <= s.ts + DAYS * DAY) ? 1 : 0;
    const entry = { ...c, id: n.id, hitAt: c.hitAt, hits: c.hits, updatedAt: c.updatedAt } as any;
    // The build's own ranking multiplier under each prior (memoryTuning.prior): today's boost and ACT-R.
    (memoryTuning as any).prior = 'boost';
    const b = boost(entry, s.ts);
    (memoryTuning as any).prior = 'actr';
    const a = boost(entry, s.ts);
    (memoryTuning as any).prior = 'boost';
    pairs.push({ session: si, note: n.id, y, boost: b, actr: a, actrAct: codeActr(c, s.ts), uses: c.uses, usedOnly: before.filter((e) => e.kind !== 'shown').length });
  }
});

// ---- AUC with a bootstrap over sessions -------------------------------------------------------------------------------

const SCORES = ['boost', 'actr', 'actrAct', 'uses', 'usedOnly'] as const;
type Score = (typeof SCORES)[number];
const label = (p: Pair) => p.y;
const aucOf = (ps: Pair[], k: Score) => auc(ps.map((p) => p[k]), ps.map(label));
const bySession = new Map<number, Pair[]>();
for (const p of pairs) (bySession.get(p.session) ?? bySession.set(p.session, []).get(p.session)!).push(p);
const sessionIds = [...bySession.keys()];
const rand = rng(41);
const point = Object.fromEntries(SCORES.map((k) => [k, aucOf(pairs, k)])) as Record<Score, number>;
const draws: Record<Score, number[]> = { boost: [], actr: [], uses: [], usedOnly: [], actrAct: [] };
for (let b = 0; b < BOOT; b++) {
  const ps: Pair[] = [];
  for (let i = 0; i < sessionIds.length; i++) ps.push(...bySession.get(sessionIds[Math.floor(rand() * sessionIds.length)])!);
  for (const k of SCORES) draws[k].push(aucOf(ps, k));
}
const q = (xs: number[], p: number) => {
  const s = xs.filter(Number.isFinite).sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * s.length)))];
};
const ci = (xs: number[]) => [q(xs, 0.025), q(xs, 0.975)];
const diff = (a: Score, b: Score) => draws[a].map((x, i) => x - draws[b][i]);

// Within a session start: the AUC of ranking that start's notes, averaged over the starts that have both used and unused notes.
const perStart: Record<Score, number[]> = { boost: [], actr: [], uses: [], usedOnly: [], actrAct: [] };
const perStartIds: number[] = [];
for (const id of sessionIds) {
  const ps = bySession.get(id)!;
  const a = Object.fromEntries(SCORES.map((k) => [k, aucOf(ps, k)])) as Record<Score, number>;
  if (!Number.isFinite(a.boost)) continue;
  perStartIds.push(id);
  for (const k of SCORES) perStart[k].push(a[k]);
}
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const withinDraws: Record<Score, number[]> = { boost: [], actr: [], uses: [], usedOnly: [], actrAct: [] };
for (let b = 0; b < BOOT; b++) {
  const pick = Array.from({ length: perStartIds.length }, () => Math.floor(rand() * perStartIds.length));
  for (const k of SCORES) withinDraws[k].push(mean(pick.map((i) => perStart[k][i])));
}
const withinDiff = (a: Score, b: Score) => withinDraws[a].map((x, i) => x - withinDraws[b][i]);
const positives = pairs.filter((p) => p.y).length;
const sessionsWithPositive = new Set(pairs.filter((p) => p.y).map((p) => p.session)).size;
const f = (x: number) => x.toFixed(3);
const md = [
  '# E7: the prior, AUC of "used within 14 days"\n',
  `${events.length} events from ${starts.length} sessions (used ${byKind('used')}, replaced ${byKind('replaced')}, listed by a recall ${byKind('shown')}); ${snapshots} session starts with their ${DAYS} days over (data ends ${new Date(END).toISOString().slice(0, 10)}); ${pairs.length} (session start, note) pairs of notes alive then and applying to the session; ${positives} positives (${((100 * positives) / pairs.length).toFixed(1)}%) in ${sessionsWithPositive} sessions. Bootstrap: ${BOOT} resamples of sessions.\n`,
  '| score | AUC | 95% interval |',
  '|---|---|---|',
  ...SCORES.map((k) => `| ${{ boost: 'prior \'boost\': the build\'s own multiplier with memoryTuning.prior = \'boost\' (freshness of the last change or hit, and hits)', actr: 'prior \'actr\': the build\'s own ranking multiplier with memoryTuning.prior = \'actr\' (search.ts boost → prior.ts actrBoost: ACT-R base-level activation, Petrov, d = 0.5)', actrAct: 'the activation itself (prior.ts actrActivation), before the sigmoid', uses: 'use count (the app\'s `uses`: used after being given, plus hits)', usedOnly: 'use count without recall listings (used after being given, or replaced)' }[k]} | ${f(point[k])} | ${f(ci(draws[k])[0])} to ${f(ci(draws[k])[1])} |`),
  '',
  '| difference | AUC | 95% interval |',
  '|---|---|---|',
  ...([['actr', 'boost'], ['uses', 'boost'], ['usedOnly', 'boost'], ['actr', 'uses'], ['usedOnly', 'actr'], ['actrAct', 'actr']] as [Score, Score][]).map(([a, b]) => `| ${a} − ${b} | ${(point[a] - point[b] >= 0 ? '+' : '') + f(point[a] - point[b])} | ${f(ci(diff(a, b))[0])} to ${f(ci(diff(a, b))[1])} |`),
  '',
  `Within a session start (rank that start's notes; mean over the ${perStartIds.length} starts that have both used and unused notes):\n`,
  '| score | mean AUC | 95% interval |',
  '|---|---|---|',
  ...SCORES.map((k) => `| ${k} | ${f(mean(perStart[k]))} | ${f(ci(withinDraws[k])[0])} to ${f(ci(withinDraws[k])[1])} |`),
  ...([['actr', 'boost'], ['usedOnly', 'boost'], ['uses', 'boost'], ['actrAct', 'actr']] as [Score, Score][]).map(([a, b]) => `| ${a} − ${b} | ${(mean(perStart[a]) - mean(perStart[b]) >= 0 ? '+' : '') + f(mean(perStart[a]) - mean(perStart[b]))} | ${f(ci(withinDiff(a, b))[0])} to ${f(ci(withinDiff(a, b))[1])} |`),
  '',
  'Limits: the use events are the ones the transcripts show (a note named as #id after it reached the session, a replaces, a recall that listed it), over 33 days of memory. A note can only be used if it was given or looked up, which depended on the ranking, of which boost is a part. The counters at each start are rebuilt from these events, as the app\'s own counters of a past moment are not kept. `boost` and `actr` are the build\'s own multiplier (search.ts boost) with memoryTuning.prior set to each; `actrAct` is the activation before the sigmoid, which ranks the same (up to ties) and is there to show it.',
];
fs.mkdirSync(path.join(OUT, 'report'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'report', 'e7-prior.md'), md.join('\n') + '\n');
writeJson(path.join(OUT, 'report', 'e7-prior.json'), { events: events.length, snapshots, pairs: pairs.length, positives, point, within: Object.fromEntries(SCORES.map((k) => [k, mean(perStart[k])])), ci: Object.fromEntries(SCORES.map((k) => [k, ci(draws[k])])) });
console.log(md.join('\n'));
