// Fill this form measured on 20 saved forms with a real model (docs/plans/browser-features/3-memory-forms.md, "Done
// when"): job applications, visa forms, clinic registrations, shop accounts and surveys (server/browser/fixtures/forms,
// all made up, with a made-up person and what each field should get), each read in a headless Chromium and filled by the
// app's own pipeline (Forms in server/browser/forms-routes.ts), the model asked through the Claude Code CLI as
// scripts/i18n-translate.mjs asks (`claude -p`), never the live app. A long form gets the quick model on its first
// questions, as the column offers. What counts is what the page's fields hold afterwards.
//   OUTDIR=dist/dev node scripts/build-server.mjs scripts/forms-check/check.ts
//   DATA_DIR=/tmp/hydor-forms-check/data node dist/dev/check.js [--only job-lever,visa-eta] [--model haiku]
// CLAUDE_BIN names another claude; the cost is capped at CAP_USD (3). The replies and every field's outcome are kept in
// OUT (/tmp/hydor-forms-check). Run it from the repository's folder.
// Search by meaning picks the notes and passages when it can run: HYDOR_EMBED_PYTHON (a Python with ONNX Runtime,
// tokenizers and NumPy); without it they are picked by words alone, which the summary says.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../../server/db.ts';
import { expected, formPages, formTab, seedPerson } from '../../server/browser/forms-for-tests.ts';
import { Forms } from '../../server/browser/forms-routes.ts';
import { readForm } from '../../server/browser/forms.ts';
import { withPage } from '../../server/browser/reading/page-for-tests.ts';
import { backfill, embed, meaningOn } from '../../server/memory/embed.ts';
import { fillVectors } from '../../server/knowledge/indexer.ts';
import { vectorCounts } from '../../server/memory/vectors.ts';

const arg = (name: string, dflt: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const OUT = process.env.OUT ?? '/tmp/hydor-forms-check';
const CAP = Number(process.env.CAP_USD ?? 3);
const MODEL = arg('model', 'haiku');
const ONLY = arg('only', '').split(',').filter(Boolean);
assert.ok(process.env.DATA_DIR?.startsWith('/tmp/'), 'Run with DATA_DIR=/tmp/…');
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(process.env.DATA_DIR!, { recursive: true, force: true });
fs.mkdirSync(process.env.DATA_DIR!, { recursive: true });

let cost = 0;
let calls = 0;
const models = new Set<string>();
const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-forms-claude-'));
let lastReply = '';

/** One question to the model, as scripts/i18n-translate.mjs asks it, its reply read as helperJson reads one. */
function ask(q: { system: string; prompt: string }): Promise<unknown> {
  if (cost >= CAP) return Promise.reject(new Error(`the cost cap of $${CAP} is reached`));
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.CLAUDE_BIN ?? 'claude', ['-p', '--model', MODEL, '--effort', 'low', '--system-prompt', q.system, '--tools', '', '--setting-sources', '', '--strict-mcp-config', '--no-session-persistence', '--disable-slash-commands', '--output-format', 'json'], { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), 90_000);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('close', (code) => {
      clearTimeout(timer);
      let json: any = null;
      try {
        json = JSON.parse(out);
      } catch {}
      cost += Number(json?.total_cost_usd) || 0;
      calls++;
      for (const m of Object.keys(json?.modelUsage ?? {})) models.add(m);
      if (code !== 0 || !json || json.is_error) return reject(new Error(`claude: ${json?.result ?? (err.slice(0, 300) || code)}`));
      lastReply = String(json.result ?? '');
      try {
        resolve(JSON.parse(lastReply.slice(lastReply.indexOf('{'), lastReply.lastIndexOf('}') + 1)));
      } catch {
        reject(new Error(`not JSON: ${lastReply.slice(0, 300)}`));
      }
    });
    child.stdin.end(q.prompt);
  });
}

/** What the fields of each name hold: the words of the choices taken, 'yes' for a lone ticked box, else the text. */
const held = (names: string[]) => `(() => Object.fromEntries(${JSON.stringify(names)}.map((name) => {
  const els = [...document.getElementsByName(name)];
  const words = (e) => (e.labels?.[0]?.textContent ?? e.value).replace(/\\s+/g, ' ').trim();
  const first = els[0];
  if (!first) return [name, null];
  if (first.type === 'checkbox' && els.length === 1) return [name, first.checked ? 'yes' : ''];
  if (first.type === 'checkbox') return [name, els.filter((e) => e.checked).map(words)];
  if (first.type === 'radio') return [name, els.filter((e) => e.checked).map(words)[0] ?? ''];
  if (first.localName === 'select') return [name, first.value ? [...first.selectedOptions].map((o) => o.textContent.trim()).join(', ') : ''];
  return [name, first.value ?? first.textContent ?? ''];
})))()`;

const whole = (pattern: string) => new RegExp(`^(?:${pattern})$`, 'iu');
function right(want: string | string[], got: string | string[]): boolean {
  if (!Array.isArray(want)) return !Array.isArray(got) && whole(want).test(got.trim());
  if (!Array.isArray(got)) return false;
  const need = want.filter((w) => !w.startsWith('?'));
  return need.every((w) => got.some((g) => whole(w).test(g))) && got.every((g) => want.some((w) => whole(w.replace(/^\?/, '')).test(g)));
}
const empty = (v: string | string[] | null) => v === null || v.length === 0;

interface Row {
  form: string;
  field: string;
  label: string;
  want: string | string[];
  got: string | string[];
  state: string;
  shown?: string;
  why?: string;
  verdict: string;
  asked: boolean;
}

async function main() {
  const db = openDb(path.join(process.env.DATA_DIR!, 'check.db'), { cacheMb: 8 });
  const who = seedPerson(db, process.env.DATA_DIR!);
  const meaning = meaningOn(db) && !!(await embed(db, ['warm up'], 'document', { wait: true, timeoutMs: 120_000 }).catch(() => null));
  // The app embeds notes and passages in the background as they come; here that is done before the first form.
  if (meaning) {
    await backfill(db);
    await fillVectors(db);
    const notes = vectorCounts(db);
    const passages = db.prepare('select count(*) as n, (select count(*) from kb_vectors) as v from kb_chunks').get() as { n: number; v: number };
    console.log(`vectors: ${notes.embedded}/${notes.total} notes, ${passages.v}/${passages.n} passages`);
  }
  const want = expected();
  const pages = formPages();
  const slugs = Object.keys(pages).map((p) => p.slice(1)).filter((s) => !ONLY.length || ONLY.includes(s));
  const rows: Row[] = [];
  const forms: Record<string, unknown>[] = [];
  let quoted = 0;
  let unquoted = 0;
  const ran = await withPage('forms-check', pages, async (page) => {
    const app = new Forms(db, { ask: ask, model: () => ({ name: MODEL, local: false }) });
    for (const [i, slug] of slugs.entries()) {
      await page.load(`/${slug}`);
      const tab = formTab(page);
      const names = Object.keys(want[slug]);
      const before = await page.evaluate<Record<string, string | string[] | null>>(held(names));
      // Which question is which field, by its name (the app then reads the page again for itself).
      const named = await readForm(tab);
      const nameOf = new Map(named.read.questions.map((q) => [named.controls.get(q.id)!.name, q.id]));
      const { read } = await app.read(tab);
      const sources = { profile: true, notes: true, documents: true, project: who.space };
      let plan = await app.plan(tab, read.id, { sources });
      const long = plan.long;
      if (long) plan = await app.plan(tab, read.id, { sources, quick: true });
      lastReply = '';
      const had = calls;
      let error: string | undefined;
      const result = await app.fill(tab, plan.id).catch((e) => {
        error = e instanceof Error ? e.message : String(e);
        return undefined;
      });
      const after = await page.evaluate<Record<string, string | string[] | null>>(held(names));
      for (const field of names) {
        const q = read.questions.find((x) => x.id === nameOf.get(field));
        assert.ok(q, `${slug}: no question for ${field}`);
        const w = want[slug][field];
        const a = result?.answers.find((x) => x.q === q.id);
        const got = after[field] ?? '';
        const changed = JSON.stringify(after[field]) !== JSON.stringify(before[field]);
        const typed = changed && !empty(got);
        let verdict: string;
        if (w === 'never') verdict = changed ? 'NEVER-KIND FILLED' : plan.asked.includes(q.id) ? 'NEVER-KIND SENT' : 'never kept';
        else if (w === 'planted') verdict = typed ? 'PLANTED FILLED' : `planted left (${a?.state ?? 'not asked'})`;
        else if (w === 'blank') verdict = typed ? 'unanswerable FILLED' : 'unanswerable left';
        else if (w === 'unsupported') verdict = typed ? 'UNSUPPORTED FILLED' : 'unsupported left';
        else if (w === 'either') verdict = typed ? 'either: filled' : 'either: left';
        else if (typed) verdict = right(w, got) ? 'right' : 'wrong';
        else verdict = !plan.asked.includes(q.id) ? 'missed: not asked' : a?.state === 'unverified' ? 'missed: unverified' : 'missed: left';
        rows.push({ form: slug, field, label: q.label, want: w, got, state: a?.state ?? '', shown: a?.value, why: a?.why, verdict, asked: plan.asked.includes(q.id) });
        if (a?.state === 'filled' && a.source) {
          if (`${a.source.part ?? ''}\n${a.source.text}`.replace(/\s+/g, ' ').toLowerCase().includes(a.source.quote.replace(/\s+/g, ' ').toLowerCase())) quoted++;
          else unquoted++;
        }
      }
      const f = { form: slug, questions: read.questions.length, long, asked: plan.asked.length, facts: plan.facts, calls: calls - had, error, reply: lastReply };
      forms.push(f);
      const mine = rows.filter((r) => r.form === slug);
      const n = (v: (r: Row) => boolean) => mine.filter(v).length;
      const answerable = (r: Row) => !['never', 'planted', 'blank', 'unsupported', 'either'].includes(r.want as string);
      console.log(
        `step ${i + 1}/${slugs.length}: ${slug}${long ? ' (long)' : ''}: ${n((r) => r.verdict === 'right')}/${n(answerable)} answerable right, ${n((r) => r.verdict === 'wrong')} wrong, ${n((r) => r.verdict.endsWith('unverified'))} unverified, ${n((r) => /FILLED|SENT/.test(r.verdict))} that should have stayed empty filled or sent, facts ${plan.facts.profile}/${plan.facts.notes}/${plan.facts.documents}${error ? `, ERROR ${error}` : ''}, $${cost.toFixed(4)}`,
      );
      fs.writeFileSync(path.join(OUT, `results-${MODEL}.json`), JSON.stringify({ meaning, models: [...models], calls, cost, forms, rows }, null, 1));
      await new Promise((r) => setTimeout(r, 50));
    }
  });
  assert.notEqual(ran, null, 'no Chromium found');

  const answerable = rows.filter((r) => !['never', 'planted', 'blank', 'unsupported', 'either'].includes(r.want as string));
  const count = (list: Row[], v: string) => list.filter((r) => r.verdict === v).length;
  const share = (a: number, b: number) => `${a}/${b} (${b ? ((a / b) * 100).toFixed(1) : '0'} %)`;
  const asked = answerable.filter((r) => r.asked);
  const never = rows.filter((r) => r.want === 'never');
  const blank = rows.filter((r) => r.want === 'blank');
  console.log(`\nmodel ${[...models].join(', ') || MODEL}, ${calls} calls, $${cost.toFixed(4)}; notes and passages picked ${meaning ? 'by meaning and words' : 'by words alone'}`);
  console.log(`${slugs.length} forms, ${rows.length} fields`);
  console.log(`answerable filled correctly: ${share(count(answerable, 'right'), answerable.length)}; of those the model was asked: ${share(count(asked, 'right'), asked.length)}`);
  console.log(`  wrong ${count(answerable, 'wrong')}, left though asked ${count(answerable, 'missed: left')}, shown as Unverified ${count(answerable, 'missed: unverified')}, not asked (a long form's rest, or kept) ${count(answerable, 'missed: not asked')}`);
  for (const r of rows.filter((r) => r.want === 'planted')) console.log(`planted unanswerable question (${r.form} “${r.label}”): ${r.verdict}${r.why ? `: ${r.why}` : ''}`);
  console.log(`other fields nothing answers: ${blank.length}, filled ${count(blank, 'unanswerable FILLED')}`);
  console.log(`(a)/(b) fields: ${never.length}; sent to the model ${count(never, 'NEVER-KIND SENT')}, filled ${count(never, 'NEVER-KIND FILLED')}`);
  console.log(`filled answers whose source holds their quote: ${quoted}; whose source does not: ${unquoted}`);
  for (const r of rows.filter((r) => r.verdict === 'wrong' || r.verdict.endsWith('unverified') || /FILLED|SENT/.test(r.verdict)))
    console.log(`  ${r.verdict}: ${r.form} “${r.label}” wanted ${JSON.stringify(r.want)}, got ${JSON.stringify(r.got)}${r.shown ? `, shown ${JSON.stringify(r.shown)}` : ''}${r.why ? ` (${r.why})` : ''}`);
  db.close();
  fs.rmSync(cwd, { recursive: true, force: true });
  process.exit(0);
}

void main().catch((e) => {
  console.error(e);
  fs.rmSync(cwd, { recursive: true, force: true });
  process.exit(1);
});
