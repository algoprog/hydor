# Browser features: what would make people browse in Hydor

*A plan (3 December 2026), nothing of it built yet. It covers two things for the Browser page of the desktop app. First, what someone
needs before they can make Hydor their main browser. Then twenty features people now get from extensions and other apps, built in
here, kept on their computer and joined to what Hydor already knows for them. Each feature is worked out in one of five parts:*

1. [Let people switch](1-switch.md): Hydor as the default browser, passwords and passkeys, asking across tabs, split view, sleeping tabs.
2. [Watching, shopping and files](2-watch-shop-files.md): Tell me when…, price-drop and restock alerts, an honest shopping check,
   download everything.
3. [Memory and forms](3-memory-forms.md): search everything you've read, you've seen this before, one memory for every AI site, fill
   this form from my documents.
4. [Reading and research](4-reading-research.md): simpler words, quiz me on this page, paper mode, check this page's claims.
5. [Your web, your way](5-your-web.md): change any site in words, clean search results, image tools on right-click.

Each feature section has the same parts:

- **How you use it**: what the person sees and does.
- **How it works**: how it is built in this code, naming the files.
- **Privacy and cost**: what goes where, and what it costs.
- **Hard parts**: what could go wrong, and the answer to each.
- **First version**.
- **Done when**: the tests that say it is finished.
- **Size**.

Sizes are rough and relative. M is a week or two of work for one person with agents, and L is several weeks. The first features
built will show what the sizes really mean.

## The features at a glance

| Feature | What it does | Instead of | Size | Phase |
|---|---|---|---|---|
| [Hydor as your default browser](1-switch.md#hydor-as-your-default-browser) | Links from other apps open in a tab here; one quiet offer to make Hydor the default | — | M | 1 |
| [Passwords and passkeys](1-switch.md#passwords-and-passkeys) | Saves, fills and imports sign-ins, kept in the vault; a breach check on a press; agents only with a sign-in's own switch | the password manager of the browser left behind | L | 1 |
| [Sleeping tabs](1-switch.md#sleeping-tabs) | A tab unused for a while is unloaded and comes back where it was | Chrome's Memory Saver, tab-suspender extensions | M | 1 |
| [Split view](1-switch.md#split-view) | Two tabs side by side, or your page beside an agent's tab | other browsers' split views | M | 2 |
| [Ask across several tabs](1-switch.md#ask-across-several-tabs) | One question about several tabs at once | copying text from tab to tab | M | 2 |
| [Clean search results](5-your-web.md#clean-search-results) | Sites you never want are hidden, trusted ones come first, the AI box and sponsored results go | [uBlacklist](https://ublacklist.github.io/) | M | 2 |
| [Image tools on right-click](5-your-web.md#image-tools-on-right-click) | Copy or translate a picture's text, take its background out, make it larger, on this computer | OCR and image-editing extensions | M | 2 |
| [Paper mode](4-reading-research.md#paper-mode) | A paper's record, its free copy, who cites it, what you already keep, saved to a project | [Zotero Connector](https://www.zotero.org/support/connector), [Unpaywall](https://addons.mozilla.org/firefox/addon/unpaywall/) | M | 2 |
| [Simpler words](4-reading-research.md#simpler-words) | An article rewritten in place at the level you pick; an easy-to-read layout, a reading ruler, hard words explained | [Immersive Reader](https://www.microsoft.com/en-us/edge/features/immersive-reader), simplifier and ruler extensions | M | 2 |
| [Tell me when…](2-watch-shop-files.md#tell-me-when) | Watches a page or a part of it for the change you describe, with the window closed, and tells your phone | [Distill](https://chromewebstore.google.com/detail/distill-web-monitor/inlikjemeeknofckkjolnjbpehgadgge), [Visualping](https://visualping.io/) | L | 3 |
| [Price-drop and restock alerts](2-watch-shop-files.md#price-drop-and-restock-alerts) | The price history of products you looked at, and a note when one falls or is back | the price tracking of shopping extensions | M | 3 |
| [Download everything](2-watch-shop-files.md#download-everything) | What a page links to or shows, filtered by type, size and dimensions, downloaded in one go | [DownThemAll](https://about.downthemall.org/4.0) | M | 3 |
| [Honest shopping check](2-watch-shop-files.md#honest-shopping-check) | The same item at other shops, what owners and reviewers say, known faults and recalls, all with links | what Fakespot did until it closed in 2025 | L | 3 |
| [One memory for every AI site](3-memory-forms.md#one-memory-for-every-ai-site) | Your profile and notes go into a message on ChatGPT, Claude or Gemini when you press; those chats are kept here and searchable | [OpenMemory](https://mem0.ai/blog/introducing-the-openmemory-chrome-extension)-style extensions | L | 4 |
| [Fill this form from my documents](3-memory-forms.md#fill-this-form-from-my-documents) | Fills a form from your profile, notes, documents and earlier answers, each field marked with its source; never submits | [Simplify Copilot](https://help.simplify.jobs/articles/2415391-using-copilot-to-autofill-applications), autofill extensions | M, then L | 4 |
| [You've seen this before](3-memory-forms.md#youve-seen-this-before) | A chip when a page is close to your notes, documents, papers or reading | nothing common: just-in-time retrieval, done on the computer | M | 4 |
| [Search everything you've read](3-memory-forms.md#search-everything-youve-read) | Finds a page by what it said, from the pages you actually read, on this computer | Chrome's AI history search and Atlas's browser memories, which use the cloud | M, then L | 4 |
| [Change any site in words](5-your-web.md#change-any-site-in-words) | Say or click what to change on a site; it stays, and is written again when the site changes | [Tampermonkey](https://www.tampermonkey.net/), [Stylus](https://github.com/openstyles/stylus), Arc's Boosts | L | 5 |
| [Quiz me on this page](4-reading-research.md#quiz-me-on-this-page) | Cards and a short quiz from an article or a video's captions, reviewed on a schedule | Anki add-ons, Quizlet, Readwise | L | 5 |
| [Check this page's claims](4-reading-research.md#check-this-pages-claims) | The claims worth checking, evidence from other sites, and what the sources show | [Ground News](https://ground.news/)' extension | L | 5 |

## Principles

Every part keeps these. Where a feature seems to break one, its section says why it does not.

1. **The person's own browsing stays theirs.** Everything that reads or keeps what someone browses is served under
   `/api/browser/browsing/` or another route agents are refused (`server/guide/api.ts`). That covers pages read, AI chats, form
   answers, watches, prices, passwords, cards and tweaks. One exception was decided on 4 December 2026: agents may search the pages
   read and the AI chats kept, always and without asking, with a tool of their own (`reading_search`). The rest reaches an agent
   only when the person hands it over with a press. Agents' own browsers are unchanged.
2. **Private tabs keep nothing and send nothing.** In a private tab nothing is read, recorded, matched, offered as a chip or sent
   to a model. One kind of thing does apply there: changes to how a page shows, made from lists the person already keeps (blocked
   search results, site tweaks). The ad blocker already works that way in private tabs.
3. **The computer first.** Whatever can run on the computer runs there: search and matching with the local embedding model,
   reading text in pictures, cutting out and enlarging, the search-engine layouts, the product reader.
4. **A model only on a press.** No feature calls a model because a page opened. Every button that does call one says, in a line
   beside it, what goes to which model: the helper model (online, on Automatic) or a model on this computer. Most features answer
   from what the computer has before they ask a model at all.
5. **Memory stays lean.** No feature writes memory notes by itself: **Remember this** is a press. The Browser keeps stores of its
   own instead, apart from memory (pages read, AI chats, form answers, prices, cards, watches). Those that record browsing go
   with **Clear browsing data**.
6. **Nothing is sent, bought or deleted for you.** Forms are filled and never submitted. A tweak never presses a send, buy or
   delete button. A watch tells the person what changed; it does nothing about it.
7. **Quiet screens.** A chip in the address bar appears only when there is something to do on that page. Everything else lives in
   the padlock popover, the right-click menu and **Browser settings**, and results open in the column beside the page. Nothing
   depends on hover, and everything has a keyboard path. The limits are under *Where things appear*.
8. **The desktop app's own browser.** These features belong to the Browser page of the desktop app. Watches must go on while the
   window is closed, so they run in the server and reach the phone by push. Whatever a phone shows (cards to review, watches,
   alerts) comes from the person's own Hydor server.

## Built once, used by several

| Part | What it is | Used by | In |
|---|---|---|---|
| The bar above the page | One quiet bar at a time, from a queue | the default-browser offer, **Save password?** | [Part 1](1-switch.md) |
| What is on screen | Which tabs the person can see, as the desktop knows it (`shownAt`) | Split view, Sleeping tabs | [Part 1](1-switch.md) |
| The watch runner | Checks a page or a part of it on a schedule. Plain rules decide; the helper model is asked only when something changed. It tells by push, desktop notice and the Inbox | Tell me when…, price and stock alerts | [Part 2](2-watch-shop-files.md) |
| The product reader | A product's name, price and stock, from the data shops publish for search engines (`shared/product.ts`) | price alerts, the shopping check, watches | [Part 2](2-watch-shop-files.md) |
| Page memory | A private store of what pages and chats said, kept beside the history (full-text index with secure delete, vectors in `browser_vectors`). With it: a matcher over the person's own things, per-site switches, the list of sites never remembered, and `rememberable()` | the four features of Part 3 | [Part 3](3-memory-forms.md) |
| Passages, marks, reading jobs | An article as numbered passages, with a model's quotes checked against them; marks in the page and in reader view; one job with **Stop** and progress | Simpler words, Quiz me, Check claims | [Part 4](4-reading-research.md) |
| Site tweaks | A frame preload that puts checked styles into a page before it draws, from an index in the desktop's main process | Change any site in words, Clean search results | [Part 5](5-your-web.md) |
| Data in `catalog/` | Search-engine layouts, AI-site adapters and the list of sites never remembered, one JSON file per engine or site. Fixed by pull request, checked by `scripts/check-catalog.mjs`, shipped with the app and refreshed as the filter lists are. Selectors and patterns only, never code | Clean search results, One memory for every AI site, page memory | Parts [3](3-memory-forms.md), [5](5-your-web.md) |

They stand on what exists already:

- the helper model (`server/helper.ts`), Web Push and the Inbox;
- the translate pipeline, Readability and reader view;
- the highlights' way of finding text again;
- **Ask** and **Do**;
- the papers resolver and the **Reading list** app;
- the local picture tools, the vault and **Bring in**;
- the ad blocker's frame preload.

## Where things appear

Twenty features could fill every menu. These rules keep the Browser as quiet as it is now:

- **Address-bar chips** appear only when the page offers something:
  - a saved sign-in;
  - a long form to fill;
  - a product with a price history;
  - a paper;
  - an AI site where **Add what Hydor knows** is on;
  - a match for **You've seen this before**;
  - hidden search results (**3 hidden**);
  - **Simpler words** while it is on.

  At most two show beside translate and reader view. When more apply, a mode that is on comes first, then the kind of page, then
  **You've seen this before**; the rest wait in the padlock popover.
- **The right-click menu** gains items only where they apply:
  - **Watch this part…** on text or a picture;
  - **Download everything…** on a page that links to files;
  - **Fill this form** inside a form;
  - **Simpler words**, **Quiz me on this page** and **Check claims** on an article;
  - **Never show this site** and **Show this site first** on a search result;
  - the four image tools on a picture.
- **The padlock popover** holds a site's switches (remembering its pages, matches from my things, the AI-site switches),
  **Change this site…** and the site's tweaks.
- **The ⋯ menu** gains two entries: **Watches**, and **AI chats** once some site keeps them. Passwords are reached from their chip
  and from **Settings → Browser → Passwords**.
- **Browser settings** gains these sections: **AI sites**, **Forms**, **Site tweaks**, and **Search results** under Search. Three
  switches join **Pages**: **Remember what pages say**, **Show “You've seen this before”** and **Put unused tabs to sleep**.
- **The column beside the page** holds every result: a question across tabs, a watch being set up, a shopping check, a list to
  download, matches, a form's answers, quizzes and cards, a paper, checked claims, a change to a site, a picture's text.
- **One new page**, **Study** (`/study`), is for reviewing cards on a computer or a phone. It opens from the quiz, the daily note
  and the search box, and gets a place in the rail only once people use it.

## Evidence before screens

Several features stand or fall on whether they are good enough. For each one, its part sets the test that decides, run before its
screens are built. Every result, a stop included, is recorded as a project finding.

| Feature | The test | Go when |
|---|---|---|
| Search everything you've read | Two months of the person's own reading; 50 questions written beforehand; full text against titles | recall@5 rises by at least 0.15, with the interval above zero and no kind of question worse by more than 0.05 |
| You've seen this before | 1,000 pages of history; up to 300 matches labelled useful or not | a source ships only when the lower Wilson bound of its precision is at least 0.8 over at least 50 shown pages |
| Fill this form from my documents | 20 saved forms, filled with a made-up profile | 90% of answerable questions right; no consent, demographic or salary question filled by the model; no click on Submit |
| Change any site in words | 12 saved pages, 20 requests | 80% right on the first try, 90% after the second call |
| Image tools on right-click | 40 pictures with their text | a character error rate of at most 5% on English and Greek screenshots, before a default model size is chosen |
| Check this page's claims | 60 claims with known answers | every **Supported** has verified quotes from two sites; 90% of verdicts agree with the set |
| Clean search results | a saved results page for each engine | the layout finds every result, the AI box and the sponsored ones |

## Order of work

1. **Make switching possible: Default browser, Passwords and passkeys, Sleeping tabs.** Without the first two, nobody makes Hydor
   their main browser, however good the rest is. This phase builds the bar above the page and what is on screen.
2. **Quick, local and visible: Clean search results, Image tools, Paper mode, Simpler words, Split view, Ask across several
   tabs.** Each is something a person notices on the first day, and none needs the larger stores of the later phases. Clean search results builds the
   site-tweak preload, and Simpler words builds the passages and marks.
3. **Watching and shopping: Tell me when…, Price-drop and restock alerts, Download everything, Honest shopping check.** The watch
   runner and the product reader come first.
4. **The person's own things, each after its test.**
   - **One memory for every AI site**, starting with **Give**, which needs no store.
   - **Fill this form**, short forms first.
   - **You've seen this before**, once its labelled set is done.
   - **Search everything you've read**, once step 0 passes. It builds the page store that the chip and AI chats' **Keep** then use.
5. **Bigger bets: Change any site in words, Quiz me on this page, Check this page's claims.** This phase also finishes what the
   first versions left out:
   - **Keep** for AI chats;
   - long forms through a session;
   - redirect and click tweaks;
   - videos' captions for quizzes.

## Open questions

Each has a recommendation, and the plan follows it unless it is decided otherwise.

1. **May agents search what the Browser keeps (pages read, AI chats)?** Decided on 4 December 2026: yes, always, with no switch and
   no prompt. Agents get `reading_search`, which finds passages in the pages read and the AI chats kept, with their titles,
   addresses and dates. What is not recorded (private tabs, sites switched off, the never list) is not there to find, and
   everything else the Browser keeps stays the person's.
2. **Seal the vault's key with the operating system's key store (`safeStorage`) before passwords ship?** Today `vault.key` is a file
   beside the database. Recommendation: yes, before rather than after. A store of every password should not rest on a file that any
   program the same person runs can read. Handing the key from the desktop's main process to the server needs a short design of its
   own.
3. **Should watches read `robots.txt`?** A watch checks one page the person chose, at the interval they chose, one request at a
   time per site. Recommendation: treat it as the person's own visit, not a crawler. It does not read `robots.txt`, keeps Part 2's
   politeness rules, and never checks more often than every 15 minutes.
4. **Should sleeping tabs be on at first?** Recommendation: off in the first version, as a setting in **Browser settings → Pages**.
   Turn it on by default once the memory saved per tab has been measured on real use.
5. **Should "Remember what pages say" be on at first?** Recommendation: off, offered once in the History panel. It stores the
   words of what the person reads, and that is theirs to choose.

## What changes with each feature

The rules in [AGENTS.md](../../../AGENTS.md) apply to each feature as it lands, in the same commit:

- **The guide.** The guide topic changes in all eight languages, with its "Ask an agent" examples and, where a part's look changes,
  its pictures. For most features that topic is `docs/guide/07-web.md`.
- **Settings.** Each new setting has a row in `server/tui/settings-table.ts`, or a line in `WAYS` where only the person can
  change it, as for passwords. Then run `npm run guide:settings`.
- **Routes.** Each route gets a bullet in `docs/guide/90-api.md`. The routes agents are refused go in `server/guide/api.ts` and in
  the test's list.
- **Docs.** `docs/features.md` and `README.md`.
- **Search and translations.** Update `shared/find-catalog.ts` and run `npm run find:vectors`. New words go into `web/src/i18n` in
  all eight languages.
- **What agents are told**, where they gain something: blocked sites left out of their searches, a claim handed to the **Deep
  research report** app.
- **Release notes.** A section in `CHANGELOG.md`.
