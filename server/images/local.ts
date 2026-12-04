// The picture tools on this computer: taking the background out of a picture (BiRefNet-lite), erasing part of one
// (LaMa) and making one larger (Real-ESRGAN, upscale.ts), free and private, and the Python that draws plots. Setting
// them up (Settings → Images, video and audio) makes a private Python environment in the data folder once (ONNX Runtime,
// NumPy, Pillow, Matplotlib, pandas, and a portable ffmpeg for computers without one: about 145 MB to download; with an
// NVIDIA GPU, ONNX Runtime's build for it with NVIDIA's CUDA and cuDNN libraries instead, about 2.1 GB); each model
// downloads the first time its tool is used (192 MB, 208 MB and 5 MB), checked by its SHA-256; a model's file the app
// no longer uses goes.
//
// A worker (picture_worker.py) runs the models one picture at a time (others wait in line), on the graphics card when
// this computer has one they can use: an NVIDIA GPU through CUDA, a Mac's (Apple silicon) through Core ML, which the
// stock ONNX Runtime has; else on the CPU (and with HYDOR_PICTURES_DEVICE=cpu). A model the graphics card fails runs on
// the CPU from then on, until the app starts again or they are set up again; when the GPU build will not install, the
// CPU one is. Each model loads only when its tool is used and unloads after a few idle minutes; the worker quits after
// a few more; nothing loads unless enough memory is free (counted as for the CPU wherever they run: a model the GPU
// fails runs on the CPU at once, and a Mac's GPU shares its memory), and when it is not the person is told how much is
// needed. Plots' Python runs apart from it, in a short-lived process of its own (runPython), with a time limit.
//   GET    /api/images/local         what is set up, downloaded and in memory (LocalToolsState)
//   POST   /api/images/local/setup   sets them up (the app asks GET again every second or so while it installs)
//   DELETE /api/images/local         removes them: the environment and the models
//   POST   /api/images/cutout        a picture with its background taken out (cutout.ts)
//   POST   /api/images/erase         a picture with part of it erased (erase.ts)
//   POST   /api/images/upscale       a picture made 2× or 4× larger, a PNG (upscale.ts)
// The agents' remove_background, erase_from_image and upscale_image (cutout.ts, erase.ts, upscale.ts) do the same with a
// session's files.
// The Browser's image tools (server/browser/image-tools.ts) also read the text in a picture here (ocrHere, with ocr.ts): two
// PP-OCR models (ocr-models.ts), and OpenCV and pyclipper, which the first reading installs into the same environment.
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { CutoutAsk, EraseAsk, LocalDevice, LocalToolsState } from '../../shared/images.ts';
import { HttpError } from '../auth.ts';
import { APP_ROOT, config } from '../config.ts';
import { kvGet, type DB } from '../db.ts';
import { which } from '../documents/tools.ts';
import type { Feature } from '../features/types.ts';
import { availableMemory, isAppleSilicon } from '../models/machine.ts';
import { hasNvidia, nvidiaLibs } from '../plugins/setup.ts';
import { cutoutPicture, MAX_PNG, removeBackgroundTool, type Here } from './cutout.ts';
import { erasePicture, eraseTool } from './erase.ts';
import { upscalePicture, upscaleTool, type Tile } from './upscale.ts';
import { setLocalTools, type PythonRun } from './hooks.ts';
import type { OcrHere } from './ocr.ts';
import { dictFile, dictFromYaml, ocrKeep, ocrModels, recName, recOf, type OcrFile, type OcrRec, type Script, type Tier } from './ocr-models.ts';
import { dimensions } from './openrouter.ts';

export type ToolName = 'cutout' | 'erase' | 'upscale';
const TOOL_NAMES: ToolName[] = ['cutout', 'erase', 'upscale'];

const WIN = process.platform === 'win32';
const dir = () => path.join(config.dataDir, 'pictures');
const venv = () => path.join(dir(), 'venv');
const modelsDir = () => path.join(dir(), 'models');
/** What Core ML compiles of each model, in a folder per model (by its SHA-256), so it compiles once. */
const coremlDir = () => path.join(dir(), 'coreml');
const jobsDir = () => path.join(dir(), 'jobs');
/** The Python that runs the worker: one given (HYDOR_PICTURES_PYTHON, with these packages), else the private one. */
const python = () => process.env.HYDOR_PICTURES_PYTHON || path.join(venv(), ...(WIN ? ['Scripts', 'python.exe'] : ['bin', 'python']));
const REST = ['numpy>=1.26', 'pillow>=10.1', 'matplotlib>=3.8', 'pandas>=2.0', 'imageio-ffmpeg>=0.5'];
/** ONNX Runtime for the CPU; on a Mac it has Core ML too, for the GPU there. */
const CPU_LIST = ['onnxruntime>=1.20', ...REST];
/**
 * With an NVIDIA GPU: ONNX Runtime's build for it, with NVIDIA's CUDA and cuDNN libraries from pip. Its CUDA 12 builds
 * (1.21 to 1.26: from 1.27 they are CUDA 13's), which work with every driver from 525 (2022) on and with the older cards
 * CUDA 13 left out; ONNX Runtime finds the libraries itself (preload_dlls).
 */
const GPU_LIST = ['onnxruntime-gpu[cuda,cudnn]>=1.21,<1.27', ...REST];
const CPU_PACKAGES = CPU_LIST.join(' ');
/** What setting up downloads, in MB (measured for Linux: 146 MB of wheels, 68 MB of them ffmpeg's; about 410 MB once installed). */
const SETUP_MB = 145;
/** With the GPU build (measured for Linux: 2,099 MB of wheels, cuDNN's 717 MB and cuBLAS's 581; about 3.4 GB once installed; Windows' about 1.95 GB). */
const GPU_SETUP_MB = 2100;
/** Free disk needed to set up: the environment and the models, with room to spare (and with the GPU build, pip's copy of what it downloaded). */
const DISK_MB = 1300;
const GPU_DISK_MB = 6144;

let appleForTests: boolean | null = null;
const apple = () => appleForTests ?? isAppleSilicon();
/** ONNX Runtime's GPU build is wanted here: an NVIDIA GPU, and the models not kept to the CPU (HYDOR_PICTURES_DEVICE=cpu). */
const wantGpu = () => process.env.HYDOR_PICTURES_DEVICE !== 'cpu' && !apple() && hasNvidia();
/** What the environment should hold here: another list means setting it up again. */
const packageList = () => (wantGpu() ? GPU_LIST : CPU_LIST);
const marker = () => readText(path.join(venv(), '.packages'));
/** Why the GPU build would not install, when it would not (the CPU one was installed instead). */
const gpuBuildFailed = () => readText(path.join(venv(), '.gpu-failed'));
const mbWords = (mb: number) => (mb >= 1000 ? `${(mb / 1000).toFixed(1)} GB` : `${mb} MB`);
const HF = () => (process.env.HF_ENDPOINT || 'https://huggingface.co').replace(/\/+$/, '');

export interface ModelInfo {
  /** Where it is kept, in the models folder. */
  file: string;
  url: string;
  bytes: number;
  sha256: string;
  /** What it is, as people read it ("the background remover"), and its own name. */
  label: string;
  name: string;
  /** Memory it takes once loaded, and at most while it works on a picture besides, in MB (measured on a CPU with 4 threads). */
  loadMb: number;
  runMb: number;
  /** Memory each pixel of the picture takes while it is worked on, in bytes (the picture, its mask and their copies). */
  perPixel: number;
}

// Pinned to the repositories' commits, so the files are the ones checked by their SHA-256.
const MODELS_AT: Record<ToolName, ModelInfo> = {
  cutout: {
    // BiRefNet-lite (MIT) exported at 512 × 512: about a quarter of the memory of the 1024 one (whose deformable
    // convolutions, exported as plain operations, held several 784 MB tensors at once: 6 GB to cut a picture out).
    file: 'birefnet-lite-512.onnx',
    url: '/shozebDev/birefnet-lite-512-onnx/resolve/a1ef059c89d8982b4b5f801915024d8e2d55ea87/onnx/model.onnx',
    bytes: 191_856_366,
    sha256: '23215a457640f57e4852f6fc9fd1f21761b29793b9970d09cd9f0d8e15309bcd',
    label: 'the background remover',
    name: 'BiRefNet-lite',
    // Measured: about 400 MB once loaded, 1.9 GB at most while it works on a picture.
    loadMb: 420,
    runMb: 1600,
    perPixel: 24,
  },
  erase: {
    file: 'lama.onnx',
    url: '/Carve/LaMa-ONNX/resolve/c3c0c9e468934d62e79c329e35d82dd09ff8c444/lama_fp32.onnx',
    bytes: 208_044_816,
    sha256: '1faef5301d78db7dda502fe59966957ec4b79dd64e16f03ed96913c7a4eb68d6',
    label: 'the eraser',
    name: 'LaMa',
    loadMb: 350,
    runMb: 650,
    perPixel: 16,
  },
  upscale: {
    // Real-ESRGAN's general model (realesr-general-x4v3, BSD-3: SRVGGNetCompact, 1.2 million parameters), the official
    // weights exported to ONNX with any height and width (scripts/convert_realesrgan.py in its repository).
    file: 'realesr-general-x4v3.onnx',
    url: '/vlad-grig/realesr-general-x4v3-onnx/resolve/0e95d93e454cf6b5de9bdf5a1c9e7ec340d38231/onnx/model.onnx',
    bytes: 4_866_420,
    sha256: '7b10e80021ec3e0ff35017ae5022791879d93a799b2e201e1010a37510202266',
    label: 'the upscaler',
    name: 'Real-ESRGAN',
    // Measured: about 170 MB at most for a tile of 256 pixels on 4 threads; then the result itself, a pixel at a time
    // (asked with the result's pixels: its RGB and alpha, and Pillow's copy as it is saved).
    loadMb: 40,
    runMb: 260,
    perPixel: 10,
  },
};
let models: Record<ToolName, ModelInfo> = MODELS_AT;
const modelUrl = (m: { url: string }) => (/^https?:/.test(m.url) ? m.url : HF() + m.url);
const modelPath = (t: ToolName) => path.join(modelsDir(), models[t].file);

/** The files of models no longer used (an earlier version's, a download of one never finished) go, so nothing is left behind. */
function sweepModels() {
  const keep = new Set([...Object.values(models).flatMap((m) => [m.file, `${m.file}.part`]), ...ocrKeep()]);
  let names: string[] = [];
  try {
    names = fs.readdirSync(modelsDir());
  } catch {
    return;
  }
  for (const n of names) if (!keep.has(n)) fs.rmSync(path.join(modelsDir(), n), { recursive: true, force: true });
  const compiled = new Set(Object.values(models).map((m) => m.sha256.slice(0, 16)));
  let kept: string[] = [];
  try {
    kept = fs.readdirSync(coremlDir());
  } catch {}
  for (const n of kept) if (!compiled.has(n)) fs.rmSync(path.join(coremlDir(), n), { recursive: true, force: true });
}
/** Memory kept free beside what a job needs, in MB. */
const SPARE_MB = 256;

const ms = (name: string, fallback: number) => Math.max(10, Number(process.env[name]) || fallback);
/** A model unloads after this long unused; the worker quits after this long without a job. */
const modelIdleMs = () => ms('HYDOR_PICTURES_MODEL_IDLE_MS', 3 * 60_000);
const workerIdleMs = () => ms('HYDOR_PICTURES_WORKER_IDLE_MS', 5 * 60_000);
/** How many pictures may wait in line behind the one being worked on. */
const MAX_WAITING = 8;

const WHAT: Record<ToolName, { doing: string; verb: string }> = {
  cutout: { doing: 'Taking the background out', verb: 'take the background out' },
  erase: { doing: 'Erasing', verb: 'erase part of a picture' },
  upscale: { doing: 'Making it larger', verb: 'make the picture larger' },
};

function readText(f: string): string | null {
  try {
    return fs.readFileSync(f, 'utf8');
  } catch {
    return null;
  }
}

/** Set up as this computer wants: its list of packages, or the CPU's where the GPU build would not install. */
function envReady(): boolean {
  if (process.env.HYDOR_PICTURES_PYTHON) return fs.existsSync(python());
  if (!fs.existsSync(python())) return false;
  const m = marker();
  return m === packageList().join(' ') || (wantGpu() && m === CPU_PACKAGES && gpuBuildFailed() != null);
}

/**
 * Where the models run: on an NVIDIA GPU with the GPU build (or once it is set up), on a Mac's GPU through Core ML, else on
 * the CPU. A Python of one's own (HYDOR_PICTURES_PYTHON) is tried on the graphics card too: the worker says when it cannot.
 */
function device(): LocalDevice {
  if (process.env.HYDOR_PICTURES_DEVICE === 'cpu') return 'cpu';
  if (apple()) return 'coreml';
  if (!wantGpu()) return 'cpu';
  return !process.env.HYDOR_PICTURES_PYTHON && envReady() && marker() === CPU_PACKAGES ? 'cpu' : 'cuda';
}

/** Models the graphics card failed (from the worker's answers), with why: they run on the CPU until the app starts again or the tools are set up again. */
let gpuFailed: Partial<Record<ToolName, string>> = {};
const modelReady = (t: ToolName) => fs.statSync(modelPath(t), { throwIfNoEntry: false })?.size === models[t].bytes;
const gb = (mb: number) => (mb / 1024).toFixed(1);

function freeDiskMb(p: string): number {
  try {
    const s = fs.statfsSync(p);
    return (s.bavail * s.bsize) / 2 ** 20;
  } catch {
    return Infinity;
  }
}

let freeForTests: (() => number) | null = null;
/** Free memory in MB (on a Mac counting what the system gives back at once, as Activity Monitor does). */
async function freeMb(): Promise<number> {
  if (freeForTests) return freeForTests();
  return (await availableMemory()) / 2 ** 20;
}

// ---- what this computer can do ------------------------------------------------------------------------------

let probe: { at: number; canInstall: boolean; why?: string } | null = null;
let probing: Promise<void> | null = null;

const systemPython = () => (WIN ? (which('python') ?? which('py')) : which('python3'));
const findUv = () => which('uv', [path.join(os.homedir(), '.local/bin/uv'), path.join(os.homedir(), '.cargo/bin/uv')]);
const NO_PYTHON = WIN
  ? 'Setting them up needs Python 3.10 or newer on this computer (python.org, or: winget install Python.Python.3.12), or uv.'
  : 'Setting them up needs Python 3.10 or newer on this computer (Debian/Ubuntu: sudo apt install python3 python3-venv), or uv.';

function run(cmd: string, args: string[], o: { timeoutMs?: number; env?: NodeJS.ProcessEnv } = {}): Promise<{ code: number | null; out: string }> {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: o.timeoutMs ?? 20_000, env: o.env ?? process.env, windowsHide: true, maxBuffer: 1024 * 1024 }, (err, stdout, stderr) =>
      resolve({ code: err ? (typeof (err as any).code === 'number' ? (err as any).code : null) : 0, out: `${stdout}\n${stderr}`.trim() }),
    );
  });
}

/** Whether the set-up can run here: uv, or a Python 3.10+ with its venv module. Checked again every few minutes. */
function refreshProbe() {
  if (probing) return;
  probing = (async () => {
    if (findUv()) return void (probe = { at: Date.now(), canInstall: true });
    const sys = systemPython();
    if (!sys) return void (probe = { at: Date.now(), canInstall: false, why: NO_PYTHON });
    const r = await run(sys, ['-c', 'import sys, venv, ensurepip; sys.exit(0 if sys.version_info >= (3, 10) else 3)']);
    if (r.code === 0) probe = { at: Date.now(), canInstall: true };
    else if (r.code === 3) probe = { at: Date.now(), canInstall: false, why: `The Python on this computer is older than 3.10. ${NO_PYTHON}` };
    else probe = { at: Date.now(), canInstall: false, why: WIN ? NO_PYTHON : 'Python’s venv module is missing on this computer (Debian/Ubuntu: sudo apt install python3-venv), or install uv.' };
  })().finally(() => (probing = null));
}

function installable(): { canInstall: boolean; why?: string } {
  if (!probe || Date.now() - probe.at > 5 * 60_000) refreshProbe();
  if (probe) return probe;
  // Until the check answers: whether there is anything to set up with at all.
  return findUv() || systemPython() ? { canInstall: true } : { canInstall: false, why: NO_PYTHON };
}

// ---- setting up and removing --------------------------------------------------------------------------------

let settingUp: Promise<void> | null = null;
let setupStep: string | undefined;
let jobStep: string | undefined;
let lastError: string | undefined;
/** Aborted when the tools are removed: downloads and jobs under way stop. */
let life = new AbortController();

function install(cmd: string, args: string[], label: string): Promise<void> {
  return new Promise((resolve, reject) => {
    setupStep = label;
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PIP_DISABLE_PIP_VERSION_CHECK: '1' }, windowsHide: true });
    const tail: string[] = [];
    const take = (b: Buffer) => {
      for (const l of b.toString().split('\n')) if (l.trim()) tail.push(l.trim().slice(0, 300));
      tail.splice(0, Math.max(0, tail.length - 8));
    };
    p.stdout!.on('data', take);
    p.stderr!.on('data', take);
    const late = setTimeout(() => p.kill('SIGKILL'), 20 * 60_000);
    const stop = () => p.kill('SIGKILL');
    life.signal.addEventListener('abort', stop, { once: true });
    p.on('error', (e) => (clearTimeout(late), reject(e)));
    p.on('exit', (code) => {
      clearTimeout(late);
      life.signal.removeEventListener('abort', stop);
      if (code === 0) resolve();
      else reject(new Error(`${label} failed${tail.length ? `: ${tail.slice(-3).join(' ')}` : ''}`));
    });
  });
}

/**
 * Makes the private environment (once; again when the list of packages changes): with an NVIDIA GPU, ONNX Runtime's GPU
 * build, and when that will not install (no build for this computer, say), the CPU's, noting why.
 */
export function setupLocal(): Promise<void> {
  if (settingUp) return settingUp;
  lastError = undefined;
  const removed = life.signal;
  settingUp = (async () => {
    setupStep = 'Getting ready';
    try {
      fs.mkdirSync(dir(), { recursive: true });
      const gpu = wantGpu();
      const need = gpu ? GPU_DISK_MB : DISK_MB;
      const disk = freeDiskMb(dir());
      if (disk < need) throw new Error(`Not enough disk space: ${gb(disk)} GB free, and the picture tools need about ${gb(need)} GB (the environment and the two models).`);
      const uv = findUv();
      const cpuLabel = `Installing ONNX Runtime, NumPy, Pillow, Matplotlib, pandas and ffmpeg (about ${SETUP_MB} MB)`;
      const label = gpu ? `Installing ONNX Runtime for the NVIDIA GPU (with CUDA and cuDNN), NumPy, Pillow, Matplotlib, pandas and ffmpeg (about ${mbWords(GPU_SETUP_MB)})` : cpuLabel;
      const pip = (list: string[], what: string) => (uv ? install(uv, ['pip', 'install', '--quiet', '--python', python(), ...list], what) : install(python(), ['-m', 'pip', 'install', '--quiet', ...list], what));
      if (uv) {
        if (!fs.existsSync(python())) await install(uv, ['venv', '--quiet', '--python', '>=3.10,<3.15', venv()], 'Making a private Python environment');
      } else {
        const sys = systemPython();
        if (!sys) throw new Error(NO_PYTHON);
        if (!fs.existsSync(python())) await install(sys, ['-c', 'import sys, venv, ensurepip; sys.exit(0 if sys.version_info >= (3, 10) else 1)'], 'Checking Python (3.10 or newer)');
        if (!fs.existsSync(python())) await install(sys, ['-m', 'venv', venv()], 'Making a private Python environment');
      }
      // The other build of ONNX Runtime goes first: both are the same module, and one over the other leaves a mix of the two.
      const before = marker();
      if (before != null && before.startsWith('onnxruntime-gpu') !== gpu) {
        const both = ['onnxruntime', 'onnxruntime-gpu'];
        await (uv ? install(uv, ['pip', 'uninstall', '--quiet', '--python', python(), ...both], 'Taking the other ONNX Runtime away') : install(python(), ['-m', 'pip', 'uninstall', '--quiet', '-y', ...both], 'Taking the other ONNX Runtime away'));
      }
      fs.rmSync(path.join(venv(), '.gpu-failed'), { force: true });
      let list = gpu ? GPU_LIST : CPU_LIST;
      try {
        await pip(list, label);
      } catch (e) {
        if (!gpu || removed.aborted) throw e;
        // No GPU build for this computer (or it would not come): the CPU's, and the state says why.
        list = CPU_LIST;
        await pip(list, cpuLabel);
        fs.writeFileSync(path.join(venv(), '.gpu-failed'), (e as Error).message.slice(0, 600));
      }
      fs.writeFileSync(path.join(venv(), '.packages'), list.join(' '));
      gpuFailed = {};
      probe = null;
    } catch (e) {
      lastError = removed.aborted ? undefined : (e as Error).message;
    } finally {
      setupStep = undefined;
    }
  })().finally(() => {
    settingUp = null;
  });
  return settingUp;
}

/** Removes the environment and the models (stopping what runs). */
export async function removeLocal(): Promise<void> {
  life.abort();
  life = new AbortController();
  stopWorker('The picture tools were removed');
  if (settingUp) await settingUp.catch(() => {});
  if (process.env.HYDOR_PICTURES_PYTHON) {
    for (const d of [modelsDir(), coremlDir(), jobsDir()]) fs.rmSync(d, { recursive: true, force: true });
  } else fs.rmSync(dir(), { recursive: true, force: true });
  lastError = undefined;
  jobStep = undefined;
  gpuFailed = {};
}

// ---- the models ---------------------------------------------------------------------------------------------

const IDLE_DOWNLOAD_MS = 60_000;

/** Downloads a model to a temporary name, going on from where an earlier one stopped; kept under its own name only once its SHA-256 matches. */
const download = (t: ToolName) => fetchModel(models[t], modelPath(t), models[t].label);

/** Any pinned file, kept under `final` once its size and SHA-256 are right (what a model is, and a recognizer's character list). */
async function fetchModel(m: { url: string; bytes: number; sha256: string }, final: string, label: string): Promise<void> {
  const part = `${final}.part`;
  fs.mkdirSync(modelsDir(), { recursive: true });
  sweepModels();
  let start = fs.statSync(part, { throwIfNoEntry: false })?.size ?? 0;
  if (start > m.bytes) (fs.rmSync(part, { force: true }), (start = 0));
  const disk = freeDiskMb(modelsDir());
  if (disk < (m.bytes - start) / 2 ** 20 + 64) throw new HttpError(507, `Not enough disk space to download ${label}: it needs ${Math.round(m.bytes / 1e6)} MB, and ${Math.round((disk * 2 ** 20) / 1e6)} MB is free.`);
  const idle = new AbortController();
  let timer = setTimeout(() => idle.abort(), IDLE_DOWNLOAD_MS);
  const removed = life.signal;
  const signal = AbortSignal.any([idle.signal, removed]);
  const total = Math.round(m.bytes / 1e6);
  const say = (done: number) => (jobStep = `Downloading ${label} (${total} MB, once): ${Math.floor((done / m.bytes) * 100)}%`);
  say(start);
  try {
    let r = await fetch(modelUrl(m), { headers: start ? { range: `bytes=${start}-` } : {}, signal });
    if (start && r.status === 416) {
      // What was kept cannot be gone on from: from the start again.
      await r.body?.cancel().catch(() => {});
      fs.rmSync(part, { force: true });
      start = 0;
      r = await fetch(modelUrl(m), { signal });
    }
    if (!r.ok || !r.body) throw new Error(`the server answered ${r.status}`);
    if (start && r.status !== 206) start = 0;
    const hash = crypto.createHash('sha256');
    if (start) for await (const b of fs.createReadStream(part, { end: start - 1 })) hash.update(b as Buffer);
    let done = start;
    const count = new Transform({
      transform(chunk: Buffer, _enc, cb) {
        hash.update(chunk);
        done += chunk.length;
        say(done);
        clearTimeout(timer);
        timer = setTimeout(() => idle.abort(), IDLE_DOWNLOAD_MS);
        cb(null, chunk);
      },
    });
    await pipeline(Readable.fromWeb(r.body as any), count, fs.createWriteStream(part, { flags: start ? 'a' : 'w' }), { signal });
    const sha = hash.digest('hex');
    if (done !== m.bytes || sha !== m.sha256) {
      fs.rmSync(part, { force: true });
      throw new HttpError(502, `The download of ${label} came out damaged (it did not match its checksum), so it was thrown away. Try again.`);
    }
    fs.renameSync(part, final);
  } catch (e) {
    if (e instanceof HttpError) throw e;
    if (removed.aborted) throw new HttpError(409, 'The picture tools were removed.');
    const why = idle.signal.aborted ? 'nothing came for a minute' : (e as Error).message;
    throw new HttpError(502, `The download of ${label} stopped (${why}). Try again: it goes on from where it stopped.`);
  } finally {
    clearTimeout(timer);
  }
}

// ---- the worker ---------------------------------------------------------------------------------------------

const WORKER_SCRIPT = path.join(APP_ROOT, 'server/images/picture_worker.py');
let workerScript = WORKER_SCRIPT;

interface Answer {
  ok?: boolean;
  small?: unknown;
  error?: string;
  memory?: boolean;
  w?: number;
  h?: number;
  scaled?: boolean;
  loaded?: string[];
  /** Text read from a picture (ocr). */
  lines?: { text: string; box: number[][]; conf: number }[];
  /** Where this job's model ran, and why the graphics card failed it, when it did (it runs on the CPU from then on). */
  device?: LocalDevice;
  fell_back?: string;
  rss?: number;
  peak?: number;
  ms?: number;
  /** A job in parts (an upscale's tiles): how many are done, of how many. */
  done?: number;
  of?: number;
}

interface Pending {
  resolve(a: Answer): void;
  reject(e: Error): void;
  what?: ToolName;
}

interface Worker {
  proc: ChildProcess;
  ready: Promise<void>;
  pending: Map<number, Pending>;
  seq: number;
  loaded: string[];
  /** Where it was told to run the models. */
  device: LocalDevice;
  /** The most memory it has held, in MB, as it says. */
  peak?: number;
  idle?: NodeJS.Timeout;
  unload: Record<string, NodeJS.Timeout>;
  /** When each model last worked on a picture. */
  used: Record<string, number>;
  stderr: string[];
  gone: boolean;
}

let worker: Worker | null = null;

function workerEnv(dev: LocalDevice): NodeJS.ProcessEnv {
  const keep = ['PATH', 'HOME', 'USER', 'LANG', 'LC_ALL', 'TMPDIR', 'SystemRoot', 'SYSTEMROOT', 'windir', 'HYDOR_PICTURES_THREADS'];
  const env: NodeJS.ProcessEnv = Object.fromEntries(keep.filter((k) => process.env[k] != null).map((k) => [k, process.env[k]]));
  // On the CPU, at most 4 threads (ONNX Runtime's are set by the worker; these are for NumPy's and OpenMP's).
  const threads = String(Math.max(1, Math.min(4, Number(process.env.HYDOR_PICTURES_THREADS) || os.cpus().length || 2)));
  Object.assign(env, { HYDOR_PICTURES_DEVICE: dev, OMP_NUM_THREADS: threads, OPENBLAS_NUM_THREADS: threads, MKL_NUM_THREADS: threads });
  if (dev !== 'cuda') env.CUDA_VISIBLE_DEVICES = '';
  else {
    // The GPUs the app was given, when it was given some; CUDA's libraries from the environment's NVIDIA packages
    // (ONNX Runtime also loads them itself).
    if (process.env.CUDA_VISIBLE_DEVICES != null) env.CUDA_VISIBLE_DEVICES = process.env.CUDA_VISIBLE_DEVICES;
    const libs = process.platform === 'linux' && !process.env.HYDOR_PICTURES_PYTHON ? nvidiaLibs(venv()) : [];
    if (libs.length) env.LD_LIBRARY_PATH = [...libs, process.env.LD_LIBRARY_PATH ?? ''].filter(Boolean).join(path.delimiter);
  }
  return env;
}

function startWorker(): Worker {
  fs.rmSync(jobsDir(), { recursive: true, force: true });
  const dev = device();
  const proc = spawn(python(), ['-I', '-B', '-u', workerScript], { stdio: ['pipe', 'pipe', 'pipe'], env: workerEnv(dev), windowsHide: true });
  let ready!: () => void;
  let failed!: (e: Error) => void;
  const w: Worker = { proc, ready: new Promise<void>((res, rej) => ((ready = res), (failed = rej))), pending: new Map(), seq: 0, loaded: [], device: dev, unload: {}, used: {}, stderr: [], gone: false };
  w.ready.catch(() => {});
  // Writing to a worker that has just gone fails; its exit says why.
  proc.stdin!.on('error', () => {});
  const giveUp = setTimeout(() => (failed(new Error('The picture tools took too long to start')), endWorker(w, 'SIGKILL')), 60_000);
  proc.stderr!.on('data', (b: Buffer) => {
    for (const l of b.toString().split('\n')) if (l.trim()) w.stderr.push(l.trim().slice(0, 300));
    w.stderr.splice(0, Math.max(0, w.stderr.length - 20));
  });
  readline.createInterface({ input: proc.stdout! }).on('line', (line) => {
    let m: any;
    try {
      m = JSON.parse(line);
    } catch {
      return;
    }
    if (m.ready) {
      clearTimeout(giveUp);
      return ready();
    }
    if (Array.isArray(m.loaded)) w.loaded = m.loaded;
    if (typeof m.peak === 'number') w.peak = Math.max(w.peak ?? 0, m.peak);
    const p = m.id != null ? w.pending.get(m.id) : undefined;
    if (!p) return;
    if (m.status === 'loading' && p.what) jobStep = `Loading ${models[p.what].label}`;
    else if (m.status === 'working' && p.what && typeof m.done === 'number' && m.of > 1) jobStep = `${WHAT[p.what].doing} on this computer: ${Math.floor((m.done / m.of) * 100)}%`;
    else if (m.status === 'working' && p.what) jobStep = `${WHAT[p.what].doing} on this computer`;
    else if (!m.status) {
      w.pending.delete(m.id);
      p.resolve(m);
    }
  });
  proc.on('error', (e) => {
    clearTimeout(giveUp);
    const why = `The picture tools could not start (${e.message}). Removing them and setting them up again may help.`;
    failed(new Error(why));
    lost(w, why);
  });
  proc.on('exit', (code, signal) => {
    clearTimeout(giveUp);
    const why = signal === 'SIGKILL' && !w.gone ? 'The picture tools stopped: this computer ran out of memory for them.' : `The picture tools stopped (${signal ?? `exit ${code}`})${w.stderr.length ? `: ${w.stderr.slice(-2).join(' ')}` : ''}`;
    failed(new Error(why));
    lost(w, w.gone ? 'The picture tools were stopped.' : why);
  });
  return w;
}

/** The worker went: what it was doing fails. */
function lost(w: Worker, why: string) {
  w.gone = true;
  for (const p of w.pending.values()) p.reject(new Error(why));
  w.pending.clear();
  clearTimeout(w.idle);
  for (const t of Object.values(w.unload)) clearTimeout(t);
  w.loaded = [];
  if (worker === w) worker = null;
}

function endWorker(w: Worker, signal: NodeJS.Signals | 'stdin') {
  w.gone = true;
  if (signal === 'stdin') {
    // Asked to end: its input closes and it quits; if it does not, it is made to.
    w.proc.stdin?.end();
    setTimeout(() => w.proc.exitCode === null && w.proc.kill('SIGKILL'), 5000).unref();
  } else
    try {
      w.proc.kill(signal);
    } catch {}
  if (worker === w) worker = null;
}

function stopWorker(why: string) {
  const w = worker;
  if (!w) return;
  lost(w, why);
  endWorker(w, 'SIGTERM');
}

function send(w: Worker, req: Record<string, unknown>, what: ToolName | undefined, timeoutMs: number): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const id = ++w.seq;
    const timer = setTimeout(() => {
      w.pending.delete(id);
      reject(new HttpError(504, 'It took too long on this computer, so it was stopped.'));
      // Whatever it was stuck on goes with it.
      lost(w, 'The picture tools were stopped: a picture took too long.');
      endWorker(w, 'SIGKILL');
    }, timeoutMs);
    w.pending.set(id, { resolve: (a) => (clearTimeout(timer), resolve(a)), reject: (e) => (clearTimeout(timer), reject(e)), what });
    w.proc.stdin!.write(JSON.stringify({ id, ...req }) + '\n');
  });
}

/** A model unloads once it has had nothing to do for a few minutes (waiting its turn behind a job, and asking again then). */
function unloadLater(w: Worker, t: string) {
  clearTimeout(w.unload[t]);
  w.unload[t] = setTimeout(
    () =>
      void inLine(async () => {
        if (w !== worker || w.gone || !w.loaded.includes(t)) return;
        const since = Date.now() - (w.used[t] ?? 0);
        if (since < modelIdleMs() - 20) return unloadLater(w, t);
        await send(w, { op: 'unload', what: t }, undefined, 60_000);
      }).catch(() => {}),
    Math.max(10, modelIdleMs() - (Date.now() - (w.used[t] ?? 0))),
  );
  w.unload[t]!.unref?.();
}

/** The worker quits once it has had no job for a few minutes. */
function quitLater(w: Worker) {
  clearTimeout(w.idle);
  w.idle = setTimeout(() => {
    if (busy) return quitLater(w);
    lost(w, 'The picture tools stopped after a while with nothing to do.');
    endWorker(w, 'stdin');
  }, workerIdleMs());
  w.idle.unref?.();
}

/** After a job: the model it used unloads after a few idle minutes, the worker quits after a few more. */
function idleLater(w: Worker, ...used: string[]) {
  for (const u of used) w.used[u] = Date.now();
  for (const t of w.loaded) if (used.includes(t) || !w.unload[t]) unloadLater(w, t);
  quitLater(w);
}

// ---- jobs, one at a time ------------------------------------------------------------------------------------

let line: Promise<unknown> = Promise.resolve();
let waiting = 0;
let busy = false;

const aborted = () => Object.assign(new Error('Stopped'), { name: 'AbortError' });

function inLine<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  if (waiting >= MAX_WAITING) return Promise.reject(new HttpError(429, 'The picture tools are busy with other pictures: try again in a minute.'));
  waiting++;
  const job = line.then(async () => {
    waiting--;
    if (signal?.aborted) throw aborted();
    busy = true;
    try {
      return await fn();
    } finally {
      busy = false;
    }
  });
  line = job.catch(() => {});
  return job;
}

/** A mask made small: one byte a pixel (0 to 255), row after row. */
export interface Small {
  data: Uint8Array;
  w: number;
  h: number;
}

export interface MadeHere {
  png: Buffer;
  w: number;
  h: number;
  /** Made smaller to stay under the size asked. */
  scaled: boolean;
  /** The model's name (BiRefNet-lite, LaMa). */
  model: string;
  /** A cutout's mask, at most 512 pixels across: how sure it was can be judged from it (cutout.ts). */
  small?: Small;
}

/** A hole to fill, as the worker measured it: its share of the picture, how detailed things are around it, and itself at most 256 pixels across. */
export interface HoleHere {
  area: number;
  detail: number;
  hole: Small;
}

type Where = { mask: Buffer } | { boxes: { x: number; y: number; w: number; h: number }[] };

/** Enough memory for the job (the other model unloaded first if that makes room), or words saying how much it needs. */
async function roomFor(t: ToolName, pixels: number): Promise<void> {
  const m = models[t];
  const need = () => (worker?.loaded.includes(t) ? 0 : m.loadMb) + m.runMb + (pixels * m.perPixel) / 2 ** 20 + SPARE_MB;
  let free = await freeMb();
  if (free >= need()) return;
  const other = worker?.loaded.find((x) => x !== t);
  if (worker && other) {
    await send(worker, { op: 'unload', what: other }, undefined, 60_000).catch(() => {});
    await new Promise((r) => setTimeout(r, 200));
    free = await freeMb();
    if (free >= need()) return;
  }
  throw new HttpError(503, `There is not enough free memory to ${WHAT[t].verb} on this computer now: it needs about ${gb(need())} GB free, and ${gb(free)} GB is. Close some programs and try again, or do it through OpenRouter instead.`);
}

const NOT_SET_UP = 'The picture tools on this computer are not set up: set them up in Settings → Images, video and audio.';

/**
 * A job for the worker, in line behind the others: `before` (downloads, memory) first, then the worker started when it
 * is not running, and a folder of the job's own with the picture (and mask) in it as files, gone once it is done.
 */
function inWorker<T>(files: { input: Buffer; mask?: Buffer }, o: { signal?: AbortSignal; before?: () => Promise<void> }, fn: (w: Worker, job: string, input: string, mask?: string) => Promise<T>): Promise<T> {
  if (!envReady()) return Promise.reject(new HttpError(400, NOT_SET_UP));
  const size = dimensions(files.input);
  if (size && size.w * size.h > 50_000_000) return Promise.reject(new HttpError(413, `The picture is ${size.w}×${size.h}: over 50 megapixels, too large to work on here. Make it smaller first.`));
  return inLine(async () => {
    lastError = undefined;
    try {
      // Removed while this waited in line.
      if (!envReady()) throw new HttpError(400, NOT_SET_UP);
      await o.before?.();
      if (o.signal?.aborted) throw aborted();
      const w = worker && !worker.gone ? worker : (worker = startWorker());
      await w.ready;
      const job = path.join(jobsDir(), crypto.randomBytes(8).toString('hex'));
      fs.mkdirSync(job, { recursive: true });
      try {
        const input = path.join(job, 'in');
        fs.writeFileSync(input, files.input);
        const mask = files.mask ? path.join(job, 'mask.png') : undefined;
        if (mask) fs.writeFileSync(mask, files.mask!);
        return await fn(w, job, input, mask);
      } finally {
        fs.rmSync(job, { recursive: true, force: true });
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') lastError = (e as Error).message;
      throw e;
    } finally {
      jobStep = undefined;
    }
  }, o.signal);
}

/** A mask the worker made small, read from its file; null when it is not what it said. */
function readSmall(file: string, dims: unknown): Small | null {
  if (!Array.isArray(dims) || dims.length !== 2) return null;
  const [w, h] = dims.map(Number);
  const data = fs.existsSync(file) ? new Uint8Array(fs.readFileSync(file)) : null;
  return data && w > 0 && h > 0 && data.length === w * h ? { data, w, h } : null;
}

/** One picture through a model in the worker: the PNG back. */
function work(t: ToolName, files: { input: Buffer; mask?: Buffer }, o: { boxes?: number[][]; maxBytes?: number; signal?: AbortSignal; scale?: number; tiles?: Tile[] }): Promise<MadeHere> {
  const size = dimensions(files.input);
  // An upscale's memory goes with the picture it makes.
  const pixels = (size ? size.w * size.h : 12_000_000) * (o.scale ?? 1) ** 2;
  const before = async () => {
    if (!modelReady(t)) {
      // Not a long download for nothing: the memory first, and again once it is here.
      await roomFor(t, pixels);
      await download(t);
    }
    if (o.signal?.aborted) throw aborted();
    await roomFor(t, pixels);
  };
  return inWorker(files, { signal: o.signal, before }, async (w, job, input, mask) => {
    const output = path.join(job, 'out.png');
    const small = t === 'cutout' ? path.join(job, 'small.bin') : undefined;
    jobStep = w.loaded.includes(t) ? `${WHAT[t].doing} on this computer` : `Loading ${models[t].label}`;
    // A model the graphics card failed stays on the CPU; Core ML keeps what it compiles for each model (by its SHA-256).
    const where = { ...(gpuFailed[t] ? { device: 'cpu' } : {}), ...(w.device === 'coreml' ? { cache: path.join(coremlDir(), models[t].sha256.slice(0, 16)) } : {}) };
    const a = await send(
      w,
      {
        op: t,
        model: modelPath(t),
        input,
        output,
        ...where,
        ...(mask ? { mask } : {}),
        ...(o.boxes ? { boxes: o.boxes } : {}),
        ...(o.maxBytes ? { max_bytes: o.maxBytes } : {}),
        ...(small ? { small } : {}),
        ...(o.scale ? { scale: o.scale, tiles: (o.tiles ?? []).map((x) => [x.x, x.y, x.w, x.h, x.px, x.py, x.pw, x.ph]) } : {}),
      },
      t,
      t === 'upscale' ? 15 * 60_000 : t === 'cutout' ? 5 * 60_000 : 3 * 60_000,
    ).catch((e: Error) => {
      // Too long on the graphics card (Core ML compiling it the first time, a card that hangs): the CPU next time.
      if (e instanceof HttpError && e.status === 504 && w.device !== 'cpu' && !gpuFailed[t]) gpuFailed[t] = `on ${w.device}: it took too long`;
      throw e;
    });
    if (a.fell_back && w.device !== 'cpu' && !gpuFailed[t]) {
      gpuFailed[t] = a.fell_back.slice(0, 400);
      console.warn(`[pictures] ${models[t].name} runs on the CPU from now on: ${gpuFailed[t]}`);
    }
    if (!w.gone) idleLater(w, t);
    if (a.error) throw new HttpError(a.memory ? 503 : 400, a.memory ? `${a.error} Close some programs and try again, or do it through OpenRouter instead.` : a.error);
    const judged = small ? readSmall(small, a.small) : null;
    return { png: fs.readFileSync(output), w: a.w!, h: a.h!, scaled: !!a.scaled, model: models[t].name, ...(judged ? { small: judged } : {}) };
  });
}

/** The picture with its background taken out on this computer: a PNG with see-through parts, the picture's own pixels kept. */
export const cutoutHere = (img: Buffer, o: { maxBytes?: number; signal?: AbortSignal } = {}) => work('cutout', { input: img }, o);

const boxesOf = (where: Where) => ('boxes' in where ? where.boxes.map((b) => [b.x, b.y, b.w, b.h]) : undefined);

/** The picture with what is under the mask (white) or in the boxes erased and filled in from around it, on this computer: a PNG. */
export function eraseHere(img: Buffer, where: Where, o: { maxBytes?: number; signal?: AbortSignal } = {}) {
  return work('erase', { input: img, ...('mask' in where ? { mask: where.mask } : {}) }, { ...o, boxes: boxesOf(where) });
}

/** The picture made `scale` times larger on this computer, a tile at a time: a PNG (see-through parts kept). */
export const upscaleHere = (img: Buffer, o: { scale: 2 | 4; tiles: Tile[]; signal?: AbortSignal }) => work('upscale', { input: img }, o);

/** How large a hole to fill is and how detailed things are around it (no model loads for this). */
export function measureHere(img: Buffer, where: Where, o: { signal?: AbortSignal } = {}): Promise<HoleHere> {
  return inWorker({ input: img, ...('mask' in where ? { mask: where.mask } : {}) }, o, async (w, job, input, mask) => {
    const small = path.join(job, 'hole.bin');
    jobStep = 'Looking at the picture';
    const boxes = boxesOf(where);
    const a = (await send(w, { op: 'measure', input, small, ...(mask ? { mask } : {}), ...(boxes ? { boxes } : {}) }, undefined, 60_000)) as Answer & { area?: number; detail?: number; small?: unknown };
    if (a.error) throw new HttpError(400, a.error);
    const hole = readSmall(small, a.small);
    if (!hole) throw new HttpError(500, 'The picture tools could not measure what to erase.');
    return { area: Number(a.area) || 0, detail: Number(a.detail) || 0, hole };
  });
}

// ---- reading the text in a picture --------------------------------------------------------------------------------

/** What text detection needs besides the packages every tool has: OpenCV (a 26 to 64 MB wheel, by platform) and pyclipper (1 MB). */
const OCR_LIST = ['opencv-python-headless>=4.8', 'pyclipper>=1.3'];
/** What installing them downloads, in MB (the biggest wheel: Linux x86-64's). */
export const OCR_PACKAGES_MB = 64;
/**
 * What the text reader takes of memory: its models in memory (MB), a reading besides (MB), and for each pixel of the
 * picture as the finder sees it (bytes). From PP-OCRv6 small on a CPU with 4 threads: the worker peaked 190 MB above
 * its start for a 640×480 photo, 350 for a 1,280×1,000 screenshot and 740 for a page of 2,048×2,048.
 */
const OCR_LOAD_MB = 80;
const OCR_RUN_MB = 120;
const OCR_PER_PIXEL = 170;
/** The pixels of the picture as the finder sees it (the worker's sizing: the shorter side at least 736, the longer at most 2,048). */
export function finderPixels(size: { w: number; h: number } | null): number {
  if (!size?.w || !size.h) return 2048 * 2048;
  let s = Math.max(1, 736 / Math.min(size.w, size.h));
  if (Math.max(size.w, size.h) * s > 2048) s = 2048 / Math.max(size.w, size.h);
  return Math.round(size.w * s * (size.h * s));
}
const ocrMarker = () => path.join(venv(), '.ocr-packages');
let ocrInstalling: Promise<void> | null = null;
/** A Python of one's own (HYDOR_PICTURES_PYTHON) is asked once whether it has the packages. */
let ownHasOcr: boolean | null = null;

/** The text-reading packages are in the environment (installed by ensureOcrPackages, or in a Python given by HYDOR_PICTURES_PYTHON). */
export async function ocrPackagesReady(): Promise<boolean> {
  if (process.env.HYDOR_PICTURES_PYTHON) {
    if (ownHasOcr === null) ownHasOcr = (await run(python(), ['-I', '-c', 'import cv2, pyclipper'], { timeoutMs: 60_000 })).code === 0;
    return ownHasOcr;
  }
  return readText(ocrMarker()) === OCR_LIST.join(' ');
}

/** Installs OpenCV and pyclipper into the private environment (once, the first time text is read), saying so while it goes. */
export function ensureOcrPackages(): Promise<void> {
  if (ocrInstalling) return ocrInstalling;
  ocrInstalling = (async () => {
    if (await ocrPackagesReady()) return;
    if (process.env.HYDOR_PICTURES_PYTHON) throw new HttpError(400, 'The Python given for the picture tools (HYDOR_PICTURES_PYTHON) needs opencv-python-headless and pyclipper to read text.');
    const disk = freeDiskMb(dir());
    if (disk < 600) throw new HttpError(507, `Not enough disk space to install the text-reading packages: they need about ${OCR_PACKAGES_MB} MB, and ${gb(disk)} GB is free.`);
    const uv = findUv();
    const what = `Installing the text-reading packages: OpenCV and pyclipper (about ${OCR_PACKAGES_MB} MB, once)`;
    try {
      if (uv) await install(uv, ['pip', 'install', '--quiet', '--python', python(), ...OCR_LIST], what);
      else await install(python(), ['-m', 'pip', 'install', '--quiet', ...OCR_LIST], what);
      fs.writeFileSync(ocrMarker(), OCR_LIST.join(' '));
    } catch (e) {
      if (life.signal.aborted) throw new HttpError(409, 'The picture tools were removed.');
      throw new HttpError(502, `${(e as Error).message}. Try again.`);
    } finally {
      setupStep = undefined;
    }
  })().finally(() => {
    ocrInstalling = null;
  });
  return ocrInstalling;
}

const ocrFilePath = (f: OcrFile) => path.join(modelsDir(), f.file);
const fileOk = (f: OcrFile) => fs.statSync(ocrFilePath(f), { throwIfNoEntry: false })?.size === f.bytes;
const detFor = (tier: Tier) => ocrModels().tiers[tier].det;
const dictPath = (rec: OcrRec) => path.join(modelsDir(), dictFile(rec));
const recReady = (rec: OcrRec) => fileOk(rec.onnx) && (fs.statSync(dictPath(rec), { throwIfNoEntry: false })?.size ?? 0) > 0;

/** Which text-reading models are downloaded, for the column and the setting. */
export function ocrModelsState(): { det: Record<Tier, boolean>; rec: Record<Script, boolean> } {
  const m = ocrModels();
  return {
    det: { small: fileOk(m.tiers.small.det), medium: fileOk(m.tiers.medium.det) },
    rec: { latin: recReady(recOf('latin', 'small')), el: recReady(recOf('el')), cyrillic: recReady(recOf('cyrillic')), ar: recReady(recOf('ar')), ko: recReady(recOf('ko')) },
  };
}

/** What the picture tools are doing now, in words (a download, an install), for the column's progress line. */
export const toolStep = () => setupStep ?? jobStep;
export const ocrInstallingNow = () => !!ocrInstalling;

/** A detector, or a recognizer with its characters, downloaded when it is not there yet. */
async function ensureRec(rec: OcrRec): Promise<void> {
  if (!fileOk(rec.onnx)) await fetchModel(rec.onnx, ocrFilePath(rec.onnx), `the text reader (${rec.label})`);
  if ((fs.statSync(dictPath(rec), { throwIfNoEntry: false })?.size ?? 0) === 0) {
    const yml = ocrFilePath(rec.dict);
    await fetchModel(rec.dict, yml, `the character list of ${rec.label}`);
    try {
      fs.writeFileSync(dictPath(rec), dictFromYaml(fs.readFileSync(yml, 'utf8')).join('\n') + '\n');
    } catch (e) {
      throw new HttpError(502, `The character list of ${rec.label} could not be read (${(e as Error).message}).`);
    } finally {
      fs.rmSync(yml, { force: true });
    }
  }
}
async function ensureDet(tier: Tier): Promise<void> {
  const d = detFor(tier);
  if (!fileOk(d)) await fetchModel(d, ocrFilePath(d), `the text finder (${ocrModels().tiers[tier].label})`);
}

/** Enough memory to read text (the other models unloaded first if that makes room), or words saying how much it needs. */
async function roomForOcr(pixels: number): Promise<void> {
  const loaded = () => !!worker?.loaded.some((n) => n.startsWith('ocr-'));
  const need = () => (loaded() ? 0 : OCR_LOAD_MB) + OCR_RUN_MB + (pixels * OCR_PER_PIXEL) / 2 ** 20 + SPARE_MB;
  let free = await freeMb();
  if (free >= need()) return;
  const others = worker?.loaded.filter((n) => !n.startsWith('ocr-')) ?? [];
  if (worker && others.length) {
    for (const o of others) await send(worker, { op: 'unload', what: o }, undefined, 60_000).catch(() => {});
    await new Promise((r) => setTimeout(r, 200));
    free = await freeMb();
    if (free >= need()) return;
  }
  throw new HttpError(503, `There is not enough free memory to read text on this computer now: it needs about ${gb(need())} GB free, and ${gb(free)} GB is. Close some programs and try again.`);
}

/** The lines the worker read, with a box of four corners each (in the picture's pixels), in the worker's order. */
export interface OcrRaw {
  lines: { text: string; box: number[][]; conf: number }[];
  w: number;
  h: number;
  ms: { det: number; rec: number };
}

/**
 * The text in a picture, read on this computer (always on the CPU: the models are small and their shapes change with each
 * picture): the lines found (or, given `boxes` from an earlier reading, those lines only, read with another recognizer) and
 * what each says. The packages and models it needs are fetched first, once.
 */
export function ocrHere(img: Buffer, o: { script: Script; tier: Tier; boxes?: number[][][]; signal?: AbortSignal }): Promise<OcrRaw> {
  const size = dimensions(img);
  // A second reading with another recognizer finds nothing anew, so it takes no finder's memory.
  const pixels = o.boxes ? 0 : finderPixels(size);
  const rec = recOf(o.script, o.tier);
  const before = async () => {
    await ensureOcrPackages();
    if (o.signal?.aborted) throw aborted();
    if (!o.boxes) await ensureDet(o.tier);
    await ensureRec(rec);
    if (o.signal?.aborted) throw aborted();
    await roomForOcr(pixels);
  };
  return inWorker({ input: img }, { signal: o.signal, before }, async (w, _job, input) => {
    const names = [...(o.boxes ? [] : [`ocr-det-${o.tier}`]), `ocr-rec-${recName(o.script, o.tier)}`];
    jobStep = names.every((n) => w.loaded.includes(n)) ? 'Reading text on this computer' : 'Loading the text reader';
    const det = detFor(o.tier);
    const a = await send(
      w,
      {
        op: 'ocr',
        input,
        rec: ocrFilePath(rec.onnx),
        dict: dictPath(rec),
        rec_name: recName(o.script, o.tier),
        ...(o.boxes ? { boxes: o.boxes } : { det: ocrFilePath(det), det_name: `ocr-det-${o.tier}`, post: det.post }),
      },
      undefined,
      3 * 60_000,
    );
    if (!w.gone) idleLater(w, ...names);
    if (a.error) throw new HttpError(a.memory ? 503 : 400, a.error);
    return { lines: a.lines ?? [], w: a.w ?? size?.w ?? 0, h: a.h ?? size?.h ?? 0, ms: (a as { ms?: { det: number; rec: number } }).ms ?? { det: 0, rec: 0 } };
  });
}

// ---- Python for plots ---------------------------------------------------------------------------------------

/** What a run gives back: the last 1 MB of what it printed (a plot's checks print a line of all the fonts), and files of up to 20 MB each, 60 MB in all. */
const MAX_PRINTED = 1024 * 1024;
const MAX_FILE = 20 * 1024 * 1024;
const MAX_FILES_BYTES = 60 * 1024 * 1024;
const MAX_FILES = 64;
const NO_PLOT_PYTHON = 'Plots need Python with matplotlib: set up the picture tools in Settings → Images, video and audio';

let mplPython: { at: number; py: string | null } | null = null;

/** A Python on this computer that has matplotlib (checked every few minutes), for plots without the picture tools. */
async function pythonWithMatplotlib(): Promise<string | null> {
  if (mplPython && Date.now() - mplPython.at < 5 * 60_000) return mplPython.py;
  let found: string | null = null;
  for (const py of [...new Set([systemPython(), WIN ? null : which('python')].filter((x): x is string => !!x))]) {
    if ((await run(py, ['-I', '-c', 'import matplotlib'], { timeoutMs: 30_000 })).code === 0) {
      found = py;
      break;
    }
  }
  mplPython = { at: Date.now(), py: found };
  return found;
}

/** The files under a folder (three levels at most), each with its size and time, to tell after a run what it wrote. */
function listFiles(root: string): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (d: string, depth: number) => {
    let names: fs.Dirent[];
    try {
      names = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const n of names) {
      if (out.size >= 2000) return;
      const f = path.join(d, n.name);
      if (n.isDirectory() && depth < 3) walk(f, depth + 1);
      else if (n.isFile()) {
        const st = fs.lstatSync(f, { throwIfNoEntry: false });
        if (st?.isFile()) out.set(path.relative(root, f).split(path.sep).join('/'), `${st.size}:${st.mtimeMs}`);
      }
    }
  };
  walk(root, 0);
  return out;
}

function kill(p: ChildProcess) {
  if (p.pid == null) return;
  try {
    if (WIN) execFile('taskkill', ['/pid', String(p.pid), '/T', '/F'], () => {});
    else process.kill(-p.pid, 'SIGKILL');
  } catch {
    try {
      p.kill('SIGKILL');
    } catch {}
  }
}

/**
 * Python code run in `cwd` (made if missing; `files` written in it first), in the picture tools' Python when they are
 * set up, else a Python on this computer that has matplotlib. A process of its own, never the worker: isolated from the
 * user's Python settings (-I), with a small environment of its own (nothing of the app's, no keys), its own home and
 * temporary folder, matplotlib drawing to files (Agg); stopped at the time limit (ok: false, and stderr says so) or when
 * `signal` aborts (it throws). What it wrote in `cwd` comes back in `files` (by path inside it).
 */
export async function runPython(code: string, o: { cwd: string; timeoutMs: number; files?: Record<string, Buffer>; signal?: AbortSignal }): Promise<PythonRun> {
  const py = envReady() ? python() : await pythonWithMatplotlib();
  if (!py) throw new HttpError(400, NO_PLOT_PYTHON);
  if (o.signal?.aborted) throw aborted();
  const cwd = path.resolve(o.cwd);
  fs.mkdirSync(cwd, { recursive: true });
  for (const [name, data] of Object.entries(o.files ?? {})) {
    const f = path.resolve(cwd, name);
    if (!f.startsWith(cwd + path.sep)) throw new Error(`${name}: files go inside the folder the code runs in`);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, data);
  }
  const before = listFiles(cwd);
  const own = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-python-'));
  try {
    for (const d of ['home', 'tmp']) fs.mkdirSync(path.join(own, d));
    const script = path.join(own, 'plot.py');
    fs.writeFileSync(script, code);
    const mpl = path.join(dir(), 'mpl');
    fs.mkdirSync(mpl, { recursive: true });
    const env: NodeJS.ProcessEnv = {
      PATH: process.env.PATH ?? (WIN ? '' : '/usr/bin:/bin'),
      HOME: path.join(own, 'home'),
      USERPROFILE: path.join(own, 'home'),
      TMPDIR: path.join(own, 'tmp'),
      TEMP: path.join(own, 'tmp'),
      TMP: path.join(own, 'tmp'),
      LANG: process.env.LANG || 'C.UTF-8',
      MPLBACKEND: 'Agg',
      // Matplotlib's list of fonts, made once and kept, so later plots start at once.
      MPLCONFIGDIR: mpl,
      CUDA_VISIBLE_DEVICES: '',
      OMP_NUM_THREADS: '2',
      OPENBLAS_NUM_THREADS: '2',
      MKL_NUM_THREADS: '2',
    };
    if (WIN) for (const k of ['SystemRoot', 'SYSTEMROOT', 'windir', 'PATHEXT', 'COMSPEC']) if (process.env[k]) env[k] = process.env[k];
    const r = await new Promise<{ ok: boolean; stdout: string; stderr: string }>((resolve, reject) => {
      const p = spawn(py, ['-I', '-B', '-u', '-X', 'utf8', script], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], detached: !WIN, windowsHide: true });
      let stdout = '';
      let stderr = '';
      // Read as UTF-8 across the pieces it comes in, so no letter is cut in two.
      p.stdout!.setEncoding('utf8');
      p.stderr!.setEncoding('utf8');
      const keep = (s: string, more: string) => (s.length + more.length > MAX_PRINTED ? (s + more).slice(-MAX_PRINTED) : s + more);
      p.stdout!.on('data', (t: string) => (stdout = keep(stdout, t)));
      p.stderr!.on('data', (t: string) => (stderr = keep(stderr, t)));
      let late = false;
      const timer = setTimeout(() => ((late = true), kill(p)), Math.max(1000, o.timeoutMs));
      const stop = () => kill(p);
      o.signal?.addEventListener('abort', stop, { once: true });
      p.on('error', (e) => (clearTimeout(timer), o.signal?.removeEventListener('abort', stop), reject(e)));
      p.on('close', (code) => {
        clearTimeout(timer);
        o.signal?.removeEventListener('abort', stop);
        // Anything it left running goes with it.
        if (!WIN && p.pid != null)
          try {
            process.kill(-p.pid, 'SIGKILL');
          } catch {}
        if (o.signal?.aborted) return reject(aborted());
        if (late) stderr = `${stderr}${stderr && !stderr.endsWith('\n') ? '\n' : ''}Stopped: it ran for longer than ${+(o.timeoutMs / 1000).toFixed(1)} seconds.`;
        resolve({ ok: code === 0 && !late, stdout, stderr });
      });
    });
    const files: Record<string, Buffer> = {};
    let total = 0;
    for (const [rel, stamp] of listFiles(cwd)) {
      if (before.get(rel) === stamp) continue;
      const f = path.join(cwd, ...rel.split('/'));
      const st = fs.lstatSync(f, { throwIfNoEntry: false });
      if (!st?.isFile()) continue;
      if (st.size > MAX_FILE || total + st.size > MAX_FILES_BYTES || Object.keys(files).length >= MAX_FILES) {
        r.stderr += `${r.stderr && !r.stderr.endsWith('\n') ? '\n' : ''}${rel} was left out: it is too large (files of up to 20 MB, 60 MB in all, come back).`;
        continue;
      }
      files[rel] = fs.readFileSync(f);
      total += st.size;
    }
    return { ...r, files };
  } finally {
    fs.rmSync(own, { recursive: true, force: true });
  }
}

// ---- what Settings shows ------------------------------------------------------------------------------------

export function localState(): LocalToolsState {
  const ready = envReady();
  const can = ready ? { canInstall: true } : installable();
  const dev = device();
  // Set up with the CPU's build on a computer with an NVIDIA GPU: the GPU's would not install.
  const buildWhy = ready && wantGpu() && !process.env.HYDOR_PICTURES_PYTHON && marker() === CPU_PACKAGES ? gpuBuildFailed() : null;
  const onCpu = dev === 'cpu' ? [] : TOOL_NAMES.filter((t) => gpuFailed[t]);
  return {
    ready,
    installing: !!settingUp,
    ...(setupStep || jobStep ? { step: setupStep ?? jobStep } : {}),
    ...(lastError ? { error: lastError } : {}),
    canInstall: can.canInstall,
    ...(can.why ? { why: can.why } : {}),
    sizeMb: wantGpu() ? GPU_SETUP_MB : SETUP_MB,
    downloaded: TOOL_NAMES.filter(modelReady),
    loaded: worker && !worker.gone ? TOOL_NAMES.filter((t) => worker!.loaded.includes(t)) : [],
    device: dev,
    ...(buildWhy != null ? { gpuBuildFailed: true } : {}),
    ...(onCpu.length ? { onCpu } : {}),
    ...(buildWhy || onCpu.length ? { gpuWhy: buildWhy || gpuFailed[onCpu[0]] } : {}),
  };
}

export const localReady = () => envReady() && !settingUp;

/** What the routes and tools of cutout.ts and erase.ts are lent. */
const here: Here = { ready: localReady, canSetUp: () => envReady() || installable().canInstall, cutout: cutoutHere, erase: eraseHere, measure: measureHere, upscale: upscaleHere };
/** The same, lent to the Browser's image tools (server/browser/image-tools.ts). */
export const pictureHere: Here = here;
/** And the text reader (ocr.ts). */
export const textHere: OcrHere = { ready: localReady, canSetUp: here.canSetUp, read: (img, o) => ocrHere(img, o) };

setLocalTools({
  state: localState,
  ready: localReady,
  cutout: async (img, signal) => (await cutoutHere(img, { maxBytes: MAX_PNG, signal })).png,
  erase: async (img, mask, signal) => (await eraseHere(img, { mask }, { maxBytes: MAX_PNG, signal })).png,
  runPython,
});

// ---- for tests ----------------------------------------------------------------------------------------------

/** Tests use models and a worker of their own, and say how much memory is free. */
export function setPictureToolsForTests(o: { models?: Partial<Record<ToolName, Partial<ModelInfo>>>; worker?: string | null; freeMb?: (() => number) | null; apple?: boolean | null }) {
  if (o.models) models = { cutout: { ...MODELS_AT.cutout, ...o.models.cutout }, erase: { ...MODELS_AT.erase, ...o.models.erase }, upscale: { ...MODELS_AT.upscale, ...o.models.upscale } };
  if (o.worker !== undefined) workerScript = o.worker ?? WORKER_SCRIPT;
  if (o.freeMb !== undefined) freeForTests = o.freeMb;
  if (o.apple !== undefined) appleForTests = o.apple;
}

/** The worker's process, while it runs, and the most memory it has held in MB (for tests). */
export const pictureWorkerPid = () => (worker && !worker.gone ? worker.proc.pid : undefined);
export const pictureWorkerPeak = () => worker?.peak;

/** What a tool needs free to work on a picture of `pixels` pixels with its model not yet loaded, in MB (for tests). */
export const memoryNeeded = (t: ToolName, pixels: number) => models[t].loadMb + models[t].runMb + (pixels * models[t].perPixel) / 2 ** 20 + SPARE_MB;

/** For a clean exit (tests). */
export function stopPictureTools() {
  stopWorker('The picture tools were stopped.');
}

// ---- the capability -----------------------------------------------------------------------------------------

/** Whether agents have the image tools (Settings → Images, video and audio). */
function imagesOn(db: DB): boolean {
  try {
    return JSON.parse(kvGet(db, 'images') ?? '{}').enabled !== false;
  } catch {
    return true;
  }
}

/** Aborted when the browser that asked goes away: a picture still waiting in line is then not worked on. */
function whileAsked(reply: { raw: NodeJS.EventEmitter & { writableFinished: boolean } }): AbortSignal {
  const ac = new AbortController();
  reply.raw.on('close', () => reply.raw.writableFinished || ac.abort());
  return ac.signal;
}

export const pictureTools: Feature = {
  id: 'pictureTools',
  start() {
    sweepModels();
    // Set up before for an older list of packages: again, as it was asked for then.
    if (!process.env.HYDOR_PICTURES_PYTHON && fs.existsSync(python()) && fs.existsSync(path.join(venv(), '.packages')) && !envReady()) void setupLocal();
  },
  routes({ app, db }) {
    app.get('/api/images/local', async () => localState());
    app.post('/api/images/local/setup', async () => {
      if (!envReady()) {
        const can = installable();
        if (!can.canInstall) throw new HttpError(400, can.why ?? NO_PYTHON);
        void setupLocal();
      }
      return localState();
    });
    app.delete('/api/images/local', async () => {
      await removeLocal();
      return localState();
    });
    app.post('/api/images/cutout', async (req, reply) => cutoutPicture(db, (req.body ?? {}) as CutoutAsk, whileAsked(reply), here));
    app.post('/api/images/erase', async (req, reply) => erasePicture(db, (req.body ?? {}) as EraseAsk, whileAsked(reply), here));
    app.post('/api/images/upscale', { bodyLimit: 66 * 1024 * 1024 }, async (req, reply) => {
      const r = await upscalePicture(db, (req.body ?? {}) as Record<string, unknown>, whileAsked(reply), here);
      reply.header('x-width', String(r.w)).header('x-height', String(r.h)).header('x-model', r.model).header('cache-control', 'no-store');
      return reply.type('image/png').send(r.png);
    });
  },
  tools: ({ deps }) => (imagesOn(deps.db) ? [removeBackgroundTool(deps.db, here), eraseTool(deps.db, here), upscaleTool(deps.db, here)] : []),
};
