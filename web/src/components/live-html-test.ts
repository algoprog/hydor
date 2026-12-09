// OUTDIR=dist/dev node scripts/build-server.mjs web/src/components/live-html-test.ts && node dist/dev/live-html-test.js
import assert from 'node:assert/strict';
import { runsInPlace } from './live-html';

const figure = '<title>Status prototypes</title>\n<style>\n.w{display:grid;color:var(--n-fg)}\n</style>\n<div class="w">x</div>';
const plain = '<!doctype html>\n<html><head><title>Hello</title></head>\n<body><p style="color:#333">Hi</p></body></html>';

const cases: [string, string, string, boolean][] = [
  ['the word live runs it', 'live', plain, true],
  ['another word that asks for it', 'preview', plain, true],
  ['among other words', 'title="x" render', plain, true],
  ['plain html stays code', '', plain, false],
  ['a word that does not ask for it stays code', 'example', plain, false],
  // The slip this guards against: a figure in the app's colours, its ```html written without "live".
  ['plain html in the app’s colours runs', '', figure, true],
  ['in the app’s colours, spaced', '', '<div style="background: var( --n-accent )">x</div>', true],
  ['another variable stays code', '', '<div style="color:var(--fg)">x</div>', false],
  ['the colours named in words stay code', '', '<p>Colour it with --n-fg in the app</p>', false],
];
for (const [what, meta, code, want] of cases) assert.equal(runsInPlace(meta, code), want, what);
console.log(`live-html: ${cases.length} cases ok`);
