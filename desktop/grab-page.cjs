// Download everything: the code that runs in a page of your own browsing, in an isolated world (the page's own scripts
// cannot see it or change what it does), and lists the files the page links to or shows. It only reads the page.
//
// What is listed: links to files (by their ending, or the `download` attribute: links to other pages are not files, and
// are never followed), pictures (what an <img> shows, and the largest of its srcset, and the sources of its <picture>),
// the pictures a lazy page has not loaded yet (data-src, data-srcset), video, audio and their sources, the page's
// og:image, and PDFs shown in the page (embed, object). Frames of the same origin are read too; a picture drawn on a
// canvas, a CSS background and a blob: or data: address are left out. Fragments are dropped, and an address is listed
// once. A picture says its size in pixels when the page knows it for that very file.
'use strict';

/** The file endings a link counts as a file for. shared/grabs.ts GRAB_EXTS has the same, by kind (server/browser/grab-test.ts holds them to each other). */
const FILE_EXTS = (
  'pdf jpg jpeg png gif webp avif bmp tif tiff svg ico heic heif jxl mp4 m4v webm mkv mov avi wmv flv mpg mpeg ogv 3gp ' +
  'mp3 m4a aac ogg oga opus wav flac aiff aif wma mid midi zip rar 7z tar gz tgz bz2 tbz2 xz txz zst ' +
  'doc docx docm dot dotx odt rtf txt md tex xls xlsx xlsm ods csv tsv ppt pptx pps ppsx odp pages numbers key epub mobi azw3 djvu ps ' +
  'exe msi dmg apk sh bat jar cmd com scr ps1 vbs pkg deb rpm appimage msix appx ' +
  'iso img bin torrent json xml yaml yml sql sqlite db parquet arrow npy npz h5 hdf5 pkl pt pth onnx safetensors gguf ipynb py bib ris srt vtt ass ics vcf gpx kml kmz stl obj glb gltf fbx 3mf step dxf dwg ttf otf woff woff2 psd ai eps xcf fits dat crx xpi'
).split(' ');

/** The most a scan lists: one more than a list takes (shared/grabs.ts GRAB_MOST), so it can say there are more. */
const MOST = 2001;

/**
 * The function that runs in the page. It must stand alone: only its arguments, nothing of this module.
 * `exts`: the file endings; `most`: it stops there (a count of 2 is all the right-click menu needs).
 */
function scanPage(exts, most) {
  const wanted = new Set(exts);
  const found = [];
  const seen = new Map();
  const web = (u) => u.protocol === 'http:' || u.protocol === 'https:';
  const full = (doc, raw) => {
    if (typeof raw !== 'string' || !raw.trim()) return null;
    try {
      const u = new URL(raw.trim(), doc.baseURI);
      if (!web(u) || u.href.length > 4000) return null;
      u.hash = '';
      return u;
    } catch {
      return null;
    }
  };
  const extOf = (u) => {
    let name = u.pathname.slice(u.pathname.lastIndexOf('/') + 1);
    try {
      name = decodeURIComponent(name);
    } catch {}
    const m = /\.([a-z0-9]{1,11})$/i.exec(name);
    return m ? m[1].toLowerCase() : '';
  };
  const add = (doc, raw, from, more) => {
    if (found.length >= most) return;
    const u = full(doc, raw);
    if (!u) return;
    const at = seen.get(u.href);
    if (at !== undefined) {
      const f = found[at];
      if (more && more.w && !f.w) Object.assign(f, { w: more.w, h: more.h });
      if (more && more.name && !f.name) f.name = more.name;
      return;
    }
    seen.set(u.href, found.length);
    found.push({ url: u.href, from, ...more });
  };
  /** The address of the largest entry of a srcset: by its width (w), else its density (x); null for none. Read as browsers read one: an address runs to a space (it may hold commas), and an entry ends at a comma after it. */
  const largest = (set) => {
    if (typeof set !== 'string') return null;
    let best = null;
    let i = 0;
    for (let n = 0; n < 200 && i < set.length; n++) {
      while (i < set.length && /[\s,]/.test(set[i])) i++;
      let j = i;
      while (j < set.length && !/\s/.test(set[j])) j++;
      let url = set.slice(i, j);
      let d = '';
      if (url.endsWith(',')) url = url.replace(/,+$/, '');
      else {
        let k = j;
        while (k < set.length && set[k] !== ',') k++;
        d = set.slice(j, k).trim();
        j = k;
      }
      i = j;
      const m = /^([\d.]+)([wx])/.exec(d);
      const rank = m ? Number(m[1]) : 1;
      if (url && (!best || rank > best.rank)) best = { url, rank };
    }
    return best ? best.url : null;
  };
  const fromSet = (doc, set, from) => {
    const best = largest(set);
    if (best) add(doc, best, from);
  };
  const isPicture = (el) => el.parentElement && el.parentElement.tagName === 'PICTURE';
  const read = (doc, depth) => {
    const all = doc.querySelectorAll('a[href], area[href], img, picture > source, video, audio, video > source, audio > source, embed[src], object[data], iframe, frame');
    for (const el of all) {
      if (found.length >= most) return;
      const tag = el.tagName.toUpperCase();
      if (tag === 'A' || tag === 'AREA') {
        const u = full(doc, el.getAttribute('href'));
        if (!u) continue;
        const download = el.hasAttribute('download');
        const ext = extOf(u);
        // "https://example.com" ends in .com as a program does: a bare site is a page.
        if (!download && (!wanted.has(ext) || (ext === 'com' && (u.pathname === '/' || u.pathname === '')))) continue;
        const name = download ? String(el.getAttribute('download') || '').trim().slice(0, 300) : '';
        add(doc, u.href, 'link', name ? { name } : download ? { download: true } : undefined);
      } else if (tag === 'IMG') {
        const sets = [el.getAttribute('srcset'), el.getAttribute('data-srcset')];
        // The natural size is the file's own only without a srcset (with one it is scaled by what was chosen).
        const own = !el.getAttribute('srcset') && !isPicture(el) && el.complete && el.naturalWidth > 1 ? { w: el.naturalWidth, h: el.naturalHeight } : undefined;
        add(doc, el.currentSrc || el.getAttribute('src'), 'img', own);
        for (const s of sets) fromSet(doc, s, 'img');
        add(doc, el.getAttribute('data-src'), 'img');
      } else if (tag === 'SOURCE') {
        const parent = el.parentElement ? el.parentElement.tagName.toUpperCase() : '';
        if (parent === 'PICTURE') {
          fromSet(doc, el.getAttribute('srcset'), 'img');
          fromSet(doc, el.getAttribute('data-srcset'), 'img');
        } else {
          const from = parent === 'AUDIO' ? 'audio' : 'video';
          add(doc, el.getAttribute('src'), from);
          add(doc, el.getAttribute('data-src'), from);
        }
      } else if (tag === 'VIDEO' || tag === 'AUDIO') {
        const from = tag === 'AUDIO' ? 'audio' : 'video';
        add(doc, el.getAttribute('src'), from);
        add(doc, el.currentSrc, from);
        add(doc, el.getAttribute('data-src'), from);
      } else if (tag === 'EMBED' || tag === 'OBJECT') {
        const raw = el.getAttribute(tag === 'EMBED' ? 'src' : 'data');
        const u = full(doc, raw);
        if (u && (extOf(u) === 'pdf' || String(el.getAttribute('type')).toLowerCase() === 'application/pdf')) add(doc, u.href, 'pdf');
      } else if (depth < 3) {
        let inner = null;
        try {
          inner = el.contentDocument;
        } catch {}
        if (inner && inner.documentElement) read(inner, depth + 1);
      }
    }
    for (const m of doc.querySelectorAll('meta[property="og:image"], meta[property="og:image:url"], meta[name="og:image"]')) add(doc, m.getAttribute('content'), 'img');
  };
  read(document, 0);
  return { url: location.href, title: document.title, found };
}

/** The scan as code to run in the page: { url, title, found: [{ url, from: 'link'|'img'|'video'|'audio'|'pdf', name?, download?, w?, h? }] }. */
const scanSource = (most = MOST) => `(${scanPage.toString()})(${JSON.stringify(FILE_EXTS)}, ${Math.max(1, Math.min(MOST, Math.floor(most) || MOST))})`;

module.exports = { scanSource, scanPage, FILE_EXTS, MOST };
