// Mark up on the server's side: where a picked part comes from in the app's own files (source maps, framework names), and that the page's
// helper is the same text in the server and in the desktop app. Run:
//   OUTDIR=dist/dev node scripts/build-server.mjs server/markup/markup-test.ts && DATA_DIR=<scratch> node dist/dev/markup-test.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { decodeSegment, inFolder, lookup, mapOf, resolveParts, resolveSource } from './source.ts';
import { MARKUP_LIB } from './lib.ts';

// ---- source maps ----------------------------------------------------------------------------------------------------------
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const vlq = (n: number) => {
  let v = n < 0 ? (-n << 1) | 1 : n << 1;
  let out = '';
  do {
    let d = v & 31;
    v >>>= 5;
    if (v) d |= 32;
    out += B64[d];
  } while (v);
  return out;
};
assert.deepEqual(decodeSegment(vlq(0) + vlq(1) + vlq(-1) + vlq(16) + vlq(-300) + vlq(12345)), [0, 1, -1, 16, -300, 12345]);
assert.deepEqual(decodeSegment('!'), []);

/** A map whose generated line L, column C leads to source S, line OL, column OC; one segment on each given line. */
function makeMap(sources: string[], segs: { gl: number; gc: number; s: number; ol: number; oc: number }[]) {
  const lines: string[] = [];
  let s = 0;
  let ol = 0;
  let oc = 0;
  for (const g of segs) {
    while (lines.length < g.gl) lines.push('');
    lines.push(vlq(g.gc) + vlq(g.s - s) + vlq(g.ol - ol) + vlq(g.oc - oc));
    s = g.s;
    ol = g.ol;
    oc = g.oc;
  }
  return { version: 3, sources, mappings: lines.join(';') };
}
const map = makeMap(['../../src/App.tsx', '../../src/Other.tsx'], [{ gl: 0, gc: 0, s: 0, ol: 0, oc: 0 }, { gl: 4, gc: 2, s: 0, ol: 11, oc: 6 }, { gl: 7, gc: 0, s: 1, ol: 2, oc: 0 }]);
assert.deepEqual(lookup(map, 4, 9), { source: '../../src/App.tsx', line: 11, col: 6 });
assert.deepEqual(lookup(map, 7, 3), { source: '../../src/Other.tsx', line: 2, col: 0 });
assert.equal(lookup(map, 4, 1), null, 'before the first segment of its line');
assert.equal(lookup(map, 99, 0), null, 'a line the map does not have');
assert.equal(lookup({ sources: ['a'], mappings: '' }, 0, 0), null);

// An inline map and a file beside the script.
const inline = `console.log(1)\n//# sourceMappingURL=data:application/json;base64,${Buffer.from(JSON.stringify(map)).toString('base64')}\n`;
assert.equal((await mapOf(inline, '/src/App.tsx', async () => null))?.sources?.[0], '../../src/App.tsx');
const asked: string[] = [];
const beside = await mapOf('x\n//# sourceMappingURL=app.js.map', '/assets/app.js', async (p) => (asked.push(p), JSON.stringify(map)));
assert.deepEqual(asked, ['/assets/app.js.map']);
assert.ok(beside);
assert.equal(await mapOf('x\n//# sourceMappingURL=https://evil.example/m.map', '/a.js', async () => assert.fail('only the dev server is asked')), null);
assert.equal(await mapOf('no map here', '/a.js', async () => null), null);

// ---- from a script to a file of the app -----------------------------------------------------------------------------------------
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'markup-src-'));
fs.mkdirSync(path.join(folder, 'src'), { recursive: true });
fs.mkdirSync(path.join(folder, 'node_modules', 'pkg'), { recursive: true });
fs.writeFileSync(path.join(folder, 'src', 'App.tsx'), 'export {}');
fs.writeFileSync(path.join(folder, 'src', 'Other.tsx'), 'export {}');
fs.writeFileSync(path.join(folder, 'node_modules', 'pkg', 'index.js'), '');
const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'markup-out-'));
fs.writeFileSync(path.join(outside, 'secret.ts'), '');
fs.symlinkSync(outside, path.join(folder, 'src', 'link'));

// The dev server: a module with its map inline; the page's frame names it with the query Vite adds.
const served: Record<string, string> = { '/src/Form.tsx': inline };
const get = async (p: string) => served[p.replace(/\?.*$/, '')] ?? null;
// '../../src/App.tsx' next to /src/Form.tsx is /src/App.tsx? Vite's maps say "../../src/..." from /node_modules/.vite or so: the file is found at the folder's own src/App.tsx.
assert.deepEqual(await resolveSource([{ url: 'http://localhost:5173/src/Form.tsx?t=1700', line: 5, col: 10 }], { folder, get }), { file: 'src/App.tsx', line: 12, col: 7 });
// A frame that gives nothing is passed over for the next.
assert.deepEqual(
  await resolveSource([{ url: '/src/Missing.tsx', line: 1, col: 1 }, { url: '/src/Form.tsx', line: 8, col: 1 }], { folder, get }),
  { file: 'src/Other.tsx', line: 3 },
);
// A framework that names the file: an absolute path inside the folder, a path relative to it; never a package, another folder, or a link out.
assert.deepEqual(await resolveSource([{ url: path.join(folder, 'src', 'App.tsx'), line: 21, col: 3, direct: true }], { folder, get }), { file: 'src/App.tsx', line: 21, col: 3 });
assert.deepEqual(await resolveSource([{ url: '/src/App.tsx', line: 0, col: 0, direct: true }], { folder, get }), { file: 'src/App.tsx', line: 0 });
for (const url of [path.join(folder, 'node_modules', 'pkg', 'index.js'), path.join(outside, 'secret.ts'), '/etc/passwd', '../../etc/passwd', path.join(folder, 'src', 'link', 'secret.ts'), 'src/Nope.tsx']) {
  assert.equal(await resolveSource([{ url, line: 1, col: 1, direct: true }], { folder, get }), null, url);
}
assert.equal(inFolder(folder, 'file://' + path.join(folder, 'src', 'App.tsx')), 'src/App.tsx');
// No map: the module is its own file, but no line is claimed. A script with a map that leads nowhere in the folder gives nothing.
served['/src/App.tsx'] = 'export const a = 1';
assert.deepEqual(await resolveSource([{ url: '/src/App.tsx?t=1', line: 3, col: 1 }], { folder, get }), { file: 'src/App.tsx', line: 0 });
const lost = makeMap(['../node_modules/pkg/index.js'], [{ gl: 0, gc: 0, s: 0, ol: 0, oc: 0 }]);
served['/src/Lost.tsx'] = `x\n//# sourceMappingURL=data:application/json,${encodeURIComponent(JSON.stringify(lost))}`;
assert.equal(await resolveSource([{ url: '/src/Lost.tsx', line: 1, col: 1 }], { folder, get }), null);
// What the page sends is cleaned and the list is as long as it was asked.
const many = await resolveParts([{ frames: [{ url: '/src/Form.tsx', line: 5, col: 10 }] }, { frames: [] }, 'x', { frames: 'no' }], { folder, get });
assert.deepEqual(many, [{ file: 'src/App.tsx', line: 12, col: 7 }, null, null, null]);
assert.deepEqual(await resolveParts('nothing', { folder, get }), []);

// ---- the helper the pages run -----------------------------------------------------------------------------------------------------
// The text that is put in a web app's pages and a preview's is the very text the desktop app runs in your tab.
const desktop = fs.readFileSync(new URL('../../desktop/markup-page.cjs', import.meta.url), 'utf8');
const inDesktop = /\/\/ markup-lib:begin\nconst MARKUP_LIB = String\.raw`([\s\S]*?)`;\n\/\/ markup-lib:end/.exec(desktop)?.[1];
assert.equal(inDesktop, MARKUP_LIB, 'desktop/markup-page.cjs and server/markup/lib.ts hold the same helper');
assert.ok(!MARKUP_LIB.includes('`') && !MARKUP_LIB.includes('${'), 'it travels as text');
const lib = vm.runInNewContext(MARKUP_LIB, { window: {}, document: {}, location: {}, innerWidth: 1, innerHeight: 1, scrollX: 0, scrollY: 0 }) as { parseStack(s: string): { url: string; line: number; col: number }[]; htmlOf(el: unknown): string };
// React's development stack: the component's own line, not the library's.
const stack = [
  'Error: react-stack-top-frame',
  '    at exports.jsxDEV (http://localhost:5173/node_modules/.vite/deps/react_jsx-dev-runtime.js?v=abc:250:30)',
  '    at Form (http://localhost:5173/src/components/Form.tsx?t=1733:42:7)',
  '    at App (http://localhost:5173/src/App.tsx:9:3)',
].join('\n');
const plain = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
assert.deepEqual(plain(lib.parseStack(stack)), [
  { url: 'http://localhost:5173/src/components/Form.tsx?t=1733', line: 42, col: 7 },
  { url: 'http://localhost:5173/src/App.tsx', line: 9, col: 3 },
]);
assert.deepEqual(plain(lib.parseStack('at https://x.test/assets/chunk-ABCDEF12.js:1:2')), [], 'a bundled chunk of a package is no help');
// A field's typed value is never in the HTML it gives.
const el = {
  localName: 'input',
  attributes: [{ name: 'type', value: 'text' }, { name: 'value', value: 'my secret' }, { name: 'onclick', value: 'x()' }, { name: 'placeholder', value: 'Name' }],
  childElementCount: 0,
  innerText: 'my secret',
};
assert.equal(lib.htmlOf(el), '<input type="text" placeholder="Name">');
fs.rmSync(folder, { recursive: true, force: true });
fs.rmSync(outside, { recursive: true, force: true });
console.log('markup server ok');
