// Checks that the desktop apps are packed so that each system offers Hydor as a browser (Hydor as the default browser): http and
// https links and HTML files on macOS (Info.plist), Windows (the registry entries of resources/installer.nsh, which the NSIS
// installer runs) and Linux (the .desktop entry's MimeType and Exec). Without arguments it reads the packing config
// (desktop/electron-builder.cjs) and the installer script, which is what a pull request changes; with the built files it reads
// those too:
//   node desktop/scripts/registration-check.mjs
//   node desktop/scripts/registration-check.mjs --plist dist/mac/Hydor.app/Contents/Info.plist
//   node desktop/scripts/registration-check.mjs --nsis path/to/the/generated/installer.nsi
//   node desktop/scripts/registration-check.mjs --deb dist/Hydor-1.2.3-amd64.deb      (needs dpkg-deb)
//   node desktop/scripts/registration-check.mjs --desktop path/to/hydor.desktop
//   node desktop/scripts/registration-check.mjs --app dist/linux-unpacked/hydor      (the packed program, or Hydor.app)
// It also checks that every module the app's main file loads is in the config's `files`, or the packed app would not start,
// and that the packed app gives the HTML files it opens no extra rights (the Electron fuse; scripts/fuse-check.mjs shows
// what it stops).
// Needs `npm ci` in desktop/ only for --plist (it reads the plist with electron-builder's own parser) and --app.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const desktop = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

let failed = 0;
let passed = 0;
const queue = [];
/** Checks run in the order given, once all are set up (some read files or parse a plist and so are async). */
const check = (name, fn) => queue.push([name, fn]);
const need = (cond, what) => {
  if (!cond) throw new Error(what);
};

const config = require(path.join(desktop, 'electron-builder.cjs'));

// ---- macOS -----------------------------------------------------------------------------------------------------------

/** What an Info.plist (built, or the config's extendInfo) must say. */
function macChecks(info, where) {
  const schemes = (info.CFBundleURLTypes || []).flatMap((t) => t.CFBundleURLSchemes || []);
  need(schemes.includes('http') && schemes.includes('https'), `${where}: CFBundleURLTypes has ${JSON.stringify(schemes)}, wanted http and https`);
  const types = info.CFBundleDocumentTypes || [];
  const exts = types.flatMap((t) => t.CFBundleTypeExtensions || []);
  for (const e of ['html', 'htm', 'xhtml']) need(exts.includes(e), `${where}: CFBundleDocumentTypes lacks .${e} (has ${exts.join(', ')})`);
  const uti = types.flatMap((t) => t.LSItemContentTypes || []);
  need(uti.includes('public.html'), `${where}: CFBundleDocumentTypes lacks public.html`);
  // As an alternate: Safari or Chrome keep the files people opened with them.
  need(types.every((t) => t.LSHandlerRank === 'Alternate' || t.LSHandlerRank === undefined), `${where}: HTML files are taken by rank ${types.map((t) => t.LSHandlerRank)}, wanted Alternate`);
  need(info.LSMultipleInstancesProhibited === true, `${where}: LSMultipleInstancesProhibited is off: a link would start a second Hydor`);
}
check('macOS: the config puts http and https and the HTML file types in Info.plist', () => macChecks(config.mac.extendInfo, 'mac.extendInfo'));
if (arg('--plist')) {
  check(`macOS: the built Info.plist (${arg('--plist')})`, () => {
    const { parsePlistFile } = require(path.join(desktop, 'node_modules/app-builder-lib/out/util/plist.js'));
    return parsePlistFile(arg('--plist')).then((info) => macChecks(info, 'Info.plist'));
  });
}

// ---- Windows ---------------------------------------------------------------------------------------------------------

/** The registry lines of the installer script: what must be written, and what the uninstaller takes away. */
function winChecks(script, where) {
  const writes = [...script.matchAll(/WriteReg(?:Str|DWORD)\s+HKCU\s+"([^"]+)"\s+"([^"]*)"\s+(.+)/g)].map((m) => ({ key: m[1], name: m[2], value: m[3].trim() }));
  const has = (key, name, value) => writes.some((w) => w.key === key && w.name === name && (value === undefined || w.value.includes(value)));
  const caps = 'Software\\Clients\\StartMenuInternet\\Hydor\\Capabilities';
  for (const s of ['http', 'https']) need(has(`${caps}\\URLAssociations`, s, 'HydorURL'), `${where}: no URLAssociations ${s} = HydorURL under HKCU`);
  for (const e of ['.htm', '.html', '.xhtml', '.xht', '.shtml']) need(has(`${caps}\\FileAssociations`, e, 'HydorHTML'), `${where}: no FileAssociations ${e} = HydorHTML`);
  need(has('Software\\RegisteredApplications', 'Hydor', 'Software\\Clients\\StartMenuInternet\\Hydor\\Capabilities'), `${where}: RegisteredApplications does not point at the Capabilities`);
  need(has(caps, 'ApplicationName', 'Hydor'), `${where}: Capabilities has no ApplicationName`);
  need(has(`${caps}\\StartMenu`, 'StartMenuInternet', 'Hydor'), `${where}: Capabilities has no StartMenu entry`);
  for (const prog of ['HydorURL', 'HydorHTML']) {
    const cmd = writes.find((w) => w.key === `Software\\Classes\\${prog}\\shell\\open\\command`);
    need(cmd && /\$appExe/.test(cmd.value) && /%1/.test(cmd.value), `${where}: ${prog} has no open command with the program and %1 (${cmd && cmd.value})`);
  }
  need(has('Software\\Classes\\HydorURL', 'URL Protocol'), `${where}: HydorURL has no URL Protocol value`);
  // Nothing under HKLM (the installer is for the person's own account) and no claim on a file type's own key.
  need(!/WriteReg\w+\s+HKLM/.test(script), `${where}: writes under HKLM, but the installer is per user`);
  need(!writes.some((w) => /^Software\\Classes\\\.(?:html?|xhtml)$/i.test(w.key) || /^Software\\Classes\\(?:http|https)(\\|$)/i.test(w.key)), `${where}: takes a file type's or a scheme's own class key instead of offering the app`);
  // The uninstaller removes them, except while updating (the person's choice names HydorURL).
  const un = /!macro customUnInstall([\s\S]*?)!macroend/.exec(script);
  need(un, `${where}: no customUnInstall`);
  for (const key of ['Software\\Clients\\StartMenuInternet\\Hydor', 'Software\\Classes\\HydorURL', 'Software\\Classes\\HydorHTML']) need(un[1].includes(`DeleteRegKey HKCU "${key}"`), `${where}: the uninstaller keeps ${key}`);
  need(un[1].includes('DeleteRegValue HKCU "Software\\RegisteredApplications" "Hydor"'), `${where}: the uninstaller keeps the RegisteredApplications value`);
  need(/\$\{ifNot\}\s+\$\{isUpdated\}/.test(un[1]), `${where}: the uninstaller removes them while updating too`);
  need(/!macro customInstall/.test(script), `${where}: no customInstall`);
}
const include = config.nsis.include && path.resolve(desktop, config.nsis.include);
check('Windows: the NSIS include script writes the capabilities, ProgIDs and the RegisteredApplications value under HKCU', () => {
  need(include && fs.existsSync(include), `nsis.include points nowhere (${config.nsis.include})`);
  winChecks(fs.readFileSync(include, 'utf8'), 'installer.nsh');
});
check('Windows: the config leaves `protocols` and `fileAssociations` out (they write scheme and file-type class keys, not capabilities)', () => {
  for (const [where, o] of [['top level', config], ['win', config.win], ['nsis', config.nsis]]) {
    need(!o.protocols && !o.fileAssociations, `${where} has protocols or fileAssociations`);
  }
});
check('Windows: Make default opens the page at Hydor’s entry (the name the capabilities are registered under)', async () => {
  const { windowsSettings } = require(path.join(desktop, 'links.cjs'));
  const caps = fs.readFileSync(include, 'utf8');
  need(windowsSettings('10.0.22631').endsWith('registeredAppUser=Hydor') && /"ApplicationName" "Hydor"/.test(caps) && /RegisteredApplications" "Hydor"/.test(caps), 'the name in ms-settings: is not the registered one');
});
if (arg('--nsis')) {
  check(`Windows: the generated installer script (${arg('--nsis')}) has the macro in it`, () => {
    const s = fs.readFileSync(arg('--nsis'), 'utf8');
    need(s.includes('Software\\Clients\\StartMenuInternet\\Hydor\\Capabilities\\URLAssociations') && /!insertmacro customInstall/.test(s), 'the installer does not include the registry lines');
  });
}

// ---- Linux -----------------------------------------------------------------------------------------------------------

/** The .desktop entry (built, or what the AppImage press writes) must offer http, https and HTML, and take the address as an argument. */
function linuxChecks(entry, where) {
  const mime = (/^MimeType=(.*)$/m.exec(entry) || [])[1] || '';
  for (const t of ['x-scheme-handler/http', 'x-scheme-handler/https', 'text/html']) need(mime.split(';').includes(t), `${where}: MimeType lacks ${t} (${mime})`);
  const exec = (/^Exec=(.*)$/m.exec(entry) || [])[1] || '';
  need(/%[uU]\b/.test(exec), `${where}: Exec has no %U, so an address cannot be handed over (${exec})`);
  need(((/^Categories=(.*)$/m.exec(entry) || [])[1] || '').split(';').includes('WebBrowser'), `${where}: Categories lacks WebBrowser`);
}
check('Linux: the config names the MIME types of the .desktop entry', () => {
  const t = config.linux.mimeTypes || [];
  for (const m of ['x-scheme-handler/http', 'x-scheme-handler/https', 'text/html', 'application/xhtml+xml']) need(t.includes(m), `linux.mimeTypes lacks ${m}`);
  need(config.linux.executableName === 'hydor', 'the entry is hydor.desktop only while executableName is hydor');
});
check('Linux: the entry an AppImage press writes offers the same', () => {
  const { appImageEntry } = require(path.join(desktop, 'links.cjs'));
  linuxChecks(appImageEntry('/home/p/Hydor.AppImage', 'hydor'), 'appImageEntry');
});
if (arg('--desktop')) check(`Linux: ${arg('--desktop')}`, () => linuxChecks(fs.readFileSync(arg('--desktop'), 'utf8'), 'hydor.desktop'));
if (arg('--deb')) {
  check(`Linux: the .deb's entry (${arg('--deb')})`, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-registration-'));
    try {
      execFileSync('dpkg-deb', ['-x', arg('--deb'), dir]);
      const entry = path.join(dir, 'usr/share/applications/hydor.desktop');
      need(fs.existsSync(entry), 'the package has no usr/share/applications/hydor.desktop');
      linuxChecks(fs.readFileSync(entry, 'utf8'), 'hydor.desktop');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}

// ---- the files it opens ------------------------------------------------------------------------------------------------

check('file:// pages get no extra rights: the config turns the grantFileProtocolExtraPrivileges fuse off', () => {
  need(config.electronFuses?.grantFileProtocolExtraPrivileges === false, `electronFuses.grantFileProtocolExtraPrivileges is ${config.electronFuses?.grantFileProtocolExtraPrivileges}: an opened .html file could read your other files`);
});
if (arg('--app')) {
  check(`file:// pages get no extra rights: the fuse is off in the packed program (${arg('--app')})`, async () => {
    const { getCurrentFuseWire, FuseV1Options } = require(require.resolve('@electron/fuses', { paths: [desktop] }));
    const wire = await getCurrentFuseWire(path.resolve(arg('--app')));
    const state = wire[FuseV1Options.GrantFileProtocolExtraPrivileges];
    // The program keeps a fuse as the character '0' (off) or '1' (on).
    need(state === 48, `GrantFileProtocolExtraPrivileges is ${{ 48: 'Disabled', 49: 'Enabled', 114: 'Removed' }[state] ?? state}`);
  });
}

// ---- the packed app starts ---------------------------------------------------------------------------------------------

check('every module the app\'s files load is packed (config `files`)', () => {
  const packed = new Set(config.files);
  const seen = new Set();
  const walk = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    need(packed.has(file), `${file} is loaded but not in electron-builder.cjs files`);
    for (const m of fs.readFileSync(path.join(desktop, file), 'utf8').matchAll(/require\('\.\/([\w.-]+\.cjs)'\)/g)) walk(m[1]);
  };
  walk('main.cjs');
  walk('preload.cjs');
  need(seen.has('links.cjs'), 'main.cjs does not load links.cjs');
});

for (const [name, fn] of queue) {
  try {
    await fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n     ${String(e.message).split('\n').join('\n     ')}`);
  }
}
console.log(`\n${passed} ok, ${failed} failed`);
process.exit(failed ? 1 : 0);
