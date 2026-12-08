

(() => {
  const host = document.getElementById('native-cards');
  const select = document.getElementById('answer-example');
  const shadow = host.attachShadow({mode:'open'});
  const shell = document.createElement('div');
  shell.className = 'dark native-island';
  const gallery = document.createElement('div');
  gallery.id = 'native-root';
  shell.append(gallery);
  shadow.append(shell);
  const flow = document.createElement('style');
  flow.textContent = '.native-island :is(.aui-h3,.aui-p,h3,h4,p,figcaption,blockquote,li){text-wrap:balance} *,*::before,*::after{animation:none!important}';
  shadow.append(flow);

  function choose() {
    for (const card of gallery.querySelectorAll('[data-ui]')) card.hidden = card.dataset.ui !== select.value;
  }
  select.addEventListener('change', choose);
  async function hydrate() {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = '/home/cards-native.css';
    shadow.prepend(css);
    const observer = new MutationObserver(() => {
      if (!gallery.querySelector('[data-ui]')) return;
      choose();
      observer.disconnect();
    });
    observer.observe(gallery, {childList:true, subtree:true});
    window.mountHydorCards(gallery, {types:['trace','chart','decision-matrix','comparison','recipe','practice']});
  }
  hydrate().catch(() => {
    const message = document.createElement('p');
    message.textContent = 'Reload the preview to open the live answer examples.';
    shell.append(message);
  });
})();
