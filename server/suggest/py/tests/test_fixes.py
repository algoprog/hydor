"""fixes.py: which word to look at, whether it is one to check, what it was meant to be (on hand-made rows) and how sure that is.

The rows are made by hand over a small vocabulary, and the regression that says how sure is a stand-in whose chance is the logistic of the
score, so these tests say how the pieces fit together and stay as they are when typo.json is fitted again."""
import json
import os
import unittest

import helpers  # noqa: F401  (puts the package on the path)
import numpy as np

from hydor_suggest import fixes
from hydor_suggest.chars import Costs, CharTable
from hydor_suggest.fixes import (BOUNDS, Candidate, Ending, FEATURES, Fix, Scorer, Target, accents_only, beginning_mass, candidates, check_open,
                                 check_word, dress, features, finish, known, unaccented_writer, word_at, worth)
from hydor_suggest.tokbytes import PrefixIndex


# ---- which word --------------------------------------------------------------------------------------------------------------
class WordAtTests(unittest.TestCase):
    def look(self, before, after='', apart=False, typing=True):
        t = word_at(before, after, apart, typing)
        return None if t is None else (t.typed, t.start, t.lead, t.tail, t.open)

    def test_the_word_at_the_end_of_the_text(self):
        self.assertEqual(self.look('hello wrld'), ('wrld', 6, ' ', '', True))
        self.assertEqual(self.look('hello wrld', typing=False), ('wrld', 6, ' ', '', False), 'the caret only rests there: it is no word being typed')
        self.assertEqual(self.look('hello'), ('hello', 0, '', '', True))
        self.assertEqual(self.look('line\nwrld'), ('wrld', 5, '\n', '', True))
        self.assertEqual(self.look('line\n\nwrld'), ('wrld', 6, '\n\n', '', True))

    def test_after_a_space_or_punctuation_the_word_before_is_looked_at_and_is_finished(self):
        self.assertEqual(self.look('hello wrld '), ('wrld', 6, ' ', ' ', False))
        self.assertEqual(self.look('hello wrld  '), ('wrld', 6, ' ', '  ', False))
        self.assertEqual(self.look('hello wrld. '), ('wrld', 6, ' ', '. ', False))
        self.assertEqual(self.look('hello wrld, '), ('wrld', 6, ' ', ', ', False))
        self.assertEqual(self.look('hello wrld.'), ('wrld', 6, ' ', '.', False))
        self.assertEqual(self.look('hello wrld ', typing=False), ('wrld', 6, ' ', ' ', False))
        self.assertEqual(self.look('hello "wrld"'), ('wrld', 7, ' "', '"', False))
        self.assertEqual(self.look('hello (wrld)'), ('wrld', 7, ' (', ')', False))

    def test_inside_a_word_it_is_the_whole_word(self):
        self.assertEqual(self.look('hello wr', 'ld more'), ('wrld', 6, ' ', ' more', False))
        self.assertEqual(self.look('hello wr', 'ld'), ('wrld', 6, ' ', '', False))
        self.assertEqual(self.look('hello wr', 'ld', typing=False), ('wrld', 6, ' ', '', False))
        self.assertEqual(self.look('hello wrld', 'ld'), ('wrldld', 6, ' ', '', False))
        self.assertEqual(self.look('hello wr', ' more'), ('wr', 6, ' ', ' more', True), 'a space after the caret: the word ends there')

    def test_apart_the_letters_after_the_caret_are_another_word(self):
        self.assertEqual(self.look('hello wr', 'ld more', apart=True), ('wr', 6, ' ', ' ld more', True))
        self.assertEqual(self.look('hello wr', 'ld more', apart=True, typing=False), ('wr', 6, ' ', ' ld more', False))
        self.assertEqual(self.look('hello wr', ' more', apart=True), ('wr', 6, ' ', '  more', True))
        self.assertEqual(self.look('hello wrld', 'ld', apart=True), ('wrld', 6, ' ', ' ld', True))

    def test_a_quotation_mark_is_not_part_of_the_word(self):
        self.assertEqual(self.look("'quoted'", typing=False), ('quoted', 1, "'", "'", False))
        self.assertEqual(self.look("'quoted"), ('quoted', 1, "'", '', True))
        self.assertEqual(self.look("it's"), ("it's", 0, '', '', True), 'an apostrophe inside stays')
        self.assertEqual(self.look("it's", typing=False), ("it's", 0, '', '', False))
        self.assertEqual(self.look("'quoted'"), ("quoted'", 1, "'", '', True), 'one being typed may go on: the last mark may be an apostrophe')

    def test_a_caret_between_two_apostrophes_before_a_word_is_no_crash(self):
        # the apostrophe before the caret and the one after it are both quotation marks: the word begins after the caret
        for before, after in (("say '", "'hello"), ('’', "'é!"), ("a ’", '’word')):
            t = word_at(before, after, False, True)
            self.assertTrue(t is None or t.start <= len(before), (before, after))

    def test_nothing_to_look_at(self):
        for before in ('', '   ', '...', 'hello ...', '123 ', '\n'):
            self.assertIsNone(word_at(before, ''), repr(before))


def target(before):
    t = word_at(before, '', False, False)
    assert t is not None, before
    return t


class WorthTests(unittest.TestCase):
    def check(self, before, after='', apart=False, typing=False):
        t = word_at(before, after, apart, typing)
        return False if t is None else worth(t, before)

    def test_plain_words_are_worth_a_look(self):
        for before in ('go wrld ', 'wrld ', 'go Wrld ', 'go ab ', "go don't ", 'καλημέρα ', 'Hello. Teh ', 'a\nb\nwrld ', '안녕하세요 ', 'a ' + 'b' * 24 + ' '):
            self.assertTrue(self.check(before), before)

    def test_code_and_names_of_things_are_not(self):
        for before in ('see file.py ', 'see http://x ', 'mail @name ', 'go a/b ', 'go HTTP ', 'go camelCase ', 'go wRld ', 'go x ', 'go a ',
                       'go ' + 'a' * 30 + ' ', 'go ' + 'a' * 25 + ' ', 'go wrld_foo ', 'go foo.bar ', 'a well-known ', 'go -wrld ', 'go x2 ', 'go #tag ',
                       'go $wrld ', 'go ~/wrld '):
            self.assertFalse(self.check(before), before)

    def test_inside_backticks_or_a_code_block(self):
        self.assertFalse(self.check('go `wrld'))
        self.assertFalse(self.check('go `wrld '))
        self.assertFalse(self.check('```\nwrld '))
        self.assertFalse(self.check('```python\nx = 1\nwrld '))
        self.assertTrue(self.check('```\nfoo\n```\nwrld '), 'the block is closed')
        self.assertTrue(self.check('go `x` and wrld '), 'so is the span')
        self.assertFalse(self.check('`a`\n```\nwrld '))

    def test_after_an_opening_bracket_or_quote_the_models_tokens_differ(self):
        for before in ('go (wrld ', 'go (wrld) ', 'go "wrld" ', 'go [wrld] ', 'go {wrld ', 'go “wrld” '):
            self.assertFalse(self.check(before), before)

    def test_the_word_goes_on_past_the_caret(self):
        self.assertFalse(self.check('see file', '.py'), 'a name with an extension')
        self.assertFalse(self.check('see wr', 'ld/b', apart=False))
        self.assertTrue(self.check('see wrld', '. Next'))
        self.assertTrue(self.check('see wrld', ', next'))
        self.assertTrue(self.check('see wrld', 'x', apart=True), 'apart: the letters after are another word')

    def test_scripts_written_without_spaces_are_left_alone(self):
        for before in ('this is 中文 ', 'これは日本語 ', 'カタカナ ', 'สวัสดี ', 'ສະບາຍດີ ', 'ជំរាបសួរ ', 'မင်္ဂလာပါ ', 'བཀྲ་ཤིས་ ', 'ㄅㄆㄇ '):
            self.assertFalse(self.check(before), before)
        self.assertTrue(self.check('καλημέρα ') and self.check('привет ') and self.check('مرحبا '))

    def test_a_word_stuck_to_what_comes_after_is_not(self):
        t = Target(0, 'wrld', '', 'x', False)
        self.assertFalse(worth(t, 'wrld'))
        self.assertTrue(worth(Target(0, 'wrld', '', ' x', False), 'wrld'))
        self.assertTrue(worth(Target(0, 'wrld', '', '\nx', False), 'wrld'))
        self.assertFalse(worth(Target(0, 'wrld', '', ')x', False), 'wrld'), 'it goes on past the mark')


class KnownTests(unittest.TestCase):
    def test_whole_words_only(self):
        self.assertTrue(known('wrld', ['hello wrld there'], []))
        self.assertFalse(known('wrld', ['hello wrlds'], []))
        self.assertFalse(known('wrld', ['hello xwrld'], []))
        self.assertTrue(known('wrld', ['(wrld)'], []))
        self.assertTrue(known('wrld', ['wrld'], []))
        self.assertTrue(known('wrld', ["the wrld's"], []), 'an apostrophe after it does not make it another word')
        self.assertTrue(known("don't", ["we don't"], []))

    def test_others_once_the_persons_own_twice(self):
        self.assertTrue(known('wrld', ['a wrld'], []))
        self.assertFalse(known('wrld', [], ['a wrld']))
        self.assertTrue(known('wrld', [], ['a wrld and wrld']))
        self.assertTrue(known('wrld', [], ['a wrld', 'b wrld']))
        self.assertFalse(known('wrld', [], ['a wrld', 'b wrldx']))
        self.assertTrue(known('wrld', ['a wrld'], ['b']))
        self.assertFalse(known('wrld', [], []))
        self.assertFalse(known('wrld', ['', 'abc'], ['', 'def']))

    def test_case_of_the_typed_word_does_not_matter(self):
        self.assertTrue(known('WRLD', ['a wrld'], []))
        self.assertTrue(known('Wrld', [], ['wrld wrld']))


class SmallRulesTests(unittest.TestCase):
    def test_accents_only(self):
        self.assertTrue(accents_only('café', 'cafe'))
        self.assertTrue(accents_only('Cafe', 'café'))
        self.assertTrue(accents_only('είναι', 'ειναι'))
        self.assertTrue(accents_only('cafe', 'cafe'))
        self.assertFalse(accents_only('cafés', 'cafe'))
        self.assertFalse(accents_only('abc', 'abd'))

    def test_unaccented_writer(self):
        self.assertTrue(unaccented_writer('hello world'))
        self.assertTrue(unaccented_writer(''))
        self.assertTrue(unaccented_writer("don't, it’s"))
        self.assertFalse(unaccented_writer('hello café'))
        self.assertFalse(unaccented_writer('καλημέρα'))
        self.assertTrue(unaccented_writer('καλημερα'))
        self.assertTrue(unaccented_writer('é' + 'a' * 700), 'only the last 600 characters are read')
        self.assertFalse(unaccented_writer('a' * 100 + 'é'))

    def test_dress(self):
        self.assertEqual(dress('hello', 'Helo'), 'Hello')
        self.assertEqual(dress('Hello', 'helo'), 'Hello', 'a capital the place asks for stays')
        self.assertEqual(dress('hello', 'helo'), 'hello')
        self.assertEqual(dress('ελλάδα', 'Ελαδα'), 'Ελλάδα')


# ---- what it was meant to be ---------------------------------------------------------------------------------------------------
WORDS = [' the', ' then', ' they', ' receive', ' rec', ' recipe', ' re', ' Re', 'ceive', 'ie', 've', 'ive', 'ei', 'cieve', ' environ', 'ment', 'iron',
         ' en', 'vir', 'o', ' is', ' a', ' of', ' and', ' café', ' cafe', ' hello', ' world', ' wor', 'ld', ' more', ' είναι', ' ειναι', ' ειν', 'αι',
         ' ', '\n', '.', ',', ' .', ' (', 'the', 'then', 'ing', 's']
LETTERS = [c for c in 'abcdefghijklmnopqrstuvwxyz']
TOKENS = [w.encode() for w in WORDS] + [c.encode() for c in LETTERS] + [b'\xc3\xa9', b'\xcf\x80']
ID = {t.decode(): i for i, t in enumerate(TOKENS)}
V = len(TOKENS)


def encode(text):
    """Greedy longest match over the tokens' bytes."""
    data, out, at = text.encode(), [], 0
    while at < len(data):
        for n in range(min(len(data) - at, 16), 0, -1):
            i = ID.get(data[at:at + n].decode('utf-8', errors='ignore')) if data[at:at + n].decode('utf-8', errors='ignore').encode() == data[at:at + n] else None
            if i is not None:
                out.append(i)
                at += n
                break
        else:
            at += 1
    return np.array(out, dtype=np.int64)


class Rows:
    """rows(path) -> a vector of probabilities over the tokens: `default` for each, but what was set for that path."""

    def __init__(self, default=1e-4):
        self.default, self.set_, self.calls = default, {}, []

    def at(self, *names_and_probs):
        """rows.at('the', 'rec', {'ie': 0.9}): after the tokens named, these tokens have these chances."""
        *path, probs = names_and_probs
        self.set_[tuple(ID[n] for n in path)] = {ID[k]: v for k, v in probs.items()}
        return self

    def __call__(self, path):
        path = tuple(int(x) for x in path)
        self.calls.append(path)
        row = np.full(V, self.default, dtype=np.float32)
        for i, v in self.set_.get(path, {}).items():
            row[i] = v
        return row


def phrase(rows, *names, then=None):
    """Make the tokens one after another likely (0.9 each), and what comes after them (then: a token, else a space)."""
    path = []
    for n in names:
        rows.at(*path, {n: 0.9})
        path.append(n)
    rows.at(*path, {then or ' ': 0.9})
    return rows


INDEX = PrefixIndex(TOKENS, [])
TABLE = CharTable(TOKENS)
# the chance is the logistic of the odds: the stand-in for typo.json, which is fitted again from time to time
PLAN = {'w': [1.0] + [0.0] * (len(FEATURES) - 1), 'b': 0.0, 'show': 0.5, 'open': 0.5}
SCORER = Scorer({'small': dict(PLAN), 'both': dict(PLAN)})


def tgt(typed, lead=' ', tail='', open_=False, plain=True):
    return Target(0 if not lead else len(lead), typed, lead, tail, open_, plain)


class EndingTests(unittest.TestCase):
    def test_after_a_space_and_a_word_the_first_token_of_that_word(self):
        e = Ending(INDEX, encode, ' more words')
        self.assertEqual(list(e.ids), [ID[' more']])
        self.assertEqual(list(Ending(INDEX, encode, ' more').ids), [ID[' more']])

    def test_with_punctuation_the_tokens_that_begin_so(self):
        e = Ending(INDEX, encode, '. Next')
        self.assertEqual(set(e.ids), {ID['.']})
        self.assertEqual(set(Ending(INDEX, encode, ', ').ids), {ID[',']})

    def test_with_nothing_known_what_ends_a_word(self):
        for tail in ('', ' ', '  ', ' \n'):
            self.assertEqual(set(Ending(INDEX, encode, tail).ids), set(INDEX.ends_ids.tolist()), repr(tail))
        self.assertIn(ID[' '], INDEX.ends_ids)
        self.assertIn(ID[' the'], INDEX.ends_ids)
        self.assertNotIn(ID['the'], INDEX.ends_ids)

    def test_lp_is_the_log_of_the_chance_of_any_of_them(self):
        row = np.zeros(V, dtype=np.float32)
        row[ID[' more']], row[ID['.']] = 0.25, 0.5
        self.assertAlmostEqual(Ending(INDEX, encode, ' more').lp(row), np.log(0.25), places=5)
        self.assertAlmostEqual(Ending(INDEX, encode, '.').lp(row), np.log(0.5), places=5)
        self.assertAlmostEqual(Ending(INDEX, encode, '').lp(row), np.log(0.25), places=5, msg=' more ends a word: it begins with a space')
        self.assertLess(Ending(INDEX, encode, '').lp(np.zeros(V, dtype=np.float32)), -50, 'never minus infinity')


class CandidatesTests(unittest.TestCase):
    def test_a_word_of_one_token_that_a_slip_turns_into_the_typed_one(self):
        rows = Rows().at({' receive': 0.9})
        found = candidates(rows, TABLE, encode, tgt('recieve'), -14.0)
        self.assertEqual(found[0].word, 'receive')
        self.assertEqual(found[0].path, (ID[' receive'],))
        self.assertAlmostEqual(found[0].cost, Costs.swap)
        self.assertAlmostEqual(found[0].lp, np.log(0.9), places=5)
        self.assertAlmostEqual(found[0].score, found[0].lp - found[0].cost)
        self.assertTrue(all(c.word != 'recieve' for c in found), 'the typed word is not its own candidate')
        scores = [c.score for c in found]
        self.assertEqual(scores, sorted(scores, reverse=True), 'best first')

    def test_the_other_ones(self):
        self.assertEqual(candidates(Rows().at({' the': 0.9}), TABLE, encode, tgt('teh'), -14.0)[0].word, 'the')
        self.assertEqual(candidates(Rows().at({' είναι': 0.9}), TABLE, encode, tgt('ειναι'), -14.0)[0].word, 'είναι')
        self.assertEqual(candidates(Rows().at({' café': 0.9}), TABLE, encode, tgt('cafe'), -14.0)[0].word, 'café')

    def test_far_words_are_not_candidates_however_likely(self):
        rows = Rows().at({' world': 0.9, ' of': 0.9})
        self.assertEqual([c.word for c in candidates(rows, TABLE, encode, tgt('recieve'), -14.0) if c.word in ('world', 'of')], [])

    def test_a_word_of_two_tokens(self):
        rows = Rows().at({' environ': 0.9}).at(' environ', {'ment': 0.9})
        found = candidates(rows, TABLE, encode, tgt('enviroment'), -25.0)
        self.assertEqual(found[0].word, 'environment')
        self.assertEqual(found[0].path, (ID[' environ'], ID['ment']))
        self.assertAlmostEqual(found[0].cost, Costs.missing, msg='one letter left out')
        self.assertAlmostEqual(found[0].lp, 2 * np.log(0.9), places=5)

    def test_a_cancelled_search_stops(self):
        rows = Rows().at({' environ': 0.9}).at(' environ', {'ment': 0.9})
        self.assertEqual(candidates(rows, TABLE, encode, tgt('enviroment'), -25.0, cancelled=lambda: True), [])

    def test_the_best_the_rows_find_likely_comes_first(self):
        rows = Rows().at({' receive': 0.2, ' recipe': 0.7})
        found = [c.word for c in candidates(rows, TABLE, encode, tgt('recieve'), -14.0)]
        self.assertLess(found.index('receive'), found.index('recipe') if 'recipe' in found else 99)
        rows = Rows().at({' receive': 0.9, ' recipe': 0.001})
        found = [c.word for c in candidates(rows, TABLE, encode, tgt('recieve'), -14.0)]
        self.assertEqual(found[0], 'receive')


class CheckWordTests(unittest.TestCase):
    def check(self, small, typed='recieve', large=None, scorer=SCORER, **kw):
        trace = {}
        fix = check_word(small, large, TABLE, INDEX, encode, scorer, tgt(typed, **kw), trace=trace)
        return fix, trace

    def typed_unlikely(self, *names):
        """Rows in which the typed word's tokens are not likely (the default) and `names` are."""
        return phrase(Rows(), *names)

    def test_the_right_word_likely_gives_the_fix(self):
        fix, trace = self.check(self.typed_unlikely(' receive'))
        self.assertIsInstance(fix, Fix)
        self.assertEqual((fix.word, fix.target.typed), ('receive', 'recieve'))
        self.assertTrue(0.5 <= fix.conf <= 1.0)
        self.assertEqual(trace['plan'], 'small')
        self.assertEqual(trace['word'], 'receive')

    def test_the_other_words(self):
        self.assertEqual(self.check(self.typed_unlikely(' the'), 'teh')[0].word, 'the')
        self.assertEqual(self.check(self.typed_unlikely(' είναι'), 'ειναι', plain=False)[0].word, 'είναι')
        fix = self.check(self.typed_unlikely(' environ', 'ment'), 'enviroment')[0]
        self.assertEqual(fix.word, 'environment', 'a word of two tokens')
        self.assertEqual(self.check(self.typed_unlikely(' receive'), 'Recieve')[0].word, 'Receive', 'the capital is kept')

    def test_a_typed_word_the_models_find_likely_is_no_typo(self):
        rows = phrase(Rows(), ' rec', 'ie', 've')
        rows.at({' rec': 0.9, ' receive': 0.9})
        fix, trace = self.check(rows)
        self.assertIsNone(fix)
        self.assertGreater(trace['typed_small'], fixes.LIKELY)
        self.assertNotIn('found', trace, 'it did not even look for others')

    def test_nothing_near_gives_none(self):
        self.assertIsNone(self.check(self.typed_unlikely(' receive'), 'qxzjw')[0], 'no token has the letters of what was typed')
        self.assertIsNone(self.check(self.typed_unlikely(' world'), 'qxzjw')[0])

    def test_a_difference_of_case_only_is_no_fix(self):
        rows = Rows().at({' receive': 0.9, ' Re': 0.0001}).at(' receive', {' ': 0.9})
        fix = check_word(rows, None, TABLE, INDEX, encode, SCORER, tgt('Receive'))
        self.assertIsNone(fix, 'receive is the typed word in another case')

    def test_a_difference_of_accents_only_is_no_fix_when_the_text_has_none(self):
        rows = self.typed_unlikely(' café')
        self.assertIsNone(self.check(rows, 'cafe', plain=True)[0])
        fix = self.check(rows, 'cafe', plain=False)[0]
        self.assertIsNotNone(fix)
        self.assertEqual(fix.word, 'café')

    def test_the_large_rows_override_the_small_ones(self):
        small = self.typed_unlikely(' receive')
        large = phrase(Rows(), ' rec', 'ie', 've')                     # Qwen3.5 finds the typed word likely
        large.at({' rec': 0.9, ' receive': 0.001})
        fix, trace = self.check(small, large=large)
        self.assertIsNone(fix)
        self.assertEqual(trace['plan'], 'both')
        # and where it agrees that the word is wrong, the fix stands
        fix, trace = self.check(small, large=self.typed_unlikely(' receive'))
        self.assertEqual(fix.word, 'receive')
        self.assertEqual(trace['plan'], 'both')

    def test_the_large_rows_are_asked_only_when_the_small_ones_look_wrong(self):
        large = Rows()
        self.assertIsNone(check_word(phrase(Rows(), ' rec', 'ie', 've'), large, TABLE, INDEX, encode, SCORER, tgt('recieve')))
        self.assertEqual(large.calls, [])
        self.assertIsNone(check_word(self.typed_unlikely(' world'), large, TABLE, INDEX, encode, SCORER, tgt('qxzjw')))
        self.assertEqual(large.calls, [])
        check_word(self.typed_unlikely(' receive'), large, TABLE, INDEX, encode, SCORER, tgt('recieve'))
        self.assertGreater(len(large.calls), 0)
        self.assertLess(len({c for c in large.calls}), 12, 'only a few rows')

    def test_a_score_under_the_threshold_gives_none(self):
        plan = dict(PLAN, show=1.1)
        self.assertIsNone(self.check(self.typed_unlikely(' receive'), scorer=Scorer({'small': plan, 'both': plan}))[0])
        plan = dict(PLAN, show=0.0)
        self.assertEqual(self.check(self.typed_unlikely(' receive'), scorer=Scorer({'small': plan, 'both': plan}))[0].word, 'receive')

    def test_a_better_candidate_gives_a_surer_fix(self):
        sure = self.check(Rows(default=1e-2).at({' receive': 0.5}).at(' receive', {' ': 0.5}))[0]
        less = self.check(Rows(default=1e-2).at({' receive': 0.05}).at(' receive', {' ': 0.5}))[0]
        self.assertIsNotNone(sure)
        self.assertIsNotNone(less)
        self.assertLess(less.conf, sure.conf)

    def test_a_slip_costing_more_gives_a_less_sure_fix(self):
        rows = Rows(default=1e-2).at({' the': 0.05}).at(' the', {' ': 0.5})
        near = self.check(rows, 'teh')[0]                                  # two letters the wrong way round
        far = self.check(rows, 'tke')[0]                                   # a letter that is not even near the key
        self.assertIsNotNone(near)
        self.assertIsNotNone(far)
        self.assertEqual((near.word, far.word), ('the', 'the'))
        self.assertLess(far.conf, near.conf)

    def test_the_text_after_the_word_is_part_of_the_score(self):
        # the same ending is asked of the typed word and of the candidate, so what follows weighs in through how each one leads to it
        base = Rows(default=1e-2).at({' receive': 0.05})
        base.at(' receive', {' more': 0.5, '.': 0.5})
        for tail in (' more', '.', ' more words', ''):
            self.assertIsNotNone(check_word(base, None, TABLE, INDEX, encode, SCORER, tgt('recieve', tail=tail)), repr(tail))
        follows = Rows(default=1e-2).at({' receive': 0.05}).at(' receive', {'.': 0.9})
        unlike = Rows(default=1e-2).at({' receive': 0.05}).at(' receive', {' more': 0.9})
        sure = check_word(follows, None, TABLE, INDEX, encode, SCORER, tgt('recieve', tail='.'))
        less = check_word(unlike, None, TABLE, INDEX, encode, SCORER, tgt('recieve', tail='.'))
        self.assertIsNotNone(sure)
        self.assertIsNotNone(less)
        self.assertGreater(sure.conf, less.conf, 'a full stop that the word is likely to be followed by makes it surer')

    def test_a_cancelled_check_gives_none_or_stops_early(self):
        rows = self.typed_unlikely(' environ', 'ment')
        fix = check_word(rows, None, TABLE, INDEX, encode, SCORER, tgt('enviroment'), cancelled=lambda: True)
        self.assertIsNone(fix)


# ---- a word still being typed ----------------------------------------------------------------------------------------------------
class BeginningMassTests(unittest.TestCase):
    def test_a_word_that_begins_so_in_one_token(self):
        rows = Rows(default=0.0).at({' rec': 0.1, ' receive': 0.3, ' recipe': 0.2, ' re': 0.5, ' the': 0.4})
        self.assertAlmostEqual(beginning_mass(rows, INDEX, b' rec'), 0.6, places=5, msg=' rec, receive and recipe: the tokens that begin with these bytes')
        self.assertAlmostEqual(beginning_mass(rows, INDEX, b' recei'), 0.3, places=5)
        self.assertAlmostEqual(beginning_mass(rows, INDEX, b' re'), 1.1, places=5)
        self.assertEqual(beginning_mass(rows, INDEX, b' zzz'), 0.0)

    def test_a_word_that_begins_so_in_two_tokens(self):
        rows = Rows(default=0.0).at({' rec': 0.5}).at(' rec', {'ie': 0.4, 'ive': 0.1})
        self.assertAlmostEqual(beginning_mass(rows, INDEX, b' recie'), 0.2, places=5)
        both = Rows(default=0.0).at({' rec': 0.5, ' re': 0.5}).at(' rec', {'ie': 0.4}).at(' re', {'cieve': 0.8})
        self.assertAlmostEqual(beginning_mass(both, INDEX, b' recie'), 0.5 * 0.4 + 0.5 * 0.8, places=5, msg='every way to split the bytes adds up')

    def test_a_lone_space_before_a_letter_is_never_how_a_word_is_written(self):
        rows = Rows(default=0.0).at({' ': 0.9}).at(' ', {'ceive': 0.9, 'o': 0.9})
        rows.at({' ': 0.9, ' rec': 0.0})
        self.assertEqual(beginning_mass(rows, INDEX, b' ceive'), 0.0)
        self.assertEqual(beginning_mass(rows, INDEX, b' o'), 0.0)

    def test_the_rows_read_are_held_to_max_rows(self):
        rows = Rows(default=0.05)
        beginning_mass(rows, INDEX, b' recie', max_rows=2)
        self.assertLessEqual(len(rows.calls), 2)
        rows = Rows(default=0.05)
        beginning_mass(rows, INDEX, b' recie')
        self.assertLessEqual(len(rows.calls), fixes.OPEN_ROWS)
        self.assertEqual(beginning_mass(Rows(default=0.05), INDEX, b' recie', max_rows=0), 0.0)


class FinishTests(unittest.TestCase):
    def test_goes_on_greedily_to_the_end_of_the_word(self):
        rows = Rows(default=0.0)
        rows.at(' rec', {'ie': 0.6}).at(' rec', 'ie', {'ve': 0.7}).at(' rec', 'ie', 've', {' ': 0.8, ' the': 0.1})
        word, p, path = finish(rows, TABLE, INDEX, (ID[' rec'],), 'rec')
        self.assertEqual(word, 'recieve')
        self.assertAlmostEqual(p, 0.6 * 0.7 * 0.9, places=5, msg='the chances of the tokens, and that it ends there (any token that begins with a space)')
        self.assertEqual(path, (ID[' rec'], ID['ie'], ID['ve']))

    def test_a_word_that_already_ends_with_one_token(self):
        rows = Rows(default=0.0).at(' receive', {' ': 0.9})
        word, p, path = finish(rows, TABLE, INDEX, (ID[' receive'],), 'receive')
        self.assertEqual((word, path), ('receive', (ID[' receive'],)))
        self.assertAlmostEqual(p, 0.9, places=5)

    def test_at_most_max_tokens(self):
        rows = Rows(default=0.0)
        rows.at(' rec', {'ie': 0.6}).at(' rec', 'ie', {'ie': 0.6}).at(' rec', 'ie', 'ie', {'ie': 0.6})
        word, p, path = finish(rows, TABLE, INDEX, (ID[' rec'],), 'rec', max_tokens=2)
        self.assertEqual((word, p), ('recieie', 0.0))
        self.assertEqual(len(path), 3)


class CheckOpenTests(unittest.TestCase):
    def check(self, small, typed, large=None, scorer=SCORER, trace=None):
        return check_open(small, large, TABLE, INDEX, encode, scorer, tgt(typed, open_=True), trace=trace)

    def test_a_prefix_with_a_slip_gives_the_whole_word(self):
        rows = Rows().at({' receive': 0.5}).at(' receive', {' ': 0.9})
        trace = {}
        fix = self.check(rows, 'recie', trace=trace)
        self.assertIsNotNone(fix)
        self.assertEqual((fix.word, fix.target.typed), ('receive', 'recie'))
        self.assertGreater(fix.conf, 0.5)
        self.assertLessEqual(fix.conf, 1.0)
        self.assertEqual((trace['plan'], trace['word']), ('small', 'receive'))
        self.assertLess(trace['exact'], fixes.LIKELY)

    def test_a_right_prefix_gives_none(self):
        rows = Rows().at({' receive': 0.5}).at(' receive', {' ': 0.9})
        self.assertIsNone(self.check(rows, 'recei'))
        self.assertIsNone(self.check(rows, 'rece'))
        trace = {}
        self.assertIsNone(self.check(rows, 'recei', trace=trace))
        self.assertGreater(trace['exact'], fixes.LIKELY)

    def test_nothing_likely_near_gives_none(self):
        self.assertIsNone(self.check(Rows(), 'recie'))
        self.assertIsNone(self.check(Rows().at({' world': 0.9}), 'recie'))

    def test_the_whole_word_never_begins_with_what_was_typed(self):
        # a candidate that merely goes on from the typed letters is no correction
        rows = Rows().at({' receive': 0.5, ' recipe': 0.4})
        fix = self.check(rows, 'recie')
        if fix is not None:
            self.assertFalse(fix.word.lower().startswith('recie'))

    def test_under_the_threshold_gives_none(self):
        rows = Rows().at({' receive': 0.5}).at(' receive', {' ': 0.9})
        plan = dict(PLAN, open=1.1)
        self.assertIsNone(self.check(rows, 'recie', scorer=Scorer({'small': plan, 'both': plan})))
        small_only = Scorer({'small': dict(PLAN, open=0.0), 'both': dict(PLAN, open=1.1)})
        self.assertIsNotNone(self.check(rows, 'recie', scorer=small_only))
        trace = {}
        self.assertIsNone(self.check(rows, 'recie', large=Rows().at({' receive': 0.5}).at(' receive', {' ': 0.9}), scorer=small_only, trace=trace))
        self.assertEqual(trace['plan'], 'both', 'the threshold is the plan\'s own')

    def test_the_large_rows_decide_when_there_are_some(self):
        small = Rows().at({' receive': 0.5}).at(' receive', {' ': 0.9})
        large = Rows().at({' rec': 0.9}).at(' rec', {'ie': 0.9})                  # Qwen3.5 finds a word that begins with recie likely
        trace = {}
        self.assertIsNone(self.check(small, 'recie', large=large, trace=trace))
        self.assertEqual(trace['plan'], 'both')
        agree = Rows().at({' receive': 0.5}).at(' receive', {' ': 0.9})
        self.assertEqual(self.check(small, 'recie', large=agree).word, 'receive')


# ---- how sure ------------------------------------------------------------------------------------------------------------------
class FeaturesTests(unittest.TestCase):
    def cand(self, cost=4.0, tokens=1):
        return Candidate('receive', tuple(range(tokens)), -1.0, cost)

    def test_the_inputs_are_in_the_order_of_FEATURES_and_bounded(self):
        t = tgt('Recieve')
        x = features(t, 3, -80.0, self.cand(), -0.5, None, None)
        self.assertEqual(len(x), len(FEATURES))
        d = dict(zip(FEATURES, x))
        self.assertEqual(d['typed'], BOUNDS['typed'][0], 'bounded below')
        self.assertEqual(d['margin'], 8.0, 'no other candidate: the most it can be')
        self.assertEqual(d['small_odds'], 0.0, 'no language model: 0')
        self.assertEqual((d['capital'], d['typed_one_token'], d['one_token'], d['length'], d['cost']), (1.0, 0.0, 1.0, 7.0, 4.0))
        d = dict(zip(FEATURES, features(tgt('recieve'), 1, -10.0, self.cand(tokens=2), -0.5, -9.0, 2.0)))
        self.assertEqual((d['capital'], d['typed_one_token'], d['one_token']), (0.0, 1.0, 0.0))
        self.assertAlmostEqual(d['margin'], -0.5 - 4.0 + 9.0)
        self.assertAlmostEqual(d['odds'], -0.5 - 4.0 - fixes.SLIP + 10.0)
        self.assertAlmostEqual(d['small_odds'], 2.0 - d['odds'])
        top = dict(zip(FEATURES, features(tgt('x' * 20), 1, 0.0, self.cand(), 100.0, None, 200.0)))
        self.assertEqual((top['odds'], top['length']), (BOUNDS['odds'][1], BOUNDS['length'][1]))
        self.assertEqual(top['small_odds'], BOUNDS['small_odds'][1])


class ScorerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.scorer = Scorer.load()
        with open(os.path.join(os.path.dirname(fixes.__file__), 'typo.json'), encoding='utf-8') as f:
            cls.raw = json.load(f)

    def test_the_shipped_typo_json_is_of_the_features_the_engine_computes(self):
        self.assertEqual(self.raw['features'], FEATURES)
        self.assertEqual(set(self.scorer.plans), {'both', 'small'})

    def test_each_plan_has_a_weight_for_each_feature_and_thresholds(self):
        for name, p in self.scorer.plans.items():
            self.assertEqual(len(p['w']), len(FEATURES), name)
            self.assertTrue(all(isinstance(v, (int, float)) and np.isfinite(v) for v in p['w'] + [p['b']]), name)
            for k in ('show', 'open'):
                self.assertTrue(0.0 < self.scorer.shows(name, k == 'open') <= 1.0, (name, k))

    def test_the_chance_is_between_0_and_1_and_goes_up_with_the_odds(self):
        base = dict(zip(FEATURES, features(tgt('recieve'), 3, -14.0, Candidate('receive', (1,), -1.0, 4.0), -1.0, None, None)))
        for plan in self.scorer.plans:
            last = -1.0
            for odds in range(-30, 31, 2):
                x = [base[k] if k != 'odds' else float(odds) for k in FEATURES]
                p = self.scorer.chance(plan, x)
                self.assertTrue(0.0 <= p <= 1.0, (plan, odds, p))
                self.assertGreaterEqual(p, last, (plan, odds))
                last = p
            self.assertGreater(last, 0.5, 'a very good score is more likely right than wrong')

    def test_the_chance_survives_extreme_inputs(self):
        for plan in self.scorer.plans:
            for v in (-1e6, 1e6):
                p = self.scorer.chance(plan, [v] * len(FEATURES))
                self.assertTrue(0.0 <= p <= 1.0 and np.isfinite(p))

    def test_another_set_of_features_is_refused(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, 'typo.json')
            with open(path, 'w') as f:
                json.dump({'features': FEATURES[:-1], 'plans': {}}, f)
            with self.assertRaises(ValueError):
                Scorer.load(path)
            with open(path, 'w') as f:
                json.dump({'features': FEATURES, 'plans': {'small': PLAN}}, f)
            self.assertEqual(Scorer.load(path).plans['small']['show'], 0.5)


if __name__ == '__main__':
    unittest.main()
