// Step 3b: puts judgments into the store (OUT/judgments/judgments.jsonl), one per task id.
//   node import-judgments.js --audit [file]        the audit's hand judgments of the dev sessions
//                                                   (research/memory-audit/data/delivery-judgments.jsonl), matched to
//                                                   messages by session and message number, to items by note id or wiki line
//   node import-judgments.js <file.jsonl> --by NAME judgments from a judge: lines {"tid": "...", "score": 0|1|2}
// A task judged twice keeps the first judgment unless --replace is given. Prints what it took and what it could not match.
import fs from 'node:fs';
import path from 'node:path';
import { REPO, writeJsonl } from './common.ts';
import { JUDG_DIR, JUDG_FILE, loadJudgments, tidOf, type Judgment } from './judgments.ts';
import { wikiPathOf } from './items.ts';
import { loadSessions } from './world.ts';

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const have = loadJudgments();
const replace = process.argv.includes('--replace');
const fresh: Judgment[] = [];
const take = (j: Judgment) => {
  if (!replace && have.has(j.tid)) return false;
  have.set(j.tid, j);
  fresh.push(j);
  return true;
};
let skipped = 0;
let dup = 0;

if (process.argv.includes('--audit')) {
  const file = process.argv[process.argv.indexOf('--audit') + 1]?.endsWith('.jsonl') ? process.argv[process.argv.indexOf('--audit') + 1] : path.join(REPO, 'research/memory-audit/data/delivery-judgments.jsonl');
  const sessions = new Map(loadSessions(['dev']).map((s) => [s.key, s]));
  const norm = (t: string) => t.replace(/\s+/g, ' ').replace(/^- /, '').trim().toLowerCase();
  const reasons: Record<string, number> = {};
  const miss = (why: string) => {
    skipped++;
    reasons[why] = (reasons[why] ?? 0) + 1;
  };
  for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!l.trim()) continue;
    const j = JSON.parse(l);
    const s = sessions.get(j.session);
    if (!s) {
      miss('session not in dev');
      continue;
    }
    if (j.kind === 'file_note') {
      miss('file-touch note (outside what is replayed)');
      continue;
    }
    const no = Number(j.message_no);
    const m = s.msgs[no - 1];
    if (!m) {
      miss('message not found');
      continue;
    }
    const score = Number(j.score);
    if (![0, 1, 2].includes(score)) {
      miss('no score');
      continue;
    }
    let key: string | null = null;
    if (j.note_id != null && j.note_id !== 'None') key = `n:${j.note_id}`;
    else if (j.wiki && j.wiki !== 'None') {
      const w = norm(String(j.wiki)).slice(0, 60);
      const line = m.hist.wiki.find((x) => norm(x).startsWith(w));
      const p = line ? wikiPathOf(line) : null;
      if (p) key = `w:${p}`;
      else miss('wiki line not found in the transcript');
      if (!key) continue;
    }
    if (!key) {
      miss('no item');
      continue;
    }
    if (!take({ tid: tidOf(`${s.label}:${m.i}`, key), score: score as 0 | 1 | 2, by: 'audit' })) dup++;
  }
  console.log(`audit: ${fresh.length} judgments taken, ${dup} already there, ${skipped} not matched`, reasons);
} else {
  const file = process.argv[2];
  if (!file || file.startsWith('--')) throw new Error('usage: import-judgments.js <file.jsonl> --by NAME   |   --audit [file]');
  const by = arg('by', 'judge') as string;
  let bad = 0;
  for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!l.trim()) continue;
    let j: any;
    try {
      j = JSON.parse(l);
    } catch {
      bad++;
      continue;
    }
    if (typeof j.tid !== 'string' || ![0, 1, 2].includes(Number(j.score))) {
      bad++;
      continue;
    }
    if (!take({ tid: j.tid, score: Number(j.score) as 0 | 1 | 2, by: j.by ?? by })) dup++;
  }
  console.log(`${file}: ${fresh.length} taken, ${dup} already judged, ${bad} unreadable`);
}
fs.mkdirSync(JUDG_DIR, { recursive: true });
writeJsonl(JUDG_FILE, [...have.values()]);
console.log(`store: ${have.size} judgments in ${JUDG_FILE}`);
