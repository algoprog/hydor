// Change this site… measured with the real helper model: the twenty requests of requests.json on the twelve made-up pages in pages/ (a video
// site, a news site, a mail list, a forum, a shop and a documentation site, a home page and an inner page of each, in the shapes real ones
// have, with class names that look made by a build step where theirs do, and no real person's data). For each request, what the app does:
// the page map from desktop/tweaks-page.cjs in an isolated world of a headless Chromium, the real writer (server/browser/tweaks-write.ts),
// asked through the Claude Code CLI as scripts/i18n-translate.mjs asks (`claude -p`), never the live app; the draft's rules put in as the
// desktop app puts them (a rule that hides more than 60% of the page refused); and a second call, to the stronger model, only when nothing
// of the first matched, as the column does. Then the page itself is asked whether the request was met: what it names is gone (data-t in
// the fixtures, which the map never holds), what has to stay is there (data-keep), text asked to be bigger is at least 10% taller, a date
// asked in full shows it. Reports the share met at the first try and after the second call. A run costs well under its cap (CAP_USD, 3).
//   OUTDIR=dist/dev node scripts/build-server.mjs scripts/tweaks-eval/run.ts
//   DATA_DIR=/tmp/hydor-tweaks-eval/data node dist/dev/run.js [--check] [--only yt-ads,docs-toc] [--model haiku] [--again sonnet]
// --check asks no model: it looks only that every page shows what its requests are about, and says how big each map is.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { Cdp } from '../../server/browser/cdp.ts';
import { findChromes, launchChrome } from '../../server/browser/chrome.ts';
import { writeTweak, type WriteAsk, type WriteOutput } from '../../server/browser/tweaks-write.ts';
import { cleanPageMap, mapBytes, mapText, type PageMap } from '../../shared/tweak-map.ts';
import { TWEAK_MOST_HIDDEN, type TweakRule } from '../../shared/tweaks.ts';

const arg = (name: string, dflt: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const CHECK = process.argv.includes('--check');
const OUT = process.env.OUT ?? '/tmp/hydor-tweaks-eval';
const CAP = Number(process.env.CAP_USD ?? 3);
const MODEL = arg('model', 'haiku');
const AGAIN = arg('again', 'sonnet');
const ONLY = arg('only', '');
assert.ok(process.env.DATA_DIR?.startsWith('/tmp/'), 'Run with DATA_DIR=/tmp/…');
fs.mkdirSync(OUT, { recursive: true });

const root = process.cwd();
const HERE = path.join(root, 'scripts', 'tweaks-eval');
const require_ = createRequire(path.join(root, 'package.json'));
const inPage = require_('./desktop/tweaks-page.cjs') as { mapSource(): string; measureSource(rules: unknown[]): string; afterSource(i: number): string };
const core = require_('./desktop/serp-core.cjs') as { rule(sel: string): string };
const { cssOk, selectorOk } = require_('./desktop/tweaks.cjs') as { cssOk(css: string): boolean; selectorOk(s: string): boolean };

interface Request {
  id: string;
  page: string;
  words: string;
  hide?: string[];
  keep: string[];
  bigger?: string[];
  dates?: string[];
}
const REQUESTS = (JSON.parse(fs.readFileSync(path.join(HERE, 'requests.json'), 'utf8')) as Request[]).filter((r) => !ONLY || ONLY.split(',').includes(r.id));

/** Where each page stands on its made-up site: the map says the host and the shape of the path. */
const SITES: Record<string, [string, string]> = {
  'video-home': ['www.videoplace.example', '/'],
  'video-watch': ['www.videoplace.example', '/watch?v=Zq81kdLm'],
  'news-home': ['www.dailyledger.example', '/'],
  'news-article': ['www.dailyledger.example', '/2026/11/14/science/a-quiet-night-sky'],
  'mail-inbox': ['mail.postbox.example', '/mail/u/0/inbox'],
  'mail-message': ['mail.postbox.example', '/mail/u/0/inbox/FMfcgzQ4kd81'],
  'forum-home': ['www.hearth.example', '/'],
  'forum-thread': ['www.hearth.example', '/r/baking/comments/1k3x9q/bread_without_kneading/'],
  'shop-home': ['www.cartwell.example', '/'],
  'shop-product': ['www.cartwell.example', '/dp/B0XK2QZ7M1'],
  'docs-home': ['tinkerdoc.example', '/'],
  'docs-page': ['tinkerdoc.example', '/docs/guides/baking'],
};

let cost = 0;
let calls = 0;
const models = new Set<string>();
const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-tweaks-claude-'));

/** One question to the model, as scripts/simplify-check/check.ts asks it. */
const ask: WriteAsk = (q) => {
  if (cost >= CAP) return Promise.reject(new Error(`the cost cap of $${CAP} is reached`));
  return new Promise((resolve, reject) => {
    const child = spawn('claude', ['-p', '--model', q.strong ? AGAIN : MODEL, '--effort', 'low', '--system-prompt', q.system, '--tools', '', '--strict-mcp-config', '--no-session-persistence', '--disable-slash-commands', '--output-format', 'json'], { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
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
      if (code !== 0 || !json || json.is_error) reject(new Error(`claude: ${json?.result ?? err.slice(0, 300) ?? code}`));
      else resolve(String(json.result ?? ''));
    });
    child.stdin.end(q.prompt);
  });
};

/** A rule's sheet as the desktop app puts it in (tweaks-live.cjs), or '' when it may not go in. */
function sheetOf(r: TweakRule): string {
  if (r.kind === 'css' && cssOk(r.css)) return r.css;
  if (r.kind === 'hide' && r.selectors.length && r.selectors.length <= 200 && r.selectors.every(selectorOk)) return r.selectors.map((s) => core.rule(s)).join('');
  return '';
}

/** What the page says of a request: run in the page's own world. `base`: the heights of the text before anything changed. */
function judge(req: Request, base: number[] | null): { problems: string[]; heights: number[] } {
  const boxes = (el: Element) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  };
  // Gone: it does not show, or it is an empty shell: no words or colour of its own, and everything in it gone.
  const gone = (el: Element): boolean => {
    if (!boxes(el)) return true;
    if (!el.children.length || [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) return false;
    const s = getComputedStyle(el);
    if (s.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(s.borderTopWidth) > 0) return false;
    return [...el.children].every(gone);
  };
  const problems: string[] = [];
  const all = (attr: string, name: string) => [...document.querySelectorAll(`[${attr}="${name}"]`)];
  for (const t of req.hide ?? []) {
    const left = all('data-t', t).filter((e) => !gone(e)).length;
    if (left) problems.push(`${t}: ${left} of ${all('data-t', t).length} still shows`);
  }
  for (const k of req.keep) {
    const lost = all('data-keep', k).filter((e) => !boxes(e)).length;
    if (lost) problems.push(`${k}, which had to stay: ${lost} of ${all('data-keep', k).length} gone`);
  }
  const heights: number[] = [];
  for (const t of req.bigger ?? [])
    for (const el of all('data-t', t)) {
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent!.trim() ? 1 : 3) });
      const text = walk.nextNode();
      const range = document.createRange();
      if (text) range.selectNodeContents(text);
      heights.push(text && boxes(el) ? (range.getClientRects()[0]?.height ?? 0) : 0);
    }
  if (base) {
    const small = heights.filter((h, i) => !(h >= base[i] * 1.1)).length;
    if (small) problems.push(`bigger: ${small} of ${heights.length} texts are not 10% bigger (first: ${base[0]} → ${heights[0]})`);
  }
  for (const d of req.dates ?? []) {
    const times = all('data-t', d);
    const full = (el: Element) => boxes(el) && ['::before', '::after'].some((p) => /2026|attr\(\s*datetime/.test(getComputedStyle(el, p).content));
    const short = times.filter((e) => !full(e)).length;
    if (base && short) problems.push(`${d}: ${short} of ${times.length} dates are not shown in full`);
  }
  return { problems, heights };
}

async function main() {
  const chrome = findChromes().find((c) => c.source !== 'desktop');
  assert.ok(chrome, 'no Chromium found');
  const server = http.createServer((req, res) => {
    const name = new URL(req.url!, 'http://x').searchParams.get('page') ?? '';
    const file = path.join(HERE, 'pages', `${path.basename(name)}.html`);
    if (!fs.existsSync(file)) return void res.writeHead(404).end();
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(fs.readFileSync(file));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-tweaks-chrome-'));
  const { proc, wsUrl } = await launchChrome(chrome, { userDataDir, headless: true });
  const cdp = await Cdp.connect(wsUrl);
  const results: any[] = [];
  const sizes = new Map<string, number>();
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  try {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (m: string, p: Record<string, unknown> = {}) => cdp.send(m, p, sessionId, 60_000);
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 850, deviceScaleFactor: 1, mobile: false });
    const evaluate = async <T>(expression: string, contextId?: number): Promise<T> => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, ...(contextId ? { contextId } : {}) });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value as T;
    };
    /** Opens a fixture anew, and gives the isolated world the app's page scripts run in. */
    const open = async (page: string) => {
      await send('Page.navigate', { url: 'about:blank' });
      const url = `http://127.0.0.1:${port}${SITES[page][1].split('?')[0]}?page=${page}`;
      await send('Page.navigate', { url });
      for (let i = 0; i < 100; i++) {
        if (await evaluate<boolean>('location.href !== "about:blank" && document.readyState === "complete"').catch(() => false)) break;
        await wait(50);
      }
      await wait(150);
      return (await send('Page.createIsolatedWorld', { frameId: targetId, worldName: 'naget' })).executionContextId as number;
    };
    const judged = (req: Request, base: number[] | null) => evaluate<{ problems: string[]; heights: number[] }>(`(${judge.toString()})(${JSON.stringify(req)}, ${JSON.stringify(base)})`);

    /** The map of a page as the writer gets it: of the made-up site, not of this server. */
    const mapOf = async (page: string): Promise<PageMap> => {
      const world = await open(page);
      const raw = await evaluate<object>(inPage.mapSource(), world);
      const map = cleanPageMap({ ...raw, host: SITES[page][0] });
      assert.ok(map, `no map of ${page}`);
      sizes.set(page, mapBytes(mapText(map)));
      return map;
    };

    /** The draft tried on a fresh page as the app tries it, and what the page then says. */
    const tryOut = async (req: Request, out: WriteOutput) => {
      let world = await open(req.page);
      const base = (await judged(req, null)).heights;
      const sheets = out.compiled.map(sheetOf);
      const counts = out.compiled.length ? await evaluate<number[]>(inPage.measureSource(out.compiled.map((r, i) => (sheets[i] ? r : { kind: 'none' }))), world) : [];
      const refused: number[] = [];
      const shares: number[] = [];
      for (const [i, sheet] of sheets.entries()) {
        if (!sheet) {
          refused.push(i);
          shares.push(0);
          continue;
        }
        await evaluate(`(() => { const s = document.createElement('style'); s.id = 'tweak-${i}'; s.textContent = ${JSON.stringify(sheet)}; document.documentElement.append(s); })()`);
        const share = await evaluate<number>(inPage.afterSource(i), world);
        shares.push(share);
        if (share > TWEAK_MOST_HIDDEN) {
          refused.push(i);
          await evaluate(`document.getElementById('tweak-${i}').remove()`);
        }
      }
      const { problems } = await judged(req, base);
      return { counts, shares, refused, problems };
    };

    if (CHECK) {
      for (const req of REQUESTS) {
        const map = await mapOf(req.page);
        await open(req.page);
        // Before anything changes, every target shows and every kept part is there.
        const { problems, heights } = await judged({ ...req, hide: [], bigger: req.bigger }, null);
        const targets = await evaluate<number[]>(`${JSON.stringify([...(req.hide ?? []), ...(req.bigger ?? []), ...(req.dates ?? []), ...req.keep])}.map((n) => [...document.querySelectorAll('[data-t="' + n + '"], [data-keep="' + n + '"]')].filter((e) => e.getBoundingClientRect().height > 0).length)`);
        const wrong = [...problems, ...(targets.some((n) => !n) ? ['a part named in the request does not show'] : []), ...(heights.some((h) => !h) ? ['a text to enlarge has no height'] : [])];
        console.log(`${wrong.length ? 'WRONG' : 'ok   '} ${req.id} (${req.page}): ${targets.join(',')} parts, map ${mapBytes(mapText(map))} bytes, ${map.regions.length} regions${wrong.length ? `: ${wrong.join('; ')}` : ''}`);
        if (wrong.length) process.exitCode = 1;
      }
      return;
    }

    for (const req of REQUESTS) {
      const map = await mapOf(req.page);
      const tries: any[] = [];
      let tried: WriteOutput['rules'] | undefined;
      // A press: one call, and one more when the column would make it (TweakPanel.tsx settle).
      for (let call = 1; call <= 2; call++) {
        let out: WriteOutput;
        try {
          out = await writeTweak({ words: req.words, map, tried, strong: call > 1 }, ask);
        } catch (e) {
          tries.push({ call, ok: false, problems: [`no answer: ${(e as Error).message}`] });
          break;
        }
        const t = await tryOut(req, out);
        const ok = out.rules.length > 0 && !t.problems.length;
        tries.push({ call, ok, rules: out.rules, cannot: out.cannot, dropped: out.dropped, ...t });
        tried = out.rules;
        const askAgain = out.rules.length ? t.counts.every((n) => n === 0) : !out.cannot && out.dropped > 0;
        if (!askAgain) break;
      }
      const last = tries[tries.length - 1];
      results.push({ id: req.id, page: req.page, words: req.words, first: tries[0].ok, final: last.ok, tries });
      console.log(`${last.ok ? 'met    ' : 'NOT MET'} ${req.id}: ${tries.length} call${tries.length > 1 ? 's' : ''}${last.ok ? '' : `: ${last.cannot ?? (last.problems.join('; ') || 'no rules')}`}  [$${cost.toFixed(3)}]`);
    }

    const n = results.length;
    const share = (k: number) => `${k}/${n} (${Math.round((k * 100) / Math.max(1, n))}%)`;
    const summary = {
      requests: n,
      firstTry: results.filter((r) => r.first).length,
      afterSecond: results.filter((r) => r.final).length,
      secondCalls: results.filter((r) => r.tries.length > 1).length,
      calls,
      costUsd: Number(cost.toFixed(4)),
      models: [...models],
      largestMapBytes: Math.max(...sizes.values()),
    };
    fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ summary, results }, null, 2));
    console.log(`\nMet at the first try: ${share(summary.firstTry)}. After the second call: ${share(summary.afterSecond)} (${summary.secondCalls} second calls).`);
    console.log(`${calls} calls, $${summary.costUsd}, ${summary.models.join(', ')}; largest map ${summary.largestMapBytes} bytes. ${path.join(OUT, 'results.json')}`);
  } finally {
    cdp.close();
    server.close();
    const gone = new Promise((r) => proc.once('exit', r));
    proc.kill('SIGKILL');
    await Promise.race([gone, wait(5000)]);
    await wait(500);
    fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    fs.rmSync(cwd, { recursive: true, force: true });
  }
}

await main();
