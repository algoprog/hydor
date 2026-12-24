// What a session is doing right now, as one of a fixed list of kinds worked out from its running step (no model, no
// tokens, never stale), with a few of the agent's own words as detail. The sidebar shows it as "Testing · npm test · 2m".
// Pure: the server works it out from a session's live steps (server/doing/), the page words it (web/src/lib/activity.ts).
import { checkKindOf } from './checks.ts';
import type { ApprovalRequest, ToolInfo } from './types.ts';

export type DoingKind =
  | 'thinking'
  | 'writing'
  | 'reading'
  | 'searching-code'
  | 'editing'
  | 'running'
  | 'testing'
  | 'checking'
  | 'building'
  | 'installing'
  | 'shipping'
  | 'web-search'
  | 'reading-pages'
  | 'reading-papers'
  | 'browser'
  | 'delegating'
  | 'waiting'
  | 'tool';

export const DOING_KINDS: readonly DoingKind[] = [
  'thinking',
  'writing',
  'reading',
  'searching-code',
  'editing',
  'running',
  'testing',
  'checking',
  'building',
  'installing',
  'shipping',
  'web-search',
  'reading-pages',
  'reading-papers',
  'browser',
  'delegating',
  'waiting',
  'tool',
];

export interface Doing {
  kind: DoingKind;
  detail?: string;
  /** When it began doing this (ms since 1970). */
  since: number;
}

const DOING_WORDS: Record<string, string> = {
  thinking: 'thinking',
  writing: 'writing its reply',
  reading: 'reading',
  'searching-code': 'searching the code',
  editing: 'editing',
  running: 'running',
  testing: 'testing',
  checking: 'checking',
  building: 'building',
  installing: 'installing',
  shipping: 'shipping',
  'web-search': 'searching the web',
  'reading-pages': 'reading pages',
  'reading-papers': 'reading papers',
  browser: 'using the browser',
  delegating: 'working with subagents',
  waiting: 'waiting',
  tool: 'using a tool',
};

/** What a session is doing now, in the words sessions_at_work and the mark under a message to another session use. */
export function doingWords(d: Pick<Doing, 'kind' | 'detail'> | undefined): string | undefined {
  if (!d) return undefined;
  const w = DOING_WORDS[d.kind] ?? d.kind;
  return d.detail ? `${w}: ${d.detail.slice(0, 80)}` : w;
}

/** Why a waiting session needs you, in a word and a few words more. */
export type NeedKind = 'approve' | 'answer' | 'plan' | 'form' | 'sign-in' | 'spending' | 'memory' | 'setup';
export interface Need {
  kind: NeedKind;
  detail?: string;
}

/** Something that may be wrong with a running turn: a command that went quiet, or one that keeps failing. */
export interface DoingAlert {
  kind: 'quiet' | 'retrying';
  /** The command, shortened. */
  detail: string;
  /** retrying: how many times it has failed in a row in this turn. */
  count?: number;
  /** retrying: it is running again now (else its last run failed). */
  running?: boolean;
  /** quiet: when its output last grew; retrying: when it last failed. */
  since: number;
}

/** The step of a session's plan it is working on, for the row's hover. */
export interface DoingStep {
  n: number;
  of: number;
  text: string;
}

/** Jobs and runs a session has going: how many run and wait, how far the one that ends last is, and a run's metric. */
export interface SessionWork {
  running: number;
  queued: number;
  /** Some of them are runs of Experiments (not only jobs). */
  runs: boolean;
  /** How far the one that ends last is, a whole percent, when it says. */
  pct?: number;
  /** When it should end (ms since 1970). */
  endsAt?: number;
  /** Its step, as the job printed it ("step 1200/5000"), when no percent is known better. */
  text?: string;
  metric?: { name: string; value: number; trend?: 'up' | 'down' };
}

// ---- words -------------------------------------------------------------------------------------------------------

const clean = (s: string) => s.replace(/\s+/g, ' ').trim();

/** The first line of a text, its spaces collapsed, cut at `max` characters with an ellipsis. */
export function shorten(text: string | undefined | null, max = 60): string {
  const first = (text ?? '').split('\n').find((l) => l.trim()) ?? '';
  const t = clean(first);
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

export const baseName = (p: string): string => {
  const t = p.replace(/\\/g, '/').replace(/\/+$/, '');
  return t.slice(t.lastIndexOf('/') + 1) || t;
};

function hostOf(url: string): string | undefined {
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(url) ? url : `https://${url}`);
    return u.hostname.replace(/^www\./, '') || undefined;
  } catch {
    return undefined;
  }
}

const PAPER = /(^|[/.])(arxiv\.org|doi\.org|aclanthology\.org|aclweb\.org|openreview\.net|semanticscholar\.org|biorxiv\.org|medrxiv\.org|pubmed\.ncbi\.nlm\.nih\.gov|dl\.acm\.org|ieeexplore\.ieee\.org|proceedings\.mlr\.press|papers\.nips\.cc|scholar\.google\.com)(\/|$)|\.pdf($|[?#])/i;
export const isPaperAddress = (s: string) => PAPER.test(s);

/** "generate_image" and "browserAct" as words: "generate image", "browser act". */
export function readable(name: string): string {
  return name
    .replace(/^mcp__.+?__/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_\-.]+/g, ' ')
    .trim()
    .toLowerCase();
}

// ---- shell commands ----------------------------------------------------------------------------------------------

/** Removes the bodies of here-documents, which are text, not commands. */
const noHeredocs = (s: string) => s.replace(/(<<-?\s*(['"]?)(\w+)\2)([^\n]*)\n[\s\S]*?\n[ \t]*\3[ \t]*(?=\n|$)/g, '$1$4');

/** A command line's parts, split at && || ; | & and new lines outside quotes and $( ). */
export function splitChain(text: string): string[] {
  const s = noHeredocs(text);
  const out: string[] = [];
  let cur = '';
  let quote = '';
  let depth = 0;
  const cut = () => {
    if (cur.trim()) out.push(cur.trim());
    cur = '';
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      cur += c;
      if (c === '\\' && quote === '"' && i + 1 < s.length) cur += s[++i];
      else if (c === quote) quote = '';
      continue;
    }
    if (c === '\\' && i + 1 < s.length) {
      cur += c + s[++i];
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      quote = c;
      cur += c;
      continue;
    }
    if (c === '$' && s[i + 1] === '(') {
      depth++;
      cur += '$(';
      i++;
      continue;
    }
    if (depth > 0) {
      if (c === ')') depth--;
      cur += c;
      continue;
    }
    if (c === '&' && (s[i - 1] === '>' || s[i - 1] === '<' || s[i + 1] === '>')) {
      cur += c;
      continue;
    }
    if (c === '&' || c === '|' || c === ';' || c === '\n' || c === '(' || c === ')' || c === '{' || c === '}') {
      // && and || and |&: one separator.
      if ((c === '&' || c === '|') && (s[i + 1] === c || (c === '|' && s[i + 1] === '&'))) i++;
      cut();
      continue;
    }
    cur += c;
  }
  cut();
  return out;
}

/** A command part's words, as a shell would give them (quotes taken off; nothing expanded). */
export function shellWords(part: string): string[] {
  const out: string[] = [];
  let cur = '';
  let has = false;
  let quote = '';
  for (let i = 0; i < part.length; i++) {
    const c = part[i];
    if (quote) {
      if (c === quote) quote = '';
      else if (c === '\\' && quote === '"' && i + 1 < part.length) cur += part[++i];
      else cur += c;
      continue;
    }
    if (c === "'" || c === '"') {
      quote = c;
      has = true;
    } else if (c === '\\' && i + 1 < part.length) {
      cur += part[++i];
      has = true;
    } else if (/\s/.test(c)) {
      if (has || cur) out.push(cur);
      cur = '';
      has = false;
    } else {
      cur += c;
      has = true;
    }
  }
  if (has || cur) out.push(cur);
  return out;
}

const ASSIGN = /^[A-Za-z_][A-Za-z0-9_]*=/;
/** Without redirections (2>&1, > file, <<EOF): they are not arguments. */
function noRedirects(words: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < words.length; i++) {
    if (/^\d*[<>]+&?$/.test(words[i])) i++;
    else if (!/^\d*[<>]/.test(words[i])) out.push(words[i]);
  }
  return out;
}
/** Words a command may start with that only run the real one: sudo, time, nohup, env A=b, timeout 5m, nice -n 10, npx… */
function unwrap(words: string[]): string[] {
  let w = noRedirects(words);
  for (let guard = 0; guard < 8 && w.length; guard++) {
    const c = baseName(w[0]);
    if (ASSIGN.test(w[0])) w = w.slice(1);
    else if (c === 'sudo' || c === 'doas') w = w.slice(1 + skipFlags(w.slice(1), ['-u', '-g', '-C', '-p', '-T', '-r', '-h']));
    else if (['time', 'nohup', 'setsid', 'command', 'exec', 'builtin', 'stdbuf', 'unbuffer', 'caffeinate'].includes(c)) w = w.slice(1 + skipFlags(w.slice(1), []));
    else if (c === 'env') w = w.slice(1 + skipFlags(w.slice(1), ['-u', '-C', '-S']));
    else if (c === 'nice' || c === 'ionice') w = w.slice(1 + skipFlags(w.slice(1), ['-n', '-c', '-p']));
    else if (c === 'timeout') {
      const rest = w.slice(1);
      const n = skipFlags(rest, ['-s', '-k']);
      w = rest.slice(n + 1); // the duration
    } else if (c === 'npx' || c === 'bunx') w = w.slice(1 + skipFlags(w.slice(1), ['-p', '--package', '-c']));
    else if ((c === 'pnpm' || c === 'yarn') && (w[1] === 'dlx' || w[1] === 'exec')) w = w.slice(2 + skipFlags(w.slice(2), []));
    else if (c === 'npm' && w[1] === 'exec') w = w.slice(2 + skipFlags(w.slice(2), ['-p', '--package']));
    else if (c === 'uv' && w[1] === 'run') w = w.slice(2 + skipFlags(w.slice(2), ['--with', '-p', '--python']));
    else if (c === 'poetry' && w[1] === 'run') w = w.slice(2);
    else break;
  }
  return w;
}

/** How many leading words are flags, and the values of the ones in `valued`; `--` ends them. */
function skipFlags(w: string[], valued: string[]): number {
  let i = 0;
  while (i < w.length && w[i].startsWith('-') && w[i] !== '-') {
    if (w[i] === '--') return i + 1;
    i += valued.includes(w[i]) ? 2 : 1;
  }
  return Math.min(i, w.length);
}

interface Hit {
  kind: DoingKind;
  rank: number;
  detail?: string;
}
const RANK: Partial<Record<DoingKind, number>> = { shipping: 8, testing: 7, checking: 6, building: 5, installing: 4, waiting: 2, 'searching-code': 1, reading: 1, running: 0 };
const STRONG = 8;
const WEAK = 3;
const hit = (kind: DoingKind, detail?: string, rank = RANK[kind] ?? 0): Hit => ({ kind, rank, detail });

const SHIPPING_WORDS = new Set(['deploy', 'publish', 'ship', 'release']);
const CHECK_WORDS = new Set(['typecheck', 'tsc', 'types', 'type', 'lint', 'eslint', 'format', 'fmt', 'prettier', 'ruff', 'mypy', 'pyright', 'flake8', 'clippy', 'stylelint', 'biome']);
const TEST_WORDS = new Set(['test', 'tests', 'selftest', 'e2e', 'vitest', 'jest', 'pytest', 'spec', 'specs', 'unit']);
const BUILD_WORDS = new Set(['build', 'compile', 'bundle', 'dist', 'package']);
const INSTALL_WORDS = new Set(['install']);

/** What a script or an npm script is called says what it does: build-server.mjs, test:unit, typecheck, deploy.sh. */
function byName(name: string): Hit | null {
  const base = name.replace(/\.(m|c)?[jt]sx?$|\.sh$|\.py$|\.rb$|\.ps1$/i, '');
  const words = base
    .split(/[-_:./\s]+/)
    .filter(Boolean)
    .map((x) => x.toLowerCase());
  if (!words.length) return null;
  const has = (set: Set<string>) => words.some((x) => set.has(x));
  if (has(SHIPPING_WORDS) && !has(TEST_WORDS)) return hit('shipping', undefined, STRONG);
  if (has(TEST_WORDS) || (words[0] === 'test' && words.length >= 1) || /^tests?$|^test_/.test(words.join('_'))) return hit('testing');
  if (has(CHECK_WORDS)) return hit('checking');
  if (words.length === 1 && words[0] === 'check') return hit('testing');
  if (words[0] === 'check') return hit('testing');
  if (has(BUILD_WORDS)) return hit('building');
  if (has(INSTALL_WORDS)) return hit('installing');
  return null;
}

const SCRIPT_RUNNERS = new Set(['node', 'tsx', 'ts-node', 'bun', 'deno', 'python', 'python3', 'python3.11', 'python3.12', 'python3.13', 'bash', 'sh', 'zsh', 'ruby', 'perl', 'php']);
const NODE_VALUED = ['-r', '--require', '--import', '--loader', '--experimental-loader', '--env-file', '-C', '--conditions', '--max-old-space-size'];

/** The classification of one command part's words (already without env assignments and wrappers). */
function classifyWords(w: string[], depth = 0): Hit | null {
  if (!w.length) return null;
  const cmd = baseName(w[0]);
  const rest = w.slice(1);
  const joined = w.join(' ');
  const sub = rest.find((x) => !x.startsWith('-')); // the first plain word: a subcommand
  const subIdx = rest.findIndex((x) => !x.startsWith('-'));
  const after = (n = 1) => rest.slice(subIdx + n);
  const hasFlag = (...f: string[]) => rest.some((x) => f.includes(x) || f.some((y) => x.startsWith(`${y}=`)));

  if (cmd === 'cd' || cmd === 'pushd' || cmd === 'popd' || cmd === 'export' || cmd === 'set' || cmd === 'unset' || cmd === 'source' || cmd === 'true' || cmd === 'false' || cmd === ':') return null;
  if (cmd === 'echo' || cmd === 'printf') return hit('running');

  // A shell given a command line: what it runs is what this does.
  if ((cmd === 'bash' || cmd === 'sh' || cmd === 'zsh') && depth < 3) {
    const i = rest.findIndex((x) => /^-[a-z]*c[a-z]*$/.test(x));
    if (i >= 0 && rest[i + 1] !== undefined) return classifyChain(rest[i + 1], depth + 1);
  }

  if (cmd === 'job') {
    if (sub === 'wait') return hit('waiting');
    if (sub === 'run') {
      const args = after();
      const dd = args.indexOf('--');
      const nameAt = args.findIndex((x) => x === '--name' || x.startsWith('--name='));
      const name = nameAt < 0 ? undefined : args[nameAt] === '--name' ? args[nameAt + 1] : args[nameAt].slice(7);
      const inner = dd >= 0 ? classifyChain(args.slice(dd + 1).map(quoteIfNeeded).join(' '), depth + 1) : null;
      const h = inner ?? hit('running');
      return { ...h, detail: name ? clean(name) : h.detail };
    }
    return hit('running');
  }
  if (cmd === 'waitfor' || cmd === 'sleep' || cmd === 'wait') return hit('waiting');

  // ---- shipping, strong
  if (cmd === 'git') {
    const g = gitSub(rest);
    if (g.sub === 'push') return hit('shipping', undefined, STRONG);
    if (g.sub === 'commit' || g.sub === 'tag' || g.sub === 'merge' || g.sub === 'cherry-pick' || g.sub === 'rebase') return hit('shipping', undefined, WEAK);
    if (g.sub === 'grep') return hit('searching-code', patternOf(g.args));
    return hit('running');
  }
  if (cmd === 'gh') return sub === 'pr' || sub === 'release' ? hit('shipping', undefined, STRONG) : hit('running');
  if (cmd === 'rsync') return hit('shipping', undefined, STRONG);
  if (cmd === 'systemctl' || cmd === 'service') return /\b(restart|start|reload|try-restart)\b/.test(joined) ? hit('shipping', undefined, STRONG) : hit('running');
  if (cmd === 'docker' || cmd === 'podman') {
    if (sub === 'push') return hit('shipping', undefined, STRONG);
    if (sub === 'build' || sub === 'buildx') return hit('building');
    if (sub === 'compose') return after().includes('build') ? hit('building') : hit('running');
    if (sub === 'pull') return hit('installing');
    return hit('running');
  }
  if (cmd === 'docker-compose') return rest.includes('build') ? hit('building') : hit('running');
  if (['vercel', 'netlify', 'wrangler', 'fly', 'flyctl', 'heroku', 'firebase', 'kubectl', 'helm', 'terraform', 'cdk', 'sam', 'serverless'].includes(cmd) && /\b(deploy|apply|publish|release|upgrade|push)\b/.test(joined)) return hit('shipping', undefined, STRONG);
  if ((cmd === 'twine' && sub === 'upload') || (cmd === 'cargo' && sub === 'publish') || (cmd === 'poetry' && sub === 'publish') || (cmd === 'uv' && sub === 'publish')) return hit('shipping', undefined, STRONG);

  // ---- package managers
  if (cmd === 'npm' || cmd === 'pnpm' || cmd === 'yarn' || cmd === 'bun') {
    if (!sub) return cmd === 'yarn' ? hit('installing') : hit('running');
    if (sub === 'publish') return hit('shipping', undefined, STRONG);
    if (sub === 'test' || sub === 't' || sub === 'tst') return hit('testing');
    if (sub === 'ci' || sub === 'install' || sub === 'i' || sub === 'add' || sub === 'update' || sub === 'upgrade' || sub === 'rebuild') return hit('installing');
    if (sub === 'run' || sub === 'run-script') {
      const script = after()[0];
      const h = script ? byName(script) : null;
      return h ?? hit('running');
    }
    if (cmd !== 'npm') {
      const h = byName(sub);
      if (h) return h;
    }
    return hit('running');
  }
  if (cmd === 'pip' || cmd === 'pip3' || cmd === 'pipx') return sub === 'install' ? hit('installing') : hit('running');
  if (cmd === 'uv') {
    if (sub === 'pip') return after()[0] === 'install' || after()[0] === 'sync' ? hit('installing') : hit('running');
    return sub === 'sync' || sub === 'add' || sub === 'install' ? hit('installing') : sub === 'build' ? hit('building') : hit('running');
  }
  if (cmd === 'poetry') return sub === 'install' || sub === 'add' ? hit('installing') : sub === 'build' ? hit('building') : hit('running');
  if (cmd === 'conda' || cmd === 'mamba' || cmd === 'micromamba') return sub === 'install' || sub === 'create' ? hit('installing') : hit('running');
  if (cmd === 'apt' || cmd === 'apt-get' || cmd === 'brew' || cmd === 'dnf' || cmd === 'yum' || cmd === 'pacman' || cmd === 'apk' || cmd === 'choco' || cmd === 'winget') return sub === 'install' || sub === 'add' || sub === 'upgrade' || sub === '-S' ? hit('installing') : hit('running');
  if (cmd === 'cargo') {
    if (sub === 'test' || sub === 'nextest' || sub === 'bench') return hit('testing');
    if (sub === 'clippy' || sub === 'check' || sub === 'fmt') return hit('checking');
    if (sub === 'build' || sub === 'b') return hit('building');
    if (sub === 'install' || sub === 'add' || sub === 'fetch') return hit('installing');
    return hit('running');
  }
  if (cmd === 'go') return sub === 'test' ? hit('testing') : sub === 'vet' ? hit('checking') : sub === 'build' ? hit('building') : sub === 'install' || sub === 'get' || sub === 'mod' ? hit('installing') : hit('running');
  if (cmd === 'mvn' || cmd === 'mvnw' || cmd === 'gradle' || cmd === 'gradlew') {
    const goals = rest.filter((x) => !x.startsWith('-'));
    if (goals.some((x) => /(^|:)(test|verify|check)$|^(it|integrationTest)$/.test(x))) return hit('testing');
    if (goals.some((x) => /(^|:)(build|package|compile|assemble|install|jar|war|classes)$/.test(x))) return hit('building');
    return hit('running');
  }
  if (cmd === 'dotnet') return sub === 'test' ? hit('testing') : sub === 'build' || sub === 'publish' ? (sub === 'publish' ? hit('shipping', undefined, STRONG) : hit('building')) : sub === 'restore' ? hit('installing') : hit('running');
  if (cmd === 'make' || cmd === 'gmake' || cmd === 'ninja') {
    const targets = rest.filter((x) => !x.startsWith('-') && !x.includes('='));
    if (targets.some((x) => /^(test|tests|check|distcheck)$/.test(x))) return hit('testing');
    if (targets.some((x) => /^(lint|typecheck)$/.test(x))) return hit('checking');
    if (targets.some((x) => /^(deploy|publish|release)/.test(x))) return hit('shipping', undefined, STRONG);
    if (targets.some((x) => /^install$/.test(x))) return hit('installing');
    return hit('building');
  }
  if (cmd === 'cmake') return hasFlag('--build') ? hit('building') : hit('running');
  if (cmd === 'ctest') return hit('testing');
  if (cmd === 'tox' || cmd === 'nox' || cmd === 'pytest' || cmd === 'py.test' || cmd === 'vitest' || cmd === 'jest' || cmd === 'mocha' || cmd === 'rspec' || cmd === 'phpunit' || cmd === 'ava' || cmd === 'karma' || cmd === 'bats') return hit('testing');
  if (cmd === 'playwright') return sub === 'test' ? hit('testing') : sub === 'install' ? hit('installing') : hit('running');
  if (cmd === 'cypress') return sub === 'run' ? hit('testing') : hit('running');
  if (cmd === 'bundle' || cmd === 'gem') return sub === 'install' || sub === 'update' ? hit('installing') : sub === 'exec' && /\b(rspec|rake test|minitest)\b/.test(joined) ? hit('testing') : hit('running');
  if (cmd === 'composer') return sub === 'install' || sub === 'require' || sub === 'update' ? hit('installing') : hit('running');
  if (cmd === 'rake') return sub === 'test' || sub === 'spec' ? hit('testing') : hit('running');

  // ---- checkers
  if (cmd === 'tsc' || cmd === 'vue-tsc' || cmd === 'tsgo') return hasFlag('--noEmit') ? hit('checking') : hasFlag('--version', '-v', '--help', '-h') ? hit('running') : hit('building');
  if (['eslint', 'ruff', 'mypy', 'pyright', 'flake8', 'pylint', 'clippy-driver', 'golangci-lint', 'shellcheck', 'stylelint', 'biome', 'oxlint', 'rubocop', 'hadolint', 'pyflakes', 'bandit', 'ty'].includes(cmd)) return hit('checking');
  if (cmd === 'prettier' || cmd === 'black' || cmd === 'isort') return hasFlag('--check', '--list-different', '-l', '--diff') ? hit('checking') : hit('running');

  // ---- builders
  if (['vite', 'next', 'nuxt', 'astro', 'svelte-kit', 'tauri', 'electron-builder', 'ng', 'remix', 'turbo', 'nx', 'parcel', 'rollup', 'swc', 'tsup', 'unbuild', 'gatsby', 'expo', 'eas', 'pyinstaller'].includes(cmd)) return sub === 'build' || sub === 'export' || cmd === 'rollup' || cmd === 'tsup' || cmd === 'parcel' || cmd === 'swc' || cmd === 'electron-builder' || cmd === 'pyinstaller' ? hit('building') : sub === 'test' ? hit('testing') : sub === 'lint' ? hit('checking') : hit('running');
  if (cmd === 'webpack' || cmd === 'esbuild' || cmd === 'gcc' || cmd === 'g++' || cmd === 'clang' || cmd === 'clang++' || cmd === 'rustc' || cmd === 'javac' || cmd === 'xcodebuild' || cmd === 'msbuild' || cmd === 'latexmk' || cmd === 'pdflatex' || cmd === 'xelatex' || cmd === 'lualatex' || cmd === 'sphinx-build' || cmd === 'mkdocs' || cmd === 'hugo' || cmd === 'jekyll') {
    if (cmd === 'mkdocs' || cmd === 'jekyll' || cmd === 'hugo') return sub === 'build' || (cmd === 'hugo' && !sub) ? hit('building') : hit('running');
    if (cmd === 'xcodebuild' && rest.includes('test')) return hit('testing');
    return hit('building');
  }

  // ---- reading and searching code from the shell
  if (['grep', 'egrep', 'fgrep', 'rg', 'ag', 'ack', 'ugrep', 'ug', 'sym'].includes(cmd)) return hit('searching-code', patternOf(rest));
  if (cmd === 'find' || cmd === 'fd' || cmd === 'fdfind' || cmd === 'locate') return hit('searching-code', patternOf(rest));
  if (['cat', 'head', 'tail', 'less', 'more', 'bat', 'nl'].includes(cmd)) {
    const f = rest.filter((x) => !x.startsWith('-') && !/^\d+$/.test(x)).pop();
    return f ? hit('reading', baseName(f)) : hit('running');
  }
  if (cmd === 'sed' && hasFlag('-n')) {
    const f = rest.filter((x) => !x.startsWith('-')).slice(1).pop();
    return f ? hit('reading', baseName(f)) : hit('running');
  }

  // ---- interpreters: the script's own name says what it does
  if (SCRIPT_RUNNERS.has(cmd) || /^python3?(\.\d+)?$/.test(cmd)) {
    if (cmd.startsWith('python') && (rest[0] === '-m' || rest.find((x) => x === '-m'))) {
      const mod = rest[rest.indexOf('-m') + 1] ?? '';
      if (/^(pytest|unittest|nose2?|tox|nox|doctest)$/.test(mod)) return hit('testing');
      if (/^(mypy|ruff|flake8|pyright|pylint|black|isort)$/.test(mod)) return mod === 'black' || mod === 'isort' ? (rest.includes('--check') ? hit('checking') : hit('running')) : hit('checking');
      if (mod === 'pip') return rest[rest.indexOf('-m') + 2] === 'install' ? hit('installing') : hit('running');
      if (mod === 'build') return hit('building');
      if (mod === 'uv') return hit('running');
      return hit('running');
    }
    if (rest.some((x) => x === '-e' || x === '-p' || x === '-c' || x === '--eval')) return hit('running');
    let i = 0;
    while (i < rest.length && rest[i].startsWith('-') && rest[i] !== '-') i += NODE_VALUED.includes(rest[i]) ? 2 : 1;
    const script = rest[i];
    if (script) {
      const h = byName(baseName(script));
      if (h) return h;
    }
    return hit('running');
  }

  // ---- a script by its path
  if (w[0].includes('/') || w[0].startsWith('./')) {
    const h = byName(baseName(w[0]));
    if (h) return h;
  }
  return hit('running');
}

const quoteIfNeeded = (x: string) => (/[\s"'&|;<>()$`]/.test(x) || x === '' ? `'${x.replace(/'/g, `'\\''`)}'` : x);

/** git's subcommand (after -C dir, -c k=v and other leading flags) and what follows it. */
function gitSub(rest: string[]): { sub?: string; args: string[] } {
  let i = 0;
  while (i < rest.length && rest[i].startsWith('-')) i += ['-C', '-c', '--git-dir', '--work-tree', '--namespace'].includes(rest[i]) ? 2 : 1;
  return { sub: rest[i], args: rest.slice(i + 1) };
}

/** The pattern a search looks for: its first plain word, quoted ("needle"). */
function patternOf(args: string[]): string | undefined {
  const skipValued = ['-e', '-f', '-g', '-t', '-T', '--glob', '--type', '-A', '-B', '-C', '-m', '--max-count', '-name', '-iname', '-path', '-type', '-maxdepth', '-mindepth', '-newer', '-size'];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '-e' || a === '--regexp') return args[i + 1] ? quote(args[i + 1]) : undefined;
    if (['-name', '-iname', '-path'].includes(a)) return args[i + 1] ? quote(args[i + 1]) : undefined;
    if (a.startsWith('-')) {
      if (skipValued.includes(a)) i++;
      continue;
    }
    return quote(a);
  }
  return undefined;
}
const quote = (s: string) => `"${shorten(s, 50)}"`;

/** What a whole command line does: its parts are looked at all, and the most telling one wins. */
function classifyChain(text: string, depth = 0): Hit | null {
  let best: Hit | null = null;
  const parts = splitChain(text);
  for (const part of parts) {
    const h = classifyWords(unwrap(shellWords(part)), depth);
    if (h && (!best || h.rank > best.rank)) best = h;
  }
  // Several searches or reads in one line are plainly running a pipeline, not one search.
  return best;
}

/** The text of a command as the app shows it, without the variables set in front of it and a `cd x &&` before it. */
export function commandText(text: string): string {
  let t = text.trim();
  for (let guard = 0; guard < 6; guard++) {
    const m = /^(?:cd\s+(?:"[^"]*"|'[^']*'|[^\s;&|]+)\s*(?:&&|;)\s*)|^(?:[A-Za-z_][A-Za-z0-9_]*=(?:"[^"]*"|'[^']*'|[^\s]*)\s+)/.exec(t);
    if (!m) break;
    t = t.slice(m[0].length).trimStart();
  }
  return t;
}

/** The kind of a shell command line, and a few words on it (the agent's own `label` when it gave one). */
export function doingOfCommand(text: string, label?: string): { kind: DoingKind; detail?: string } {
  const h = classifyChain(text);
  const own = label ? shorten(label, 80) : '';
  const detail = h?.detail ?? (own || shorten(commandText(text), 60));
  // A job's own name is the best words for it; otherwise the agent's description; else the command.
  // A command the checks know (shared/checks.ts, whose results show on its row) is never only "Running" here.
  const kind = h?.kind ?? 'running';
  return { kind: kind === 'running' ? (CHECK_DOING[checkKindOf(text) ?? ''] ?? kind) : kind, ...(detail ? { detail } : {}) };
}

const CHECK_DOING: Record<string, DoingKind> = { tests: 'testing', types: 'checking', lint: 'checking', build: 'building' };

/** The command with its spaces and quotes made alike, to tell whether the agent runs the same one again. */
export function commandKey(text: string): string {
  return clean(commandText(text)).slice(0, 300);
}

// ---- steps -------------------------------------------------------------------------------------------------------

const APP_SERVER = /^(?:mcp__(?:hydor|naget-agent|naget_agent)__)?(.+)$/;

function inputOf(t: ToolInfo): Record<string, unknown> {
  return t.input && typeof t.input === 'object' && !Array.isArray(t.input) ? (t.input as Record<string, unknown>) : {};
}
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const pick = (o: Record<string, unknown>, ...keys: string[]) => {
  for (const k of keys) if (str(o[k]).trim()) return str(o[k]).trim();
  return '';
};

/** A step's command text: its `command` (Codex may give a list of words) or its title. */
export function commandOf(t: ToolInfo): string {
  const c = inputOf(t).command;
  if (typeof c === 'string' && c.trim()) return c;
  if (Array.isArray(c) && c.every((x) => typeof x === 'string')) {
    const words = c as string[];
    // ["bash", "-lc", "npm test"]: the line itself.
    return words.length === 3 && /^-[a-z]*c[a-z]*$/.test(words[1]) ? words[2] : words.map(quoteIfNeeded).join(' ');
  }
  return t.title;
}

/** What kind of work a step is, with a few words on it. */
export function doingOfTool(t: ToolInfo): { kind: DoingKind; detail?: string } {
  const input = inputOf(t);
  const short = APP_SERVER.exec(t.name)?.[1] ?? t.name;
  const isMcp = t.name.startsWith('mcp__');
  const appTool = !isMcp || /^mcp__(hydor|naget-agent|naget_agent)__/.test(t.name);
  const of = (kind: DoingKind, detail?: string) => (detail ? { kind, detail: shorten(detail, 80) } : { kind });

  if (short === 'web_search' || short === 'WebSearch') return of('web-search', pick(input, 'query', 'q') || t.title);
  if (short === 'WebFetch' || short === 'read_page' || short === 'read_document' || short === 'fetch') {
    const address = pick(input, 'url', 'path', 'file', 'address') || t.title;
    const isUrl = /^[a-z][a-z0-9+.-]*:\/\//i.test(address) || /^[\w-]+(\.[\w-]+)+(\/|$)/.test(address);
    if (isPaperAddress(address)) return of('reading-papers', isUrl ? hostOf(address) : baseName(address));
    return of('reading-pages', isUrl ? hostOf(address) : baseName(address) || t.title);
  }
  if (short.startsWith('browser_') || short === 'browser') {
    const url = pick(input, 'url', 'address', 'site');
    return of('browser', (url && hostOf(url)) || undefined);
  }
  if (short === 'start_child_session') return of('delegating', pick(input, 'title', 'name', 'task', 'prompt') || t.title);
  if (appTool && short.startsWith('save_')) return of('writing', pick(input, 'title', 'name') || t.title || readable(short));
  if ((short === 'Agent' || short === 'Task') && t.category === 'task') return of('delegating', t.subagent?.title || pick(input, 'description') || t.title);

  switch (t.category) {
    case 'command': {
      if (t.name === 'BashOutput' || t.name === 'TaskOutput') return of('waiting', t.title);
      if (t.name === 'KillShell' || t.name === 'TaskStop' || t.name === 'write_stdin') return of('running', t.title);
      return doingOfCommand(commandOf(t), t.label);
    }
    case 'edit': {
      const files = t.files ?? [];
      if (files.length > 1) return { kind: 'editing', detail: `${files.length} files` };
      const one = files[0]?.path ?? t.title;
      const n = /^(\d+) files?$/.exec(one);
      return n ? { kind: 'editing', detail: `${n[1]} files` } : of('editing', baseName(one));
    }
    case 'read':
      return of('reading', baseName(t.title));
    case 'search':
      return of('searching-code', t.title ? `"${shorten(t.title, 50)}"` : undefined);
    case 'web': {
      if (/^https?:\/\//i.test(t.title)) return isPaperAddress(t.title) ? of('reading-papers', hostOf(t.title)) : of('reading-pages', hostOf(t.title));
      return of('web-search', t.title);
    }
    case 'task':
      return of('delegating', t.subagent?.title || t.title);
    case 'message':
      return of('delegating', t.subtitle ?? t.title);
    case 'todo':
      return { kind: 'thinking' };
    case 'question':
    case 'plan':
      return { kind: 'waiting' };
    case 'mcp':
      return of('tool', readable(short));
    default:
      return of('tool', readable(short === t.name ? (t.title && !/\s/.test(t.name) ? t.name : t.name) : short));
  }
}

// ---- what a card asks ----------------------------------------------------------------------------------------------

/** The part of an ApprovalRequest that tells apart what a card asks (a card of the app's own may carry less). */
export type CardLike = Pick<ApprovalRequest, 'kind' | 'title'> & Partial<Pick<ApprovalRequest, 'detail' | 'say' | 'questions' | 'form' | 'signature' | 'choose' | 'kinds' | 'from' | 'app'>>;

/** The command of a command card: its detail, without the agent's own "# description" line at the top. */
const commandOfCard = (a: CardLike) => (a.detail ?? '').split('\n').find((l) => l.trim() && !l.trim().startsWith('#')) ?? a.title;

/** Why a card needs you: the kind of it and a few words. `tool` is the step the card belongs to, when it does. */
export function needOfCard(a: CardLike, tool?: { name: string; input?: unknown; title?: string }): Need {
  if (a.kind === 'plan') return { kind: 'plan' };
  if (a.kind === 'question' || (a.questions?.length && !a.form)) return { kind: 'answer', detail: shorten(a.questions?.[0]?.question || a.title, 60) };
  const toolName = tool ? (APP_SERVER.exec(tool.name)?.[1] ?? tool.name) : '';
  if (toolName === 'browser_ask_user' || /browser_ask_user/.test(a.title)) {
    const url = pick(inputOf({ input: tool?.input } as ToolInfo), 'url', 'site') || (/https?:\/\/\S+/.exec(`${a.detail ?? ''} ${a.title}`)?.[0] ?? '');
    const host = url ? hostOf(url) : undefined;
    return { kind: 'sign-in', ...(host ? { detail: host } : {}) };
  }
  if (a.form || a.signature || a.choose || a.kinds || a.app || a.kind === 'other') return { kind: 'form', detail: shorten(a.title, 60) };
  if (a.kind === 'file') return { kind: 'approve', detail: baseName(shorten((a.detail ?? '').split('\n')[0] || a.title, 120)) };
  if (a.kind === 'command') return { kind: 'approve', detail: shorten(commandText(commandOfCard(a)), 60) };
  return { kind: 'approve', detail: shorten(a.say || a.title, 60) };
}

// ---- work: runs and jobs ---------------------------------------------------------------------------------------

const GOOD = /val|eval|test|ndcg|mrr|map|acc|f1|bleu|rouge|recall|precision|auc|score/i;
const LOSS = /loss/i;

/** The metric of a run to show: the one its experiment or evaluation names, else a validation-like one, else a loss, else the first. */
export function pickMetric(last: Record<string, number> | undefined, named?: string): { name: string; value: number } | undefined {
  if (!last) return undefined;
  const keys = Object.keys(last).filter((k) => Number.isFinite(last[k]));
  if (!keys.length) return undefined;
  const name = (named && keys.includes(named) ? named : undefined) ?? keys.find((k) => GOOD.test(k)) ?? keys.find((k) => LOSS.test(k)) ?? keys[0];
  return { name, value: last[name] };
}
