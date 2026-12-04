// The small lookups that run inside a page for the Browser's site tweaks and its clean search results: address patterns, the
// lists of sites, and the real address behind an engine's redirect link. Nothing here knows Electron. It is the twin of
// shared/serp.ts (the server's side of the same lookups); server/browser/serp-test.ts holds the two to the same answers.
//
// A sandboxed preload can only require 'electron', so tweaks.cjs puts this file in front of tweaks-preload.cjs as one file
// (as adblock.cjs does with its procedural-selector evaluator); the main process requires it as it is.
'use strict';
(function (root) {
  /** A match pattern as a regular expression for a whole address. `*` in a host is its first label ("*.example.com") or all of it. Null when the pattern is not one. */
  function patternRegex(pattern) {
    const m = /^(\*|https?|wss?):\/\/([^/?#]*)(.*)$/.exec(String(pattern).trim());
    if (!m) return null;
    const scheme = m[1];
    const host = m[2];
    const rest = m[3];
    if (host.includes('*') && !(host === '*' || /^\*\.[^*]+$/.test(host)) && !/^[^*]*\.\*$/.test(host)) return null;
    const esc = (s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
    const hostRe = host === '*' ? '[^/?#]*' : host.startsWith('*.') ? '(?:[^/?#]*\\.)?' + esc(host.slice(2)) : host.endsWith('.*') ? esc(host.slice(0, -2)) + '\\.[^/?#]*' : esc(host);
    const restRe = esc(rest).replace(/\*/g, '.*');
    return new RegExp('^' + (scheme === '*' ? 'https?' : scheme) + '://' + hostRe + (restRe || '/?') + '$', 'i');
  }

  /** Whether an address (without its #fragment) fits any of the compiled patterns (regular expressions). */
  function matchesAny(regexes, url) {
    const u = String(url).replace(/#[^]*$/, '');
    for (const r of regexes) if (r.test(u)) return true;
    return false;
  }

  /** A site as the lists keep it: its host in lower case, without "www." or a trailing dot; '' when it is not a site. */
  function normalizeSite(input) {
    const h = String(input == null ? '' : input).trim().toLowerCase().replace(/^\.+/, '').replace(/\.+$/, '').replace(/^www\./, '');
    return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(h) && h.length <= 253 ? h : '';
  }

  /** The site an address belongs to ('' when it is not a web address). */
  function siteOfAddress(url) {
    try {
      const u = new URL(url);
      return u.protocol === 'http:' || u.protocol === 'https:' ? normalizeSite(u.hostname) : '';
    } catch (e) {
      return '';
    }
  }

  /** What the lists say about a host: the most specific entry wins, a site covers its subdomains. `sites` is a Map of site → 'never' | 'first'. */
  function modeFor(host, sites) {
    let h = String(host).toLowerCase().replace(/\.$/, '');
    for (;;) {
      const m = sites.get(h);
      if (m) return m;
      const dot = h.indexOf('.');
      if (dot < 0) return null;
      h = h.slice(dot + 1);
    }
  }

  function utf8FromBase64Url(v) {
    const b = v.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b + '==='.slice((b.length + 3) % 4));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  /** The real address behind an engine's redirect link, or the link itself when it is not one (or says nothing useful). */
  function unwrapAddress(href, unwrap) {
    if (!unwrap) return href;
    try {
      if (!new RegExp(unwrap.match, 'i').test(href)) return href;
      const u = new URL(href, 'https://x.invalid/');
      const names = Array.isArray(unwrap.param) ? unwrap.param : [unwrap.param];
      for (const n of names) {
        const v = u.searchParams.get(n);
        if (!v) continue;
        if (unwrap.encoding === 'base64url') {
          const out = utf8FromBase64Url(v.slice(unwrap.skip || 0));
          if (/^https?:\/\//i.test(out)) return out;
        } else if (/^https?:\/\//i.test(v)) return v;
      }
    } catch (e) {}
    return href;
  }

  /** The layout page (of an engine's layout) an address belongs to, or null. `page.regexes` and `page.excludeRe` are made once by the index. */
  function pageFor(layout, url) {
    for (const p of layout.pages) {
      if (p.excludeRe && p.excludeRe.test(url)) continue;
      if (matchesAny(p.regexes, url)) return p;
    }
    return null;
  }

  /** The first element, the one itself or inside it, that a selector matches (null when the selector is not one). */
  function first(el, sel) {
    try {
      return el.matches(sel) ? el : el.querySelector(sel);
    } catch (e) {
      return null;
    }
  }

  /** The real address of a result: the first source that gives a web address that is not the engine's own page (`own` is its host). Null when none does. */
  function addressOf(el, rule, own, base) {
    for (const src of rule.url) {
      const selector = typeof src === 'string' ? src : src.selector;
      const target = first(el, selector);
      if (!target) continue;
      let value = '';
      if (typeof src === 'object' && src.cite) {
        // The line printed under a result: its first run of characters is the address (or only its host).
        const m = /^\s*((?:https?:\/\/)?[a-z0-9][a-z0-9.-]*\.[a-z]{2,}[^\s\u203a\u00bb]*)/i.exec(target.textContent || '');
        if (m) value = /^https?:\/\//i.test(m[1]) ? m[1] : 'https://' + m[1];
      } else {
        const attr = typeof src === 'object' && src.attribute ? src.attribute : 'href';
        const raw = target.getAttribute(attr);
        if (!raw) continue;
        try {
          value = unwrapAddress(new URL(raw, base).href, rule.unwrap);
        } catch (e) {
          continue;
        }
      }
      const site = siteOfAddress(value);
      if (!site) continue;
      // A link back into the engine's own pages is not a result's address.
      let host = '';
      try {
        host = new URL(value).hostname.toLowerCase();
      } catch (e) {}
      if (host === own) continue;
      return { url: value, host, site };
    }
    return null;
  }

  /**
   * A rule for a selector, strong enough to win over the page's own rules for the same elements: the sheets are the page's own cascade (an
   * author origin, because Electron cannot take a user-origin sheet out again), so the selector gets the weight of two ids and the
   * declaration is `!important`. Only an inline `!important` of the page's own beats it.
   */
  function rule(sel, decl) {
    const boost = ':root:not(#_h):not(#_h)';
    const body = decl || 'display: none !important';
    // A list of selectors goes in :is(), which drops the ones a browser does not know and keeps the rest; a pseudo-element cannot go in it.
    const target = sel.indexOf('::') >= 0 ? sel : ':is(' + sel + ')';
    return boost + ' ' + target + ' { ' + body + '; }\n';
  }

  const api = { patternRegex, matchesAny, normalizeSite, siteOfAddress, modeFor, unwrapAddress, pageFor, first, addressOf, rule };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.__serpCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
