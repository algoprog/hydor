// The Research topic's pictures (docs/guide/25-researchers.md): the research apps' own pages and forms, the LaTeX editor's
// check before submitting, and Settings → Lean. What the demo lacks is added in a shot's setup: the Reading list's papers
// (through the app's own data API) and a paper in the Thesis project.

const b64 = (s) => Buffer.from(s).toString('base64');

export default ({ sleep, main, bottomOf, around, button, anyButton, withDb, settingsShot }) => {
  const leafStarts = (text) => `js:[...document.querySelectorAll('body *')].filter((e) => !e.children.length && e.textContent.trim().startsWith(${JSON.stringify(text)})).pop()`;
  const dialog = `js:(() => { const s = [...document.querySelectorAll('.scrim')].pop(); return s?.firstElementChild ?? [...document.querySelectorAll('[role="dialog"]')].pop(); })()`;

  /** An app's own page or form: open it, then cut from the top of the page to `until` (or `height` pixels). */
  const appPage = (id, url, o = {}) => ({
    id,
    height: o.height ?? 1100,
    ...(o.setup ? { setup: o.setup } : {}),
    async take(p, ctx) {
      if (o.before) await o.before(ctx);
      await ctx.go(url, { settle: o.settle ?? 2200 });
      if (o.prepare) await o.prepare(p, ctx);
      await p.park();
      await sleep(o.wait ?? 600);
      const end = o.until ? await bottomOf(p, typeof o.until === 'function' ? o.until(p) : o.until, o.pad ?? 24) : undefined;
      return p.shot(ctx.file, { clip: await main(p, end ?? o.cut) });
    },
  });

  // The Reading list's papers, made once through the app's own data.
  let papers = false;
  const readingList = async (ctx) => {
    if (papers) return;
    papers = true;
    const base = '/api/apps/tpl:reading-list/data/papers';
    const rows = [
      { title: 'Attention Is All You Need', authors: 'Vaswani, Shazeer, Parmar, Uszkoreit, Jones, Gomez, Kaiser, Polosukhin', year: 2017, venue: 'NeurIPS', arxiv: '1706.03762', status: 'Read', project: 'Dense retrieval', tags: ['transformers'], read_on: '2026-11-18' },
      { title: 'Dense Passage Retrieval for Open-Domain Question Answering', authors: 'Karpukhin, Oguz, Min, Lewis, Wu, Edunov, Chen, Yih', year: 2020, venue: 'EMNLP', arxiv: '2004.12832', status: 'Reading', project: 'Dense retrieval', tags: ['dense', 'retrieval'] },
      { title: 'ColBERT: Efficient and Effective Passage Search via Contextualized Late Interaction over BERT', authors: 'Khattab, Zaharia', year: 2020, venue: 'SIGIR', arxiv: '2004.12832', status: 'To read', project: 'Dense retrieval', tags: ['dense', 'late interaction'] },
      { title: 'BEIR: A Heterogeneous Benchmark for Zero-shot Evaluation of Information Retrieval Models', authors: 'Thakur, Reimers, Rücklé, Srivastava, Gurevych', year: 2021, venue: 'NeurIPS Datasets and Benchmarks', arxiv: '2104.08663', status: 'To read', project: 'Dense retrieval', tags: ['benchmark'] },
      { title: 'SPLADE: Sparse Lexical and Expansion Model for First Stage Ranking', authors: 'Formal, Piwowarski, Clinchant', year: 2021, venue: 'SIGIR', arxiv: '2107.05720', status: 'To read', project: 'Sparse retrieval', tags: ['sparse'] },
    ];
    for (const r of rows) {
      const { id, ...rec } = r;
      await ctx.api('POST', base, { record: { ...rec, added: '2026-11-10' } }).catch(() => {});
    }
  };

  /** A finished run of a ready-made app, as its own page reads it (its latest one): `result` is what its view shows. */
  const runs = {};
  const addRun = async (ctx, tpl, name, inputs, result) => {
    if (runs[tpl]) return runs[tpl];
    const { template } = await ctx.api('GET', `/api/apps/tpl:${tpl}`);
    const now = Date.now();
    runs[tpl] = await withDb(ctx, ({ db }) => {
      const id = Math.random().toString(16).slice(2, 10);
      db.prepare(
        `insert into app_runs (id, app_id, app_name, recipe, source, status, inputs, result, cost_usd, told, created_at, started_at, ended_at)
         values (?, ?, ?, ?, 'app', 'done', ?, ?, 0.12, 1, ?, ?, ?)`,
      ).run(id, `tpl:${tpl}`, name, JSON.stringify(template), JSON.stringify(inputs), JSON.stringify(result), now - 3 * 3600_000, now - 3 * 3600_000 + 1000, now - 3 * 3600_000 + 80_000);
      return id;
    });
    return runs[tpl];
  };
  const radarRun = (ctx) =>
    addRun(ctx, 'paper-radar', 'Paper radar', {}, {
      headline: 'Late interaction and query performance prediction lead the week',
      edition: '2026-12-08',
      fetched: 312,
      window: 'sent in the last three days',
      groups: [
        { group: 'Dense retrieval', count: 2, n: 1, about: 'Your project' },
        { group: 'Query performance prediction', count: 1, n: 2, about: 'A topic you follow' },
      ],
      papers: [
        { key: 'a1', group: 'Dense retrieval', title: 'Late interaction on a budget: pruning token vectors without losing recall', url: 'https://arxiv.org/abs/2612.01001', authors: 'Maya Chen, Tomás Ribeiro, Jonas Weber', where: 'arXiv cs.IR', date: '2026-12-05', tldr: 'Prunes a late-interaction index to a fifth of its size with under a point of nDCG lost.', why: 'Your retriever stores one vector per token: this is the cheapest way to shrink it.', bibtex: '@article{chen2026late}', pdf: 'https://arxiv.org/pdf/2612.01001' },
        { key: 'a2', group: 'Dense retrieval', title: 'Curriculum negatives for dense retrievers', url: 'https://arxiv.org/abs/2612.01002', authors: 'Ana Costa, Lee Park', where: 'arXiv cs.CL', date: '2026-12-04', tldr: 'Orders hard negatives from easy to hard during training and gains 1.4 points on BEIR.', why: 'It is the curriculum idea you wrote down for the retriever, with numbers.', bibtex: '@article{costa2026curriculum}', pdf: 'https://arxiv.org/pdf/2612.01002' },
        { key: 'a3', group: 'Query performance prediction', title: 'Predicting query difficulty from the reranker’s own scores', url: 'https://arxiv.org/abs/2612.01003', authors: 'Priya Nair, Omar Haddad', where: 'arXiv cs.IR', date: '2026-12-03', who: 'Priya Nair', tldr: 'A reranker’s score spread predicts which queries fail, with no extra model.', why: 'You follow Priya Nair, and it needs nothing your pipeline lacks.', bibtex: '@article{nair2026difficulty}', pdf: 'https://arxiv.org/pdf/2612.01003' },
      ],
    });
  const weeklyRun = (ctx) =>
    addRun(ctx, 'weekly-report', 'Weekly progress report', {}, {
      title: 'Hard negatives help, but only on long queries',
      week: '1–7 December 2026',
      audience: 'Your advisor',
      summary: 'The retriever sweep finished: mined hard negatives gain 1.2 points of nDCG@10 on long queries and nothing on short ones. Chapter 3 of the thesis is drafted.',
      stats: [{ count: 14, what: 'Sessions' }, { count: 23, what: 'Commits' }, { count: 6, what: 'Experiment runs' }, { count: 4, what: 'Papers read' }],
      done: ['Finished the learning-rate sweep for the retriever (6 runs).', 'Drafted chapter 3 of the thesis and sent it to Hamed.', 'Read four papers on late interaction and added them to the reading list.'],
      results: ['Hard negatives: nDCG@10 0.412 against 0.400 for the baseline on long queries; no change on short ones.', 'Best learning rate 3e-4 (val loss 0.318).'],
      problems: ['One run failed on the cluster and had to be started again, which cost a day.'],
      next: ['Run the same comparison with three more seeds.', 'Write up the ablation for chapter 4.'],
      questions: ['Should chapter 4 cover the sparse baselines too?'],
      markdown: '# Hard negatives help, but only on long queries',
      subject: 'Weekly update: 1–7 December',
      email: 'Hi Hamed, this week…',
    });

  // A paper in the Thesis project, for the check before submitting.
  let tex = null;
  const paper = async (ctx) => {
    if (tex) return tex;
    const thesis = (await ctx.api('GET', '/api/projects')).spaces.find((x) => x.name === 'Thesis')?.id;
    const src = [
      '\\documentclass[11pt]{article}',
      '\\usepackage{amsmath}',
      '\\title{Late interaction for small collections}',
      '\\author{Alex Rivera}',
      '\\begin{document}',
      '\\maketitle',
      '\\begin{abstract}',
      'We study late interaction on collections of under a million passages. TODO: say what we find.',
      '\\end{abstract}',
      '\\section{Introduction}',
      'Late interaction \\cite{khattab2020colbert} keeps one vector for every token; we compare it with dense retrieval \\cite{karpukhin2020dense} and with a model nobody has heard of \\cite{nobody2099}.',
      '\\section{Results}',
      '\\begin{table}[h]\\centering',
      '\\begin{tabular}{lcc}',
      'Model & nDCG@10 $\\uparrow$ & Latency (ms) $\\downarrow$ \\\\',
      'BM25 & 0.312 & \\textbf{4} \\\\',
      'Dense & 0.401 & 38 \\\\',
      'Late & \\textbf{0.398} & 61 \\\\',
      '\\end{tabular}',
      '\\end{table}',
      '\\begin{thebibliography}{9}',
      '\\bibitem{khattab2020colbert} Omar Khattab and Matei Zaharia. ColBERT: Efficient and Effective Passage Search via Contextualized Late Interaction over BERT. SIGIR 2020.',
      '\\bibitem{karpukhin2020dense} Vladimir Karpukhin et al. Dense Passage Retrieval for Open-Domain Question Answering. EMNLP 2020.',
      '\\end{thebibliography}',
      '\\end{document}',
      '',
    ].join('\n');
    tex = (await ctx.api('POST', '/api/pages/import', { name: 'late-interaction.tex', data: b64(src), title: 'Late interaction for small collections (paper)', space: thesis })).page;
    return tex;
  };

  return [
    // Paper radar before its first update: its settings and the button that makes the first one.
    appPage('researchers-radar', '/apps/t/paper-radar', { height: 1300, setup: async (ctx) => (await radarRun(ctx), {}), before: radarRun, cut: 820 }),
    // Gap finder's form.
    appPage('researchers-gap', '/apps/t/gap-finder', { height: 1200, until: (p) => button('Run'), pad: 40 }),
    // The Reading list with five papers.
    appPage('researchers-reading-list', '/apps/t/reading-list', { height: 1100, setup: async (ctx) => (await readingList(ctx), {}), before: readingList, settle: 3500, cut: 820 }),
    // The Reviewer simulator's form.
    appPage('researchers-reviewer', '/apps/t/reviewer-simulator', { height: 1200, until: (p) => button('Run'), pad: 40 }),
    // The Research sprint's form.
    appPage('researchers-sprint', '/apps/t/research-sprint', { height: 1400, until: (p) => button('Run'), pad: 40 }),
    // The Weekly progress report's page before its first report.
    appPage('researchers-weekly', '/apps/t/weekly-report', { height: 1300, setup: async (ctx) => (await weeklyRun(ctx), {}), before: weeklyRun, cut: 700 }),
    // Settings → General → Lean (proof checker).
    {
      id: 'researchers-lean',
      height: 1400,
      async take(p, ctx) {
        await ctx.go('/settings?s=general&find=Lean%20%28proof%20checker%29', { settle: 2000 });
        await p.park();
        await sleep(500);
        const card = `js:(() => { let e = ${leafStarts('Lean (proof checker)').slice(3)}; while (e && e.getBoundingClientRect().height < 110) e = e.parentElement; return e; })()`;
        return p.shot(ctx.file, { clip: await around(p, [card], 16) });
      },
    },
    // The check before submitting, in the LaTeX editor.
    {
      id: 'researchers-check',
      height: 1000,
      setup: async (ctx) => (await paper(ctx), {}),
      async take(p, ctx) {
        const page = await paper(ctx);
        await ctx.go(`/pages/${page.id}`, { settle: 4000 });
        await p.click(button('Tools'), { wait: 700 });
        await p.click(anyButton('Check before submitting'), { wait: 1500 });
        // The venue: SIGIR (a select, set the way the page's own change handler hears it).
        await p.eval(`(() => { const sel = [...document.querySelectorAll('select')].find((x) => [...x.options].some((o) => o.text.includes('SIGIR'))); const o = [...sel.options].find((o) => o.text.includes('SIGIR')); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(sel, o.value); sel.dispatchEvent(new Event('change', { bubbles: true })); })()`);
        await sleep(600);
        await p.click(button('Check'), { wait: 12000 });
        await p.park();
        await sleep(800);
        return p.shot(ctx.file, { clip: await around(p, [dialog], 8) });
      },
    },
  ];
};
