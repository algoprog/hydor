"""infill.py: the likely words from the left (nbest), and weighing them by how well the text after the caret follows each (fitting)."""
import unittest

import helpers  # noqa: F401  (puts the package on the path)
import numpy as np

from hydor_suggest import infill
from hydor_suggest.decode import Cancelled
from hydor_suggest.infill import Word, fitting, nbest
from hydor_suggest.tokbytes import PrefixIndex

NAMES = [' wor', ' world', ' word', ' work', ' w', 'ld', 'rd', 'k', 'ds', ' ', ' the', '\n', 'x', 'ld ', ' ing', 'ing', ' a']
TOKENS = [n.encode() for n in NAMES]
ID = {n: i for i, n in enumerate(NAMES)}
INDEX = PrefixIndex(TOKENS, [])


class Rows:
    """rows(path) -> chances over the tokens: nothing but what was set for that path."""

    def __init__(self):
        self.set_, self.calls = {}, []

    def at(self, *args):
        *path, probs = args
        self.set_[tuple(ID[n] for n in path)] = {ID[k]: v for k, v in probs.items()}
        return self

    def __call__(self, path):
        path = tuple(int(x) for x in path)
        self.calls.append(path)
        row = np.zeros(len(TOKENS), dtype=np.float32)
        for i, v in self.set_.get(path, {}).items():
            row[i] = v
        return row


def words(found):
    return {w.text: w for w in found}


class NbestTests(unittest.TestCase):
    def test_words_of_one_token_best_first(self):
        rows = Rows().at({' world': 0.5, ' word': 0.3, ' work': 0.1, ' wor': 0.05})
        for w in ('world', 'word', 'work', 'wor'):
            rows.at(' ' + w, {' ': 0.8})
        found = nbest(rows, INDEX, b' wor')
        self.assertEqual([w.text for w in found], [b' world', b' word', b' work', b' wor'])
        self.assertTrue(all(found[i].chance >= found[i + 1].chance for i in range(len(found) - 1)))
        self.assertAlmostEqual(found[0].chance / found[1].chance, 5 / 3, places=4)
        self.assertEqual(found[0].path, (ID[' world'],))
        self.assertAlmostEqual(found[0].chance, 0.5 / 0.95 * 0.8, places=5)
        self.assertAlmostEqual(found[0].top, found[0].chance, places=7)

    def test_a_word_of_two_tokens_and_paths_that_spell_the_same_word_are_added_up(self):
        rows = Rows().at({' world': 0.2, ' wor': 0.6}).at(' world', {' ': 0.9}).at(' wor', {'ld': 0.5, ' ': 0.1}).at(' wor', 'ld', {' ': 0.9})
        found = words(nbest(rows, INDEX, b' wor'))
        self.assertEqual(set(found), {b' world', b' wor'}, 'each word once, however it is spelled')
        w = found[b' world']
        one, two = 0.2 / 0.8 * 0.9, 0.75 * 0.5 * 0.9
        self.assertAlmostEqual(w.chance, one + two, places=5)
        self.assertEqual(w.path, (ID[' wor'], ID['ld']), 'the likeliest of the paths')
        self.assertAlmostEqual(w.top, two, places=5, msg='and its own chance')
        self.assertGreater(w.chance, w.top)
        self.assertAlmostEqual(found[b' wor'].chance, 0.75 * 0.1, places=5)

    def test_the_typed_bytes_come_first_in_every_word(self):
        rows = Rows().at({' world': 0.4, ' wor': 0.3, ' w': 0.2}).at(' wor', {'k': 0.5, 'ds': 0.2, ' ': 0.1})
        rows.at(' world', {' ': 0.9}).at(' wor', 'k', {' ': 0.9}).at(' wor', 'ds', {' ': 0.9})
        for typed in (b' wor', b' wo', b' w'):
            found = nbest(rows, INDEX, typed)
            self.assertTrue(found, typed)
            self.assertTrue(all(w.text.startswith(typed) for w in found), typed)
        found = words(nbest(rows, INDEX, b' wor'))
        self.assertIn(b' work', found)
        self.assertIn(b' words', found)

    def test_a_word_ends_where_whitespace_comes(self):
        rows = Rows().at({' wor': 0.6}).at(' wor', {'ld ': 0.5, 'k': 0.3, ' the': 0.1, ' ': 0.1}).at(' wor', 'k', {'\n': 0.9})
        found = nbest(rows, INDEX, b' wor')
        by = words(found)
        self.assertIn(b' world', by, 'a token that carries the space that ends the word')
        self.assertIn(b' work', by)
        for w in found:
            self.assertEqual(w.text, w.text.rstrip(b' \n\t\r'), 'no whitespace at the end')
            self.assertEqual(len(w.text.split()), 1, 'one word')
        self.assertNotIn(b' wor the', by)

    def test_the_rows_read_are_held_to_max_rows(self):
        rows = Rows().at({' wor': 0.6, ' world': 0.4}).at(' wor', {'ld': 0.9, ' ': 0.1}).at(' world', {' ': 0.9}).at(' wor', 'ld', {' ': 0.9})
        self.assertEqual(nbest(rows, INDEX, b' wor', max_rows=1), [], 'the first row alone completes no word')
        self.assertEqual(len(rows.calls), 1)
        for n in (2, 3, 6):
            rows.calls.clear()
            nbest(rows, INDEX, b' wor', max_rows=n)
            self.assertLessEqual(len(rows.calls), n)
        rows.calls.clear()
        found = nbest(rows, INDEX, b' wor')
        self.assertLessEqual(len(rows.calls), infill.MAX_ROWS)
        self.assertTrue(found)

    def test_a_cancelled_search_raises(self):
        rows = Rows().at({' world': 0.5}).at(' world', {' ': 0.9})
        with self.assertRaises(Cancelled):
            nbest(rows, INDEX, b' wor', cancelled=lambda: True)
        n = {'c': 0}

        def later():
            n['c'] += 1
            return n['c'] > 1
        with self.assertRaises(Cancelled):
            nbest(rows, INDEX, b' wor', cancelled=later)
        self.assertEqual(len(nbest(rows, INDEX, b' wor', cancelled=lambda: False)), 1)

    def test_nothing_likely_gives_nothing(self):
        self.assertEqual(nbest(Rows(), INDEX, b' wor'), [])
        self.assertEqual(nbest(Rows(), INDEX, b' qqq'), [])
        self.assertEqual(nbest(Rows().at({' the': 0.9}), INDEX, b' wor'), [], 'what does not begin with the typed bytes is not a word for it')

    def test_words_too_unlikely_are_dropped(self):
        rows = Rows().at({' world': 0.9, ' work': 0.0005}).at(' world', {' ': 0.9}).at(' work', {' ': 0.9})
        self.assertEqual([w.text for w in nbest(rows, INDEX, b' wor')], [b' world'])

    def test_a_lone_space_is_not_the_first_token_of_a_word(self):
        rows = Rows().at({' ': 0.9, ' world': 0.1}).at(' ', {'x': 0.9}).at(' world', {' ': 0.9})
        found = nbest(rows, INDEX, b' wor')
        self.assertEqual([w.text for w in found], [b' world'])

    def test_the_word_still_to_be_begun(self):
        rows = Rows().at({' the': 0.5, ' a': 0.3}).at(' the', {' ': 0.9}).at(' a', {' ': 0.9})
        found = nbest(rows, INDEX, b' ')
        self.assertEqual([w.text for w in found[:2]], [b' the', b' a'])


def word(text, chance, path):
    return Word(text, chance, tuple(path), chance)


class FittingTests(unittest.TestCase):
    def setUp(self):
        self.a, self.b = word(b' wor', 0.5, [1]), word(b' world', 0.3, [2])
        after = ID['ing']
        self.after = [after, ID['x']]

        def row(path):
            r = np.zeros(len(TOKENS), dtype=np.float32)
            r[after] = {(1,): 0.001, (2,): 0.9}.get(tuple(path), 0.0)
            r[ID['x']] = {(1,): 0.9, (2,): 0.0}.get(tuple(path), 0.0)             # the second token of the text after: never read
            return r
        self.row = row

    def test_the_word_the_text_follows_better_goes_first(self):
        out = fitting([self.a, self.b], self.row, self.after)
        self.assertEqual([w.text for w, _ in out], [b' world', b' wor'])
        self.assertGreater(out[0][1], out[1][1])
        plain = fitting([self.a, self.b], self.row, [])
        self.assertEqual([w.text for w, _ in plain], [b' wor', b' world'], 'without the text after, as it was')

    def test_the_chances_still_sum_to_the_same(self):
        for directly in (0.0, 0.2, infill.DIRECTLY, 0.8, 1.0):
            out = fitting([self.a, self.b], self.row, self.after, directly)
            self.assertAlmostEqual(sum(c for _, c in out), 0.8, places=6, msg=str(directly))

    def test_directly_says_how_much_of_the_chance_is_for_the_text_after(self):
        none = dict((w.text, c) for w, c in fitting([self.a, self.b], self.row, self.after, 0.0))
        self.assertAlmostEqual(none[b' wor'], 0.5)
        self.assertAlmostEqual(none[b' world'], 0.3)
        low = dict((w.text, c) for w, c in fitting([self.a, self.b], self.row, self.after, 0.2))
        high = dict((w.text, c) for w, c in fitting([self.a, self.b], self.row, self.after, 0.9))
        self.assertGreater(low[b' world'], 0.3)
        self.assertGreater(high[b' world'], low[b' world'])
        self.assertLess(high[b' wor'], low[b' wor'])
        # all of it for what follows: the chances are split in proportion to chance x how well the text follows
        full = dict((w.text, c) for w, c in fitting([self.a, self.b], self.row, self.after, 1.0))
        self.assertAlmostEqual(full[b' wor'] / full[b' world'], (0.5 * 0.001) / (0.3 * 0.9), places=3)

    def test_no_after_ids_leaves_them_as_they_are(self):
        out = fitting([self.a, self.b], self.row, np.zeros(0, dtype=np.int64))
        self.assertEqual(out, [(self.a, 0.5), (self.b, 0.3)])
        self.assertEqual(fitting([], self.row, self.after), [])
        self.assertEqual(fitting([], self.row, []), [])

    def test_only_the_first_token_of_the_text_after_counts(self):
        out = fitting([self.a, self.b], self.row, [self.after[0]])
        both = fitting([self.a, self.b], self.row, self.after)
        self.assertEqual([(w.text, round(c, 9)) for w, c in out], [(w.text, round(c, 9)) for w, c in both])

    def test_a_word_the_text_cannot_follow_is_not_dropped(self):
        never = lambda path: np.zeros(len(TOKENS), dtype=np.float32)
        out = fitting([self.a, self.b], never, self.after)
        self.assertEqual(len(out), 2)
        self.assertTrue(all(np.isfinite(c) and c > 0 for _, c in out))
        self.assertAlmostEqual(sum(c for _, c in out), 0.8, places=6)


if __name__ == '__main__':
    unittest.main()
