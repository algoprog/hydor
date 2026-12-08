// Quick ask, the parts that need no window (desktop/quick-window.cjs has the window): the system-wide shortcut that opens
// it, and the plain functions around it. The shortcut is an Electron accelerator ("CommandOrControl+Shift+Space"); the
// page keeps it for this device (Settings → General → Quick ask) and tells the app, which also keeps it in quick.json
// so it works at login, before any page has loaded. The app says why a shortcut is not on with a code, never with
// words: the page writes the sentence in the person's language ('taken', 'wayland', 'invalid', 'error').
// server/desktop-quick-test.ts checks all of it with a stand-in for Electron's globalShortcut.
'use strict';

/** What opens it at first: ⇧⌘Space on a Mac, Ctrl+Shift+Space elsewhere. */
const DEFAULT_SHORTCUT = 'CommandOrControl+Shift+Space';
/** The setting's value for "no shortcut". */
const OFF = 'off';

const MODS = {
  commandorcontrol: 'CommandOrControl',
  cmdorctrl: 'CommandOrControl',
  command: 'Command',
  cmd: 'Command',
  control: 'Control',
  ctrl: 'Control',
  alt: 'Alt',
  option: 'Alt',
  altgr: 'AltGr',
  shift: 'Shift',
  super: 'Super',
  meta: 'Super',
  win: 'Super',
};
/** The order a shortcut is written in. */
const MOD_ORDER = ['CommandOrControl', 'Command', 'Control', 'Alt', 'AltGr', 'Shift', 'Super'];
const NAMED = {
  space: 'Space',
  tab: 'Tab',
  backspace: 'Backspace',
  delete: 'Delete',
  del: 'Delete',
  insert: 'Insert',
  return: 'Return',
  enter: 'Return',
  up: 'Up',
  down: 'Down',
  left: 'Left',
  right: 'Right',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  plus: 'Plus',
};
const PUNCTUATION = '`-=[]\\;\',./';

/**
 * A shortcut as Electron writes it, checked: at least one modifier besides Shift (a bare letter or Shift+letter would take
 * the keys from every other app), and one key. { ok: true, accelerator } with the modifiers in a fixed order, or { ok:
 * false, why }.
 */
function parseAccelerator(text) {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, why: 'empty' };
  const parts = text.trim().split('+').map((p) => p.trim());
  // "Ctrl++" is Ctrl and the plus key.
  if (text.trim().endsWith('++')) {
    parts.splice(parts.length - 2, 2, 'Plus');
  }
  if (parts.some((p) => !p)) return { ok: false, why: 'shape' };
  const mods = new Set();
  let key = null;
  for (const p of parts) {
    const low = p.toLowerCase();
    if (MODS[low]) {
      mods.add(MODS[low]);
      continue;
    }
    if (key) return { ok: false, why: 'two keys' };
    if (/^[a-z0-9]$/i.test(p)) key = p.toUpperCase();
    else if (/^f([1-9]|1\d|2[0-4])$/i.test(p)) key = p.toUpperCase();
    else if (NAMED[low]) key = NAMED[low];
    else if (p.length === 1 && PUNCTUATION.includes(p)) key = p;
    else return { ok: false, why: 'unknown key' };
  }
  if (!key) return { ok: false, why: 'no key' };
  if (![...mods].some((m) => m !== 'Shift')) return { ok: false, why: 'needs a modifier' };
  // Both ways of writing "Command or Control" in one shortcut say nothing more.
  if (mods.has('CommandOrControl')) {
    mods.delete('Command');
    mods.delete('Control');
  }
  return { ok: true, accelerator: [...MOD_ORDER.filter((m) => mods.has(m)), key].join('+') };
}

/** The setting as it is kept: a valid shortcut, 'off', or the default for anything else. */
function settingOf(value) {
  if (value === OFF) return OFF;
  const p = parseAccelerator(value);
  return p.ok ? p.accelerator : DEFAULT_SHORTCUT;
}

const MAC_SYMBOL = { CommandOrControl: '⌘', Command: '⌘', Control: '⌃', Alt: '⌥', AltGr: '⌥', Shift: '⇧', Super: '⌘' };
const KEY_NAME = { Return: 'Enter', PageUp: 'Page Up', PageDown: 'Page Down', Plus: '+' };
const MAC_KEY = { Return: '↩', Up: '↑', Down: '↓', Left: '←', Right: '→', Tab: '⇥', Backspace: '⌫', Delete: '⌦', Plus: '+' };

/** A shortcut as the person reads it on their system: ⇧⌘Space on a Mac, Ctrl+Shift+Space elsewhere. */
function display(accelerator, platform) {
  const p = parseAccelerator(accelerator);
  if (!p.ok) return '';
  const parts = p.accelerator.split('+');
  const key = parts.pop();
  if (platform === 'darwin') {
    // A Mac writes them in its own order: ⌃⌥⇧⌘.
    const order = ['Control', 'Alt', 'AltGr', 'Shift', 'CommandOrControl', 'Command', 'Super'];
    return order.filter((m) => parts.includes(m)).map((m) => MAC_SYMBOL[m]).join('') + (MAC_KEY[key] ?? key);
  }
  const win = platform === 'win32';
  const name = (m) => (m === 'CommandOrControl' || m === 'Control' ? 'Ctrl' : m === 'Command' ? (win ? 'Win' : 'Super') : m === 'Super' ? (win ? 'Win' : 'Super') : m === 'AltGr' ? 'AltGr' : m);
  return [...parts.map(name), KEY_NAME[key] ?? key].join('+');
}

/** Shortcuts to offer when the one asked for is taken, best first. */
function candidates(platform) {
  const c = ['CommandOrControl+Alt+Space', 'CommandOrControl+Shift+H', 'CommandOrControl+Alt+H', 'CommandOrControl+Shift+Y', 'CommandOrControl+Alt+Y', 'CommandOrControl+Shift+J'];
  return platform === 'darwin' ? ['Control+Alt+Space', ...c] : c;
}

/** Whether the session is Wayland, where the system may refuse shortcuts that work in every app. */
function sessionKind(platform, env) {
  if (platform !== 'linux') return 'other';
  const type = String(env.XDG_SESSION_TYPE || '').toLowerCase();
  if (type === 'wayland' || (!type && env.WAYLAND_DISPLAY)) return 'wayland';
  return 'x11';
}

/**
 * Keeps one system-wide shortcut. `set(value)` takes the setting (an accelerator, 'off' or the default for anything else)
 * and says how it went: { setting, accelerator, on, why?, suggest?, wayland } where `why` is 'taken' (another app has it),
 * 'wayland' (the system refused it there), 'error', and `suggest` a free one to offer. On Wayland the shortcut may
 * register yet only fire while one of Hydor's own windows has the keys: `wayland` says so, so the page can tell the person.
 *
 * @param {object} o
 * @param {{ register(a: string, fn: () => void): boolean, unregister(a: string): void, isRegistered(a: string): boolean }} o.globalShortcut
 * @param {string} o.platform
 * @param {Record<string, string | undefined>} o.env
 * @param {() => void} o.onFire what the shortcut does
 */
function createShortcut({ globalShortcut, platform, env, onFire }) {
  const wayland = sessionKind(platform, env) === 'wayland';
  let have = null;
  let last = { setting: DEFAULT_SHORTCUT, accelerator: DEFAULT_SHORTCUT, on: false, wayland };

  const attempt = (accelerator) => {
    try {
      return globalShortcut.register(accelerator, onFire) === true && globalShortcut.isRegistered(accelerator);
    } catch {
      return false;
    }
  };
  const drop = () => {
    if (!have) return;
    try {
      globalShortcut.unregister(have);
    } catch {}
    have = null;
  };
  /** A free shortcut to offer: one that registers now (and is let go again at once). */
  const free = (not) => {
    for (const c of candidates(platform)) {
      if (c === not || c === have) continue;
      if (attempt(c)) {
        try {
          globalShortcut.unregister(c);
        } catch {}
        return c;
      }
    }
    return undefined;
  };

  return {
    set(value) {
      const setting = settingOf(value);
      drop();
      if (setting === OFF) return (last = { setting, accelerator: '', on: false, wayland });
      const accelerator = setting;
      // The old registration is gone before this one is tried: a shortcut set again to the same keys is not "taken" by itself.
      if (attempt(accelerator)) {
        have = accelerator;
        return (last = { setting, accelerator, on: true, wayland });
      }
      const suggest = free(accelerator);
      return (last = { setting, accelerator, on: false, why: wayland ? 'wayland' : 'taken', ...(suggest ? { suggest } : {}), wayland });
    },
    state: () => ({ ...last }),
    stop: drop,
  };
}

// ---- what comes along: the file manager's selection, the clipboard's files -----------------------------------------------

/** The paths in a list of file addresses (a clipboard's text/uri-list, or a file manager's copy: "copy\nfile:///a\nfile:///b"). */
function pathsFromUris(text, platform = process.platform) {
  const out = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!/^file:\/\//i.test(line)) continue;
    try {
      const u = new URL(line);
      if (u.hostname && u.hostname !== 'localhost') {
        // A network share on Windows: \\host\path.
        if (platform === 'win32') out.push(`\\\\${u.hostname}${decodeURIComponent(u.pathname).replace(/\//g, '\\')}`);
        continue;
      }
      let p = decodeURIComponent(u.pathname);
      if (platform === 'win32') p = p.replace(/^\/([A-Za-z]:)/, '$1').replace(/\//g, '\\');
      if (p) out.push(p);
    } catch {}
  }
  return unique(out);
}

/** The paths a program printed, one on each line (the Finder's selection from osascript, Explorer's from PowerShell). */
function pathsFromLines(text, platform = process.platform) {
  const abs = platform === 'win32' ? /^([A-Za-z]:\\|\\\\)/ : /^\//;
  return unique(
    String(text || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => abs.test(l)),
  );
}

function unique(list) {
  return [...new Set(list)];
}

/** At most this many files come along from a selection. */
const MAX_FILES = 10;

/** The clipboard as the page is told of it, without the picture's bytes unless it asked: { text, image } with `text` cut at `max`. */
function clipboardBrief(text, hasImage, max = 200_000) {
  const t = typeof text === 'string' ? text : '';
  return { text: t.length > max ? t.slice(0, max) : t, cut: t.length > max, image: !!hasImage };
}

/** Where the window opens: centred on the screen the pointer is on, a fifth of the way down. `area` is that screen's work area. */
function placement(area, size) {
  const w = Math.min(size.width, area.width);
  const h = Math.min(size.height, area.height);
  return { x: Math.round(area.x + (area.width - w) / 2), y: Math.round(area.y + Math.max(0, Math.min(area.height * 0.18, area.height - h))), width: w, height: h };
}

/** The window's height for what the page says it holds: never less than the box, never more than the screen's work area allows. */
function heightFor(content, area) {
  const n = Number(content);
  const room = Math.max(160, Math.floor(area.height * 0.8));
  return Math.max(120, Math.min(room, Number.isFinite(n) ? Math.ceil(n) : 160));
}

/** The screens and windows to pick a screenshot from: not Hydor's quick window, nothing without a name or picture, at most `max`. */
function screenshotChoices(sources, ownId, max = 12) {
  const out = [];
  for (const s of sources || []) {
    if (!s || s.id === ownId) continue;
    const screen = /^screen:/.test(String(s.id));
    const name = String(s.name || '').trim();
    if (!screen && !name) continue;
    const thumb = s.thumbnail && !s.thumbnail.isEmpty() ? s.thumbnail : null;
    if (!thumb) continue;
    out.push({ id: String(s.id), name: name || 'Screen', kind: screen ? 'screen' : 'window', thumb: thumb.toDataURL() });
  }
  // The screens first, then the windows in the order the system lists them (front to back).
  return [...out.filter((s) => s.kind === 'screen'), ...out.filter((s) => s.kind === 'window')].slice(0, max);
}

module.exports = {
  DEFAULT_SHORTCUT,
  OFF,
  MAX_FILES,
  candidates,
  clipboardBrief,
  createShortcut,
  display,
  heightFor,
  parseAccelerator,
  pathsFromLines,
  pathsFromUris,
  placement,
  screenshotChoices,
  sessionKind,
  settingOf,
};
