"""A suggestion inside a text: the likely words from the text before the caret, weighed by how well the text after it follows each.

The models read left to right, so nothing is filled in between two sides at once. nbest() lists the likely words as decoding finds them,
best first, with the paths that spell the same word added up; fitting() mixes their chances with their chances given that the text after
the caret comes right after the word (its first token, in the row each word already has for its end). Not wholly, because the word is
often not the last one the person puts in before that text: 0.4 of it was best over places with one to six words taken out.
"""
from __future__ import annotations

import heapq
from dataclasses import dataclass
from typing import Callable, Optional, Sequence

import numpy as np

from .decode import Cancelled
from .tokbytes import WS_END, PrefixIndex

MAX_ROWS = 6
WIDTH = 8                    # tokens followed from each row
MIN_MASS = 0.004
MAX_TOKENS = 8
DIRECTLY = 0.4               # how much of the chance goes to "the text after the caret comes right after this word"
_WS = b''.join(WS_END)


@dataclass
class Word:
    text: bytes              # its bytes, the typed ones first
    chance: float            # over every way the rows spelled it
    path: tuple              # the likeliest of those
    top: float               # its chance


def nbest(row_fn: Callable, index: PrefixIndex, R: bytes, max_rows: int = MAX_ROWS, cancelled: Optional[Callable] = None) -> list:
    """The likely words that begin with the typed bytes R (the whitespace before the word first), best first."""
    tb = index.tb
    heap = [(-1.0, 0, (), R, b'')]
    seq = rows = 0
    done: dict = {}

    def add(text: bytes, path: tuple, mass: float) -> None:
        w = done.get(text)
        if w is None:
            done[text] = Word(text, mass, path, mass)
        else:
            w.chance += mass
            if mass > w.top:
                w.path, w.top = path, mass

    while heap and rows < max_rows:
        if cancelled is not None and cancelled():
            raise Cancelled()
        neg, _, path, left, made = heapq.heappop(heap)
        mass = -neg
        if done and mass < 0.05 * max(w.chance for w in done.values()):
            break
        started = bool(made.strip())
        allowed = index.step_allowed(left, started)
        if not len(allowed):
            continue
        row = row_fn(path)
        rows += 1
        chances = row[allowed]
        total = float(chances.sum(dtype=np.float64))
        if not total > 0.0:
            continue
        if not left and started:                                  # the word may end here
            add(made.rstrip(_WS), path, mass * float(row[index.ends_ids].sum(dtype=np.float64)))
            total = 1.0
        if len(path) >= MAX_TOKENS:
            continue
        k = min(WIDTH, len(chances))
        top = np.argpartition(chances, -k)[-k:]
        for i in top[np.argsort(-chances[top])]:
            tok = int(allowed[i])
            if started and not left and index.ends_word[tok]:
                continue
            m = mass * float(chances[i]) / total
            if m < MIN_MASS:
                break
            b = tb[tok]
            rest = left[len(b):] if len(b) < len(left) else b''
            grown = made + b
            if not rest and b[-1:] in WS_END and grown.strip():   # the token carries the whitespace that ends the word
                add(grown.rstrip(_WS), path + (tok,), m)
                continue
            seq += 1
            heapq.heappush(heap, (-m, seq, path + (tok,), rest, grown))
    return sorted((w for w in done.values() if len(w.text) >= len(R)), key=lambda w: -w.chance)


def fitting(words: Sequence, row_fn: Callable, after_ids: Sequence, directly: float = DIRECTLY) -> list:
    """(word, chance) best first: each word's chance mixed (`directly` of it) with its chance given that `after_ids` (the first token of
    the text after the caret) come right after it."""
    if not words or not len(after_ids):
        return [(w, w.chance) for w in words]
    follows = np.array([float(row_fn(w.path)[int(after_ids[0])]) for w in words])
    chance = np.array([w.chance for w in words])
    given = chance * np.maximum(follows, 1e-7)
    given = given / given.sum() * chance.sum()
    mixed = (1.0 - directly) * chance + directly * given
    return sorted(zip(words, mixed.tolist()), key=lambda x: -x[1])
