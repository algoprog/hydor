// The browser lays out glyphs and applies CSS zoom. Compare a preview with the exact
// same letters inserted into the formatted run, including a word on the next line.
import assert from 'node:assert/strict';
import { canCapture, closeCapture, withTab } from '../../../../../server/capture/index.ts';
import { alignCompletion } from './DocCompletion';

if (canCapture()) {
  try {
    await withTab({
      html: `<main style="position:relative;margin:32px">
        <section style="zoom:1.5"><p style="width:6ch;padding:0 8px;border:1px solid;font:16px/2 monospace;white-space:pre-wrap"><b style="font: bold 24px/1.6 monospace">how</b></p></section>
        <div id="preview" style="position:absolute"><span>s</span><span> the</span></div>
      </main>`,
      width: 640, height: 400,
    }, async (tab) => {
      const { preview, inserted } = await tab.evaluate<{ preview: number[][]; inserted: number[][] }>(`(() => {
        const layer = document.querySelector('#preview'), block = document.querySelector('p'), run = block.firstChild;
        const range = document.createRange();
        function glyph(node, offset) {
          range.setStart(node, offset);
          range.setEnd(node, offset + 1);
          const { x, y, height } = range.getBoundingClientRect();
          return [x, y, height];
        }
        range.setStart(run.firstChild, 3);
        range.collapse(true);
        (${alignCompletion})(layer, block, run, range.getBoundingClientRect(), 1.5);
        const preview = [glyph(layer.firstChild.firstChild, 0), glyph(layer.lastChild.firstChild, 1)];
        run.firstChild.appendData('s the');
        return { preview, inserted: [glyph(run.firstChild, 3), glyph(run.firstChild, 5)] };
      })()`);
      assert(inserted[1][1] > inserted[0][1], 'the next word wraps in the document');
      for (const [i, glyph] of preview.entries()) {
        assert(glyph.every((n, j) => Math.abs(n - inserted[i][j]) <= 1), `preview ${glyph} should align with inserted glyph ${inserted[i]}`);
      }
    });
    console.log('Document completions align with the formatted, zoomed text across a line break.');
  } finally {
    closeCapture();
  }
} else console.log('No Chromium available for document completion geometry.');
