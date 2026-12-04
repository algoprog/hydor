// The preload of the view the picker lays over a tab (tweaks-live.cjs). That view shows a page of the app's own (a data: address), and what
// the pointer, the wheel and the keys do there goes to the main process: the tab underneath gets none of it, but for the wheel, which the
// main process hands on so the page still scrolls.
'use strict';
const { ipcRenderer } = require('electron');

const send = (m) => ipcRenderer.send('hydor:pick', m);
const stop = (e) => {
  e.preventDefault();
  e.stopPropagation();
};

let point = null;
let asked = false;
addEventListener(
  'mousemove',
  (e) => {
    point = { x: e.clientX, y: e.clientY };
    if (asked) return;
    asked = true;
    requestAnimationFrame(() => {
      asked = false;
      send({ type: 'move', ...point });
    });
  },
  true,
);
addEventListener('mousedown', stop, true);
addEventListener(
  'click',
  (e) => {
    stop(e);
    send({ type: 'click', x: e.clientX, y: e.clientY });
  },
  true,
);
// The other button leaves, as Esc does.
addEventListener(
  'contextmenu',
  (e) => {
    stop(e);
    send({ type: 'key', key: 'Escape' });
  },
  true,
);
addEventListener(
  'keydown',
  (e) => {
    stop(e);
    send({ type: 'key', key: e.key });
  },
  true,
);
addEventListener(
  'wheel',
  (e) => {
    stop(e);
    send({ type: 'wheel', x: e.clientX, y: e.clientY, dx: e.deltaX, dy: e.deltaY });
  },
  { passive: false, capture: true },
);
