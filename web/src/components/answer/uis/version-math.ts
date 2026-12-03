// What the dependencies UI (code-dependencies.tsx) works out itself: versions read and compared, how big a jump an
// upgrade is (patch, minor, major, or a 0.x minor that may break), how urgent a package is, which upgrades are safe, and
// the command that makes each one for npm, pnpm, yarn, pip, uv, poetry, cargo, go, gem, composer, maven or gradle. No
// React here, so it is tested as it is (version-math-test.ts).

export interface Version {
  /** The numbers: 1.2.3 is [1, 2, 3]. */
  nums: number[];
  /** A pre-release tag ("rc.1", "beta2", "a1", "dev3"), or ''. */
  pre: string;
}

/** A version as package managers write it, with a range operator or a v in front allowed: ^1.2.3, ~=2.0, v1.9.0, 1.0.0rc1, 1.0.0-beta.2+build5. */
export function parseVersion(input: unknown): Version | null {
  if (typeof input !== 'string' && typeof input !== 'number') return null;
  const t = String(input).trim().replace(/^(?:[\^~<>=!]+|v)\s*/i, '').replace(/^v/i, '');
  const m = /^(\d+(?:\.\d+)*)(.*)$/.exec(t);
  if (!m) return null;
  const rest = m[2].replace(/\+.*$/, '');
  const pre = /^[-_.]?((?:alpha|beta|preview|pre|rc|dev|canary|next|a|b|c)(?:[-_.]?\d+)?(?:[-_.]\w+)*)$/i.exec(rest)?.[1] ?? '';
  if (rest && !pre && !/^[-_.]?(?:post|final|release|r)?\d*$/i.test(rest)) return null;
  return { nums: m[1].split('.').map(Number), pre };
}

/** -1, 0 or 1: which is the later version; a pre-release comes before its release. null when either is not a version. */
export function compareVersions(a: unknown, b: unknown): -1 | 0 | 1 | null {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) return null;
  const n = Math.max(x.nums.length, y.nums.length);
  for (let i = 0; i < n; i++) {
    const d = (x.nums[i] ?? 0) - (y.nums[i] ?? 0);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  if (x.pre === y.pre) return 0;
  if (!x.pre) return 1;
  if (!y.pre) return -1;
  return x.pre < y.pre ? -1 : 1;
}

export type Jump = 'none' | 'ahead' | 'patch' | 'minor' | 'zero-minor' | 'major' | 'unknown';

/**
 * How big the step from the version in use to a newer one is. A new major breaks things by promise; a minor or patch
 * should not, but below 1.0 a new minor may break (and any change of 0.0.x), so it is called out as such.
 */
export function jumpOf(current: unknown, target: unknown): Jump {
  const c = compareVersions(current, target);
  if (c === null) return 'unknown';
  if (c === 0) return 'none';
  if (c > 0) return 'ahead';
  const a = parseVersion(current)!.nums;
  const b = parseVersion(target)!.nums;
  if ((a[0] ?? 0) !== (b[0] ?? 0)) return a[0] >= 1990 && a[0] < 2100 && b[0] >= 1990 && b[0] < 2100 ? 'minor' : 'major';
  if ((a[0] ?? 0) === 0) {
    if ((a[1] ?? 0) !== (b[1] ?? 0) || (a[1] ?? 0) === 0) return 'zero-minor';
    return 'patch';
  }
  return (a[1] ?? 0) !== (b[1] ?? 0) ? 'minor' : 'patch';
}

export type Severity = 'critical' | 'high' | 'medium' | 'low';

/** A severity as advisories write it (moderate is medium); null for anything else. */
export function severityOf(v: unknown): Severity | null {
  const s = String(v ?? '').toLowerCase();
  if (/crit/.test(s)) return 'critical';
  if (/high|important|severe/.test(s)) return 'high';
  if (/med|moder/.test(s)) return 'medium';
  if (/low|minor/.test(s)) return 'low';
  return null;
}

const SEVERITY_WEIGHT: Record<Severity, number> = { critical: 1000, high: 700, medium: 400, low: 150 };
const JUMP_WEIGHT: Record<Jump, number> = { major: 60, 'zero-minor': 50, minor: 20, patch: 10, none: 0, ahead: 0, unknown: 5 };

export interface Pkg {
  name: string;
  current: string;
  latest: string;
  dev: boolean;
  deprecated: boolean;
  vulns: { severity: Severity | null; fixedIn: string }[];
}

/** How urgent a package is to look at: the worst vulnerability first, then a deprecation, then the size of the jump. */
export function urgency(p: Pkg): number {
  const jump = jumpOf(p.current, p.latest);
  const worst = Math.max(0, ...p.vulns.map((v) => (v.severity ? SEVERITY_WEIGHT[v.severity] : 300)));
  return worst + (p.vulns.length ? Math.min(p.vulns.length, 5) * 5 : 0) + (p.deprecated ? 300 : 0) + JUMP_WEIGHT[jump];
}

/** The latest of the versions given that are versions; '' when none. */
export function highest(versions: string[]): string {
  return versions.filter((v) => parseVersion(v)).reduce((best, v) => (!best || compareVersions(v, best) === 1 ? v : best), '');
}

/**
 * The version to move to without risking a break: the latest when that is a patch or a minor (not a 0.x one); else, for a
 * package with vulnerabilities fixed in a later version of the same major, the highest fix; else none.
 */
export function safeTarget(p: Pkg): string | null {
  const ok = (j: Jump) => j === 'patch' || j === 'minor';
  if (ok(jumpOf(p.current, p.latest))) return p.latest;
  const fix = highest(p.vulns.map((v) => v.fixedIn));
  if (fix && compareVersions(p.current, fix) === -1 && ok(jumpOf(p.current, fix)) && compareVersions(fix, p.latest) !== 1) return fix;
  return null;
}

export type Manager = 'npm' | 'pnpm' | 'yarn' | 'pip' | 'uv' | 'poetry' | 'cargo' | 'go' | 'gem' | 'composer' | 'maven' | 'gradle';
export const MANAGERS: Manager[] = ['npm', 'pnpm', 'yarn', 'pip', 'uv', 'poetry', 'cargo', 'go', 'gem', 'composer', 'maven', 'gradle'];

/** The manager an agent named, loosely ("NPM", "pip3", "bundler", "Gradle"); null for none. */
export function managerOf(v: unknown): Manager | null {
  const s = String(v ?? '').trim().toLowerCase();
  if (/^pip3?$|^pipenv$|^python$|^pypi$/.test(s)) return 'pip';
  if (/^(bundler|bundle|rubygems|ruby)$/.test(s)) return 'gem';
  if (/^(go|golang|go modules|go mod)$/.test(s)) return 'go';
  if (/^(mvn|maven)$/.test(s)) return 'maven';
  if (/^(gradle|gradlew)$/.test(s)) return 'gradle';
  if (/^(crates|crates\.io)$/.test(s)) return 'cargo';
  return (MANAGERS as string[]).includes(s) ? (s as Manager) : null;
}

interface Item {
  name: string;
  version: string;
  dev: boolean;
}

const bare = (v: string) => v.trim().replace(/^[\^~=v]+/, '');
const q = (s: string) => (/^[\w@./:+-]+$/.test(s) ? s : JSON.stringify(s));

/** The commands that upgrade the packages (a line each; dev packages on their own line where the manager separates them). */
export function upgradeLines(manager: Manager, items: Item[]): string[] {
  if (!items.length) return [];
  const runtime = items.filter((i) => !i.dev);
  const dev = items.filter((i) => i.dev);
  const two = (make: (xs: Item[], dev: boolean) => string) => [runtime.length ? make(runtime, false) : '', dev.length ? make(dev, true) : ''].filter(Boolean);
  const at = (i: Item) => `${i.name}@${bare(i.version)}`;
  switch (manager) {
    case 'npm':
      return two((xs, d) => `npm install ${d ? '--save-dev ' : ''}${xs.map(at).join(' ')}`);
    case 'pnpm':
      return two((xs, d) => `pnpm add ${d ? '-D ' : ''}${xs.map(at).join(' ')}`);
    case 'yarn':
      return two((xs, d) => `yarn add ${d ? '--dev ' : ''}${xs.map(at).join(' ')}`);
    case 'pip':
      return [`pip install --upgrade ${items.map((i) => `"${i.name}==${bare(i.version)}"`).join(' ')}`];
    case 'uv':
      return two((xs, d) => `uv add ${d ? '--dev ' : ''}${xs.map((i) => `"${i.name}==${bare(i.version)}"`).join(' ')}`);
    case 'poetry':
      return two((xs, d) => `poetry add ${d ? '--group dev ' : ''}${xs.map(at).join(' ')}`);
    case 'cargo':
      return two((xs, d) => `cargo add ${d ? '--dev ' : ''}${xs.map(at).join(' ')}`);
    case 'go':
      return [`go get ${items.map((i) => `${i.name}@v${bare(i.version)}`).join(' ')}`];
    case 'gem':
      return [`bundle update ${items.map((i) => i.name).join(' ')}`];
    case 'composer':
      return two((xs, d) => `composer require ${d ? '--dev ' : ''}${xs.map((i) => `${i.name}:^${bare(i.version)}`).join(' ')}`);
    case 'maven':
      return [`mvn versions:use-latest-releases -Dincludes=${items.map((i) => i.name).join(',')}`];
    case 'gradle':
      return items.map((i) => `${i.dev ? 'testImplementation' : 'implementation'}(${q(`${i.name}:${bare(i.version)}`).replace(/^"?|"?$/g, '"')})`);
  }
}

/** Whether the lines are commands to run, or lines to put in a file (gradle). */
export const isEdit = (m: Manager) => m === 'gradle';
