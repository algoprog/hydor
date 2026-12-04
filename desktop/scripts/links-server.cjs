// A stand-in for the app's server for desktop/scripts/links-check.mjs (HYDOR_DESKTOP_SERVER_ENTRY): it tells the app where it is,
// and serves one page, which uses the window's preload as the web app does: it listens for the pages other apps ask Hydor to
// open, reads whether Hydor is the default browser, and runs what the check writes to its command file. Everything the page
// saw goes, one JSON line each, to the file the check names (LINKS_LOG).
'use strict';
const fs = require('node:fs');
const http = require('node:http');

const log = (what) => fs.appendFileSync(process.env.LINKS_LOG, `${JSON.stringify(what)}\n`);
const PAGE = `<!doctype html><meta charset="utf-8"><title>links check</title><script>
  const tell = (kind, value) => fetch('/seen?kind=' + kind + '&value=' + encodeURIComponent(JSON.stringify(value)));
  hydorDesktop.onOpenLink((url) => tell('link', url));
  hydorDesktop.defaultBrowser.state().then((s) => tell('state', s));
  setInterval(() => fetch('/cmd').then((r) => r.text()).then((c) => { if (c) { try { eval(c); } catch (e) { tell('error', String(e)); } } }), 150);
  tell('loaded', location.href);
</script>`;

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/seen') {
    log({ kind: u.searchParams.get('kind'), value: JSON.parse(u.searchParams.get('value')) });
    return res.end('ok');
  }
  if (u.pathname === '/cmd') {
    let c = '';
    try {
      c = fs.readFileSync(process.env.LINKS_CMD, 'utf8');
      fs.rmSync(process.env.LINKS_CMD);
    } catch {}
    return res.end(c);
  }
  res.setHeader('content-type', 'text/html');
  res.end(PAGE);
});
server.listen(0, '127.0.0.1', () => process.send({ type: 'ready', url: `http://127.0.0.1:${server.address().port}` }));
process.on('disconnect', () => process.exit(0));
