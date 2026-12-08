// The app as a systemd service of your user: its unit and its settings file. Installs from before the
// rename keep their agent-console unit and settings file. Used by the CLI (service install) and by
// Settings → General (start when this computer starts).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const UNIT_DIR = path.join(os.homedir(), '.config/systemd/user');
/** hydor.service, or an older install's unit (Naget Agent's, then Agent Console's) where one is there. */
export const UNIT = ['hydor.service', 'naget-agent.service', 'agent-console.service'].find((u) => fs.existsSync(path.join(UNIT_DIR, u))) ?? 'hydor.service';
export const UNIT_PATH = path.join(UNIT_DIR, UNIT);
export const ENV_FILE =
  [path.join(os.homedir(), '.config/hydor.env'), path.join(os.homedir(), '.config/naget-agent.env'), path.join(os.homedir(), '.config/agent-console.env')].find((f) => fs.existsSync(f)) ??
  path.join(os.homedir(), '.config/hydor.env');

/**
 * The settings of the server the `hydor` command acts on, filled into `env` (what is set there already wins). Inside an
 * agent's session, the server that runs the session names itself (HYDOR_SERVER_PORT and HYDOR_DATA_DIR, server/env.ts),
 * and the service's settings file is left alone: it may describe another copy of the app on this computer (a test copy
 * once set itself up as the service, and every agent's `hydor run` went to it). Elsewhere the service's settings apply,
 * so commands act on the same data as the service.
 */
export function cliEnv(env: NodeJS.ProcessEnv, settingsFile: () => string): void {
  if (env.HYDOR_SERVER_PORT) {
    env.PORT ??= env.HYDOR_SERVER_PORT;
    if (env.HYDOR_DATA_DIR) env.DATA_DIR ??= env.HYDOR_DATA_DIR;
    return;
  }
  let text: string;
  try {
    text = settingsFile();
  } catch {
    return;
  }
  for (const l of text.split('\n')) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(l);
    if (m && env[m[1]] === undefined) env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}

/**
 * Whether this copy of the app is one being tried out, which never sets itself up to start with the computer: its code or
 * its data in a temporary folder, or started by an agent of a Hydor (whose commands carry HYDOR_SESSION_RUN). Such a copy
 * shares your home with the app you use, so as the service it would come back at every boot beside it.
 */
export function trialCopy(appRoot: string, dataDir: string, env: NodeJS.ProcessEnv, tmp = os.tmpdir()): boolean {
  if (env.HYDOR_SESSION_RUN) return true;
  const temps = [...new Set([tmp, '/tmp', '/var/tmp'])].map((d) => path.resolve(d) + path.sep);
  const inTemp = (p: string) => temps.some((t) => (path.resolve(p) + path.sep).startsWith(t));
  return inTemp(appRoot) || inTemp(dataDir);
}

/** The unit that runs the app in `root` with this Node. */
export function unitText(root: string): string {
  return `[Unit]
Description=Hydor
After=network-online.target

[Service]
WorkingDirectory=${root}
Environment=NODE_ENV=production
# PORT, HOST, DATA_DIR, ALLOWED_ORIGINS and the like, one per line (optional).
EnvironmentFile=-${ENV_FILE}
ExecStart=${process.execPath} ${path.join(root, 'dist/server/index.js')}
Restart=on-failure
# Live agents run in their own processes and must outlive restarts of the web server.
KillMode=process
# Those processes and what agents start share the service: one of them running out of memory is ended alone, and the
# app goes on (by default the service manager stops the whole service then, the app with it).
OOMPolicy=continue

[Install]
WantedBy=default.target
`;
}
