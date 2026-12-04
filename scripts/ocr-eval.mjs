#!/usr/bin/env node
// The text reader's character error rate on the 40-picture set (server/images/fixtures/ocr/, README.md there), per group.
// It runs the product's own reading (server/images/ocr.ts, bundled here: the choice of recognizer, the second pass, the
// reading order) on the worker's `ocr` op (server/images/picture_worker.py), on the CPU, and prints a table. Not part of
// `npm test`: it needs the models (about 31 MB for PP-OCRv6 small, 8 to 13 MB for each other script, 139 MB for medium,
// downloaded to --models, each checked by its SHA-256) and a Python with onnxruntime, numpy, pillow, opencv-python-headless
// and pyclipper.
//   node scripts/ocr-eval.mjs [--python PATH] [--models DIR] [--tier small|medium|both] [--files] [--json FILE]
// The Python: --python, else HYDOR_PICTURES_PYTHON, else the picture tools' environment (DATA_DIR or ~/.web-agent), else python3.
// Two ways of reading are measured for each tier: "auto" (nothing said of the picture's language) and "hinted" (the page's
// language, as a Browser tab knows it, given as the hint that Auto uses for lines it cannot read). The set is not held out: the
// rules that choose a script recognizer for Auto were revised after a first run on it (fixtures/ocr/README.md).
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const opt = (n, d) => (argv.includes(`--${n}`) ? argv[argv.indexOf(`--${n}`) + 1] : d);
const FIXTURES = path.join(root, 'server/images/fixtures/ocr');
const MODELS = path.resolve(opt('models', process.env.HYDOR_OCR_EVAL_MODELS || path.join(os.tmpdir(), 'hydor-ocr-eval-models')));
const TIERS = opt('tier', 'small') === 'both' ? ['small', 'medium'] : [opt('tier', 'small')];

function pythonPath() {
  const given = opt('python', process.env.HYDOR_PICTURES_PYTHON);
  if (given) return given;
  const data = process.env.DATA_DIR || path.join(os.homedir(), '.web-agent');
  const venv = path.join(data, 'pictures', 'venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  return fs.existsSync(venv) ? venv : 'python3';
}

// ---- the product's reading, bundled ---------------------------------------------------------------------------------
const bundle = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-ocr-eval-')), 'reader.mjs');
await build({
  stdin: { contents: "export * from './server/images/ocr.ts'; export * from './server/images/ocr-models.ts';", resolveDir: root, loader: 'ts' },
  outfile: bundle,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  logLevel: 'error',
});
const R = await import(pathToFileURL(bundle).href);

// ---- the models -----------------------------------------------------------------------------------------------------
const HF = (process.env.HF_ENDPOINT || 'https://huggingface.co').replace(/\/+$/, '');
async function fetchPinned(f, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size === f.bytes) return;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  process.stderr.write(`downloading ${f.file} (${Math.round(f.bytes / 1e6)} MB)\n`);
  const r = await fetch(/^https?:/.test(f.url) ? f.url : HF + f.url);
  if (!r.ok) throw new Error(`${f.url}: ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  const sha = crypto.createHash('sha256').update(b).digest('hex');
  if (b.length !== f.bytes || sha !== f.sha256) throw new Error(`${f.file}: does not match its pinned SHA-256 (${sha})`);
  fs.writeFileSync(dest, b);
}
async function recFiles(rec) {
  const model = path.join(MODELS, rec.onnx.file);
  const dict = path.join(MODELS, rec.onnx.file.replace(/\.onnx$/, '.dict.txt'));
  await fetchPinned(rec.onnx, model);
  if (!fs.existsSync(dict)) {
    const yml = path.join(MODELS, rec.dict.file);
    await fetchPinned(rec.dict, yml);
    fs.writeFileSync(dict, R.dictFromYaml(fs.readFileSync(yml, 'utf8')).join('\n') + '\n');
    fs.rmSync(yml);
  }
  return { model, dict };
}

// ---- the worker -----------------------------------------------------------------------------------------------------
class Worker {
  constructor() {
    const env = { PATH: process.env.PATH, HOME: process.env.HOME, CUDA_VISIBLE_DEVICES: '', HYDOR_PICTURES_DEVICE: 'cpu', OMP_NUM_THREADS: '4' };
    this.p = spawn(pythonPath(), ['-I', '-B', '-u', path.join(root, 'server/images/picture_worker.py')], { stdio: ['pipe', 'pipe', 'pipe'], env });
    this.n = 0;
    this.waiting = new Map();
    this.err = [];
    this.p.stderr.on('data', (b) => this.err.push(...String(b).split('\n').filter((l) => l && !/onnxruntime/.test(l))));
    let buf = '';
    this.ready = new Promise((res) => {
      this.p.stdout.on('data', (b) => {
        buf += b;
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i);
          buf = buf.slice(i + 1);
          const m = JSON.parse(line);
          if (m.ready) res(m);
          else if (!m.status) this.waiting.get(m.id)?.(m);
        }
      });
    });
    this.p.on('exit', (c) => {
      for (const w of this.waiting.values()) w({ error: `the worker stopped (${c}): ${this.err.slice(-3).join(' ')}` });
    });
  }
  async call(req) {
    await this.ready;
    const id = ++this.n;
    return new Promise((res) => {
      this.waiting.set(id, res);
      this.p.stdin.write(JSON.stringify({ id, ...req }) + '\n');
    });
  }
  stop() {
    this.p.stdin.end();
  }
}

const worker = new Worker();
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-ocr-eval-in-'));
const here = {
  ready: () => true,
  canSetUp: () => true,
  async read(img, o) {
    const m = R.ocrModels();
    const rec = await recFiles(R.recOf(o.script, o.tier));
    const input = path.join(scratch, 'in');
    fs.writeFileSync(input, img);
    let det;
    if (!o.boxes) {
      const d = m.tiers[o.tier].det;
      await fetchPinned(d, path.join(MODELS, d.file));
      det = { det: path.join(MODELS, d.file), det_name: `ocr-det-${o.tier}`, post: d.post };
    }
    const a = await worker.call({ op: 'ocr', input, rec: rec.model, dict: rec.dict, rec_name: R.recName(o.script, o.tier), ...(o.boxes ? { boxes: o.boxes } : det) });
    if (a.error) throw new Error(a.error);
    return a;
  },
};

// ---- scoring --------------------------------------------------------------------------------------------------------
const norm = (s) => String(s).normalize('NFC').replace(/\s+/g, ' ').trim();
function edits(a, b) {
  const x = Array.from(a);
  const y = Array.from(b);
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[y.length];
}

const truth = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'truth.json'), 'utf8'));
const GROUPS = ['screenshots english', 'screenshots greek', 'screenshots cyrillic', 'screenshots japanese', 'photos'];
// What the plan asks of each (docs/plans/browser-features/5-your-web.md, Image tools, Done when).
const TARGET = { 'screenshots english': 5, 'screenshots greek': 5, 'screenshots cyrillic': 20, 'screenshots japanese': 20, photos: 15 };
const results = [];
for (const tier of TIERS) {
  for (const mode of ['auto', 'hinted']) {
    const per = [];
    for (const t of truth) {
      const img = fs.readFileSync(path.join(FIXTURES, t.file));
      const t0 = Date.now();
      const a = await R.readText(img, { tier, lang: 'auto', hints: mode === 'hinted' ? [t.lang] : [] }, here);
      const ms = Date.now() - t0;
      const ref = norm(t.text);
      const hyp = norm(a.text);
      per.push({ file: t.file, group: t.group, ref: Array.from(ref).length, err: edits(ref, hyp), ms, hyp, scripts: a.scripts.join('+') });
    }
    results.push({ tier, mode, per });
    process.stderr.write(`${tier} ${mode} done\n`);
  }
}
worker.stop();

// ---- the table ------------------------------------------------------------------------------------------------------
const pct = (e, n) => (n ? (100 * e) / n : 0);
const cols = results.map((r) => `${r.tier} ${r.mode}`);
const line = (cells) => cells.map((c, i) => String(c).padEnd(i === 0 ? 24 : 15)).join('');
console.log(line(['group (pictures, chars)', ...cols, 'target']));
const verdicts = [];
for (const g of GROUPS) {
  const rows = results.map((r) => r.per.filter((p) => p.group === g));
  const n = rows[0].length;
  const chars = rows[0].reduce((s, p) => s + p.ref, 0);
  const cells = rows.map((rs) => `${pct(rs.reduce((s, p) => s + p.err, 0), chars).toFixed(1)}%`);
  console.log(line([`${g} (${n}, ${chars})`, ...cells, `≤ ${TARGET[g]}%`]));
  verdicts.push({ g, rows });
}
const all = results.map((r) => pct(r.per.reduce((s, p) => s + p.err, 0), r.per.reduce((s, p) => s + p.ref, 0)));
console.log(line(['all 40', ...all.map((v) => `${v.toFixed(1)}%`), '']));
const med = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
console.log(line(['median seconds a picture', ...results.map((r) => (med(r.per.map((p) => p.ms)) / 1000).toFixed(2)), '']));
const big = truth.findIndex((t) => t.file.includes('-a2-'));
if (big >= 0) console.log(line(['1,600×1,000 screenshot (s)', ...results.map((r) => (r.per[big].ms / 1000).toFixed(2)), '≤ 3 s']));
// Whether each reading meets the targets (the default model size is the smallest that does).
for (const r of results) {
  const missed = GROUPS.filter((g) => {
    const rs = r.per.filter((p) => p.group === g);
    return pct(rs.reduce((s, p) => s + p.err, 0), rs.reduce((s, p) => s + p.ref, 0)) > TARGET[g];
  });
  console.log(`${r.tier} ${r.mode}: ${missed.length ? `misses ${missed.join(', ')}` : 'meets every target'}`);
}
if (flag('files'))
  for (const r of results) {
    console.log(`\n${r.tier} ${r.mode}`);
    for (const p of r.per) console.log(`${pct(p.err, p.ref).toFixed(1).padStart(6)}%  ${p.ms.toString().padStart(5)} ms  ${p.file}${p.scripts !== 'latin' ? ` [${p.scripts}]` : ''}${p.err ? `\n         ${p.hyp.slice(0, 160)}` : ''}`);
  }
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify(results, null, 1));
fs.rmSync(scratch, { recursive: true, force: true });
fs.rmSync(path.dirname(bundle), { recursive: true, force: true });
