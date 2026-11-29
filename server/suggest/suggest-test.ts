// Checks for word suggestions' server: the settings (checked, merged, kept), the routes with a stand-in for the Python
// worker and for llama-server (a script that answers the protocol), a newer suggestion cancelling the one before, the
// texts personalising learns from (on a scratch database, with the injected text that is never typed), and a run of
// personalising with a stand-in for train.py. Build and run with a scratch folder:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/suggest/suggest-test.ts && DATA_DIR=/tmp/hydor-ws-server-test-1 node dist/dev/suggest-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import http from 'node:http';
import Fastify from 'fastify';
import { SUGGEST_COUNT_KEYS, SUGGEST_DEFAULTS, SUGGEST_KEPT_MAX, SUGGEST_LIMITS, type SuggestState } from '../../shared/suggest.ts';
import { HttpError } from '../auth.ts';
import { kvGet, kvSet, openDb } from '../db.ts';
import type { Deps } from '../features/types.ts';
import { memorySchema } from '../memory/store.ts';
import { initPages } from '../pages/store.ts';
import { downloadFiles } from '../memory/embed.ts';
import { suggest, suggestService, cleanRequest } from './index.ts';
import { LlamaServer } from './llm.ts';
import { killAll, leftoverTraining, reapLeftovers, track } from './procs.ts';
import { retryAfter, SuggestService } from './service.ts';
import { baseId, releaseCalibration, run as runCommand, setupRelease, tidyReleases, unsupportedSystem, withStall } from './setup.ts';
import { chooseDevice, bestGpu, othersByCard, parseCuda, parseGpus, tagSuits, visibleCards, wheelTag, worstOf, GPU_SHARED_BUSY_MAX, GPU_SHARED_LOOKS, GPU_SPARE_MB, type DevicePick } from './gpu.ts';
import { GRACE, MAX_OWN_TOKENS, gpuHold, personalDir, personalState, recoverPersonal, runSeed } from './train.ts';
import { merge, readSettings, trainThreads, writeSettings } from './settings.ts';
import { cleanUser, extractTexts, htmlText, texText, writeTexts } from './texts.ts';
import { SMALL_MODEL, SMALL_MODEL_NEEDS } from './pins.ts';
import { addKept, cleanWord, KEPT_KEY, readKept, resetKept } from './kept.ts';
import { addUsage, cleanUsage, dayBefore, dayKey, readUsage, resetUsage, USAGE_KEY } from './usage.ts';
import { addJudged, cleanJudged, fitTheta, fittedThetas, JUDGED_KEY, lowerBound, readJudged, scoreKey, thetaFor, thresholdsOf, withPoints, SCORE_VERSION } from './fit.ts';

const DATA = process.env.DATA_DIR ?? '';
if (!DATA.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}
fs.rmSync(DATA, { recursive: true, force: true });
fs.mkdirSync(DATA, { recursive: true });
process.env.CUDA_VISIBLE_DEVICES = '';
// No graphics card is asked about, not even by looking: nvidia-smi is a program that does not exist (a test that needs one gives its own).
process.env.HYDOR_SUGGEST_NVIDIA_SMI = '/nonexistent/nvidia-smi';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-ws-server-suggest-'));
// The engine's stand-ins: python is a script that ignores what it is asked to run and plays the part (the worker, or train.py).
const fakeDir = path.join(tmp, 'fake');
fs.mkdirSync(fakeDir);
const LOG = path.join(fakeDir, 'log.jsonl');
const fakePy = path.join(fakeDir, 'fake.py');
fs.writeFileSync(
  fakePy,
  String.raw`
import json, os, queue, sys, threading, time
here = os.path.dirname(os.path.abspath(__file__))
LOG = os.path.join(here, 'log.jsonl')
def log(o):
    with open(LOG, 'a') as f: f.write(json.dumps(o) + '\n')
def out(o):
    sys.stdout.write(json.dumps(o) + '\n'); sys.stdout.flush()
args = sys.argv[1:]
if any(a.endswith('train.py') for a in args):
    a = {k: args[i + 1] for i, k in enumerate(args) if k.startswith('--') and i + 1 < len(args)}
    import hashlib
    raw = open(a['--texts'], 'rb').read()
    texts = raw.decode().splitlines()
    flag = lambda n: os.path.exists(os.path.join(here, n))
    log({'train': True, 'args': args, 'texts': len(texts), 'sha': hashlib.sha256(raw).hexdigest(), 'mode': oct(os.stat(a['--texts']).st_mode & 0o777), 'nice': os.nice(0), 'cvd': os.environ.get('CUDA_VISIBLE_DEVICES'), 'order': os.environ.get('CUDA_DEVICE_ORDER')})
    out({'progress': {'done': 1, 'total': 2}, 'loss': 3.0})
    os.makedirs(a['--out'], exist_ok=True)
    if flag('trainslowterm'):
        import signal
        def slow(signum, frame):
            time.sleep(1.0)
            log({'termsaved': True})
            sys.exit(143)
        signal.signal(signal.SIGTERM, slow)
    if flag('trainhold'):
        while flag('trainhold'): time.sleep(0.05)
    if flag('trainfail'): sys.exit(1)
    if flag('traingpufail') and a.get('--device') == 'cuda': sys.exit(1)
    if flag('trainnothing'): sys.exit(3)
    if flag('traincode2'): sys.exit(2)
    open(os.path.join(a['--out'], 'model.safetensors'), 'w').write('weights')
    open(os.path.join(a['--out'], 'config.json'), 'w').write('{}')
    open(os.path.join(a['--out'], 'resume.pt'), 'w').write('state')
    out({'done': True, 'tokens': 1234, 'seconds': 1, 'languages': {'eng_Latn': 1000}})
    sys.exit(0)
q = queue.Queue()
cancelled = set()
def reader():
    for line in sys.stdin:
        try: m = json.loads(line)
        except Exception: continue
        log({k: v for k, v in m.items() if k != 'texts'} | ({'texts': len(m['texts'])} if 'texts' in m else {}))
        if m.get('op') == 'cancel':
            cancelled.add(m['target']); out({'id': m['id'], 'ok': True}); continue
        q.put(m)
    q.put(None)
threading.Thread(target=reader, daemon=True).start()
log({'boot': os.getpid()})
if os.path.exists(os.path.join(here, 'slowstart')): time.sleep(2)
out({'status': 'loading'}); out({'ready': True, 'rss': 100})
while True:
    m = q.get()
    if m is None: break
    op = m.get('op')
    if op == 'load':
        if os.path.exists(os.path.join(here, 'slowload')): time.sleep(1.5)
        out({'id': m['id'], 'ok': True, 'model': 'personal' if m.get('personal_dir') else 'base', 'languages': {}})
    elif op == 'session': out({'id': m['id'], 'ok': True})
    elif op == 'stats': out({'id': m['id'], 'rss': 100, 'requests': 0, 'p50_ms': 1, 'p90_ms': 2})
    elif op == 'suggest':
        text = m.get('text', '')
        if 'slow' in text:
            end = time.time() + 3
            while time.time() < end and m['id'] not in cancelled: time.sleep(0.02)
            if m['id'] in cancelled: out({'id': m['id'], 'cancelled': True}); continue
        if 'block' in text: time.sleep(2.6)
        if 'broken' in text: out({'id': m['id'], 'error': 'no'}); continue
        if 'unsure' in text: out({'id': m['id'], 'word': 'ing', 'next': '', 'conf': 0.05, 'conf_next': 0.0, 'theta': 0.4, 'show': False, 'show_next': False, 'plan': 'mix', 'ms': {'total': 9}}); continue
        fixes = {'fixme': {'back': 5, 'typed': 'teh', 'word': 'the', 'conf': 0.9}, 'fixopen': {'back': 3, 'typed': 'recie', 'word': 'receive', 'conf': 0.8, 'open': True}, 'fixkept': {'back': 4, 'typed': 'Wrng', 'word': 'wrong', 'conf': 0.9}, 'fixsame': {'back': 1, 'typed': 'same', 'word': 'same', 'conf': 0.9}, 'fixconf': {'back': 1, 'typed': 'abc', 'word': 'abd', 'conf': 1.5}, 'fixback': {'back': -1, 'typed': 'abc', 'word': 'abd', 'conf': 0.5}, 'fixfrac': {'back': 1.5, 'typed': 'abc', 'word': 'abd', 'conf': 0.5}, 'fixlong': {'back': 1, 'typed': 'a' * 65, 'word': 'abd', 'conf': 0.5}, 'fixempty': {'back': 1, 'typed': '', 'word': 'abd', 'conf': 0.5}}
        fix = next((v for k, v in fixes.items() if k in text), None)
        if m.get('want') == 'fix':
            out({'id': m['id'], 'word': '', 'next': '', 'conf': 0.0, 'conf_next': 0.0, 'show': False, 'show_next': False, **({'fix': fix} if fix else {})}); continue
        out({'id': m['id'], 'word': 'ing', 'next': ' the', 'conf': 0.7, 'conf_next': 0.6, 'theta': 0.4, 'show': True, 'show_next': True, 'plan': 'slm', 'lang': 'eng_Latn', 'model': 'base', 'ms': {'total': 12, 'llm': 0, 'slm': 12}, **({'fix': fix} if fix else {})})
    else: out({'id': m['id'], 'error': 'unknown op'})
`,
);
const fakePython = path.join(fakeDir, 'python');
fs.writeFileSync(fakePython, `#!/bin/sh\nexec python3 -u "${fakePy}" "$@"\n`, { mode: 0o755 });
const fakeLlamaPy = path.join(fakeDir, 'llama.py');
fs.writeFileSync(
  fakeLlamaPy,
  String.raw`
import json, os, sys, time
from http.server import BaseHTTPRequestHandler, HTTPServer
here = os.path.dirname(os.path.abspath(__file__))
open(os.path.join(here, 'llama-args.json'), 'w').write(json.dumps(sys.argv[1:]))
port = int(sys.argv[sys.argv.index('--port') + 1])
class H(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200); self.send_header('content-type', 'application/json'); self.end_headers(); self.wfile.write(b'{"status":"ok"}')
    def log_message(self, *a): pass
time.sleep(0.4)
HTTPServer(('127.0.0.1', port), H).serve_forever()
`,
);
const fakeLlama = path.join(fakeDir, 'llama-server');
fs.writeFileSync(fakeLlama, `#!/bin/sh\nexec python3 -u "${fakeLlamaPy}" "$@"\n`, { mode: 0o755 });
const gguf = path.join(tmp, 'fake.gguf');
fs.writeFileSync(gguf, 'gguf');
const release = path.join(tmp, 'release');
for (const f of SMALL_MODEL_NEEDS) {
  fs.mkdirSync(path.dirname(path.join(release, f)), { recursive: true });
  fs.writeFileSync(path.join(release, f), '{}');
}
// The release's thresholds, which a fit to the person's writing is held to.
fs.writeFileSync(path.join(release, 'calibration.json'), JSON.stringify({ mix: { '0.2': 0.1, '0.4': 0.3 }, slm: { '0.2': 0.12, '0.4': 0.2 } }));
Object.assign(process.env, { HYDOR_SUGGEST_PYTHON: fakePython, HYDOR_SUGGEST_MODEL_DIR: release, HYDOR_SUGGEST_GGUF: gguf, HYDOR_SUGGEST_LLAMA_SERVER: fakeLlama });
delete process.env.HYDOR_SUGGEST;

const logLines = (): any[] => (fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until<T>(what: string, fn: () => T | Promise<T>, ms = 15_000): Promise<NonNullable<T>> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v as NonNullable<T>;
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`);
    await sleep(40);
  }
}
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

const db = openDb(path.join(tmp, 'test.db'));
memorySchema(db);
initPages(db);
db.exec(`create table if not exists app_runs (id text primary key, key text); create table if not exists task_runs (id text primary key, key text);
  create table if not exists tasks (id text primary key, last_key text);`);

let passed = 0;
const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

// ---- the settings --------------------------------------------------------------------------------------------------

test('settings: defaults, checked changes that merge, and what is kept is only what differs', () => {
  assert.deepEqual(readSettings(db), SUGGEST_DEFAULTS);
  assert.equal(readSettings(db).enabled, true, 'on from the start');
  const a = merge(SUGGEST_DEFAULTS, { enabled: false, where: { docs: false }, sources: { notes: false }, precision: 0.5 }, true);
  assert.equal(a.enabled, false);
  assert.deepEqual(a.where, { chat: true, docs: false, notes: true, other: true });
  assert.deepEqual(a.sources, { messages: true, replies: true, notes: false, docs: true });
  assert.equal(SUGGEST_DEFAULTS.where.docs, true, 'the defaults are never changed');
  writeSettings(db, a);
  assert.deepEqual(JSON.parse(kvGet(db, 'suggest.settings')!), { enabled: false, where: { chat: true, docs: false, notes: true, other: true }, sources: { messages: true, replies: true, notes: false, docs: true }, precision: 0.5 });
  assert.deepEqual(readSettings(db), a);
  writeSettings(db, SUGGEST_DEFAULTS);
  assert.deepEqual(readSettings(db), SUGGEST_DEFAULTS);
});

test('on by default, it waits to be used: no personalising scheduled until a message box asks, and a warm-up marks it used', async () => {
  const db2 = openDb(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-suggest-used-')), 'used.db'));
  memorySchema(db2);
  initPages(db2);
  const own = new SuggestService(db2);
  try {
    assert.equal(own.state().settings.enabled, true);
    const later = Date.now() + 30 * 24 * 3600_000;
    assert.equal(own.trainDue(later), false, 'never used: nothing to personalise');
    assert.equal(own.state().status.training.next, undefined);
    assert.ok(!kvGet(db2, 'suggest.used'), 'not used yet');
    own.warm();
    assert.ok(Number(kvGet(db2, 'suggest.used')) > 0, 'a message box used marks it');
    assert.equal(own.trainDue(later), true, 'from then on the schedule runs');
  } finally {
    own.stop();
  }
});

test('before first use it is waiting (nothing downloaded), and a setup that fails waits longer each time to be tried again', async () => {
  assert.deepEqual([0, 1, 2, 3, 4, 8, 9, 50].map(retryAfter), [10, 10, 20, 40, 80, 1280, 1440, 1440].map((m) => m * 60_000));
  const was = process.env.HYDOR_SUGGEST_PYTHON;
  // A Python that is not there: the setup fails at once, as one that cannot download would.
  process.env.HYDOR_SUGGEST_PYTHON = path.join(tmp, 'no-such-python');
  const db3 = openDb(path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-suggest-retry-')), 'retry.db'));
  memorySchema(db3);
  initPages(db3);
  const own = new SuggestService(db3);
  const priv = own as unknown as { failure: { at: number } | null; failedTimes: number };
  try {
    const first = own.state().status;
    assert.equal(first.state, 'waiting', 'on, never used, not set up');
    assert.match(first.detail ?? '', /first time you type/);
    own.warm();
    await until('the setup to fail', () => own.state().status.state === 'failed');
    assert.equal(priv.failedTimes, 1);
    assert.equal(own.state().status.training.next, undefined, 'no learning run promised while it is not set up');
    // Within its wait a message box used again does not try again.
    own.warm();
    await sleep(100);
    assert.equal(priv.failedTimes, 1, 'not again within ten minutes');
    priv.failure!.at -= retryAfter(1) + 1000;
    own.warm();
    await until('the second try to fail', () => priv.failedTimes === 2);
    // Ten minutes after the second failure is not enough: it waits twenty.
    priv.failure!.at -= retryAfter(1) + 1000;
    own.warm();
    await sleep(100);
    assert.equal(priv.failedTimes, 2, 'the second failure waits twenty minutes');
    // Turning it off and on tries at once, counting from the start again.
    own.configure({ enabled: false });
    own.configure({ enabled: true });
    await until('the try the switch started to fail', () => own.state().status.state === 'failed' && priv.failedTimes === 1);
  } finally {
    own.stop();
    process.env.HYDOR_SUGGEST_PYTHON = was;
  }
});

test('settings: a wrong value is a 400 that names the field; limits are inclusive', () => {
  const bad = (patch: unknown, field: string) => assert.throws(() => merge(SUGGEST_DEFAULTS, patch, true), (e) => e instanceof HttpError && e.status === 400 && e.message.startsWith(field), field);
  bad({ enabled: 'yes' }, 'enabled');
  bad({ llm: 'maybe' }, 'llm');
  bad({ quant: 'q5' }, 'quant');
  bad({ schedule: 'daily' }, 'schedule');
  bad({ precision: 0.19 }, 'precision');
  bad({ precision: 0.61 }, 'precision');
  bad({ typedWords: 19 }, 'typedWords');
  bad({ typedWords: 100.5 }, 'typedWords');
  bad({ contextWords: -1 }, 'contextWords');
  bad({ threads: 33 }, 'threads');
  bad({ userWeight: 0 }, 'userWeight');
  bad({ userWeight: 17 }, 'userWeight');
  bad({ trainThreads: 65 }, 'trainThreads');
  bad({ trainGpu: 'yes' }, 'trainGpu');
  bad({ where: { chats: true } }, 'where.chats');
  bad({ where: { chat: 1 } }, 'where.chat');
  bad({ sources: 'all' }, 'sources');
  bad({ nonsense: 1 }, 'nonsense');
  bad([], 'Send');
  const edge = merge(SUGGEST_DEFAULTS, { precision: 0.2, typedWords: 200, contextWords: 0, threads: 32, userWeight: 16, trainThreads: 64 }, true);
  assert.deepEqual([edge.precision, edge.typedWords, edge.contextWords, edge.threads, edge.userWeight, edge.trainThreads], [0.2, 200, 0, 32, 16, 64]);
  // Threads for learning: the person's number wins; else half the logical cores, at most 16.
  assert.equal(trainThreads({ ...SUGGEST_DEFAULTS, trainThreads: 3 }), 3);
  assert.equal(trainThreads(SUGGEST_DEFAULTS), Math.max(1, Math.min(16, Math.floor(os.cpus().length / 2))));
  // What is kept and no longer valid reads as its default.
  assert.equal(merge(SUGGEST_DEFAULTS, { precision: 9, llm: 'x', enabled: true }, false).precision, SUGGEST_DEFAULTS.precision);
  assert.equal(merge(SUGGEST_DEFAULTS, { precision: 9, llm: 'x', enabled: true }, false).enabled, true);
});

test('requests are checked and kept to the end of long texts', () => {
  assert.throws(() => cleanRequest({ surface: 'mail', text: 'a' }), HttpError);
  assert.throws(() => cleanRequest({ surface: 'chat' }), HttpError);
  assert.throws(() => cleanRequest({ surface: 'chat', text: 'a', reply: 3 }), HttpError);
  const r = cleanRequest({ surface: 'chat', text: 'x'.repeat(5000) + 'END', reply: 'r', client: 'tab-1', session: 'claude:s' });
  assert.equal(r.text.length, 4000);
  assert.ok(r.text.endsWith('END'));
  assert.deepEqual([r.reply, r.client, r.session, r.prev], ['r', 'tab-1', 'claude:s', undefined]);
});

test('requests: after (its first 600 characters), apart (only when true) and want (only when fix), and a wrong type names the field', () => {
  const base = { surface: 'text', text: 'a' };
  const r = cleanRequest({ ...base, after: 'x'.repeat(700) + 'END', apart: true, want: 'fix' });
  assert.equal(r.after!.length, 600);
  assert.equal(r.after, 'x'.repeat(600), 'the first characters are kept');
  assert.equal(r.apart, true);
  assert.equal(r.want, 'fix');
  const plain = cleanRequest({ ...base, after: '', apart: false, want: 'all' });
  assert.ok(!('after' in plain) && !('apart' in plain) && !('want' in plain), 'empty, false and all are left out');
  const nulls = cleanRequest({ ...base, after: null, apart: null, want: null });
  assert.deepEqual(Object.keys(nulls).sort(), ['surface', 'text']);
  assert.equal(cleanRequest({ ...base, after: ' and more' }).after, ' and more', 'kept as it is, spaces too');
  const bad = (body: Record<string, unknown>, field: RegExp) => assert.throws(() => cleanRequest({ ...base, ...body }), (e: unknown) => e instanceof HttpError && e.status === 400 && field.test(e.message));
  bad({ after: 3 }, /^after/);
  bad({ apart: 'yes' }, /^apart/);
  bad({ apart: 1 }, /^apart/);
  bad({ want: 'both' }, /^want: all or fix$/);
  bad({ want: 5 }, /^want: all or fix$/);
  bad({ want: '' }, /^want: all or fix$/);
});

test('kept words: checked, lower case, newest last, no duplicates, at most 500, a damaged value reads as none', () => {
  assert.equal(cleanWord('  Wrng '), 'wrng');
  assert.equal(cleanWord("Don't"), "don't");
  assert.equal(cleanWord('Ελληνικά'), 'ελληνικά');
  assert.equal(cleanWord('cafe\u0301'), 'caf\u00e9', 'NFC');
  assert.equal(cleanWord('a'.repeat(64)).length, 64);
  for (const v of ['', '   ', 'two words', 'a-b', 'abc1', 'a.b', 'a'.repeat(65), 5, null, undefined, {}, ['a']]) {
    assert.throws(() => cleanWord(v), (e: unknown) => e instanceof HttpError && e.status === 400 && e.message === 'word: one word', JSON.stringify(v));
  }
  const kdb = openDb(path.join(tmp, 'kept.db'));
  assert.deepEqual(readKept(kdb), []);
  assert.equal(addKept(kdb, 'one'), 1);
  assert.equal(addKept(kdb, 'two'), 2);
  assert.equal(addKept(kdb, 'three'), 3);
  assert.equal(addKept(kdb, 'one'), 3, 'keeping one again adds no second');
  assert.deepEqual(readKept(kdb), ['two', 'three', 'one'], 'and moves it to the end');
  assert.equal(addKept(kdb, 'TWO'), 3, 'case does not matter');
  assert.deepEqual(readKept(kdb), ['three', 'one', 'two']);
  resetKept(kdb);
  assert.deepEqual(readKept(kdb), []);
  for (let i = 0; i < SUGGEST_KEPT_MAX + 5; i++) addKept(kdb, 'w' + String.fromCharCode(97 + (i % 26)) + String.fromCharCode(97 + (Math.floor(i / 26) % 26)) + String.fromCharCode(97 + Math.floor(i / 676)));
  const all = readKept(kdb);
  assert.equal(all.length, SUGGEST_KEPT_MAX, 'at most 500');
  assert.equal(all[all.length - 1], 'w' + String.fromCharCode(97 + ((SUGGEST_KEPT_MAX + 4) % 26)) + String.fromCharCode(97 + (Math.floor((SUGGEST_KEPT_MAX + 4) / 26) % 26)) + String.fromCharCode(97 + Math.floor((SUGGEST_KEPT_MAX + 4) / 676)), 'the newest is last');
  assert.ok(!all.includes('waaa'), 'the oldest went');
  kvSet(kdb, KEPT_KEY, '{nonsense');
  assert.deepEqual(readKept(kdb), []);
  kvSet(kdb, KEPT_KEY, '{"a":1}');
  assert.deepEqual(readKept(kdb), [], 'not a list');
  kvSet(kdb, KEPT_KEY, JSON.stringify(['ok', 3, '', 'OK', null, 'fine']));
  assert.deepEqual(readKept(kdb), ['ok', 'fine'], 'what is not a word is skipped');
  kdb.close();
});

test('settings: midText and fixTypos are on at first, and are switches', () => {
  assert.deepEqual([SUGGEST_DEFAULTS.midText, SUGGEST_DEFAULTS.fixTypos], [true, true]);
  const a = merge(SUGGEST_DEFAULTS, { midText: false, fixTypos: false }, true);
  assert.deepEqual([a.midText, a.fixTypos], [false, false]);
  assert.deepEqual(JSON.parse(JSON.stringify(a)).midText, false);
  for (const k of ['midText', 'fixTypos']) assert.throws(() => merge(SUGGEST_DEFAULTS, { [k]: 'yes' }, true), (e: unknown) => e instanceof HttpError && e.message === `${k}: true or false`);
  assert.equal(merge(SUGGEST_DEFAULTS, { midText: 'yes' }, false).midText, true, 'a kept value of the wrong type reads as the default');
});

// ---- the routes ----------------------------------------------------------------------------------------------------

const app = Fastify();
const events: SuggestState[] = [];
suggest.routes?.({ app, db, broadcast: (e: any) => e.id === 'suggest' && events.push(e.data) } as unknown as Deps);
const svc = suggestService()!;
const get = async () => (await app.inject({ method: 'GET', url: '/api/suggest' })).json() as SuggestState;
const ask = (payload: Record<string, unknown>) => app.inject({ method: 'POST', url: '/api/suggest', payload });

test('routes: GET shows the defaults, on but nothing started; off when turned off; PUT merges and refuses what is wrong', async () => {
  const on = await get();
  assert.deepEqual(on.settings, SUGGEST_DEFAULTS);
  assert.equal(on.settings.enabled, true, 'on from the start');
  assert.notEqual(on.status.state, 'off');
  assert.equal(svc.pids().worker, undefined, 'nothing starts before a message box is used');
  // Turned off for what follows (each test goes on from the one before).
  const s = (await app.inject({ method: 'PUT', url: '/api/suggest', payload: { enabled: false } })).json() as SuggestState;
  assert.equal(s.status.state, 'off');
  assert.equal(s.settings.enabled, false);
  assert.equal(s.status.model.kind, 'base');
  assert.equal(s.status.training.state, 'idle');
  const bad = await app.inject({ method: 'PUT', url: '/api/suggest', payload: { precision: 2 } });
  assert.equal(bad.statusCode, 400);
  assert.match(bad.json().message, /precision/);
  const ok = await app.inject({ method: 'PUT', url: '/api/suggest', payload: { where: { notes: false }, llm: 'off' } });
  assert.equal(ok.statusCode, 200);
  assert.deepEqual(ok.json().settings.where, { chat: true, docs: true, notes: false, other: true });
  assert.equal(readSettings(db).llm, 'off', 'kept');
});

test('routes: 204 while it is off, and from a surface that is switched off', async () => {
  const off = await ask({ surface: 'chat', text: 'Hello wor' });
  assert.equal(off.statusCode, 204);
  assert.equal((await app.inject({ method: 'POST', url: '/api/suggest/train' })).statusCode, 409, 'nothing to train while it is off');
  assert.equal(svc.pids().worker, undefined, 'nothing started while off');
  await app.inject({ method: 'PUT', url: '/api/suggest', payload: { enabled: true, where: { docs: false, notes: false, other: false } } });
  assert.equal((await ask({ surface: 'doc', text: 'Hello wor' })).statusCode, 204, 'documents are switched off');
  assert.equal((await ask({ surface: 'text', text: 'Hello wor' })).statusCode, 204, 'so are notes and other boxes');
  assert.equal(logLines().length, 0, 'and the worker never started for them');
});

test('routes: not ready is 204 and starts the worker; then a suggestion comes back with the settings in the request to the worker', async () => {
  const first = await ask({ surface: 'chat', text: 'Hello wor', client: 'tab-a' });
  assert.equal(first.statusCode, 204, 'the worker is not up yet');
  await until('the worker to load', async () => logLines().some((l) => l.op === 'load'));
  const s = await until('a ready state', async () => ((await get()).status.state === 'ready' && svc.pids().worker ? await get() : null));
  assert.equal(s.status.model.kind, 'base');
  const r = await until('a suggestion', async () => {
    const x = await ask({ surface: 'chat', text: 'Hello wor', client: 'tab-a', reply: 'The previous reply', prev: 'before' });
    return x.statusCode === 200 ? x : null;
  });
  assert.deepEqual(r.json(), { word: 'ing', next: ' the', conf: 0.7, confNext: 0.6, show: true, showNext: true, plan: 'slm', lang: 'eng_Latn', model: 'base', ms: 12 });
  const load = logLines().find((l) => l.op === 'load');
  assert.equal(load.model_dir, release);
  assert.equal(load.personal_dir, null);
  assert.equal(load.llm_url, null, 'the language model is off');
  assert.equal(load.threads, 2);
  assert.deepEqual(load.options, { k: 1000, fix: true });
  assert.equal(load.calibration, undefined, 'a folder of one\'s own (HYDOR_SUGGEST_MODEL_DIR) gets no pinned thresholds');
  const sug = logLines().filter((l) => l.op === 'suggest').pop();
  assert.deepEqual(
    { ...sug, id: undefined },
    { id: undefined, op: 'suggest', surface: 'chat', text: 'Hello wor', reply: 'The previous reply', prev: 'before', fix: true, precision: 0.2, next: true, cache: false, switch: true, typed_words: 100, context_words: 100 },
  );
  // The settings go with each request: the next word off hides it.
  await app.inject({ method: 'PUT', url: '/api/suggest', payload: { nextWord: false, precision: 0.5, typedWords: 50, contextWords: 20 } });
  const r2 = (await ask({ surface: 'chat', text: 'Hello wor' })).json();
  assert.deepEqual([r2.next, r2.showNext, r2.confNext], ['', false, 0]);
  const sug2 = logLines().filter((l) => l.op === 'suggest').pop();
  assert.deepEqual([sug2.precision, sug2.next, sug2.typed_words, sug2.context_words], [0.5, false, 50, 20]);
  await app.inject({ method: 'PUT', url: '/api/suggest', payload: { nextWord: true, precision: 0.3, typedWords: 100, contextWords: 100 } });
  // A worker's error line is nothing to show.
  assert.equal((await ask({ surface: 'chat', text: 'broken' })).statusCode, 204);
  assert.ok((await get()).status.stats!.requests >= 2);
  // The page hears of the changes.
  await sleep(400);
  assert.ok(events.length >= 1 && events.some((e) => e.status.state === 'ready'), 'the page is sent the state as it changes');
});

test('inside a text: after, apart and want reach the worker, with no next word and no session cache; the gates for midText and fixTypos', async () => {
  const put = (payload: Record<string, unknown>) => app.inject({ method: 'PUT', url: '/api/suggest', payload });
  const lastSent = () => logLines().filter((l) => l.op === 'suggest').pop();
  // (Only what asks for a suggestion: a setting that loads the models again sends a line of its own, when it gets to it.)
  const asked = () => logLines().filter((l) => l.op === 'suggest').length;
  await put({ nextWord: true, sessionCache: true, midText: true, fixTypos: true });
  const mid = await ask({ surface: 'chat', text: 'Hello wor', after: ' and more', apart: true, session: 'claude:inside', client: 'tab-mid' });
  assert.equal(mid.statusCode, 200);
  assert.deepEqual([mid.json().word, mid.json().fix], ['ing', undefined]);
  let sent = lastSent();
  assert.deepEqual([sent.after, sent.apart, sent.want, sent.fix, sent.next, sent.cache], [' and more', true, undefined, true, false, false], 'no next word, no cache inside a text');
  await ask({ surface: 'chat', text: 'Hello wor', after: 'x', client: 'tab-mid' });
  sent = lastSent();
  assert.deepEqual([sent.after, 'apart' in sent], ['x', false], 'apart goes only when the page sent it');
  await ask({ surface: 'chat', text: 'Hello wor', session: 'claude:inside', client: 'tab-mid' });
  sent = lastSent();
  assert.deepEqual([sent.next, sent.cache, 'after' in sent, 'want' in sent], [true, true, false, false], 'at the end of a line it is as before');
  // want: fix alone: still an answer (word and next empty, nothing to show), with the fix when there is one.
  const alone = await ask({ surface: 'chat', text: 'Hello wor', after: 'x', want: 'fix', client: 'tab-mid' });
  assert.equal(alone.statusCode, 200);
  assert.deepEqual(alone.json(), { word: '', next: '', conf: 0, confNext: 0, show: false, showNext: false });
  assert.equal(lastSent().want, 'fix');
  const aloneFix = await ask({ surface: 'chat', text: 'fixme', want: 'fix', client: 'tab-mid' });
  assert.deepEqual(aloneFix.json().fix, { back: 5, typed: 'teh', word: 'the', conf: 0.9 });
  assert.equal(aloneFix.json().word, '');

  // midText off: inside a text nothing is asked of the worker, the end of a line and a fix alone are.
  await put({ midText: false });
  const n = asked();
  assert.equal((await ask({ surface: 'chat', text: 'Hello wor', after: ' and more' })).statusCode, 204);
  assert.equal(asked(), n, 'the worker was not asked');
  assert.equal((await ask({ surface: 'chat', text: 'Hello wor' })).statusCode, 200);
  assert.equal((await ask({ surface: 'chat', text: 'Hello wor', after: 'x', want: 'fix' })).statusCode, 200, 'a fix alone does not need midText');
  await put({ midText: true });

  // fixTypos off: a fix alone is nothing, and a fix the worker found is dropped.
  await put({ fixTypos: false });
  const m = asked();
  assert.equal((await ask({ surface: 'chat', text: 'fixme', want: 'fix' })).statusCode, 204);
  assert.equal(asked(), m, 'the worker was not asked');
  const off = await ask({ surface: 'chat', text: 'fixme' });
  assert.equal(off.statusCode, 200);
  assert.equal(off.json().fix, undefined);
  assert.equal(lastSent().fix, false, 'the worker is told');
  assert.equal((await ask({ surface: 'chat', text: 'Hello wor', after: 'x' })).statusCode, 200, 'inside a text still works');
  // The load carries it, so changing it loads again.
  await until('a load with fix off', async () => logLines().filter((l) => l.op === 'load').pop()?.options?.fix === false);
  await put({ fixTypos: true });
  await until('a load with fix on', async () => logLines().filter((l) => l.op === 'load').pop()?.options?.fix === true);
});

test('a fix from the worker: whole ones only, with the person’s kept words left out, and Forget brings them back', async () => {
  const fixOf = async (text: string) => (await ask({ surface: 'chat', text, client: 'tab-fix' })).json().fix;
  assert.deepEqual(await fixOf('fixme'), { back: 5, typed: 'teh', word: 'the', conf: 0.9 });
  assert.deepEqual(await fixOf('fixopen'), { back: 3, typed: 'recie', word: 'receive', conf: 0.8, open: true });
  for (const bad of ['fixsame', 'fixconf', 'fixback', 'fixfrac', 'fixlong', 'fixempty']) assert.equal(await fixOf(bad), undefined, bad);
  assert.equal((await get()).status.kept, 0);
  // Keeping a word: its answer says how many, and the word (any case) is never a fix again.
  const k = await app.inject({ method: 'POST', url: '/api/suggest/kept', payload: { word: '  Wrng ' } });
  assert.equal(k.statusCode, 200);
  assert.deepEqual(k.json(), { kept: 1 });
  assert.deepEqual((await app.inject({ method: 'POST', url: '/api/suggest/kept', payload: { word: 'wrng' } })).json(), { kept: 1 }, 'once');
  assert.deepEqual((await app.inject({ method: 'POST', url: '/api/suggest/kept', payload: { word: 'teh' } })).json(), { kept: 2 });
  assert.equal((await get()).status.kept, 2);
  assert.equal(await fixOf('fixkept'), undefined, 'Wrng is kept as wrng');
  assert.equal(await fixOf('fixme'), undefined, 'so is teh');
  assert.deepEqual(await fixOf('fixopen'), { back: 3, typed: 'recie', word: 'receive', conf: 0.8, open: true }, 'others are not');
  assert.deepEqual(readKept(db), ['wrng', 'teh']);
  for (const payload of [{ word: 'two words' }, { word: '' }, { word: 5 }, {}, { word: 'a'.repeat(65) }, { word: 'abc1' }]) {
    const bad = await app.inject({ method: 'POST', url: '/api/suggest/kept', payload });
    assert.equal(bad.statusCode, 400, JSON.stringify(payload));
    assert.equal(bad.json().message, 'word: one word');
  }
  assert.equal((await app.inject({ method: 'POST', url: '/api/suggest/kept' })).statusCode, 400, 'no body');
  assert.equal((await get()).status.kept, 2, 'a refused word keeps nothing');
  const gone = await app.inject({ method: 'DELETE', url: '/api/suggest/kept' });
  assert.equal(gone.statusCode, 200);
  assert.equal(gone.json().status.kept, 0, 'the state, as the other routes answer');
  assert.deepEqual(gone.json().settings, (await get()).settings);
  assert.deepEqual(readKept(db), []);
  assert.deepEqual(await fixOf('fixme'), { back: 5, typed: 'teh', word: 'the', conf: 0.9 }, 'marked as typos again');
});

test('a newer suggestion of the same tab cancels the one before; another tab’s stays', async () => {
  const before = logLines().length;
  const a = ask({ surface: 'chat', text: 'slow one', client: 'tab-1' });
  await until('the first to reach the worker', async () => logLines().slice(before).some((l) => l.op === 'suggest' && l.text === 'slow one'));
  const other = ask({ surface: 'chat', text: 'other tab', client: 'tab-2' });
  const b = ask({ surface: 'chat', text: 'newer', client: 'tab-1' });
  const [ra, rb, ro] = await Promise.all([a, b, other]);
  assert.equal(ra.statusCode, 204, 'the older one gets nothing');
  assert.equal(rb.statusCode, 200);
  assert.equal(ro.statusCode, 200, 'the other tab’s request is its own');
  const log = logLines().slice(before);
  const first = log.find((l) => l.op === 'suggest' && l.text === 'slow one');
  assert.ok(log.some((l) => l.op === 'cancel' && l.target === first.id), 'the worker was told to stop it');
  // One still waiting in the queue goes without troubling the worker.
  const c = ask({ surface: 'chat', text: 'slow two', client: 'tab-3' });
  await until('it is running', async () => logLines().some((l) => l.text === 'slow two'));
  const d = ask({ surface: 'chat', text: 'waits', client: 'tab-4' });
  const e = ask({ surface: 'chat', text: 'waits more', client: 'tab-4' });
  assert.equal((await d).statusCode, 204);
  svc.warm();
  await app.inject({ method: 'POST', url: '/api/suggest', payload: { surface: 'chat', text: 'x', client: 'tab-3' } });
  assert.equal((await c).statusCode, 204);
  assert.equal((await e).statusCode, 200);
  assert.equal(logLines().filter((l) => l.op === 'suggest' && l.text === 'waits').length, 0, 'the waiting one never reached the worker');
});

test('an aborted request is cancelled in the worker, and one that waits more than two seconds is dropped', async () => {
  const ac = new AbortController();
  const before = logLines().length;
  const p = svc.suggest({ surface: 'chat', text: 'slow abort', client: 'tab-x' }, ac.signal);
  await until('it to reach the worker', async () => logLines().slice(before).find((l) => l.op === 'suggest' && l.text === 'slow abort'));
  ac.abort();
  assert.equal(await p, null);
  const sent = logLines().slice(before).find((l) => l.text === 'slow abort');
  await until('the cancel', async () => logLines().slice(before).some((l) => l.op === 'cancel' && l.target === sent.id));
  // The worker is busy for 2.6 s; the next request waits more than two seconds and is dropped, one made later is answered.
  const blocked = ask({ surface: 'chat', text: 'block', client: 'tab-b1' });
  await sleep(100);
  const late = ask({ surface: 'chat', text: 'late', client: 'tab-b2' });
  const [rb, rl] = await Promise.all([blocked, late]);
  assert.equal(rb.statusCode, 200);
  assert.equal(rl.statusCode, 204, 'it waited more than two seconds');
  assert.equal(logLines().filter((l) => l.op === 'suggest' && l.text === 'late').length, 0);
  assert.equal((await ask({ surface: 'chat', text: 'later', client: 'tab-b2' })).statusCode, 200);
});

test('the session cache is fed once per session, and again when the session has grown', async () => {
  const ins = db.prepare('insert into chunk_text (key, kind, ts, text) values (?, ?, ?, ?)');
  ins.run('claude:cache', 'user', 1, 'Please check the vector index');
  ins.run('claude:cache', 'assistant', 2, 'The vector index is fine.');
  const sessionOps = () => logLines().filter((l) => l.op === 'session' && l.session === 'claude:cache');
  await ask({ surface: 'chat', text: 'a', session: 'claude:cache' });
  await until('the session text', async () => sessionOps().length === 1);
  assert.equal(sessionOps()[0].texts, 2);
  assert.deepEqual(sessionOps()[0].own, [true, false], 'which of them the person wrote (a word an agent wrote is no typo of theirs)');
  await ask({ surface: 'chat', text: 'ab', session: 'claude:cache' });
  await ask({ surface: 'chat', text: 'abc', session: 'claude:cache' });
  assert.equal(sessionOps().length, 1, 'not again while nothing grew');
  ins.run('claude:cache', 'user', 3, '<system-reminder>noted</system-reminder>One more message');
  await ask({ surface: 'chat', text: 'abcd', session: 'claude:cache' });
  await until('the second feed', async () => sessionOps().length === 2);
  assert.equal(sessionOps()[1].texts, 3);
  assert.deepEqual(sessionOps()[1].own, [true, false, true]);
  const suggestOp = logLines().filter((l) => l.op === 'suggest' && l.session === 'claude:cache').pop();
  assert.equal(suggestOp.cache, true);
  // The cache off: it is not used, but the session is still fed while typos are corrected (its words are known, not typos).
  await app.inject({ method: 'PUT', url: '/api/suggest', payload: { sessionCache: false } });
  ins.run('claude:cache', 'user', 4, 'And another');
  await ask({ surface: 'chat', text: 'abcde', session: 'claude:cache' });
  await until('the third feed, for the typos', async () => sessionOps().length === 3);
  assert.equal(logLines().filter((l) => l.op === 'suggest').pop().cache, false);
  // Both off: nothing is fed.
  await app.inject({ method: 'PUT', url: '/api/suggest', payload: { fixTypos: false } });
  ins.run('claude:cache', 'user', 5, 'And one more');
  await ask({ surface: 'chat', text: 'abcdef', session: 'claude:cache' });
  await sleep(200);
  assert.equal(sessionOps().length, 3);
  assert.equal(logLines().filter((l) => l.op === 'suggest').pop().cache, false);
  await app.inject({ method: 'PUT', url: '/api/suggest', payload: { fixTypos: true } });
  await app.inject({ method: 'PUT', url: '/api/suggest', payload: { sessionCache: true } });
});

test('the language model: started with llama-server’s flags, given to the worker, and taken away when it is turned off', async () => {
  const put = (payload: object) => app.inject({ method: 'PUT', url: '/api/suggest', payload });
  await put({ llm: 'on', quant: 'q4' });
  await ask({ surface: 'chat', text: 'wake up the language model', client: 'tab-l' });
  const url = await until('the language model to be ready', async () => ((await get()).status.llm.state === 'ready' ? svc.llm.url : null));
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
  const args: string[] = JSON.parse(fs.readFileSync(path.join(fakeDir, 'llama-args.json'), 'utf8'));
  const port = url.split(':').pop()!;
  assert.deepEqual(args, ['-m', gguf, '-t', String(Math.max(1, Math.min(4, Math.floor(os.cpus().length / 2)))), '-np', '1', '-c', '2048', '--host', '127.0.0.1', '--port', port, '--no-webui']);
  await until('the worker to be told its address', async () => logLines().filter((l) => l.op === 'load').pop()?.llm_url === url);
  const pid = svc.pids().llm!;
  assert.ok(alive(pid));
  await put({ llm: 'off' });
  await until('the worker to be told there is none', async () => logLines().filter((l) => l.op === 'load').pop()?.llm_url === null);
  await until('llama-server to stop', async () => !alive(pid));
  const st = (await get()).status.llm;
  assert.equal(st.state, 'off');
  assert.match(st.detail ?? '', /Turned off/);
  // Too little memory in "auto": the small model alone, and the status says why (this computer's own memory decides).
  await put({ llm: 'auto' });
  const auto = (await get()).status.llm;
  if (os.totalmem() / 2 ** 20 < 7.5 * 1024) assert.equal(auto.state, 'memory');
  await put({ llm: 'off' });
});

test('turning it off stops the worker; a clean slate afterwards', async () => {
  const pid = svc.pids().worker!;
  assert.ok(pid && alive(pid));
  const s = await app.inject({ method: 'PUT', url: '/api/suggest', payload: { enabled: false } });
  assert.equal(s.json().status.state, 'off');
  await until('the worker to stop', async () => !alive(pid));
  assert.equal(svc.pids().worker, undefined);
  assert.equal((await ask({ surface: 'chat', text: 'Hello' })).statusCode, 204);
});

// ---- the texts -----------------------------------------------------------------------------------------------------

test('the filters: what was never typed is cut out of a message, and what is left is the typed words', () => {
  assert.equal(cleanUser('Fix the build please'), 'Fix the build please');
  assert.equal(cleanUser('<system-reminder>Context: secret</system-reminder>Fix the build'), 'Fix the build');
  assert.equal(cleanUser('Look at this <pasted_content name="x">lots of pasted text</pasted_content> please').replace(/\s+/g, ' '), 'Look at this please');
  assert.equal(cleanUser('<ide_selection>int x;</ide_selection>Why is x unused?'), 'Why is x unused?');
  assert.equal(cleanUser('# Context from my IDE setup:\n\n## Active file: a.ts\n\n## My request for Codex:\nrename it\n'), 'rename it');
  assert.equal(cleanUser('# Files mentioned by the user:\n\n## a.ts'), '');
  for (const injected of [
    '[Reply from the Hydor subagent “x”]\n\nDone.',
    '[Cross-session message from claude:abc]\nhello',
    '[Build finished]',
    'Message from the session that started you: do this',
    '<task-notification>done</task-notification>',
    '<local-command-stdout>ok</local-command-stdout>',
    'Another Claude session sent a message: hi',
    'Continue where you left off.',
    'Work reached its usage limit',
    '<environment_context><cwd>/x</cwd></environment_context>',
    '[Request interrupted by user]',
  ])
    assert.equal(cleanUser(injected), '', injected);
  assert.equal(htmlText('<html><head><title>t</title><style>p{}</style></head><body><p>First &amp; second</p><script>x()</script><p>Third</p></body></html>'), 'First & second\n\nThird');
  assert.match(texText('\\documentclass{article}\\begin{document}\\section{Intro} We study words. $x^2$ \\begin{table}no\\end{table} Done. % hidden\n\\end{document}'), /We study words\.\s+Done\./);
});

const sess = db.prepare("insert into sessions (key, agent, id, path, cwd, source, parent_key, created_at) values (?, ?, ?, ?, ?, ?, ?, ?)");
const appSess = db.prepare('insert into app_sessions (key, agent, extra, created_at, updated_at) values (?, ?, ?, 1, 1)');
const chunk = db.prepare('insert into chunk_text (key, kind, ts, text) values (?, ?, ?, ?)');
const T0 = 1_000_000;

test('the texts: the person’s typed words with the reply they answered, agents’ replies, notes and documents they wrote', async () => {
  // A session the person typed in, which a peer session also wrote into (known from its transcript).
  const transcript = path.join(tmp, 'transcript.jsonl');
  fs.writeFileSync(
    transcript,
    [
      { type: 'user', message: { content: 'hello there' } },
      { type: 'user', message: { content: [{ type: 'text', text: 'Another Claude session sent a message from claude:peer\n<cross-session-message from="claude:peer">Please rebase your branch on main now.</cross-session-message>' }] } },
    ].map((l) => JSON.stringify(l)).join('\n') + '\n',
  );
  sess.run('claude:typed', 'claude', 'typed', transcript, '/home/x/project', 'cli', null, 10);
  appSess.run('claude:typed', 'claude', '{}');
  chunk.run('claude:typed', 'user', T0 + 1, 'Add a word suggestions setting to the page');
  chunk.run('claude:typed', 'assistant', T0 + 2, 'I added the setting and wired it to the server.');
  chunk.run('claude:typed', 'assistant', T0 + 3, 'It is switched on by default for everyone.');
  chunk.run('claude:typed', 'user', T0 + 4, '<system-reminder>the date is today</system-reminder>Make it off by default instead');
  chunk.run('claude:typed', 'user', T0 + 5, 'Please rebase your branch on main now.');
  chunk.run('claude:typed', 'user', T0 + 6, '[Reply from the Hydor subagent “checker”]\n\nAll good.');
  chunk.run('claude:typed', 'user', T0 + 7, 'This is a run of the scheduled task “Daily” (every day), started on its schedule. It is now noon.\nReport when done.\n\nDo the daily thing.');
  chunk.run('claude:typed', 'user', T0 + 8, 'x'.repeat(4000));
  chunk.run('claude:typed', 'assistant', T0 + 9, 'ok');
  chunk.run('claude:typed', 'user', T0 + 10, 'Thanks, that works well');
  // A fork of it repeats a message at the same time: it is read once.
  sess.run('claude:fork', 'claude', 'fork', '', '/home/x/project', 'cli', null, 20);
  appSess.run('claude:fork', 'claude', '{}');
  chunk.run('claude:fork', 'user', T0 + 1, 'Add a word suggestions setting to the page');
  // Sessions that are not the person's typing, or that may not be read.
  sess.run('claude:child', 'claude', 'child', '', '/home/x/project', 'cli', 'claude:typed', 11);
  appSess.run('claude:child', 'claude', '{}');
  chunk.run('claude:child', 'user', T0 + 20, 'Child session instruction that nobody typed');
  chunk.run('claude:child', 'assistant', T0 + 21, 'The child agent replies with a long enough sentence.');
  sess.run('claude:started-by-app', 'claude', 'sba', '', '/home/x/project', 'cli', null, 12);
  appSess.run('claude:started-by-app', 'claude', JSON.stringify({ app: 'weather' }));
  chunk.run('claude:started-by-app', 'user', T0 + 22, 'An app started this session with its own prompt');
  sess.run('claude:secret', 'claude', 'secret', '', '/home/x/project', 'cli', null, 13);
  appSess.run('claude:secret', 'claude', JSON.stringify({ confidential: true }));
  chunk.run('claude:secret', 'user', T0 + 23, 'Confidential words that must never be learned');
  sess.run('claude:nomem', 'claude', 'nomem', '', '/home/x/project', 'cli', null, 14);
  appSess.run('claude:nomem', 'claude', JSON.stringify({ memory: false }));
  chunk.run('claude:nomem', 'user', T0 + 24, 'Memory is off in this session');
  sess.run('claude:script', 'claude', 'script', '', '/tmp/scratch', 'sdk-cli', null, 15);
  chunk.run('claude:script', 'user', T0 + 25, 'A script sent this through the SDK');
  db.prepare("insert into app_runs (id, key) values ('r1', 'claude:ran')").run();
  sess.run('claude:ran', 'claude', 'ran', '', '/home/x/project', 'cli', null, 16);
  appSess.run('claude:ran', 'claude', '{}');
  chunk.run('claude:ran', 'user', T0 + 26, 'An app run started this one');
  // Notes and pages.
  const note = db.prepare("insert into memory_entries (scope, scope_key, kind, text, status, created_at, updated_at, source) values ('global', '', 'note', ?, 'active', ?, ?, ?)");
  note.run('I prefer short replies without bullet points.', T0 + 30, T0 + 30, 'user');
  note.run('An agent wrote this note about the user.', T0 + 31, T0 + 31, 'agent');
  note.run('The tidy-up wrote this note about the user.', T0 + 32, T0 + 32, 'auto');
  const page = db.prepare('insert into pages (id, title, version, created_at, updated_at, link_nonce, kind) values (?, ?, 1, ?, ?, ?, ?)');
  const ver = db.prepare("insert into page_versions (page_id, version, title, html, bytes, created_at, by) values (?, 1, ?, ?, 1, ?, ?)");
  page.run('p1', 'Mine', T0, T0, 'n1', null);
  ver.run('p1', 'Mine', '<p>This paragraph I wrote myself in a page of my own.</p>', T0 + 40, 'user');
  page.run('p2', 'Theirs', T0, T0, 'n2', null);
  ver.run('p2', 'Theirs', '<p>This paragraph an agent made for me in a page.</p>', T0 + 41, 'agent');
  page.run('p3', 'Letter', T0, T0, 'n3', 'tex');
  ver.run('p3', 'Letter', '\\begin{document}Dear friend, I hope this letter finds you well.\\end{document}', T0 + 42, 'edit');

  const all = { messages: true, replies: true, notes: true, docs: true };
  const lines = await extractTexts(db, { since: 0, sources: all });
  const users = lines.filter((l) => l.kind === 'user').map((l) => [l.text, l.session, l.reply ?? null]);
  assert.deepEqual(users, [
    ['Add a word suggestions setting to the page', 'claude:typed', null],
    ['Make it off by default instead', 'claude:typed', 'I added the setting and wired it to the server.\n\nIt is switched on by default for everyone.'],
    ['Thanks, that works well', 'claude:typed', 'ok'],
  ]);
  const agents = lines.filter((l) => l.kind === 'agent').map((l) => l.text);
  assert.deepEqual(agents, ['I added the setting and wired it to the server.', 'It is switched on by default for everyone.'], 'replies of the typed session, not the child’s, and not the 2-letter one');
  const docs = lines.filter((l) => l.kind === 'doc').map((l) => l.text).sort();
  assert.deepEqual(docs, ['Dear friend, I hope this letter finds you well.', 'I prefer short replies without bullet points.', 'This paragraph I wrote myself in a page of my own.'].sort());
  const everything = JSON.stringify(lines);
  for (const never of ['Child session', 'An app started', 'Confidential', 'Memory is off', 'A script sent', 'An app run', 'Reply from', 'rebase your branch', 'Do the daily thing', 'the date is today', 'agent wrote this note', 'tidy-up wrote', 'an agent made'])
    assert.ok(!everything.includes(never), `${never} is not learned from`);
  // Each source has its switch; since a time reads only what is newer.
  const only = async (sources: object, since = 0) => (await extractTexts(db, { since, sources: { messages: false, replies: false, notes: false, docs: false, ...sources } })).map((l) => l.kind);
  assert.deepEqual(await only({ messages: true }), ['user', 'user', 'user']);
  assert.deepEqual(await only({ replies: true }), ['agent', 'agent']);
  assert.deepEqual(await only({ notes: true }), ['doc']);
  assert.deepEqual(await only({ docs: true }), ['doc', 'doc']);
  assert.deepEqual(await only({}), []);
  const later = await extractTexts(db, { since: T0 + 5, sources: all });
  assert.deepEqual(
    later.filter((l) => l.kind === 'user').map((l) => l.text),
    ['Thanks, that works well'],
  );
  assert.equal(later.filter((l) => l.kind === 'user')[0].reply, 'ok');
  // Written as JSON lines for train.py, private to the owner.
  const file = path.join(tmp, 'texts.jsonl');
  const n = await writeTexts(db, file, { since: 0, sources: all });
  assert.deepEqual(n, { user: 3, agent: 2, doc: 3 });
  // With a time to tell what is new from: how much of what the person wrote is newer than it (all of it is read either way).
  const fresh = await writeTexts(db, file, { since: 0, sources: all, freshSince: T0 + 5 });
  assert.deepEqual([fresh.user, fresh.agent, fresh.doc], [3, 2, 3]);
  assert.equal(fresh.fresh, 4, 'the last message, the note and the two pages since then; the replies are not what the person wrote');
  assert.equal((await writeTexts(db, file, { since: 0, sources: all, freshSince: Date.now() + 1e6 })).fresh, 0, 'nothing after the end of time');
  assert.equal((await writeTexts(db, file, { since: 0, sources: { messages: false, replies: true, notes: false, docs: false }, freshSince: 0 })).fresh, 2, 'replies alone: they are all there is');
  assert.equal((await writeTexts(db, file, { since: 0, sources: all })).fresh, undefined, 'without a time it is not counted');
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  const parsed = fs.readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(parsed.length, 8);
  assert.ok(parsed.every((l) => ['user', 'agent', 'doc'].includes(l.kind) && typeof l.text === 'string' && typeof l.ts === 'number'));
  // Memory turned off for the whole app: no session is read.
  db.prepare("insert into kv (k, v) values ('memory.enabled', '0')").run();
  assert.deepEqual(await only({ messages: true, replies: true }), []);
  db.prepare("delete from kv where k = 'memory.enabled'").run();
});

// ---- personalising -------------------------------------------------------------------------------------------------

test('personalising: now, at the lowest priority; the new model takes the old one’s place; forgetting returns to the small model', async () => {
  const put = (payload: object) => app.inject({ method: 'PUT', url: '/api/suggest', payload });
  await put({ enabled: true, personalise: true, trainThreads: 3, userWeight: 6, schedule: 'manual' });
  const personal = path.join(DATA, 'suggest', 'personal');
  assert.equal((await get()).status.training.state, 'idle', 'manual: nothing is waiting');
  // The worker is up: it lets go of the model's files before the new one takes their place.
  await ask({ surface: 'chat', text: 'wake the worker for training' });
  await until('the worker', async () => svc.pids().worker);
  const r = await app.inject({ method: 'POST', url: '/api/suggest/train' });
  assert.equal(r.statusCode, 200);
  await until('the model to be in place', async () => fs.existsSync(path.join(personal, 'model.safetensors')), 20_000);
  const s = await until('the status after training', async () => {
    const x = await get();
    return x.status.training.state === 'idle' && x.status.model.kind === 'personal' ? x : null;
  });
  assert.equal(s.status.model.tokens, 1234);
  assert.ok(!('devNll' in (personalState() ?? {})), 'nothing was held out: no dev loss is kept, and the page and the API do without');
  assert.equal(JSON.stringify(s.status).includes('devNll'), false);
  assert.deepEqual(s.status.model.languages, { eng_Latn: 1000 });
  assert.ok(s.status.model.trainedAt! > Date.now() - 60_000);
  assert.ok(s.status.training.lastAt);
  const t = logLines().find((l) => l.train);
  assert.equal(t.mode, '0o600', 'the texts are the owner’s alone');
  assert.ok(t.texts >= 8, 'every text was handed over');
  assert.equal(t.nice, 19, 'at the lowest priority');
  const a = t.args as string[];
  const opt = (k: string) => a[a.indexOf(k) + 1];
  assert.equal(opt('--threads'), '3');
  assert.equal(opt('--device'), 'cpu', 'no graphics card here: the processor, said outright (not auto)');
  assert.ok(!a.includes('--micro-tokens'), 'the processor runs its batch in small pieces');
  assert.equal(svc.pids().worker, undefined, 'the worker was stopped for the swap');
  assert.equal(opt('--w-user'), '6');
  assert.equal(opt('--base'), release);
  assert.equal(opt('--init'), release, 'the first run starts from the small model');
  assert.equal(opt('--replay-ratio'), '0.5', 'half a token of public text per token of the person’s');
  assert.equal(opt('--holdout'), '0', 'no hold-out: every message is learned from');
  assert.equal(opt('--max-tokens'), String(MAX_OWN_TOKENS), 'the person’s own text is bounded to its newest part');
  assert.equal(MAX_OWN_TOKENS, 4_000_000);
  assert.equal(opt('--replay'), path.join(release, 'replay'));
  assert.equal(opt('--out'), path.join(personal, 'train', 'out'));
  assert.ok(a.includes('--resume') && a.includes('-I'));
  assert.match(opt('--seed'), /^\d+$/, 'a seed of its own: each run replays other public passages');
  assert.equal(runSeed(1795466508940), runSeed(1795466508940), 'a resumed run (the same bounds) keeps its seed');
  assert.notEqual(runSeed(1795466508940), runSeed(1795466508940 + 24 * 3600_000), 'the next night draws other passages');
  assert.ok(runSeed(Date.now()) > 0 && runSeed(Date.now()) < 2 ** 31);
  assert.ok(!fs.existsSync(path.join(personal, 'train', 'texts.jsonl')), 'the texts are deleted');
  assert.ok(!fs.existsSync(path.join(personal, 'resume.pt')), 'the resume state does not stay in the model');
  assert.ok(!fs.existsSync(`${personal}.next`) && !fs.existsSync(`${personal}.prev`));
  assert.ok(fs.existsSync(path.join(personal, 'state.json')));
  // The worker is told to load it once it runs.
  await ask({ surface: 'chat', text: 'wake the worker' });
  await until('the worker to load the personal model', async () => logLines().filter((l) => l.op === 'load').pop()?.personal_dir === personal);
  await until('the model it says it uses', async () => ((await get()).status.model.kind === 'personal' ? true : null));
  // Nothing written since the last run's cut-off: nothing to do. A run after something new starts from the published model again
  // (never the personal one) and reads all the writing, not only what is new.
  const before = logLines().filter((l) => l.train).length;
  await app.inject({ method: 'POST', url: '/api/suggest/train' });
  await until('the second run to finish', async () => (await get()).status.training.state !== 'running' && !svcActive());
  assert.equal(logLines().filter((l) => l.train).length, before, 'nothing new to learn from, so train.py did not run');
  assert.match((await get()).status.training.detail ?? '', /Nothing new/);
  await sleep(20);
  chunk.run('claude:typed', 'user', Date.now() - 5, 'A brand new message after the first run');
  await app.inject({ method: 'POST', url: '/api/suggest/train' });
  await until('the second run', async () => logLines().filter((l) => l.train).length === before + 1);
  await until('it is over', async () => !svcActive());
  const t2 = logLines().filter((l) => l.train).pop();
  assert.equal(t2.args[t2.args.indexOf('--init') + 1], release, 'later runs start from the published model, not the personal one');
  assert.equal(t2.args[t2.args.indexOf('--base') + 1], release);
  for (const k of ['--replay-ratio', '--holdout', '--max-tokens', '--lr'] as const) assert.equal(t2.args[t2.args.indexOf(k) + 1], a[a.indexOf(k) + 1], `${k} is the same every run`);
  assert.equal(t2.texts, t.texts + 1, 'and read all the writing: what the first run read, and the new text');
  // Forget it.
  const f = await app.inject({ method: 'DELETE', url: '/api/suggest/personal' });
  assert.equal(f.json().status.model.kind, 'base');
  assert.ok(!fs.existsSync(personal));
  await ask({ surface: 'chat', text: 'wake the worker again' });
  await until('the worker to load the small model again', async () => logLines().filter((l) => l.op === 'load').pop()?.personal_dir === null);
  // "Learn from what I write" off refuses to train.
  await put({ personalise: false });
  assert.equal((await app.inject({ method: 'POST', url: '/api/suggest/train' })).statusCode, 409);
});
const svcActive = () => svc.trainer.active;

test('personalising: the schedule waits for the gap and for a quiet ten minutes', async () => {
  await app.inject({ method: 'PUT', url: '/api/suggest', payload: { personalise: true, schedule: 'nightly' } });
  const now = Date.now();
  const s = (await get()).status.training;
  assert.equal(s.state, 'waiting');
  assert.ok(s.next && s.next > now - 1000, 'a time is given');
  // The last run was a moment ago: not due for 20 hours.
  assert.equal(svc.trainDue(now), false);
  assert.equal(svc.trainDue(now + 19 * 3600_000), false);
  // After the gap it is due when nothing was typed for ten minutes, not while someone types.
  const quiet = Math.max(Date.now(), T0 + 100_000) + 21 * 3600_000;
  db.prepare("insert into app_sessions (key, agent, extra, created_at, updated_at) values ('claude:now', 'claude', '{}', 1, 1) on conflict(key) do nothing").run();
  chunk.run('claude:now', 'user', quiet - 5 * 60_000, 'typing right now');
  assert.equal(svc.trainDue(quiet), false, 'typed five minutes ago');
  assert.equal(svc.trainDue(quiet + 6 * 60_000), true, 'quiet for eleven minutes');
  await app.inject({ method: 'PUT', url: '/api/suggest', payload: { schedule: 'weekly' } });
  assert.equal(svc.trainDue(quiet + 6 * 60_000), false, 'weekly waits longer');
  await app.inject({ method: 'PUT', url: '/api/suggest', payload: { schedule: 'manual' } });
  assert.equal(svc.trainDue(quiet + 400 * 3600_000), false, 'manual never starts by itself');
  assert.equal((await get()).status.training.next, undefined);
});

test('the thresholds pinned for the published release go to the worker, but not for a folder of one\'s own', () => {
  const saved = process.env.HYDOR_SUGGEST_MODEL_DIR;
  try {
    delete process.env.HYDOR_SUGGEST_MODEL_DIR;
    assert.deepEqual(releaseCalibration(), SMALL_MODEL.calibration);
    process.env.HYDOR_SUGGEST_MODEL_DIR = path.join(tmp, 'own-release');
    assert.equal(releaseCalibration(), undefined, 'the pins were measured for the published release only');
  } finally {
    saved === undefined ? delete process.env.HYDOR_SUGGEST_MODEL_DIR : (process.env.HYDOR_SUGGEST_MODEL_DIR = saved);
  }
  // The pin itself: a table for each plan, thresholds that rise with the precision, at precisions Settings allows.
  const cal = SMALL_MODEL.calibration!;
  assert.deepEqual(Object.keys(cal).sort(), ['llm', 'mix', 'slm']);
  const [lo, hi] = SUGGEST_LIMITS.precision;
  for (const [plan, table] of Object.entries(cal)) {
    const points = Object.entries(table).map(([p, theta]) => [Number(p), theta] as const).sort((a, b) => a[0] - b[0]);
    assert.ok(points.length > 0, `${plan} has points`);
    for (const [p, theta] of points) {
      assert.ok(Number.isFinite(p) && p >= lo && p <= hi, `${plan}: precision ${p} is one Settings allows`);
      assert.ok(theta > 0 && theta < 1, `${plan}: threshold ${theta} is between 0 and 1`);
    }
    for (let i = 1; i < points.length; i++) assert.ok(points[i][1] > points[i - 1][1], `${plan}: the threshold rises with the precision (${points[i - 1]} then ${points[i]})`);
  }
  assert.notEqual(cal.mix[String(SUGGEST_DEFAULTS.precision)], undefined, 'the default precision has a measured threshold');
  // The most an agent can set has a threshold of its own in every plan, or it would get the release's last one (0.5's).
  for (const [plan, table] of Object.entries(cal)) assert.notEqual(table[String(hi)], undefined, `${plan} has a threshold for ${hi}, the highest precision Settings allows`);
});

test('with no local copy given, setup downloads the published release, and says why when it cannot', async () => {
  const { SMALL_MODEL } = await import('./pins.ts');
  assert.ok(SMALL_MODEL.revision && SMALL_MODEL.files.length, 'the release is pinned (algoprog/hydor-suggest-49m)');
  const keys = ['HYDOR_SUGGEST_MODEL_DIR', 'HF_ENDPOINT', 'XDG_CACHE_HOME', 'HOME'] as const;
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  // Nothing reaches Hugging Face: its address is a port nothing listens on, and the cache is a scratch folder.
  const cache = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-suggest-cache-'));
  delete process.env.HYDOR_SUGGEST_MODEL_DIR;
  Object.assign(process.env, { HF_ENDPOINT: 'http://127.0.0.1:9', XDG_CACHE_HOME: cache, HOME: cache });
  try {
    const own = new (await import('./service.ts')).SuggestService(db);
    own.configure({ enabled: false });
    own.configure({ enabled: true });
    await until('it to fail', async () => own.state().status.state === 'failed');
    const detail = own.state().status.detail ?? '';
    assert.notEqual(detail, 'The word-suggestion model is not published yet', 'it tried the published release');
    assert.ok(fs.readdirSync(path.join(cache, 'hydor', 'suggest')).some((d) => d.startsWith('hydor-suggest-49m-')), `the release's folder in the cache (${detail})`);
    own.stop();
  } finally {
    for (const k of keys) saved[k] === undefined ? delete process.env[k] : (process.env[k] = saved[k]);
    fs.rmSync(cache, { recursive: true, force: true });
  }
});

test('a new release downloads only the files that changed: the rest is taken from the older release, which is removed a week after no copy of the app has used it', async () => {
  const { SMALL_MODEL } = await import('./pins.ts');
  const saved = { revision: SMALL_MODEL.revision, files: SMALL_MODEL.files };
  const keys = ['HYDOR_SUGGEST_MODEL_DIR', 'HF_ENDPOINT', 'XDG_CACHE_HOME', 'HOME'] as const;
  const env = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  const cache = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-suggest-release-'));
  // Two revisions of a small model: a.bin and replay/c.bin stay the same, b.json changes (to the same size), d.txt is the same size but another file.
  const same = { 'a.bin': 'A'.repeat(5000), 'replay/c.bin': 'C'.repeat(3000) };
  const revs: Record<string, Record<string, string>> = {
    r1111111111111111: { ...same, 'b.json': '{"v":1}', 'd.txt': 'one' },
    r2222222222222222: { ...same, 'b.json': '{"v":2}', 'd.txt': 'two' },
  };
  const filesOf = (rev: string) =>
    Object.entries(revs[rev]).map(([name, body]) => ({ from: name, name, bytes: Buffer.byteLength(body), sha256: crypto.createHash('sha256').update(body).digest('hex') }));
  const asked: string[] = [];
  const server = http.createServer((req, res) => {
    const m = /^\/test\/small\/resolve\/([^/]+)\/(.+)$/.exec(req.url ?? '');
    const body = m ? revs[m[1]]?.[m[2]] : undefined;
    if (body === undefined) return void res.writeHead(404).end();
    asked.push(`${m![1]}/${m![2]}`);
    res.writeHead(200, { 'content-length': Buffer.byteLength(body) });
    res.end(body);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  delete process.env.HYDOR_SUGGEST_MODEL_DIR;
  Object.assign(process.env, { HF_ENDPOINT: `http://127.0.0.1:${(server.address() as { port: number }).port}`, XDG_CACHE_HOME: cache, HOME: cache });
  const noop = () => {};
  const use = (rev: string) => Object.assign(SMALL_MODEL, { repo: 'test/small', revision: rev, files: filesOf(rev) });
  try {
    use('r1111111111111111');
    await setupRelease(noop);
    const old = (await import('./setup.ts')).releaseDir()!;
    assert.equal(asked.length, 4, 'the first release is downloaded whole');
    assert.equal(fs.readFileSync(path.join(old, '.complete'), 'utf8'), 'r1111111111111111');
    assert.ok(fs.existsSync(path.join(old, '.used')), 'the release in use is marked');
    // Another folder of an older release, with a file of the right size that is another file, and one of the wrong size: neither is taken.
    const decoy = path.join(path.dirname(old), 'hydor-suggest-49m-decoy');
    fs.mkdirSync(path.join(decoy, 'replay'), { recursive: true });
    fs.writeFileSync(path.join(decoy, 'b.json'), '{"v":3}');
    fs.writeFileSync(path.join(decoy, 'a.bin'), 'A'.repeat(10));
    // When each was last used: the decoy 8 days ago, one a copy of the app is downloading into just now (no mark yet), and one an hour ago.
    const ago = (d: string, ms: number) => {
      const t = new Date(Date.now() - ms);
      for (const f of ['.complete', '.used', '']) if (fs.existsSync(path.join(d, f))) fs.utimesSync(path.join(d, f), t, t);
    };
    const DAY = 24 * 3600_000;
    const hour = path.join(path.dirname(old), 'hydor-suggest-49m-anhourago');
    const filling = path.join(path.dirname(old), 'hydor-suggest-49m-filling');
    for (const d of [hour, filling]) fs.mkdirSync(d);
    fs.writeFileSync(path.join(hour, '.complete'), 'x');
    fs.writeFileSync(path.join(hour, '.used'), 'x');
    fs.writeFileSync(path.join(filling, 'big.bin.part'), 'x');
    ago(hour, 3600_000);
    ago(decoy, 8 * DAY);

    asked.length = 0;
    use('r2222222222222222');
    const fresh = (await import('./setup.ts')).releaseDir()!;
    assert.notEqual(fresh, old);
    await setupRelease(noop);
    assert.deepEqual(asked.sort(), ['r2222222222222222/b.json', 'r2222222222222222/d.txt'], 'only the changed files were fetched');
    for (const f of SMALL_MODEL.files) assert.equal(fs.readFileSync(path.join(fresh, f.name), 'utf8'), revs.r2222222222222222[f.name], f.name);
    assert.equal(fs.readFileSync(path.join(fresh, '.complete'), 'utf8'), 'r2222222222222222');
    assert.equal(fs.statSync(path.join(fresh, 'a.bin')).ino, fs.statSync(path.join(old, 'a.bin')).ino, 'an unchanged file is a link to the older release’s, not a copy');
    assert.ok(fs.readdirSync(fresh, { recursive: true }).every((n) => !/\.(part|copying)$/.test(String(n))), 'no temporary file is left');
    assert.ok(fs.existsSync(path.join(fresh, '.used')), 'the new release is marked');
    assert.ok(!fs.existsSync(decoy), 'a release no copy used for 8 days is removed');
    assert.ok(fs.existsSync(old) && fs.existsSync(hour) && fs.existsSync(filling), 'one used lately, one used an hour ago and one being downloaded into stay');
    // Another copy of the app on the older revision shares the cache: its folder is not taken away while it uses it, and goes a week after it stops.
    asked.length = 0;
    await setupRelease(noop);
    assert.equal(asked.length, 0, 'nothing is fetched');
    assert.ok(fs.existsSync(old) && fs.existsSync(hour) && fs.existsSync(filling), 'the already-whole path keeps them too');
    ago(old, 8 * DAY);
    ago(filling, 8 * DAY);
    await setupRelease(noop);
    assert.ok(!fs.existsSync(old) && !fs.existsSync(filling), 'on the already-whole path an abandoned one goes');
    assert.ok(fs.existsSync(hour) && fs.existsSync(fresh));
    // tidyReleases alone marks the release too, and takes the time to look at as an argument.
    fs.rmSync(path.join(fresh, '.used'));
    tidyReleases();
    assert.ok(fs.existsSync(path.join(fresh, '.used')));
    tidyReleases(Date.now() + 8 * DAY);
    assert.ok(!fs.existsSync(hour), 'a week after its last use it goes');
    // A release not downloaded whole is not marked, and takes nothing away.
    const keep = path.join(path.dirname(fresh), 'hydor-suggest-49m-keep');
    fs.mkdirSync(keep);
    ago(keep, 30 * DAY);
    fs.rmSync(path.join(fresh, '.complete'));
    tidyReleases();
    assert.ok(fs.existsSync(keep));
    fs.writeFileSync(path.join(fresh, '.complete'), 'r2222222222222222');
    // A model folder of one's own: nothing is taken, nothing marked, nothing removed.
    fs.rmSync(path.join(fresh, '.used'));
    process.env.HYDOR_SUGGEST_MODEL_DIR = path.join(cache, 'own');
    await assert.rejects(setupRelease(noop), /HYDOR_SUGGEST_MODEL_DIR/);
    tidyReleases();
    assert.ok(fs.existsSync(keep) && fs.existsSync(fresh) && !fs.existsSync(path.join(fresh, '.used')));
    delete process.env.HYDOR_SUGGEST_MODEL_DIR;
    tidyReleases();
    assert.ok(!fs.existsSync(keep), 'and with the release as it was, it is removed');
  } finally {
    Object.assign(SMALL_MODEL, saved);
    for (const k of keys) env[k] === undefined ? delete process.env[k] : (process.env[k] = env[k]);
    server.closeAllConnections();
    server.close();
    fs.rmSync(cache, { recursive: true, force: true });
  }
});


// ---- what keeps running, and what stops ----------------------------------------------------------------------------

const flag = (name: string, on: boolean) => (on ? fs.writeFileSync(path.join(fakeDir, name), '') : fs.rmSync(path.join(fakeDir, name), { force: true }));
const put = (payload: object) => app.inject({ method: 'PUT', url: '/api/suggest', payload });
const priv = svc as any;
const exited = (p: ReturnType<typeof spawn>, ms = 4000) => new Promise<boolean>((resolve) => (p.exitCode != null || p.signalCode ? resolve(true) : (p.once('exit', () => resolve(true)), setTimeout(() => resolve(false), ms).unref())));
const sleeper = (marker: string) => spawn('python3', ['-c', 'import time; time.sleep(60)', marker], { stdio: 'ignore' });

test('1: programs are kept in pids.json, ended when the server exits, and an earlier server’s leftovers are ended at start', async () => {
  const pidsFile = path.join(DATA, 'suggest', 'pids.json');
  await put({ enabled: true, llm: 'off' });
  await ask({ surface: 'chat', text: 'wake the worker for the pids' });
  const worker = await until('the worker', async () => svc.pids().worker);
  const kept = JSON.parse(fs.readFileSync(pidsFile, 'utf8')) as { pid: number; kind: string; marker: string }[];
  const mine = kept.find((e) => e.pid === worker)!;
  assert.equal(mine.kind, 'worker');
  assert.match(mine.marker, /worker\.py$/, 'what it was started with, to tell it from another program that gets its id');
  assert.equal(fs.statSync(pidsFile).mode & 0o777, 0o600);
  assert.ok(process.listeners('exit').includes(killAll), 'the programs are ended as the server exits, whatever the way');
  await put({ enabled: false });
  await until('the worker to stop and be forgotten', async () => !alive(worker) && !fs.existsSync(pidsFile));
  // A leftover of an earlier server that still is what was started: ended.
  const a = sleeper('/leftover/worker.py');
  fs.writeFileSync(pidsFile, JSON.stringify([{ pid: a.pid, kind: 'worker', marker: '/leftover/worker.py' }]));
  assert.equal(reapLeftovers(), 1);
  assert.ok(await exited(a), 'the leftover was ended');
  // The same id given to another program since: left alone.
  const b = sleeper('/something/else');
  fs.writeFileSync(pidsFile, JSON.stringify([{ pid: b.pid, kind: 'llama', marker: '/leftover/model.gguf' }, { pid: process.pid, kind: 'worker', marker: 'node' }, { pid: 1, kind: 'worker', marker: 'init' }]));
  assert.equal(reapLeftovers(), 0);
  assert.ok(alive(b.pid!), 'a process that is not what was started is not touched');
  assert.ok(!fs.existsSync(pidsFile), 'and the list is cleared');
  b.kill('SIGKILL');
  // Everything tracked is ended at once (what runs at the server's exit): train.py with SIGTERM (it saves where it is),
  // llama-server and the worker outright, even one that blocks or ignores SIGTERM (a server started from a shell that
  // blocks it hands that on to what it starts).
  const c = sleeper('/tracked/train.py');
  track('train', c, '/tracked/train.py');
  const deaf = spawn('python3', ['-c', 'import signal, time; signal.signal(signal.SIGTERM, signal.SIG_IGN); time.sleep(60)', '/tracked/model.gguf'], { stdio: 'ignore' });
  track('llama', deaf, '/tracked/model.gguf');
  assert.ok(fs.existsSync(pidsFile));
  killAll();
  assert.ok(await exited(c), 'train.py ended');
  assert.ok(await exited(deaf), 'a llama-server that ignores SIGTERM ended all the same');
  // The list stays for the next start, which finds nothing left to end and clears it.
  assert.ok(fs.existsSync(pidsFile), 'kept for the next start');
  assert.equal(reapLeftovers(), 0);
  assert.ok(!fs.existsSync(pidsFile));
});

test('a learning run an earlier server left gets time to save its place, and a new run waits for it', async () => {
  // It saves at the end of its step: here that takes 4 seconds after SIGTERM, longer than the 3 seconds other leftovers get.
  const saved = path.join(tmp, 'leftover-saved.txt');
  const slow = spawn('python3', ['-c', 'import signal, sys, time\ndef bye(*a):\n    time.sleep(4)\n    open(sys.argv[1], "w").write("saved")\n    sys.exit(143)\nsignal.signal(signal.SIGTERM, bye)\ntime.sleep(60)', saved, '/leftover/train.py'], { stdio: 'ignore' });
  await sleep(400);
  const pidsFile = path.join(DATA, 'suggest', 'pids.json');
  fs.mkdirSync(path.dirname(pidsFile), { recursive: true });
  fs.writeFileSync(pidsFile, JSON.stringify([{ pid: slow.pid, kind: 'train', marker: '/leftover/train.py' }]));
  assert.equal(reapLeftovers(), 1);
  assert.equal(leftoverTraining(), true, 'still saving: a new run waits');
  await until('the leftover to save and end', () => fs.existsSync(saved) && !leftoverTraining(), 15_000);
  assert.equal(fs.readFileSync(saved, 'utf8'), 'saved', 'not killed before it saved');
});

test('2: turning it off while the worker starts stops it, and one that is stopped while a port is found starts nothing', async () => {
  flag('slowstart', true);
  const before = logLines().length;
  await put({ enabled: true, llm: 'off' });
  await ask({ surface: 'chat', text: 'start slowly' });
  const boot = (await until('the worker process', async () => logLines().slice(before).find((l) => l.boot))).boot as number;
  assert.ok(alive(boot));
  await put({ enabled: false });
  await until('the starting worker to be stopped', async () => !alive(boot));
  await sleep(2500);
  assert.equal((await get()).status.state, 'off');
  assert.equal(svc.pids().worker, undefined);
  assert.ok(!logLines().slice(before).some((l) => l.op === 'load'), 'it never got to load');
  flag('slowstart', false);
  // The language model: a stop while a port is being found.
  const argsFile = path.join(fakeDir, 'llama-args.json');
  fs.rmSync(argsFile, { force: true });
  const llm = new LlamaServer(() => {});
  const p1 = llm.start({ binary: fakeLlama, gguf, threads: 1 });
  llm.stop('Turned off');
  assert.equal(await p1, null);
  await sleep(700);
  assert.equal(llm.pid, undefined);
  assert.ok(!fs.existsSync(argsFile), 'nothing was started');
  assert.deepEqual(llm.state, { state: 'off', detail: 'Turned off' }, 'and the state is the stop’s');
  // A stop and then a start (a size changed) is a new start, not the old one still going.
  const q1 = llm.start({ binary: fakeLlama, gguf, threads: 1 });
  llm.stop();
  const q2 = llm.start({ binary: fakeLlama, gguf, threads: 1 });
  assert.notEqual(q1, q2);
  assert.equal(await q1, null);
  const url = await q2;
  assert.match(url ?? '', /^http:\/\/127\.0\.0\.1:\d+$/);
  const pid = llm.pid!;
  llm.stop();
  await until('it to stop', async () => !alive(pid));
});

test('3: the language model’s download is one at a time for each size, and not tried again for ten minutes after a failure', async () => {
  await put({ enabled: true, llm: 'on', quant: 'q8' });
  priv.llmPrepFailed.clear();
  const saved = process.env.HYDOR_SUGGEST_GGUF;
  process.env.HYDOR_SUGGEST_GGUF = path.join(tmp, 'not-there.gguf');
  try {
    const p1 = priv.prepareLlm();
    const p2 = priv.prepareLlm();
    assert.equal(p1, p2, 'the second asks the first’s download');
    assert.equal(await p1, false);
    assert.match(svc.llm.state.detail ?? '', /does not exist/);
    assert.equal(svc.llm.state.state, 'failed');
    // A few seconds on, it is not tried again (a retry would fail and say so once more): asked many times, once it failed.
    let failures = 0;
    const note = svc.llm.note.bind(svc.llm);
    svc.llm.note = (st) => (st.state === 'failed' && failures++, note(st));
    assert.equal(await priv.prepareLlm(), false);
    assert.equal(await priv.prepareLlm(), false);
    assert.equal(failures, 0, 'no new attempt within the ten minutes');
    svc.llm.note = note;
    // A change of the size (or of the language model) lifts it.
    await put({ quant: 'q4' });
    process.env.HYDOR_SUGGEST_GGUF = gguf;
    assert.equal(await priv.prepareLlm(), true);
  } finally {
    process.env.HYDOR_SUGGEST_GGUF = saved;
    svc.llm.reset();
    await put({ quant: 'q8', llm: 'off' });
  }
});

test('4 and 5: a download with no data for a while is given up, turning it off stops downloads and commands, and the small model does not wait for the language model', async () => {
  await assert.rejects(withStall(undefined, 200, (sig) => new Promise((_, rej) => sig.addEventListener('abort', () => rej(new Error('aborted'))))), /no data came/);
  assert.equal(
    await withStall(undefined, 300, async (_s, alive) => {
      for (let i = 0; i < 8; i++) (alive(), await sleep(80));
      return 'done';
    }),
    'done',
    'a download that goes on is not a stalled one',
  );
  const ac = new AbortController();
  let inner: AbortSignal | undefined;
  const w = withStall(ac.signal, 60_000, (sig) => ((inner = sig), new Promise((_, rej) => sig.addEventListener('abort', () => rej(new Error('aborted'))))));
  ac.abort();
  await assert.rejects(w, /^Error: aborted$/);
  assert.ok(inner!.aborted);
  // A server that sends a few bytes and then nothing: the stall ends it; so does turning off.
  const hold = http.createServer((_req, res) => {
    res.writeHead(200, { 'content-length': '1000' });
    res.write('0123456789');
  });
  await new Promise<void>((r) => hold.listen(0, '127.0.0.1', r));
  const port = (hold.address() as { port: number }).port;
  const file = { from: 'x', name: 'x.bin', bytes: 1000, sha256: '0'.repeat(64) };
  const dl = (dir: string, sig: AbortSignal, alive: () => void) => downloadFiles(dir, [file], { url: () => `http://127.0.0.1:${port}/x`, mark: 'm', signal: sig, progress: alive });
  try {
    const t0 = Date.now();
    await assert.rejects(withStall(undefined, 400, (sig, alive) => dl(path.join(tmp, 'dl1'), sig, alive)), /no data came/);
    assert.ok(Date.now() - t0 < 5000);
    const off = new AbortController();
    setTimeout(() => off.abort(), 200);
    const t1 = Date.now();
    await assert.rejects(withStall(off.signal, 60_000, (sig, alive) => dl(path.join(tmp, 'dl2'), sig, alive)));
    assert.ok(Date.now() - t1 < 5000, 'turning off ends the download at once');
  } finally {
    hold.closeAllConnections();
    hold.close();
  }
  // A command (pip, uv) that is running is killed.
  const pidFile = path.join(tmp, 'cmd.pid');
  const stop = new AbortController();
  const cmd = runCommand('sh', ['-c', `echo $$ > ${pidFile}; exec sleep 60`], 'Installing', () => {}, stop.signal);
  const cmdPid = Number(await until('the command', async () => (fs.existsSync(pidFile) ? fs.readFileSync(pidFile, 'utf8').trim() : null)));
  stop.abort();
  await assert.rejects(cmd, /Stopped/);
  await until('the command to be gone', async () => !alive(cmdPid));
  // The small model is ready when its own files are: the language model's download goes on without holding it.
  await put({ enabled: true, llm: 'on' });
  let asked = 0;
  priv.prepareLlm = () => (asked++, new Promise(() => {}));
  try {
    const ready = await Promise.race([priv.ensureSetup(), sleep(2000).then(() => 'waited')]);
    assert.equal(ready, true, 'set up while the download is not finished');
    assert.equal(asked, 1, 'and the download was started');
  } finally {
    delete priv.prepareLlm;
    await put({ llm: 'off' });
  }
});

const addTyped = async (text: string) => {
  // A message written after the last run began, and before this one.
  await sleep(20);
  chunk.run('claude:typed', 'user', Date.now() - 5, text);
};
const workFile = (f: string) => path.join(personalDir(), 'train', f);

test('6, 7 and the exit codes: a stopped run goes on with the same texts, no text stays behind, learning off clears what is left, and 3 is "nothing to learn"', async () => {
  await put({ enabled: true, personalise: true, schedule: 'manual', llm: 'off', trainThreads: 1 });
  await app.inject({ method: 'DELETE', url: '/api/suggest/personal' });
  const trains = () => logLines().filter((l) => l.train);
  const n0 = trains().length;
  flag('trainhold', true);
  await addTyped('A message for the stopped run, written before it');
  await app.inject({ method: 'POST', url: '/api/suggest/train' });
  const first = await until('the first run', async () => trains()[n0]);
  // Something is written while it runs, and it is stopped (turning it off ends it).
  await addTyped('A message written after the run began, which must wait for the next');
  await put({ enabled: false });
  await until('the run to end', async () => !svc.trainer.active);
  assert.ok(!fs.existsSync(workFile('texts.jsonl')), 'the texts do not stay behind a stopped run');
  assert.ok(fs.existsSync(workFile('job.json')) && fs.existsSync(workFile('out')), 'its resume state does');
  flag('trainhold', false);
  await put({ enabled: true });
  await app.inject({ method: 'POST', url: '/api/suggest/train' });
  const second = await until('the run again', async () => trains()[n0 + 1]);
  assert.equal(second.sha, first.sha, 'the same texts come back (what was written since is not in them)');
  assert.equal(second.texts, first.texts);
  await until('it to finish', async () => !svc.trainer.active && fs.existsSync(path.join(personalDir(), 'model.safetensors')));
  assert.ok(!fs.existsSync(workFile('texts.jsonl')) && !fs.existsSync(workFile('job.json')));
  // The message that waited is in the next run.
  await sleep(20);
  const third = trains().length;
  await app.inject({ method: 'POST', url: '/api/suggest/train' });
  await until('the next run', async () => trains().length === third + 1);
  assert.equal(trains()[third].texts, first.texts + 1, 'all the writing again, with the one written since');
  assert.equal(trains()[third].args[trains()[third].args.indexOf('--init') + 1], release, 'from the published model');
  await until('it to finish', async () => !svc.trainer.active);
  // A failure leaves no texts; 3 is nothing to learn from (not a failure), 2 is a failure (a wrong command line).
  for (const [name, state, detail] of [
    ['trainfail', 'failed', /exit 1/],
    ['traincode2', 'failed', /exit 2/],
    ['trainnothing', 'idle', /Nothing new/],
  ] as const) {
    flag(name, true);
    await addTyped(`A message for the ${name} run`);
    const k = trains().length;
    await app.inject({ method: 'POST', url: '/api/suggest/train' });
    await until(`the ${name} run`, async () => trains().length === k + 1 && !svc.trainer.active);
    const t = (await get()).status.training;
    assert.equal(t.state, state, name);
    assert.match(t.detail ?? '', detail, name);
    assert.ok(!fs.existsSync(workFile('texts.jsonl')), `${name}: no texts left`);
    flag(name, false);
  }
  // Learning turned off: a run stops, and what it left goes, the resume state too.
  flag('trainhold', true);
  await addTyped('A message for the run that is turned off');
  const k = trains().length;
  await app.inject({ method: 'POST', url: '/api/suggest/train' });
  await until('the run', async () => trains().length === k + 1);
  await put({ personalise: false });
  await until('the run to end', async () => !svc.trainer.active);
  assert.ok(!fs.existsSync(workFile('job.json')) && !fs.existsSync(workFile('out')) && !fs.existsSync(path.join(personalDir(), 'train')), 'nothing of the run is left');
  flag('trainhold', false);
  await put({ personalise: true });
});

test('13: forgetting a run in progress, or turning learning off while it sets up, puts no model in', async () => {
  await app.inject({ method: 'DELETE', url: '/api/suggest/personal' });
  const trains = () => logLines().filter((l) => l.train);
  flag('trainhold', true);
  await addTyped('A message for a run that is forgotten');
  const k = trains().length;
  await app.inject({ method: 'POST', url: '/api/suggest/train' });
  await until('the run', async () => trains().length === k + 1);
  await app.inject({ method: 'DELETE', url: '/api/suggest/personal' });
  flag('trainhold', false);
  await until('the run to end', async () => !svc.trainer.active);
  await sleep(300);
  assert.ok(!fs.existsSync(path.join(personalDir(), 'model.safetensors')), 'the forgotten run did not put its model in');
  assert.equal((await get()).status.model.kind, 'base');
  // Settings that changed while it waited for the set-up are asked again.
  await addTyped('A message that must not be learned from');
  const before = trains().length;
  svc.train();
  await put({ personalise: false });
  await sleep(500);
  assert.equal(trains().length, before, 'learning was turned off before it began');
  assert.equal(svc.trainer.active, false);
  await put({ personalise: true });
});

// ---- pause, resume and stop ----------------------------------------------------------------------------------------

const trainLog = () => logLines().filter((l) => l.train);
const trainState = async () => (await get()).status.training;
const post = (url: string) => app.inject({ method: 'POST', url });
const del = (url: string) => app.inject({ method: 'DELETE', url });
const PAUSE = 'suggest.train.paused';
const startHeld = async (text: string) => {
  flag('trainhold', true);
  await addTyped(text);
  const k = trainLog().length;
  await post('/api/suggest/train');
  const first = await until('the run', async () => trainLog()[k]);
  await until('its first progress', async () => (await trainState()).progress?.done === 1);
  return { k, first };
};
const resetTraining = async () => {
  flag('trainhold', false);
  flag('traingpufail', false);
  await put({ enabled: true, personalise: true, schedule: 'nightly', llm: 'off', trainThreads: 1, trainGpu: true });
  await del('/api/suggest/personal');
  kvSet(db, PAUSE, 'null');
  kvSet(db, 'suggest.train.gpu.hold', 'null');
};

test('pause: the run stops where it is, the schedule is held, it survives a restart, and Resume goes on with the same texts', async () => {
  await resetTraining();
  const far = Date.now() + 40 * 24 * 3600_000;
  assert.equal(svc.trainDue(far), true, 'due when nothing holds it');
  assert.equal((await post('/api/suggest/train/pause')).statusCode, 409, 'nothing is running');
  const { k, first } = await startHeld('A message for the paused run');
  const p = await post('/api/suggest/train/pause');
  assert.equal(p.statusCode, 200);
  assert.equal(p.json().status.training.state, 'paused', 'paused at once, while the process is still ending');
  assert.deepEqual(p.json().status.training.progress, { done: 1, total: 2 });
  await until('the run to end', async () => !svc.trainer.active);
  const t = await trainState();
  assert.equal(t.state, 'paused');
  assert.deepEqual(t.progress, { done: 1, total: 2 });
  assert.equal(t.next, undefined, 'no time is promised while it is paused');
  assert.equal(t.detail, undefined);
  assert.equal(svc.trainDue(far), false, 'the schedule starts nothing while it is paused');
  assert.ok(fs.existsSync(workFile('job.json')) && fs.existsSync(workFile('out')), 'its work stays for Resume');
  assert.ok(!fs.existsSync(workFile('texts.jsonl')), 'the texts do not');
  assert.equal(trainLog().length, k + 1);
  assert.equal((await post('/api/suggest/train/pause')).statusCode, 409, 'already paused');
  await priv.check();
  assert.equal(trainLog().length, k + 1, 'the scheduled check starts nothing');
  // A server that starts again on the same database still has it paused.
  const again = new SuggestService(db);
  try {
    const st = again.state().status.training;
    assert.equal(st.state, 'paused');
    assert.deepEqual(st.progress, { done: 1, total: 2 });
    assert.equal(again.trainDue(far), false);
  } finally {
    again.stop();
  }
  // Resume (Retrain now does it too): the same texts, from the same resume state.
  flag('trainhold', false);
  await addTyped('Written while it was paused: not in the paused run’s texts');
  const r = await post('/api/suggest/train');
  assert.equal(r.statusCode, 200);
  assert.notEqual(r.json().status.training.state, 'paused');
  const second = await until('the run again', async () => trainLog()[k + 1]);
  assert.equal(second.sha, first.sha, 'the same texts come back');
  assert.equal(second.texts, first.texts);
  await until('it to finish', async () => !svc.trainer.active && fs.existsSync(path.join(personalDir(), 'model.safetensors')));
  assert.equal(kvGet(db, PAUSE), 'null');
  assert.equal((await trainState()).state, 'waiting', 'the schedule goes on');
  assert.equal(svc.trainDue(far), true);
});

test('pause: during "Reading what you wrote", before train.py starts, it also ends as paused', async () => {
  await resetTraining();
  await addTyped('A message read while the pause comes');
  const k = trainLog().length;
  svc.train();
  while (!svc.trainer.active) await Promise.resolve();
  assert.equal(svc.trainer.state.detail, 'Reading what you wrote');
  assert.equal(svc.pause().status.training.state, 'paused');
  await until('the run to end', async () => !svc.trainer.active);
  await sleep(200);
  assert.equal(trainLog().length, k, 'train.py never started');
  assert.equal((await trainState()).state, 'paused');
  await post('/api/suggest/train');
  await until('the run to finish', async () => trainLog().length === k + 1 && !svc.trainer.active);
  assert.equal((await trainState()).state, 'waiting');
});

test('a new published model: the next run learns from it even with nothing new written, and a paused run from the old one starts over', async () => {
  await resetTraining();
  const base = `dir:${release}`;
  assert.equal(baseId(), base);
  const state = () => JSON.parse(fs.readFileSync(path.join(personalDir(), 'state.json'), 'utf8'));
  const setBase = (b: string | null) => {
    const f = path.join(personalDir(), 'state.json');
    const { base: _, ...rest } = state();
    fs.writeFileSync(f, JSON.stringify(b === null ? rest : { ...rest, base: b }));
  };
  await addTyped('A message for the model that is made, then replaced by a newer one');
  let k = trainLog().length;
  await post('/api/suggest/train');
  await until('the first run', async () => trainLog().length === k + 1 && !svc.trainer.active && hasModel());
  assert.equal(state().base, base, 'the model says what it was learnt from');
  await post('/api/suggest/train');
  await until('nothing new', async () => /Nothing new/.test((await trainState()).detail ?? ''));
  assert.equal(trainLog().length, k + 1, 'the same base and nothing written: nothing to learn');
  // Another base, and one made by an older version (none written): a run goes ahead with nothing new written.
  for (const was of ['an older published model', null]) {
    setBase(was);
    k = trainLog().length;
    await post('/api/suggest/train');
    await until('the run', async () => trainLog().length === k + 1 && !svc.trainer.active);
    assert.equal(state().base, base, `learnt again from the new one (was ${was})`);
    assert.ok(hasModel());
  }
  await post('/api/suggest/train');
  await until('nothing new again', async () => /Nothing new/.test((await trainState()).detail ?? ''));
  assert.equal(trainLog().length, k + 1, 'and then it is up to date');

  // A paused run goes on only from the same base.
  for (const was of ['an older published model', null]) {
    await del('/api/suggest/personal');
    const { first } = await startHeld(`A message for the paused run (base: ${was})`);
    await post('/api/suggest/train/pause');
    await until('the run to end', async () => !svc.trainer.active);
    const job = JSON.parse(fs.readFileSync(workFile('job.json'), 'utf8'));
    assert.equal(job.base, base, 'the run says what it started from');
    fs.writeFileSync(workFile('job.json'), JSON.stringify(was === null ? { ...job, base: undefined } : { ...job, base: was }));
    fs.writeFileSync(path.join(workFile('out'), 'left-by-the-old-run'), '');
    flag('trainhold', false);
    await addTyped('Written while it was paused: a run that starts over has it');
    k = trainLog().length;
    await post('/api/suggest/train');
    const second = await until('the run again', async () => trainLog()[k]);
    await until('it to finish', async () => !svc.trainer.active && hasModel());
    assert.notEqual(second.sha, first.sha, `it started over with the texts as they are now (was ${was})`);
    assert.equal(second.texts, first.texts + 1);
    assert.ok(!fs.existsSync(path.join(personalDir(), 'left-by-the-old-run')), 'what the old run left is gone: its resume state was not used');
    assert.equal(state().base, base, 'the model is from the current base');
  }
});

test('stop: what the run learned so far is dropped, the schedule waits its usual gap, and a paused run can be stopped too', async () => {
  await resetTraining();
  assert.equal((await del('/api/suggest/train')).statusCode, 409, 'nothing is running or paused');
  await startHeld('A message for the stopped run');
  const t0 = Date.now();
  const r = await del('/api/suggest/train');
  assert.equal(r.statusCode, 200);
  assert.notEqual(r.json().status.training.state, 'running');
  await until('the run to end', async () => !svc.trainer.active);
  assert.ok(!fs.existsSync(path.join(personalDir(), 'train')), 'its work is gone, the resume state too');
  assert.ok(Number(kvGet(db, 'suggest.train.at')) >= t0, 'it counts as an attempt');
  const t = await trainState();
  assert.equal(t.state, 'waiting');
  assert.equal(t.detail, undefined);
  assert.ok(t.next! >= t0 + 19 * 3600_000, 'the next run waits its usual gap');
  assert.ok(!hasModel(), 'nothing was put in');
  // Paused, then stopped.
  await startHeld('A message for the run that is paused and then stopped');
  await post('/api/suggest/train/pause');
  await until('the run to end', async () => !svc.trainer.active);
  assert.equal((await trainState()).state, 'paused');
  const s2 = await del('/api/suggest/train');
  assert.equal(s2.statusCode, 200);
  assert.equal(s2.json().status.training.state, 'waiting');
  assert.equal(kvGet(db, PAUSE), 'null');
  assert.ok(!fs.existsSync(path.join(personalDir(), 'train')));
  assert.equal((await del('/api/suggest/train')).statusCode, 409, 'nothing left to stop');
  assert.equal((await post('/api/suggest/train/pause')).statusCode, 409);
  // Stopped while it is being paused (the process has not ended yet): the stop wins.
  await startHeld('A message for a pause that is stopped as it ends');
  await post('/api/suggest/train/pause');
  await del('/api/suggest/train');
  await until('the run to end', async () => !svc.trainer.active);
  assert.ok(!fs.existsSync(path.join(personalDir(), 'train')));
  assert.equal((await trainState()).state, 'waiting');
  flag('trainhold', false);
});
const hasModel = () => fs.existsSync(path.join(personalDir(), 'model.safetensors'));

test('pause: train.py gets time to save its resume state, a stop does not wait for it', async () => {
  await resetTraining();
  const was = { ...GRACE };
  Object.assign(GRACE, { stop: 300, pause: 5000 });
  flag('trainslowterm', true);
  try {
    await startHeld('A message for a run that is slow to leave when paused');
    const saved = () => logLines().filter((l) => l.termsaved).length;
    const n = saved();
    await post('/api/suggest/train/pause');
    await until('the run to end', async () => !svc.trainer.active);
    assert.equal(saved(), n + 1, 'it was not killed before it had saved (it needs a second)');
    // Stopped (or paused, then stopped), it is killed soon.
    await del('/api/suggest/train');
    await startHeld('A message for a run that is stopped');
    const m = saved();
    const t0 = Date.now();
    await del('/api/suggest/train');
    await until('the run to end', async () => !svc.trainer.active);
    assert.ok(Date.now() - t0 < 900, 'killed after the short wait');
    await sleep(1200);
    assert.equal(saved(), m, 'and never saved');
  } finally {
    Object.assign(GRACE, was);
    flag('trainslowterm', false);
    flag('trainhold', false);
  }
});

test('pause: turning learning off, word suggestions off, or Forget clears it', async () => {
  for (const [what, act] of [
    ['learning off', () => put({ personalise: false })],
    ['word suggestions off', () => put({ enabled: false })],
    ['forget', () => del('/api/suggest/personal')],
  ] as const) {
    await resetTraining();
    await startHeld(`A message for the run paused, then ${what}`);
    await post('/api/suggest/train/pause');
    await until('the run to end', async () => !svc.trainer.active);
    assert.equal((await trainState()).state, 'paused', what);
    await act();
    assert.equal(kvGet(db, PAUSE), 'null', what);
    assert.notEqual((await trainState()).state, 'paused', what);
    if (what === 'learning off') assert.ok(!fs.existsSync(path.join(personalDir(), 'train')), 'and its work goes');
    assert.equal((await post('/api/suggest/train/pause')).statusCode, 409, what);
  }
  flag('trainhold', false);
  await put({ enabled: true, personalise: true });
});

// ---- the graphics card -----------------------------------------------------------------------------------------------

const cards = [
  '0, NVIDIA GeForce RTX 4090, 21070, 0',
  '1, NVIDIA GeForce RTX 4090, 24082, 10',
  '2, NVIDIA GeForce RTX 3080, 3000, 0',
  '3, NVIDIA GeForce RTX 4090, 24066, 80',
].join('\n');
const smiOf = (rows: string | null, cuda = '12.4', calls: string[][] = []) => async (args: string[]) => {
  calls.push(args);
  if (rows == null) return null;
  return args.length ? rows : `Mon\n| NVIDIA-SMI 550.54     Driver Version: 550.54     CUDA Version: ${cuda}     |\n`;
};
const choose = (o: Partial<Parameters<typeof chooseDevice>[0]> = {}) => chooseDevice({ enabled: true, platform: 'linux', arch: 'x64', env: {}, smi: smiOf(cards), lookGapMs: 0, ...o });

test('the graphics card: the setting, a Mac, and the card with the most memory free that is not busy', async () => {
  const calls: string[][] = [];
  assert.deepEqual(await choose({ enabled: false, smi: smiOf(cards, '12.4', calls) }), { device: { kind: 'cpu' } }, 'the setting off: the processor, no reason');
  assert.deepEqual(await chooseDevice({ enabled: true, platform: 'darwin', arch: 'arm64', env: {}, smi: smiOf(cards, '12.4', calls) }), { device: { kind: 'mps', name: 'Apple silicon' } }, 'a Mac with Apple silicon');
  assert.equal(calls.length, 0, 'nvidia-smi was not asked about');
  assert.equal((await chooseDevice({ enabled: true, platform: 'darwin', arch: 'x64', env: {}, smi: smiOf(cards) })).device.kind, 'cpu');
  assert.equal((await chooseDevice({ enabled: true, platform: 'win32', arch: 'arm64', env: {}, smi: smiOf(cards) })).device.kind, 'cpu');
  const best = await choose({ smi: smiOf(cards, '12.4', calls) });
  assert.deepEqual(best, { device: { kind: 'cuda', name: 'NVIDIA GeForce RTX 4090', index: 1, freeMb: 24082 }, tag: 'cu124' }, 'card 1: the most free, under half busy');
  assert.deepEqual(calls[0], ['--query-gpu=index,name,memory.free,utilization.gpu', '--format=csv,noheader,nounits']);
  assert.equal((await choose({ platform: 'win32' })).device.kind, 'cuda', 'Windows too');
  // The server's own CUDA_VISIBLE_DEVICES: only those listed; an empty list is none.
  assert.equal((await choose({ env: { CUDA_VISIBLE_DEVICES: '0,3' } })).device.index, 0, 'of 0 and 3, the one with room and not busy');
  assert.equal((await choose({ env: { CUDA_VISIBLE_DEVICES: '3,2,0' } })).device.index, 0);
  const none = await choose({ env: { CUDA_VISIBLE_DEVICES: '' } });
  assert.equal(none.device.kind, 'cpu');
  assert.match(none.why!, /CUDA_VISIBLE_DEVICES/);
  assert.match((await choose({ env: { CUDA_VISIBLE_DEVICES: '7' } })).why!, /CUDA_VISIBLE_DEVICES/, 'a number that is no card');
  assert.match((await choose({ env: { CUDA_VISIBLE_DEVICES: 'GPU-0a1b2c3d-1111' } })).why!, /CUDA_VISIBLE_DEVICES/, 'a card named by its id cannot be matched: none');
  // Neither the card too full nor the one too busy.
  const room = await choose({ env: { CUDA_VISIBLE_DEVICES: '2,3' } });
  assert.equal(room.device.kind, 'cpu');
  assert.match(room.why!, /4 GB free/);
  const edge = (free: number, util: number) => choose({ smi: smiOf(`0, Card, ${free}, ${util}`) });
  assert.equal((await edge(4096, 49)).device.kind, 'cuda', '4 GB free and 49% busy are enough');
  assert.equal((await edge(4095, 0)).device.kind, 'cpu', 'a megabyte short');
  assert.equal((await edge(24000, 50)).device.kind, 'cpu', 'half busy is too busy');
  assert.match((await choose({ smi: smiOf(null) })).why!, /No NVIDIA/, 'no nvidia-smi: no card');
  assert.match((await choose({ smi: smiOf('') })).why!, /No NVIDIA/, 'no card listed');
  assert.match((await choose({ smi: smiOf('garbage\n0, Card, [N/A], [N/A]') })).why!, /No NVIDIA/, 'a card that says nothing of its memory is left out');
});

test('the graphics card: one no other program uses comes first, a model server’s card is shared while it stays idle with room to spare, and HYDOR_SUGGEST_GPUS limits the cards', async () => {
  const uuids = ['0, GPU-aaaa-0000', '1, GPU-bbbb-1111', '2, GPU-cccc-2222', '3, GPU-dddd-3333'].join('\n');
  // Each question answered as nvidia-smi would: the cards, their UUIDs, the programs on them, or the driver's header.
  const smiWith = (apps: string) => async (args: string[]) =>
    !args.length ? '| NVIDIA-SMI 550.54  Driver Version: 550.54  CUDA Version: 12.4 |' : args[0].startsWith('--query-compute-apps') ? apps : args[0] === '--query-gpu=index,uuid' ? uuids : cards;
  assert.deepEqual([...othersByCard(uuids, 'GPU-bbbb-1111, 1530\nGPU-bbbb-1111, 386\nGPU-aaaa-0000, 200\nnonsense\nGPU-zzzz, 9000')], [[1, 1530], [0, 200]], 'the largest program on each card; unknown cards and lines passed over');
  const vllm = await choose({ smi: smiWith('GPU-bbbb-1111, 1530') });
  assert.equal(vllm.device.index, 0, 'card 1 holds a model server: the next card with room');
  const small = await choose({ smi: smiWith('GPU-bbbb-1111, 300') });
  assert.equal(small.device.index, 1, "a desktop's small use leaves the card in");
  // Cards as nvidia-smi answers them: the card query (counted; the k-th call gets rows(k)), the UUIDs, the programs, the header.
  const answer = (rows: string | null | ((k: number) => string | null), apps: string, calls = { n: 0 }) => async (args: string[]) => {
    if (!args.length) return '| NVIDIA-SMI 550.54  Driver Version: 550.54  CUDA Version: 12.4 |';
    if (args[0].startsWith('--query-compute-apps')) return apps;
    if (args[0] === '--query-gpu=index,uuid') return uuids;
    const k = calls.n++;
    return typeof rows === 'function' ? rows(k) : rows;
  };
  const serversOnBoth = 'GPU-aaaa-0000, 4000\nGPU-bbbb-1111, 1024';
  // Both servers idle: card 1 has the most free, and the run may take what is free less the spare.
  assert.deepEqual(await choose({ smi: answer(cards, serversOnBoth) }), { device: { kind: 'cuda', name: 'NVIDIA GeForce RTX 4090', index: 1, freeMb: 24082 - GPU_SPARE_MB }, tag: 'cu124' }, 'a model server on each of cards 0 and 1, both idle: card 1 is shared');
  // A busy server's card is passed over for an idle one; 19% busy still counts as idle, 20% does not.
  const busy = `0, NVIDIA GeForce RTX 4090, 21070, 0\n1, NVIDIA GeForce RTX 4090, 24082, 25`;
  assert.deepEqual(await choose({ smi: answer(busy, serversOnBoth) }), { device: { kind: 'cuda', name: 'NVIDIA GeForce RTX 4090', index: 0, freeMb: 21070 - GPU_SPARE_MB }, tag: 'cu124' }, 'card 1 is 25% busy under its server: card 0, idle, is shared');
  const nearly = `0, NVIDIA GeForce RTX 4090, 21070, ${GPU_SHARED_BUSY_MAX - 1}\n1, NVIDIA GeForce RTX 4090, 24082, 45`;
  assert.equal((await choose({ smi: answer(nearly, serversOnBoth) })).device.index, 0, 'one point under the busy limit is still idle');
  // Every server's card busy: not shared, the processor, and the why says so. Exactly at the limit is busy.
  const allBusy = `0, NVIDIA GeForce RTX 4090, 21070, ${GPU_SHARED_BUSY_MAX}\n1, NVIDIA GeForce RTX 4090, 24082, 45`;
  const bothBusy = await choose({ smi: answer(allBusy, serversOnBoth) });
  assert.equal(bothBusy.device.kind, 'cpu', 'every card a model server is on is busy: the processor');
  assert.match(bothBusy.why!, /model server on it that is busy/, 'why: a model server is on each card and busy');
  // Room beside the server: 6 GB free is enough to share (the run takes 4 GB); 6143 MiB is not.
  assert.deepEqual(await choose({ smi: answer('0, Card, 6144, 0', 'GPU-aaaa-0000, 4000') }), { device: { kind: 'cuda', name: 'Card', index: 0, freeMb: 4096 }, tag: 'cu124' }, 'a server on the only card, 6 GB free: shared, the run takes 4 GB');
  const tight = await choose({ smi: answer('0, Card, 6143, 0', 'GPU-aaaa-0000, 4000') });
  assert.equal(tight.device.kind, 'cpu', 'a server on the only card, 6143 MiB free: not shared');
  assert.match(tight.why!, /too little memory/, 'why: too little memory beside the server');
  // The looks: a shared card is looked at GPU_SHARED_LOOKS times, and each look must show it idle with room.
  const looksOf = (...rows: (string | null)[]) => (k: number) => rows[Math.min(k, rows.length - 1)];
  const idle = '0, NVIDIA GeForce RTX 4090, 21070, 0\n1, NVIDIA GeForce RTX 4090, 24082, 10';
  const calls = { n: 0 };
  const allIdle = await choose({ smi: answer(looksOf(idle), serversOnBoth, calls) });
  assert.deepEqual(allIdle.device, { kind: 'cuda', name: 'NVIDIA GeForce RTX 4090', index: 1, freeMb: 24082 - GPU_SPARE_MB }, 'three looks, all idle: card 1 is shared');
  assert.equal(calls.n, GPU_SHARED_LOOKS, 'the card was asked about once for each look');
  assert.equal((await choose({ smi: answer(looksOf(idle, '0, NVIDIA GeForce RTX 4090, 21070, 0\n1, NVIDIA GeForce RTX 4090, 24082, 60', idle), serversOnBoth) })).device.index, 0, 'card 1 at 60% in one look: card 0 is chosen');
  const busyLast = await choose({ smi: answer(looksOf(idle, idle, '0, NVIDIA GeForce RTX 4090, 21070, 25\n1, NVIDIA GeForce RTX 4090, 24082, 30'), serversOnBoth) });
  assert.equal(busyLast.device.kind, 'cpu', 'both cards busy in the last look: the processor');
  assert.match(busyLast.why!, /model server on it that is busy/);
  assert.equal((await choose({ smi: answer(looksOf(idle, idle, '0, NVIDIA GeForce RTX 4090, 21070, 0\n1, NVIDIA GeForce RTX 4090, 5000, 10'), serversOnBoth) })).device.index, 0, 'card 1 down to 5000 MiB free in a later look: card 0');
  assert.equal((await choose({ smi: answer(looksOf(idle, null, idle), serversOnBoth) })).device.index, 1, 'a look that cannot be read is passed over: card 1 still');
  const quiet = { n: 0 };
  assert.equal((await choose({ smi: answer(looksOf(idle), '', quiet) })).device.index, 1, 'no model server: card 1, not shared');
  assert.equal(quiet.n, 1, 'a card no other program uses is asked about once only');
  // worstOf: each card is the least free and the most busy of the looks; no looks, no cards.
  assert.deepEqual(worstOf([[{ index: 0, name: 'A', freeMb: 10000, util: 0 }], [{ index: 0, name: 'A', freeMb: 8000, util: 15 }], [{ index: 0, name: 'A', freeMb: 9000, util: 5 }]]), [{ index: 0, name: 'A', freeMb: 8000, util: 15 }], 'each card: the least memory free and the most busy of the looks');
  assert.deepEqual(worstOf([]), [], 'no looks: no cards');
  assert.equal((await choose({ smi: smiWith('') })).device.index, 1, 'no programs: as before');
  // HYDOR_SUGGEST_GPUS: only the cards it lists, together with the server's CUDA_VISIBLE_DEVICES.
  assert.equal((await choose({ env: { HYDOR_SUGGEST_GPUS: '0' } })).device.index, 0);
  assert.match((await choose({ env: { HYDOR_SUGGEST_GPUS: '2,3' } })).why!, /4 GB free/, 'the listed cards are too full or too busy');
  assert.match((await choose({ env: { HYDOR_SUGGEST_GPUS: '1', CUDA_VISIBLE_DEVICES: '0,3' } })).why!, /HYDOR_SUGGEST_GPUS/, 'the two lists leave nothing');
  assert.equal((await choose({ env: { HYDOR_SUGGEST_GPUS: '0,1', CUDA_VISIBLE_DEVICES: '0,3' } })).device.index, 0, 'what both lists leave');
});

test('the graphics card: the newest PyTorch build the driver supports', async () => {
  for (const [cuda, tag] of [['13.2', 'cu130'], ['13.0', 'cu130'], ['12.9', 'cu129'], ['12.8', 'cu128'], ['12.7', 'cu126'], ['12.6', 'cu126'], ['12.5', 'cu124'], ['12.1', 'cu121'], ['11.8', 'cu118']] as const) {
    const p = await choose({ smi: smiOf(cards, cuda) });
    assert.equal(p.tag, tag, `CUDA ${cuda}`);
  }
  const old = await choose({ smi: smiOf(cards, '11.7') });
  assert.equal(old.device.kind, 'cpu');
  assert.match(old.why!, /too old/);
  assert.match((await choose({ smi: async (a) => (a.length ? cards : 'no version here') })).why!, /CUDA version/);
  assert.deepEqual(parseCuda('Driver Version: 595.91.07      CUDA Version: 13.2'), [13, 2]);
  assert.equal(wheelTag([10, 2]), null);
  assert.deepEqual(parseGpus('0, NVIDIA A100, SXM4, 40000, 1\n'), [{ index: 0, name: 'NVIDIA A100, SXM4', freeMb: 40000, util: 1 }], 'a name with a comma');
  assert.deepEqual(visibleCards(undefined), null);
  assert.deepEqual(visibleCards(' 1, 3 '), [1, 3]);
  assert.deepEqual(visibleCards('0,GPU-abc,2'), [0], 'CUDA reads up to the first entry it cannot');
  assert.equal(bestGpu([], null).hasOwnProperty('why'), true);
  // An environment made for an older CUDA suits a driver that has moved on, not one that went back.
  assert.equal(tagSuits('cu126', 'cu130'), true);
  assert.equal(tagSuits('cu126', 'cu126'), true);
  assert.equal(tagSuits('cu130', 'cu126'), false);
  assert.equal(tagSuits('cpu', 'cu126'), false);
});

test('the graphics card: nvidia-smi is run for real (a stand-in program), and its answers are used', async () => {
  const exe = path.join(fakeDir, 'nvidia-smi');
  fs.writeFileSync(exe, `#!/bin/sh\nif [ -n "$1" ]; then printf '%s\\n' '${cards.split('\n').join("' '")}'; else echo '| NVIDIA-SMI 560.35  Driver Version: 560.35  CUDA Version: 12.6 |'; fi\n`, { mode: 0o755 });
  const env = { HYDOR_SUGGEST_NVIDIA_SMI: exe, CUDA_VISIBLE_DEVICES: '0,2' };
  const p = await chooseDevice({ enabled: true, platform: 'linux', arch: 'x64', env });
  assert.deepEqual(p, { device: { kind: 'cuda', name: 'NVIDIA GeForce RTX 4090', index: 0, freeMb: 21070 }, tag: 'cu126' });
  const missing = await chooseDevice({ enabled: true, platform: 'linux', arch: 'x64', env: { HYDOR_SUGGEST_NVIDIA_SMI: '/nonexistent/nvidia-smi' } });
  assert.match(missing.why!, /No NVIDIA/);
});

test('the graphics card: a run on a card (its set-up first, its environment, one piece), a set-up that fails, a card that fails', async () => {
  await resetTraining();
  const real = svc.trainer.deps;
  const picks: string[] = [];
  const setups: string[] = [];
  let ready = false;
  let setupFails = false;
  let gate: Promise<void> = Promise.resolve();
  let kind: DevicePick['device']['kind'] = 'cuda';
  let tight = false;
  svc.trainer.deps = {
    pick: async () => {
      picks.push(kind);
      return kind === 'mps' ? { device: { kind: 'mps', name: 'Apple silicon' } } : { device: { kind: 'cuda', name: 'Fake RTX 4090', index: 3, ...(tight ? { freeMb: 4500 } : {}) }, tag: 'cu126' };
    },
    gpuReady: () => ready,
    setupGpu: async (tag, report, signal) => {
      setups.push(tag);
      report('Installing PyTorch for the graphics card');
      await new Promise<void>((resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('Stopped')), { once: true });
        void gate.then(resolve);
      });
      if (setupFails) throw new Error('no network');
      ready = true;
    },
    torchReady: () => true,
    setupTorch: async () => {},
  };
  try {
    // 1: the first run on the card waits for its environment, with the line saying so.
    let open!: () => void;
    gate = new Promise((r) => (open = r));
    await addTyped('A message for the first run on the card');
    let k = trainLog().length;
    flag('trainhold', true);
    await post('/api/suggest/train');
    const during = await until('the set-up', async () => {
      const t = await trainState();
      return t.state === 'running' && /graphics card/i.test(t.detail ?? '') ? t : null;
    });
    assert.deepEqual(during.device, { kind: 'cuda' });
    assert.equal(trainLog().length, k, 'train.py waits for it');
    open();
    const run = await until('the run on the card', async () => trainLog()[k]);
    const arg = (l: any, n: string) => l.args[l.args.indexOf(n) + 1];
    assert.equal(arg(run, '--device'), 'cuda');
    assert.equal(arg(run, '--micro-tokens'), arg(run, '--batch-tokens'), 'the batch in one piece on a card with room');
    assert.equal(run.cvd, '3', 'only the chosen card is visible to it');
    assert.equal(run.order, 'PCI_BUS_ID', 'numbered as nvidia-smi numbers them');
    assert.equal(run.nice, 19, 'its processor side stays at the lowest priority');
    assert.deepEqual(setups, ['cu126']);
    const live = await trainState();
    assert.deepEqual(live.device, { kind: 'cuda', name: 'Fake RTX 4090' });
    assert.equal(live.noGpu, undefined);
    flag('trainhold', false);
    await until('it to finish', async () => !svc.trainer.active && hasModel());
    assert.equal(gpuHold(db), null, 'a card that worked is not held back');
    // 2: a Mac's own graphics.
    kind = 'mps';
    await addTyped('A message for the run on a Mac');
    k = trainLog().length;
    await post('/api/suggest/train');
    const mac = await until('the run', async () => trainLog()[k]);
    assert.equal(arg(mac, '--device'), 'mps');
    assert.ok(!mac.args.includes('--micro-tokens'));
    await until('it to finish', async () => !svc.trainer.active);
    // A card with little room: the smaller pieces.
    tight = true;
    kind = 'cuda';
    await addTyped('A message for the run on a card with little room');
    k = trainLog().length;
    await post('/api/suggest/train');
    const small = await until('the run', async () => trainLog()[k]);
    assert.equal(arg(small, '--device'), 'cuda');
    assert.ok(!small.args.includes('--micro-tokens'), 'train.py’s own pieces, which fit in under 4 GB');
    await until('it to finish', async () => !svc.trainer.active);
    tight = false;
    // 3: the set-up fails: this run is on the processor, the card is left alone for a day, and the line says why.
    ready = false;
    setupFails = true;
    gate = Promise.resolve();
    await addTyped('A message for the run whose set-up fails');
    k = trainLog().length;
    const before = Date.now();
    await post('/api/suggest/train');
    const cpu = await until('the run on the processor', async () => trainLog()[k]);
    assert.equal(arg(cpu, '--device'), 'cpu');
    assert.ok(!cpu.args.includes('--micro-tokens'));
    assert.equal(cpu.cvd, '', 'no card is visible to it');
    await until('it to finish', async () => !svc.trainer.active);
    const hold = gpuHold(db)!;
    assert.match(hold.why, /could not be set up: no network/);
    assert.ok(hold.until >= before + 23 * 3600_000 && hold.until <= Date.now() + 25 * 3600_000, 'for a day');
    assert.match((await trainState()).noGpu!, /no network/);
    // Held: not asked about, not set up again.
    const [p0, s0] = [picks.length, setups.length];
    await addTyped('A message for the run while the card is held back');
    k = trainLog().length;
    await post('/api/suggest/train');
    await until('the run', async () => trainLog().length === k + 1 && !svc.trainer.active);
    assert.equal(arg(trainLog()[k], '--device'), 'cpu');
    assert.deepEqual([picks.length, setups.length], [p0, s0]);
    // The day is over: it is tried again.
    kvSet(db, 'suggest.train.gpu.hold', JSON.stringify({ until: Date.now() - 1, why: 'old' }));
    ready = false;
    setupFails = false;
    await addTyped('A message for the run when the day is over');
    k = trainLog().length;
    await post('/api/suggest/train');
    await until('the run', async () => trainLog().length === k + 1 && !svc.trainer.active);
    assert.equal(arg(trainLog()[k], '--device'), 'cuda');
    assert.equal(picks.length, p0 + 1);
    assert.equal(gpuHold(db), null);
    // 4: the card fails in the run: it goes on at once on the processor with the same texts, and the card is held back.
    flag('traingpufail', true);
    await addTyped('A message for the run whose card fails');
    k = trainLog().length;
    await post('/api/suggest/train');
    await until('both runs', async () => trainLog().length === k + 2 && !svc.trainer.active);
    const [onCard, onCpu] = [trainLog()[k], trainLog()[k + 1]];
    assert.deepEqual([arg(onCard, '--device'), arg(onCpu, '--device')], ['cuda', 'cpu']);
    assert.equal(onCpu.sha, onCard.sha, 'the same texts');
    assert.ok(onCpu.args.includes('--resume'), 'from its resume state');
    assert.equal(onCpu.cvd, '');
    assert.match(gpuHold(db)!.why, /graphics card failed/);
    const done = await trainState();
    assert.equal(done.state, 'waiting', 'the run itself did not fail');
    assert.match(done.noGpu!, /graphics card failed/);
    assert.equal((await get()).status.model.kind, 'personal');
    // The processor failing too says it was not the card: no hold.
    kvSet(db, 'suggest.train.gpu.hold', 'null');
    flag('trainfail', true);
    await addTyped('A message for the run that fails everywhere');
    k = trainLog().length;
    await post('/api/suggest/train');
    await until('both runs', async () => trainLog().length === k + 2 && !svc.trainer.active);
    assert.equal(gpuHold(db), null, 'the card was not at fault');
    assert.equal((await trainState()).state, 'failed');
    flag('trainfail', false);
    flag('traingpufail', false);
    // 5: the setting off: the card is not even asked about.
    await put({ trainGpu: false });
    const p1 = picks.length;
    await addTyped('A message for the run with the card turned off');
    k = trainLog().length;
    await post('/api/suggest/train');
    await until('the run', async () => trainLog().length === k + 1 && !svc.trainer.active);
    assert.equal(arg(trainLog()[k], '--device'), 'cpu');
    assert.equal(picks.length, p1);
    assert.equal((await trainState()).noGpu, undefined, 'and no reason is given');
    await put({ trainGpu: true });
    // 6: paused while the environment is being set up: it stops, nothing is held back, and Resume sets it up again.
    ready = false;
    gate = new Promise(() => {});
    await addTyped('A message for the pause during the set-up');
    k = trainLog().length;
    const s1 = setups.length;
    await post('/api/suggest/train');
    await until('the set-up', async () => setups.length === s1 + 1);
    assert.equal((await post('/api/suggest/train/pause')).statusCode, 200);
    await until('the run to end', async () => !svc.trainer.active);
    assert.equal(trainLog().length, k);
    assert.equal(gpuHold(db), null, 'a stop is not a failure');
    assert.equal((await trainState()).state, 'paused');
    gate = Promise.resolve();
    await post('/api/suggest/train');
    await until('the run on the card', async () => trainLog().length === k + 1 && !svc.trainer.active);
    assert.equal(arg(trainLog()[k], '--device'), 'cuda');
  } finally {
    svc.trainer.deps = real;
    flag('trainhold', false);
    flag('traingpufail', false);
    flag('trainfail', false);
  }
});

test('PyTorch for learning goes into the environment the first time a run on the processor needs it (the line says so), not before', async () => {
  await resetTraining();
  const real = svc.trainer.deps;
  const setups: string[] = [];
  let ready = false;
  let fails = false;
  let gate: Promise<void> = Promise.resolve();
  svc.trainer.deps = {
    pick: async () => ({ device: { kind: 'cpu' } }),
    gpuReady: () => false,
    setupGpu: async () => {},
    torchReady: () => ready,
    setupTorch: async (report, signal) => {
      setups.push('torch');
      report('Installing PyTorch (CPU) for learning');
      await new Promise<void>((resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('Stopped')), { once: true });
        void gate.then(resolve);
      });
      if (fails) throw new Error('no network');
      ready = true;
    },
  };
  try {
    // The first run waits for it, with the learning line saying so; train.py starts after.
    let open!: () => void;
    gate = new Promise((r) => (open = r));
    await addTyped('A message for the first run, which needs PyTorch');
    let k = trainLog().length;
    flag('trainhold', true);
    await post('/api/suggest/train');
    const during = await until('the set-up', async () => {
      const t = await trainState();
      return t.state === 'running' && /PyTorch/.test(t.detail ?? '') ? t : null;
    });
    assert.deepEqual(during.device, { kind: 'cpu' });
    assert.equal(trainLog().length, k, 'train.py waits for it');
    open();
    await until('the run', async () => trainLog().length === k + 1);
    assert.equal(trainLog()[k].args[trainLog()[k].args.indexOf('--device') + 1], 'cpu');
    flag('trainhold', false);
    await until('it to finish', async () => !svc.trainer.active && hasModel());
    // It is there now: the next run does not ask again.
    await addTyped('A message for the second run');
    k = trainLog().length;
    await post('/api/suggest/train');
    await until('the run', async () => trainLog().length === k + 1 && !svc.trainer.active);
    assert.deepEqual(setups, ['torch']);
    // A set-up that fails fails the run, with why; train.py is not started.
    ready = false;
    fails = true;
    gate = Promise.resolve();
    await addTyped('A message for the run whose PyTorch cannot be had');
    k = trainLog().length;
    await post('/api/suggest/train');
    await until('the run to fail', async () => !svc.trainer.active);
    const bad = await trainState();
    assert.equal(bad.state, 'failed');
    assert.match(bad.detail ?? '', /PyTorch could not be set up: no network/);
    assert.equal(trainLog().length, k);
    // Tried again at the next run.
    fails = false;
    await post('/api/suggest/train');
    await until('the run', async () => trainLog().length === k + 1 && !svc.trainer.active);
    assert.deepEqual(setups, ['torch', 'torch', 'torch']);
  } finally {
    svc.trainer.deps = real;
    flag('trainhold', false);
  }
});

test('12: a swap that a crash cut short is finished or undone at start; the new model is private', () => {
  const dir = personalDir();
  const clear = () => [dir, `${dir}.next`, `${dir}.prev`].forEach((d) => fs.rmSync(d, { recursive: true, force: true }));
  const model = (d: string, at?: number) => {
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, 'model.safetensors'), 'w');
    fs.writeFileSync(path.join(d, 'config.json'), '{}');
    if (at) fs.writeFileSync(path.join(d, 'state.json'), JSON.stringify({ trainedAt: at, since: at }));
  };
  const at = () => JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8')).trainedAt;
  clear();
  model(`${dir}.prev`, 1);
  recoverPersonal();
  assert.equal(at(), 1, 'cut after the old one moved aside, before the new one came: the old one comes back');
  assert.ok(!fs.existsSync(`${dir}.prev`));
  clear();
  model(`${dir}.next`, 2);
  recoverPersonal();
  assert.equal(at(), 2, 'the new one is whole: it takes the place');
  assert.equal(fs.statSync(dir).mode & 0o777, 0o700);
  assert.equal(fs.statSync(path.join(dir, 'model.safetensors')).mode & 0o777, 0o600);
  clear();
  model(dir, 1);
  model(`${dir}.next`, 2);
  recoverPersonal();
  assert.equal(at(), 2, 'cut before the swap began: it is made');
  assert.ok(!fs.existsSync(`${dir}.next`) && !fs.existsSync(`${dir}.prev`));
  clear();
  model(dir, 1);
  model(`${dir}.next`);
  recoverPersonal();
  assert.equal(at(), 1, 'a new model that is not whole is not used');
  assert.ok(!fs.existsSync(`${dir}.next`));
  clear();
  model(dir, 3);
  model(`${dir}.prev`, 1);
  recoverPersonal();
  assert.equal(at(), 3);
  assert.ok(!fs.existsSync(`${dir}.prev`), 'an old one left behind goes');
  clear();
});

test('10: only what is newer is read, and the event loop gets its turns', async () => {
  const big = openDb(path.join(tmp, 'big.db'));
  memorySchema(big);
  initPages(big);
  big.exec(`create table if not exists app_runs (id text primary key, key text); create table if not exists task_runs (id text primary key, key text); create table if not exists tasks (id text primary key, last_key text);`);
  const ses = big.prepare("insert into sessions (key, agent, id, path, cwd, source, parent_key, created_at) values (?, 'claude', ?, '', '/home/x/p', 'cli', null, ?)");
  const app2 = big.prepare("insert into app_sessions (key, agent, extra, created_at, updated_at) values (?, 'claude', '{}', 1, 1)");
  const ch = big.prepare('insert into chunk_text (key, kind, ts, text) values (?, ?, ?, ?)');
  big.exec('begin');
  for (let i = 0; i < 60; i++) {
    const key = `claude:big${i}`;
    ses.run(key, `b${i}`, i);
    app2.run(key);
    const base = i < 30 ? 100 : 5000;
    for (let j = 0; j < 10; j++) {
      ch.run(key, 'user', base + j * 2, `Message ${i} number ${j} that somebody typed`);
      ch.run(key, 'assistant', base + j * 2 + 1, `Reply ${i} number ${j} that the agent wrote back`);
    }
  }
  big.exec('commit');
  let reads = 0;
  const spy = new Proxy(big, {
    get(t: any, k) {
      if (k === 'prepare')
        return (sql: string) => {
          const st = t.prepare(sql);
          return sql.includes('select id, kind, coalesce') ? { all: (...a: unknown[]) => (reads++, st.all(...a)) } : st;
        };
      const v = t[k];
      return typeof v === 'function' ? v.bind(t) : v;
    },
  }) as typeof big;
  let ticks = 0;
  let going = true;
  const spin = () => {
    ticks++;
    if (going) setImmediate(spin);
  };
  setImmediate(spin);
  const lines = await extractTexts(spy, { since: 1000, sources: { messages: true, replies: true, notes: false, docs: false } });
  going = false;
  assert.equal(reads, 30, 'only the sessions with something newer were read');
  assert.equal(lines.filter((l) => l.kind === 'user').length, 300);
  assert.ok(lines.every((l) => l.ts > 1000));
  assert.ok(ticks >= 2, `the event loop ran while the texts were read (${ticks} turns)`);
  // Bounded above too: the same texts again after more were written.
  const bounded = await extractTexts(spy, { since: 1000, until: 5009, sources: { messages: true, replies: false, notes: false, docs: false } });
  assert.equal(bounded.length, 30 * 5, 'only the messages up to the time the run began');
  big.close();
});

test('11: an Intel Mac is refused at once, before anything is downloaded', async () => {
  assert.equal(unsupportedSystem('linux', 'x64'), null);
  assert.equal(unsupportedSystem('darwin', 'arm64'), null);
  assert.equal(unsupportedSystem('win32', 'x64'), null);
  const python = process.env.HYDOR_SUGGEST_PYTHON;
  delete process.env.HYDOR_SUGGEST_PYTHON;
  const platform = Object.getOwnPropertyDescriptor(process, 'platform')!;
  const arch = Object.getOwnPropertyDescriptor(process, 'arch')!;
  const mac = openDb(path.join(tmp, 'mac.db'));
  try {
    assert.equal(unsupportedSystem('darwin', 'x64'), 'Word suggestions need a Mac with Apple silicon');
    Object.defineProperty(process, 'platform', { value: 'darwin' });
    Object.defineProperty(process, 'arch', { value: 'x64' });
    const own = new SuggestService(mac);
    const st = own.configure({ enabled: true }).status;
    assert.equal(st.state, 'failed');
    assert.equal(st.detail, 'Word suggestions need a Mac with Apple silicon');
    assert.ok(!fs.existsSync(path.join(DATA, 'suggest', 'venv')), 'no environment was made');
    own.stop();
  } finally {
    Object.defineProperty(process, 'platform', platform);
    Object.defineProperty(process, 'arch', arch);
    process.env.HYDOR_SUGGEST_PYTHON = python;
    mac.close();
  }
});

test('14: a worker takes requests only once it has its models; short memory is not asked about on every request', async () => {
  await put({ enabled: true, llm: 'off', personalise: true });
  priv.stopWorker();
  await until('it to be gone', async () => svc.pids().worker === undefined);
  flag('slowload', true);
  const before = logLines().length;
  assert.equal((await ask({ surface: 'chat', text: 'wake slowly' })).statusCode, 204);
  await until('the load to begin', async () => logLines().slice(before).some((l) => l.op === 'load'));
  assert.equal(svc.pids().worker, undefined, 'not yet the worker that requests go to');
  assert.equal((await ask({ surface: 'chat', text: 'too early' })).statusCode, 204);
  assert.ok(!logLines().slice(before).some((l) => l.op === 'suggest'), 'and none reached it');
  await until('the worker', async () => svc.pids().worker);
  flag('slowload', false);
  assert.equal((await ask({ surface: 'chat', text: 'now' })).statusCode, 200);
  // Memory found short: asked again only after a while.
  priv.stopWorker();
  priv.memShortUntil = Date.now() + 5000;
  const b = logLines().length;
  assert.equal((await ask({ surface: 'chat', text: 'no memory' })).statusCode, 204);
  await sleep(400);
  assert.ok(!logLines().slice(b).some((l) => l.boot), 'no worker was started while memory is known to be short');
  priv.memShortUntil = 0;
});

// ---- what suggestions did: counts only -----------------------------------------------------------------------------

const zero = Object.fromEntries(SUGGEST_COUNT_KEYS.map((k) => [k, 0])) as unknown as Record<(typeof SUGGEST_COUNT_KEYS)[number], number>;
const counts = (c: Partial<typeof zero>) => ({ ...zero, ...c });
const postUsage = (payload: unknown) => app.inject({ method: 'POST', url: '/api/suggest/usage', payload: payload as any });

test('usage routes: counts add up, GET and PUT show them, nothing but counts is kept, and Reset starts again', async () => {
  await app.inject({ method: 'DELETE', url: '/api/suggest/usage' });
  const before = Date.now();
  const first = (await get()).status.usage;
  assert.deepEqual([first.total, first.today, first.week], [zero, zero, zero], 'nothing counted at first');
  assert.ok(first.since >= before - 5000);
  const a = await postUsage({ shown: 10, taken: 3, typedThrough: 2, wrong: 4, saved: 20, typedChars: 90 });
  assert.equal(a.statusCode, 200);
  assert.deepEqual(a.json().usage.total, counts({ shown: 10, taken: 3, typedThrough: 2, wrong: 4, saved: 20, typedChars: 90 }));
  const b = await postUsage({ shown: 1, saved: 2 });
  assert.deepEqual(b.json().usage.total, counts({ shown: 11, taken: 3, typedThrough: 2, wrong: 4, saved: 22, typedChars: 90 }), 'a count left out is 0');
  assert.equal((await postUsage({})).statusCode, 200, 'nothing to add is fine');
  const u = (await get()).status.usage;
  assert.deepEqual(u.total, b.json().usage.total);
  assert.deepEqual(u.today, u.total, 'all of it was today');
  assert.deepEqual(u.week, u.total);
  const put = await app.inject({ method: 'PUT', url: '/api/suggest', payload: {} });
  assert.deepEqual(put.json().status.usage, u, 'PUT shows the same');
  // Only numbers are kept: nothing a body could carry besides them.
  assert.deepEqual(Object.keys(JSON.parse(kvGet(db, USAGE_KEY)!)).sort(), ['days', 'since', 'total']);
  const reset = await app.inject({ method: 'DELETE', url: '/api/suggest/usage' });
  assert.equal(reset.statusCode, 200);
  const r = reset.json().status.usage;
  assert.deepEqual([r.total, r.today, r.week], [zero, zero, zero]);
  assert.ok(r.since >= before, 'counting starts again now');
  assert.deepEqual(Object.keys(JSON.parse(kvGet(db, USAGE_KEY)!).days), []);
});

test('usage routes: the counts of suggestions inside a text and of fixes add up too', async () => {
  await app.inject({ method: 'DELETE', url: '/api/suggest/usage' });
  const a = await postUsage({ midShown: 4, midTaken: 1, midThrough: 1, midWrong: 2, midSaved: 6, fixShown: 3, fixTaken: 2, fixKept: 1 });
  assert.equal(a.statusCode, 200);
  assert.deepEqual(a.json().usage.total, counts({ midShown: 4, midTaken: 1, midThrough: 1, midWrong: 2, midSaved: 6, fixShown: 3, fixTaken: 2, fixKept: 1 }));
  assert.equal((await postUsage({ fixKept: 5001 })).statusCode, 400);
  assert.equal((await postUsage({ midShown: 1.5 })).statusCode, 400);
  await postUsage({ fixKept: 2 });
  assert.equal((await get()).status.usage.week.fixKept, 3);
  await app.inject({ method: 'DELETE', url: '/api/suggest/usage' });
});

test('usage routes: whole numbers from 0 to 5,000, known counts only; a refused body adds nothing', async () => {
  await app.inject({ method: 'DELETE', url: '/api/suggest/usage' });
  const bad = async (payload: unknown, field: string) => {
    const r = await postUsage(payload);
    assert.equal(r.statusCode, 400, JSON.stringify(payload));
    assert.match(r.json().message, new RegExp(field), JSON.stringify(payload));
  };
  await bad({ shown: -1 }, 'shown');
  await bad({ taken: 1.5 }, 'taken');
  await bad({ wrong: '3' }, 'wrong');
  await bad({ saved: null }, 'saved');
  await bad({ typedChars: 5001 }, 'typedChars');
  await bad({ typedThrough: Infinity }, 'typedThrough');
  await bad({ text: 'hello' }, 'text');
  await bad({ shown: 1, taken: 2, extra: 1 }, 'extra');
  await bad([1, 2], 'object');
  assert.deepEqual((await get()).status.usage.total, zero, 'none of them added anything, not even the valid counts beside a bad one');
  const edge = await postUsage({ shown: 5000, typedChars: 5000, taken: 0 });
  assert.equal(edge.statusCode, 200, '5,000 is allowed');
  assert.deepEqual(edge.json().usage.total, counts({ shown: 5000, typedChars: 5000 }));
  assert.throws(() => cleanUsage({ shown: 5001 }), HttpError);
  await app.inject({ method: 'DELETE', url: '/api/suggest/usage' });
});

test('usage: today and the week are summed by local day, the last 31 days are kept, and what is kept is only counts', () => {
  const udb = openDb(path.join(tmp, 'usage.db'));
  const at = (back: number, hour = 10) => new Date(2026, 5, 20 - back, hour).getTime();
  const now = at(0, 15);
  assert.equal(dayKey(now), '2026-06-20');
  assert.equal(dayBefore(now, 0), '2026-06-20');
  assert.equal(dayBefore(now, 7), '2026-06-13');
  assert.equal(dayBefore(now, 20), '2026-05-31', 'across a month');
  assert.equal(dayBefore(new Date(2026, 0, 3, 9).getTime(), 5), '2025-12-29', 'and a year');
  resetUsage(udb, at(40));
  // One count of each size on days 40 (the start), 31, 30, 7, 6, 1 and 0 before `now`: the day is the local one.
  addUsage(udb, counts({ shown: 1 }), at(31));
  addUsage(udb, counts({ shown: 2 }), at(30, 0)); // just after midnight
  addUsage(udb, counts({ shown: 4 }), at(7, 23)); // just before midnight
  addUsage(udb, counts({ shown: 8 }), at(6, 0));
  addUsage(udb, counts({ shown: 16, saved: 5 }), at(1));
  addUsage(udb, counts({ shown: 32, saved: 7 }), now);
  const u = readUsage(udb, now);
  assert.equal(u.since, at(40));
  assert.deepEqual(u.today, counts({ shown: 32, saved: 7 }), 'today is the local day');
  assert.deepEqual(u.week, counts({ shown: 8 + 16 + 32, saved: 12 }), 'the week is today and the six days before it');
  const kept = JSON.parse(kvGet(udb, USAGE_KEY)!);
  assert.deepEqual(Object.keys(kept.days).sort(), ['2026-05-21', '2026-06-13', '2026-06-14', '2026-06-19', '2026-06-20'], 'the 31st day back is gone (the 30 before today stay)');
  assert.equal(kept.total.shown, 63, 'the total keeps what the pruned days held');
  assert.deepEqual(readUsage(udb, now + 40 * 86400_000).week, zero, 'a later week is empty');
  assert.deepEqual(readUsage(udb, now + 40 * 86400_000).total, kept.total, 'and the total is not');
  assert.deepEqual(Object.keys(JSON.parse(kvGet(udb, USAGE_KEY)!).days).length, 5, 'reading changes nothing kept');
  // Counts stored before the newer ones existed read them as 0, and the new ones add up beside the old.
  kvSet(udb, USAGE_KEY, JSON.stringify({ since: 5, total: { shown: 7, taken: 2, typedThrough: 1, wrong: 0, saved: 9, typedChars: 40 }, days: { '2026-06-20': { shown: 3, taken: 1, typedThrough: 0, wrong: 0, saved: 4, typedChars: 10 } } }));
  assert.deepEqual(readUsage(udb, now).total, counts({ shown: 7, taken: 2, typedThrough: 1, saved: 9, typedChars: 40 }));
  addUsage(udb, counts({ midShown: 2, fixTaken: 1, shown: 1 }), now);
  const mixed = readUsage(udb, now);
  assert.deepEqual(mixed.total, counts({ shown: 8, taken: 2, typedThrough: 1, saved: 9, typedChars: 40, midShown: 2, fixTaken: 1 }));
  assert.deepEqual(mixed.today, counts({ shown: 4, taken: 1, saved: 4, typedChars: 10, midShown: 2, fixTaken: 1 }));
  assert.deepEqual(Object.keys(mixed.week).sort(), [...SUGGEST_COUNT_KEYS].sort());
  // A damaged value reads as nothing counted.
  kvSet(udb, USAGE_KEY, '{nonsense');
  assert.deepEqual(readUsage(udb, now).total, zero);
  kvSet(udb, USAGE_KEY, JSON.stringify({ since: 5, total: { shown: -3, taken: 'x', saved: 4.9 }, days: { 'not a day': { shown: 1 }, '2026-06-20': { shown: 2, typedChars: NaN } } }));
  const d = readUsage(udb, now);
  assert.deepEqual([d.since, d.total, d.today], [5, counts({ saved: 4 }), counts({ shown: 2 })], 'what is not a count reads as 0');
  udb.close();
});

// ---- the thresholds fitted to the person's writing ------------------------------------------------------------------

/** Bins with `[conf, judged, right]` guesses in them. */
const bins = (...points: [number, number, number][]) => {
  const b = { right: new Array<number>(40).fill(0), total: new Array<number>(40).fill(0) };
  for (const [conf, total, right] of points) {
    const i = Math.min(39, Math.floor(conf * 40 + 1e-9));
    b.total[i] += total;
    b.right[i] += right;
  }
  return b;
};

test('the release\u2019s thresholds are read as the worker reads them', () => {
  const cal = withPoints({ mix: { '0.3': 0.2, '0.4': 0.3, '0.5': 0.5 }, llm: { '0.3': 0.25 } }, { mix: { '0.2': 0.08, '0.3': 0.9 }, slm: { '0.2': 0.1 } });
  assert.deepEqual(cal.mix, { '0.2': 0.08, '0.3': 0.2, '0.4': 0.3, '0.5': 0.5 }, 'points the release does not list are added; its own stay');
  assert.equal(cal.slm, undefined, 'no table is made for a plan without one');
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is ${b}`);
  near(thetaFor(cal, 'mix', 0.35), 0.25);
  near(thetaFor(cal, 'mix', 0.1), 0.08);
  near(thetaFor(cal, 'mix', 0.6), 0.5);
  near(thetaFor(cal, 'slm', 0.4), 0.3);
  near(thetaFor({}, 'slm', 0.4), 0.4);
});

test('a threshold is fitted from 400 judged guesses on: the lowest edge right often enough, within bounds of the release\u2019s', () => {
  const release = 0.3;
  assert.equal(fitTheta(undefined, release, 0.2), undefined);
  assert.equal(fitTheta(bins([0.5, 399, 300]), release, 0.2), undefined, 'too few');
  // None right around 0.05, 10% around 0.1, 30% around 0.2, 80% around 0.6: from 0.075 up, 32% are right.
  const b = bins([0.05, 600, 0], [0.1, 200, 20], [0.2, 200, 60], [0.6, 100, 80]);
  assert.equal(fitTheta(b, 0.15, 0.2), 0.075);
  assert.equal(fitTheta(bins([0.1, 400, 40], [0.2, 200, 100]), release, 0.4), 0.125, 'the lowest edge whose guesses at or above it are right 40% of the time');
  assert.ok(Math.abs(fitTheta(bins([0.5, 400, 400]), release, 0.2)! - 0.1) < 1e-9, 'never under a third of the release\u2019s');
  const near = (a: number | undefined, x: number) => assert.ok(Math.abs(a! - x) < 1e-9, `${a} is ${x}`);
  near(fitTheta(bins([0.7, 400, 0], [0.9, 100, 90]), release, 0.4), 0.45); // nor over one and a half times it
  // At least 60 guesses at or above the edge: a handful of sure ones does not make it.
  assert.equal(fitTheta(bins([0.05, 400, 0], [0.9, 59, 59]), release, 0.2), release, 'no edge does: the release\u2019s own');
  // Right exactly as often as wanted, on few guesses, is not enough: the lower bound of the share must reach it.
  assert.equal(fitTheta(bins([0.05, 340, 0], [0.5, 60, 12]), release, 0.2), release, '12 of 60 right: not shown to reach 20%');
  assert.ok(lowerBound(1200, 6000) > 0.19 && lowerBound(12, 60) < 0.16, 'the bound tightens with more guesses');
  const f = fittedThetas({ mix: bins([0.15, 500, 250]), slm: bins([0.15, 100, 50]) }, { mix: { '0.2': 0.3 } }, 0.2);
  assert.deepEqual(Object.keys(f), ['mix'], 'a plan without enough keeps the release\u2019s');
  assert.deepEqual(thresholdsOf({}), { judged: 0, needed: 400, fitted: false });
  assert.deepEqual(thresholdsOf({ mix: bins([0.1, 120, 1]), llm: bins([0.1, 30, 1]) }), { judged: 120, needed: 400, fitted: false }, 'the plan nearest to it');
  assert.deepEqual(thresholdsOf({ mix: bins([0.1, 500, 1]), llm: bins([0.1, 450, 1]), slm: bins([0.1, 30, 1]) }), { judged: 950, needed: 400, fitted: true }, 'those that are fitted');
  assert.notEqual(scoreKey(true, 'r1'), scoreKey(false, 'r1'));
  assert.equal(scoreKey(false, 'r1'), `published:r1:${SCORE_VERSION}`);
});

test('judged counts are checked, kept by model, and halved past 3,000', () => {
  assert.deepEqual(cleanJudged({}), {});
  const good = bins([0.3, 10, 4]);
  assert.deepEqual(cleanJudged({ judged: { mix: good } }), { mix: good });
  for (const wrong of [3, { all: good }, { mix: { right: good.right } }, { mix: { ...good, text: 'a' } }, { mix: { right: good.right.slice(1), total: good.total } }, { mix: { right: good.total, total: good.right } }, { mix: bins([0.3, 5001, 0]) }, { mix: bins([0.3, 1.5, 0]) }])
    assert.throws(() => cleanJudged({ judged: wrong }), HttpError, JSON.stringify(wrong).slice(0, 80));
  const jdb = openDb(path.join(tmp, 'judged.db'));
  addJudged(jdb, 'published:a:1', { mix: bins([0.3, 2000, 1000]) });
  addJudged(jdb, 'published:a:1', { mix: bins([0.5, 1000, 400]), slm: bins([0.1, 4, 2]) });
  assert.equal(readJudged(jdb, 'published:a:1').mix!.total.reduce((a, b) => a + b), 3000, '3,000 is not past it');
  addJudged(jdb, 'published:a:1', { mix: bins([0.5, 2, 2]) });
  const k = readJudged(jdb, 'published:a:1');
  assert.deepEqual([k.mix!.total[12], k.mix!.right[12], k.mix!.total[20], k.mix!.right[20], k.slm!.total[4]], [1000, 500, 501, 201, 4], 'every bin of the plan halved, the other plan not');
  assert.deepEqual(readJudged(jdb, 'personal:a:1'), {}, 'another model starts afresh');
  for (const key of ['b', 'c', 'd', 'e']) addJudged(jdb, key, { mix: bins([0.3, 1, 1]) });
  assert.deepEqual(Object.keys(JSON.parse(kvGet(jdb, JUDGED_KEY)!)), ['b', 'c', 'd', 'e'], 'the latest four models are kept');
  kvSet(jdb, JUDGED_KEY, '{nonsense');
  assert.deepEqual(readJudged(jdb, 'b'), {});
  jdb.close();
});

test('judged guesses come in with the usage, set the thresholds the worker is given, and Reset forgets them', async () => {
  await app.inject({ method: 'PUT', url: '/api/suggest', payload: { enabled: true, llm: 'off', precision: 0.2, where: { chat: true } } });
  await app.inject({ method: 'DELETE', url: '/api/suggest/usage' });
  assert.deepEqual((await get()).status.thresholds, { judged: 0, needed: 400, fitted: false });
  const asked = async (text: string) => {
    const r = await until('an answer', async () => {
      const x = await ask({ surface: 'chat', text });
      return x.statusCode === 200 ? x : null;
    });
    return { answer: r.json(), sent: logLines().filter((l) => l.op === 'suggest').pop() };
  };
  const unsure = await asked('unsure of it');
  assert.deepEqual([unsure.answer.show, unsure.answer.word, unsure.answer.conf, unsure.answer.plan], [false, 'ing', 0.05, 'mix'], 'a guess not shown still reaches the page');
  assert.equal(unsure.sent.theta, undefined, 'the release\u2019s thresholds until enough is judged');
  const bad = await postUsage({ shown: 1, judged: { mix: { right: [1], total: [1] } } });
  assert.equal(bad.statusCode, 400);
  assert.match(bad.json().message, /judged/);
  assert.equal((await get()).status.usage.total.shown, 0, 'a refused body adds nothing, not even its counts');
  const some = await postUsage({ judged: { mix: bins([0.05, 100, 2]) } });
  assert.deepEqual(some.json().thresholds, { judged: 100, needed: 400, fitted: false });
  assert.equal((await asked('still learning')).sent.theta, undefined);
  const more = await postUsage({ shown: 3, judged: { mix: bins([0.05, 200, 4], [0.075, 200, 90]) } });
  assert.deepEqual(more.json().thresholds, { judged: 500, needed: 400, fitted: true });
  assert.equal(more.json().usage.total.shown, 3);
  assert.deepEqual((await asked('fitted now')).sent.theta, { mix: 0.075 }, 'right 20% of the time from 0.075 up');
  await app.inject({ method: 'PUT', url: '/api/suggest', payload: { precision: 0.5 } });
  assert.equal((await asked('surer')).sent.theta.mix, 0.3, 'surer: no edge is right half the time, so the release\u2019s (its last point)');
  const reset = await app.inject({ method: 'DELETE', url: '/api/suggest/usage' });
  assert.deepEqual(reset.json().status.thresholds, { judged: 0, needed: 400, fitted: false });
  assert.equal((await asked('afresh')).sent.theta, undefined);
});

const only = process.argv[2];
for (const [name, fn] of tests) {
  if (only && !name.includes(only)) continue;
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n${(e as Error).stack ?? e}`);
  }
}
console.log(`${passed}/${tests.filter(([n]) => !only || n.includes(only)).length} passed`);
suggestService()?.stop();
await app.close();
db.close();
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(passed === tests.filter(([n]) => !only || n.includes(only)).length ? 0 : 1);
