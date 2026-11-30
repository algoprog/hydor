// Script tests for what is Hydor's own in word suggestions' page code: the words as Docs shows them and the model's (docmap.ts),
// and how the `grayling` package is joined to this app (look.tsx: every element has this app's class and no default one, the
// words and the key are the app's, the attributes the app's own parts look for). The rules of the text box itself are the
// package's, and tested in its repository. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/suggest/suggest-test.ts && node dist/dev/suggest-test.js
import { BOX_CLASS, DEFAULT_CLASSES, DEFAULT_LABELS, allowed } from 'grayling/web';
import { SUGGEST_DEFAULTS } from '@shared/suggest';
import type { Run } from '@shared/docs';
import { hiddenIn, modelAt, visible, visibleAt } from './docmap';

import { attributes, classes, labels } from './look';

let failed = 0;
let passed = 0;
const ok = (cond: unknown, what: string) => {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL ${what}`);
  }
};
const eq = (a: unknown, b: unknown, what: string) => ok(JSON.stringify(a) === JSON.stringify(b), `${what}: got ${JSON.stringify(a)}, wanted ${JSON.stringify(b)}`);

// ---- Docs: the words as the page shows them, and the model's
const runs: Run[] = [{ t: 'See ' }, { t: 'fn1', fn: true }, { t: ' the teh' }, { t: 'old', del: 'x' }, { t: ' cat' }];
eq(visible(runs), 'See  the teh cat', 'only what shows');
eq([modelAt(runs, 0, 'start'), modelAt(runs, 4, 'start'), modelAt(runs, 4, 'end'), modelAt(runs, 5, 'start'), modelAt(runs, 12, 'end'), modelAt(runs, 12, 'start')], [0, 7, 4, 8, 15, 18], 'a visible place as a place in the model');
eq([visibleAt(runs, 0), visibleAt(runs, 4), visibleAt(runs, 7), visibleAt(runs, 8), visibleAt(runs, 18), visibleAt(runs, 99)], [0, 4, 4, 5, 12, 16], 'and back');
eq([hiddenIn(runs, 0, 4), hiddenIn(runs, 4, 8), hiddenIn(runs, 7, 15), hiddenIn(runs, 15, 18), hiddenIn(runs, 18, 19)], [false, true, false, true, false], 'whether something that does not show would be replaced too');

// ---- how the package is joined to the app
eq(Object.keys(classes).sort(), Object.keys(DEFAULT_CLASSES).sort(), 'a class for every element the package draws');
for (const [k, v] of Object.entries(classes)) ok(!/grayling-/.test(v), `${k}: no default class of the package is left (the app's own look draws it)`);
ok(BOX_CLASS === 'grayling-box', 'the class a box carries while suggestions are on is the one Grayling’s desktop app looks for');
eq(Object.keys(labels).sort(), Object.keys(DEFAULT_LABELS).sort(), 'every word is the app’s');
eq([labels.replace('the'), labels.keep(), labels.complete('world'), labels.tab()], ['Replace with the', 'Keep as typed', 'Complete with world', 'Tab'], 'the same English sentences as before (the translations know them)');
eq([labels.suggestion('world', 'Tab'), labels.correction('their', 'thier', 'Tab')], ['Suggestion: world. Tab takes it.', 'Correction: their for thier. Tab takes it.'], 'what a screen reader is told, as the package says it');
eq(attributes.grey, { 'data-tip': 'suggest', 'data-tip-through': '' }, 'the tip points at the grey words');
eq(attributes.chip, { 'data-suggest-chip': '', 'data-keeps-editing': '' }, 'a click on a chip leaves the caret, and editing goes on');
// The switches: on by default, off where it is switched off.
const gate = { enabled: true, state: 'ready' as const, where: SUGGEST_DEFAULTS.where, browser: true, midText: true, fixTypos: true };
ok(allowed(gate, 'chat') && allowed(gate, 'docs') && allowed(gate, 'notes') && allowed(gate, 'other'), 'on everywhere at first');
ok(!allowed({ ...gate, where: { ...gate.where, docs: false } }, 'docs') && allowed({ ...gate, where: { ...gate.where, docs: false } }, 'chat'), 'a place switched off');
ok(!allowed({ ...gate, browser: false }, 'chat') && !allowed({ ...gate, enabled: false }, 'chat'), 'off for this browser, and off');

console.log(failed ? `${failed} failed, ${passed} passed` : `All ${passed} checks passed`);
process.exit(failed ? 1 : 0);
