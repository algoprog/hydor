// Run by Electron as its main script (desktop/scripts/fuse-check.mjs): opens the HTML file FUSE_PAGE in a tab of your own
// browsing, made by desktop/browser.cjs as a link from another app ends up, and prints what the page could get at
// (window.__probe) on a line starting FUSE-PROBE.
'use strict';
const { app } = require('electron');
const { createBrowser } = require('../browser.cjs');

app.commandLine.appendSwitch('disable-gpu');
app.disableHardwareAcceleration();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, what, ms = 30_000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`${what} did not happen in ${ms} ms`);
    await sleep(100);
  }
}

app.whenReady().then(async () => {
  let code = 1;
  try {
    const browser = createBrowser({ log: () => {}, toServer: () => {}, mainWindow: () => null, fromOwnPage: () => false, ext: null });
    await browser.launch({ conn: 'probe', profile: 'browsing' });
    if (!(await browser.openTab(process.env.FUSE_PAGE))) throw new Error('no tab opened');
    const conn = browser.conns.get('probe');
    const tab = await until(() => [...conn.targets.values()].find((t) => t.wc && t.wc.getURL() === process.env.FUSE_PAGE), 'the file loading in a tab');
    const found = await until(() => tab.wc.executeJavaScript('window.__probe || null').catch(() => null), 'the page finishing');
    console.log(`FUSE-PROBE ${JSON.stringify(found)}`);
    browser.closeAll();
    code = 0;
  } catch (e) {
    console.error(String((e && e.stack) || e));
  }
  app.exit(code);
});
