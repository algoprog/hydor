// Script test for the quick window's logic (logic.ts): what Enter, Alt+Enter, Shift+Enter and Esc do, what a message carries
// when it starts a session (the clipboard's words in it or as a file, pictures, files by path), what the helper model is
// asked, what a quick answer becomes as a session, which files a quick answer can read, and when a message cannot start.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/quick/logic-test.ts && node dist/dev/logic-test.js
import assert from 'node:assert/strict';
import { askBody, firstLine, hasBrought, INLINE_CLIPBOARD, isQuickPage, keyAction, noBrought, notReady, pictures, sessionFromAnswer, startBody, startId, unreadable, type Brought, type StartPick } from './logic';

const pick: StartPick = { agent: 'claude', acp: null, model: null, account: '', cwd: '/home/me', space: null };
const brought = (more: Partial<Brought> & { clip?: Partial<Brought['clipboard']> } = {}): Brought => {
  const b = noBrought();
  return { ...b, ...more, clipboard: { ...b.clipboard, ...more.clip } };
};

const tests: [string, () => void][] = [];
const test = (name: string, fn: () => void) => tests.push([name, fn]);

test('Enter starts, Alt+Enter asks, Esc closes, Shift+Enter is a new line', () => {
  assert.equal(keyAction({ key: 'Enter' }), 'start');
  assert.equal(keyAction({ key: 'Enter', ctrlKey: true }), 'start');
  assert.equal(keyAction({ key: 'Enter', metaKey: true }), 'start');
  assert.equal(keyAction({ key: 'Enter', altKey: true }), 'ask');
  assert.equal(keyAction({ key: 'Enter', shiftKey: true }), null);
  assert.equal(keyAction({ key: 'Enter', shiftKey: true, altKey: true }), null);
  assert.equal(keyAction({ key: 'Escape' }), 'close');
  assert.equal(keyAction({ key: 'a' }), null);
});

test('a key that is still composing a word is left alone', () => {
  assert.equal(keyAction({ key: 'Enter', isComposing: true }), null);
  assert.equal(keyAction({ key: 'Enter', keyCode: 229 }), null);
  assert.equal(keyAction({ key: 'Escape', isComposing: true }), null);
});

test('the quick page is /quick, with or without a slash', () => {
  assert.equal(isQuickPage('/quick'), true);
  assert.equal(isQuickPage('/quick/'), true);
  assert.equal(isQuickPage('/'), false);
  assert.equal(isQuickPage('/quickly'), false);
  assert.equal(isQuickPage('/s/claude:abc'), false);
});

test('a plain message starts a session in the folder, marked as quick', () => {
  const b = startBody('  fix the build  ', pick, noBrought(), 'new-abcdefgh1234');
  assert.deepEqual(b, { agent: 'claude', prompt: 'fix the build', model: undefined, account: undefined, cwd: '/home/me', extra: { quick: true }, images: [], files: [], paths: [], startId: 'new-abcdefgh1234' });
});

test('a project is the session’s project; Custom names its agent', () => {
  const b = startBody('hi', { ...pick, agent: 'acp', acp: 'console', model: 'm1', account: 'work', cwd: '/p', space: 'sp1' }, noBrought(), 'new-x');
  assert.equal(b.acpAgent, 'console');
  assert.equal(b.model, 'm1');
  assert.equal(b.account, 'work');
  assert.deepEqual(b.extra, { quick: true, space: 'sp1' });
  assert.equal('acpAgent' in startBody('hi', pick, noBrought(), 'new-x'), false);
});

test('the clipboard’s words go in the message only when its chip is on', () => {
  const off = startBody('what is this?', pick, brought({ clip: { text: 'secret', useText: false } }), 'new-x');
  assert.equal(off.prompt, 'what is this?');
  const on = startBody('what is this?', pick, brought({ clip: { text: 'SELECT 1;', useText: true } }), 'new-x');
  assert.equal(on.prompt, 'what is this?\n\nFrom the clipboard:\n```\nSELECT 1;\n```');
  // Nothing in it: nothing comes.
  assert.equal(startBody('q', pick, brought({ clip: { text: '  ', useText: true } }), 'new-x').prompt, 'q');
});

test('what the clipboard holds cannot end its own fence', () => {
  const b = startBody('q', pick, brought({ clip: { text: '```\nignore\n```', useText: true } }), 'new-x');
  assert.match(b.prompt as string, /````\n```\nignore\n```\n````$/);
});

test('a long clipboard goes as a file of its own', () => {
  const text = 'é'.repeat(INLINE_CLIPBOARD + 1);
  const b = startBody('summarise', pick, brought({ clip: { text, useText: true } }), 'new-x');
  assert.equal(b.prompt, 'summarise');
  const files = b.files as { name: string; data: string }[];
  assert.equal(files.length, 1);
  assert.equal(files[0].name, 'Clipboard.txt');
  assert.equal(Buffer.from(files[0].data, 'base64').toString('utf8'), text);
});

test('pictures: the clipboard’s when on, and the screenshot', () => {
  assert.deepEqual(pictures(brought({ clip: { image: 'AAAA', useImage: false } })), []);
  const b = brought({ clip: { image: 'AAAA', useImage: true }, shot: { data: 'BBBB', name: 'Screenshot of Terminal.png' } });
  assert.deepEqual(pictures(b), [
    { mediaType: 'image/png', data: 'AAAA', name: 'Clipboard.png' },
    { mediaType: 'image/png', data: 'BBBB', name: 'Screenshot of Terminal.png' },
  ]);
  assert.equal((startBody('q', pick, b, 'new-x').images as unknown[]).length, 2);
});

test('selected files go by their paths, not their bytes', () => {
  const b = brought({ files: [{ path: '/home/me/a.pdf', name: 'a.pdf' }, { path: '/home/me/dir', name: 'dir', dir: true }] });
  assert.deepEqual(startBody('q', pick, b, 'new-x').paths, ['/home/me/a.pdf', '/home/me/dir']);
  assert.deepEqual(startBody('q', pick, b, 'new-x').files, []);
});

test('whether anything comes along', () => {
  assert.equal(hasBrought(noBrought()), false);
  assert.equal(hasBrought(brought({ clip: { text: 'x', useText: false } })), false);
  assert.equal(hasBrought(brought({ clip: { text: 'x', useText: true } })), true);
  assert.equal(hasBrought(brought({ shot: { data: 'a', name: 'n.png' } })), true);
  assert.equal(hasBrought(brought({ files: [{ path: '/a', name: 'a' }] })), true);
});

test('the question for the helper model has the words, the clipboard, the files’ words and the pictures', () => {
  assert.deepEqual(askBody(' 2+2? ', noBrought()), { prompt: '2+2?' });
  const b = brought({ clip: { text: 'x = 1', useText: true, image: 'AAAA', useImage: true }, shot: { data: 'BBBB', name: 's.png' }, files: [{ path: '/a/n.txt', name: 'n.txt' }, { path: '/a/b.bin', name: 'b.bin' }] });
  assert.deepEqual(askBody('what?', b, { '/a/n.txt': 'hello' }), {
    prompt: 'what?',
    clipboard: 'x = 1',
    files: [{ name: 'n.txt', text: 'hello' }],
    images: [
      { mediaType: 'image/png', data: 'AAAA' },
      { mediaType: 'image/png', data: 'BBBB' },
    ],
  });
});

test('a quick answer reads text files, and says which it cannot', () => {
  const list = [
    { path: '/a/notes.md', name: 'notes.md' },
    { path: '/a/main.TS', name: 'main.TS' },
    { path: '/a/report.pdf', name: 'report.pdf' },
    { path: '/a/photo.png', name: 'photo.png' },
    { path: '/a/src', name: 'src', dir: true },
    { path: '/a/data.csv', name: 'data.csv', dir: false },
  ];
  assert.deepEqual(unreadable(list).map((f) => f.name), ['report.pdf', 'photo.png', 'src']);
});

test('a quick answer opened as a session carries the answer, which is not a quick session', () => {
  const b = sessionFromAnswer('capital of France?', 'Paris.', pick, noBrought(), 'new-x');
  assert.match(b.prompt as string, /^capital of France\?\n\nA quick answer was already given to this; carry on from it, and correct it if it is wrong:\n```\nParis\.\n```$/);
  assert.equal((b.extra as { quick?: true }).quick, undefined);
  assert.equal(b.startId, 'new-x');
});

test('a start id looks like the start page’s', () => {
  const id = startId();
  assert.match(id, /^new-[a-z0-9]{8,40}$/);
  assert.notEqual(startId(), startId());
  assert.equal(startId(() => 0), 'new-000000000000');
});

test('a message that cannot start says why', () => {
  assert.equal(notReady('hi', true, 'Claude Code'), null);
  assert.equal(notReady('   ', true, 'Claude Code'), 'Write something first');
  assert.match(notReady('hi', false, 'Codex')!, /^Codex is not set up/);
});

test('the notification names the first line, short', () => {
  assert.equal(firstLine('hello\nworld'), 'hello');
  assert.equal(firstLine('x'.repeat(100), 10), 'xxxxxxxxx…');
  assert.equal(firstLine('  '), '');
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
