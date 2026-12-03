# Browser features, part 2: Watching, shopping and files

*One part of the [browser features plan](README.md), which has the principles, the shared parts, the order of work and the open questions.*

Four features for the Browser page that ask the web a question for you, or collect what a page holds: **Tell me when…** (a
page or a part of one is checked on a schedule and a note reaches the phone), price-drop and restock alerts, an honest
check of a product before you buy it, and **Download everything** from a page. They share two parts, described once
below: the watch runner, which checks pages while the window is closed, and the product reader, which turns the data
shops publish for search engines into a price, a stock state and an identity. Everything keeps the rules of the Browser
page: your tabs, history and lists are never given to agents (the new routes sit under `/api/browser/browsing/`, which agents
are refused today), a model sees something only after a press or a change that says what goes where, a private tab is
never read, recorded or offered these items, and nothing is submitted, posted or paid on its own. The person's own
browser exists only in the desktop app, so what must go on while it is closed runs on Hydor's server and reaches the
phone by push.

Every feature here changes what users see, so each ships with the places AGENTS.md lists: the guide topic
`docs/guide/07-web.md` and its seven translations, `docs/guide/90-api.md` for each route, `docs/features.md` ("Your own
browser"), `shared/find-catalog.ts` with `npm run find:vectors`, new UI text in `web/src/i18n`, the **Browser** screenshot
in `docs/guide/images/`, and `CHANGELOG.md`. The Done-when lines name the script tests; the docs are not repeated there.

## Shared: the watch runner

*What it is: one engine that checks a page or a part of a page on a schedule and decides whether something worth a note
happened. Distill's local monitors need the browser open ([its docs](https://distill.io/docs/web-monitor/distill-chrome-extension/):
"the monitors will not work if your device is turned off"); this one runs on the server.*

**What exists and is reused.**
- `server/automations/watch.ts` already has a page watcher for scheduled tasks: `fetchText` (public addresses only through
  `assertPublic` in `server/web/fetch.ts`, eight redirects at most, 3 MB), `htmlText`, a CSS-subset `selectText`
  (`server/automations/select.ts`) and a line diff. It wakes an agent, keeps its state in the `tasks` table and shows in the
  Tasks page and in `list_tasks`, which agents read. A page address and a condition from the person's browsing must not
  appear there, so the runner is separate: it takes `fetchText`, `htmlText` and the diff by moving them into
  `server/web/` and importing them from both places, and keeps its own tables.
- `Push.send` (`server/push.ts`) for the phone: payloads are encrypted for the device with `aes128gcm`
  ([RFC 8291](https://www.rfc-editor.org/rfc/rfc8291): the push service cannot read them, but it sees which server talks to
  which device and when). `ToDesktop` `notice` (`server/desktop.ts`) for a system notification. The helper model
  (`server/helper.ts`) for conditions in words. The agents' headless Chromium (`server/browser/session.ts`,
  `ensureBrowser`, with `guard.ts` keeping it to public addresses) for pages that draw their content with scripts.
- The text-quote idea of `server/browser/highlights-page.ts`: a part is found again by its words and the words round it.

**What is new** (`server/browser/watch/`, types in `shared/watch.ts`):
1. **Tables.** `browser_watches` (id, url, title, locator JSON, condition JSON, every_min, until JSON, mode `fetch` | `render`
   | `own`, state, last value ≤ 2 KB, last/next check, consecutive failures, created) and `browser_watch_checks` (watch,
   time, value ≤ 2 KB, ok, note; the last 200 per watch). Not memory notes, not tasks. They go with the watch when it is
   deleted. Up to 100 active watches, 20 on one host.
2. **The locator.** From a part: a CSS path (ids, `data-*` test attributes and class names without hashes first, then
   `nth-of-type`), the part's text, the 40 words before and after it, and its tag. A re-find tries the CSS path; accepts it
   when the words before and after still match; else looks for the before and after words in the page text and takes the
   smallest element between them; else it counts as lost. Selected words are a text quote only (as a highlight is). Lost
   three checks in a row: the watch pauses and says so ("the part could not be found any more").
3. **Calm values.** Before comparing, the value is normalised: spaces, entities, then times, dates, "5 minutes ago", counters
   ("1,204 watching"), tokens and nonces are masked. When a watch is made, two loads a minute apart are compared and
   whatever differed is masked at that place from then on. A part that changes on three checks in a row with no stable words
   is flagged "changes every time" and the watch offers to narrow it.
4. **Where a check runs.** `fetch`: a plain request from the server. `render`: the agents' headless Chromium, a fresh profile
   with no sign-ins, started on demand and closed two minutes after the last check. `own`: the desktop app loads the page in
   an off-screen view of the person's own profile (`persist:hydor-browsing` in `desktop/browser.cjs`; the same kind of
   `offscreen: true` view that agents' tabs use, because a hidden window stops drawing in Electron 45), runs the same locate
   code, returns the text and destroys the view. It is not a tab, so history, the tab list and extensions never see it;
   downloads, pop-ups and permission questions are refused; no agent is involved. New ask `watch-check` in `server/desktop.ts`.
   The mode is chosen when the watch is made, by a trial: the server fetches the page, and if the part is missing or its value
   differs from what the person saw (a page drawn by scripts, a price for another country, a sign-in), it tries `render`, and
   if that also differs, offers `own`.
5. **The scheduler.** One timer for the earliest `next_at`. Three checks at once; one at a time per host with at least 10 s
   between them; each check time is the interval ±10 %, hashed per watch so that watches made together do not fire together.
   A failure doubles the wait (1, 2, 4 … up to a day), a 429 or 503 honours `Retry-After`, five failures in a row pause the
   watch with the reason shown. A challenge page ("Just a moment", a captcha, a 403 with a challenge marker) counts as a
   failure, never as a change, and offers `own`. The runner does not solve challenges or change its identity. When the server
   was off or the computer asleep it makes one check per watch on return, spread over a few minutes, and does not replay.
6. **Judging.** Equal after normalising: nothing else happens, no model. Different: the condition decides. Plain rules are
   read on the computer when the watch is saved and shown back ("I will read this as: price below €300"): a number with a
   comparison and a currency, "in stock" or "available" and their opposites, "contains" or "no longer contains" a word, "any
   change". Anything else is a condition in words: the old text, the new text (2,000 characters each) and the condition go to the
   helper model once per change, which answers met or not with one sentence; at most 6 calls per watch and 30 in all per day,
   then the change is reported unjudged. A threshold fires when it starts to hold and re-arms when it stops holding by 1 %.
7. **Telling.** A fired watch sends one push (title: the page's title; body: one sentence; link: `/browser?panel=watches`),
   one desktop notice and an Inbox line (new `InboxKind` `watch` in `shared/inbox.ts`, with **Open** and **Dismiss**). The sentence
   is written without a model for numbers ("Price went from €329 to €289"); for text it is the first added and removed
   lines. Pushing the sentence sends the page's words to the push service, encrypted; the dialog says so.
8. **Tasks page.** Not shown there, and not in `list_tasks`: those lists are readable by agents and a watch is the person's
   browsing. The **Watches** panel is the one place. Revisit only if a count-only line is wanted in Agents → Schedules.

## Shared: reading a product page

*What it is: one reader for the data shops publish for search engines. Used by the price chip, the watch rules and the
shopping check; it also runs on pages the server fetches.*

- **Sources.** JSON-LD (`<script type="application/ld+json">`, including `@graph` and arrays), microdata and RDFa, the
  formats [Google's product documentation](https://developers.google.com/search/docs/appearance/structured-data/product-snippet)
  lists. In an open tab the page code (an isolated world, as highlights use) gathers the JSON-LD texts and microdata items
  as plain data; on the server `parse5` (already a dependency) does the same from fetched HTML. Both feed one normaliser in
  `shared/product.ts`.
- **Output.** `{name, brand, gtin, mpn, sku, url, image, rating {value, count}, reviews[], offers[{price, currency, availability,
  condition, seller, url, validUntil}]}`. GTINs are accepted only with a valid check digit (8, 12, 13 or 14 digits). Availability
  is mapped from [schema.org's list](https://schema.org/ItemAvailability) (InStock, OutOfStock, SoldOut, PreOrder, BackOrder,
  LimitedAvailability). A price is the offer's `price`, or `lowPrice` of an `AggregateOffer` (shown "from"), or the
  `priceSpecification` entry without a price type; entries typed as a maximum or list price
  ([example](https://schema.org/PriceTypeEnumeration)) are not the selling price. A string price is taken only if it is plain
  digits with a dot; other forms are read by currency locale and marked uncertain.
- **Identity.** The product key is `gtin:<n>`; else `<host>|<sku>`; else the address without its tracking parameters (the
  list in `shared/highlights.ts`). Variants (`ProductGroup`, `hasVariant`) take the variant whose address matches the page.
- **What is not covered.** Shops that publish no such data. Scraper vendors report that Amazon pages carry none and keep the
  price in the page's own markup; this was not verified for this plan, and the first task is to sample 40 well-known shops
  and count how many publish Product and Offer data. Where it is absent the chip does not show; **Watch this part…**
  still works on any shop. Per-shop readers for the largest shops are a later step.
- **Mismatch guard.** The markup can be stale or show another variant. When a price watch is made, the dialog compares the
  markup price with the number visible in the part the person pointed at; if they differ, the watch uses the visible part
  and says so.
- **Size.** Included in features 2 and 3.

## Tell me when…

*Watch a part of a page, or all of it, for a change you describe, with the window closed, and hear about it on the phone;
replaces [Distill](https://chromewebstore.google.com/detail/distill-web-monitor/inlikjemeeknofckkjolnjbpehgadgge), whose local
checks stop when the device is off.*

**How you use it.** Right-click in a page: **Watch this part…** (shown when the pointer is on text, or words are selected) and
**Watch this page…**. Neither shows in a private tab. A form opens in the column beside the page (the page is not covered):
the part, shown as its text with a ring round it on the page and **Wider** / **Narrower** (the next element up or down, or the
selection by a word, a sentence, a block); **Tell me when** with a box ("price under €300", "when January slots open", "when
the grade is posted"), empty meaning any change, and under it the reading ("I will read this as price below €300" or "a model
reads each change"); **Check** every hour at first (15 minutes to a day); **Until** it fires once, or keep going, or a date. A
line says where it will be checked: on Hydor's server, or only while this app is open because the page needs your sign-in. **Watch**
saves it; the first check is the baseline and never fires. The list is **Watches** in the ⋯ menu, among the lists, with the count
of active ones (`/browser?panel=watches`): each row has the part's text now, when it was checked, a state (Watching, Waits for the
app, Paused with the reason, Done), and ⋯ with **Check now**, **Edit**, **Pause**, **Open page**, **Delete**.

**How it works.** The right-click items extend the menu in `desktop/browser.cjs` (around line 1228; the element under the
pointer is found as `params.hydorHighlight` is today). The form is a panel (`web/src/features/browser/Watches.tsx`, `PanelId`
`watches`). Steps: pick in the tab → `POST /api/browser/browsing/watches/try` (one trial check as described in the runner,
returns the value, the mode and a mismatch note; saves nothing) → `POST /api/browser/browsing/watches`. Also
`GET /api/browser/browsing/watches`, `GET …/:id` (the log), `PATCH …/:id`, `POST …/:id/check`, `DELETE …/:id`. The runner,
judging and telling are the shared part above. A fired watch's push opens the panel with the row marked.

**Privacy and cost.** A page address and part text are kept on this computer's Hydor database only. Server checks send a plain
request to the page's own site, identified as "Hydor watcher". Checks in `own` mode use your sign-ins inside the desktop app and
send nothing anywhere but the site. A model sees the old and new text of one part only when the condition is in words and the
value changed, at most 6 times a day per watch. A watch at 60 minutes is 24 requests a day (100 watches: 2,400); storage is about
25 KB per watch. The push carries one sentence, encrypted.

**Hard parts.**
- *Pages that block or differ by country.* A server is not you: it may get a challenge, or the price for its country. The trial
  check compares with what you saw and offers `own`; challenges are failures, not changes; no evasion is attempted.
- *Noise.* A part that changes every load drowns the person in notes. The two-load comparison, masks and the "changes every
  time" flag keep this down; a note needs a real change after normalising.
- *Closing the app.* On a desktop install the server lives in the app, and closing the window leaves the app running in the
  background; quitting it stops everything. `own` watches always wait for the app. The list says which watches
  are waiting and since when; nothing pretends to be running.
- *Sites' terms and politeness.* One request per interval, never more than one at a time per host, no crawling. Whether to
  read `robots.txt` for pages the person chose is one of the [open questions](README.md#open-questions).

**First version.** Modes `fetch` and `own`; parts, selections and whole pages; plain rules and conditions in words; push, desktop
notice, Inbox line; the panel and the form. Later: `render` mode (S), a visual diff of the part, watching several parts of one page,
digest notes, sharing a watch with another machine.

**Done when.** Script tests beside the code (`server/browser/watch/*-test.ts`): the locator re-finds a part after the page's
classes change and after content is inserted above it, and says lost when the words are gone; masks hide a ticking clock and a
counter across 20 loads of a fixture; rules parse 30 phrases ("under €300", "below 300 EUR", "back in stock", "no longer sold out")
and hand the rest to the helper stub; a fixture server drives a watch through baseline, no change (0 model calls, 0 sends), a
change that meets the rule (1 push, 1 Inbox line, 0 model calls), a change judged by the stub (1 call), a 429 with `Retry-After`,
five failures and the pause; two watches made together fire at different times; the routes refuse agents. A desktop check
(`desktop/scripts/browser-ipc-check.cjs`) shows an `own` check leaves no history row, no tab and no download.

**Size.** L.

## Price-drop and restock alerts

*Record a product's price on every visit, show its history when there is one, and tell you when it falls or comes back; replaces
the price tracking of shopping extensions without their affiliate links.*

**How you use it.** On a page with product data, a small price chip appears at the end of the address box only when there is
something to act on: two different prices have been recorded for this product, or a watch exists for it, or a check found it
cheaper elsewhere in the last week. It reads like "€289 ↓ €40" or "Watching · below €300". The popover has the price history as a
line (each point is a visit or a check, with the date), the lowest and highest seen, **Tell me when the price is below [ ]**
(the box opens with 5 % under today's price), **Tell me when it's back in stock** (shown while it is out of stock), and **Check this
product**. On a product page that has no chip yet, **Watch this page…** in the right-click menu opens the form with price and
stock choices first, so a first visit can still start a watch. The history says what it is: "Recorded by you: 14 visits since 2
Oct", never "the price history of this product".

**How it works.** A page script reads the product data after load (the shared reader, at the load and 1.5 s later as reader view
does) in non-private, http(s) tabs, and sends `POST /api/browser/browsing/products/seen` with the normalised offer. The server
adds a point to `browser_prices` (key, time, price in minor units, currency, availability, host, source `visit` | `watch`): at
most one visit point per product every 6 hours unless the price changed, and thinned to one a day after 90 days; the same GTIN at
two shops shares one history with the shop on each point. `GET /api/browser/browsing/products?url=` returns the chip state;
`DELETE /api/browser/browsing/products/:key` forgets a product. The two alerts create ordinary watches (the runner above) with
rule conditions, locator = the product data of the page (`fetch` mode reads the same JSON-LD; the visible-part fallback applies
when the guard saw a mismatch). No model is used. A watch's checks add points too, so a watched product builds history without
visits. The chip is the third button of the kind translate and reader view are (`web/src/features/browser/`).

**Privacy and cost.** Visit points stay on this computer and are cleared with the history (all of them, or those since the time
chosen); points a watch recorded belong to the watch. Private tabs record nothing. No outside service is called. Storage: about
40 bytes a point, at most 2,000 points a product, 5,000 products. No model, no search.

**Hard parts.**
- *An empty history on a new product.* A first visit shows no chip, which a person may take for "this feature does nothing". The
  answers: the right-click item, and the popover's honest wording; outside history is a later step ([Keepa](https://keepa.com/)'s API
  is paid: a 2026 [review](https://revenuegeeks.com/software/keepa/api) reports €49 a month for 20 tokens a minute, no free
  tier, Amazon only; its own pricing page was not readable for this plan, so check it before relying on that).
- *Shops without product data (Amazon is reported to be one).* No chip; **Watch this part…** works. Decide after the sampling in
  the shared reader which shops deserve readers of their own.
- *Variants and regions.* A price may depend on a size picked on the page, or on the country. A `from` price is labelled; a watch
  made on a page whose markup has several prices asks which; the trial check catches country differences.

**First version.** Reader, visit history, the chip and its popover, the two alerts through the runner. Later: outside price
history, per-shop readers, a "lowest in 30 days" line, coupons (never added by a feature that touches links).

**Done when.** Script tests: `shared/product.ts` reads 40 saved real-world product pages (JSON-LD, microdata, `@graph`, variants,
`AggregateOffer`, typed prices, bad check digits) to the expected fields; a visit twice in one hour adds one point; a changed price
adds a point; clearing history since T removes visit points since T and keeps watch points; a private tab adds none; the chip
shows with two prices and not with one; the price alert fires once when the price crosses and again only after it rose 1 %
above the limit; the stock alert fires on OutOfStock → InStock.

**Size.** M (after Tell me when…).

## Honest shopping check

*Press once on a product page and see the same item at other shops, what owners and independent reviewers say (with links), known
faults and recalls, and signals about the reviews; fills the place [Fakespot](https://blog.mozilla.org/en/mozilla/building-whats-next/)
left when Mozilla shut it down on 1 July 2025 ([TechCrunch](https://techcrunch.com/2025/05/22/mozilla-is-shutting-down-read-it-later-app-pocket/)),
and avoids what [Honey](https://en.wikipedia.org/wiki/PayPal_Honey) was accused of: changing affiliate links at checkout.*

**How you use it.** **Check this product** in the price chip's popover, or in the right-click menu on a product page (never in a
private tab). The column beside the page fills in four parts as they arrive, each with a progress line: **Same item elsewhere**
(shop, price, stock, a plain link; "price not read" where a shop gives no data); **What owners say** (a few points, each with its
link and a short quoted line); **Known faults and recalls**; **Do the reviews look real?** as signals. There is no score or grade.
Each signal shows its numbers and what it does and does not mean, or "not enough to say" when the page gave too little. The foot
says: "Links are the shops' own addresses with tracking removed. Hydor adds nothing and earns nothing from them." The result's age
and **Check again** sit at the top (kept 7 days).

**How it works.** `POST /api/browser/browsing/products/check` (progress on the feature event channel, as downloads use) takes
the page's product (name, brand, GTIN, MPN, SKU) and the person's country (`me.country`, as Compare products takes its region).
Four stages run in parallel:
1. *Other shops.* One search by GTIN in quotes, else brand and MPN or model; a second if fewer than three shops came up. The
   page's own shop is dropped from the results here, so its name is never sent. At most 8 results are fetched by the server (four
   at a time, public addresses) and read with the shared reader. Same item = same GTIN, or same MPN and brand; "probably the same"
   is labelled when only brand and model words match. Currencies are kept; none are converted.
2. *Owners and reviewers.* One search of discussions and one of independent reviews. Naget's category list follows the live index
   ([client docs](https://pypi.org/project/naget/0.6.0/)), which has `commerce` and `review` (agents' `web_search` tool lists both),
   while this repository's fallback list stops at `discussion`, `reddit`, `news` and `article`: the code reads `fetchTaxonomy`
   (`server/search/naget.ts`) and uses `commerce` and `review` when the live list has them, and plain searches otherwise. Up to 6 pages are read with the context filter of `server/search/page.ts`. **One helper call**
   writes the points; each must carry a source number and a verbatim quote of up to 25 words, and the server drops any point whose
   quote is not in that source's text.
3. *Faults and recalls.* One search ("<name> recall defect problem") and the US [CPSC recalls API](https://www.cpsc.gov/Recalls/CPSC-Recalls-Application-Program-Interface-API-Information)
   by product name, shown as a recall only when brand and model words match; other regions by search only, labelled so. The stage 2
   helper call writes the faults under the same quote rule.
4. *Review signals*, on the computer, no model: the shop's stars and count against other shops' and reviewers' ratings (a page
   whose product data has no offer counts as independent); the spread of stars and dates of the reviews listed in the page's markup
   when there are at least 30 (a burst in a few days); phrases for incentivised or unverified reviews counted in the review text the
   tab shows, per language, when at least 20 are visible. Bursts also come from real popularity, as
   [the paper that proposed them](https://ojs.aaai.org/index.php/ICWSM/article/view/14400) notes, so they show as a number and a date
   range, never an accusation.
Links pass through `server/browser/product/clean-url.ts`: the tracking list of `shared/highlights.ts` plus affiliate and click
identifiers (`tag`, `aff*`, `irclickid`, `clickref`, `cjevent`, `awc`…) removed, redirect hops of known affiliate networks unwrapped,
nothing added. The Compare products app (`server/apps/templates.ts`) is an agent flow with a page of its own; the check reuses its
way of searching for current shop prices and reviews, not the app, so that a check takes seconds and one helper call.

**Privacy and cost.** On the press, the product's name, brand, GTIN and MPN go to the search provider (Naget Search or the one chosen
in Settings), passages go to the helper model, and shop pages are fetched from Hydor's server. The page's address, your account and
your history are not sent. Per check: 4 to 5 searches, up to 14 page fetches, 1 helper call (2 if the passages exceed about 12,000
tokens), 1 recall request. How many credits a search takes from Naget's daily allowance is not stated in this repository: measure it
in the build and show it in the column ("uses 5 searches"). Results are kept 7 days per product key on this computer and cleared
with the history; pressing again inside 7 days costs nothing.

**Hard parts.**
- *A model that invents.* A point shows only with a quote found in the fetched text; the footer counts what was dropped.
- *The wrong product.* Only GTIN, or MPN and brand, make "the same item".
- *Signals read as verdicts.* The wording is fixed in code (numbers, and what else they could mean), thresholds are conservative,
  "not enough to say" is a common and stated outcome, and no seller is called fake.
- *Blocked shops, no markup.* Listed with a link and "price not read".

**First version.** Other shops by GTIN, owners and faults with quotes, the CPSC check, signals for stars against other shops, bursts and
incentive phrases where the data exists, link cleaning, the 7-day cache. Later: a reader of the visible review list for the largest
shops with their own star histograms, recalls for the EU and other regions from official sources, a shortlist of checked products.

**Done when.** Script tests with stubs for search, the helper model and a fixture of shops: GTIN matching finds the right shops and
refuses a look-alike; a point whose quote is not in its source is dropped; link cleaning removes 30 tracking and affiliate parameters
and adds none (property test: output parameters are a subset of the input's); signals say "not enough" under their thresholds and
give the right numbers on a fixture with a planted burst; one run makes at most 5 searches, 14 fetches and 2 helper calls (stub
counters); the page's host is in no search request; a private tab has no item. Then a manual check on 10 real products.

**Size.** L.

## Download everything

*List what a page links to or shows, filter it by type, size and dimensions, and download the lot into a project or the Downloads
folder; replaces [DownThemAll](https://about.downthemall.org/4.0), which also filters a page's links and media and keeps its choices.*

**How you use it.** Right-click a page: **Download everything…** (shown when the page has at least two files), or **Download from this
page…** at the top of the Downloads panel. A sheet opens in the column beside the page: the files (name, type, size, dimensions and a
small preview for pictures) under filters: type (PDF, pictures, videos, sounds, archives, documents, other by extension), **Minimum
size** and **Maximum size**, minimum and maximum width and height for pictures, words in the name, **This site only**. Sizes fill in as
they are found; the foot says "148 match, 612 MB"; a tick beside each file leaves it out. Program files (`.exe`, `.msi`, `.dmg`,
`.apk`, `.sh`, `.bat`, `.jar`) start unticked. Pick a project and folder (as Save does) or the Downloads folder, then **Download 148
files (612 MB)**. A row in the Downloads panel shows the job ("37 of 148 · 210 MB") with **Pause**, **Resume**, **Stop** and **Show
in folder**; closing the sheet does not stop it. The filters are remembered for that site. A private tab does not offer it.

**How it works.**
1. *Scan*, in the tab (`desktop/browser.cjs`, an isolated-world script as highlights use): links to files by extension or the
   `download` attribute; `img` with `currentSrc` and the largest `srcset` entry (`w` or `x` descriptors) and `<picture>` sources;
   `video`, `audio`, `source`; `data-src` and `data-srcset` of lazy pictures; `og:image`; `embed` and `object` PDFs. Natural width
   and height where the picture has loaded. Fragments dropped, addresses deduplicated. Same-origin frames only at first.
2. *Probe*, in the desktop app with the tab's own session (`t.wc.session.fetch`, as `readPicture` does for **Save image to a project**,
   the page as referrer). `HEAD` for size and type; if refused or without a length, `GET` with `Range: bytes=0-0` and the total from
   `Content-Range`; a server that ignores the range answers `200` and the request is aborted at once
   ([MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Range)), leaving the size unknown. A picture with no
   natural size gets `Range: bytes=0-65535` and its size is read from the header: PNG's first chunk `IHDR`
   ([PNG spec](https://www.w3.org/TR/png-3/)), GIF's screen descriptor, JPEG's start-of-frame marker, WebP's `VP8X` canvas size
   ([container spec](https://developers.google.com/speed/webp/docs/riff_container)). Six probes at once, four per host.
3. *Filter and preview* in the sheet. A size filter drops files of unknown size unless **Include unknown sizes** is ticked, and says how many.
4. *Download*: `POST /api/browser/browsing/grabs` stores the job (`browser_grabs`, `browser_grab_items`: address, state, bytes, SHA-256,
   path) and checks the destination (inside the project's folder or Downloads; a project on another machine is not offered, as for
   pictures). The desktop starts each file with `ses.downloadURL`, so files get the system's usual download marking (Save image as…
   uses `webContents.downloadURL` today); `will-download` claims it for the job, as `claimDownload` does for extensions, so 148 files
   are one row, not 148. Three at a time, two per host. A paused or interrupted file resumes only if the server gave `Last-Modified`
   and an `ETag` ([Electron](https://www.electronjs.org/docs/latest/api/download-item)); otherwise it restarts and the row says so.
5. *Never twice*: one file per cleaned address; one per content (SHA-256 while saving; a later copy is deleted and counted); files
   an earlier job saved into that folder are skipped and counted.
6. *Remembered*: filters per site (`PUT /api/browser/browsing/grabs/filters?site=`, 500 sites). Jobs survive a restart as Paused.
   Also `GET /api/browser/browsing/grabs`, `PATCH …/:id` (pause, resume, stop), `DELETE …/:id`.

**Privacy and cost.** Requests go only to the page's own hosts, with your sign-ins for them. No model, no search. Job records (addresses,
hashes) are cleared with the history once finished, or when deleted; the files stay where they were saved.

**Hard parts.**
- *Hammering a site or filling a disk.* Three at a time, two per host, `Retry-After` honoured, links to other pages never followed;
  the button shows the total and a total over 5 GB asks first.
- *Unsafe files.* Program files unticked, nothing opened automatically, and the system's own download path is used instead of writing
  bytes ourselves, so its marking is kept.
- *Sizes that lie or are missing.* The Range fallback and "unknown" cover it; the real size replaces the guess when the download starts.
- *Lazy and endless pages.* Only what the page holds now is listed; **Scan again** after scrolling. CSS backgrounds, canvases and `blob:`
  pictures are left out at first.

**First version.** Scan, probe, filters and their memory, preview with ticks, download to a project or Downloads with a job row, pause,
resume, never twice. Later: renaming masks and subfolders, number patterns (`image1` to `image10`), a one-press repeat of the last
filters, cross-origin frames, scroll-and-scan for endless pages.

**Done when.** Script tests (`server/browser/grab-test.ts` and a desktop check): a fixture page with 500 links lists in under 3 s with
sizes arriving after; a fixture server counts bytes and a probe never takes more than 64 KB of a file; a HEAD-refusing server is sized
through `Content-Range`; PNG, JPEG, WebP and GIF fixtures give their known dimensions from the first 64 KB; each filter excludes what it
should, unknown sizes included; never more than 3 transfers at once or 2 per host; one file at two addresses is saved once; a job killed
half way resumes to a file with the right SHA-256, or restarts when the server gave no `ETag`; filters return for the same site and not
another; a private tab has no item; the Downloads list gains one row per job.

**Size.** M.
