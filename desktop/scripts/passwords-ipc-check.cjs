// Passwords and passkeys in the desktop app's own browser (desktop/passwords.cjs, passwords-preload.cjs), checked in a real
// Electron with a local test site of sign-in and sign-up forms. Run by Electron as its main script (browser-selftest.mjs
// does that, with a display: `node desktop/scripts/browser-selftest.mjs --only-pw`). It stands in for the server (its
// answers over the private channel, kept in memory here: the server's own rules are server/browser/logins-test.ts) and
// for the app's window (a real BrowserWindow with desktop/preload.cjs on a page of its own origin), and checks through
// `window.hydorDesktop.passwords`, as the web app uses it:
//   - the preload is registered on your browsing profile's persistent session and on no private context's (the list of
//     registered preloads of each session), and an agent's tab in your browsing is told off;
//   - save: a sign-in that goes through (the next page has no password field) asks the bar with the site and username,
//     never the password, which the page gets only on Show; Save keeps it; a sign-in that did not go through (the form
//     again) asks nothing; a page that signs in with fetch and takes its form away asks too; a two-step sign-in names its
//     username from the first step;
//   - update: another password for a saved sign-in asks Update; never: Never for this site, and the next sign-in there
//     asks nothing;
//   - fill: the key chip's state follows the page's fields; filling sets the username and password with input and change
//     events, never submits, and leaves an iframe of another site empty; the bridge refuses a page that is not this
//     computer's own; a sign-in of another site, or of this computer on another port, is not filled here, and the preload
//     takes a fill only for its page's own host and port (location.host);
//   - a strong password in a sign-up form's two fields, within its minlength, maxlength and pattern;
//   - Copy puts the password on the clipboard and takes it off again; Import… hands the server the picked file and moves
//     it to the trash after; the passkey state; and the vault key's sealer in Electron (dev never seals, a stand-in store
//     seals and opens, Electron's own safeStorage says which store this computer has).
'use strict';
const { app, BrowserWindow, clipboard, safeStorage, session } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createBrowser } = require('../browser.cjs');
const { createPasswords, strongPassword, PRELOAD } = require('../passwords.cjs');
const { vaultKeyFor, createVaultKey, fakeSafeStorage } = require('../vault-key.cjs');

app.commandLine.appendSwitch('disable-gpu');
app.disableHardwareAcceleration();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** A sign-in's site as the server keys it (shared/passwords.ts siteOf): the host with its port. */
const siteOf = (url) => {
  const u = new URL(url);
  const h = u.hostname.toLowerCase().replace(/\.$/, '');
  return u.port ? `${h}:${u.port}` : h;
};
let ok = 0;
let failed = 0;
const check = async (name, fn) => {
  try {
    await fn();
    ok++;
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${String((e && e.stack) || e).split('\n').slice(0, 5).join('\n     ')}`);
  }
};
const until = async (fn, ms = 5000, what = 'it') => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`${what} did not happen in ${ms} ms`);
    await sleep(50);
  }
};

// ---- the test site: sign-in, sign-up, a fetch sign-in, two steps, and a page with another site's sign-in in a frame ----
let sitePort = 0;
const submits = [];
const form = (action, extra = '') => `<!doctype html><title>sign in</title><body>
<form id=f method=post action="${action}"><input id=u name=u autocomplete=username><input id=p name=p type=password autocomplete=current-password><button id=go>Sign in</button></form>${extra}
<script>window.__events=[];for(const id of ['u','p'])document.getElementById(id).addEventListener('input',()=>__events.push('input:'+id));document.getElementById('p').addEventListener('change',()=>__events.push('change:p'));f.addEventListener('submit',()=>__events.push('submit'));</script>`;
const pages = {
  '/app': '<!doctype html><title>app</title><body><script>window.__tabs=[];window.__pending=[];window.__gone=[];hydorDesktop.passwords.onTab((t)=>__tabs.push(t));hydorDesktop.passwords.onPending((p)=>__pending.push(p));hydorDesktop.passwords.onPendingGone((p)=>__gone.push(p));</script>',
  '/login': form('/welcome'),
  '/login-fail': form('/login-again'),
  '/welcome': '<!doctype html><title>welcome</title><body><h1>Signed in</h1>',
  '/signup': `<!doctype html><title>sign up</title><body><form method=post action="/welcome"><input id=u name=u autocomplete=username>
<input id=n1 type=password autocomplete=new-password minlength=12 maxlength=16 pattern="[A-Za-z0-9]+"><input id=n2 type=password autocomplete=new-password><button>Create</button></form>`,
  '/spa': `<!doctype html><title>spa</title><body><div id=box><input id=u autocomplete=username><input id=p type=password><button id=go type=button>Sign in</button></div>
<script>go.onclick=()=>{fetch('/api-login',{method:'POST'}).then(()=>{box.remove();document.body.insertAdjacentHTML('beforeend','<h1>Hello</h1>')})}</script>`,
  '/step1': `<!doctype html><title>step 1</title><body><form method=get action="/step2"><input id=e type=email name=e autocomplete=username><button id=next>Next</button></form>`,
  '/step2': `<!doctype html><title>step 2</title><body><form method=post action="/welcome"><input id=p type=password><button id=go>Sign in</button></form>`,
  '/framed': `<!doctype html><title>framed</title><body>${'<p>a page with another site’s sign-in in a frame</p>'}<iframe id=fr src="http://127.0.0.1:__PORT__/login-frame" width=400 height=200></iframe>`,
  '/login-frame': form('/welcome'),
};
const site = http.createServer((req, res) => {
  const p = req.url.split('?')[0];
  if (req.method === 'POST') submits.push(p);
  if (p === '/api-login') return void (res.writeHead(200, { 'content-type': 'application/json' }), res.end('{"ok":true}'));
  if (p === '/login-again') return void (res.writeHead(200, { 'content-type': 'text/html' }), res.end(form('/welcome', '<p>Wrong password</p>')));
  const body = pages[p];
  if (!body) return void (res.writeHead(404), res.end('nf'));
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(body.replace(/__PORT__/g, String(sitePort)));
});
const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(s.address().port)));

app.whenReady().then(async () => {
  sitePort = await listen(site);
  // The app's own pages are on 127.0.0.1; the test site's are on localhost (this computer: http is allowed there).
  const appOrigin = `http://127.0.0.1:${sitePort}`;
  const siteUrl = (p) => `http://localhost:${sitePort}${p}`;
  // The test site's site, as the server keys a sign-in on this computer: its host with its port.
  const HERE = `localhost:${sitePort}`;

  // ---- the server's side: its answers over the private channel, kept here ----
  const saved = new Map();
  const never = new Set();
  const asked = [];
  let nextId = 1;
  const find = (host, username) => [...saved.values()].find((l) => l.host === host && l.username === username);
  const answers = {
    'pw-check': (m) => {
      const host = siteOf(m.url);
      if (never.has(host)) return { kind: 'never', host };
      const l = find(host, m.username);
      if (!l) return { kind: 'save', host };
      return { kind: l.password === m.password ? 'same' : 'update', id: l.id, host };
    },
    'pw-save': (m) => {
      const l = m.id ? saved.get(m.id) : find(siteOf(m.url), m.username);
      if (l) {
        if (m.password) l.password = m.password;
        return { login: { id: l.id, host: l.host, username: l.username } };
      }
      const id = `lg_${nextId++}`;
      const u = new URL(m.url);
      saved.set(id, { id, host: siteOf(m.url), origin: u.origin, username: m.username, password: m.password });
      return { login: { id, host: siteOf(m.url), username: m.username } };
    },
    'pw-never': (m) => (never.add(m.host), {}),
    'pw-get': (m) => {
      const l = saved.get(m.id);
      if (!l) throw new Error('That sign-in is not saved');
      return { ...l };
    },
    'pw-import-file': (m) => ({ token: 'tok-1', name: path.basename(m.path) }),
  };
  const askServer = async (what, m = {}) => {
    asked.push({ what, ...m });
    const f = answers[what];
    if (!f) throw new Error(`nothing answers ${what}`);
    return f(m);
  };
  // The system's file picker and trash, stood in for.
  const trashed = [];
  let pickFile = null;
  const electron = require('electron');
  const stand = {
    ...electron,
    ipcMain: electron.ipcMain,
    clipboard: electron.clipboard,
    BrowserWindow: electron.BrowserWindow,
    dialog: { showOpenDialog: async () => ({ canceled: !pickFile, filePaths: pickFile ? [pickFile] : [] }), showSaveDialog: async () => ({ canceled: true }) },
    shell: { trashItem: async (p) => void trashed.push(p) },
  };

  const CONN = 'c1';
  let win = null;
  let seq = 0;
  const pending = new Map();
  const events = [];
  const waiters = [];
  const toServer = (m) => {
    if (m.type !== 'cdp') return;
    const msg = JSON.parse(m.data);
    if (msg.id !== undefined) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (p) msg.error ? p.reject(new Error(`${msg.error.code} ${msg.error.message}`)) : p.resolve(msg.result);
    } else {
      events.push(msg);
      for (const w of [...waiters]) if (w.method === msg.method && (!w.pred || w.pred(msg))) (waiters.splice(waiters.indexOf(w), 1), w.resolve(msg));
    }
  };
  const fromThisMachine = (e) => {
    if (!e.senderFrame || !e.senderFrame.url) return false;
    const u = new URL(e.senderFrame.url);
    return u.origin === appOrigin && !/^\/m\//.test(u.pathname);
  };
  let browser = null;
  const passwords = createPasswords({ log: (...a) => console.log('  [passwords]', ...a), askServer, fromOwnPage: fromThisMachine, tabs: { byWc: (wc) => browser.passwordTabs.byWc(wc), byTarget: (t) => browser.passwordTabs.byTarget(t) }, electron: stand, platform: 'linux', clipboardMs: 400 });
  passwords.registerIpc();
  browser = createBrowser({ log: (...a) => console.log('  [browser]', ...a), toServer, mainWindow: () => win, fromOwnPage: fromThisMachine, ext: null, adblock: null, passwords });
  browser.registerIpc();

  const cdp = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      browser.message({ type: 'cdp', conn: CONN, data: JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }) });
      setTimeout(() => pending.has(id) && (pending.delete(id), reject(new Error(`${method} timed out`))), 20_000).unref();
    });
  const waitEvent = (method, pred, ms = 8000) =>
    new Promise((resolve, reject) => {
      const w = { method, pred, resolve };
      waiters.push(w);
      setTimeout(() => waiters.includes(w) && (waiters.splice(waiters.indexOf(w), 1), reject(new Error(`no ${method} in ${ms} ms`))), ms).unref();
    });
  const evalIn = async (sid, expr) => {
    const r = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, sid);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const openTab = async (url, params = {}) => {
    const mark = events.length;
    const { targetId } = await cdp('Target.createTarget', { url: 'about:blank', ...params });
    const attached = events.slice(mark).find((m) => m.method === 'Target.attachedToTarget' && m.params.targetInfo.targetId === targetId);
    const sid = attached.params.sessionId;
    await cdp('Page.enable', {}, sid);
    await cdp('Runtime.runIfWaitingForDebugger', {}, sid);
    await go({ sid }, url);
    return { targetId, sid };
  };
  const go = async (tab, url) => {
    const loaded = waitEvent('Page.loadEventFired', (m) => m.sessionId === tab.sid);
    await cdp('Page.navigate', { url }, tab.sid);
    await loaded;
  };
  /** The page's own script types and presses its button (what a person does, as far as the page and the preload see it). */
  const signIn = async (tab, user, pass, button = 'go') => {
    const loaded = waitEvent('Page.loadEventFired', (m) => m.sessionId === tab.sid, 8000).catch(() => null);
    await evalIn(tab.sid, `(()=>{const u=document.getElementById('u')||document.getElementById('e');if(u&&${JSON.stringify(user)}!==null)u.value=${JSON.stringify(user)};const p=document.getElementById('p');if(p)p.value=${JSON.stringify(pass)};document.getElementById(${JSON.stringify(button)}).click();return 1})()`);
    return loaded;
  };

  try {
    await browser.launch({ conn: CONN, profile: 'browsing', proxy: null, extensions: [] });
    await cdp('Target.setDiscoverTargets', { discover: true });
    await cdp('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
    win = new BrowserWindow({ width: 1200, height: 800, show: true, webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false, preload: process.env.HYDOR_PRELOAD } });
    await win.loadURL(`${appOrigin}/app`);
    const page = (expr) => win.webContents.executeJavaScript(expr, true);
    const pendingNow = () => page('__pending.slice()');

    let tab;
    await check('the preload is on your browsing profile’s session only: not a private context’s, and an agent’s tab is told off', async () => {
      const own = session.fromPartition('persist:hydor-browsing').getPreloadScripts();
      assert.ok(
        own.some((s) => s.filePath === PRELOAD && s.type === 'frame'),
        JSON.stringify(own),
      );
      const { browserContextId } = await cdp('Target.createBrowserContext', { hydorPrivate: true });
      const priv = await openTab(siteUrl('/login'), { browserContextId });
      const t = browser.conns.get(CONN).targets.get(priv.targetId);
      assert.match(t.ctx.partition, /^hydor-private-/);
      const list = t.ctx.ses.getPreloadScripts();
      console.log(`     registered preloads: persist:hydor-browsing ${JSON.stringify(own.map((s) => path.basename(s.filePath)))}, ${t.ctx.partition} ${JSON.stringify(list.map((s) => path.basename(s.filePath)))}`);
      assert.ok(!list.some((s) => s.filePath === PRELOAD), 'the passwords preload is on a private session');
      assert.equal(list.length, 0);
      // A sign-in there asks nothing.
      const before = asked.length;
      await signIn(priv, 'private-user', 'private-pw');
      await sleep(3000);
      assert.equal(asked.slice(before).filter((a) => a.what === 'pw-check').length, 0);
      assert.equal((await pendingNow()).length, 0);
      await cdp('Target.disposeBrowserContext', { browserContextId });
      // An agent's tab in your browsing shares the session, and is told off: nothing is noticed there either.
      const agent = await openTab(siteUrl('/login'), { hydorAgent: true });
      await signIn(agent, 'agent-user', 'agent-pw');
      await sleep(3000);
      assert.equal(asked.slice(before).filter((a) => a.what === 'pw-check').length, 0);
      assert.equal((await page('__tabs.filter((x)=>x.target===' + JSON.stringify(agent.targetId) + ').length')), 0);
      await cdp('Target.closeTarget', { targetId: agent.targetId });
    });

    await check('save: the next page has no password field, so the bar asks with the site and username, never the password; Show and Save', async () => {
      tab = await openTab(siteUrl('/login'));
      const chip = await until(() => page(`__tabs.filter((x)=>x.target===${JSON.stringify(tab.targetId)}).pop()`), 5000, 'the chip’s state');
      assert.deepEqual([chip.host, chip.password, chip.signup], [HERE, true, false]);
      await signIn(tab, 'alice@mail.com', 'pw-one-1');
      const p = await until(async () => (await pendingNow()).find((x) => x.username === 'alice@mail.com'), 6000, 'the bar’s question');
      assert.deepEqual([p.host, p.kind, p.target], [HERE, 'save', tab.targetId]);
      assert.ok(!JSON.stringify(await page('__pending')).includes('pw-one-1'), 'no password in what the page heard');
      assert.equal(await page(`hydorDesktop.passwords.pendingShow(${JSON.stringify(p.id)})`), 'pw-one-1');
      await page(`hydorDesktop.passwords.pendingSave(${JSON.stringify(p.id)})`);
      assert.equal(find(HERE, 'alice@mail.com').password, 'pw-one-1');
      await until(() => page(`__gone.some((g)=>g.id===${JSON.stringify(p.id)})`), 3000, 'the question going');
      // The chip on the next page: no password field.
      const after = await until(async () => {
        const c = await page(`__tabs.filter((x)=>x.target===${JSON.stringify(tab.targetId)}).pop()`);
        return c && c.password === false ? c : null;
      }, 3000, 'the chip going');
      assert.equal(after.password, false);
    });

    await check('a sign-in that did not go through (the form again) asks nothing', async () => {
      await go(tab, siteUrl('/login-fail'));
      const n = (await pendingNow()).length;
      await signIn(tab, 'bob', 'wrong-pw');
      await sleep(3500);
      assert.equal((await pendingNow()).length, n);
      assert.ok(!asked.some((a) => a.what === 'pw-check' && a.username === 'bob'));
    });

    await check('update: another password for a saved sign-in asks Update, and Save changes it', async () => {
      await go(tab, siteUrl('/login'));
      await signIn(tab, 'alice@mail.com', 'pw-two-2');
      const p = await until(async () => (await pendingNow()).find((x) => x.username === 'alice@mail.com' && x.kind === 'update'), 6000, 'Update password?');
      await page(`hydorDesktop.passwords.pendingSave(${JSON.stringify(p.id)})`);
      assert.equal(find(HERE, 'alice@mail.com').password, 'pw-two-2');
      assert.equal([...saved.values()].filter((l) => l.username === 'alice@mail.com').length, 1);
    });

    await check('never: Never for this site, and the next sign-in there asks nothing', async () => {
      await go(tab, siteUrl('/login'));
      await signIn(tab, 'carol', 'pw-carol');
      const p = await until(async () => (await pendingNow()).find((x) => x.username === 'carol'), 6000, 'the question');
      await page(`hydorDesktop.passwords.pendingNever(${JSON.stringify(p.id)})`);
      assert.ok(never.has(HERE));
      const n = (await pendingNow()).length;
      await go(tab, siteUrl('/login'));
      await signIn(tab, 'dave', 'pw-dave');
      await sleep(3500);
      assert.equal((await pendingNow()).length, n);
      never.delete(HERE);
    });

    await check('a page that signs in with fetch and takes its form away asks too; a two-step sign-in names its username', async () => {
      await go(tab, siteUrl('/spa'));
      await signIn(tab, 'erin', 'pw-erin');
      await until(async () => (await pendingNow()).find((x) => x.username === 'erin'), 6000, 'the question after a fetch sign-in');
      await go(tab, siteUrl('/step1'));
      await signIn(tab, 'frank@mail.com', null, 'next');
      await until(() => evalIn(tab.sid, 'document.title === "step 2"'), 5000, 'step 2');
      await signIn(tab, null, 'pw-frank');
      const p = await until(async () => (await pendingNow()).find((x) => x.username === 'frank@mail.com'), 6000, 'the question with the first step’s username');
      assert.equal(p.kind, 'save');
    });

    await check('fill: the username and password are set with input and change, nothing is submitted, another site’s frame stays empty', async () => {
      const id = find(HERE, 'alice@mail.com').id;
      await go(tab, siteUrl('/login'));
      await until(() => page(`(__tabs.filter((x)=>x.target===${JSON.stringify(tab.targetId)}).pop()||{}).password===true`), 5000, 'the chip');
      const posts = submits.length;
      const r = await page(`hydorDesktop.passwords.fill(${JSON.stringify(tab.targetId)}, ${JSON.stringify(id)})`);
      assert.equal(r.filled, 1);
      await until(() => evalIn(tab.sid, 'document.getElementById("p").value === "pw-two-2"'), 3000, 'the password filled');
      assert.equal(await evalIn(tab.sid, 'document.getElementById("u").value'), 'alice@mail.com');
      const ev = await evalIn(tab.sid, '__events');
      assert.ok(ev.includes('input:u') && ev.includes('input:p') && ev.includes('change:p'), JSON.stringify(ev));
      assert.ok(!ev.includes('submit'), 'never submitted');
      await sleep(800);
      assert.equal(submits.length, posts, 'nothing was sent');
      assert.equal(await evalIn(tab.sid, 'location.pathname'), '/login');
      // A page of this site with another site's (127.0.0.1) sign-in form in a frame: the frame is not filled.
      await go(tab, siteUrl('/framed'));
      await sleep(1200);
      const r2 = await page(`hydorDesktop.passwords.fill(${JSON.stringify(tab.targetId)}, ${JSON.stringify(id)})`);
      assert.equal(r2.filled, 0);
      const wc = browser.conns.get(CONN).targets.get(tab.targetId).wc;
      const frame = wc.mainFrame.frames.find((f) => f.url.startsWith(`http://127.0.0.1:${sitePort}`));
      assert.ok(frame, 'the frame of another site');
      await sleep(500);
      assert.equal(await frame.executeJavaScript('document.getElementById("p").value'), '');
      // A sign-in of another site is not filled into this page.
      const other = `lg_${nextId++}`;
      saved.set(other, { id: other, host: 'shop.example', origin: 'https://shop.example', username: 'x', password: 'y' });
      await go(tab, siteUrl('/login'));
      await assert.rejects(page(`hydorDesktop.passwords.fill(${JSON.stringify(tab.targetId)}, ${JSON.stringify(other)})`), /not this page/);
      assert.equal(await evalIn(tab.sid, 'document.getElementById("p").value'), '');
    });

    await check('a sign-in of this computer on another port is not filled here, and the preload takes a fill only for its own host and port', async () => {
      const id = find(HERE, 'alice@mail.com').id;
      const otherPort = `lg_${nextId++}`;
      saved.set(otherPort, { id: otherPort, host: `localhost:${sitePort + 1}`, origin: `http://localhost:${sitePort + 1}`, username: 'alice@mail.com', password: 'another-app' });
      await go(tab, siteUrl('/login'));
      await until(() => page(`(__tabs.filter((x)=>x.target===${JSON.stringify(tab.targetId)}).pop()||{}).password===true`), 5000, 'the chip');
      await assert.rejects(page(`hydorDesktop.passwords.fill(${JSON.stringify(tab.targetId)}, ${JSON.stringify(otherPort)})`), /not this page/);
      // The preload itself: a fill named for the host without its port, or for another port, is not this page's.
      const wc = browser.conns.get(CONN).targets.get(tab.targetId).wc;
      wc.mainFrame.send('hydor:pw-fill', { host: 'localhost', username: 'u1', password: 'no-port' });
      wc.mainFrame.send('hydor:pw-fill', { host: `localhost:${sitePort + 1}`, username: 'u2', password: 'other-port' });
      await sleep(600);
      assert.equal(await evalIn(tab.sid, 'document.getElementById("p").value'), '');
      wc.mainFrame.send('hydor:pw-fill', { host: HERE, username: 'u3', password: 'this-port' });
      await until(() => evalIn(tab.sid, 'document.getElementById("p").value === "this-port"'), 3000, 'the fill for this host and port');
      // And the chip's own sign-in still fills.
      await go(tab, siteUrl('/login'));
      await until(() => page(`(__tabs.filter((x)=>x.target===${JSON.stringify(tab.targetId)}).pop()||{}).password===true`), 5000, 'the chip again');
      assert.equal((await page(`hydorDesktop.passwords.fill(${JSON.stringify(tab.targetId)}, ${JSON.stringify(id)})`)).filled, 1);
      saved.delete(otherPort);
    });

    await check('the bridge refuses a page that is not this computer’s own', async () => {
      const stranger = new BrowserWindow({ show: false, webPreferences: { contextIsolation: true, sandbox: true, preload: process.env.HYDOR_PRELOAD } });
      await stranger.loadURL(`http://localhost:${sitePort}/app`);
      const id = find(HERE, 'alice@mail.com').id;
      const r = await stranger.webContents.executeJavaScript(`hydorDesktop.passwords.reveal(${JSON.stringify(id)}).then(()=>'given',(e)=>String(e.message))`, true);
      assert.match(r, /Only Hydor’s own page/);
      const r2 = await stranger.webContents.executeJavaScript(`hydorDesktop.passwords.pending().then(()=>'given',(e)=>String(e.message))`, true);
      assert.match(r2, /Only Hydor’s own page/);
      stranger.destroy();
    });

    await check('a strong password in a sign-up form’s two fields, within its minlength, maxlength and pattern', async () => {
      await go(tab, siteUrl('/signup'));
      await until(() => page(`(__tabs.filter((x)=>x.target===${JSON.stringify(tab.targetId)}).pop()||{}).signup===true`), 5000, 'the sign-up chip');
      const r = await page(`hydorDesktop.passwords.suggest(${JSON.stringify(tab.targetId)})`);
      assert.equal(r.filled, 1);
      const [a, b] = await until(async () => {
        const v = await evalIn(tab.sid, '[n1.value, n2.value]');
        return v[0] ? v : null;
      }, 3000, 'the strong password');
      assert.equal(a, b);
      assert.ok(a.length >= 12 && a.length <= 16, a);
      assert.match(a, /^[A-Za-z0-9]+$/);
      // Without rules: 20 characters with each kind.
      const s = strongPassword({});
      assert.equal(s.length, 20);
      assert.match(s, /[a-z]/);
      assert.match(s, /[A-Z]/);
      assert.match(s, /[0-9]/);
      assert.match(s, /[-_.!@#$%?]/);
    });

    await check('Copy puts the password on the clipboard and takes it off; Import… hands the server the file and trashes it after; passkeys', async () => {
      const id = find(HERE, 'alice@mail.com').id;
      await page(`hydorDesktop.passwords.copy(${JSON.stringify(id)})`);
      assert.equal(await clipboard.readText(), 'pw-two-2');
      await until(async () => (await clipboard.readText()) === '', 3000, 'the clipboard cleared');
      pickFile = path.join(os.tmpdir(), 'hydor-pw-check-export.csv');
      fs.writeFileSync(pickFile, 'name,url,username,password,note\n');
      const got = await page('hydorDesktop.passwords.importPick()');
      assert.deepEqual(got, { token: 'tok-1', name: 'hydor-pw-check-export.csv' });
      assert.ok(asked.some((a) => a.what === 'pw-import-file' && a.path === pickFile));
      await page('hydorDesktop.passwords.importTrash("tok-1")');
      assert.deepEqual(trashed, [pickFile]);
      fs.rmSync(pickFile, { force: true });
      assert.deepEqual(await page('hydorDesktop.passwords.passkeys()'), { platform: 'linux', securityKeys: true, platformAuth: 'none', synced: false });
    });

    await check('the vault key’s sealer in Electron: developing never seals, a stand-in store seals and opens, safeStorage names this computer’s store', async () => {
      const dev = vaultKeyFor({ safeStorage, packaged: false, env: {} });
      assert.deepEqual(await dev.store(), { store: 'none', real: false });
      const file = path.join(os.tmpdir(), `hydor-pw-check-store-${process.pid}`);
      const fake = vaultKeyFor({ safeStorage, packaged: false, env: { HYDOR_DESKTOP_VAULT_STORE: `fake:gnome_libsecret:${file}` } });
      assert.deepEqual(await fake.store(), { store: 'gnome_libsecret', real: true });
      const blob = await fake.seal('{"keys":["abc"]}');
      assert.equal((await fake.unseal(blob)).text, '{"keys":["abc"]}');
      fs.rmSync(file, { force: true });
      await assert.rejects(fake.unseal(blob));
      // This computer's own store, as a packed app would see it (here, with no keyring, Linux says basic_text: no store).
      const real = createVaultKey({ safeStorage, platform: process.platform });
      const s = await real.store();
      console.log(`     this computer’s safeStorage: ${JSON.stringify(s)}`);
      if (process.platform === 'linux') assert.equal(s.real, ['gnome_libsecret', 'kwallet', 'kwallet5', 'kwallet6'].includes(s.store));
      assert.equal(typeof fakeSafeStorage, 'function');
    });
  } catch (e) {
    failed++;
    console.log(`FAIL the check stopped: ${String((e && e.stack) || e)}`);
  }
  console.log(`\n${ok}/${ok + failed} passed`);
  site.close();
  app.exit(failed ? 1 : 0);
});
