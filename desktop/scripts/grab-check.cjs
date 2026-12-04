// Download everything on the real desktop app's browser (desktop/grab.cjs, desktop/grab-page.cjs, desktop/browser.cjs).
// Run by Electron as its main script (desktop/scripts/browser-selftest.mjs does that, with a display). It keeps a small
// site that counts what it gives, and runs itself again, one Electron process after another on one profile:
//   - `main`: your own tab lists the files of a page (500 links in under 3 s) in a world of ours; a private tab and an
//     agent's are refused; files are asked about with your browsing's session (sign-ins and the page as referrer, HEAD
//     refused sized through Content-Range, pictures' sizes in pixels from their first bytes, a server ignoring the range
//     hung up on); a preview is read; the right-click menu offers Download everything… on a page with files, never in a
//     private tab, and its pick reaches the window's page; downloads go through the session's own downloads, are claimed
//     for their job and saved where asked, pause and resume, and a refusal is told and asked about again;
//   - `kill`: half a file arrives, then the app is killed;
//   - `quit`: half another arrives, then the app quits (Chromium cancels and deletes what is under way);
//   - `resume`: both are taken up again and end with the right SHA-256; a server without an ETag starts over.
//   node desktop/scripts/browser-selftest.mjs --only-grab
'use strict';
const { app, BrowserWindow, session } = require('electron');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const phase = (process.argv.find((a) => a.startsWith('--phase=')) || '').slice(8);

app.commandLine.appendSwitch('disable-gpu');
app.disableHardwareAcceleration();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = 0;
let failed = 0;
const check = async (name, fn) => {
  try {
    await fn();
    ok++;
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${String((e && e.stack) || e).split('\n').slice(0, 8).join('\n     ')}`);
  }
};
const until = async (fn, ms = 8000, what = 'it') => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`${what} did not happen in ${ms} ms`);
    await sleep(30);
  }
};
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const bytes = (n, seed) => {
  const b = Buffer.alloc(n);
  for (let i = 0; i < n; i++) b[i] = (i * 31 + seed * 17 + (i >> 8)) & 255;
  return b;
};

// ---- the site (kept by the first process, which only runs the others) ----
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAAEUlEQVR4nGP4z8AARAwQCgAf7gP9Ydn6kQAAAABJRU5ErkJggg==', 'base64');
const BIG = bytes(1_500_000, 3);
const links = Array.from({ length: 500 }, (_, i) => `<li><a href="/files/${i}.pdf">Paper ${i}</a></li>`).join('');
const FILES = {
  '/files/0.pdf': { body: bytes(200_000, 1), type: 'application/pdf' },
  '/files/nohead.zip': { body: bytes(300_000, 2), headRefused: true },
  '/members.pdf': { body: bytes(1234, 4), member: true },
  '/pic.png': { body: Buffer.concat([PNG, bytes(500_000, 5)]), type: 'image/png' },
  '/deaf.png': { body: Buffer.concat([PNG, bytes(4_000_000, 6)]), type: 'image/png', ignoreRange: true, every: 2 },
  '/shown.png': { body: PNG, type: 'image/png' },
  '/live.iso': { body: BIG, every: 20 },
  '/killed.iso': { body: BIG, every: 40 },
  '/quit.iso': { body: BIG, every: 40 },
  '/noetag.iso': { body: BIG, every: 40, noTag: true },
};
const PAGES = {
  '/app': '<!doctype html><title>app</title><script>window.__cmds=[];window.__menus=[];hydorDesktop.browser.onCommand((c)=>__cmds.push(c));hydorDesktop.browser.onMenu((m)=>__menus.push(m));</script>',
  '/many': `<!doctype html><title>Many files</title><body><ul>${links}</ul><a href="/about">a page</a><img src="/shown.png">`,
  '/one': '<!doctype html><title>One file</title><body><a href="/files/0.pdf">one</a> <a href="/about">a page</a>',
};
function siteServer(log) {
  return http.createServer((req, res) => {
    const p = req.url.split('?')[0];
    if (p === '/__log') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return void res.end(JSON.stringify(log));
    }
    if (PAGES[p]) {
      res.writeHead(200, { 'content-type': 'text/html', ...(p === '/many' ? { 'set-cookie': 'member=1; Path=/' } : {}) });
      return void res.end(PAGES[p]);
    }
    const f = FILES[p];
    const entry = { method: req.method, path: p, range: req.headers.range, ifRange: req.headers['if-range'], referer: req.headers.referer, cookie: req.headers.cookie, sent: 0 };
    log.push(entry);
    if (p === '/busy.pdf') {
      res.writeHead(429, { 'retry-after': '7' });
      return void res.end('wait');
    }
    if (!f) return void (res.writeHead(404), res.end('nf'));
    if (f.member && !/(^|; )member=1/.test(String(req.headers.cookie || ''))) return void (res.writeHead(403), res.end('no'));
    if (f.headRefused && req.method === 'HEAD') return void (res.writeHead(405), res.end());
    const headers = { 'content-type': f.type || 'application/octet-stream', 'accept-ranges': 'bytes', 'cache-control': p === '/shown.png' ? 'max-age=600' : 'no-store' };
    if (!f.noTag) Object.assign(headers, { etag: '"v1"', 'last-modified': 'Wed, 01 Jan 2025 00:00:00 GMT' });
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    let from = 0;
    let to = f.body.length - 1;
    let status = 200;
    if (range && !f.ignoreRange && (!req.headers['if-range'] || (!f.noTag && req.headers['if-range'] === '"v1"'))) {
      from = Number(range[1]);
      if (range[2]) to = Math.min(to, Number(range[2]));
      status = 206;
      headers['content-range'] = `bytes ${from}-${to}/${f.body.length}`;
    }
    const part = f.body.subarray(from, to + 1);
    headers['content-length'] = part.length;
    res.writeHead(status, headers);
    if (req.method === 'HEAD') return void res.end();
    let at = 0;
    const next = () => {
      if (res.destroyed) return;
      if (at >= part.length) return void res.end();
      const chunk = part.subarray(at, at + 16_384);
      at += chunk.length;
      entry.sent += chunk.length;
      if (res.write(chunk)) f.every ? setTimeout(next, f.every) : setImmediate(next);
      else res.once('drain', next);
    };
    next();
  });
}

// ---- the first process: the site, and the others in turn ----
async function lead() {
  const log = [];
  const server = siteServer(log);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-grab-check-'));
  const flags = process.argv.filter((a) => a.startsWith('--disable-') || a === '--no-sandbox');
  let bad = false;
  for (const ph of ['main', 'kill', 'quit', 'resume']) {
    const code = await new Promise((resolve) => {
      const child = spawn(process.execPath, [__filename, `--phase=${ph}`, `--site=${base}`, `--tmp=${tmp}`, `--user-data-dir=${path.join(tmp, 'user')}`, ...flags], { stdio: ['ignore', 'inherit', 'inherit'] });
      const timer = setTimeout(() => child.kill('SIGKILL'), 90_000);
      child.on('exit', (c, signal) => {
        clearTimeout(timer);
        resolve(signal ? signal : c);
      });
    });
    // The kill phase ends by being killed.
    const fine = ph === 'kill' ? code === 'SIGKILL' && fs.existsSync(path.join(tmp, 'killed.json')) : code === 0;
    if (!fine) {
      bad = true;
      console.log(`FAIL the ${ph} run ended with ${code}`);
    }
  }
  server.closeAllConnections();
  server.close();
  fs.rmSync(tmp, { recursive: true, force: true });
  app.exit(bad ? 1 : 0);
}

// ---- a run of the app ----
async function run() {
  const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`)).slice(n.length + 3);
  const base = arg('site');
  const tmp = arg('tmp');
  const to = path.join(tmp, 'saved');
  fs.mkdirSync(to, { recursive: true });
  const seen = async () => (await fetch(`${base}/__log`)).json();
  const { createBrowser } = require('../browser.cjs');

  const toServer = [];
  const pending = new Map();
  const events = [];
  const waiters = [];
  let seq = 0;
  let win = null;
  const browser = createBrowser({
    log: (...a) => console.log('  [browser]', ...a),
    toServer: (m) => {
      toServer.push(m);
      if (m.type !== 'cdp') return;
      const msg = JSON.parse(m.data);
      if (msg.id !== undefined) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        if (p) msg.error ? p.reject(new Error(`${msg.error.code} ${msg.error.message}`)) : p.resolve(msg.result);
      } else {
        events.push(msg);
        for (const w of [...waiters]) if (w.pred(msg)) (waiters.splice(waiters.indexOf(w), 1), w.resolve(msg));
      }
    },
    mainWindow: () => win,
    fromOwnPage: (e) => !!e.senderFrame && !!e.senderFrame.url && new URL(e.senderFrame.url).origin === base,
    ext: null,
  });
  browser.registerIpc();
  const cdp = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      browser.message({ type: 'cdp', conn: 'c1', data: JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }) });
      setTimeout(() => pending.has(id) && (pending.delete(id), reject(new Error(`${method} timed out`))), 20_000).unref();
    });
  const openTab = async (url, params = {}) => {
    const mark = events.length;
    const { targetId } = await cdp('Target.createTarget', { url: 'about:blank', ...params });
    const sid = events.slice(mark).find((m) => m.method === 'Target.attachedToTarget' && m.params.targetInfo.targetId === targetId).params.sessionId;
    await cdp('Page.enable', {}, sid);
    await cdp('Runtime.runIfWaitingForDebugger', {}, sid);
    const loaded = new Promise((resolve) => waiters.push({ pred: (m) => m.method === 'Page.loadEventFired' && m.sessionId === sid, resolve }));
    await cdp('Page.navigate', { url }, sid);
    await loaded;
    return { targetId, sid };
  };

  /** The jobs' downloads: the server's messages in, what is heard of a key out. */
  const grab = (m) => browser.message({ type: 'grab', ...m });
  const heard = (key) => toServer.filter((m) => m.type === 'grab-event' && m.key === key);
  const ended = (key, ms = 30_000) => until(() => heard(key).find((m) => m.state === 'done' || m.state === 'failed'), ms, `the end of ${key}`);
  const start = (key, p) => {
    const file = path.join(to, `.${key}.part`);
    grab({ op: 'start', key, url: base + p, file });
    return file;
  };
  const resumeOf = (m) => ({ etag: m.etag, lastModified: m.lastModified, urlChain: m.urlChain, startTime: m.startTime, total: m.total });
  const halfway = (key) => until(() => heard(key).filter((m) => m.state === 'progress' && m.received > 200_000).at(-1), 30_000, `half of ${key}`);

  await browser.launch({ conn: 'c1', profile: 'browsing', proxy: 0, extensions: [] });
  await cdp('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });

  if (phase === 'main') {
    win = new BrowserWindow({ width: 1100, height: 800, show: true, webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false, preload: process.env.HYDOR_PRELOAD } });
    await win.loadURL(`${base}/app`);
    const page = (expr) => win.webContents.executeJavaScript(expr, true);
    const own = await openTab(`${base}/many`);
    const T = () => browser.conns.get('c1').targets.get(own.targetId);

    await check('your own tab lists the files of its page: 500 links in under 3 s', async () => {
      const t0 = Date.now();
      const r = await cdp('Hydor.grabScan', { targetId: own.targetId });
      assert.ok(Date.now() - t0 < 3000, `${Date.now() - t0} ms`);
      assert.equal(r.url, `${base}/many`);
      assert.equal(r.found.length, 501);
      const pic = r.found.find((f) => f.url === `${base}/shown.png`);
      assert.deepEqual([pic.from, pic.w, pic.h], ['img', 2, 3]);
      assert.equal(await T().wc.executeJavaScript('typeof scanPage', true), 'undefined', 'nothing left in the page’s own world');
    });

    const asked = async (paths, picture = false) => (await cdp('Hydor.grabProbe', { targetId: own.targetId, page: `${base}/many`, items: paths.map((p, id) => ({ id, url: base + p, picture })) })).results;
    await check('files are asked about with your browsing’s session: sizes, the sign-in, the page as referrer; HEAD refused is sized through Content-Range', async () => {
      const r = await asked(['/files/0.pdf', '/files/nohead.zip', '/members.pdf']);
      assert.deepEqual(r.map((x) => x.size), [200_000, 300_000, 1234], JSON.stringify(r));
      const log = (await seen()).filter((l) => ['/files/0.pdf', '/files/nohead.zip', '/members.pdf'].includes(l.path));
      assert.ok(log.every((l) => l.referer === `${base}/many`), JSON.stringify(log.map((l) => l.referer)));
      assert.ok(log.find((l) => l.path === '/members.pdf').cookie.includes('member=1'));
      assert.deepEqual(log.filter((l) => l.path === '/files/nohead.zip').map((l) => [l.method, l.range]), [['HEAD', undefined], ['GET', 'bytes=0-0']]);
      assert.ok(log.every((l) => l.sent <= 1), JSON.stringify(log.map((l) => l.sent)));
    });
    await check('pictures give their size in pixels from the first 64 KB; a server that ignores the range is hung up on', async () => {
      const r = await asked(['/pic.png', '/deaf.png'], true);
      assert.deepEqual(r.map((x) => [x.width, x.height, x.size]), [[2, 3, 500_000 + PNG.length], [2, 3, 4_000_000 + PNG.length]], JSON.stringify(r));
      await sleep(700);
      const log = await seen();
      assert.equal(log.find((l) => l.path === '/pic.png').sent, 65_536);
      const deaf = log.find((l) => l.path === '/deaf.png');
      assert.ok(deaf.sent < 600_000, `${deaf.sent} of 4 MB went out before the hang-up`);
    });
    await check('a preview is read from your browsing’s session', async () => {
      const r = await cdp('Hydor.grabPreview', { targetId: own.targetId, url: `${base}/shown.png`, page: `${base}/many` });
      assert.equal(r.picture && r.picture.type, 'image/png', JSON.stringify(r).slice(0, 200));
      assert.equal(sha(Buffer.from(r.picture.data, 'base64')), sha(PNG));
    });
    await check('a private tab and an agent’s tab list nothing', async () => {
      const { browserContextId } = await cdp('Target.createBrowserContext', { hydorPrivate: true });
      const priv = await openTab(`${base}/many`, { browserContextId });
      for (const [m, p] of [['Hydor.grabScan', {}], ['Hydor.grabProbe', { items: [{ id: 0, url: `${base}/files/0.pdf` }] }], ['Hydor.grabPreview', { url: `${base}/shown.png` }]]) await assert.rejects(cdp(m, { targetId: priv.targetId, ...p }), /No such tab/, m);
      const agent = await openTab(`${base}/many`, { hydorAgent: true });
      await assert.rejects(cdp('Hydor.grabScan', { targetId: agent.targetId }), /No such tab/);
      // Its right-click menu has no item either.
      await page(`hydorDesktop.browser.show(${JSON.stringify(priv.targetId)}, {x:100,y:80,w:640,h:400})`);
      await sleep(300);
      const n = await page('__menus.length');
      browser.conns.get('c1').targets.get(priv.targetId).wc.emit('context-menu', {}, menuAt(`${base}/many`));
      await until(() => page(`__menus.length > ${n}`), 8000, 'the private tab’s menu');
      const ids = (await page('__menus.at(-1)')).items.map((i) => i.id);
      assert.ok(ids.length > 1 && !ids.includes('download-all'), ids.join(' '));
      await page(`hydorDesktop.browser.hide(${JSON.stringify(priv.targetId)})`);
      await cdp('Target.closeTarget', { targetId: agent.targetId });
      await cdp('Target.disposeBrowserContext', { browserContextId });
    });
    function menuAt(url) {
      return { x: 600, y: 20, pageURL: url, linkURL: '', srcURL: '', mediaType: 'none', selectionText: '', isEditable: false, misspelledWord: '', dictionarySuggestions: [], editFlags: {} };
    }
    await check('the right-click menu offers Download everything… on a page with two files or more, and its pick reaches the window', async () => {
      await page(`hydorDesktop.browser.show(${JSON.stringify(own.targetId)}, {x:100,y:80,w:640,h:400})`);
      await sleep(300);
      const open = async () => {
        const n = await page('__menus.length');
        T().wc.emit('context-menu', {}, menuAt(T().wc.getURL()));
        await until(() => page(`__menus.length > ${n}`), 8000, 'the menu');
        return page('__menus.at(-1)');
      };
      const m = await open();
      assert.equal(m.items.find((i) => i.id === 'download-all')?.label, 'Download everything…', m.items.map((i) => i.id).join(' '));
      const n = await page('__cmds.length');
      await page(`hydorDesktop.browser.menuPick(${JSON.stringify(T().id)}, ${m.menu}, 'download-all')`);
      await until(() => page(`__cmds.length > ${n}`), 3000, 'the command');
      assert.deepEqual(await page('__cmds.at(-1)'), { cmd: 'grab', target: T().id });
      const loaded = new Promise((resolve) => waiters.push({ pred: (x) => x.method === 'Page.loadEventFired' && x.sessionId === own.sid, resolve }));
      await cdp('Page.navigate', { url: `${base}/one` }, own.sid);
      await loaded;
      const one = await open();
      assert.ok(!one.items.some((i) => i.id === 'download-all'), 'a page with one file has none');
      await page(`hydorDesktop.browser.hide(${JSON.stringify(own.targetId)})`);
    });

    await check('a job’s download goes through your session’s downloads, is saved where asked with the sign-in, and nothing else takes it', async () => {
      const had = toServer.length;
      const file = start('a', '/files/0.pdf');
      const end = await ended('a');
      assert.equal(end.state, 'done', JSON.stringify(end));
      assert.equal(sha(fs.readFileSync(file)), sha(FILES['/files/0.pdf'].body));
      assert.equal(end.total, 200_000);
      assert.ok(!fs.existsSync(`${file}.keep`));
      const m = start('m', '/members.pdf');
      assert.equal((await ended('m')).state, 'done');
      assert.equal(fs.statSync(m).size, 1234);
      assert.ok(!toServer.slice(had).some((x) => x.type === 'cdp' && /Browser\.download/.test(x.data)), 'the browser did not take it as a download of a page');
    });
    await check('pause and resume: nothing more arrives while paused, and the file ends whole', async () => {
      const file = start('live', '/live.iso');
      await halfway('live');
      grab({ op: 'pause', key: 'live' });
      await sleep(500);
      const size = fs.statSync(file).size;
      await sleep(600);
      assert.equal(fs.statSync(file).size, size);
      assert.ok(size < BIG.length);
      grab({ op: 'resume', key: 'live', url: `${base}/live.iso`, file, had: true });
      assert.equal((await ended('live')).state, 'done');
      assert.equal(sha(fs.readFileSync(file)), sha(BIG));
    });
    await check('a refusal is told with nothing received, and asking again says why; a "wait" comes back with its time', async () => {
      start('no', '/gone.pdf');
      const end = await ended('no');
      assert.equal(end.state, 'failed');
      assert.equal(end.received || 0, 0);
      assert.equal((await browser.grabAsk(`${base}/gone.pdf`, `${base}/many`)).result.status, 404);
      const busy = (await browser.grabAsk(`${base}/busy.pdf`, `${base}/many`)).result;
      assert.deepEqual([busy.status, busy.retryAfter], [429, 7000]);
    });
    await check('Stop takes the part away', async () => {
      const file = start('stop', '/live.iso');
      await halfway('stop');
      grab({ op: 'cancel', key: 'stop', file });
      await sleep(600);
      assert.ok(!fs.existsSync(file) && !fs.existsSync(`${file}.keep`), fs.readdirSync(to).join(' '));
    });
    await finish();
  } else if (phase === 'kill' || phase === 'quit') {
    const key = phase === 'kill' ? 'killed' : 'quit';
    const file = start(key, `/${key}.iso`);
    const bare = phase === 'kill' ? start('noetag', '/noetag.iso') : '';
    const m = await halfway(key);
    if (bare) await halfway('noetag');
    assert.ok(m.etag && m.lastModified && m.urlChain.length && m.total === BIG.length, JSON.stringify(m));
    fs.writeFileSync(path.join(tmp, `${key}.json`), JSON.stringify({ file, resume: resumeOf(m), ...(bare ? { bare } : {}) }));
    if (phase === 'kill') process.kill(process.pid, 'SIGKILL');
    else {
      app.once('quit', () => console.log('ok   the app quit with a download under way'));
      app.quit();
    }
  } else {
    for (const key of ['killed', 'quit']) {
      await check(`after the app was ${key === 'killed' ? 'killed' : 'quit'} half way, the file is taken up again from there and ends with the right SHA-256`, async () => {
        const s = JSON.parse(fs.readFileSync(path.join(tmp, `${key}.json`), 'utf8'));
        const left = fs.readdirSync(to).filter((f) => f.startsWith(`.${key}.`));
        assert.ok(left.length, 'nothing of it left on disk');
        const mark = (await seen()).length;
        grab({ op: 'resume', key, url: `${base}/${key}.iso`, file: s.file, resume: s.resume, had: true });
        const end = await ended(key);
        assert.equal(end.state, 'done', JSON.stringify(end));
        assert.ok(!heard(key).some((m) => m.restarted), 'it started over');
        assert.equal(sha(fs.readFileSync(s.file)), sha(BIG));
        const asks = (await seen()).slice(mark).filter((l) => l.path === `/${key}.iso`);
        assert.match(String(asks[0].range), /^bytes=[1-9]\d+-/, JSON.stringify(asks));
        assert.equal(asks[0].ifRange, '"v1"');
        assert.ok(!fs.existsSync(`${s.file}.keep`));
      });
    }
    await check('without an ETag it starts over, says so, and ends with the right SHA-256', async () => {
      const s = JSON.parse(fs.readFileSync(path.join(tmp, 'killed.json'), 'utf8'));
      grab({ op: 'resume', key: 'noetag', url: `${base}/noetag.iso`, file: s.bare, had: true });
      assert.equal((await ended('noetag')).state, 'done');
      assert.ok(heard('noetag').some((m) => m.restarted), 'not said');
      assert.equal(sha(fs.readFileSync(s.bare)), sha(BIG));
    });
    await finish();
  }

  async function finish() {
    browser.closeAll?.();
    console.log(`${ok} passed${failed ? `, ${failed} failed` : ''} (${phase})`);
    setTimeout(() => app.exit(failed ? 1 : 0), 200);
  }
}

app.on('window-all-closed', () => {});
app.whenReady()
  .then(() => (phase ? run() : lead()))
  .catch((e) => {
    console.log(`FAIL (the check itself, ${phase || 'lead'})\n     ${String((e && e.stack) || e)}`);
    app.exit(1);
  });
