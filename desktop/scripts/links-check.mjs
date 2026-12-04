// Hydor as the default browser, in the real app (desktop/main.cjs, preload.cjs): the dev app runs with a stand-in for its server
// (links-server.cjs, whose page does what the web app does) and checks, on Linux with a display or xvfb-run:
//   - a link in the command line at start reaches the page, once it listens, and the window shows although it started hidden;
//   - a second start with links (the system opening a link while Hydor runs) reaches the running app's page, the same address
//     only once, an .html file as a file:// address, and javascript: and flags not at all;
//   - the page learns the state of the default browser through the bridge, and Make default has nothing to do without an install;
//   - while Hydor is the default (the system's answer faked as yes), a link the app would send to the default browser, from a
//     window.open or a navigation of its own page, is a tab here, not a trip through the system: it reaches the page as a link.
//   node desktop/scripts/links-check.mjs
// Needs `electron` in desktop/node_modules (npm ci there) and xvfb-run without a display. Linux only.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const desktop = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
if (process.platform !== 'linux') {
  console.log('This check runs on Linux (it fakes xdg-settings).');
  process.exit(0);
}
const electron = path.join(desktop, 'node_modules/.bin/electron');
if (!fs.existsSync(electron)) {
  console.error(`No Electron in desktop/node_modules (run npm ci there): ${electron}`);
  process.exit(2);
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-links-check-'));
const noDisplay = !process.env.DISPLAY;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const ok = (cond, what) => {
  if (cond) console.log(`ok   ${what}`);
  else {
    failed++;
    console.log(`FAIL ${what}`);
  }
};

/** One run of the app: its folders, the file its page reports to, the file that takes commands for the page. */
function start(name, { fake, links = [] }) {
  const home = path.join(tmp, name, 'home');
  fs.mkdirSync(home, { recursive: true });
  const logFile = path.join(tmp, name, 'seen.log');
  const cmdFile = path.join(tmp, name, 'cmd.js');
  const user = path.join(tmp, name, 'user');
  const env = {
    ...process.env,
    CUDA_VISIBLE_DEVICES: '',
    HOME: home,
    XDG_CONFIG_HOME: path.join(home, '.config'),
    XDG_DATA_HOME: path.join(home, '.local/share'),
    XDG_CACHE_HOME: path.join(home, '.cache'),
    DATA_DIR: path.join(tmp, name, 'data'),
    HYDOR_DESKTOP_NO_COMMAND: '1',
    HYDOR_DESKTOP_SERVER_ENTRY: path.join(desktop, 'scripts/links-server.cjs'),
    HYDOR_DESKTOP_FAKE_DEFAULT: fake,
    LINKS_LOG: logFile,
    LINKS_CMD: cmdFile,
  };
  fs.writeFileSync(logFile, '');
  const argv = [desktop, `--user-data-dir=${user}`, '--no-sandbox', '--disable-gpu'];
  const spawnWith = (extra, cwd) => {
    const args = [...argv, ...extra];
    const child = noDisplay ? spawn('xvfb-run', ['-a', electron, ...args], { env, cwd, stdio: ['ignore', 'pipe', 'pipe'], detached: true }) : spawn(electron, args, { env, cwd, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    const done = new Promise((r) => child.on('exit', (code) => r({ code, out })));
    return { child, done, out: () => out };
  };
  const first = spawnWith(['--hidden', ...links], tmp);
  const seen = () => fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const waitFor = async (pred, what, ms = 40_000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      if (pred(seen())) return true;
      await sleep(200);
    }
    failed++;
    console.log(`FAIL ${what} (waited ${ms / 1000} s; saw ${JSON.stringify(seen())})\nthe app said:\n${first.out().split('\n').slice(-12).join('\n')}`);
    return false;
  };
  const stop = () => {
    try {
      process.kill(-first.child.pid, 'SIGKILL');
    } catch {}
  };
  return { first, spawnWith, seen, waitFor, stop, cmd: (js) => fs.writeFileSync(cmdFile, js), logFile };
}

const links = (s) => s.filter((x) => x.kind === 'link').map((x) => x.value);

try {
  if (!process.argv.includes('--only-default')) {
  // ---- another browser is the default -----------------------------------------------------------------------------
  fs.writeFileSync(path.join(tmp, 'a page.html'), '<title>a page</title>');
  const a = start('no', { fake: 'no', links: ['--no-warnings', 'https://example.com/cold', 'javascript:alert(1)', 'https://example.com/cold'] });
  if (await a.waitFor((s) => links(s).length >= 1, 'a link in the command line reaches the page')) {
    ok(links(a.seen()).join() === 'https://example.com/cold', 'the cold-start link arrives once, and javascript: and the flag are dropped');
  }
  await a.waitFor((s) => s.some((x) => x.kind === 'state'), 'the page reads the default browser state');
  const state = a.seen().find((x) => x.kind === 'state')?.value;
  ok(state && state.state === 'no' && state.can === true && state.how === 'now', `the state reaches the page through the bridge (${JSON.stringify(state)})`);
  // The system opens a link while Hydor runs: a second start, which hands over its command line and quits.
  const second = a.spawnWith(['https://example.com/second', 'javascript:alert(1)', '--hidden', 'https://example.com/second', 'https://example.org/other', 'a page.html', 'data:text/html,<b>x</b>'], tmp);
  const res = await second.done;
  ok(res.code === 0, `the second start quits at once (exit ${res.code})`);
  await a.waitFor((s) => links(s).length >= 4, 'the second start’s links reach the running app’s page');
  ok(
    JSON.stringify(links(a.seen())) === JSON.stringify(['https://example.com/cold', 'https://example.com/second', 'https://example.org/other', `file://${tmp}/a%20page.html`]),
    `second start: each page once, in order, the .html file as a file:// address (${JSON.stringify(links(a.seen()))})`,
  );
  a.stop();
  await sleep(500);
  }

  // ---- Hydor is the default: no loop through the system -------------------------------------------------------------
  // (A link at start opens the window, which would stay closed otherwise: started hidden, with no password to choose.)
  const b = start('yes', { fake: 'yes', links: ['https://start.example/'] });
  await b.waitFor((s) => s.some((x) => x.kind === 'state'), 'the page reads the state (yes)');
  ok(b.seen().find((x) => x.kind === 'state')?.value.state === 'yes', 'the state says Hydor is the default');
  await b.waitFor((s) => s.some((x) => x.kind === 'loaded'), 'the page loaded');
  // A link in the app's own page that would open in the system's browser (window.open, a navigation): here instead.
  b.cmd(`window.open('https://loop.example/popup')`);
  await b.waitFor((s) => links(s).includes('https://loop.example/popup'), 'window.open of an outside address opens a tab here (no trip through the system)');
  b.cmd(`location.href = 'https://loop.example/navigated'`);
  await b.waitFor((s) => links(s).includes('https://loop.example/navigated'), 'a navigation to an outside address opens a tab here too');
  b.cmd(`window.open('mailto:someone@example.com'); window.open('javascript:alert(1)')`);
  await sleep(1500);
  ok(!links(b.seen()).some((l) => /mailto|javascript/.test(l)), 'mailto: and javascript: are not tabs (mailto goes to the system’s mail app)');
  b.stop();
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} failed` : '\nall ok');
process.exit(failed ? 1 : 0);
