"""The letters of every token, and how far the letters someone typed are from them: what finding a word typed wrong needs (fixes.py).

CharTable keeps, for the tokens that are letters only (with or without the space before them), their characters as code points, and a
64-bit mask of which letters they have, so the tokens that could be a typed word (or the beginning of one) with a slip or two are
found in about a millisecond, whatever the script and with no word list. TypedWord and advance() are the edit distance (Damerau, with
the slips' costs) between what was typed and many tokens at once, carried on from token to token.

The costs are minus the log of how likely a slip is given that a word was typed wrong, from 22,720 corrections people committed on
GitHub: letters left out or swapped are common, a key beside the right one less so, any other key rare.
"""
from __future__ import annotations

import unicodedata
from functools import lru_cache
from typing import Sequence

import numpy as np

MAX_CHARS = 16                       # a token with more letters is not looked at
APOSTROPHES = "'’"
FAR = 1e9


class Costs:
    """What each slip costs. A word typed wrong at all costs SLIP on top (fixes.py)."""
    missing, missing_double = 3.3, 3.6                  # a letter left out (one of a double letter)
    extra, extra_double, extra_near = 7.6, 5.0, 7.0     # a letter too many (the same again; a key beside its neighbour's)
    swap = 4.0                                          # two letters the wrong way round
    other, near, vowel = 7.7, 6.4, 5.7                  # another letter (a key beside it; a vowel for a vowel)
    case, accent, apostrophe = 2.0, 1.5, 1.5            # the same letter in another case, without its accent; an apostrophe
    first = 1.5                                         # on top, for a slip in the first letter
    most = 17.0                                         # more than this (about two slips) is another word


VOWELS = frozenset('aeiouyαεηιουωаеёиоуыэюяіїє')
# keys side by side, by layout: Latin letters as QWERTY and QWERTZ have them, Greek, Cyrillic
LAYOUTS = (('qwertyuiop', 'asdfghjkl', 'zxcvbnm'), ('qwertzuiop', 'asdfghjkl', 'yxcvbnm'), (';ςερτυθιοπ', 'ασδφγηξκλ', 'ζχψωβνμ'),
           ('йцукенгшщзхъ', 'фывапролджэ', 'ячсмитьбю'))


OWN_LETTERS = frozenset('йїў')                       # letters with a key of their own, though written as another with a mark


@lru_cache(maxsize=4096)
def base_char(c: str) -> str:
    """A letter in lower case without its accents."""
    if c.lower() in OWN_LETTERS:
        return c.lower()
    d = unicodedata.normalize('NFD', c.lower())
    return (''.join(x for x in d if unicodedata.category(x) != 'Mn') or c.lower())[:1]


def _neighbours() -> dict:
    out: dict = {}
    for rows in LAYOUTS:
        pos = {c: (r, i + (0, 0.25, 0.75)[r]) for r, row in enumerate(rows) for i, c in enumerate(row)}
        for a, (r1, x1) in pos.items():
            for b, (r2, x2) in pos.items():
                if a != b and abs(r1 - r2) <= 1 and abs(x1 - x2) <= 1.1:
                    out.setdefault(a, set()).add(b)
    return out


_NEAR = _neighbours()


@lru_cache(maxsize=20000)
def near_keys(a: str, b: str) -> bool:
    """Whether two letters are side by side on a keyboard."""
    return base_char(b) in _NEAR.get(base_char(a), ())


def is_word_char(c: str) -> bool:
    """A letter or mark of any script, or an apostrophe."""
    return c in APOSTROPHES or unicodedata.category(c)[0] in 'LM'


@lru_cache(maxsize=4096)
def _bit(c: str) -> int:
    """The bit of a letter (64 of them, shared between letters of different scripts)."""
    return 1 << ((ord(base_char(c)) * 2654435761 & 0xFFFFFFFF) >> 26)


def letters_mask(s: str) -> np.uint64:
    m = 0
    for c in s:
        m |= _bit(c)
    return np.uint64(m)


if hasattr(np, 'bitwise_count'):                 # numpy 2
    _popcount = np.bitwise_count
else:
    def _popcount(x: np.ndarray) -> np.ndarray:
        x = x - ((x >> np.uint64(1)) & np.uint64(0x5555555555555555))
        x = (x & np.uint64(0x3333333333333333)) + ((x >> np.uint64(2)) & np.uint64(0x3333333333333333))
        x = (x + (x >> np.uint64(4))) & np.uint64(0x0F0F0F0F0F0F0F0F)
        return (x * np.uint64(0x0101010101010101)) >> np.uint64(56)

STARTS, GOES_ON = 1, 2                           # a token that begins a word (a space, then letters), one that goes on (letters)


class CharTable:
    """The tokens that are letters only: their characters, how many, whether a space comes first, and which letters they have."""

    def __init__(self, tb: Sequence):
        n = len(tb)
        self.chars = np.zeros((n, MAX_CHARS), dtype=np.int32)
        self.length = np.zeros(n, dtype=np.int32)
        kind = np.zeros(n, dtype=np.int8)
        ok: dict = {}                            # code point -> is it a word's character
        for i, b in enumerate(tb):
            if not b or len(b) > 4 * MAX_CHARS + 1:
                continue
            space = b[0] == 0x20
            try:
                w = (b[1:] if space else b).decode('utf-8')
            except UnicodeDecodeError:
                continue
            if not w or len(w) > MAX_CHARS:
                continue
            for c in w:
                good = ok.get(c)
                if good is None:
                    good = ok[c] = is_word_char(c)
                if not good:
                    break
            else:
                if w.isascii() or unicodedata.normalize('NFC', w) == w:
                    self.chars[i, :len(w)] = [ord(c) for c in w]
                    self.length[i] = len(w)
                    kind[i] = STARTS if space else GOES_ON
        used = np.flatnonzero(kind)
        points, inverse = np.unique(self.chars[used], return_inverse=True)
        inverse = inverse.reshape(len(used), MAX_CHARS)
        bits = np.array([0 if p == 0 else _bit(chr(int(p))) for p in points], dtype=np.uint64)
        base = np.array([0 if p == 0 else ord(base_char(chr(int(p)))) for p in points], dtype=np.int32)
        mask = np.bitwise_or.reduce(bits[inverse], axis=1)
        first, second = base[inverse[:, 0]], base[inverse[:, 1]]
        self._of = {}
        for k in (STARTS, GOES_ON):
            at = np.flatnonzero(kind[used] == k)
            self._of[k] = (used[at], mask[at], self.length[used[at]], first[at], second[at])

    def words(self, kind: int, typed: str) -> np.ndarray:
        """The tokens that could be all of `typed`, a slip or two aside."""
        ids, mask, length, _, _ = self._of[kind]
        n = len(typed)
        return ids[(np.abs(length - n) <= 2) & (_popcount(mask ^ letters_mask(typed)) <= (2 if n <= 3 else 4))]

    def _near_start(self, typed: str, first, second) -> np.ndarray:
        t = [ord(base_char(c)) for c in typed[:2]]
        out = (first == t[0]) | (second == t[0])
        return out | (first == t[1]) if len(t) > 1 else out

    def beginnings(self, kind: int, typed: str) -> np.ndarray:
        """The tokens that could be the beginning of `typed` (a word of several tokens), a slip aside."""
        ids, mask, length, first, second = self._of[kind]
        return ids[self._near_start(typed, first, second) & (length <= len(typed)) & (_popcount(mask & ~letters_mask(typed)) <= 1)]

    def longer(self, kind: int, typed: str) -> np.ndarray:
        """The tokens that could begin with `typed` (a word still being typed), a slip aside."""
        ids, mask, length, first, second = self._of[kind]
        return ids[self._near_start(typed, first, second) & (length >= len(typed) - 1) & (_popcount(letters_mask(typed) & ~mask) <= 1)]


class TypedWord:
    """What was typed, ready to be compared: for each character a token may have, what it costs against each typed one."""

    def __init__(self, typed: str, costs=Costs):
        self.typed, self.n, self.costs = typed, len(typed), costs
        self.lower = np.array([ord(c.lower()[:1]) for c in typed], dtype=np.int64)
        self._against: dict = {}
        self.extra = np.empty(self.n)                        # what each typed character costs as one too many
        for j, c in enumerate(typed):
            before, after = typed[j - 1:j], typed[j + 1:j + 2]
            if c in APOSTROPHES:
                k = costs.apostrophe
            elif before and c.lower() == before.lower():
                k = costs.extra_double
            elif (before and near_keys(c, before)) or (after and near_keys(c, after)):
                k = costs.extra_near
            else:
                k = costs.extra
            self.extra[j] = k + (costs.first if j == 0 else 0.0)

    def against(self, point: int) -> np.ndarray:
        v = self._against.get(point)
        if v is None:
            k, c = self.costs, chr(point)
            v = np.empty(self.n)
            for j, x in enumerate(self.typed):
                if x == c:
                    cost = 0.0
                elif x.lower() == c.lower():
                    cost = k.case
                elif base_char(x) == base_char(c):
                    cost = k.accent
                else:
                    cost = k.near if near_keys(x, c) else k.vowel if base_char(x) in VOWELS and base_char(c) in VOWELS else k.other
                    if j == 0:
                        cost += k.first
                v[j] = cost
            self._against[point] = v
        return v

    def start(self) -> 'Aligned':
        row = np.zeros(self.n + 1)
        row[1:] = np.cumsum(self.extra)
        return Aligned(row, None, -1)


class Aligned:
    """How a word so far lies against what was typed: row[j] is the least cost of it against the first j typed characters; the row one
    character earlier and its last character (for two letters swapped)."""
    __slots__ = ('row', 'before', 'last')

    def __init__(self, row, before, last):
        self.row, self.before, self.last = row, before, last


def _lower(point: int) -> int:
    return ord(chr(point).lower()[:1])


def advance(w: TypedWord, at: Aligned, chars: np.ndarray, length: np.ndarray, reach: bool = False):
    """Every token's letters (chars [m, MAX_CHARS], length [m]) put after the word so far: (rows [m, n + 1], the rows one character
    earlier, last characters [m], and with `reach` the least cost at which a token had used up everything typed, at any of its
    letters [m])."""
    k, n, m = w.costs, w.n, len(length)
    rows = np.repeat(at.row[None, :], m, 0)
    before = np.repeat((at.before if at.before is not None else np.full(n + 1, FAR))[None, :], m, 0)
    last = np.full(m, at.last, dtype=np.int64)
    reached = np.full(m, at.row[n] if at.last >= 0 else FAR)
    for p in range(int(length.max()) if m else 0):
        on = np.flatnonzero(length > p)
        points, where = np.unique(chars[on, p], return_inverse=True)
        where = where.reshape(-1)
        against = np.stack([w.against(int(x)) for x in points])[where]              # [on, n]
        low = np.array([_lower(int(x)) for x in points], dtype=np.int64)[where]
        was = last[on]
        seen, back = np.unique(was, return_inverse=True)
        was_low = np.array([_lower(int(x)) if x > 0 else -1 for x in seen], dtype=np.int64)[back.reshape(-1)]
        quote = np.array([chr(int(x)) in APOSTROPHES for x in points])[where]
        missing = np.where(quote, k.apostrophe, np.where(low == was_low, k.missing_double, k.missing + (k.first if at.last < 0 and p == 0 else 0.0)))
        old, older = rows[on], before[on]
        new = np.empty_like(old)
        new[:, 0] = old[:, 0] + missing
        for j in range(1, n + 1):
            best = np.minimum(old[:, j - 1] + against[:, j - 1], old[:, j] + missing)
            best = np.minimum(best, new[:, j - 1] + w.extra[j - 1])
            if j >= 2:
                swapped = (low == w.lower[j - 2]) & (was_low == w.lower[j - 1]) & (low != was_low)
                best = np.where(swapped, np.minimum(best, older[:, j - 2] + k.swap), best)
            new[:, j] = best
        before[on], rows[on], last[on] = old, new, chars[on, p]
        if reach:
            reached[on] = np.minimum(reached[on], new[:, n])
    return (rows, before, last, reached) if reach else (rows, before, last, None)
