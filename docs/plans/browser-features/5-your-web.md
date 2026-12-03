# Browser features, part 5: Your web, your way

*One part of the [browser features plan](README.md), which has the principles, the shared parts, the order of work and the open questions.*

Three features let the person change how the web looks and what it shows, in the Browser page of the desktop app, without an extension
and without a program to write. **Change this site…** turns a sentence, or a click on a part of a page, into a small change to that
site, kept for every visit. **Clean search results** hides the sites the person never wants to see in a search, moves trusted ones up, and
hides the AI box and the sponsored results. **Image tools** read the text in a picture, translate it, take its background out and make
it larger, from the right-click menu on the picture. The first two share the machinery of the next section. All three keep the Browser's
rules: nothing here is given to agents, nothing runs in a private tab, a model sees something only when the person presses a button that
says what goes where, and what can be done on the computer is done there.

## Shared: site tweaks

*The part that puts a small, checked change into a page before it draws, for one site or one address pattern.*

**What a tweak is.** A row in a new table `browser_tweaks` of the app's database (`server/browser/tweaks.ts`, kept as `browser_highlights` is): `id`, `name`, `source` (`words`, `picker`, `serp`), `matches` (address patterns), `words` (what the person
asked, kept so it can be written again), `rules` (JSON), `enabled`, `health` (below), `createdAt`, `changedAt`. A pattern is a match pattern
as extensions write them: `https://www.youtube.com/*`, `https://*.example.com/shorts/*`; `*` stands for any text. Rules are a fixed
list of four kinds, and nothing else:

- `css`: a style sheet, checked (below). `hide` is the same with a list of selectors, which keeps the count of what each selector matched.
- `redirect`: `{ from, to }` as patterns with named parts, such as `https://www.youtube.com/shorts/:id` → `https://www.youtube.com/watch?v=:id`.
  `to` must be on the same site as `from`, and the compiler refuses a `to` that another rule of the tweak would send on again.
- `click`: `{ selector, text?, times }`: press a button or an in-page link when it appears (a **Show more**). Only an element that is a
  button or a link without a form around it, not a submit, and whose words do not look like sending, posting, buying or deleting (the
  test `server/browser/outline.ts` already makes for `consequential` and `payment`). At most three presses a page load, never after the
  person has typed in the page.
- No script rule exists. A tweak cannot read the page, call out, or send anything.

**The style sheet check** (`server/browser/tweaks.ts`, a unit test lists the forms): no `@import`, `@font-face`, `@namespace`, no function that
fetches (`url()` except `data:image/…`, `image-set()`, `src()`, `cross-fade()`), no `expression`, `behavior` or `-moz-binding`, at most 20 KB, at
most 200 selectors, and a selector that matches `html` or `body` alone is refused. Without a fetching function, a style sheet cannot send what it
reads out of the page, which is how a hostile one would try.

**How it gets into a frame before the page draws.** As the blocker's does (`desktop/adblock-preload.cjs`, `adblock.cjs`). A second frame
preload, `desktop/tweaks-preload.cjs`, is registered on the browsing session (`persist:hydor-browsing`) and on each private context's session, as the blocker's is. It asks the main
process synchronously (`ipcRenderer.sendSync('hydor:tweaks-frame')`) for its frame's answer, and puts the style sheet in with
`webFrame.insertCSS(…, { cssOrigin: 'user' })` at document start, as the blocker does for its cosmetic filters (the page's
Content-Security-Policy does not apply to it). The main process answers from an index it keeps in memory (host → compiled tweaks),
which the window's page sends when the app starts and when a tweak changes, the way it sends the blocker its settings
(`hydor:browser-prefs`, `desktop/browser.cjs`). A host with no tweak is a map miss that costs nothing. The answer is `{ off: true }` for an agent's
tab, which shares the same partition (the test `forExtensions` makes in `desktop/browser.cjs`, less its private-tab clause); a private tab
gets the person's tweaks, as it gets the blocker's filters, and reports nothing. Redirects run in the main process on `will-navigate` and `did-redirect-navigation`, and on
`did-navigate-in-page`, whose `isSameDocument` flag covers pages that change address without loading (pushState) [Electron's `webContents` events](https://www.electronjs.org/docs/latest/api/web-contents).
The blocker owns the session's `webRequest.onBeforeRequest` hook, which Electron gives to one listener, so tweaks do not use it.

**What the tab reports.** After the page has loaded and settled (a second after its last change), the preload of a tab that is not private sends the main process, for each
tweak that ran, a count of what each rule matched (numbers only, no address, no text). The main process keeps the last eight counts per rule and
sends them to the server in a batch, `POST /api/browser/browsing/tweaks/health`. This is what the Keep step and the stale mark use.

**How it is switched on and off.** Three levels: a switch for each tweak (in the padlock popover and in **Browser settings → Site tweaks**), **Tweaks on
this site** (the popover, one switch for all of that site's tweaks), and **Run site tweaks** (Browser settings, on at first, off also stops the
preload from asking). **Dark pages on this site** in the same popover is the model for the layout. Routes are under `/api/browser/browsing/tweaks`, which the
guard (`server/guide/api.ts`) already refuses to agents; the app guide's topic and `docs/guide/90-api.md` list them.

## Change any site in words

*Say what you want changed on a site, or click what to hide; it applies at once and stays. Replaces [Tampermonkey](https://www.tampermonkey.net/), [Stylus](https://github.com/openstyles/stylus) and the page-editing Boosts of Arc, which its maker has stopped developing ([report](https://news.filehippo.com/2025/05/may-31-tech-news-roundup/)).*

**How you use it.** Click the padlock, then **Change this site…**. The column beside the page opens with a box ("What should change on youtube.com?") and a
button **Pick what to hide**. Type, for example, "hide Shorts and recommendations", "bigger text on Gmail" or "always show full dates", and press
**Make the change**. The button's line says what goes where: "Sends a map of this page (about 4 KB, no page text) to <helper model name>"; **Show what is sent**
opens the map. In a few seconds the change shows on the page, and the column lists it in words ("Hides 3 parts: the Shorts shelf, the sidebar, the end-of-video
suggestions"; **Show the code** shows the rules). **Keep** saves it; **Undo** takes it off and leaves the words in the box. **Pick what to hide**
dims the page and rings the part under the pointer; a click picks it (the page does not get the click), ↑ and ↓ or the arrow keys widen and narrow what is picked,
Enter confirms and Esc leaves. A picked part becomes a hide rule at once without a model, since nothing needs one; with words typed as well, the pick goes to the
model as the part to act on. Kept tweaks are listed in the padlock popover, each with a switch and a ⋯ (**Change the words**, **Write it again**, **Delete**). A tweak
whose rules have stopped matching is marked **Stopped matching**, with **Write it again**.

**How it works.**
1. The window's page asks the main process for the page map (`desktopBrowser.pageMap(target)`, new). The main process runs a script in an isolated world of the tab, as
   `highlightAt` does in `desktop/browser.cjs`, which the page's own scripts cannot see.
2. The map (at most 6 KB): the page's host and path shape; its landmarks and main regions (`header`, `nav`, `main`, `aside`, `footer`, and elements with a
   role) with tag, id, classes (a class that looks generated, like `css-1x2y3z` or a hash, is marked unstable), role, the fraction of the screen it covers
   and how many children it has; the 12 most frequent link path shapes with ids masked (`/shorts/:id`; no query, no host but the page's);
   the headings' levels without their words, a landmark's label cut to 40 characters, a button's label cut to 40 only when it
   is not one of a repeated row; the picked element with its ancestors. Never the page's text, a field's value or an address with a query. Repeated rows (mail
   lists, feeds) give their shape and count, not their words.
3. `POST /api/browser/browsing/tweaks/write` `{ url, words, map, picked? }` → `{ draft, calls }`. `server/browser/tweaks-write.ts` calls the helper model
   (`helper()` in `server/helper.ts`) with a system prompt that gives the four rule kinds and the style sheet limits, and asks for JSON. The server parses it,
   runs the style sheet check, and drops what fails. One call; a second (with `strong: true`) only when the tab then reports that no rule matched anything,
   which the window reports back as part of the same press. At most two calls per press.
4. The window's page hands the draft to the main process, which applies it to this tab as a trial (`insertCSS`, kept as a key for `removeInsertedCSS`) and
   returns the match counts and the largest share of the page a rule hid. A rule that hides more than 60% of the page's area is refused with a line saying so.
5. **Keep** sends `POST /api/browser/browsing/tweaks` (the draft); **Undo** removes the inserted sheet. The index goes to the main process, and the next page load of
   the site runs it from the preload.
6. A tweak is **mended** by the same path: `POST /api/browser/browsing/tweaks/:id/rewrite` `{ map }` writes it again from the words first given and the page as it is,
   and the result is a draft to **Keep** or **Undo**, shown beside the old rules.

**Privacy and cost.** The map above and the person's words go to the helper model, only after the press. On Automatic that is Claude Haiku online
(`server/helper.ts`); a model on this computer keeps all of it here, and the button's line says which. One to two calls per press, about 2–4 K tokens in
and under 1 K out; **Pick what to hide** alone costs none. Nothing is sent when a tweak runs or when a page is visited. Storage: a row of a few KB per tweak.
Nothing is written to memory or to a session. Agents are refused the routes. Private tabs: tweaks already kept apply there, as the blocker's filters do; **Change this site…** is absent, no page map is made and nothing is reported.
A site where the person is signed in (Gmail, a bank) is treated like any other; the map carries no text, which is why "bigger text on Gmail" works from structure alone.

**Hard parts.**
- *A written change may break a page.* The trial is on one tab, **Undo** is always in the column, the popover has **Tweaks on this site**, and a rule that hides most of the page
  is refused before the person sees it. Style sheets cannot run code, so the worst result is an ugly page.
- *Class names change with every site release, and many are generated.* The map marks unstable classes, the prompt prefers roles, labels, ids and structure, and the stale mark
  with **Write it again** is the repair. Without this the feature is a toy; with it, a tweak costs a model call only when a site changes.
- *A model call on a visit would break the rule that models run on a press.* So "mended when the site changes" has two steps. The mark is local: a rule that matched on at
  least three of its last eight visits and matched nothing on the last three is marked, in the popover only. The new call happens on **Write it again**, or
  on the next visit when the person has turned on **Write tweaks again by themselves** (Browser settings → Site tweaks, off at first, with the same line about what is sent). The
  result then waits as a draft for **Keep**; the old tweak stays on until then.
- *Fixed rule kinds limit what can be asked.* That is the choice for the first version: "hide Shorts" and "bigger text" fit; "add a download button" does not, and the model says so.

**First version.** Hide and restyle rules only; words and **Pick what to hide**; trial, **Keep**, **Undo**; the list and switches in the popover and in Browser settings;
the stale mark and manual **Write it again**; no redirect or click rules yet (the schema has them, the compiler refuses them). Later: redirect and click rules (the
YouTube Shorts example), the by-themselves rewrite, a tweak shared as a file (the JSON, which the person reads before **Add**), and scripts, only after an explicit OK per
tweak with the code shown. Scripts are the part of Tampermonkey that goes wrong: an OCR extension with about 70,000 users was bought and made to steal crypto wallet secrets
([Socket](https://socket.dev/blog/chrome-edge-extension-wallet-drainer)); tweaks that cannot read or send keep that risk out.

**Done when.**
- A fixture set of 12 saved pages (six layouts, home and article pages) and 20 requests: the first-try draft hides what was meant in at least 80% of requests and 90% after the second call, measured by
  `scripts/tweaks-eval.mjs` against the helper model in use (not part of `npm test`; its numbers are recorded with the change).
- `desktop/scripts/tweaks-check.cjs` (beside `browser-ipc-check.cjs`): a hidden element is `display: none` before the page's first inline script runs, in the main frame and in a cross-site iframe;
  an agent's tab in the browsing profile and a host with no tweak get `{ off: true }`, and a private tab gets its tweaks and sends no counts; a redirect rule fires on a pushState change.
- Median answer time of `hydor:tweaks-frame` for a host with no tweak is under 1 ms.
- Script tests: `server/browser/tweaks-test.ts` (rule schema, the 15 refused style sheet forms, pattern matching, the compile of `:id` parts, the health window and the stale rule,
  routes refused to agents, no row written for a private tab) and `server/browser/tweaks-write-test.ts` (the map's size cap and what it never holds, with a fake helper).

**Size.** L: the preload and index, the map, the writer with its checks, the picker, the column and the popover, and the stale mark.

## Clean search results

*Never see a site in search again, see trusted sites first, and leave out the AI box and the sponsored results. Replaces uBlacklist ([extension](https://chrome.google.com/webstore/detail/ublacklist/pncfbmialoiaghdehhbnbhkkgmjanfhe/)).*

**How you use it.** On a results page of Google, Bing, DuckDuckGo, Brave, Ecosia, Startpage or another engine the app has a layout for, right-click a result's link: **Never show this site** or
**Show this site first**; a short note at the foot says which site and has **Undo**. A chip in the address bar says **3 hidden**; pressing it shows them
dimmed in place until the page is left. Trusted results carry a small mark and move up within their results. **Browser settings → Search** gets a **Search results** part: **Hide AI overviews**, **Hide sponsored results**,
**Leave blocked sites out of agents' web searches**, **Leave blocked sites out of the address bar's suggestions** (**Hide sponsored results** on at first, since the blocker does the same; the other three off until the person turns them on), the lists **Never show** and
**Show first** (add a site, remove one, **Import** and **Export** as text, one site per line, where a uBlacklist match pattern such as `*://*.example.com/*` is read as its site), and each engine's layout with its
version and **Update now**. Nothing is added to the bar or to the ⋯ menu.

**How it works.**
1. *Layouts.* One JSON file per engine in `catalog/search-layouts/` (added and fixed by pull request and checked by `scripts/check-catalog.mjs`, as `catalog/connections/` is), shipped in the app and fetched again as the blocker's lists are, by `desktop/adblock-lists.cjs` (it knows nothing of Electron, honours `Expires` and ETag, keeps the last good copy). Each file:
   `{ engine, version, pages: [{ matches, results: [{ root, url, unwrap?, title? }], ai: [selectors], sponsored: [selectors] }] }`. It is the same idea as uBlacklist's per-engine SERPINFO files, each a file that says how to locate the results of one engine's page
   ([SERPINFO](https://ublacklist.github.io/docs/serpinfo)); ours is a subset of its commands (`selector`, `upward`, `attribute`), so a SERPINFO file whose commands fit can be read too, later. `unwrap` says how an
   engine's redirect link carries the real address (which parameter, which encoding), checked per engine when its layout is written.
2. *Rules.* New table `browser_serp_sites` (`site`, `mode` `never|first`, `at`) and settings in `browsing.ts` prefs. `GET/PUT /api/browser/browsing/serp`, `POST /api/browser/browsing/serp/sites`, `DELETE …/serp/sites/:site`,
   `GET …/serp/layouts`, `POST …/serp/layouts/update`. A site blocks its subdomains; a more specific entry (`first` for `docs.example.com`) wins over a general one.
3. *In the frame.* The same preload and index as tweaks (`source: 'serp'`). For a frame whose address matches a layout's page, the answer holds the layout, the two lists and the switches (lists are capped at 5,000 sites). From document start a MutationObserver
   reads each result as it is added, takes its real address, and hides it (a `data-hydor-serp` attribute and a style sheet; the observer runs before the next paint, so a blocked result is not seen); `ai` and `sponsored` selectors are hidden the same way. A trusted
   result is marked, and moved up only when all the results share one parent; otherwise it is only marked.
4. *Right-click.* `menuTemplate` in `desktop/browser.cjs` asks the tab, in an isolated world and at the click, for the result the link belongs to and its real address (the one `unwrap` finds, not the engine's redirect), and adds the two items. The page's host is checked against the layouts first, so
   other pages pay nothing.
5. *Agents' searches* (`server/search/`). When **Leave blocked sites out of agents' web searches** is on, `SearchService` drops results whose host is on **Never show** after the provider answers and asks the provider for a few more results to fill the count. It
   does not put the list into the query as `-site:` terms: 500 sites do not fit a query, and the provider would learn the person's list. The agent sees only "3 results left out because of sites you chose to leave out", never the names, and `GET /api/search/settings`, which agents can read, never has the list or the switch.
6. *Address bar.* `suggest()` in `server/browser/history.ts` leaves out history pages of a blocked site when the switch is on. Bookmarks stay.
7. *Google's AI box.* With **Hide AI overviews** on, searches the address bar sends to Google carry `&udm=14`, Google's **Web** filter, which shows the plain results without the AI Overview
   ([Ars Technica](https://arstechnica.com/gadgets/2024/05/google-searchs-udm14-trick-lets-you-kill-ai-search-for-good/)); Google's own help says the feature itself cannot be turned off and points to the same filter
   ([Google Search Help](https://support.google.com/websearch/answer/13572151?co=GENIE.Platform=Android&hl=en)). The page still shows ads on that filter, so the sponsored selectors stay. Searches typed on the engine's own page and other engines use the layout's `ai` selectors. Where an engine has an
   account setting, such as DuckDuckGo's **Search Assist** set to **Never** ([DuckDuckGo help](https://duckduckgo.com/duckduckgo-help-pages/ai-features/opting-out-of-ai)), the Browser does not change it: the person is told in the setting's line that it exists.

**Privacy and cost.** No model call and nothing leaves the computer: the lists and layouts are on it, and the layout file is fetched from the repository like the blocker's lists (no query, no list of the person's, in the request). With the agents' option on, the list is read inside the server and never given to
agents or providers. Storage: a few KB for the layouts, a row per site. **Private tabs:** the lists apply there as in other tabs, as the blocker's filters do (nothing is read from the page or recorded); the two menu items are absent, since adding a site would record it. Nothing goes to memory.

**Hard parts.**
- *Engines change their pages often.* The layout is a file updated without a new app, and the tab reports, with the tweaks' counts, a page that matched a layout's address but found no result roots. Browser settings shows that engine as **May be out of date** with **Update now**;
  results then show unfiltered, never half-hidden. Without the report, the first notice would be the person's own eyes.
- *The blocker already hides sponsored boxes.* **Hide sponsored results** works from the layout, so it also covers a site where the person allowed ads or has the blocker off; with the blocker on the two agree and the switch costs nothing. If this proves redundant in measurement, the switch is removed rather than kept.
- *Moving results can break the page's own scripts.* Reordering is only done among siblings that are all results; otherwise a mark only. Hiding is by style, never by removing nodes, so a page's script that reads its results still finds them.
- *A blocked list taken from elsewhere may be long.* The cap is 5,000 sites in the frame's answer; a larger import is refused with the number.

**First version.** Google, Bing, DuckDuckGo, Brave, Ecosia and Startpage layouts for the web results page; **Never show** and **Show first** from the menu, the two lists with import and export, **Hide AI overviews** and **Hide sponsored results**, the **N hidden** chip. Later: image and news
results pages, the agents' option and the address bar option if they are not ready (they are small and may ship with it), subscriptions to public lists like uBlacklist's, reading SERPINFO files, layouts for more engines.

**Done when.**
- For each engine, a saved results page in `server/browser/fixtures/serp/` (web, and one with an AI box and ads where the engine has them): the layout finds every result root, and `ai` and `sponsored` match at least one element each where the page has one.
- `desktop/scripts/tweaks-check.cjs` (shared): a blocked site's result is hidden before the first paint of its row; a trusted one is moved up only when its siblings are all results; a private tab is filtered too and reports nothing; the two menu items are in the menu on a result and not off a layout's page.
- Script tests: `server/browser/serp-test.ts` (subdomain and specificity rules, import of match patterns, the layout check against the fixtures, `unwrap` for each engine, cap), `server/search/tests/` (results dropped after a provider answers, overfetch fills `k`, the answer names no site, `GET /api/search/settings` shows nothing of the list), and a history test (blocked hosts out of `suggest()`).
- Frame answer time for a results page under 3 ms median, and nothing added to a page that is not a results page.

**Size.** M: six layouts and their upkeep take most of it; the preload part shares tweaks'.

## Image tools on right-click

*On a picture: copy its text, translate it, take its background out, make it larger, on this computer. Replaces the OCR and image-editing extensions, and the round trip to another app.*

**How you use it.** Right-click a picture on a page: after **Save image to a project** and **Ask about this image** come **Copy text in image**, **Translate text in image**, **Remove background** and **Make larger**.
A small picture or one with no readable text skips the ones that cannot apply (no **Make larger** past 4,096 pixels a side). The column beside the page opens with the original, a line of what is happening ("Reading text…", "Taking the background out…"), then the
result: for text, the words with **Copy** (and, for translate, the translation under them, **Translate into** the person's language, **Language** set to Auto); for the others, the new picture with **Copy**, **Save to a project** and **Download**. **Save to a project** goes to the
project **Save** uses (`web/src/features/browser/SaveButton.tsx`), with the page as the source, as **Save image to a project** does. If the picture tools are not set up, the column says so in place of the result: "Setting up the picture tools downloads about 145 MB once" with **Set up**; for text it also offers **Read it with <the model that sees
images>** when the helper model can see images (`seeingModel` in `server/helper.ts`), saying the picture is sent to it. When none can, it says what to set up. Private tabs do not show the four items.

**How it works.**
1. *Reading the picture.* The menu items call `pictureFile` in `desktop/browser.cjs`, which reads the picture with the tab's own session (its sign-ins and the page as Referer, up to 50 MB, blob: and data: addresses too) and writes it in a folder of its own under the temp folder with a short keep time, as the **Ask about this image** path does with its own folder (`pictureDir('ask')`; the new one is `tool`). The command `{ cmd: 'image-tool', tool, path, name, url }` goes to the window.
2. *Routes* (all under `/api/browser/browsing/image/`, refused to agents; each accepts a `path` only inside that temp folder, checked by real path): `text` `{ path, lang? }` → `{ text, lines: [{ text, box, conf }], lang, model, ms }`; `cutout` `{ path }` and `upscale` `{ path, scale: 2|4 }` → `{ path, w, h }` of a PNG written beside the original; `state` → what is set up and downloaded.
   Cutout and upscale call `cutoutPicture` and `upscalePicture` (`server/images/cutout.ts`, `upscale.ts`) with the local tools only: no fall back to an image model through OpenRouter, which `how: 'auto'` allows for the editors. Translation reuses `POST /api/browser/browsing/translate` `{ text, to }` (`server/browser/translate.ts`) with the lines joined by newlines, so it goes through the helper model as page translation does, on a press.
3. *Text.* A new `ocr` op in `server/images/picture_worker.py` (beside `cutout`, `erase`, `upscale`; same JSON lines, same file hand-over, same device and idle rules), and `server/images/ocr.ts` for the server side. Two ONNX models, text detection and text recognition, from PaddleOCR's PP-OCR family, which RapidOCR runs with ONNX Runtime
   ([RapidOCR](https://github.com/RapidAI/RapidOCR), [its model list](https://rapidai.github.io/RapidOCRDocs/main/model_list/)). Hydor does not take the `rapidocr` package, which brings PyYAML, omegaconf, requests and its own model download; the worker runs the models itself and takes the two things detection needs, `opencv-python-headless`
   (a 26 MB wheel on Apple silicon, 48 MB on Windows, 58–64 MB on Linux x86-64) and `pyclipper` (1 MB), installed into the same private environment the first time text is wanted, not with the rest ([OpenCV wheels](https://pypi.org/project/opencv-python-headless/), [pyclipper](https://pypi.org/project/pyclipper/); sizes read from PyPI's file list).
4. *Which model.* PP-OCRv6 (June 2026) has three tiers, tiny, small and medium, of 1.5M, 7.7M and 34.5M parameters; one family covers Chinese, English, Japanese and 46 Latin-script languages ([PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR), [paper](https://arxiv.org/abs/2606.13108)). Its tiny files are about 6 MB together (detection 1.7 MB, recognition 4.4 MB in
   Paddle's format, [tiny det](https://huggingface.co/PaddlePaddle/PP-OCRv6_tiny_det), [tiny rec](https://huggingface.co/PaddlePaddle/PP-OCRv6_tiny_rec)); a port's own notes give about 30 MB for small and 139 MB for medium ([ppu-paddle-ocr](https://github.com/PT-Perkasa-Pilar-Utama/ppu-paddle-ocr)). The v6 family has no Greek, Cyrillic, Arabic, Thai, Korean or Indic recognizers; for those PP-OCRv5
   has one per script (Greek: 7.7 MB in Paddle's format, [el rec](https://huggingface.co/PaddlePaddle/el_PP-OCRv5_mobile_rec), and PaddleOCR reports 89.28% accuracy for it; the other scripts' sizes are not measured here, and the plan assumes the same order) next to the 4.7 MB v5 detector ([v5 det](https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_det)). **Proposal:** v6 **small** as the default (about 30 MB), v6 medium as an option in Settings → Images, video and audio (**Better text reading**, 139 MB), and the v5 script recognizers each downloaded the first time that script is needed.
   The ONNX files are made from PaddlePaddle's own releases and kept in a Hugging Face repository of Hydor's own, each pinned by SHA-256 as the other picture models are (`HF()` in `server/images/local.ts`), because the converted copies RapidOCR hosts are on ModelScope ([model list](https://rapidai.github.io/RapidOCRDocs/main/model_list/)), a different service from the one the other picture models come from, and a pinned copy of our own cannot change under the app.
5. *Auto language.* Detection runs once; recognition runs with the v6 model; if the mean confidence is under 0.6 and the page's language (`detectLanguage`, `server/browser/langdetect.ts`) or the app's is in another script, it runs again with that script's recognizer. **Language** in the column re-runs it with a chosen one: local and quick.
6. *Copy* in the column uses the renderer's clipboard, as the screenshot copy does (`desktop/browser.cjs` writes a PNG with a `ClipboardItem`); text is plain, lines kept in reading order, columns grouped by position.

**Privacy and cost.** Everything but translation stays on the computer: the picture is read into a temp file, worked on by the local worker, and the files are deleted when the column closes or after ten minutes. Translation sends the recognised text, not the picture, to the helper model
after the press; the line under **Translate** says which model. **Read it with <model>** sends the picture itself, only after its own press and only to a model marked as seeing images. No model call otherwise. Download: nothing until used; then about 145 MB for the picture tools (existing), 26–64 MB of OCR Python packages and 30 MB of models on the first text use,
about 8 MB more (estimated from the Greek one) for each non-Latin script. Memory: a model loads on use and goes after the worker's idle minutes, as the other tools do. Agents never reach the routes.

**Hard parts.**
- *Quality is not a number we have measured.* The figures above are the makers' own (PP-OCRv6 medium is reported at 83.2% recognition accuracy on their benchmark), on their data. Before shipping, a set of 40 pictures (screenshots, memes with text, signs, product photos, in English, Greek, Cyrillic, Japanese) decides the default tier, with the targets below. If small reads badly, the default moves to medium or the column says "low confidence" and offers **Try a stronger reading**.
- *Install size.* OpenCV is the largest part. It is installed on first text use, with a progress line, and the setting **Better text reading** carries its own size. A numpy-only box finder is a later option if the OpenCV wheel proves a problem on a platform.
- *Reading a picture from a signed-in page.* The picture is read in the main process with the tab's session, only for the picture right-clicked, then handled locally. That is why the extension story does not apply: no code on the page, no network from the tool but the translation call.
- *Text in photos at an angle, vertical, or in layers (comics).* The first version reads horizontal and small-tilt text; a note appears when confidence is low. Layout and tables are not in the first version.

**First version.** **Copy text in image** and **Translate text in image** with v6 small and Auto language plus the Greek, Cyrillic, Arabic and Korean recognizers; **Remove background** and **Make larger** on the existing local tools; the column with **Copy**, **Save to a project**, **Download**; the set-up line and the helper-with-vision offer. Later: the translated words drawn over the picture, other scripts, a table or layout read, a Settings choice of tier, the text overlaid as a selectable layer on the page.

**Done when.**
- On the 40-picture set (kept as files with their text in `server/images/fixtures/ocr/`, kept out of any tuning): character error rate of at most 5% on screenshots in English and Greek, at most 15% on photos, and at most 20% on Cyrillic and Japanese; measured by `scripts/ocr-eval.mjs`, which prints the table. A tier that misses is not the default.
- Time: a 1,600 × 1,000 screenshot is read in under 3 seconds on a laptop CPU after the model is loaded, and the first run, with downloads, shows a progress line throughout.
- The four items are in the menu on a picture in a normal tab and not in a private one; the picture of a signed-in page is read with the tab's session (a test with a fake server that answers 403 without the cookie); an unset-up computer gets the set-up line, not an error.
- Script tests: `server/images/ocr-test.ts` (worker op with a tiny fixture model, language choice, size and path checks, files removed), `server/browser/image-tools-test.ts` (routes refused to agents, `path` only inside the temp folder, translate goes through the helper with a fake one), and the desktop check of the menu's items beside `browser-ipc-check.cjs`.

**Size.** M: the worker op and its first-use install, the models and their mirror, the column and the menu, and the 40-picture set.
