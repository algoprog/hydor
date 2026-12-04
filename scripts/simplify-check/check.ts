// Simpler words measured on real articles with a real model: the app's own pipeline (reader-script.ts, translate-page.ts
// in a headless Chromium, PageTranslations in simplify mode with faithful()) over ten English and ten other-language
// articles at the three levels, asked through the Claude Code CLI as scripts/i18n-translate.mjs asks (`claude -p`), never
// the live app. Reports, for each level, how much the mean sentence length of the articles' paragraphs fell, how many
// segments were refused, and whether any accepted segment lost a number of its source (checked here on its own, not with
// faithful()). The articles are fetched once into OUT (default /tmp/hydor-simplify-check) and each is cut to its first
// WORDS words, so a run costs well under its cap (CAP_USD, 4.5).
//   OUTDIR=dist/dev node scripts/build-server.mjs scripts/simplify-check/check.ts
//   DATA_DIR=/tmp/hydor-simplify-check/data node dist/dev/check.js [--only 3] [--model haiku]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../../server/db.ts';
import { Cdp } from '../../server/browser/cdp.ts';
import { findChromes, launchChrome } from '../../server/browser/chrome.ts';
import { sentences } from '../../server/browser/reading/passages.ts';
import { tooShort } from '../../server/browser/reading/simplify.ts';
import { readerScript } from '../../server/browser/reader-script.ts';
import { PageTranslations, type LiveTab, type TranslateQuestion } from '../../server/browser/translate.ts';
import { SIMPLIFY_LEVELS, type SimplifyLevel } from '../../shared/reading.ts';

const ARTICLES: [string, string][] = [
  ['en', 'https://en.wikipedia.org/wiki/Tide'],
  ['en', 'https://en.wikipedia.org/wiki/Photosynthesis'],
  ['en', 'https://en.wikipedia.org/wiki/Inflation'],
  ['en', 'https://en.wikipedia.org/wiki/Vaccine'],
  ['en', 'https://en.wikipedia.org/wiki/Byzantine_Empire'],
  ['en', 'https://www.who.int/news-room/fact-sheets/detail/malaria'],
  ['en', 'https://www.who.int/news-room/fact-sheets/detail/diabetes'],
  ['en', 'https://science.nasa.gov/moon/tides/'],
  ['en', 'https://en.wikipedia.org/wiki/General_Data_Protection_Regulation'],
  ['en', 'https://en.wikipedia.org/wiki/Black_hole'],
  ['de', 'https://de.wikipedia.org/wiki/Gezeiten'],
  ['fr', 'https://fr.wikipedia.org/wiki/Vaccin'],
  ['es', 'https://es.wikipedia.org/wiki/Inflaci%C3%B3n'],
  ['it', 'https://it.wikipedia.org/wiki/Fotosintesi_clorofilliana'],
  ['pt', 'https://pt.wikipedia.org/wiki/Mal%C3%A1ria'],
  ['el', 'https://el.wikipedia.org/wiki/%CE%A0%CE%B1%CE%BB%CE%AF%CF%81%CF%81%CE%BF%CE%B9%CE%B1'],
  ['ja', 'https://ja.wikipedia.org/wiki/%E5%85%89%E5%90%88%E6%88%90'],
  ['zh', 'https://zh.wikipedia.org/zh-cn/%E6%BD%AE%E6%B1%90'],
  ['nl', 'https://nl.wikipedia.org/wiki/Diabetes_mellitus'],
  ['ru', 'https://ru.wikipedia.org/wiki/%D0%98%D0%BD%D1%84%D0%BB%D1%8F%D1%86%D0%B8%D1%8F'],
];

const arg = (name: string, dflt: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const OUT = process.env.OUT ?? '/tmp/hydor-simplify-check';
const WORDS = Number(process.env.WORDS ?? 600);
const CAP = Number(process.env.CAP_USD ?? 4.5);
const MODEL = arg('model', 'haiku');
const ONLY = Number(arg('only', '0')) || ARTICLES.length;
assert.ok(process.env.DATA_DIR?.startsWith('/tmp/'), 'Run with DATA_DIR=/tmp/…');
fs.mkdirSync(path.join(OUT, 'articles'), { recursive: true });
fs.mkdirSync(process.env.DATA_DIR!, { recursive: true });

let cost = 0;
let calls = 0;
const models = new Set<string>();
const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-simplify-claude-'));

/** One question to the model, as scripts/i18n-translate.mjs asks it. */
function ask(q: TranslateQuestion): Promise<string> {
  if (cost >= CAP) return Promise.reject(new Error(`the cost cap of $${CAP} is reached`));
  return new Promise((resolve, reject) => {
    const child = spawn('claude', ['-p', '--model', MODEL, '--effort', 'low', '--system-prompt', q.system, '--tools', '', '--strict-mcp-config', '--no-session-persistence', '--disable-slash-commands', '--output-format', 'json'], { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    const timer = setTimeout(() => child.kill('SIGKILL'), 180_000);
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
}

const wordsIn = (text: string, lang: string) => [...new Intl.Segmenter(lang, { granularity: 'word' }).segment(text)].filter((s) => s.isWordLike).length;

/** Mean words in a sentence, over the paragraphs and list items. */
function meanSentence(blocks: string[], lang: string): number {
  let w = 0;
  let n = 0;
  for (const b of blocks)
    for (const s of sentences(b, lang)) {
      const k = wordsIn(s, lang);
      if (!k) continue;
      w += k;
      n++;
    }
  return n ? w / n : 0;
}

/** The numbers of a text, found plainly: thousands separators gone, then every run of digits. */
const numbers = (s: string) => new Set(s.normalize('NFKC').replace(/⟦\d+⟧/g, '').replace(/(\d)[.,' ](?=\d{3}(?!\d))/g, '$1').match(/\d+/g) ?? []);

async function main() {
  const chrome = findChromes().find((c) => c.source !== 'desktop');
  assert.ok(chrome, 'no Chromium found');
  const pages = new Map<string, string>();
  const server = http.createServer((req, res) => {
    const body = pages.get(req.url ?? '');
    res.writeHead(body ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' });
    res.end(body ?? '');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-simplify-chrome-'));
  const { proc, wsUrl } = await launchChrome(chrome, { userDataDir, headless: true });
  const cdp = await Cdp.connect(wsUrl);
  const db = openDb(path.join(process.env.DATA_DIR!, 'check.db'), { cacheMb: 8 });
  const results: any[] = [];
  try {
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    const send = (m: string, p: Record<string, unknown> = {}) => cdp.send(m, p, sessionId, 60_000);
    await send('Page.enable');
    const evaluate = async <T>(expression: string): Promise<T> => {
      const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
      return r.result.value as T;
    };
    const go = async (url: string) => {
      await send('Page.navigate', { url: 'about:blank' });
      await send('Page.navigate', { url });
      for (let i = 0; i < 600; i++) {
        if (await evaluate<boolean>('location.href !== "about:blank" && document.readyState !== "loading" && !!document.body').catch(() => false)) break;
        await new Promise((r) => setTimeout(r, 100));
      }
      await new Promise((r) => setTimeout(r, 1200));
    };

    for (const [i, [lang, url]] of ARTICLES.slice(0, ONLY).entries()) {
      const file = path.join(OUT, 'articles', `${i + 1}-${lang}.html`);
      if (!fs.existsSync(file)) {
        await go(url);
        // The article as reader view reads it, cut to its first paragraphs.
        const art = await evaluate<{ title: string; content: string } | null>(readerScript());
        if (!art) {
          console.log(`no article: ${url}`);
          continue;
        }
        const cut = await evaluate<string>(`(() => {
          const doc = new DOMParser().parseFromString(${JSON.stringify(art.content)}, 'text/html');
          const seg = new Intl.Segmenter(${JSON.stringify(lang)}, { granularity: 'word' });
          let words = 0; const out = [];
          for (const el of doc.querySelectorAll('p, h2, h3, li')) {
            if (el.closest('table') || el.parentElement.closest('li, p')) continue;
            const t = el.textContent.trim(); if (!t) continue;
            const n = [...seg.segment(t)].filter((s) => s.isWordLike).length;
            if (el.localName === 'li' && n < 8) continue;
            out.push('<' + (el.localName === 'li' ? 'p' : el.localName) + '>' + el.innerHTML + '</' + (el.localName === 'li' ? 'p' : el.localName) + '>');
            words += n;
            if (words >= ${WORDS}) break;
          }
          return out.join('\\n');
        })()`);
        const title = art.title.replace(/[<&]/g, '');
        fs.writeFileSync(file, `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${title}</title></head><body><article><h1>${title}</h1>\n${cut}\n</article></body></html>`);
      }
      pages.set(`/${i}`, fs.readFileSync(file, 'utf8'));

      for (const level of SIMPLIFY_LEVELS) {
        await go(`${base}/${i}`);
        const sources = new Map<string, string>();
        const written = new Map<string, string>();
        const kept = new Set<string>();
        const failedIds = new Set<string>();
        const tab: LiveTab = {
          targetId: 'tab',
          url: `${base}/${i}`,
          loadedAt: 1,
          lang,
          translation: undefined,
          owner: { changed: () => {} },
          evaluate: async <T>(expression: string) => {
            const out = await evaluate<T>(expression);
            const call = /globalThis\.__hydorTr\?\.(take|put|keep|fail)\(([^\n]*)\) \?\? null$/.exec(expression);
            if (call?.[1] === 'take') for (const s of (out as { id: string; text: string }[] | null) ?? []) sources.set(s.id, s.text);
            else if (call?.[1] === 'put') for (const s of JSON.parse(call[2]) as { id: string; text: string }[]) written.set(s.id, s.text);
            else if (call?.[1] === 'keep') for (const id of JSON.parse(call[2]) as string[]) kept.add(id);
            else if (call?.[1] === 'fail') for (const id of JSON.parse(call[2]) as string[]) failedIds.add(id);
            return out;
          },
        };
        const paragraphs = () => evaluate<string[]>('Array.from(document.querySelectorAll("article p"), (p) => p.textContent.replace(/\\s+/g, " ").trim())');
        const before = await paragraphs();
        const live = new PageTranslations(db, () => [tab], { ask, model: () => MODEL, parallel: () => 4, pollMs: 300 });
        void live.simplify(tab as never, level);
        const t0 = Date.now();
        while (tab.translation?.state === 'translating' && Date.now() - t0 < 600_000) await new Promise((r) => setTimeout(r, 200));
        const state = tab.translation?.state;
        const error = tab.translation?.error;
        const after = await paragraphs();
        live.close();
        const lost: { source: string; output: string }[] = [];
        for (const [id, out] of written) {
          const src = sources.get(id)!;
          const have = numbers(out);
          if ([...numbers(src)].some((n) => !have.has(n))) lost.push({ source: src, output: out });
        }
        const sent = [...sources.values()].filter((s) => !tooShort(s)).length;
        const refused = [...kept].filter((id) => !tooShort(sources.get(id) ?? '')).length;
        const b = meanSentence(before, lang);
        const a = meanSentence(after, lang);
        const unread = [...failedIds].filter((id) => !written.has(id)).length;
        const r = { n: i + 1, lang, url, level, state, error, before: b, after: a, fall: b ? 1 - a / b : 0, segments: sources.size, sent, accepted: written.size, refused, unread, lost, text: after };
        results.push(r);
        console.log(`step ${(i * 3) + SIMPLIFY_LEVELS.indexOf(level) + 1}/${ONLY * 3}: ${lang} ${level}: ${state}${error ? ` (${error})` : ''} sentence ${b.toFixed(1)} -> ${a.toFixed(1)} words (${(r.fall * 100).toFixed(1)} % shorter), accepted ${written.size}/${sent}, refused ${refused}, unread ${unread}, numbers lost ${lost.length}, $${cost.toFixed(3)}`);
        fs.writeFileSync(path.join(OUT, `results-${MODEL}.json`), JSON.stringify(results, null, 1));
        if (cost >= CAP) throw new Error('cost cap reached');
      }
    }
  } finally {
    cdp.close();
    proc.kill('SIGKILL');
    await new Promise((r) => (proc.exitCode !== null || proc.signalCode ? r(null) : proc.once('exit', r)));
    server.closeAllConnections();
    server.close();
    db.close();
    summary(results);
    await new Promise((r) => setTimeout(r, 800));
    for (const d of [userDataDir, cwd]) {
      try {
        fs.rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
      } catch {
        console.log(`left behind: ${d}`);
      }
    }
  }
}

function summary(results: any[]) {
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  console.log(`\nmodel ${[...models].join(', ') || MODEL}, ${calls} calls, $${cost.toFixed(3)}`);
  for (const level of SIMPLIFY_LEVELS as readonly SimplifyLevel[]) {
    const rs = results.filter((r) => r.level === level && r.state === 'translated');
    if (!rs.length) continue;
    const pct = (xs: any[]) => `${(mean(xs.map((r) => r.fall)) * 100).toFixed(1)} %`;
    const sum = (k: string) => rs.reduce((n, r) => n + (Array.isArray(r[k]) ? r[k].length : r[k]), 0);
    console.log(`${level}: ${rs.length} articles; mean fall of mean sentence length ${pct(rs)} (English ${pct(rs.filter((r) => r.lang === 'en'))}, others ${pct(rs.filter((r) => r.lang !== 'en'))}); accepted ${sum('accepted')} of ${sum('sent')} segments sent, refused ${sum('refused')}, unread ${sum('unread')}; accepted segments missing a source number: ${sum('lost')}`);
  }
}

void main();
