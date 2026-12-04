// Step 2: the labelling page. A plain page on this computer (127.0.0.1 only) that shows a page you visited and one thing of yours
// that is close to it, and asks "Would this have been useful to see when you opened this page?". Keys: U or → useful, N or ←
// not, B back, S skip. Each answer is saved at once to labels.json in the folder outside the repository, so you can stop and
// carry on later. About an hour for 300 pairs (README.md). Nothing leaves the computer.
//
//   node dist/dev/label.js [--out DIR] [--port 8828]
import fs from 'node:fs';
import http from 'node:http';
import { assertOutside, OUT, readLabels, readPairs, writeLabels, type Label, type Labels, type Pair, type PairsFile } from './lib.ts';


/** The order the pairs are asked in: the pages in a fixed shuffle (the same each time you resume), a page's pairs together. */
export function orderOf(file: Pick<PairsFile, 'pairs'>): Pair[] {
  const rank = (s: string) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
    return h;
  };
  return [...file.pairs].sort((a, b) => rank(a.page) - rank(b.page) || rank(a.id) - rank(b.id));
}

const PAGE = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>You've seen this before: labelling</title>
<style>
:root{color-scheme:dark;--bg:#0f1115;--bg2:#171a21;--line:#2a2f3a;--fg:#e6e8ee;--fg2:#aab0bf;--fg3:#7d8494;--accent:#7aa2ff;--ok:#4cc38a;--err:#ef6b73}
@media (prefers-color-scheme:light){:root{color-scheme:light;--bg:#f6f7f9;--bg2:#fff;--line:#dcdfe6;--fg:#1b1e25;--fg2:#4a5160;--fg3:#7a8191;--accent:#2f5fd0;--ok:#1f8f5a;--err:#c9363f}}
body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif}
main{max-width:1100px;margin:0 auto;padding:20px}
h1{font-size:16px;margin:0 0 4px}.sub{color:var(--fg3);font-size:13px;margin-bottom:14px}
.bar{height:4px;background:var(--line);border-radius:2px;margin-bottom:18px}.bar i{display:block;height:100%;background:var(--accent);border-radius:2px}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:16px}@media(max-width:800px){.cols{grid-template-columns:1fr}}
.card{background:var(--bg2);border:1px solid var(--line);border-radius:12px;padding:16px;min-width:0}
.k{font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--fg3);margin-bottom:6px}
.t{font-weight:600;overflow-wrap:anywhere}.u{color:var(--fg3);font-size:12.5px;overflow-wrap:anywhere;margin:2px 0 8px}
.p{color:var(--fg2);white-space:pre-wrap;overflow-wrap:anywhere;font-size:13.5px;max-height:260px;overflow:auto}
.q{margin:20px 0 10px;font-size:16px}
.row{display:flex;gap:10px;flex-wrap:wrap}
button{font:inherit;border:1px solid var(--line);background:var(--bg2);color:var(--fg);border-radius:10px;padding:10px 18px;cursor:pointer}
button.y{border-color:var(--ok);color:var(--ok)}button.n{border-color:var(--err);color:var(--err)}button:hover{filter:brightness(1.15)}
kbd{border:1px solid var(--line);border-radius:4px;padding:0 5px;font-size:12px;color:var(--fg3)}
.meta{color:var(--fg3);font-size:12.5px;margin-top:10px}
</style>
<main><h1>Would this have been useful to see when you opened the page?</h1><div class=sub id=sub></div><div class=bar><i id=bar style="width:0"></i></div><div id=app></div></main>
<script>
let S=null;
const $=(i)=>document.getElementById(i);
const esc=(s)=>String(s).replace(/[&<>"']/g,(c)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function load(){S=await (await fetch('/api/state')).json();draw();}
function draw(){
  $('sub').textContent=S.done+' of '+S.total+' labelled';$('bar').style.width=(S.total?100*S.done/S.total:0)+'%';
  if(!S.pair){$('app').innerHTML='<div class=card>All labelled. Run choose.js to pick the thresholds.</div>';return;}
  const p=S.pair,g=S.page;
  $('app').innerHTML='<div class=cols><div class=card><div class=k>The page you opened</div><div class=t>'+esc(g.title)+'</div><div class=u>'+esc(g.url)+'</div><div class=p>'+esc(g.text)+'</div>'+(g.from==='title'?'<div class=meta>Only its title is known.</div>':'')+'</div>'
  +'<div class=card><div class=k>'+esc(S.where)+'</div><div class=t>'+esc(p.title)+'</div><div class=u>'+esc(p.place||'')+'</div><div class=p>'+esc(p.passage)+'</div></div></div>'
  +'<div class=q>Useful to see when I open this page?</div><div class=row><button class=y onclick="ans(\\'useful\\')">Useful <kbd>U</kbd></button><button class=n onclick="ans(\\'not\\')">Not <kbd>N</kbd></button><button onclick="back()">Back <kbd>B</kbd></button><button onclick="skip()">Skip <kbd>S</kbd></button></div>';
}
async function ans(l){await fetch('/api/label',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:S.pair.id,label:l})});load();}
async function back(){await fetch('/api/back',{method:'POST'});load();}
async function skip(){await fetch('/api/skip',{method:'POST'});load();}
addEventListener('keydown',(e)=>{if(e.metaKey||e.ctrlKey||e.altKey)return;const k=e.key.toLowerCase();if(k==='u'||k==='arrowright')ans('useful');else if(k==='n'||k==='arrowleft')ans('not');else if(k==='b')back();else if(k==='s')skip();});
load();
</script>`;

const WHERE: Record<string, string> = { notes: 'A note of yours', docs: 'A document or saved page', wiki: 'A wiki article', highlights: 'A highlight of yours' };

export interface LabelServer {
  port: number;
  close: () => Promise<void>;
}

/** The labelling page for the pairs in `dir`, on 127.0.0.1. `skipped` pairs come back at the end. */
export function startLabelServer(dir: string, port = 8828): Promise<LabelServer> {
  const file = readPairs(dir);
  const order = orderOf(file);
  const pages = new Map(file.pages.map((p) => [p.id, p]));
  let labels: Labels = readLabels(dir);
  const skipped = new Set<string>();
  let last: string[] = [];

  const state = () => {
    const open = order.filter((p) => !labels[p.id]);
    const fresh = open.filter((p) => !skipped.has(p.id));
    const pair = fresh[0] ?? open[0];
    return { total: order.length, done: order.length - open.length, pair: pair ?? null, page: pair ? pages.get(pair.page) : null, where: pair ? (WHERE[pair.source] ?? pair.source) : '' };
  };
  const body = (req: http.IncomingMessage) =>
    new Promise<string>((resolve, reject) => {
      let s = '';
      req.on('data', (c) => ((s += c), s.length > 1e5 && reject(new Error('too big'))));
      req.on('end', () => resolve(s));
    });
  const send = (res: http.ServerResponse, code: number, type: string, text: string) => {
    res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
    res.end(text);
  };

  const server = http.createServer(async (req, res) => {
    try {
      // Only this computer's own page may ask.
      const host = (req.headers.host ?? '').replace(/:\d+$/, '');
      if (host !== '127.0.0.1' && host !== 'localhost') return send(res, 403, 'text/plain', 'forbidden');
      const url = req.url ?? '/';
      if (req.method === 'GET' && url === '/') return send(res, 200, 'text/html; charset=utf-8', PAGE);
      if (req.method === 'GET' && url === '/api/state') return send(res, 200, 'application/json', JSON.stringify(state()));
      if (req.method === 'POST' && url === '/api/label') {
        const b = JSON.parse((await body(req)) || '{}') as { id?: string; label?: Label };
        if (!b.id || (b.label !== 'useful' && b.label !== 'not') || !order.some((p) => p.id === b.id)) return send(res, 400, 'text/plain', 'bad');
        labels = { ...labels, [b.id]: b.label };
        writeLabels(dir, labels);
        last.push(b.id);
        return send(res, 200, 'application/json', '{}');
      }
      if (req.method === 'POST' && url === '/api/back') {
        const id = last.pop();
        if (id) {
          const { [id]: _gone, ...rest } = labels;
          labels = rest;
          writeLabels(dir, labels);
        }
        return send(res, 200, 'application/json', '{}');
      }
      if (req.method === 'POST' && url === '/api/skip') {
        const p = state().pair;
        if (p) skipped.add(p.id);
        return send(res, 200, 'application/json', '{}');
      }
      return send(res, 404, 'text/plain', 'not found');
    } catch (e) {
      return send(res, 500, 'text/plain', String((e as Error).message));
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve({ port: (server.address() as { port: number }).port, close: () => new Promise((r) => server.close(() => r())) }));
  });
}

async function main() {
  const args = process.argv.slice(2);
  const arg = (k: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined);
  const dir = assertOutside(arg('--out') ?? OUT);
  if (!fs.existsSync(dir)) throw new Error(`${dir} has no pairs.json: run pairs.js first`);
  const s = await startLabelServer(dir, Number(arg('--port') ?? 8828));
  console.log(`Labelling on http://127.0.0.1:${s.port}/  (Ctrl+C to stop; answers are saved as you go to ${dir}/labels.json)`);
}
if (process.argv[1] && /label\.(ts|js)$/.test(process.argv[1])) void main().catch((e) => (console.error(String(e.message ?? e)), process.exit(1)));
