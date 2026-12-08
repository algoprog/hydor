// Missing TeX dependencies must be extracted from logs without accepting project files or shell syntax.
import assert from 'node:assert/strict';
import { missingTexDependencies } from './latex-packages.ts';

{
  const log = [
    "! LaTeX Error: File `acmart.cls' not found.",
    '(./main.tex',
    '(/usr/share/texlive/texmf-dist/tex/latex/base/article.cls',
    "! LaTeX Error: File `nestedhelper.sty' not found.",
    ')',
    ')',
    "! Package fontenc Error: Encoding file `t2aenc.def' not found.",
    'LaTeX Font Info:    No file C70gbsn.fd. on input line 12.',
    '! Font \\T2A/cmr/m/n/10=gbsnu30 at 10.0pt not loadable: Metric (TFM) file not found.',
    "! LaTeX Error: File `acmart.cls' not found.",
  ].join('\n');
  const bibLog = "I couldn't open style file ACM-Reference-Format.bst\n---line 4 of file main.aux";
  const names = missingTexDependencies(log, bibLog);
  assert.deepEqual([...names].sort(), ['ACM-Reference-Format.bst', 'acmart.cls', 'c70gbsn.fd', 'gbsnu30.tfm', 'nestedhelper.sty', 't2aenc.def']);
  assert.equal(names.length, new Set(names).size, 'repeat errors yield each dependency once');
}

{
  const log = [
    "! LaTeX Error: File `./local.sty' not found.",
    "! LaTeX Error: File `../outside.sty' not found.",
    "! LaTeX Error: File `/usr/share/texmf/absolute.sty' not found.",
    "! LaTeX Error: File `folder/nested.sty' not found.",
    "! LaTeX Error: File `chapter.tex' not found.",
    "! LaTeX Error: File `refs.bib' not found.",
    "! LaTeX Error: File `figure.png' not found.",
    "! LaTeX Error: File `notes.txt' not found.",
    "! LaTeX Error: File `payload.sh' not found.",
    "! LaTeX Error: File `bad;touch.sty' not found.",
    "! LaTeX Error: File `$(touch).sty' not found.",
    "! LaTeX Error: File `bad`touch`.sty' not found.",
    "! LaTeX Error: File `bad name.sty' not found.",
  ].join('\n');
  const bibLog = "I couldn't open style file ../outside.bst\n---line 3 of file main.aux";
  assert.deepEqual(missingTexDependencies(log, bibLog), [], 'only bare, safe TeX dependencies can be installed');
  assert.deepEqual(missingTexDependencies(''), [], 'empty logs have no dependencies');
}

console.log('latex package log parser passed');
