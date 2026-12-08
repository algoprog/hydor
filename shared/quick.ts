// Quick ask's shortcut as the pages keep and set it (Settings → General → Quick ask; the desktop app registers it, see
// desktop/quick.cjs): an Electron accelerator such as "CommandOrControl+Shift+Space", or "off". What a page and an agent
// may set is checked here; the app checks again and writes it in one order (desktop/quick.cjs parseAccelerator).

/** What opens it at first: ⇧⌘Space on a Mac, Ctrl+Shift+Space elsewhere. */
export const DEFAULT_QUICK_SHORTCUT = 'CommandOrControl+Shift+Space';
/** The value for "no shortcut". */
export const QUICK_OFF = 'off';

const MODIFIERS = new Set(['commandorcontrol', 'cmdorctrl', 'command', 'cmd', 'control', 'ctrl', 'alt', 'option', 'altgr', 'shift', 'super', 'meta', 'win']);
const NAMED = new Set(['space', 'tab', 'backspace', 'delete', 'del', 'insert', 'return', 'enter', 'up', 'down', 'left', 'right', 'home', 'end', 'pageup', 'pagedown', 'plus']);

/** Whether the text is a shortcut that can be had: modifiers, at least one besides Shift, and one key. */
export function isAccelerator(text: unknown): text is string {
  if (typeof text !== 'string') return false;
  const t = text.trim();
  if (!t || t.length > 60) return false;
  const parts = t.endsWith('++') ? [...t.slice(0, -2).split('+'), 'Plus'] : t.split('+');
  const key = parts.pop()!.trim();
  if (!key) return false;
  const mods = parts.map((p) => p.trim().toLowerCase());
  if (!mods.length || mods.some((m) => !MODIFIERS.has(m))) return false;
  if (!mods.some((m) => m !== 'shift')) return false;
  const low = key.toLowerCase();
  return /^[a-z0-9]$/i.test(key) || /^f([1-9]|1\d|2[0-4])$/i.test(key) || NAMED.has(low) || (key.length === 1 && '`-=[]\\;\',./'.includes(key));
}

/** The setting's value, checked: a shortcut, "off", or undefined for anything else. */
export function quickShortcutValue(v: unknown): string | undefined {
  if (v === QUICK_OFF) return QUICK_OFF;
  return isAccelerator(v) ? v.trim() : undefined;
}

/** What a key press says about the shortcut being chosen (the parts of a KeyboardEvent that matter). */
export interface KeyPress {
  key: string;
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

const CODES: Record<string, string> = {
  Space: 'Space',
  Tab: 'Tab',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Insert: 'Insert',
  Enter: 'Return',
  NumpadEnter: 'Return',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
};

/**
 * The shortcut a key press makes, as the pickers in Settings take it: null while only modifiers are held, or for a key that
 * cannot be a shortcut (no modifier besides Shift). The key comes from its place on the keyboard (`code`), so Option+K on a
 * Mac is K, not the character it types. On a Mac ⌘ is Command and ⌃ Control; elsewhere Ctrl is "Command or Control", so the
 * default round-trips.
 */
export function acceleratorFromKey(e: KeyPress, mac: boolean): string | null {
  let key: string | undefined = CODES[e.code];
  if (!key) {
    const letter = /^Key([A-Z])$/.exec(e.code);
    const digit = /^(?:Digit|Numpad)([0-9])$/.exec(e.code);
    const f = /^F([1-9]|1\d|2[0-4])$/.exec(e.code);
    key = letter?.[1] ?? digit?.[1] ?? (f ? `F${f[1]}` : undefined);
  }
  if (!key) return null;
  const mods: string[] = [];
  if (mac ? e.metaKey : e.ctrlKey) mods.push('CommandOrControl');
  if (mac && e.ctrlKey) mods.push('Control');
  if (!mac && e.metaKey) mods.push('Super');
  if (e.altKey) mods.push('Alt');
  if (e.shiftKey) mods.push('Shift');
  const out = [...mods, key].join('+');
  return isAccelerator(out) ? out : null;
}
