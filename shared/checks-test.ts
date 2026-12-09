// Script tests for shared/checks.ts: which commands are checks (chained, env-prefixed, wrapped ones too), and what each
// parser reads from real-looking output: node:test and TAP, Hydor's own `npm run check` and `npm test`, vitest, jest,
// pytest, cargo, go, tsc, eslint, ruff, mypy, pyright, clippy, vite and webpack, passing and failing, the exit code
// settling what the output does not say, output that was cut, and the chip and receipt words.
// Build and run:
//   OUTDIR=dist/dev node scripts/build-server.mjs shared/checks-test.ts
//   DATA_DIR=/tmp/hydor-test-checks node dist/dev/checks-test.js
import assert from 'node:assert/strict';
import { checkChip, checkKindOf, readCheck, type CheckKind } from './checks.ts';

let passed = 0;
let failed = 0;
const test = (name: string, fn: () => void) => {
  try {
    fn();
    passed++;
  } catch (e) {
    failed++;
    console.log(`FAIL ${name}\n  ${String((e as Error).message).split('\n').slice(0, 8).join('\n  ')}`);
  }
};

// ---- which command is a check ------------------------------------------------------------------------------------------

const KINDS: [string, CheckKind | null][] = [
  ['cat <<EOF > a.sh\nnpm test\nEOF', null],
  ["cat <<'X' > run.sh\npytest -q\nX\nbash run.sh", null],
  ['npm test', 'tests'],
  ['npm run test', 'tests'],
  ['npm run check', 'tests'],
  ['npm test -- memory guide/', 'tests'],
  ['npm run test:unit', 'tests'],
  ['yarn test', 'tests'],
  ['pnpm run test', 'tests'],
  ['node scripts/test.mjs', 'tests'],
  ['node scripts/check.mjs --base main', 'tests'],
  ['node dist/dev/x-test.js', 'tests'],
  ['DATA_DIR=/tmp/hydor-test-guide node dist/dev/guide-test.js', 'tests'],
  ['node --test test/', 'tests'],
  ['pytest -x tests/', 'tests'],
  ['python -m pytest', 'tests'],
  ['python3 -m unittest discover', 'tests'],
  ['uv run pytest', 'tests'],
  ['vitest run', 'tests'],
  ['npx vitest --run', 'tests'],
  ['./node_modules/.bin/jest --ci', 'tests'],
  ['cargo test --workspace', 'tests'],
  ['go test ./...', 'tests'],
  ['make test', 'tests'],
  ['bun test', 'tests'],
  ['tsc --noEmit', 'types'],
  ['npx tsc -p tsconfig.json --noEmit --pretty false', 'types'],
  ['npm run typecheck', 'types'],
  ['npm run check:types', 'types'],
  ['mypy src/', 'types'],
  ['pyright', 'types'],
  ['cargo check', 'types'],
  ['eslint .', 'lint'],
  ['npx eslint src --ext .ts', 'lint'],
  ['ruff check .', 'lint'],
  ['npm run lint', 'lint'],
  ['cargo clippy -- -D warnings', 'lint'],
  ['flake8 src', 'lint'],
  ['npm run build', 'build'],
  ['vite build', 'build'],
  ['cargo build --release', 'build'],
  ['make', 'build'],
  ['go build ./...', 'build'],
  ['OUTDIR=dist/dev node scripts/build-server.mjs server/x/y-test.ts', 'build'],
  // chained, wrapped, prefixed
  ['cd web && npm test', 'tests'],
  ['cd /tmp/x && CUDA_VISIBLE_DEVICES= HOME=/tmp/h npm run check', 'tests'],
  ['OUTDIR=dist/dev node scripts/build-server.mjs server/x/y-test.ts && DATA_DIR=/tmp/d node dist/dev/y-test.js', 'tests'],
  ['npm run build && npm test', 'tests'],
  ['npm test && git commit -m "fix tests"', 'tests'],
  ['timeout 600 npm test 2>&1 | tail -40', 'tests'],
  ['sudo -n nice -n 10 pytest', 'tests'],
  ['bash -c "cd app && npm run lint"', 'lint'],
  ['(cd web && npx tsc --noEmit)', 'types'],
  ['job run --name tests -- npm test', 'tests'],
  ['npm test || true', 'tests'],
  // not checks
  ['git commit -m "tests pass; run npm test"', null],
  ['echo npm test', null],
  ['ls -la', null],
  ['npm install', null],
  ['npm ci', null],
  ['npm run dev', null],
  ['git status && git diff', null],
  ['cat test.mjs', null],
  ['grep -r "pytest" .', null],
  ['', null],
];
for (const [cmd, kind] of KINDS) test(`checkKindOf: ${cmd}`, () => assert.equal(checkKindOf(cmd), kind));

// ---- node:test and TAP --------------------------------------------------------------------------------------------------

const TAP_FAIL = `TAP version 13
# Subtest: parses a line
ok 1 - parses a line
  ---
  duration_ms: 0.5
  ...
# Subtest: reads the sum
not ok 2 - reads the sum
  ---
  duration_ms: 1.2
  error: 'Expected values to be strictly equal'
  ...
# Subtest: skipped one
ok 3 - skipped one # SKIP
not ok 4 - reads the average
1..4
# tests 4
# pass 1
# fail 2
# cancelled 0
# skipped 1
# todo 0
# duration_ms 52.1
`;
test('node:test TAP, failing', () => {
  const r = readCheck('node --test', TAP_FAIL, 1)!;
  assert.equal(r.kind, 'tests');
  assert.equal(r.ok, false);
  assert.equal(r.passed, 1);
  assert.equal(r.failed, 2);
  assert.equal(r.skipped, 1);
  assert.deepEqual(r.failures, [
    { name: 'reads the sum', line: 7 },
    { name: 'reads the average', line: 14 },
  ]);
  assert.equal(TAP_FAIL.split('\n')[7], 'not ok 2 - reads the sum');
});
test('node:test spec reporter, passing', () => {
  const out = `▶ parser
  ✔ reads a line (0.4ms)
  ✔ reads two lines (0.2ms)
▶ parser (1.1ms)

ℹ tests 2
ℹ suites 1
ℹ pass 2
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 40.2
`;
  assert.deepEqual(readCheck('node --test', out, 0), { kind: 'tests', ok: true, passed: 2, failed: 0, skipped: 0 });
});
test('node:test spec reporter, failing', () => {
  const out = `✖ reads the sum (0.8ms)
ℹ tests 3
ℹ pass 2
ℹ fail 1
`;
  const r = readCheck('node --test', out, 1)!;
  assert.equal(r.ok, false);
  assert.equal(r.failed, 1);
  assert.deepEqual(r.failures, [{ name: 'reads the sum', line: 0 }]);
});

// ---- Hydor's own: npm run check, npm test, a test script ------------------------------------------------------------------

test('npm run check, ok', () => {
  const out = 'check ok: types ok (14.2 s) · 3 tests ok: shared/checks-test.ts, server/guide/guide-test.ts, server/find/find-test.ts (6.1 s)\n';
  assert.deepEqual(readCheck('npm run check', out, 0), { kind: 'tests', ok: true, passed: 3, failed: 0, errors: 0 });
});
test('npm run check, nothing to run', () => {
  const out = 'check ok: types skipped: no TypeScript changed · no tests found for the changed files\n';
  const r = readCheck('npm run check', out, 0)!;
  assert.equal(r.ok, true);
  assert.equal(r.passed, undefined);
});
test('npm run check, a test failed', () => {
  const out = `FAIL server/guide/guide-test.ts (3.2 s)
  FAIL a guide link points nowhere: /guide/nothing
  1 of 1 passed
check failed: 1 test · full log: /tmp/hydor-check/20261209-1.log
`;
  const r = readCheck('npm run check', out, 1)!;
  assert.equal(r.ok, false);
  assert.equal(r.failed, 1);
  assert.deepEqual(r.failures, [{ name: 'server/guide/guide-test.ts', line: 0 }]);
});
test('npm run check, type errors', () => {
  const out = `types: 2 errors in 1 file
server/x.ts(12,5): TS2345 Argument of type 'string' is not assignable to parameter of type 'number'.
server/x.ts(30,1): TS2304 Cannot find name 'y'.
check failed: types · full log: /tmp/hydor-check/a.log
`;
  const r = readCheck('HOME=/tmp/h npm run check', out, 1)!;
  assert.equal(r.ok, false);
  assert.equal(r.errors, 2);
  assert.equal(r.failures?.length, 2);
  assert.equal(r.failures?.[0].line, 1);
  assert.match(r.failures![0].name, /^server\/x\.ts\(12,5\): TS2345/);
});
test('npm test, all ran', () => {
  const out = `ok   server/a-test.ts (1.2 s)
ok   shared/b-test.ts (0.4 s)

2 of 2 passed
`;
  assert.deepEqual(readCheck('TMPDIR=/tmp/ht npm test', out, 0), { kind: 'tests', ok: true, passed: 2, failed: 0 });
});
test('npm test, one failed', () => {
  const out = `ok   server/a-test.ts (1.2 s)
FAIL shared/b-test.ts (0.4 s)

---- shared/b-test.ts
FAIL the sum is 3
1 passed, 1 failed

1 of 2 passed
`;
  const r = readCheck('npm test', out, 1)!;
  assert.equal(r.ok, false);
  assert.equal(r.passed, 1);
  assert.equal(r.failed, 1);
  assert.equal(r.failures?.[0].name, 'shared/b-test.ts');
  assert.equal(r.failures?.[0].line, 1);
});
test('a Hydor test script, passing and failing', () => {
  assert.deepEqual(readCheck('node dist/dev/x-test.js', '34 passed, 0 failed\n', 0), { kind: 'tests', ok: true, passed: 34, failed: 0 });
  const r = readCheck('DATA_DIR=/tmp/d node dist/dev/x-test.js', 'FAIL the line is read\nFAIL the sum is 3\n12 passed, 2 failed\n', 1)!;
  assert.equal(r.ok, false);
  assert.equal(r.passed, 12);
  assert.equal(r.failed, 2);
  assert.deepEqual(r.failures, [
    { name: 'the line is read', line: 0 },
    { name: 'the sum is 3', line: 1 },
  ]);
  assert.deepEqual(readCheck('node dist/dev/x-test.js', '\n17/17 passed\n', 0), { kind: 'tests', ok: true, passed: 17, failed: 0 });
});

// ---- vitest, jest -----------------------------------------------------------------------------------------------------------

const VITEST_FAIL = `
 ❯ src/sum.test.ts (3 tests | 1 failed) 5ms
   ✓ sum > adds
   × sum > subtracts 2ms
     → expected 1 to be 2
 FAIL  src/sum.test.ts > sum > subtracts
AssertionError: expected 1 to be 2

 Test Files  1 failed | 4 passed (5)
      Tests  1 failed | 212 passed | 2 skipped (215)
   Duration  1.52s
`;
test('vitest, failing', () => {
  const r = readCheck('npx vitest run', VITEST_FAIL, 1)!;
  assert.equal(r.ok, false);
  assert.equal(r.passed, 212);
  assert.equal(r.failed, 1);
  assert.equal(r.skipped, 2);
  assert.deepEqual(
    r.failures!.map((f) => f.name),
    ['sum > subtracts', 'src/sum.test.ts > sum > subtracts'],
  );
});
test('vitest, passing', () => {
  const out = ' Test Files  5 passed (5)\n      Tests  214 passed (214)\n   Duration  1.2s\n';
  assert.deepEqual(readCheck('vitest run', out, 0), { kind: 'tests', ok: true, passed: 214, failed: 0 });
});
const JEST_FAIL = `FAIL src/sum.test.js
  ● sum › subtracts

    expect(received).toBe(expected)

  ● Console

    console.log x

Test Suites: 1 failed, 3 passed, 4 total
Tests:       2 failed, 212 passed, 214 total
Snapshots:   0 total
Time:        2.4 s
`;
test('jest, failing', () => {
  const r = readCheck('jest', JEST_FAIL, 1)!;
  assert.deepEqual({ ok: r.ok, passed: r.passed, failed: r.failed }, { ok: false, passed: 212, failed: 2 });
  assert.deepEqual(r.failures, [{ name: 'sum › subtracts', line: 1 }]);
});
test('jest, passing', () => {
  assert.deepEqual(readCheck('npx jest', 'Tests:       214 passed, 214 total\n', 0), { kind: 'tests', ok: true, passed: 214, failed: 0 });
});

// ---- pytest, cargo, go -------------------------------------------------------------------------------------------------------

const PYTEST_FAIL = `============================= test session starts ==============================
collected 214 items

tests/test_sum.py .....F.                                                [100%]

=================================== FAILURES ===================================
_________________________________ test_subtract ________________________________
E   assert 1 == 2
=========================== short test summary info ============================
FAILED tests/test_sum.py::test_subtract - assert 1 == 2
FAILED tests/test_sum.py::test_divide - ZeroDivisionError
========================= 2 failed, 212 passed, 3 skipped in 3.10s =========================
`;
test('pytest, failing', () => {
  const r = readCheck('pytest', PYTEST_FAIL, 1)!;
  assert.deepEqual({ ok: r.ok, passed: r.passed, failed: r.failed, skipped: r.skipped }, { ok: false, passed: 212, failed: 2, skipped: 3 });
  assert.deepEqual(r.failures, [
    { name: 'tests/test_sum.py::test_subtract', line: 9 },
    { name: 'tests/test_sum.py::test_divide', line: 10 },
  ]);
});
test('pytest, passing and quiet', () => {
  assert.deepEqual(readCheck('python -m pytest', '=========== 214 passed in 3.10s ===========\n', 0), { kind: 'tests', ok: true, passed: 214, failed: 0 });
  assert.deepEqual(readCheck('pytest -q', '..........\n10 passed in 0.12s\n', 0), { kind: 'tests', ok: true, passed: 10, failed: 0 });
});
test('pytest, collection error', () => {
  const r = readCheck('pytest', 'ERROR tests/test_x.py - ImportError\n!!!! Interrupted: 1 error during collection !!!!\n=========== 1 error in 0.30s ===========\n', 2)!;
  assert.equal(r.ok, false);
  assert.equal(r.errors, 1);
  assert.equal(r.failures?.[0].name, 'tests/test_x.py');
});
test('cargo test, failing and passing', () => {
  const out = `running 12 tests
test parse::reads ... ok
test sum::adds ... FAILED
test sum::subtracts ... FAILED

failures:
    sum::adds
    sum::subtracts

test result: FAILED. 10 passed; 2 failed; 1 ignored; 0 measured; 0 filtered out; finished in 0.01s

error: test failed, to rerun pass \`--lib\`
`;
  const r = readCheck('cargo test', out, 101)!;
  assert.deepEqual({ ok: r.ok, passed: r.passed, failed: r.failed, skipped: r.skipped }, { ok: false, passed: 10, failed: 2, skipped: 1 });
  assert.deepEqual(r.failures, [
    { name: 'sum::adds', line: 2 },
    { name: 'sum::subtracts', line: 3 },
  ]);
  const ok = 'test result: ok. 5 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out\n\ntest result: ok. 7 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out\n';
  assert.deepEqual(readCheck('cargo test', ok, 0), { kind: 'tests', ok: true, passed: 12, failed: 0 });
});
test('cargo test, does not compile', () => {
  const out = `error[E0432]: unresolved import \`foo\`
 --> src/lib.rs:1:5
error: could not compile \`x\` (lib test) due to 1 previous error
`;
  const r = readCheck('cargo test', out, 101)!;
  assert.equal(r.ok, false);
  assert.equal(r.errors, 1);
});
test('go test', () => {
  const out = `--- FAIL: TestSum (0.00s)
    sum_test.go:12: got 1, want 2
FAIL
FAIL	example.com/pkg/sum	0.004s
ok  	example.com/pkg/parse	0.002s
FAIL
`;
  const r = readCheck('go test ./...', out, 1)!;
  assert.equal(r.ok, false);
  assert.equal(r.failed, 1);
  assert.deepEqual(r.failures, [{ name: 'TestSum', line: 0 }]);
  const ok = readCheck('go test ./...', 'ok  \texample.com/pkg/sum\t0.004s\nok  \texample.com/pkg/parse\t(cached)\n', 0)!;
  assert.deepEqual(ok, { kind: 'tests', ok: true, failed: 0 });
});
test('go test, build failure', () => {
  const r = readCheck('go test ./...', '# example.com/x\nx.go:3:1: undefined: y\nFAIL\texample.com/x [build failed]\nFAIL\n', 1)!;
  assert.equal(r.ok, false);
  assert.equal(r.errors, 1);
});

// ---- tsc, eslint, ruff, mypy, pyright, clippy -------------------------------------------------------------------------------

test('tsc, errors and clean', () => {
  const out = `server/a.ts(12,5): error TS2345: Argument of type 'string' is not assignable to parameter of type 'number'.
server/b.ts(3,1): error TS2304: Cannot find name 'zz'.
  Did you mean 'z'?

Found 2 errors in 2 files.
`;
  const r = readCheck('npx tsc --noEmit', out, 2)!;
  assert.equal(r.kind, 'types');
  assert.equal(r.ok, false);
  assert.equal(r.errors, 2);
  assert.deepEqual(r.failures, [
    { name: "server/a.ts(12,5): TS2345 Argument of type 'string' is not assignable to parameter of type 'number'.", line: 0 },
    { name: "server/b.ts(3,1): TS2304 Cannot find name 'zz'.", line: 1 },
  ]);
  assert.deepEqual(readCheck('tsc --noEmit', '', 0), { kind: 'types', ok: true });
  assert.deepEqual(readCheck('npm run typecheck', '\n> app@1.0.0 typecheck\n> tsc --noEmit\n\n', 0), { kind: 'types', ok: true });
});
test('tsc, pretty output', () => {
  const out = 'src/a.ts:12:5 - error TS2322: Type \'x\' is not assignable to type \'y\'.\n\n12 const a: y = x;\n         ~\n\nFound 1 error in src/a.ts:12\n';
  const r = readCheck('tsc', out, 2)!;
  assert.equal(r.errors, 1);
  assert.equal(r.failures?.[0].line, 0);
});
test('eslint', () => {
  const out = `/repo/src/a.ts
  12:5  error    'x' is assigned a value but never used  @typescript-eslint/no-unused-vars
  20:1  warning  Unexpected console statement             no-console

/repo/src/b.ts
  3:10  error  Missing semicolon  semi

✖ 3 problems (2 errors, 1 warning)
`;
  const r = readCheck('npx eslint .', out, 1)!;
  assert.equal(r.kind, 'lint');
  assert.equal(r.ok, false);
  assert.equal(r.errors, 2);
  assert.deepEqual(r.failures, [
    { name: "/repo/src/a.ts:12:5 'x' is assigned a value but never used (@typescript-eslint/no-unused-vars)", line: 1 },
    { name: '/repo/src/b.ts:3:10 Missing semicolon (semi)', line: 5 },
  ]);
  const warnOnly = readCheck('eslint .', '/repo/a.ts\n  1:1  warning  x  no-console\n\n✖ 1 problem (0 errors, 1 warning)\n', 0)!;
  assert.equal(warnOnly.ok, true);
  assert.equal(warnOnly.errors, 0);
  assert.deepEqual(readCheck('eslint .', '', 0), { kind: 'lint', ok: true });
});
test('ruff, mypy, pyright', () => {
  const ruff = readCheck('ruff check .', 'src/a.py:12:5: E501 Line too long (120 > 100)\nsrc/b.py:3:1: F401 `os` imported but unused\nFound 2 errors.\n', 1)!;
  assert.equal(ruff.errors, 2);
  assert.equal(ruff.failures?.length, 2);
  assert.deepEqual(readCheck('ruff check .', 'All checks passed!\n', 0), { kind: 'lint', ok: true, errors: 0 });
  const mypy = readCheck('mypy src', 'src/a.py:12: error: Incompatible types in assignment  [assignment]\nFound 1 error in 1 file (checked 10 source files)\n', 1)!;
  assert.equal(mypy.kind, 'types');
  assert.equal(mypy.errors, 1);
  assert.deepEqual(readCheck('mypy src', 'Success: no issues found in 10 source files\n', 0), { kind: 'types', ok: true, errors: 0 });
  const pyright = readCheck('pyright', '/r/a.py:12:5 - error: "x" is not defined (reportUndefinedVariable)\n1 error, 0 warnings, 0 informations \n', 1)!;
  assert.equal(pyright.errors, 1);
  assert.equal(pyright.failures?.[0].line, 0);
});
test('clippy and rustc', () => {
  const out = `warning: unused variable: \`x\`
 --> src/main.rs:3:9
error[E0308]: mismatched types
 --> src/main.rs:12:5
error: could not compile \`app\` (bin "app") due to 1 previous error
`;
  const r = readCheck('cargo clippy', out, 101)!;
  assert.equal(r.ok, false);
  assert.equal(r.errors, 1);
  assert.deepEqual(r.failures, [{ name: 'mismatched types (src/main.rs:12:5)', line: 2 }]);
  assert.deepEqual(readCheck('cargo clippy', '    Checking app v0.1.0\n    Finished `dev` profile in 1.2s\n', 0), { kind: 'lint', ok: true, errors: 0 });
});

// ---- builds ------------------------------------------------------------------------------------------------------------------

test('vite and webpack', () => {
  const ok = 'vite v5.4.0 building for production...\n✓ 1240 modules transformed.\ndist/index.html  0.5 kB\n✓ built in 8.31s\n';
  assert.deepEqual(readCheck('npm run build', ok, 0), { kind: 'build', ok: true, errors: 0 });
  const bad = 'vite v5.4.0 building for production...\nerror during build:\nRollupError: Could not resolve "./x" from "src/a.ts"\n';
  const r = readCheck('vite build', bad, 1)!;
  assert.equal(r.ok, false);
  assert.equal(r.kind, 'build');
  assert.equal(readCheck('webpack', 'asset main.js 1 KiB\nwebpack 5.90.0 compiled successfully in 1234 ms\n', 0)!.ok, true);
  const w = readCheck('npx webpack', "ERROR in ./src/a.js 3:0\nModule not found: Error: Can't resolve './x'\nwebpack 5.90.0 compiled with 1 error in 800 ms\n", 1)!;
  assert.equal(w.ok, false);
  assert.equal(w.errors, 1);
  assert.equal(w.failures?.[0].name, './src/a.js 3:0');
  const mk = readCheck('make', 'cc -o x x.c\nmake: *** [Makefile:4: x] Error 1\n', 2)!;
  assert.equal(mk.ok, false);
  assert.equal(mk.kind, 'build');
});

// ---- the exit code, chains, cut output, colours ------------------------------------------------------------------------------

test('the exit code settles what the output does not say', () => {
  assert.deepEqual(readCheck('npm run lint', 'something unknown\n', 0), { kind: 'lint', ok: true });
  assert.deepEqual(readCheck('npm run lint', 'something unknown\n', 2), { kind: 'lint', ok: false });
  assert.equal(readCheck('npm run lint', 'something unknown\n', undefined), null);
  assert.equal(readCheck('npm run lint', 'something unknown\n', null), null);
  assert.equal(readCheck('ls', 'x', 0), null);
  // passing output with a failing exit is a failure (a crash after the tests, a coverage threshold)
  assert.equal(readCheck('jest', 'Tests:       214 passed, 214 total\n', 1)!.ok, false);
  // failing output with exit 0 (`|| true`, a pipe into tail) is a failure too
  assert.equal(readCheck('pytest | tail -3', '=== 1 failed, 2 passed in 0.1s ===\n', 0)!.ok, false);
});
test('a chain reads the output of what it ran', () => {
  const out = `server/a.ts(1,1): error TS2304: Cannot find name 'q'.\nFound 1 error in server/a.ts:1\n`;
  const r = readCheck('npm run typecheck && npm test', out, 2)!;
  assert.equal(r.kind, 'types');
  assert.equal(r.errors, 1);
  const both = readCheck('OUTDIR=dist/dev node scripts/build-server.mjs x-test.ts && node dist/dev/x-test.js', '3 passed, 0 failed\n', 0)!;
  assert.deepEqual(both, { kind: 'tests', ok: true, passed: 3, failed: 0 });
});
test('colours are taken out and lines count in the clean text', () => {
  const out = '\u001b[31mFAIL\u001b[39m the colour thing\n\u001b[32m4 passed\u001b[39m, 1 failed\n';
  const r = readCheck('node dist/dev/x-test.js', out, 1)!;
  assert.deepEqual(r.failures, [{ name: 'the colour thing', line: 0 }]);
  assert.equal(r.passed, 4);
});
test('cut output claims only what it says', () => {
  const head = 'FAIL one\nFAIL two\nFAIL three\n… [cut] …\n';
  const whole = readCheck('node dist/dev/x-test.js', head, 1)!;
  assert.equal(whole.failed, 3);
  const cut = readCheck('node dist/dev/x-test.js', head, 1, true)!;
  assert.equal(cut.ok, false);
  assert.equal(cut.failed, undefined);
  assert.equal(cut.failures?.length, 3);
  // a count the output states stays
  assert.equal(readCheck('pytest', `${'.'.repeat(10)}\n… [cut] …\n=== 2 failed, 5 passed in 1s ===\n`, 1, true)!.failed, 2);
});
test('failures are capped and named once', () => {
  const lines = Array.from({ length: 120 }, (_, i) => `FAIL t${i}`).join('\n');
  const r = readCheck('node dist/dev/x-test.js', `${lines}\nFAIL t1\n`, 1)!;
  assert.equal(r.failures?.length, 50);
});

// ---- the chip ----------------------------------------------------------------------------------------------------------------

test('chip words', () => {
  assert.deepEqual(checkChip({ kind: 'tests', ok: true, passed: 214 }), { text: '214 passed', tone: 'ok' });
  assert.deepEqual(checkChip({ kind: 'tests', ok: true }), { text: 'Tests passed', tone: 'ok' });
  assert.deepEqual(checkChip({ kind: 'tests', ok: false, failed: 2, passed: 212 }), { text: '2 failed · 212 passed', tone: 'error' });
  assert.deepEqual(checkChip({ kind: 'tests', ok: false, failed: 1 }), { text: '1 failed', tone: 'error' });
  assert.deepEqual(checkChip({ kind: 'tests', ok: false }), { text: 'Tests failed', tone: 'error' });
  assert.deepEqual(checkChip({ kind: 'types', ok: true }), { text: 'No errors', tone: 'ok' });
  assert.deepEqual(checkChip({ kind: 'lint', ok: false, errors: 3 }), { text: '3 errors', tone: 'error' });
  assert.deepEqual(checkChip({ kind: 'lint', ok: false, errors: 1 }), { text: '1 error', tone: 'error' });
  assert.deepEqual(checkChip({ kind: 'types', ok: false }), { text: 'Failed', tone: 'error' });
  assert.deepEqual(checkChip({ kind: 'build', ok: true }), { text: 'Built', tone: 'ok' });
  assert.deepEqual(checkChip({ kind: 'build', ok: false }), { text: 'Build failed', tone: 'error' });
});

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
