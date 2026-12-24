// Script test for the pictures of a reply (pictures.ts): read from the calls' answers in order, a picture made again over
// itself once, the calls at work and those that made none apart, and the shape of the frame they show in.
import assert from 'node:assert/strict';
import type { ToolItem } from '@shared/types';
import { frameShape, picsOf, replyPictures } from './pictures';

const call = (id: string, tool: Partial<ToolItem['tool']>): ToolItem => ({ kind: 'tool', id, seq: 0, ts: 0, tool: { name: 'mcp__hydor__generate_image', category: 'mcp', status: 'completed', ...tool } }) as unknown as ToolItem;
const made = (id: string, file: string, size = '1280×720', prompt = `What ${id} shows`) => call(id, { input: { prompt }, output: `Made an image with google/gemini-3-pro-image ($0.134), 16:9, 1K:\n/w/images/${file} (${size}, 280 KB)\nThe user sees it with your reply.` });

assert.deepEqual(picsOf('Found:\n- /w/images/tram 28.jpg (800×600, 90 KB): “Tram 28” by Ana\n- /w/images/b.svg'), [{ path: '/w/images/tram 28.jpg', w: 800, h: 600 }, { path: '/w/images/b.svg' }]);

{
  const r = replyPictures([
    made('a', 'one.jpg'),
    call('b', { status: 'error', error: 'The model refused.' }),
    made('c', 'two.jpg'),
    call('d', { status: 'running', input: { prompt: 'One more' } }),
  ]);
  assert.deepEqual(r.pics.map((p) => [p.path, p.call, p.prompt, p.model]), [
    ['/w/images/one.jpg', 'a', 'What a shows', 'google/gemini-3-pro-image'],
    ['/w/images/two.jpg', 'c', 'What c shows', 'google/gemini-3-pro-image'],
  ]);
  assert.deepEqual(r.making.map((c) => c.id), ['d']);
  assert.deepEqual(r.failed.map((c) => c.id), ['b']);
}

// Made again over itself: once, as the last call left it, where it came last.
assert.deepEqual(
  replyPictures([made('a', 'one.jpg'), made('b', 'two.jpg'), made('c', 'one.jpg')]).pics.map((p) => [p.path, p.call]),
  [['/w/images/two.jpg', 'b'], ['/w/images/one.jpg', 'c']],
);

// A call that made several gives them all.
assert.equal(replyPictures([call('a', { output: 'Made 2 images with m/x:\n/w/1.png (10×10, 1 KB)\n/w/2.png (10×10, 1 KB)' })]).pics.length, 2);

const wide = { path: 'w', w: 1600, h: 900 };
const tall = { path: 't', w: 600, h: 1800 };
assert.equal(frameShape([wide, tall, wide]), 16 / 9);
assert.equal(frameShape([tall]), 0.8);
assert.equal(frameShape([], '1:1'), 1);
assert.equal(frameShape([{ path: 'x' }]), 4 / 3);

console.log('pictures: ok');
