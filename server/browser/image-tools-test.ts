// Script tests for the image tools of the Browser's right-click menu (image-tools.ts), with stand-ins for the picture tools and
// the text reader: a path is only taken from a file two levels inside the tools' folder by its real path (outside it, one level
// in, three levels in, `..`, a link out, missing, relative, and nothing at all are all refused, each with its own status);
// reading text (the language and the hints go on, a language that is not offered is 400, not set up is 400, a model that sees
// pictures is only asked for when pressed and only when there is one); Remove background and Make larger use the local tools
// only (an image model through OpenRouter is never called, not even when the local tool fails), write their result beside
// the picture, and refuse what is too big; the file's own GET and DELETE; what is left in the folder goes after ten minutes
// of not being used; the words go to the translation route alone (the picture does not); agents are refused every route.
//   OUTDIR=dev node scripts/build-server.mjs server/browser/image-tools-test.ts
//   DATA_DIR=/tmp/hydor-test-image-tools node dist/dev/image-tools-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import { HttpError } from '../auth.ts';
import { openDb } from '../db.ts';
import type { Deps } from '../features/types.ts';
import { ruleFor } from '../guide/api.ts';
import { setCloudTools } from '../images/hooks.ts';
import type { Here } from '../images/cutout.ts';
import type { OcrHere } from '../images/ocr.ts';
import { initAssets } from '../pages/assets.ts';
import { writePng } from '../signatures/png.ts';
import { PageTranslations, translateRoutes } from './translate.ts';
import { imageToolRoutes, sweepTools, toolDir, toolFile, type Seer } from './image-tools.ts';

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

const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-image-tools-test-')));
// A short keep time, so the sweep can be tried; the folder is the test's own.
process.env.HYDOR_BROWSER_TOOL_DIR = path.join(tmp, 'tools');
process.env.HYDOR_BROWSER_TOOL_KEEP_MS = '600000';
fs.mkdirSync(toolDir(), { recursive: true });

function picture(w: number, h: number, v = 200): Buffer {
  const data = new Uint8Array(w * h * 4).fill(v);
  return writePng({ width: w, height: h, data }, { alpha: true });
}
/** A picture the way the desktop app leaves it: in a folder of its own, named after the picture. */
function left(name = 'photo.png', bytes = picture(40, 30)): string {
  const own = path.join(toolDir(), Math.random().toString(16).slice(2, 10));
  fs.mkdirSync(own, { recursive: true });
  const file = path.join(own, name);
  fs.writeFileSync(file, bytes);
  return file;
}

// ---- stand-ins ------------------------------------------------------------------------------------------------------------

const log: { what: string; arg?: unknown }[] = [];
let ready = true;
let cutoutFails = false;
const here: Here = {
  ready: () => ready,
  canSetUp: () => true,
  async cutout() {
    log.push({ what: 'cutout' });
    if (cutoutFails) throw new Error('the background remover failed');
    return { png: picture(40, 30, 10), w: 40, h: 30, scaled: false, model: 'Stand-in cutout' };
  },
  async erase() {
    throw new Error('not used');
  },
  async measure() {
    throw new Error('not used');
  },
  async upscale(_img, o) {
    log.push({ what: 'upscale', arg: o.scale });
    return { png: picture(40 * o.scale, 30 * o.scale, 99), w: 40 * o.scale, h: 30 * o.scale, scaled: false, model: 'Stand-in upscaler' };
  },
};
const asked: { script: string; tier: string; boxes: boolean }[] = [];
const text: OcrHere = {
  ready: () => ready,
  canSetUp: () => true,
  async read(_img, o) {
    asked.push({ script: o.script, tier: o.tier, boxes: !!o.boxes });
    const words = o.script === 'el' ? 'Καλημέρα κόσμε, καλή σας μέρα' : 'Hello there, this is the text';
    return { lines: [{ text: words, box: [[4, 4], [200, 4], [200, 24], [4, 24]], conf: 0.97 }], w: 220, h: 40, ms: { det: 3, rec: 4 } };
  },
};
// An image model through OpenRouter must never be called: its edit says so when it is.
let cloudCalls = 0;
setCloudTools({
  async edit() {
    cloudCalls++;
    throw new Error('an image model was called');
  },
  cleanSvg: () => null,
});

// A model that sees pictures, there only when the test says so; it notes the picture it is given.
let seeing: string | null = null;
const shown: { mime: string; bytes: number; task?: string }[] = [];
const seer: Seer = {
  name: () => seeing,
  async ask(_db, q) {
    shown.push({ mime: q.images![0].mimeType, bytes: Buffer.from(q.images![0].data, 'base64').length, task: q.task });
    return '  Words the model saw\nand a second line  ';
  },
};

const db = openDb(path.join(tmp, 'test.db'));
initAssets(db);
const app = Fastify({ bodyLimit: 40 * 1024 * 1024 });
app.setErrorHandler((err: Error & { statusCode?: number }, _req, reply) => reply.code(err instanceof HttpError ? err.status : (err.statusCode ?? 500)).send({ error: err.message }));
const deps = { app, db } as unknown as Deps;
// The translation route, with a stand-in model that notes what it is sent.
const sent: string[] = [];
translateRoutes(deps, new PageTranslations(db, () => [], { ask: async (q) => (sent.push(q.prompt), `Translated: ${q.prompt}`), model: () => 'the stand-in model' }));
imageToolRoutes(deps, { here, text, seer });
await app.ready();
const call = async (method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object) => {
  const r = await app.inject({ method, url, payload });
  let body: any = null;
  try {
    body = r.json();
  } catch {}
  return { status: r.statusCode, body, raw: r.rawPayload, type: String(r.headers['content-type'] ?? '') };
};
const q = (p: string) => `?path=${encodeURIComponent(p)}`;
const BASE = '/api/browser/browsing/image';

// ---- which file is taken ------------------------------------------------------------------------------------------------

await check('a path is only taken from a file two levels inside the tools’ folder, by its real path', async () => {
  const good = left();
  assert.equal(toolFile(good), fs.realpathSync(good));
  // Not given, not a string, relative.
  for (const bad of [undefined, null, '', 7, {}, 'photo.png', './photo.png', path.relative(process.cwd(), good)]) assert.equal((await call('POST', `${BASE}/text`, { path: bad })).status, 400, JSON.stringify(bad));
  // Outside the folder, at its top, three levels in, by `..`, the folder itself.
  const outside = path.join(tmp, 'elsewhere.png');
  fs.writeFileSync(outside, picture(4, 4));
  const top = path.join(toolDir(), 'top.png');
  fs.writeFileSync(top, picture(4, 4));
  const deep = path.join(path.dirname(good), 'a');
  fs.mkdirSync(deep);
  fs.writeFileSync(path.join(deep, 'deep.png'), picture(4, 4));
  const dots = path.join(path.dirname(good), '..', '..', 'elsewhere.png');
  for (const bad of [outside, top, path.join(deep, 'deep.png'), dots, path.dirname(good), toolDir(), '/etc/passwd', path.join(toolDir(), '..')]) {
    const r = await call('POST', `${BASE}/text`, { path: bad });
    assert.ok(r.status === 403 || r.status === 404, `${bad}: ${r.status}`);
    assert.notEqual(r.status, 200);
  }
  assert.equal((await call('POST', `${BASE}/text`, { path: outside })).status, 403);
  assert.equal((await call('POST', `${BASE}/text`, { path: top })).status, 403);
  assert.equal((await call('POST', `${BASE}/text`, { path: path.join(deep, 'deep.png') })).status, 403);
  // A link two levels in that points out of the folder is refused by where it ends up.
  const link = path.join(path.dirname(good), 'link.png');
  fs.symlinkSync(outside, link);
  assert.equal((await call('POST', `${BASE}/text`, { path: link })).status, 403);
  // A folder that is itself a link out.
  const outDir = path.join(tmp, 'outdir');
  fs.mkdirSync(outDir);
  fs.writeFileSync(path.join(outDir, 'p.png'), picture(4, 4));
  fs.symlinkSync(outDir, path.join(toolDir(), 'linked'));
  assert.equal((await call('POST', `${BASE}/text`, { path: path.join(toolDir(), 'linked', 'p.png') })).status, 403);
  // Gone, and a folder in place of a file.
  assert.equal((await call('POST', `${BASE}/text`, { path: path.join(path.dirname(good), 'missing.png') })).status, 404);
  assert.equal((await call('GET', `/api/browser/browsing/image/file${q(path.join(tmp, 'nope', 'x.png'))}`)).status, 404);
  assert.equal((await call('POST', `${BASE}/text`, { path: good })).status, 200);
  // The same for the other routes.
  for (const route of ['cutout', 'upscale']) assert.equal((await call('POST', `${BASE}/${route}`, { path: outside, scale: 2 })).status, 403, route);
  assert.equal((await call('GET', `${BASE}/file${q(outside)}`)).status, 403);
  assert.equal((await call('DELETE', `${BASE}/file${q(outside)}`)).status, 403);
  assert.ok(fs.existsSync(outside) && fs.existsSync(top), 'nothing outside the folder was touched');
  assert.equal(cloudCalls, 0);
});

// ---- text ---------------------------------------------------------------------------------------------------------------

await check('reading text: the words, the model and whether it is sure; the language and the hints go on', async () => {
  const file = left();
  const r = await call('POST', `${BASE}/text`, { path: file });
  assert.equal(r.status, 200);
  assert.equal(r.body.text, 'Hello there, this is the text');
  assert.equal(r.body.via, 'local');
  assert.equal(r.body.lang, 'auto');
  assert.match(r.body.model, /PP-OCRv6/);
  assert.equal(r.body.low, false);
  assert.deepEqual(r.body.lines[0].box, [4, 4, 196, 20]);
  assert.deepEqual(asked.at(-1), { script: 'latin', tier: 'small', boxes: false });
  const el = await call('POST', `${BASE}/text`, { path: file, lang: 'el' });
  assert.equal(el.body.text, 'Καλημέρα κόσμε, καλή σας μέρα');
  assert.equal(el.body.lang, 'el');
  assert.deepEqual(asked.at(-1), { script: 'el', tier: 'small', boxes: false });
  const bad = await call('POST', `${BASE}/text`, { path: file, lang: 'klingon' });
  assert.equal(bad.status, 400);
  assert.match(bad.body.error, /^lang: auto, latin, el, cyrillic, ar, ko/);
  assert.equal((await call('POST', `${BASE}/text`, { path: file, lang: 'ko', hints: ['el'] })).status, 200);
});

await check('reading text before the picture tools are set up is refused with what to do, and nothing runs', async () => {
  const file = left();
  ready = false;
  const n = asked.length;
  const r = await call('POST', `${BASE}/text`, { path: file });
  ready = true;
  assert.equal(r.status, 400);
  assert.match(r.body.error, /not set up.*Set up in this column/);
  assert.equal(asked.length, n);
  for (const route of ['cutout', 'upscale']) {
    ready = false;
    const x = await call('POST', `${BASE}/${route}`, { path: file, scale: 2 });
    ready = true;
    assert.equal(x.status, 400, route);
    assert.match(x.body.error, /not set up|picture tools/i, route);
  }
});

await check('a model that sees pictures is only sent the picture when its button is pressed, and only when there is one', async () => {
  const file = left();
  const r = await call('POST', `${BASE}/text`, { path: file, via: 'model' });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /No model here sees pictures/);
  seeing = 'Stand-in seer';
  assert.equal((await call('POST', `${BASE}/text`, { path: file })).status, 200);
  assert.equal(shown.length, 0, 'an ordinary read sends nothing to a model');
  assert.deepEqual((await call('GET', `${BASE}/state`)).body.vision, { model: 'Stand-in seer' });
  const n = asked.length;
  const m = await call('POST', `${BASE}/text`, { path: file, via: 'model' });
  seeing = null;
  assert.equal(m.status, 200, JSON.stringify(m.body));
  assert.deepEqual([m.body.text, m.body.model, m.body.via, m.body.low], ['Words the model saw\nand a second line', 'Stand-in seer', 'model', false]);
  assert.deepEqual(shown, [{ mime: 'image/png', bytes: fs.statSync(file).size, task: 'reading the text in a picture' }]);
  assert.equal(asked.length, n, 'the local reader is not run as well');
});

await check('the state says what is set up and what each recognizer would download', async () => {
  const r = await call('GET', `${BASE}/state`);
  assert.equal(r.status, 200);
  assert.equal(r.body.ready, true);
  assert.equal(r.body.canSetUp, true);
  assert.equal(typeof r.body.setupMb, 'number');
  assert.deepEqual(Object.keys(r.body.text.mb).sort(), ['ar', 'cyrillic', 'el', 'ko', 'latin']);
  assert.ok(r.body.text.mb.latin > 20 && r.body.text.mb.el > 5, JSON.stringify(r.body.text.mb));
  assert.equal(r.body.text.packagesMb, 64);
  assert.equal(r.body.text.model, 'PP-OCRv6 small');
  assert.equal(r.body.vision, null);
  assert.equal(typeof r.body.helper, 'string');
  ready = false;
  assert.equal((await call('GET', `${BASE}/state`)).body.ready, false);
  ready = true;
});

// ---- remove background and make larger ------------------------------------------------------------------------------------

await check('Remove background writes its PNG beside the picture, with the local tool only', async () => {
  const file = left('cat photo.jpeg');
  const r = await call('POST', `${BASE}/cutout`, { path: file });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.path, path.join(path.dirname(file), 'cat photo-no-background.png'));
  assert.deepEqual([r.body.w, r.body.h, r.body.model], [40, 30, 'Stand-in cutout']);
  assert.ok(fs.statSync(r.body.path).isFile() && (fs.statSync(r.body.path).mode & 0o777) === 0o600);
  assert.equal(path.dirname(r.body.path), path.dirname(file));
  const got = await call('GET', `${BASE}/file${q(r.body.path)}`);
  assert.equal(got.status, 200);
  assert.equal(got.type, 'image/png');
  assert.deepEqual([...got.raw.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  assert.equal(cloudCalls, 0);
});

await check('when the local background remover fails it says so, and no image model is turned to', async () => {
  const file = left();
  cutoutFails = true;
  const r = await call('POST', `${BASE}/cutout`, { path: file });
  cutoutFails = false;
  assert.equal(r.status, 500);
  assert.match(r.body.error, /background remover failed/);
  assert.equal(cloudCalls, 0, 'no OpenRouter fallback');
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['photo.png']);
});

await check('Make larger: 2× and 4×, the result beside the picture; a bad scale and a picture over 4,096 pixels a side are refused', async () => {
  const file = left('small.png');
  const two = await call('POST', `${BASE}/upscale`, { path: file, scale: 2 });
  assert.equal(two.status, 200, JSON.stringify(two.body));
  assert.deepEqual([two.body.w, two.body.h, two.body.model, path.basename(two.body.path)], [80, 60, 'Stand-in upscaler', 'small-2x.png']);
  const four = await call('POST', `${BASE}/upscale`, { path: file, scale: 4 });
  assert.deepEqual([four.body.w, four.body.h, path.basename(four.body.path)], [160, 120, 'small-4x.png']);
  assert.ok(fs.existsSync(two.body.path) && fs.existsSync(four.body.path));
  for (const bad of [3, 0, 'x', undefined]) assert.equal((await call('POST', `${BASE}/upscale`, { path: file, scale: bad })).status, 400, String(bad));
  const wide = left('wide.png', picture(5000, 10));
  const r = await call('POST', `${BASE}/upscale`, { path: wide, scale: 2 });
  assert.equal(r.status, 413);
  assert.match(r.body.error, /5000×10.*over 4,096 pixels a side/);
  assert.equal(log.filter((l) => l.what === 'upscale').length, 2, 'the big one never reached the upscaler');
  assert.equal(cloudCalls, 0);
});

// ---- files ------------------------------------------------------------------------------------------------------------------

await check('DELETE takes the picture and what was made of it away; the folder goes with it', async () => {
  const file = left('gone.png');
  const made = await call('POST', `${BASE}/upscale`, { path: file, scale: 2 });
  assert.ok(fs.existsSync(made.body.path));
  const r = await call('DELETE', `${BASE}/file${q(file)}`);
  assert.deepEqual(r.body, { ok: true });
  assert.ok(!fs.existsSync(path.dirname(file)));
  assert.equal((await call('GET', `${BASE}/file${q(made.body.path)}`)).status, 404);
  assert.equal((await call('DELETE', `${BASE}/file${q(file)}`)).status, 404);
});

await check('a picture over 20 MB is refused', async () => {
  const file = left('huge.png');
  fs.writeFileSync(file, Buffer.concat([picture(4, 4), Buffer.alloc(21 * 2 ** 20)]));
  const r = await call('POST', `${BASE}/text`, { path: file });
  assert.equal(r.status, 413);
  assert.match(r.body.error, /over 20 MB/);
});

await check('folders nobody used for ten minutes go, and using one keeps it', async () => {
  const old = left('old.png');
  const used = left('used.png');
  const long = Date.now() + 11 * 60_000;
  // Eleven minutes on: both are old by then, but what was used just now is not.
  toolFile(used);
  sweepTools(Date.now());
  assert.ok(fs.existsSync(old) && fs.existsSync(used), 'nothing is old yet');
  const t = new Date(Date.now() - 11 * 60_000);
  fs.utimesSync(path.dirname(old), t, t);
  fs.utimesSync(path.dirname(used), t, t);
  toolFile(used);
  sweepTools(Date.now());
  assert.ok(!fs.existsSync(old), 'an old folder is swept');
  assert.ok(fs.existsSync(used), 'a folder used just now stays');
  sweepTools(long);
  assert.ok(!fs.existsSync(used), 'and goes when it too has not been used for ten minutes');
});

// ---- translating --------------------------------------------------------------------------------------------------------------

await check('translating sends the words to the translation route, never the picture', async () => {
  const file = left();
  const r = await call('POST', `${BASE}/text`, { path: file });
  const n = sent.length;
  const t = await call('POST', '/api/browser/browsing/translate', { text: r.body.text, to: 'de' });
  assert.equal(t.status, 200);
  assert.deepEqual(sent.slice(n), ['Hello there, this is the text']);
  assert.equal(t.body.model, 'the stand-in model');
  assert.match(t.body.text, /^Translated: Hello there/);
});

// ---- agents -------------------------------------------------------------------------------------------------------------

await check('agents are refused every route', () => {
  for (const [m, p] of [
    ['GET', '/api/browser/browsing/image/state'],
    ['POST', '/api/browser/browsing/image/text'],
    ['POST', '/api/browser/browsing/image/cutout'],
    ['POST', '/api/browser/browsing/image/upscale'],
    ['GET', '/api/browser/browsing/image/file'],
    ['DELETE', '/api/browser/browsing/image/file'],
  ])
    assert.equal(ruleFor(m, p).level, 'refuse', `${m} ${p}`);
});

await app.close();
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${passed} passed, ${failed} failed`);
