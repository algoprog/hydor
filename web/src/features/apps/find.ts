// The Apps page's search: how well an app, a service or a key fits the words typed, as you type. Every word must be
// somewhere in its name, its kind or what it does (in English and in the app's language, accents aside); its name
// counts most, then its kind, then the rest, and a word's start more than its middle. When nothing has every word, a
// word with another ending ("τιμολόγιο" for "τιμολόγια") or a slip in a name ("slak", "gogle calender") still finds it,
// and a whole sentence finds what has most of its telling words, also in Chinese and Japanese, written without spaces.

/** Small letters without accents (Greek's too), so "καιρος" finds "Καιρός". */
const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** The words typed, as they are compared. */
export const findWords = (q: string): string[] => fold(q).split(' ').filter(Boolean);

/** A script written without spaces (Chinese, Japanese, Korean): one letter of it says something. */
const UNSPACED = /[\u3040-\u9fff\uac00-\ud7af]/;

/** The words of a phrase written without spaces ("规划旅行": 规划, 旅行); pairs of letters where the browser cannot tell them. */
function pieces(word: string): string[] {
  if (word.length < 3 || !UNSPACED.test(word)) return [word];
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl)
    return [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(word)].map((s) => s.segment);
  const letters = [...word];
  return letters.slice(1).map((c, i) => letters[i] + c);
}

/**
 * Little words of the app's languages, as fold leaves them ("my", "eine", "για", "connect"): beside another word they
 * say next to nothing of what is looked for.
 */
const LITTLE = new RegExp(
  `^(?:${[
    /and|are|can|for|from|get|give|have|help|how|into|let|like|need|our|please|some|that|the|this|want|what|which|who|with|would|you|your/,
    /add|connect|create|find|look|make|open|search|see|set|show|use/,
    /auf|aus|bei|bitte|das|dem|den|der|des|die|ein|eine|einem|einen|einer|fur|ich|ist|kann|mein|meine|meinem|meinen|meiner|mich|mir|mit|mochte|soll|und|vom|von|was|wie|will|zum|zur/,
    /erstellen|finden|machen|nutzen|offnen|suchen|verbinden|zeigen/,
    /como|con|del|las|los|mis|necesito|para|por|puedo|que|quiero|sus|una|unas|unos/,
    /abrir|buscar|conectar|crear|criar|encontrar|fazer|hacer|usar|ver/,
    /aux|avec|dans|des|est|les|mes|mon|par|peux|pour|sur|une|veux|voudrais|vos|votre/,
    /chercher|connecter|creer|faire|ouvrir|trouver|utiliser|voir/,
    /com|das|dos|meu|meus|minha|minhas|num|numa|posso|preciso|quero|seu|seus|sua|suas|uma|umas|uns/,
    /απο|για|ειναι|ενα|εναν|ενας|θελω|και|μας|μια|μου|μπορω|που|πως|σας|σου|στα|στη|στην|στις|στο|στον|στους|της|τις|τον|του|τους|των|χρειαζομαι/,
    /ανοιγμα|ανοιξε|βρες|βρω|δειξε|κανω|συνδεση|συνδεσε|συνδεσω|φτιαξε|φτιαξω|ψαξε/,
    /[ぁ-ゖ]|から|まで|ます|です|する|したい|して|ください|私|使う|作る|探す|接続|見る|開く/,
    /的|了|我|我的|和|在|是|要|想|想要|需要|可以|请|帮|帮我|把|给|吗|怎么|如何|什么|一个|一次|用|使用|做|找|查|查找|看|打开|连接/,
  ]
    .map((r) => r.source)
    .join('|')})$`,
  'u',
);

/** Whether a word typed beside others says what is looked for: not a little one, nor one of a letter or two. */
const telling = (w: string) => !LITTLE.test(w) && (w.length > 2 || UNSPACED.test(w));

/**
 * How well one word fits a text: the whole of it, at its start, at a word's start, inside a word (two letters or more:
 * "mail" of Gmail; `inside` says what that is worth, less in a long text, where "lease" is in every "release"), or not at all.
 */
function wordFit(text: string, w: string, inside: number): number {
  if (!text) return 0;
  if (text === w) return 4;
  if (!text.includes(w)) return 0;
  // A whole word before the start of a longer one: "exam" of a quiz before every "example".
  const whole = ` ${text} `.includes(` ${w} `) ? 0.5 : 0;
  if (text.startsWith(w)) return 3 + whole;
  if (text.includes(` ${w}`)) return 2 + whole;
  return UNSPACED.test(w) ? 1 : w.length >= 2 ? inside : 0;
}

/** What is looked in, each as many times as it may be shown (its words in English and translated). */
export interface Findable {
  name: string[];
  kind: string[];
  about: string[];
}

/** The same, ready to compare: made once, since a search compares it at every letter. */
export const foldAll = (a: Findable): Findable => ({ name: a.name.map(fold), kind: a.kind.map(fold), about: a.about.map(fold) });

/** How well one word fits (0: it is nowhere): its best place, and a little for the others. `starts`: only where a word starts. */
function fitWord(word: string, a: Findable, starts = false): number {
  // A plural finds its singular too ("recipes" a recipe).
  const forms = word.length > 3 && word.endsWith('s') ? [word, word.slice(0, -1)] : [word];
  const best = (texts: string[], inside: number) => {
    let top = 0;
    for (const t of texts) for (const w of forms) top = Math.max(top, wordFit(t, w, starts ? 0 : inside));
    return top;
  };
  const parts = [best(a.name, 1) * 3, best(a.kind, 1) * 2, best(a.about, 0.4)];
  const top = Math.max(...parts);
  return top && top + 0.2 * (parts[0] + parts[1] + parts[2] - top);
}

/** Greek: its words change their ending with every use, and no name of a service is written in it. */
const GREEK = /\p{Script=Greek}/u;

/** How well a word fits each text with another ending ("Reisen" where it says "Reise"): a letter less, or two of a longer word. */
function endingFits(word: string, texts: Findable[]): number[] {
  if (!UNSPACED.test(word))
    for (let cut = 1; cut <= (word.length > 6 ? 2 : 1) && word.length - cut > 3; cut++) {
      const fits = texts.map((t) => fitWord(word.slice(0, -cut), t, true));
      if (fits.some(Boolean)) return fits;
    }
  return texts.map(() => 0);
}

/** How well it fits every word (0: one of them is nowhere in it). `a` as foldAll gives it. */
export function fitOf(words: string[], a: Findable): number {
  let total = 0;
  for (const word of words) {
    const fit = fitWord(word, a);
    if (!fit) return 0;
    total += fit;
  }
  return total;
}

/** How many letters two words differ by (one put in, left out, changed, or two swapped), up to `most`; more counts as one over. */
export function slips(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    if (Math.min(...row) > most) return most + 1;
    before = last;
    last = row;
  }
  return Math.min(last[b.length], most + 1);
}

/** How well a word fits a name it is a slip of: nothing for a short word, one letter off in a longer one, two in a long one. */
function slipFit(word: string, a: Findable): number {
  if (word.length < 4) return 0;
  const most = word.length >= 8 ? 2 : 1;
  let top = 0;
  for (const name of a.name)
    for (const w of name.split(' ')) {
      if (w.length < 4) continue;
      // Still being typed: against as much of the name as is there ("goggle" of "googlecalendar" stays far off).
      const off = Math.min(slips(word, w, most), w.length > word.length ? slips(word, w.slice(0, word.length), most) + 0.5 : most + 1);
      if (off <= most + 0.5) top = Math.max(top, 6 - 2 * off);
    }
  return top;
}

export interface Hit<T> {
  item: T;
  fit: number;
}

/** From this many words on it is a sentence: not every word has to be there, and the telling ones decide. */
const SENTENCE = 3;

/**
 * What fits the words, the best first. `close`: nothing had all of them, so these are the nearest: a name with a letter
 * or two wrong, or what has the most (and the rarest) of a sentence's words.
 */
export function findIn<T>(q: string, items: { item: T; text: Findable; weight: number }[]): { hits: Hit<T>[]; close: boolean } {
  const texts = items.map((x) => x.text);
  const rank = (fits: number[]) => items.map((x, i) => ({ item: x.item, fit: fits[i] })).filter((h) => h.fit > 0).sort((a, b) => b.fit - a.fit);
  /** Each word's fit in each thing, and what has every word. */
  const fitsOf = (words: string[]) =>
    words.map((w) => {
      const plain = texts.map((t) => fitWord(w, t));
      if (!GREEK.test(w) || !plain.some(Boolean)) return plain;
      const other = endingFits(w, texts);
      return plain.map((n, i) => Math.max(n, other[i] * 0.5));
    });
  const every = (fits: number[][]) => items.map((x, i) => (fits.every((f) => f[i] > 0) ? fits.reduce((n, f) => n + f[i], 0) * x.weight : 0));

  let words = findWords(q);
  if (!words.length || !items.length) return { hits: [], close: false };
  let sentence = words.length >= SENTENCE;
  let plain = fitsOf(words);
  if (!every(plain).some(Boolean)) {
    const apart = words.flatMap(pieces);
    if (apart.length > words.length) [words, sentence] = [apart, true];
    // One word of it says what is looked for ("my email", "connect slack"): that one.
    const says = words.filter(telling);
    if (says.length === 1 && words.length > 1) [words, sentence] = [says, false];
    plain = fitsOf(words);
  }
  const all = every(plain);
  const exact = all.some(Boolean);
  if (exact && !sentence) return { hits: rank(all), close: false };

  // Each word where it is, else with another ending, or as a slip of a name.
  const missing = plain.map((f) => !f.some(Boolean));
  const ended = plain.map((f, w) => (missing[w] ? endingFits(words[w], texts) : f));
  const fits = ended.map((f, w) => (missing[w] ? f.map((n, i) => Math.max(n, slipFit(words[w], texts[i]))) : f));
  if (!sentence) {
    const near = every(fits);
    if (near.some(Boolean)) return { hits: rank(near), close: !every(ended).some(Boolean) };
  }

  // A word many things have ("plan", "a", "the") says little, one few have says much; one that is not quite there, less.
  const say = fits.map((f, w) => {
    const has = f.filter(Boolean).length;
    if (!has || (words[w].length < 3 && !UNSPACED.test(words[w]))) return 0;
    return Math.max(0, Math.log(items.length / has)) * (LITTLE.test(words[w]) ? 0.1 : missing[w] ? 0.3 : 1);
  });
  const some = rank(items.map((x, i) => fits.reduce((n, f, w) => n + f[i] * say[w], 0) * x.weight * (all[i] ? 1.25 : 1)));
  // Only those near the best: the tail has one common word.
  return { hits: some.filter((h) => h.fit >= some[0].fit * 0.45).slice(0, 12), close: !exact };
}
