// The Custom topic's pictures (docs/guide/17-custom.md): the start page's Agent menu with Custom in it, its Permissions
// menu, the card a command waits on, and Settings → Capabilities → Custom. Ids: custom-<part>.

export default ({ sleep, around, main, last, button, anyButton, chip, settingsShot, sessionPart }) => {
  const composer = '[data-tour="composer"]';
  /** The start page with Custom picked in the Agent menu. */
  const pickCustom = async (p, ctx) => {
    await ctx.go('/', { settle: 1800 });
    // The agent last used is the one picked: Claude Code, or Custom from the earlier theme's shot.
    await p.click(`js:[...document.querySelectorAll('${composer} button')].filter((b) => /Claude Code|Custom/.test(b.textContent)).sort((a, b) => a.textContent.length - b.textContent.length)[0]`, { wait: 700 });
  };

  return [
    {
      // The start page's Agent menu: Custom beside Claude Code and Codex.
      id: 'custom-agent',
      height: 900,
      async take(p, ctx) {
        await pickCustom(p, ctx);
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [last('[role="dialog"]')], 0) });
      },
    },
    {
      // Options of a Custom session on the start page, with the Permissions menu open.
      id: 'custom-permissions',
      height: 1000,
      async take(p, ctx) {
        await pickCustom(p, ctx);
        await p.click(anyButton('Custom'), { wait: 900 });
        await p.click(chip(composer, 'Options'), { wait: 800 });
        await p.click(anyButton('Permissions'), { wait: 800 });
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [last('[role="dialog"]')], 0) });
      },
    },
    // The card a command waits on, as Custom words it: Allow, Always allow … and Reject.
    sessionPart('custom-approval', 'checkout', {
      setup: (ctx) => {
        const now = Date.now();
        return {
          [ctx.sessions.checkout.key]: {
            live: { status: 'waiting', startedAt: now - 60_000, turnStartedAt: now - 50_000, pendingApprovals: 1, model: 'opus', effort: 'high', mode: 'default', contextTokens: 41_200, contextWindow: 200_000 },
            overlay: {
              items: [],
              patches: {},
              approvals: [
                {
                  id: 'demo-custom-build',
                  itemId: ctx.sessions.checkout.waitingOn,
                  kind: 'command',
                  title: 'Run a command',
                  detail: 'npm run build',
                  options: [
                    { id: 'allow', label: 'Allow', style: 'primary' },
                    { id: 'always', label: 'Always allow npm run build …', style: 'default' },
                    { id: 'reject', label: 'Reject', style: 'danger' },
                  ],
                  createdAt: now - 20_000,
                },
              ],
            },
          },
        };
      },
      clip: (p) => around(p, [`js:document.querySelector('.anim-pop.rounded-xl')`], 14),
    }),
    {
      // Auto mode and the sandbox for commands: the page's two rows with its title.
      id: 'custom-settings',
      height: 700,
      async take(p, ctx) {
        await ctx.go('/settings?s=custom', { settle: 1800 });
        await p.park();
        await sleep(400);
        const rows = `js:(() => { const e = [...document.querySelectorAll('body *')].find((x) => !x.children.length && x.textContent.trim() === 'Sandbox for commands'); return e?.closest('section') ?? e?.closest('.rounded-2xl'); })()`;
        const title = `js:[...document.querySelectorAll('main h1, main h2')].find((x) => x.textContent.trim() === 'Custom')`;
        return p.shot(ctx.file, { clip: await around(p, [title, rows], 14) });
      },
    },
  ];
};
