// The page code of Fill this form's reading, run in a tab's isolated world (Tab.evaluate: the page's own scripts cannot
// see it or change what it does). It lists the form's controls with their labels and what the page says of them, never a
// value: only whether each holds one. The elements themselves are kept in that world (globalThis.__hydorForm) for the
// fill (forms-fill.ts) and the marks (forms-marks.ts), so a page drawn again is noticed: its old elements are no longer
// in it. forms.ts turns what comes back into questions.

/** A control as the page code gives it. */
export interface RawControl {
  /** Its place in the list (and in globalThis.__hydorForm.controls). */
  i: number;
  /** The form it is in (RawForm.i), or -1 for none. */
  form: number;
  /** text, textarea, select, radio, checkbox, checkboxes, file, password, search, number, email, tel, url, date, other, custom. */
  type: string;
  label: string;
  section: string;
  /** Text the page ties to it (aria-describedby): read here only, never sent. */
  help: string;
  name: string;
  id: string;
  autocomplete: string;
  placeholder: string;
  ariaLabel: string;
  required: boolean;
  maxlength: number;
  pattern: string;
  min: string;
  max: string;
  /** Choices' labels (a select's, a radio or checkbox group's). */
  options: string[];
  /** A select that takes several. */
  multiple: boolean;
  filled: boolean;
}

export interface RawForm {
  i: number;
  tag: string;
  role: string;
  action: string;
  /** id, name and class, to tell a sign-in, search or checkout form. */
  names: string;
  /** The words of its buttons (read, never pressed). */
  buttons: string[];
}

export interface RawRead {
  host: string;
  path: string;
  forms: RawForm[];
  controls: RawControl[];
  /** What a point was in: a form (its number), a box of controls (their numbers), or nothing; absent without a point. */
  target?: { form: number } | { controls: number[] } | null;
  more: boolean;
}

/** At most this many controls are read from a page. */
export const MAX_CONTROLS = 150;
const MAX_OPTIONS = 400;

// String.raw: this is page code, not ours. No backticks in it; only the numbers below are put in.
const READ = String.raw`(function (opts) {
  var D = document, MAXC = ${MAX_CONTROLS}, MAXO = ${MAX_OPTIONS};
  var NATIVE = 'input, select, textarea';
  var CUSTOM = '[role=combobox],[role=listbox],[role=radiogroup],[role=textbox],[role=checkbox],[role=switch],[role=slider],[contenteditable=""],[contenteditable=true],[contenteditable=plaintext-only]';
  function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  function attr(e, n) { return clean(e.getAttribute(n)); }
  function typeOf(e) {
    if (e.tagName === 'SELECT') return 'select';
    if (e.tagName === 'TEXTAREA') return 'textarea';
    var t = (e.getAttribute('type') || 'text').toLowerCase();
    return t;
  }
  var IGNORED = { hidden: 1, submit: 1, button: 1, reset: 1, image: 1 };
  // The words under an element, leaving out controls, buttons and scripts (a label that holds its field).
  function words(n, max) {
    var out = '';
    (function walk(x) {
      if (out.length > max * 2) return;
      if (x.nodeType === 3) { out += x.nodeValue; return; }
      if (x.nodeType !== 1) return;
      if (/^(SCRIPT|STYLE|TEMPLATE|SELECT|OPTION|TEXTAREA|INPUT|BUTTON|NOSCRIPT)$/.test(x.tagName) || x.tagName.toLowerCase() === 'svg') return;
      for (var c = x.firstChild; c; c = c.nextSibling) walk(c);
      if (!/^(SPAN|B|I|EM|STRONG|SUP|SUB|U|A|ABBR|SMALL|MARK)$/.test(x.tagName)) out += ' ';
    })(n);
    return clean(out).slice(0, max);
  }
  function byIds(e, n) {
    var ids = attr(e, n);
    if (!ids) return '';
    var root = e.getRootNode();
    return clean(ids.split(' ').map(function (id) { var x = root.getElementById ? root.getElementById(id) : D.getElementById(id); return x ? words(x, 200) : ''; }).join(' ')).slice(0, 300);
  }
  function boxShown(e) {
    if (e.checkVisibility && !e.checkVisibility({ checkVisibilityCSS: true })) return false;
    var r = e.getBoundingClientRect();
    return r.width > 1 && r.height > 1 && r.right + scrollX > 0 && r.bottom + scrollY > 0;
  }
  function opaque(e) { return !e.checkVisibility || e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }); }
  // Whether a person sees the control. A radio button or box drawn by its label alone counts by its label; a field hidden
  // from view (a trap for programs, a closed part of the page) does not.
  function seen(e) {
    var t = typeOf(e);
    if (t === 'radio' || t === 'checkbox' || t === 'file') {
      if (boxShown(e) && opaque(e)) return true;
      var ls = e.labels || [];
      for (var k = 0; k < ls.length; k++) if (boxShown(ls[k]) && opaque(ls[k])) return true;
      return false;
    }
    if (e.closest('[aria-hidden=true]')) return false;
    return boxShown(e) && opaque(e);
  }
  function labelsText(e) {
    var ls = e.labels ? Array.prototype.slice.call(e.labels) : [];
    return clean(ls.map(function (l) { return words(l, 300); }).join(' ')).slice(0, 300);
  }
  function ownerForm(e) { return e.form || e.closest('form') || null; }
  // The words just before an element (or a group of them), in the same part of the page: never past another control.
  function before(e, group) {
    var x = e;
    for (var up = 0; up < 4 && x && x !== D.body; up++) {
      for (var s = x.previousSibling; s; s = s.previousSibling) {
        if (s.nodeType === 1) {
          if (s.matches(NATIVE) || s.querySelector(NATIVE)) return '';
          if (/^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(s.tagName) || !boxShown(s)) continue;
          var t = words(s, 300);
          if (t) return t;
        } else if (s.nodeType === 3 && clean(s.nodeValue)) return clean(s.nodeValue).slice(0, 300);
      }
      var p = x.parentElement;
      if (!p) break;
      var others = Array.prototype.some.call(p.querySelectorAll(NATIVE), function (c) { return group.indexOf(c) < 0 && !IGNORED[typeOf(c)]; });
      if (others) break;
      x = p;
    }
    return '';
  }
  function fieldsetOf(e, group) {
    var f = e.closest('fieldset');
    if (!f) return null;
    var others = Array.prototype.some.call(f.querySelectorAll(NATIVE), function (c) { return group.indexOf(c) < 0 && !IGNORED[typeOf(c)]; });
    return others ? null : f;
  }
  function legendOf(f) { var l = f && f.querySelector(':scope > legend'); return l ? words(l, 200) : ''; }
  function commonAncestor(list) {
    var a = list[0].parentElement;
    while (a && !list.every(function (c) { return a.contains(c); })) a = a.parentElement;
    return a || D.body;
  }
  var headings = Array.prototype.slice.call(D.querySelectorAll('h1,h2,h3,h4,h5,h6'));
  // The groups and heading a field is under, without the one that is its own label.
  function sectionOf(e, form, used) {
    var parts = [];
    for (var x = e.parentElement; x && x !== D.body; x = x.parentElement) {
      var t = '';
      if (x.tagName === 'FIELDSET') t = legendOf(x);
      else if (x.getAttribute('role') === 'group') t = attr(x, 'aria-label') || byIds(x, 'aria-labelledby');
      if (t && t !== used && parts.indexOf(t) < 0) parts.unshift(t);
    }
    if (!parts.length) {
      var h = null;
      for (var k = 0; k < headings.length; k++) {
        if (headings[k].compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) h = headings[k];
        else break;
      }
      if (h && (!form || form.contains(h)) && boxShown(h)) { var w = words(h, 120); if (w && w !== used) parts.push(w); }
    }
    return parts.join(' › ').slice(0, 120);
  }

  var all = Array.prototype.filter.call(D.querySelectorAll(NATIVE), function (e) {
    return !IGNORED[typeOf(e)] && !e.matches(':disabled') && !(e.readOnly && typeOf(e) !== 'select') && seen(e);
  });
  var custom = Array.prototype.filter.call(D.querySelectorAll(CUSTOM), function (e) {
    if (e.matches(NATIVE) || e.querySelector(NATIVE) || !boxShown(e) || !opaque(e)) return false;
    if (e.getAttribute('aria-disabled') === 'true') return false;
    var outer = e.parentElement && e.parentElement.closest(CUSTOM);
    return !outer;
  });
  var forms = [], formList = [];
  function formIndex(f) {
    if (!f) return -1;
    var k = formList.indexOf(f);
    if (k >= 0) return k;
    formList.push(f);
    var buttons = Array.prototype.slice.call(f.querySelectorAll('button, input[type=submit], input[type=button], input[type=image], [role=button]'), 0, 20)
      .map(function (b) { return clean(b.innerText || b.value || b.getAttribute('aria-label') || b.alt || '').slice(0, 60); }).filter(Boolean);
    forms.push({ i: formList.length - 1, tag: 'form', role: attr(f, 'role') || (f.closest('[role=search]') ? 'search' : ''), action: attr(f, 'action').slice(0, 300), names: clean([f.id, f.getAttribute('name'), f.className, f.getAttribute('aria-label')].join(' ')).slice(0, 300), buttons: buttons });
    return formList.length - 1;
  }

  // Radio buttons and boxes that share a name in one form are one question.
  var items = [], groups = new Map();
  all.concat(custom).sort(function (a, b) { return a === b ? 0 : a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1; }).forEach(function (e) {
    var isCustom = !e.matches(NATIVE);
    var t = isCustom ? 'custom' : typeOf(e);
    if ((t === 'radio' || t === 'checkbox') && e.name) {
      var key = t + '|' + formIndex(ownerForm(e)) + '|' + e.name;
      var g = groups.get(key);
      if (g) { g.els.push(e); return; }
      g = { type: t, els: [e] };
      groups.set(key, g);
      items.push(g);
    } else items.push({ type: t, els: [e] });
  });
  var more = items.length > MAXC;
  items = items.slice(0, MAXC);

  var controls = items.map(function (it, i) {
    var e = it.els[0], group = it.els, form = ownerForm(e);
    var t = it.type;
    if (t === 'checkbox' && group.length > 1) t = 'checkboxes';
    var asGroup = t === 'radio' || t === 'checkboxes';
    var fs = asGroup ? fieldsetOf(e, group) : null;
    var label = '', used = '', options = [];
    if (asGroup) {
      var holder = commonAncestor(group.length > 1 ? group : [e]);
      var role = e.closest('[role=radiogroup],[role=group]');
      var roleHolds = role && group.every(function (c) { return role.contains(c); });
      label = legendOf(fs) || (roleHolds ? byIds(role, 'aria-labelledby') || attr(role, 'aria-label') : '');
      used = label;
      if (!label && holder !== D.body && holder !== form) {
        // The group's box holds its question in front of the choices.
        for (var c = holder.firstElementChild; c && !label; c = c.nextElementSibling) {
          if (c.matches(NATIVE) || c.querySelector(NATIVE)) break;
          label = words(c, 300);
        }
      }
      if (!label) label = before(group.length > 1 ? holder : (e.closest('label') || e), group);
      if (!label) label = before(e.closest('label') || e, group);
      options = group.map(function (r) { return labelsText(r) || attr(r, 'aria-label') || byIds(r, 'aria-labelledby') || (r.nextSibling && r.nextSibling.nodeType === 3 ? clean(r.nextSibling.nodeValue) : '') || clean(r.value); });
    } else if (t === 'custom') {
      label = byIds(e, 'aria-labelledby') || attr(e, 'aria-label') || before(e, [e]) || attr(e, 'aria-placeholder') || attr(e, 'data-placeholder');
    } else {
      label = labelsText(e) || byIds(e, 'aria-labelledby') || attr(e, 'aria-label');
      if (!label) { var f1 = fieldsetOf(e, group); label = legendOf(f1); used = label; }
      if (!label) label = before(e.closest('label') || e, group);
      if (!label) label = attr(e, 'placeholder') || attr(e, 'title');
      if (t === 'select') options = Array.prototype.slice.call(e.options, 0, MAXO).filter(function (o) { return !o.disabled && o.value !== '' && !/^\s*(--|—|\.\.\.|…)|^\s*(please )?(select|choose|pick)\b|^\s*$/i.test(o.label || o.text); }).map(function (o) { return clean(o.label || o.text).slice(0, 120); });
    }
    var filled = false;
    if (t === 'radio' || t === 'checkboxes' || t === 'checkbox') filled = group.some(function (r) { return r.checked; });
    else if (t === 'select') {
      if (e.multiple) filled = e.selectedOptions.length > 0;
      else {
        var o = e.selectedOptions[0];
        var chosen = Array.prototype.some.call(e.options, function (x) { return x.defaultSelected; });
        var blank = !o || o.value === '' || o.disabled || /^\s*(--|—|\.\.\.|…)|^\s*(please )?(select|choose|pick)\b|^\s*$/i.test(o.label || o.text);
        filled = !blank && (chosen || e.selectedIndex > 0);
      }
    } else if (t === 'file') filled = !!(e.files && e.files.length);
    else if (t === 'range' || t === 'color') filled = false;
    else if (t === 'custom') filled = !!clean(e.getAttribute('contenteditable') !== null ? e.textContent : '');
    else filled = !!String(e.value || '').trim();
    var autoc = attr(e, 'autocomplete').toLowerCase();
    if (e.getAttribute('role') === 'combobox' || (t === 'text' && e.getAttribute('aria-haspopup') === 'listbox')) t = 'custom';
    var maxlength = e.maxLength > 0 ? e.maxLength : 0;
    return {
      i: i, form: formIndex(form), type: t, label: clean(label).slice(0, 300), section: sectionOf(asGroup && fs ? fs : e, form, used || label), help: byIds(e, 'aria-describedby'),
      name: attr(e, 'name').slice(0, 120), id: clean(e.id).slice(0, 120), autocomplete: autoc.slice(0, 80), placeholder: attr(e, 'placeholder').slice(0, 200), ariaLabel: attr(e, 'aria-label').slice(0, 200),
      required: group.some(function (r) { return r.required || r.getAttribute('aria-required') === 'true'; }) || /\*\s*$/.test(clean(label)),
      maxlength: maxlength, pattern: attr(e, 'pattern').slice(0, 200), min: attr(e, 'min').slice(0, 40), max: attr(e, 'max').slice(0, 40),
      options: options.map(function (s) { return clean(s).slice(0, 200); }), multiple: !!e.multiple, filled: filled
    };
  });

  var target;
  if (opts.point) {
    target = null;
    var at = D.elementFromPoint(opts.point.x, opts.point.y);
    if (at) {
      var ctl = at.closest(NATIVE) || (at.closest('label') && at.closest('label').control) || null;
      var f = ctl ? ownerForm(ctl) : at.closest('form');
      if (f) target = { form: formIndex(f) };
      else {
        for (var x = ctl ? ctl.parentElement : at; x && x !== D.body && x !== D.documentElement; x = x.parentElement) {
          var inside = [];
          items.forEach(function (it, i) { if (x.contains(it.els[0])) inside.push(i); });
          if (inside.length >= 3) { target = { controls: inside }; break; }
        }
      }
    }
  }
  if (opts.token) globalThis.__hydorForm = { token: opts.token, controls: items.map(function (it) { return it.els; }) };
  return { host: location.hostname, path: location.pathname, forms: forms, controls: controls, target: target, more: more };
})`;

/** The reading as page code: with a point (CSS pixels of the viewport) it says what is there; with a token the elements are kept for the fill. */
export const readScript = (o: { point?: { x: number; y: number }; token?: string }): string => `${READ}(${JSON.stringify(o)})`;
