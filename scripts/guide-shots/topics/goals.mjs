// The Goals topic's pictures (docs/guide/29-goals.md): the Set a goal dialog, the card that asks you to agree on the checks,
// the map of rounds, a question the goal asks, and the report of a goal that was reached. Ids: goals-<part>.
// The goal's state is the checkout session's (demo.mjs), changed into the state each picture shows and given to the page
// in place of the one the run's own route gives (a route put first wins).

import { goalDemoState } from '../demo.mjs';

export default ({ sleep, around, main, last, button, anyButton, sessionMenuButton, sessionPart, session }) => {
  const MIN = 60_000;
  /** The page's answer for the session's goal, made from the demo's: `change(state, now)` returns the state to show. */
  const withGoal = (change) => async (p, ctx) => {
    const now = Date.now();
    const state = change(goalDemoState(ctx.sessions.checkout, now), now);
    p.routes.unshift({
      test: /\/api\/goals\/[^/?]+/,
      handler: async (req) => (req.method === 'GET' ? { json: { goal: state } } : null),
    });
  };
  const open = (p, ctx, wait = 2500) => ctx.go(session(ctx, 'checkout'), { settle: wait });
  // The goal's place above the message box (other parts have the same attribute: the tallest one).
  const dockEl = `[...document.querySelectorAll('[data-i18n="goal"]')].sort((a, b) => b.getBoundingClientRect().height - a.getBoundingClientRect().height)[0]`;
  const dock = `js:${dockEl}`;

  // The checks of a goal still to be agreed: one of each kind that fits the demo, none measured yet.
  const agreeing = (g) => {
    g.status = 'agreeing';
    g.rounds = [];
    g.best = undefined;
    g.round = undefined;
    g.rules = [];
    g.spentUsd = 0;
    g.activeMs = 0;
    g.contract.checks = [
      { id: 'c1', kind: 'command', label: 'Tests pass', run: 'npm test' },
      { id: 'c2', kind: 'command', label: 'Types check', run: 'npm run typecheck' },
      { id: 'c3', kind: 'measure', label: 'Coverage: checkout at least 90%', run: 'npm run coverage:checkout', target: { op: '>=', value: 90 }, unit: '%' },
      { id: 'c4', kind: 'review', label: 'Expired cards: checkout handles them', claim: 'Checkout handles expired cards: the customer sees a clear message and the order is not placed', evidence: { diff: true } },
      { id: 'c5', kind: 'you', label: 'The checkout page looks right on a phone' },
    ];
    return g;
  };

  return [
    // The session's menu with Set a goal, then its dialog with a goal typed in.
    sessionPart('goals-set', 'checkout', {
      height: 900,
      async prepare(p) {
        await p.click(sessionMenuButton, { wait: 700 });
        await p.click(anyButton('Set a goal'), { wait: 900 });
        await p.click('[role="dialog"] textarea', { wait: 200 });
        await p.type('npm test passes and checkout handles expired cards: the customer sees a clear message and the order is not placed.');
        await sleep(300);
        await p.park();
      },
      clip: (p) => around(p, [last('[role="dialog"]')], 0),
    }),
    {
      // The agreement card: the checks the agent proposed, what is kept safe and the limits, with Start.
      id: 'goals-checks',
      goal: 'working',
      height: 1100,
      async take(p, ctx) {
        await withGoal(agreeing)(p, ctx);
        await open(p, ctx);
        await p.park();
        await sleep(500);
        return p.shot(ctx.file, { clip: await around(p, [`js:${dockEl}?.firstElementChild`], 6) });
      },
    },
    {
      // The rounds as a map: the kept rounds as one line, the undone one hanging below, the goal at the end.
      id: 'goals-map',
      goal: 'working',
      height: 1000,
      async take(p, ctx) {
        await open(p, ctx);
        await p.click(button('Rounds'), { wait: 800 });
        await p.click(`js:[...document.querySelectorAll('[data-i18n="goal"] button, [data-i18n="goal"] [role="tab"], [data-i18n="goal"] [role="radio"]')].find((b) => b.textContent.trim() === 'Map')`, { wait: 1000 });
        // Smaller, so that the map holds Start and the goal at its ends without scrolling.
        await p.eval(`${dockEl}.style.zoom = '0.64'`);
        await sleep(300);
        await p.eval(`${dockEl}.querySelectorAll('*').forEach((e) => { if (e.scrollWidth > e.clientWidth + 4 && /auto|scroll/.test(getComputedStyle(e).overflowX)) e.scrollLeft = 0; })`);
        await p.park();
        await sleep(600);
        const map = `js:${dockEl}?.firstElementChild`;
        return p.shot(ctx.file, { clip: await around(p, [map], 8) });
      },
    },
    {
      // A question at a turning point: three ways, the agent's pick marked.
      id: 'goals-ask',
      goal: 'working',
      height: 1100,
      async take(p, ctx) {
        await withGoal((g, now) => {
          g.status = 'asking';
          g.question = {
            id: 'q1',
            kind: 'way',
            question: 'Two rounds without progress. Which way next?',
            context: 'Best so far is round 4: coverage 84% (needs 90). Moving the card checks into one place did not help.',
            ways: [
              { name: 'Test the discount and the shipping rules', why: 'Most of the code that is not covered is there.', expects: 'Coverage +4 to +6 points', cost: 'about 2 rounds · $0.90' },
              { name: 'Cover the error paths of the payment call', why: 'The payment errors are not tested at all.', expects: 'Coverage +2 to +4 points', cost: 'about 1 round · $0.50' },
              { name: 'Split the checkout file in two, then test each part', why: 'The file is large, and its tests are slow.', expects: 'Coverage +3 points · tests run faster', cost: 'about 3 rounds · $1.40' },
            ],
            pick: 0,
            why: 'trying all three would cost about $2.80. Ways that are cheap to try, it tries without asking.',
            askedAt: now - MIN,
            expiresAt: now + 9 * MIN,
          };
          return g;
        })(p, ctx);
        await open(p, ctx);
        await p.park();
        await sleep(500);
        return p.shot(ctx.file, { clip: await around(p, [`js:document.querySelector('[aria-label="A question from the goal"]')`], 6) });
      },
    },
    {
      // The report of a goal that was reached.
      id: 'goals-report',
      goal: 'working',
      height: 1100,
      async take(p, ctx) {
        await withGoal((g, now) => {
          const fin = g.rounds[g.rounds.length - 1].results.map((r) => (r.id === 'c3' ? { ...r, holds: true, value: 92, closeness: 1 } : r.id === 'c4' ? { ...r, holds: true, closeness: 1, detail: 'An expired card now stops the order with a message.' } : r));
          g.rounds.push({ n: 5, startedAt: now - 9 * MIN, endedAt: now - 2 * MIN, results: fin, score: 1, outcome: 'kept', usd: 0.5, way: 'Test the discount and the shipping rules', did: 'Added tests for the discount and the shipping rules.' });
          g.best = 5;
          g.round = undefined;
          g.status = 'reached';
          g.spentUsd = 2.56;
          g.activeMs = 52 * MIN;
          g.endedAt = now - MIN;
          g.report = { summary: 'All 4 checks hold in the last round, and again in a final check.', final: fin, review: 'Expired cards stop the order with a message, and no test was weakened or skipped.' };
          return g;
        })(p, ctx);
        await open(p, ctx);
        await p.park();
        await sleep(500);
        return p.shot(ctx.file, { clip: await around(p, [dock], 6) });
      },
    },
  ];
};
