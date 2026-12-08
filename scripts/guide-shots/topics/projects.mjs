// The Projects guide topic (docs/guide/04-projects.md): one picture for each part of a project's pages, the dialogs for
// making, sharing and sending one, and the Shared knowledge page. Their ids are projects-<part>.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { projectsWork } from '../demo.mjs';

export default ({ sleep, main, around, bottomOf, button, anyButton, last, chip, popup, startMenu }) => {
  /** A project's id by its name. */
  const idOf = async (ctx, name) => (await ctx.api('GET', '/api/projects')).spaces.find((x) => x.name === name)?.id;

  /** Earlier work in the projects, so their cards show a few weeks of activity; returns what takes it out again. */
  const withWork = async (ctx) => {
    const Database = createRequire(import.meta.url)('better-sqlite3');
    const work = (on) => {
      const db = new Database(path.join(ctx.home, '.hydor', 'hydor.db'));
      db.pragma('busy_timeout = 5000');
      try {
        projectsWork(db, ctx.sessions, Date.now(), on);
      } finally {
        db.close();
      }
    };
    work(true);
    return () => work(false);
  };

  /** Waits for the pictures the page loaded so far (kept pages draw a moment after the demo made them). */
  const pictures = (p, n) => p.waitFor(`[...document.querySelectorAll('main img')].filter((i) => i.complete && i.naturalWidth).length >= ${n}`, { timeout: 45000 }).catch(() => {});

  /** A tab of a project's own page, cut to the part right of the rail (down to `bottom` CSS pixels when given). */
  const tab = (id, name, which, o = {}) => ({
    id,
    height: o.height ?? 860,
    async take(p, ctx) {
      const undo = o.work ? await withWork(ctx) : null;
      try {
        if (o.setup) await o.setup(ctx);
        const pid = await idOf(ctx, name);
        await ctx.go(`/projects/${pid}${which ? `/${which}` : ''}`, { settle: 2200 });
        if (o.pictures) await pictures(p, o.pictures);
        if (o.prepare) await o.prepare(p, ctx);
        await p.park();
        await sleep(o.wait ?? 700);
        return await p.shot(ctx.file, { clip: o.clip ? await o.clip(p, ctx) : await main(p) });
      } finally {
        if (undo) await undo();
      }
    },
  });

  return [
    {
      // The Projects page: a card for each project.
      id: 'projects-list',
      height: 900,
      async take(p, ctx) {
        const undo = await withWork(ctx);
        try {
          await ctx.go('/projects', { settle: 2200 });
          await p.park();
          await sleep(600);
          return await p.shot(ctx.file, { clip: await main(p) });
        } finally {
          await undo();
        }
      },
    },
    {
      // The New project window, with More options open.
      id: 'projects-new',
      height: 800,
      async take(p, ctx) {
        await ctx.go('/projects', { settle: 1800 });
        await p.click(button('New project'), { wait: 900 });
        await p.type('Taxes 2026');
        await p.click(button('More options'), { wait: 700 });
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [last('[role="dialog"]')], 0) });
      },
    },
    startMenu('projects-start', 'Folder', { alone: true }),
    {
      // A session's menu in the sidebar (right-click), on Move to project.
      id: 'projects-move',
      height: 800,
      async take(p, ctx) {
        await ctx.go('/', { settle: 2000 });
        const row = await p.box(`js:[...document.querySelectorAll('aside a, aside [role="button"], aside button')].filter((e) => e.textContent.includes('Outline chapter 3')).sort((a, b) => a.textContent.length - b.textContent.length)[0]`);
        if (!row) throw new Error('no row for the Thesis session');
        const at = { x: row.x + row.width / 2, y: row.y + row.height / 2 };
        await p.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...at });
        await p.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at, button: 'right', buttons: 2, clickCount: 1 });
        await p.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at, button: 'right', buttons: 0, clickCount: 1 });
        await sleep(600);
        await p.click(anyButton('Move to project'), { wait: 800 });
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [last('[role="menu"], [role="dialog"]')], 0) });
      },
    },
    tab('projects-files', 'Thesis', 'files', { height: 760, pictures: 6, wait: 900 }),
    tab('projects-memory', 'Thesis', 'memory', {
      height: 780,
      prepare: async (p) => {
        await p.click(`js:[...document.querySelectorAll('main button, main [role="button"], main li')].find((e) => e.textContent.includes('Interviews with librarians'))`, { wait: 1200 });
      },
    }),
    tab('projects-research', 'Dense retriever', 'research', { height: 1200, wait: 5000 }),
    tab('projects-skills', 'Thesis', 'skills', {
      clip: (p) => main(p, 825),
      setup: async (ctx) => {
        const id = await idOf(ctx, 'Thesis');
        const skills = [
          ['citation-style', 'Use when citing a source in the thesis', '1. Cite in APA 7.\n2. Check that every DOI resolves before a chapter goes to my advisor.\n3. Put the full reference in the bibliography file, never only in the text.'],
          ['chapter-review', 'Use when asked to review a chapter draft', '1. Read the chapter once without changing anything.\n2. List the three weakest paragraphs and say why.\n3. Suggest changes in plain words, short paragraphs first.'],
        ];
        for (const [name, description, body] of skills) await ctx.api('POST', `/api/projects/${id}/skills`, { name, description, body }).catch(() => {});
      },
    }),
    tab('projects-settings', 'Thesis', 'settings', { height: 1760 }),
    {
      // The New group of projects window, with two projects picked.
      id: 'projects-group',
      height: 800,
      async take(p, ctx) {
        await ctx.go('/projects', { settle: 1800 });
        await p.click(`js:[...document.querySelectorAll('button')].find((b) => b.textContent.trim().startsWith('New project'))?.nextElementSibling`, { wait: 700 });
        await p.click(anyButton('New group of projects'), { wait: 900 });
        await p.click(`js:document.querySelector('[role="dialog"] input')`, { wait: 200 });
        await p.type('Everything for the thesis');
        await p.click(`js:[...document.querySelectorAll('[role="dialog"] button')].filter((b) => b.textContent.includes('Thesis')).sort((a, b) => a.textContent.length - b.textContent.length)[0]`, { wait: 400 });
        await p.click(`js:[...document.querySelectorAll('[role="dialog"] button')].filter((b) => b.textContent.includes('Dense retriever')).sort((a, b) => a.textContent.length - b.textContent.length)[0]`, { wait: 400 });
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [last('[role="dialog"]')], 0) });
      },
    },
    {
      // The Share dialog of the Thesis project, with two people (taken out again after it).
      id: 'projects-share',
      height: 900,
      async take(p, ctx) {
        const id = await idOf(ctx, 'Thesis');
        const made = [];
        for (const [name, role] of [['Maria Lopez', 'comment'], ['Nikos Papas', 'edit']]) made.push((await ctx.api('POST', `/api/projects/${id}/shares`, { name, role })).share.id);
        try {
          await ctx.go(`/projects/${id}`, { settle: 1800 });
          await p.click(`js:document.querySelector('[aria-label="More"], [title="More"]')`, { wait: 700 });
          await p.click(anyButton('Share with people'), { wait: 1200 });
          await p.park();
          await sleep(500);
          return await p.shot(ctx.file, { clip: await around(p, [last('[role="dialog"]')], 0) });
        } finally {
          for (const s of made) await ctx.api('DELETE', `/api/projects/${id}/shares/${s}`).catch(() => {});
        }
      },
    },
    {
      // Send to another machine, with two made-up machines (the demo has none) and the plan for the Thesis project.
      id: 'projects-send',
      height: 1000,
      async take(p, ctx) {
        const id = await idOf(ctx, 'Thesis');
        const gb = 1_000_000_000;
        const status = (host) => ({ state: 'online', host, version: '0.143.0', waiting: 0, working: 0 });
        await p.route(/\/api\/machines(\?|$)/, (req) => (req.method === 'GET' ? { json: { self: { id: 'demo-main', host: 'workstation', version: '0.143.0' }, machines: [{ id: 'gpu-box', name: 'GPU box', via: 'ssh', ssh: 'gpu-box', port: 8790, status: { ...status('gpu-box'), id: 'gpu-box' } }, { id: 'laptop', name: 'Laptop', via: 'ssh', ssh: 'laptop', port: 8790, status: { ...status('laptop'), id: 'laptop' } }], clients: [] } } : null));
        await p.route(/\/api\/machines\/projects\/plan\?/, () => ({
          json: {
            plan: {
              project: { id, name: 'Thesis', color: 'violet', folder: '/home/alex/Hydor/Projects/thesis' },
              files: { count: 1284, bytes: 2.3 * gb },
              git: true,
              leftOut: [{ path: 'node_modules', files: 5210, bytes: 1.9 * gb, why: 'rebuilt' }],
              leftOutTotal: { files: 5210, bytes: 1.9 * gb },
              also: [],
              skills: 3,
              notes: 42,
              agents: 1,
              kept: 12,
              documents: { count: 5, bytes: 18_000_000, leftOut: [] },
              wiki: { files: 8, bytes: 40_000 },
              total: { files: 1330, bytes: 2.4 * gb },
            },
            place: { folder: '/home/alex/Hydor/Projects/thesis', free: 11.2 * gb, home: '/home/alex', platform: 'linux', version: '0.143.0' },
          },
        }));
        await ctx.go(`/projects/${id}`, { settle: 1800 });
        await p.click(`js:document.querySelector('[aria-label="More"], [title="More"]')`, { wait: 700 });
        await p.click(anyButton('Send to another machine'), { wait: 1200 });
        await p.click(anyButton('GPU box'), { wait: 1500 });
        await p.park();
        await sleep(500);
        return p.shot(ctx.file, { clip: await around(p, [last('[role="dialog"]')], 0) });
      },
    },
    {
      // The Shared knowledge page, with a base that reads a folder of manuals, and a search tried.
      id: 'projects-knowledge',
      height: 1000,
      async take(p, ctx) {
        const docs = {
          'dishwasher-manual.md': '# Dishwasher manual\n\n## Cleaning the filter\nTwist the filter out every month and rinse it under warm water. Never run the machine without it.\n\n## Error codes\nE4 means the water inlet is blocked: check the hose and the tap.',
          'internet-contract.txt': 'Internet contract, 24 months. The notice period is one month before the end of the term. A fee of 30 EUR applies to an early end of the contract.',
          'warranty-terms.md': '# Warranty terms\n\nThe warranty lasts two years from the day of purchase. Keep the receipt: the claim needs it.',
        };
        const bases = (await ctx.api('GET', '/api/knowledge')).bases ?? [];
        let base = bases.find((b) => b.name === 'Manuals and contracts');
        if (!base) {
          base = await ctx.api('POST', '/api/knowledge', { name: 'Manuals and contracts' });
          console.log('knowledge base keys:', Object.keys(base).join(','));
          fs.mkdirSync(base.filesDir, { recursive: true });
          for (const [name, text] of Object.entries(docs)) fs.writeFileSync(path.join(base.filesDir, name), text);
          await ctx.api('POST', `/api/knowledge/${base.id}/scan`);
          await sleep(3000);
        }
        await ctx.go('/knowledge', { settle: 2500 });
        await p.click(button('Show the documents'), { wait: 900 }).catch(() => {});
        await p.click('main input', { wait: 200 });
        await p.type('notice period');
        await p.key('Enter', 'Enter', 13);
        await sleep(1800);
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await main(p, 715) });
      },
    },
  ];
};
