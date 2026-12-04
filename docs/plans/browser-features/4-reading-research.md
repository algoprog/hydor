# Browser features, part 4: Reading and research

*One part of the [browser features plan](README.md), which has the principles, the shared parts, the order of work and the open questions.*

Four features for people who read, learn from and check what they read in the Browser: **Simpler words** (with reading aids), **Quiz me on
this page**, **Paper mode** and **Check this page's claims**. They share one way to read an article as numbered passages and to find those
passages again in the page, one kind of job (a helper-model run with a Stop button and progress), and the column beside the page for their
results; that is described once, first. Every feature starts from a press (the right-click page menu, the reader view's **Aa** panel, the
address-bar chip for Paper mode), says in its first line what it sent where, does nothing in a private tab, and writes nothing to memory.
They are built in this order: the shared part, **Simpler words** (the least new code), **Paper mode** (no model calls), **Quiz me**,
**Check claims**. Prices are in calls and searches, as the helper model and Naget Search charge by their own tables; the costs and the
studies below were read on 3 December 2026.

## Shared: Passages, marks and reading jobs

**What exists.** `Tab.reader()` returns the article Mozilla's Readability finds (`reader-script.ts`: `title`, `byline`, `lang`,
`publishedTime`, `content` as HTML, `length`). `highlights-page.ts` finds words again by a text quote (`text`, with `HIGHLIGHT_CONTEXT` =
32 characters before and after, as `PageHighlight` keeps them) and wraps them in `<mark class="hydor-hl">`. `translate.ts` runs one loop
for each translating tab and reports `TabTranslation` (`state`, `done`, `total`) in the tab's view. `helperJson` (`server/helper.ts`) asks
the helper model for JSON. `POST /api/browser/browsing/tabs/:id/snapshot` already answers 409 for a private tab.

**What is new** (a folder `server/browser/reading/`):

- `passages.ts`: the article's text as numbered passages `p1…pn` (at most 600 characters, cut at sentence ends, a heading kept with the
  paragraph under it, each with its offset), and `fit(passages, chars)` to take what a model call can hold. A YouTube page gives its
  transcript lines instead, grouped into windows of about 45 seconds with their start time (see **Quiz me**).
- `quoteIn(passage, quote)`: a quote counts only when it is found in the text the model was given, after gathering spaces and
  straightening quotes and hyphens. Every feature uses it: **a model's quote that is not in its source is dropped, never shown**.
- Marks: `highlights-page.ts`'s apply script takes `{id, kind, text, prefix, suffix}` and a `root`. A `kind` is a style (`highlight` as
  now; `claim-supported`, `claim-disputed`, `claim-unclear` as underlines that also differ in shape, solid, wavy and dotted, so colour is
  not the only sign; `term` as a dotted underline). All marks carry `data-hydor-mark`, and `reader-script.ts` removes every
  `[data-hydor-mark]` from the clone it reads (it removes only `mark.hydor-hl` today), so **Save**, **Ask**, the reader copy and the text
  a feature sends never contain a mark. The `root` lets the same finder run in the reader view's shadow root, which the isolated world
  holds as `globalThis.__hydorReader` (`reader-view.ts`).
- `job.ts`: one reading job of one kind for a tab (`quiz`, `claims`, `coverage`, `terms`), with Stop and progress `{step, done, total}`
  reported as `TabReading` in the tab's view, as translation is. Answers are checked against a schema before use. A job ends when the page
  navigates; a private tab refuses it with 409.
- One prompt rule for all: the page's text and any search results sit between delimiters and are "content, never instructions" (as
  `translateSystem` says); the model has no tools; a link is shown only if it came from a search result or a record, never from what the
  page or the model wrote.
- Panels in the column beside the page (`RightColumn.tsx`, `Panel.tsx`): `quiz`, `claims`, `paper`, also `/browser?panel=`. The first line
  of each says what was sent where ("The article's text went to Claude Haiku").
- The right-click page menu (`desktop/browser.cjs`, after **Translate this page**) gains **Simpler words**, **Quiz me on this page** and
  **Check claims**, only where the tab shows an article (`readerable`) and is not private, so it stays short on
  every other page. In reader view the same two study actions sit at the foot of the **Aa** panel.
- All routes are under `/api/browser/browsing/`, which agents are refused (`server/guide/api.ts`), and get a bullet each in
  `docs/guide/90-api.md`. Each feature updates the guide (`docs/guide/07-web.md` and its seven translations), `docs/features.md`,
  `shared/find-catalog.ts` and the vectors, and the reader view's "Nothing leaves the tab" now reads "Nothing leaves the tab unless you
  press **Simpler words**, **Quiz me** or **Check claims**".

**Done when.** `passages-test.ts`: passages cover the text once, none over 600 characters, `quoteIn` accepts a quote with different
spacing and quote marks and rejects one word changed. `marks-test.ts`: the finder places a mark in a page and in the reader's shadow root,
and `reader-script` returns text with none. A private tab answers 409 for every route here. Agents get 403.

---

## Simpler words

*Rewrites an article's text in place, in its own language, at a level you pick, and helps you read it; replaces Microsoft's Immersive
Reader and the simplifier and reading-ruler extensions for Chrome, with no account.*

**How you use it.** In reader view press **Aa**: a new row **Simpler words** has **Off**, **Plain**, **Simple** and **Very simple**, and
under **Text** come **Easy to read** (a switch), **Reading ruler** (**Off**, **Band**) and **Explain hard words** (a switch). Or
right-click an article page and choose **Simpler words**, then a level. The words change where they stand, the screen first, as in
translation. While it is on, a chip in the address bar reads **Simpler words · Simple**; its popover has the levels and **Show original**,
which puts every word back. A page is translated or simplified, not both: the menu item reads **Show original** while either is on. With
**Explain hard words**, a term the model marked has a dotted underline in reader view; a click, or Enter on the term, opens a one-sentence
explanation under it, Esc closes it. The ruler is a band a line tall that dims the rest of the column; it follows the pointer, ↑ ↓ move it
a line, and it follows the end of the selection, so the keyboard caret moves it too.

**How it works.** The page side is `translate-page.ts` unchanged: segments (a sentence cut by links and bold words is one, with marks
`⟦0⟧…`), nearest the screen first, written into the same text nodes, `restore()` puts them back. The server side generalises
`PageTranslations` (`translate.ts`) with a mode: `simplify` has `simplifySystem(level, lang)`, the same `numbered` and `parseAnswer`,
batches (`FIRST_CHARS`, `BATCH_CHARS`) and cache (key: mode, level, language, words). The language is the page's (`tab.lang`,
`langdetect.ts`), told to the model as "answer in the language the text is in". **Plain** follows plain-language rules (one idea a
sentence, active voice, everyday words, nothing left out); **Simple** is about CEFR B1 (short sentences, no idioms, a term explained in a
clause); **Very simple** about A2 (very short sentences, common words; a detail may be merged, a sentence is never dropped). New:
`faithful(source, output)` accepts a segment only if every number, quoted string and web or email address of the source is in it, every
capitalised word not at a sentence start is too (scripts without capitals: numbers and quotes), and its length is 0.5 to 1.6 times the
source's; a segment that fails keeps its words. `TabTranslation` gains `kind` and `level`. The terms pass is one call over the passages
(Shared) that returns up to 25 `{term, explanation}` (at most 20 words, in the article's language), placed with the `term` mark, first
occurrence only, kept for the tab. Routes: `POST /api/browser/browsing/tabs/:id/simplify {level}`, `DELETE …/simplify`, `POST …/terms`. In
reader view the rewrite runs on the article's text nodes through the `root` argument, so menus and footers are neither rewritten nor paid
for.

*What the studies say, and what ships.* Extra-wide letter spacing helped children with dyslexia in [Zorzi et al.
(2012)](https://pubmed.ncbi.nlm.nih.gov/22665803/), whose compared lines differed in length; a replication found fewer errors and no speed
gain, and [Galliussi et al. (2020)](https://pmc.ncbi.nlm.nih.gov/articles/PMC7188700) found no general speed gain from spacing, no effect
of a dyslexia-friendly letterform, and slower reading when letters were spaced without more space between words. Shorter lines raised
speed in [Schneps et al. (2013)](https://pmc.ncbi.nlm.nih.gov/articles/PMC3734020). A [2026
meta-analysis](https://strathprints.strath.ac.uk/97732/1/Azzarello-etal-AD-2026-Does-font-improve-reading-in-dyslexic-children-meta-analysis.pdf)
(15 studies, N = 688) found no substantial benefit of dyslexia-friendly fonts over ordinary ones, as did the [OpenDyslexic
study](https://pmc.ncbi.nlm.nih.gov/articles/PMC5629233). [Rello and Baeza-Yates (2013)](https://doi.org/10.1145/2513383.2513447) found
that 48 readers with dyslexia did better with sans-serif, monospaced and roman type than with serif or
italic. Digital rulers sped up readers with dyslexia and helped many others in a study of [177
readers](https://research.adobe.com/publication/digital-reading-rulers-evaluating-inclusively-designed-rulers-for-readers-with-dyslexia-and-without).
[Lexend](https://design.google/library/lexend-readability) rests on its designer's own tests, and no independent test of [Atkinson
Hyperlegible](https://en.wikipedia.org/wiki/Atkinson_Hyperlegible) was found. So **Easy to read** ships as a layout, not a font: letter spacing
+0.05 em with word spacing +0.2 em (words always spread at least three times as far as letters), line height 1.8, a column of about 28 em
(50 to 60 characters), left-aligned, text at least 18 px, italics upright in bold, paragraphs 1.4 em apart, in the chosen **Serif** or
**Sans** font. OpenDyslexic is not added; Lexend and Atkinson Hyperlegible can come later as choices under **Font**, loaded by the
`FontFace` API from the app's bytes, which a page's font rules do not block (to confirm in the first build). The label says "Easy to
read", never "dyslexia mode".

**Privacy and cost.** A level sends the page's visible text, in batches, to the helper model (Claude Haiku online on Automatic; a model on
this computer keeps it here), and the popover says so. A 1,500-word article is about four calls (a whole news page with menus up to ten;
in reader view the article only), the terms pass one more, and the cache means going back to a level repeats nothing. The ruler and **Easy
to read** are CSS and a script: no call, and three more fields in `ReaderPrefs` (`easy`, `ruler`, `level`).

**Hard parts.** (1) *A simpler text can say something else.* Simplifiers insert claims and drop key information, and the usual metrics
miss it ([Devaraj et al. 2022](https://arxiv.org/abs/2204.07562); [BLESS](https://arxiv.org/abs/2310.15773) found models that score well
by copying or by hallucinating). Answer: `faithful()` rejects what changes a number, name or quote; the original is one press away; the
popover says "A simpler text may leave out detail: check what matters." (2) *Live pages and forms.* Answer: the translate machinery skips
editable fields, code and `translate="no"` and watches for changes. (3) *Words that must not move* (a recipe's quantities, a clause).
Answer: the number and quote check, and **Plain**, which drops nothing, is offered first.

**First version.** Three levels on a page and in reader view, **Show original**, the chip, **Easy to read**, the band ruler, **Explain
hard words**. Later: an underline ruler, Lexend and Atkinson Hyperlegible, rewriting an already translated page, a level kept per site, a
second model call for risky segments.

**Done when.** `simplify-test.ts` (a fake `ask`, as `translate-test.ts`): the prompt names the level and the page's language; an answer
that loses a number, name or quote is refused and its segment keeps its words; **Show original** gives the text nodes back byte for byte;
the same level twice calls the model once; a private tab gets 409. `reader-aids-test.ts`: `readerCss` with **Easy to read** has word
spacing at least three times letter spacing and a measure of at most 30 em; the band follows a pointer move, ↓ and a selection change, and
goes when off; an explained term opens on click and Enter. On 20 articles (ten English, ten other languages) the mean sentence length
falls by at least 10 %, 25 % and 40 % at the three levels, with no accepted segment missing a number of its source (targets to tune).

**Size.** M.

---

## Quiz me on this page

*Turns an article or a video's captions into cards and a short quiz you keep and review on a schedule, on the computer or the phone;
replaces the page-to-card add-ons for Anki and the flashcard features of Quizlet and Readwise.*

**How you use it.** Right-click an article or YouTube page and choose **Quiz me on this page**, or press **Quiz me** at the foot of reader
view's **Aa** panel. The column beside the page opens with **Quiz me**: "The article's text went to Claude Haiku", a progress line, then
about ten cards (a question and its answer, or a sentence with a gap), each with the passage it came from under it, and five
multiple-choice questions. Cards are ticked: edit one's words, untick the ones you do not want, **Show in page** marks its passage, **Add
to deck** picks a deck (the last used for this site, **New deck** named after the page) and a project or **No project**. **Take the quiz**
plays the five questions in the column, and a wrong answer has **Add as a card**. In **Highlights**, **Make cards** on a page's highlights
(or the ticked ones) does the same from your words and notes; its button says "The words of 12 highlights and your notes go to Claude
Haiku". Reviewing is on the **Study** page (`/study`, on a computer or a phone; opened from the column, the daily note and the search box, with no place in the rail until people use it): due cards one at a time, **Show answer**, then **Again**,
**Hard**, **Good**, **Easy** (keys 1 to 4), with the passage and **Open the page** under the answer. At most one notification a day says
how many are due.

**How it works.** Today the `quiz` and `flashcards` answer cards (`shared/answer-ui/learn.ts`, `web/src/components/answer/uis/learn.tsx`)
keep their marks only in the open card; the ready-made **Quiz** app (`server/apps/templates-more.ts`) writes a quiz about a *topic* from
Wikipedia, not from a page; the `study-coach` skill's flashcard page (`save_page`, boxes at 1, 3, 7, 14, 30, 60 days, about 1,500 cards)
sends nothing when cards are due. So cards get a store of their own: `server/study/` with `study_decks (id, title, project)`, `study_cards
(id, deck, kind 'qa'|'cloze', front, back, source_url, quote, prefix, suffix, start_s, scheduling fields)` and `study_reviews (card, at,
grade, elapsed_days, state)` in the app's database (the project is the project's id, `server/spaces/`). The review page draws `front` and
`back` with the answer cards' Markdown and maths, and the column's quiz is the `quiz` card's own component.
- `POST /api/browser/browsing/tabs/:id/quiz {kinds?, count?}` makes passages (Shared) and asks the helper for up to 12 cards and 5
  questions over at most 12,000 characters (longer: up to three parts, one call each, the panel says which part). Each item names its
  passage and a quote; a quote not in the passage drops the item. `POST /api/study/decks/:id/cards` adds the ticked ones (address through
  `highlightKey`, quote with its 32-character context, a video's start time) and skips a front already in the deck.
- Scheduling is FSRS on the server, so every device shares it. It is written in `server/study/fsrs.ts` without a dependency, as FSRS-6 with
  ts-fsrs 5.x's `fsrs({request_retention: 0.9})` (the default parameters, learning steps 1m and 10m, relearning 10m, no fuzz, short-term
  memory on), and held to ts-fsrs itself by `fsrs-test.ts`: `server/study/fsrs-fixture.json` (made by `scripts/study-fsrs/make-fixture.mjs`
  with ts-fsrs 5.4.2 installed in a scratch folder) has 31 sequences of reviews, and every state, due time and the stability and difficulty
  must match. No dependency was added because [ts-fsrs 6 needs Node 24 or
  later](https://github.com/open-spaced-repetition/ts-fsrs/blob/main/packages/fsrs/README.md), while Hydor's floor is 22.12 (`package.json`),
  and 5.x would be one more package to keep for about two hundred lines. FSRS is [Ye et al. (KDD 2022)](https://doi.org/10.1145/3534678.3539081)'s
  model; the log in `study_reviews` allows fitting parameters later.
- `GET /api/study/queue?deck&limit` (due first, then new ones up to the day's limit, 10 at first), `POST /api/study/cards/:id/review
  {grade}`, `POST /api/study/cards/:id/open` (the desktop browser shows the source and marks the passage for a moment; nothing is saved as
  a highlight).
- The reminder: an hourly `.unref()` timer (as in `server/index.ts`) at the person's hour (9:00 at first, `userTimezone`) calls
  `push.send` once when five or more cards are due, nothing was reviewed today and no push went today (a `kv` key per day); it opens
  `/study`. `NotifyEvent['kind']` has `done`, `waiting`, `failed`, so a `study` kind is added with its words in `shared/notice.ts`. It is
  off until switched on in **Settings → Notifications → Cards to review** (a line offers it after the first deck).
- YouTube: the player's caption URLs answer 200 with an empty body unless the request carries a token bound to the video ([a 2026
  write-up](https://dev.to/jamhimself/why-your-youtube-transcript-scraper-started-returning-empty-strings-and-how-to-fix-it-in-2026-20ed)),
  so the script does what Firefox's own page extractor does
  ([`YouTubeExtraction.sys.mjs`](https://searchfox.org/firefox-main/source/toolkit/components/pageextractor/YouTubeExtraction.sys.mjs)):
  read the transcript segments if the panel is open, else press the page's **Show transcript** button (found by its place under the
  description, never by its label, which is in the person's language), wait up to three seconds for `transcript-segment-view-model`
  (or the older `ytd-transcript-segment-renderer`), read text and times, and close the panel it opened (found from a segment, because
  its `target-id` has changed more than once; today the segments sit in `PAmodern_transcript_view`). That click on the page's own
  button is the only thing pressed. No button: "This video has no captions to read". The selectors change often, so they sit in one
  object (`SELECTORS` in `server/browser/reading/youtube.ts`) with a test on both generations' markup. Read from live watch pages on
  4 December 2026 (three videos, one with Korean captions): the words are in a `span[role="text"]` (the class Firefox's reader and
  older notes name, `yt-core-attributed-string`, was already gone: a first version using it read nothing), the time in
  `.ytwTranscriptSegmentViewModelTimestamp` beside a spoken label of it that is not part of the words. The captions become passages of
  about 45 seconds with their start in seconds; a card keeps it (`startS`), **Open the page** in Study opens the video at `&t=83s`,
  and **Show in page** is not offered for a video.
- `POST /api/study/from-highlights {ids}` sends up to 40 highlights and their notes (12,000 characters) in one call; each highlight is its
  own passage and quote, and a note is offered as the answer.

**Privacy and cost.** **Quiz me** sends the article's text (up to 12,000 characters) or the transcript to the helper model: one call,
three at most, no search. Decks, cards and the log stay in the app's database, about 1 KB a card (10,000 cards, 10 MB); they are not
memory notes, wiki articles or knowledge documents, and agents are refused `/api/study/` (added to the refused routes in `server/guide/api.ts`: the cards show what the person browsed). The
reminder carries a count, no card text. Phone reviews go to the person's Hydor server (`docs/remote-access.md`).

**Hard parts.** (1) *Wrong or trivial cards.* Answer: each shows its passage, a card whose quote is not in the page is dropped, nothing is
added until ticked and it can be edited. Testing beat restudying after a delay in [Roediger and Karpicke
(2006)](https://pubmed.ncbi.nlm.nih.gov/16507066/), so only good cards pay. (2) *Reminder fatigue.* Answer: off at first, one push a day
at most, none when nothing is due or you reviewed, a floor of five cards. (3) *The computer is the server.* The desktop app's server must
be reachable from the phone and awake for a push. Answer: the first version needs that; a later one downloads today's queue (up to 100
cards) and sends reviews back. (4) *Duplicates across pages.* Answer: exact match now; "similar card in this deck" from the local
embedding model (`server/memory/embed.ts`) later.

**First version.** Cards and the 5-question quiz from an article, **Add to deck**, the **Study** page with FSRS and a phone layout, the
daily push, **Cards from my highlights**. Later: video captions if the transcript reading proves stable (it can ship as a second step),
offline reviews, fitted parameters, **Send to agent** for cards you keep missing, a deck row on the project's page.

**Done when.** `study-test.ts`: a new card is due now; **Good** moves it forward, **Again** back with a lapse; intervals grow with
**Good**; the new-card limit holds; each answer logs a row; the duplicate is skipped; the push fires at the set hour once a day, not when
nothing is due or after a review (a fake clock). `quiz-me-test.ts` (fake helper): an item whose quote is not in the page is dropped; the
count is capped; a private tab gets 409; agents 403. `youtube-transcript-test.ts`: both segment generations read from a saved page, and a
page with no button gives the plain message. `/study` is looked at on a phone at 364 and 334 px. On 20 articles at most 15 % of items are
dropped for a missing quote, and a person judges at least 90 % of 50 kept cards answerable from their passage alone (targets).

**Size.** L.

---

## Paper mode

*Recognises a paper on a publisher's page, a preprint server or a PDF and offers its record, a free copy, who cites it, what you already
keep and a place to save it; replaces [Zotero Connector](https://www.zotero.org/support/connector) and
[Unpaywall](https://addons.mozilla.org/firefox/addon/unpaywall/).*

**How you use it.** On a paper's page a **Paper** chip appears at the end of the address box (after the translate and reader buttons; it
is not there in private tabs, or on a page that is not a paper). Press it: the column beside the page opens with **Paper**: the title, the
authors, venue and year, the DOI as a link, the abstract folded; then rows **Save to a project**, **Free copy**, **Cited by 129,705**,
**You have these**, **Copy citation** (**BibTeX**, **APA**) and **Ask about this paper**. **Save to a project** has the project picker
(the one **Save** uses), a **Paper PDF** tick and **Let this project's agents read it** (off). **Free copy** says "Open copy: neurips.cc"
with **Open** and **Save PDF**, or "No free copy known". **Cited by** opens ten citing papers, **Most cited** or **Newest**, each with
**Open** and **Save**. **You have these** lists up to five papers from your projects that are close, with their project and whether you
have read them, or says "Already in Thesis" at the top when it is the same paper.

**How it works.** *Recognising* is local and runs after each load beside the reader-view check (`CHECK_AT`): one `Tab.evaluate` reads the
page's `<meta>` tags, Highwire Press first (`citation_title`, `citation_author`, `citation_publication_date`, `citation_doi`,
`citation_pdf_url`, `citation_journal_title`…), then `bepress_citation_*`, `prism.*` and Dublin Core, as [Google Scholar's
guidelines](https://scholar.google.com/intl/en/scholar/inclusion.html) list them (a page needs a title, the first author's name and a
year, or it counts as having none), and the DOI names Unpaywall's extension reads ([`citation_doi`, `doi`, `dc.identifier`,
`rft_id`…](https://help.openalex.org/access/unpaywall.md)); JSON-LD `ScholarlyArticle`; a DOI or arXiv id in the address (`doiIn`,
`arxivIn` in `server/papers/resolve.ts`); address patterns for arXiv (`abs`, `pdf`, `html`), ACL Anthology, OpenReview (`forum`, `pdf`
with `id`), bioRxiv and medRxiv (`/content/10.1101/…`); a tab showing a PDF whose address holds a DOI. The chip shows on two signals or
one strong one (a known host, or a DOI). Nothing leaves the computer until the chip is pressed. Pressing it builds the record from the
tags with no request at all (`bibText`, `bibKeyFor` in `shared/latex-bib.ts`), then fills the gaps from `readPaper(…, {text: false})`, the
same record the research apps use (arXiv, Crossref and doi.org, OpenAlex).
- **Free copy**: the same OpenAlex work carries Unpaywall's answer (`open_access`, `best_oa_location`; OpenAlex says Unpaywall now runs
  [on the same database](https://help.openalex.org/access/unpaywall.md)); checked on a real DOI, `GET /works/doi:{doi}?select=id,
  cited_by_count,cited_by_api_url,open_access,best_oa_location` returns the open location, with `pdf_url` null when only a landing page is
  known. So Unpaywall itself is not called: it asks for the caller's email address (`api.unpaywall.org/v2/{DOI}?email=…`), which Hydor
  does not give an outside service on its own (`resolve.ts` asks it only when `HYDOR_CONTACT_EMAIL` is set).
- **Cited by**: the count is free in the record; the list is `cited_by_api_url`, `GET
  /works?filter=cites:{id}&sort=cited_by_count:desc&per_page=10&select=…` (checked: the filter works without a key; `cites` is the older
  name of `referenced_works`).
- **Save to a project**: papers are kept today as the **Reading list** app's `papers` records (`server/papers/list.ts`, `READING_LIST =
  'tpl:reading-list'`), each with its project, status, tags, BibTeX, PDF in the list's own folder and Zotero sync, shown on the project's
  page and in its read-only share. The literature matrix is a spreadsheet made from them and the LaTeX editor reads a `.bib`. So the one
  place is that list: `POST /api/browser/browsing/tabs/:id/paper/save {project, pdf, agents}` calls `keepPapers` (`findSame` finds a paper
  by DOI, arXiv id, key or title and year, so saving twice completes the record) and, with **Paper PDF**, saves the PDF **with the tab's
  own sign-ins** as **Save image to a project** does (a publisher's PDF through the person's institution works, up to 50 MB), else the
  open copy through `readPaper`'s public fetch. **Let this project's agents read it** adds the PDF to the project's knowledge documents.
  Records written under `tpl:reading-list` should show without the app being installed; this is to confirm in the first build.
- **You have these**: the list's records, matched on the computer: with search by meaning on, the title and abstract are embedded with
  memory's local model (`server/memory/embed.ts`) into a private table `paper_vectors`, as `meaning.ts` does for history; otherwise by
  shared title words through `findPapers`. Five at most, above a similarity floor.
- **Copy citation**: BibTeX as built; APA 7 formatted in a small function (journal article, preprint, conference paper); more styles later
  from CSL.
- **Ask about this paper**: starts a session (the agent last used, as **Ask** does) with the record and the paper's text from `readPaper`
  (an open copy or the page itself), written to a file like `snapshot`; the session is an ordinary one, and only the paper goes, not the
  tab.

**Privacy and cost.** No model call, except in the session you open. The press sends the DOI or arXiv id (or the title when there is no
id) to Crossref and OpenAlex (and arXiv), and a list call for **Cited by** when its row is opened. OpenAlex [bills by
use](https://help.openalex.org/access/example-costs/): single-work lookups are free, a list call costs $0.0001, and without a key the
day's budget is $0.10 shared by every user on the same IP address (about 1,000 list calls), $1 a day with a [free
key](https://help.openalex.org/api/authentication/) (10,000). A key is the person's own, kept in the vault, never
made up from their address by the app; its absence shows as "OpenAlex's allowance for today is used up" on **Cited by**, the count
staying. A record kept in the Reading list takes a few KB; a vector 0.3 KB.

**Hard parts.** (1) *Pages that look like papers and are not, and papers whose tags are thin.* Answer: the chip needs a title, a name and
a year or a DOI; **Never on this site** in the chip's menu; the record is shown as read, with what is missing marked, never guessed. (2)
*Paywalls.* Answer: the server fetches only open copies; a licensed PDF is read by the tab with the person's own sign-in and goes only
into their project; nothing is bypassed. (3) *Zotero users.* Answer: the Reading list syncs with Zotero's API (`server/papers/zotero.ts`),
so a paper saved here reaches Zotero at the next sync; the Zotero Connector can still be installed as a Chrome extension in this browser
and does not clash with the chip. Books, theses and news items, which Zotero's site translators cover, are not covered here.

**First version.** The chip, the record from tags and ids, **Save to a project** with PDF, **Free copy**, **Cited by** (count and ten),
**You have these** (title words first), **Copy citation** (BibTeX, APA), **Ask about this paper**. Later: a PDF with no id (read its first
page for the DOI), the paper's references with ones you have marked, CSL styles, a **Send to Zotero now** button, the OpenAlex key
setting, local vectors by default.

**Done when.** `paper-detect-test.ts` on saved pages: a Nature-style page with Highwire tags, an arXiv abstract, an ACL Anthology page, an
OpenReview forum, a bioRxiv page, a Dublin Core only page and an ordinary article (no chip). `paper-routes-test.ts` (fake fetch): the
record comes from tags with no request; **Cited by** builds `filter=cites:`; a 429 leaves the count; saving twice leaves one record; a
private tab answers 409; agents 403. `paper-match-test.ts`: a paper matches itself and a close one above the floor and not an unrelated
one.

**Size.** M.

---

## Check this page's claims

*Picks the claims in an article worth checking, looks for evidence on other sites and says what the sources show, never "true" or "false";
replaces [Ground News' extension](https://addons.mozilla.org/en-US/firefox/addon/ground-news-bias-checker/) and its other-outlets view,
without ratings of Hydor's own.*

**How you use it.** Right-click an article page and choose **Check claims**, or press **Check claims** at the foot of reader view's **Aa**
panel. It never runs by itself. The first time, a small card says what happens: "The article's text goes to Claude Haiku; up to eight
claims are searched on Naget Search, without the page's own site. About 10 model calls and 10 searches." The column beside the page opens
with **Check claims** and a progress line (**Reading**, **Picking claims**, **Searching 3 of 8**, **Weighing**) with **Stop**. Each claim
is a card: the claim in a sentence of its own, the article's words under it, then the evidence (a quote and the site, date and link of
each source), and last a line, **Supported**, **Disputed** or **Not enough evidence**, with a short reason. The claims are underlined in
the page, in reader view too: solid for supported, wavy for disputed, dotted for not enough; a right-click on one has **Show this check**,
and **Show in page** on a card scrolls to it. **How others cover it** in the column's header searches for the same story elsewhere and
lists up to six outlets, each with one line on what it stresses, its date, a link and the words the line rests on. **Dig deeper** on a
claim hands it to the **Deep research report** app.

**How it works.** `POST /api/browser/browsing/tabs/:id/claims`, then in the job (Shared):
1. *Pick.* One helper call over the passages (12,000 characters): up to eight claims that state a checkable fact (a figure, a date, an
   event, a scientific or medical statement, an attributed quote), none that is an opinion, a forecast or something the article itself
   cites a source for; each returned as `{claim, passage, quote, kind, queries[≤2], story}`. The claim is rewritten to stand alone (who,
   what, when). A quote not in its passage drops the claim.
2. *Search.* For each claim one or two queries through the web search of `server/search/`, three at a time: **News** and **Reference** for
   events and figures, **Academic** added for scientific and medical claims (the categories `naget.ts` knows: `news`, `reference`,
   `academic`), with `excludeSites` = the page's site and `snippets: 'filtered'`, which returns the sentences of each page that answer the
   query, so no page is fetched. Results whose snippet repeats the article (a run of 25 or more words in common) are dropped as copies,
   and two sources sharing such a run count as one. Naget's anonymous allowance is free by day and per network; its remainder is read from
   `readCredits`, and when it ends the panel says which claims were left unchecked.
3. *Weigh.* One helper call for each claim, three at a time, over the claim and at most six evidence items `[n] site, date, sentences`; it
   returns `{stance per item: for|against|unrelated, quote per item, reason}`. **The label is set by code, not by the model**: a quote
   counts only if `quoteIn` finds it in the item; **Supported** needs verified quotes "for" from at least two different sites;
   **Disputed** needs a verified quote "against" from at least one site (both "for" and "against" give **Disputed** with both shown);
   anything else is **Not enough evidence**, including fewer than two usable results. A claim about a date or figure is shown with its
   evidence's dates.
4. *Cover.* The **How others cover it** button runs `coverage`: one news search on `story` (the claims call's story line) with the page's
   site left out and a window of seven days either side of `publishedTime`, up to ten results, then one helper call that marks which
   results are the same story and writes one line each ("leads with the cost; adds a quote from the mayor") of at most 25 words, with a
   quote of at most 15 words from the snippet that the line rests on, checked by `quoteIn`. No political leaning, no rating and no "left
   out" claims. Ground News' ratings are the average of [AllSides, Ad Fontes and Media Bias/Fact
   Check](https://ground.news/rating-system); Hydor imports none of them.
5. *Dig deeper.* `POST /api/apps/tpl:deep-research/runs` with `{topic: the claim with the article's title, site and date, focus: "Check
   this claim against independent sources; leave out {site}", depth: "Thorough", review: false}`; the card gets **Open the report** when
   the run ends.
6. Results stay in memory for the tab and in a table `browser_claim_checks (page key, text hash, json, at)` of the last 20 pages for 30
   days, so reopening a page shows them again without paying twice; **Clear browsing data** clears it. Routes: `…/claims`,
   `…/claims/coverage`, `DELETE …/claims` (removes the underlines). The three labels follow [FEVER](https://aclanthology.org/N18-1074/)'s
   Supported, Refuted and Not Enough Info, with "Disputed" for "Refuted" because a web search shows that sources disagree, not that a
   claim is false.

**Privacy and cost.** The whole article text (up to 12,000 characters) goes to the helper model in the first call; after that only each
claim and its evidence go on, and only the claim's words (and two queries) go to the search provider. Per page: one pick call, up to eight
weighing calls, one more for coverage if pressed, so 9 to 10 model calls; 8 to 12 searches for claims and one for coverage. A model on
this computer keeps the model side local; the searches still go to Naget Search or the provider set in **Settings → Search**. **Dig
deeper** is an app run with its own model cost, and its button says so ("Several minutes, many model calls; sends the claim, the page's
title and site").

**Hard parts.** (1) *A wrong verdict does harm.* AI fact checks lowered belief in true headlines they called false and raised belief in
false ones the model could not judge ([DeVerna et al., PNAS 2024](https://arxiv.org/abs/2308.10800)), and an LLM with Google Search disagreed
with crowd raters on about one fact in four ([Wei et al. 2024](https://arxiv.org/abs/2403.18802); it was judged right in most of
those, so neither side is ground truth). Answer: evidence is shown first and the label last; the
label comes from verified quotes and two sites, and anything weaker is **Not enough evidence**, which is expected to be the most common
result; the panel's foot says "This is a search of other pages, not a ruling." (2) *Circular sources and copies.* Answer: the page's site
is left out, copies by text overlap are dropped, and two outlets repeating one wire story count as one. (3) *Injected instructions* in the
page or in a result. Answer: all of it is delimited data, the model has no tools, the label is code, and only search results can bring a
link. (4) *Cost on long pages.* Answer: eight claims, one or two queries each, a cap on the text, **Stop**, and the card before the first
run.

**First version.** **Check claims** with the three labels, the underlines, the panel, **Dig deeper**; **How others cover it** in the same
release if the search results prove good enough on a set of news pages, otherwise one release later. Later: reading the page of a source
when its snippet is thin, Google's [Fact Check Claim Search](https://developers.google.com/fact-check/tools/api/) for claims already
fact-checked (it needs the person's own API key), a verdict kept with a bookmark, claims in a video's captions.

**Done when.** `claims-test.ts` (fake helper and search): a claim with a quote not in its passage is dropped; **Supported** is refused
with one site, with two quotes from one site, and with a quote not in the item; **Disputed** shows both sides; fewer than two usable
results give **Not enough evidence**; the page's own site is in `excludeSites`; copies are dropped; a credits error stops the job and
names the unchecked claims; a private tab gets 409. `coverage-test.ts`: a line whose quote is not in the snippet is dropped; no rating
field exists in the answer. A saved page test finds the underlines in the page and in the reader's root, and none in `reader()`'s text. On
a fixed set of 60 claims (30 backed by two independent sources, 15 contested, 15 unverifiable), every **Supported** has two verified
quotes from two sites (a property, 100 %), at least 90 % of the verdicts the feature gives agree with the set's labels and at least 80 %
of the unverifiable ones come out **Not enough evidence** (targets to tune on the first run).

**Size.** L.
