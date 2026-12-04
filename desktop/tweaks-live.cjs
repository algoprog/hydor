// What Change this site… does to one of your tabs, on a press in the app's window (browser.cjs hands the tab here; it has checked that it
// is your own, not an agent's and not private):
//
//   - The page map (`map`): tweaks-page.cjs run in an isolated world of the tab, which the page's own scripts cannot see.
//   - A trial (`trial`, `undo`): a draft's rules put into this tab only (`insertCSS`, each key kept for `removeInsertedCSS`), with what each
//     rule matched and the share of the page it hid. A rule that hides more than 60% of the page's area is taken out again at once. While a
//     tweak is being written again it is left out of this tab (tweaks.cjs `except`), so the trial shows the new rules alone. A page that is
//     left takes its trial with it.
//   - The picker (`pick`, `pickKey`, `pickStop`): a view of its own laid over the tab, so the page never gets the click, the keys or the
//     pointer. It dims the page and rings the part under the pointer (found by asking the tab, which only reads); a click picks it, ↑ and ↓ (or
//     ← and →) widen and narrow what is picked, Enter confirms and Esc leaves, with the page as it was. The wheel still scrolls the page.
'use strict';
const path = require('node:path');
const core = require('./serp-core.cjs');
const { cssOk, selectorOk } = require('./tweaks.cjs');
const page = require('./tweaks-page.cjs');

/** The isolated world the map, the picker and the trial's measure run in. */
const WORLD = 1003;
/** A rule that hides more of the page's area than this is refused (shared/tweaks.ts TWEAK_MOST_HIDDEN). */
const MOST_HIDDEN = 0.6;
/** How long the tab's frames are given to take a tweak out or put it back. */
const SETTLE_MS = 150;
const POLL_MS = 150;
const KEYS = new Set(['Escape', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The page of the view laid over the tab: the dim, the ring, the part's name and the line that says the keys. Nothing from the net. */
const OVERLAY = `<!doctype html><meta charset="utf-8"><title>Pick what to hide</title><style>
html,body{margin:0;height:100%;overflow:hidden;background:transparent;cursor:crosshair;user-select:none;font:12.5px/1.4 system-ui,sans-serif}
#dim{position:fixed;inset:0;background:rgba(6,8,14,.34)}
#ring{position:fixed;display:none;box-sizing:border-box;border:2px solid #8ab0ff;border-radius:3px;box-shadow:0 0 0 100000px rgba(6,8,14,.44)}
#ring.locked{border-color:#ffd166;border-width:3px}
#tag{position:fixed;display:none;max-width:70%;padding:2px 7px;border-radius:5px;background:#12151d;color:#e9ecf4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font:11.5px ui-monospace,monospace}
#hint{position:fixed;left:50%;transform:translateX(-50%);bottom:14px;width:max-content;max-width:calc(100% - 40px);box-sizing:border-box;padding:8px 13px;border-radius:10px;background:#12151d;color:#e9ecf4;border:1px solid #2c3344;box-shadow:0 8px 28px rgba(0,0,0,.4);text-align:center}
#hint:empty{display:none}
#hint.top{bottom:auto;top:14px}
</style><div id="dim"></div><div id="ring"></div><div id="tag"></div><div id="hint"></div><script>
window.__draw=(s)=>{const $=(i)=>document.getElementById(i);const ring=$('ring'),tag=$('tag'),hint=$('hint');hint.textContent=s.hint||'';
const r=s.rect;$('dim').style.display=r?'none':'block';ring.style.display=tag.style.display=r?'block':'none';ring.className=s.locked?'locked':'';
if(!r){hint.className='';return}
ring.style.left=r.x+'px';ring.style.top=r.y+'px';ring.style.width=Math.max(4,r.w)+'px';ring.style.height=Math.max(4,r.h)+'px';
tag.textContent=s.label||'';tag.style.left=Math.max(2,Math.min(innerWidth-tag.offsetWidth-2,r.x))+'px';
tag.style.top=(r.y>=24?r.y-22:Math.min(innerHeight-22,Math.max(2,r.y+4)))+'px';
const low=r.y+r.h>innerHeight-70&&r.y>80;hint.className=low?'top':''};
</script>`;

/**
 * @param {object} o
 * @param {(...what: any[]) => void} o.log
 * @param {() => any} o.tweaks                       tweaks.cjs's instance (`except`, `again`)
 * @param {typeof import('electron').WebContentsView} o.View
 * @param {(p: Promise<any>, ms: number, what: string) => Promise<any>} o.withTimeout
 * @param {(t: any) => import('electron').WebContents | null} o.uiOf   the window's page that shows a tab
 * @param {(t: any) => void} o.quiet                 takes away what else lies over the tab (the link bubble)
 */
function createTweakLive({ log, tweaks, View, withTimeout, uiOf, quiet }) {
  /** A tab's trial: the keys of the sheets it put in. */
  const trials = new WeakMap();
  /** One thing at a time for each tab: a second trial waits for the first. */
  const queues = new WeakMap();
  const inTurn = (t, fn) => {
    const next = (queues.get(t) || Promise.resolve()).catch(() => {}).then(fn);
    queues.set(t, next);
    return next;
  };

  const run = (t, code, ms = 4000) => withTimeout(t.wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code }]), ms, 'The page');

  /** Leaves a tweak out of the tab (or none), and waits for its frames to have taken that in. */
  async function without(t, id) {
    const x = tweaks();
    if (!x) return;
    if (x.except(t.wc, typeof id === 'string' && id ? id : null)) {
      x.again(t.wc);
      await sleep(SETTLE_MS);
    }
  }

  async function remove(t) {
    const had = trials.get(t);
    trials.delete(t);
    for (const k of had || []) {
      try {
        await t.wc.removeInsertedCSS(k);
      } catch {}
    }
  }

  /** The page's map; with `without`, as the page is without that tweak. */
  const map = (t, o = {}) =>
    inTurn(t, async () => {
      if (o.without) await without(t, o.without);
      try {
        return await run(t, page.mapSource(), 8000);
      } finally {
        if (o.without && !trials.has(t)) await without(t, null);
      }
    });

  /** A rule's sheet as the frames get it (tweaks.cjs compile), or '' when it may not go in. */
  function sheetOf(r) {
    if (r && r.kind === 'css' && cssOk(r.css)) return r.css;
    if (r && r.kind === 'hide' && Array.isArray(r.selectors) && r.selectors.length && r.selectors.length <= 200 && r.selectors.every(selectorOk)) return r.selectors.map((s) => core.rule(s)).join('');
    return '';
  }

  /** Puts a draft's rules into the tab, in place of any trial there: { counts, shares, refused }. */
  const trial = (t, rules, o = {}) =>
    inTurn(t, async () => {
      if (!Array.isArray(rules) || !rules.length || rules.length > 40) return null;
      await remove(t);
      await without(t, o.without);
      const sheets = rules.map(sheetOf);
      const counts = await run(t, page.measureSource(rules.map((r, i) => (sheets[i] ? r : { kind: 'none' }))));
      const shares = [];
      const refused = [];
      const keys = [];
      trials.set(t, keys);
      for (let i = 0; i < rules.length; i++) {
        if (!sheets[i]) {
          shares.push(0);
          refused.push(i);
          continue;
        }
        const key = await t.wc.insertCSS(sheets[i], { cssOrigin: 'author' });
        // The page may have been left meanwhile.
        if (trials.get(t) !== keys) return null;
        const share = await run(t, page.afterSource(i));
        shares.push(share);
        if (share > MOST_HIDDEN) {
          refused.push(i);
          await t.wc.removeInsertedCSS(key);
        } else keys.push(key);
      }
      return { counts, shares, refused };
    });

  const undo = (t) =>
    inTurn(t, async () => {
      await remove(t);
      await without(t, null);
      return true;
    });

  // ---- the picker -------------------------------------------------------------------------------------------------------

  /** The pick going on, at most one for each tab. */
  const picks = new WeakMap();

  function pick(t, words) {
    stop(t);
    const win = t.shownIn;
    if (!win || win.isDestroyed() || t.fs) return Promise.resolve(null);
    const hint = String((words && words.hint) || '').slice(0, 240);
    const view = new View({ webPreferences: { partition: 'hydor-pick', preload: path.join(__dirname, 'pick-preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false } });
    view.setBackgroundColor('#00000000');
    const wc = view.webContents;
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
    wc.on('will-navigate', (e) => e.preventDefault());

    return new Promise((resolve) => {
      const p = { view, win, items: null, level: 0, locked: false, point: null, busy: false, next: null, over: false, ready: false };
      const zoom = () => t.wc.getZoomFactor() || 1;

      const finish = (value) => {
        if (p.over) return;
        p.over = true;
        clearInterval(p.poll);
        picks.delete(t);
        try {
          if (!t.wc.isDestroyed()) t.wc.removeListener('before-input-event', fromPage);
        } catch {}
        try {
          if (!win.isDestroyed() && win.contentView.children.includes(view)) win.contentView.removeChildView(view);
          if (!wc.isDestroyed()) wc.close({ waitForBeforeUnload: false });
        } catch {}
        // The keys go back to the window's page, where the column is.
        try {
          uiOf(t)?.focus();
        } catch {}
        resolve(value);
      };

      const draw = async () => {
        if (p.over || !p.ready) return;
        const it = p.items && p.items[p.level];
        const z = zoom();
        const state = { hint, locked: p.locked, label: it ? it.what : '', rect: it && it.rect ? { x: it.rect.x * z, y: it.rect.y * z, w: it.rect.w * z, h: it.rect.h * z } : null };
        try {
          await wc.executeJavaScript(`__draw(${JSON.stringify(state)})`);
        } catch {}
      };

      /** What is under a point of the view, asked of the tab one at a time (the last point wins). */
      const look = async (x, y) => {
        p.next = { x, y };
        if (p.busy) return;
        p.busy = true;
        try {
          while (p.next && !p.over) {
            const at = p.next;
            p.next = null;
            const z = zoom();
            const items = await run(t, page.pickSource(at.x / z, at.y / z), 1500);
            if (p.over) return;
            p.items = Array.isArray(items) && items.length ? items : null;
            p.level = 0;
            await draw();
          }
        } catch (e) {
          log('the picker could not look at the page', String((e && e.message) || e));
        } finally {
          p.busy = false;
        }
      };

      /** The ringed part where it is now (the page scrolled, or moved under it). */
      const follow = async () => {
        const it = p.items && p.items[p.level];
        if (!it || p.busy || p.over) return;
        try {
          const r = await run(t, page.rectSource(p.level), 1000);
          if (p.over || p.items?.[p.level] !== it) return;
          if (JSON.stringify(r) !== JSON.stringify(it.rect)) {
            it.rect = r;
            await draw();
          }
        } catch {}
      };

      p.key = (key) => {
        if (!KEYS.has(key) || p.over) return false;
        if (key === 'Escape') finish(null);
        else if (key === 'Enter') {
          const it = p.items && p.items[p.level];
          if (it) finish({ selector: it.selector, what: it.what, chain: p.items.slice(p.level).map((i) => i.info) });
        } else if (p.items) {
          const wider = key === 'ArrowUp' || key === 'ArrowLeft';
          p.level = Math.max(0, Math.min(p.items.length - 1, p.level + (wider ? 1 : -1)));
          // What was widened to is what is picked: the pointer moving no longer changes it.
          p.locked = true;
          void follow().then(draw);
        }
        return true;
      };
      p.cancel = () => finish(null);

      const fromPage = (e, input) => {
        if (input.type === 'keyDown' && KEYS.has(input.key)) {
          e.preventDefault();
          p.key(input.key);
        }
      };

      wc.ipc.on('hydor:pick', (_e, m) => {
        if (p.over || !m || typeof m !== 'object') return;
        const x = Number(m.x) || 0;
        const y = Number(m.y) || 0;
        if (m.type === 'move') {
          p.point = { x, y };
          if (!p.locked) void look(x, y);
        } else if (m.type === 'click') {
          p.point = { x, y };
          p.locked = true;
          void look(x, y);
        } else if (m.type === 'key') p.key(String(m.key));
        else if (m.type === 'wheel' && !t.wc.isDestroyed()) {
          // The view lies exactly over the tab, so a point of one is a point of the other.
          t.wc.sendInputEvent({ type: 'mouseWheel', x: Math.round(x), y: Math.round(y), deltaX: -(Number(m.dx) || 0), deltaY: -(Number(m.dy) || 0), canScroll: true });
          setTimeout(() => {
            if (!p.locked && p.point) void look(p.point.x, p.point.y);
          }, 120);
        }
      });
      wc.on('render-process-gone', () => finish(null));

      /** Over the tab, wherever it is now, and in front of it; gone when the tab is. */
      const lay = () => {
        if (p.over) return;
        if (t.gone || t.wc.isDestroyed() || win.isDestroyed() || t.shownIn !== win || t.fs) return finish(null);
        try {
          const want = t.view.getBounds();
          const now = view.getBounds();
          if (now.x !== want.x || now.y !== want.y || now.width !== want.width || now.height !== want.height) view.setBounds(want);
          const kids = win.contentView.children;
          if (kids[kids.length - 1] !== view) win.contentView.addChildView(view);
        } catch (e) {
          log('the picker could not be laid over the page', String((e && e.message) || e));
        }
      };

      picks.set(t, p);
      quiet(t);
      t.wc.on('before-input-event', fromPage);
      wc.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(OVERLAY)}`).then(
        () => {
          if (p.over) return;
          wc.setZoomFactor(1);
          p.ready = true;
          lay();
          wc.focus();
          void draw();
          p.poll = setInterval(() => {
            lay();
            if (p.locked) void follow();
          }, POLL_MS);
        },
        () => finish(null),
      );
    });
  }

  function stop(t) {
    const p = picks.get(t);
    if (!p) return false;
    p.cancel();
    return true;
  }

  return {
    map,
    trial,
    undo,
    pick,
    /** A key typed in the window's page while picking. */
    pickKey: (t, key) => !!picks.get(t)?.key(String(key)),
    pickStop: stop,
    /** The tab is taken away (another tab, closed): the picker goes. */
    leave: stop,
    /** The tab starts for another page: the picker goes, and a tweak left out for a trial is back for the page to come. */
    starting(t) {
      stop(t);
      tweaks()?.except(t.wc, null);
    },
    /** The tab is on another page: the old one took its trial's sheets with it. */
    arrived(t) {
      trials.delete(t);
    },
    /** For the checks: the picker's view of a tab, and how many sheets its trial has in. */
    state: (t) => ({ view: picks.get(t)?.view ?? null, picking: picks.has(t), sheets: trials.get(t)?.length ?? 0 }),
  };
}

module.exports = { createTweakLive, MOST_HIDDEN, WORLD };
