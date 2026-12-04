// Step 3: the thresholds, from your labels. For each source the lowest cosine T (with the lowest stand-out Z) at which at least
// 50 labelled pages would show the chip and the lower 95% Wilson bound of their precision is at least 0.8 (46 useful of 50 is about
// 0.81, 45 about 0.79). A source that cannot pass stays off, and none is ever chosen on fewer than 50 shown pages. Recall is
// reported, never chased. Writes catalog/seen-thresholds.json (the app reads it in place of its provisional guesses) and prints the table.
//
//   node dist/dev/choose.js [--out DIR] [--write FILE] [--dry]
import fs from 'node:fs';
import path from 'node:path';
import { SEEN_SOURCES } from '../../shared/seen.ts';
import { THRESHOLDS_FILE, type ChosenFile } from '../../server/browser/seen/thresholds.ts';
import { VECTOR_MODEL } from '../../server/memory/vectors.ts';
import { assertOutside, chooseAll, OUT, readLabels, readPairs, REPO_ROOT, type Chosen, type Labels, type PairsFile } from './lib.ts';

/** The file the app reads, from what was chosen (a source with no thresholds is off, with the reason). */
export function fileOf(chosen: Chosen[], model: string): ChosenFile {
  const sources: ChosenFile['sources'] = {};
  for (const c of chosen) {
    if (c.T === undefined || c.Z === undefined) sources[c.source] = { T: 1, Z: 99, provisional: false, off: true, labelled: c.labelled, reason: c.reason };
    else sources[c.source] = { T: c.T, Z: c.Z, provisional: false, shown: c.shown, useful: c.useful, lower: c.lower, recall: c.recall, labelled: c.labelled };
  }
  return { version: 1, model, sources };
}

export function table(chosen: Chosen[]): string {
  const rows = chosen.map((c) => (c.T === undefined ? `${c.source.padEnd(11)} off     (${c.reason})` : `${c.source.padEnd(11)} T ${c.T.toFixed(2)}  Z ${c.Z!.toFixed(2)}  shown ${c.shown}  useful ${c.useful}  lower bound ${c.lower}  recall ${c.recall}  (${c.labelled} labelled)`));
  return rows.join('\n');
}

export function choose(file: Pick<PairsFile, 'pairs' | 'coverage' | 'model'>, labels: Labels) {
  if (file.model !== VECTOR_MODEL) throw new Error(`The pairs were made with ${file.model}, the app now uses ${VECTOR_MODEL}: make them again (thresholds do not carry to another model).`);
  const chosen = chooseAll(file, labels);
  return { chosen, file: fileOf(chosen, file.model) };
}

function main() {
  const args = process.argv.slice(2);
  const arg = (k: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined);
  const dir = assertOutside(arg('--out') ?? OUT);
  const pairs = readPairs(dir);
  const labels = readLabels(dir);
  const r = choose(pairs, labels);
  console.log(table(r.chosen));
  for (const s of SEEN_SOURCES) if (pairs.coverage[s].truncated) console.log(`note: ${s} had ${pairs.coverage[s].found} candidate pairs and ${pairs.coverage[s].kept} were labelled; no bar looser than the weakest kept is chosen.`);
  if (args.includes('--dry')) return;
  const out = arg('--write') ?? THRESHOLDS_FILE;
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${JSON.stringify(r.file, null, 2)}\n`);
  console.log(`written to ${path.relative(REPO_ROOT, out) || out}`);
}
if (process.argv[1] && /choose\.(ts|js)$/.test(process.argv[1])) {
  try {
    main();
  } catch (e) {
    console.error(String((e as Error).message ?? e));
    process.exit(1);
  }
}
