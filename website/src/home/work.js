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
  const categoryNames = { code: 'Coding', research: 'Research', docs: 'Documents', media: 'Media' };
  const assets = window.hydorWorkAssets;
  const section = document.getElementById('workflows');
  const tabs = [...section.querySelectorAll('[data-cat]')];
  const selection = section.querySelector('.work-selector');
  const link = document.getElementById('work-guide');
  const screenshot = document.getElementById('work-source');
  const enlarged = document.getElementById('work-expanded');
  const enlarge = document.getElementById('work-enlarge');
  const close = document.getElementById('work-close');
  const mount = document.getElementById('work-product');
  const nativeMount = document.getElementById('work-native-product');
  const teamMount = document.getElementById('team-product');
  const compact = window.mountHydorCompactWorkflow(mount);
  let category = 'code';
  let current = config.code[0];

  function select(next, scene) {
    if (!Object.hasOwn(config, next)) return;
    const item = config[next].find(([key]) => key === scene) ?? config[next][0];
    const [key, label, guide, path, shot] = item;
    const changed = mount.dataset.workScene !== next + ':' + key;
    category = next;
    current = item;

    for (const tab of tabs) {
      const selected = tab.dataset.cat === next;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    }
    document.getElementById('work-examples').setAttribute('aria-labelledby', 'work-tab-' + next);
    if (selection.dataset.category !== next) {
      selection.replaceChildren(...config[next].map(([id, name]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.scene = id;
        button.textContent = name;
        return button;
      }));
      selection.dataset.category = next;
    }
    for (const button of selection.children) button.setAttribute('aria-pressed', String(button.dataset.scene === key));

    link.setAttribute('aria-label', guide);
    link.title = guide;
    const full = document.createElement('span');
    full.className = 'guide-full';
    full.textContent = guide + ' ↗';
    const short = document.createElement('span');
    short.className = 'guide-compact';
    short.textContent = 'Guide ↗';
    short.setAttribute('aria-hidden', 'true');
    link.replaceChildren(full, short);
    link.href = '/' + (key === 'swarms' ? 'blog/' : 'docs/') + path;
    screenshot.hidden = !shot;
    document.getElementById('expanded-title').textContent = categoryNames[next] + ' · ' + label;
    mount.setAttribute('aria-label', 'Interactive ' + label + ' example');
    if (changed) {
      mount.dataset.workScene = next + ':' + key;
      compact.draw(next, key);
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

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => select(tab.dataset.cat));
    tab.addEventListener('keydown', event => {
      const length = tabs.length;
      const positions = { ArrowLeft: (index + length - 1) % length, ArrowRight: (index + 1) % length, Home: 0, End: length - 1 };
      if (!Object.hasOwn(positions, event.key)) return;
      event.preventDefault();
      const target = tabs[positions[event.key]];
      target.focus();
      select(target.dataset.cat);
    });
  });
  selection.addEventListener('click', event => {
    const button = event.target.closest('[data-scene]');
    if (button) select(category, button.dataset.scene);
  });
  screenshot.addEventListener('click', () => {
    const shot = assets.shots[current[4]];
    if (shot) window.showHydorImage(shot.image, shot.title, shot.title);
  });
  enlarge.addEventListener('click', () => {
    enlarged.showModal();
    drawNative(category, current[0]);
    close.focus();
  });
  close.addEventListener('click', () => enlarged.close());
  enlarged.addEventListener('close', () => {
    native.querySelector('[aria-label="Pause"], [data-home-source-aria-label="Pause"]')?.click();
    enlarge.focus({ preventScroll: true });
  });

  window.openHydorWorkflow = (next, scene) => {
    select(next, scene);
    section.scrollIntoView({ behavior: 'instant', block: 'start' });
  };
  mount.addEventListener('reset', () => compact.reset(mount.dataset.workScene));
  select(category);
})();
