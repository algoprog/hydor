// The Agent Guidelines topic's pictures (docs/guide/03-guidelines.md): a project's own field and the start page's Guidelines
// dialog for one session. Their ids are guidelines-<part>.

export default ({ sleep, main, bottomOf, chip, startMenu }) => [
  {
    // The Thesis project's Settings tab, cut to its Agent Guidelines field.
    id: 'guidelines-project',
    height: 1200,
    async take(p, ctx) {
      const id = (await ctx.api('GET', '/api/projects')).spaces.find((x) => x.name === 'Thesis')?.id;
      await ctx.go(`/projects/${id}/settings`, { settle: 2200 });
      await p.park();
      await sleep(500);
      return p.shot(ctx.file, { clip: await main(p, (await bottomOf(p, 'main textarea', 24))) });
    },
  },
  // The start page's Options → Guidelines: This session first, the project's and everyone's on their own tabs.
  startMenu('guidelines-session', 'Options', {
    height: 1300,
    alone: true,
    then: async (p) => {
      await p.click(chip('[role="dialog"]', 'Guidelines'), { wait: 900 });
      await p.click(`js:[...document.querySelectorAll('[role="dialog"]')].pop().querySelector('.cm-content, textarea')`, { wait: 200 });
      await p.type("Only use Python's standard library.");
      await sleep(300);
    },
  }),
];
