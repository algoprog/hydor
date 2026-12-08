(() => {
  const config = {
    code: [
      ['editor', 'Git changes', 'Git guide', 'files-git#see-your-repositories-on-the-git-page', 'git'],
      ['tests', 'Test run', 'Terminal guide', 'files-git', ''],
      ['goals', 'Goals', 'Goals guide', 'goals', 'goal'],
      ['swarms', 'Swarms', 'Swarm guide', 'goals-and-swarms', 'swarm'],
    ],
    research: [
      ['runs', 'Experiment runs', 'Experiments guide', 'experiments', 'experiment'],
      ['goals', 'Goals', 'Goals guide', 'goals', 'goal'],
      ['swarms', 'Swarms', 'Swarm guide', 'goals-and-swarms', 'swarm'],
      ['auto', 'Automated research', 'Research guide', 'research', 'research'],
    ],
    docs: [
      ['draft', 'Document', 'Document guide', 'library#documents', 'doc'],
      ['latex', 'LaTeX & PDF', 'LaTeX guide', 'library#comment-on-a-latex-pdf', ''],
    ],
    media: [
      ['video', 'Video editor', 'Video guide', 'library#edit-pictures-and-videos', 'video'],
    ],
  };
  const stories = {
    code: {
      editor: ['Round once at checkout.', 'See where a rounding error entered the cart total. Review the patch and run the two checkout tests against it.'],
      tests: ['Catch the rounding error.', 'The regression test pins the total to 973 cents. Run the checkout suite and inspect each assertion.'],
      goals: ['Give the fix a finish line.', 'Set the checks for checkout. Steer the next round toward expired cards while the agent keeps the passing tests.'],
      swarms: ['Trace a double charge.', 'One agent reproduces the timeout. Another follows the retry into the payment code. Read their findings together.'],
    },
    research: {
      runs: ['Did hard negatives help?', 'Compare three development runs against the same baseline. Select a seed to inspect its recorded score.'],
      goals: ['Build a sourced review.', 'Set the scope for a review of proactive retrieval. Check its coverage and steer the next round toward evaluation.'],
      swarms: ['When should agents retrieve?', 'Follow the search for papers, the comparison of triggers and the lead’s notes on a shared research board.'],
      auto: ['Queue tonight. Read tomorrow.', 'Queue three seeds overnight. In the morning, open the run artifact behind the reported mean.'],
    },
    docs: {
      draft: ['Edit the sentence in place.', 'Revise the trip notes yourself or accept the suggested ending. The change lands in the document.'],
      latex: ['Resolve it in the paper.', 'A reader asks how you chose the threshold. Resolve the comment and compare the source with the typeset page.'],
    },
    media: {
      video: ['Cut from stars to Earth.', 'Scrub the timeline or jump between clips. The playhead, frame and caption follow the same cut.'],
    },
  };
  const categoryNames = { code: 'Coding', research: 'Research', docs: 'Documents', media: 'Media' };
  const assets = window.hydorWorkAssets;
  const section = document.getElementById('workflows');
  const tabs = [...section.querySelectorAll('[data-cat]')];
  const byId = id => document.getElementById(id);
  const selection = byId('work-scenes');
  const link = byId('work-guide');
  const screenshot = byId('work-source');
  const enlarged = byId('work-expanded');
  const enlarge = byId('work-enlarge');
  const close = byId('work-close');
  const mount = byId('work-product');
  const nativeMount = byId('work-native-product');
  const teamMount = byId('team-product');
  const desk = window.mountHydorCompactWorkflow(mount);
  const order = Object.entries(config).flatMap(([category, items]) => items.map(([key]) => [category, key]));
  let category = 'code';
  let current = config.code[0];

  function select(next, scene) {
    if (!Object.hasOwn(config, next)) return;
    const item = config[next].find(([key]) => key === scene) ?? config[next][0];
    const [key, label, guide, path, shot] = item;
    category = next;
    current = item;
    section.dataset.category = next;
    for (const tab of tabs) {
      const selected = tab.dataset.cat === next;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    }
    byId('work-examples').setAttribute('aria-labelledby', 'work-tab-' + next);
    if (selection.dataset.category !== next) {
      selection.replaceChildren(...config[next].map(([id, name]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.scene = id;
        button.setAttribute('aria-controls', 'work-product');
        button.textContent = id === 'runs' ? 'Experiments' : name;
        return button;
      }));
      selection.dataset.category = next;
    }
    for (const button of selection.children) {
      button.setAttribute('aria-pressed', String(button.dataset.scene === key));
    }
    section.querySelector('[data-work-next]')?.removeAttribute('data-work-next');
    const position = order.findIndex(([cat, scene]) => cat === next && scene === key);
    const following = order[position + 1];
    if (following) {
      const [cat, scene] = following;
      const target = cat === next ? selection.querySelector(`[data-scene="${scene}"]`) : tabs.find(tab => tab.dataset.cat === cat);
      target.setAttribute('data-work-next', '');
    }
    byId('work-title').textContent = stories[next][key][0];
    byId('work-deck').textContent = stories[next][key][1];
    link.setAttribute('aria-label', guide);
    const fullGuide = document.createElement('span');
    fullGuide.className = 'guide-full';
    fullGuide.textContent = guide + ' ↗';
    const shortGuide = document.createElement('span');
    shortGuide.className = 'guide-short';
    shortGuide.textContent = 'Guide ↗';
    link.replaceChildren(fullGuide, shortGuide);
    link.href = '/' + (key === 'swarms' ? 'blog/' : 'docs/') + path;
    screenshot.hidden = !shot;
    byId('expanded-title').textContent = categoryNames[next] + ' · ' + label;
    if (mount.dataset.workScene !== next + ':' + key) {
      mount.dataset.workScene = next + ':' + key;
      desk.draw(next, key);
      section.dispatchEvent(new Event('workflowchange'));
    }
    if (enlarged.open) drawNative(next, key);
  }
  function attachNative(host) {
    const shadow = host.attachShadow({ mode: 'open' });
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/home/work-native.css';
    const island = document.createElement('div');
    island.className = 'native-theme dark';
    shadow.append(css, island);
    if (host === teamMount) {
      const quiet = document.createElement('style');
      quiet.textContent = '*,*::before,*::after{animation:none!important}';
      shadow.append(quiet);
    }
    return island;
  }

  function fallback(host, shot) {
    const image = document.createElement('img');
    image.src = shot.image;
    image.alt = shot.title;
    image.style.cssText = 'display:block;width:100%;height:auto';
    host.replaceChildren(image);
  }

  const native = attachNative(nativeMount);
  const team = attachNative(teamMount);
  const drawNative = window.mountHydorPreviewSections?.({
    work: native,
    team,
    assets,
    openTool: select,
    showImage: window.showHydorImage,
  }) ?? ((next, scene) => {
    const shot = config[next].find(([key]) => key === scene)?.[4];
    fallback(native, assets.shots[shot || { code: 'git', docs: 'doc', media: 'video', research: 'research' }[next]]);
  });
  if (!window.mountHydorPreviewSections) fallback(team, assets.shots.doc);

  function choose(event, next, scene) {
    select(next, scene);
    if (event.isTrusted) section.dispatchEvent(new Event('workflowchoice'));
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', event => choose(event, tab.dataset.cat));
    tab.addEventListener('keydown', event => {
      const length = tabs.length;
      const positions = { ArrowLeft: (index + length - 1) % length, ArrowRight: (index + 1) % length, Home: 0, End: length - 1 };
      if (!Object.hasOwn(positions, event.key)) return;
      event.preventDefault();
      const target = tabs[positions[event.key]];
      target.focus({ preventScroll: true });
      choose(event, target.dataset.cat);
    });
  });
  selection.addEventListener('click', event => {
    const button = event.target.closest('[data-scene]');
    if (button) choose(event, category, button.dataset.scene);
  });
  screenshot.addEventListener('click', () => {
    const shot = assets.shots[current[4]];
    if (shot) window.showHydorImage(shot.image, shot.title, shot.title);
  });
  enlarge.addEventListener('click', () => {
    enlarged.showModal();
    drawNative(category, current[0]);
    close.focus({ preventScroll: true });
  });
  close.addEventListener('click', () => enlarged.close());
  enlarged.addEventListener('close', () => {
    native.querySelector('[aria-label="Pause"], [data-home-source-aria-label="Pause"]')?.click();
    enlarge.focus({ preventScroll: true });
  });

  window.openHydorWorkflow = (next, scene) => {
    if (!Object.hasOwn(config, next)) return;
    select(next, scene);
    section.dispatchEvent(new Event('workflowchoice'));
    section.scrollIntoView({ behavior: 'instant', block: 'start' });
  };

  section.addEventListener('workflowreplay', event => {
    desk.reset(mount.dataset.workScene, event.detail.all);
    if (event.detail.all) select('code', 'editor');
    else desk.draw(category, current[0]);
  });
  select(category);
})();
