// Keys in what a person pastes into a message box: found before they get into the text, so they can go to the vault and
// the message can name them instead. Only what is surely a key: a well-known shape, or NAME=value (an .env file) with a
// name that says so. Memory's own patterns (server/memory/secrets.ts) take out more, since nothing is lost there by it.

interface Kind {
  /** The name it is usually kept under. */
  name: string;
  re: RegExp;
  /** Where it is used: the vault sends it nowhere else. */
  domains: string[];
}

const KINDS: Kind[] = [
  { name: 'ANTHROPIC_API_KEY', re: /(?<![A-Za-z0-9_-])sk-ant-[A-Za-z0-9_-]{20,}/, domains: ['api.anthropic.com'] },
  { name: 'OPENROUTER_API_KEY', re: /(?<![A-Za-z0-9_-])sk-or-v1-[A-Za-z0-9]{20,}/, domains: ['openrouter.ai'] },
  { name: 'OPENAI_API_KEY', re: /(?<![A-Za-z0-9_-])sk-(?!ant-|or-v1-)(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,}/, domains: ['api.openai.com'] },
  { name: 'STRIPE_SECRET_KEY', re: /(?<![A-Za-z0-9_-])(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}/, domains: ['api.stripe.com'] },
  { name: 'GITHUB_TOKEN', re: /(?<![A-Za-z0-9_-])(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,})/, domains: ['api.github.com', 'github.com'] },
  { name: 'GITLAB_TOKEN', re: /(?<![A-Za-z0-9_-])glpat-[A-Za-z0-9_.-]{20,}/, domains: ['gitlab.com'] },
  { name: 'SLACK_TOKEN', re: /(?<![A-Za-z0-9_-])xox[abprs]-[A-Za-z0-9-]{10,}/, domains: ['slack.com'] },
  { name: 'GOOGLE_API_KEY', re: /(?<![A-Za-z0-9_-])AIza[0-9A-Za-z_-]{35}/, domains: ['googleapis.com'] },
  { name: 'HF_TOKEN', re: /(?<![A-Za-z0-9_-])hf_[A-Za-z0-9]{30,}/, domains: ['huggingface.co'] },
  { name: 'NPM_TOKEN', re: /(?<![A-Za-z0-9_-])npm_[A-Za-z0-9]{36}/, domains: ['registry.npmjs.org'] },
  { name: 'SENDGRID_API_KEY', re: /(?<![A-Za-z0-9_-])SG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/, domains: ['api.sendgrid.com'] },
  { name: 'AWS_ACCESS_KEY_ID', re: /(?<![A-Za-z0-9_-])(?:AKIA|ASIA)[A-Z0-9]{16}\b/, domains: ['amazonaws.com'] },
  { name: 'ACCESS_TOKEN', re: /(?<![A-Za-z0-9_-])eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/, domains: [] },
  { name: 'DATABASE_URL', re: /(?<![A-Za-z0-9+.-])(?!https?:)[a-z][a-z0-9+.-]*:\/\/[^\s/:@"'`]*:[^\s/@"'`]+@[^\s"'`<>]+/i, domains: [] },
  { name: 'SERVICE_URL', re: /(?<![A-Za-z0-9+.-])https?:\/\/[^\s/:@"'`]*:[^\s/@"'`]+@[^\s"'`<>]+/i, domains: [] },
  { name: 'PRIVATE_KEY', re: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----[\s\S]+?-----END [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----/, domains: [] },
];

/** A line of an .env file, or a shell's export: its name in capitals, then the value, perhaps in quotes. */
const LINE = /^[ \t]*(?:export[ \t]+)?([A-Z][A-Z0-9_]{1,63})=(?:"([^"\n]*)"|'([^'\n]*)'|([^\s"'#]+))[ \t]*(?=\r?$)/gm;
const SECRET_WORD = /(?:^|_)(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD|PASS|PWD|CREDENTIALS?|DSN|PAT)(?:_|$)/;
/** Built into the pages everyone downloads: no secrets. */
const PUBLIC = /^(?:VITE|NEXT_PUBLIC|NUXT_PUBLIC|PUBLIC|REACT_APP|EXPO_PUBLIC|GATSBY|VUE_APP)_|(?:^|_)(?:PUBLIC|PUBLISHABLE)_KEY$/;

/** A stand-in from a guide or an example, not a key. */
function placeholder(v: string): boolean {
  if (/x{5,}|\*{3,}|\.{3}|…|your|example|placeholder|changeme|redacted|dummy|<|\$\{|\$\(|process\.env|os\.environ/i.test(v)) return true;
  return new Set(v.slice(-20)).size < 5;
}

/** Every such key has digits in it; words joined by hyphens do not. An address may hold a password of letters only. */
const keyLike = (k: Kind, v: string) => k.domains.length === 0 || (v.match(/\d/g) ?? []).length >= 2;

/** An address with a password that is only a guide's, or this computer's own. */
const plainAddress = (v: string) => /:(?:password|passwd|pass|secret|postgres|root|admin|user|test)@|@(?:localhost|127\.0\.0\.1|\[::1\]|db|host)(?:[:/]|$)/i.test(v);

export interface FoundKey {
  /** Where it is in the text: with its NAME= when it has one. */
  start: number;
  end: number;
  value: string;
  /** A name for it: as pasted, or as such a key is usually called. */
  name: string;
  domains: string[];
}

const kindOf = (v: string) => KINDS.find((k) => keyLike(k, v) && new RegExp(`^(?:${k.re.source})$`, k.re.flags).test(v));

/** The keys in a text, first to last. */
export function keysIn(text: string): FoundKey[] {
  const out: FoundKey[] = [];
  const free = (start: number, end: number) => !out.some((k) => start < k.end && end > k.start);
  for (const m of text.matchAll(LINE)) {
    const [name, value] = [m[1], m[2] ?? m[3] ?? m[4] ?? ''];
    if (PUBLIC.test(name) || value.length < 8 || placeholder(value) || plainAddress(value)) continue;
    const kind = kindOf(value);
    // A name that says so is enough for a value that looks like one: not a word, a path or a call.
    if (!kind && (!SECRET_WORD.test(name) || !(/\d/.test(value) || /[^A-Za-z0-9._/-]/.test(value) || value.length >= 20) || /[()]|^[~./]/.test(value))) continue;
    const start = m.index + m[0].length - m[0].trimStart().length;
    out.push({ start, end: m.index + m[0].trimEnd().length, value, name, domains: kind?.domains ?? [] });
  }
  for (const k of KINDS) {
    for (const m of text.matchAll(new RegExp(k.re.source, `${k.re.flags}g`))) {
      if (!free(m.index, m.index + m[0].length) || !keyLike(k, m[0]) || placeholder(m[0]) || plainAddress(m[0])) continue;
      // A value left where it is on purpose: a public name in front of it.
      const before = /([A-Z][A-Z0-9_]*)\s*=\s*["']?$/.exec(text.slice(Math.max(0, m.index - 80), m.index));
      if (before && PUBLIC.test(before[1])) continue;
      out.push({ start: m.index, end: m.index + m[0].length, value: m[0], name: k.name, domains: k.domains });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

// ---- how a message names one ---------------------------------------------------------------------------------------

/** What stands in the text for a key: the agent reads it, and uses the key by its name. */
export const keyMark = (name: string, saved: boolean) => (saved ? `[${name}, in the vault]` : `[${name}, not saved yet]`);
const WAITING = /\[([A-Z][A-Z0-9_]{1,63}), not saved yet\]/g;

/** The names of the keys a text still waits for. */
export const keysWaiting = (text: string): string[] => [...text.matchAll(WAITING)].map((m) => m[1]);
