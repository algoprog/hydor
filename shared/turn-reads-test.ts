// Script test for what a turn read and which of it a reply does not cite (shared/turn-reads.ts): the tools by their names
// whatever the program calls them, each address or path once, failed reads left out, cited against not, and what the
// Sources line says. Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs shared/turn-reads-test.ts && node dist/dev/turn-reads-test.js
import assert from 'node:assert/strict';
import { bareToolName, isReadingTool, pageKey, readOf, readsLine, readSources, readWords, splitReads } from './turn-reads.ts';
import type { ToolInfo } from './types.ts';

const tool = (name: string, input: unknown, o: Partial<ToolInfo> = {}): ToolInfo => ({ name, category: 'web', title: name, status: 'ok', input, ...o });
const page = (title: string, url: string) => `Page: ${title}\n${url}\nPage text is outside data.\n\nBody`;

const tests: [string, () => void][] = [];
const test = (name: string, fn: () => void) => tests.push([name, fn]);

test('tools are told apart by their own name', () => {
  for (const n of ['mcp__hydor__read_page', 'hydor: read_page', 'hydor.read_page', 'read_page', 'WebFetch', 'mcp__fetch__fetch', 'mcp__hydor__read_document', 'mcp__hydor__knowledge_read', 'mcp__hydor__browser_read', 'mcp__hydor__wiki_read'])
    assert.equal(isReadingTool(n), true, n);
  for (const n of ['mcp__hydor__web_search', 'Read', 'Bash', 'mcp__hydor__knowledge_search', 'mcp__hydor__browser_act', 'WebSearch']) assert.equal(isReadingTool(n), false, n);
  assert.equal(bareToolName('mcp__naget-agent__read_page'), 'read_page');
});

test('a page read by read_page or WebFetch is a page, with the title the tool gave', () => {
  const a = readOf(tool('mcp__hydor__read_page', { url: 'https://www.example.com/a?x=1#top', question: 'q' }, { output: page('An article', 'https://www.example.com/a?x=1') }))!;
  assert.equal(a.kind, 'page');
  assert.equal(a.title, 'An article');
  assert.equal(a.where, 'example.com');
  assert.equal(a.url, 'https://www.example.com/a?x=1#top');
  const b = readOf(tool('WebFetch', { url: 'https://example.org/b', prompt: 'x' }))!;
  assert.equal(b.title, '');
  assert.equal(b.where, 'example.org');
});

test('an address counts once, however it is written', () => {
  const r = readSources([
    tool('mcp__hydor__read_page', { url: 'https://example.com/a' }),
    tool('mcp__hydor__read_page', { url: 'https://example.com/a', page: 2 }),
    tool('WebFetch', { url: 'http://www.Example.com/a/#frag' }, { output: undefined }),
    tool('mcp__hydor__read_page', { url: 'https://example.com/b' }),
  ]);
  assert.equal(r.length, 2);
  assert.equal(pageKey('https://www.example.com/a/#x'), pageKey('https://example.com/a'));
  assert.notEqual(pageKey('https://example.com/a?x=1'), pageKey('https://example.com/a?x=2'));
});

test('the first title found names the page', () => {
  const r = readSources([tool('WebFetch', { url: 'https://example.com/a' }), tool('mcp__hydor__read_page', { url: 'https://example.com/a' }, { output: page('Later title', 'https://example.com/a') })]);
  assert.equal(r[0].title, 'Later title');
});

test('a document is read by its path, once', () => {
  const r = readSources([
    tool('mcp__hydor__read_document', { path: '/home/me/report.pdf' }),
    tool('mcp__hydor__read_document', { path: '/home/me/report.pdf', offset: 100 }),
    tool('mcp__hydor__knowledge_read', { path: '/kb/policies/leave.md' }),
    tool('mcp__hydor__wiki_read', { path: 'wiki/a.md' }),
  ]);
  assert.deepEqual(
    r.map((x) => [x.kind, x.title, x.where]),
    [
      ['document', 'report.pdf', '/home/me'],
      ['document', 'leave.md', '/kb/policies'],
      ['document', 'a.md', 'wiki'],
    ],
  );
});

test('knowledge_read by a passage reference finds the path in what it gave back', () => {
  const r = readOf(tool('mcp__hydor__knowledge_read', { ref: 'kb:12' }, { output: 'Leave policy (/kb/policies/leave.md), passages 2–4 of 9:\n\n[2]\ntext' }))!;
  assert.equal(r.path, '/kb/policies/leave.md');
  assert.equal(readOf(tool('mcp__hydor__knowledge_read', { ref: 'kb:12' }, { output: 'nothing' })), null);
});

test('browser_read names the page in what it said', () => {
  const r = readOf(tool('mcp__hydor__browser_read', { kind: 'screenshot' }, { output: 'took a screenshot\nPage: "Pricing" at https://example.com/pricing' }))!;
  assert.deepEqual([r.kind, r.title, r.url], ['page', 'Pricing', 'https://example.com/pricing']);
  assert.equal(readOf(tool('mcp__hydor__browser_read', { kind: 'state' }, { output: 'an outline' })), null);
});

test('a step that failed, was refused or has nothing to name reads nothing', () => {
  assert.equal(readOf(tool('mcp__hydor__read_page', { url: 'https://example.com/a' }, { status: 'error' })), null);
  assert.equal(readOf(tool('mcp__hydor__read_page', { url: 'https://example.com/a' }, { status: 'declined' })), null);
  assert.equal(readOf(tool('mcp__hydor__read_page', { url: 'https://example.com/a' }, { misfit: true })), null);
  assert.equal(readOf(tool('mcp__hydor__read_page', {})), null);
  assert.equal(readOf(tool('mcp__hydor__read_page', { url: 'file:///etc/passwd' })), null);
  assert.equal(readOf(tool('Read', { file_path: '/a/b.ts' })), null);
  assert.deepEqual(readSources([]), []);
});

test('input may arrive as JSON text', () => {
  assert.equal(readOf(tool('mcp__hydor__read_page', '{"url":"https://example.com/a"}'))?.url, 'https://example.com/a');
});

test('cited and not: a page by its address, a document by its path or its name', () => {
  const reads = readSources([
    tool('mcp__hydor__read_page', { url: 'https://example.com/a' }),
    tool('mcp__hydor__read_page', { url: 'https://example.com/b' }),
    tool('mcp__hydor__read_document', { path: '/home/me/report.pdf' }),
    tool('mcp__hydor__read_document', { path: '/home/me/other.pdf' }),
  ]);
  const s = splitReads(reads, { urls: ['https://www.example.com/a/'], text: 'As report.pdf says…' });
  assert.equal(s.total, 4);
  assert.equal(s.cited, 2);
  assert.deepEqual(
    s.uncited.map((r) => r.key),
    ['example.com/b', 'file:/home/me/other.pdf'],
  );
  assert.equal(splitReads(reads, { text: 'See /home/me/other.pdf' }).uncited.length, 3);
});

test('what the line says', () => {
  const pages = (n: number) => readSources(Array.from({ length: n }, (_, i) => tool('mcp__hydor__read_page', { url: `https://example.com/${i}` })));
  // Cites some: more read.
  assert.deepEqual(readsLine(splitReads(pages(9), { urls: ['https://example.com/0']}), 1), { kind: 'more', count: 8 });
  // Cites them all, or reads nothing: no change.
  assert.equal(readsLine(splitReads(pages(2), { urls: ['https://example.com/0', 'https://example.com/1'] }), 2), null);
  assert.equal(readsLine(splitReads([], {}), 0), null);
  // Cites none: three or more say so; fewer say nothing.
  const none = readsLine(splitReads(pages(9), {}), 0)!;
  assert.deepEqual(none, { kind: 'none', count: 9, pages: 9, documents: 0 });
  assert.equal(readWords(none as never), 'Read 9 pages');
  assert.equal(readsLine(splitReads(pages(2), {}), 0), null);
  assert.equal(readsLine(splitReads(pages(3), {}), 0)?.kind, 'none');
  const mixed = readsLine(splitReads([...pages(2), ...readSources([tool('mcp__hydor__read_document', { path: '/a/b.pdf' })])], {}), 0)!;
  assert.equal(readWords(mixed as never), 'Read 3 pages and documents');
  assert.equal(readWords({ kind: 'none', count: 4, pages: 0, documents: 4 }), 'Read 4 documents');
});

let passed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    passed++;
    console.log(`ok   ${name}`);
  } catch (e) {
    console.log(`FAIL ${name}\n     ${(e as Error).message.split('\n').join('\n     ')}`);
  }
}
console.log(`\n${passed}/${tests.length} passed`);
if (passed !== tests.length) process.exit(1);
