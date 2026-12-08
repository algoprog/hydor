import { build, transform } from 'esbuild';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';

// These are the app's own card functions; their registry exports otherwise retain
// hundreds of unrelated cards and their dependencies in a standalone bundle.
const cardExports = {
  'compare.tsx': ['DecisionMatrix', 'Comparison'],
  'food.tsx': ['Recipe'],
  'learn.tsx': ['Practice'],
  'data.tsx': ['Chart'],
  'code.tsx': ['Trace'],
};
const ids = ['decision-matrix', 'recipe', 'practice', 'chart', 'trace', 'comparison'];

export async function bundleCards(root, out) {
  root = path.resolve(root);
  out = path.resolve(out);
  const answer = path.join(root, 'web/src/components/answer');
  const shared = path.join(root, 'shared');
  const specEntry = ['COMPARE:compare', 'FOOD:food', 'LEARN:learn', 'DATA:data', 'CODE:code']
    .map(pair => { const [name, file] = pair.split(':'); return `export { ${name} } from ${JSON.stringify(path.join(shared, 'answer-ui', file + '.ts'))};`; }).join('\n');
  const specsBundle = await build({ stdin: { contents: specEntry, resolveDir: root, loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', write: false });
  const specs = await import('data:text/javascript;base64,' + Buffer.from(specsBundle.outputFiles[0].contents).toString('base64'));
  function offline(value) {
    if (Array.isArray(value)) return value.map(offline);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).filter(([key]) => !['image', 'images', 'url', 'src', 'source'].includes(key)).map(([key, item]) => [key, offline(item)]));
    return value;
  }
  const examples = Object.fromEntries(Object.values(specs).flat().filter(spec => ids.includes(spec.id)).map(spec => [spec.id, offline(spec.example)]));
  if (Object.keys(examples).length !== ids.length) throw new Error('A native card example is missing');
  const entry = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import { DecisionMatrix, Comparison } from './uis/compare';
import { Recipe } from './uis/food';
import { Practice } from './uis/learn';
import { Chart } from './uis/data';
import { Trace } from './uis/code';
import { AuiCtx } from './kit';
const examples = ${JSON.stringify(examples)};
const views = {'decision-matrix': DecisionMatrix, recipe: Recipe, practice: Practice, chart: Chart, trace: Trace, comparison: Comparison};
const roots = new WeakMap();
window.mountHydorCards = (container, options = {}) => {
  if (!container) throw Error('container required');
  let root = roots.get(container);
  if (!root) { root = createRoot(container); roots.set(container, root); }
  const names = options.types || Object.keys(views);
  root.render(React.createElement(AuiCtx.Provider, {value: {done: true, keep: '', demo: true, offline: true, webPictures: true}},
    React.createElement('div', {className: 'md hydor-card-gallery'}, names.map(id => {
      const View = views[id];
      return View ? React.createElement('section', {className: 'aui hydor-card', key: id, 'data-ui': id}, React.createElement(View, {data: options.data?.[id] || examples[id], done: true})) : null;
    }))));
  return {unmount: () => {root.unmount(); roots.delete(container);}, types: Object.keys(views)};
};
window.hydorCardTypes = Object.keys(views);`;
  await mkdir(path.join(out, 'home'), { recursive: true });
  await build({
    stdin: { contents: entry, resolveDir: answer, loader: 'tsx' },
    bundle: true, minify: true, jsx: 'automatic', format: 'iife', target: 'es2020',
    outfile: path.join(out, 'home/cards-renderer.js'),
    define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env': '{}', 'import.meta.glob': 'undefined' },
    alias: { '@shared': shared }, loader: { '.woff': 'empty' },
    plugins: [{
      name: 'standalone-native-cards',
      setup(builder) {
        builder.onResolve({ filter: /(^|\/)(store|Lightbox|highlight)$/ }, args => ({ path: args.path.split('/').pop(), namespace: 'cards-host' }));
        builder.onResolve({ filter: /^\.\.\/Markdown$|^\.\.\/\.\.\/Markdown$/ }, () => ({ path: 'markdown', namespace: 'cards-host' }));
        builder.onLoad({ filter: /.*/, namespace: 'cards-host' }, args => ({ contents: args.path === 'markdown'
          ? "import React from 'react'; export const CopyButton=()=>null; export const replyPicture=()=>{}; export const CodeBlock=({code})=>React.createElement('pre',null,code);"
          : args.path === 'highlight' ? 'export const highlightLines=async()=>null; export const langFromPath=()=>"";'
          : 'export const toast=()=>{}; export const openLightbox=()=>{}; export const useUI=()=>({}); useUI.getState=()=>({}); export const useSessions=()=>({}); useSessions.getState=()=>({});', loader: 'jsx', resolveDir: root }));
        builder.onLoad({ filter: /\/web\/src\/components\/answer\/uis\/(compare|food|learn|data|code)\.tsx$/ }, async args => {
          let source = await readFile(args.path, 'utf8');
          const replacement = `export { ${cardExports[path.basename(args.path)].join(', ')} };`;
          const registry = /export const (COMPARE|FOOD|LEARN|DATA|CODE)_UIS: Record<string, AnswerUiView> = \{[\s\S]*?\n\};/;
          if (!registry.test(source)) throw new Error(`Card registry changed: ${args.path}`);
          source = source.replace(registry, replacement).replaceAll("import('../play-frame')", "Promise.reject(new Error('not available'))");
          const result = await transform(source, { loader: 'tsx', jsx: 'automatic', format: 'esm', treeShaking: true, minifySyntax: true });
          return { contents: result.code, loader: 'js', resolveDir: path.dirname(args.path) };
        });
        builder.onLoad({ filter: /\/web\/src\/components\/answer\/kit\.tsx$/ }, async args => ({
          contents: (await readFile(args.path, 'utf8')).replaceAll("import('./frames')", "Promise.reject(new Error('not available'))"),
          loader: 'tsx', resolveDir: path.dirname(args.path),
        }));
      },
    }],
  });
}
