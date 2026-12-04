# Choosing the thresholds for "You've seen this before"

The chip shows when a page you open is close to something of yours: a note, a project's document or saved page, a wiki article,
a highlight. How close is close enough is a pair of numbers for each source: a cosine `T` and a stand-out `Z` (how many standard
deviations the match stands over the rest of that source). The code ships **strict provisional** values
(`server/browser/seen/thresholds.ts`) behind a Browser setting that is **off at first**. These scripts replace them with
values chosen on your own pages, labelled by you, in about an hour. Nothing leaves your computer, and no model is fitted to
your labels: they only pick two numbers per source.

What you do, once:

1. **A copy of the database**, in a folder of its own outside the repository and outside `~/.web-agent` (the scripts refuse
   both): with the app stopped, copy `hydor.db` (and its `-wal` file if there is one) there. The copy holds your notes,
   knowledge bases, highlights and history.
2. **Build the scripts** (in a checkout, not the live app's folder):
   ```bash
   OUTDIR=dist/dev node scripts/build-server.mjs scripts/browser-seen-eval/pairs.ts scripts/browser-seen-eval/label.ts scripts/browser-seen-eval/choose.ts
   ```
3. **Make the pairs.** It samples 1,000 pages of your history (spread over sites and weeks, none on the never-remembered list,
   none that looks like a sign-out or a one-time link), embeds each on this computer with the app's own model (the model must
   be set up: Settings → Memory), and keeps for each the things of yours that are close to it. At most 300 pairs are kept, the
   strongest of each source, shared between the sources.
   ```bash
   SEEN_EVAL_OUT=~/hydor-seen-eval SEEN_EVAL_DB=/path/to/copy/hydor.db node dist/dev/pairs.js
   ```
   History keeps only a page's title and address, so a page is looked at by its title (a harder test than the app's, which
   also reads the start of the article). If you have the pages' words (a crawl of your reading list, say), give them as lines
   of JSON with `--pages pages.jsonl`: `{"url": "…", "title": "…", "text": "…", "at": 1700000000000}`.
4. **Label them.** It opens a plain page on `127.0.0.1:8828`: the page you opened on one side, one thing of yours on the other,
   and the question *Useful to see when I open this page?* Press **U** (or →) for useful, **N** (or ←) for not, **B** to go back,
   **S** to skip. Each answer is saved at once to `labels.json`, so you can stop and carry on; about 300 pairs in an hour.
   ```bash
   SEEN_EVAL_OUT=~/hydor-seen-eval node dist/dev/label.js
   ```
   Label by what you would have wanted to see, not by whether it is on the same subject.
5. **Choose.** For each source it takes the lowest `T` (with the lowest `Z`) at which at least **50** labelled pages would show the
   chip and the **lower 95% Wilson bound** of their precision is at least **0.8** (46 useful of 50 gives about 0.81, 45 about
   0.79). A page counts as right when at least one of the matches the chip would carry is useful. It prints a table with the
   numbers each choice stands on, and recall (reported, not chased), and writes `catalog/seen-thresholds.json`:
   ```bash
   SEEN_EVAL_OUT=~/hydor-seen-eval node dist/dev/choose.js
   ```
   A source that cannot pass **stays off**, with its reason in the file. **No source is ever chosen on fewer than 50 shown
   pages**, however clean its labels. When pairs were left out of the labelling (the strongest 300 were kept), no bar looser
   than the weakest pair kept is chosen, because pages never asked about would show. If a source has too few labelled pairs,
   make more (`--max 500` to `pairs.js`) or leave it off.
6. **Commit** `catalog/seen-thresholds.json`: it replaces the provisional values for the sources in it and marks them chosen.
   It holds only the numbers (thresholds, counts, bounds) and the embedding model's name, never a page, a title or a note.
   The thresholds belong to the model that made the vectors: with another model, make the pairs and the labels again.

The labels, the pairs and the copy hold what you read and wrote. They stay outside the repository (the scripts refuse a
folder inside it) and are yours to delete afterwards.

Tests: `OUTDIR=dist/dev node scripts/build-server.mjs scripts/browser-seen-eval/eval-test.ts && DATA_DIR=/tmp/hydor-seen-eval-test node dist/dev/eval-test.js`
runs all of it on a made-up library, made-up pages and made-up labels.
