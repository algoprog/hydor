(() => {
  const data = document.getElementById('hydor-home-i18n');
  if (!data) return;
  let dictionary;
  try {
    dictionary = JSON.parse(data.textContent);
  } catch {
    return;
  }

  const escapeKey = text => text.replace(/[&<>]/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'})[char]);
  const unescapeValue = text => text.replace(/&(?:amp|lt|gt|quot|apos|nbsp);/g, entity =>
    ({'&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'", '&nbsp;': '\u00a0'})[entity]);
  const messages = new Map(Object.entries(dictionary).map(([key, value]) => [key, unescapeValue(value)]));
  const t = (text, vars) => {
    const message = messages.get(escapeKey(text)) ?? text;
    return vars ? message.replace(/\{(\w+)\}/g, (part, name) => Object.hasOwn(vars, name) ? vars[name] : part) : message;
  };

  // The renderer owns the DOM and keeps emitting its English labels. The guide tours
  // can read those labels even after the visible text and accessible names are localized.
  const textSources = new WeakMap();
  const attrTranslations = new WeakMap();
  const source = (element, attribute = 'textContent') => {
    if (!element) return '';
    if (attribute !== 'textContent') {
      const current = element.getAttribute(attribute);
      if (attrTranslations.get(element)?.get(attribute) === current) {
        return element.getAttribute('data-home-source-' + attribute) ?? current;
      }
      return current ?? '';
    }
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let text = '';
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const saved = textSources.get(node);
      text += saved?.localized === node.data ? saved.english : node.data;
    }
    return text;
  };
  const selector = query => query.replace(/\[aria-label=("[^"]*"|'[^']*'|[^\]\s]+)\]/g,
    (match, label) => ':is(' + match + ',[data-home-source-aria-label=' + label + '])');
  window.hydorHomeI18n = { t, source, selector };

  const patterns = [
    [/^(?<agent>Claude Code|Codex|Gemini CLI) can use the saved note for (?<project>.+)\.$/, '{agent} can use the saved note for {project}.'],
    [/^Interactive (?<example>.+) example$/, 'Interactive {example} example'],
    [/^How much it matters: (?<criterion>.+)$/, 'How much it matters: {criterion}'],
    [/^(?<count>\d+) servings$/, '{count} servings'],
    [/^(?<count>\d+) serving$/, '{count} serving'],
    [/^Step (?<step>\d+) of (?<total>\d+)$/, 'Step {step} of {total}'],
    [/^Problem (?<step>\d+) of (?<total>\d+)$/, 'Problem {step} of {total}'],
    [/^Problem (?<number>\d+)$/, 'Problem {number}'],
    [/^Line (?<line>\d+)$/, 'Line {line}'],
    [/^Round (?<number>\d+)$/, 'Round {number}'],
    [/^(?<count>\d+) files changed$/, '{count} files changed'],
    [/^(?<count>\d+) file changed$/, '{count} file changed'],
    [/^(?<count>\d+) comments$/, '{count} comments'],
    [/^(?<count>\d+) comment$/, '{count} comment'],
    [/^· PDF page (?<page>\d+)$/, '· PDF page {page}'],
    [/^Video preview: (?<title>.+)$/, 'Video preview: {title}'],
    [/^Show (?<title>The Big Bang|The Milky Way|The Earth and the Moon)$/, 'Show {title}'],
    [/^Selected text · “(?<text>.+)”$/, 'Selected text · “{text}”'],
    [/^Hint (?<step>\d+) of (?<total>\d+)$/, 'Hint {step} of {total}'],
    [/^(?<step>\d+) of (?<total>\d+) right$/, '{step} of {total} right'],
    [/^(?<count>\d+) hints$/, '{count} hints'],
    [/^(?<count>\d+) hint$/, '{count} hint'],
    [/^(?<count>\d+) hours ago$/, '{count} hours ago'],
    [/^(?<count>\d+) hour ago$/, '{count} hour ago'],
    [/^· (?<count>\d+) to push$/, '· {count} to push'],
    [/^· round (?<round>\d+) of (?<total>\d+) · working$/, '· round {round} of {total} · working'],
    [/^(?<kept>\d+) kept · (?<undone>\d+) undone$/, '{kept} kept · {undone} undone'],
    [/^Members · (?<working>\d+) working, (?<max>\d+) at most$/, 'Members · {working} working, {max} at most'],
    [/^(?<count>\d+) runs · (?<done>\d+) done · last run just now$/, '{count} runs · {done} done · last run just now'],
    [/^(?<count>\d+) runs · just now$/, '{count} runs · just now'],
    [/^(?<count>\d+) runs waiting for tonight$/, '{count} runs waiting for tonight'],
    [/^(?<count>\d+) runs ended: all done$/, '{count} runs ended: all done'],
    [/^seed (?<number>\d+)$/, 'seed {number}'],
    [/^(?<value>\d+\.\d+) better$/, '{value} better'],
    [/^(?<value>\d+\.\d+) better than the baseline$/, '{value} better than the baseline'],
    [/^baseline (?<value>\d+\.\d+)$/, 'baseline {value}'],
    [/^(?<count>\d+) clips$/, '{count} clips'],
    [/^(?<width>\d+) × (?<height>\d+) · (?<fps>\d+) frames a second · (?<duration>[\d:]+) · (?<count>\d+) clips$/, '{width} × {height} · {fps} frames a second · {duration} · {count} clips'],
  ];
  const translate = english => {
    const key = english.replace(/\s+/g, ' ').trim();
    if (!/[A-Za-z]/.test(key)) return english;
    let localized = t(key);
    if (localized === key && key.startsWith('“') && key.endsWith('”')) {
      const quote = key.slice(1, -1);
      if (messages.has(escapeKey(quote))) localized = t('“{quote}”', {quote: t(quote)});
    }
    if (localized === key) {
      for (const [pattern, template] of patterns) {
        const match = key.match(pattern);
        if (!match) continue;
        const vars = Object.fromEntries(Object.entries(match.groups).map(([name, value]) => [name, t(value)]));
        localized = t(template, vars);
        break;
      }
    }
    if (localized === key && key.includes(' · ')) {
      // Tour labels and the expanded workbench title are composed from two labels.
      localized = key.split(' · ').map(part => t(part)).join(' · ');
    }
    if (localized === key && key.endsWith(' ↗')) {
      const label = key.slice(0, -2);
      localized = t(label) + ' ↗';
    }
    if (localized === key) return english;
    return english.match(/^\s*/)[0] + localized + english.match(/\s*$/)[0];
  };

  const attributes = ['aria-label', 'title', 'alt', 'placeholder'];
  const skip = 'script, style, pre, code, kbd, samp, [translate="no"], .hp-code, .hp-terminal-output';
  const changedEditors = new WeakSet();
  const isProtected = node => {
    if (node.nodeType !== Node.TEXT_NODE) return node.closest?.(skip);
    const element = node.parentElement;
    const editing = element?.closest('[contenteditable]');
    return element?.closest(skip + ', textarea') || (editing && changedEditors.has(editing));
  };
  const updateText = node => {
    if (isProtected(node)) return;
    const english = node.data;
    if (textSources.get(node)?.localized === english) return;
    const localized = translate(english);
    if (localized === english) {
      textSources.delete(node);
      return;
    }
    textSources.set(node, {english, localized});
    node.data = localized;
  };
  const updateAttribute = (element, name) => {
    if (isProtected(element)) return;
    const english = element.getAttribute(name);
    let translated = attrTranslations.get(element);
    if (english != null && translated?.get(name) === english) return;
    const localized = english == null ? null : translate(english);
    const sourceAttr = 'data-home-source-' + name;
    if (localized === english) {
      translated?.delete(name);
      element.removeAttribute(sourceAttr);
      return;
    }
    if (!translated) attrTranslations.set(element, translated = new Map());
    translated.set(name, localized);
    element.setAttribute(sourceAttr, english);
    element.setAttribute(name, localized);
  };
  const visit = node => {
    if (node.nodeType === Node.TEXT_NODE) {
      updateText(node);
    } else if (node.nodeType === Node.ELEMENT_NODE && !isProtected(node)) {
      for (const name of attributes) {
        if (node.hasAttribute(name)) updateAttribute(node, name);
      }
    }
  };
  const walk = root => {
    if (isProtected(root)) return;
    visit(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: node => node.nodeType === Node.ELEMENT_NODE && node.matches(skip) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    while (walker.nextNode()) visit(walker.currentNode);
  };
  const initialize = () => {
    document.addEventListener('input', event => {
      const editor = event.composedPath()[0]?.closest?.('[contenteditable]');
      if (event.isTrusted && editor) changedEditors.add(editor);
    }, true);
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (!record.target.isConnected) continue;
        if (record.type === 'attributes') updateAttribute(record.target, record.attributeName);
        else if (record.type === 'characterData') updateText(record.target);
        else for (const node of record.addedNodes) {
          if (node.isConnected) walk(node);
        }
      }
    });
    const roots = [
      ...document.querySelectorAll('#handoff, #workflows, #work-expanded, #feature-boards, #doc-search, #product-image, #hw-lqq, [data-tour-control]:not(:is(#handoff, #workflows, #feature-boards) *)'),
      ...Array.from(document.querySelectorAll('#work-product, #work-native-product, #team-product, #native-cards'), host => host.shadowRoot).filter(Boolean),
    ];
    for (const root of roots) {
      walk(root);
      observer.observe(root, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: attributes });
    }

    const guide = document.getElementById('work-guide');
    if (guide) {
      const lang = document.documentElement.lang.split('-')[0];
      const localize = () => {
        const url = new URL(guide.getAttribute('href'), location.href);
        if (url.origin !== location.origin && url.origin !== 'https://hydor.app') return;
        if (!/^\/docs\/|^\/blog\/goals-and-swarms\/?$/.test(url.pathname)) return;
        guide.setAttribute('href', '/' + lang + url.pathname + url.search + url.hash);
      };
      localize();
      new MutationObserver(localize).observe(guide, { attributes: true, attributeFilter: ['href'] });
    }
  };
  if (document.readyState === 'complete') initialize();
  else document.addEventListener('DOMContentLoaded', initialize, { once: true });
})();
