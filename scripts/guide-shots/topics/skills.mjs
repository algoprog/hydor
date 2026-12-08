// The Skills topic's pictures (docs/guide/13-skills.md): the Skills page's top with its ⋯ menu, a "Using skill" pill in a
// conversation, a skill's window, the New skill form and the card an agent shows to propose a skill. The demo has no proposal
// and no session that loaded a skill: both are made here once for both themes (made-up, nothing from a real account).
import crypto from 'node:crypto';
import path from 'node:path';
import { Transcript, own } from '../demo.mjs';

const MIN = 60_000;

export default ({ sleep, main, around, button, anyButton, last, withDb }) => {
  let made = null;
  const dialog = last('[role="dialog"]');
  const more = `js:document.querySelector('main button[aria-label="More"]')`;

  const BODY = [
    '# Sort receipts by quarter',
    '',
    '## When it applies',
    'Receipts or invoices to file by date, with each quarter added up.',
    '',
    '## Steps',
    '1. Read the date and the amount on each receipt; list any you cannot read and ask.',
    '2. Move each into a folder per quarter (Q1 to Q4).',
    '3. Write totals.csv with one line per quarter, in EUR.',
    '4. Open two receipts at random and check their line in the total.',
    '',
    '## Mistakes to avoid',
    '- A receipt dated on the last day of a quarter belongs to that quarter.',
    '- Never guess a missing amount: ask.',
  ].join('\n');
  const TEXT = `---\nname: receipts-by-quarter\ndescription: Use when receipts or invoices need filing by date: sort them into one folder per quarter and add up each quarter, in EUR.\n---\n\n${BODY}\n`;

  /** The session where an agent loaded a skill and proposed a new one, and the proposal: once for both themes. */
  const world = async (ctx) => {
    if (made) return made;
    const now = Date.now();
    const projects = path.join(ctx.home, '.claude/projects');
    const cwd = path.join(ctx.home, 'code/shop-api');
    const t = new Transcript({ cwd, at: now - 70 * MIN });
    t.user('Sort the receipts in the Receipts folder into quarters and add up each one in euros.');
    t.tool('Skill', { skill: 'spreadsheets' }, { say: 'This ends in a spreadsheet, so I’ll load the spreadsheet skill first.', text: 'Launching skill: spreadsheets', ms: 400 });
    t.tool('Bash', { command: 'ls Receipts | head', description: 'List the receipts' }, { text: '2026-01-12-hardware.pdf\n2026-02-03-fuel.pdf\n2026-04-19-fuel.pdf\n2026-07-02-office.pdf\n…', ms: 600 });
    t.say(['All 38 receipts are sorted into four quarters, and `totals.csv` has each quarter’s total in euros.'], { out: 220 });
    await ctx.api('GET', '/api/skillpack');
    const id = crypto.randomBytes(6).toString('hex');
    const data = {
      reason: 'The receipts had to be filed by date and added up by quarter: a method that took two tries to get right (a receipt on the last day of a quarter went into the next one at first).',
      after: TEXT,
      findings: [],
      scope: 'library',
    };
    t.tool(own('skill_save'), { name: 'receipts-by-quarter', description: 'Use when receipts or invoices need filing by date: sort them into one folder per quarter and add up each quarter, in EUR.', body: BODY, reason: data.reason }, {
      text: `The user is now looking at a card with the proposed skill “receipts-by-quarter”. Nothing is saved until they approve it, and their answer will come to you as a message: carry on with the task meanwhile, and do not ask them about it in text. (proposal ${id})`,
      ms: 700,
    });
    t.say(['I proposed keeping this method as a skill: it waits for your OK.'], { out: 60 });
    t.title('Receipts by quarter').save(projects);
    const key = t.key;
    for (let i = 0; i < 60; i++) {
      const list = await ctx.api('GET', '/api/sessions?limit=300');
      if (new Set((list.sessions ?? list).map((s) => s.key)).has(key)) break;
      await sleep(500);
    }
    await withDb(ctx, ({ db }) => {
      db.prepare('insert into skillpack_proposals (id, key, kind, name, status, created_at, data) values (?, ?, ?, ?, ?, ?, ?)').run(id, key, 'new', 'receipts-by-quarter', 'pending', now - 60 * MIN, JSON.stringify(data));
    });
    made = { key, id };
    return made;
  };
  const sessionUrl = (m) => `/s/${encodeURIComponent(m.key)}`;

  return [
    {
      // Settings → Skills: the top of the page with its ⋯ menu, the group of suggestions and the filters.
      id: 'skills-page',
      height: 900,
      async take(p, ctx) {
        await world(ctx);
        await ctx.go('/settings?s=skills', { settle: 2200 });
        await p.click(more, { wait: 700 });
        await p.park();
        await sleep(400);
        const heading = `js:[...document.querySelectorAll('main h1, main h2')].find((e) => e.textContent.trim() === 'Skills')`;
        const row = `js:[...document.querySelectorAll('main button')].find((b) => b.textContent.trim() === 'decisions-log')`;
        return p.shot(ctx.file, { clip: await around(p, [heading, row, more], 28) });
      },
    },
    {
      // A conversation where the agent loaded a skill: the "Using skill" pill, and the card that proposes a new one.
      id: 'skills-using',
      height: 900,
      async take(p, ctx) {
        const m = await world(ctx);
        await ctx.go(sessionUrl(m), { settle: 2500 });
        await p.park();
        await sleep(500);
        const reply = `js:[...document.querySelectorAll('main p')].find((e) => e.textContent.startsWith('All 38 receipts'))`;
        return p.shot(ctx.file, { clip: await around(p, [anyButton('Using skill'), reply], 16) });
      },
    },
    {
      // A skill's window: where it comes from, its switch, when to use it, its instructions and its history.
      id: 'skills-window',
      height: 1000,
      async take(p, ctx) {
        await world(ctx);
        await ctx.go('/settings?s=skills', { settle: 2200 });
        await p.click('main input[placeholder^="Search"]');
        await p.type('research');
        await sleep(600);
        await p.click(`js:[...document.querySelectorAll('main button')].find((b) => b.textContent.trim() === 'research')`, { wait: 1200 });
        await p.park();
        await sleep(500);
        return p.shot(ctx.file, { clip: await around(p, [dialog], 0) });
      },
    },
    {
      // New skill: the form.
      id: 'skills-new',
      height: 1000,
      async take(p, ctx) {
        await ctx.go('/settings?s=skills', { settle: 2200 });
        await p.click(button('New skill'), { wait: 900 });
        await p.click('[role="dialog"] input');
        await p.type('invoice-checks');
        await p.click('[role="dialog"] textarea');
        await p.type('Use when checking a supplier’s invoice before it is paid');
        await p.click(`js:[...document.querySelectorAll('[role="dialog"] textarea')][1]`);
        await p.type('# Invoice checks\n\n1. Match the invoice to its order and delivery note.\n2. Check the totals, the tax and the bank details.\n3. Flag anything that differs, and ask before paying.');
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await around(p, [dialog], 0) });
      },
    },
    {
      // The card of a proposed skill, opened from Settings: why, when it applies, the text and its buttons.
      id: 'skills-proposal',
      height: 1000,
      async take(p, ctx) {
        await world(ctx);
        await ctx.go('/settings?s=skills', { settle: 2200 });
        await p.click(button('Review'), { wait: 1200 });
        await p.park();
        await sleep(500);
        return p.shot(ctx.file, { clip: await around(p, [dialog], 0) });
      },
    },
  ];
};
