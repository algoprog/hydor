// The Agents guide topic (docs/guide/05-agents.md): one picture for each part of the Agents page, an agent's own page, the
// windows for making one, its versions, examples and results, the start page's agent menu and the settings for task folders.
// Their ids are agents-<part>. Alex's Library scout is the agent of the pictures; what only they show (a few versions,
// examples, handed-back results, a Claude Code agent file) is added once by `scout`, `files` and `results` below.
import fs from 'node:fs';
import path from 'node:path';

export default ({ sleep, main, around, bottomOf, last, button, anyButton, settingsShot, startMenu, withDb }) => {
  /** Runs `work` once, however many shots (and themes) ask for it. */
  const done = new Map();
  const once = (key, work) => {
    if (!done.has(key)) done.set(key, work());
    return done.get(key);
  };

  const agentsOf = async (ctx) => (await ctx.api('GET', '/api/assistants')).assistants;
  const byName = async (ctx, name) => (await agentsOf(ctx)).find((a) => a.name === name);

  /** The Library scout, with the tools, results and examples its pictures show, and three versions kept as it changed. */
  const scout = (ctx) =>
    once('scout', async () => {
      const a = await byName(ctx, 'Library scout');
      const save = (change, why) => ctx.api('PUT', `/api/assistants/${a.id}`, { ...a, ...change, why });
      // Version 2: it may search the web now and thinks with Standard; version 3: it hands back fields; then it is Quick again.
      await save({ tier: 'standard', budgetUsd: 5 }, 'It needed more than a quick model for the weekly papers.');
      await save({
        tier: 'quick',
        budgetUsd: 3,
        output: {
          fields: [
            { id: 'count', label: 'New studies', type: 'number', required: true },
            { id: 'best', label: 'Closest to the thesis', type: 'text', required: true },
          ],
          to: [{ kind: 'library' }, { kind: 'notify' }],
        },
        examples: [
          {
            id: 'quiet',
            name: 'A quiet week',
            message: 'Find this week’s new studies. Nothing new came out since last Friday.',
            checks: ['It says plainly when it found nothing new', '{{result.count}} = 0'],
          },
          {
            id: 'busy',
            name: 'A busy week',
            message: 'Find this week’s new studies on small-town public libraries and keep the best five.',
            checks: ['It names five studies, each with a link', 'It says why the closest one matters to the thesis', '{{result.count}} > 0'],
          },
        ],
      }, 'Gave it fields to hand back, and two examples.');
      // Its schedule, at a time well away from now (the demo's own is left out when it is within three hours of it).
      const tasks = (await ctx.api('GET', '/api/tasks')).tasks;
      if (!tasks.some((t) => t.extra?.assistant === a.id)) {
        const hour = (Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/New_York' }).format(Date.now())) + 12) % 24;
        await ctx.api('POST', '/api/tasks', {
          name: 'New library studies',
          prompt: 'Find this week’s new studies and keep the best five.',
          agent: 'claude',
          cwd: path.join(ctx.home, 'Hydor/Tasks'),
          model: 'sonnet',
          schedule: { kind: 'daily', time: `${String(hour).padStart(2, '0')}:00`, days: [1, 2, 3, 4, 5] },
          extra: { assistant: a.id },
        });
      }
      return a.id;
    });

  /** Results the scout handed back, straight into the demo's database (no agent runs here). */
  const results = (ctx) =>
    once('results', async () => {
      const id = await scout(ctx);
      await ctx.api('GET', `/api/assistants/${id}/results`); // makes the table
      const rows = [
        [1, 6, 'Rural branches and weekend hours', 'Rural branches keep weekend hours longer than urban ones, a study of 212 towns finds', ''],
        [8, 4, 'Library cards and local trust', 'Towns that ran a card drive saw more first-time borrowers', ''],
        [15, 7, 'Closing a branch', 'What residents of seven small towns lost when a branch closed', ''],
      ];
      await withDb(ctx, (c) => {
        if (c.db.prepare('select count(*) as n from agent_results where agent = ?').get(id).n) return;
        const add = c.db.prepare('insert into agent_results (agent, at, session_key, line, value, sent) values (?, ?, ?, ?, ?, ?)');
        for (const [daysAgo, count, best, line, link] of rows.reverse())
          add.run(id, Date.now() - daysAgo * 86_400_000, ctx.sessions.checkout.key, line, JSON.stringify({ count, best }), JSON.stringify([
            { kind: 'library', ok: true, detail: 'A new version of Library scout' },
            { kind: 'notify', ok: true, detail: 'Sent' },
          ]));
      });
    });

  /** Two Claude Code agent files in the demo's home, for the Import window to find. */
  const files = (ctx) =>
    once('files', async () => {
      const dir = path.join(ctx.home, '.claude', 'agents');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'code-reviewer.md'), '---\nname: code-reviewer\ndescription: Reviews a change for bugs and missing tests. Use after writing code.\nmodel: sonnet\ntools: Read, Grep, Glob\n---\nYou review the change you are given. Bugs first, then missing tests, then style.\n');
      fs.writeFileSync(path.join(dir, 'release-notes.md'), '---\nname: release-notes\ndescription: Writes release notes from the commits since the last version.\ntools: Read, Bash\n---\nRead the commits since the last tag and write the notes in plain words.\n');
    });

  /** A panel of an agent's page, by the heading it starts with: its card, down to the next heading. */
  const panel = (title) =>
    `js:(() => { const h = [...document.querySelectorAll('main h3')].find((e) => e.textContent.trim().startsWith(${JSON.stringify(title)})); return h?.closest('section, .rounded-2xl, .rounded-xl') ?? h?.parentElement?.parentElement; })()`;

  /** The scout's own page. */
  const page = (id, o = {}) => ({
    id,
    height: o.height ?? 1000,
    async take(p, ctx) {
      const sid = await scout(ctx);
      await results(ctx);
      if (o.setup) await o.setup(ctx);
      await ctx.go(`/agents/${sid}`, { settle: 2200 });
      if (o.prepare) await o.prepare(p, ctx);
      await p.park();
      await sleep(o.wait ?? 700);
      return p.shot(ctx.file, { clip: await o.clip(p, ctx) });
    },
  });

  return [
    // An agent's own page: its settings as a few sentences, and what it did.
    page('agents-agent', { height: 900, clip: (p) => main(p, 900) }),
    {
      // The Built in place: the agents that come with the app.
      id: 'agents-builtin',
      height: 900,
      async take(p, ctx) {
        await ctx.go('/agents?place=builtin', { settle: 1800 });
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await main(p, 760) });
      },
    },
    {
      // The New agent window at Describe, with a sentence in the box.
      id: 'agents-new',
      height: 800,
      async take(p, ctx) {
        await ctx.go('/agents?new=1', { settle: 1800 });
        await p.click('[role="dialog"] textarea');
        await p.type('Every Friday afternoon, write my weekly progress report from my commits and notes, and let me check it before it goes.');
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [last('[role="dialog"]')], 0) });
      },
    },
    page('agents-settings', {
      height: 900,
      prepare: async (p) => {
        await p.click(button('All settings'), { wait: 1200 });
        await p.click(`js:[...document.querySelectorAll('[role="dialog"] button')].filter((b) => b.textContent.trim().startsWith('Model')).pop()`, { wait: 800 });
      },
      clip: (p) => around(p, [last('[role="dialog"]')], 0),
    }),
    page('agents-versions', {
      height: 900,
      prepare: async (p) => {
        await p.click(`js:[...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'More' || b.title === 'More' || b.textContent.trim() === 'More')`, { wait: 700 });
        await p.click(anyButton('Versions'), { wait: 1200 });
        await p.click(`js:[...document.querySelectorAll('[role="dialog"] button, [role="dialog"] [role="button"]')].find((b) => /^v2/.test(b.textContent.trim()))`, { wait: 900 }).catch(() => {});
      },
      clip: (p) => around(p, [last('[role="dialog"]')], 0),
    }),
    page('agents-examples', {
      height: 1300,
      prepare: async (p) => {
        await p.eval(`(${panel('Examples').slice(3)})?.scrollIntoView({ block: 'center' })`);
        await p.click(button('Add an example'), { wait: 700 });
        await p.click('main textarea');
        await p.type('Write this week’s report: I merged two pull requests and fixed the login bug.');
        await p.click('main input[placeholder="It names both pull requests"]');
        await p.type('It names both pull requests');
        await sleep(400);
      },
      clip: (p) => around(p, [panel('Examples')], 12),
    }),
    page('agents-handback', {
      height: 1500,
      prepare: async (p) => {
        await p.eval(`(${panel('What it handed back').slice(3)})?.scrollIntoView({ block: 'center' })`);
        await sleep(500);
      },
      clip: (p) => around(p, [panel('What it handed back')], 12),
    }),
    {
      // Schedules: the week, with what ran and what runs next.
      id: 'agents-schedules',
      height: 1700,
      async take(p, ctx) {
        await scout(ctx);
        await ctx.go('/agents/schedules', { settle: 2200 });
        await p.click(button('Month'), { wait: 900 });
        await p.park();
        await sleep(500);
        return p.shot(ctx.file, { clip: await main(p, 1075) });
      },
    },
    // The start page's agent menu: the built-ins first, then Alex's own.
    startMenu('agents-start', 'Agent', { alone: true }),
    {
      // Import Claude Code agent files: the files it finds.
      id: 'agents-import',
      height: 800,
      async take(p, ctx) {
        await files(ctx);
        await ctx.go('/agents', { settle: 1800 });
        await p.click(button('New'), { wait: 700 });
        await p.click(anyButton('Import Claude Code agent files'), { wait: 1200 });
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [last('[role="dialog"]')], 0) });
      },
    },
    // Settings → Capabilities → Your agents: the task folders and the clean-up switch.
    settingsShot('agents-tasks', 'assistants', { height: 560 }),
  ];
};
