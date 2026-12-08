// The Engineering topic's pictures (docs/guide/26-engineering.md): the CI doctor example's form, a webhook task's row with its
// address, the Fix new issues form, the Find what broke it form on the Git page and the Swarm choices with Campaign. The demo's
// folders live in a scratch folder: the pictures show them under ~.

import { execFileSync } from 'node:child_process';

export default ({ sleep, around, last, button, anyButton, chip }) => {
  const dialog = last('[role="dialog"]');
  const composer = '[data-tour="composer"]';
  /** The demo's folders sit in a scratch folder: the pictures show them under ~. */
  const hideHome = (p) =>
    p.eval(`(() => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeValue = n.nodeValue.replace(/\\/dev\\/shm\\/guide-shots-demo-[A-Za-z0-9]+\\/home/g, '~').replace(/http:\\/\\/127\\.0\\.0\\.1:\\d+/g, 'https://hydor.example.com'); })()`);
  /** Settings → Scheduled tasks with all the examples shown. */
  const examples = async (p, ctx) => {
    await ctx.go('/settings?s=tasks', { settle: 1800 });
    await p.eval(`(${button('Show all examples').slice(3)})?.scrollIntoView({ block: 'center' })`);
    await sleep(300);
    await p.click(button('Show all examples'), { wait: 500 });
  };
  const example = (text) => `js:[...document.querySelectorAll('main button, main [role="button"]')].filter((b) => b.textContent.trim().startsWith(${JSON.stringify(text)})).pop()`;

  return [
    {
      // The CI doctor example: repository folder, which CI, what it may do and who runs it.
      id: 'engineering-ci-form',
      height: 1100,
      async take(p, ctx) {
        await examples(p, ctx);
        await p.eval(`(${example('CI doctor').slice(3)})?.scrollIntoView({ block: 'center' })`);
        await sleep(300);
        await p.click(example('CI doctor'), { wait: 900 });
        await hideHome(p);
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [dialog], 10) });
      },
    },
    {
      // The task once made: its row in the list, with the address to paste into the CI and where to paste it.
      id: 'engineering-webhook',
      height: 1100,
      async take(p, ctx) {
        await examples(p, ctx);
        await p.eval(`(${example('CI doctor').slice(3)})?.scrollIntoView({ block: 'center' })`);
        await sleep(300);
        await p.click(example('CI doctor'), { wait: 900 });
        await p.click(`js:[...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent.trim() === 'Create task')`, { wait: 1800 });
        await ctx.go('/settings?s=tasks', { settle: 2200 });
        await hideHome(p);
        await p.park();
        await sleep(400);
        const row = `js:(() => { const el = [...document.querySelectorAll('main *')].find((e) => e.textContent.trim().startsWith('CI doctor') && ![...e.children].some((c) => c.textContent.trim().startsWith('CI doctor'))); let n = el; while (n && n.parentElement && !(n.querySelector('[aria-label="Task menu"]') && n.querySelector('code'))) n = n.parentElement; return n; })()`;
        await p.eval(`(${row.slice(3)})?.scrollIntoView({ block: 'center' })`);
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [row], 12) });
      },
    },
    {
      // The Fix new issues example: where the issues are, when it starts, how it learns of them and the two limits.
      id: 'engineering-fix-form',
      height: 1500,
      async take(p, ctx) {
        await examples(p, ctx);
        await p.eval(`(${example('Fix new issues').slice(3)})?.scrollIntoView({ block: 'center' })`);
        await sleep(300);
        await p.click(example('Fix new issues'), { wait: 900 });
        await hideHome(p);
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [dialog], 10) });
      },
    },
    {
      // The Git page's History with Find what broke it open: worked at, broken at, what is broken, how to check.
      id: 'engineering-bisect',
      height: 1000,
      async take(p, ctx) {
        await ctx.go(`/git?path=${encodeURIComponent(ctx.sessions.checkout.cwd)}&tab=history&bisect=1`, { settle: 2500 });
        await p.click('[role="dialog"] input', { wait: 200 });
        await p.type(execFileSync('git', ['-C', ctx.sessions.checkout.cwd, 'log', '--format=%h', '-n', '6']).toString().trim().split('\n').pop());
        await p.click('[role="dialog"] textarea', { wait: 200 });
        await p.type('Paying with a gift card fails with “amount mismatch”');
        await hideHome(p);
        await p.park();
        await sleep(500);
        return p.shot(ctx.file, { clip: await around(p, [dialog], 10) });
      },
    },
    {
      // The start page's Swarm choices (Options → Swarm): Off, Swarm and Campaign.
      id: 'engineering-campaign',
      height: 900,
      async take(p, ctx) {
        await ctx.go('/', { settle: 1800 });
        await p.click(chip(composer, 'Options'), { wait: 800 });
        await p.click(chip('[role="dialog"]', 'Swarm'), { wait: 800 });
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [dialog], 10) });
      },
    },
  ];
};
