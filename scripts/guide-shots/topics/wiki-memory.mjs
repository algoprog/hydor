// The Wiki memory topic's pictures (docs/guide/28-wiki-memory.md): the project's Settings choice, the wiki's settings group,
// the Wiki updates window, a document's pane with its pin, the ⋯ menu's wiki jobs, the Memory tab and an article opened.
// All of them are of the Thesis project, whose wiki, areas and updates the demo makes (demo.mjs: wikiData and the wiki files).

import fs from 'node:fs';
import path from 'node:path';

export default ({ sleep, main, around, button, anyButton, last }) => {
  let docsMade = false;
  const idOf = async (ctx, name) => (await ctx.api('GET', '/api/projects')).spaces.find((x) => x.name === name)?.id;
  const group = (title) => `js:[...document.querySelectorAll('main section')].find((s) => s.querySelector('header')?.textContent.trim().startsWith(${JSON.stringify(title)}))`;
  const rowWith = (text) => `js:[...document.querySelectorAll('main button, main [role="button"], main li')].find((e) => e.textContent.includes(${JSON.stringify(text)}))`;
  /** The ⋯ button of the Memory tab. */
  const more = `js:[...document.querySelectorAll('main button')].filter((b) => /^(⋯|…|\\.\\.\\.)$/.test(b.textContent.trim()) || /more|menu/i.test(b.getAttribute('aria-label') ?? '')).pop()`;
  const memory = async (p, ctx, part) => {
    const id = await idOf(ctx, 'Thesis');
    await ctx.go(`/projects/${id}/memory${part ? `?part=${part}` : ''}`, { settle: 2200 });
  };

  return [
    {
      // The project's own Settings tab: the Wiki memory choice and the number of documents its wiki reads.
      id: 'wiki-memory-switch',
      height: 1760,
      async take(p, ctx) {
        const id = await idOf(ctx, 'Thesis');
        await ctx.go(`/projects/${id}/settings`, { settle: 2200 });
        await p.park();
        await sleep(500);
        const row = (t) => `js:[...document.querySelectorAll('main *')].filter((e) => e.textContent.trim().startsWith(${JSON.stringify(t)}) && e.children.length <= 3).pop()?.closest('section, .rounded-xl, .rounded-2xl') ?? null`;
        return p.shot(ctx.file, { clip: await around(p, [row('Wiki memory'), row('Most documents to read into its wiki')], 14) });
      },
    },
    {
      // Settings → Memory → Wiki memory: the switches, the folder and the limit.
      id: 'wiki-memory-folder',
      height: 2600,
      async take(p, ctx) {
        await ctx.go('/settings?s=memory', { settle: 2200 });
        // The demo's folder is under its scratch home: show the usual one (the box only looks changed).
        await p.eval(`(() => { const i = [...document.querySelectorAll('main input')].find((x) => x.value.endsWith('/Hydor/.wiki')); if (i) i.value = '/home/alex/Hydor/.wiki'; })()`);
        await p.park();
        await sleep(500);
        return p.shot(ctx.file, { clip: await around(p, [group('Wiki memory')], 14) });
      },
    },
    {
      // The Wiki updates window: what new documents, a conversation, commits and the areas did lately.
      id: 'wiki-memory-updates',
      height: 900,
      async take(p, ctx) {
        // The documents the pin shot adds cannot be read here (no helper model): leave their rows out.
        await p.route(/\/api\/projects\/[^/]+\/wiki\/updates/, async (req) => {
          if (req.method !== 'GET') return null;
          const real = await ctx.api('GET', new URL(req.url).pathname);
          return { json: { ...real, updates: real.updates.filter((u) => !u.error?.startsWith('Could not reach')) } };
        });
        await memory(p, ctx, 'wiki');
        await p.click(more, { wait: 700 });
        await p.click(anyButton('Wiki updates'), { wait: 1200 });
        await p.park();
        await sleep(500);
        return p.shot(ctx.file, { clip: await around(p, [last('[role="dialog"]')], 0) });
      },
    },
    {
      // A document opened in the pane: its facts and the switch that pins it for the wiki.
      id: 'wiki-memory-pin',
      height: 860,
      async take(p, ctx) {
        if (!docsMade) {
          docsMade = true;
          const space = await idOf(ctx, 'Thesis');
          const base = await ctx.api('POST', '/api/knowledge', { name: 'Thesis sources', space });
          fs.mkdirSync(base.filesDir, { recursive: true });
          fs.writeFileSync(path.join(base.filesDir, 'library-survey-2024.md'), '# Library survey 2024\n\n## Method\nThe survey went to 214 town libraries by mail and e-mail; 88 answered (41%).\n\n## Findings\nThe median branch is open 28 hours a week, with 1.5 paid staff. Town budgets pay 71% of running costs.');
          fs.writeFileSync(path.join(base.filesDir, 'maple-falls-interview.md'), '# Interview: Maple Falls\n\nThe librarian says the Friends group runs Saturday hours and raises money with two book sales a year.');
          await ctx.api('POST', `/api/knowledge/${base.id}/scan`);
          await sleep(3500);
          const doc = ((await ctx.api('GET', `/api/knowledge/${base.id}/docs`)).docs ?? []).find((d) => d.path.includes('library-survey'));
          if (doc) await ctx.api('PUT', `/api/knowledge/documents/${doc.id}/wiki-pin`, { pin: true });
        }
        await memory(p, ctx, 'documents');
        await p.click(rowWith('library-survey-2024'), { wait: 1200 });
        await p.park();
        await sleep(500);
        return p.shot(ctx.file, { clip: await main(p, 800) });
      },
    },
    {
      // The ⋯ menu of the Memory tab with the wiki's jobs.
      id: 'wiki-memory-menu',
      height: 860,
      async take(p, ctx) {
        await memory(p, ctx, 'wiki');
        await p.click(more, { wait: 800 });
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [more, last('[role="menu"], [role="dialog"]')], 24) });
      },
    },
    {
      // The tab with everything in one list: the search box, Add and ⋯, the chips and the rows.
      id: 'wiki-memory-tab',
      height: 780,
      async take(p, ctx) {
        await memory(p, ctx, '');
        await p.park();
        await sleep(600);
        return p.shot(ctx.file, { clip: await main(p) });
      },
    },
    {
      // A wiki article read in the pane, with its links and the sources listed under it.
      id: 'wiki-memory-article',
      height: 860,
      async take(p, ctx) {
        await memory(p, ctx, 'wiki');
        await p.click(rowWith('Public libraries in small towns'), { wait: 1300 });
        await p.park();
        await sleep(500);
        return p.shot(ctx.file, { clip: await main(p) });
      },
    },
  ];
};
