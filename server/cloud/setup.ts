// How Hydor gets onto a box: the same way it gets onto any fresh Linux, with install.sh. What install.sh needs first
// (git, tmux, a compiler, Python, Node.js 22.12 or newer) is put there, Hydor is cloned at this version's tag (the
// default branch when the tag is not there: a copy run from a checkout between releases) and install.sh builds it without
// a service of its own; each provider then starts it its own way (a systemd unit on Hetzner, the sandbox's own command
// on Modal, a background command on E2B). Claude Code's program comes too, as install.sh only says it is missing. The
// scripts here are plain text that each provider runs at its own step: cloud-init on Hetzner, an image layer on Modal,
// a template on E2B.
import { config } from '../config.ts';
import type { StartSpec } from './types.ts';

/** The port Hydor listens on in a box. */
export const BOX_PORT = 8790;
/** Where Hydor is installed in a box. */
export const BOX_DIR = '/opt/hydor';
/** The Node.js put on a box that has none new enough (an LTS release; its checksum is checked against nodejs.org's list). */
export const NODE_VERSION = '22.23.5';
export const DEFAULT_REPO = 'https://github.com/algoprog/hydor.git';

/** Where Hydor comes from: its repository (HYDOR_CLOUD_REPO for a fork) and this version's tag. */
export function source(): { repo: string; ref: string; version: string } {
  return { repo: process.env.HYDOR_CLOUD_REPO || DEFAULT_REPO, ref: `v${config.version}`, version: config.version };
}

/** A word safe inside a shell script: single-quoted. */
export const q = (text: string | number): string => `'${String(text).replaceAll("'", `'\\''`)}'`;

/** What install.sh needs, as root: the packages, and Node.js when the box has none new enough. */
export function prerequisites(): string {
  return [
    'export DEBIAN_FRONTEND=noninteractive',
    // A new machine may still be installing its own updates: wait for it rather than fail.
    "[ -d /etc/apt/apt.conf.d ] && echo 'DPkg::Lock::Timeout \"900\";' > /etc/apt/apt.conf.d/90hydor || true",
    'if command -v apt-get >/dev/null; then apt-get update -qq && apt-get install -y -qq git tmux build-essential python3 curl ca-certificates xz-utils >/dev/null; fi',
    `if ! node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=12)?0:1)' 2>/dev/null; then`,
    '  case "$(uname -m)" in x86_64) arch=x64 ;; aarch64|arm64) arch=arm64 ;; *) echo "No Node.js for $(uname -m)"; exit 1 ;; esac',
    `  f=node-v${NODE_VERSION}-linux-$arch.tar.xz`,
    `  cd /tmp && curl -fsSLO https://nodejs.org/dist/v${NODE_VERSION}/$f && curl -fsSL https://nodejs.org/dist/v${NODE_VERSION}/SHASUMS256.txt | grep " $f\\$" | sha256sum -c -`,
    '  tar -xJf "$f" -C /usr/local --strip-components=1 && rm -f "$f"',
    'fi',
  ].join('\n');
}

/** Clones Hydor at this version and builds it with install.sh (no service: the provider starts it), as the user who runs it. */
export function installHydor(spec: Pick<StartSpec, 'repo' | 'ref'>, dir = BOX_DIR): string {
  return [
    `if [ ! -f ${q(dir)}/dist/server/index.js ]; then`,
    `  rm -rf ${q(dir)}`,
    `  git clone -q --depth 1 --branch ${q(spec.ref)} ${q(spec.repo)} ${q(dir)} 2>/dev/null || git clone -q --depth 1 ${q(spec.repo)} ${q(dir)}`,
    `  cd ${q(dir)} && NO_SERVICE=1 HYDOR_DIR=${q(dir)} bash ./install.sh`,
    'fi',
  ].join('\n');
}

/** Claude Code's program, for a session that runs on it (Codex comes with Hydor). */
export const CLAUDE_CODE = 'command -v claude >/dev/null || npm install -g -s @anthropic-ai/claude-code >/dev/null 2>&1 || echo "Claude Code could not be installed: sessions on it will say so"';

/** Everything as root on a box whose user is root (Modal's image, E2B's template). */
export function rootInstall(spec: Pick<StartSpec, 'repo' | 'ref'>): string {
  return ['set -e', prerequisites(), installHydor(spec), CLAUDE_CODE].join('\n');
}

/** A script as one line (an image's RUN, a template's step): its text in base64, decoded and run by bash. */
export function oneLine(script: string): string {
  return `echo ${Buffer.from(script).toString('base64')} | base64 -d | bash -e`;
}

/** The command that runs Hydor in a box, listening where the provider's address reaches it. */
export function serveCommand(host: '127.0.0.1' | '0.0.0.0', dir = BOX_DIR): string {
  return `cd ${q(dir)} && HOST=${host} PORT=${BOX_PORT} CUDA_VISIBLE_DEVICES= exec node dist/server/index.js`;
}

/** Makes the access token this server opens the box with; it prints the token and nothing else. */
export function tokenCommand(name: string, dir = BOX_DIR): string {
  return `cd ${q(dir)} && node dist/server/cli.js access-token ${q(name)}`;
}

/** Waits until the box's Hydor answers on its port. */
export function waitHealth(seconds = 120): string {
  return `for i in $(seq 1 ${seconds}); do curl -fsS http://127.0.0.1:${BOX_PORT}/api/health >/dev/null 2>&1 && exit 0; sleep 1; done; echo "Hydor did not start in ${seconds} s"; exit 1`;
}

/** The token among the lines a command printed: Hydor's access tokens start acm_. */
export function tokenOf(out: string): string {
  const m = /\bacm_[A-Za-z0-9_-]{20,}\b/.exec(out);
  if (!m) throw new Error('The box made no access token for this machine');
  return m[0];
}
