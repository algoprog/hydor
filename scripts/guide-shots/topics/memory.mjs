// The Memory topic's pictures (docs/guide/06-memory.md): each group of Settings → Memory, a note opened, the dialogs for adding,
// bringing in and backing up, the chip under a reply, the start page's Memory option and a project's findings.
// What the demo lacks is added in a shot's own setup: a tidy-up's report (kept in the database), notes deleted, and the chip under a reply.

export default ({ sleep, main, around, button, anyButton, last, chip, popup, withDb, startMenu }) => {
  /** The Settings group whose title starts with `title` (its section, with the title above the card). */
  const group = (title) => `js:[...document.querySelectorAll('main section')].find((s) => s.querySelector('header')?.textContent.trim().startsWith(${JSON.stringify(title)}))`;
  const dialog = `js:(() => { const s = [...document.querySelectorAll('.scrim')].pop(); return s?.firstElementChild ?? [...document.querySelectorAll('[role="dialog"]')].pop(); })()`;

  /** Settings → Memory, then what the shot does there, then a crop around `targets`. */
  const page = (id, targets, o = {}) => ({
    id,
    height: o.height ?? 2600,
    ...(o.setup ? { setup: o.setup } : {}),
    async take(p, ctx) {
      if (o.before) await o.before(ctx);
      if (o.route) await o.route(p, ctx);
      await ctx.go(o.url ?? '/settings?s=memory', { settle: 2000 });
      if (o.prepare) await o.prepare(p, ctx);
      if (!o.nopark) await p.park();
      await sleep(o.wait ?? 500);
      return p.shot(ctx.file, { clip: await around(p, typeof targets === 'function' ? targets(p) : targets, o.pad ?? 14) });
    },
  });

  let tidyMade = false;
  /** A tidy-up's report, as the app keeps it, with the notes it worked on. */
  const tidyUp = async (ctx) => {
    if (tidyMade) return;
    tidyMade = true;
    const list = (await ctx.api('GET', '/api/memory/entries?scope=global')).entries ?? [];
    const first = list[0]?.id ?? 1;
    const second = list[1]?.id ?? 2;
    await withDb(ctx, ({ db }) => {
      const at = Date.now() - 3 * 3600_000;
      const report = {
        at,
        checked: 14,
        sessions: 4,
        changes: [
          { entry: first, action: 'updated', scope: 'global', scopeKey: '', kind: 'note', before: 'Alex prefers short answers.', after: 'Alex prefers short answers in plain English, with the conclusion first.', why: 'Merged into #' + first, source: 'tidy' },
          { entry: second, action: 'typed', scope: 'global', scopeKey: '', kind: 'note', before: '', after: 'fact', text: 'Alex lives in Portland, Maine (zone 5b) and rides 9 km to work, with two steep hills.', why: 'Gave it a type', source: 'tidy' },
        ],
      };
      db.prepare('insert into kv(k, v) values (?, ?) on conflict(k) do update set v = excluded.v').run('memory.tidy', JSON.stringify(report));
    });
  };

  let chipMade = false;
  /** Two changes an agent made in the Compare e-bikes session, as the note under its last reply. */
  const chipSetup = async (ctx) => {
    if (chipMade) return;
    chipMade = true;
    const key = ctx.sessions.ebike.key;
    const a = (await ctx.api('POST', '/api/memory/entries', { text: 'Alex rides about 9 km to work, with two steep hills: look for strong hill-climbing motors.', scope: 'global' })).entry;
    const b = (await ctx.api('GET', '/api/memory/entries?scope=session&key=' + encodeURIComponent(key))).entries?.[0];
    const data = {
      changes: [
        { entry: a?.id ?? 1, action: 'added', scope: 'global', scopeKey: '', kind: 'fact', after: 'Alex rides about 9 km to work, with two steep hills: look for strong hill-climbing motors.', why: 'It decides which e-bikes fit', source: 'agent' },
        { entry: b?.id ?? 2, action: 'updated', scope: 'session', scopeKey: key, kind: 'note', before: 'Shortlist so far: Velora Ridge E5 and Urbana Climb 2; budget $2,000.', after: 'Shortlist so far: Velora Ridge E5 ($1,890) and Urbana Climb 2 ($1,749); budget $2,000.', why: 'Prices checked', source: 'agent' },
      ],
    };
    if (b?.id) await ctx.api('PATCH', `/api/memory/entries/${b.id}`, { text: data.changes[1].after });
    const items = (await ctx.api('GET', `/api/sessions/${encodeURIComponent(key)}`)).items ?? [];
    const anchor = items[items.length - 1]?.id;
    await withDb(ctx, ({ db }) => {
      db.prepare("insert into session_notes (id, key, kind, at, anchor, data) values (?, ?, 'memory', ?, ?, ?)").run('demomemchip01', key, Date.now() - 60_000, anchor ?? null, JSON.stringify(data));
    });
  };

  return [
    page('memory-profile', [group('Your profile')]),
    page('memory-notes', [group('Notes')]),
    page('memory-note', [dialog], {
      height: 900,
      url: '/settings?s=memory&notes=global',
      prepare: async (p) => {
        await p.click(`js:[...document.querySelectorAll('main button, main [role="button"]')].find((b) => b.textContent.includes('short answers'))`, { wait: 900 });
      },
      pad: 0,
      nopark: true,
    }),
    page('memory-learning', [group('Learning')], { setup: tidyUp, before: tidyUp }),
    page('memory-tidy-changes', [dialog], {
      before: tidyUp,
      height: 2600,
      prepare: async (p) => {
        await p.click(button('What changed'), { wait: 900 });
      },
      pad: 0,
      nopark: true,
    }),
    page('memory-get', [group('What agents get')], {
      prepare: null,
      route: async (p, ctx) => {
        await p.route(/\/api\/memory(\?|$)/, async (req) => {
          if (req.method !== 'GET') return null;
          const real = await ctx.api('GET', '/api/memory');
          return { json: { ...real, meaning: { on: true, status: 'ready', model: 'mDenseOn', embedded: real.counts?.total ?? 15, total: real.counts?.total ?? 15 } } };
        });
      },
    }),
    page('memory-bring-in', [dialog], {
      height: 2600,
      prepare: async (p) => {
        await p.click(button('Bring in'), { wait: 1500 });
      },
      pad: 0,
      nopark: true,
    }),
    page('memory-backup', [dialog], {
      height: 2600,
      prepare: async (p) => {
        await p.click(button('Memory backup'), { wait: 1200 });
      },
      pad: 0,
      nopark: true,
    }),
    {
      id: 'memory-findings',
      height: 900,
      async take(p, ctx) {
        const id = (await ctx.api('GET', '/api/projects')).spaces.find((x) => x.name === 'Dense retriever')?.id;
        await ctx.go(`/projects/${id}/memory`, { settle: 2500 });
        await p.click(`js:[...document.querySelectorAll('main button')].filter((b) => b.textContent.trim().startsWith('Findings')).sort((a, b) => a.textContent.length - b.textContent.length)[0]`, { wait: 1200 });
        await p.click(`js:[...document.querySelectorAll('main button, main [role="button"]')].filter((b) => b.textContent.includes('Hard negatives from BM25 raise')).sort((a, b) => a.textContent.length - b.textContent.length)[0]`, { wait: 1200 });
        await p.park();
        await sleep(500);
        return p.shot(ctx.file, { clip: await main(p, 735) });
      },
    },
    startMenu('memory-session', 'Options', {
      alone: true,
      then: async (p) => {
        await p.click(chip('[role="dialog"]', 'Memory'), { wait: 700 });
      },
    }),
    {
      id: 'memory-chip',
      height: 900,
      setup: chipSetup,
      async take(p, ctx) {
        await chipSetup(ctx);
        await ctx.go(`/s/${encodeURIComponent(ctx.sessions.ebike.key)}`, { settle: 2500 });
        await p.click(`js:[...document.querySelectorAll('button')].filter((b) => b.textContent.trim().startsWith('Memory ·')).pop()`, { wait: 900 });
        await p.park();
        await sleep(500);
        const b = await p.box(`js:[...document.querySelectorAll('button')].filter((b) => b.textContent.trim().startsWith('Memory ·')).pop()`);
        const x = Math.max(0, b.x - 16);
        const y = Math.max(0, b.y - 16);
        return p.shot(ctx.file, { clip: { x, y, width: Math.min(940, p.size.width - x), height: Math.min(300, p.size.height - y) } });
      },
    },
  ];
};
