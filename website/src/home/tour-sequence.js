(() => {
  const work = window.hydorTourScenes.find(scene => scene.key === 'work');
  const sequence = [
    'code:editor', 'code:tests', 'code:goals', 'code:swarms',
    'research:runs', 'research:goals', 'research:swarms', 'research:auto',
    'docs:draft', 'docs:latex', 'media:video',
  ];
  const sceneSteps = work.steps;
  work.steps = () => {
    const steps = sceneSteps();
    const version = work.version();
    const index = sequence.indexOf(version);
    const following = index < 0 ? null : sequence[index + 1];
    if (work.visitorSelected || !following) return steps;
    const [category, scene] = following.split(':');
    const [active] = version.split(':');
    steps.push({
      rotate: true,
      target: () => {
        if (category !== active) return document.querySelector(`[data-cat="${category}"]`);
        const picker = document.querySelector('.work-fit-picker select');
        if (picker?.getClientRects().length) return picker;
        return document.querySelector(`.work-selector [data-scene="${scene}"]`);
      },
      act: control => {
        if (control.matches('select')) {
          control.value = scene;
          control.dispatchEvent(new Event('change', { bubbles: true }));
        } else {
          control.click();
        }
      },
      after: 0,
    });
    return steps;
  };
})();
