// Script test for Quick ask's shortcut as pages and agents set it (shared/quick.ts): what counts as a shortcut (and that the
// desktop app, which has its own check, agrees on every one), the shortcut a key press makes in the picker in Settings, and
// the device setting's check. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs shared/quick-test.ts && node dist/dev/quick-test.js
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { deviceChange } from './device.ts';
import { acceleratorFromKey, DEFAULT_QUICK_SHORTCUT, isAccelerator, quickShortcutValue, type KeyPress } from './quick.ts';

const desktop = createRequire(import.meta.url)('../../desktop/quick.cjs') as { parseAccelerator(t: unknown): { ok: boolean }; DEFAULT_SHORTCUT: string };

const key = (code: string, mods: Partial<KeyPress> = {}): KeyPress => ({ key: '', code, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods });
const tests: [string, () => void][] = [];
const test = (name: string, fn: () => void) => tests.push([name, fn]);

test('the default is the same in the app and here', () => {
  assert.equal(DEFAULT_QUICK_SHORTCUT, desktop.DEFAULT_SHORTCUT);
  assert.equal(isAccelerator(DEFAULT_QUICK_SHORTCUT), true);
});

test('the page and the app agree on what a shortcut is', () => {
  const samples = [
    'CommandOrControl+Shift+Space', 'Ctrl+Alt+H', 'Alt+Space', 'Super+K', 'Command+Option+F12', 'Control+Plus', 'Ctrl++', 'Shift+CmdOrCtrl+K', 'Alt+Return', 'Ctrl+`', 'Ctrl+/',
    '', ' ', 'K', 'Shift+K', 'Space', 'Ctrl', 'Ctrl+Alt', 'Ctrl+K+L', 'Ctrl+Hyper', 'Ctrl+', '+K', 'Ctrl+Shift', 'Alt+F25', 'Ctrl+Ä', 'off', 'Ctrl+Alt+Escape', 'x'.repeat(80),
  ];
  for (const s of samples) assert.equal(isAccelerator(s), desktop.parseAccelerator(s).ok, JSON.stringify(s));
});

test('the setting is a shortcut or off', () => {
  assert.equal(quickShortcutValue('off'), 'off');
  assert.equal(quickShortcutValue(' Ctrl+Alt+H '), 'Ctrl+Alt+H');
  assert.equal(quickShortcutValue('nonsense'), undefined);
  assert.equal(quickShortcutValue(true), undefined);
  assert.equal(quickShortcutValue(''), undefined);
});

test('an agent may set the device’s shortcut, and is told when it got it wrong', () => {
  assert.deepEqual(deviceChange({ quickShortcut: 'Alt+Space' }), { set: { quickShortcut: 'Alt+Space' }, bad: [] });
  assert.deepEqual(deviceChange({ quickShortcut: 'off' }).set, { quickShortcut: 'off' });
  assert.deepEqual(deviceChange({ quickShortcut: 'Space' }), { set: {}, bad: ['quickShortcut'] });
});

test('keys pressed in the picker make a shortcut, by their place on the keyboard', () => {
  assert.equal(acceleratorFromKey(key('Space', { ctrlKey: true, shiftKey: true }), false), 'CommandOrControl+Shift+Space');
  assert.equal(acceleratorFromKey(key('Space', { metaKey: true, shiftKey: true }), true), DEFAULT_QUICK_SHORTCUT);
  assert.equal(acceleratorFromKey(key('KeyH', { ctrlKey: true, altKey: true, key: 'ˍ' }), false), 'CommandOrControl+Alt+H');
  assert.equal(acceleratorFromKey(key('KeyK', { ctrlKey: true, metaKey: true }), true), 'CommandOrControl+Control+K');
  assert.equal(acceleratorFromKey(key('KeyK', { metaKey: true }), false), 'Super+K');
  assert.equal(acceleratorFromKey(key('Digit7', { altKey: true }), false), 'Alt+7');
  assert.equal(acceleratorFromKey(key('Numpad3', { altKey: true }), false), 'Alt+3');
  assert.equal(acceleratorFromKey(key('F12', { ctrlKey: true }), false), 'CommandOrControl+F12');
  assert.equal(acceleratorFromKey(key('ArrowUp', { altKey: true }), false), 'Alt+Up');
  assert.equal(acceleratorFromKey(key('Enter', { altKey: true }), false), 'Alt+Return');
  assert.equal(acceleratorFromKey(key('Backquote', { ctrlKey: true }), false), 'CommandOrControl+`');
});

test('a key that is no shortcut yet makes none', () => {
  // Only modifiers held.
  assert.equal(acceleratorFromKey(key('ControlLeft', { ctrlKey: true }), false), null);
  assert.equal(acceleratorFromKey(key('ShiftLeft', { shiftKey: true }), false), null);
  // A letter, or Shift and a letter: they would take the key from every app.
  assert.equal(acceleratorFromKey(key('KeyK'), false), null);
  assert.equal(acceleratorFromKey(key('KeyK', { shiftKey: true }), false), null);
  assert.equal(acceleratorFromKey(key('Space', { shiftKey: true }), true), null);
  // A key with no name for a shortcut.
  assert.equal(acceleratorFromKey(key('MediaPlayPause', { ctrlKey: true }), false), null);
});

test('every shortcut the picker makes is one the app takes', () => {
  const codes = ['Space', 'Tab', 'Enter', 'ArrowLeft', 'Home', 'PageDown', 'KeyZ', 'Digit0', 'F1', 'F24', 'Minus', 'Equal', 'BracketLeft', 'Backslash', 'Semicolon', 'Quote', 'Comma', 'Period', 'Slash', 'Backquote', 'Delete'];
  for (const mac of [true, false])
    for (const code of codes) {
      const a = acceleratorFromKey(key(code, { ctrlKey: true, altKey: true }), mac);
      assert.ok(a, `${code}`);
      assert.equal(desktop.parseAccelerator(a).ok, true, `${a}`);
    }
});

let passed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n     ${(e as Error).message.split('\n').join('\n     ')}`);
  }
}
console.log(`\n${passed}/${tests.length} passed`);
if (passed !== tests.length) process.exit(1);
