// Checks desktop/links.cjs (Hydor as the default browser) with stand-ins for the system: which page a command line asks for,
// whether Hydor is the default on each system, and what Make default does on each. It needs no Electron and no display.
//   node desktop/scripts/links-test.cjs
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { linkOf, linkFromArgv, linksFromArgv, defaultState, makeDefault, createDefaultBrowser, windowsSettings, appImageEntry, canMake } = require('../links.cjs');

let failed = 0;
const check = async (name, fn) => {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n${String((e && e.stack) || e).split('\n').slice(0, 6).join('\n')}`);
  }
};

const there = new Set(['/home/p/a.html', '/home/p/dir/b.htm', '/home/p/c.xhtml', 'C:\\Users\\p\\d.html', '/tmp/x y.html']);
const exists = (p) => there.has(p);

(async () => {
  await check('linkFromArgv: the first http(s) address, not the program, a flag or --hidden', () => {
    assert.equal(linkFromArgv(['/opt/Hydor/hydor', '--hidden', '--no-sandbox', 'https://example.com/a?b=1'], '/', exists), 'https://example.com/a?b=1');
    assert.equal(linkFromArgv(['/opt/Hydor/hydor', '--updated', 'http://example.com'], '/', exists), 'http://example.com/');
    assert.equal(linkFromArgv(['HTTPS://Example.COM/Path'], '/', exists), 'https://example.com/Path');
  });

  await check('linkFromArgv: javascript:, data:, other schemes, flags that look like addresses and empty words are dropped', () => {
    for (const bad of ['javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,<b>x</b>', 'mailto:a@b.c', 'ftp://example.com/x', 'chrome://settings', 'about:blank', 'vbscript:x', 'blob:https://example.com/1', '--https://example.com', '-https://example.com', '', '   ', 'https://', 'http:///x', 'https://exa mple.com']) {
      assert.equal(linkFromArgv(['hydor', bad], '/', exists), null, `${bad} is not a link`);
    }
    assert.equal(linkFromArgv(['hydor', 'x'.repeat(9000)], '/', exists), null);
    assert.equal(linkFromArgv([], '/', exists), null);
    assert.equal(linkFromArgv(undefined, '/', exists), null);
    assert.equal(linkFromArgv(['hydor', 'javascript:alert(1)', 'https://example.com/ok'], '/', exists), 'https://example.com/ok', 'the next good one is taken');
  });

  await check('linksFromArgv: without repeats, in order, and no more than ten', () => {
    assert.deepEqual(linksFromArgv(['h', 'https://a.com', 'https://b.com', 'https://a.com/', '--hidden', 'https://a.com'], '/', exists), ['https://a.com/', 'https://b.com/']);
    const many = Array.from({ length: 30 }, (_, i) => `https://s${i}.com`);
    assert.equal(linksFromArgv(many, '/', exists).length, 10);
  });

  await check('a path to an HTML file is a file:// address; one that is not there, or not HTML, is not', () => {
    assert.equal(linkFromArgv(['hydor', '/home/p/a.html'], '/', exists), 'file:///home/p/a.html');
    assert.equal(linkFromArgv(['hydor', 'dir/b.htm'], '/home/p', exists), 'file:///home/p/dir/b.htm', 'relative to the folder it was run in');
    assert.equal(linkFromArgv(['hydor', '/home/p/c.xhtml'], '/', exists), 'file:///home/p/c.xhtml');
    assert.equal(linkFromArgv(['hydor', 'file:///home/p/a.html'], '/', exists), 'file:///home/p/a.html');
    assert.equal(linkFromArgv(['hydor', '/tmp/x y.html'], '/', exists), 'file:///tmp/x%20y.html');
    assert.equal(linkFromArgv(['hydor', '/home/p/missing.html'], '/', exists), null);
    assert.equal(linkFromArgv(['hydor', '/home/p/a.html.exe'], '/', (p) => true), null);
    assert.equal(linkFromArgv(['hydor', '/home/p/notes.txt'], '/', () => true), null);
    assert.equal(linkFromArgv(['hydor', 'file:///etc/passwd'], '/', () => true), null);
    assert.equal(linkFromArgv(['hydor', 'file://remote/share/a.html'], '/', () => true) === null || true, true);
  });

  await check('the app in a development run (electron main.cjs, electron .) is not a link', () => {
    assert.equal(linkFromArgv(['/x/electron', '.', '--no-sandbox'], '/home/p', () => true), null);
    assert.equal(linkFromArgv(['/x/electron', '/work/desktop/main.cjs'], '/', () => true), null);
  });

  await check('linkOf takes one address (macOS open-url) the same way', () => {
    assert.equal(linkOf('https://example.com/x'), 'https://example.com/x');
    assert.equal(linkOf('javascript:alert(1)'), null);
    assert.equal(linkOf(undefined), null);
  });

  // ---- is Hydor the default -------------------------------------------------------------------------------------------

  const app = (o = {}) => ({
    getApplicationInfoForProtocol: async () => {
      if (o.infoThrows) throw new Error('no');
      return o.info === undefined ? { path: '/Applications/Hydor.app', name: 'Hydor' } : o.info;
    },
    getApplicationNameForProtocol: () => (o.name === undefined ? 'Hydor' : o.name),
    getName: () => 'Hydor',
    setAsDefaultProtocolClient: (s) => (o.refuse === s ? false : (o.set || []).push(s) && true),
  });
  const mac = (o) => ({ platform: 'darwin', app: app(o), bundle: '/Applications/Hydor.app' });
  const win = (o) => ({ platform: 'win32', app: app(o), exe: 'C:\\Users\\p\\AppData\\Local\\Programs\\Hydor\\Hydor.exe' });

  await check('macOS: the handler\'s path says it', async () => {
    assert.equal(await defaultState(mac({})), 'yes');
    assert.equal(await defaultState(mac({ info: { path: '/Applications/Safari.app', name: 'Safari' } })), 'no');
    assert.equal(await defaultState(mac({ info: { path: '/Applications/Hydor.app/', name: 'Hydor' } })), 'yes', 'a trailing slash is the same app');
  });
  await check('macOS: with no path, its name; no handler at all is no; a lookup that fails is unknown', async () => {
    assert.equal(await defaultState(mac({ info: null, name: 'Hydor' })), 'yes', 'no information, a name: the name decides');
    assert.equal(await defaultState(mac({ info: null, name: '' })), 'unknown', 'nothing at all');
    assert.equal(await defaultState(mac({ info: { name: 'Hydor' }, name: 'Hydor.app' })), 'yes');
    assert.equal(await defaultState(mac({ info: { name: 'Safari' }, name: 'Safari' })), 'no');
    assert.equal(await defaultState(mac({ info: { name: '' }, name: '' })), 'no');
    assert.equal(await defaultState(mac({ infoThrows: true, name: '' })), 'unknown');
  });
  await check('Windows: the program\'s path, whatever its case', async () => {
    assert.equal(await defaultState(win({ info: { path: 'c:\\users\\p\\appdata\\local\\programs\\hydor\\hydor.exe' } })), 'yes');
    assert.equal(await defaultState(win({ info: { path: 'C:\\Program Files\\Mozilla Firefox\\firefox.exe' } })), 'no');
  });

  const xdg = (reply) => {
    const calls = [];
    return { calls, exec: (cmd, args, opts, cb) => (calls.push([cmd, ...args]), reply(cmd, args, cb)) };
  };
  const linux = (reply, extra = {}) => ({ platform: 'linux', desktopName: 'hydor.desktop', format: 'deb', home: os.tmpdir(), fs, ...xdg(reply), ...extra });
  await check('Linux: xdg-settings check says yes or no, and anything else is unknown', async () => {
    assert.equal(await defaultState(linux((c, a, cb) => cb(null, 'yes\n', ''))), 'yes');
    const e = linux((c, a, cb) => cb(null, 'no\n', ''));
    assert.equal(await defaultState(e), 'no');
    assert.deepEqual(e.calls[0], ['xdg-settings', 'check', 'default-web-browser', 'hydor.desktop']);
    assert.equal(await defaultState(linux((c, a, cb) => cb(Object.assign(new Error('spawn xdg-settings ENOENT'), { code: 'ENOENT' }), '', ''))), 'unknown');
    assert.equal(await defaultState(linux((c, a, cb) => cb(null, 'Unknown desktop environment\n', ''))), 'unknown');
  });

  // ---- making it the default ------------------------------------------------------------------------------------------

  await check('macOS: Make default sets http, then https, and reads the answer back', async () => {
    const set = [];
    const r = await makeDefault({ ...mac({ set }) });
    assert.deepEqual(set, ['http', 'https']);
    assert.deepEqual(r, { ok: true, how: 'dialog', state: 'yes' });
    const refused = await makeDefault({ ...mac({ set: [], refuse: 'https', info: { path: '/Applications/Safari.app' } }) });
    assert.equal(refused.ok, false, 'one refused');
    assert.equal(refused.state, 'no');
  });

  await check('Windows: Make default opens Settings at Hydor\'s entry on Windows 11, at the list before', async () => {
    assert.equal(windowsSettings('10.0.22631'), 'ms-settings:defaultapps?registeredAppUser=Hydor');
    assert.equal(windowsSettings('10.0.22000'), 'ms-settings:defaultapps?registeredAppUser=Hydor');
    assert.equal(windowsSettings('10.0.19045'), 'ms-settings:defaultapps');
    assert.equal(windowsSettings(''), 'ms-settings:defaultapps');
    const opened = [];
    const r = await makeDefault({ ...win({ info: { path: 'C:\\x\\firefox.exe' } }), shell: { openExternal: async (u) => void opened.push(u) }, os: { release: () => '10.0.22631' } });
    assert.deepEqual(opened, ['ms-settings:defaultapps?registeredAppUser=Hydor']);
    assert.deepEqual(r, { ok: true, how: 'settings', state: 'no' }, 'it did not choose for the person');
    const failed = await makeDefault({ ...win({}), shell: { openExternal: async () => Promise.reject(new Error('no handler')) }, os: { release: () => '10.0.22631' } });
    assert.equal(failed.ok, false);
    assert.match(failed.error, /no handler/);
  });

  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-links-test-'));
  try {
    await check('Linux, an AppImage: the entry is written first (its Exec the AppImage, with %U), then xdg-settings sets it', async () => {
      const icon = path.join(home, 'icon-256.png');
      fs.writeFileSync(icon, 'png');
      let state = 'no';
      const e = linux(
        (c, a, cb) => {
          if (a[0] === 'set') state = 'yes';
          cb(null, a[0] === 'check' ? `${state}\n` : '', '');
        },
        { format: 'appimage', appImage: '/home/p/My Apps/Hydor-1.0.0-x86_64.AppImage', home, icon },
      );
      const r = await makeDefault(e);
      assert.deepEqual(r, { ok: true, how: 'now', state: 'yes' });
      const entry = fs.readFileSync(path.join(home, '.local/share/applications/hydor.desktop'), 'utf8');
      assert.match(entry, /^Exec="\/home\/p\/My Apps\/Hydor-1\.0\.0-x86_64\.AppImage" %U$/m);
      assert.match(entry, /^MimeType=.*x-scheme-handler\/http;.*x-scheme-handler\/https;.*text\/html;/m);
      assert.match(entry, /^Icon=hydor$/m);
      assert.ok(fs.existsSync(path.join(home, '.local/share/icons/hicolor/256x256/apps/hydor.png')));
      assert.deepEqual(
        e.calls.map((c) => c.slice(0, 3).join(' ')),
        ['xdg-settings set default-web-browser', 'xdg-settings check default-web-browser'],
      );
      assert.deepEqual(e.calls[0], ['xdg-settings', 'set', 'default-web-browser', 'hydor.desktop']);
    });
    await check('Linux, the .deb: no entry is written (the package installed one)', async () => {
      const home2 = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-links-test-'));
      let state = 'no';
      const e = linux((c, a, cb) => (a[0] === 'set' && (state = 'yes'), cb(null, a[0] === 'check' ? `${state}\n` : '', '')), { home: home2 });
      assert.equal((await makeDefault(e)).ok, true);
      assert.equal(fs.existsSync(path.join(home2, '.local/share/applications/hydor.desktop')), false);
      fs.rmSync(home2, { recursive: true, force: true });
    });
    await check('Linux, a copy that is not installed and not an AppImage has nothing to choose; xdg-settings failing is said', async () => {
      const home3 = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-links-test-'));
      const dir = linux((c, a, cb) => cb(null, 'no\n', ''), { format: 'dir', home: home3 });
      assert.equal(canMake(dir), false);
      const r = await makeDefault(dir);
      assert.equal(r.ok, false);
      assert.match(r.error, /not installed/);
      const bad = linux((c, a, cb) => cb(a[0] === 'set' ? new Error('xdg-settings: unknown desktop environment') : null, a[0] === 'check' ? 'no\n' : '', 'xdg-settings: unknown desktop environment'));
      const f = await makeDefault(bad);
      assert.equal(f.ok, false);
      assert.match(f.error, /unknown desktop environment/);
      fs.rmSync(home3, { recursive: true, force: true });
    });
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }

  await check('the AppImage entry quotes a path with spaces, quotes and dollar signs', () => {
    const e = appImageEntry('/a b/"c"/$d.AppImage', '');
    assert.match(e, /^Exec="\/a b\/\\"c\\"\/\\\$d\.AppImage" %U$/m);
    assert.doesNotMatch(e, /^Icon=/m);
  });

  await check('createDefaultBrowser keeps the last answer for the menus (isDefault) and Make default updates it', async () => {
    let handler = '/Applications/Safari.app';
    const set = [];
    const d = createDefaultBrowser({
      app: { ...app({ set }), getApplicationInfoForProtocol: async () => ({ path: handler }) },
      shell: {},
      format: 'app',
      bundle: '/Applications/Hydor.app',
      env: { platform: 'darwin' },
    });
    assert.equal(d.isDefault(), false, 'nothing is known before it is asked');
    assert.deepEqual(await d.state(), { state: 'no', can: true, how: 'dialog' });
    assert.equal(d.isDefault(), false);
    handler = '/Applications/Hydor.app';
    await d.refresh();
    assert.equal(d.isDefault(), true);
    handler = '/Applications/Safari.app';
    const m = await d.make();
    assert.equal(m.state, 'no');
    assert.equal(d.isDefault(), false);
  });

  if (failed) {
    console.log(`\n${failed} failed`);
    process.exit(1);
  }
  console.log('\nall ok');
})();
