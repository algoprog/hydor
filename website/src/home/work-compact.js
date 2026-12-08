(() => {
  const examples = window.hydorWorkExamples;
  const assets = window.hydorWorkAssets;
  const { experimentRuns } = examples;
  const baseline = '0.420';

  function element(tag, className, ...children) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children);
    return node;
  }

  function stage(scene, title, context) {
    const heading = element('h3', 'scene-title', title);
    const header = element('header', 'scene-header', element('span', 'scene-context', context), heading);
    const sceneElement = element('article', 'compact-scene surface-main', header);
    sceneElement.dataset.hydorPreview = scene;
    const body = element('div', 'scene-body');
    const result = element('div', 'scene-outcome');
    result.dataset.workOutcome = '';
    result.setAttribute('aria-live', 'polite');
    sceneElement.append(body);
    return { sceneElement, header, body, result };
  }

  function action(label) {
    const button = element('button', 'scene-action', label);
    button.type = 'button';
    button.dataset.workAction = '';
    return button;
  }

  function toggle(view, control, before, after) {
    let active = false;
    function render(next) {
      active = next;
      control.setAttribute('aria-pressed', String(active));
      control.dataset.workPhase = active ? 'result' : 'initial';
      view.result.replaceChildren(...(active ? after() : before()));
    }
    control.addEventListener('click', () => render(!active));
    view.header.append(control);
    view.body.append(view.result);
    render(false);
    return { node: view.sceneElement, reset: () => render(false) };
  }

  function tag(text, tone = '') {
    return element('span', 'scene-tag' + (tone ? ' ' + tone : ''), text);
  }

  function line(text, className = '') {
    return element('p', className, text);
  }

  function diffLines(lines) {
    return element('div', 'scene-diff', ...lines.map(([, , sign, code, type]) =>
      element('div', 'diff-row ' + (type || ''), element('span', '', sign), element('code', '', code))));
  }

  function editor() {
    const [file] = examples.gitFiles;
    const view = stage('editor', 'shop-api', 'Git');
    view.result.classList.add('scene-code-outcome');
    const title = element('div', 'scene-row', element('code', '', file.name), tag('+' + file.plus, 'good'), tag('−' + file.minus, 'bad'));
    view.body.append(title);
    const removed = file.lines.filter(([oldLine, , , , type]) => type === 'del' && ['8', '10'].includes(oldLine));
    const added = file.lines.filter(([, newLine, , , type]) => type === 'add' && ['7', '8'].includes(newLine));
    return toggle(view, action('Changes'),
      () => [diffLines(removed)],
      () => [diffLines(added)]);
  }

  function tests() {
    const view = stage('tests', 'shop-api', 'Terminal');
    view.body.append(element('div', 'scene-row', element('code', 'scene-command', '$ npm test')));
    const passed = ['applies the discount before tax', 'rounds once after discount and tax'];
    return toggle(view, action('Run tests'),
      () => [element('code', '', 'src/checkout/total.test.ts')],
      () => [tag('2 passed', 'good'), element('ul', 'scene-checks', ...passed.map(name => element('li', '', name)))]);
  }

  function goals(category) {
    const example = examples.goals[category === 'research' ? 'research' : 'coding'];
    const view = stage('goals', example.title, 'Goal');
    return toggle(view, action('Rounds'),
      () => [
        element('div', 'scene-row', ...example.checks.slice(0, 3).map((check, i) => tag(check, i < 2 ? 'good' : ''))),
      ],
      () => [
        element('div', 'scene-row', element('strong', '', 'Round 4'), tag('Kept', 'good')),
        line(example.details[4]),
      ]);
  }

  function swarms(category) {
    const example = examples.goals[category === 'research' ? 'research' : 'coding'];
    const [author, , finding] = example.posts[0];
    const view = stage('swarms', example.swarmTitle, 'Swarms');
    return toggle(view, action('Findings'),
      () => [
        element('strong', '', 'Members · 3 working, 5 at most'),
        element('ul', 'scene-members', element('li', '', author)),
      ],
      () => [element('strong', '', author), line(finding)]);
  }

  function evidence(seed) {
    return [
      element('div', 'scene-row', tag('Done', 'good'), element('strong', '', 'Evaluation result')),
      element('div', 'scene-metric', element('strong', '', seed.score), element('span', '', 'nDCG@10')),
      line('metrics.json · example artifact', 'scene-muted'),
    ];
  }

  function runs() {
    const view = stage('runs', 'Dense retriever with BM25 hard negatives', 'Experiment runs');
    const seed = experimentRuns[1];
    const button = action('Seed 2 evaluation result');
    return toggle(view, button,
      () => [
        element('dl', 'scene-seeds', ...experimentRuns.map(run =>
          element('div', '', element('dt', '', 'seed ' + run.seed), element('dd', '', run.score)))),
        line('Baseline 0.420 · mean 0.433 across 3 seeds', 'scene-muted'),
      ],
      () => evidence(seed));
  }

  function overnight() {
    const view = stage('auto', 'BM25 hard negatives', 'Automated research');
    const button = action('Show morning');
    const seed = experimentRuns[1];
    const results = [night, morning, () => evidence(seed)];
    const buttonLabels = ['Show morning', 'Seed 2 evaluation result', 'Back to Research'];
    let phase = 0;
    function night() {
      return [element('strong', '', '3 runs waiting for tonight'), line('BM25 hard negatives · 3 seeds queued for overnight')];
    }
    function morning() {
      return [
        element('strong', '', 'Development results · 3 seeds'),
        element('div', 'scene-metric', element('strong', '', seed.score), element('span', '', 'nDCG@10'), element('sup', '', '[1]')),
        line('baseline ' + baseline, 'scene-muted'),
        element('div', 'scene-citation', element('span', '', '[1]'), line('metrics.json · example run artifact')),
      ];
    }
    function render(next) {
      phase = next;
      button.textContent = buttonLabels[phase];
      button.dataset.workPhase = phase ? 'result' : 'initial';
      view.result.replaceChildren(...results[phase]());
    }
    button.addEventListener('click', () => render(phase === 2 ? 1 : phase + 1));
    view.header.append(button);
    view.body.append(view.result);
    render(0);
    return { node: view.sceneElement, reset: () => render(0) };
  }

  function draft() {
    const view = stage('draft', 'Trip notes', 'Document');
    const button = action('Apply suggestion');
    const text = element('p', 'scene-paper', examples.draft);
    text.contentEditable = 'plaintext-only';
    text.setAttribute('role', 'textbox');
    text.setAttribute('aria-multiline', 'true');
    text.setAttribute('aria-label', 'Document text');
    const status = element('span', '', 'Editing');
    view.result.classList.add('scene-edit-status');
    delete view.result.dataset.workOutcome;
    text.dataset.workOutcome = '';
    view.body.append(text, view.result);
    view.result.append(status);
    view.header.append(button);

    let applied = false;
    const corrected = examples.draft.replace(examples.draftBefore, examples.draftAfter);
    const sample = sentence => sentence === examples.draftBefore ? examples.draft : corrected;
    const localize = message => window.hydorHomeI18n?.t(message) ?? message;
    const localizedSentence = sentence => {
      const paragraph = localize(sample(sentence));
      const segmenter = new Intl.Segmenter(document.documentElement.lang, { granularity: 'sentence' });
      return Array.from(segmenter.segment(paragraph)).at(-1).segment.trim();
    };
    const editableSource = sentence => {
      const shown = text.textContent;
      const english = window.hydorHomeI18n?.source(text) ?? shown;
      if (english.includes(sentence)) return { content: english, sentence, local: false };
      if (shown === localize(sample(sentence))) return { content: sample(sentence), sentence, local: false };
      return { content: shown, sentence: localizedSentence(sentence), local: true };
    };
    const update = () => {
      const { content, sentence } = editableSource(applied ? examples.draftAfter : examples.draftBefore);
      button.disabled = !content.includes(sentence);
      button.dataset.workPhase = applied ? 'result' : 'initial';
      button.textContent = applied ? 'Undo' : 'Apply suggestion';
      status.textContent = applied ? 'Applied' : 'Editing';
    };
    const replace = (from, to) => {
      const { content, sentence, local } = editableSource(from);
      if (!content.includes(sentence)) return;
      const replacement = local ? localizedSentence(to) : to;
      text.textContent = content.replace(sentence, replacement);
      applied = !applied;
      update();
    };
    button.addEventListener('click', () => {
      if (applied) replace(examples.draftAfter, examples.draftBefore);
      else replace(examples.draftBefore, examples.draftAfter);
    });
    text.addEventListener('input', update);
    update();
    return {
      node: view.sceneElement,
      reset: () => { if (applied) replace(examples.draftAfter, examples.draftBefore); },
    };
  }

  function latex() {
    const view = stage('latex', 'Candidate Selection', 'LaTeX & PDF');
    const button = action('Resolve with AI');
    const paper = element('div', 'scene-paper scene-pdf');
    const formula = element('div', 'scene-equation', 's(q,d) ≥ τ');
    const excerpt = line(examples.latexUnresolved);
    const status = tag('Resolved', 'good');
    paper.append(element('div', 'scene-row scene-pdf-meta', formula, status), excerpt);
    delete view.result.dataset.workOutcome;
    paper.dataset.workOutcome = '';
    paper.setAttribute('aria-live', 'polite');
    view.result.append(line('Define τ and say how you chose it.'));
    function render(resolved) {
      button.dataset.workPhase = resolved ? 'result' : 'initial';
      button.textContent = resolved ? 'Undo resolution' : 'Resolve with AI';
      excerpt.textContent = resolved ? examples.latexResolved.replace('$\\tau$', 'τ') : examples.latexUnresolved;
      view.result.hidden = resolved;
      status.hidden = !resolved;
    }
    button.addEventListener('click', () => render(button.dataset.workPhase === 'initial'));
    view.header.append(button);
    view.body.append(view.result, paper);
    render(false);
    return { node: view.sceneElement, reset: () => render(false) };
  }

  function video() {
    const view = stage('video', 'First light', 'Video editor');
    const clips = examples.videoClips;
    const input = element('input', 'scene-timeline');
    input.type = 'range';
    input.min = '0';
    input.max = String(clips.at(-1).start);
    input.step = '0.1';
    input.value = '0';
    input.dataset.workAction = '';
    input.setAttribute('aria-label', 'Scrub timeline');

    const image = element('img', 'scene-frame');
    image.alt = '';
    const clipName = element('strong', '');
    const time = element('span', 'scene-time');
    view.result.setAttribute('aria-live', 'off');
    view.result.append(clipName, time);
    view.body.append(image, input, view.result);
    let currentClip;
    function render() {
      const position = Number(input.value);
      const index = clips.findLastIndex(clip => position >= clip.start);
      const clip = clips[index];
      if (currentClip !== clip) {
        image.src = assets.frames[index];
        clipName.textContent = clip.title;
        currentClip = clip;
      }
      time.textContent = '0:' + String(Math.floor(position)).padStart(2, '0') + ' / 0:15';
      const title = window.hydorHomeI18n?.t(clip.title) ?? clip.title;
      input.setAttribute('aria-valuetext', title + ' · ' + time.textContent);
    }
    input.addEventListener('input', render);
    render();
    return { node: view.sceneElement, reset: () => { input.value = '0'; render(); } };
  }

  const views = { editor, tests, goals, swarms, runs, auto: overnight, draft, latex, video };
  window.mountHydorCompactWorkflow = host => {
    const shadow = host.attachShadow({ mode: 'open' });
    const css = element('link');
    css.rel = 'stylesheet';
    css.href = '/home/work-compact.css';
    const content = element('div', 'compact-workflow');
    shadow.append(css, content);
    const scenes = new Map();
    return {
      draw(category, scene) {
        const key = category + ':' + scene;
        if (!scenes.has(key)) scenes.set(key, views[scene](category));
        content.replaceChildren(scenes.get(key).node);
      },
      reset(key) {
        scenes.get(key)?.reset();
      },
    };
  };
})();
