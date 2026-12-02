// Answer UIs at a phone's width. Draws each UI (its gallery example; with --set long the same with every free-text field
// made longer; with --file cards of your own) as a reply shows it on a phone, in a headless Chromium, and reports what
// does not fit there: text squeezed into a sliver or beside something else, parts past the card's edge, text over text or
// cut short, text too small to read, controls too small to tap. The page that draws and measures them is
// web/answers-check.html (development only); README.md here says what each problem means.
//
//   node scripts/answer-ui-phone/check.mjs [--set examples|long] [--file cards.json] [--only id,id] [--w 364]
//        [--theme dark|light] [--shots] [--out dir] [--port 5173] [--batch 20]
//
// Exits with 1 when a card has a problem of severity 2 or more.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Browser } from '../guide-shots/cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (!a.startsWith('--')) continue;
  const next = process.argv[i + 1];
  args[a.slice(2)] = next && !next.startsWith('--') ? (i++, next) : true;
}
const set = args.file ? 'file' : String(args.set ?? 'examples');
const W = Number(args.w ?? 364);
const out = path.resolve(String(args.out ?? path.join(os.tmpdir(), `answer-ui-phone-${set}-${W}`)));
const batch = Number(args.batch ?? 20);
fs.mkdirSync(out, { recursive: true });

// Cards of your own: [{ name, code } | { name, data }], given to the page before it loads.
let cards = null;
if (args.file) {
  cards = JSON.parse(fs.readFileSync(String(args.file), 'utf8')).map((c, i) => ({ key: c.key ?? `${c.name}:${i + 1}`, name: c.name, code: c.code ?? JSON.stringify(c.data ?? {}) }));
}

// A development server of the app's own (without hot reloading, so that no page reloads while it is measured), unless
// --port names one that runs.
let server = null;
let port = args.port;
if (!port) {
  const { createServer } = await import('vite');
  // The app's fonts come from node_modules, which a worktree may link from elsewhere: allowed too, or the cards would be
  // measured in a stand-in font.
  const allow = [root, fs.realpathSync(path.join(root, 'node_modules'))];
  server = await createServer({ configFile: path.join(root, 'vite.config.ts'), root: path.join(root, 'web'), logLevel: 'warn', server: { host: '127.0.0.1', port: 0, hmr: false, fs: { allow } } });
  await server.listen();
  port = server.httpServer.address().port;
}

const base = `http://127.0.0.1:${port}/answers-check.html?set=${set}&w=${W}&theme=${args.theme ?? 'dark'}${args.only ? `&only=${args.only}` : ''}`;
const browser = await Browser.launch();
const open = async () => {
  const p = await browser.page();
  await p.viewport(W + 26, 844, { scale: 2, mobile: true });
  if (cards) await p.initScript(`window.__auiCards = ${JSON.stringify(cards)};`);
  return p;
};
let page = await open();
await page.goto(`${base}&from=0&to=0`, { settle: 200 });
await page.waitFor('window.__auiTotal !== undefined', { timeout: 60_000, what: 'the check page' });
const total = await page.eval('window.__auiTotal');
console.log(`${total} cards (${set}) at ${W} px`);

const results = [];
const timeout = (p, ms, what) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(`timed out: ${what}`)), ms))]);
for (let from = 0; from < total; from += batch) {
  let res;
  try {
    res = await timeout(
      (async () => {
        await page.goto(`${base}&from=${from}&to=${from + batch}`, { settle: 1200 });
        await page.waitFor(`document.querySelectorAll('[data-key]').length === ${Math.min(batch, total - from)}`, { timeout: 30_000 });
        await page.idle(6000);
        await new Promise((r) => setTimeout(r, 900));
        return page.eval('window.__auiAudit()');
      })(),
      90_000,
      `cards ${from + 1}–${Math.min(from + batch, total)}`,
    );
  } catch (e) {
    // A page that hangs (a view in a loop) is left for a new one, and said.
    console.log(`\n${e.message}`);
    results.push({ key: `cards ${from + 1}–${Math.min(from + batch, total)}`, name: '', issues: [{ kind: 'hung', sev: 3, what: e.message }] });
    page = await open();
    continue;
  }
  for (const r of res) {
    if (args.shots) {
      const file = path.join(out, `${r.key.replace(/[^a-z0-9._-]+/gi, '_')}.webp`);
      const clip = { x: Math.round(r.box.x - 8), y: Math.round(r.box.y - 4), width: Math.round(r.box.width + 16), height: Math.round(Math.min(r.box.height + 8, 6000)), scale: 1 };
      try {
        const img = await page.send('Page.captureScreenshot', { format: 'webp', quality: 72, clip, captureBeyondViewport: true });
        fs.writeFileSync(file, Buffer.from(img.data, 'base64'));
        r.shot = file;
      } catch {}
    }
    results.push(r);
  }
  process.stdout.write(`${Math.min(from + batch, total)}/${total}\r`);
}
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(results, null, 1));
await browser.close();
await server?.close();

// What it found, worst first: a line a problem, a few of each kind a card.
const bad = results.filter((r) => r.issues.some((i) => i.sev >= 2));
for (const r of bad) {
  console.log(`\n${r.key}`);
  const seen = {};
  for (const i of [...r.issues].sort((a, b) => b.sev - a.sev)) {
    if (i.sev < 2 || (seen[i.kind] = (seen[i.kind] ?? 0) + 1) > 3) continue;
    console.log(`  ${i.kind}: ${i.what}${i.detail ? ` — ${i.detail}` : ''}${i.text ? ` “${i.text}”` : ''}`);
  }
}
console.log(`\n${bad.length} of ${results.length} cards with problems. Report${args.shots ? ' and pictures' : ''}: ${out}`);
process.exit(bad.length ? 1 : 0);
