"""chars.py: the letters of tokens, which tokens a typed word could be, and the weighted edit distance carried on from token to token."""
import ast
import os
import random
import unittest

import helpers  # noqa: F401  (puts the package on the path)
import numpy as np

from hydor_suggest import chars
from hydor_suggest.chars import (APOSTROPHES, Aligned, CharTable, Costs, FAR, GOES_ON, MAX_CHARS, STARTS, TypedWord, advance, base_char,
                                 is_word_char, letters_mask, near_keys)


def fallback_popcount():
    """The popcount chars.py uses when NumPy has no bitwise_count (NumPy 1): its source, taken out of the `else:` branch and run here."""
    with open(chars.__file__, encoding='utf-8') as f:
        tree = ast.parse(f.read())
    for node in tree.body:
        if isinstance(node, ast.If) and node.orelse:
            for sub in node.orelse:
                if isinstance(sub, ast.FunctionDef) and sub.name == '_popcount':
                    ns = {'np': np}
                    exec(compile(ast.Module([sub], []), chars.__file__, 'exec'), ns)
                    return ns['_popcount']
    raise AssertionError('the fallback popcount is not in chars.py')


class LettersTests(unittest.TestCase):
    def test_base_char_is_lower_case_without_accents(self):
        for c, want in (('a', 'a'), ('A', 'a'), ('é', 'e'), ('É', 'e'), ('ñ', 'n'), ('ü', 'u'), ('ά', 'α'), ('Ά', 'α'), ('ί', 'ι'), ('ϊ', 'ι'),
                        ('Σ', 'σ'), ('Ж', 'ж'), ('й', 'й'), ('ё', 'е')):
            self.assertEqual(base_char(c), want, c)
        self.assertEqual(len(base_char('ǆ')), 1)
        self.assertEqual(base_char('́'), '́', 'a lone mark has nothing left of it to take: it stays as it is')

    def test_near_keys_on_the_layouts(self):
        near = [('a', 's'), ('s', 'a'), ('q', 'w'), ('a', 'q'), ('a', 'w'), ('s', 'w'), ('z', 'a'), ('z', 's'), ('n', 'm'), ('i', 'o'), ('g', 'h'),
                ('y', 't'),                                         # QWERTY: y beside t
                ('z', 't'), ('t', 'z'),                              # QWERTZ: z beside t (and z beside u)
                ('z', 'u'), ('y', 'x'),                              # QWERTZ: y beside x
                ('ε', 'ρ'), ('α', 'σ'), ('ν', 'μ'), ('ο', 'π'),      # Greek
                ('ф', 'ы'), ('ц', 'у'), ('о', 'л'), ('я', 'ч')]     # Cyrillic
        for a, b in near:
            self.assertTrue(near_keys(a, b), (a, b))
        far = [('a', 'p'), ('q', 'p'), ('a', 'l'), ('q', 'z'), ('e', 'm'), ('a', 'e'), ('z', 'p'), ('t', 'b'), ('a', 'a'),
               ('α', 'ω'), ('ф', 'ю'), ('a', 'α'), ('a', 'ф'), ('ε', 'e')]
        for a, b in far:
            self.assertFalse(near_keys(a, b), (a, b))

    def test_near_keys_for_the_cyrillic_short_i(self):
        # й has a key of its own, though it is written as и with a breve
        self.assertTrue(near_keys('й', 'ц'))
        self.assertTrue(near_keys('ц', 'й'))

    def test_near_keys_ignores_case_and_accents(self):
        self.assertTrue(near_keys('A', 'S'))
        self.assertTrue(near_keys('é', 'r'))
        self.assertTrue(near_keys('e', 'ŕ'))
        self.assertTrue(near_keys('ά', 'σ'))
        self.assertFalse(near_keys('É', 'm'))

    def test_is_word_char(self):
        for c in 'aZéñάЖ中ひ́':
            self.assertTrue(is_word_char(c), c)
        for c in APOSTROPHES:
            self.assertTrue(is_word_char(c), c)
        for c in ' \n1_-./@#`,;:!?"()[]€😀':
            self.assertFalse(is_word_char(c), repr(c))

    def test_letters_mask_depends_on_which_letters_not_their_order_or_count(self):
        self.assertEqual(letters_mask('receive'), letters_mask('eceivr'))
        self.assertEqual(letters_mask('abc'), letters_mask('cba'))
        self.assertEqual(letters_mask('aab'), letters_mask('ab'))
        self.assertEqual(letters_mask('A'), letters_mask('a'))
        self.assertEqual(letters_mask('é'), letters_mask('e'))
        self.assertEqual(letters_mask('ά'), letters_mask('α'))
        self.assertNotEqual(letters_mask('ab'), letters_mask('ac'))
        self.assertNotEqual(letters_mask('the'), letters_mask('she'))
        self.assertEqual(int(letters_mask('')), 0)
        self.assertIsInstance(letters_mask('abc'), np.uint64)
        self.assertEqual(int(letters_mask('a')) & (int(letters_mask('a')) - 1), 0, 'one letter is one bit')

    def test_the_popcount_fallback_equals_numpys(self):
        fb = fallback_popcount()
        rng = np.random.default_rng(3)
        x = rng.integers(0, 2 ** 64, size=5000, dtype=np.uint64)
        x[:6] = [0, 1, 2 ** 64 - 1, 2 ** 63, 0x5555555555555555, 0xAAAAAAAAAAAAAAAA]
        want = np.array([bin(int(v)).count('1') for v in x])
        np.testing.assert_array_equal(np.asarray(fb(x)).astype(np.int64), want)
        np.testing.assert_array_equal(np.asarray(chars._popcount(x)).astype(np.int64), want)


TOKENS = {
    'the': b'the', ' the': b' the', ' then': b' then', ' receive': b' receive', 'receive': b'receive', ' recieve': b' recieve', ' rec': b' rec',
    'ive': b'ive', ' environment': b' environment', ' environ': b' environ', 'ment': b'ment', ' zebra': b' zebra', ' είναι': b' \xce\xb5\xce\xaf\xce\xbd\xce\xb1\xce\xb9',
    ' café': b' ' + 'café'.encode(), ' don\'t': b" don't", ' don’t': ' don’t'.encode(),
    # not kept
    ' 12': b' 12', '12': b'12', '.': b'.', ' the.': b' the.', ' a b': b' a b', '  the': b'  the', ' ': b' ', '\n': b'\n', 'bad': b'\xff\xfe',
    'cut': b' ab\xce', 'none': None, 'empty': b'', 'long': b' ' + b'a' * 17, 'under': b' snake_case', 'code': b' x2', 'decomposed': ' café'.encode(),
    'greek decomposed': ' είναι'.encode(),
    # kept at the longest
    'longest': b' ' + b'a' * MAX_CHARS, 'longest plain': b'b' * MAX_CHARS,
}
NAMES = list(TOKENS)
TB = [TOKENS[n] for n in NAMES]
ID = {n: i for i, n in enumerate(NAMES)}


def ids(table, kind, which, typed):
    return {NAMES[i] for i in getattr(table, which)(kind, typed)}


class CharTableTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.table = CharTable(TB)

    def kind(self, name):
        i = ID[name]
        if i in set(self.table._of[STARTS][0].tolist()):
            return STARTS
        if i in set(self.table._of[GOES_ON][0].tolist()):
            return GOES_ON
        return 0

    def test_which_tokens_are_kept_and_as_what(self):
        starts = [' the', ' then', ' receive', ' recieve', ' rec', ' environment', ' environ', ' zebra', ' είναι', ' café',
                  " don't", ' don’t', 'longest']
        goes_on = ['the', 'receive', 'ive', 'ment', 'longest plain']
        for n in starts:
            self.assertEqual(self.kind(n), STARTS, n)
        for n in goes_on:
            self.assertEqual(self.kind(n), GOES_ON, n)
        for n in [' 12', '12', '.', ' the.', ' a b', '  the', ' ', '\n', 'bad', 'cut', 'none', 'empty', 'long', 'under', 'code', 'decomposed',
                  'greek decomposed']:
            self.assertEqual(self.kind(n), 0, n)
        self.assertEqual(int(self.table.length[ID[' receive']]), 7)
        self.assertEqual(int(self.table.length[ID['the']]), 3)
        self.assertEqual(int(self.table.length[ID['none']]), 0)
        self.assertEqual(int(self.table.length[ID['longest']]), MAX_CHARS)
        self.assertEqual(''.join(map(chr, self.table.chars[ID[' είναι'], :5])), 'είναι')
        self.assertEqual(''.join(map(chr, self.table.chars[ID[' don’t'], :5])), 'don’t')

    def test_a_token_is_kept_as_one_kind_only(self):
        a, b = set(self.table._of[STARTS][0].tolist()), set(self.table._of[GOES_ON][0].tolist())
        self.assertFalse(a & b)
        self.assertEqual(a | b, {i for i in range(len(TB)) if self.table.length[i] > 0})

    def test_words_finds_the_tokens_a_typed_word_could_be(self):
        t = self.table
        self.assertIn(' receive', ids(t, STARTS, 'words', 'recieve'))
        self.assertIn(' recieve', ids(t, STARTS, 'words', 'receive'))
        self.assertNotIn(' the', ids(t, STARTS, 'words', 'recieve'))
        self.assertNotIn(' zebra', ids(t, STARTS, 'words', 'recieve'))
        self.assertIn(' the', ids(t, STARTS, 'words', 'teh'))
        self.assertNotIn(' zebra', ids(t, STARTS, 'words', 'teh'))
        self.assertIn(' environment', ids(t, STARTS, 'words', 'enviroment'))
        self.assertIn(' είναι', ids(t, STARTS, 'words', 'ειναι'))
        self.assertIn(' είναι', ids(t, STARTS, 'words', 'είναι'))
        self.assertIn(' café', ids(t, STARTS, 'words', 'cafe'))
        self.assertIn(" don't", ids(t, STARTS, 'words', 'dont'))
        self.assertIn('the', ids(t, GOES_ON, 'words', 'teh'))
        self.assertNotIn(' the', ids(t, GOES_ON, 'words', 'teh'), 'the kind decides whether a space came first')
        self.assertNotIn('the', ids(t, STARTS, 'words', 'teh'))
        self.assertNotIn('ment', ids(t, GOES_ON, 'words', 'the'))
        for typed in ('recieve', 'teh', 'enviroment'):
            for n in ids(t, STARTS, 'words', typed):
                self.assertLessEqual(abs(int(t.length[ID[n]]) - len(typed)), 2, (typed, n))

    def test_words_is_case_blind_and_accent_blind(self):
        self.assertIn(' the', ids(self.table, STARTS, 'words', 'The'))
        self.assertIn(' café', ids(self.table, STARTS, 'words', 'CAFÉ'))
        self.assertIn(' είναι', ids(self.table, STARTS, 'words', 'ΕΊΝΑΙ'))

    def test_beginnings_finds_the_tokens_that_could_begin_a_word_of_several_tokens(self):
        t = self.table
        self.assertIn(' environ', ids(t, STARTS, 'beginnings', 'enviroment'))
        self.assertIn(' rec', ids(t, STARTS, 'beginnings', 'recieve'))
        self.assertNotIn(' zebra', ids(t, STARTS, 'beginnings', 'enviroment'))
        self.assertNotIn(' environment', ids(t, STARTS, 'beginnings', 'recieve'))
        self.assertNotIn(' environment', ids(t, STARTS, 'beginnings', 'enviro'), 'a token longer than what was typed is no beginning of it')
        self.assertNotIn('ive', ids(t, GOES_ON, 'beginnings', 'enviroment'), 'its first letters are not the typed word\'s')
        self.assertNotIn(' zebra', ids(t, STARTS, 'beginnings', 'enviroment'))
        self.assertIn('ment', ids(t, GOES_ON, 'beginnings', 'mentor'))

    def test_longer_finds_the_tokens_a_word_still_being_typed_could_begin(self):
        t = self.table
        self.assertIn(' receive', ids(t, STARTS, 'longer', 'recie'))
        self.assertIn(' receive', ids(t, STARTS, 'longer', 'rece'))
        self.assertIn(' environment', ids(t, STARTS, 'longer', 'enviro'))
        self.assertNotIn(' the', ids(t, STARTS, 'longer', 'recie'))
        self.assertNotIn(' zebra', ids(t, STARTS, 'longer', 'recie'))
        self.assertNotIn(' rec', ids(t, STARTS, 'longer', 'recieve'), 'shorter than what was typed by more than one')
        self.assertIn(' είναι', ids(t, STARTS, 'longer', 'ειν'))


# ---- the weighted Damerau distance, written plainly ---------------------------------------------------------------------------
K = Costs


def lower1(c):
    return ord(c.lower()[:1])


def typed_extra(typed):
    out = []
    for j, c in enumerate(typed):
        before, after = typed[j - 1:j], typed[j + 1:j + 2]
        if c in APOSTROPHES:
            k = K.apostrophe
        elif before and c.lower() == before.lower():
            k = K.extra_double
        elif (before and near_keys(c, before)) or (after and near_keys(c, after)):
            k = K.extra_near
        else:
            k = K.extra
        out.append(k + (K.first if j == 0 else 0.0))
    return out


def sub_cost(t, c, j):
    if t == c:
        return 0.0
    if t.lower() == c.lower():
        return K.case
    if base_char(t) == base_char(c):
        return K.accent
    cost = K.near if near_keys(t, c) else K.vowel if base_char(t) in chars.VOWELS and base_char(c) in chars.VOWELS else K.other
    return cost + (K.first if j == 0 else 0.0)


def missing_cost(word, i):
    """What the i-th (0-based) letter of the word costs when the typed word lacks it."""
    c = word[i]
    if c in APOSTROPHES:
        return K.apostrophe
    if i > 0 and lower1(c) == lower1(word[i - 1]):
        return K.missing_double
    return K.missing + (K.first if i == 0 else 0.0)


def osa(word, typed):
    """D[i][j]: the least cost of the first i letters of the word against the first j typed letters."""
    n, m = len(typed), len(word)
    extra = typed_extra(typed)
    D = [[0.0] * (n + 1) for _ in range(m + 1)]
    for j in range(1, n + 1):
        D[0][j] = D[0][j - 1] + extra[j - 1]
    for i in range(1, m + 1):
        D[i][0] = D[i - 1][0] + missing_cost(word, i - 1)
        for j in range(1, n + 1):
            best = min(D[i - 1][j - 1] + sub_cost(typed[j - 1], word[i - 1], j - 1), D[i - 1][j] + missing_cost(word, i - 1), D[i][j - 1] + extra[j - 1])
            if i >= 2 and j >= 2 and lower1(word[i - 1]) == lower1(typed[j - 2]) and lower1(word[i - 2]) == lower1(typed[j - 1]) \
                    and lower1(word[i - 1]) != lower1(word[i - 2]):
                best = min(best, D[i - 2][j - 2] + K.swap)
            D[i][j] = best
    return D


def arrays(pieces):
    chars_ = np.zeros((len(pieces), MAX_CHARS), dtype=np.int32)
    for i, p in enumerate(pieces):
        chars_[i, :len(p)] = [ord(c) for c in p]
    return chars_, np.array([len(p) for p in pieces], dtype=np.int32)


ALPHABET = ['a', 'b', 'e', 'e', 'é', 'A', "'", 's', 'd', 'a', 'o', 'ε', 'ι']


class AdvanceTests(unittest.TestCase):
    def pairs(self, n=400, seed=11):
        rng = random.Random(seed)
        for _ in range(n):
            word = ''.join(rng.choice(ALPHABET) for _ in range(rng.randint(1, 7)))
            typed = ''.join(rng.choice(ALPHABET) for _ in range(rng.randint(1, 7)))
            if rng.random() < 0.4:                        # near each other more often than chance has it
                typed = list(word)
                for _ in range(rng.randint(0, 2)):
                    k = rng.choice(['drop', 'swap', 'double', 'other'])
                    if k == 'drop' and len(typed) > 1:
                        del typed[rng.randrange(len(typed))]
                    elif k == 'swap' and len(typed) > 1:
                        i = rng.randrange(len(typed) - 1)
                        typed[i], typed[i + 1] = typed[i + 1], typed[i]
                    elif k == 'double':
                        i = rng.randrange(len(typed))
                        typed.insert(i, typed[i])
                    else:
                        typed[rng.randrange(len(typed))] = rng.choice(ALPHABET)
                typed = ''.join(typed)
            yield word, typed

    def test_one_token_equals_the_plain_weighted_distance(self):
        for word, typed in self.pairs():
            w = TypedWord(typed)
            c, ln = arrays([word])
            rows, _, last, _ = advance(w, w.start(), c, ln)
            want = osa(word, typed)
            np.testing.assert_allclose(rows[0], want[len(word)], atol=1e-9, err_msg=f'{word!r} against {typed!r}')
            self.assertEqual(int(last[0]), ord(word[-1]))

    def test_many_tokens_at_once_each_as_alone(self):
        words = ['receive', 'recieve', 'rec', 'eive', 'the', 'ab', 'a', 'éé', "d'a", 'sss']
        typed = 'recieve'
        w = TypedWord(typed)
        c, ln = arrays(words)
        rows, _, _, _ = advance(w, w.start(), c, ln)
        for i, word in enumerate(words):
            np.testing.assert_allclose(rows[i], osa(word, typed)[len(word)], atol=1e-9, err_msg=word)

    def test_the_known_slips_cost_what_the_table_says(self):
        def whole(word, typed):
            w = TypedWord(typed)
            c, ln = arrays([word])
            return float(advance(w, w.start(), c, ln)[0][0, len(typed)])
        self.assertAlmostEqual(whole('word', 'word'), 0.0)
        self.assertAlmostEqual(whole('word', 'wrd'), K.missing)
        self.assertAlmostEqual(whole('word', 'Word'), K.case)
        self.assertAlmostEqual(whole('café', 'cafe'), K.accent)
        self.assertAlmostEqual(whole('the', 'teh'), K.swap)
        self.assertLess(whole('hello', 'helo'), whole('hello', 'hezo'))            # a letter left out is cheaper than a wrong one
        self.assertLess(whole('hello', 'hrllo'), whole('hello', 'hxllo'))          # a key beside the right one is cheaper than a far one
        self.assertLess(whole('hello', 'helllo'), whole('hello', 'helxlo'))        # a letter pressed twice is cheaper than a stray one

    def test_a_word_fed_as_two_or_three_tokens_gives_the_same_row(self):
        rng = random.Random(5)
        for word, typed in self.pairs(300, seed=21):
            if len(word) < 2:
                continue
            cuts = sorted(rng.sample(range(1, len(word)), min(len(word) - 1, rng.choice([1, 2]))))
            pieces = [word[a:b] for a, b in zip([0] + cuts, cuts + [len(word)])]
            w = TypedWord(typed)
            at = w.start()
            for p in pieces:
                c, ln = arrays([p])
                rows, before, last, _ = advance(w, at, c, ln)
                at = Aligned(rows[0], before[0], int(last[0]))
            np.testing.assert_allclose(at.row, osa(word, typed)[len(word)], atol=1e-9, err_msg=f'{pieces} against {typed!r}')

    def test_reach_is_the_least_cost_over_the_prefixes_of_the_token(self):
        for word, typed in self.pairs(300, seed=31):
            w = TypedWord(typed)
            c, ln = arrays([word])
            _, _, _, reached = advance(w, w.start(), c, ln, reach=True)
            D = osa(word, typed)
            self.assertAlmostEqual(float(reached[0]), min(D[i][len(typed)] for i in range(1, len(word) + 1)), places=9, msg=f'{word!r} {typed!r}')
        # a typed word that a token's beginning matches exactly costs nothing
        w = TypedWord('rece')
        c, ln = arrays(['receive'])
        self.assertAlmostEqual(float(advance(w, w.start(), c, ln, reach=True)[3][0]), 0.0)
        self.assertGreater(float(advance(w, w.start(), c, ln)[0][0, 4]), 0.0, 'the whole token is more than what was typed')

    def test_reach_goes_on_over_the_tokens_of_a_word(self):
        word, typed = 'receive', 'recie'
        w = TypedWord(typed)
        at, least = w.start(), None
        D = osa(word, typed)
        for piece, upto in (('rec', 3), ('ei', 5), ('ve', 7)):
            c, ln = arrays([piece])
            rows, before, last, reached = advance(w, at, c, ln, reach=True)
            at = Aligned(rows[0], before[0], int(last[0]))
            lows = [D[i][len(typed)] for i in range(upto - len(piece) + 1, upto + 1)]
            if least is not None:
                lows.append(least)
            least = min(lows)
            self.assertAlmostEqual(float(reached[0]), least, places=9)
        self.assertEqual(float(advance(w, w.start(), *arrays(['x']))[0][0, 0]), K.missing + K.first)

    def test_no_tokens_is_nothing(self):
        w = TypedWord('abc')
        rows, before, last, _ = advance(w, w.start(), np.zeros((0, MAX_CHARS), dtype=np.int32), np.zeros(0, dtype=np.int32))
        self.assertEqual((rows.shape, last.shape), ((0, 4), (0,)))

    def test_far_is_far(self):
        self.assertGreater(FAR, 1e6)
        self.assertGreater(K.most, 2 * K.swap)


if __name__ == '__main__':
    unittest.main()
