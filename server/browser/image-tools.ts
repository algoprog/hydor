// The image tools of the Browser's right-click menu on a picture: copy the text in it, translate that text, take its
// background out, make it larger, all on this computer (the picture tools, server/images/). The desktop app reads the
// picture with the tab's own session (its sign-ins, the page as referrer) into a folder of its own under the temp folder
// (desktop/browser.cjs pictureFile, "tool"), and the column beside the page asks these routes about that file:
//   GET    /api/browser/browsing/image/state        what is set up and downloaded (ImageToolsState)
//   POST   /api/browser/browsing/image/text         { path, lang?, hints?, via? } → ImageText: the words in the picture
//   POST   /api/browser/browsing/image/cutout       { path } → ImageMade: the picture with its background taken out
//   POST   /api/browser/browsing/image/upscale      { path, scale: 2 | 4 } → ImageMade: the picture made larger
//   GET    /api/browser/browsing/image/file?path=   a picture of the folder (the original or a result), for the column to show
//   DELETE /api/browser/browsing/image/file?path=   the picture and what was made of it go (the column closed)
// Translating the words is the existing POST /api/browser/browsing/translate, which the column calls after the person
// presses Translate. A `path` is only taken from inside that folder, by its real path; what is in it goes ten minutes
// after it was last used. No fall back to an image model through OpenRouter: cutting out and enlarging use the local tools
// only. The user's alone: agents are refused /api/browser/browsing/ (server/guide/api.ts).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { FastifyReply } from 'fastify';
import type { ImageMade, ImageText, ImageToolsState, ReadScript } from '../../shared/images.ts';
import { HttpError } from '../auth.ts';
import type { Deps } from '../features/types.ts';
import { helper, helperName, helperSees, seeingModel, type HelperAsk } from '../helper.ts';
import { cutoutPicture, keptBytes, MAX_IN, type Here } from '../images/cutout.ts';
import { OCR_PACKAGES_MB, localState, ocrInstallingNow, ocrModelsState, ocrPackagesReady, pictureHere, textHere, toolStep } from '../images/local.ts';
import { langOf, readText, type OcrHere } from '../images/ocr.ts';
import { DEFAULT_TIER, OCR_MODELS, ocrModels, SCRIPTS, recOf } from '../images/ocr-models.ts';
import { dimensions } from '../images/openrouter.ts';
import { upscalePicture } from '../images/upscale.ts';
import { pictureType } from '../pages/assets.ts';

/** Where the desktop app puts the pictures it read for these tools (a folder of its own for each, named after the picture). */
export const toolDir = () => process.env.HYDOR_BROWSER_TOOL_DIR || path.join(os.tmpdir(), 'hydor-browser-tool');
/** How long a picture stays after it was last used. */
const keepMs = () => Math.max(50, Number(process.env.HYDOR_BROWSER_TOOL_KEEP_MS) || 10 * 60_000);

/** A model that sees pictures, for Read it with <model>: its name (null when there is none) and what it writes for a question. */
export interface Seer {
  name(db: Deps['db']): string | null;
  ask(db: Deps['db'], q: HelperAsk): Promise<string>;
}

const helperSeer: Seer = {
  name: (db) => (helperSees(db) ? (seeingModel(db)?.label ?? helperName(db)) : null),
  ask: helper,
};

/** What the tools are lent: the picture tools of this computer, the text reader, and (for tests) the model that sees. */
export interface ImageTools {
  here: Here;
  text: OcrHere;
  seer?: Seer;
}

const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif' };

/** The picture file a path names: a real file two levels inside the tools' folder, or words saying it is not. Its folder's time is renewed. */
export function toolFile(p: unknown): string {
  if (typeof p !== 'string' || !p || !path.isAbsolute(p)) throw new HttpError(400, 'path: the picture the Browser read (right-click it again).');
  let real: string;
  let root: string;
  try {
    root = fs.realpathSync(toolDir());
    real = fs.realpathSync(p);
  } catch {
    throw new HttpError(404, 'That picture is gone: right-click it again.');
  }
  const rel = path.relative(root, real);
  const parts = rel.split(path.sep);
  if (rel.startsWith('..') || path.isAbsolute(rel) || parts.length !== 2) throw new HttpError(403, 'Only a picture the Browser read for these tools can be used.');
  if (!fs.statSync(real, { throwIfNoEntry: false })?.isFile()) throw new HttpError(404, 'That picture is gone: right-click it again.');
  const now = new Date();
  fs.utimesSync(path.dirname(real), now, now);
  return real;
}

/** Folders of the tools' folder that nobody has used for ten minutes go. */
export function sweepTools(now = Date.now()) {
  let names: string[] = [];
  try {
    names = fs.readdirSync(toolDir());
  } catch {
    return;
  }
  for (const n of names) {
    const d = path.join(toolDir(), n);
    const st = fs.lstatSync(d, { throwIfNoEntry: false });
    if (st && now - st.mtimeMs > keepMs()) fs.rmSync(d, { recursive: true, force: true });
  }
}

const stemOf = (file: string) => path.basename(file).replace(/\.[A-Za-z0-9]{1,5}$/, '');

/** The text recognizers' download sizes in MB (the finder's with the first). */
function sizes(): Record<ReadScript, number> {
  const m = ocrModels();
  const mb = (n: number) => Math.round(n / 1e6);
  const out = {} as Record<ReadScript, number>;
  for (const s of SCRIPTS) {
    const r = recOf(s, DEFAULT_TIER);
    out[s] = mb(r.onnx.bytes + r.dict.bytes + (s === 'latin' ? m.tiers[DEFAULT_TIER].det.bytes : 0));
  }
  return out;
}

export async function imageToolsState(d: Deps, tools: ImageTools): Promise<ImageToolsState> {
  const l = localState();
  const m = ocrModelsState();
  const seer = (tools.seer ?? helperSeer).name(d.db);
  return {
    ready: tools.here.ready(),
    canSetUp: tools.here.canSetUp(),
    ...(l.why ? { why: l.why } : {}),
    setupMb: l.sizeMb,
    installing: l.installing || ocrInstallingNow(),
    ...(toolStep() ? { step: toolStep() } : {}),
    ...(l.error ? { error: l.error } : {}),
    text: {
      packages: tools.here.ready() ? await ocrPackagesReady() : false,
      packagesMb: OCR_PACKAGES_MB,
      det: m.det[DEFAULT_TIER],
      rec: m.rec,
      mb: sizes(),
      model: OCR_MODELS.tiers[DEFAULT_TIER].label,
    },
    vision: seer ? { model: seer } : null,
    helper: helperName(d.db),
  };
}

const NOT_SET_UP = 'The picture tools on this computer are not set up: set them up first (Set up in this column).';

/** The picture sent to a model that sees images, which writes out its text (only after its own press). */
async function readWithModel(d: Deps, seer: Seer, img: Buffer, signal: AbortSignal | undefined): Promise<ImageText> {
  const model = seer.name(d.db);
  if (!model) throw new HttpError(400, 'No model here sees pictures: add one that does in Settings → Models.');
  const t0 = Date.now();
  const mime = pictureType(img) ?? 'image/png';
  const answer = await seer.ask(d.db, {
    system: 'You copy out the text in pictures. Reply with only the text, as it is written, in reading order, one line of the picture to a line of your reply. No comments, no quotes, no translation. If the picture has no text, reply with nothing.',
    prompt: 'The text in this picture:',
    images: [{ data: img.toString('base64'), mimeType: mime }],
    maxTokens: 2000,
    task: 'reading the text in a picture',
    signal,
  });
  const text = answer.trim();
  const size = dimensions(img);
  return { text, lines: text ? text.split('\n').map((t) => ({ text: t, box: [0, 0, 0, 0] as [number, number, number, number], conf: 1 })) : [], model, via: 'model', lang: 'auto', scripts: [], ms: Date.now() - t0, w: size?.w ?? 0, h: size?.h ?? 0, conf: 1, low: false };
}

/** Aborted when the column goes away while a picture is still waiting. */
function whileAsked(reply: FastifyReply): AbortSignal {
  const ac = new AbortController();
  reply.raw.on('close', () => reply.raw.writableFinished || ac.abort());
  return ac.signal;
}

const dataUrl = (b: Buffer) => `data:${pictureType(b) ?? 'image/png'};base64,${b.toString('base64')}`;
const B = (req: { body?: unknown }) => (req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {});

export function imageToolRoutes(d: Deps, tools: ImageTools = { here: pictureHere, text: textHere }) {
  const { app, db } = d;
  const timer = setInterval(() => sweepTools(), 2 * 60_000);
  timer.unref();
  app.addHook('onClose', async () => clearInterval(timer));

  const read = (p: unknown): { file: string; img: Buffer } => {
    sweepTools();
    const file = toolFile(p);
    const st = fs.statSync(file);
    if (st.size > MAX_IN) throw new HttpError(413, `That picture is over ${MAX_IN / 2 ** 20} MB: these tools take smaller ones.`);
    return { file, img: fs.readFileSync(file) };
  };

  app.get('/api/browser/browsing/image/state', async () => imageToolsState(d, tools));

  app.post('/api/browser/browsing/image/text', async (req, reply) => {
    const b = B(req);
    const { img } = read(b.path);
    const signal = whileAsked(reply);
    if (b.via === 'model') return readWithModel(d, tools.seer ?? helperSeer, img, signal);
    if (!tools.here.ready()) throw new HttpError(400, NOT_SET_UP);
    try {
      langOf(b.lang);
    } catch (e) {
      throw new HttpError(400, (e as Error).message);
    }
    const a = await readText(img, { lang: b.lang, hints: b.hints, signal }, tools.text);
    return { ...a, via: 'local' } satisfies ImageText;
  });

  app.post('/api/browser/browsing/image/cutout', async (req, reply) => {
    const { file, img } = read(B(req).path);
    if (!tools.here.ready()) throw new HttpError(400, NOT_SET_UP);
    // The local background remover only: how: 'local' never turns to an image model through OpenRouter.
    const a = await cutoutPicture(db, { src: dataUrl(img), how: 'local' } as never, whileAsked(reply), tools.here);
    const png = keptBytes(db, a.src);
    const out = path.join(path.dirname(file), `${stemOf(file)}-no-background.png`);
    fs.writeFileSync(out, png, { mode: 0o600 });
    return { path: out, w: a.w, h: a.h, model: a.model ?? 'BiRefNet-lite', ...(a.why ? { why: a.why } : {}) } satisfies ImageMade;
  });

  app.post('/api/browser/browsing/image/upscale', { bodyLimit: 1024 * 1024 }, async (req, reply) => {
    const b = B(req);
    const { file, img } = read(b.path);
    if (!tools.here.ready()) throw new HttpError(400, NOT_SET_UP);
    const size = dimensions(img);
    if (size && (size.w > 4096 || size.h > 4096)) throw new HttpError(413, `The picture is ${size.w}×${size.h}: pictures over 4,096 pixels a side are not made larger here.`);
    const r = await upscalePicture(db, { src: dataUrl(img), scale: b.scale }, whileAsked(reply), tools.here);
    const out = path.join(path.dirname(file), `${stemOf(file)}-${Number(b.scale)}x.png`);
    fs.writeFileSync(out, r.png, { mode: 0o600 });
    return { path: out, w: r.w, h: r.h, model: r.model } satisfies ImageMade;
  });

  app.get('/api/browser/browsing/image/file', async (req, reply) => {
    const file = toolFile((req.query as Record<string, unknown>).path);
    const kind = path.extname(file).slice(1).toLowerCase();
    return reply.header('cache-control', 'no-store').type(MIME[kind] ?? 'application/octet-stream').send(fs.readFileSync(file));
  });

  app.delete('/api/browser/browsing/image/file', async (req) => {
    const file = toolFile((req.query as Record<string, unknown>).path);
    fs.rmSync(path.dirname(file), { recursive: true, force: true });
    return { ok: true };
  });
}
