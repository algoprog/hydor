import json
import os
import unittest
from unittest import mock

import helpers
import numpy as np

from hydor_suggest import vocab as V
from hydor_suggest.cache import CacheFit
from hydor_suggest.decode import Cancelled
from hydor_suggest import fixes as fixes_mod
from hydor_suggest import infill
from hydor_suggest.engine import Engine, INSIDE_PRECISION, PAST_CONTEXTS, SlmRunner, _utf16, theta_for, with_points
from hydor_suggest.llm import LlmUnavailable


def llm_script(tok, Vq, text, base_len):
    """A fake language model that spells `text` (token by token) after the prompt's first `base_len` tokens."""
    ids = tok.encode(text, add_special_tokens=False).ids

    def script(prompt):
        i = len(prompt) - base_len
        if 0 <= i < len(ids):
            top = [(ids[i], float(np.log(0.9)))]
            others = [j for j in range(Vq) if j != ids[i]][:60]
            top += [(j, float(np.log(0.1 / 60))) for j in others]
            return top
        return [(j, float(np.log(1.0 / 60))) for j in range(60)]
    return script


class TextCutTests(unittest.TestCase):
    def test_split_typed(self):
        self.assertEqual(V.split_typed('hello wor'), ('hello', ' wor'))
        self.assertEqual(V.split_typed('hello '), ('hello', ' '))
        self.assertEqual(V.split_typed('hello'), ('', 'hello'))
        self.assertEqual(V.split_typed(''), ('', ''))
        self.assertEqual(V.split_typed('a\n\nb'), ('a', '\n\nb'))
        self.assertEqual(V.split_typed('Hello, wor'), ('Hello,', ' wor'))

    def test_last_words(self):
        self.assertEqual(V.last_words('one two  three four', 2), 'three four')
        self.assertEqual(V.last_words('one two', 5), 'one two')
        self.assertEqual(V.last_words('  one two  ', 1), 'two')
        self.assertEqual(V.last_words('one', 0), '')
        self.assertEqual(V.last_words('   ', 3), '')

    def test_segments_and_prefixes(self):
        text = ' '.join(f'w{i}' for i in range(250))
        segs = V.segments(text, 100)
        self.assertEqual(len(segs), 3)
        self.assertEqual(text[segs[0][0]:segs[0][1]].count(' '), 99)
        self.assertEqual(V.prefix_from_ids('chat'), [V.BOS, V.USER])
        self.assertEqual(V.prefix_from_ids('text'), [V.BOS, V.DOC])
        self.assertEqual(V.prefix_from_ids('chat', [10, 11], [12]), [V.BOS, V.AGENT, 10, 11, V.USER, 12, V.USER])
        self.assertEqual(V.prefix_from_ids('doc', doc=[10, 11]), [V.BOS, V.DOC, 10, 11, V.DOC])
        self.assertEqual(V.prefix_from_ids('chat', list(range(10, 20)), max_ctx=3), [V.BOS, V.AGENT, 17, 18, 19, V.USER])
        self.assertEqual(V.build_prefix(), '\n\n')
        self.assertEqual(V.build_prefix('a', '', 'd'), 'a\n\nd\n\n')

    def test_theta_interpolates_and_clamps(self):
        cal = {'mix': {'0.3': 0.2, '0.4': 0.3, '0.5': 0.5}, 'llm': {'0.4': 0.35}}
        self.assertAlmostEqual(theta_for(cal, 'mix', 0.35), 0.25)
        self.assertAlmostEqual(theta_for(cal, 'mix', 0.45), 0.4)
        self.assertAlmostEqual(theta_for(cal, 'mix', 0.3), 0.2)
        self.assertAlmostEqual(theta_for(cal, 'mix', 0.1), 0.2)
        self.assertAlmostEqual(theta_for(cal, 'mix', 0.6), 0.5)
        self.assertAlmostEqual(theta_for(cal, 'llm', 0.5), 0.35)
        self.assertAlmostEqual(theta_for(cal, 'slm', 0.4), 0.3)          # no table of its own: the mix's
        self.assertAlmostEqual(theta_for({}, 'slm', 0.4), 0.4)

    def test_with_points_adds_thresholds_the_release_does_not_list(self):
        cal = {'mix': {'0.3': 0.2, '0.4': 0.3, '0.5': 0.5}, 'llm': {'0.3': 0.25, '0.4': 0.35}, 'source': 'flores'}
        before = json.loads(json.dumps(cal))
        extra = {'mix': {'0.2': 0.08, '0.25': 0.14}, 'llm': {'0.2': 0.1}, 'slm': {'0.2': 0.11}}
        out = with_points(cal, extra)
        self.assertEqual(out['mix'], {'0.3': 0.2, '0.4': 0.3, '0.5': 0.5, '0.2': 0.08, '0.25': 0.14})
        self.assertEqual(out['llm'], {'0.3': 0.25, '0.4': 0.35, '0.2': 0.1})
        self.assertNotIn('slm', out)                                     # the release has no table for it: it keeps using the mix's
        self.assertEqual(out['source'], 'flores')                        # entries that are not tables stay
        self.assertEqual(cal, before)                                    # the input is not changed
        self.assertIsNot(out['mix'], cal['mix'])
        # A precision the release lists is never replaced, however it is written.
        out = with_points({'mix': {'0.30': 0.2, '0.4': 0.3}}, {'mix': {'0.3': 0.99, '0.4': 0.99, '0.2': 0.05}})
        self.assertEqual(out['mix'], {'0.30': 0.2, '0.4': 0.3, '0.2': 0.05})
        out = with_points({'mix': {'0.3': 0.2}}, {'mix': {'0.30': 0.99}})
        self.assertEqual(out['mix'], {'0.3': 0.2})
        # Nothing to add, or nothing to add to.
        self.assertEqual(with_points(cal, None), cal)
        self.assertEqual(with_points(cal, {}), cal)
        self.assertEqual(with_points({}, extra), {})
        self.assertEqual(with_points(None, extra), {})
        self.assertEqual(with_points({'mix': 'odd'}, {'mix': {'0.2': 0.1}}), {'mix': 'odd'})
        # The merged table interpolates between the new point and the release's first, and 0.2 no longer clamps to the 0.3 threshold.
        merged = with_points(cal, extra)
        self.assertAlmostEqual(theta_for(cal, 'mix', 0.2), 0.2)           # as the release alone: clamped to the 0.3 threshold
        self.assertAlmostEqual(theta_for(merged, 'mix', 0.2), 0.08)
        self.assertAlmostEqual(theta_for(merged, 'mix', 0.25), 0.14)
        self.assertAlmostEqual(theta_for(merged, 'mix', 0.275), 0.17)     # between 0.25 (0.14) and 0.3 (0.2)
        self.assertAlmostEqual(theta_for(merged, 'mix', 0.3), 0.2)
        self.assertAlmostEqual(theta_for(merged, 'mix', 0.35), 0.25)      # the release's own points are as they were
        self.assertAlmostEqual(theta_for(merged, 'mix', 0.1), 0.08)
        self.assertAlmostEqual(theta_for(merged, 'llm', 0.2), 0.1)
        self.assertAlmostEqual(theta_for(merged, 'llm', 0.25), 0.175)     # between 0.2 (0.1) and 0.3 (0.25)
        self.assertAlmostEqual(theta_for(merged, 'slm', 0.2), 0.08)       # no table of its own: the mix's, with its new points


class EngineTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = helpers.tmpdir()
        cls.release = os.path.join(cls.dir.name, 'release')
        cls.config = helpers.make_release(cls.release)
        cls.Vq = cls.config['llm_vocab']
        cls.tok = helpers.make_tokenizer()

    @classmethod
    def tearDownClass(cls):
        cls.dir.cleanup()

    def engine(self, llm_url=None, **kw):
        e = Engine()
        e.load(self.release, kw.pop('personal_dir', None), llm_url, 2, kw.pop('options', None))
        self.addCleanup(lambda: e.client and e.client.close())
        return e

    # ---- the small model alone -------------------------------------------------------------------------------------------
    def test_small_model_alone_answers_in_the_documented_shape(self):
        e = self.engine()
        out = e.suggest({'surface': 'chat', 'text': 'we are writing a message to the as', 'reply': 'Hello, how can I help you today?',
                         'precision': 0.4})
        self.assertEqual(out['plan'], 'slm')
        self.assertEqual(set(out) - {'lang'}, {'word', 'next', 'conf', 'conf_next', 'theta', 'show', 'show_next', 'plan', 'ms', 'model'})
        self.assertAlmostEqual(out['theta'], 0.15)
        self.assertEqual(out['show'], out['conf'] >= 0.15)
        self.assertEqual(set(out['ms']), {'total', 'llm', 'slm'})
        self.assertEqual(out['ms']['llm'], 0.0)
        self.assertIsInstance(out['word'], str)
        self.assertTrue(0.0 <= out['conf'] <= 1.0)

    def test_typed_letters_are_not_repeated_in_the_word(self):
        e = self.engine()
        out = e.suggest({'surface': 'text', 'text': 'the quick brown fo'})
        self.assertFalse(out['word'].startswith('fo') and len(out['word']) > 8)
        self.assertEqual(out['word'], out['word'].rstrip())

    def test_typed_words_and_context_words_limit_what_is_read(self):
        e = self.engine()
        text = ' '.join(f'w{i}' for i in range(30)) + ' wor'
        reply = ' '.join(f'r{i}' for i in range(30))
        full = e.prepare({'surface': 'chat', 'text': text, 'reply': reply})
        few = e.prepare({'surface': 'chat', 'text': text, 'reply': reply, 'typed_words': 5, 'context_words': 3})
        none = e.prepare({'surface': 'chat', 'text': text, 'reply': reply, 'context_words': 0})
        self.assertEqual(few.target_text, 'w25 w26 w27 w28 w29')
        self.assertEqual(few.agent_ctx, 'r27 r28 r29')
        self.assertEqual(full.target_text.split()[0], 'w0')
        self.assertEqual(none.agent_ctx, '')
        self.assertEqual(none.slm_ids[:2], [V.BOS, V.USER])
        self.assertLess(len(few.llm_prompt), len(full.llm_prompt))
        doc = e.prepare({'surface': 'doc', 'text': 'a b c', 'doc': reply, 'context_words': 2})
        self.assertEqual(doc.doc_ctx, 'r28 r29')
        e.opts['typed_words'] = 7                                   # the load options are the default
        self.assertEqual(e.prepare({'surface': 'chat', 'text': text}).target_text.count(' '), 6)
        self.assertEqual(e.suggest({'surface': 'chat', 'text': text, 'reply': reply, 'typed_words': 5, 'context_words': 0})['plan'], 'slm')

    def test_empty_and_overlong_typed_words(self):
        e = self.engine()
        out = e.suggest({'surface': 'text', 'text': ''})
        self.assertIn('word', out)
        out = e.suggest({'surface': 'text', 'text': 'x' * 500})
        self.assertEqual((out['word'], out['show']), ('', False))
        with self.assertRaises(ValueError):
            e.suggest({'surface': 'nope', 'text': 'a'})

    def test_state_of_the_small_model_is_extended_not_run_again(self):
        e = self.engine()
        req = {'surface': 'chat', 'text': 'we are writing a message to the as', 'reply': 'Hello, how can I help you today?', 'next': False}
        e.suggest(req)
        full = e.runner.fed
        e.suggest({**req, 'text': 'we are writing a message to the ass'})         # the same context, one more letter typed
        steps_only = e.runner.fed - full
        self.assertLessEqual(steps_only, 8)
        before = e.runner.fed
        e.suggest({**req, 'text': 'we are writing a message to the assistant is'})        # the context grew by a few tokens
        grown = e.runner.fed - before
        self.assertLess(grown, full // 2)
        # and the extended state equals a state run from scratch
        ids = list(e.runner.ids)
        ref = Engine()
        ref.load(self.release, None, None, 2)
        ref.runner.prepare(ids)
        fin = np.isfinite(e.runner.base_row)
        self.assertTrue(np.array_equal(fin, np.isfinite(ref.runner.base_row)))
        self.assertLess(float(np.abs(ref.runner.base_row[fin] - e.runner.base_row[fin]).max()), 1e-4)
        # a context that is not an extension starts again
        e.suggest({**req, 'text': 'hello world how are you today a'})
        self.assertGreater(e.runner.fed - before - grown, 5)

    def test_cancel_stops_decoding_between_steps(self):
        e = self.engine()
        n = {'c': 0}

        def cancelled():
            n['c'] += 1
            return n['c'] > 1
        with self.assertRaises(Cancelled):
            e.suggest({'surface': 'text', 'text': 'the quick br'}, cancelled)

    def test_statistics(self):
        e = self.engine()
        for i in range(5):
            e.suggest({'surface': 'text', 'text': 'the quick br' + 'o' * i})
        self.assertEqual(e.requests, 5)
        self.assertLessEqual(e.percentile(0.5), e.percentile(0.9))

    # ---- the language model through llama-server ----------------------------------------------------------------------------
    def test_doc_uses_the_language_model_and_reads_its_prompt(self):
        fake = helpers.FakeLlama(self.Vq)
        self.addCleanup(fake.stop)
        e = self.engine(fake.url)
        doc = 'The project is about writing a small parser. ' * 3
        ctx = V.last_words(doc, 100)
        base = len(self.tok.encode(ctx + '\n\n', add_special_tokens=False).ids) + len(self.tok.encode('the quick', add_special_tokens=False).ids)
        fake.script = llm_script(self.tok, self.Vq, ' brown fox today', base)
        out = e.suggest({'surface': 'doc', 'text': 'the quick bro', 'doc': doc, 'next': True, 'precision': 0.4})
        self.assertEqual(out['plan'], 'llm')
        self.assertEqual(out['word'], 'wn')
        self.assertEqual(out['next'], ' fox')
        self.assertGreater(out['conf'], 0.5)
        self.assertTrue(out['show'])
        self.assertAlmostEqual(out['theta'], 0.35)
        first = fake.requests[0]
        want = self.tok.encode(ctx + '\n\n', add_special_tokens=False).ids + self.tok.encode('the quick', add_special_tokens=False).ids
        self.assertEqual(first['prompt'], want)
        self.assertEqual((first['n_predict'], first['n_probs'], first['temperature'], first['cache_prompt']), (1, 1000, 0, True))
        self.assertGreater(out['ms']['llm'], 0)

    def lone_space_script(self, text, base_len):
        """A language model that likes a lone space token first (as Qwen does), then spells `text` as the tokenizer writes it."""
        spell = llm_script(self.tok, self.Vq, text, base_len)
        space = self.tok.token_to_id('\u0120')

        def script(prompt):
            top = spell(prompt)
            return [(space, float(np.log(0.6)))] + [(i, lp) for i, lp in top if i != space] if len(prompt) == base_len else top
        return script

    def test_a_lone_space_is_not_taken_for_the_word(self):
        fake = helpers.FakeLlama(self.Vq)
        self.addCleanup(fake.stop)
        e = self.engine(fake.url)
        base = len(self.tok.encode('\n\n', add_special_tokens=False).ids) + len(self.tok.encode('is it the', add_special_tokens=False).ids)
        # typed after a word: the word is the one after the separator, without a second space
        fake.script = self.lone_space_script(' project plan', base)
        out = e.suggest({'surface': 'doc', 'text': 'is it the ', 'next': True})
        self.assertEqual((out['word'], out['next']), ('project', ' plan'))
        self.assertGreater(out['conf'], 0.7)                         # not 0.6/0.9 of a path through the lone space
        # typed letters of a word: the lone space is the likeliest allowed token, but a word does not begin with it
        out = e.suggest({'surface': 'doc', 'text': 'is it the proj', 'next': False})
        self.assertEqual(out['word'], 'ect')
        self.assertGreater(out['conf'], 0.7)

    def test_without_next_the_next_word_is_not_decoded(self):
        fake = helpers.FakeLlama(self.Vq)
        self.addCleanup(fake.stop)
        e = self.engine(fake.url)
        base = len(self.tok.encode('\n\n', add_special_tokens=False).ids) + len(self.tok.encode('the quick', add_special_tokens=False).ids)
        fake.script = llm_script(self.tok, self.Vq, ' brown fox today', base)
        a = e.suggest({'surface': 'text', 'text': 'the quick bro', 'next': False, 'switch': False})
        self.assertEqual(a['next'], '')
        n_without = len(fake.requests)
        e.suggest({'surface': 'text', 'text': 'the quick bro', 'next': True, 'switch': False})
        self.assertGreater(len(fake.requests) - n_without, n_without)

    def test_a_low_confidence_word_skips_the_next_word(self):
        fake = helpers.FakeLlama(self.Vq, script=lambda prompt: [(j, float(np.log(1 / 60))) for j in range(60)])
        self.addCleanup(fake.stop)
        e = self.engine(fake.url)
        out = e.suggest({'surface': 'doc', 'text': 'the quick bro', 'next': True})
        self.assertFalse(out['show'])
        self.assertEqual((out['next'], out['conf_next'], out['show_next']), ('', 0.0, False))

    def test_plan_follows_the_language_guess(self):
        fake = helpers.FakeLlama(self.Vq)
        self.addCleanup(fake.stop)
        e = self.engine(fake.url)
        en = 'the quick brown fox jumps over the lazy dog and we are writing a message'
        el = 'ευχαριστώ πολύ για τη βοήθεια σας καλημέρα σας τι κάνετε σήμερα'
        out = e.suggest({'surface': 'chat', 'text': en + ' th', 'reply': ''})
        self.assertEqual((out['plan'], out.get('lang')), ('llm', 'eng_Latn'))            # the switch gives English to the language model
        out = e.suggest({'surface': 'chat', 'text': el + ' κα', 'reply': ''})
        self.assertEqual((out['plan'], out.get('lang')), ('mix', 'ell_Grek'))
        out = e.suggest({'surface': 'chat', 'text': en + ' th', 'reply': '', 'switch': False})
        self.assertEqual(out['plan'], 'mix')
        code = 'the quick brown fox = foo(bar[0]) + /usr/bin/the_lazy_dog_x.sh th'
        out = e.suggest({'surface': 'chat', 'text': code, 'reply': ''})
        self.assertEqual(out['plan'], 'mix')                                              # code is not a language
        self.assertNotIn('lang', out)
        out = e.suggest({'surface': 'chat', 'text': 'the qu', 'reply': ''})
        self.assertEqual(out['plan'], 'mix')                                              # too few tokens to guess a language
        self.assertNotIn('lang', out)

    def test_a_language_the_person_wrote_a_lot_in_uses_the_mix(self):
        fake = helpers.FakeLlama(self.Vq)
        self.addCleanup(fake.stop)
        with helpers.tmpdir() as pd:
            self.write_personal(pd, {'eng_Latn': 2500, 'ell_Grek': 100})
            e = self.engine(fake.url, personal_dir=pd)
            en = 'the quick brown fox jumps over the lazy dog and we are writing a message'
            self.assertEqual(e.suggest({'surface': 'chat', 'text': en + ' th'})['plan'], 'mix')
            e2 = self.engine(fake.url)
            self.assertEqual(e2.suggest({'surface': 'chat', 'text': en + ' th'})['plan'], 'llm')
            self.assertEqual(e.suggest({'surface': 'doc', 'text': en + ' th'})['plan'], 'llm')

    def test_mix_asks_the_language_model_for_each_step_and_mixes(self):
        fake = helpers.FakeLlama(self.Vq)
        self.addCleanup(fake.stop)
        e = self.engine(fake.url)
        out = e.suggest({'surface': 'text', 'text': 'we write a mess', 'switch': False})
        self.assertEqual(out['plan'], 'mix')
        self.assertGreaterEqual(len(fake.requests), 1)
        self.assertGreater(out['ms']['llm'], 0)
        self.assertGreater(out['ms']['slm'], 0)
        # each step's prompt extends the one before by the decoded token
        prompts = [r['prompt'] for r in fake.requests]
        self.assertTrue(all(len(b) == len(a) + 1 and b[:len(a)] == a for a, b in zip(prompts, prompts[1:])))

    def test_a_language_model_that_stops_answering_falls_back_to_the_small_model(self):
        fake = helpers.FakeLlama(self.Vq)
        e = self.engine(fake.url)
        e.suggest({'surface': 'text', 'text': 'we write a mess', 'switch': False})
        fake.close_each = True
        fake.stop()
        e.client.close()
        out = e.suggest({'surface': 'text', 'text': 'we write a mess', 'switch': False})
        self.assertEqual(out['plan'], 'slm')
        self.assertIsNotNone(e.llm_error)

    # ---- the session cache -------------------------------------------------------------------------------------------------
    def test_session_cache_steers_the_word(self):
        e = self.engine(options={'max_tokens': 16})         # the tiny tokenizer cuts a word into many small tokens
        e.release.cache_fits['slm'] = CacheFit(8.0, 0.0, 8.0)            # a cache that decides
        e.session('s1', ['please send the project plan', 'the project is attached'])
        with_cache = e.suggest({'surface': 'chat', 'text': 'could you open the proj', 'session': 's1', 'cache': True, 'next': False})
        without = e.suggest({'surface': 'chat', 'text': 'could you open the proj', 'session': 's1', 'cache': False, 'next': False})
        self.assertEqual(with_cache['word'], 'ect')
        self.assertGreater(with_cache['conf'], 0.02)
        self.assertGreater(with_cache['conf'], without['conf'])
        other = e.suggest({'surface': 'chat', 'text': 'could you open the proj', 'session': 'unknown', 'cache': True, 'next': False})
        self.assertLess(other['conf'], with_cache['conf'])

    def test_the_agents_reply_and_the_previous_message_feed_the_cache(self):
        e = self.engine(options={'max_tokens': 16})
        e.release.cache_fits['slm'] = CacheFit(8.0, 0.0, 8.0)
        out = e.suggest({'surface': 'chat', 'text': 'could you open the proj', 'reply': 'The project is ready.',
                         'prev': 'send the project plan', 'next': False})
        self.assertEqual(out['word'], 'ect')

    def test_sessions_are_least_recently_used_out_and_ids_are_strings(self):
        e = self.engine(options={'sessions': 3})
        for sid in ('a', 'b', 'c'):
            e.session(sid, [f'text {sid}'])
        e.session('a', ['text a again'])                       # a was used: b is now the oldest
        e.session('d', ['text d'])
        self.assertEqual(list(e._session_texts), ['c', 'a', 'd'])
        e.suggest({'surface': 'chat', 'text': 'the qu', 'session': 'c', 'next': False})      # a suggest in c uses it too
        e.session('e', ['text e'])
        self.assertEqual(list(e._session_texts), ['d', 'c', 'e'])
        self.assertIn('c', e._session_texts)
        self.assertNotIn('a', e._session_texts)
        e.session(7, ['numbers are ids too'])                  # an id that is a number is the same session as its string
        e.session('7', ['again'])
        self.assertEqual([k for k in e._session_texts if k == '7'], ['7'])
        self.assertEqual(e._session_texts['7'], ['again'])
        e.suggest({'surface': 'chat', 'text': 'the qu', 'session': 7, 'next': False})          # a suggest with a number finds it

    def test_typed_words_zero_is_zero_not_the_default(self):
        e = self.engine()
        pr = e.prepare({'surface': 'chat', 'text': 'one two three wor', 'typed_words': 0})
        self.assertEqual(pr.target_text, '')
        pr = e.prepare({'surface': 'chat', 'text': 'one two three wor'})
        self.assertEqual(pr.target_text, 'one two three')

    def test_calibration_of_the_app_adds_thresholds_to_the_releases_own(self):
        own = json.loads(json.dumps(self.calibration_file()))
        extra = {'mix': {'0.2': 0.05}, 'llm': {'0.2': 0.07}, 'slm': {'0.2': 0.04}}
        e = self.engine()
        ask = {'surface': 'text', 'text': 'we are writing a message to the as', 'precision': 0.2}
        out = e.suggest(ask)
        self.assertEqual(out['plan'], 'slm')                                       # no language model: the small model's table
        self.assertAlmostEqual(out['theta'], 0.1)                                  # the release's own: 0.2 clamps to its 0.3 threshold
        e.load(self.release, None, None, 2, None, extra)
        self.assertEqual(e.release.own_calibration, own)
        self.assertEqual(e.release.calibration['slm'], {**own['slm'], '0.2': 0.04})
        out = e.suggest(ask)
        self.assertEqual(out['plan'], 'slm')
        self.assertAlmostEqual(out['theta'], 0.04)
        self.assertAlmostEqual(e.suggest({**ask, 'precision': 0.25})['theta'], 0.07)  # halfway between 0.04 and the release's 0.1
        self.assertAlmostEqual(e.suggest({**ask, 'precision': 0.4})['theta'], 0.15)   # the release's own points are as they were
        self.assertAlmostEqual(e.suggest({'surface': 'text', 'text': ask['text']})['theta'], 0.04)   # the default precision is 0.2
        # Loaded again without them, it is the release's own table again.
        e.load(self.release, None, None, 2)
        self.assertEqual(e.release.calibration, own)
        self.assertEqual(e.release.own_calibration, own)
        self.assertAlmostEqual(e.suggest(ask)['theta'], 0.1)
        # And again with them: the release's file was not changed by the first time.
        e.load(self.release, None, None, 2, None, extra)
        self.assertAlmostEqual(e.suggest(ask)['theta'], 0.04)
        self.assertEqual(e.release.own_calibration, own)

    def test_a_threshold_of_the_request_is_used_for_its_plan_to_show_and_to_decode_on(self):
        fake = helpers.FakeLlama(self.Vq)
        self.addCleanup(fake.stop)
        e = self.engine(fake.url)
        base = len(self.tok.encode('\n\n', add_special_tokens=False).ids) + len(self.tok.encode('the quick', add_special_tokens=False).ids)
        fake.script = llm_script(self.tok, self.Vq, ' brown fox today', base)
        ask = {'surface': 'doc', 'text': 'the quick bro', 'next': True, 'precision': 0.4}
        plain = e.suggest(ask)
        self.assertEqual(plain['plan'], 'llm')
        self.assertAlmostEqual(plain['theta'], 0.35)
        self.assertTrue(plain['show'])
        self.assertTrue(plain['next'])
        # one over the word's confidence: hidden (the word is still answered), and no next word is decoded
        n = len(fake.requests)
        high = e.suggest({**ask, 'theta': {'llm': 1.01}})
        n_high = len(fake.requests) - n
        self.assertAlmostEqual(high['theta'], 1.01)
        self.assertEqual((high['show'], high['next'], high['show_next']), (False, '', False))
        self.assertEqual((high['word'], high['conf']), (plain['word'], plain['conf']))
        n = len(fake.requests)
        low = e.suggest({**ask, 'theta': {'llm': 0.0}})
        self.assertAlmostEqual(low['theta'], 0.0)
        self.assertTrue(low['show'])
        self.assertEqual(low['next'], plain['next'])
        self.assertGreater(len(fake.requests) - n, n_high)
        # another plan's threshold, or one that is no number, leaves the release's
        for theta in ({'mix': 0.99, 'slm': 0.99}, {'llm': None}, {'llm': True}, {'llm': float('nan')}, {}, None, 0.5):
            self.assertAlmostEqual(e.suggest({**ask, 'theta': theta})['theta'], 0.35, msg=repr(theta))

    def test_a_load_that_fails_does_not_keep_the_added_thresholds(self):
        e = self.engine()
        before = e.release.calibration
        with self.assertRaises(Exception):
            e.load(self.release, None, 'ftp://nowhere', 2, None, {'slm': {'0.2': 0.01}})
        self.assertIs(e.release.calibration, before)
        self.assertNotIn('0.2', e.release.calibration['slm'])
        self.assertAlmostEqual(e.suggest({'surface': 'text', 'text': 'the quick br', 'precision': 0.2})['theta'], 0.1)

    def calibration_file(self):
        with open(os.path.join(self.release, 'calibration.json'), encoding='utf-8') as f:
            return json.load(f)

    def test_a_load_that_fails_changes_nothing(self):
        e = self.engine()
        runner, model, release = e.runner, e.model, e.release
        with self.assertRaises(Exception):
            e.load(self.release, None, 'ftp://nowhere', 2)               # the client cannot be built
        self.assertIs(e.runner, runner)
        self.assertIs(e.model, model)
        self.assertIs(e.release, release)
        self.assertIn('word', e.suggest({'surface': 'text', 'text': 'the quick br'}))
        with self.assertRaises(Exception):
            e.load(os.path.join(self.dir.name, 'missing'))
        self.assertIs(e.release, release)

    def test_a_language_model_that_failed_is_left_alone_for_a_while(self):
        fake = helpers.FakeLlama(self.Vq)
        e = self.engine(fake.url)
        now = {'t': 1000.0}
        e._clock = lambda: now['t']
        e.suggest({'surface': 'text', 'text': 'we write a mess', 'switch': False})
        fake.stop()
        e.client.close()
        out = e.suggest({'surface': 'text', 'text': 'we write a mess', 'switch': False})
        self.assertEqual(out['plan'], 'slm')                                 # fell back, and noted it
        fake2 = helpers.FakeLlama(self.Vq)
        self.addCleanup(fake2.stop)
        e.client = type(e.client)(fake2.url)                                 # the server is back, but is not asked yet
        now['t'] += 10
        self.assertEqual(e.suggest({'surface': 'text', 'text': 'we write a mess', 'switch': False})['plan'], 'slm')
        self.assertEqual(fake2.requests, [])
        now['t'] += 25                                                       # 30 s after the failure
        self.assertEqual(e.suggest({'surface': 'text', 'text': 'we write a mess', 'switch': False})['plan'], 'mix')
        self.assertGreater(len(fake2.requests), 0)
        e.client.close()

    def test_no_answer_for_one_prompt_does_not_switch_the_language_model_off(self):
        fake = helpers.FakeLlama(self.Vq)
        self.addCleanup(fake.stop)
        e = self.engine(fake.url)
        fake.drop_probs = lambda body: True                                  # the server is there, but gives no probabilities
        out = e.suggest({'surface': 'text', 'text': 'we write a mess', 'switch': False})
        self.assertEqual(out['plan'], 'slm')                                 # this suggestion comes from the small model
        self.assertIsNotNone(e.llm_error)
        self.assertEqual(e.llm_down_until, 0.0)
        fake.drop_probs = None
        self.assertEqual(e.suggest({'surface': 'text', 'text': 'we write a mess', 'switch': False})['plan'], 'mix')

    def test_the_token_cache_is_bounded_by_characters(self):
        import hydor_suggest.engine as eng
        e = self.engine()
        old = eng.ENC_MAX_CHARS
        eng.ENC_MAX_CHARS = 5000
        self.addCleanup(lambda: setattr(eng, 'ENC_MAX_CHARS', old))
        for i in range(20):
            e.encode(('word%d ' % i) * 150)                                  # about 900 characters each
        self.assertLessEqual(e._enc_chars, 5000)
        self.assertEqual(e._enc_chars, sum(len(k) for k in e._enc))
        self.assertGreater(len(e._enc), 0)

    def test_sessions_are_kept_for_the_last_few(self):
        e = self.engine(options={'sessions': 2})
        for i in range(4):
            e.session(f's{i}', [f'text {i}'])
        self.assertEqual(list(e._session_texts), ['s2', 's3'])

    # ---- the personal model -------------------------------------------------------------------------------------------------
    def write_personal(self, folder, languages, break_it=False):
        from hydor_suggest.config import config_from_dict
        sd = helpers.random_weights(config_from_dict(self.config['slm']), seed=5)
        if break_it:
            del sd['emb_proj.weight']
        helpers.save_weights(os.path.join(folder, 'model.safetensors'), sd)
        helpers.write_json(os.path.join(folder, 'config.json'), self.config)
        helpers.write_json(os.path.join(folder, 'meta.json'), {'trained_at': 1, 'tokens': 5000, 'languages': languages, 'dev_nll': 5.0})

    def test_personal_model_and_its_gate_are_used(self):
        with helpers.tmpdir() as pd:
            self.write_personal(pd, {'ell_Grek': 3000})
            gate = {'features': ['llm_entropy', 'llm_maxp', 'slm_entropy', 'slm_maxp', 'slm_unk', 'log1p_pos', 'word_start'],
                    'w': [0] * 7, 'b': 9.0, 'mu': [0] * 7, 'sd': [1] * 7}
            helpers.write_json(os.path.join(pd, 'gate.json'), gate)
            e = Engine()
            res = e.load(self.release, pd, None, 2)
            self.assertEqual(res, {'model': 'personal', 'languages': {'ell_Grek': 3000}})
            self.assertEqual(e.gate.b, 9.0)
            base = Engine()
            self.assertEqual(base.load(self.release, None, None, 2), {'model': 'base', 'languages': {}})
            self.assertNotEqual(base.gate.b, 9.0)
            a = e.suggest({'surface': 'text', 'text': 'the quick br'})
            b = base.suggest({'surface': 'text', 'text': 'the quick br'})
            self.assertNotEqual((a['word'], a['conf']), (b['word'], b['conf']))

    EN = 'the quick brown fox jumps over the lazy dog and we are writing a message'
    EL = 'ευχαριστώ πολύ για τη βοήθεια σας καλημέρα σας τι κάνετε σήμερα'

    def test_both_small_models_are_loaded_and_share_the_graph(self):
        with helpers.tmpdir() as pd:
            self.write_personal(pd, {'eng_Latn': 3000})
            e = self.engine(personal_dir=pd)
            self.assertIsNotNone(e.base)
            self.assertIsNotNone(e.personal)
            self.assertIsNot(e.base.model, e.personal.model)
            self.assertEqual(e.base.model.graph, e.personal.model.graph)          # one graph, two weight sets
            self.assertFalse(np.array_equal(e.base.model.table, e.personal.model.table))
            self.assertIsNot(e.base.runner, e.personal.runner)                     # a state of its own each
            self.assertEqual((e.kind, e.languages), ('personal', {'eng_Latn': 3000}))
            alone = self.engine()
            self.assertIsNone(alone.personal)
            self.assertEqual((alone.kind, alone.languages), ('base', {}))

    def test_a_language_the_person_writes_in_uses_the_personal_model_and_others_the_published_one(self):
        fake = helpers.FakeLlama(self.Vq)
        self.addCleanup(fake.stop)
        with helpers.tmpdir() as pd:
            self.write_personal(pd, {'eng_Latn': 2500, 'ell_Grek': 100})          # Greek: too few of their tokens to count
            e = self.engine(fake.url, personal_dir=pd)
            out = e.suggest({'surface': 'chat', 'text': self.EN + ' th', 'reply': ''})
            self.assertEqual((out['lang'], out['plan'], out['model']), ('eng_Latn', 'mix', 'personal'))
            out = e.suggest({'surface': 'chat', 'text': self.EL + ' κα', 'reply': ''})
            self.assertEqual((out['lang'], out['plan'], out['model']), ('ell_Grek', 'mix', 'base'))     # the switch keeps its say
            out = e.suggest({'surface': 'chat', 'text': 'the qu', 'reply': ''})
            self.assertNotIn('lang', out)
            self.assertEqual((out['plan'], out['model']), ('mix', 'personal'))              # no confident guess: the personal one
            out = e.suggest({'surface': 'text', 'text': 'the quick br'})
            self.assertEqual(out['model'], 'personal')
            # a document keeps its plan (Qwen3.5 alone), which uses no small model
            out = e.suggest({'surface': 'doc', 'text': self.EN + ' th'})
            self.assertEqual(out['plan'], 'llm')
            self.assertNotIn('model', out)

    def test_a_language_not_written_in_follows_the_switch_with_the_published_model(self):
        fake = helpers.FakeLlama(self.Vq)
        self.addCleanup(fake.stop)
        with helpers.tmpdir() as pd:
            self.write_personal(pd, {'ell_Grek': 3000})
            e = self.engine(fake.url, personal_dir=pd)
            out = e.suggest({'surface': 'chat', 'text': self.EN + ' th', 'reply': ''})
            self.assertEqual((out['lang'], out['plan']), ('eng_Latn', 'llm'))                # the switch gives English to Qwen3.5 alone
            self.assertNotIn('model', out)
            out = e.suggest({'surface': 'chat', 'text': self.EN + ' th', 'reply': '', 'switch': False})
            self.assertEqual((out['plan'], out['model']), ('mix', 'base'))                   # mixed with the published model
            out = e.suggest({'surface': 'chat', 'text': self.EL + ' κα', 'reply': ''})
            self.assertEqual((out['plan'], out['model']), ('mix', 'personal'))
            # without the language model the small model answers alone: the published one outside the person's languages
            e.client.close()
            e.client = None
            out = e.suggest({'surface': 'chat', 'text': self.EN + ' th', 'reply': ''})
            self.assertEqual((out['plan'], out['model']), ('slm', 'base'))
            out = e.suggest({'surface': 'chat', 'text': self.EL + ' κα', 'reply': ''})
            self.assertEqual((out['plan'], out['model']), ('slm', 'personal'))

    def test_the_published_model_answers_as_it_does_alone_and_the_personal_one_differently(self):
        with helpers.tmpdir() as pd:
            self.write_personal(pd, {'ell_Grek': 3000})
            both = self.engine(personal_dir=pd)
            alone = self.engine()
            req = {'surface': 'chat', 'text': self.EN + ' th', 'reply': ''}
            a, b = both.suggest(dict(req)), alone.suggest(dict(req))
            self.assertEqual((a['model'], b['model']), ('base', 'base'))
            self.assertEqual((a['word'], a['conf'], a['conf_next']), (b['word'], b['conf'], b['conf_next']))
            c = both.suggest({'surface': 'chat', 'text': self.EL + ' κα', 'reply': ''})
            self.assertEqual(c['model'], 'personal')

    def test_each_small_model_keeps_its_own_state(self):
        with helpers.tmpdir() as pd:
            self.write_personal(pd, {'ell_Grek': 3000})
            e = self.engine(personal_dir=pd)
            e.suggest({'surface': 'chat', 'text': self.EN + ' th', 'reply': ''})                  # the published model
            base_ids = list(e.base.runner.ids)
            personal_ids = list(e.personal.runner.ids)
            self.assertEqual(personal_ids, [V.BOS, V.DOC])                                      # untouched by it
            e.suggest({'surface': 'chat', 'text': self.EL + ' κα', 'reply': ''})                  # the personal one
            self.assertEqual(list(e.base.runner.ids), base_ids)                                 # and it did not touch the published one's
            self.assertGreater(len(e.personal.runner.ids), 2)
            fed = e.base.runner.fed
            e.suggest({'surface': 'chat', 'text': self.EN + ' th', 'reply': ''})                  # the same context again: no new tokens fed
            self.assertLess(e.base.runner.fed - fed, len(base_ids))

    def test_a_reload_keeps_the_models_that_did_not_change_and_drops_a_removed_personal_one(self):
        with helpers.tmpdir() as pd:
            self.write_personal(pd, {'ell_Grek': 3000})
            e = self.engine(personal_dir=pd)
            base, personal = e.base.model, e.personal.model
            e.load(self.release, pd, None, 2)
            self.assertIs(e.base.model, base)
            self.assertIs(e.personal.model, personal)
            res = e.load(self.release, None, None, 2)
            self.assertEqual(res, {'model': 'base', 'languages': {}})
            self.assertIsNone(e.personal)
            self.assertIs(e.base.model, base)
            self.assertIsNone(personal.pool)                                                    # let go of
            self.assertEqual(e.suggest({'surface': 'text', 'text': 'the quick br'})['model'], 'base')

    def test_a_broken_personal_model_leaves_the_base_one_running(self):
        with helpers.tmpdir() as pd:
            self.write_personal(pd, {'ell_Grek': 3000}, break_it=True)
            e = Engine()
            res = e.load(self.release, pd, None, 2)
            self.assertEqual((res['model'], res['languages']), ('base', {}))
            self.assertIn('personal_error', res)
            self.assertEqual(e.suggest({'surface': 'text', 'text': 'the quick br'})['plan'], 'slm')

    def test_a_release_in_another_format_is_refused(self):
        with helpers.tmpdir() as d:
            helpers.make_release(d)
            with open(os.path.join(d, 'config.json')) as f:
                cfg = json.load(f)
            cfg['format'] = 'hydor-suggest/9'
            helpers.write_json(os.path.join(d, 'config.json'), cfg)
            with self.assertRaises(ValueError):
                Engine().load(d)


# ---- the small model's runner: contexts kept, read once -----------------------------------------------------------------------
class RunnerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = helpers.tmpdir()
        cls.release = os.path.join(cls.dir.name, 'release')
        helpers.make_release(cls.release)
        cls.engine = Engine()
        cls.engine.load(cls.release, None, None, 2)
        cls.model = cls.engine.base.model

    @classmethod
    def tearDownClass(cls):
        cls.dir.cleanup()

    def fresh_row(self, ids):
        r = SlmRunner(self.model)
        r.prepare(list(ids))
        return r.base_row

    def assertSameRow(self, a, b):
        self.assertTrue(np.array_equal(np.isfinite(a), np.isfinite(b)))
        fin = np.isfinite(a)
        self.assertTrue(np.allclose(a[fin], b[fin], atol=1e-4))

    A = [V.BOS, V.DOC] + [V.NSPEC + i for i in (10, 11, 12)]
    B = A + [V.NSPEC + 13, V.NSPEC + 14]
    C = [V.BOS, V.USER] + [V.NSPEC + i for i in (20, 21)]

    def test_a_context_is_read_once_whatever_comes_after(self):
        r = SlmRunner(self.model)
        r.prepare(self.A)
        self.assertEqual(r.fed, len(self.A))
        self.assertSameRow(r.base_row, self.fresh_row(self.A))
        r.prepare(self.B)                                   # a longer one: only the new tokens are read
        self.assertEqual(r.fed, len(self.B))
        self.assertSameRow(r.base_row, self.fresh_row(self.B))
        r.prepare(self.A)                                   # back to the first: read none
        self.assertEqual(r.fed, len(self.B))
        self.assertEqual(r.ids, self.A)
        self.assertSameRow(r.base_row, self.fresh_row(self.A))
        r.prepare(self.C)                                   # another: all of it
        self.assertEqual(r.fed, len(self.B) + len(self.C))
        self.assertSameRow(r.base_row, self.fresh_row(self.C))
        r.prepare(self.B)                                   # back to the second: still kept
        self.assertEqual(r.fed, len(self.B) + len(self.C))
        self.assertSameRow(r.base_row, self.fresh_row(self.B))
        r.prepare(self.B + [V.NSPEC + 15])                  # one token more
        self.assertEqual(r.fed, len(self.B) + len(self.C) + 1)
        self.assertSameRow(r.base_row, self.fresh_row(self.B + [V.NSPEC + 15]))

    def test_the_same_context_again_reads_nothing_and_starts_the_steps_again(self):
        r = SlmRunner(self.model)
        r.prepare(self.A)
        r.logprobs((V.NSPEC + 30,))
        fed = r.fed
        r.prepare(self.A)
        self.assertEqual(r.fed, fed)
        self.assertEqual(list(r._steps), [()])

    def test_at_gives_a_runner_of_its_own_and_leaves_this_ones_context(self):
        r = SlmRunner(self.model)
        r.prepare(self.A)
        ids, state, row = list(r.ids), r.state, r.base_row
        other = r.at(self.C)
        self.assertIsNot(other, r)
        self.assertEqual(r.ids, ids)
        self.assertIs(r.state, state)
        self.assertIs(r.base_row, row)
        self.assertEqual(other.ids, self.C)
        self.assertSameRow(other.base_row, self.fresh_row(self.C))
        self.assertEqual(r.fed, len(self.A) + len(self.C), 'what it read counts here too')
        steps = other.logprobs((V.NSPEC + 30,))
        self.assertEqual(steps.shape, row.shape)
        self.assertEqual(list(r._steps), [()], 'its steps are not this one\'s')
        self.assertSameRow(r.logprobs(()), row)

    def test_at_reads_from_what_is_kept_and_remembers_what_it_made(self):
        r = SlmRunner(self.model)
        r.prepare(self.A)
        longer = r.at(self.B)
        self.assertEqual(r.fed, len(self.A) + len(self.B) - len(self.A), 'only the two new tokens')
        self.assertSameRow(longer.base_row, self.fresh_row(self.B))
        self.assertIn(tuple(self.B), r._past, 'the next request often asks for it again')
        fed = r.fed
        again = r.at(self.B)
        self.assertEqual(r.fed, fed)
        self.assertSameRow(again.base_row, longer.base_row)
        same = r.at(self.A)                                  # the context of this one itself
        self.assertEqual(r.fed, fed)
        self.assertSameRow(same.base_row, r.base_row)
        r.prepare(self.B)                                    # and this one goes there without reading
        self.assertEqual(r.fed, fed)

    def test_no_more_than_the_past_contexts_are_kept(self):
        r = SlmRunner(self.model)
        for k in range(PAST_CONTEXTS + 4):
            r.prepare([V.BOS, V.DOC, V.NSPEC + 40 + k])
        self.assertLessEqual(len(r._past), PAST_CONTEXTS)
        self.assertNotIn((V.BOS, V.DOC, V.NSPEC + 40), r._past, 'the oldest went')
        self.assertIn((V.BOS, V.DOC, V.NSPEC + 40 + PAST_CONTEXTS + 2), r._past)
        fed = r.fed
        r.prepare([V.BOS, V.DOC, V.NSPEC + 40])              # one that went is read again
        self.assertGreater(r.fed, fed)
        for k in range(PAST_CONTEXTS + 4):
            r.at([V.BOS, V.USER, V.NSPEC + 60 + k])
        self.assertLessEqual(len(r._past), PAST_CONTEXTS)


# ---- inside a text ---------------------------------------------------------------------------------------------------------------
class InsideTests(EngineTests):
    """The words of EngineTests' setup, with a text after the caret."""

    def test_no_next_word_and_no_session_cache_inside_a_text(self):
        e = self.engine()
        e.session('s1', ['please send the project plan'])
        req = {'surface': 'chat', 'text': 'we are writing a message to the as', 'session': 's1', 'cache': True, 'next': True}
        states = []
        real = e.caches.state

        def spy(*a, **k):
            states.append(a)
            return real(*a, **k)
        with mock.patch.object(e.caches, 'state', side_effect=spy):
            e.suggest({**req, 'after': ' and then more'})
            self.assertEqual(states, [], 'the cache was not used')
            out = e.suggest({**req, 'after': ' and then more'})
            self.assertEqual((out['next'], out['conf_next'], out['show_next']), ('', 0.0, False))
            e.suggest(req)
            self.assertGreater(len(states), 0, 'at the end of a line it is used')

    def test_the_threshold_is_at_least_that_of_precision_0_4(self):
        e = self.engine()
        plain = e.suggest({'surface': 'text', 'text': 'we are writing a message to the as', 'precision': 0.2})
        inside = e.suggest({'surface': 'text', 'text': 'we are writing a message to the as', 'precision': 0.2, 'after': ' and more'})
        self.assertAlmostEqual(plain['theta'], 0.1)
        self.assertAlmostEqual(inside['theta'], theta_for(e.release.calibration, 'slm', INSIDE_PRECISION))
        self.assertGreater(inside['theta'], plain['theta'])
        self.assertEqual(inside['show'], inside['conf'] >= inside['theta'])
        higher = e.suggest({'surface': 'text', 'text': 'we are writing a message to the as', 'precision': 0.6, 'after': ' and more'})
        self.assertAlmostEqual(higher['theta'], theta_for(e.release.calibration, 'slm', 0.6), msg='a higher setting is kept')
        own = e.suggest({'surface': 'text', 'text': 'we are writing a message to the as', 'after': ' and more', 'theta': {'slm': 0.12}})
        self.assertAlmostEqual(own['theta'], theta_for(e.release.calibration, 'slm', INSIDE_PRECISION), msg='the person\'s own, fitted, is never below it')
        own = e.suggest({'surface': 'text', 'text': 'we are writing a message to the as', 'after': ' and more', 'theta': {'slm': 0.9}})
        self.assertAlmostEqual(own['theta'], 0.9)

    def test_the_text_after_the_caret_is_what_the_words_are_weighed_by(self):
        e = self.engine()
        seen = []
        real = infill.fitting
        with mock.patch.object(infill, 'fitting', side_effect=lambda words, rows, after, *a: (seen.append(list(after)), real(words, rows, after, *a))[1]):
            out = e.suggest({'surface': 'text', 'text': 'we are writing a message to the as', 'after': 'ld be fine', 'apart': True})
        self.assertEqual(seen, [list(e.encode(' ld be fine'))])
        self.assertEqual(set(out) - {'lang'}, {'word', 'next', 'conf', 'conf_next', 'theta', 'show', 'show_next', 'plan', 'ms', 'model'})
        self.assertEqual(out['word'], out['word'].strip())

    def test_nothing_likely_inside_a_text_is_an_empty_answer(self):
        e = self.engine()
        with mock.patch.object(infill, 'nbest', return_value=[]):
            out = e.suggest({'surface': 'text', 'text': 'we are writing a message to the as', 'after': ' and more'})
        self.assertEqual((out['word'], out['next'], out['conf'], out['show']), ('', '', 0.0, False))

    def test_the_text_after_the_caret_as_tokens(self):
        e = self.engine()
        self.assertEqual(list(e.after_ids({'after': ' and more'})), list(e.encode(' and more')))
        self.assertEqual(list(e.after_ids({'after': 'ld', 'apart': True})), list(e.encode(' ld')), 'a space before it: it is another word')
        self.assertEqual(list(e.after_ids({'after': 'ld'})), list(e.encode('ld')))
        self.assertEqual(list(e.after_ids({'after': 'x' * 100})), list(e.encode('x' * 48)), 'its first 48 characters')
        self.assertEqual(list(e.after_ids({'after': 'café ok'})), list(e.encode('café ok')), 'in NFC')
        for blank in ('', '   ', '\n', ' \t\n', None):
            self.assertIsNone(e.after_ids({'after': blank}), repr(blank))
            self.assertIsNone(e.after_ids({'after': blank, 'apart': True}), repr(blank))
        self.assertIsNone(e.after_ids({}))

    def test_a_blank_text_after_is_none_at_all(self):
        e = self.engine()
        req = {'surface': 'chat', 'text': 'we are writing a message to the as', 'session': 's1', 'cache': True, 'next': True, 'precision': 0.2}
        a = e.suggest(req)
        for blank in ('', '  ', '\n'):
            b = e.suggest({**req, 'after': blank})
            self.assertEqual({k: v for k, v in a.items() if k != 'ms'}, {k: v for k, v in b.items() if k != 'ms'}, repr(blank))


# ---- words typed wrong ---------------------------------------------------------------------------------------------------------------
class FixTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = helpers.tmpdir()
        cls.release = os.path.join(cls.dir.name, 'release')
        cls.config = helpers.make_release(cls.release)
        cls.Vq = cls.config['llm_vocab']

    @classmethod
    def tearDownClass(cls):
        cls.dir.cleanup()

    def engine(self, llm_url=None, fix=True):
        e = Engine()
        e.load(self.release, None, llm_url, 2, {'fix': fix})
        self.addCleanup(lambda: e.client and e.client.close())
        return e

    def stubs(self, word='the', result=True):
        """check_word and check_open replaced by stand-ins that record what they were given and return a Fix (or None)."""
        calls = []

        def make(kind):
            def stub(small, large, table, index, encode, scorer, target, cancelled=None, trace=None, lang=None):
                if target.typed.lower() in self.RIGHT:       # the word before the one a test is about
                    return None
                calls.append({'kind': kind, 'small': small, 'large': large, 'table': table, 'index': index, 'encode': encode, 'scorer': scorer,
                              'target': target, 'cancelled': cancelled, 'lang': lang})
                return fixes_mod.Fix(target, word, 0.91234567) if result else None
            return stub
        p1 = mock.patch.object(fixes_mod, 'check_word', side_effect=make('word'))
        p2 = mock.patch.object(fixes_mod, 'check_open', side_effect=make('open'))
        p1.start()
        p2.start()
        self.addCleanup(p1.stop)
        self.addCleanup(p2.stop)
        return calls

    SHOW = {'theta': {'slm': 1.1}}                 # nothing is shown, so a word being typed may be looked at
    RIGHT = ('hello', 'say', 'the', 'quick', 'world')   # words the stand-ins find nothing wrong with, and do not count

    def test_the_word_before_the_one_being_typed_is_looked_at_once_and_told_until_there_is_something_newer(self):
        e = self.engine()
        calls = self.stubs()
        ask = lambda text, **kw: e.suggest({'surface': 'chat', 'text': text, 'fix': True, **self.SHOW, **kw}).get('fix')
        # the word was finished while a request was out: the next one is about the first letter of the word after it
        self.assertEqual(ask('hello teh w'), {'back': 5, 'typed': 'teh', 'word': 'the', 'conf': 0.9123})
        self.assertEqual([(c['kind'], c['target'].typed) for c in calls], [('word', 'teh')])
        self.assertEqual(ask('hello teh wo'), {'back': 6, 'typed': 'teh', 'word': 'the', 'conf': 0.9123}, 'told again, from where it is now')
        self.assertEqual(len(calls), 1, 'but worked out once')
        # something newer to tell comes first
        self.assertEqual(ask('hello teh wrold')['typed'], 'wrold')
        self.assertEqual([(c['kind'], c['target'].typed) for c in calls], [('word', 'teh'), ('open', 'wrold')])
        # a finished word is remembered where it stands, and looked at afresh elsewhere
        n = len(calls)
        self.assertEqual(ask('hello teh ', want='fix')['back'], 4)
        self.assertEqual(len(calls), n, 'the same word at the same place: remembered from when it was the word before')
        self.assertIsNotNone(ask('the quick teh ', want='fix'))
        self.assertEqual(len(calls), n + 1, 'another place, another look')

    def test_a_word_found_right_is_remembered_as_right(self):
        e = self.engine()
        calls = self.stubs(result=False)
        for _ in range(3):
            self.assertNotIn('fix', e.suggest({'surface': 'chat', 'text': 'hello wrold ', 'fix': True, 'want': 'fix'}))
        self.assertEqual(len(calls), 1)
        e.load(self.release, None, None, 2, {'fix': True})
        e.suggest({'surface': 'chat', 'text': 'hello wrold ', 'fix': True, 'want': 'fix'})
        self.assertEqual(len(calls), 2, 'a load forgets')

    def test_a_look_cut_short_is_not_remembered(self):
        e = self.engine()
        calls = self.stubs(result=False)
        flag = {'on': False}

        def cancelled():
            if calls:                                # cancelled while the check was going on
                flag['on'] = True
            return flag['on']
        with self.assertRaises(Cancelled):
            e.suggest({'surface': 'chat', 'text': 'hello wrold ', 'fix': True, 'want': 'fix'}, cancelled)
        self.assertEqual(len(calls), 1)
        e.suggest({'surface': 'chat', 'text': 'hello wrold ', 'fix': True, 'want': 'fix'})
        self.assertEqual(len(calls), 2)

    def test_loading_with_fix_makes_the_letters_and_the_scorer_and_without_it_does_not(self):
        e = self.engine()
        self.assertIsNotNone(e.release._chars)
        self.assertIsNotNone(e.scorer)
        e2 = self.engine(fix=False)
        self.assertIsNone(e2.release._chars)
        self.assertIsNone(e2.scorer)

    def test_a_fix_comes_with_the_rows_of_the_small_model(self):
        e = self.engine()
        calls = self.stubs()
        out = e.suggest({'surface': 'chat', 'text': 'hello teh ', 'fix': True})
        self.assertEqual(out['fix'], {'back': 4, 'typed': 'teh', 'word': 'the', 'conf': 0.9123})
        self.assertNotIn('open', out['fix'])
        self.assertEqual(len(calls), 1)
        c = calls[0]
        self.assertEqual(c['kind'], 'word')
        t = c['target']
        self.assertEqual((t.typed, t.start, t.lead, t.tail, t.open), ('teh', 6, ' ', ' ', False))
        self.assertIsNone(c['large'], 'no language model: none')
        self.assertIs(c['table'], e.release.chars)
        self.assertIs(c['index'], e.release.index)
        self.assertIs(c['scorer'], e.scorer)
        self.assertEqual(c['encode'], e.encode)
        self.assertTrue(c['lang'] is None or isinstance(c['lang'], str), 'the language guessed, when it was')
        row = c['small'](())
        self.assertEqual(row.shape, (self.Vq,))
        self.assertTrue((row >= 0).all() and row.sum() <= 1.0 + 1e-3)
        self.assertIs(c['small'](()), row, 'a row is made once')
        self.assertEqual(c['small']((5,)).shape, (self.Vq,))
        for k in ('word', 'next', 'conf', 'conf_next', 'theta', 'show', 'show_next', 'plan', 'ms'):
            self.assertIn(k, out)

    def test_without_the_fix_flag_nothing_is_looked_at(self):
        e = self.engine()
        calls = self.stubs()
        out = e.suggest({'surface': 'chat', 'text': 'hello teh '})
        self.assertNotIn('fix', out)
        self.assertEqual(calls, [])
        out = e.suggest({'surface': 'chat', 'text': 'hello teh ', 'fix': False})
        self.assertNotIn('fix', out)
        self.assertEqual(calls, [])

    def test_none_from_the_check_is_no_fix_key(self):
        e = self.engine()
        calls = self.stubs(result=False)
        out = e.suggest({'surface': 'chat', 'text': 'hello teh ', 'fix': True})
        self.assertEqual(len(calls), 1)
        self.assertNotIn('fix', out)

    def test_the_language_model_is_given_when_there_is_one(self):
        fake = helpers.FakeLlama(self.Vq)
        self.addCleanup(fake.stop)
        e = self.engine(fake.url)
        calls = self.stubs()

        def ask_large(*a, **k):
            return None
        out = e.suggest({'surface': 'chat', 'text': 'hello teh ', 'fix': True})
        self.assertIsNotNone(calls[0]['large'])
        row = calls[0]['large'](())
        self.assertEqual(row.shape, (self.Vq,))
        self.assertAlmostEqual(float(row.sum()), 1.0, places=2)
        self.assertGreater(len(fake.requests), 0)
        n = len(fake.requests)
        calls[0]['large'](())
        self.assertEqual(len(fake.requests), n, 'a row is asked for once')
        self.assertIn('fix', out)
        self.assertGreater(out['ms']['llm'], 0)

    def test_want_fix_alone_gives_no_word_and_decodes_nothing(self):
        e = self.engine()
        self.stubs()
        with mock.patch('hydor_suggest.engine.decode', side_effect=AssertionError('decoded')), mock.patch.object(infill, 'nbest', side_effect=AssertionError('infill')):
            out = e.suggest({'surface': 'chat', 'text': 'hello teh', 'after': ' more', 'want': 'fix', 'fix': True})
        self.assertEqual((out['word'], out['next'], out['conf'], out['conf_next'], out['show'], out['show_next']), ('', '', 0.0, 0.0, False, False))
        self.assertEqual(out['fix'], {'back': 3, 'typed': 'teh', 'word': 'the', 'conf': 0.9123})
        self.assertEqual(set(out['ms']), {'total', 'llm', 'slm'})

    def test_want_fix_looks_at_a_word_the_caret_rests_at_as_finished(self):
        e = self.engine()
        calls = self.stubs()
        e.suggest({'surface': 'chat', 'text': 'hello recie', 'want': 'fix', 'fix': True})
        self.assertEqual((calls[-1]['kind'], calls[-1]['target'].open), ('word', False))
        e.suggest({'surface': 'chat', 'text': 'hello recie', 'fix': True, **self.SHOW})
        self.assertEqual((calls[-1]['kind'], calls[-1]['target'].open), ('open', True), 'asked with the word: it may be still being typed')

    def test_a_word_being_typed_comes_back_open_and_only_when_nothing_is_shown(self):
        e = self.engine()
        calls = self.stubs(word='receive')
        out = e.suggest({'surface': 'chat', 'text': 'hello recie', 'fix': True, **self.SHOW})
        self.assertEqual(out['fix'], {'back': 5, 'typed': 'recie', 'word': 'receive', 'conf': 0.9123, 'open': True})
        self.assertEqual(calls[-1]['kind'], 'open')
        # a suggestion for the word is shown (the word that begins so is likely): not a fix as well
        n = len(calls)
        shown = e.suggest({'surface': 'chat', 'text': 'hello recie', 'fix': True, 'theta': {'slm': 0.0}})
        self.assertTrue(shown['show'])
        if shown['word']:
            self.assertNotIn('fix', shown)
            self.assertEqual(len(calls), n)
        for word in ('ing', ''):
            n = len(calls)
            made = {'word': word, 'next': '', 'conf': 0.9, 'conf_next': 0.0, 'theta': 0.1, 'show': True, 'show_next': False, 'plan': 'slm'}
            with mock.patch.object(e, '_word', return_value=dict(made)):
                out = e.suggest({'surface': 'chat', 'text': 'hello recie', 'fix': True})
            if word:
                self.assertNotIn('fix', out, 'a word that begins so is likely')
                self.assertEqual(len(calls), n)
            else:
                self.assertEqual((calls[-1]['kind'], len(calls)), ('word', n + 1), 'the suggestion takes it for whole: looked at as a finished word')
                self.assertEqual(out['fix']['typed'], 'recie')

    def test_a_word_needs_four_letters_to_be_looked_at_while_it_is_typed(self):
        e = self.engine()
        calls = self.stubs()
        for text, looked in (('hello rec', False), ('hello reci', True), ('hello recie', True)):
            n = len(calls)
            e.suggest({'surface': 'chat', 'text': text, 'fix': True, **self.SHOW})
            self.assertEqual(len(calls) > n, looked, text)
        n = len(calls)
        e.suggest({'surface': 'chat', 'text': 'hello rec ', 'fix': True, **self.SHOW})
        self.assertGreater(len(calls), n, 'a finished word of three letters is looked at')

    def test_text_that_is_not_in_nfc_gives_no_fix(self):
        e = self.engine()
        calls = self.stubs()
        out = e.suggest({'surface': 'chat', 'text': 'hello téh ', 'fix': True})
        self.assertNotIn('fix', out)
        out = e.suggest({'surface': 'chat', 'text': 'hello teh', 'after': ' café', 'fix': True})
        self.assertNotIn('fix', out)
        self.assertEqual(calls, [])
        e.suggest({'surface': 'chat', 'text': 'hello teh ', 'after': ' café', 'fix': True})
        self.assertEqual(len(calls), 1)

    def test_back_counts_utf16_units(self):
        self.assertEqual((_utf16(''), _utf16('abc'), _utf16('é'), _utf16('😀'), _utf16('a😀b'), _utf16('\U0001d41a')), (0, 3, 1, 2, 4, 2))
        e = self.engine()
        calls = self.stubs()
        word = 't\U0001d41ah'                                  # an astral letter (mathematical bold small a) inside the word
        out = e.suggest({'surface': 'chat', 'text': f'hello {word} ', 'fix': True})
        self.assertTrue(calls, 'the word is one to look at')
        self.assertEqual(len(f'{word} '), 4)
        self.assertEqual(out['fix']['back'], 5, 'the page counts UTF-16 units: four characters, five units')
        self.assertEqual(out['fix']['typed'], word)

    def test_back_when_the_caret_is_inside_the_word(self):
        e = self.engine()
        self.stubs()
        out = e.suggest({'surface': 'chat', 'text': 'hello wr', 'after': 'ld more', 'fix': True, 'want': 'fix'})
        self.assertEqual((out['fix']['back'], out['fix']['typed']), (2, 'wrld'))

    def test_words_the_others_wrote_are_known_and_give_none(self):
        e = self.engine()
        calls = self.stubs()
        text = 'hello teh '
        for extra in ({'reply': 'Use the teh option.'}, {'prev': 'teh teh'}, {'doc': 'teh teh'}):
            n = len(calls)
            e.suggest({'surface': 'chat', 'text': text, 'fix': True, **extra})
            self.assertEqual(len(calls) > n, 'reply' not in extra and 'prev' not in extra and 'doc' not in extra, str(extra))
        n = len(calls)
        e.suggest({'surface': 'chat', 'text': text, 'fix': True, 'prev': 'once teh'})
        self.assertEqual(len(calls), n + 1, 'once in what the person wrote is not enough')
        e.suggest({'surface': 'chat', 'text': 'teh teh teh ', 'fix': True})
        self.assertEqual(len(calls), n + 1, 'twice before it in the text itself is')
        e.suggest({'surface': 'chat', 'text': 'hello teh', 'after': ' and teh', 'fix': True, 'want': 'fix'})
        self.assertEqual(len(calls), n + 2, 'one more after the caret is only one more')

    def test_a_session_knows_which_texts_the_person_wrote(self):
        e = self.engine()
        calls = self.stubs()
        e.session('s', ['teh is here', 'ok'], own=[False, True])              # an agent wrote it
        e.suggest({'surface': 'chat', 'text': 'hello teh ', 'fix': True, 'session': 's'})
        self.assertEqual(calls, [])
        e.session('s', ['teh is here', 'ok'], own=[True, True])               # the person did, once
        e.suggest({'surface': 'chat', 'text': 'hello teh ', 'fix': True, 'session': 's'})
        self.assertEqual(len(calls), 1)
        e.session('s', ['teh is here and teh', 'ok'], own=[True, True])       # twice
        e.suggest({'surface': 'chat', 'text': 'hello teh ', 'fix': True, 'session': 's'})
        self.assertEqual(len(calls), 1)
        e.session('s', ['teh is here'], None)                                 # nobody knows: as the person's
        e._looked.clear()
        e.suggest({'surface': 'chat', 'text': 'hello teh ', 'fix': True, 'session': 's'})
        self.assertEqual(len(calls), 2)
        e._looked.clear()                                                     # (the same word at the same place is remembered)
        e.suggest({'surface': 'chat', 'text': 'hello teh ', 'fix': True, 'session': 'other'})
        self.assertEqual(len(calls), 3, 'another session does not know it')

    def test_session_keeps_the_texts_apart_in_lower_case(self):
        e = self.engine()
        e.session('s', ['Agent TEXT', 'My Words', 'More'], own=[False, True])
        self.assertEqual(e._session_low['s'], ('agent text', 'my words\nmore'), 'a missing flag is the person\'s')
        e.session('s2', ['A', 'B'], own=[True, False])
        self.assertEqual(e._session_low['s2'], ('b', 'a'))
        e.session('s3', ['x', '', 'y'], own=[False, False, True])
        self.assertEqual(e._session_low['s3'], ('x', 'y'), 'an empty text is left out, and the flags stay with their texts')
        e.session('s4', ['é'], own=[False])
        self.assertEqual(e._session_texts['s4'], ['é'])
        e2 = self.engine()
        e2.opts['sessions'] = 2
        for k in 'abc':
            e2.session(k, [k])
        self.assertEqual(sorted(e2._session_low), ['b', 'c'], 'forgotten with its session')

    def test_a_language_model_that_stops_answering_during_a_fix_falls_back_to_the_small_model(self):
        fake = helpers.FakeLlama(self.Vq)
        e = self.engine(fake.url)
        got = []

        def stub(small, large, table, index, encode, scorer, target, cancelled=None, trace=None, lang=None):
            got.append(large is not None)
            if large is not None:
                large(())
            return fixes_mod.Fix(target, 'the', 0.8)
        now = {'t': 1000.0}
        e._clock = lambda: now['t']
        req = {'surface': 'chat', 'text': 'hello teh ', 'fix': True, 'want': 'fix'}      # the fix alone: the word's own decoding does not meet the failure first
        with mock.patch.object(fixes_mod, 'check_word', side_effect=stub):
            self.assertIn('fix', e.suggest(req))
            self.assertEqual(got, [True], 'the language model answers')
            fake.stop()
            e.client.close()
            got.clear()
            e._looked.clear()                        # (the same word at the same place is remembered)
            out = e.suggest(req)
            self.assertEqual(got, [True, False], 'it failed in the middle: the check is made again from the small model alone')
            self.assertEqual(out['fix']['word'], 'the')
            self.assertIsNotNone(e.llm_error)
            self.assertGreater(e.llm_down_until, now['t'])
            got.clear()
            e._looked.clear()                        # (the same word at the same place is remembered)
            self.assertIn('fix', e.suggest(req))
            self.assertEqual(got, [False], 'and it is not asked again for a while')
            now['t'] += 31
            got.clear()
            e._looked.clear()                        # (the same word at the same place is remembered)
            e.suggest(req)
            self.assertEqual(got[0], True, 'later it is tried again')

    def test_a_cancelled_request_raises_before_the_check(self):
        e = self.engine()
        calls = self.stubs()
        with self.assertRaises(Cancelled):
            e.suggest({'surface': 'chat', 'text': 'hello teh ', 'want': 'fix', 'fix': True}, cancelled=lambda: True)
        self.assertEqual(calls, [])

    def test_a_caret_between_two_apostrophes_gives_an_answer(self):
        e = self.engine()
        out = e.suggest({'surface': 'chat', 'text': "say '", 'after': "'hello", 'fix': True})
        self.assertIn('word', out)

    def test_the_answer_is_json(self):
        e = self.engine()
        self.stubs()
        out = e.suggest({'surface': 'chat', 'text': 'hello teh ', 'fix': True})
        self.assertEqual(json.loads(json.dumps(out))['fix']['word'], 'the')

    def test_the_real_check_runs_on_the_tiny_model_without_error(self):
        e = self.engine()
        for text in ('hello recieve ', 'hello recie', 'we are writing a mesage ', 'the quick brown fox'):
            out = e.suggest({'surface': 'chat', 'text': text, 'fix': True, **self.SHOW})
            if 'fix' in out:
                self.assertEqual(set(out['fix']) - {'open'}, {'back', 'typed', 'word', 'conf'})
                self.assertTrue(0.0 <= out['fix']['conf'] <= 1.0)


if __name__ == '__main__':
    unittest.main()
