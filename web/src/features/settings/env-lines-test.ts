// Script test for the Environment variables box of Settings → Agents → Accounts: NAME=value lines as variables.
//   OUTDIR=dist/dev node scripts/build-server.mjs web/src/features/settings/env-lines-test.ts && node dist/dev/env-lines-test.js
import assert from 'node:assert/strict';
import { parseEnvLines } from './env-lines.ts';

assert.deepEqual(parseEnvLines(''), {});
assert.deepEqual(parseEnvLines('  \n\n# a comment\n'), {});
assert.deepEqual(parseEnvLines('https_proxy=http://localhost:7890\nALL_PROXY=socks5://localhost:1080\r\n'), { https_proxy: 'http://localhost:7890', ALL_PROXY: 'socks5://localhost:1080' });
assert.deepEqual(parseEnvLines('export A=1\nB = two words \nC="quoted value"\nD=\'single\''), { A: '1', B: 'two words', C: 'quoted value', D: 'single' }, 'export, spaces and one pair of quotes');
assert.deepEqual(parseEnvLines('E=a=b=c\nF='), { E: 'a=b=c', F: '' }, 'the first = splits; an empty value is a value');
assert.deepEqual(parseEnvLines('G=1\nG=2'), { G: '2' }, 'the last one wins');
assert.deepEqual(parseEnvLines('H="open'), { H: '"open' }, 'an unmatched quote stays');
assert.throws(() => parseEnvLines('A=1\nnot a line'), /Line 2 is not NAME=value/);
assert.throws(() => parseEnvLines('=value'), /Line 1/);
console.log('env-lines-test: all passed');
