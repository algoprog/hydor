/* Homepage navigation: the menus, the language links, the download picker, links into the page, and the tour.
 * The docs search is /docs/search.js. */
(() => {
  if (location.hostname === 'www.hydor.app') {
    location.replace('https://hydor.app' + location.pathname + location.search + location.hash);
    return;
  }

  const header = document.querySelector('.hc-header');
  if (header) {
    const mobile = header.querySelector('#hc-mobile');
    const menuButton = header.querySelector('.hc-menu-button');
    const closeButton = header.querySelector('.hc-close');
    for (const a of header.querySelectorAll('[data-lang], .hc-mobile-languages a')) {
      const code = a.dataset.lang || new URL(a.href).pathname.split('/').filter(Boolean)[0] || 'en';
      // The build points every link on a translated page into its language; these must name their own.
      if (a.closest('.hc-mobile-languages')) a.href = code === 'en' ? '/' : `/${code}/`;
      a.addEventListener('click', () => {
        try { localStorage.setItem('hydor.lang', code); } catch {}
        if (location.hash) a.hash = location.hash;
      });
    }
    if (mobile && menuButton && closeButton) {
      menuButton.addEventListener('click', () => { mobile.showModal(); menuButton.setAttribute('aria-expanded', 'true'); });
      closeButton.addEventListener('click', () => mobile.close());
      mobile.addEventListener('close', () => menuButton.setAttribute('aria-expanded', 'false'));
      mobile.addEventListener('click', event => {
        if (event.target === mobile || event.target.closest('a, [data-search-open]')) mobile.close();
      });
    }
  }

  document.querySelectorAll('.hc-platforms').forEach(container => {
    const buttons = [...container.querySelectorAll('[data-hc-platform]')];
    const panels = [...container.querySelectorAll('[data-hc-panel]')];
    const select = name => {
      buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.hcPlatform === name)));
      panels.forEach(panel => { panel.hidden = panel.dataset.hcPanel !== name; });
    };
    buttons.forEach(button => button.addEventListener('click', () => select(button.dataset.hcPlatform)));
    const ua = navigator.userAgent;
    select(/Windows/i.test(ua) ? 'windows' : /Linux/i.test(ua) && !/Android/i.test(ua) ? 'linux' : 'mac');
  });

  document.addEventListener('click', event => {
    document.querySelectorAll('.hc-dropdown[open]').forEach(menu => { if (!menu.contains(event.target) || event.target.closest('a')) menu.open = false; });
  });
  document.querySelectorAll('[data-lang-menu]').forEach(menu => {
    const links = [...menu.querySelectorAll('a')];
    menu.addEventListener('keydown', event => {
      const index = links.indexOf(document.activeElement);
      if (event.key === 'Escape' && menu.open) { event.preventDefault(); menu.open = false; menu.querySelector('summary')?.focus(); }
      else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        menu.open = true;
        const step = event.key === 'ArrowDown' ? 1 : -1;
        links[index < 0 ? (step === 1 ? 0 : links.length - 1) : (index + step + links.length) % links.length]?.focus();
      } else if ((event.key === 'Home' || event.key === 'End') && index >= 0) {
        event.preventDefault();
        links[event.key === 'Home' ? 0 : links.length - 1]?.focus();
      }
    });
    menu.addEventListener('focusout', event => { if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false; });
    document.addEventListener('click', event => { if (!menu.contains(event.target)) menu.open = false; });
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') document.querySelectorAll('.hc-dropdown[open]').forEach(menu => { menu.open = false; menu.querySelector('summary')?.focus(); });
  });

  // Older links into the page keep working.
  const aliases = { memory: 'handoff', workspace: 'workflows', liquid: 'answers', mobile: 'download', install: 'download', top: 'main', blog: 'hc-blog-heading' };
  for (const [id, to] of Object.entries(aliases)) {
    const element = document.getElementById(to);
    if (document.getElementById(id) || !element) continue;
    const anchor = document.createElement('span');
    anchor.id = id;
    anchor.className = 'home-anchor';
    element.prepend(anchor);
  }

  // The tour is only a player: a click opens it and starts the film in the same tap, which phones require. It streams
  // the film in pieces where it can (natively on Apple's browsers, with hls.js elsewhere) and falls back to one file.
  const tour = document.getElementById('home-tour');
  const video = tour?.querySelector('[data-tour-video]');
  let hls = null;
  let attached = false;
  let loading = null;
  const film = () => video?.dataset.tourFilm ? new URL(`${video.dataset.tourFilm}/master.m3u8`, video.querySelector('source').src).href : null;
  const nativeHls = () => /Apple/.test(navigator.vendor) && video.canPlayType('application/vnd.apple.mpegurl');
  function single() {
    hls?.destroy();
    hls = null;
    attached = true;
    video.removeAttribute('src');
    video.load();
  }
  function loadHls() {
    if (window.Hls || loading || !film() || nativeHls() || !(window.MediaSource || window.ManagedMediaSource)) return loading;
    loading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = new URL('../vendor/hls.light-1.7.4.min.js', video.querySelector('source').src).href;
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    }).catch(() => {});
    return loading;
  }
  function attach() {
    if (attached) return true;
    const master = film();
    if (!master) { attached = true; return true; }
    if (nativeHls()) {
      video.src = master;
      video.addEventListener('error', () => { if (video.src === master) { const playing = !video.paused; single(); if (playing) video.play().catch(() => {}); } });
      attached = true;
      return true;
    }
    if (!window.Hls?.isSupported()) return false;
    const net = navigator.connection;
    hls = new window.Hls({ enableWorker: false, startLevel: -1, testBandwidth: false,
      abrEwmaDefaultEstimate: net?.saveData || /2g|3g/.test(net?.effectiveType ?? '') ? 1.5e6 : 14e6,
      maxBufferLength: 20, maxMaxBufferLength: 40, backBufferLength: 15 });
    if (net?.saveData) hls.autoLevelCapping = 1;
    hls.on(window.Hls.Events.ERROR, (_event, data) => {
      if (!data.fatal) return;
      const at = video.currentTime;
      const playing = !video.paused;
      single();
      video.currentTime = at;
      if (playing && tour.open) video.play().catch(() => {});
    });
    hls.loadSource(master);
    hls.attachMedia(video);
    attached = true;
    return true;
  }
  function openTour() {
    if (!tour || !video) return;
    if (!tour.open) tour.showModal();
    if (attached || attach()) {
      hls?.startLoad(-1);
      video.play().catch(() => {});
      return;
    }
    // hls.js is still on its way: play once it is here (the click already allowed sound), or the single file.
    const wait = loadHls();
    if (!wait) { single(); video.play().catch(() => {}); return; }
    wait.then(() => {
      if (!attach()) single();
      if (tour.open) video.play().catch(() => {});
    });
  }
  if (tour && video) {
    document.querySelectorAll('[data-tour]').forEach(link => {
      ['pointerenter', 'focus', 'touchstart'].forEach(type => link.addEventListener(type, loadHls, { passive: true, once: true }));
      link.addEventListener('click', event => { event.preventDefault(); openTour(); });
    });
    tour.querySelector('[data-close-tour]')?.addEventListener('click', () => tour.close());
    tour.addEventListener('click', event => { if (event.target === tour) tour.close(); });
    tour.addEventListener('close', () => {
      video.pause();
      hls?.stopLoad();
      if (location.hash === '#tour') history.replaceState(null, '', location.pathname + location.search);
    });
  }

  function resolveHash() {
    const hash = decodeURIComponent(location.hash.slice(1));
    const workflows = { goals: ['code', 'goals'], swarms: ['code', 'swarms'], research: ['research', 'auto'], editors: ['docs'] };
    if (workflows[hash] && typeof window.openHydorWorkflow === 'function') window.openHydorWorkflow(...workflows[hash]);
    if (hash === 'tour') openTour();
    else if (tour?.open) tour.close();
  }
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]:not([data-tour])');
    // A second click on the current hash does not fire hashchange.
    if (link && link.hash === location.hash) resolveHash();
  });
  addEventListener('hashchange', resolveHash);
  addEventListener('load', () => {
    if (!location.hash) return;
    resolveHash();
    document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
  });
})();
