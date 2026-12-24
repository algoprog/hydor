// The pictures of the guide's Documents, images, videos and voice topic (docs/guide/09-documents-voice.md): the cards an agent
// hands documents over as, a document open in the file viewer, the image settings, a picture and a clip made in a session, what
// Keep asks, word suggestions (their answers come from the shot: the demo has no models), and voice (the browser's speech
// recognition and speech synthesis are stand-ins the shot puts in, since a headless Chromium has none).
import fs from 'node:fs';
import path from 'node:path';
import { suggestShot } from '../readme-shots.mjs';

export default ({ sleep, main, bottomOf, around, last, button, anyButton, cardWith, session, settingsShot, sessionPart }) => {
  /** A paragraph of a document (the document editor's model). */
  const para = (t, style) => ({ id: `p${Math.random().toString(36).slice(2, 10)}`, type: 'p', ...(style ? { style } : {}), runs: [{ t }] });
  // The summary the report session handed over, made once as a real Word file (the demo's own is only padding).
  let summaryMade = false;
  const realSummary = async (ctx) => {
    if (summaryMade) return {};
    const model = {
      v: 1,
      blocks: [
        para('Q3 report: one-page summary for the board', 'title'),
        para('Revenue', 'h1'),
        para('Revenue grew 14% to $4.2M, led by Europe (+22%), then Asia (+17%) and North America (+9%). Gross margin held at 61%.'),
        para('Regions', 'h1'),
        para('Europe added the most: three new enterprise customers and a strong summer in the retail channel. Asia grew on the back of two partner launches. North America grew more slowly as renewals slipped to Q4.'),
        para('Risks', 'h1'),
        para('Shipping costs rose for the second quarter in a row, and the Asia launch of the new plan is delayed to January.'),
      ],
    };
    const page = (await ctx.api('POST', '/api/pages', { kind: 'doc', title: 'Q3 report: one-page summary', model })).page;
    const docx = await ctx.api('GET', `/api/pages/${page.id}/export?format=docx`, undefined, { raw: true });
    fs.writeFileSync(path.join(ctx.sessions.report.cwd, 'Q3-summary.docx'), docx);
    await ctx.api('DELETE', `/api/pages/${page.id}`).catch(() => {});
    summaryMade = true;
    return {};
  };

  const card = (name) => cardWith(name, 'div[class*="rounded"]');
  const js = (expr) => `js:${expr}`;
  const popup = last('[role="menu"], [role="dialog"]');

  /** The grey word and the next one, answered to the page in place of the engine. */
  const suggestRoutes = (ctx, p, answer) =>
    p.route(/\/api\/suggest(\/warm)?(\?|$)/, async (req) => {
      if (req.method === 'GET' || req.url.includes('/warm')) {
        const real = await ctx.api('GET', '/api/suggest');
        return { json: { ...real, settings: { ...real.settings, enabled: true }, status: { ...real.status, state: 'ready', llm: { state: 'ready' }, model: { kind: 'personal', trainedAt: Date.now() - 20 * 3600_000, tokens: 184_000, languages: { eng_Latn: 0.96 } } } } };
      }
      if (req.method !== 'POST') return null;
      const text = JSON.parse(req.postData ?? '{}').text ?? '';
      const r = answer(text);
      return r ? { json: r } : { status: 204, body: '' };
    });

  /** Stand-ins for what a headless Chromium lacks: the speech recognition (it hears `heard`) and the speech synthesis (it speaks on, or ends at once when `quick`). */
  const speech = (o = {}) => `
    (() => {
      class SR {
        start() {
          setTimeout(() => this.onstart && this.onstart(), 30);
          ${o.heard ? `setTimeout(() => { const r = [[{ transcript: ${JSON.stringify(o.heard)} }]]; r[0].isFinal = false; this.onresult && this.onresult({ resultIndex: 0, results: r }); }, 200);` : ''}
        }
        stop() { setTimeout(() => this.onend && this.onend(), 20); }
        abort() {}
      }
      window.SpeechRecognition = SR;
      const synth = {
        speaking: false, pending: false, paused: false,
        speak(u) { this.speaking = true; setTimeout(() => u.onstart && u.onstart(), 20); ${o.quick ? `setTimeout(() => { this.speaking = false; u.onend && u.onend(); }, 60);` : ''} },
        cancel() { this.speaking = false; },
        pause() { this.paused = true; },
        resume() { this.paused = false; },
        getVoices() { return []; },
        addEventListener() {},
        removeEventListener() {},
      };
      Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
    })();`;


  /** A made picture or clip with its caption and Keep, as the pictures session shows them (not yet kept: the demo's kept copies are left out of what the page is told). */
  const mediaShot = (id, tag, o = {}) => ({
    id,
    height: 1000,
    async take(p, ctx) {
      const key = ctx.sessions.pictures.key;
      await p.route(/\/api\/media(\?|$)/, async (req) => {
        if (req.method !== 'GET') return null;
        const real = await ctx.api('GET', '/api/media');
        return { json: { ...real, items: (real.items ?? []).filter((i) => i.sessionKey !== key) } };
      });
      await ctx.go(session(ctx, 'pictures'), { settle: 2500 });
      const figure = `js:document.querySelector('${tag}').closest('.group')`;
      await p.eval(`document.querySelector('${tag}').closest('.group').scrollIntoView({ block: 'center' })`);
      await sleep(900);
      if (o.keep) await p.click(`js:[...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === 'Keep')[0]`, { wait: 900 });
      await p.park();
      await sleep(300);
      const f = await p.box(figure);
      const keep = await p.box(`js:[...document.querySelectorAll('button')].filter((b) => b.textContent.trim().startsWith('Keep'))[${tag === 'video' ? 1 : 0}]`);
      const menu = o.keep ? await p.box(popup) : null;
      const x0 = Math.max(0, f.x - 20);
      const x1 = Math.min(p.size.width, Math.max(keep.x + keep.width, menu ? menu.x + menu.width : 0) + 20);
      const y0 = Math.max(0, f.y - 10);
      const y1 = Math.min(p.size.height, Math.max(keep.y + keep.height + 8, f.y + f.height + 62, menu ? menu.y + menu.height : 0) + 8);
      return p.shot(ctx.file, { clip: { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } });
    },
  });

  return [
    // The two documents the report session handed over, as cards under its reply.
    {
      id: 'documents-voice-cards',
      height: 1000,
      setup: realSummary,
      async take(p, ctx) {
        await ctx.go(session(ctx, 'report'), { settle: 2500 });
        await p.park();
        await sleep(500);
        return p.shot(ctx.file, { clip: await around(p, [card('Q3-summary.docx'), card('revenue-by-region.xlsx')], 10) });
      },
    },
    // The Word summary open in the file viewer, over the conversation.
    {
      id: 'documents-voice-viewer',
      height: 900,
      setup: realSummary,
      async take(p, ctx) {
        await ctx.go(session(ctx, 'report'), { settle: 2500 });
        await p.click(`js:(() => { const c = ${card('Q3-summary.docx').slice(3)}; return [...c.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Open'); })()`, { wait: 3500 });
        await p.park();
        await sleep(800);
        return p.shot(ctx.file, { clip: await around(p, [last('[role="dialog"]')], 6) });
      },
    },
    // Settings → Capabilities → Images, video and audio, down to the picture tools.
    settingsShot('documents-voice-images', 'images', { height: 1100 }),
    // What the Lisbon pictures session made, under its reply: the picture, then the clip, then the menu Keep asks (their Kept state, which the demo has, is left out here).
    mediaShot('documents-voice-picture', 'img'),
    // Several pictures of one reply, in one card: the demo's other pictures, as if the session had made them after the tram.
    {
      id: 'documents-voice-pictures',
      height: 1000,
      setup: async (ctx) => {
        const dir = path.join(ctx.sessions.pictures.cwd, 'images');
        for (const f of ['belem', 'sintra', 'viewpoint', 'boat']) fs.copyFileSync(new URL(`../media/${f}.jpg`, import.meta.url), path.join(dir, `lisbon-${f}.jpg`));
        return {};
      },
      async take(p, ctx) {
        const more = [
          ['boat', '720×720', 'A small boat on the Tagus in the evening, calm water, bright flat illustration'],
          ['belem', '800×600', 'The Belém tower by the river on a clear morning, bright flat illustration'],
          ['sintra', '800×600', 'The colourful Pena Palace in Sintra above the trees, bright flat illustration'],
          ['viewpoint', '800×600', 'The roofs of Alfama and the red bridge from a viewpoint, two people looking out, bright flat illustration'],
        ];
        await p.route(/\/api\/sessions\/[^/?]+\/timeline\?/, async (req) => {
          const u = new URL(req.url);
          const page = await ctx.api('GET', u.pathname + u.search);
          const at = page.items.findIndex((i) => i.kind === 'tool' && /generate_image$/.test(i.tool.name));
          if (at < 0) return { json: page };
          const first = page.items[at];
          const made = more.map(([f, size, prompt]) => ({
            ...first,
            id: `${first.id}-${f}`,
            tool: { ...first.tool, input: { ...first.tool.input, prompt }, output: `Made an image with recraft/recraft-v4.1-flash ($0.007), 4:3:\n${path.join(ctx.sessions.pictures.cwd, 'images', `lisbon-${f}.jpg`)} (${size}, 90 KB)` },
          }));
          return { json: { ...page, items: [...page.items.slice(0, at + 1), ...made, ...page.items.slice(at + 1)] } };
        });
        await p.route(/\/api\/media(\?|$)/, async (req) => (req.method === 'GET' ? { json: { ...(await ctx.api('GET', '/api/media')), items: [] } } : null));
        await ctx.go(session(ctx, 'pictures'), { settle: 2500 });
        const card = `document.querySelector('section[aria-label="Pictures"]')`;
        await p.eval(`${card}.scrollIntoView({ block: 'center' })`);
        await sleep(900);
        await p.park();
        await sleep(300);
        return p.shot(ctx.file, { clip: await around(p, [`js:${card}`], 5) });
      },
    },
    mediaShot('documents-voice-video', 'video'),
    mediaShot('documents-voice-keep', 'img', { keep: true }),
    // Word suggestions: the grey rest of the word and the next one in the message box, as the README shows them.
    suggestShot('documents-voice-suggest'),
    {
      id: 'documents-voice-typo',
      async take(p, ctx) {
        await suggestRoutes(ctx, p, (text) => (text.endsWith('recieve') ? { word: '', next: '', conf: 0.2, confNext: 0, show: false, showNext: false, plan: 'mix', lang: 'eng_Latn', ms: 12, fix: { back: 7, typed: 'recieve', word: 'receive', conf: 0.96 } } : null));
        await p.viewport(416, 800, { scale: 1600 / 416 });
        await ctx.go(session(ctx, 'ebike'), { settle: 2500 });
        await p.click('textarea');
        await p.type('Thanks, I should recieve');
        await sleep(1500);
        await p.park();
        const box = await p.box('textarea');
        const bottom = Math.min(p.size.height, Math.round(box.y + box.height + 64));
        return p.shot(ctx.file, { clip: { x: 0, y: bottom - 260, width: 416, height: 260 } });
      },
    },
    {
      id: 'documents-voice-suggest-settings',
      height: 1000,
      async take(p, ctx) {
        await suggestRoutes(ctx, p, () => null);
        await ctx.go('/settings?s=suggest', { settle: 2000 });
        await p.park();
        await sleep(400);
        return p.shot(ctx.file, { clip: await main(p, 1000) });
      },
    },
    // Dictation: the panel above the message box while a made-up speech recognition hears words.
    {
      id: 'documents-voice-dictate',
      height: 800,
      async take(p, ctx) {
        await p.initScript(speech({ heard: 'Plan a four day trip to Lisbon in May, two adults, and keep the hotels mid-range' }));
        await ctx.go('/', { settle: 1800 });
        await p.click('[aria-label="Dictate"]', { wait: 1500 });
        await p.park();
        await sleep(400);
        const c = await p.box('[data-tour="composer"]');
        return p.shot(ctx.file, { clip: { x: Math.max(0, c.x - 24), y: Math.max(0, c.y - 140), width: Math.min(p.size.width, c.width + 48), height: c.height + 140 + 24 } });
      },
    },
    settingsShot('documents-voice-voice-settings', 'voice', { height: 900, until: js('[...document.querySelectorAll("button")].find((b) => b.textContent.includes("Play a sample"))') }),
    // A reply being read aloud: the bar above the message box.
    {
      id: 'documents-voice-readaloud',
      height: 800,
      async take(p, ctx) {
        await p.initScript(speech());
        await ctx.go(session(ctx, 'ebike'), { settle: 2500 });
        await p.eval(`document.querySelector('[aria-label="Read aloud"]')?.click()`);
        await p.waitFor(`document.body.textContent.includes('Reading aloud')`, { what: 'the reading bar' });
        await p.park();
        await sleep(400);
        const bar = `js:[...document.querySelectorAll('[role="status"]')].find((e) => e.textContent.includes('Reading aloud'))`;
        return p.shot(ctx.file, { clip: await around(p, [bar, '[data-tour="composer"]'], 24) });
      },
    },
    // Hands-free: the full-screen mode, listening.
    {
      id: 'documents-voice-handsfree',
      height: 800,
      async take(p, ctx) {
        await p.initScript(speech({ quick: true }));
        await ctx.go(session(ctx, 'ebike'), { settle: 2500 });
        await p.click('[aria-label="Hands-free"]', { wait: 2500 });
        await p.park();
        await sleep(600);
        return p.shot(ctx.file);
      },
    },
  ];
};
