// Script tests for the machinery under site tweaks (shared/tweaks.ts, tweaks-health.ts, tweaks-index.ts, and the desktop app's compile of the
// index, desktop/tweaks.cjs): what a tab counted is kept as the last eight counts of each rule, numbers only, and a rule is stale after matching
// on three visits and then on none of the last three; a layout is out of date after three empty pages; what makes tweaks plugs in with
// registerTweakSource and a broken source leaves the others alone; the index the app takes carries them, and the app refuses a sheet that
// could fetch or import, a selector that could close a rule, and a redirect to another site. And your own tweaks (tweaks.ts, Change this
// site…): the rules they may hold (css and hide only), the 15 forms of style sheet the check refuses, the patterns, the table and what the
// index gets of it, and the routes: refused to agents, 409 for a private tab, and no row written for one.
//   OUTDIR=dist/dev node scripts/build-server.mjs server/browser/tweaks-test.ts
//   DATA_DIR=/tmp/hydor-test-tweaks node dist/dev/tweaks-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import Fastify from 'fastify';
import type { BrowsingPrefs } from '../../shared/browser.ts';
import { matchesAny, SERP_DEFAULTS } from '../../shared/serp.ts';
import { HEALTH_WINDOW, isStaleCounts, isStaleLayout, type CompiledTweak, type TweakDraft } from '../../shared/tweaks.ts';
import { HttpError } from '../auth.ts';
import { openDb } from '../db.ts';
import type { Deps } from '../features/types.ts';
import { ruleFor } from '../guide/api.ts';
import { serpRoutes, TweaksHub } from './serp-routes.ts';
import { clearHealth, forgetHealth, healthOf, layoutStale, recordHealth, staleRules } from './tweaks-health.ts';
import { activeTweaks, buildIndex, registerTweakSource } from './tweaks-index.ts';
import { tweakRoutes } from './tweaks-routes.ts';
import { addTweak, changeTweak, checkCss, compiledTweaks, compileRules, CSS_MAX, deleteTweak, listTweaks, patternOk, replaceTweak, selectorProblem, SELECTORS_MAX, siteMatch, table } from './tweaks.ts';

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

  // ---- your own tweaks ----

  await check('rules: css and hide are kept and compiled for the app; redirect, click and anything else are refused; the app takes what is compiled', () => {
    const c = compileRules([
      { kind: 'hide', selectors: ['ytd-rich-shelf-renderer', '#secondary', 'section:has(a[href^="/shorts/"])', 'html'], what: '  the Shorts \n shelf ' },
      { kind: 'css', css: '/* bigger */ main p, main li { font-size: 19px; line-height: 1.6 }\n@media (max-width: 600px) { .side::after { content: "x" } }', what: 'bigger text' },
      { kind: 'redirect', from: 'https://a.example/shorts/:id', to: 'https://a.example/watch?v=:id' },
      { kind: 'click', selector: '.accept' },
      { kind: 'script', code: 'alert(1)' },
      'text',
      { kind: 'hide', selectors: [] },
      { kind: 'css', css: '@import "x.css";' },
    ]);
    assert.deepEqual(c.rules.map((r) => r.kind), ['hide', 'css']);
    assert.deepEqual(c.rules[0], { kind: 'hide', selectors: ['ytd-rich-shelf-renderer', '#secondary', 'section:has(a[href^="/shorts/"])'], what: 'the Shorts shelf' });
    assert.equal(c.problems.length, 7, c.problems.join(' | '));
    assert.ok(c.problems.some((p) => /redirect rule: this version only hides and restyles/.test(p)));
    assert.ok(c.problems.some((p) => /click rule: this version only hides and restyles/.test(p)));
    const sheet = (c.compiled[1] as { css: string }).css;
    assert.match(sheet, /main p:not\(#_h\):not\(#_h\), main li:not\(#_h\):not\(#_h\) \{ font-size: 19px !important; line-height: 1\.6 !important; \}/);
    assert.match(sheet, /@media \(max-width: 600px\) \{\n\.side:not\(#_h\):not\(#_h\)::after \{ content: "x" !important; \}\n\}/);
    assert.ok(!sheet.includes('bigger */'), 'comments are gone');
    // The desktop app looks again, and takes all of it.
    assert.equal(desktop.cssOk(sheet), true);
    for (const s of (c.compiled[0] as { selectors: string[] }).selectors) assert.equal(desktop.selectorOk(s), true, s);
    assert.equal(desktop.compile({ type: 'browser-tweaks', on: true, offSites: [], serp: null, tweaks: [tweak('w', 'words', { rules: c.compiled })] }).tweakCount, 1);
    assert.deepEqual(compileRules('x'), { rules: [], compiled: [], problems: [] });
    // A tweak holds at most 200 selectors, and 20 KB of rules.
    const many = compileRules([{ kind: 'hide', selectors: Array.from({ length: 150 }, (_, i) => `.a${i}`) }, { kind: 'hide', selectors: Array.from({ length: 60 }, (_, i) => `.b${i}`) }]);
    assert.equal(many.rules.length, 1);
    assert.match(many.problems[0], /200 selectors/);
    const big = compileRules(Array.from({ length: 4 }, (_, i) => ({ kind: 'css', css: `.c${i} { font-family: "${'x'.repeat(8000)}" }` })));
    assert.equal(big.rules.length, 2);
    assert.ok(big.compiled.reduce((n, r) => n + Buffer.byteLength((r as { css: string }).css), 0) <= CSS_MAX);
  });

  await check('the style sheet check refuses its 15 forms, however they are spelt, and passes what only changes how a page looks', () => {
    const refused: [string, string][] = [
      ['@import', '@import "https://x.example/a.css";'],
      ['@font-face', '@font-face { font-family: x; src: local(x) }'],
      ['@namespace', '@namespace svg "http://www.w3.org/2000/svg";'],
      ['url() to the web', '.a { background: url(https://x.example/p.png) }'],
      ['url() of data that is no picture', '.a { background: url("data:text/html,x") }'],
      ['image-set()', '.a { background-image: image-set("a.png" 1x) }'],
      ['src()', '.a { background: src("a.png") }'],
      ['cross-fade()', '.a { background: cross-fade("a.png", "b.png", 50%) }'],
      ['expression()', '.a { width: expression(alert(1)) }'],
      ['behavior', '.a { behavior: foo }'],
      ['-moz-binding', '.a { -moz-binding: foo }'],
      ['more than 20 KB', `.a { color: red }\n${'/* x */'.repeat(10)}.b { font-family: "${'x'.repeat(CSS_MAX)}" }`],
      ['more than 200 selectors', `${Array.from({ length: SELECTORS_MAX + 1 }, (_, i) => `.s${i}`).join(', ')} { color: red }`],
      ['html alone', 'html { display: none }'],
      ['body alone', 'body { display: none }'],
    ];
    assert.equal(refused.length, 15);
    for (const [name, css] of refused) assert.equal(checkCss(css).ok, false, name);
    // Spelt another way: escapes, capitals, comments, inside @media, in a list, as :root or *.
    for (const css of [
      '.a { background: \\75rl(https://x.example/p.png) }',
      '.a { background: u\\rl(//x.example/p.png) }',
      '@\\69mport "x.css";',
      '.a { background: URL ( "https://x.example/p.png" ) }',
      '.a { background: url/**/(https://x.example/p.png) }',
      '@media screen { @import "x.css"; }',
      '@media screen { body { display: none } }',
      '.a, body { display: none }',
      ':root { display: none }',
      '* { display: none }',
      'html.dark { display: none }',
      'body:not(.x) { display: none }',
      ':is(body, .a) { display: none }',
      ':not(.x) { display: none }',
      'BODY { display: none }',
      'b\\6f dy { display: none }',
      '.a { color: red } </style><script>x</script>',
      '.a { color: red; .b { color: blue } }',
      '@charset "utf-8";',
      '@page { margin: 0 }',
      '.a { color: red',
      '.a { content: "x }',
      '/* never ends',
      '',
    ])
      assert.equal(checkCss(css).ok, false, css);
    for (const css of [
      'body .promo { display: none }',
      'body > main p { font-size: 18px }',
      '.a * { color: inherit }',
      'main :first-child { margin: 0 }',
      '@media (max-width: 600px) { .a { display: none } }',
      '@supports (display: grid) { .a { display: grid } }',
      '@keyframes x { from { opacity: 0 } to { opacity: 1 } }',
      '.a { scroll-behavior: smooth; overscroll-behavior: contain }',
      '.a { background: url(data:image/png;base64,AAAA) }',
      'time[datetime]::after { content: " (" attr(datetime) ")" }',
      '#content a[href^="/x/"] { color: #06c }',
    ])
      assert.equal(checkCss(css).ok, true, `${css}: ${JSON.stringify(checkCss(css))}`);
    for (const s of ['html', 'body', '*', ':root', 'div, p', 'a { x', '.a\\0 b', '<style', '', '@media']) assert.notEqual(selectorProblem(s), null, s);
    for (const s of ['.a', 'body > .a', '#x ytd-thing[hidden] ~ div', 'li:has(> a[href^="/shorts/"])']) assert.equal(selectorProblem(s), null, s);
  });

  await check('patterns: a tweak made on a page is for its site and no other; only patterns of one site over http or https are kept', () => {
    assert.equal(siteMatch('https://www.youtube.com/watch?v=1#t'), 'https://www.youtube.com/*');
    assert.equal(siteMatch('http://127.0.0.1:8080/a'), 'http://127.0.0.1:8080/*');
    for (const u of ['about:blank', 'file:///etc/passwd', 'chrome://settings', 'data:text/html,x', 'nonsense']) assert.equal(siteMatch(u), null, u);
    const m = [siteMatch('https://www.youtube.com/')!];
    assert.equal(matchesAny(m, 'https://www.youtube.com/feed/subscriptions?x=1#y'), true);
    for (const u of ['https://youtube.com.evil.example/', 'https://evil.example/https://www.youtube.com/', 'http://www.youtube.com/', 'https://m.youtube.com/', 'https://wwwxyoutube.com/']) assert.equal(matchesAny(m, u), false, u);
    for (const p of ['https://www.youtube.com/*', 'https://*.example.com/shorts/*', 'http://localhost:3000/*', 'https://example.com/']) assert.equal(patternOk(p), true, p);
    for (const p of ['<all_urls>', '*://*/*', 'https://*/*', 'https://*.com/*', 'file:///*', 'https://example.com', 'https://exa*mple.com/*', 'ftp://example.com/*', 'https://a b.example/*', 5, '']) assert.equal(patternOk(p), false, String(p));
  });

  const draft = (o: Partial<TweakDraft> = {}) => ({ name: 'No promos', source: 'words' as const, words: 'hide the promos', matches: ['https://www.example.com/*'], rules: [{ kind: 'hide' as const, selectors: ['.promo'], what: 'the promos' }], ...o });

  await check('the table: kept, listed, switched, written again (its counts start over), deleted; the index gets those that are on', () => {
    const db = fresh();
    const a = addTweak(db, draft(), 1000);
    const b = addTweak(db, draft({ name: '', source: 'picker', words: '', rules: [{ kind: 'css', css: '.x { color: red }' }] }), 2000);
    assert.deepEqual(listTweaks(db).map((t) => t.id), [b.id, a.id], 'the newest first');
    assert.equal(b.name, 'Tweak');
    assert.deepEqual(compiledTweaks(db).map((t) => [t.id, t.source, t.rules.length]), [[a.id, 'words', 1], [b.id, 'picker', 1]]);
    assert.equal(changeTweak(db, a.id, { enabled: false }).enabled, false);
    assert.deepEqual(compiledTweaks(db).map((t) => t.id), [b.id]);
    assert.throws(() => changeTweak(db, a.id, { enabled: 'yes' }), /true or false/);
    recordHealth(db, [{ id: a.id, rule: 0, counts: [1, 1, 1, 0, 0, 0] }]);
    assert.deepEqual(staleRules(db, a.id), [0]);
    const again = replaceTweak(db, a.id, draft({ rules: [{ kind: 'hide', selectors: ['.advert'] }] }));
    assert.deepEqual([again.enabled, again.createdAt, again.rules.length], [false, 1000, 1]);
    assert.deepEqual(staleRules(db, a.id), []);
    // What is kept is checked whole: one bad rule and nothing is written.
    for (const bad of [draft({ rules: [{ kind: 'hide', selectors: ['.a'] }, { kind: 'css', css: '@import "x";' }] }), draft({ rules: [] }), draft({ rules: [{ kind: 'redirect', from: 'a', to: 'b' }] }), draft({ matches: ['*://*/*'] }), draft({ matches: [] }), draft({ source: 'serp' as never })]) assert.throws(() => addTweak(db, bad), HttpError as never);
    assert.equal(listTweaks(db).length, 2);
    recordHealth(db, [{ id: a.id, rule: 0, counts: [1] }]);
    assert.equal(deleteTweak(db, a.id), true);
    assert.equal(deleteTweak(db, a.id), false);
    assert.deepEqual(healthOf(db, a.id, 0), []);
  });

  /** Fastify with the routes as browsing.ts puts them together, over a stand-in for your tabs and for the model. */
  async function server() {
    const db = fresh();
    table(db);
    const sent: { tweaks: CompiledTweak[] }[] = [];
    const asked: { strong: boolean; prompt: string }[] = [];
    const prefs = { siteTweaks: true, tweaksOffSites: [], serp: { ...SERP_DEFAULTS } } as unknown as BrowsingPrefs;
    const app = Fastify();
    app.setErrorHandler((err: Error, _req, reply) => void reply.code(err instanceof HttpError ? err.status : 500).send({ error: err.message }));
    const hub = new TweaksHub(db, () => prefs, (m) => (sent.push(m as never), true), { dir: fs.mkdtempSync(path.join(dir, 'layouts-')), shippedDir: path.join(dir, 'none') });
    const deps = { app, db } as unknown as Deps;
    const tabs: Record<string, { url: string; private: boolean }> = { mine: { url: 'https://www.example.com/news?q=1', private: false }, hidden: { url: 'https://www.example.com/news', private: true }, blank: { url: 'about:blank', private: false } };
    const yours = tweakRoutes(deps, hub, { tab: (id) => tabs[id], ask: async (q) => (asked.push(q), JSON.stringify({ name: 'No promos', rules: [{ kind: 'hide', selectors: [asked.length === 1 ? '.nothing' : '.promo'], what: 'the promos' }] })), model: (strong) => (strong ? 'Stronger' : 'Quick') });
    serpRoutes(deps, hub, () => prefs, (() => prefs) as never, yours);
    const call = async (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) => {
      const r = await app.inject({ method, url, ...(payload ? { payload } : {}) });
      return { status: r.statusCode, body: r.body ? JSON.parse(r.body) : {} };
    };
    return { db, app, call, sent, asked };
  }
  const T = '/api/browser/browsing/tweaks';
  const map = { host: 'www.example.com', path: '/news', screen: [1200, 800], regions: [{ tag: 'div', cls: ['promo'], area: 10, kids: 1, depth: 0 }], links: [], headings: [], buttons: [] };

  await check('routes: Make the change writes a draft, a second call only as the same press and never a third; Keep saves it and tells the app; off, again, deleted', async () => {
    const s = await server();
    const first = await s.call('POST', `${T}/write`, { tab: 'mine', url: 'https://www.example.com/news', words: 'hide the promos', map });
    assert.equal(first.status, 200, JSON.stringify(first.body));
    assert.deepEqual([first.body.calls, first.body.model, first.body.draft.matches, first.body.draft.source], [1, 'Quick', ['https://www.example.com/*'], 'words']);
    assert.equal(listTweaks(s.db).length, 0, 'a draft is not kept');
    assert.equal(s.sent.length, 0);
    const second = await s.call('POST', `${T}/write`, { tab: 'mine', retry: first.body.press });
    assert.deepEqual([second.body.calls, second.body.model, second.body.draft.rules[0].selectors], [2, 'Stronger', ['.promo']]);
    assert.deepEqual(s.asked.map((q) => q.strong), [false, true]);
    assert.ok(s.asked[1].prompt.includes('.nothing'), 'the second call is told what matched nothing');
    assert.equal((await s.call('POST', `${T}/write`, { tab: 'mine', retry: first.body.press })).status, 400, 'two calls a press');
    assert.equal((await s.call('POST', `${T}/write`, { tab: 'mine', retry: 'made-up' })).status, 400);
    assert.equal(s.asked.length, 2);
    // Mistakes are refused before the model is asked.
    for (const [body, status] of [
      [{ url: 'https://www.example.com/', words: 'x', map }, 400],
      [{ tab: 'gone', words: 'x', map }, 404],
      [{ tab: 'blank', words: 'x', map }, 409],
      [{ tab: 'mine', url: 'https://other.example/', words: 'x', map }, 409],
      [{ tab: 'mine', words: '', map }, 400],
      [{ tab: 'mine', words: 'x'.repeat(601), map }, 400],
      [{ tab: 'mine', words: 'x' }, 400],
      [{ tab: 'mine', words: 'x', map: { ...map, host: 'other.example' } }, 409],
    ] as const)
      assert.equal((await s.call('POST', `${T}/write`, body)).status, status, JSON.stringify(body).slice(0, 80));
    assert.equal(s.asked.length, 2);
    assert.equal((await s.call('POST', T, { tab: 'mine', draft: { ...second.body.draft, matches: ['https://other.example/*'] } })).status, 409, 'kept only for the tab’s site');
    const kept = await s.call('POST', T, { tab: 'mine', draft: second.body.draft });
    assert.equal(kept.status, 200, JSON.stringify(kept.body));
    const id = kept.body.tweak.id;
    assert.deepEqual(s.sent.at(-1)!.tweaks.map((t) => t.id), [id]);
    const list = await s.call('GET', `${T}?host=www.example.com`);
    assert.deepEqual(list.body.tweaks, [{ id, source: 'words', matches: ['https://www.example.com/*'], rules: 1, stale: [], name: 'No promos', words: 'hide the promos', enabled: true }]);
    assert.deepEqual(list.body.writer.model.length > 0, true);
    await s.call('POST', `${T}/health`, { reports: [{ id, rule: 0, counts: [2, 2, 2, 0, 0, 0] }] });
    assert.deepEqual((await s.call('GET', T)).body.tweaks[0].stale, [0], 'Stopped matching');
    const off = await s.call('PATCH', `${T}/${id}`, { enabled: false });
    assert.equal(off.body.tweak.enabled, false);
    assert.deepEqual(s.sent.at(-1)!.tweaks, []);
    assert.deepEqual((await s.call('GET', T)).body.tweaks.map((t: { id: string; enabled: boolean }) => [t.id, t.enabled]), [[id, false]], 'listed while off');
    const rewrite = await s.call('POST', `${T}/${id}/rewrite`, { tab: 'mine', map });
    assert.deepEqual([rewrite.body.draft.replace, rewrite.body.draft.words, rewrite.body.calls], [id, 'hide the promos', 1]);
    assert.ok(s.asked.at(-1)!.prompt.includes('<<<previous'), 'it is told the rules as they were');
    const replaced = await s.call('POST', T, { tab: 'mine', draft: rewrite.body.draft });
    assert.equal(replaced.body.tweak.id, id);
    assert.deepEqual((await s.call('GET', T)).body.tweaks[0].stale, []);
    assert.equal((await s.call('GET', `${T}/${id}`)).body.tweak.rules[0].what, 'the promos');
    // A picked part: a draft without a model.
    const before = s.asked.length;
    const picked = await s.call('POST', `${T}/draft`, { tab: 'mine', rules: [{ kind: 'hide', selectors: ['aside#related'], what: 'aside#related' }] });
    assert.deepEqual([picked.body.draft.source, picked.body.draft.name, picked.body.draft.words], ['picker', 'Hide aside#related', '']);
    assert.equal((await s.call('POST', `${T}/draft`, { tab: 'mine', rules: [{ kind: 'css', css: '.a { color: red }' }] })).status, 400);
    assert.equal((await s.call('POST', `${T}/draft`, { tab: 'mine', rules: [{ kind: 'hide', selectors: ['body'] }] })).status, 400);
    assert.equal(s.asked.length, before);
    assert.deepEqual((await s.call('DELETE', `${T}/${id}`)).body, { removed: true });
    assert.deepEqual((await s.call('GET', T)).body.tweaks, []);
    assert.equal((await s.call('GET', `${T}/${id}`)).status, 404);
    await s.app.close();
  });

  await check('a private tab: every route answers 409, no model is asked and no row is written', async () => {
    const s = await server();
    const d = { ...draft(), compiled: [] };
    const routes: ['GET' | 'POST' | 'PATCH' | 'DELETE', string, object?][] = [
      ['GET', `${T}?host=www.example.com&tab=hidden`],
      ['POST', `${T}/health`, { tab: 'hidden', reports: [{ id: 'w1', rule: 0, counts: [3] }] }],
      ['POST', `${T}/write`, { tab: 'hidden', words: 'hide the promos', map }],
      ['POST', `${T}/write`, { tab: 'hidden', retry: 'x' }],
      ['POST', `${T}/draft`, { tab: 'hidden', rules: d.rules }],
      ['POST', T, { tab: 'hidden', draft: d }],
      ['GET', `${T}/w1?tab=hidden`],
      ['PATCH', `${T}/w1`, { tab: 'hidden', enabled: false }],
      ['DELETE', `${T}/w1?tab=hidden`],
      ['POST', `${T}/w1/rewrite`, { tab: 'hidden', map }],
    ];
    for (const [m, u, body] of routes) assert.equal((await s.call(m, u, body)).status, 409, `${m} ${u}`);
    assert.equal(s.asked.length, 0);
    assert.equal(s.sent.length, 0);
    assert.equal((s.db.prepare('select count(*) as n from browser_tweaks').get() as { n: number }).n, 0);
    healthOf(s.db, 'w1', 0);
    assert.equal((s.db.prepare('select count(*) as n from browser_tweak_health').get() as { n: number }).n, 0);
    await s.app.close();
    // Agents are refused every one, from any tab.
    for (const [m, u] of routes) assert.equal(ruleFor(m, u.split('?')[0]).level, 'refuse', `${m} ${u}`);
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
