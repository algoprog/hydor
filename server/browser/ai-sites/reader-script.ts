// The one script the app runs in an AI site's page (in the tab's isolated world, Tab.evaluate): it reads the conversation with
// the selectors of the site's adapter, and nothing else. The adapter is data: it goes in as JSON, and only ever reaches
// querySelector, matches and getAttribute. A second script reads the message box, or puts the caret at its start, for Add what
// Hydor knows. Neither clicks, presses a key, submits or changes anything.
import type { AiAdapter, AiRole } from '../../../shared/ai-sites.ts';

export interface ReadMessage {
  role: AiRole;
  /** Empty for a message the page holds but has not drawn (a long conversation draws only what is near). */
  text: string;
  id?: string;
}

export interface PageRead {
  href: string;
  title: string;
  temporary: boolean;
  /** A reply is still being written. */
  answering: boolean;
  hasBox: boolean;
  /** The layout of the adapter that found the messages; -1 when none did. */
  layout: number;
  messages: ReadMessage[];
}

export const READ_LIMITS = { messages: 3000, message: 20_000, total: 1_500_000 };

/** The reader, run in the page. Kept as a function's source: it uses nothing but the page's DOM. */
const READER = String.raw`(function (cfg, limits) {
  var BLOCK = /^(address|article|aside|blockquote|br|dd|details|div|dl|dt|figure|figcaption|footer|h[1-6]|header|hr|li|main|nav|ol|p|pre|section|summary|table|tr|ul)$/;
  var SKIP = /^(script|style|noscript|template|svg|button|select|textarea|input|img|video|audio|canvas|iframe|object|embed)$/;
  var all = function (root, sels) { return sels.length ? Array.prototype.slice.call(root.querySelectorAll(sels.join(','))) : []; };
  var has = function (sels) { return sels.some(function (s) { return !!document.querySelector(s); }); };
  var matchesAny = function (el, sels) { return sels.some(function (s) { return el.matches(s); }); };
  var outermost = function (list) {
    return list.filter(function (el) {
      for (var p = el.parentElement; p; p = p.parentElement) if (list.indexOf(p) >= 0) return false;
      return true;
    });
  };
  var drop = cfg.drop || [];
  var words = function (root) {
    var out = [];
    var walk = function (n, pre) {
      if (n.nodeType === 3) { out.push(pre ? n.nodeValue : n.nodeValue.replace(/\s+/g, ' ')); return; }
      if (n.nodeType !== 1) return;
      var tag = n.nodeName.toLowerCase();
      if (SKIP.test(tag) || n.getAttribute('hidden') !== null || (n !== root && drop.length && matchesAny(n, drop))) return;
      var block = BLOCK.test(tag);
      if (block) out.push('\n');
      for (var c = n.firstChild; c; c = c.nextSibling) walk(c, pre || tag === 'pre');
      if (tag === 'td' || tag === 'th') out.push(' ');
      if (block && tag !== 'br') out.push('\n');
    };
    walk(root, false);
    return out.join('').replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+(?=\n)/g, '\n').replace(/^[ \t]+/gm, function (m) { return m.length > 1 ? m : ''; }).replace(/\n{3,}/g, '\n\n').trim();
  };
  var messages = [], layout = -1, total = 0;
  for (var i = 0; i < cfg.layouts.length && layout < 0; i++) {
    var turns = cfg.layouts[i].turns;
    var found = outermost(all(document, turns.map(function (t) { return t.selector; })));
    var list = [];
    for (var j = 0; j < found.length && list.length < limits.messages; j++) {
      var el = found[j];
      var turn = turns.filter(function (t) { return el.matches(t.selector); })[0];
      if (!turn) continue;
      var parts = turn.text ? outermost(all(el, turn.text)) : [el];
      var text = parts.map(words).filter(Boolean).join('\n\n').slice(0, limits.message);
      total += text.length;
      if (total > limits.total) break;
      var id = turn.id ? el.getAttribute(turn.id) : null;
      if (text || id) list.push(id ? { role: turn.role, text: text, id: String(id).slice(0, 100) } : { role: turn.role, text: text });
    }
    if (list.some(function (m) { return m.text; })) { messages = list; layout = i; }
  }
  var title = String(document.title || '');
  (cfg.titleSuffix || []).forEach(function (s) { if (title.length > s.length && title.slice(-s.length) === s) title = title.slice(0, -s.length); });
  var href = String(location.href);
  return {
    href: href,
    title: title.trim().slice(0, 300),
    temporary: cfg.temporary.url.some(function (r) { return new RegExp(r).test(href); }) || has(cfg.temporary.selectors),
    answering: has(cfg.answering),
    hasBox: has(cfg.box),
    layout: layout,
    messages: messages
  };
})`;

const cfgOf = (a: AiAdapter) => ({ layouts: a.layouts, drop: a.drop ?? [], titleSuffix: a.titleSuffix ?? [], temporary: a.temporary, answering: a.answering, box: a.box });

export const readerScript = (adapter: AiAdapter) => `${READER}(${JSON.stringify(cfgOf(adapter))}, ${JSON.stringify(READ_LIMITS)})`;

export interface BoxRead {
  found: boolean;
  /** The words in the box now. */
  text: string;
  /** After 'focus': the box took the keyboard, with the caret at its start. */
  focused?: boolean;
}

const BOX = String.raw`(function (sels, act) {
  var box = null;
  for (var i = 0; i < sels.length && !box; i++) {
    var list = document.querySelectorAll(sels[i]);
    for (var j = 0; j < list.length; j++) {
      var r = list[j].getBoundingClientRect();
      if (r.width > 0 && r.height > 0) { box = list[j]; break; }
    }
  }
  if (!box) return { found: false, text: '' };
  var field = /^(textarea|input)$/i.test(box.nodeName);
  var text = String(field ? box.value : box.innerText || '').slice(0, 20000);
  if (act !== 'focus') return { found: true, text: text };
  box.focus();
  if (field) {
    try { box.setSelectionRange(0, 0); box.scrollTop = 0; } catch (e) {}
  } else {
    var range = document.createRange();
    range.selectNodeContents(box);
    range.collapse(true);
    var sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }
  var at = document.activeElement;
  return { found: true, text: text, focused: !!at && (at === box || box.contains(at)) };
})`;

export const boxScript = (adapter: AiAdapter, act: 'read' | 'focus') => `${BOX}(${JSON.stringify(adapter.box)}, ${JSON.stringify(act)})`;
