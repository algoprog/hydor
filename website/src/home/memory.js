(() => {
  const section = document.getElementById('handoff');
  const buttons = [...section.querySelectorAll('[data-memory-case]')];
  const variants = [...section.querySelectorAll('[data-story]')];
  const picker = section.querySelector('#memory-agent');
  const mark = section.querySelector('.session-picker .session-agent-mark');
  const bookmark = section.querySelector('[data-bookmark]');
  const providers = { codex: 'Codex', claude: 'Claude Code', gemini: 'Gemini CLI' };
  const stories = {
    coding: { from: 'gemini', to: 'codex' },
    research: { from: 'claude', to: 'gemini' },
    writing: { from: 'claude', to: 'codex' },
    travel: { from: 'codex', to: 'claude' },
  };
  const key = 'hydor.home.memory-example';
  let state = {};
  try { state = JSON.parse(localStorage.getItem(key)) || {}; } catch {}
  if (typeof state !== 'object' || Array.isArray(state)) state = {};
  if (!state.agents || typeof state.agents !== 'object' || Array.isArray(state.agents)) state.agents = {};
  let active = Object.hasOwn(stories, state.story) ? state.story : 'coding';

  function persist() {
    try { localStorage.setItem(key, JSON.stringify(state)); } catch {}
  }
  function updateMark() {
    mark.setAttribute('class', 'session-agent-mark mark-' + picker.value);
    mark.querySelector('use').setAttribute('href', '#flow-' + picker.value);
  }
  function choose(name) {
    active = name;
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.memoryCase === name));
    for (const variant of variants) {
      variant.inert = variant.dataset.story !== name;
      if (variant.inert) variant.setAttribute('aria-hidden', 'true'); else variant.removeAttribute('aria-hidden');
    }
    const { from, to } = stories[name];
    const choices = Object.keys(providers).filter(agent => agent !== from);
    picker.replaceChildren(...choices.map(agent => new Option(providers[agent], agent)));
    picker.value = choices.includes(state.agents[name]) ? state.agents[name] : to;
    updateMark();
  }
  function updateBookmark() {
    const saved = state.bookmarked === true;
    bookmark.setAttribute('aria-pressed', String(saved));
    for (const label of section.querySelectorAll('[data-save-state]')) {
      label.hidden = label.dataset.saveState !== String(saved);
    }
  }

  for (const button of buttons) button.addEventListener('click', () => {
    choose(button.dataset.memoryCase);
    state.story = active;
    persist();
  });
  picker.addEventListener('change', () => {
    state.agents[active] = picker.value;
    updateMark();
    persist();
  });
  bookmark.addEventListener('click', () => {
    state.bookmarked = !state.bookmarked;
    updateBookmark();
    persist();
  });
  choose(active);
  updateBookmark();
})();
