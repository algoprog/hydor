// The Plugins topic's pictures (docs/guide/23-plugins.md): the Add menu, a plugin's window, the From a link dialog, the editor of
// a plugin made here and Claude Code's own plugins. The plugin the editor shows is made through the API once for both themes
// (a made-up one: a team's writing skill, a tool server and a few lines of instructions). Nothing is installed or downloaded.
export default ({ sleep, main, bottomOf, around, last, button, anyButton }) => {
  let made = null;
  const dialog = last('[role="dialog"]');
  const popup = last('[role="menu"], [role="dialog"]');
  const NAME = 'team-writing';

  const SKILL = [
    '---',
    'name: press-release-style',
    'description: Use when writing or editing a press release or a product announcement for the team: our headline, quote and boilerplate rules.',
    '---',
    '',
    '# Press release style',
    '',
    '1. Put the news in the headline, in the present tense, under 80 characters.',
    '2. One quote, from a named person, in the second paragraph.',
    '3. End with the boilerplate from the files folder.',
    '',
  ].join('\n');

  /** The plugin the editor shows: made here once for both themes. */
  const world = async (ctx) => {
    if (made) return made;
    const have = (await ctx.api('GET', '/api/plugins')).installed ?? [];
    if (!have.some((x) => x.name === NAME)) {
      await ctx.api('POST', '/api/plugins/new', { name: NAME, title: 'Team writing', description: 'How our team writes press releases, announcements and release notes.' });
      const draft = await ctx.api('GET', `/api/plugins/${NAME}/draft`);
      await ctx.api('PUT', `/api/plugins/${NAME}/draft`, {
        ...draft,
        category: 'Writing',
        instructions: 'Use the press-release-style skill for anything the team publishes. Keep the tone plain and specific.',
        skills: [{ name: 'press-release-style', text: SKILL }],
        servers: [{ name: 'word-count', type: 'stdio', command: 'python3', args: ['${PLUGIN_ROOT}/files/count.py'], env: {} }],
      }).catch((e) => console.warn(`  plugins: ${e.message}`));
    }
    made = true;
    return made;
  };
  const open = async (p, ctx, wait = 1800) => {
    await world(ctx);
    await ctx.go('/settings?s=plugins', { settle: wait });
    await p.park();
    await sleep(300);
  };
  // The section's own Add button, the first on the page: the rows of plugins that come with the app have an Add of their own (it installs).
  const addMenu = `js:[...document.querySelectorAll('main button')].find((b) => b.textContent.trim() === 'Add')`;

  return [
    {
      // Settings → Plugins with the Add menu open: make one, make one with an agent, from a link, a .zip or a folder.
      id: 'plugins-add',
      height: 900,
      async take(p, ctx) {
        await open(p, ctx);
        await p.click(addMenu, { wait: 700 });
        await p.park();
        await sleep(300);
        return p.shot(ctx.file, { clip: await around(p, [popup, addMenu], 10) });
      },
    },
    {
      // A plugin that comes with the app, opened: what it gives agents and what it needs (ticks and crosses).
      id: 'plugins-window',
      height: 1100,
      async take(p, ctx) {
        await open(p, ctx);
        await p.click(`js:[...document.querySelectorAll('main button')].find((b) => b.textContent.trim() === 'Text from pictures')`, { wait: 1500 });
        await p.park();
        await sleep(500);
        return p.shot(ctx.file, { clip: await around(p, [dialog], 0) });
      },
    },
    {
      // Add → From a link: the address box and the branch or folder inside the repository.
      id: 'plugins-link',
      height: 900,
      async take(p, ctx) {
        await open(p, ctx);
        await p.click(addMenu, { wait: 700 });
        await p.click(`js:[...document.querySelectorAll('button, [role="menuitem"]')].filter((e) => e.textContent.trim() === 'From a link').pop()`, { wait: 800 });
        await p.click('[role="dialog"] input');
        await p.type('acme/agent-tools');
        await p.park();
        await sleep(300);
        return p.shot(ctx.file, { clip: await around(p, [dialog], 0) });
      },
    },
    {
      // The editor of a plugin made here, on its Skills tab.
      id: 'plugins-make',
      height: 1000,
      async take(p, ctx) {
        await open(p, ctx);
        await p.click(`js:[...document.querySelectorAll('main button')].find((b) => b.textContent.trim() === 'Team writing')`, { wait: 1200 });
        await p.click(`js:[...document.querySelectorAll('[role="dialog"] button[aria-label="More"]')].pop()`, { wait: 600 });
        await p.click(`js:[...document.querySelectorAll('button, [role="menuitem"]')].filter((e) => e.textContent.trim() === 'Change it').pop()`, { wait: 1200 });
        await p.click(`js:[...document.querySelectorAll('[role="dialog"] [role="tab"], [role="dialog"] button')].filter((e) => e.textContent.trim().startsWith('Skills')).pop()`, { wait: 700 });
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [dialog], 0) });
      },
    },
  ];
};
