// What a command that checks the work said, read from what it ran and printed, at no cost in tokens: did the tests pass,
// is the type check clean, did the build work. `checkKindOf` says whether a command is one of the four kinds of check
// (chained and env-prefixed commands too); `readCheck` reads its output (node:test and TAP, Hydor's own `npm run check`
// and `npm test`, vitest, jest, pytest, cargo, go, tsc, eslint, ruff, mypy, pyright, clippy, vite, webpack…) into counts and
// the names of what failed, each with the line of the output it is on. A command whose output no parser knows reads by its
// exit code. Only counts that were read are claimed: output that was cut (its start and end are kept, the middle is not)
// gives the counts the part that is there gives, and no more.

export type CheckKind = 'tests' | 'types' | 'lint' | 'build';

export interface CheckResult {
  kind: CheckKind;
  ok: boolean;
  passed?: number;
  failed?: number;
  skipped?: number;
  /** Type, lint or build errors (also those that kept tests from running). */
  errors?: number;
  /** What failed, in the order the output has it; `line` is its line index in the output (ANSI colours taken out). */
  failures?: { name: string; line: number }[];
}

/** The most failures kept: the output itself has the rest. */
const MAX_FAILURES = 50;

// ---- which command is a check -----------------------------------------------------------------------------------------

type Word = string;

/** A shell command split into its simple commands (`&&`, `||`, `;`, `|`, newlines and brackets separate them), with quotes taken out of the words. */
function commandsOf(command: string): Word[][] {
  const out: Word[][] = [];
  let cur: Word[] = [];
  let word = '';
  let has = false;
  let q: '"' | "'" | null = null;
  const endWord = () => {
    if (has) cur.push(word);
    word = '';
    has = false;
  };
  const endCommand = () => {
    endWord();
    if (cur.length) out.push(cur);
    cur = [];
  };
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (q) {
      if (c === q) q = null;
      else if (c === '\\' && q === '"' && i + 1 < command.length) word += command[++i];
      else word += c;
      continue;
    }
    if (c === '"' || c === "'") {
      q = c;
      has = true;
    } else if (c === '\\' && i + 1 < command.length) {
      word += command[++i];
      has = true;
    } else if (c === ' ' || c === '\t' || c === '\r') endWord();
    else if (c === '\n' || c === ';' || c === '(' || c === ')') endCommand();
    else if (c === '|') {
      // `||` ends a command; `|` ends the one before it (the one after reads its output).
      if (command[i + 1] === '|') i++;
      endCommand();
    } else if (c === '&') {
      if (command[i + 1] === '&') {
        i++;
        endCommand();
      } else if (command[i - 1] === '>' || command[i + 1] === '>') {
        word += c;
        has = true;
      } else endCommand();
    } else {
      word += c;
      has = true;
    }
  }
  endCommand();
  // The part after a pipe reads the output of the one before it: it is not what was run to check.
  return out;
}

/** The program a word runs: its last path part ("./node_modules/.bin/vitest" → "vitest"). */
const base = (w: Word | undefined): string => (w ?? '').replace(/\\/g, '/').replace(/\/+$/, '').split('/').pop() ?? '';

/** Words that run what follows them, with what they take first. */
const WRAPPERS = new Set(['sudo', 'doas', 'time', 'nice', 'ionice', 'nohup', 'exec', 'command', 'stdbuf', 'unbuffer', 'xvfb-run', 'setsid', 'caffeinate', 'timeout', 'env', 'npx', 'pnpx', 'bunx', 'chrt']);

/** The words of a simple command without its environment, wrappers (`sudo`, `timeout 60`, `npx`, `uv run`, `python -m`…). */
function core(words: Word[]): Word[] {
  let w = words;
  for (let guard = 0; guard < 12 && w.length; guard++) {
    const p = base(w[0]);
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(w[0])) w = w.slice(1);
    else if (WRAPPERS.has(p)) {
      w = w.slice(1);
      // Their own options and numbers (`timeout 60`, `nice -n 10`, `env -i`, `npx --yes`).
      while (w.length && (/^-/.test(w[0]) || (/^\d+[smhd]?$/.test(w[0]) && (p === 'timeout' || p === 'nice' || p === 'ionice')))) w = w.slice(/^-[nNcp]$/.test(w[0]) && /^\d+$/.test(w[1] ?? '') ? 2 : 1);
    } else if ((p === 'job' || p === 'waitfor') && w.includes('--')) w = w.slice(w.indexOf('--') + 1);
    else if (/^python[\d.]*$|^py$/.test(p) && w[1] === '-m') w = w.slice(2);
    else if (/^(uv|poetry|pipenv|conda|pdm|rye|hatch)$/.test(p) && w[1] === 'run') w = w.slice(2);
    else if (p === 'bundle' && w[1] === 'exec') w = w.slice(2);
    else if ((p === 'pnpm' || p === 'yarn' || p === 'npm') && (w[1] === 'exec' || w[1] === 'dlx')) w = w.slice(2);
    else break;
  }
  return w;
}

/** A package script's name as the kind of check it is. */
function scriptKind(name: string | undefined): CheckKind | null {
  if (!name) return null;
  const s = name.toLowerCase();
  if (/^(typecheck|type-check|types|tsc|tsgo|check[:_-]types?|types?[:_-]check|check[:_-]ts|mypy|pyright)\b|(^|[:_-])(typecheck|type-check|tsc)$/.test(s)) return 'types';
  if (/^(lint|eslint|stylelint|prettier|format[:_-]check|check[:_-]format|check[:_-]lint)\b|[:_-]lint(:|$)/.test(s)) return 'lint';
  if (/^(build|compile|bundle|dist|package|release[:_-]build)\b|[:_-]build$|[:_-]compile$/.test(s)) return 'build';
  if (/^(test|tests|t|spec|specs|unit|e2e|integration|check|selftest|pytest|vitest|jest)$|^(test|tests|spec|unit|e2e|integration)[:_-]|[:_-](test|tests|spec|e2e)$/.test(s)) return 'tests';
  return null;
}

/** The first words of a command that are not options (what a tool is told to do). */
const plain = (args: Word[]) => args.filter((a) => !a.startsWith('-'));

function kindOfCommand(words: Word[]): CheckKind | null {
  const w = core(words);
  if (!w.length) return null;
  const p = base(w[0]).toLowerCase();
  const args = w.slice(1);
  const free = plain(args);
  const a0 = free[0];
  const flag = (re: RegExp) => args.some((a) => re.test(a));
  switch (p) {
    case 'bash':
    case 'sh':
    case 'zsh':
    case 'dash': {
      const i = args.findIndex((a) => /^-[a-z]*c$/.test(a));
      return i >= 0 && args[i + 1] ? checkKindOf(args[i + 1]) : null;
    }
    case 'npm':
    case 'pnpm':
    case 'yarn':
    case 'bun':
    case 'npx': {
      if (p === 'bun' && a0 === 'test') return 'tests';
      if (p === 'bun' && a0 === 'build') return 'build';
      if (p === 'npm' && (a0 === 'ci' || a0 === 'install' || a0 === 'i')) return null;
      if (p === 'npm' && (a0 === 'test' || a0 === 't' || a0 === 'tst')) return 'tests';
      if (p === 'yarn' && a0 === 'test') return 'tests';
      const run = a0 === 'run' || a0 === 'run-script' || a0 === 'r';
      return scriptKind(run ? free[1] : a0);
    }
    case 'node':
    case 'tsx':
    case 'ts-node':
    case 'deno':
    case 'nodejs': {
      if (p === 'deno') return a0 === 'test' ? 'tests' : null;
      if (flag(/^--test(-|$)/)) return 'tests';
      // The script: the first word that is not an option or the value of one that takes one.
      let script: string | undefined;
      for (let i = 0; i < args.length; i++) {
        if (/^--?(import|require|r|loader|env-file|experimental-loader|conditions|C)$/.test(args[i])) i++;
        else if (!args[i].startsWith('-')) {
          script = args[i];
          break;
        }
      }
      const f = base(script).toLowerCase();
      if (/^(test|tests|check|selftest|self-test)([-_.][\w.-]*)?\.(m?js|cjs|ts|mts)$/.test(f) || /[-_.](test|tests|spec)\.(m?js|cjs|ts|mts)$/.test(f)) return 'tests';
      if (/^(typecheck|tsc)[\w.-]*\.(m?js|ts)$/.test(f)) return 'types';
      if (/^build([-_.][\w.-]*)?\.(m?js|cjs|ts|mts)$/.test(f)) return 'build';
      return null;
    }
    case 'pytest':
    case 'py.test':
    case 'vitest':
    case 'jest':
    case 'mocha':
    case 'ava':
    case 'tap':
    case 'jasmine':
    case 'karma':
    case 'phpunit':
    case 'pest':
    case 'rspec':
    case 'tox':
    case 'nox':
    case 'ctest':
    case 'unittest':
    case 'nosetests':
    case 'cypress':
    case 'playwright':
    case 'bats':
      if (p === 'cypress') return a0 === 'run' ? 'tests' : null;
      if (p === 'playwright') return a0 === 'test' ? 'tests' : null;
      return 'tests';
    case 'go':
      return a0 === 'test' ? 'tests' : a0 === 'vet' ? 'lint' : a0 === 'build' || a0 === 'install' ? 'build' : null;
    case 'cargo':
      return a0 === 'test' || a0 === 'nextest' || a0 === 't' || a0 === 'bench' ? 'tests' : a0 === 'check' || a0 === 'c' ? 'types' : a0 === 'clippy' ? 'lint' : a0 === 'build' || a0 === 'b' || a0 === 'rustc' ? 'build' : a0 === 'fmt' && flag(/^--check$/) ? 'lint' : null;
    case 'dotnet':
      return a0 === 'test' ? 'tests' : a0 === 'build' || a0 === 'publish' ? 'build' : null;
    case 'mvn':
    case 'mvnw':
      return free.some((x) => x === 'test' || x === 'verify') ? 'tests' : free.some((x) => /^(compile|package|install)$/.test(x)) ? 'build' : null;
    case 'gradle':
    case 'gradlew':
      return free.some((x) => /^(test|check)$/.test(x)) ? 'tests' : free.some((x) => /^(build|assemble|compile\w*)$/.test(x)) ? 'build' : null;
    case 'swift':
      return a0 === 'test' ? 'tests' : a0 === 'build' ? 'build' : null;
    case 'mix':
    case 'flutter':
    case 'sbt':
    case 'lein':
    case 'stack':
    case 'rake':
      return free.some((x) => /^(test|spec)$/.test(x)) ? 'tests' : null;
    case 'php':
      return a0 === 'artisan' && free[1] === 'test' ? 'tests' : null;
    case 'xcodebuild':
      return free.includes('test') ? 'tests' : 'build';
    case 'tsc':
    case 'tsgo':
    case 'vue-tsc':
    case 'svelte-check':
    case 'mypy':
    case 'dmypy':
    case 'pyright':
    case 'basedpyright':
    case 'pytype':
    case 'flow':
    case 'astro-check':
      return 'types';
    case 'astro':
      return a0 === 'check' ? 'types' : a0 === 'build' ? 'build' : null;
    case 'eslint':
    case 'eslint_d':
    case 'oxlint':
    case 'stylelint':
    case 'flake8':
    case 'pylint':
    case 'pyflakes':
    case 'pycodestyle':
    case 'shellcheck':
    case 'rubocop':
    case 'golangci-lint':
    case 'hadolint':
    case 'markdownlint':
    case 'ktlint':
    case 'swiftlint':
    case 'tflint':
    case 'xo':
      return 'lint';
    case 'biome':
      return a0 === 'check' || a0 === 'lint' || a0 === 'ci' ? 'lint' : null;
    case 'ruff':
      return a0 === 'format' && !flag(/^--check$/) ? null : 'lint';
    case 'prettier':
    case 'black':
    case 'isort':
      return flag(/^(--check|-c|--check-only|--list-different|-l)$/) ? 'lint' : null;
    case 'vite':
    case 'next':
    case 'nuxt':
    case 'nuxi':
    case 'remix':
    case 'svelte-kit':
    case 'vitepress':
      return a0 === 'build' ? 'build' : p === 'next' && a0 === 'lint' ? 'lint' : null;
    case 'webpack':
    case 'rollup':
    case 'esbuild':
    case 'parcel':
    case 'rspack':
    case 'tsup':
    case 'msbuild':
    case 'ninja':
    case 'bazel':
    case 'bazelisk':
      return p === 'bazel' || p === 'bazelisk' ? (a0 === 'test' ? 'tests' : a0 === 'build' ? 'build' : null) : p === 'webpack' && /^(serve|watch)$/.test(a0 ?? '') ? null : flag(/^(--watch|-w|--serve)$/) ? null : 'build';
    case 'cmake':
      return flag(/^--build$/) ? 'build' : null;
    case 'build':
      return 'build';
    case 'docker':
      return a0 === 'build' || (a0 === 'buildx' && free[1] === 'build') ? 'build' : null;
    case 'make':
    case 'gmake':
    case 'just':
    case 'task':
    case 'mage': {
      const t = free.filter((x) => !x.includes('='))[0];
      if (!t) return p === 'make' || p === 'gmake' ? 'build' : null;
      return scriptKind(t) ?? (p === 'make' || p === 'gmake' ? (/^(all|install|release|debug|dist|app|clean)$/.test(t) || !/^(dev|run|serve|start|watch|deploy)/.test(t) ? 'build' : null) : null);
    }
    case 'turbo':
    case 'nx':
    case 'lerna':
    case 'wireit': {
      const t = a0 === 'run' || a0 === 'run-many' || a0 === 'run-script' ? free[1] : a0;
      const target = args.find((a) => /^--?(t|target|targets)=/.test(a))?.split('=')[1] ?? args[args.findIndex((a) => a === '-t' || a === '--target') + 1];
      return scriptKind(target ?? t);
    }
    default:
      return null;
  }
}

/**
 * The kind of check a shell command is: its last simple command that is one (`npm run build && npm test` is tests;
 * `OUTDIR=dist/dev node scripts/build-server.mjs x-test.ts && node dist/dev/x-test.js` is tests too), through
 * environment variables, `sudo`, `timeout 60`, `npx`, `cd x &&`, `bash -c '…'`. Null for any other command.
 */
export function checkKindOf(command: string): CheckKind | null {
  const kinds = kindsOf(command);
  return kinds.length ? kinds[kinds.length - 1] : null;
}

/** A here-document's lines are a file's text, not commands (`cat <<EOF > a.sh⏎npm test⏎EOF` runs no test). */
const noHeredocs = (s: string) => s.replace(/(<<-?\s*(['"]?)(\w+)\2)([^\n]*)\n[\s\S]*?\n[ \t]*\3[ \t]*(?=\n|$)/g, '$1$4');

/** The kinds of every simple command in it that is a check, in order. */
function kindsOf(command: string): CheckKind[] {
  const out: CheckKind[] = [];
  for (const words of commandsOf(noHeredocs(command))) {
    const k = kindOfCommand(words);
    if (k) out.push(k);
  }
  return out;
}

// ---- reading the output -----------------------------------------------------------------------------------------------

/** What one parser read: null when the output is not one it knows. `bad`: it says something failed whatever the counts. */
interface Read {
  passed?: number;
  failed?: number;
  skipped?: number;
  errors?: number;
  failures?: { name: string; line: number }[];
  bad?: boolean;
  good?: boolean;
  /** Its `failed` or `errors` is a count of the failures it listed, not one the output states: output that was cut may have had more. */
  derived?: boolean;
}
type Parser = (lines: string[]) => Read | null;

const ANSI = /\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-Z\\-_]/g;
const num = (s: string | undefined) => (s === undefined ? undefined : Number(s.replace(/,/g, '')));
const clip = (s: string, n = 200) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const sum = (a: number | undefined, b: number | undefined) => (a === undefined && b === undefined ? undefined : (a ?? 0) + (b ?? 0));

/** `3 failed, 212 passed, 1 skipped` as counts, by word. */
function counts(s: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of s.matchAll(/(\d[\d,]*)\s+([A-Za-z]+)/g)) out[m[2].toLowerCase()] = (out[m[2].toLowerCase()] ?? 0) + Number(m[1].replace(/,/g, ''));
  return out;
}

const add = (list: { name: string; line: number }[], seen: Set<string>, name: string, line: number) => {
  const n = clip(name.trim());
  if (!n || seen.has(n) || list.length >= MAX_FAILURES) return;
  seen.add(n);
  list.push({ name: n, line });
};

/** node:test (the spec and TAP reporters), and any TAP: `# pass 5`, `ℹ fail 1`, `not ok 2 - name`. */
const nodeTap: Parser = (lines) => {
  let passed: number | undefined;
  let failed: number | undefined;
  let skipped: number | undefined;
  let tap = false;
  const failures: { name: string; line: number }[] = [];
  const seen = new Set<string>();
  lines.forEach((l, i) => {
    let m = /^(?:#|ℹ)\s+(pass|fail|skipped|todo|cancelled)\s+(\d+)\s*$/.exec(l);
    if (m) {
      tap = true;
      const n = Number(m[2]);
      if (m[1] === 'pass') passed = n;
      else if (m[1] === 'fail') failed = n;
      else if (m[1] === 'skipped') skipped = n;
      else if (m[1] === 'cancelled' && n) failed = (failed ?? 0) + n;
      return;
    }
    if ((m = /^\s*not ok\s+\d+\s*-?\s*(.*?)(?:\s+#\s*(?:SKIP|TODO).*)?$/.exec(l))) {
      if (!/#\s*(SKIP|TODO)/i.test(l)) add(failures, seen, m[1] || TAP.unnamed, i);
      return;
    }
    if ((m = /^\s*(?:✖|✗|✘)\s+(.+?)(?:\s+\([\d.]+m?s\))?\s*$/.exec(l)) && !/^failing tests:?$/i.test(m[1])) add(failures, seen, m[1], i);
  });
  if (!tap && !failures.length) return null;
  if (!tap && failures.length && !lines.some((l) => /^\s*(not ok\s+\d+|TAP version)\b/.test(l))) return null;
  // Suites that fail because a test in them did are listed too: the tests come first, so a parent's name is left out.
  return { passed, failed: failed ?? (tap ? undefined : failures.length), skipped, failures, bad: failures.length > 0 || (failed ?? 0) > 0, good: tap && !failures.length && failed === 0, derived: failed === undefined && !tap };
};

/** What a TAP failure with no name is called (output text, not words the app shows: scripts/i18n-extract.mjs keeps `unnamed` out of the translations). */
const TAP = { unnamed: 'not ok' };

/** Hydor's `npm run check` (scripts/check.mjs): `check ok: types ok (3.1 s) · 4 tests ok …`, `check failed: types, 2 tests`. */
const hydorCheck: Parser = (lines) => {
  const last = lines.findLastIndex((l) => /^check (ok|failed):/.test(l));
  if (last < 0) return null;
  const l = lines[last];
  const failures: { name: string; line: number }[] = [];
  const seen = new Set<string>();
  let errors: number | undefined;
  let failed: number | undefined;
  lines.forEach((x, i) => {
    let m = /^types: (\d+) errors? in \d+ files?/.exec(x);
    if (m) errors = Number(m[1]);
    else if ((m = /^FAIL (\S+) \(/.exec(x))) add(failures, seen, m[1], i);
    else if ((m = /^(.+?)\((\d+),(\d+)\): (TS\d+) (.*)$/.exec(x))) add(failures, seen, `${m[1]}(${m[2]},${m[3]}): ${m[4]} ${m[5]}`, i);
  });
  if (/^check ok:/.test(l)) {
    const t = /(\d[\d,]*) tests? ok/.exec(l);
    return { passed: num(t?.[1]), failed: 0, errors: 0, good: true };
  }
  const t = /check failed: ([^·]*)/.exec(l)?.[1] ?? '';
  const n = /(\d+) tests?/.exec(t);
  if (n) failed = Number(n[1]);
  const run = /^(\d+) of (\d+) passed/m.exec(lines.join('\n'));
  return { passed: run ? Number(run[1]) : undefined, failed, errors, failures, bad: true };
};

/** Hydor's `npm test` and the tests it runs (scripts/test.mjs, `*-test.ts`): `ok   file (1.2 s)`, `FAIL file`, `12 of 12 passed`, `34 passed, 1 failed`. */
const scriptSummary: Parser = (lines) => {
  let passed: number | undefined;
  let failed: number | undefined;
  let found = false;
  let marked = false;
  const failures: { name: string; line: number }[] = [];
  const seen = new Set<string>();
  lines.forEach((l, i) => {
    let m: RegExpExecArray | null;
    if ((m = /^\s*(\d[\d,]*) of (\d[\d,]*) (?:tests |checks )?passed\b/.exec(l))) {
      found = true;
      passed = num(m[1]);
      failed = num(m[2])! - num(m[1])!;
    } else if ((m = /^\s*(\d[\d,]*)\/(\d[\d,]*) (?:tests |checks )?passed\b/.exec(l))) {
      found = true;
      passed = num(m[1]);
      failed = num(m[2])! - num(m[1])!;
    } else if ((m = /^\s*(\d[\d,]*) (?:tests? |checks? |assertions? )?passed(?:[,;.]\s*(\d[\d,]*) (?:tests? |checks? )?(?:failed|FAILED))?\b/.exec(l))) {
      found = true;
      passed = num(m[1]);
      failed = num(m[2]) ?? 0;
    } else if ((m = /^\s*ok (\d[\d,]*) tests?\b/.exec(l))) {
      found = true;
      passed = num(m[1]);
      failed = 0;
    } else if ((m = /^FAIL (\S+) \([\d.]+ s\)/.exec(l))) {
      marked = true;
      add(failures, seen, m[1], i);
    } else if ((m = /^\s*(?:FAIL|✗|✘)[:\s]+(.+?)\s*$/.exec(l)) && !/^\S+\s+\(stopped after/.test(m[1])) {
      marked = true;
      add(failures, seen, m[1], i);
    }
  });
  if (!found && !marked) return null;
  return { passed, failed: found ? failed : failures.length, failures, bad: failures.length > 0 || (failed ?? 0) > 0, good: found && !failures.length && !failed, derived: !found };
};

/** vitest (`Tests  2 failed | 212 passed (214)`) and jest (`Tests: 2 failed, 212 passed, 214 total`). */
const jestLike: Parser = (lines) => {
  let c: Record<string, number> | null = null;
  lines.forEach((l) => {
    let m = /^\s*Tests:\s+(.*?)(?:,\s*\d+ total)?\s*$/.exec(l);
    if (m) c = counts(m[1]);
    else if ((m = /^\s*Tests\s{2,}(.*?)(?:\s*\(\d+\))?\s*$/.exec(l)) && /\d+ (passed|failed)/.test(m[1])) c = counts(m[1]);
  });
  const failures: { name: string; line: number }[] = [];
  const seen = new Set<string>();
  lines.forEach((l, i) => {
    let m: RegExpExecArray | null;
    if ((m = /^\s*●\s+(?!Console\b)(.+?)\s*$/.exec(l)) && !/obsolete|did not exit/i.test(m[1])) add(failures, seen, m[1], i);
    else if ((m = /^\s*(?:FAIL|❯)\s+(\S.*? > .+?)(?:\s+\d+ms)?\s*$/.exec(l))) add(failures, seen, m[1], i);
    else if ((m = /^\s*[×✗✕]\s+(.+?)(?:\s+\d+\s*ms)?\s*$/.exec(l)) && !/^\d+ (failed|passed)/.test(m[1])) add(failures, seen, m[1], i);
  });
  if (!c) {
    // No summary (it was cut): failing names alone say it failed, never how many.
    return failures.length && lines.some((l) => /^\s*(FAIL|●)\s/.test(l)) ? { failures, bad: true } : null;
  }
  const cc = c as Record<string, number>;
  return { passed: cc.passed ?? 0, failed: cc.failed ?? 0, skipped: (cc.skipped ?? 0) + (cc.todo ?? 0) || undefined, failures, bad: (cc.failed ?? 0) > 0, good: !cc.failed };
};

/** pytest: `=== 2 failed, 212 passed, 3 skipped in 3.1s ===`, `FAILED tests/x.py::test_y - …`. */
const pytest: Parser = (lines) => {
  let c: Record<string, number> | null = null;
  let none = false;
  lines.forEach((l) => {
    const m = /^(?:=+ )?((?:\d+ [\w-]+(?:, | and )?)+) in [\d.]+s(?: \([^)]*\))?(?: =+)?\s*$/.exec(l);
    if (m && /\b(passed|failed|error|errors|skipped|deselected|xfailed|xpassed)\b/.test(m[1])) c = counts(m[1]);
    else if (/^(?:=+ )?no tests ran in [\d.]+s/.test(l)) none = true;
  });
  const failures: { name: string; line: number }[] = [];
  const seen = new Set<string>();
  lines.forEach((l, i) => {
    const m = /^(?:FAILED|ERROR)\s+(\S+?)(?:\s+-\s.*)?$/.exec(l);
    if (m) add(failures, seen, m[1], i);
  });
  if (!c && none) return { passed: 0, failed: 0, good: true };
  if (!c) return failures.length ? { failures, bad: true } : null;
  const cc = c as Record<string, number>;
  const errors = (cc.error ?? 0) + (cc.errors ?? 0);
  return { passed: cc.passed ?? 0, failed: cc.failed ?? 0, skipped: cc.skipped || undefined, errors: errors || undefined, failures, bad: !!cc.failed || errors > 0, good: !cc.failed && !errors };
};

/** cargo test: `test result: FAILED. 10 passed; 2 failed; 1 ignored;` (one for each crate), `test a::b ... FAILED`. */
const cargoTest: Parser = (lines) => {
  let passed: number | undefined;
  let failed: number | undefined;
  let skipped: number | undefined;
  let seenResult = false;
  let bad = false;
  const failures: { name: string; line: number }[] = [];
  const seen = new Set<string>();
  let errors = 0;
  lines.forEach((l, i) => {
    let m = /^test result: (ok|FAILED)\. (\d+) passed; (\d+) failed; (\d+) ignored/.exec(l);
    if (m) {
      seenResult = true;
      passed = (passed ?? 0) + Number(m[2]);
      failed = (failed ?? 0) + Number(m[3]);
      skipped = (skipped ?? 0) + Number(m[4]);
      if (m[1] === 'FAILED') bad = true;
    } else if ((m = /^test (\S+) \.\.\. FAILED/.exec(l))) add(failures, seen, m[1], i);
    else if (/^error(\[E\d+\])?: /.test(l) && !/could not compile|aborting due to|^error: test failed/.test(l)) {
      errors++;
      add(failures, seen, l.replace(/^error(\[E\d+\])?: /, ''), i);
    }
  });
  if (!seenResult && !errors && !failures.length) return null;
  if (errors && !seenResult) return { errors, failures, bad: true, derived: true };
  return { passed, failed: failed ?? failures.length, skipped: skipped || undefined, failures, bad: bad || failures.length > 0 || (failed ?? 0) > 0 || errors > 0, good: seenResult && !bad && !failed && !errors };
};

/** go test: `--- FAIL: TestX`, `ok  \tpkg\t0.01s`, `FAIL\tpkg\t0.5s`, `FAIL\tpkg [build failed]`. */
const goTest: Parser = (lines) => {
  let pass = 0;
  let failedTests = 0;
  let skip = 0;
  let packages = 0;
  let packagesFailed = 0;
  let buildFailed = 0;
  const failures: { name: string; line: number }[] = [];
  const seen = new Set<string>();
  lines.forEach((l, i) => {
    let m: RegExpExecArray | null;
    if ((m = /^--- (PASS|FAIL|SKIP): (\S+)/.exec(l))) {
      if (m[1] === 'PASS') pass++;
      else if (m[1] === 'SKIP') skip++;
      else {
        failedTests++;
        add(failures, seen, m[2], i);
      }
    } else if (/^ok\s+\S+\s+(?:\(cached\)|[\d.]+s)/.test(l) || /^ok\s+\S+\s+\[no tests to run\]/.test(l)) packages++;
    else if ((m = /^FAIL\s+(\S+)\s+(?:\[(?:build|setup) failed\]|[\d.]+s|\(cached\))/.exec(l))) {
      packagesFailed++;
      if (/\[(build|setup) failed\]/.test(l)) buildFailed++;
    }
  });
  if (!pass && !failedTests && !packages && !packagesFailed && !lines.some((l) => l === 'FAIL' || l === 'PASS')) return null;
  const verbose = pass + failedTests > 0 && lines.some((l) => /^=== RUN\s/.test(l));
  return { passed: verbose ? pass : undefined, failed: failedTests || (packagesFailed - buildFailed > 0 ? undefined : 0), skipped: skip || undefined, errors: buildFailed || undefined, failures, bad: failedTests > 0 || packagesFailed > 0 || lines.includes('FAIL'), good: failedTests === 0 && packagesFailed === 0 && (packages > 0 || lines.includes('PASS')) };
};

/** tsc: `file(12,5): error TS2345: …` or `file:12:5 - error TS2345: …`, `Found 3 errors in 2 files.`. */
const tsc: Parser = (lines) => {
  const failures: { name: string; line: number }[] = [];
  const seen = new Set<string>();
  let errors = 0;
  let found: number | undefined;
  lines.forEach((l, i) => {
    let m = /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/.exec(l);
    if (m) {
      errors++;
      add(failures, seen, `${m[1]}(${m[2]},${m[3]}): ${m[4]} ${m[5]}`, i);
    } else if ((m = /^(.+?):(\d+):(\d+) - error (TS\d+): (.*)$/.exec(l))) {
      errors++;
      add(failures, seen, `${m[1]}:${m[2]}:${m[3]}: ${m[4]} ${m[5]}`, i);
    } else if ((m = /^error (TS\d+): (.*)$/.exec(l))) {
      errors++;
      add(failures, seen, `${m[1]} ${m[2]}`, i);
    } else if ((m = /^Found (\d[\d,]*) errors?\b/.exec(l)) && !lines.some((x) => /^\S.*?:\d+(:\d+)?: .*\[(?!TS)/.test(x))) found = num(m[1]);
  });
  if (!errors && found === undefined) return null;
  const n = found ?? errors;
  return { errors: n, failures, bad: n > 0, derived: found === undefined };
};

/** eslint's default output: a file name, its problems `12:5  error  message  rule`, `✖ 5 problems (3 errors, 2 warnings)`. */
const eslint: Parser = (lines) => {
  const failures: { name: string; line: number }[] = [];
  const seen = new Set<string>();
  let file = '';
  let errors: number | undefined;
  let sawProblems = false;
  lines.forEach((l, i) => {
    let m = /^✖ (\d+) problems? \((\d+) errors?, (\d+) warnings?\)/.exec(l);
    if (m) {
      errors = Number(m[2]);
      sawProblems = true;
    } else if ((m = /^✖ (\d+) problems?\s*$/.exec(l))) {
      errors = Number(m[1]);
      sawProblems = true;
    } else if (/^(?:[A-Za-z]:)?[^\s:][^:]*\.\w+$/.test(l) && !/^\s/.test(l)) file = l.trim();
    else if ((m = /^\s+(\d+):(\d+)\s+error\s+(.*?)(?:\s{2,}(\S+))?\s*$/.exec(l))) add(failures, seen, `${file || '?'}:${m[1]}:${m[2]} ${m[3]}${m[4] ? ` (${m[4]})` : ''}`, i);
  });
  if (!sawProblems && !failures.length) return null;
  return { errors: errors ?? failures.length, failures, bad: (errors ?? failures.length) > 0, derived: errors === undefined };
};

/** ruff, flake8, mypy, pyright: `path.py:12:5: E501 …`, `path.py:12: error: …  [code]`, `Found 3 errors`, `Success: no issues found`, `3 errors, 0 warnings`. */
const python: Parser = (lines) => {
  const failures: { name: string; line: number }[] = [];
  const seen = new Set<string>();
  let errors: number | undefined;
  let good = false;
  let styled = 0;
  lines.forEach((l, i) => {
    let m: RegExpExecArray | null;
    if ((m = /^(\d+) errors?, \d+ warnings?, \d+ (?:informations?|hints?)/.exec(l))) errors = Number(m[1]);
    else if ((m = /^Found (\d[\d,]*) errors?(?: in \d+ files?)?(?: \(checked \d+ source files?\))?\.?\s*$/.exec(l))) errors = num(m[1]);
    else if (/^Success: no issues found/.test(l) || /^All checks passed!?$/.test(l)) good = true;
    else if ((m = /^(.+?\.pyi?):(\d+)(?::(\d+))?: error: (.*)$/.exec(l)) || (m = /^\s*(\S+?\.pyi?):(\d+):(\d+) - error: (.*)$/.exec(l))) {
      styled++;
      add(failures, seen, `${m[1]}:${m[2]}${m[3] ? `:${m[3]}` : ''}: ${m[4]}`, i);
    } else if ((m = /^(.+?\.pyi?):(\d+):(\d+): ([A-Z]{1,4}\d{2,4})\b(.*)$/.exec(l))) {
      styled++;
      add(failures, seen, `${m[1]}:${m[2]}:${m[3]}: ${m[4]}${m[5]}`, i);
    }
  });
  if (errors === undefined && !failures.length && !good) return null;
  const n = errors ?? (failures.length || (good ? 0 : undefined));
  return { errors: n, failures, bad: (n ?? 0) > 0, good: good || n === 0, derived: errors === undefined };
};

/** rustc and clippy: `error[E0308]: mismatched types` followed by ` --> src/main.rs:12:5`; `warning:` lines are not errors. */
const rustc: Parser = (lines) => {
  const failures: { name: string; line: number }[] = [];
  const seen = new Set<string>();
  let errors = 0;
  let sawFinished = false;
  let couldNot = false;
  lines.forEach((l, i) => {
    if (/^error(\[\w+\])?: /.test(l)) {
      if (/^error: (could not compile|aborting due to)/.test(l)) {
        couldNot = true;
        return;
      }
      errors++;
      const at = /^\s*--> (.+)$/.exec(lines[i + 1] ?? '')?.[1];
      add(failures, seen, `${l.replace(/^error(\[\w+\])?: /, '')}${at ? ` (${at})` : ''}`, i);
    } else if (/^\s*Finished\b/.test(l)) sawFinished = true;
  });
  if (!errors && !couldNot && !sawFinished) return null;
  return { errors: errors || (couldNot ? undefined : 0), failures, bad: errors > 0 || couldNot, good: sawFinished && !errors && !couldNot, derived: true };
};

/** Bundlers and builds: vite `✓ built in 3.2s`, webpack `compiled successfully` / `ERROR in …`, esbuild `✘ [ERROR]`, make `Error 2`, gradle `BUILD FAILED`. */
const builder: Parser = (lines) => {
  const failures: { name: string; line: number }[] = [];
  const seen = new Set<string>();
  let good = false;
  let bad = false;
  let errors = 0;
  lines.forEach((l, i) => {
    let m: RegExpExecArray | null;
    if (/✓ built in|compiled successfully|Compiled successfully|^BUILD SUCCESS|Build succeeded|^\s*Finished\b.*\bin\b|✔ Build complete|built in [\d.]+m?s|^Done in [\d.]+m?s|Successfully built|naming to .* done|^\s*Build completed/.test(l)) good = true;
    if ((m = /^error during build:?\s*$/.exec(l)) || /^(Failed to compile|BUILD FAILED|Build failed|✗ Build failed|Build error occurred)/i.test(l) || /^make(\[\d+\])?: \*\*\* .*Error \d+/.test(l)) {
      bad = true;
      if (/^make/.test(l)) add(failures, seen, l, i);
    } else if ((m = /^✘ \[ERROR\] (.*)$/.exec(l)) || (m = /^ERROR in (.*)$/.exec(l)) || (m = /^\[vite[^\]]*\] (?:Internal server )?error:? ?(.*)$/i.exec(l)) || (m = /^error TS\d+: (.*)$/.exec(l)) || (m = /^(.+?)\((\d+),(\d+)\): error (TS\d+): (.*)$/.exec(l))) {
      errors++;
      bad = true;
      add(failures, seen, m[5] ? `${m[1]}(${m[2]},${m[3]}): ${m[4]} ${m[5]}` : m[1], i);
    } else if ((m = /^error: (?!could not compile|aborting)(.*)$/.exec(l))) {
      errors++;
      bad = true;
      add(failures, seen, m[1], i);
    } else if ((m = /^(?:Error|ERROR): (.*)$/.exec(l))) {
      bad = true;
      add(failures, seen, m[1], i);
    }
  });
  if (!good && !bad) return null;
  return { errors: errors || (bad ? undefined : 0), failures, bad, good: good && !bad, derived: true };
};

const PARSERS: Record<CheckKind, Parser[]> = {
  tests: [hydorCheck, jestLike, pytest, cargoTest, nodeTap, goTest, scriptSummary],
  types: [tsc, python, rustc, eslint],
  lint: [eslint, python, rustc, tsc],
  build: [builder, tsc, rustc],
};

/** The kinds a parser of `kind` is tried after, when the output holds more than that (`npm run typecheck && npm test` that stopped at the first). */
const ALSO: Record<CheckKind, CheckKind[]> = {
  tests: ['types', 'lint', 'build'],
  types: ['tests', 'lint', 'build'],
  lint: ['types', 'tests', 'build'],
  build: ['tests', 'types', 'lint'],
};

/**
 * What a check command (`checkKindOf` says which are) printed, read: counts, and what failed with its line in the output.
 * `exitCode` (null when it is not known) settles a result the output does not: a nonzero one is a failure whatever the
 * output says it passed; a command whose output no parser knows reads by it alone. Null for a command that is no check, and
 * for one whose result is not known (no exit code, and output no parser knows). `cut`: the output is not whole (ToolInfo.truncated),
 * so a count that is only the number of failures listed in it is left out: only counts the output states are claimed.
 */
export function readCheck(command: string, output: string | undefined, exitCode?: number | null, cut?: boolean): CheckResult | null {
  const kinds = kindsOf(command);
  if (!kinds.length) return null;
  const kind = kinds[kinds.length - 1];
  const text = (output ?? '').replace(ANSI, '');
  const lines = text ? text.split('\n') : [];
  const known = exitCode !== undefined && exitCode !== null;
  // Each kind that ran, the last first: the output is read for the last, then for the ones before it that stopped it short.
  const order = [kind, ...[...new Set(kinds)].reverse().filter((k) => k !== kind), ...ALSO[kind]].filter((k, i, a) => a.indexOf(k) === i);
  for (const k of order) {
    for (const parse of PARSERS[k]) {
      const r = parse(lines);
      if (!r) continue;
      const { ok, kind: _k, ...rest } = settle(r, exitCode, cut);
      const result: CheckResult = { kind: k, ok };
      for (const [key, v] of Object.entries(rest)) if (v !== undefined && !(key === 'failures' && !(v as unknown[]).length)) (result as unknown as Record<string, unknown>)[key] = v;
      return result;
    }
  }
  if (!known) return null;
  return { kind, ok: exitCode === 0 };
}

/** The verdict from what was read and the exit code. */
function settle(r: Read, exitCode: number | null | undefined, cut?: boolean): CheckResult & { bad?: undefined } {
  const known = exitCode !== undefined && exitCode !== null;
  const failing = !!r.bad || (r.failed ?? 0) > 0 || (r.errors ?? 0) > 0;
  const ok = known ? exitCode === 0 && !failing : !failing;
  const out: CheckResult = { kind: 'tests', ok };
  if (r.passed !== undefined) out.passed = r.passed;
  const own = !(cut && r.derived);
  if (r.failed !== undefined && own) out.failed = r.failed;
  if (r.skipped !== undefined) out.skipped = r.skipped;
  if (r.errors !== undefined && own) out.errors = r.errors;
  if (r.failures) out.failures = r.failures;
  return out as CheckResult & { bad?: undefined };
}

// ---- how a result reads ------------------------------------------------------------------------------------------------

const count = (n: number) => n.toLocaleString('en');

/** "1 error", "3 errors": each count is a whole phrase, so a translation has the whole of it (the page translates the text it shows). */
const errorsText = (n: number) => (n === 1 ? '1 error' : `${count(n)} errors`);

/** A result as the chip on its command's row says it, and how it reads (its tone). */
export function checkChip(r: CheckResult): { text: string; tone: 'ok' | 'error' } {
  if (r.kind === 'tests') {
    if (r.ok) return { text: r.passed !== undefined ? `${count(r.passed)} passed` : 'Tests passed', tone: 'ok' };
    if (r.failed) return { text: r.passed ? `${count(r.failed)} failed · ${count(r.passed)} passed` : `${count(r.failed)} failed`, tone: 'error' };
    if (r.errors) return { text: errorsText(r.errors), tone: 'error' };
    return { text: 'Tests failed', tone: 'error' };
  }
  if (r.kind === 'build') return r.ok ? { text: 'Built', tone: 'ok' } : { text: 'Build failed', tone: 'error' };
  if (r.ok) return { text: 'No errors', tone: 'ok' };
  return { text: r.errors ? errorsText(r.errors) : 'Failed', tone: 'error' };
}
