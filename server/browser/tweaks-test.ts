// Script tests for the machinery under site tweaks (shared/tweaks.ts, tweaks-health.ts, tweaks-index.ts, and the desktop app's compile of the
// index, desktop/tweaks.cjs): what a tab counted is kept as the last eight counts of each rule, numbers only, and a rule is stale after matching
// on three visits and then on none of the last three; a layout is out of date after three empty pages; what makes tweaks plugs in with
// registerTweakSource and a broken source leaves the others alone; the index the app takes carries them, and the app refuses a sheet that
// could fetch or import, a selector that could close a rule, and a redirect to another site.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/tweaks-test.ts
//   DATA_DIR=/tmp/hydor-test-tweaks node dist/dev/tweaks-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { SERP_DEFAULTS } from '../../shared/serp.ts';
import { HEALTH_WINDOW, isStaleCounts, isStaleLayout, type CompiledTweak } from '../../shared/tweaks.ts';
import { openDb } from '../db.ts';
import { clearHealth, forgetHealth, healthOf, layoutStale, recordHealth, staleRules } from './tweaks-health.ts';
import { activeTweaks, buildIndex, registerTweakSource } from './tweaks-index.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

let passed = 0;
let failed = 0;
const check = async (name: string, fn: () => Promise<void> | void) => {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${(e as Error).message.split('\n').join('\n     ')}`);
    process.exitCode = 1;
  }
};

const dir = process.env.DATA_DIR!;
fs.mkdirSync(dir, { recursive: true });
let n = 0;
const fresh = () => openDb(path.join(dir, `tweaks-${++n}-${process.pid}.db`), { cacheMb: 8 });
const require = createRequire(import.meta.url);
function appDir() {
  let d = path.dirname(new URL(import.meta.url).pathname);
  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(d, 'desktop', 'tweaks.cjs'))) return d;
    d = path.dirname(d);
  }
  return process.cwd();
}
const desktop = require(path.join(appDir(), 'desktop', 'tweaks.cjs')) as {
  compile(msg: unknown): { on: boolean; offSites: string[]; tweakCount: number; serp: unknown };
  cssOk(css: unknown): boolean;
  selectorOk(s: unknown): boolean;
  applyRedirect(r: { from: string; to: string }, url: string): string | null;
  createTweaks(o: Record<string, unknown>): { setIndex(m: unknown): boolean; describe(): Record<string, unknown>; redirectFor(url: string): string | null; close(): void };
};

const tweak = (id: string, source: string, o: Partial<CompiledTweak> = {}): CompiledTweak => ({ id, source, matches: ['https://*.example.com/*'], rules: [{ kind: 'hide', selectors: ['.promo'] }], ...o });

async function main() {
  await check('stale: three visits that matched, then three that did not; a rule that never matched is not stale; only the last eight count', () => {
    assert.equal(isStaleCounts([2, 1, 3, 0, 0, 0]), true);
    assert.equal(isStaleCounts([0, 0, 0, 0, 0, 0]), false, 'it never matched: it may be a rule for a page not visited');
    assert.equal(isStaleCounts([2, 1, 3, 0, 0]), false, 'two empty visits are not three');
    assert.equal(isStaleCounts([2, 1, 3, 0, 1, 0]), false);
    assert.equal(isStaleCounts([5, 5, 0, 0, 0]), false, 'only twice before');
    assert.equal(isStaleCounts([1, 1, 1, 9, 9, 9, 9, 9, 0, 0, 0]), true, 'the window is the last eight');
    assert.equal(isStaleCounts([1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0]), false, 'the matches left the window');
    assert.equal(isStaleLayout([0, 0, 0]), true);
    assert.equal(isStaleLayout([4, 0, 0]), false);
    assert.equal(isStaleLayout([0, 0]), false);
    assert.equal(HEALTH_WINDOW, 8);
  });

  await check('health: counts of each rule are kept as the last eight, in order; anything that is not a count is dropped; only numbers are stored', () => {
    const db = fresh();
    assert.equal(recordHealth(db, [{ id: 't1', rule: 0, counts: [1, 2, 3] }, { id: 't1', rule: 1, counts: [4] }]), 2);
    assert.equal(recordHealth(db, [{ id: 't1', rule: 0, counts: [4, 5, 6, 7, 8, 9, 10] }]), 1);
    assert.deepEqual(healthOf(db, 't1', 0), [3, 4, 5, 6, 7, 8, 9, 10], 'eight, newest last');
    assert.deepEqual(healthOf(db, 't1', 1), [4]);
    assert.deepEqual(healthOf(db, 'none', 0), []);
    assert.equal(recordHealth(db, [{ id: '', rule: 0, counts: [1] }, { id: 'x', rule: -1, counts: [1] }, { id: 'x', rule: 1.5, counts: [1] }, { id: 'x', rule: 0, counts: ['a', -1, 1e9, NaN] }, { id: 'x', rule: 0 }, null, 'text']), 0);
    assert.equal(recordHealth(db, 'nope'), 0);
    assert.equal(recordHealth(db, [{ id: 'x'.repeat(200), rule: 0, counts: [1] }]), 0);
    // What is in the table is numbers: no address, no text.
    const rows = db.prepare('select tweak, rule, counts from browser_tweak_health').all() as { tweak: string; rule: number; counts: string }[];
    for (const r of rows) assert.match(r.counts, /^\[[0-9,]*\]$/);
  });

  await check('health: the rules that stopped matching, a layout that found nothing three times, forgetting a tweak, and clearing the history clears the counts since a time', () => {
    const db = fresh();
    recordHealth(db, [{ id: 'w1', rule: 0, counts: [3, 2, 1, 0, 0, 0] }, { id: 'w1', rule: 1, counts: [1, 1, 1, 1, 1, 1] }, { id: 'serp:google', rule: 0, counts: [10, 0, 0, 0] }, { id: 'serp:bing', rule: 0, counts: [10, 0, 0] }], 1000);
    assert.deepEqual(staleRules(db, 'w1'), [0]);
    assert.deepEqual(staleRules(db, 'other'), []);
    assert.equal(layoutStale(db, 'google'), true);
    assert.equal(layoutStale(db, 'bing'), false);
    assert.equal(layoutStale(db, 'brave'), false, 'no pages yet');
    forgetHealth(db, 'w1');
    assert.deepEqual(staleRules(db, 'w1'), []);
    recordHealth(db, [{ id: 'late', rule: 0, counts: [1] }], 5000);
    clearHealth(db, 3000);
    assert.deepEqual(healthOf(db, 'late', 0), [], 'what was counted since then goes');
    assert.equal(layoutStale(db, 'google'), true, 'what is older stays');
    clearHealth(db, 0);
    assert.equal(layoutStale(db, 'google'), false);
  });

  await check('the index: tweaks of any source plug in, a source that throws is left out, an id is taken once, a source can be taken away', () => {
    const off1 = registerTweakSource('words', () => [tweak('w1', 'words'), tweak('dup', 'words')]);
    const off2 = registerTweakSource('picker', () => [tweak('p1', 'picker'), tweak('dup', 'picker'), null as never, { source: 'x' } as never]);
    const off3 = registerTweakSource('broken', () => {
      throw new Error('boom');
    });
    const errors: string[] = [];
    const was = console.error;
    console.error = (...a: unknown[]) => void errors.push(a.join(' '));
    try {
      const all = activeTweaks();
      assert.deepEqual(all.map((t) => `${t.source}:${t.id}`), ['words:w1', 'words:dup', 'picker:p1']);
      assert.ok(errors.some((e) => e.includes('broken') && e.includes('boom')));
    } finally {
      console.error = was;
    }
    const msg = buildIndex({ prefs: { siteTweaks: true, tweaksOffSites: ['A.example.com', 'bad host'], serp: { ...SERP_DEFAULTS } }, layouts: [], sites: new Map() });
    assert.equal(msg.type, 'browser-tweaks');
    assert.deepEqual(msg.tweaks.map((t) => t.id), ['w1', 'dup', 'p1']);
    assert.deepEqual(msg.offSites, ['a.example.com']);
    assert.equal(msg.serp, null);
    off1();
    off2();
    off3();
    assert.deepEqual(activeTweaks(), []);
    const replaced = registerTweakSource('words', () => [tweak('w2', 'words')]);
    registerTweakSource('words', () => [tweak('w3', 'words')]);
    assert.deepEqual(activeTweaks().map((t) => t.id), ['w3'], 'a name registered again replaces what it made');
    replaced();
    assert.deepEqual(activeTweaks(), []);
  });

  await check('the app compiles the index: its tweaks and layouts by host, the switches, and nothing that is not well formed', () => {
    const msg = buildIndex({
      prefs: { siteTweaks: true, tweaksOffSites: ['off.example.com'], serp: { ...SERP_DEFAULTS, hideAi: true } },
      layouts: [JSON.parse(fs.readFileSync(path.join(appDir(), 'catalog', 'search-layouts', 'brave.json'), 'utf8'))],
      sites: new Map([['spam.example', 'never'], ['docs.example.com', 'first']]),
      tweaks: [tweak('w1', 'words'), tweak('css', 'picker', { rules: [{ kind: 'css', css: '.a { color: red }' }] })],
    });
    const c = desktop.compile(msg);
    assert.equal(c.on, true);
    assert.deepEqual(c.offSites, ['off.example.com']);
    assert.equal(c.tweakCount, 2);
    assert.ok(c.serp);
    const t = desktop.createTweaks({ log: () => {}, dir: path.join(dir, 'tweaks-preload'), tabOf: () => null, onCount: () => {}, onReport: () => {} });
    t.setIndex(msg);
    assert.deepEqual(t.describe(), { on: true, offSites: ['off.example.com'], tweaks: 2, serp: true, never: 1, first: 1 });
    t.setIndex(null);
    assert.deepEqual(t.describe(), { on: true, offSites: [], tweaks: 0, serp: false, never: 0, first: 0 });
    t.close();
    assert.equal(desktop.compile({ on: false }).on, false);
    assert.equal(desktop.compile('garbage').tweakCount, 0);
    assert.equal(desktop.compile({ tweaks: [{ id: 1 }, null, { id: 'x', matches: [], rules: [] }, { id: 'y', matches: ['nonsense'], rules: [{ kind: 'hide', selectors: ['.a'] }] }] }).tweakCount, 0);
  });

  await check('the app refuses a style sheet that fetches or imports, and a selector that could close a rule', () => {
    for (const css of ['@import url(https://x.example/a.css);', '.a { background: url(https://x.example/p.png) }', '.a { background: url("//x.example/p.png") }', '.a { content: image-set("a.png" 1x) }', '@font-face { font-family: x; src: local(x) }', '.a { behavior: url(x.htc) }', '.a { width: expression(alert(1)) }', '</style><script>alert(1)</script>', '.a { background: src(x) }'])
      assert.equal(desktop.cssOk(css), false, css);
    assert.equal(desktop.cssOk('.promo, .ad { display: none !important }'), true);
    assert.equal(desktop.cssOk('.a { background: url(data:image/png;base64,AAAA) }'), true, 'a picture inside the sheet fetches nothing');
    assert.equal(desktop.cssOk('x'.repeat(21 * 1024)), false, 'at most 20 KB');
    for (const s of ['a { color: red }', '.a; .b', '@media x', '.a /* c */', '', 'x'.repeat(401), '.a < .b']) assert.equal(desktop.selectorOk(s), false, s);
    for (const s of ['.a > .b', 'li:has(> article:not([data-testid="ad"]))', '[data-x="1"] ~ div']) assert.equal(desktop.selectorOk(s), true, s);
  });

  await check('a redirect goes to another address of the same site, with the parts it names, and nowhere else', () => {
    const r = { from: 'https://www.youtube.com/shorts/:id', to: 'https://www.youtube.com/watch?v=:id' };
    assert.equal(desktop.applyRedirect(r, 'https://www.youtube.com/shorts/abc123'), 'https://www.youtube.com/watch?v=abc123');
    assert.equal(desktop.applyRedirect(r, 'https://www.youtube.com/shorts/abc123?feature=share'), 'https://www.youtube.com/watch?v=abc123');
    assert.equal(desktop.applyRedirect(r, 'https://www.youtube.com/watch?v=abc123'), null);
    assert.equal(desktop.applyRedirect(r, 'https://www.youtubeXcom/shorts/abc'), null, 'the dots in a pattern are dots');
    assert.equal(desktop.applyRedirect({ from: 'https://a.example/x/:id', to: 'https://evil.example/:id' }, 'https://a.example/x/1'), null, 'never to another site');
    // It runs only while tweaks are on and for a site not switched off.
    const msg = (o: object) => ({ type: 'browser-tweaks', on: true, offSites: [], serp: null, tweaks: [{ id: 'r', source: 'words', matches: ['https://www.youtube.com/*'], rules: [{ kind: 'redirect', ...r }, { kind: 'hide', selectors: ['.x'] }] }], ...o });
    const t = desktop.createTweaks({ log: () => {}, dir: path.join(dir, 'tweaks-preload'), tabOf: () => null, onCount: () => {}, onReport: () => {} });
    t.setIndex(msg({}));
    assert.equal(t.redirectFor('https://www.youtube.com/shorts/q1'), 'https://www.youtube.com/watch?v=q1');
    t.setIndex(msg({ on: false }));
    assert.equal(t.redirectFor('https://www.youtube.com/shorts/q1'), null, 'off when tweaks are off');
    t.setIndex(msg({ offSites: ['youtube.com'] }));
    assert.equal(t.redirectFor('https://www.youtube.com/shorts/q1'), null, 'off for a site that is switched off');
    t.close();
  });

  console.log(`\n${passed} passed, ${failed} failed`);
}

main().then(
  () => process.exit(failed ? 1 : 0),
  (e) => {
    console.error(e);
    process.exit(1);
  },
);
