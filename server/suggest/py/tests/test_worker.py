import json
import os
import queue
import subprocess
import sys
import threading
import time
import unittest

import helpers

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Proc:
    """The worker as Node starts it: python -I worker.py, JSON lines both ways."""

    def __init__(self):
        env = {k: v for k, v in os.environ.items() if k not in ('PYTHONPATH',)}
        env['CUDA_VISIBLE_DEVICES'] = ''
        self.p = subprocess.Popen([sys.executable, '-I', os.path.join(HERE, 'worker.py')], stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                  stderr=subprocess.PIPE, env=env, cwd='/', text=True, encoding='utf-8')
        self.q: queue.Queue = queue.Queue()
        threading.Thread(target=self._read, daemon=True).start()
        threading.Thread(target=lambda: [None for _ in self.p.stderr], daemon=True).start()

    def _read(self):
        for line in self.p.stdout:
            self.q.put(json.loads(line))
        self.q.put(None)

    def send(self, **req):
        self.p.stdin.write(json.dumps(req) + '\n')
        self.p.stdin.flush()

    def raw(self, line):
        self.p.stdin.write(line + '\n')
        self.p.stdin.flush()

    def get(self, timeout=60):
        return self.q.get(timeout=timeout)

    def answer(self, rid, timeout=60):
        end = time.time() + timeout
        while time.time() < end:
            m = self.get(max(0.1, end - time.time()))
            if m is not None and m.get('id') == rid:
                return m
        raise TimeoutError(rid)

    def close(self):
        try:
            self.p.stdin.close()
        except Exception:
            pass
        try:
            self.p.wait(timeout=10)
        except subprocess.TimeoutExpired:
            self.p.kill()
        for f in (self.p.stdout, self.p.stderr):
            try:
                f.close()
            except Exception:
                pass


class WorkerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.dir = helpers.tmpdir()
        cls.release = os.path.join(cls.dir.name, 'release')
        cls.config = helpers.make_release(cls.release)

    @classmethod
    def tearDownClass(cls):
        cls.dir.cleanup()

    def start(self):
        w = Proc()
        self.addCleanup(w.close)
        self.assertEqual(w.get(), {'status': 'loading'})
        ready = w.get()
        self.assertTrue(ready['ready'])
        self.assertIsInstance(ready['rss'], (int, type(None)))
        return w

    def test_protocol(self):
        w = self.start()
        w.send(id=1, op='suggest', surface='text', text='hello wor')
        self.assertIn('no model is loaded', w.answer(1)['error'])
        w.send(id=2, op='load', model_dir=self.release, personal_dir=None, llm_url=None, threads=2, options={'k': 1000})
        self.assertEqual(w.answer(2), {'id': 2, 'ok': True, 'model': 'base', 'languages': {}})
        w.send(id=3, op='session', session='s', texts=['hello world', 'we wrote a message'])
        self.assertEqual(w.answer(3), {'id': 3, 'ok': True})
        w.send(id=4, op='suggest', surface='chat', text='we wrote a mes', reply='Hello! How can I help?', session='s', precision=0.4,
               next=True, cache=True, switch=True)
        a = w.answer(4)
        self.assertEqual(a['plan'], 'slm')
        for k in ('word', 'next', 'conf', 'conf_next', 'theta', 'show', 'show_next', 'ms'):
            self.assertIn(k, a)
        w.send(id='x-5', op='stats')
        s = w.answer('x-5')
        self.assertEqual(s['requests'], 1)
        self.assertIsNotNone(s['p50_ms'])
        self.assertGreater(s['rss'], 10)
        w.send(id=6, op='nope')
        self.assertIn('unknown op', w.answer(6)['error'])
        w.raw('not json')
        self.assertIn('bad request', w.answer(None)['error'])
        w.send(id=7, op='suggest', surface='text', text='ok')
        self.assertIn('word', w.answer(7))                            # still alive after errors
        w.send(id=8, op='load', model_dir=os.path.join(self.dir.name, 'missing'))
        self.assertIn('error', w.answer(8))

    def test_inside_a_text_and_words_typed_wrong_go_through_the_process(self):
        w = self.start()
        w.send(id=1, op='load', model_dir=self.release, threads=2, options={'k': 1000, 'fix': True})
        self.assertTrue(w.answer(1)['ok'])
        w.send(id=2, op='session', session='s', texts=['teh is here', 'ok'], own=[False, True])
        self.assertEqual(w.answer(2), {'id': 2, 'ok': True})
        base = {'surface': 'chat', 'text': 'we wrote a mes', 'session': 's', 'precision': 0.2, 'next': True, 'cache': True}
        w.send(id=3, op='suggest', **base)
        plain = w.answer(3)
        w.send(id=4, op='suggest', **base, after=' and more', apart=True, fix=True)
        inside = w.answer(4)
        for a in (plain, inside):
            for k in ('word', 'next', 'conf', 'conf_next', 'theta', 'show', 'show_next', 'plan', 'ms'):
                self.assertIn(k, a)
        self.assertEqual((inside['next'], inside['conf_next'], inside['show_next']), ('', 0.0, False), 'no next word inside a text')
        self.assertAlmostEqual(plain['theta'], 0.1)
        self.assertAlmostEqual(inside['theta'], 0.15, msg='at least what precision 0.4 asks')
        w.send(id=5, op='suggest', **{**base, 'text': 'hello teh '}, want='fix', fix=True)
        alone = w.answer(5)
        self.assertEqual((alone['word'], alone['next'], alone['conf'], alone['show'], alone['show_next']), ('', '', 0.0, False, False))
        self.assertNotIn('fix', alone, 'a word an agent used is no typo')
        for rid, text in enumerate(('hello recieve ', 'we are writing a mesage ', 'hello recie', 'thank you very mcuh '), start=6):
            w.send(id=rid, op='suggest', surface='chat', text=text, want='fix', fix=True, **{'theta': {'slm': 1.1}})
            a = w.answer(rid)
            self.assertEqual(a['word'], '')
            if 'fix' in a:
                self.assertEqual(set(a['fix']) - {'open'}, {'back', 'typed', 'word', 'conf'})
                self.assertIsInstance(a['fix']['back'], int)
        w.send(id=20, op='suggest', surface='chat', text='hello teh ', fix=False)
        self.assertNotIn('fix', w.answer(20))
        w.send(id=21, op='suggest', surface='chat', text='hello teh ')
        self.assertNotIn('fix', w.answer(21))
        w.send(id=22, op='stats')
        self.assertGreaterEqual(w.answer(22)['requests'], 9)

    def test_fixing_without_the_load_option_still_answers(self):
        w = self.start()
        w.send(id=1, op='load', model_dir=self.release, threads=2)
        w.answer(1)
        w.send(id=2, op='suggest', surface='chat', text='hello recie', fix=True, want='fix')
        a = w.answer(2)
        self.assertEqual((a['word'], a['show']), ('', False))
        w.send(id=3, op='suggest', surface='chat', text='hello recie ', fix=True)
        self.assertIn('word', w.answer(3))

    def test_the_calibration_of_a_load_reaches_the_engine(self):
        w = self.start()
        w.send(id=1, op='load', model_dir=self.release, threads=2)
        w.answer(1)
        w.send(id=2, op='suggest', surface='text', text='hello wor', precision=0.2)
        self.assertAlmostEqual(w.answer(2)['theta'], 0.1)                  # the release's own: 0.2 clamps to its 0.3 threshold
        w.send(id=3, op='load', model_dir=self.release, threads=2, calibration={'mix': {'0.2': 0.05}, 'slm': {'0.2': 0.04}})
        self.assertTrue(w.answer(3)['ok'])
        w.send(id=4, op='suggest', surface='text', text='hello wor', precision=0.2)
        self.assertAlmostEqual(w.answer(4)['theta'], 0.04)
        w.send(id=5, op='suggest', surface='text', text='hello wor')        # no precision: the default, 0.2
        self.assertAlmostEqual(w.answer(5)['theta'], 0.04)
        w.send(id=6, op='suggest', surface='text', text='hello wor', precision=0.4)
        self.assertAlmostEqual(w.answer(6)['theta'], 0.15)                 # the release's own points are as they were
        w.send(id=7, op='load', model_dir=self.release, threads=2, calibration=None)
        self.assertTrue(w.answer(7)['ok'])
        w.send(id=8, op='suggest', surface='text', text='hello wor', precision=0.2)
        self.assertAlmostEqual(w.answer(8)['theta'], 0.1)

    def test_the_threshold_of_a_request_reaches_the_engine(self):
        w = self.start()
        w.send(id=1, op='load', model_dir=self.release, threads=2)
        w.answer(1)
        w.send(id=2, op='suggest', surface='text', text='hello wor', theta={'slm': 0.77})
        self.assertAlmostEqual(w.answer(2)['theta'], 0.77)
        w.send(id=3, op='suggest', surface='text', text='hello wor')
        self.assertAlmostEqual(w.answer(3)['theta'], 0.1)

    def test_non_ascii_text_goes_through(self):
        w = self.start()
        w.send(id=1, op='load', model_dir=self.release, threads=2)
        w.answer(1)
        w.send(id=2, op='suggest', surface='text', text='ευχαριστώ πολύ για τη βοή')
        a = w.answer(2)
        self.assertIsInstance(a['word'], str)

    def test_cancel_stops_a_suggestion_between_steps(self):
        fake = helpers.FakeLlama(self.config['llm_vocab'], delay=0.4)
        self.addCleanup(fake.stop)
        w = self.start()
        w.send(id=1, op='load', model_dir=self.release, llm_url=fake.url, threads=2)
        w.answer(1)
        t0 = time.time()
        w.send(id=2, op='suggest', surface='text', text='we write a mess', switch=False)
        time.sleep(0.6)                                            # in the middle of the second step
        w.send(id=3, op='cancel', target=2)
        got = {}
        for _ in range(2):
            m = w.get(30)
            got[m['id']] = m
        self.assertEqual(got[2], {'id': 2, 'cancelled': True})
        self.assertEqual(got[3], {'id': 3, 'ok': True})
        self.assertLess(time.time() - t0, 2.5)                      # a whole word would take many steps of 0.4 s
        self.assertLess(len(fake.requests), 5)

    def test_a_waiting_suggestion_is_dropped_before_it_starts(self):
        fake = helpers.FakeLlama(self.config['llm_vocab'], delay=0.3)
        self.addCleanup(fake.stop)
        w = self.start()
        w.send(id=1, op='load', model_dir=self.release, llm_url=fake.url, threads=2)
        w.answer(1)
        w.send(id=2, op='suggest', surface='text', text='we write a mess', switch=False, next=False)
        w.send(id=3, op='suggest', surface='text', text='we write a mess', switch=False, next=False)
        w.send(id=4, op='cancel', target=3)
        seen = {}
        while 2 not in seen or 3 not in seen:
            m = w.get(60)
            seen[m['id']] = m
        self.assertEqual(seen[3], {'id': 3, 'cancelled': True})
        self.assertIn('word', seen[2])

    def test_bad_lines_never_stop_the_reader(self):
        w = self.start()
        w.p.stdin.write(json.dumps({'id': 1, 'op': 'cancel', 'target': [1]}) + '\n')          # an unhashable target
        w.p.stdin.write(json.dumps({'id': [2], 'op': 'stats'}) + '\n')                         # an id that is not an id
        w.p.stdin.write(json.dumps([1, 2]) + '\n')
        w.p.stdin.write(json.dumps({'id': 3, 'op': 'cancel'}) + '\n')                         # a cancel without a target
        w.p.stdin.flush()
        w.p.stdin.buffer.write(b'{"id": 4, "op": "stats", "x": "\xff\xfe"}\n')               # not UTF-8
        w.p.stdin.buffer.flush()
        w.send(id=5, op='stats')
        got = {}
        while 5 not in got:
            m = w.get(30)
            got[m['id'] if m['id'] is not None else 'none'] = m
        self.assertIn('error', got[1])
        self.assertIn('error', got[3])
        self.assertIn('error', got['none'])
        self.assertEqual(got[4]['requests'], 0)                                                # the bad byte was replaced, the line answered
        self.assertIn('rss', got[5])
        w.send(id=6, op='load', model_dir=self.release, threads=2)
        self.assertTrue(w.answer(6)['ok'])                                                     # and the worker still works

    def test_a_nan_is_an_error_answer_not_invalid_json(self):
        from hydor_suggest.worker import Worker
        import io
        out = io.StringIO()
        w = Worker(out)
        with self.assertRaises(ValueError):
            w.say({'id': 1, 'conf': float('nan')})
        self.assertEqual(out.getvalue(), '')
        class Boom:
            requests, durations = 1, [1.0]
            def percentile(self, q):
                return float('nan')
        w.engine = Boom()
        w.handle({'id': 7, 'op': 'stats'})
        answer = json.loads(out.getvalue())
        self.assertEqual(answer['id'], 7)
        self.assertIn('error', answer)

    def test_exits_when_stdin_closes(self):
        w = self.start()
        w.p.stdin.close()
        self.assertEqual(w.p.wait(timeout=20), 0)


if __name__ == '__main__':
    unittest.main()
