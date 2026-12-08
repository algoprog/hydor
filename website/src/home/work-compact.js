// The homepage shows selected working surfaces at reading size. The full Hydor
// previews in work-renderer.js use the same files, findings, scores and frames.
(() => {
  const data = window.hydorWorkExamples;
  const assets = window.hydorWorkAssets;
  const baseline = 0.420;
  const mean = (data.experimentRuns.reduce((sum, run) => sum + Number(run.score), 0) / data.experimentRuns.length).toFixed(3);
  const local = text => window.hydorHomeI18n?.t(text) ?? text;
  function el(tag, cls, ...children) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    node.append(...children);
    return node;
  }
  function label(text) { return el('span', 'minor-label', text); }
  function output(...children) {
    const node = el('div', 'result', ...children);
    node.dataset.workOutcome = '';
    return node;
  }
  function action(text, fn, cls = '') {
    const button = el('button', 'act ' + cls, text);
    button.type = 'button';
    button.addEventListener('click', () => fn(button));
    button.dataset.workAction = '';
    return button;
  }
  function image(src, alt, cls) {
    const img = el('img', cls);
    img.src = src;
    img.alt = alt;
    return img;
  }
  function stage(scene, ...children) {
    const view = el('article', 'surface ' + scene, ...children);
    view.dataset.hydorPreview = scene;
    return view;
  }
  function fileHeading(name, ...extras) {
    return el('div', 'file-heading', el('code', '', name), ...extras);
  }
  const passed = ['applies the discount before tax', 'rounds once after discount and tax'];
  function testRunner(verbose) {
    const result = output();
    const command = el('code', 'command', '$ npm test');
    function run() {
      const checks = verbose ? passed.map(text => el('div', 'test-assertion', el('span', 'success', '✓'), text)) : [];
      result.replaceChildren(...checks, el('strong', 'success', '✓ ', el('span', '', '2 passed')));
      button.textContent = 'Run again';
      button.dataset.done = 'true';
    }
    const button = action('Run tests', run);
    result.append(label('Ready to run'));
    const box = el('div', 'terminal', el('div', 'term-head', command, button), result);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) run();
    return box;
  }
  function editor() {
    const file = data.gitFiles[0];
    const changes = file.lines.filter(([old, next,, , kind]) =>
      (kind === 'del' && ['7', '8', '10'].includes(old)) || (kind === 'add' && ['6', '7', '8'].includes(next)));
    const diff = el('div', 'patch');
    changes.forEach(([old, next, sign, code, kind]) => {
      const row = el('div', 'patch-line ' + kind,
        el('span', 'line-no', old || next), el('span', 'sign', sign), el('code', '', code.trim()));
      if (old === '7' || next === '6') row.classList.add('context-line');
      diff.append(row);
    });
    return stage('editor',
      fileHeading('src/checkout/total.ts', el('span', 'file-stats', el('b', 'success', '+' + file.plus), el('b', 'removed', '−' + file.minus))),
      diff, testRunner(false));
  }
  function tests() {
    const file = data.gitFiles[1];
    const assertion = file.lines.find(row => row[3].includes('expect('))[3].trim();
    return stage('tests', fileHeading('src/checkout/total.test.ts'),
      el('div', 'test-source', label('Regression test'), el('strong', '', passed[1]),
        el('code', '', assertion)), testRunner(true));
  }
  function goals(category) {
    const research = category === 'research';
    const goal = data.goals[research ? 'research' : 'coding'];
    const status = output();
    const checks = el('ul', 'checks');
    const steer = goal.rounds[4];
    const instruction = label('Next instruction');
    let steered = false;
    function paint() {
      checks.replaceChildren(...goal.checks.map((check, i) => {
        const ok = i < 2 || (!research && i === 3 && steered);
        // Coverage stays below the target even after the kept round.
        const text = !research && !steered && i === 2 ? 'Coverage 83 / 90 %' : check;
        const sign = el('span', ok ? 'check-on' : 'check-open', ok ? '✓' : '○');
        sign.setAttribute('aria-label', ok ? 'Passed' : 'Open');
        return el('li', '', sign, text);
      }));
      status.replaceChildren(label(steered ? 'Round 4 · Kept' : 'Round 3 · Undone'),
        el('p', '', goal.details[steered ? 4 : 3]));
      button.textContent = steered ? 'Review previous round' : 'Steer next round';
      button.dataset.done = String(steered);
      instruction.textContent = steered ? 'Instruction applied' : 'Next instruction';
    }
    const button = action('Steer next round', () => { steered = !steered; paint(); });
    paint();
    return stage('goals', el('div', 'mission', label('Goal'), el('h3', '', goal.title)),
      el('div', 'goal-body', checks, status),
      el('div', 'instruction', el('div', '', instruction, el('p', '', steer)), button));
  }
  function swarms(category) {
    const goal = data.goals[category === 'research' ? 'research' : 'coding'];
    let findings = false;
    const stream = output();
    function paint() {
      const posts = findings ? [goal.posts[0], goal.posts[2]] : [goal.posts[1], goal.posts[3]];
      stream.replaceChildren(...posts.map(([author, kind, text], index) =>
        el('div', 'post', el('span', 'post-dot tone-' + index, kind === 'Question' ? '?' : kind === 'Finding' ? '◆' : '◈'),
          el('div', '', el('div', 'post-head', el('b', '', author), label(kind)), el('p', '', text)))));
      button.textContent = findings ? 'Read discussion' : 'Read findings';
      button.dataset.done = String(findings);
    }
    const button = action('Read findings', () => { findings = !findings; paint(); });
    paint();
    return stage('swarms', el('div', 'board-banner', el('div', 'mission', label('Swarm board'),
      el('h3', '', goal.swarmTitle)), button), stream);
  }
  function runEvidence(run) {
    const key = 'seed ' + run.seed;
    return el('div', 'evidence', el('div', '', el('code', 'artifact', 'metrics.json'), label('Run artifact')),
      el('div', 'record', el('span', '', key), el('b', '', run.score), el('span', '', 'nDCG@10')));
  }
  function runs() {
    const evidence = output(runEvidence(data.experimentRuns[0]));
    const plot = el('div', 'plot');
    const rows = [];
    function select(index) {
      rows.forEach((row, i) => row.setAttribute('aria-pressed', String(i === index)));
      evidence.replaceChildren(runEvidence(data.experimentRuns[index]));
    }
    const axis = el('div', 'axis', el('span', '', '0.416'), el('span', '', '0.440'));
    const baselineKey = el('div', 'baseline-key', el('i', ''), el('span', '', 'Baseline'), el('b', '', baseline.toFixed(3)));
    const domain = [0.416, 0.440];
    const percent = score => 100 * (Number(score) - domain[0]) / (domain[1] - domain[0]) + '%';
    plot.style.setProperty('--baseline', percent(baseline));
    data.experimentRuns.forEach((run, i) => {
      const track = el('span', 'track', el('i', 'gain'), el('i', 'dot'));
      track.style.setProperty('--score', percent(run.score));
      const row = el('button', 'plot-row', el('span', '', 'seed ' + run.seed), track, el('b', '', run.score));
      row.type = 'button';
      row.setAttribute('aria-label', 'Seed ' + run.seed + ' evaluation result');
      row.addEventListener('click', () => select(i));
      if (i === 1) row.dataset.workAction = '';
      rows.push(row);
      plot.append(row);
    });
    select(0);
    plot.append(axis);
    return stage('runs', el('div', 'metric-head', el('div', '', label('Development results'), el('h3', '', 'BM25 hard negatives')), el('div', 'metric', mean, label('Mean nDCG@10'))),
      baselineKey, plot, evidence);
  }
  function overnight() {
    let morning = false;
    let cited = false;
    const view = output();
    const steps = el('div', 'night-line');
    const button = action('Show morning', () => {
      if (!morning) morning = true;
      else if (!cited) cited = true;
      else { morning = false; cited = false; }
      paint();
    });
    function paint() {
      steps.replaceChildren(el('span', '', morning ? 'Morning report' : 'Overnight queue'), el('i', ''),
        el('span', '', morning ? '08:05 AM' : 'Tonight'));
      view.replaceChildren(el('h3', '', morning ? 'Development results' : '3 runs waiting for tonight'));
      if (morning) {
        view.append(el('div', 'morning-score', el('b', '', mean), el('div', '', 'nDCG@10', el('sup', '', '[1]'), label('Across 3 seeds'))),
          el('p', 'baseline-readout', el('span', '', 'Baseline'), ' ' + baseline.toFixed(3)));
        if (cited) view.append(runEvidence(data.experimentRuns[1]));
      } else {
        view.append(el('div', 'queue', label('Queued'), ...data.experimentRuns.map(run =>
          el('code', '', local('seed ' + run.seed)))));
      }
      button.textContent = !morning ? 'Show morning' : cited ? 'Reset demo' : 'View source [1]';
      button.dataset.done = String(cited);
    }
    paint();
    return stage('auto', fileHeading(local('BM25 hard negatives')), steps, view, el('div', 'board-foot', button));
  }
  function draft() {
    const oldText = data.draftBefore;
    const newText = data.draftAfter;
    const lead = data.draft.slice(0, -oldText.length).trim();
    const content = el('p', 'page-copy', el('span', '', lead), ' ', el('mark', '', oldText));
    content.contentEditable = 'plaintext-only';
    content.setAttribute('role', 'textbox');
    content.setAttribute('aria-multiline', 'true');
    content.setAttribute('aria-label', 'Document text');
    content.dataset.workOutcome = '';
    const paper = el('div', 'notebook', el('div', 'paper-writing', el('h3', '', 'Trip notes'), content), image(assets.boat, 'A red paper boat on a pond', 'boat'));
    let applied = false;
    const suggestion = el('p', '', newText);
    const state = label('Suggestion');
    function activeRange() {
      const needle = local(applied ? newText : oldText);
      const text = content.textContent;
      const start = text.indexOf(needle);
      if (start < 0 || text.indexOf(needle, start + 1) >= 0) return null;
      return { start, end: start + needle.length };
    }
    function update() { button.disabled = !activeRange(); }
    const button = action('Apply suggestion', () => {
      const range = activeRange();
      if (!range) return;
      const text = content.textContent;
      content.replaceChildren(text.slice(0, range.start), el('mark', '', local(applied ? oldText : newText)), text.slice(range.end));
      applied = !applied;
      state.textContent = applied ? 'Applied' : 'Suggestion';
      button.textContent = applied ? 'Undo' : 'Apply suggestion';
      button.dataset.done = String(applied);
      paper.classList.toggle('applied', applied);
      update();
    });
    content.addEventListener('input', () => {
      content.dataset.edited = 'true';
      update();
    });
    return stage('draft', paper, el('div', 'annotation', el('div', '', state, suggestion), button));
  }
  function latex() {
    let resolved = false;
    const source = el('div', 'tex-source');
    const pdf = output();
    const note = label('PDF comment');
    const comment = el('p', '', 'Define τ and say how you chose it.');
    const button = action('Resolve with AI', () => { resolved = !resolved; paint(); });
    function paint() {
      const sentence = resolved ? data.latexResolved : data.latexUnresolved;
      const typeset = sentence.replace('$\\tau$', 'τ');
      const localizedSource = local(typeset).replace('τ', '$\\tau$');
      source.replaceChildren(fileHeading('main.tex'), el('code', '', data.latexSource.split('\n\n')[1]), el('code', 'tex-change', localizedSource));
      pdf.replaceChildren(label('PDF'), el('h3', '', 'Candidate Selection'), el('div', 'equation', 's(q,d) ≥ τ'), el('p', '', typeset));
      note.textContent = resolved ? 'Comment resolved' : 'PDF comment';
      button.textContent = resolved ? 'Undo' : 'Resolve with AI';
      comment.hidden = resolved;
      button.dataset.done = String(resolved);
    }
    paint();
    return stage('latex', el('div', 'typeset', source, pdf), el('div', 'annotation', el('div', '', note, comment), button));
  }
  function video() {
    const clips = data.videoClips;
    const frame = image(assets.frames[0], '', 'frame');
    const caption = el('strong', '', clips[0].title);
    const time = el('output', '', '0:00');
    const player = el('div', 'viewer', frame, el('div', 'frame-caption', el('span', '', 'First light'), caption));
    player.dataset.workOutcome = '';
    const scrub = el('input', 'scrub');
    scrub.type = 'range';
    scrub.min = 0;
    scrub.max = clips.at(-1).start;
    scrub.step = '0.1';
    scrub.value = 0;
    scrub.dataset.workAction = '';
    scrub.setAttribute('aria-label', 'Scrub timeline');
    const strip = el('div', 'filmstrip');
    clips.forEach((clip, i) => {
      const btn = el('button', '', image(assets.frames[i], '', ''), el('span', '', '0:' + String(clip.start).padStart(2, '0')));
      btn.type = 'button';
      btn.setAttribute('aria-label', 'Show ' + clip.title);
      btn.addEventListener('click', () => { scrub.value = clip.start; paint(); });
      strip.append(btn);
    });
    function paint() {
      const position = Number(scrub.value);
      const i = clips.findLastIndex(clip => position >= clip.start);
      frame.src = assets.frames[i];
      caption.textContent = clips[i].title;
      time.textContent = '0:' + String(Math.floor(position)).padStart(2, '0') + ' / 0:15';
      scrub.setAttribute('aria-valuetext', time.textContent + ' · ' + local(clips[i].title));
      [...strip.children].forEach((btn, n) => btn.setAttribute('aria-pressed', String(n === i)));
    }
    scrub.addEventListener('input', paint);
    paint();
    return stage('video', player, el('div', 'timeline', el('div', 'ruler', label('Timeline'), time), scrub, strip));
  }
  const views = { editor, tests, goals, swarms, runs, auto: overnight, draft, latex, video };
  window.mountHydorCompactWorkflow = host => {
    const shadow = host.attachShadow({ mode: 'open' });
    const css = el('link');
    css.rel = 'stylesheet';
    css.href = '/home/work-compact.css';
    const area = el('div', 'work-area');
    const status = el('span', 'sr-status');
    status.setAttribute('role', 'status');
    shadow.append(css, area, status);
    // Announce changes requested by the reader. Automatic playback stays quiet.
    shadow.addEventListener('click', event => {
      if (!event.isTrusted || !event.target.closest('button')) return;
      requestAnimationFrame(() => {
        const result = area.querySelector('[data-work-outcome]');
        if (result) status.textContent = result.innerText.replace(/\s+/g, ' ').trim();
      });
    });
    const scenes = new Map();
    return {
      reset(activeKey, all) {
        for (const [key, view] of scenes) {
          if (!all && key !== activeKey) continue;
          // A visitor's prose survives replay, including edits around the suggestion.
          if (view.querySelector('[contenteditable][data-edited]')) {
            view.querySelector('[data-work-action][data-done=true]:not(:disabled)')?.click();
          } else {
            scenes.delete(key);
          }
        }
      },
      draw(category, scene) {
        const key = category + ':' + scene;
        if (!scenes.has(key)) scenes.set(key, views[scene](category));
        area.replaceChildren(scenes.get(key));
      },
    };
  };
})();
