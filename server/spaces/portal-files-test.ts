// Script tests for Phase 1 sharing & portal extensions:
// - View-only role ('view') enforcement across project, page, file, and folder shares
// - Anonymous / "anyone with the link" links + X-Hydor-Guest-Name header
// - Password-protected links (locked response, unlock endpoint, brute-force rate limit, HMAC key verification, password change/removal)
// - Standalone file & folder sharing (/api/files/shares, GET /api/shares)
// - Strict path-containment security (../ traversal, absolute paths, escaping symlinks, .git & dotfiles, internal symlinks to .git/.env, no host path leakage)
// - File streaming (Range requests, MIME, X-Content-Type-Options: nosniff, Content-Disposition: attachment for HTML/SVG)
// - Text file editing via PUT /p-api/:token/files/write (atomic write, expectedMtime conflict, binary/PDF rejection)
// - Project share includeFiles option (off by default, enables /files/* when true)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Fastify from 'fastify';
import type { PortalFileList, PortalFileRead, PortalLockedView, PortalView, ProjectShare } from '../../shared/share.ts';
import { openDb } from '../db.ts';
import type { Deps } from '../features/types.ts';
import { pages } from '../pages/index.ts';
import { createPage } from '../pages/store.ts';
import { createSpace } from './index.ts';
import { sharing } from './share.ts';

if (!process.env.DATA_DIR?.startsWith('/tmp/')) {
  console.error('Run with DATA_DIR=/tmp/… so nothing touches real data.');
  process.exit(2);
}

const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'hydor-portal-files-test-')));
const projectDir = path.join(tmp, 'project');
const outsideDir = path.join(tmp, 'outside');
const sharedSub = path.join(projectDir, 'docs');
fs.mkdirSync(sharedSub, { recursive: true });
fs.mkdirSync(path.join(projectDir, '.git'), { recursive: true });
fs.mkdirSync(outsideDir, { recursive: true });

// Files inside projectDir
fs.writeFileSync(path.join(projectDir, 'readme.md'), '# Project Readme\n\nHello world.\n');
fs.writeFileSync(path.join(sharedSub, 'notes.txt'), 'Initial notes\n');
fs.writeFileSync(path.join(sharedSub, 'page.html'), '<html><body><script>alert(1)</script><h1>Hi</h1></body></html>');
fs.writeFileSync(path.join(sharedSub, 'diagram.svg'), '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
fs.writeFileSync(path.join(projectDir, '.git', 'config'), '[core]\n  token = supersecret\n');
fs.writeFileSync(path.join(projectDir, '.env'), 'SECRET_KEY=topsecret\n');

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
fs.writeFileSync(path.join(sharedSub, 'tiny.png'), png);
fs.writeFileSync(path.join(sharedSub, 'doc.pdf'), '%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');

// Outside secret file & folder
fs.writeFileSync(path.join(outsideDir, 'secret.txt'), 'OUTSIDE SECRET DATA');
fs.mkdirSync(path.join(outsideDir, 'nested'), { recursive: true });
fs.writeFileSync(path.join(outsideDir, 'nested', 'key.pem'), 'PRIVATE KEY');

// Symlinks inside projectDir (escaping and hidden-targeting)
fs.symlinkSync(path.join(outsideDir, 'secret.txt'), path.join(projectDir, 'escape-file.txt'));
fs.symlinkSync(outsideDir, path.join(projectDir, 'escape-dir'));
fs.symlinkSync(path.join(projectDir, '.git', 'config'), path.join(projectDir, 'sneaky-git.txt'));
fs.symlinkSync(path.join(projectDir, '.env'), path.join(projectDir, 'sneaky-env.txt'));
fs.symlinkSync(path.join(outsideDir, 'nonexistent.txt'), path.join(projectDir, 'broken-link.txt'));
// Safe internal symlink
fs.symlinkSync(path.join(sharedSub, 'notes.txt'), path.join(projectDir, 'safe-link.txt'));

const db = openDb(path.join(tmp, 'test.db'));
const app = Fastify({ bodyLimit: 40 * 1024 * 1024 });
app.removeContentTypeParser('application/json');
app.addContentTypeParser('application/json', { parseAs: 'string' }, (_r, b, done) => {
  try {
    done(null, String(b).trim() ? JSON.parse(String(b)) : {});
  } catch (e) {
    done(e as Error, undefined);
  }
});
app.setErrorHandler((err: Error & { status?: number; statusCode?: number; extra?: Record<string, unknown> }, _req, reply) =>
  reply.code(err.status ?? err.statusCode ?? 500).send({ error: err.message, ...(err.extra ?? {}) }),
);

const notices: { title: string; body: string; url: string }[] = [];
const deps = {
  app,
  db,
  sessions: {
    summary: () => null,
    timeline: async () => ({ parser: { items: [] } }),
    emit: (e: string, n: any) => e === 'notify' && notices.push(n),
    deliverOrQueue: async () => {},
  },
  broadcast: () => {},
  toSubscribers() {},
  publicBase: () => 'https://naget.example',
} as unknown as Deps;
pages.routes!(deps);
sharing.routes!(deps);
await app.ready();

const space = createSpace(db, { name: 'Collab Research', folder: projectDir });
const doc = createPage(db, { title: 'Design Doc', kind: 'doc', model: { markdown: '# Intro\n\nSome text.' }, by: 'agent', space: space.id });
const htmlPage = createPage(db, { title: 'App Page', html: '<!doctype html><html><body><p>Hello</p></body></html>', by: 'agent', space: space.id });

let passed = 0;
let failed = 0;
const ok = (cond: unknown, what: string) => {
  if (cond) passed++;
  else {
    failed++;
    console.log(`FAIL ${what}`);
  }
};
const HOST = 'app.test';
const req = (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, body?: unknown, headers: Record<string, string> = {}) =>
  app.inject({ method, url, payload: body === undefined ? undefined : JSON.stringify(body), headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), host: HOST, ...headers } });
const from = (ip: string) => ({ 'x-forwarded-for': ip });

// ---- 1. View-only role enforcement -------------------------------------------------------------------
{
  const r = await req('POST', `/api/projects/${space.id}/shares`, { name: 'Viewer', role: 'view' });
  ok(r.statusCode === 200, `create view-only share: ${r.body}`);
  const vShare = r.json() as { share: ProjectShare; token: string };
  ok(vShare.share.role === 'view', 'role is view');

  const V = `/p-api/${vShare.token}`;
  const pv = (await req('GET', V)).json() as PortalView;
  ok(pv.me.role === 'view' && pv.items.length === 2, 'portal opens for view-only');
  ok(!pv.includeFiles, 'project share has includeFiles off by default');

  ok((await req('POST', `${V}/items/${doc.id}/comments`, { text: 'Cannot comment' })).statusCode === 403, 'view-only cannot comment on doc');
  ok((await req('POST', `${V}/pages/${htmlPage.id}/comments`, { ops: [{ text: 'Nope' }] })).statusCode === 403, 'view-only cannot comment on html page');
  ok((await req('POST', `${V}/items/${doc.id}/versions`, { model: { markdown: 'Hack' }, base: 1 })).statusCode === 403, 'view-only cannot save version');
  ok((await req('POST', `${V}/pages/assets`, { data: `data:image/png;base64,${png.toString('base64')}` })).statusCode === 403, 'view-only cannot upload assets');
  ok((await req('GET', `${V}/files/list`)).statusCode === 403, 'project share without includeFiles cannot list files');

  const pOnly = (await req('POST', `/api/pages/${doc.id}/shares`, { name: 'PageViewer', role: 'view' })).json() as { token: string };
  ok((await req('POST', `/p-api/${pOnly.token}/items/${doc.id}/comments`, { text: 'No' })).statusCode === 403, 'standalone page view-only cannot comment');
}

// ---- 2. Anonymous links + X-Hydor-Guest-Name ---------------------------------------------------------
{
  const r = await req('POST', `/api/projects/${space.id}/shares`, { anonymous: true, role: 'comment' });
  ok(r.statusCode === 200, `create anonymous link without name: ${r.body}`);
  const anon = r.json() as { share: ProjectShare; token: string };
  ok(anon.share.anonymous === true && anon.share.name === 'Anyone with the link', 'anonymous name defaults to Anyone with the link');

  const A = `/p-api/${anon.token}`;
  const vDefault = (await req('GET', A)).json() as PortalView;
  ok(vDefault.me.anonymous === true && vDefault.me.name === 'Anonymous', 'anonymous visitor defaults to Anonymous');

  const vNamed = (await req('GET', A, undefined, { 'x-hydor-guest-name': '  Alex\n  Smith  ' })).json() as PortalView;
  ok(vNamed.me.name === 'Alex Smith', 'X-Hydor-Guest-Name sets sanitized display name');

  const cRes = await req('POST', `${A}/items/${doc.id}/comments`, { text: 'Great intro!' }, { 'x-hydor-guest-name': 'Alex Smith' });
  ok(cRes.statusCode === 200, `anonymous visitor with guest name can comment: ${cRes.body}`);
  ok(notices.some((n) => n.body.includes('Alex Smith commented')), 'owner notification uses guest display name');
  // DB record keeps "Anyone with the link"
  const listed = (await req('GET', `/api/projects/${space.id}/shares`)).json() as { shares: ProjectShare[] };
  ok(listed.shares.find((s) => s.id === anon.share.id)?.name === 'Anyone with the link', 'DB keeps Anyone with the link');
}

// ---- 3. Password-protected links ---------------------------------------------------------------------
{
  const r = await req('POST', `/api/projects/${space.id}/shares`, { name: 'Secret Guest', role: 'edit', password: 'correct-horse-battery' });
  ok(r.statusCode === 200, `create password-protected link: ${r.body}`);
  const pw = r.json() as { share: ProjectShare; token: string };
  ok(pw.share.passwordProtected === true && !JSON.stringify(pw).includes('correct-horse-battery') && !JSON.stringify(pw).includes('scrypt$'), 'passwordProtected true and hash never leaked');

  const P = `/p-api/${pw.token}`;
  // Locked without key
  const lockedRes = await req('GET', `${P}?visit=1`, undefined, from('198.51.100.10'));
  ok(lockedRes.statusCode === 200, 'GET /p-api/:token returns 200 when locked');
  const lockedJson = lockedRes.json() as PortalLockedView;
  ok(lockedJson.locked === true && lockedJson.title === 'Collab Research' && lockedJson.kind === 'project', `locked payload: ${lockedRes.body}`);
  const sharesBefore = (await req('GET', `/api/projects/${space.id}/shares`)).json() as { shares: ProjectShare[] };
  ok(sharesBefore.shares.find((s) => s.id === pw.share.id)?.views === 0, 'locked GET does not count a visit');

  // Subroutes rejected with 401 locked
  const itemBlocked = await req('GET', `${P}/items/${doc.id}`);
  ok(itemBlocked.statusCode === 401 && itemBlocked.json().locked === true, 'subroute without key returns 401 locked');

  // Tampered key rejected
  ok((await req('GET', `${P}/items/${doc.id}`, undefined, { 'x-hydor-share-key': '9999999999999.badmac' })).statusCode === 401, 'tampered key rejected');
  ok((await req('GET', P, undefined, { 'x-hydor-share-key': '9999999999999.badmac' })).json().locked === true, 'tampered key on root stays locked');

  // Wrong password brute-force protection (10 tries -> 429)
  for (let i = 0; i < 9; i++) {
    const wr = await req('POST', `${P}/unlock`, { password: `wrong-${i}` }, from('198.51.100.20'));
    ok(wr.statusCode === 401, `wrong password ${i + 1} returns 401`);
  }
  const tenth = await req('POST', `${P}/unlock`, { password: 'wrong-10' }, from('198.51.100.20'));
  ok(tenth.statusCode === 429 && /Too many wrong links/.test(tenth.json().error), '10th wrong password triggers linkPause 429');
  ok((await req('POST', `${P}/unlock`, { password: 'correct-horse-battery' }, from('198.51.100.20'))).statusCode === 429, 'paused IP cannot unlock even with right password');

  // Unlock from clean IP
  const unlockRes = await req('POST', `${P}/unlock`, { password: 'correct-horse-battery' }, from('198.51.100.21'));
  ok(unlockRes.statusCode === 200 && unlockRes.json().ok === true && typeof unlockRes.json().key === 'string', 'unlock with right password succeeds');
  const key = unlockRes.json().key as string;

  const unlockedView = await req('GET', `${P}?visit=1`, undefined, { 'x-hydor-share-key': key });
  ok(unlockedView.statusCode === 200 && (unlockedView.json() as PortalView).project?.name === 'Collab Research', 'unlocked GET /p-api/:token returns PortalView');
  const sharesAfter = (await req('GET', `/api/projects/${space.id}/shares`)).json() as { shares: ProjectShare[] };
  ok(sharesAfter.shares.find((s) => s.id === pw.share.id)?.views === 1, 'unlocked visit increments views');
  ok((await req('GET', `${P}/items/${doc.id}`, undefined, { 'x-hydor-share-key': key })).statusCode === 200, 'subroute works with X-Hydor-Share-Key');

  // Changing password invalidates old key
  ok((await req('PATCH', `/api/projects/${space.id}/shares/${pw.share.id}`, { password: 'new-password' })).statusCode === 200, 'owner updates password');
  ok((await req('GET', `${P}/items/${doc.id}`, undefined, { 'x-hydor-share-key': key })).statusCode === 401, 'old unlock key rejected after password change');
  const unlockNew = await req('POST', `${P}/unlock`, { password: 'new-password' }, from('198.51.100.22'));
  ok(unlockNew.statusCode === 200, 'new password unlocks');

  // Removing password makes link open directly
  ok((await req('PATCH', `/api/projects/${space.id}/shares/${pw.share.id}`, { password: null })).json().share.passwordProtected === undefined, 'password removed');
  ok((await req('GET', P)).json().project?.name === 'Collab Research', 'link opens without key after password removal');
}

// ---- 4. Standalone file sharing ----------------------------------------------------------------------
{
  const singlePath = path.join(sharedSub, 'notes.txt');
  ok((await req('POST', '/api/files/shares', { path: singlePath, kind: 'file', role: 'comment' })).statusCode === 400, 'file share rejects comment role');
  ok((await req('POST', '/api/files/shares', { path: singlePath, kind: 'folder', role: 'view' })).statusCode === 400, 'kind mismatch rejected');
  ok((await req('POST', '/api/files/shares', { path: path.join(projectDir, 'missing.txt'), kind: 'file', role: 'view' })).statusCode === 404, 'missing file rejected');

  const r = await req('POST', '/api/files/shares', { path: singlePath, kind: 'file', anonymous: true, role: 'edit' });
  ok(r.statusCode === 200, `create file share: ${r.body}`);
  const fsShare = r.json() as { share: ProjectShare; token: string };
  ok(fsShare.share.item?.kind === 'file' && fsShare.share.role === 'edit', 'file share metadata');

  const listed = (await req('GET', `/api/files/shares?path=${encodeURIComponent(singlePath)}&kind=file`)).json() as { shares: ProjectShare[] };
  ok(listed.shares.length === 1 && listed.shares[0].id === fsShare.share.id, 'GET /api/files/shares lists file shares');

  const allThings = (await req('GET', '/api/shares')).json() as { things: { kind: string; id: string; people: number }[] };
  ok(allThings.things.some((t) => t.kind === 'file' && t.id === singlePath && t.people === 1), 'GET /api/shares includes file share');

  const F = `/p-api/${fsShare.token}`;
  const pv = (await req('GET', F)).json() as PortalView;
  ok(pv.thing?.kind === 'file' && pv.thing.title === 'notes.txt' && !JSON.stringify(pv).includes(tmp), 'file portal view hides host path');
  ok((await req('GET', `${F}/files/list`)).statusCode === 400, 'single file share rejects /files/list');
  ok((await req('GET', `${F}/files/read?path=other.txt`)).statusCode === 403, 'single file share rejects other path');

  const readRes = (await req('GET', `${F}/files/read`)).json() as PortalFileRead;
  ok(readRes.name === 'notes.txt' && readRes.content === 'Initial notes\n' && !readRes.binary && !JSON.stringify(readRes).includes(tmp), 'reads single file without host path');

  // Edit single file
  const writeBadMtime = await req('PUT', `${F}/files/write`, { content: 'Updated\n', expectedMtime: 123 });
  ok(writeBadMtime.statusCode === 409, 'expectedMtime conflict returns 409');
  const writeOk = await req('PUT', `${F}/files/write`, { content: 'Updated notes\n', expectedMtime: readRes.mtime });
  ok(writeOk.statusCode === 200 && fs.readFileSync(singlePath, 'utf8') === 'Updated notes\n' && !JSON.stringify(writeOk.json()).includes(tmp), 'edits single file atomically');

  // Regenerate link and delete
  const remade = await req('POST', `/api/files/shares/${fsShare.share.id}/link`);
  ok(remade.statusCode === 200 && remade.json().token !== fsShare.token, 'remake file share link');
  ok((await req('GET', F)).statusCode === 410, 'old file share token returns 410');
  ok((await req('DELETE', `/api/files/shares/${fsShare.share.id}`)).statusCode === 200, 'delete file share');
}

// ---- 5. Standalone folder sharing & strict path-containment security ---------------------------------
{
  const rView = await req('POST', '/api/files/shares', { path: projectDir, kind: 'folder', name: 'FolderReader', role: 'view' });
  const rEdit = await req('POST', '/api/files/shares', { path: projectDir, kind: 'folder', name: 'FolderEditor', role: 'edit' });
  ok(rView.statusCode === 200 && rEdit.statusCode === 200, 'create folder shares');
  const FV = `/p-api/${rView.json().token}`;
  const FE = `/p-api/${rEdit.json().token}`;

  const pv = (await req('GET', FV)).json() as PortalView;
  ok(pv.thing?.kind === 'folder' && pv.thing.title === 'project' && !JSON.stringify(pv).includes(tmp), 'folder portal view hides host path');

  // List root: must hide .git, .env, escaping symlinks, broken symlinks, sneaky symlinks to .git/.env
  const rootList = (await req('GET', `${FV}/files/list`)).json() as PortalFileList;
  const names = rootList.entries.map((e) => e.name);
  ok(names.includes('docs') && names.includes('readme.md') && names.includes('safe-link.txt'), `lists valid entries: ${names.join(', ')}`);
  ok(!names.includes('.git') && !names.includes('.env') && !names.includes('escape-file.txt') && !names.includes('escape-dir') && !names.includes('sneaky-git.txt') && !names.includes('sneaky-env.txt') && !names.includes('broken-link.txt'), 'hides .git, .env, escaping/broken/sneaky symlinks');
  ok(!JSON.stringify(rootList).includes(tmp), 'list never leaks host path');

  // Subfolder list
  const subList = (await req('GET', `${FV}/files/list?path=docs`)).json() as PortalFileList;
  ok(subList.relPath === 'docs' && subList.entries.some((e) => e.relPath === 'docs/tiny.png'), 'lists subfolder with relPath');

  // Path traversal & symlink attacks
  const attacks = [
    '../outside/secret.txt',
    'docs/../../outside/secret.txt',
    '/etc/passwd',
    '..\\outside\\secret.txt',
    'escape-file.txt',
    'escape-dir/secret.txt',
    'escape-dir/nested/key.pem',
    '.git/config',
    '.env',
    'sneaky-git.txt',
    'sneaky-env.txt',
    'broken-link.txt',
  ];
  for (const a of attacks) {
    const resRead = await req('GET', `${FV}/files/read?path=${encodeURIComponent(a)}`);
    const resRaw = await req('GET', `${FV}/files/raw?path=${encodeURIComponent(a)}`);
    const resWrite = await req('PUT', `${FE}/files/write`, { path: a, content: 'pwned' });
    ok(resRead.statusCode === 403 && !resRead.body.includes(tmp), `read blocked (${resRead.statusCode}): ${a}`);
    ok(resRaw.statusCode === 403 && !resRaw.body.includes(tmp), `raw blocked (${resRaw.statusCode}): ${a}`);
    ok(resWrite.statusCode === 403 && !resWrite.body.includes(tmp), `write blocked (${resWrite.statusCode}): ${a}`);
  }
  // Write through escaping symlink directory to a non-existent file inside outsideDir!
  const escapeNewWrite = await req('PUT', `${FE}/files/write`, { path: 'escape-dir/new-pwn.txt', content: 'pwned' });
  ok(escapeNewWrite.statusCode === 403 && !fs.existsSync(path.join(outsideDir, 'new-pwn.txt')), 'write through escaping symlink dir blocked');
  const escapeNestedNew = await req('PUT', `${FE}/files/write`, { path: 'escape-dir/nonexistent-sub/new-pwn.txt', content: 'pwned' });
  ok(escapeNestedNew.statusCode === 403, 'write through escaping symlink dir + nonexistent subdir blocked');

  // Binary, PDF, and >10MB check
  const binRead = (await req('GET', `${FV}/files/read?path=docs/tiny.png`)).json() as PortalFileRead;
  ok(binRead.binary === true && binRead.content === null && binRead.mime === 'image/png', 'binary file returns metadata only');
  const pdfRead = (await req('GET', `${FV}/files/read?path=docs/doc.pdf`)).json() as PortalFileRead;
  ok(pdfRead.binary === true && pdfRead.mime === 'application/pdf', 'PDF detected as binary');

  // Raw streaming, Range, nosniff, HTML/SVG attachment
  const rawImg = await req('GET', `${FV}/files/raw?path=docs/tiny.png`);
  ok(rawImg.statusCode === 200 && rawImg.headers['x-content-type-options'] === 'nosniff' && rawImg.headers['content-type'] === 'image/png' && rawImg.rawPayload.length === png.length, 'raw serves PNG with nosniff');
  const rawRange = await req('GET', `${FV}/files/raw?path=readme.md`, undefined, { range: 'bytes=0-4' });
  ok(rawRange.statusCode === 206 && rawRange.headers['content-range']?.startsWith('bytes 0-4/') && rawRange.body === '# Pro', `raw supports Range: ${rawRange.statusCode} ${rawRange.body}`);
  ok((await req('GET', `${FV}/files/raw?path=readme.md`, undefined, { range: 'bytes=99999-100000' })).statusCode === 416, 'bad range returns 416');
  const rawHtml = await req('GET', `${FV}/files/raw?path=docs/page.html`);
  ok(rawHtml.statusCode === 200 && /attachment/.test(String(rawHtml.headers['content-disposition'])), 'raw HTML forces Content-Disposition: attachment');
  const rawSvg = await req('GET', `${FV}/files/raw?path=docs/diagram.svg`);
  ok(rawSvg.statusCode === 200 && /attachment/.test(String(rawSvg.headers['content-disposition'])), 'raw SVG forces Content-Disposition: attachment');
  const rawDl = await req('GET', `${FV}/files/raw?path=readme.md&download=1`);
  ok(rawDl.statusCode === 200 && rawDl.headers['content-type'] === 'application/octet-stream' && /attachment/.test(String(rawDl.headers['content-disposition'])), 'download=1 forces octet-stream attachment');

  // View-only cannot write, Edit can write text, Edit cannot overwrite binary/PDF
  ok((await req('PUT', `${FV}/files/write`, { path: 'readme.md', content: 'No' })).statusCode === 403, 'folder view-only cannot write');
  ok((await req('PUT', `${FE}/files/write`, { path: 'docs/tiny.png', content: 'corrupt' })).statusCode === 400, 'cannot overwrite binary image as text');
  ok((await req('PUT', `${FE}/files/write`, { path: 'docs/doc.pdf', content: 'corrupt' })).statusCode === 400, 'cannot overwrite PDF as text');
  ok((await req('PUT', `${FE}/files/write`, { path: 'docs/new.txt', content: '%PDF-1.5\nfake' })).statusCode === 400, 'cannot write PDF header as text');
  const editOk = await req('PUT', `${FE}/files/write`, { path: 'docs/new-note.md', content: '# New Note\n' });
  ok(editOk.statusCode === 200 && fs.readFileSync(path.join(sharedSub, 'new-note.md'), 'utf8') === '# New Note\n', 'folder edit can write new text file inside root');
}

// ---- 6. Project share with includeFiles: true --------------------------------------------------------
{
  const r = await req('POST', `/api/projects/${space.id}/shares`, { name: 'Collab', role: 'edit', includeFiles: true });
  ok(r.statusCode === 200 && r.json().share.includeFiles === true, 'project share created with includeFiles: true');
  const P = `/p-api/${r.json().token}`;
  const pv = (await req('GET', P)).json() as PortalView;
  ok(pv.includeFiles === true && !JSON.stringify(pv).includes(tmp), 'PortalView exposes includeFiles without host path');
  const list = (await req('GET', `${P}/files/list`)).json() as PortalFileList;
  ok(list.entries.some((e) => e.name === 'readme.md'), 'project includeFiles lists project folder');
  ok((await req('GET', `${P}/files/read?path=.env`)).statusCode === 403, 'project includeFiles blocks .env');
  const wr = await req('PUT', `${P}/files/write`, { path: 'readme.md', content: '# Updated via project portal\n' });
  ok(wr.statusCode === 200 && fs.readFileSync(path.join(projectDir, 'readme.md'), 'utf8') === '# Updated via project portal\n', 'project includeFiles edit writes file');
}

console.log(`${passed} passed, ${failed} failed`);
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
