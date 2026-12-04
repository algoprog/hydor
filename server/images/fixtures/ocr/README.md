# The text-reading evaluation set (40 pictures)

What `scripts/ocr-eval.mjs` reads to measure the character error rate of the text reader (`server/images/ocr.ts`, the worker's
`ocr` op), and what decides its default model size. **Not held out**: the rules that choose a
script recognizer for Auto (which lines count as unread, when to try Cyrillic, Greek, Korean or Arabic blindly) were revised
after a first run on these pictures raised the Cyrillic screenshots from 88% to 8%, and one picture's truth
(`photo-ja-01-imaichi`) was reordered to the order the reader's rules give a sign with two scripts on it. The numbers are
therefore what the reader scores on a set it was shaped on, not on pictures it has not seen. The detector's thresholds and
the model sizes were not changed by these results. `truth.json` has each picture's text.

| Group | Pictures | Made by |
|---|---|---|
| screenshots english | 10 | drawn by `make-screenshots.cjs` |
| screenshots greek | 6 | the same |
| screenshots cyrillic (Russian) | 6 | the same |
| screenshots japanese | 6 | the same |
| photos | 12 (3 English, 3 Greek, 3 Russian, 3 Japanese) | Wikimedia Commons, below |

**Screenshots.** Web pages with text written for this set, drawn by Electron as a browser draws a page: eight layouts (an article,
a settings form, a chat, a mail list, a dialog, a product, a table, a page of instructions), several fonts and sizes, light and dark
themes, one at 1,600 × 1,000. Their text is known exactly, since the page is made from it (`truth.json`: one line of it to a line,
rows of a list or a table joined by a space, as the reader joins boxes on one row). To draw them again:
`xvfb-run -a desktop/node_modules/.bin/electron --no-sandbox server/images/fixtures/ocr/make-screenshots.cjs <folder>`.

**Photos.** Signs from Wikimedia Commons, each cut down to at most 1,280 pixels on a side, the text of each written out by eye
(upper case where the sign is upper case; the writing on a sign that is not legible is left out):

| File | Source | Author | Licence |
|---|---|---|---|
| `photo-en-01-hotdogs.jpg` | [Hahndorf (AU), Bakery Wunderbar -- 2019 -- 0680.jpg](https://commons.wikimedia.org/wiki/File:Hahndorf_(AU),_Bakery_Wunderbar_--_2019_--_0680.jpg) | Dietmar Rabich | CC BY-SA 4.0 |
| `photo-en-02-pharmacy.jpg` | [Pharmacy sign - Cheap Street - geograph.org.uk - 1735925.jpg](https://commons.wikimedia.org/wiki/File:Pharmacy_sign_-_Cheap_Street_-_geograph.org.uk_-_1735925.jpg) | Sarah Smith | CC BY-SA 2.0 |
| `photo-en-03-no-parking.jpg` | [No Parking on 55th Street 01.jpg](https://commons.wikimedia.org/wiki/File:No_Parking_on_55th_Street_01.jpg) | Kritzolina | CC BY-SA 4.0 |
| `photo-el-01-vria.jpg` | [Bilingual road signs outside Dimos Pierion (22082007).jpg](https://commons.wikimedia.org/wiki/File:Bilingual_road_signs_outside_Dimos_Pierion_(22082007).jpg) | Lemur12 | CC BY-SA 3.0 |
| `photo-el-02-apiranthos.jpg` | [Bilingual traffic sign greece.jpg](https://commons.wikimedia.org/wiki/File:Bilingual_traffic_sign_greece.jpg) |  | CC BY 2.0 |
| `photo-el-03-spetses.jpg` | [Entering Spetses road sign, Spetses, Greece.jpg](https://commons.wikimedia.org/wiki/File:Entering_Spetses_road_sign,_Spetses,_Greece.jpg) | Daniel Lobo | CC BY 2.0 |
| `photo-ru-01-hleb.jpg` | [Bakery sign in Tambov - 001.jpg](https://commons.wikimedia.org/wiki/File:Bakery_sign_in_Tambov_-_001.jpg) | Alexander Novikov | CC BY-SA 4.0 |
| `photo-ru-02-snt.jpg` | [07-2021. Russia, Elektrostal. Street Kollektivnaya. img-20.jpg](https://commons.wikimedia.org/wiki/File:07-2021._Russia,_Elektrostal._Street_Kollektivnaya._img-20.jpg) | Dmitry Makeev | CC BY-SA 4.0 |
| `photo-ru-03-post-plate.jpg` | [USSR street sign - 01.jpg](https://commons.wikimedia.org/wiki/File:USSR_street_sign_-_01.jpg) | Alexander Novikov | CC BY-SA 4.0 |
| `photo-ja-01-imaichi.jpg` | [Imaichi-Station Platform-Name-board 20210904 152813.jpg](https://commons.wikimedia.org/wiki/File:Imaichi-Station_Platform-Name-board_20210904_152813.jpg) | MaedaAkihiko | CC BY-SA 4.0 |
| `photo-ja-03-kanmon.jpg` | [Japanese Road Sign 119 (Street name).jpg](https://commons.wikimedia.org/wiki/File:Japanese_Road_Sign_119_(Street_name).jpg) | Kiyok | CC BY-SA 3.0 |
| `photo-ja-02-jaywalking.jpg` | [No Jaywalking Japanese Street Sign.jpg](https://commons.wikimedia.org/wiki/File:No_Jaywalking_Japanese_Street_Sign.jpg) | Gary | CC BY 2.0 |

Scoring (`scripts/ocr-eval.mjs`): the text of the reading and the truth, each with every run of white space made a single space; the
character error rate is the edit distance over the length of the truth, added up over a group's pictures.
