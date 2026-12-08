// The Library topic's pictures (docs/guide/11-library.md): the editors of each kind of page, the New window, a kept
// picture, sharing and publishing. Pages of each kind are made once, through the app's API (made-up content).
import { lisbonDeck, shopBoard } from '../demo.mjs';

const b64 = (s) => Buffer.from(s).toString('base64');
let made = null;

/** The pages these pictures open, made once for both themes. */
async function pages(ctx) {
  if (made) return made;
  const api = ctx.api;
  const thesis = (await api('GET', '/api/projects')).spaces.find((x) => x.name === 'Thesis')?.id;
  const shop = (await api('GET', '/api/projects')).spaces.find((x) => x.name === 'Shop website')?.id;
  const m = { thesis, shop };
  const imp = async (name, text, title) => (await api('POST', '/api/pages/import', { name, data: b64(text), title, space: thesis })).page;

  const list = (await api('GET', '/api/pages')).pages ?? [];
  m.byTitle = (t) => list.find((x) => x.title === t);
  m.media = (await api('GET', '/api/media')).items;
  m.deck = await lisbonDeck(api, ctx.sessions);
  m.board = await shopBoard(api, ctx.sessions, shop);

  m.diagram = await imp(
    'checkout-flow.mmd',
    'flowchart TD\n  A[Cart] --> B{Signed in?}\n  B -- yes --> C[Choose delivery]\n  B -- no --> D[Sign in or guest]\n  D --> C\n  C --> E[Pay]\n  E --> F{Paid?}\n  F -- yes --> G[Confirmation e-mail]\n  F -- no --> E\n',
    'Checkout flow',
  );

  m.tex = await imp(
    'paper.tex',
    '\\documentclass[11pt]{article}\n\\usepackage{amsmath}\n\\title{Keeping the doors open}\n\\author{Alex Rivera}\n\\begin{document}\n\\maketitle\n\\begin{abstract}\nWe surveyed 214 town libraries and interviewed six librarians about how small towns keep their libraries open.\n\\end{abstract}\n\\section{Introduction}\nSmall-town libraries are often the last public room left. Let $n$ be the number of branches; the median is $\\tilde n = 1$.\n\\section{Method}\nA questionnaire went to every library under 10,000 residents.\n\\begin{equation}\n  r = \\frac{88}{214} \\approx 0.41\n\\end{equation}\n\\end{document}\n',
    'Keeping the doors open (paper)',
  );

  m.notebook = await imp(
    'survey.ipynb',
    JSON.stringify({
      nbformat: 4,
      nbformat_minor: 5,
      metadata: { kernelspec: { name: 'python3', display_name: 'Python 3', language: 'python' } },
      cells: [
        { cell_type: 'markdown', metadata: {}, source: ['# Survey of town libraries\n', '\n', 'Hours open per week, by town.'] },
        { cell_type: 'code', metadata: {}, execution_count: 1, outputs: [{ output_type: 'stream', name: 'stdout', text: ['median hours: 28.0\n'] }], source: ['hours = [28, 40, 22, 30, 18]\n', 'import statistics\n', 'print("median hours:", statistics.median(hours))'] },
        { cell_type: 'code', metadata: {}, execution_count: null, outputs: [], source: ['sorted(hours)'] },
      ],
    }),
    'Survey analysis',
  );

  const sheetModel = (() => {
    const rows = [
      ['Month', 'Rent', 'Food', 'Transport', 'Fun', 'Total'],
      ['January', 1200, 420, 85, 130],
      ['February', 1200, 390, 85, 90],
      ['March', 1200, 455, 90, 160],
      ['April', 1200, 410, 90, 120],
      ['May', 1200, 430, 95, 210],
      ['Total'],
    ];
    const cells = {};
    const col = (i) => String.fromCharCode(65 + i);
    rows.forEach((r, ri) => r.forEach((v, ci) => { cells[`${col(ci)}${ri + 1}`] = ri === 0 ? { v, s: { b: true, fill: '#2b3a55', color: '#ffffff' } } : { v }; }));
    for (let r = 2; r <= 6; r++) cells[`F${r}`] = { f: `SUM(B${r}:E${r})`, s: { b: true } };
    for (const c of 'BCDEF') cells[`${c}7`] = { f: `SUM(${c}2:${c}6)`, s: { b: true, fmt: 'number' } };
    cells.A7 = { v: 'Total', s: { b: true } };
    return {
      v: 1,
      sheets: [{ id: 's1', name: 'Budget', cells, cols: { 0: { w: 110 } }, freeze: { rows: 1 }, charts: [{ id: 'c1', kind: 'column', range: 'A1:E6', labels: true, names: true, title: 'Spending by month', legend: 'bottom', from: { cell: 'A9' }, to: { cell: 'F22' } }] }],
    };
  })();
  m.sheet = (await api('POST', '/api/pages', { kind: 'sheet', title: 'Monthly budget', model: sheetModel, space: thesis })).page;

  const para = (t, style) => ({ id: `p${Math.random().toString(36).slice(2, 10)}`, type: 'p', ...(style ? { style } : {}), runs: [{ t }] });
  m.doc = (await api('POST', '/api/pages', {
    kind: 'doc',
    title: 'Cover letter',
    space: thesis,
    model: { v: 1, blocks: [
      para('Cover letter: research assistant', 'title'),
      para('Dear Dr. Lopez,'),
      para('I am writing to apply for the research assistant post in your group. For the past two years I have studied how small towns keep their public libraries open, surveying 214 libraries and interviewing six librarians.'),
      para('What I bring', 'h1'),
      para('I design surveys, code interview transcripts and write up the results for readers who are not specialists. My thesis chapters are drafted, and the defense is in March.'),
      para('I would be glad to talk about the post at your convenience.'),
      para('Kind regards,'),
      para('Alex Rivera'),
    ] },
  })).page;
  return (made = m);
}

export default ({ sleep, around, button, last }) => {
  const dialog = last('[role="dialog"]');
  const popup = last('[role="menu"], [role="dialog"]');
  /** A real click at a point of the window. */
  const clickXY = async (p, x, y, wait = 800) => {
    await p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await p.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await p.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    await sleep(wait);
  };
  /** The window right of the rail (the editor's own part of it). */
  const editor = (p, height) => ({ x: 0, y: 0, width: p.size.width, height: Math.min(height ?? p.size.height, p.size.height) });
  /** A shot: `where` opens the page (a path, or a function of the pages made), `prepare` does what the picture shows, `clip` cuts it. */
  const shot = (id, where, o = {}) => ({
    id,
    height: o.height ?? 800,
    async take(p, ctx) {
      const m = await pages(ctx);
      await ctx.go(typeof where === 'function' ? where(m, ctx) : where, { settle: o.settle ?? 3000 });
      if (o.prepare) await o.prepare(p, ctx, m);
      await p.park();
      await sleep(o.wait ?? 700);
      return p.shot(ctx.file, { clip: await (o.clip ?? ((q) => editor(q, o.cut)))(p, ctx) });
    },
  });
  const page = (key, query = '') => (m) => `/pages/${m[key].id}${query}`;
  const media = (kind) => (m) => `/media/${m.media.find((x) => x.kind === kind).id}`;
  return [
    // Edit by clicking: a table on a page, picked, with its Part tab.
    shot('library-edit', (m) => `/pages/${m.byTitle('Planting calendar, zone 5b').id}?mode=edit`, {
      cut: 480,
      prepare: async (p) => { await clickXY(p, 280, 166, 900); },
    }),
    // Add blocks: the list a click on the + under the last block opens.
    shot('library-add', (m) => `/pages/${m.byTitle('Planting calendar, zone 5b').id}?mode=edit`, {
      prepare: async (p) => { await clickXY(p, 89, 412, 900); await p.type('/'); await sleep(900); },
      clip: () => ({ x: 0, y: 0, width: 920, height: 800 }),
    }),
    // The New window on its first kind.
    shot('library-new', '/?new=1', { settle: 2500, clip: (p) => around(p, [dialog], 8) }),
    // A design: the sizes and ready-made designs, then the editor on one.
    shot('library-design-new', '/?new=design', { settle: 2500, clip: (p) => around(p, [dialog], 8) }),
    shot('library-design', '/?new=design', {
      settle: 2500,
      prepare: async (p) => {
        await clickXY(p, 1040, 590, 600);
        await p.click(button('Make it'), { wait: 6000 });
      },
    }),
    shot('library-slides', page('deck'), {
      prepare: async (p) => {
        await p.click('[aria-label="Slide 3"]', { wait: 1200 });
        await clickXY(p, 493, 486, 900);
      },
    }),
    shot('library-doc', page('doc')),
    shot('library-sheet', page('sheet'), { prepare: async (p) => { await clickXY(p, 661, 189, 600); } }),
    shot('library-tex', page('tex'), { settle: 4500 }),
    shot('library-notebook', page('notebook'), { cut: 540 }),
    shot('library-diagram', page('diagram')),
    shot('library-board', page('board')),
    shot('library-media', media('image'), { clip: (p) => ({ x: 0, y: 0, width: p.size.width, height: 790 }) }),
    shot('library-image-editor', media('image'), { prepare: async (p) => { await p.click(button('Edit'), { wait: 4000 }); } }),
    shot('library-video-editor', media('video'), { prepare: async (p) => { await p.click(button('Edit'), { wait: 4000 }); } }),
    shot('library-share', page('deck'), {
      prepare: async (p) => { await p.click(button('Share'), { wait: 900 }); },
      clip: (p) => around(p, [button('Share'), popup], 14),
    }),
    shot('library-export', page('deck'), {
      prepare: async (p) => { await p.click(button('Export'), { wait: 900 }); },
      clip: (p) => around(p, [button('Export'), popup], 14),
    }),
    shot('library-ask', page('doc'), { prepare: async (p) => { await p.click(button('Ask'), { wait: 1500 }); } }),
  ];
};
