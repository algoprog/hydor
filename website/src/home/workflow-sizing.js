/* Keep the phone's native select in sync with the wide layout's example buttons. */
(() => {
  const selection = document.querySelector('#workflows .work-selector');
  const label = document.createElement('label');
  label.className = 'work-fit-picker';
  const title = document.createElement('span');
  title.textContent = 'Example';
  const select = document.createElement('select');
  label.append(title, select);
  selection.before(label);

  function sync() {
    const buttons = [...selection.querySelectorAll('button[data-scene]')];
    const signature = buttons.map(button => button.dataset.scene + ':' + button.textContent).join('|');
    if (select.dataset.items !== signature) {
      select.replaceChildren(...buttons.map(button => new Option(button.textContent, button.dataset.scene)));
      select.dataset.items = signature;
    }
    select.value = buttons.find(button => button.getAttribute('aria-pressed') === 'true')?.dataset.scene ?? '';
  }

  select.addEventListener('change', () => {
    selection.querySelector(`[data-scene="${CSS.escape(select.value)}"]`)?.click();
  });
  const observer = new MutationObserver(sync);
  observer.observe(selection, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['aria-pressed'] });
  sync();
})();
