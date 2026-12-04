// What server/browser/tweaks-test.ts and serp-test.ts cannot see: the frames of real tabs. Run by Electron as its main script
// (desktop/scripts/browser-selftest.mjs does that, with a display). It stands in for the server (the messages browser.cjs gets, and the
// index it is sent) and for the app's window (a BrowserWindow with desktop/preload.cjs showing a page of its own origin), opens real tabs
// (your own, an agent's, a private one) on pages of a test site, and checks:
//   - on a results page (a made-up layout for a made-up engine), a result of a site in Never show, the AI box and the ad are hidden by
//     the time the page's first scripts have run, and before its first paint; the others show; the count reaches the window's page;
//     Show first moves a result up only when all results share a parent; the chip's reveal shows what was hidden dimmed, and again hides it;
//     the lists changing reach an open page at once, and a page that stops being a results page without loading is let go;
//   - a tweak's sheet (and a hide rule) is in before the page's first inline script, in the main frame and in a cross-site iframe;
//   - an agent's tab sharing the partition gets nothing; a private tab gets the lists and reports nothing; your own tab reports numbers
//     only (no address, no text); a page with no tweak gets "off", nothing added, and the frame's answer takes under 3 ms (median) on a
//     results page;
//   - a redirect rule sends an address that is opened, followed or pushed to its other address, on the same site, unless the site is
//     switched off;
//   - the right-click menu: Never show this site and Show this site first on a result (found by the page under the pointer, with its real
//     address), none off a result, none in a private tab, and a pick reaches the window;
//   - Change this site…: the page map (never its words or a field's value; none for an agent's or a private tab), a draft's trial on one
//     tab (counts, a rule that hides most of the page refused, undone, gone with the page; a tweak left out while written again), the
//     picker (a view over the tab, so the page gets no click or key; widen and narrow; Enter and Esc; the wheel scrolls), and the frame's
//     answer for a host with no tweak under 1 ms (median).
'use strict';
const { app, BrowserWindow } = require('electron');
const assert = require('node:assert/strict');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const { createBrowser } = require('../browser.cjs');

// Names of a made-up domain all go to the test site.
app.commandLine.appendSwitch('host-resolver-rules', 'MAP *.hydor-test.example 127.0.0.1');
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
    console.log(`FAIL ${name}\n     ${String((e && e.message) || e).split('\n').join('\n     ')}`);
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

// ---- the test site ----
const results = (extra = '') => `<div class="ai-box">An AI answer</div><div class="ad-box">An ad</div>
<ol id="list">
<li class="res" id="r1"><a class="t" href="https://example.org/a">A</a></li>
<li class="res" id="r2"><a class="t" href="https://blocked.example/post">B</a></li>
<li class="res" id="r3"><a class="t" href="https://docs.example.com/guide">C</a></li>
<li class="res" id="r4"><a class="t" href="https://news.example.net/x">D</a></li>
</ol>${extra}`;
// What the page's own script sees: first right after the results, then once the document is ready, then at the first animation frame.
const probe = `<script>
const d = (id) => getComputedStyle(document.querySelector(id)).display;
window.__seen = { script: { r2: d('#r2'), r1: d('#r1'), ai: d('.ai-box'), ad: d('.ad-box') } };
document.addEventListener('DOMContentLoaded', () => (window.__seen.ready = { r2: d('#r2'), r1: d('#r1'), ai: d('.ai-box'), ad: d('.ad-box') }));
requestAnimationFrame(() => (window.__seen.frame = { r2: d('#r2'), r1: d('#r1'), ai: d('.ai-box'), ad: d('.ad-box') }));
</script>`;
const pages = {
  '/app': '<!doctype html><title>app</title><body><script>window.__states=[];hydorDesktop.browser.onTabState((s)=>__states.push(s));window.__cmds=[];hydorDesktop.browser.onCommand((c)=>__cmds.push(c));</script>',
  '/serp': `<!doctype html><title>serp</title><body>${results(probe)}`,
  // Results that are not all children of one parent: Show first leaves their order alone.
  '/serp-split': `<!doctype html><title>split</title><body><div class="ai-box">ai</div><div class="ad-box">ad</div><section><ol><li class="res" id="r1"><a class="t" href="https://example.org/a">A</a></li></ol><ol><li class="res" id="r3"><a class="t" href="https://docs.example.com/guide">C</a></li></ol><ol><li class="res" id="r4"><a class="t" href="https://news.example.net/x">D</a></li></ol></section>`,
  '/plain': '<!doctype html><title>plain</title><body><p>nothing to do here</p><div class="res"><a class="t" href="https://blocked.example/x">x</a></div>',
  '/tw': `<!doctype html><title>tweaked</title><body><div class="promo" id="p1">promo</div><script>window.__sheet = getComputedStyle(document.getElementById('p1')).display; window.__frameSaid = null; addEventListener('message', (e) => { window.__frameSaid = e.data; });</script><iframe src="http://frame.hydor-test.example:__PORT__/tw-frame"></iframe>`,
  '/tw-frame': `<!doctype html><title>frame</title><body><div class="promo" id="p1">promo</div><script>parent.postMessage({ display: getComputedStyle(document.getElementById('p1')).display }, '*');</script>`,
  '/change': `<!doctype html><title>change</title><style>body{margin:0;font:14px sans-serif}header{height:60px;background:#334}aside#side{float:left;width:200px;height:500px;background:#ddd}.card{height:150px;margin:0;background:#fc6}main{margin-left:220px}.tall{height:1800px;background:#eef}</style><body><header id="top">Zqheader</header><aside id="side"><div class="card">Zqcard</div><p>Zqside</p></aside><main id="main"><h1>Zqheadline</h1><input id="field" value="Zqsecret value"><div class="tall">Zqwords</div></main><script>window.__clicks=0;window.__keys=0;for(const e of ['click','mousedown','mouseup','pointerdown'])addEventListener(e,()=>window.__clicks++,true);addEventListener('keydown',()=>window.__keys++,true);</script>`,
  '/long/1': '<!doctype html><title>long 1</title><body>long',
  '/long/2': '<!doctype html><title>long 2</title><body>long',
  '/long/3': '<!doctype html><title>long 3</title><body>long',
  '/short/1': '<!doctype html><title>short 1</title><body>short',
};
let sitePort = 0;
const site = http.createServer((req, res) => {
  const body = pages[req.url.split('?')[0]];
  if (!body) return void (res.writeHead(404), res.end('nf'));
  res.writeHead(200, { 'content-type': 'text/html' });
  res.end(body.replace(/__PORT__/g, String(sitePort)));
});
const listen = (s) => new Promise((r) => s.listen(0, '127.0.0.1', () => r(s.address().port)));

app.whenReady().then(async () => {
  sitePort = await listen(site);
  const appOrigin = `http://127.0.0.1:${sitePort}`;
  const SERP = `http://serp.hydor-test.example:${sitePort}`;
  const TWEAK = `http://tweak.hydor-test.example:${sitePort}`;
  const FRAME = `http://frame.hydor-test.example:${sitePort}`;
  const PLAIN = `http://plain.hydor-test.example:${sitePort}`;

  // ---- the server's side ----
  const toServerLog = [];
  const waiters = [];
  const CONN = 'c1';
  let win = null;
  let seq = 0;
  const pending = new Map();
  const events = [];
  const toServer = (m) => {
    toServerLog.push(m);
    if (m.type === 'cdp') {
      const msg = JSON.parse(m.data);
      if (msg.id !== undefined) {
        const p = pending.get(msg.id);
        pending.delete(msg.id);
        if (p) msg.error ? p.reject(new Error(`${msg.error.code} ${msg.error.message}`)) : p.resolve(msg.result);
      } else {
        events.push(msg);
        for (const w of [...waiters]) if (w.method === msg.method && (!w.pred || w.pred(msg))) (waiters.splice(waiters.indexOf(w), 1), w.resolve(msg));
      }
    }
  };
  const tweaksDir = path.join(os.tmpdir(), `hydor-tweaks-check-${process.pid}`);
  const browser = createBrowser({
    log: (...a) => console.log('  [browser]', ...a),
    toServer,
    mainWindow: () => win,
    fromOwnPage: (e) => (e.senderFrame && e.senderFrame.url ? new URL(e.senderFrame.url).origin === appOrigin : false),
    ext: null,
    tweaks: { dir: tweaksDir },
  });
  browser.registerIpc();
  const cdp = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      browser.message({ type: 'cdp', conn: CONN, data: JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }) });
      setTimeout(() => pending.has(id) && (pending.delete(id), reject(new Error(`${method} timed out`))), 20_000).unref();
    });
  const waitEvent = (method, pred, ms = 8000) => {
    const old = events.find((m) => m.method === method && (!pred || pred(m)));
    if (old) return Promise.resolve(old);
    return new Promise((resolve, reject) => {
      const w = { method, pred, resolve };
      waiters.push(w);
      setTimeout(() => waiters.includes(w) && (waiters.splice(waiters.indexOf(w), 1), reject(new Error(`no ${method} in ${ms} ms`))), ms).unref();
    });
  };
  const evalIn = async (tab, expr) => {
    const r = await cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, tab.sid);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const openTab = async (url, params = {}) => {
    const mark = events.length;
    const { targetId } = await cdp('Target.createTarget', { url: 'about:blank', ...params });
    const attached = events.slice(mark).find((m) => m.method === 'Target.attachedToTarget' && m.params.targetInfo.targetId === targetId);
    assert.ok(attached, 'no attachedToTarget before the answer');
    const sid = attached.params.sessionId;
    await cdp('Page.enable', {}, sid);
    await cdp('Runtime.runIfWaitingForDebugger', {}, sid);
    const tab = { targetId, sid };
    if (url) await goTo(tab, url);
    return tab;
  };
  const goTo = async (tab, url) => {
    const mark = events.length;
    const loaded = waitEvent('Page.loadEventFired', (m) => m.sessionId === tab.sid && events.indexOf(m) >= mark);
    await cdp('Page.navigate', { url }, tab.sid);
    await loaded;
  };
  const tweakT = (tab) => browser.conns.get(CONN).targets.get(tab.targetId);

  // The index the server sends: a made-up engine whose results are `.res` (each with an `a.t`), an AI box and an ad, two tweaks (a style
  // sheet and a hide rule, and a redirect), and the lists.
  const layout = {
    engine: 'testengine',
    name: 'Test engine',
    version: 1,
    pages: [{ name: 'Web', matches: [`http://serp.hydor-test.example:${sitePort}/serp*`], results: [{ root: '.res', url: ['a.t'] }], ai: ['.ai-box'], sponsored: ['.ad-box'] }],
  };
  const index = (o = {}) => ({
    type: 'browser-tweaks',
    on: true,
    offSites: [],
    tweaks: [
      { id: 'w-css', source: 'words', matches: [`http://tweak.hydor-test.example:${sitePort}/tw`, `http://frame.hydor-test.example:${sitePort}/tw-frame`], rules: [{ kind: 'css', css: '.promo { display: none !important; }' }] },
      { id: 'p-redirect', source: 'picker', matches: [`http://tweak.hydor-test.example:${sitePort}/*`], rules: [{ kind: 'redirect', from: `${TWEAK}/short/:id`, to: `${TWEAK}/long/:id` }, { kind: 'hide', selectors: ['.nothing-here'] }] },
    ],
    serp: { layouts: [layout], never: ['blocked.example'], first: ['docs.example.com'], hideAi: true, hideSponsored: true },
    ...o,
  });
  const tell = (o) => browser.message(index(o));

  const test = async () => {
    const { product } = await browser.launch({ conn: CONN, profile: 'browsing', proxy: 0, extensions: [] });
    assert.match(product, /^Chrome\/\d+/);
    await cdp('Target.setDiscoverTargets', { discover: true });
    await cdp('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
    win = new BrowserWindow({ width: 1100, height: 800, show: true, useContentSize: true, webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false, preload: process.env.HYDOR_PRELOAD } });
    await win.loadURL(`${appOrigin}/app`);
    const page = (expr) => win.webContents.executeJavaScript(expr, true);
    const states = async () => JSON.parse(await page('JSON.stringify(__states)'));
    const lastHidden = async (target) => [...(await states())].reverse().find((s) => s.target === target && 'serpHidden' in s)?.serpHidden;
    const commands = async () => JSON.parse(await page('JSON.stringify(__cmds)'));
    tell();
    assert.deepEqual(browser.tweaks.describe(), { on: true, offSites: [], tweaks: 2, serp: true, never: 1, first: 1 });

    const own = await openTab(null);
    await page(`hydorDesktop.browser.show(${JSON.stringify(own.targetId)}, {x:50,y:60,w:800,h:600})`);
    const seen = async (tab) => JSON.parse(await evalIn(tab, 'JSON.stringify(window.__seen)'));
    const shows = (tab, ids) => evalIn(tab, `JSON.stringify(${JSON.stringify(ids)}.map((id) => getComputedStyle(document.querySelector(id)).display))`).then(JSON.parse);
    const order = (tab) => evalIn(tab, `JSON.stringify([...document.querySelectorAll('.res')].map((e) => e.id))`).then(JSON.parse);

    await check('a results page: Never show, the AI box and the ad are hidden by the time the page’s first scripts have run and before its first paint; the others show; the window’s page hears how many', async () => {
      await goTo(own, `${SERP}/serp?q=pasta`);
      await until(async () => (await seen(own))?.frame, 5000, 'the first animation frame');
      const s = await seen(own);
      for (const when of ['script', 'ready', 'frame']) {
        assert.equal(s[when].r2, 'none', `the blocked result at "${when}"`);
        assert.equal(s[when].ai, 'none', `the AI box at "${when}"`);
        assert.equal(s[when].ad, 'none', `the ad at "${when}"`);
        assert.notEqual(s[when].r1, 'none', `an ordinary result at "${when}"`);
      }
      assert.deepEqual(await shows(own, ['#r1', '#r2', '#r3', '#r4']), ['list-item', 'none', 'list-item', 'list-item']);
      // The page can still find its results: nothing was removed.
      assert.equal(await evalIn(own, 'document.querySelectorAll(".res").length'), 4);
      await until(async () => (await lastHidden(own.targetId)) === 1, 3000, 'the count of hidden results');
      assert.ok(tweakT(own).serpOn, 'the tab knows it is a results page');
    });

    await check('Show first moves a result to the top when all results share a parent, and leaves the order alone when they do not', async () => {
      await until(async () => (await order(own)).join() === 'r3,r1,r2,r4', 3000, 'the trusted result on top');
      await goTo(own, `${SERP}/serp-split`);
      await sleep(700);
      assert.deepEqual(await order(own), ['r1', 'r3', 'r4']);
      assert.deepEqual(await shows(own, ['#r1', '#r3', '#r4']), ['list-item', 'list-item', 'list-item']);
    });

    await check('the chip’s reveal shows what was hidden, dimmed where it was, and hides it again; the page keeps its marks', async () => {
      await goTo(own, `${SERP}/serp`);
      await until(async () => (await lastHidden(own.targetId)) === 1, 3000, 'the count');
      const id = JSON.stringify(own.targetId);
      assert.equal(await page(`hydorDesktop.browser.serpReveal(${id}, true)`), true);
      await until(async () => (await shows(own, ['#r2']))[0] !== 'none', 2000, 'the dimmed result');
      assert.equal(await evalIn(own, 'getComputedStyle(document.querySelector("#r2")).opacity'), '0.4');
      assert.equal(await evalIn(own, 'getComputedStyle(document.querySelector(".ad-box")).display'), 'none', 'the ad stays hidden: only results are shown');
      assert.ok((await states()).some((s) => s.target === own.targetId && s.serpRevealed === true));
      assert.equal(await page(`hydorDesktop.browser.serpReveal(${id}, false)`), true);
      await until(async () => (await shows(own, ['#r2']))[0] === 'none', 2000, 'hidden again');
      assert.equal(await page(`hydorDesktop.browser.serpReveal("NOSUCHTAB", true)`), false, 'not a tab of yours');
    });

    await check('the lists changing reach an open page at once; a page that stops being a results page without loading is let go', async () => {
      tell({ serp: { layouts: [layout], never: ['blocked.example', 'news.example.net'], first: [], hideAi: true, hideSponsored: true } });
      await until(async () => (await shows(own, ['#r4']))[0] === 'none', 3000, 'the new list');
      await until(async () => (await lastHidden(own.targetId)) === 2, 3000, 'the new count');
      tell({ serp: { layouts: [layout], never: [], first: [], hideAi: false, hideSponsored: false } });
      await until(async () => (await shows(own, ['#r2', '#r4']))[0] !== 'none', 3000, 'the empty list');
      assert.equal(await evalIn(own, 'getComputedStyle(document.querySelector(".ai-box")).display'), 'block', 'Hide AI overviews off: it shows');
      assert.equal(await evalIn(own, 'getComputedStyle(document.querySelector(".ad-box")).display'), 'block', 'Hide sponsored results off: it shows');
      tell();
      await until(async () => (await shows(own, ['#r2']))[0] === 'none', 3000, 'the lists back');
      // The page changes its address without loading, to one that is not a results page: it is let go.
      await evalIn(own, `history.pushState({}, '', '/not-results')`);
      await until(async () => (await shows(own, ['#r2']))[0] !== 'none', 3000, 'the page let go');
      await until(async () => !tweakT(own).serpOn, 3000, 'the tab no longer a results page');
      assert.equal(await lastHidden(own.targetId), 0);
    });

    await check('a tweak’s sheet is in before the page’s first inline script, in the main frame and in a cross-site iframe', async () => {
      await goTo(own, `${TWEAK}/tw`);
      assert.equal(await evalIn(own, 'window.__sheet'), 'none', 'the main frame');
      const said = await until(() => evalIn(own, 'JSON.stringify(window.__frameSaid)').then((v) => v !== 'null' && JSON.parse(v)), 5000, 'the iframe’s message');
      assert.equal(said.display, 'none', 'the iframe of another site');
      // Switched off for the site (the padlock's switch), and with the whole feature off, it is as the site sent it.
      tell({ offSites: ['tweak.hydor-test.example', 'frame.hydor-test.example'] });
      await goTo(own, `${TWEAK}/tw`);
      assert.equal(await evalIn(own, 'window.__sheet'), 'block');
      tell({ on: false });
      await goTo(own, `${TWEAK}/tw`);
      assert.equal(await evalIn(own, 'window.__sheet'), 'block');
      tell();
      // The same two switches on an open results page: what was hidden shows at once, and is hidden again when switched back on.
      await goTo(own, `${SERP}/serp`);
      for (const off of [{ on: false }, { offSites: [new URL(SERP).hostname] }]) {
        await until(async () => (await shows(own, ['#r2']))[0] === 'none', 3000, 'hidden while on');
        tell(off);
        await until(async () => (await shows(own, ['#r2']))[0] !== 'none' && !tweakT(own).serpOn, 3000, `shown with ${JSON.stringify(off)}`);
        assert.equal(await evalIn(own, 'getComputedStyle(document.querySelector(".ad-box")).display'), 'block', 'and the ad as sent');
        tell();
      }
    });

    await check('a redirect rule sends an address that is opened, followed or pushed to its other address on the same site, and not for a site switched off', async () => {
      await goTo(own, `${TWEAK}/short/1`).catch(() => {});
      await until(async () => (await evalIn(own, 'location.pathname')) === '/long/1', 5000, 'the opened address to be redirected');
      await goTo(own, `${TWEAK}/long/2`);
      await evalIn(own, `history.pushState({}, '', '/short/3')`);
      await until(async () => (await evalIn(own, 'location.pathname')) === '/long/3', 5000, 'the pushed address to be redirected');
      tell({ offSites: ['tweak.hydor-test.example'] });
      await goTo(own, `${TWEAK}/short/1`);
      await sleep(500);
      assert.equal(await evalIn(own, 'location.pathname'), '/short/1', 'switched off for the site');
      tell();
      assert.equal(browser.tweaks.redirectFor('https://other.example/short/1'), null);
    });

    await check('an agent’s tab that shares the browsing partition gets nothing; a page with no tweak gets "off", has nothing added, and sends no counts', async () => {
      const agent = await openTab(null, { hydorAgent: true });
      await goTo(agent, `${SERP}/serp`);
      await sleep(600);
      assert.deepEqual(await evalIn(agent, `JSON.stringify([...document.querySelectorAll('.ai-box, .ad-box, .res')].map((e) => getComputedStyle(e).display))`).then(JSON.parse), ['block', 'block', 'list-item', 'list-item', 'list-item', 'list-item'], 'as the site sent it');
      assert.equal(await evalIn(agent, 'document.querySelectorAll("[data-hydor-serp]").length'), 0, 'no mark on an agent’s page');
      await sleep(1500);
      browser.tweaks.flush();
      const before = browser.tweaks.metrics().frames;
      toServerLog.length = 0;
      await goTo(own, `${PLAIN}/plain`);
      await sleep(1500);
      assert.equal(await evalIn(own, 'document.querySelectorAll("[data-hydor-serp], style").length'), 0, 'nothing added to the page');
      assert.deepEqual(await evalIn(own, `JSON.stringify([getComputedStyle(document.querySelector('.res')).display])`).then(JSON.parse), ['block']);
      assert.equal(browser.tweaks.metrics().frames - before, 1, 'one question, one answer');
      browser.tweaks.flush();
      assert.ok(!toServerLog.some((m) => m.type === 'browser-tweak-health'), 'a page with no tweak counts nothing');
      await cdp('Target.closeTarget', { targetId: agent.targetId });
    });

    await check('your own tab reports numbers only (rules, results found), and a private tab gets the lists but reports nothing', async () => {
      toServerLog.length = 0;
      await goTo(own, `${SERP}/serp?q=secret-words`);
      await sleep(1800);
      browser.tweaks.flush();
      const reports = toServerLog.filter((m) => m.type === 'browser-tweak-health').flatMap((m) => m.reports);
      assert.ok(reports.some((r) => r.id === 'serp:testengine' && r.rule === 0 && r.counts.includes(4)), JSON.stringify(reports));
      assert.ok(!JSON.stringify(toServerLog.filter((m) => m.type === 'browser-tweak-health')).match(/secret|blocked|example|hydor-test|http/), 'numbers and ids, no address, no word');
      const { browserContextId } = await cdp('Target.createBrowserContext', { hydorPrivate: true });
      const priv = await openTab(`${SERP}/serp?q=secret-words`, { browserContextId });
      await sleep(1800);
      browser.tweaks.flush();
      assert.deepEqual(await shows(priv, ['#r1', '#r2']), ['list-item', 'none'], 'the person’s lists apply in a private tab');
      toServerLog.length = 0;
      await goTo(priv, `${TWEAK}/tw`);
      await goTo(priv, `${SERP}/serp?q=more-secret`);
      await sleep(1800);
      browser.tweaks.flush();
      assert.equal(toServerLog.filter((m) => m.type === 'browser-tweak-health').length, 0, 'nothing of a private tab is reported');
      // The right-click menu: none of its two items in a private tab.
      const base = { x: 20, y: 30, pageURL: `${SERP}/serp`, linkURL: '', srcURL: '', mediaType: 'none', selectionText: '', isEditable: false, misspelledWord: '', dictionarySuggestions: [], editFlags: {} };
      const labels = (tpl) => tpl.filter((i) => i.type !== 'separator').map((i) => i.label);
      const mine = { site: 'example.org', url: 'https://example.org/a' };
      assert.ok(!labels(browser.menuTemplate(tweakT(priv), { ...base, hydorSerp: mine })).includes('Never show this site'));
      await cdp('Target.disposeBrowserContext', { browserContextId });
    });

    await check('the right-click menu: Never show this site and Show this site first on a result, with its real address, none off a result, and a pick reaches the window', async () => {
      await goTo(own, `${SERP}/serp`);
      await until(async () => (await lastHidden(own.targetId)) === 1, 3000, 'results page');
      const t = tweakT(own);
      // The page under the pointer: a result's link says its site (and its real address); the ad box and the page's corner say nothing.
      const box = JSON.parse(await evalIn(own, `JSON.stringify((() => { const r = document.querySelector('#r1 a').getBoundingClientRect(); return { x: r.x + 3, y: r.y + 3 }; })())`));
      const hit = await browser.tweaks.at(t.wc, box.x, box.y);
      assert.deepEqual(hit, { site: 'example.org', url: 'https://example.org/a' });
      const none = await browser.tweaks.at(t.wc, 2, 2, 800);
      assert.equal(none.site, '', 'not on a result');
      const base = { x: 20, y: 30, pageURL: `${SERP}/serp`, linkURL: '', srcURL: '', mediaType: 'none', selectionText: '', isEditable: false, misspelledWord: '', dictionarySuggestions: [], editFlags: {} };
      const labels = (tpl) => tpl.filter((i) => i.type !== 'separator').map((i) => i.label);
      assert.ok(!labels(browser.menuTemplate(t, base)).includes('Never show this site'), 'off a result: none');
      const tpl = browser.menuTemplate(t, { ...base, hydorSerp: hit });
      assert.ok(labels(tpl).includes('Never show this site') && labels(tpl).includes('Show this site first'));
      tpl.find((i) => i.label === 'Never show this site').click();
      tpl.find((i) => i.label === 'Show this site first').click();
      await until(async () => (await commands()).filter((c) => c.cmd === 'serp-site').length === 2, 3000, 'the commands');
      const cmds = (await commands()).filter((c) => c.cmd === 'serp-site');
      assert.deepEqual(cmds.map((c) => [c.site, c.mode, c.url]), [['example.org', 'never', 'https://example.org/a'], ['example.org', 'first', 'https://example.org/a']]);
    });

    await check('the frame’s answer is quick on a results page: under 3 ms at the median, nothing kept of the pages', async () => {
      const before = browser.tweaks.metrics().samples.length;
      for (let i = 0; i < 12; i++) {
        await goTo(own, `${SERP}/serp?q=${i}`);
        await goTo(own, `${PLAIN}/plain?${i}`);
      }
      const all = browser.tweaks.metrics().samples.slice(before).sort((a, b) => a - b);
      assert.ok(all.length >= 24, `${all.length} answers`);
      const median = all[Math.floor(all.length / 2)];
      console.log(`     the median answer ${median.toFixed(2)} ms over ${all.length} frames`);
      assert.ok(median < 3, `the median answer took ${median} ms`);
      assert.ok(browser.tweaks.metrics().samples.every((n) => typeof n === 'number'), 'timings only');
    });

    // ---- Change this site… ----------------------------------------------------------------------------------------------

    const call = (name, ...args) => page(`hydorDesktop.browser.${name}(${args.map((a) => JSON.stringify(a)).join(',')}).then((r) => JSON.stringify(r === undefined ? null : r))`).then(JSON.parse);
    const display = (tab, sel) => evalIn(tab, `getComputedStyle(document.querySelector(${JSON.stringify(sel)})).display`);

    await check('the page map is of your own tab only, and holds none of the page’s words or a field’s value', async () => {
      await goTo(own, `${PLAIN}/change`);
      const map = await call('pageMap', own.targetId);
      assert.ok(map && map.regions.some((r) => r.id === 'side') && map.regions.some((r) => r.id === 'main'), JSON.stringify(map));
      assert.doesNotMatch(JSON.stringify(map), /Zq/);
      assert.equal(map.host, new URL(PLAIN).host);
      // The page's own scripts see nothing of the script that read it.
      assert.equal(await evalIn(own, 'typeof window.__hydorPick + typeof window.__hydorTrial'), 'undefinedundefined');
      const agent = await openTab(`${PLAIN}/change`, { hydorAgent: true });
      const { browserContextId } = await cdp('Target.createBrowserContext', { hydorPrivate: true });
      const priv = await openTab(`${PLAIN}/change`, { browserContextId });
      for (const t of [agent, priv]) {
        assert.equal(await call('pageMap', t.targetId), null);
        assert.equal(await call('tweakTrial', t.targetId, [{ kind: 'hide', selectors: ['#side'] }]), null);
        assert.equal(await call('tweakPick', t.targetId, { hint: 'x' }), null);
        assert.equal(await display(t, '#side'), 'block');
      }
      await cdp('Target.closeTarget', { targetId: agent.targetId });
      await cdp('Target.disposeBrowserContext', { browserContextId });
      assert.equal(await call('pageMap', 'NOSUCHTAB'), null);
    });

    await check('a trial puts a draft into this tab only, counts what each rule matched, takes out a rule that hides most of the page, is undone, and goes with the page', async () => {
      await goTo(own, `${PLAIN}/change`);
      const other = await openTab(`${PLAIN}/change`);
      const rules = [
        { kind: 'hide', selectors: ['#side'] },
        { kind: 'hide', selectors: ['main'] },
        { kind: 'css', css: 'header#top:not(#_h):not(#_h) { height: 90px !important; }' },
        { kind: 'hide', selectors: ['.not-here'] },
        { kind: 'css', css: '@import "x.css";' },
      ];
      const r = await call('tweakTrial', own.targetId, rules);
      assert.deepEqual(r.counts, [1, 1, 1, 0, 0], JSON.stringify(r));
      assert.deepEqual(r.refused, [1, 4], 'the main part (more than 60%) and the sheet that may not go in');
      assert.ok(r.shares[0] > 0.03 && r.shares[0] < 0.3 && r.shares[1] > 0.6, JSON.stringify(r.shares));
      assert.deepEqual([await display(own, '#side'), await display(own, '#main'), await evalIn(own, 'getComputedStyle(document.querySelector("header")).height')], ['none', 'block', '90px']);
      assert.deepEqual([await display(other, '#side'), await evalIn(other, 'getComputedStyle(document.querySelector("header")).height')], ['block', '60px'], 'the other tab is as it was');
      // A second trial takes the place of the first.
      await call('tweakTrial', own.targetId, [{ kind: 'hide', selectors: ['.card'] }]);
      assert.deepEqual([await display(own, '#side'), await display(own, '.card')], ['block', 'none']);
      assert.equal(await call('tweakUndo', own.targetId), true);
      assert.equal(await display(own, '.card'), 'block');
      await call('tweakTrial', own.targetId, [{ kind: 'hide', selectors: ['.card'] }]);
      await goTo(own, `${PLAIN}/change?again`);
      assert.equal(await display(own, '.card'), 'block', 'a new page has none of it');
      assert.equal(browser.tweakState(own.targetId).sheets, 0);
      await cdp('Target.closeTarget', { targetId: other.targetId });
    });

    await check('while a tweak is written again it is left out of that tab: for the map, for the trial, and back after Undo', async () => {
      tell({ tweaks: [{ id: 'w-old', source: 'words', matches: [`http://plain.hydor-test.example:${sitePort}/*`], rules: [{ kind: 'hide', selectors: ['#side'] }] }] });
      await goTo(own, `${PLAIN}/change`);
      assert.equal(await display(own, '#side'), 'none');
      assert.ok(!(await call('pageMap', own.targetId)).regions.some((r) => r.id === 'side'), 'the map shows the page as it shows');
      assert.ok((await call('pageMap', own.targetId, { without: 'w-old' })).regions.some((r) => r.id === 'side'), 'without the tweak');
      await until(async () => (await display(own, '#side')) === 'none', 3000, 'the tweak back after the map');
      await call('tweakTrial', own.targetId, [{ kind: 'hide', selectors: ['.card'] }], { without: 'w-old' });
      await until(async () => (await display(own, '#side')) === 'block', 3000, 'the old rules off');
      assert.equal(await display(own, '.card'), 'none');
      await call('tweakUndo', own.targetId);
      await until(async () => (await display(own, '#side')) === 'none', 3000, 'the old rules back');
      assert.equal(await display(own, '.card'), 'block');
      tell();
    });

    const html = (tab) => evalIn(tab, 'document.documentElement.outerHTML');
    const startPick = async () => {
      await page(`(window.__picked = undefined, hydorDesktop.browser.tweakPick(${JSON.stringify(own.targetId)}, { hint: 'Click to pick' }).then((r) => (window.__picked = JSON.stringify(r))), true)`);
      const view = await until(() => browser.tweakState(own.targetId).view, 3000, 'the picker’s view');
      await until(async () => !view.webContents.isLoading() && (await view.webContents.executeJavaScript('document.getElementById("hint")?.textContent')) === 'Click to pick', 5000, 'the overlay drawn');
      return view;
    };
    const picked = () => page('window.__picked === undefined ? "not yet" : window.__picked').then((v) => (v === 'not yet' ? undefined : JSON.parse(v)));
    const mouse = async (view, x, y, click = false) => {
      view.webContents.sendInputEvent({ type: 'mouseMove', x, y });
      if (click) {
        await sleep(60);
        view.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 });
        view.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 });
      }
    };
    const ring = (view) => view.webContents.executeJavaScript(`JSON.stringify((() => { const r = document.getElementById('ring'); return r.style.display === 'block' ? { w: Math.round(parseFloat(r.style.width)), h: Math.round(parseFloat(r.style.height)), locked: r.className === 'locked', label: document.getElementById('tag').textContent } : null; })())`).then(JSON.parse);
    const key = (view, k) => view.webContents.sendInputEvent({ type: 'keyDown', keyCode: k });

    await check('the picker lies over the tab and rings the part under the pointer; a click picks without the page getting it, the arrows widen and narrow, Enter confirms', async () => {
      await goTo(own, `${PLAIN}/change`);
      const before = await html(own);
      const view = await startPick();
      const t = tweakT(own);
      assert.deepEqual(view.getBounds(), t.view.getBounds(), 'exactly over the tab');
      assert.equal(win.contentView.children.at(-1), view, 'in front of it');
      await mouse(view, 100, 100);
      // (A ring may already be where the screen's own pointer rests: wait for the one under this point.)
      const card = await until(async () => {
        const r = await ring(view);
        return r && r.h === 150 ? r : false;
      }, 3000, 'the ring on the card');
      assert.deepEqual([card.w, card.h, card.locked, card.label], [200, 150, false, 'div.card'], JSON.stringify(card));
      await mouse(view, 100, 100, true);
      await until(async () => (await ring(view))?.locked, 3000, 'the pick');
      key(view, 'Up');
      await until(async () => (await ring(view))?.h === 500, 3000, 'wider: the side column');
      key(view, 'Down');
      await until(async () => (await ring(view))?.h === 150, 3000, 'narrower again');
      key(view, 'Up');
      await until(async () => (await ring(view))?.h === 500, 3000, 'wider again');
      // The pointer moving no longer changes what is picked.
      await mouse(view, 500, 30);
      await sleep(300);
      assert.equal((await ring(view)).h, 500);
      assert.equal(await picked(), undefined, 'not until Enter');
      key(view, 'Return');
      const got = await until(picked, 3000, 'the pick');
      assert.equal(got.selector, '#side');
      assert.ok(got.what && got.chain[0].id === 'side', JSON.stringify(got));
      assert.doesNotMatch(JSON.stringify(got), /Zq/);
      assert.equal(browser.tweakState(own.targetId).picking, false);
      assert.ok(!win.contentView.children.includes(view), 'the view is gone');
      assert.equal(await evalIn(own, 'window.__clicks + window.__keys'), 0, 'the page got no click and no key');
      assert.equal(await html(own), before, 'and is as it was');
    });

    await check('Esc leaves the page as it was, from the picker, from the window’s page and from the page’s own keys; leaving the tab ends the picking', async () => {
      await goTo(own, `${PLAIN}/change`);
      const before = await html(own);
      let view = await startPick();
      await mouse(view, 100, 100, true);
      await until(async () => (await ring(view))?.locked, 3000, 'the pick');
      key(view, 'Escape');
      assert.equal(await until(async () => ((await picked()) === null ? 'nothing' : false), 3000, 'the end'), 'nothing');
      // Typed in the window's page (the column).
      view = await startPick();
      assert.equal(await call('tweakPickKey', own.targetId, 'Escape'), true);
      await until(async () => (await picked()) === null, 3000, 'the end from the column');
      // The keys went to the tab itself: it does not get them either.
      view = await startPick();
      tweakT(own).wc.focus();
      tweakT(own).wc.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' });
      await until(async () => (await picked()) === null, 3000, 'the end from the tab');
      assert.equal(await call('tweakPickStop', own.targetId), false, 'nothing is being picked');
      // The wheel over the picker scrolls the page.
      view = await startPick();
      view.webContents.sendInputEvent({ type: 'mouseWheel', x: 400, y: 300, deltaX: 0, deltaY: -400, canScroll: true });
      await until(async () => (await evalIn(own, 'scrollY')) > 100, 4000, 'the page scrolled');
      await evalIn(own, 'scrollTo(0, 0)');
      // The tab taken away (another tab shown): the picking ends.
      await page(`hydorDesktop.browser.hide(${JSON.stringify(own.targetId)})`);
      await until(async () => (await picked()) === null && !browser.tweakState(own.targetId).picking, 3000, 'the end when parked');
      await page(`hydorDesktop.browser.show(${JSON.stringify(own.targetId)}, {x:50,y:60,w:800,h:600})`);
      // And the page going somewhere else.
      view = await startPick();
      await goTo(own, `${PLAIN}/change?on`);
      await until(async () => (await picked()) === null, 3000, 'the end on navigating');
      assert.equal(await evalIn(own, 'window.__clicks + window.__keys'), 0);
      assert.equal(await html(own), before);
    });

    await check('the frame’s answer for a host with no tweak is under 1 ms at the median', async () => {
      const before = browser.tweaks.metrics().samples.length;
      for (let i = 0; i < 25; i++) await goTo(own, `${PLAIN}/plain?n=${i}`);
      const all = browser.tweaks.metrics().samples.slice(before).sort((a, b) => a - b);
      assert.ok(all.length >= 25, `${all.length} answers`);
      const median = all[Math.floor(all.length / 2)];
      console.log(`     the median answer ${median.toFixed(3)} ms over ${all.length} frames of a host with no tweak`);
      assert.ok(median < 1, `the median answer took ${median} ms`);
    });

    await cdp('Target.closeTarget', { targetId: own.targetId });
    await cdp('Browser.close');
    await until(() => !browser.conns.has(CONN), 2000, 'the browser to close');
  };

  try {
    await test();
  } catch (e) {
    failed++;
    console.log(`FAIL (the check itself)\n     ${String((e && e.stack) || e)}`);
  }
  console.log(`\n${ok} passed${failed ? `, ${failed} failed` : ''}`);
  fs.rmSync(tweaksDir, { recursive: true, force: true });
  site.close();
  setTimeout(() => app.exit(failed ? 1 : 0), 200);
});
