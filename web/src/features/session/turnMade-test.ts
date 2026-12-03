// Script tests for which documents changed in a session's folder while a turn ran are the turn's own (turnMade.ts): named
// as a file by what it ran or said, said to be written by a call's output, or changed beside its files while a call ran;
// not a common word that is also a file's name, a name in a listing, or a file another session wrote in a folder the turn
// used hours before. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/session/turnMade-test.ts && node dist/dev/turnMade-test.js
import assert from 'node:assert/strict';
import { madeByTurn, namesDoc, writeLines, type MadeClues } from './turnMade';

let passed = 0;
const tests: [string, () => void][] = [];
const test = (name: string, fn: () => void) => tests.push([name, fn]);
const MIN = 60_000;
const SLACK = 5000;
const t0 = 1_800_000_000_000;
const clues = (o: Partial<MadeClues> = {}): MadeClues => ({ named: '', wrote: '', dirs: new Set(), calls: [], ...o });
const call = (from: number, to: number, text = '') => ({ from, to, text });

test('a file name in a command or a reply counts', () => {
  assert.ok(namesDoc('pandoc notes/summary.md -o notes/summary.docx', '/w/notes/summary.docx'));
  assert.ok(namesDoc('i wrote [the report](/w/out/q3-report.pdf).', '/w/out/q3-report.pdf'));
  assert.ok(namesDoc('the summary is in `summary.docx`.', '/w/summary.docx'));
  assert.ok(namesDoc('see "q3 summary.docx"', '/w/Q3 Summary.docx'), 'a name with a space, in another case');
});

test('the same document with another ending counts (main.tex makes main.pdf)', () => {
  assert.ok(namesDoc('latexmk -pdf paper/main.tex', '/w/paper/main.pdf'));
  assert.ok(namesDoc('jupyter nbconvert --to html analysis.ipynb', '/w/analysis.html'));
});

test('a common word that is also a file’s name does not count', () => {
  assert.ok(!namesDoc('wrote 163490 rows in 2 sources; rows out: 163490', '/w/models/general-model/ROWS.md'));
  assert.ok(!namesDoc('the plan is ready; see the status below', '/w/status.md'));
  assert.ok(!namesDoc('read rows.jsonl.zst', '/w/rows.md'), 'an ending that is no document');
});

test('a name inside another name does not count', () => {
  assert.ok(!namesDoc('cat docs/my-summary.docx', '/w/summary.docx'));
  assert.ok(!namesDoc('cat docs/summary.docx.bak', '/w/summary.docx'));
  assert.ok(!namesDoc('python summary.md.py', '/w/summary.md'));
  assert.ok(namesDoc('it is in summary.docx.', '/w/summary.docx'), 'the end of a sentence is not part of the name');
});

test('a name written with its folder is that folder’s file only', () => {
  const said = 'updated models/retrieval/link-pairs/readme.md and [the report](/w/docs/models/reports/round7.md)';
  assert.ok(namesDoc(said, '/w/models/retrieval/link-pairs/README.md'));
  assert.ok(!namesDoc(said, '/w/data/general-model/filings/README.md'), 'another README.md');
  assert.ok(namesDoc(said, '/w/docs/models/reports/round7.md'), 'a whole path');
  assert.ok(!namesDoc(said, '/x/docs/models/reports/round7.md'), 'the same path under another folder');
  assert.ok(!namesDoc('see links-pairs/readme.md', '/w/models/retrieval/link-pairs/README.md'), 'a folder that only ends the same way');
  assert.ok(namesDoc('cd paper && latexmk main.tex', '/w/paper/main.pdf'), 'a name alone may be in any folder');
  assert.ok(namesDoc('pandoc ./notes/a.md -o ../out/a.docx', '/w/out/a.docx'), './ and ../ say nothing of the folder');
  assert.ok(namesDoc('saved: ~/w/out/plot.pdf', '/home/u/w/out/plot.pdf'), '~/');
  assert.ok(namesDoc('python make.py --out=out/report.pdf', '/w/out/report.pdf'), 'after an =');
  assert.ok(namesDoc('saved c:\\w\\out\\report.pdf', 'C:\\w\\out\\report.pdf'), 'a Windows path');
});

test('a name alone: a file of the session’s folder, of a folder the turn changed, or of one it names', () => {
  const c = clues({ named: 'cd models/retrieval/link-pairs && wc -l lp_eval.py readme.md; read its readme.md first', cwd: '/w' });
  assert.ok(madeByTurn('/w/models/retrieval/link-pairs/README.md', t0, c, SLACK), 'a folder it names');
  assert.ok(madeByTurn('/w/README.md', t0, c, SLACK), 'the session’s folder');
  assert.ok(!madeByTurn('/w/data/general-model/qa/nq/README.md', t0, c, SLACK), 'another session’s README.md');
  assert.ok(!madeByTurn('/w/models/retrieval/README.md', t0, c, SLACK), 'a folder above the one it names');
  const d = clues({ named: 'latexmk main.tex', dirs: new Set(['/w/paper']), cwd: '/w' });
  assert.ok(madeByTurn('/w/paper/main.pdf', t0 + 9 * 60 * MIN, d, SLACK), 'a folder it changed files in, whenever');
  assert.ok(!madeByTurn('/w/other/main.pdf', t0, d, SLACK));
  assert.ok(!madeByTurn('/w/x/report.pdf', t0, clues({ named: 'see ~/report.pdf or /report.pdf', cwd: '/w' }), SLACK), '~/ and / are no folder of it');
});

test('outputs count only where they say a file was written', () => {
  const listing = '/w/docs/models/embedding-training-data.md\n/w/docs/models/webpage-attributes.md\n?? docs/models/notes.md';
  assert.equal(writeLines(listing), '');
  const out = 'step 3/3\nWrote out/report.docx (12 KB).\nOutput written on main.pdf (12 pages).\n[NbConvertApp] Writing 20480 bytes to analysis.html\nSaved: figs/plot.pdf';
  const w = writeLines(out).toLowerCase();
  for (const p of ['/w/out/report.docx', '/w/main.pdf', '/w/analysis.html', '/w/figs/plot.pdf']) assert.ok(namesDoc(w, p), p);
  assert.ok(!w.includes('step 3/3'));
});

test('another session’s document in the same folder: not the turn’s', () => {
  // A long turn that changed a file in docs/models/ in its first minutes, then waited; another session wrote beside it.
  const c = clues({ named: 'git commit docs/models/report.md', dirs: new Set(['/w/docs/models']), calls: [call(t0, t0 + MIN), call(t0 + 2 * MIN, t0 + 120 * MIN, 'ssh unity "sleep 600"')] });
  assert.ok(!madeByTurn('/w/docs/models/webpage-attributes.md', t0 + 90 * MIN, c, SLACK));
  // A file a listing named, while the turn ran: still not its.
  assert.ok(!madeByTurn('/w/docs/models/webpage-attributes.md', t0 + 30 * 1000, clues({ wrote: writeLines('/w/docs/models/webpage-attributes.md') }), SLACK));
});

test('a document made beside the file a call runs, while it ran, is the turn’s', () => {
  const c = clues({ named: 'python analysis/plot.py', dirs: new Set(['/w/analysis']), cwd: '/w', calls: [call(t0, t0 + 2 * MIN, 'python analysis/plot.py')] });
  assert.ok(madeByTurn('/w/analysis/figure-1.pdf', t0 + MIN, c, SLACK));
  assert.ok(madeByTurn('/w/analysis/figure-1.pdf', t0 + 2 * MIN + 2000, c, SLACK), 'within the clocks’ slack');
  assert.ok(!madeByTurn('/w/analysis/figure-1.pdf', t0 + 9 * MIN, c, SLACK), 'after the call, beside the turn’s files');
  assert.ok(!madeByTurn('/w/elsewhere/figure-1.pdf', t0 + MIN, c, SLACK), 'not beside it');
  const abs = clues({ calls: [call(t0, t0 + MIN, 'cd /w/paper && latexmk -pdf')] });
  assert.ok(madeByTurn('/w/paper/out.pdf', t0 + 1000, abs, SLACK), 'a whole path');
});

test('a document made in the folder a call names, while that call ran, is the turn’s', () => {
  const run = call(t0, t0 + 3 * MIN, 'rm -rf data/links/eval-export && python lp_eval.py --out data/links/eval-export');
  const wait = call(t0 + 4 * MIN, t0 + 60 * MIN, 'ssh unity "sleep 600"; ls data/links');
  const c = clues({ named: `${run.text}\n${wait.text}`, cwd: '/w', calls: [run, wait] });
  assert.ok(madeByTurn('/w/data/links/eval-export/readme.md', t0 + 2 * MIN, c, SLACK));
  assert.ok(!madeByTurn('/w/data/links/eval-export/readme.md', t0 + 30 * MIN, c, SLACK), 'after that call, while another ran');
  assert.ok(!madeByTurn('/w/data/links/readme.md', t0 + 2 * MIN, c, SLACK), 'a folder above it');
  assert.ok(madeByTurn('/w/data/links/notes.md', t0 + 30 * MIN, c, SLACK), 'the folder the running call names');
});

test('named by a command or said to be written: the turn’s, wherever it is', () => {
  assert.ok(madeByTurn('/w/out/report.docx', t0, clues({ named: 'pandoc report.md -o out/report.docx' }), SLACK));
  assert.ok(madeByTurn('/w/out/report.docx', t0, clues({ wrote: writeLines('Wrote out/report.docx (12 KB).').toLowerCase() }), SLACK));
});

for (const [name, fn] of tests) {
  try {
    fn();
    passed++;
  } catch (e) {
    console.error(`FAIL ${name}\n`, e);
    process.exitCode = 1;
  }
}
console.log(`turnMade: ${passed}/${tests.length} passed`);
