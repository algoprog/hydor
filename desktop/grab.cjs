// Download everything, the desktop app's part (the server keeps the jobs and says what goes when: server/browser/grabs.ts).
//
// Asking about files (createProber): size and type with HEAD; refused or without a length, a GET for the first byte alone
// (the total comes in Content-Range, and a server that ignores the range is hung up on); a picture whose size in pixels
// is not known gets its first 64 KB instead, and the size is read from the file's header. No probe takes more than that
// of a file. At most six at once and four for one host, and a host that says Retry-After is left alone until then.
//
// Downloading (createGrabDownloads): each file goes through the session's own downloads (`ses.downloadURL`), so it gets
// the system's usual download marking; `will-download` claims it for its job. Chromium deletes the part of a download
// that is cancelled, and cancels what is under way when the app quits, so a part that can be resumed (the server gave an
// ETag and Last-Modified) is also kept under a second name (a hard link, `<part>.keep`) until it is done. After a restart
// it is taken up again with `createInterruptedDownload`; without those two it starts over.
//
// Nothing here is Electron's own: the session and its fetch are given, so scripts can test it.
'use strict';
const fs = require('node:fs');

/** The most of a file a probe takes. */
const PROBE_BYTES = 64 * 1024;
const PROBE_MS = 20_000;
const PROBES = 6;
const PROBES_PER_HOST = 4;
/** A Retry-After up to this long is waited out by the probe; longer, and the file's size is left unknown. */
const WAIT_MOST_MS = 8_000;
/** A host told to wait without saying how long. */
const WAIT_DEFAULT_MS = 30_000;
const PREVIEW_MOST = 8 * 1024 * 1024;
/** A download nothing was heard of for this long never started. */
const CLAIM_MS = 120_000;
const REPORT_MS = 500;
const KEEP = '.keep';

const hostOf = (u) => {
  try {
    return new URL(u).host.toLowerCase();
  } catch {
    return '';
  }
};

/** Retry-After in ms from now: seconds, or a date; null when it says nothing usable. */
function retryAfterMs(value, now = Date.now()) {
  const s = String(value ?? '').trim();
  if (!s) return null;
  if (/^\d+$/.test(s)) return Math.min(Number(s) * 1000, 24 * 3_600_000);
  const at = Date.parse(s);
  return Number.isFinite(at) ? Math.max(0, Math.min(at - now, 24 * 3_600_000)) : null;
}

/** The referrer a request for a file of a page carries, as browsers send it by default: the page to its own origin, its origin elsewhere, nothing from https to http. */
function refererFor(page, url) {
  try {
    const p = new URL(page);
    const u = new URL(url);
    if (!/^https?:$/.test(p.protocol) || (p.protocol === 'https:' && u.protocol === 'http:')) return '';
    p.hash = '';
    p.username = '';
    p.password = '';
    return p.origin === u.origin ? p.href : `${p.origin}/`;
  } catch {
    return '';
  }
}

/** The name a Content-Disposition header gives the file, or ''. */
function dispositionName(value) {
  const s = String(value ?? '');
  const star = /filename\*\s*=\s*([^';]*)'[^';]*'([^;]+)/i.exec(s);
  if (star) {
    try {
      return /^utf-?8$/i.test(star[1].trim()) ? decodeURIComponent(star[2].trim()) : unescape(star[2].trim());
    } catch {}
  }
  const m = /filename\s*=\s*(?:"((?:\\.|[^"\\])*)"|([^;]+))/i.exec(s);
  if (!m) return '';
  const raw = (m[1] !== undefined ? m[1].replace(/\\(.)/g, '$1') : m[2]).trim();
  // Headers arrive as Latin-1: a name written as UTF-8 bytes reads right when turned back.
  const utf8 = Buffer.from(raw, 'latin1').toString('utf8');
  return utf8.includes('\ufffd') ? raw : utf8;
}

/** A picture's size in pixels from the start of its file: PNG, GIF, JPEG or WebP; null when these bytes do not say. */
function pictureSize(b) {
  const text = (at, n) => b.toString('latin1', at, at + n);
  const size = (width, height) => (width > 0 && height > 0 ? { width, height } : null);
  // PNG: the signature, then the IHDR chunk first.
  if (b.length >= 24 && b[0] === 0x89 && text(1, 3) === 'PNG') return text(12, 4) === 'IHDR' ? size(b.readUInt32BE(16), b.readUInt32BE(20)) : null;
  // GIF: the logical screen descriptor.
  if (b.length >= 10 && (text(0, 6) === 'GIF87a' || text(0, 6) === 'GIF89a')) return size(b.readUInt16LE(6), b.readUInt16LE(8));
  // WebP: a RIFF file whose first chunk says the size (VP8X the canvas, VP8 and VP8L the picture).
  if (b.length >= 30 && text(0, 4) === 'RIFF' && text(8, 4) === 'WEBP') {
    const chunk = text(12, 4);
    if (chunk === 'VP8X') return size(1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3));
    if (chunk === 'VP8 ' && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) return size(b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff);
    if (chunk === 'VP8L' && b[20] === 0x2f) {
      const bits = b.readUInt32LE(21);
      return size(1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff));
    }
    return null;
  }
  // JPEG: the first start-of-frame marker, after the segments before it.
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    let at = 2;
    while (at + 4 <= b.length) {
      if (b[at] !== 0xff) return null;
      const m = b[at + 1];
      if (m === 0xff) {
        at++;
        continue;
      }
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
        at += 2;
        continue;
      }
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return at + 9 <= b.length ? size(b.readUInt16BE(at + 7), b.readUInt16BE(at + 5)) : null;
      if (m === 0xda || m === 0xd9) return null;
      at += 2 + b.readUInt16BE(at + 2);
    }
  }
  return null;
}

/** The first `most` bytes of an answer's body; the request is hung up on after them. */
async function head(response, most, stop) {
  const parts = [];
  let got = 0;
  const reader = response.body && response.body.getReader();
  if (!reader) return Buffer.alloc(0);
  try {
    while (got < most) {
      const { done, value } = await reader.read();
      if (done) break;
      const take = value.length > most - got ? value.subarray(0, most - got) : value;
      parts.push(Buffer.from(take));
      got += take.length;
    }
  } finally {
    stop.abort();
    reader.cancel().catch(() => {});
  }
  return Buffer.concat(parts);
}

const count = (v) => (/^\d+$/.test(String(v ?? '').trim()) ? Number(v) : undefined);
/** The whole size in a Content-Range ("bytes 0-0/1234"). */
const totalOf = (range) => count(/\/\s*(\d+)\s*$/.exec(String(range ?? ''))?.[1]);

/**
 * Asks about files. `request(url, { method, headers, signal })` is a fetch (the tab's own session). Its holds on hosts
 * (Retry-After) are kept between calls.
 */
function createProber({ now = Date.now, wait = (ms) => new Promise((r) => setTimeout(r, ms)), timeoutMs = PROBE_MS } = {}) {
  const busy = new Map();
  const held = new Map();
  let running = 0;
  const queue = [];
  const next = () => {
    for (let i = 0; i < queue.length && running < PROBES; i++) {
      const q = queue[i];
      if ((busy.get(q.host) ?? 0) >= PROBES_PER_HOST) continue;
      queue.splice(i--, 1);
      running++;
      busy.set(q.host, (busy.get(q.host) ?? 0) + 1);
      q.go();
    }
  };
  const slot = (host) =>
    new Promise((go) => {
      queue.push({ host, go });
      next();
    });
  const free = (host) => {
    running--;
    busy.set(host, (busy.get(host) ?? 1) - 1);
    next();
  };

  /** One request: { status, headers, bytes } with at most `most` bytes of the body read. */
  async function ask(request, url, referer, method, range, most) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), timeoutMs);
    try {
      const r = await request(url, { method, headers: { ...(referer ? { Referer: referer } : {}), ...(range ? { Range: range } : {}) }, signal: stop.signal });
      let bytes = Buffer.alloc(0);
      if (most && (r.status === 200 || r.status === 206)) bytes = await head(r, most, stop);
      else {
        stop.abort();
        r.body?.cancel().catch(() => {});
      }
      return { status: r.status, headers: r.headers, bytes };
    } finally {
      clearTimeout(timer);
    }
  }

  const said = (r, out) => {
    const type = String(r.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
    if (type && r.status < 300) out.type = type;
    const name = r.status < 300 ? dispositionName(r.headers.get('content-disposition')) : '';
    if (name) out.disposition = name.slice(0, 300);
    out.status = r.status;
  };
  const refusedFor = (r) => (r.status === 429 || r.status === 503 ? (retryAfterMs(r.headers.get('retry-after'), now()) ?? (r.status === 429 ? WAIT_DEFAULT_MS : null)) : null);

  /** One file once: { id, status, size?, type?, disposition?, width?, height?, retryAfter? }. */
  async function once(request, item, referer) {
    const out = { id: item.id, status: 0 };
    if (item.picture) {
      const r = await ask(request, item.url, referer, 'GET', `bytes=0-${PROBE_BYTES - 1}`, PROBE_BYTES);
      const hold = refusedFor(r);
      if (hold !== null) return { ...out, status: r.status, retryAfter: hold };
      if (r.status === 200 || r.status === 206) {
        said(r, out);
        const size = r.status === 206 ? totalOf(r.headers.get('content-range')) : r.headers.get('content-encoding') ? undefined : count(r.headers.get('content-length'));
        if (size !== undefined) out.size = size;
        Object.assign(out, pictureSize(r.bytes) ?? {});
        return out;
      }
      // A server that refuses the range may still say the size.
    }
    const r = await ask(request, item.url, referer, 'HEAD', '', 0);
    const hold = refusedFor(r);
    if (hold !== null) return { ...out, status: r.status, retryAfter: hold };
    said(r, out);
    const length = r.headers.get('content-encoding') ? undefined : count(r.headers.get('content-length'));
    if (r.status === 200 && length) return { ...out, size: length };
    if (item.picture) return out;
    const g = await ask(request, item.url, referer, 'GET', 'bytes=0-0', 0);
    const again = refusedFor(g);
    if (again !== null) return { ...out, status: g.status, retryAfter: again };
    said(g, out);
    if (g.status === 206) {
      const size = totalOf(g.headers.get('content-range'));
      if (size !== undefined) out.size = size;
    } else if (g.status === 200 && !g.headers.get('content-encoding')) {
      const size = count(g.headers.get('content-length'));
      if (size) out.size = size;
    }
    return out;
  }

  /** One file, within the limits, waiting out a short Retry-After once (`patient`; without it, the wait is told at once). */
  async function one(request, item, page, patient) {
    const host = hostOf(item.url);
    const referer = refererFor(page, item.url);
    for (let tries = 0; ; tries++) {
      const hold = (held.get(host) ?? 0) - now();
      if (hold > (patient ? WAIT_MOST_MS : 0) || (hold > 0 && tries > 1)) return { id: item.id, status: 429, retryAfter: hold };
      if (hold > 0) await wait(hold);
      await slot(host);
      let r;
      try {
        // Someone else's answer may have put the host on hold while this one waited its turn.
        if ((held.get(host) ?? 0) > now()) continue;
        r = await once(request, item, referer);
        if (r.retryAfter !== undefined) held.set(host, Math.max(held.get(host) ?? 0, now() + r.retryAfter));
      } catch {
        return { id: item.id, status: 0 };
      } finally {
        free(host);
      }
      if (r.retryAfter === undefined || tries > 0 || !patient) return r;
    }
  }

  return {
    /** `items`: [{ id, url, picture }] (picture: its size in pixels is wanted); `page`: the page's address, for the referrer. */
    probe: (request, items, page) => Promise.all(items.map((i) => one(request, i, page, true))),
    /** One file asked about for a download that failed: a "wait" is told at once, so the job leaves the whole host alone. */
    recheck: (request, url, page) => one(request, { id: 0, url, picture: false }, page, false),
  };
}

/** The kind of picture a preview may show, by its first bytes (never SVG: it could carry a script). */
function previewType(b) {
  const at = (i, s) => b.length >= i + s.length && b.toString('latin1', i, i + s.length) === s;
  if (b.length > 8 && b[0] === 0x89 && at(1, 'PNG')) return 'image/png';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (at(0, 'GIF8')) return 'image/gif';
  if (at(0, 'RIFF') && at(8, 'WEBP')) return 'image/webp';
  if (at(4, 'ftyp') && (at(8, 'avif') || at(8, 'avis'))) return 'image/avif';
  if (at(0, 'BM')) return 'image/bmp';
  if (b.length > 4 && b[0] === 0 && b[1] === 0 && b[2] === 1 && b[3] === 0) return 'image/x-icon';
  return null;
}

/** A listed picture for its small preview, from the session's cache where it is: { type, data (base64) }, or null. */
async function preview(request, url, page) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), PROBE_MS);
  try {
    const referer = refererFor(page, url);
    const r = await request(url, { cache: 'force-cache', headers: referer ? { Referer: referer } : {}, signal: stop.signal });
    if (r.status !== 200 || Number(r.headers.get('content-length')) > PREVIEW_MOST) return null;
    const bytes = await head(r, PREVIEW_MOST + 1, stop);
    const type = bytes.length <= PREVIEW_MOST ? previewType(bytes) : null;
    return type ? { type, data: bytes.toString('base64') } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    stop.abort();
  }
}

/**
 * The downloads of the jobs. `session()` is your browsing's session (ready, its `will-download` calling `claim`), `send`
 * a message to the server ({ type: 'grab-event', key, state, … }).
 */
function createGrabDownloads({ session, send, log = () => {}, claimMs = CLAIM_MS }) {
  /** The transfers by the server's key. */
  const all = new Map();
  /** Those asked of the session whose download has not shown up yet. */
  let waiting = [];
  /** Asked for and given up on: should they show up, they are cancelled. */
  let given = [];
  const claimed = new WeakSet();

  const drop = (file) => {
    for (const f of [file, file + KEEP]) {
      try {
        fs.rmSync(f, { force: true });
      } catch {}
    }
  };

  const info = (t) => {
    const i = t.item;
    if (!i) return {};
    const etag = i.getETag() || '';
    const lastModified = i.getLastModifiedTime() || '';
    return { received: i.getReceivedBytes(), total: i.getTotalBytes(), name: i.getFilename(), etag, lastModified, urlChain: i.getURLChain(), startTime: i.getStartTime() };
  };

  /** A second name for the part, so that it outlives a cancel (the app quitting, say). */
  function keep(t) {
    const i = t.item;
    if (!i || !i.getETag() || !i.getLastModifiedTime()) return;
    try {
      const a = fs.statSync(t.file, { throwIfNoEntry: false });
      if (!a) return;
      const b = fs.statSync(t.file + KEEP, { throwIfNoEntry: false });
      if (b && b.ino === a.ino) return;
      fs.rmSync(t.file + KEEP, { force: true });
      fs.linkSync(t.file, t.file + KEEP);
    } catch (e) {
      // A disk without hard links: after a restart the file starts over.
      if (!t.noKeep) log('a part could not be kept', String((e && e.message) || e));
      t.noKeep = true;
    }
  }

  function report(t, state, more = {}) {
    send({ type: 'grab-event', key: t.key, state, ...info(t), ...(t.restarted ? { restarted: true } : {}), ...more });
    t.reportedAt = Date.now();
  }

  function attach(t, item) {
    claimed.add(item);
    clearTimeout(t.timer);
    waiting = waiting.filter((x) => x !== t);
    t.item = item;
    if (!t.resuming) item.setSavePath(t.file);
    item.on('updated', (_e, state) => {
      if (t.want === 'cancel' || t.want === 'drop') return;
      if (t.from && state === 'progressing' && item.getReceivedBytes() < t.from) {
        // The site did not give the rest: it starts again from nothing.
        t.restarted = true;
        t.from = 0;
      }
      keep(t);
      if (state === 'interrupted') return report(t, 'interrupted');
      if (item.isPaused()) return;
      const known = !!item.getETag();
      if (Date.now() - t.reportedAt < REPORT_MS && known === t.known) return;
      t.known = known;
      report(t, 'progress');
    });
    item.once('done', (_e, state) => {
      if (all.get(t.key) === t) all.delete(t.key);
      if (t.want === 'cancel') return drop(t.file);
      // Cancelled to keep it for later: Chromium deletes the part, the kept name stays.
      if (t.want === 'drop') return;
      if (state === 'completed') {
        try {
          fs.rmSync(t.file + KEEP, { force: true });
        } catch {}
        return report(t, 'done');
      }
      // 'cancelled' not asked for here (the app quitting) keeps the part; 'interrupted' is a failure the server weighs.
      report(t, state === 'cancelled' ? 'interrupted' : 'failed', state === 'cancelled' ? { gone: true } : {});
    });
    if (t.want === 'cancel') item.cancel();
    else if (t.want === 'pause') item.pause();
    else if (t.resuming) setImmediate(() => item.resume());
  }

  /** From the session's `will-download`: whether this download is a job's (it is taken then, and nothing else handles it). */
  function claim(item, wc) {
    if (claimed.has(item)) return true;
    // A job's downloads are asked of the session itself: one a page started has its page.
    if (wc) return false;
    const chain = item.getURLChain();
    const first = chain[0] ?? item.getURL();
    const matches = (t) => (t.resuming ? item.getSavePath() === t.file : first === t.url);
    const t = waiting.find(matches);
    if (t) {
      attach(t, item);
      return true;
    }
    const g = given.findIndex(matches);
    if (g >= 0) {
      const [old] = given.splice(g, 1);
      claimed.add(item);
      item.setSavePath(old.file + '.late');
      item.once('done', () => drop(old.file + '.late'));
      item.cancel();
      return true;
    }
    return false;
  }

  function expect(t) {
    all.set(t.key, t);
    waiting.push(t);
    t.timer = setTimeout(() => {
      if (!waiting.includes(t)) return;
      giveUp(t);
      report(t, 'failed', { received: 0, error: 'The site did not answer.' });
    }, claimMs);
    t.timer.unref?.();
  }

  function giveUp(t) {
    clearTimeout(t.timer);
    waiting = waiting.filter((x) => x !== t);
    if (all.get(t.key) === t) all.delete(t.key);
    given = [...given.slice(-50), t];
  }

  const transfer = (m, more) => ({ key: String(m.key), url: new URL(m.url).href, file: String(m.file), item: null, want: null, reportedAt: 0, known: false, restarted: false, ...more });

  async function begin(m, restarted) {
    const ses = await session();
    drop(m.file);
    const t = transfer(m, { restarted });
    expect(t);
    if (restarted) send({ type: 'grab-event', key: t.key, state: 'progress', received: 0, restarted: true });
    ses.downloadURL(t.url);
  }

  /** Goes on with a transfer: the one still here, else the part on disk when the server can give the rest, else from the start. */
  async function resume(m) {
    const live = all.get(String(m.key));
    if (live) {
      live.want = null;
      if (!live.item) return;
      if (live.item.getState() === 'interrupted') live.from = live.item.canResume() && live.item.getETag() ? live.item.getReceivedBytes() : 0;
      if (live.item.getState() === 'interrupted' && !(live.item.getETag() && live.item.getLastModifiedTime()) && live.item.getReceivedBytes() > 0) live.restarted = true;
      live.item.resume();
      report(live, 'progress');
      return;
    }
    const r = m.resume;
    const had = !!m.had;
    if (r && r.etag && r.lastModified && r.total > 0 && Array.isArray(r.urlChain) && r.urlChain.length) {
      try {
        if (!fs.existsSync(m.file) && fs.existsSync(m.file + KEEP)) fs.renameSync(m.file + KEEP, m.file);
        const size = fs.statSync(m.file, { throwIfNoEntry: false })?.size ?? 0;
        if (size === r.total) return send({ type: 'grab-event', key: String(m.key), state: 'done', received: size, total: size });
        if (size > 0 && size < r.total) {
          const ses = await session();
          const t = transfer(m, { resuming: true, from: size });
          expect(t);
          ses.createInterruptedDownload({ path: t.file, urlChain: r.urlChain, offset: size, length: r.total, eTag: r.etag, lastModified: r.lastModified, startTime: r.startTime || undefined });
          return;
        }
      } catch (e) {
        log('a download could not be resumed', String((e && e.message) || e));
        const t = all.get(String(m.key));
        if (t) giveUp(t);
      }
    }
    await begin(m, had);
  }

  function pause(m) {
    const t = all.get(String(m.key));
    if (!t) return;
    t.want = 'pause';
    if (!t.item) return;
    keep(t);
    t.item.pause();
    report(t, 'paused');
  }

  function cancel(m) {
    const t = all.get(String(m.key));
    if (t) {
      t.want = 'cancel';
      if (t.item) t.item.cancel();
      else giveUp(t);
    }
    if (m.file) drop(m.file);
  }

  /** The server started again: what is under way stops, keeping what can be resumed. */
  function reset() {
    for (const t of [...all.values()]) {
      if (!t.item) {
        giveUp(t);
        continue;
      }
      keep(t);
      t.want = 'drop';
      all.delete(t.key);
      t.item.cancel();
    }
  }

  /** A message of the server's ({ type: 'grab', op, key, url, file, resume?, had? }). */
  function message(m) {
    const fail = (e) => {
      log('a download did not start', String((e && e.message) || e));
      send({ type: 'grab-event', key: String(m.key), state: 'failed', received: 0, error: 'The download could not start.' });
    };
    try {
      if (m.op === 'start') void begin(m, false).catch(fail);
      else if (m.op === 'resume') void resume(m).catch(fail);
      else if (m.op === 'pause') pause(m);
      else if (m.op === 'cancel') cancel(m);
      else if (m.op === 'reset') reset();
    } catch (e) {
      fail(e);
    }
  }

  return { claim, message, transfers: all };
}

module.exports = { createProber, createGrabDownloads, pictureSize, previewType, preview, retryAfterMs, refererFor, dispositionName, PROBE_BYTES, PROBES, PROBES_PER_HOST, KEEP };
