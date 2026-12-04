// Script tests for reading the text in pictures (ocr.ts, ocr-models.ts, local.ts's text reader, picture_worker.py's `ocr` op).
//
// Always: which recognizer a language or a script means; the character list of an inference.yml; the reading order (a column
// after the other, a table row by row, a heading between columns); the choice of recognizer for Auto with a stand-in
// reader (one read when the lines are sure, the second pass on the boxes already found for another script's letters or the
// page's language, probing script after script when nothing is known, a language picked by the person reads once); and
// the text reader's set-up with stand-ins for uv, the model server and the worker: OpenCV and pyclipper installed once with a
// progress line (and a failure's words), the finder and each recognizer downloaded the first time that script is read
// (each checked by its SHA-256, a damaged one thrown away, a character list written out and the yml removed), nothing
// fetched twice, the request the worker is sent, memory refused with how much is needed, a stopped read.
//
// With a Python that has onnxruntime, numpy, pillow, opencv-python-headless and pyclipper (HYDOR_PICTURES_PYTHON=…): the
// worker's own `ocr` op on two tiny stand-in models (fixtures/ocr-tiny: not trained, a few operators that act like the PP-OCR
// pair on pictures drawn here): the finder's boxes (their order and count), a line's characters through the recognizer, the
// dictionary each request names, two recognizers side by side in memory, a bad request's words, and no file left behind.
// The real models and their error rates are scripts/ocr-eval.mjs's.
// Build and run with a scratch folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/images/ocr-test.ts
//   DATA_DIR=$(mktemp -d /tmp/hydor-test-ocr-XXXX) [HYDOR_PICTURES_PYTHON=/path/to/python] node dist/dev/ocr-test.js
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { config } from '../config.ts';
import { writePng } from '../signatures/png.ts';
import { joinLines, langOf, LOW, readingOrder, readText, type OcrHere, type TextLine } from './ocr.ts';
import { dictFromYaml, OCR_MODELS, recName, recOf, scriptLetters, scriptOfLang, setOcrModelsForTests, type OcrModels, type Script, type Tier } from './ocr-models.ts';
import { finderPixels, localReady, ocrModelsState, ocrPackagesReady, setPictureToolsForTests, setupLocal, stopPictureTools, textHere, toolStep, ocrInstallingNow } from './local.ts';
import type { OcrRaw } from './local.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
process.env.CUDA_VISIBLE_DEVICES = '';
process.env.HYDOR_TEST_NVIDIA = '0';
const OWN_PYTHON = process.env.HYDOR_PICTURES_PYTHON;
delete process.env.HYDOR_PICTURES_PYTHON;

let failed = 0;
let passed = 0;
const ok = (cond: unknown, what: string) => {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL ${what}`);
  }
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rejects = async (p: Promise<unknown>) => {
  try {
    await p;
    return null;
  } catch (e) {
    return e as Error & { status?: number };
  }
};

// The test runs bundled in dist/dev, from the repository's root.
const TINY = path.resolve(process.cwd(), 'server/images/fixtures/ocr-tiny');
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-ocr-test-')));
fs.mkdirSync(config.dataDir, { recursive: true });
const pictures = path.join(config.dataDir, 'pictures');

/** A white picture with rectangles painted on it (RGB each). */
function drawing(w: number, h: number, rects: { x: number; y: number; w: number; h: number; v: number }[]): Buffer {
  const data = new Uint8Array(w * h * 4).fill(255);
  for (const r of rects) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) data.set([r.v, r.v, r.v, 255], (y * w + x) * 4);
  return writePng({ width: w, height: h, data }, { alpha: true });
}

// ---- languages, scripts and the character list ------------------------------------------------------------------------

ok(langOf(undefined) === 'auto' && langOf('') === 'auto' && langOf(null) === 'auto' && langOf('el') === 'el' && langOf('latin') === 'latin', 'no language is Auto; a recognizer names itself');
ok((() => { try { langOf('klingon'); return false; } catch (e) { return /lang: auto, latin, el, cyrillic, ar, ko/.test((e as Error).message); } })(), 'a language that is not offered is refused with the list');
ok(scriptOfLang('el') === 'el' && scriptOfLang('ru-RU') === 'cyrillic' && scriptOfLang('uk') === 'cyrillic' && scriptOfLang('bg') === 'cyrillic' && scriptOfLang('ar_EG') === 'ar' && scriptOfLang('fa') === 'ar' && scriptOfLang('KO') === 'ko', 'page and app languages name a script');
ok(scriptOfLang('en') === null && scriptOfLang('ja') === null && scriptOfLang('zh-TW') === null && scriptOfLang('de') === null && scriptOfLang('') === null && scriptOfLang(undefined) === null, 'English, Japanese, Chinese and the Latin-script languages are the Latin recognizer’s own');
ok(JSON.stringify(scriptLetters('Hello Привет Ελλάδα 한국어 مرحبا')) === JSON.stringify({ el: 6, cyrillic: 6, ar: 5, ko: 3 }), `letters of each script: ${JSON.stringify(scriptLetters('Hello Привет Ελλάδα 한국어 مرحبا'))}`);
ok(Object.keys(scriptLetters('plain latin 123')).length === 0, 'Latin letters are no script of their own');

{
  const yml = (entries: string[]) => `Global:\n  model_name: x\nPostProcess:\n  name: CTCLabelDecode\n  character_dict:\n${entries.map((e) => `  - ${e}`).join('\n')}\nother:\n  - not: a character\n`;
  const base = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
  // Plain, 'single' (a quote doubled), "double" (escapes) and a space inside quotes; a trailing space after a plain one is dropped.
  const got = dictFromYaml(yml([...base, "''''", '"\\""', '"\\\\"', "' '", '"\\u3000"', 'é', '中', '😀  ']));
  ok(JSON.stringify(got.slice(10)) === JSON.stringify(["'", '"', '\\', ' ', '　', 'é', '中', '😀']), `quoted and plain entries: ${JSON.stringify(got.slice(10))}`);
  ok(got.length === 18, 'it stops where the list ends');
  ok((() => { try { dictFromYaml('nothing: here\n'); return false; } catch (e) { return /no character_dict/.test((e as Error).message); } })(), 'a file with no list is refused');
  ok((() => { try { dictFromYaml(yml([...base, 'two'])); return false; } catch (e) { return /not one character/.test((e as Error).message); } })(), 'an entry that is not one character is refused, not read as another');
  ok((() => { try { dictFromYaml(yml(['a', 'b'])); return false; } catch (e) { return /empty/.test((e as Error).message); } })(), 'a list that is too short is refused');
}

ok(recName('latin', 'small') === 'small-latin' && recName('latin', 'medium') === 'medium-latin' && recName('el') === 'el', 'each recognizer has its own name in memory');
ok(recOf('latin', 'small') === OCR_MODELS.tiers.small.latin && recOf('ko') === OCR_MODELS.scripts.ko, 'recognizers by script and tier');
ok(Object.values(OCR_MODELS.scripts).every((r) => /^https?:|^\/PaddlePaddle\/[^/]+\/resolve\/[0-9a-f]{40}\//.test(r.onnx.url) && /^[0-9a-f]{64}$/.test(r.onnx.sha256) && /\/resolve\/[0-9a-f]{40}\//.test(r.dict.url)), 'every model is pinned to a commit and a SHA-256');

// ---- the reading order --------------------------------------------------------------------------------------------------

const line = (text: string, x: number, y: number, w: number, h = 20, conf = 0.95): TextLine => ({ text, box: [x, y, w, h], conf });
{
  // Jumbled lines of one column come back top to bottom.
  const lines = [line('three', 10, 90, 300), line('one', 10, 10, 300), line('two', 10, 50, 300)];
  ok(joinLines(readingOrder(lines, 400)) === 'one\ntwo\nthree', 'one column, top to bottom');
  // Two columns of four lines, a gutter between them: the left column, then the right.
  // (Their lines share a pitch, as the two columns of a page do: it is the length of the lines that says they are not a table.)
  const cols = [0, 1, 2, 3].flatMap((i) => [line(`Left column, line number ${i}`, 10, 10 + i * 40, 150), line(`Right column, line number ${i}`, 240, 12 + i * 40, 150)]);
  const colText = joinLines(readingOrder(cols, 400));
  ok(colText === [0, 1, 2, 3].map((i) => `Left column, line number ${i}`).concat([0, 1, 2, 3].map((i) => `Right column, line number ${i}`)).join('\n'), `two columns, one after the other: ${JSON.stringify(colText)}`);
  // A heading across the page stays above the columns; a line across below stays below.
  const page = [line('Heading', 10, 0, 380), ...cols.map((l) => ({ ...l, box: [l.box[0], l.box[1] + 40, l.box[2], l.box[3]] as TextLine['box'] })), line('Footer', 10, 240, 380)];
  ok(joinLines(readingOrder(page, 400)) === `Heading\n${colText}\nFooter`, 'a full-width line splits the page into bands');
  // A table: cells that line up across the columns are read row by row, the cells of a row joined by spaces.
  const table = [0, 1, 2, 3].flatMap((i) => [line(`n${i}`, 10, 10 + i * 40, 60), line(`t${i}`, 160, 10 + i * 40, 60), line(`s${i}`, 300, 10 + i * 40, 60)]);
  ok(joinLines(readingOrder(table, 400)) === 'n0 t0 s0\nn1 t1 s1\nn2 t2 s2\nn3 t3 s3', `a table row by row: ${JSON.stringify(joinLines(readingOrder(table, 400)))}`);
  ok(joinLines(readingOrder([line('b', 100, 10, 40), line('a', 10, 12, 40)], 400)) === 'a b', 'two boxes on one row are one line, left to right');
  ok(joinLines(readingOrder([line('  ', 0, 0, 10), line('x', 0, 40, 10)], 100)) === 'x', 'blank lines are dropped');
  ok(readingOrder([], 100).length === 0, 'no lines');
}

// ---- Auto, with a stand-in reader ---------------------------------------------------------------------------------------

type Say = { text: string; conf: number };
const corner = (b: TextLine['box']) => [[b[0], b[1]], [b[0] + b[2], b[1]], [b[0] + b[2], b[1] + b[3]], [b[0], b[1] + b[3]]];
/** A reader that answers by script from a table of what each recognizer says of each line, and notes its calls. */
function reader(boxes: TextLine['box'][], says: Partial<Record<Script, Say[]>>, o: { ready?: boolean } = {}) {
  const calls: { script: Script; again: boolean; tier: Tier }[] = [];
  const h: OcrHere = {
    ready: () => o.ready ?? true,
    canSetUp: () => true,
    async read(_img, a) {
      calls.push({ script: a.script, again: !!a.boxes, tier: a.tier });
      const rows = says[a.script] ?? boxes.map(() => ({ text: '', conf: 0 }));
      return { lines: boxes.map((b, i) => ({ text: rows[i].text, box: a.boxes ? a.boxes[i] : corner(b), conf: rows[i].conf })), w: 400, h: 300, ms: { det: 1, rec: 1 } } satisfies OcrRaw;
    },
  };
  return { h, calls };
}
const B = (n: number): TextLine['box'][] => Array.from({ length: n }, (_, i) => [10, 10 + i * 40, 300, 20]);
const img = Buffer.from('x');
{
  // Every line is read and sure: one read, the Latin recognizer.
  const r = reader(B(2), { latin: [{ text: 'Hello world, this is a line', conf: 0.98 }, { text: 'and another one here', conf: 0.97 }] });
  const a = await readText(img, {}, r.h);
  ok(r.calls.length === 1 && r.calls[0].script === 'latin' && !r.calls[0].again && r.calls[0].tier === 'small', `sure lines: one read with no second pass (${JSON.stringify(r.calls)})`);
  ok(a.text === 'Hello world, this is a line\nand another one here' && a.scripts.join() === 'latin' && a.lang === 'auto' && !a.low && /PP-OCRv6/.test(a.model) && a.w === 400, `its words and model: ${a.model}`);
  // The page's language is another script, but the reading is sure: nothing is read again.
  const s = reader(B(2), { latin: [{ text: 'Hello world, this is a line', conf: 0.98 }, { text: 'and another one here', conf: 0.97 }] });
  await readText(img, { hints: ['el', 'ru'] }, s.h);
  ok(s.calls.length === 1, 'hints alone do not cause a second pass when the reading is sure');
}
{
  // The Latin recognizer writes Cyrillic letters for some of it: that script's recognizer reads those boxes again and its surer lines win.
  const r = reader(B(3), {
    latin: [{ text: 'Привет, мир это строка', conf: 0.62 }, { text: 'An English line of words', conf: 0.97 }, { text: 'ещё одна строка текста', conf: 0.55 }],
    cyrillic: [{ text: 'Привет, мир, это строка', conf: 0.96 }, { text: 'Ап Епglish', conf: 0.5 }, { text: 'Ещё одна строка текста', conf: 0.94 }],
  });
  const a = await readText(img, {}, r.h);
  ok(r.calls.map((c) => `${c.script}${c.again ? '+boxes' : ''}`).join() === 'latin,cyrillic+boxes', `the letters said which script: ${JSON.stringify(r.calls)}`);
  ok(a.text === 'Привет, мир, это строка\nAn English line of words\nЕщё одна строка текста', `each line keeps the surer reading: ${JSON.stringify(a.text)}`);
  ok(a.scripts.join() === 'latin,cyrillic' && /PP-OCRv5 Cyrillic|PP-OCRv.*Cyrillic/i.test(a.model) && a.model.includes(','), `both recognizers are named: ${a.model}`);
}
{
  // Nothing readable and the page says Greek: Greek is tried first and only that.
  const r = reader(B(2), { latin: [{ text: '', conf: 0 }, { text: '', conf: 0 }], el: [{ text: 'Καλημέρα κόσμε, γειά σου', conf: 0.95 }, { text: 'Δεύτερη γραμμή κειμένου', conf: 0.93 }] });
  const a = await readText(img, { hints: ['el-GR', 'en'] }, r.h);
  ok(r.calls.map((c) => c.script).join() === 'latin,el' && a.text === 'Καλημέρα κόσμε, γειά σου\nΔεύτερη γραμμή κειμένου', `the page's language is used for lines that could not be read: ${JSON.stringify(r.calls)}`);
}
{
  // Nothing readable and nothing said: each script in turn, stopping at the first that reads what was missing.
  const r = reader(B(3), { latin: [{ text: '', conf: 0 }, { text: '', conf: 0 }, { text: '', conf: 0 }], cyrillic: [{ text: '', conf: 0 }, { text: '', conf: 0 }, { text: '', conf: 0 }], el: [{ text: 'α β γ δ ε ζ η θ ι κ λ μ', conf: 0.9 }, { text: 'Ένα δύο τρία τέσσερα', conf: 0.9 }, { text: 'Πέντε έξι επτά οκτώ', conf: 0.9 }] });
  const a = await readText(img, {}, r.h);
  ok(r.calls.map((c) => c.script).join() === 'latin,cyrillic,el' && a.text.startsWith('α β γ'), `probing script after script: ${r.calls.map((c) => c.script).join()}`);
  // One empty line among sure ones is a blank, not a script to hunt for.
  const q = reader(B(3), { latin: [{ text: 'Hello world, this is a line', conf: 0.98 }, { text: '', conf: 0 }, { text: 'and another one here', conf: 0.97 }] });
  await readText(img, {}, q.h);
  ok(q.calls.length === 1, 'one empty line does not start a search');
}
{
  // A language picked by the person: one read with that recognizer, no second pass, whatever it finds.
  const r = reader(B(2), { ko: [{ text: '안녕하세요', conf: 0.4 }, { text: '', conf: 0 }] });
  const a = await readText(img, { lang: 'ko', hints: ['el'] }, r.h);
  ok(r.calls.length === 1 && r.calls[0].script === 'ko' && !r.calls[0].again && a.lang === 'ko' && a.scripts.join() === 'ko', `a language asked for is read once: ${JSON.stringify(r.calls)}`);
  ok(a.low && a.conf < LOW && a.text === '안녕하세요', 'a weak reading says so');
  const e = await readText(img, { lang: 'latin' }, reader([], {}).h);
  ok(e.text === '' && e.lines.length === 0 && !e.low, 'a picture with no text reads as nothing, not as weak');
  ok((await rejects(readText(img, { lang: 'klingon' }, r.h)))?.message.startsWith('lang:'), 'a language that is not offered is refused before reading');
  const m = reader(B(1), { latin: [{ text: 'x'.repeat(30), conf: 0.99 }] });
  await readText(img, { tier: 'medium' }, m.h);
  ok(m.calls[0].tier === 'medium', 'the tier asked for goes to the reader');
}

// ---- the text reader's set-up, with stand-ins for uv, the model server and the worker --------------------------------------

const bin = path.join(tmp, 'bin');
fs.mkdirSync(bin);
const uvLog = path.join(tmp, 'uv.log');
const uvFail = path.join(tmp, 'uv-fail');
fs.writeFileSync(
  path.join(bin, 'uv'),
  [
    '#!/bin/bash',
    `echo "$@" >> ${uvLog}`,
    // The "environment" runs this computer's python3 (or the one given, which has the packages the real worker needs).
    `if [ "$1" = venv ]; then dir="\${@: -1}"; mkdir -p "$dir/bin"; printf '#!/bin/bash\\nexec ${OWN_PYTHON ?? '$(command -v python3)'} "$@"\\n' > "$dir/bin/python"; chmod +x "$dir/bin/python"; exit 0; fi`,
    `if [ "$1" = pip ]; then sleep 0.4; if [ -f ${uvFail} ] && echo "$@" | grep -q opencv; then echo "error: no wheels for opencv-python-headless on this platform" >&2; exit 2; fi; exit 0; fi`,
    'exit 1',
  ].join('\n'),
  { mode: 0o755 },
);
process.env.PATH = `${bin}:${process.env.PATH}`;

const sha = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex');
const detBytes = fs.readFileSync(path.join(TINY, 'det.onnx'));
const recBytes = fs.readFileSync(path.join(TINY, 'rec.onnx'));
const listOf = (chars: string) => Buffer.from(`PostProcess:\n  name: CTCLabelDecode\n  character_dict:\n${[...chars].map((c) => `  - ${c}`).join('\n')}\n`);
const ymls: Record<string, Buffer> = { 'small.yml': listOf('ABCDEFGHIJ'), 'el.yml': listOf('XYZUVWSTQR'), 'cyrillic.yml': listOf('KLMNOPQRST'), 'ar.yml': listOf('ABCDEFGHIJ'), 'ko.yml': listOf('ABCDEFGHIJ'), 'medium.yml': listOf('ABCDEFGHIJ') };
const blobs: Record<string, Buffer> = { 'det-small.onnx': detBytes, 'det-medium.onnx': detBytes, 'rec-small.onnx': recBytes, 'rec-medium.onnx': recBytes, 'rec-el.onnx': recBytes, 'rec-cyrillic.onnx': recBytes, 'rec-ar.onnx': Buffer.concat([recBytes, Buffer.from('x')]), 'rec-ko.onnx': recBytes, ...ymls };
const hits: string[] = [];
const server = http.createServer((rq, rs) => {
  const file = (rq.url ?? '').slice(1);
  hits.push(file);
  const b = blobs[file];
  if (!b) return void rs.writeHead(404).end();
  rs.writeHead(200, { 'content-length': b.length }).end(b);
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
const pin = (file: string, bytes = blobs[file]) => ({ file, url: `${base}/${file}`, bytes: bytes.length, sha256: sha(bytes) });
const rec = (label: string, n: string, yml: string) => ({ label, onnx: pin(`rec-${n}.onnx`), dict: pin(yml) });
const post = { thresh: 0.3, box_thresh: 0.5, unclip: 1.2 };
const standIn = (): OcrModels => ({
  tiers: {
    small: { label: 'Stand-in small', det: { ...pin('det-small.onnx'), post }, latin: rec('Stand-in small Latin', 'small', 'small.yml') },
    medium: { label: 'Stand-in medium', det: { ...pin('det-medium.onnx'), post }, latin: rec('Stand-in medium Latin', 'medium', 'medium.yml') },
  },
  scripts: {
    // The Arabic one is served with a byte more than its pin says: a damaged download.
    el: rec('Stand-in Greek', 'el', 'el.yml'),
    cyrillic: rec('Stand-in Cyrillic', 'cyrillic', 'cyrillic.yml'),
    ar: { label: 'Stand-in Arabic', onnx: { ...pin('rec-ar.onnx'), bytes: recBytes.length, sha256: sha(recBytes) }, dict: pin('ar.yml') },
    ko: rec('Stand-in Korean', 'ko', 'ko.yml'),
  },
});
setOcrModelsForTests(standIn());

// The worker: answers an `ocr` job with one line for each box (or one box when it must find them), its text naming the recognizer.
const workerLog = path.join(tmp, 'worker.log');
const fakeWorker = path.join(tmp, 'fake_worker.py');
fs.writeFileSync(
  fakeWorker,
  `import json, os, sys, time
loaded = []
def say(o):
    sys.stdout.write(json.dumps(o) + '\\n'); sys.stdout.flush()
say({'ready': True})
for line in sys.stdin:
    req = json.loads(line); rid = req.get('id'); op = req['op']
    if op == 'unload':
        say({'id': rid, 'ok': True, 'loaded': loaded}); continue
    if op != 'ocr':
        say({'id': rid, 'error': 'no such job'}); continue
    with open(${JSON.stringify(workerLog)}, 'a') as f:
        f.write(json.dumps({k: v for k, v in req.items() if k != 'id'}) + '\\n')
    say({'id': rid, 'status': 'working'})
    for n in ([req['det_name']] if req.get('det_name') else []) + ['ocr-rec-' + req['rec_name']]:
        if n not in loaded: loaded.append(n)
    boxes = req.get('boxes') or [[[10, 10], [110, 10], [110, 30], [10, 30]]]
    say({'id': rid, 'ok': True, 'lines': [{'text': req['rec_name'] + ':' + str(i), 'box': b, 'conf': 0.95} for i, b in enumerate(boxes)], 'w': 200, 'h': 100, 'ms': {'det': 1, 'rec': 1}, 'loaded': loaded, 'rss': 50})
`,
);
const jobs = () => (fs.existsSync(workerLog) ? fs.readFileSync(workerLog, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
setPictureToolsForTests({ worker: fakeWorker, freeMb: () => 64_000 });

ok(finderPixels({ w: 2048, h: 2048 }) === 2048 * 2048 && finderPixels({ w: 4000, h: 3000 }) === 2048 * 1536 && finderPixels({ w: 640, h: 480 }) === 722261 && finderPixels({ w: 1280, h: 1000 }) === 1_280_000 && finderPixels(null) === 2048 * 2048, `the finder's own size of a picture: ${finderPixels({ w: 640, h: 480 })}`);

const png = drawing(200, 100, []);
{
  ok(!(await ocrPackagesReady()) && Object.values(ocrModelsState().det).every((v) => !v) && Object.values(ocrModelsState().rec).every((v) => !v), 'nothing is installed or downloaded to start with');
  const early = await rejects(textHere.read(png, { script: 'latin', tier: 'small' }));
  ok(early?.status === 400 && /not set up/i.test(early.message), `before the picture tools are set up: ${early?.message}`);
  await setupLocal();
  ok(localReady(), 'the picture tools are set up (stand-in uv)');
  ok(!(await ocrPackagesReady()), 'setting them up does not install the text-reading packages');
  const uvBefore = fs.readFileSync(uvLog, 'utf8');
  ok(!/opencv/.test(uvBefore), 'OpenCV is not in the first install');

  // The first text read installs the packages, with a line saying so, and downloads the finder and the recognizer.
  const first = textHere.read(png, { script: 'latin', tier: 'small' });
  const seenStep: string[] = [];
  const t0 = Date.now();
  while (Date.now() - t0 < 5000 && !seenStep.some((s) => /Installing the text-reading packages/.test(s))) {
    seenStep.push(toolStep() ?? '');
    await sleep(40);
  }
  ok(ocrInstallingNow() || seenStep.some((s) => /OpenCV and pyclipper \(about 64 MB, once\)/.test(s)), `the install says what it is: ${seenStep.filter(Boolean).slice(-1)}`);
  const a = await first;
  ok(a.lines.length === 1 && a.lines[0].text === 'small-latin:0' && a.w === 200 && a.h === 100, `the first read: ${JSON.stringify(a.lines)}`);
  const uv = fs.readFileSync(uvLog, 'utf8').split('\n').filter((l) => /opencv/.test(l));
  ok(uv.length === 1 && /^pip install --quiet --python \S+venv\/bin\/python opencv-python-headless>=4\.8 pyclipper>=1\.3$/.test(uv[0]), `OpenCV and pyclipper installed once, into the private environment: ${uv}`);
  ok(await ocrPackagesReady(), 'the packages are marked as installed');
  ok(JSON.stringify(hits) === JSON.stringify(['det-small.onnx', 'rec-small.onnx', 'small.yml']), `the finder, the recognizer and its list were fetched: ${hits}`);
  const models = path.join(pictures, 'models');
  ok(fs.readFileSync(path.join(models, 'rec-small.dict.txt'), 'utf8') === 'A\nB\nC\nD\nE\nF\nG\nH\nI\nJ\n' && !fs.existsSync(path.join(models, 'small.yml')), 'the character list is written beside the model and the yml is gone');
  ok(fs.readdirSync(models).every((f) => !f.endsWith('.part')), 'no part files left');
  const sent = jobs().at(-1);
  ok(sent.rec === path.join(models, 'rec-small.onnx') && sent.dict === path.join(models, 'rec-small.dict.txt') && sent.det === path.join(models, 'det-small.onnx') && sent.det_name === 'ocr-det-small' && sent.rec_name === 'small-latin' && JSON.stringify(sent.post) === JSON.stringify(post) && !sent.boxes && sent.input.startsWith(path.join(pictures, 'jobs')), `what the worker was sent: ${JSON.stringify(sent)}`);
  ok(fs.readdirSync(path.join(pictures, 'jobs')).length === 0, 'the picture sent to the worker is gone after the read');
  ok(ocrModelsState().det.small && !ocrModelsState().det.medium && ocrModelsState().rec.latin && !ocrModelsState().rec.el, `what is downloaded: ${JSON.stringify(ocrModelsState())}`);

  // The second pass: another script on the boxes found, with no detector, its own recognizer fetched now.
  const boxes = [[[5, 5], [95, 5], [95, 25], [5, 25]], [[5, 40], [95, 40], [95, 60], [5, 60]]];
  const g = await textHere.read(png, { script: 'el', tier: 'small', boxes });
  ok(g.lines.map((l) => l.text).join() === 'el:0,el:1' && JSON.stringify(hits.slice(3)) === JSON.stringify(['rec-el.onnx', 'el.yml']), `a script's recognizer comes the first time it is needed: ${hits.slice(3)}`);
  const sent2 = jobs().at(-1);
  ok(JSON.stringify(sent2.boxes) === JSON.stringify(boxes) && !sent2.det && sent2.rec_name === 'el' && sent2.dict.endsWith('rec-el.dict.txt'), `boxes go to the worker and no detector: ${JSON.stringify(sent2)}`);
  // Nothing is fetched or installed twice.
  const n = hits.length;
  await textHere.read(png, { script: 'latin', tier: 'small' });
  await textHere.read(png, { script: 'el', tier: 'small', boxes });
  ok(hits.length === n && fs.readFileSync(uvLog, 'utf8').split('\n').filter((l) => /opencv/.test(l)).length === 1, 'a model and the packages are fetched once');
  // The other tier brings its own finder and recognizer.
  await textHere.read(png, { script: 'latin', tier: 'medium' });
  ok(hits.slice(n).join() === 'det-medium.onnx,rec-medium.onnx,medium.yml' && jobs().at(-1).det_name === 'ocr-det-medium' && jobs().at(-1).rec_name === 'medium-latin', `the medium tier: ${hits.slice(n)}`);

  // A damaged download is thrown away.
  const bad = await rejects(textHere.read(png, { script: 'ar', tier: 'small', boxes }));
  ok(bad?.status === 502 && /came out damaged \(it did not match its checksum\), so it was thrown away\. Try again\./.test(bad.message), `a download that does not match its SHA-256: ${bad?.message}`);
  ok(!fs.existsSync(path.join(models, 'rec-ar.onnx')) && !fs.existsSync(path.join(models, 'rec-ar.onnx.part')), 'and no file of it is kept');
  // Nothing is sent to the worker for a read that failed before it.
  const before = jobs().length;
  ok((await rejects(textHere.read(png, { script: 'ar', tier: 'small', boxes })))?.status === 502 && jobs().length === before, 'and nothing reaches the worker');

  // Memory: refused with how much it needs and how much there is.
  setPictureToolsForTests({ freeMb: () => 100 });
  stopPictureTools();
  const mem = await rejects(textHere.read(png, { script: 'latin', tier: 'small' }));
  ok(mem?.status === 503 && /^There is not enough free memory to read text on this computer now: it needs about \d+\.\d GB free, and 0\.1 GB is\. Close some programs and try again\.$/.test(mem.message), `memory refused: ${mem?.message}`);
  setPictureToolsForTests({ freeMb: () => 64_000 });
  ok((await textHere.read(png, { script: 'latin', tier: 'small' })).lines.length === 1, 'and it reads once there is room');

  // A read stopped before it starts.
  const stop = new AbortController();
  stop.abort();
  ok(!!(await rejects(textHere.read(png, { script: 'latin', tier: 'small', signal: stop.signal }))), 'a stopped read does not run');

  // An install that fails says so and tries again next time.
  fs.rmSync(path.join(pictures, 'venv', '.ocr-packages'));
  fs.writeFileSync(uvFail, '');
  const failedInstall = await rejects(textHere.read(png, { script: 'latin', tier: 'small' }));
  ok(failedInstall?.status === 502 && /no wheels for opencv-python-headless.*Try again\.$/s.test(failedInstall.message) && !(await ocrPackagesReady()), `the install's words: ${failedInstall?.message}`);
  fs.rmSync(uvFail);
  ok((await textHere.read(png, { script: 'latin', tier: 'small' })).lines.length === 1 && (await ocrPackagesReady()), 'and the next read installs them');
}
stopPictureTools();

// ---- the worker's own `ocr` op, on the two tiny models -------------------------------------------------------------------

const probe = (py: string) => {
  try {
    execFileSync(py, ['-I', '-c', 'import onnxruntime, numpy, PIL, cv2, pyclipper'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};
if (OWN_PYTHON && probe(OWN_PYTHON)) {
  process.env.HYDOR_PICTURES_PYTHON = OWN_PYTHON;
  setPictureToolsForTests({ worker: null, freeMb: () => 64_000 });
  stopPictureTools();
  const blocks = (x: number, y: number) => [
    { x, y, w: 32, h: 24, v: 0 },
    { x: x + 64, y, w: 32, h: 24, v: 45 },
    { x: x + 128, y, w: 32, h: 24, v: 89 },
  ];
  // Two lines of three blocks each (black, dark grey, light grey, between white gaps): the recognizer reads them "ABC".
  const text = drawing(400, 160, [...blocks(20, 20), ...blocks(200, 100)]);
  const lineBoxes = [[[20, 20], [180, 20], [180, 44], [20, 44]], [[200, 100], [360, 100], [360, 124], [200, 124]]];
  const abc = await textHere.read(text, { script: 'latin', tier: 'small', boxes: lineBoxes });
  ok(abc.lines.map((l) => l.text).join() === 'ABC,ABC' && abc.lines.every((l) => l.conf > 0.9) && abc.w === 400 && abc.h === 160, `a line is read through the recognizer and its list: ${JSON.stringify(abc.lines.map((l) => [l.text, l.conf]))}`);
  // The same model with another list (Greek's stand-in has other characters): a request names its own dictionary.
  const xyz = await textHere.read(text, { script: 'el', tier: 'small', boxes: lineBoxes });
  ok(xyz.lines.map((l) => l.text).join() === 'XYZ,XYZ', `a recognizer reads with its own list: ${JSON.stringify(xyz.lines.map((l) => l.text))}`);
  // The finder: black bars on white, three of them given out of reading order in the picture's own pixels.
  const bars = drawing(400, 160, [{ x: 200, y: 100, w: 160, h: 24, v: 0 }, { x: 20, y: 20, w: 160, h: 24, v: 0 }, { x: 20, y: 100, w: 160, h: 24, v: 0 }]);
  const found = await textHere.read(bars, { script: 'latin', tier: 'small' });
  const at = found.lines.map((l) => [Math.min(...l.box.map((p) => p[0])), Math.min(...l.box.map((p) => p[1]))]);
  ok(found.lines.length === 3 && at[0][0] < 25 && at[0][1] < 25 && at[1][0] < 25 && at[1][1] > 85 && at[2][0] > 185 && at[2][1] > 85, `the finder: three boxes top to bottom and left to right: ${JSON.stringify(at)}`);
  ok(found.lines.every((l) => l.box.length === 4 && l.box.every((p) => p[0] >= 0 && p[0] <= 400 && p[1] >= 0 && p[1] <= 160)), 'each box has four corners inside the picture');
  // The whole of it: the reading's words, a row's boxes joined.
  const whole = await readText(bars, { lang: 'latin' }, textHere);
  // (What a solid bar reads as depends on where its edges fall among the stand-in recognizer's columns: the shape of the text is what is checked.)
  ok(/^\S+\n\S+ \S+$/.test(whole.text) && whole.scripts.join() === 'latin' && whole.lines.length === 3, `readText on the worker: one line, then a row of two joined: ${JSON.stringify(whole.text)}`);
  ok((await readText(drawing(300, 200, []), { lang: 'latin' }, textHere)).text === '', 'a white picture has no text');
  // A bad request gets words, and the worker goes on.
  const none = await rejects(textHere.read(Buffer.from('not a picture'), { script: 'latin', tier: 'small' }));
  ok(!!none && none.message.length > 0, `a file that is not a picture is refused: ${none?.message}`);
  ok((await textHere.read(text, { script: 'latin', tier: 'small', boxes: lineBoxes })).lines.length === 2, 'and the worker reads the next');
  ok(fs.readdirSync(path.join(pictures, 'jobs')).length === 0, 'no job files are left');
  stopPictureTools();
} else {
  console.log(`skipped the worker's own op: ${OWN_PYTHON ? `${OWN_PYTHON} has no onnxruntime, numpy, pillow, opencv-python-headless and pyclipper` : 'no HYDOR_PICTURES_PYTHON given'}`);
}

server.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
