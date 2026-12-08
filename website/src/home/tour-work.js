(() => {
  const root = () => document.getElementById('work-product');
  const action = () => root().shadowRoot.querySelector('[data-work-action]');
  const outcome = () => root().shadowRoot.querySelector('[data-work-outcome]');
  const version = () => root().dataset.workScene;

  function steps() {
    const reveal = { target: outcome, point: true, after: 1500 };
    if (version() === 'media:video') {
      return [{ target: action, dragTo: () => 7, after: 650 }, reveal];
    }
    return [{
      target: action,
      act: button => {
        if (button.dataset.workPhase === 'initial') button.click();
      },
      after: 750,
    }, reveal];
  }
  (window.hydorTourScenes ||= []).push({
    key: 'work',
    root,
    version,
    steps,
    reset: () => root().dispatchEvent(new Event('reset')),
  });
})();
