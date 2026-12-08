
(() => {
  const section = document.getElementById('handoff');
  const cases = {
    coding: { project: 'Reading list', from: 'Gemini CLI', to: 'Codex', note: 'Guests can save books without an account.', ask: 'Add a save button to the reading list.' },
    research: { project: 'Search study', from: 'Claude Code', to: 'Gemini CLI', note: 'Short questions gave the old search tool trouble. Report them separately.', ask: 'Compare the new search tool with the old one.' },
    writing: { project: 'School newsletter', from: 'Claude Code', to: 'Codex', note: 'Lead with what families need to do. Sign my emails ‘Ms. Rivera’.', ask: 'Remind families about Friday’s picnic. Slips are due Thursday.' },
    travel: { project: 'Lisbon', from: 'Codex', to: 'Claude Code', note: 'Leave mornings free when I’m on holiday.', ask: 'Plan a day in Lisbon.' }
  };
  const quote = section.querySelector('[data-memory-rule]');
  const request = section.querySelector('[data-memory-ask]');
  const quoteFit = document.createElement('div');
  quoteFit.className = 'memory-rule-fit';
  quote.parentNode.insertBefore(quoteFit, quote);
  quoteFit.append(quote);
  const requestFit = document.createElement('div');
  requestFit.className = 'memory-ask-fit';
  request.parentNode.insertBefore(requestFit, request);
  requestFit.append(request);
  for (const story of Object.values(cases)) {
    const q = document.createElement('blockquote');
    q.className = 'memory-fit-copy';
    q.setAttribute('aria-hidden', 'true');
    q.inert = true;
    q.textContent = '“' + story.note + '”';
    quoteFit.append(q);
    const a = document.createElement('p');
    a.className = 'note-request memory-fit-copy';
    a.setAttribute('aria-hidden', 'true');
    a.inert = true;
    a.textContent = '“' + story.ask + '”';
    requestFit.append(a);
  }
  const providers = ['Claude Code', 'Codex', 'Gemini CLI'];
  const buttons = Array.from(section.querySelectorAll('[data-memory-case]'));
  const outputs = Array.from(section.querySelectorAll('[data-proof]'));
  const select = section.querySelector('#memory-agent');
  const get = key => section.querySelector('[data-memory-' + key + ']');
  const handoff = section.querySelector('#memory-handoff');
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  let active = 'coding';

  function announce() {
    get('announcement').textContent = select.value + ' can use the saved note for ' + cases[active].project + '.';
    if (motion.matches && handoff.animate) {
      const marker = handoff.querySelector('.memory-crossing span');
      marker.animate([{boxShadow: '0 0 0 0 #91e5ec99'}, {boxShadow: '0 0 0 10px #91e5ec00'}], {duration:420});
    }
  }
  function choose(key) {
    active = key;
    const story = cases[key];
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.memoryCase === key));
    for (const output of outputs) {
      const show = output.dataset.proof === key;
      output.hidden = !show; output.inert = !show;
      output.setAttribute('aria-hidden',String(!show));
    }
    get('from').textContent = story.from;
    get('project').textContent = story.project;
    get('rule').textContent = '“' + story.note + '”';
    get('ask').textContent = '“' + story.ask + '”';
    select.replaceChildren(...providers.filter(provider => provider !== story.from).map(provider => new Option(provider,provider)));
    select.value = story.to;
    announce();
  }
  for (const button of buttons) button.addEventListener('click', () => choose(button.dataset.memoryCase));
  select.addEventListener('change',announce);
  const bookmark = section.querySelector('[data-bookmark]');
  bookmark.addEventListener('click', () => {
    const saved = bookmark.getAttribute('aria-pressed') !== 'true';
    bookmark.setAttribute('aria-pressed', String(saved));
    bookmark.firstElementChild.textContent = saved ? '♥' : '♡';
    section.querySelector('[data-save-label]').textContent = saved ? 'Saved on this device' : 'Removed from this list';
  });
  choose(active);
})();
