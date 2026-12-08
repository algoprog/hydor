import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { run } from '../documents/tools.ts';

// The log is document input. Only plain TeX library filenames may reach a package manager.
const DEPENDENCY = /^[a-z0-9][a-z0-9_.+-]{0,119}\.(?:sty|cls|bst|def|fd|clo|ldf|bbx|cbx|lbx|tfm)$/i;

export function missingTexDependencies(log: string, bibLog = ''): string[] {
  const names = new Set<string>();
  const add = (name: string) => {
    if (DEPENDENCY.test(name)) names.add(name);
  };
  for (const line of log.split('\n')) {
    // A missing family definition can surface later as a font substitution or a cascade of TeX errors.
    const family = /^LaTeX Font Info:\s+No file (\S+\.fd)\./i.exec(line);
    if (family) add(family[1].toLowerCase());
    // LaTeX reports these with -file-line-error, or with a leading ! in its ordinary log.
    if (!/^(?:! |(?:\.\/|\/)[^:]+:\d+: )/.test(line)) continue;
    const missing = /\b(?:File|Encoding file) [`']([^'`]+)['`] not found/.exec(line) ?? /\bEncoding file (\S+) not found/.exec(line);
    if (missing) add(missing[1]);
    const font = /\bFont [^=]+=([^\s]+).*not loadable: Metric \(TFM\) file not found/.exec(line);
    if (font) add(`${font[1]}.tfm`);
  }
  for (const line of bibLog.split('\n')) {
    const style = /^I couldn't open style file (\S+\.bst)\s*$/.exec(line);
    if (style) add(style[1]);
  }
  return [...names];
}

// APT uses distribution collections. Keep the common ones available without the optional apt-file index.
const DEBIAN_GROUPS: Record<string, string> = {
  'texlive-publishers': 'acmart.cls ACM-Reference-Format.bst IEEEtran.cls IEEEtran.bst llncs.cls splncs04.bst elsarticle.cls revtex4-2.cls',
  'texlive-fonts-extra': 'fontawesome5.sty libertine.sty zi4.sty newtxmath.sty newtxtext.sty dsfont.sty',
  'texlive-latex-base': 'fancyhdr.sty times.sty',
  'texlive-latex-recommended': 'booktabs.sty beamer.cls cite.sty caption.sty subcaption.sty fontspec.sty xcolor.sty listings.sty microtype.sty',
  'texlive-latex-extra': 'adjustbox.sty cleveref.sty csquotes.sty enumitem.sty moderncv.cls multirow.sty standalone.cls xurl.sty',
  'texlive-pictures': 'pgfplots.sty tikz.sty tikz-cd.sty tikzposter.cls',
  'texlive-science': 'algorithm2e.sty physics.sty siunitx.sty',
  'texlive-bibtex-extra': 'biblatex.sty',
  'texlive-lang-cyrillic': 't2aenc.def t2benc.def t2cenc.def x2enc.def t2acmr.fd russian.ldf',
  'latex-cjk-common': 'CJK.sty CJKutf8.sty',
  'latex-cjk-chinese-arphic-gbsn00lp': 'c70gbsn.fd',
  'latex-cjk-chinese-arphic-gkai00mp': 'c70gkai.fd',
  'latex-cjk-chinese-arphic-bsmi00lp': 'c70bsmi.fd',
  'latex-cjk-chinese-arphic-bkai00mp': 'c70bkai.fd',
  'texlive-lang-chinese': 'ctex.sty xeCJK.sty',
  lmodern: 'lmodern.sty',
};
const DEBIAN_FILES = new Map(Object.entries(DEBIAN_GROUPS).flatMap(([pkg, names]) => names.split(' ').map((name) => [name, pkg])));

export function debianTexPackage(name: string): string | undefined {
  if (/^gbsn[a-z0-9]*\.tfm$/i.test(name)) return 'latex-cjk-chinese-arphic-gbsn00lp';
  return DEBIAN_FILES.get(name);
}

function executable(file: string): boolean {
  try {
    fs.accessSync(file, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function sudo() {
  return process.getuid?.() === 0 ? [] : ['/usr/bin/sudo', '-n'];
}

type Command = (argv: string[], limit: number) => Promise<{ ok: boolean; out: string }>;
const filePattern = (names: string[]) => `/(${names.map((name) => name.replace(/[.+]/g, '\\$&')).join('|')})$`;

async function installDebian(command: Command, files: string[]): Promise<boolean> {
  const packages = new Set(files.map(debianTexPackage).filter((name): name is string => !!name));
  const unknown = files.filter((f) => !debianTexPackage(f));
  if (unknown.length && executable('/usr/bin/apt-file')) {
    // Match only exact paths in the OS's existing package index, and only TeX packages.
    const { out } = await command(['/usr/bin/apt-file', 'search', '--regexp', filePattern(unknown)], 8000);
    const providers = new Map(unknown.map((f) => [f, new Set<string>()]));
    for (const line of out.split('\n')) {
      const m = /^(texlive-[a-z0-9-]+): (\/.*)$/.exec(line);
      if (m) providers.get(path.basename(m[2]))?.add(m[1]);
    }
    for (const matches of providers.values()) if (matches.size === 1) packages.add([...matches][0]);
  }
  if (!packages.size) return false;
  const args = [
    ...sudo(), '/usr/bin/apt-get', '-y', '--no-install-recommends', '--no-remove',
    '-o', 'DPkg::Lock::Timeout=8', '-o', 'Acquire::Retries=0',
    '-o', 'Acquire::http::Timeout=12', '-o', 'Acquire::https::Timeout=12',
    'install', '--', ...packages,
  ];
  return (await command(args, 120_000)).ok;
}

async function installTeXLive(command: Command, bin: string, files: string[]): Promise<boolean> {
  const tlmgr = path.join(bin, 'tlmgr');
  if (!executable(tlmgr)) return false;
  const expanded = await command([path.join(bin, 'kpsewhich'), '-var-value=TEXMFHOME'], 5000);
  const tree = expanded.out.trim();
  if (!expanded.ok || !path.isAbsolute(tree)) return false;
  const args = [tlmgr, '--usermode', '--usertree', tree, '--verify-repo=all'];
  if (!fs.existsSync(path.join(tree, 'tlpkg', 'texlive.tlpdb')) && !(await command([...args, 'init-usertree'], 8000)).ok) return false;

  const found = await command([...args, 'search', '--global', '--file', filePattern(files)], 35_000);
  if (!found.ok) return false;
  const packages = new Map(files.map((f) => [f, new Set<string>()]));
  let pkg: string | undefined;
  for (const line of found.out.split('\n')) {
    const header = /^([a-z0-9][a-z0-9._+-]*):$/i.exec(line);
    if (header) pkg = header[1];
    else if (pkg && /^\s+\S+\/\S+$/.test(line)) packages.get(path.basename(line.trim()))?.add(pkg);
  }
  const install = new Set([...packages.values()].filter((p) => p.size === 1).flatMap((p) => [...p]));
  return !!install.size && (await command([...args, 'install', '--', ...install], 90_000)).ok;
}

// Installations share the package database, even when two documents are being compiled.
// Back off after a failed lookup or installation so auto-recompile doesn't keep trying it as you type.
let queue = Promise.resolve();
const retryAfter = new Map<string, number>();
const failedFor = 2 * 60_000;

/** Try the installed distribution's package manager, from an empty folder and with no document environment. */
export function installTexDependencies(engine: string, names: string[], deadline: number): Promise<boolean> {
  const job = queue.then(async () => {
    const files = names.filter((f) => DEPENDENCY.test(f)).slice(0, 16);
    if (!files.length || deadline <= Date.now() || /miktex/i.test(engine) || process.platform === 'win32') return false;

    const bin = path.dirname(engine);
    const cwd = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'hydor-tex-packages-'));
    try {
      const env = { HOME: os.homedir(), PATH: `${bin}:/usr/bin:/bin:/usr/local/bin`, LANG: 'C', LC_ALL: 'C', DEBIAN_FRONTEND: 'noninteractive' };
      const command = (argv: string[], limit: number) => {
        const timeout = Math.min(limit, deadline - Date.now());
        if (timeout <= 0) return Promise.resolve({ ok: false, out: '', err: '' });
        return run(argv[0], argv.slice(1), { cwd, env, timeout, maxBuffer: 4 * 1024 * 1024 });
      };
      const kpsewhich = path.join(bin, 'kpsewhich');
      const seen = (await command([kpsewhich, ...files], 5000)).out.split('\n').map((line) => path.basename(line.trim()));
      // A package installed by another document while this one was waiting only needs a retry.
      const absent = files.filter((f) => !seen.includes(f) && (retryAfter.get(`${engine}:${f}`) ?? 0) <= Date.now());
      const alreadyAvailable = files.some((f) => seen.includes(f));
      if (!absent.length) return alreadyAvailable;

      let result = false;
      if (bin === '/usr/bin' && fs.existsSync('/etc/debian_version') && executable('/usr/bin/apt-get')) {
        result = await installDebian(command, absent);
      } else if (bin === '/usr/bin' && fs.existsSync('/etc/fedora-release') && executable('/usr/bin/dnf')) {
        result = (await command([...sudo(), '/usr/bin/dnf', '-y', '--setopt=install_weak_deps=False', 'install', '--', ...absent.map((f) => `tex(${f})`)], 120_000)).ok;
      } else {
        result = await installTeXLive(command, bin, absent);
      }

      const until = Date.now() + failedFor;
      for (const file of absent) retryAfter.set(`${engine}:${file}`, until);
      for (const [key, time] of retryAfter) if (time <= Date.now()) retryAfter.delete(key);
      while (retryAfter.size > 256) retryAfter.delete(retryAfter.keys().next().value!);
      return result || alreadyAvailable;
    } finally {
      await fs.promises.rm(cwd, { recursive: true, force: true }).catch(() => {});
    }
  }).catch((err: unknown) => {
    console.error('[pages] LaTeX package installation failed:', err);
    return false;
  });
  queue = job.then(() => {});
  return job;
}
