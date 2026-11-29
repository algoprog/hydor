"""Words typed wrong: which word to look at, what it was meant to be, and how sure that is.

A noisy channel over the suggestion models: the right word is one the models find likely at that place and that a slip of the fingers
turns into what was typed. There is no word list and no rule of any language: the models' tokens are the words (chars.py finds the ones
near what was typed, by their letters). The score of a candidate against the typed word,

    odds = log P(candidate, and what follows | before) - cost of the slips - SLIP - log P(typed, and what follows | before),

goes with a few plain facts (how many tokens each is, how long the word is…) into a logistic regression fitted on corrections people
committed on GitHub against words they left alone (typo.json), which gives the chance that the word is wrong and the candidate right.
The small model does the looking; Qwen3.5 is asked only about the few words that look wrong to it (about 2 in 100 right ones).
"""
from __future__ import annotations

import heapq
import json
import math
import os
import re
import unicodedata
from dataclasses import dataclass, field
from typing import Callable, Optional, Sequence

import numpy as np

from .chars import APOSTROPHES, Aligned, CharTable, Costs, GOES_ON, STARTS, TypedWord, advance, base_char, is_word_char
from .tokbytes import PrefixIndex

SLIP = 3.9                   # minus the log of the share of words typed wrong (one in 50)
LIKELY = -8.0                # a typed word more likely than this (log) is never wrong: no slip is cheap enough
LOOK = -5.0                  # the small model's odds under which a candidate is not worth asking Qwen3.5 about
NEAR = 6.0                   # candidates this much worse than the typed word are not kept (the score may still turn them round)
DEEPEST = -38.0
GOOD = 2.0                   # a whole-word candidate this much better than the typed word: words of several tokens are not looked for
STEPS = 8                    # rows read for words of several tokens
REST = 2.0                   # what a letter still to come is taken to cost, in that search (the longer beginnings first)
SCORED = 2                   # candidates the language model scores
LISTED = 4.0                 # odds in favour of a listed correction (misspellings.json): the models have read such misspellings so often that they find them likely
NAME = 0.5                   # the least chance for a word with a capital inside a sentence: most are names
LONGEST = 24
FOLLOWS_WORD = re.compile(r'\s+(\S+)')
NO_SPACES = ('CJK', 'HIRAGANA', 'KATAKANA', 'THAI', 'LAO', 'KHMER', 'MYANMAR', 'TIBETAN', 'BOPOMOFO')
OPENING = '"\'“‘«(¿¡„‚—–-[{'
CLOSING = '.,;:!?…"\'”’»)]}—–-'
HEX = re.compile(r'^[0-9a-f]+$')


@dataclass
class Target:
    """The word to look at."""
    start: int                # where it begins in the text before the caret
    typed: str                # as it stands, with its letters after the caret
    lead: str                 # the whitespace before it
    tail: str                 # what comes after it, as far as it is known
    open: bool                # it is still being typed
    plain: bool = False       # the text before it has no accents
    name: bool = False        # it has a capital inside a sentence


@dataclass
class Fix:
    target: Target
    word: str
    conf: float


@dataclass
class Candidate:
    word: str
    path: tuple
    lp: float                 # its log-probability so far, without its end
    cost: float

    @property
    def score(self) -> float:
        return self.lp - self.cost


# ---- which word ------------------------------------------------------------------------------------------------------------
def _run_left(s: str) -> int:
    """Where the word characters at the end of s begin."""
    i = len(s)
    while i > 0 and is_word_char(s[i - 1]):
        i -= 1
    return i


def _run_right(s: str) -> int:
    i = 0
    while i < len(s) and is_word_char(s[i]):
        i += 1
    return i


def word_at(before: str, after: str = '', apart: bool = False, typing: bool = True) -> Optional[Target]:
    """The word at the caret (its letters after the caret included), else the one just before it with only closing punctuation and spaces
    between; None when there is none there. `apart`: the letters after the caret are another word. `typing`: the word at the caret's end
    may go on (otherwise the caret only rests there)."""
    joined = '' if apart else after[:_run_right(after)]
    i = _run_left(before)
    if i < len(before):
        typed = before[i:] + joined
        rest = after[len(joined):]
        tail = (' ' if apart and after else '') + rest
        return _target(before, i, typed, tail, typing and not joined)
    j = len(before)
    while j > 0 and before[j - 1].isspace():
        j -= 1
    k = j
    while k > 0 and j - k < 3 and before[k - 1] in CLOSING and not is_word_char(before[k - 1]):
        k -= 1
    if k == 0 or not is_word_char(before[k - 1]):
        return None
    i = _run_left(before[:k])
    return _target(before, i, before[i:k], before[k:] + (after if after[:1] else ''), False)


def _target(before: str, i: int, typed: str, tail: str, open_: bool) -> Optional[Target]:
    # an apostrophe at either end is a quotation mark
    while typed and typed[0] in APOSTROPHES:
        typed, i = typed[1:], i + 1
    while typed and typed[-1] in APOSTROPHES and not open_:
        typed, tail = typed[:-1], typed[-1] + tail
    if not typed or i > len(before):
        return None                                    # nothing left, or it begins after the caret
    lead_end = i
    while lead_end > 0 and before[lead_end - 1] in OPENING:
        lead_end -= 1
    j = lead_end
    while j > 0 and before[j - 1].isspace():
        j -= 1
    head = before[:j].rstrip()
    name = typed[:1].isupper() and bool(head) and head[-1] not in '.!?:…' and '\n' not in before[j:i]
    return Target(i, typed, before[j:i], tail, open_, unaccented_writer(before[:j]), name)


def _spaced_script(word: str) -> bool:
    for c in word:
        if ord(c) < 0x0E00:
            continue
        name = unicodedata.name(c, '')
        if name.startswith(NO_SPACES):
            return False
    return True


def worth(t: Target, before: str) -> bool:
    """Whether a word is one to look at: letters only, not code, not a name of a thing written in capitals, in a script with spaces."""
    w = t.typed
    if not 2 <= len(w) <= LONGEST or not all(is_word_char(c) for c in w):
        return False
    if (w.isupper() and len(w) > 1) or any(c.isupper() for c in w[1:]):
        return False
    if t.start > 0 and (not t.lead or not t.lead.isspace()):
        return False                                   # joined to something (a path, an address, a bracket): the models' tokens differ there
    if t.tail and not (t.tail[0].isspace() or t.tail[0] in CLOSING):
        return False
    mark = re.match(r'[^\s\w]+(?=[\w])', t.tail)        # ".py", "/src", "-known": the word goes on past it
    if mark:
        return False
    line = before[:t.start].rsplit('\n', 1)[-1]
    if line.count('`') % 2 or before[:t.start].count('```') % 2:
        return False
    return _spaced_script(w)


def known(word: str, others: Sequence, own: Sequence) -> bool:
    """Whether the word stands elsewhere: in what others wrote (the reply, the document, the session: all already in lower case), or
    twice in what the person wrote. Names and terms are such words."""
    w = word.lower()

    def count(text: str, stop: int) -> int:
        n, at = 0, text.find(w)
        while at >= 0 and n < stop:
            end = at + len(w)
            if not (at and is_word_char(text[at - 1]) and text[at - 1] not in APOSTROPHES) and not (
                    end < len(text) and is_word_char(text[end]) and text[end] not in APOSTROPHES):
                n += 1
            at = text.find(w, at + 1)
        return n
    if any(count(t, 1) for t in others):
        return True
    left = 2
    for t in own:
        left -= count(t, left)
        if left <= 0:
            return True
    return False


# ---- what it was meant to be -------------------------------------------------------------------------------------------------
def _log(x: float) -> float:
    return math.log(x) if x > 0.0 else -60.0


class Ending:
    """The tokens that may follow the word: the first one of the text after it when that is known, else what ends a word."""

    def __init__(self, index: PrefixIndex, encode: Callable, tail: str):
        follows = re.match(r'[\s]+\S|[^\s\w]+', tail)
        self.ids = index.ends_ids
        if not tail or (tail[0].isspace() and not FOLLOWS_WORD.match(tail)):
            return
        if tail[0].isspace():
            ids = encode(' ' + FOLLOWS_WORD.match(tail).group(1) if tail[0] == ' ' else tail[:24])
            if len(ids):
                self.ids = np.asarray(ids[:1], dtype=np.int64)
        elif follows:
            lo, hi = index.range_for(tail[0].encode('utf-8'))
            if hi > lo:
                self.ids = index.sorted_ids[lo:hi]

    def lp(self, row: np.ndarray) -> float:
        return _log(float(row[self.ids].sum(dtype=np.float64)))


def path_lp(rows: Callable, ids: Sequence, ending: Optional[Ending]) -> float:
    """The log-probability of these tokens one after another (and of what follows them)."""
    lp, path = 0.0, ()
    for t in ids:
        lp += _log(float(rows(path)[t]))
        path += (int(t),)
    return lp + (ending.lp(rows(path)) if ending is not None else 0.0)


def _start(rows: Callable, encode: Callable, lead: str) -> tuple:
    """(path, its log-probability, the kind of token a word begins with) after the whitespace before a word: its last space is the
    word's own."""
    kind = STARTS if lead.endswith(' ') else GOES_ON
    ids = [int(x) for x in encode(lead[:-1] if kind == STARTS else lead)]
    return tuple(ids), path_lp(rows, ids, None), kind


def candidates(rows: Callable, table: CharTable, encode: Callable, target: Target, typed_lp: float, cancelled: Optional[Callable] = None) -> list:
    """The words near the typed one that the rows find likely, best first. typed_lp: the typed word's own log-probability."""
    w = TypedWord(target.typed)
    n = w.n
    floor = max(typed_lp - NEAR, DEEPEST)
    path0, lp0, kind0 = _start(rows, encode, target.lead)
    out: dict = {}

    def look(path, lp, at: Aligned, word: str, ids):
        chances = rows(path)[ids]
        keep = chances > math.exp(max(floor - lp, -30.0))
        ids, lps = ids[keep], np.log(chances[keep].astype(np.float64))
        if not len(ids):
            return None
        aligned, before, last, _ = advance(w, at, table.chars[ids], table.length[ids])
        whole = aligned[:, n]
        for i in np.flatnonzero((whole < Costs.most) & (lp + lps - whole > floor)):
            s = word + ''.join(map(chr, table.chars[ids[i], :table.length[ids[i]]]))
            c = Candidate(s, path + (int(ids[i]),), lp + float(lps[i]), float(whole[i]))
            if s != target.typed and (s not in out or c.score > out[s].score):
                out[s] = c
        return ids, lps, aligned, before, last

    look(path0, lp0, w.start(), '', table.words(kind0, target.typed))
    best = max((c.score for c in out.values()), default=-1e9)
    if n >= 4 and best - SLIP < typed_lp + GOOD:             # nothing good of one token: words of several, best first
        heap = [(-lp0, 0, path0, lp0, w.start(), '', kind0)]
        seq = steps = 0
        while heap and steps <= STEPS:
            if cancelled is not None and cancelled():
                break
            neg, _, path, lp, at, word, kind = heapq.heappop(heap)
            if steps and (-neg < floor or -neg < best - 1.0):
                break
            steps += 1
            rest = target.typed[max(0, int(at.row.argmin()) - 1):] if word else target.typed
            ids = table.beginnings(kind, rest)
            if word:
                ids = np.union1d(ids, table.words(kind, rest))
            found = look(path, lp, at, word, ids)
            if found is None:
                continue
            ids, lps, aligned, before, last = found
            least, left = aligned.min(1), n - aligned.argmin(1)
            bound = lp + lps - least - REST * left
            on = np.flatnonzero((left > 0) & (least < Costs.most - 3.0) & (lp + lps - least > floor))
            for i in on[np.argsort(-bound[on])][:40]:
                seq += 1
                heapq.heappush(heap, (-float(bound[i]), seq, path + (int(ids[i]),), lp + float(lps[i]), Aligned(aligned[i], before[i], int(last[i])),
                                      word + ''.join(map(chr, table.chars[ids[i], :table.length[ids[i]]])), GOES_ON))
            best = max((c.score for c in out.values()), default=-1e9)
    return sorted(out.values(), key=lambda c: -c.score)


# ---- how sure ----------------------------------------------------------------------------------------------------------------
FEATURES = ['odds', 'typed', 'cost', 'typed_one_token', 'one_token', 'length', 'margin', 'capital', 'small_odds']
BOUNDS = {'typed': (-30.0, 0.0), 'length': (0.0, 12.0), 'margin': (0.0, 8.0), 'small_odds': (-10.0, 10.0), 'odds': (-30.0, 30.0)}


def features(target: Target, n_typed: int, typed_lp: float, best: Candidate, best_lp: float, other: Optional[float], small_odds: Optional[float]) -> list:
    """The regression's inputs. other: the next candidate's log-probability less its cost; small_odds: the small model's odds less the
    language model's (None without the language model: 0)."""
    odds = best_lp - best.cost - SLIP - typed_lp
    margin = 8.0 if other is None else best_lp - best.cost - other
    d = {'odds': odds, 'typed': typed_lp, 'cost': best.cost, 'typed_one_token': float(n_typed == 1), 'one_token': float(len(best.path) == 1),
         'length': float(len(target.typed)), 'margin': margin, 'capital': float(target.typed[:1].isupper()),
         'small_odds': 0.0 if small_odds is None else small_odds - odds}
    for k, (lo, hi) in BOUNDS.items():
        d[k] = min(max(d[k], lo), hi)
    return [d[k] for k in FEATURES]


@dataclass
class Scorer:
    """The logistic regressions of typo.json, by plan ('both': the small model and Qwen3.5; 'small': the small model alone), and the
    chance from which a fix shows."""
    plans: dict = field(default_factory=dict)
    listed: dict = field(default_factory=dict)      # common misspellings (English): the word typed wrong, in lower case, and the right one

    @staticmethod
    def load(path: Optional[str] = None) -> 'Scorer':
        here = os.path.dirname(os.path.abspath(__file__))
        with open(path or os.path.join(here, 'typo.json'), encoding='utf-8') as f:
            d = json.load(f)
        if list(d.get('features', [])) != FEATURES:
            raise ValueError('typo.json is of other features than this engine computes')
        with open(os.path.join(here, 'misspellings.json'), encoding='utf-8') as f:
            listed = json.load(f)['words']
        return Scorer(d['plans'], listed)

    def right_for(self, typed: str, lang: Optional[str]) -> Optional[str]:
        """The right word for a common misspelling, in English text or where no language was guessed."""
        return self.listed.get(typed.lower()) if lang in (None, 'eng_Latn') else None

    def chance(self, plan: str, x: Sequence) -> float:
        p = self.plans[plan]
        z = p['b'] + sum(w * v for w, v in zip(p['w'], x))
        return 1.0 / (1.0 + math.exp(-min(max(z, -30.0), 30.0)))

    def shows(self, plan: str, open_: bool = False) -> float:
        return float(self.plans[plan]['open' if open_ else 'show'])


def accents_only(word: str, typed: str) -> bool:
    """Whether the two differ in nothing but accents (and case)."""
    return len(word) == len(typed) and all(base_char(a) == base_char(b) for a, b in zip(word, typed))


def unaccented_writer(before: str) -> bool:
    """Whether the text so far has no accent at all: someone who writes without them has not mistyped a word that lacks one."""
    return not any(base_char(c) != c.lower() for c in before[-600:] if is_word_char(c) and c not in APOSTROPHES)


def dress(word: str, typed: str) -> str:
    """The candidate in the typed word's case: a first capital is kept, and a capital the place does not ask for is not put in."""
    if typed[:1].isupper() and not word[:1].isupper():
        return word[:1].upper() + word[1:]
    return word


def check_word(small: Callable, large: Optional[Callable], table: CharTable, index: PrefixIndex, encode: Callable, scorer: Scorer,
               target: Target, cancelled: Optional[Callable] = None, trace: Optional[dict] = None, lang: Optional[str] = None) -> Optional[Fix]:
    """Is this finished word typed wrong? small(path), large(path): the rows of the small model and of Qwen3.5 after the text before the
    word (the whitespace before it not included); large None without Qwen3.5. lang: the text's language, when it was guessed."""
    ending = Ending(index, encode, target.tail)
    ids = [int(x) for x in encode(target.lead + target.typed)]
    typed_small = path_lp(small, ids, ending)
    listed = scorer.right_for(target.typed, lang)
    if trace is not None:
        trace.update(typed_small=typed_small, tokens=len(ids))
    if typed_small > LIKELY and not listed:
        return None
    low = target.typed.lower()
    found = [c for c in candidates(small, table, encode, target, typed_small, cancelled)
             if c.word.lower() != low and not (target.plain and accents_only(c.word, target.typed))]
    if listed:
        word = dress(listed, target.typed)
        path = tuple(int(x) for x in encode(target.lead + word))
        found = [Candidate(word, path, path_lp(small, path, None), -(SLIP + LISTED))] + [c for c in found if c.word.lower() != word.lower()]
    elif not found or found[0].score - SLIP - typed_small < LOOK - 2.0:
        return None
    found = found[:SCORED + 1]
    small_lp = [path_lp(small, c.path, ending) for c in found]
    small_odds = [lp - c.cost - SLIP - typed_small for lp, c in zip(small_lp, found)]
    if trace is not None:
        trace.update(found=[(c.word, c.cost, lp) for c, lp in zip(found, small_lp)])
    if max(small_odds) < LOOK and not listed:
        return None
    plan, typed_lp, lps = 'small', typed_small, small_lp
    if large is not None:
        plan, typed_lp = 'both', path_lp(large, ids, ending)
        lps = [path_lp(large, c.path, ending) if i < SCORED else -60.0 for i, c in enumerate(found)]
    order = sorted(range(len(found)), key=lambda i: -(lps[i] - found[i].cost))
    i = order[0]
    other = max((lps[j] - found[j].cost for j in order[1:]), default=None)
    x = features(target, len(ids), typed_lp, found[i], lps[i], other, small_odds[i] if large is not None else None)
    p = scorer.chance(plan, x)
    if trace is not None:
        trace.update(x=x, plan=plan, chance=p, word=found[i].word)
    if p < max(scorer.shows(plan), NAME if target.name else 0.0):
        return None
    word = dress(found[i].word, target.typed)
    return None if word.lower() == low else Fix(target, word, p)


# ---- a word still being typed ------------------------------------------------------------------------------------------------
OPEN_LETTERS = 4             # the letters a word needs before it is looked at while it is typed
OPEN_ROWS = 4
OPEN_REST = 1.2              # what a letter still to come is taken to cost, when the beginnings of a word are added up
OPEN_COST = 9.0              # one slip
OPEN_MARGIN = 1.0            # how much likelier (log) than every word that begins with exactly those letters


def beginning_mass(rows: Callable, index: PrefixIndex, R: bytes, max_rows: int = OPEN_ROWS) -> float:
    """The chance of any word that begins with exactly these bytes (the whitespace before it first), over the likeliest ways to split
    them into tokens: the ones that have the most letters behind them first."""
    n_lead = len(R) - len(R.lstrip())
    heap, total, seq = [(0.0, 0, 1.0, (), R)], 0.0, 0
    while heap and max_rows > 0:
        _, _, mass, path, left = heapq.heappop(heap)
        max_rows -= 1
        row = rows(path)
        lo, hi = index.range_for(left)
        if hi > lo:
            total += mass * float(row[index.sorted_ids[lo:hi]].sum(dtype=np.float64))
        for n in range(1, len(left)):
            for t in index.by_bytes.get(left[:n], ()):
                if not path and index.ws_only[t] and n == n_lead and left[:1] == b' ':
                    continue                                # a lone space before a letter is never how a word is written
                m = mass * float(row[t])
                if m > 1e-14:
                    seq += 1
                    heapq.heappush(heap, (-(math.log(m) - OPEN_REST * (len(left) - n)), seq, m, path + (int(t),), left[n:]))
    return total


def finish(rows: Callable, table: CharTable, index: PrefixIndex, path: tuple, word: str, max_tokens: int = 4) -> tuple:
    """(the whole word, the chance of its end, the path) after a token that may be only its beginning: greedy to the word's end."""
    p = 1.0
    for _ in range(max_tokens):
        row = rows(path)
        arg = int(row.argmax())
        if index.ends_word[arg] or not table.length[arg] or index.tb[arg][:1] == b' ':
            return word, p * float(row[index.ends_ids].sum(dtype=np.float64)), path
        p *= float(row[arg])
        word += ''.join(map(chr, table.chars[arg, :table.length[arg]]))
        path = path + (arg,)
    return word, 0.0, path


def check_open(small: Callable, large: Optional[Callable], table: CharTable, index: PrefixIndex, encode: Callable, scorer: Scorer,
               target: Target, cancelled: Optional[Callable] = None, trace: Optional[dict] = None, lang: Optional[str] = None) -> Optional[Fix]:
    """Is this word, still being typed, typed wrong so far? The whole word it was going to be, when one that begins nearly so is much
    likelier than every word that begins exactly so."""
    if scorer.right_for(target.typed, lang):               # the whole of a common misspelling already
        return check_word(small, large, table, index, encode, scorer, target, cancelled, trace, lang)
    R = (target.lead + target.typed).encode('utf-8')
    path0, lp0, kind = _start(small, encode, target.lead)
    exact = _log(beginning_mass(small, index, R))
    if trace is not None:
        trace.update(exact=exact)
    if exact > LIKELY:
        return None
    w = TypedWord(target.typed)
    ids = table.longer(kind, target.typed)
    chances = small(path0)[ids]
    keep = chances > math.exp(max(exact, DEEPEST) + SLIP - lp0)
    ids, lps = ids[keep], np.log(chances[keep].astype(np.float64))
    if not len(ids):
        return None
    _, _, _, reached = advance(w, w.start(), table.chars[ids], table.length[ids], reach=True)
    score = lp0 + lps - reached - SLIP
    ok = np.flatnonzero((reached > 0.5) & (reached <= OPEN_COST) & (score > exact + OPEN_MARGIN))
    if not len(ok):
        return None
    ok = ok[np.argsort(-score[ok])][:4]
    if cancelled is not None and cancelled():
        return None
    found = []
    for i in ok[:SCORED]:
        path = path0 + (int(ids[i]),)
        word, end, full = finish(small, table, index, path, ''.join(map(chr, table.chars[ids[i], :table.length[ids[i]]])))
        found.append((word, full, float(reached[i]), float(lp0 + lps[i]) + _log(end)))
    total = math.exp(min(exact, 0.0)) + float(np.exp(score).sum())
    plan = 'small'
    if large is not None:
        plan = 'both'
        exact_large = beginning_mass(large, index, R)
        row = large(path0)
        base = path_lp(large, path0, None) if path0 else 0.0
        scores = [base + _log(float(row[ids[i]])) - float(reached[i]) - SLIP for i in ok]
        total = exact_large + sum(math.exp(s) for s in scores)
        found = [(word, full, cost, path_lp(large, full, None) + _log(float(large(full)[index.ends_ids].sum(dtype=np.float64)))) for word, full, cost, _ in found]
    best = max(found, key=lambda f: f[3] - f[2])
    p = math.exp(best[3] - best[2] - SLIP) / max(total, 1e-300)
    if trace is not None:
        trace.update(chance=p, word=best[0], plan=plan, found=[(f[0], f[2], f[3]) for f in found])
    if p < max(scorer.shows(plan, True), NAME if target.name else 0.0):
        return None
    word = dress(best[0], target.typed)
    if word.lower().startswith(target.typed.lower()) or (target.plain and accents_only(word[:len(target.typed)], target.typed)):
        return None
    return Fix(target, word, min(p, 1.0))
