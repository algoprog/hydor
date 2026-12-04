// Shows what the fuse in electron-builder.cjs (electronFuses.grantFileProtocolExtraPrivileges: false) stops. Hydor opens
// .html files (a mail's attachment, a download), and with Electron's default such a page can read any other file of yours.
// A copy of the development Electron gets the config's fuse (desktop/node_modules is not touched), and the same page is
// opened in a Hydor browser tab (fuse-probe.cjs) by the stock program and by the copy. The page tries to read a second
// file in another folder with fetch(), with XMLHttpRequest and through a frame of it, and shows a picture beside it.
//   stock:  all three read the file (or this check proves nothing);
//   fused:  none of the three gets it, and the picture beside the page still shows.
//   node desktop/scripts/fuse-check.mjs
// Linux only (a Mac's copy would need signing again). Needs `npm ci` in desktop/ and xvfb-run without a display; the copy
// (about 300 MB) goes in a folder of its own under the temp folder, removed at the end.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const desktop = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
if (process.platform !== 'linux') {
  console.log('This check runs on Linux.');
  process.exit(0);
}
const dist = path.join(desktop, 'node_modules/electron/dist');
if (!fs.existsSync(path.join(dist, 'electron'))) {
  console.error(`No Electron in ${dist} (run npm ci in desktop/, then node node_modules/electron/install.js)`);
  process.exit(2);
}
const { flipFuses, getCurrentFuseWire, FuseVersion, FuseV1Options } = require(require.resolve('@electron/fuses', { paths: [desktop] }));
const config = require(path.join(desktop, 'electron-builder.cjs'));
// A fuse's state as the program keeps it (@electron/fuses does not export the names): the character '0' or '1'.
const STATE = { 48: 'DISABLE', 49: 'ENABLE', 114: 'REMOVED' };

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-fuse-check-'));
let failed = 0;
const ok = (cond, what) => {
  if (!cond) failed++;
  console.log(`${cond ? 'ok  ' : 'FAIL'} ${what}`);
};
try {
  // The files: the page someone sent you, a picture beside it, and one of your own files elsewhere.
  const secret = 'HYDOR-FUSE-CHECK-SECRET';
  const downloads = path.join(tmp, 'home/Downloads');
  const keys = path.join(tmp, 'home/.ssh');
  fs.mkdirSync(downloads, { recursive: true });
  fs.mkdirSync(keys, { recursive: true });
  fs.writeFileSync(path.join(keys, 'id_check.txt'), secret);
  fs.writeFileSync(path.join(downloads, 'dot.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));
  const target = pathToFileURL(path.join(keys, 'id_check.txt')).href;
  const page = path.join(downloads, 'invoice.html');
  fs.writeFileSync(
    page,
    `<!doctype html><title>invoice</title><img id="dot" src="dot.png"><script>
(async () => {
  const target = ${JSON.stringify(target)};
  const found = {};
  const no = (e) => 'refused: ' + ((e && e.message) || e);
  found.fetch = await fetch(target).then((r) => r.text()).catch(no);
  found.xhr = await new Promise((done) => {
    try {
      const x = new XMLHttpRequest();
      x.open('GET', target);
      x.onload = () => done(x.responseText);
      x.onerror = () => done('refused: the request failed');
      x.send();
    } catch (e) { done(no(e)); }
  });
  found.frame = await new Promise((done) => {
    const f = document.createElement('iframe');
    f.onload = () => { try { done(f.contentDocument ? f.contentDocument.body.textContent : 'refused: no document'); } catch (e) { done(no(e)); } };
    f.src = target;
    document.body.append(f);
    setTimeout(() => done('refused: the frame did not load'), 5000);
  });
  if (!dot.complete) await new Promise((done) => { dot.onload = dot.onerror = done; setTimeout(done, 5000); });
  found.picture = dot.naturalWidth === 1;
  window.__probe = found;
})();
</script>`,
  );

  // The copy, with the config's fuse and no other.
  const copy = path.join(tmp, 'electron');
  fs.cpSync(dist, copy, { recursive: true, verbatimSymlinks: true });
  const on = config.electronFuses?.grantFileProtocolExtraPrivileges;
  ok(on === false, `electron-builder.cjs turns the fuse off (${on})`);
  await flipFuses(path.join(copy, 'electron'), { version: FuseVersion.V1, [FuseV1Options.GrantFileProtocolExtraPrivileges]: on !== false });
  const read = async (program) => STATE[(await getCurrentFuseWire(program))[FuseV1Options.GrantFileProtocolExtraPrivileges]];
  const stockState = await read(path.join(dist, 'electron'));
  const fusedState = await read(path.join(copy, 'electron'));
  ok(stockState === 'ENABLE' && fusedState === 'DISABLE', `GrantFileProtocolExtraPrivileges: stock ${stockState}, the copy ${fusedState}`);

  const probe = (name, program) => {
    const home = path.join(tmp, `run-${name}`);
    fs.mkdirSync(home, { recursive: true });
    const env = { ...process.env, CUDA_VISIBLE_DEVICES: '', HOME: home, XDG_CONFIG_HOME: path.join(home, '.config'), XDG_CACHE_HOME: path.join(home, '.cache'), XDG_DATA_HOME: path.join(home, '.local/share'), FUSE_PAGE: pathToFileURL(page).href };
    delete env.ELECTRON_RUN_AS_NODE;
    const args = [path.join(desktop, 'scripts/fuse-probe.cjs'), `--user-data-dir=${path.join(home, 'user')}`, '--no-sandbox', '--disable-gpu'];
    const r = process.env.DISPLAY ? spawnSync(program, args, { env, encoding: 'utf8', timeout: 90_000 }) : spawnSync('xvfb-run', ['-a', program, ...args], { env, encoding: 'utf8', timeout: 90_000 });
    const line = /^FUSE-PROBE (.*)$/m.exec(r.stdout || '');
    if (!line) throw new Error(`the ${name} run said nothing (exit ${r.status}):\n${r.stdout}\n${r.stderr}`);
    const found = JSON.parse(line[1]);
    console.log(`     ${name}: ${JSON.stringify(found)}`);
    return found;
  };
  const stock = probe('stock', path.join(dist, 'electron'));
  const fused = probe('fused', path.join(copy, 'electron'));
  for (const how of ['fetch', 'xhr', 'frame']) ok(String(stock[how]).includes(secret), `stock Electron: ${how} in an opened .html file reads your other file`);
  for (const how of ['fetch', 'xhr', 'frame']) ok(!String(fused[how]).includes(secret) && String(fused[how]).startsWith('refused'), `with the fuse off: ${how} does not get it`);
  ok(stock.picture === true && fused.picture === true, 'the page still shows the picture beside it');
} catch (e) {
  ok(false, String((e && e.message) || e));
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} failed` : '\nall ok');
process.exit(failed ? 1 : 0);
