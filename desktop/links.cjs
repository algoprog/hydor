// Hydor as the computer's default browser (main.cjs): the links other apps hand to it, whether it is the default, and
// making it the default on each system. Kept apart from Electron so desktop/scripts/links-test.cjs checks it with fakes.
//
//   linkFromArgv(argv, cwd)    the first page to open in a command line: an http(s):// address, or an .html file (as a
//                              file:// address). Flags, other schemes (javascript:, data:…) and the app's own arguments
//                              (--hidden, --updated, the path of the app in a development run) are dropped.
//   linksFromArgv(argv, cwd)   all of them, without repeats (xdg-open and "open with" can pass several).
//   linkOf(text)               one address or path as the same: an address to open in a tab, or null.
//   defaultState(env)          'yes' | 'no' | 'unknown': is Hydor what the system opens http(s) links with.
//   makeDefault(env)           asks the system to make it so: { ok, how, state, error? }. `how` says what the system does
//                              with the request: 'dialog' (macOS asks the person in its own dialog), 'settings' (Windows
//                              opens its Default apps page: no program may choose for the person) or 'now' (Linux).
//   createDefaultBrowser(env)  the two with the last answer kept, for main.cjs: { state(), make(), isDefault(), refresh() }.
//
// `env` is what the system gives (see createDefaultBrowser): { platform, app, shell, bundle, exe, format, exec, fs, os,
// home, appImage, desktopName }. The Windows and Linux registration is made when the app is installed (electron-builder.cjs,
// resources/installer.nsh); a macOS app's is in its Info.plist.
'use strict';
const nodeFs = require('node:fs');
const nodeOs = require('node:os');
const path = require('node:path');
const { execFile } = require('node:child_process');
const { pathToFileURL, fileURLToPath } = require('node:url');

/** Arguments that are the app's own, never a page. */
const OWN_ARGS = new Set(['--hidden', '--updated']);
/** The files that open as a page (what the registrations say Hydor opens). */
const HTML_FILE = /\.(?:html?|xhtml|xht|shtml)$/i;
/** No address longer than this is a link: a program's mistake, not a page. */
const MAX_LINK = 8192;
/** The most links one command line opens. */
const MAX_LINKS = 10;

/**
 * One address or path from outside as the address to open in a tab, or null: http and https only, and local HTML files
 * (a path, or a file:// address, to a file that is there). Nothing else is ever opened from outside.
 */
function linkOf(text, cwd, exists = (p) => nodeFs.existsSync(p)) {
  const t = String(text ?? '').trim();
  if (!t || t.length > MAX_LINK || t.startsWith('-')) return null;
  if (/^https?:\/\/[^/?#\s]+/i.test(t)) {
    try {
      const u = new URL(t);
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
    } catch {
      return null;
    }
  }
  let file = null;
  if (/^file:\/\//i.test(t)) {
    try {
      file = fileURLToPath(t);
    } catch {
      return null;
    }
  } else if (!/^[a-z][a-z0-9+.-]+:/i.test(t) || /^[a-z]:[\\/]/i.test(t)) {
    // A path (not a scheme: but "C:\page.html" is a drive).
    file = path.resolve(cwd || process.cwd(), t);
  }
  if (!file || !HTML_FILE.test(file) || !exists(file)) return null;
  return pathToFileURL(file).href;
}

function linksFromArgv(argv, cwd, exists) {
  const out = [];
  for (const a of Array.isArray(argv) ? argv : []) {
    if (typeof a !== 'string' || OWN_ARGS.has(a)) continue;
    const l = linkOf(a, cwd, exists);
    if (l && !out.includes(l)) out.push(l);
    if (out.length >= MAX_LINKS) break;
  }
  return out;
}

function linkFromArgv(argv, cwd, exists) {
  return linksFromArgv(argv, cwd, exists)[0] || null;
}

// ---- is Hydor the default ------------------------------------------------------------------------------------------

const same = (a, b, fold) => {
  if (!a || !b) return false;
  const n = (p) => path.normalize(String(p)).replace(/[\\/]+$/, '');
  return fold ? n(a).toLowerCase() === n(b).toLowerCase() : n(a) === n(b);
};

const run = (env, cmd, args) =>
  new Promise((resolve) => {
    try {
      env.exec(cmd, args, { timeout: 5000 }, (err, stdout, stderr) => resolve({ ok: !err, out: String(stdout || '').trim(), err: String(stderr || (err && err.message) || '').trim() }));
    } catch (e) {
      resolve({ ok: false, out: '', err: String((e && e.message) || e) });
    }
  });

/** What the system says handles https:// on a Mac or Windows: the app's own path (best), else its name. */
async function appState(env) {
  const win = env.platform === 'win32';
  let info = null;
  try {
    info = await env.app.getApplicationInfoForProtocol('https://');
  } catch {}
  if (info && info.path) return same(info.path, win ? env.exe : env.bundle, win) ? 'yes' : 'no';
  let name = '';
  try {
    name = env.app.getApplicationNameForProtocol('https://');
  } catch {}
  if (!name) return info ? 'no' : 'unknown';
  // Electron says the name without its format (and "Hydor.app" in some versions): compare the words.
  const bare = (s) => String(s).replace(/\.(?:app|exe)$/i, '').trim().toLowerCase();
  return bare(name) === bare(env.app.getName()) ? 'yes' : 'no';
}

async function linuxState(env) {
  const r = await run(env, 'xdg-settings', ['check', 'default-web-browser', env.desktopName]);
  if (r.out === 'yes') return 'yes';
  if (r.out === 'no') return 'no';
  return 'unknown';
}

/** 'yes' | 'no' | 'unknown' */
async function defaultState(env) {
  try {
    if (env.platform === 'linux') return await linuxState(env);
    if (env.platform === 'darwin' || env.platform === 'win32') return await appState(env);
  } catch {}
  return 'unknown';
}

// ---- making it the default -----------------------------------------------------------------------------------------

/** Where Windows lets the person choose Hydor: its own entry on Windows 11 21H2 with the 2023-04 update or later, else the list. */
function windowsSettings(release) {
  const build = Number(String(release || '').split('.')[2]) || 0;
  return build >= 22000 ? 'ms-settings:defaultapps?registeredAppUser=Hydor' : 'ms-settings:defaultapps';
}

/** What the .desktop entry of an AppImage says (an installed .deb has its own from electron-builder). */
function appImageEntry(appImage, icon) {
  const quoted = `"${String(appImage).replace(/(["`$\\])/g, '\\$1')}"`;
  return [
    '[Desktop Entry]',
    'Type=Application',
    'Name=Hydor',
    'Comment=Claude Code, Codex and any model on your own computer, from any device',
    `Exec=${quoted} %U`,
    ...(icon ? [`Icon=${icon}`] : []),
    'Terminal=false',
    'Categories=Network;WebBrowser;Development;',
    'MimeType=x-scheme-handler/http;x-scheme-handler/https;text/html;application/xhtml+xml;',
    'StartupWMClass=Hydor',
    '',
  ].join('\n');
}

/** An AppImage is not installed, so no entry exists: this writes one, with its icon, where the desktop looks for them. */
function writeAppImageEntry(env) {
  const apps = path.join(env.home, '.local/share/applications');
  const fs = env.fs;
  fs.mkdirSync(apps, { recursive: true });
  let icon = '';
  try {
    if (env.icon && fs.existsSync(env.icon)) {
      const dir = path.join(env.home, '.local/share/icons/hicolor/256x256/apps');
      fs.mkdirSync(dir, { recursive: true });
      fs.copyFileSync(env.icon, path.join(dir, 'hydor.png'));
      icon = 'hydor';
    }
  } catch {}
  const file = path.join(apps, env.desktopName);
  fs.writeFileSync(file, appImageEntry(env.appImage, icon));
  return file;
}

/** Whether a press can do anything here: a Linux copy that is neither installed nor an AppImage has no entry to name. */
function canMake(env) {
  if (env.platform !== 'linux') return true;
  if (env.format === 'appimage') return !!env.appImage;
  return env.format === 'deb' || !!(env.fs && env.fs.existsSync(path.join(env.home, '.local/share/applications', env.desktopName)));
}

async function makeDefault(env) {
  const how = env.platform === 'darwin' ? 'dialog' : env.platform === 'win32' ? 'settings' : 'now';
  try {
    if (env.platform === 'darwin') {
      // http, then https: macOS asks for the first (and, untested, perhaps for the second).
      const http = env.app.setAsDefaultProtocolClient('http');
      const https = env.app.setAsDefaultProtocolClient('https');
      const state = await defaultState(env);
      return { ok: !!(http && https), how, state };
    }
    if (env.platform === 'win32') {
      // No call lets a program choose for the person (Windows blocks it): Settings opens at Hydor's entry.
      await env.shell.openExternal(windowsSettings(env.os.release()));
      return { ok: true, how, state: await defaultState(env) };
    }
    if (env.platform === 'linux') {
      if (!canMake(env)) return { ok: false, how, state: 'unknown', error: 'This copy of Hydor is not installed, so the system has no entry to choose. Install the .deb, or run the AppImage.' };
      if (env.format === 'appimage') writeAppImageEntry(env);
      const set = await run(env, 'xdg-settings', ['set', 'default-web-browser', env.desktopName]);
      const state = await defaultState(env);
      if (!set.ok && state !== 'yes') return { ok: false, how, state, error: set.err || 'xdg-settings could not set it.' };
      return { ok: state === 'yes', how, state };
    }
  } catch (e) {
    return { ok: false, how, state: 'unknown', error: String((e && e.message) || e) };
  }
  return { ok: false, how, state: 'unknown', error: 'This system has no default browser to choose.' };
}

/**
 * The two with the last answer kept, so the right-click menus and the loop guard can ask without waiting (`isDefault`).
 * @param {object} o
 * @param {any} o.app Electron's app
 * @param {any} o.shell Electron's shell
 * @param {string} o.format how this copy was installed (main.cjs FORMAT)
 * @param {string} o.bundle the .app, the AppImage or the program (main.cjs BUNDLE)
 * @param {string} [o.icon] a 256 px picture of the icon (an AppImage's entry shows it)
 */
function createDefaultBrowser(o) {
  const env = {
    platform: process.platform,
    app: o.app,
    shell: o.shell,
    format: o.format,
    bundle: o.bundle,
    exe: process.execPath,
    appImage: o.format === 'appimage' ? o.bundle : '',
    icon: o.icon || '',
    exec: execFile,
    fs: nodeFs,
    os: nodeOs,
    home: nodeOs.homedir(),
    desktopName: 'hydor.desktop',
    ...(o.env || {}),
  };
  let last = 'unknown';
  const read = async () => (last = await defaultState(env));
  return {
    /** { state: 'yes' | 'no' | 'unknown', can, how } as the system says now. */
    state: async () => ({ state: await read(), can: canMake(env), how: env.platform === 'darwin' ? 'dialog' : env.platform === 'win32' ? 'settings' : 'now' }),
    make: async () => {
      const r = await makeDefault(env);
      last = r.state;
      return r;
    },
    /** The last answer: true only when the system said Hydor is the default. */
    isDefault: () => last === 'yes',
    refresh: read,
  };
}

module.exports = { linkOf, linkFromArgv, linksFromArgv, defaultState, makeDefault, createDefaultBrowser, windowsSettings, appImageEntry, canMake, HTML_FILE };
