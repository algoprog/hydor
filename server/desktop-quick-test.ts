// Script tests for the desktop's Quick ask (desktop/quick.cjs, quick-window.cjs): shortcuts written and checked as Electron
// writes them, shown as each system writes them (⇧⌘Space, Ctrl+Shift+Space), the system-wide shortcut with a stand-in for
// Electron's globalShortcut (taken by another app, refused on Wayland, a free one offered, changed, turned off), the file
// addresses and lists a clipboard and a file manager give, where the window opens and how tall it is, the screens to pick a
// screenshot from, and the window's start (the shortcut kept in quick.json, said once when it is taken) and what its page may
// ask. Electron's windows are not here: the window's own code runs under Electron (desktop/scripts). Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/desktop-quick-test.ts && node dist/dev/desktop-quick-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

interface State {
  setting: string;
  accelerator: string;
  on: boolean;
  why?: string;
  suggest?: string;
  wayland: boolean;
}
interface Shortcuts {
  register(a: string, fn: () => void): boolean;
  unregister(a: string): void;
  isRegistered(a: string): boolean;
}
interface Quick {
  DEFAULT_SHORTCUT: string;
  OFF: string;
  MAX_FILES: number;
  candidates(platform: string): string[];
  clipboardBrief(text: string, image: boolean, max?: number): { text: string; cut: boolean; image: boolean };
  createShortcut(o: { globalShortcut: Shortcuts; platform: string; env: Record<string, string | undefined>; onFire: () => void }): { set(v?: string): State; state(): State; stop(): void };
  display(a: string, platform: string): string;
  heightFor(content: unknown, area: { height: number }): number;
  parseAccelerator(t: unknown): { ok: boolean; accelerator?: string; why?: string };
  pathsFromLines(t: string, platform?: string): string[];
  pathsFromUris(t: string, platform?: string): string[];
  placement(area: { x: number; y: number; width: number; height: number }, size: { width: number; height: number }): { x: number; y: number; width: number; height: number };
  screenshotChoices(sources: unknown[], own: string, max?: number): { id: string; name: string; kind: string; thumb: string }[];
  sessionKind(platform: string, env: Record<string, string | undefined>): string;
  settingOf(v: unknown): string;
}

const require = createRequire(import.meta.url);
const q = require('../../desktop/quick.cjs') as Quick;
const { createQuickWindow } = require('../../desktop/quick-window.cjs') as { createQuickWindow: (o: Record<string, unknown>) => any };

/** Electron's globalShortcut: `taken` are the keys other apps hold, `refuseAll` is a system that gives none (Wayland). */
function fakeShortcuts(taken: string[] = [], refuseAll = false) {
  const mine = new Map<string, () => void>();
  const log: string[] = [];
  const api: Shortcuts & { mine: typeof mine; log: string[]; taken: Set<string>; press(a: string): void } = {
    mine,
    log,
    taken: new Set(taken),
    register(a, fn) {
      log.push(`register ${a}`);
      if (refuseAll || api.taken.has(a)) return false;
      mine.set(a, fn);
      return true;
    },
    unregister(a) {
      log.push(`unregister ${a}`);
      mine.delete(a);
    },
    isRegistered: (a) => mine.has(a),
    press: (a) => mine.get(a)?.(),
  };
  return api;
}

const tests: [string, () => void | Promise<void>][] = [];
const test = (name: string, fn: () => void | Promise<void>) => tests.push([name, fn]);

test('accelerators are checked and written in one order', () => {
  assert.equal(q.parseAccelerator('ctrl+shift+space').accelerator, 'Control+Shift+Space');
  assert.equal(q.parseAccelerator('Shift+CmdOrCtrl+K').accelerator, 'CommandOrControl+Shift+K');
  assert.equal(q.parseAccelerator('Option+Command+Space').accelerator, 'Command+Alt+Space');
  assert.equal(q.parseAccelerator('Control+Alt+f5').accelerator, 'Control+Alt+F5');
  assert.equal(q.parseAccelerator('Ctrl++').accelerator, 'Control+Plus');
  // CommandOrControl says it all.
  assert.equal(q.parseAccelerator('CommandOrControl+Command+J').accelerator, 'CommandOrControl+J');
  assert.equal(q.parseAccelerator(' Super + Space ').accelerator, 'Super+Space');
});

test('a shortcut that would take a key from every app is refused', () => {
  for (const bad of ['', '   ', 'K', 'Shift+K', 'Space', 'Ctrl', 'Ctrl+Alt', 'Ctrl+K+L', 'Ctrl+Hyper', 'Ctrl+', '+K', 'Ctrl+Shift', undefined, 42, null]) {
    assert.equal(q.parseAccelerator(bad).ok, false, String(bad));
  }
});

test('the setting is a valid shortcut, off, or the default', () => {
  assert.equal(q.settingOf('off'), 'off');
  assert.equal(q.settingOf('Ctrl+Alt+H'), 'Control+Alt+H');
  assert.equal(q.settingOf(''), q.DEFAULT_SHORTCUT);
  assert.equal(q.settingOf('garbage'), q.DEFAULT_SHORTCUT);
  assert.equal(q.settingOf(undefined), q.DEFAULT_SHORTCUT);
});

test('a shortcut shows as each system writes it', () => {
  assert.equal(q.display(q.DEFAULT_SHORTCUT, 'darwin'), '⇧⌘Space');
  assert.equal(q.display(q.DEFAULT_SHORTCUT, 'linux'), 'Ctrl+Shift+Space');
  assert.equal(q.display(q.DEFAULT_SHORTCUT, 'win32'), 'Ctrl+Shift+Space');
  assert.equal(q.display('Control+Alt+Space', 'darwin'), '⌃⌥Space');
  assert.equal(q.display('Super+K', 'win32'), 'Win+K');
  assert.equal(q.display('Super+K', 'linux'), 'Super+K');
  assert.equal(q.display('Command+Return', 'darwin'), '⌘↩');
  assert.equal(q.display('nonsense', 'linux'), '');
});

test('the suggestions are all valid shortcuts, and none is the default', () => {
  for (const p of ['darwin', 'win32', 'linux']) {
    const list = q.candidates(p);
    assert.ok(list.length >= 5);
    for (const c of list) {
      assert.equal(q.parseAccelerator(c).ok, true, c);
      assert.notEqual(c, q.DEFAULT_SHORTCUT);
    }
    assert.equal(new Set(list).size, list.length);
  }
});

test('Wayland is told from X11 and from other systems', () => {
  assert.equal(q.sessionKind('linux', { XDG_SESSION_TYPE: 'wayland' }), 'wayland');
  assert.equal(q.sessionKind('linux', { WAYLAND_DISPLAY: 'wayland-0' }), 'wayland');
  assert.equal(q.sessionKind('linux', { XDG_SESSION_TYPE: 'x11', WAYLAND_DISPLAY: 'wayland-0' }), 'x11');
  assert.equal(q.sessionKind('linux', {}), 'x11');
  assert.equal(q.sessionKind('darwin', { XDG_SESSION_TYPE: 'wayland' }), 'other');
});

test('the shortcut registers, fires, and is let go', () => {
  const gs = fakeShortcuts();
  let fired = 0;
  const s = q.createShortcut({ globalShortcut: gs, platform: 'linux', env: { XDG_SESSION_TYPE: 'x11' }, onFire: () => fired++ });
  const st = s.set(undefined);
  assert.deepEqual({ on: st.on, accelerator: st.accelerator, setting: st.setting }, { on: true, accelerator: q.DEFAULT_SHORTCUT, setting: q.DEFAULT_SHORTCUT });
  gs.press(q.DEFAULT_SHORTCUT);
  assert.equal(fired, 1);
  s.stop();
  assert.equal(gs.mine.size, 0);
});

test('a shortcut another app holds is said to be taken, with a free one to offer', () => {
  const gs = fakeShortcuts([q.DEFAULT_SHORTCUT, 'CommandOrControl+Alt+Space']);
  const s = q.createShortcut({ globalShortcut: gs, platform: 'linux', env: { XDG_SESSION_TYPE: 'x11' }, onFire: () => {} });
  const st = s.set(undefined);
  assert.equal(st.on, false);
  assert.equal(st.why, 'taken');
  // The first suggestion was taken too: the next is offered, and it is not left registered.
  assert.equal(st.suggest, 'CommandOrControl+Shift+H');
  assert.equal(gs.mine.size, 0);
  assert.equal(s.state().why, 'taken');
});

test('with nothing free to offer, none is offered', () => {
  const gs = fakeShortcuts([q.DEFAULT_SHORTCUT, ...q.candidates('linux')]);
  const st = q.createShortcut({ globalShortcut: gs, platform: 'linux', env: {}, onFire: () => {} }).set(undefined);
  assert.equal(st.why, 'taken');
  assert.equal(st.suggest, undefined);
});

test('a system that gives no shortcuts on Wayland says so rather than "taken"', () => {
  const gs = fakeShortcuts([], true);
  const st = q.createShortcut({ globalShortcut: gs, platform: 'linux', env: { XDG_SESSION_TYPE: 'wayland' }, onFire: () => {} }).set(undefined);
  assert.deepEqual({ on: st.on, why: st.why, wayland: st.wayland, suggest: st.suggest }, { on: false, why: 'wayland', wayland: true, suggest: undefined });
});

test('a registration that throws is taken as refused', () => {
  const gs = fakeShortcuts();
  gs.register = () => {
    throw new Error('bad accelerator');
  };
  const st = q.createShortcut({ globalShortcut: gs, platform: 'win32', env: {}, onFire: () => {} }).set(undefined);
  assert.equal(st.on, false);
});

test('changing the shortcut lets the old one go; off lets it all go; setting the same again is not "taken"', () => {
  const gs = fakeShortcuts();
  const s = q.createShortcut({ globalShortcut: gs, platform: 'darwin', env: {}, onFire: () => {} });
  s.set(undefined);
  assert.deepEqual([...gs.mine.keys()], [q.DEFAULT_SHORTCUT]);
  assert.equal(s.set('Ctrl+Alt+H').accelerator, 'Control+Alt+H');
  assert.deepEqual([...gs.mine.keys()], ['Control+Alt+H']);
  assert.equal(s.set('Ctrl+Alt+H').on, true);
  assert.deepEqual([...gs.mine.keys()], ['Control+Alt+H']);
  const off = s.set('off');
  assert.deepEqual({ on: off.on, setting: off.setting, accelerator: off.accelerator }, { on: false, setting: 'off', accelerator: '' });
  assert.equal(gs.mine.size, 0);
  // A wrong one is the default again, not a silent nothing.
  assert.equal(s.set('x').accelerator, q.DEFAULT_SHORTCUT);
});

test('file addresses become paths', () => {
  assert.deepEqual(q.pathsFromUris('copy\nfile:///home/me/My%20Report.pdf\nfile:///home/me/b.txt\n', 'linux'), ['/home/me/My Report.pdf', '/home/me/b.txt']);
  assert.deepEqual(q.pathsFromUris('file:///C:/Users/me/a%20b.txt', 'win32'), ['C:\\Users\\me\\a b.txt']);
  assert.deepEqual(q.pathsFromUris('file://server/share/a.txt', 'win32'), ['\\\\server\\share\\a.txt']);
  // Another computer's file is no path here.
  assert.deepEqual(q.pathsFromUris('file://server/share/a.txt', 'linux'), []);
  assert.deepEqual(q.pathsFromUris('https://example.com\nnothing', 'linux'), []);
  assert.deepEqual(q.pathsFromUris('file:///a\nfile:///a', 'linux'), ['/a']);
});

test('a program’s list of paths is read line by line', () => {
  assert.deepEqual(q.pathsFromLines('/Users/me/a.txt\n/Users/me/Folder/\n\nsome warning\n/Users/me/a.txt\n', 'darwin'), ['/Users/me/a.txt', '/Users/me/Folder/']);
  assert.deepEqual(q.pathsFromLines('C:\\Users\\me\\a.txt\r\n\\\\srv\\x\\b.txt\r\nnot a path\r\n', 'win32'), ['C:\\Users\\me\\a.txt', '\\\\srv\\x\\b.txt']);
});

test('the clipboard is told of briefly and cut when huge', () => {
  assert.deepEqual(q.clipboardBrief('hello', false), { text: 'hello', cut: false, image: false });
  assert.deepEqual(q.clipboardBrief('', true), { text: '', cut: false, image: true });
  const long = q.clipboardBrief('x'.repeat(50), false, 20);
  assert.equal(long.text.length, 20);
  assert.equal(long.cut, true);
  assert.deepEqual(q.clipboardBrief(undefined as unknown as string, false), { text: '', cut: false, image: false });
});

test('the window opens centred on the screen with the pointer, a fifth down, and fits a small screen', () => {
  assert.deepEqual(q.placement({ x: 0, y: 0, width: 1920, height: 1080 }, { width: 680, height: 190 }), { x: 620, y: 194, width: 680, height: 190 });
  // A second screen to the right, with a bar on top.
  assert.deepEqual(q.placement({ x: 1920, y: 25, width: 1440, height: 875 }, { width: 680, height: 190 }), { x: 2300, y: 183, width: 680, height: 190 });
  const tiny = q.placement({ x: 0, y: 0, width: 500, height: 300 }, { width: 680, height: 190 });
  assert.equal(tiny.width, 500);
  assert.ok(tiny.y + tiny.height <= 300);
});

test('the window is as tall as its page says, within the screen', () => {
  const area = { height: 1000 };
  assert.equal(q.heightFor(320.2, area), 321);
  assert.equal(q.heightFor(10, area), 120);
  assert.equal(q.heightFor(5000, area), 800);
  assert.equal(q.heightFor('x', area), 160);
  assert.equal(q.heightFor(900, { height: 300 }), 240);
});

test('the screenshot choices: screens first, never the quick window, none without a picture or a name', () => {
  const thumb = (empty = false) => ({ isEmpty: () => empty, toDataURL: () => 'data:image/png;base64,AAAA' });
  const list = q.screenshotChoices(
    [
      { id: 'window:1:0', name: 'Terminal', thumbnail: thumb() },
      { id: 'window:2:0', name: 'Hydor Quick Ask', thumbnail: thumb() },
      { id: 'window:3:0', name: '', thumbnail: thumb() },
      { id: 'window:4:0', name: 'Blank', thumbnail: thumb(true) },
      { id: 'screen:0:0', name: 'Entire screen', thumbnail: thumb() },
      null,
    ],
    'window:2:0',
  );
  assert.deepEqual(list.map((c) => [c.id, c.kind]), [['screen:0:0', 'screen'], ['window:1:0', 'window']]);
  assert.equal(list[0].thumb.startsWith('data:image/png'), true);
  assert.equal(q.screenshotChoices(Array.from({ length: 30 }, (_, i) => ({ id: `window:${i}:0`, name: `W${i}`, thumbnail: thumb() })), '', 5).length, 5);
});

// ---- the window's start and what its page may ask ------------------------------------------------------------------

function fakeApp(opts: { taken?: string[]; refuseAll?: boolean; env?: Record<string, string>; platform?: string; saved?: object } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-quick-test-'));
  if (opts.saved) fs.writeFileSync(path.join(dir, 'quick.json'), JSON.stringify(opts.saved));
  const gs = fakeShortcuts(opts.taken, opts.refuseAll);
  const notes: { title: string; body: string }[] = [];
  const handlers = new Map<string, (e: unknown, ...a: unknown[]) => unknown>();
  class Note {
    constructor(readonly o: { title: string; body: string }) {
      notes.push(o);
    }
    static isSupported() {
      return true;
    }
    on() {}
    show() {}
  }
  const opened: (string | undefined)[] = [];
  const quick = createQuickWindow({
    app: { focus() {} },
    BrowserWindow: class {},
    globalShortcut: gs,
    screen: {},
    clipboard: {},
    desktopCapturer: {},
    dialog: {},
    ipcMain: { handle: (c: string, fn: (e: unknown, ...a: unknown[]) => unknown) => handlers.set(c, fn) },
    Notification: Note,
    systemPreferences: {},
    nativeTheme: { shouldUseDarkColors: true },
    execFile() {},
    platform: opts.platform ?? 'linux',
    env: opts.env ?? { XDG_SESSION_TYPE: 'x11' },
    dataDir: dir,
    preload: '',
    userAgentSuffix: 'HydorLinux/1',
    serverUrl: () => 'http://127.0.0.1:1',
    signIn: async () => true,
    fromOwnPage: (e: { own?: boolean }) => e.own === true,
    openApp: (at?: string) => opened.push(at),
    log() {},
  });
  quick.registerIpc();
  return { quick, gs, notes, handlers, dir, opened, saved: () => JSON.parse(fs.readFileSync(path.join(dir, 'quick.json'), 'utf8')) };
}

test('it starts with the default shortcut, and says nothing when it is free', () => {
  const a = fakeApp();
  const s = a.quick.start();
  assert.equal(s.on, true);
  assert.equal(a.notes.length, 0);
  assert.equal(a.quick.state().shown, 'Ctrl+Shift+Space');
  assert.equal(a.quick.state().defaultShown, 'Ctrl+Shift+Space');
  assert.equal(a.quick.state().platform, 'linux');
});

test('it starts with the shortcut kept last, off included', () => {
  const kept = fakeApp({ saved: { shortcut: 'Control+Alt+H' } });
  assert.equal(kept.quick.start().accelerator, 'Control+Alt+H');
  const off = fakeApp({ saved: { shortcut: 'off' } });
  assert.equal(off.quick.start().on, false);
  assert.equal(off.gs.mine.size, 0);
  assert.equal(off.notes.length, 0);
});

test('a shortcut taken at the start is said once, in a notification, and not again at the next start', () => {
  const a = fakeApp({ taken: [q.DEFAULT_SHORTCUT] });
  const s = a.quick.start();
  assert.equal(s.why, 'taken');
  assert.equal(a.notes.length, 1);
  assert.match(a.notes[0].title, /taken/);
  assert.match(a.notes[0].body, /Ctrl\+Shift\+Space/);
  assert.equal(a.saved().told, `${q.DEFAULT_SHORTCUT}:taken`);
  const again = fakeApp({ taken: [q.DEFAULT_SHORTCUT], saved: a.saved() });
  again.quick.start();
  assert.equal(again.notes.length, 0);
});

test('on Wayland the notice says so', () => {
  const a = fakeApp({ refuseAll: true, env: { XDG_SESSION_TYPE: 'wayland' } });
  const s = a.quick.start();
  assert.equal(s.why, 'wayland');
  assert.match(a.notes[0].title, /another shortcut/);
});

test('Settings sets the shortcut through the app, which keeps it for the next start', async () => {
  const a = fakeApp();
  a.quick.start();
  const set = a.handlers.get('hydor:quick-set')!;
  const st = (await set({ own: true }, 'Ctrl+Alt+H')) as { on: boolean; accelerator: string; shown: string };
  assert.deepEqual({ on: st.on, accelerator: st.accelerator, shown: st.shown }, { on: true, accelerator: 'Control+Alt+H', shown: 'Ctrl+Alt+H' });
  assert.equal(a.saved().shortcut, 'Control+Alt+H');
  assert.deepEqual([...a.gs.mine.keys()], ['Control+Alt+H']);
  // Turned off, and the default asked for by an empty value.
  assert.equal(((await set({ own: true }, 'off')) as { on: boolean }).on, false);
  assert.equal(a.saved().shortcut, 'off');
  assert.equal(((await set({ own: true }, '')) as { accelerator: string }).accelerator, q.DEFAULT_SHORTCUT);
});

test('a shortcut Settings sets that is taken is told with a free one, and no notification', async () => {
  const a = fakeApp({ taken: ['Control+Alt+H'] });
  a.quick.start();
  const st = (await a.handlers.get('hydor:quick-set')!({ own: true }, 'Ctrl+Alt+H')) as { on: boolean; why: string; suggest: string; suggestShown: string };
  assert.equal(st.on, false);
  assert.equal(st.why, 'taken');
  assert.equal(st.suggest, 'CommandOrControl+Alt+Space');
  assert.equal(st.suggestShown, 'Ctrl+Alt+Space');
  assert.equal(a.notes.length, 0);
});

test('only the app’s own pages ask for the shortcut’s state or set it; only the quick window asks for what it brings', async () => {
  const a = fakeApp();
  a.quick.start();
  assert.equal(await a.handlers.get('hydor:quick-state')!({ own: false }), null);
  assert.equal(await a.handlers.get('hydor:quick-set')!({ own: false }, 'off'), null);
  assert.notEqual(a.quick.state().setting, 'off');
  // No window is open: nothing is the quick window's page.
  for (const c of ['ready', 'clipboard', 'files', 'choose-file', 'screens', 'capture', 'resize', 'hide', 'again', 'failed', 'open-session']) {
    assert.equal(await a.handlers.get(`hydor:quick-${c}`)!({ own: true, sender: {} }, 'x'), null, c);
  }
  assert.deepEqual(a.opened, []);
});

let passed = 0;
for (const [name, fn] of tests) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n     ${(e as Error).message.split('\n').join('\n     ')}`);
  }
}
console.log(`\n${passed}/${tests.length} passed`);
if (passed !== tests.length) process.exit(1);
