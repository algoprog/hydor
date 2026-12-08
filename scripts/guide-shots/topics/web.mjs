// The pictures of the guide's Search and the browser topic (docs/guide/07-web.md). The pictures of the desktop app's own
// browser (the Browser page) are taken with the desktop app's look: each of those shots gives its page the stand-in for the
// desktop app's bridge that readme-shots.mjs's `browserShot` gives (a made-up browsing view, an article drawn where the native
// view would be), and answers the page's calls to the server for it, the watch call included (without it the page opens the
// browser about 150 times a second).
import { ARTICLE, browsingView } from '../demo.mjs';

export default ({ settingsShot, sessionPart, around, button, last, sleep, main, sessionShot }) => {
  /** The page the fake native view shows: `html` (the article at first); an agent's browser frame is drawn on a canvas. */
  const bridge = (html) => `
    (() => {
      const html = ${JSON.stringify(html)};
      window.__cb = {};
      const quiet = new Proxy({}, { get: (_, k) => (typeof k !== 'string' || k === 'then' ? undefined : k.startsWith('on') ? (fn) => { window.__cb[k] = fn; return () => {}; } : async () => null) });
      const frame = () => {
        const c = document.createElement('canvas');
        c.width = 1100; c.height = 640;
        const g = c.getContext('2d');
        g.fillStyle = '#111418'; g.fillRect(0, 0, 1100, 640);
        g.fillStyle = '#14181d'; g.fillRect(0, 0, 1100, 58);
        g.fillStyle = '#fff'; g.font = 'bold 22px sans-serif'; g.fillText('CyclingReview', 40, 37);
        g.fillStyle = '#8b94a0'; g.font = '15px sans-serif';
        ['Reviews', 'Guides', 'Deals', 'Newsletter'].forEach((t, i) => g.fillText(t, 240 + i * 90, 36));
        g.fillStyle = '#f2b134'; g.font = 'bold 13px sans-serif'; g.fillText('BUYER GUIDE - UPDATED SEPTEMBER 2026', 250, 112);
        g.fillStyle = '#fff'; g.font = 'bold 38px sans-serif'; g.fillText('The best electric bikes for hills in', 250, 162); g.fillText('2026, tested', 250, 208);
        g.fillStyle = '#8b94a0'; g.font = '15px sans-serif'; g.fillText('By Dana Whitcombe - 14 bikes - 6,200 km of testing', 250, 240);
        [['Velora Ridge E5', '85 Nm mid-drive - 625 Wh - lights and rack', '$1,890'], ['Urbana Climb 2', '75 Nm mid-drive - 540 Wh - hydraulic brakes', '$1,749'], ['Commuter Pro 3', '50 Nm hub motor - 500 Wh - belt drive', '$1,599']].forEach(([a, b, price], i) => {
          const y = 280 + i * 84;
          g.fillStyle = '#161b21'; g.strokeStyle = '#232830'; g.beginPath(); g.roundRect(250, y, 600, 70, 10); g.fill(); g.stroke();
          g.fillStyle = '#fff'; g.font = 'bold 17px sans-serif'; g.fillText(a, 270, y + 30);
          g.fillStyle = '#8b94a0'; g.font = '14px sans-serif'; g.fillText(b, 270, y + 53);
          g.fillStyle = '#f2b134'; g.font = 'bold 17px sans-serif'; g.textAlign = 'right'; g.fillText(price, 830, y + 30); g.textAlign = 'left';
        });
        return new Promise((r) => c.toBlob((bl) => bl.arrayBuffer().then(r), 'image/jpeg', 0.85));
      };
      window.hydorDesktop = { browser: new Proxy(quiet, { get: (t, k) => {
        if (k === 'show') return async (target, rect) => {
          let el = document.querySelector('[data-fake-page]')?.parentElement ?? document.elementFromPoint(rect.x + rect.w / 2, rect.y + rect.h / 2);
          if (!el) return false;
          let f = el.querySelector('[data-fake-page]');
          if (!f) {
            el.style.position = 'relative';
            f = document.createElement('iframe');
            f.setAttribute('data-fake-page', '');
            f.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border:0;background:#111418';
            el.appendChild(f);
          }
          if (f.srcdoc !== html) f.srcdoc = html;
          return true;
        };
        if (k === 'watch') return async (target, onFrame) => { onFrame({ jpeg: await frame(), w: 1100, h: 640 }); return () => {}; };
        if (k === 'adblockPage') return async () => ({ ads: 9, trackers: 5, hosts: [{ host: 'googleads.g.doubleclick.net', count: 6, kind: 'ad' }, { host: 'securepubads.g.doubleclick.net', count: 3, kind: 'ad' }, { host: 'www.google-analytics.com', count: 3, kind: 'tracker' }, { host: 'connect.facebook.net', count: 2, kind: 'tracker' }], site: 'cyclingreview.example', siteTotal: 412, since: Date.now() - 9 * 86400000 });
        if (k === 'onMenu') return (fn) => { window.__menuFn = fn; return () => {}; };
        if (k === 'hide') return async () => {};
        if (k === 'still') return undefined;
        return t[k];
      } }) };
    })();`;

  /**
   * Your own browser's page, as the desktop app shows it. `view` changes the made-up browsing (a function of it), `panel` opens
   * one of the column's panels, `prepare(p, ctx)` does what the picture shows, `clip(p)` cuts it (the page right of the rail at first).
   */
  const browserPage = (id, o = {}) => ({
    id,
    height: o.height ?? 800,
    async take(p, ctx) {
      const view = browsingView();
      if (o.view) o.view(view);
      await (o.seed ?? (async (c) => { await bookmarks(c); await later(c); }))(ctx);
      await p.initScript(bridge(o.html ?? ARTICLE));
      await p.route(/\/api\/browser\/(sessions\/browsing(\/watch)?|browsing\/open)(\?|$)/, async (req) => {
        if (req.method === 'POST' && req.url.includes('/browsing/open')) return { json: { key: 'browsing', view } };
        if (req.url.includes('/watch')) return { json: { ok: true } };
        if (req.method === 'GET') return { json: { view, options: {} } };
        return { json: { view } };
      });
      if (o.routes) await o.routes(p, ctx, view);
      await ctx.go(`/browser${o.panel ? `?panel=${o.panel}` : ''}`, { settle: 3500 });
      await p.waitFor(`!!document.querySelector('[data-fake-page]')`, { what: 'the page', timeout: 20000 });
      await sleep(1500);
      if (o.prepare) await o.prepare(p, ctx);
      await p.park();
      await sleep(400);
      return p.shot(ctx.file, { clip: o.clip ? await o.clip(p) : await main(p) });
    },
  });

  /** A Settings page as the desktop app shows it: the stand-in bridge, and what the server would say of the desktop's own browser and of this Mac. */
  const desktopSettings = (id, section, o = {}) => {
    const shot = settingsShot(id, section, o);
    return {
      ...shot,
      async take(p, ctx) {
        await p.initScript(bridge(ARTICLE));
        await p.route(/\/api\/browser\/settings(\?|$)/, async (req) => {
          if (req.method !== 'GET') return null;
          const real = await ctx.api('GET', '/api/browser/settings');
          const chrome = { path: '', source: 'desktop', label: 'The desktop app’s own browser', version: '141.0.7390.54' };
          return { json: { ...real, settings: { ...real.settings, enabled: true }, chromes: [chrome], chrome, profiles: [{ id: 'work', name: 'Work', createdAt: Date.now() - 20 * 86_400_000 }, { id: 'shopping', name: 'Shopping', createdAt: Date.now() - 9 * 86_400_000 }] } };
        });
        await p.route(/\/api\/computer(\?|$)/, async (req) => (req.method === 'GET' ? { json: { available: true, system: 'mac', problem: null, enabled: true, permissions: { accessibility: true, screen: 'granted' }, active: null, allowed: 0 } } : null));
        return shot.take(p, ctx);
      },
    };
  };

  /** A page in German, for the translate button (the made-up tab says its language is German). */
  const GERMAN = `<!doctype html><html lang="de"><head><meta charset="utf-8"><style>:root{color-scheme:dark}body{margin:0;background:#111418;color:#d9dee5;font:17px/1.6 -apple-system,'Segoe UI',Inter,system-ui,sans-serif}header{padding:14px 48px;border-bottom:1px solid #232830;background:#14181d;font-weight:700;color:#fff}main{max-width:700px;margin:0 auto;padding:36px 28px}h1{font-size:38px;line-height:1.15;letter-spacing:-.03em;color:#fff;margin:0 0 14px}p{color:#c3cad3}</style></head><body><header>Radwelt</header><main><h1>Die besten E-Bikes für Berge im Test</h1><p>Wir sind vierzehn E-Bikes zehnmal denselben Anstieg mit zwölf Prozent Steigung hinaufgefahren, immer mit demselben Fahrer. Mittelmotoren mit Drehmomentsensor waren die klaren Sieger für steile Arbeitswege.</p><p>Sie nutzen die Gänge des Rades und behalten ihre Kraft dort, wo Nabenmotoren heiß werden und langsamer werden.</p></main></body></html>`;

  /** The same article as reader view shows it: a plain column, in a serif. */
  const READER = `<!doctype html><html><head><meta charset="utf-8"><style>:root{color-scheme:dark}body{margin:0;background:#15181d;color:#dfe3e8;font:19px/1.75 Georgia,'Times New Roman',serif}main{max-width:640px;margin:0 auto;padding:56px 24px}.site{font:600 13px -apple-system,Inter,system-ui,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#8b94a0}h1{font-size:36px;line-height:1.2;margin:10px 0 12px;color:#fff}.by{font:14px -apple-system,Inter,system-ui,sans-serif;color:#8b94a0;margin-bottom:28px}p{margin:0 0 20px}h2{font-size:24px;margin:34px 0 10px;color:#fff}</style></head><body><main><div class="site">cyclingreview.example</div><h1>The best electric bikes for hills in 2026, tested</h1><div class="by">Dana Whitcombe · 5 min read · 18 September 2026</div><p>We rode 14 e-bikes up the same 12% climb, ten times each, with the same 80 kg rider. Mid-drive motors with a torque sensor were the clear winners for steep commutes: they use the bike’s own gears, so they keep their pull where hub motors run hot and slow down.</p><h2>The short list</h2><p>The Velora Ridge E5 ($1,890) has an 85 Nm mid-drive, a 625 Wh battery, lights and a rack. The Urbana Climb 2 ($1,749) has a 75 Nm mid-drive and hydraulic brakes. The Commuter Pro 3 ($1,599) is a hub-motor bike with a belt drive.</p><p>Hub-drive bikes such as the Commuter Pro 3 slowed to 11 km/h on the steepest section, against 17–18 km/h for the Ridge E5.</p></main></body></html>`;

  /** Bookmarks for the bar and the panel, once (the demo has none): a few sites on the bar and two folders. */
  async function bookmarks(ctx) {
    const have = await ctx.api('GET', '/api/browser/bookmarks');
    if (have.nodes?.length) return;
    const add = (title, url, parent) => ctx.api('POST', '/api/browser/bookmarks', { title, url, ...(parent ? { parent } : {}) });
    await add('Portland Public Library', 'https://www.portlandlibrary.example/');
    await add('Cycling Review', 'https://www.cyclingreview.example/');
    await add('Garden calendar', 'https://www.gardencalendar.example/zone-5b');
    await add('Carris Lisboa', 'https://www.carris.example/');
    const research = (await add('E-bike research', undefined)).node.id;
    await add('Velora Ridge E5 review', 'https://www.ebiketest.example/velora-ridge-e5', research);
    await add('Mid-drive vs hub motor', 'https://www.ebikeschool.example/mid-drive-vs-hub', research);
    await add('Urbana Climb 2: specs and price', 'https://www.urbana.example/climb-2', research);
    const trips = (await add('Lisbon trip', undefined)).node.id;
    await add('Tram 28 timetable', 'https://www.carris.example/tram-28', trips);
    await add('Alfama walking route', 'https://www.lisbonwalks.example/alfama', trips);
    await add('Thesis reading: small-town libraries', 'https://www.libraryjournal.example/small-towns');
  }

  /** A few pages set aside to read later, once. */
  async function later(ctx) {
    const have = await ctx.api('GET', '/api/browser/browsing/later');
    if (have.items?.length) return;
    for (const [title, url] of [
      ['How a mid-drive motor works', 'https://www.ebikeschool.example/how-mid-drive-works'],
      ['Small-town libraries after 2020', 'https://www.libraryjournal.example/small-towns'],
    ])
      await ctx.api('POST', '/api/browser/browsing/later', { title, url });
  }

  /** The ebike session with a search step opened. */
  const searchStep = {
    id: 'web-search-step',
    height: 1000,
    async take(p, ctx) {
      await ctx.go(`/s/${encodeURIComponent(ctx.sessions.ebike.key)}`, { settle: 2500 });
      await p.click(button('Worked for'), { wait: 700 });
      await p.click(button('Look for recent reviews'), { wait: 700 }).catch(() => {});
      await p.click(button('Searched the web'), { wait: 900 }).catch(() => {});
      const top = button('Worked for');
      await p.eval(`(${top.slice(3)})?.scrollIntoView({ block: 'start' })`);
      await sleep(500);
      await p.park();
      const m = await main(p);
      const r = await p.eval(`(() => { const r = (${top.slice(3)}).getBoundingClientRect(); return { y: r.top }; })()`);
      return p.shot(ctx.file, { clip: { ...m, y: Math.max(0, r.y - 16), height: 590 } });
    },
  };

  /** The panel above the message box with the live view unfolded: the made-up view of an agent's browser at work, in the desktop app. */
  const liveView = {
    id: 'web-watch',
    height: 900,
    async take(p, ctx) {
      const view = browsingView();
      view.key = ctx.sessions.ebike.key;
      view.driver = 'agent';
      view.busy = 'Clicking “Sign in”';
      view.tabs = view.tabs.slice(0, 2).map((t, i) => ({ ...t, group: undefined, active: i === 0 }));
      view.groups = [];
      view.pointer = { x: 0.74, y: 0.2 };
      await p.initScript(bridge(ARTICLE));
      await p.route(/\/api\/browser\/sessions\/[^/?]+(\/watch)?(\?|$)/, async (req) => (req.method === 'GET' ? { json: { view, options: {} } } : { json: { view, ok: true } }));
      await ctx.go(`/s/${encodeURIComponent(ctx.sessions.ebike.key)}`, { settle: 2500 });
      await p.click('[aria-label="Show the live view"]', { wait: 1500 }).catch(() => {});
      await p.park();
      await sleep(600);
      return p.shot(ctx.file, { clip: await main(p) });
    },
  };

  return [
    searchStep,
    liveView,
    // Settings → Search: the providers in the order they are tried.
    settingsShot('web-providers', 'search', { until: 'js:[...document.querySelectorAll("main *")].filter((e) => e.textContent.trim() === "Results per search").pop()?.closest("section, div")' }),
    // Settings → Browser and Computer use, as the desktop app has them.
    desktopSettings('web-agent-browser', 'browser', { height: 1000 }),
    desktopSettings('web-computer', 'computer', { height: 640 }),
    browserPage('web-browser'),
    browserPage('web-tabs', {
      seed: async (ctx) => {
        await bookmarks(ctx);
        await later(ctx);
      },
      prepare: async (p) => {
        await p.click('js:[...document.querySelectorAll("button")].filter((b) => b.textContent.trim().startsWith("Read later")).pop()', { wait: 600 }).catch(() => {});
      },
      clip: async () => ({ x: 0, y: 0, width: 400, height: 640 }),
    }),
    browserPage('web-suggestions', {
      routes: async (p) => {
        await p.route(/\/api\/browser\/browsing\/suggest/, async () => ({
          json: {
            items: [
              { kind: 'tab', url: 'https://www.ebiketest.example/velora-ridge-e5', title: 'Velora Ridge E5 review: a mid-drive that climbs like a mountain bike', tab: 't2' },
              { kind: 'bookmark', url: 'https://www.urbana.example/climb-2', title: 'Urbana Climb 2: specs and price' },
              { kind: 'history', url: 'https://www.bikeradar.example/commuter-pro-3', title: 'Commuter Pro 3 long-term test: 3,000 km later' },
              { kind: 'page', url: 'https://www.ebikeschool.example/mid-drive-vs-hub', title: 'Mid-drive vs hub motor: which is better for hills?', passage: 'A mid-drive uses the bike’s gears, so it keeps its torque on steep hills where a hub motor overheats.', readAt: Date.now() - 3 * 86_400_000 },
              { kind: 'search', text: 'e-bike' },
            ],
          },
        }));
      },
      prepare: async (p) => {
        await p.click('[aria-label="Address"]', { wait: 300 });
        await p.type('e-bike');
        await sleep(1200);
      },
      clip: async () => ({ x: 100, y: 0, width: 900, height: 400 }),
    }),
    browserPage('web-ask', {
      prepare: async (p) => {
        await p.click(button('Ask'), { wait: 900 });
      },
    }),
    browserPage('web-private', {
      view: (v) => {
        v.tabs.forEach((t) => (t.active = false));
        v.tabs.push({ id: 'p1', title: 'Gift ideas for Maria', url: 'https://www.giftguide.example/for-friends', active: true, loadedAt: Date.now(), canGoBack: false, canGoForward: false, private: true });
      },
      clip: async () => ({ x: 56, y: 0, width: 760, height: 480 }),
    }),
    browserPage('web-translate', {
      html: GERMAN,
      view: (v) => {
        v.tabs[0].title = 'Die besten E-Bikes für Berge im Test';
        v.tabs[0].url = 'https://www.radwelt.example/e-bikes-berge';
        v.tabs[0].lang = 'de';
        v.tabs[0].readerable = true;
      },
      prepare: async (p) => {
        await p.click('[aria-label="Translate this page"]', { wait: 900 });
      },
      clip: async () => ({ x: 0, y: 0, width: 1280, height: 420 }),
    }),
    browserPage('web-reader', {
      html: READER,
      view: (v) => {
        v.tabs[0].reader = true;
      },
      prepare: async (p) => {
        await p.click('[aria-label="Reader view style"]', { wait: 900 });
      },
    }),
    browserPage('web-tab-menu', {
      height: 900,
      prepare: async (p) => {
        await p.eval(`(() => { const row = [...document.querySelectorAll('[role="button"], button, div')].filter((e) => e.textContent.trim().startsWith('The best electric bikes') && e.getBoundingClientRect().height < 50).pop(); const r = row.getBoundingClientRect(); row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + 60, clientY: r.y + r.height / 2 })); })()`);
        await sleep(700);
      },
      clip: async () => ({ x: 0, y: 0, width: 520, height: 700 }),
    }),
    browserPage('web-context-menu', {
      prepare: async (p) => {
        const items = [
          { id: 'copy', label: 'Copy', enabled: true },
          { id: 'search', label: 'Search Google for “mid-drive motors”', enabled: true },
          { id: 'ask', label: 'Ask an agent about', enabled: true, args: { text: 'mid-drive motors' } },
          { id: 'translate', label: 'Translate “mid-drive motors”', enabled: true },
          { id: 'highlight', label: 'Highlight', enabled: true },
          { type: 'separator' },
          { id: 'bookmark', label: 'Bookmark this page', enabled: true },
          { id: 'later', label: 'Read this page later', enabled: true },
          { id: 'watch-part', label: 'Watch this part…', enabled: true },
          { type: 'separator' },
          { id: 'print', label: 'Print…', enabled: true },
          { id: 'inspect', label: 'Inspect', enabled: true },
        ];
        await p.eval(`window.__menuFn && window.__menuFn({ target: 't1', menu: 1, x: 560, y: 330, items: ${JSON.stringify(items)}, still: null })`);
        await sleep(700);
      },
      clip: async () => ({ x: 380, y: 200, width: 600, height: 520 }),
    }),
    browserPage('web-shield', {
      prepare: async (p) => {
        await p.eval(`window.__cb.onTabState && window.__cb.onTabState({ target: 't1', blocked: 14 })`);
        await sleep(500);
        await p.click('[aria-label*="Ad blocker"]', { wait: 800 }).catch(() => {});
      },
      clip: async () => ({ x: 360, y: 0, width: 920, height: 520 }),
    }),
    browserPage('web-bookmarks', { panel: 'bookmarks', clip: async () => ({ x: 880, y: 57, width: 400, height: 743 }) }),
    browserPage('web-settings', { panel: 'settings', clip: async () => ({ x: 880, y: 57, width: 400, height: 743 }) }),
  ];
};
