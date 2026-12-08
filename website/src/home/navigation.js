/* Homepage navigation. The production docs search is provided by /docs/search.js. */
(() => {
  if (location.hostname === 'www.hydor.app') {
    location.replace('https://hydor.app' + location.pathname + location.search + location.hash);
    return;
  }

  const header = document.querySelector('.hc-header');
  if (!header) return;
  const mobile = header.querySelector('#hc-mobile');
  const menuButton = header.querySelector('.hc-menu-button');
  const closeButton = header.querySelector('.hc-close');
  for (const a of header.querySelectorAll('[data-lang], .hc-mobile-languages a')) {
    const code = a.dataset.lang || new URL(a.href).pathname.split('/').filter(Boolean)[0] || 'en';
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
  document.querySelectorAll('.hc-platforms').forEach(container => {
    const buttons = [...container.querySelectorAll('[data-hc-platform]')];
    const panels = [...container.querySelectorAll('[data-hc-panel]')];
    const select = name => {
      buttons.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.hcPlatform === name)));
      panels.forEach(panel => { panel.hidden = panel.dataset.hcPanel !== name; });
    };
    buttons.forEach(button => button.addEventListener('click', () => select(button.dataset.hcPlatform)));
    const platform = navigator.userAgent;
    select(/Windows/i.test(platform) ? 'windows' : /Linux/i.test(platform) && !/Android/i.test(platform) ? 'linux' : 'mac');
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
        event.preventDefault(); menu.open = true;
        const step = event.key === 'ArrowDown' ? 1 : -1;
        links[index < 0 ? (step === 1 ? 0 : links.length - 1) : (index + step + links.length) % links.length]?.focus();
      } else if ((event.key === 'Home' || event.key === 'End') && index >= 0) {
        event.preventDefault(); links[event.key === 'Home' ? 0 : links.length - 1]?.focus();
      }
    });
    menu.addEventListener('focusout', event => { if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false; });
    document.addEventListener('click', event => { if (!menu.contains(event.target)) menu.open = false; });
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') document.querySelectorAll('.hc-dropdown[open]').forEach(menu => { menu.open = false; menu.querySelector('summary')?.focus(); });
  });

  // Keep historic hashes addressable without replacing browser history.
  const aliases = { memory: 'handoff', editors: 'workflows', research: 'workflows', workspace: 'workflows', liquid: 'answers', mobile: 'download', install: 'download', top: 'main', blog: 'hc-blog-heading' };
  for (const [id, target] of Object.entries(aliases)) {
    if (document.getElementById(id)) continue;
    const element = document.getElementById(target);
    if (!element) continue;
    const anchor = document.createElement('span');
    anchor.id = id;
    anchor.className = 'home-anchor';
    element.prepend(anchor);
  }
  // The same adaptive HLS settings and MP4 fallback as the shared site's tour player.
  const tour = document.getElementById('home-tour');
  const video = tour?.querySelector('[data-tour-video]');
  let hls = null;
  let streamReady = false;
  let tourGeneration = 0;
  function useSingleFile() {
    hls?.destroy();
    hls = null;
    video.removeAttribute('src');
    video.load();
  }
  async function openTour() {
    if (!tour || !video) return;
    if (!tour.open) tour.showModal();
    const generation = ++tourGeneration;
    if (!streamReady && video.dataset.tourFilm) {
      streamReady = true;
      const source = video.querySelector('source').src;
      const master = new URL(`${video.dataset.tourFilm}/master.m3u8`, source).href;
      if (/Apple/.test(navigator.vendor) && video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = master;
        video.addEventListener('error', () => {
          if (video.src === master) { const playing = !video.paused; useSingleFile(); if (playing && tour.open) video.play().catch(() => {}); }
        });
      } else if (window.MediaSource || window.ManagedMediaSource) {
        try {
          if (!window.Hls) await new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = new URL('../vendor/hls.light-1.7.4.min.js', source).href;
            script.onload = resolve; script.onerror = reject; document.head.append(script);
          });
          if (window.Hls?.isSupported()) {
            const net = navigator.connection;
            hls = new window.Hls({ enableWorker: false, startLevel: -1, testBandwidth: false,
              abrEwmaDefaultEstimate: net?.saveData || /2g|3g/.test(net?.effectiveType ?? '') ? 1.5e6 : 14e6,
              maxBufferLength: 20, maxMaxBufferLength: 40, backBufferLength: 15 });
            if (net?.saveData) hls.autoLevelCapping = 1;
            hls.on(window.Hls.Events.ERROR, (_event, data) => {
              if (!data.fatal) return;
              const at = video.currentTime, playing = !video.paused;
              useSingleFile(); video.currentTime = at;
              if (playing && tour.open) video.play().catch(() => {});
            });
            hls.loadSource(master); hls.attachMedia(video);
          }
        } catch { useSingleFile(); }
      }
    } else hls?.startLoad(-1);
    if (tour.open && generation === tourGeneration) video.play().catch(() => {});
    else hls?.stopLoad();
  }
  function resolveHash() {
    const hash = decodeURIComponent(location.hash.slice(1));
    const workflows = { goals: ['code', 'goals'], swarms: ['code', 'swarms'], research: ['research', 'auto'], editors: ['docs'] };
    if (workflows[hash] && typeof window.openHydorWorkflow === 'function') window.openHydorWorkflow(...workflows[hash]);
    if (hash === 'any-model') { const dialog = document.getElementById('home-models'); if (dialog && !dialog.open) dialog.showModal(); }
    else if (document.getElementById('home-models')?.open) document.getElementById('home-models').close();
    if (hash === 'tour') openTour();
    else if (hash !== 'tour' && tour?.open) tour.close();
  }
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    // A repeated click on the current hash does not emit hashchange.
    if (link.hash === location.hash) resolveHash();
  });
  addEventListener('hashchange', resolveHash);
  addEventListener('load', () => { resolveHash(); if (location.hash && document.getElementById(location.hash.slice(1))) document.getElementById(location.hash.slice(1)).scrollIntoView(); });
  tour?.querySelector('[data-close-tour]')?.addEventListener('click', () => tour.close());
  tour?.addEventListener('click', event => { if (event.target === tour) tour.close(); });
  tour?.addEventListener('close', () => { tourGeneration++; video?.pause(); hls?.stopLoad(); });
  const models = document.getElementById('home-models');
  models?.querySelector('[data-close-models]')?.addEventListener('click', () => models.close());
  models?.addEventListener('click', event => { if (event.target === models) models.close(); });
})();
