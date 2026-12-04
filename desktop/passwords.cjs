// Passwords and passkeys for your own browsing, the desktop app's side (the saved sign-ins themselves are the server's:
// server/browser/logins.ts, sealed with the vault's key).
//
// What a password's value goes through, and nothing else: the server ↔ this main process over their private channel
// (askServer: pw-check, pw-save, pw-get, pw-never, pw-import-file), main → a frame of your tab (filling), and main ↔ this
// computer's own page through the window's bridge (desktop/preload.cjs `hydorDesktop.passwords`), on a press: Show, Copy,
// Add or edit, Save from the bar. No HTTP route carries one; the page learns a sign-in's site and username, and a pending
// one's password only when you press Show.
//
//   - The frame preload (passwords-preload.cjs) is registered on your browsing profile's persistent session only
//     (`attach`, from browser.cjs's makeContext): never on a private context's session, so a private tab runs nothing of
//     this. An agent's tab in your browsing shares the session: its frames are told `off` when they say hello.
//   - A sign-in going through (the preload's `submit`) is kept here in memory for two minutes. When the tab's next page has
//     no password field, or on the same page the field has gone, the server says what to ask (save, update, or nothing:
//     the same password, Never for this site, the setting off), and the window's page gets the bar's question: the site
//     and the username, never the password. It waits here (in memory, 30 minutes at most) until Save, Not now or Never.
//   - Filling: the page asks for a sign-in by its id for one of your tabs; the server gives it, and it goes to the frames
//     of that tab whose site is the sign-in's exactly (an iframe of another site gets nothing), on https or this computer
//     only. The page's own button sends it.
//   - A strong password: crypto's random numbers, 20 characters, kept within the field's minlength, maxlength and pattern
//     (letters and digits when the pattern allows nothing else).
//   - Copy puts a password on the clipboard and takes it off after 30 seconds, if it is still there.
//   - Import…: the system's file picker; the server reads the file by a token (its path never goes through a route), and
//     the panel then offers to move the export to the trash (it is plain text).
//   - The vault's key (server/connections/vault-key.ts): its state, the switch, a recovery key saved to a file you
//     choose or used from one, and Start with a new key, asked of the server here.
//   - Passkeys: only what Chromium in Electron offers (security keys; Windows Hello on Windows). Touch ID needs Apple's
//     signing with a keychain group, which this self-signed Mac app does not have, so it is off and the settings say so.
'use strict';
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const PRELOAD = path.join(__dirname, 'passwords-preload.cjs');
/** How long a sign-in that went through waits for the next page, and a question the bar asks for an answer. */
const CANDIDATE_MS = 2 * 60_000;
const PENDING_MS = 30 * 60_000;
/** How long a copied password stays on the clipboard. */
const CLIPBOARD_MS = 30_000;
/** A strong password's length, and its characters. */
const STRONG = 20;
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const SYMBOLS = '-_.!@#$%?';

/** Where a page may be filled: https, or http on this computer (the rule agents' typeSecret keeps). */
function fillable(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || (u.protocol === 'http:' && /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(u.hostname));
  } catch {
    return false;
  }
}
/** A page's site: its host with its port (shared/passwords.ts siteOf), so two apps on this computer on different ports never share a sign-in. */
const hostOf = (url) => {
  try {
    const u = new URL(url);
    const h = u.hostname.toLowerCase().replace(/\.$/, '');
    return h && u.port ? `${h}:${u.port}` : h;
  } catch {
    return '';
  }
};

/** A pattern attribute as a browser applies it (the whole value, with the v flag), or null when it is not a valid one. */
function patternOf(p) {
  if (!p) return null;
  for (const flags of ['v', 'u']) {
    try {
      return new RegExp(`^(?:${p})$`, flags);
    } catch {}
  }
  return null;
}

/**
 * A strong password for a field: 20 characters (or what minlength and maxlength allow), lower and upper case, digits and a
 * few symbols, each kind at least once; letters and digits only when the field's pattern takes nothing else.
 */
function strongPassword(rules = {}, random = crypto.randomInt) {
  const min = Math.max(0, Number(rules.minlength) || 0);
  const max = Number(rules.maxlength) > 0 ? Number(rules.maxlength) : 0;
  let n = Math.max(STRONG, min);
  if (max) n = Math.min(n, max);
  n = Math.max(n, 4);
  const re = patternOf(rules.pattern);
  const make = (sets) => {
    const all = sets.join('');
    const out = sets.map((s) => s[random(s.length)]);
    while (out.length < n) out.push(all[random(all.length)]);
    for (let i = out.length - 1; i > 0; i--) {
      const j = random(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out.slice(0, n).join('');
  };
  for (const sets of [
    [LOWER, UPPER, DIGITS, SYMBOLS],
    [LOWER, UPPER, DIGITS],
  ]) {
    for (let i = 0; i < 40; i++) {
      const p = make(sets);
      if (!re || re.test(p)) return p;
    }
  }
  return make([LOWER, UPPER, DIGITS]);
}

/** What passkeys can do here (shared/passwords.ts PasskeyState). */
const passkeyState = (platform = process.platform) => ({
  platform: platform === 'darwin' ? 'mac' : platform === 'win32' ? 'windows' : 'linux',
  securityKeys: true,
  platformAuth: platform === 'win32' ? 'windows-hello' : platform === 'darwin' ? 'touch-id-off' : 'none',
  synced: false,
});

/**
 * @param {object} o
 * @param {(...what: any[]) => void} o.log
 * @param {(what: string, fields?: object, timeoutMs?: number) => Promise<any>} o.askServer   the server's answer (main.cjs)
 * @param {(e: Electron.IpcMainInvokeEvent) => boolean} o.fromOwnPage   this computer's own page (main.cjs fromThisMachine)
 * @param {{ byWc: (wc: Electron.WebContents) => ({ target: string, own: boolean, ui: Electron.WebContents | null } | null), byTarget: (target: string) => ({ target: string, own: boolean, wc: Electron.WebContents } | null) }} o.tabs
 *        your tabs as browser.cjs knows them: `own` is one of your own tabs in your browsing profile (not private, not an agent's)
 * @param {object} [o.electron]   ipcMain, clipboard, dialog, shell, BrowserWindow (stand-ins in the checks)
 */
function createPasswords({ log = () => {}, askServer, fromOwnPage, tabs, electron = require('electron'), platform = process.platform, now = () => Date.now(), clipboardMs = CLIPBOARD_MS }) {
  const { ipcMain, clipboard, dialog, shell, BrowserWindow } = electron;
  /** The sessions the preload is registered on, with its id there. */
  const sessions = new Map();
  /** Per tab (webContents id): its frames' last report, by frame; the sign-in that went through; a username from a first step. */
  const frames = new Map();
  const candidates = new Map();
  const usernames = new Map();
  /** The bar's questions, by id: { id, wcId, target, url, host, username, password, kind, at }. */
  const pending = new Map();
  /** The files Import… picked, by the server's token. */
  const picked = new Map();
  const watchedWc = new WeakSet();

  const frameKey = (f) => (f ? `${f.processId}:${f.routingId}` : '');

  // ---- the preload, on your browsing's session only ------------------------------------------------------------------

  function attach(ses) {
    if (sessions.has(ses)) return;
    try {
      const id = ses.registerPreloadScript({ type: 'frame', id: 'hydor-passwords', filePath: PRELOAD });
      sessions.set(ses, id);
    } catch (e) {
      log('the passwords preload did not register', String((e && e.message) || e));
    }
  }
  function detach(ses) {
    const id = sessions.get(ses);
    sessions.delete(ses);
    try {
      if (id) ses.unregisterPreloadScript(id);
    } catch {}
  }

  /** The tab a frame's message comes from, when it is one of your own tabs in your browsing profile; else null. */
  function tabOf(e) {
    const wc = e.sender;
    if (!wc || wc.isDestroyed() || !sessions.has(wc.session)) return null;
    const t = tabs.byWc(wc);
    return t && t.own ? t : null;
  }

  function watchWc(wc) {
    if (watchedWc.has(wc)) return;
    watchedWc.add(wc);
    const id = wc.id;
    // Another page in the tab: the reports of frames that are no longer in it go.
    wc.on('did-navigate', () => {
      live(wc);
      tabChanged(wc);
    });
    wc.once('destroyed', () => {
      frames.delete(id);
      candidates.delete(id);
      usernames.delete(id);
      for (const [k, p] of pending) if (p.wcId === id) dropPending(k, null);
    });
  }

  /** The reports of a tab's frames that are in its page now (a frame of an earlier page, or one taken out, is dropped). */
  function live(wc) {
    const list = frames.get(wc.id);
    if (!list) return [];
    let now = null;
    try {
      now = new Set(wc.mainFrame.framesInSubtree.map(frameKey));
    } catch {}
    for (const [k, f] of list) if ((now && !now.has(k)) || f.frame.detached) list.delete(k);
    return [...list.values()];
  }

  /** What one of your tabs has, for its key chip (shared/passwords.ts TabFields). */
  function fieldsOf(wc) {
    let top = '';
    try {
      top = hostOf(wc.getURL());
    } catch {}
    const same = live(wc).filter((f) => f.host === top && fillable(f.url));
    return { host: top, password: same.some((f) => f.password), signup: same.some((f) => f.signup) };
  }
  function tabChanged(wc) {
    const t = tabs.byWc(wc);
    if (!t || !t.own || !t.ui || t.ui.isDestroyed()) return;
    t.ui.send('hydor:pw-tab', { target: t.target, ...fieldsOf(wc) });
  }

  // ---- what the frames say ---------------------------------------------------------------------------------------------

  function hello(e) {
    const t = tabOf(e);
    if (!t) return { off: true };
    watchWc(e.sender);
    return { off: false };
  }

  function fieldsFrom(e, m) {
    const t = tabOf(e);
    if (!t || !m) return;
    const f = e.senderFrame;
    if (!f) return;
    const url = String(f.url || '');
    const wcId = e.sender.id;
    if (!frames.has(wcId)) frames.set(wcId, new Map());
    const rules = m.rules && typeof m.rules === 'object' ? { minlength: Number(m.rules.minlength) || 0, maxlength: Number(m.rules.maxlength) || 0, pattern: String(m.rules.pattern || '').slice(0, 500) } : null;
    frames.get(wcId).set(frameKey(f), { frame: f, url, host: hostOf(url), doc: String(m.doc || ''), password: !!m.password, signup: !!m.signup, rules });
    // The tab's next page (another document in its main frame) says whether a sign-in worked: no password field there, it did.
    const c = candidates.get(wcId);
    const main = frameKey(f) === frameKey(e.sender.mainFrame);
    if (c && main && String(m.doc) !== (c.mainDoc || c.doc)) {
      candidates.delete(wcId);
      if (!m.password) void ask(e.sender, t, c);
    }
    tabChanged(e.sender);
  }

  function submitFrom(e, m) {
    const t = tabOf(e);
    if (!t || !m || !e.senderFrame) return;
    const url = String(e.senderFrame.url || '');
    const password = String(m.password || '');
    if (!fillable(url) || !password || password.length > 4096) return;
    const host = hostOf(url);
    let username = String(m.username || '').trim().slice(0, 500);
    // The first step of a two-step sign-in named the username.
    const u = usernames.get(e.sender.id);
    if (!username && u && u.host === host && now() - u.at < CANDIDATE_MS) username = u.username;
    const main = frames.get(e.sender.id)?.get(frameKey(e.sender.mainFrame));
    candidates.set(e.sender.id, { doc: String(m.doc || ''), mainDoc: main ? main.doc : '', url, host, username, password, signup: !!m.signup, at: now() });
    watchWc(e.sender);
  }

  function usernameFrom(e, m) {
    const t = tabOf(e);
    if (!t || !m || !e.senderFrame) return;
    const username = String(m.username || '').trim().slice(0, 500);
    if (username) usernames.set(e.sender.id, { host: hostOf(e.senderFrame.url), username, at: now() });
  }

  function goneFrom(e, m) {
    const t = tabOf(e);
    const c = t && candidates.get(e.sender.id);
    if (!c || !m || String(m.doc) !== c.doc) return;
    candidates.delete(e.sender.id);
    void ask(e.sender, t, c);
  }

  /** The bar's question for a sign-in that worked, if the server says there is one. */
  async function ask(wc, t, c) {
    if (now() - c.at > CANDIDATE_MS) return;
    let r;
    try {
      r = await askServer('pw-check', { url: c.url, username: c.username, password: c.password });
    } catch (err) {
      log('a sign-in could not be checked', String((err && err.message) || err));
      return;
    }
    if (!r || (r.kind !== 'save' && r.kind !== 'update')) return;
    // One question for a site and username at a time: a newer one replaces it.
    for (const [k, p] of pending) if (p.host === c.host && p.username === c.username) dropPending(k, null);
    const id = crypto.randomBytes(8).toString('hex');
    const p = { id, wcId: wc.id, target: t.target, url: c.url, host: c.host, username: c.username, password: c.password, kind: r.kind, loginId: r.id || null, at: now() };
    pending.set(id, p);
    setTimeout(() => dropPending(id, t.ui), PENDING_MS).unref?.();
    if (t.ui && !t.ui.isDestroyed()) t.ui.send('hydor:pw-pending', viewOf(p));
  }
  const viewOf = (p) => ({ id: p.id, target: p.target, host: p.host, username: p.username, kind: p.kind });
  function dropPending(id, ui) {
    if (!pending.delete(id)) return;
    try {
      if (ui && !ui.isDestroyed()) ui.send('hydor:pw-pending-gone', { id });
    } catch {}
  }

  // ---- what this computer's own page asks (preload.cjs hydorDesktop.passwords) ------------------------------------------

  const mine = (e) => {
    if (!fromOwnPage(e)) throw new Error('Only Hydor’s own page on this computer may ask for that');
  };
  const pendingOf = (id) => {
    const p = pending.get(String(id));
    if (!p) throw new Error('That question has gone (the sign-in was answered or is too old)');
    return p;
  };

  async function fill(target, id) {
    const t = tabs.byTarget(String(target));
    if (!t || !t.own || t.wc.isDestroyed()) throw new Error('That is not one of your own tabs');
    const login = await askServer('pw-get', { id: String(id), use: true });
    const top = hostOf(t.wc.getURL());
    if (!login || login.host !== top || !fillable(t.wc.getURL())) throw new Error(`That sign-in is for ${login && login.host}, not this page`);
    let n = 0;
    for (const f of live(t.wc)) {
      if (f.host !== login.host || !f.password || !fillable(f.url)) continue;
      try {
        f.frame.send('hydor:pw-fill', { host: login.host, username: login.username, password: login.password });
        n++;
      } catch {}
    }
    return { filled: n };
  }

  function suggest(target) {
    const t = tabs.byTarget(String(target));
    if (!t || !t.own || t.wc.isDestroyed()) throw new Error('That is not one of your own tabs');
    const top = hostOf(t.wc.getURL());
    const f = live(t.wc).find((x) => x.signup && x.host === top && fillable(x.url));
    if (!f) throw new Error('This page has no field for a new password');
    const password = strongPassword(f.rules || {});
    f.frame.send('hydor:pw-fill', { host: f.host, password, signup: true });
    return { filled: 1 };
  }

  const clipTimers = new Set();
  // Electron's clipboard answers with promises (45 and later); an older one's plain values work the same here.
  async function copy(value) {
    await clipboard.writeText(value);
    const timer = setTimeout(() => {
      clipTimers.delete(timer);
      Promise.resolve()
        .then(() => clipboard.readText())
        .then((now) => {
          if (now === value) clipboard.clear();
        })
        .catch(() => {});
    }, clipboardMs);
    timer.unref?.();
    clipTimers.add(timer);
    return true;
  }

  const windowOf = (e) => (BrowserWindow && e.sender ? BrowserWindow.fromWebContents(e.sender) : null);

  async function importPick(e) {
    const r = await dialog.showOpenDialog(windowOf(e), { title: 'Import passwords', properties: ['openFile'], filters: [{ name: 'Passwords (CSV)', extensions: ['csv'] }] });
    if (!r || r.canceled || !r.filePaths || !r.filePaths[0]) return null;
    const file = r.filePaths[0];
    const got = await askServer('pw-import-file', { path: file });
    picked.set(got.token, file);
    return { token: got.token, name: got.name };
  }
  async function importTrash(token) {
    const file = picked.get(String(token));
    if (!file) throw new Error('Choose the file again (Import…)');
    await shell.trashItem(file);
    picked.delete(String(token));
    return true;
  }

  async function recoverySave(e) {
    const key = await askServer('vault-recovery-key');
    const r = await dialog.showSaveDialog(windowOf(e), { title: 'Save a recovery key', defaultPath: 'Hydor recovery key.txt', filters: [{ name: 'Text', extensions: ['txt'] }] });
    if (!r || r.canceled || !r.filePath) return null;
    fs.writeFileSync(r.filePath, key.text, { mode: 0o600 });
    await askServer('vault-recovery-saved', { id: key.id });
    return { path: r.filePath };
  }
  async function recover(e, text) {
    let t = typeof text === 'string' ? text : '';
    if (!t.trim()) {
      const r = await dialog.showOpenDialog(windowOf(e), { title: 'Use a recovery key', properties: ['openFile'], filters: [{ name: 'Text', extensions: ['txt'] }] });
      if (!r || r.canceled || !r.filePaths || !r.filePaths[0]) return null;
      const st = fs.statSync(r.filePaths[0]);
      if (st.size > 64 * 1024) throw new Error('That is not a Hydor recovery key');
      t = fs.readFileSync(r.filePaths[0], 'utf8');
    }
    return askServer('vault-recover', { text: t.slice(0, 64 * 1024) }, 5 * 60_000);
  }

  /** The window's calls, each from this computer's own page only. */
  const calls = {
    tab: (e, target) => {
      const t = tabs.byTarget(String(target));
      return t && t.own && !t.wc.isDestroyed() ? { target: t.target, ...fieldsOf(t.wc) } : null;
    },
    pending: () => [...pending.values()].map(viewOf),
    pendingShow: (e, id) => pendingOf(id).password,
    pendingSave: async (e, a) => {
      const p = pendingOf(a && a.id);
      const username = a && typeof a.username === 'string' ? a.username.trim() : p.username;
      const password = a && typeof a.password === 'string' && a.password ? a.password : p.password;
      const r = await askServer('pw-save', p.kind === 'update' && p.loginId && username === p.username ? { id: p.loginId, password } : { url: p.url, username, password });
      dropPending(p.id, e.sender);
      return r;
    },
    pendingNever: async (e, id) => {
      const p = pendingOf(id);
      await askServer('pw-never', { host: p.host });
      dropPending(p.id, e.sender);
      return true;
    },
    pendingDismiss: (e, id) => {
      dropPending(String(id), e.sender);
      return true;
    },
    fill: (e, a) => fill(a && a.target, a && a.id),
    suggest: (e, target) => suggest(target),
    reveal: async (e, id) => (await askServer('pw-get', { id: String(id) })).password,
    copy: async (e, a) => {
      const l = await askServer('pw-get', { id: String(a && a.id) });
      return copy(a && a.what === 'username' ? l.username : l.password);
    },
    save: (e, a) => {
      const o = a && typeof a === 'object' ? a : {};
      const fields = {};
      for (const k of ['id', 'url', 'username', 'password', 'note']) if (typeof o[k] === 'string') fields[k] = o[k];
      return askServer('pw-save', fields);
    },
    importPick: (e) => importPick(e),
    importTrash: (e, token) => importTrash(token),
    passkeys: () => passkeyState(platform),
    vaultState: () => askServer('vault-state'),
    vaultSwitch: (e, on) => askServer('vault-switch', { on: !!on }, 5 * 60_000),
    vaultNewKey: () => askServer('vault-new-key', {}, 5 * 60_000),
    vaultRecoverySave: (e) => recoverySave(e),
    vaultRecover: (e, text) => recover(e, text),
  };

  function registerIpc() {
    ipcMain.handle('hydor:pw-hello', (e) => hello(e));
    ipcMain.on('hydor:pw-fields', (e, m) => fieldsFrom(e, m));
    ipcMain.on('hydor:pw-submit', (e, m) => submitFrom(e, m));
    ipcMain.on('hydor:pw-username', (e, m) => usernameFrom(e, m));
    ipcMain.on('hydor:pw-gone', (e, m) => goneFrom(e, m));
    for (const [name, fn] of Object.entries(calls))
      ipcMain.handle(`hydor:passwords-${name}`, async (e, a) => {
        mine(e);
        return fn(e, a);
      });
  }

  return {
    attach,
    detach,
    registerIpc,
    /** For the checks: the sessions with the preload, the questions waiting, and the calls as the page makes them. */
    registered: (ses) => sessions.has(ses),
    pending,
    calls,
    strongPassword,
    PRELOAD,
  };
}

module.exports = { createPasswords, strongPassword, passkeyState, fillable, PRELOAD };
