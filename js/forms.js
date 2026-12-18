/* The pop-ups: opportunities, waitlist (early access to challenges), join (peers), deadlines and contribute. Any element with
   data-modal="<kind>" opens one;
   data-source on it names where the click came from (nav, footer, band, challenges, ...), for the analytics events.
   Submission: POST JSON (sent as text/plain, so no preflight) to CFG.endpoint, a Google Apps Script web app
   that appends to the 'Applied Theory signups' sheet and emails the owner (scripts/forms-apps-script.gs). The backend
   answers {ok:true}; only that answer counts as a success, for the visitor and for analytics. On any other outcome the
   details are kept in this browser, the form stays open with an error line, and the visitor can try again.
   Analytics (docs/analytics.md): <form>_open, <form>_start, <form>_success, <form>_error, where <form> is opportunities,
   waitlist, network (the join form), deadlines, newsletter or contribute. Start and success fire once per opening; success once per form per browser session.
   Event parameters never carry email, name or free text. */
(function () {
  'use strict';
  var CFG = Object.assign({ endpoint: 'https://script.google.com/macros/s/AKfycbz7n0wwOmn6x_7VSypVpqbl87ZfHb5VH-gHQ3CnEliuTtQgLICI_xprkAkYtyMhwjXD/exec', github: 'https://github.com/andrews0r/appliedtheory/issues/new', mail: '' }, window.FC_FORMS || {});
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var FIELDS = [['', 'Field'], ['ai', 'AI'], ['robotics', 'Robotics'], ['quantum', 'Quantum'], ['space', 'Space'], ['biotech', 'Bio'], ['semiconductors', 'Hardware'], ['nanotech', 'Nanotech'], ['foundations', 'Foundations'], ['other', 'Other']];
  var pageField = (document.body.getAttribute('data-field') || (location.hash.match(/[#&?]f=([a-z]+)/) || [])[1] || (location.hash.match(/#\/p\/([a-z]+)/) || [])[1] || '');
  var keepLocal = function () { return 'This could not be sent. Your details are saved in this browser; please try again in a moment.'; };
  var sel = function (name, opts, val) { return '<select name="' + name + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === val ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>'; };
  var PICK = FIELDS.filter(function (o) { return o[0] && o[0] !== 'foundations'; });
  var TYPES = [['fellowship', 'Fellowship'], ['residency', 'Residency'], ['accelerator', 'Accelerator'], ['research', 'Research program'], ['internship', 'Internship'], ['grant', 'Grant'], ['degree', 'Degree']];
  // a row of chips where several can be on; the hidden input carries the comma-joined values
  var multi = function (name, label, opts, on) {
    return '<div class="fm-row"><label>' + esc(label) + '</label><div class="fm-chips" data-multi>' + opts.map(function (o) { return '<a href="#" class="chip small' + (on.indexOf(o[0]) >= 0 ? ' active' : '') + '" data-v="' + o[0] + '">' + esc(o[1]) + '</a>'; }).join('') + '<input type="hidden" name="' + name + '" value="' + esc(on.join(',')) + '"></div></div>';
  };
  var email = function () { return '<div class="fm-row"><label>Email<input type="email" name="email" autocomplete="email" required></label></div>'; };
  var FORMS = {
    opportunities: {
      title: 'Opportunities at the frontier.',
      lede: 'A curated selection of fellowships, research openings, grants, competitions and events, matched to your interests.',
      body: function () { return email() + multi('field', 'Fields of interest', PICK, pageField ? [pageField] : []); },
      submit: 'Get opportunities →',
      done: 'Thank you. Opportunities in your fields will come by email.',
      fallback: keepLocal
    },
    waitlist: {
      title: 'Put your expertise to work.',
      lede: 'We’re bringing paid challenges, research tasks and model evaluations from frontier labs and companies to Applied Theory.',
      body: function () {
        return email() + '<div class="fm-row fm-2"><label>Field of expertise' + sel('field', FIELDS, pageField) + '</label><label>LinkedIn or X<input type="text" name="handle" placeholder="Optional" autocomplete="off"></label></div>';
      },
      submit: 'Get early access →',
      done: 'Thank you. You are on the list; you will hear from me when the first challenges go out.',
      fallback: keepLocal
    },
    join: {
      title: 'Meet people working on what interests you.',
      lede: 'Find others studying the same subjects, tackling similar problems or looking for collaborators.',
      body: function () {
        return '<div class="fm-row fm-2"><label>Name<input type="text" name="name" autocomplete="name" required></label><label>Email<input type="email" name="email" autocomplete="email" required></label></div>' +
          multi('field', 'Fields of interest', PICK, pageField ? [pageField] : []) +
          '<div class="fm-row"><label>What are you working on?<textarea name="note" rows="2" placeholder="Optional"></textarea></label></div>';
      },
      submit: 'Join the matching waitlist →',
      done: 'Thank you. You will hear from me by email when there is someone worth meeting.',
      fallback: keepLocal
    },
    deadlines: {
      title: 'Be early to the next cohort.',
      lede: 'Get upcoming application deadlines for selective fellowships, residencies, accelerators and research programs.',
      body: function () { return email() + multi('types', 'Program types', TYPES, []) + multi('field', 'Fields of interest', PICK, pageField ? [pageField] : []); },
      submit: 'Get deadline alerts →',
      done: 'Thank you. Deadline alerts will come by email.',
      fallback: keepLocal
    },
    newsletter: {
      title: 'The newsletter.',
      lede: 'Every two weeks, a concise selection of lectures, papers, tools and other resources worth exploring across AI, robotics, quantum computing, space and beyond.',
      body: function () { return email(); },
      submit: 'Subscribe →',
      done: 'Thank you. The next issue will come to your inbox.',
      fallback: keepLocal
    },
    contribute: {
      title: 'Contribute',
      lede: 'Send a link worth adding, an idea worth trying, or anything that needs fixing.',
      body: function () {
        return '<div class="fm-row"><label>Link<input type="url" name="url" placeholder="https://" autocomplete="off"></label></div>' +
          '<div class="fm-row"><label>Note<textarea name="why" rows="3" placeholder="What it is and where it belongs, or what is wrong and what is right." required></textarea></label></div>' +
          '<div class="fm-row"><label>Email<input type="email" name="email" placeholder="Optional, for a reply" autocomplete="email"></label></div>' +
          '<input type="hidden" name="field" value="' + esc(pageField) + '">';
      },
      submit: 'Send',
      done: 'Thank you. Suggestions are read by hand and added with credit.',
      fallback: function (d) {
        var title = 'Suggest: ' + (d.url || d.why || '').slice(0, 70);
        var body = ['**Link:** ' + (d.url || '-'), '**Field:** ' + (d.field || '-'), '', d.why || '', '', 'Page: ' + location.href].join('\n');
        window.open(CFG.github + '?title=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(body), '_blank', 'noopener');
        return 'Thank you. A prefilled GitHub issue opened in a new tab; submit it there and it will be added with credit.';
      }
    }
  };
  // Phone catalogue rows: a tap anywhere on a row except a link unfolds it (css/styles.css, .table tbody tr.open).
  document.addEventListener('click', function (e) {
    if (!(window.matchMedia && matchMedia('(max-width: 600px)').matches)) return;
    if (e.target.closest('a, button, input, select, textarea')) return;
    var tr = e.target.closest('.table tbody tr'); if (!tr || tr.querySelector('td.empty-row')) return;
    tr.classList.toggle('open');
  });
  // Phone menu: a button at the right of the header opens every section link plus Contribute, since the
  // narrow header shows only three. Built from the page's own nav so the active page stays marked.
  (function () {
    var nav = document.querySelector('.home-nav'); if (!nav) return;
    var header = nav.closest('header'); if (!header) return;
    var links = [].slice.call(nav.querySelectorAll('a')).map(function (a) { return '<a href="' + a.getAttribute('href') + '"' + (a.classList.contains('active') ? ' class="active"' : '') + (a.hasAttribute('data-modal') ? ' data-modal="' + a.getAttribute('data-modal') + '"' : '') + '>' + a.innerHTML + '</a>'; });
    links.push('<span class="sep"></span><a href="#" data-modal="contribute">Contribute</a><a href="#" data-modal="join">Join the network</a>');
    var btn = document.createElement('button'); btn.className = 'nav-more'; btn.type = 'button'; btn.setAttribute('aria-label', 'Menu'); btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/></svg>';
    var menu = document.createElement('div'); menu.className = 'nav-menu'; menu.hidden = true; menu.innerHTML = links.join('');
    var slot = header.querySelector('.topbar-right'); if (slot) slot.insertBefore(btn, slot.firstChild); else header.appendChild(btn);
    header.appendChild(menu);
    function set(on) { menu.hidden = !on; btn.setAttribute('aria-expanded', on ? 'true' : 'false'); btn.classList.toggle('on', on); }
    btn.addEventListener('click', function (e) { e.stopPropagation(); set(menu.hidden); });
    document.addEventListener('click', function (e) { if (!menu.hidden && !menu.contains(e.target)) set(false); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) set(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') set(false); });
  })();
  // ---- analytics: one event per step of each form, deduplicated. Names and parameters: docs/analytics.md.
  var EVENT_FORM = { join: 'network', waitlist: 'waitlist', contribute: 'contribute', opportunities: 'opportunities', deadlines: 'deadlines', newsletter: 'newsletter' };
  var uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); };
  var ss = function (k, v) { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) {} return null; };
  var tracker = (function () {
    var state = {};
    var buf = window.FC_EVENTS = window.FC_EVENTS || [];
    function emit(name, params) { buf.push(Object.assign({ event: name }, params)); if (typeof window.gtag === 'function') window.gtag('event', name, params); return true; }
    function base(k) { var s = state[k]; return { form: EVENT_FORM[k] || k, sid: s.sid, source: s.source, page_path: location.pathname, field: pageField || '(none)' }; }
    function name(k, step) { return (EVENT_FORM[k] || k) + '_' + step; }
    return {
      open: function (k, source) { state[k] = { sid: uid(), source: source || 'unknown', started: false, done: false, attempt: 0 }; return emit(name(k, 'open'), base(k)); },
      start: function (k) { var s = state[k]; if (!s || s.started) return false; s.started = true; return emit(name(k, 'start'), base(k)); },
      attempt: function (k) { var s = state[k]; return s ? ++s.attempt : 0; },
      success: function (k) {
        var s = state[k]; if (!s || s.done) return false; s.done = true;
        if (ss('fc-done-' + k)) return false; // a second confirmed submission of the same form in this session: counted once
        ss('fc-done-' + k, s.sid);
        return emit(name(k, 'success'), Object.assign(base(k), { attempt: s.attempt }));
      },
      error: function (k, type) { var s = state[k]; if (!s) return false; return emit(name(k, 'error'), Object.assign(base(k), { attempt: s.attempt, error_type: type })); },
      sid: function (k) { return state[k] ? state[k].sid : ''; },
      _reset: function () { state = {}; }
    };
  })();
  // ---- attribution: the utm_* parameters of the first page of the session and the referring site, sent to the sheet
  // with each submission (never to analytics, which records them itself). First touch wins for the session.
  var attribution = function () {
    var saved = null; try { saved = JSON.parse(ss('fc-utm') || 'null'); } catch (e) {}
    if (saved) return saved;
    var q = {}; String(location.search || '').replace(/^\?/, '').split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) { try { q[decodeURIComponent(kv.slice(0, i))] = decodeURIComponent(kv.slice(i + 1).replace(/\+/g, ' ')); } catch (e) {} } });
    var a = {};
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'].forEach(function (k) { if (q[k]) a[k] = String(q[k]).slice(0, 80); });
    try { var r = document.referrer && new URL(document.referrer).hostname; if (r && r !== location.hostname) a.ref = r; } catch (e) {}
    ss('fc-utm', JSON.stringify(a));
    return a;
  };
  var sourceOf = function (el) {
    if (!el) return 'script';
    var s = el.getAttribute('data-source'); if (s) return s;
    if (el.closest('.nav-menu')) return 'menu';
    if (el.closest('.home-nav')) return 'nav';
    if (el.closest('footer')) return 'footer';
    if (el.closest('.join-band, .front-join')) return 'band';
    if (el.closest('.chal')) return 'challenges';
    if (el.closest('.fm')) return 'form';
    return 'page';
  };
  var ERR_TEXT = 'This could not be sent. Please check your connection and try again.';
  // Wire a form (the pop-up's, or an inline one on the page) to the backend: validation, one request at a time, the
  // backend's ok as the only success, an error line with retry, and the analytics events. Returns the start handler.
  function bind(form, kind, source, ui) {
    var f = FORMS[kind] || {};
    var onStart = function () { tracker.start(kind); };
    form.addEventListener('input', onStart); form.addEventListener('change', onStart);
    var busy = false, label = ui.btn.textContent;
    var setErr = function (msg) { ui.err.textContent = msg || ''; ui.err.hidden = !msg; };
    var keep = function (d) { try { var k = 'fc-' + kind, all = JSON.parse(localStorage.getItem(k) || '[]'); all.push(Object.assign({ at: new Date().toISOString() }, d)); localStorage.setItem(k, JSON.stringify(all.slice(-20))); } catch (e) {} };
    var finish = function (msg) { form.hidden = true; ui.done.textContent = msg; ui.done.hidden = false; };
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy) return; // a second click while the first request is in flight
      var d = {}; new FormData(form).forEach(function (v, k) { d[k] = String(v).trim(); });
      var req = form.querySelectorAll('[required]'); for (var i = 0; i < req.length; i++) if (!req[i].value.trim()) { req[i].focus(); return; }
      var em = form.querySelector('input[type=email]'); if (em && em.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em.value.trim())) { em.focus(); setErr('That email address does not look right.'); return; }
      setErr('');
      d.page = location.href; d.form = kind; d.sid = tracker.sid(kind); d.source = source || 'unknown';
      Object.assign(d, attribution());
      var fail = function (type) {
        tracker.error(kind, type); busy = false; ui.btn.disabled = false; ui.btn.textContent = label;
        if (kind === 'contribute') { finish(f.fallback(d)); return; } // contribute has a real alternative: a prefilled GitHub issue
        keep(d); setErr(ERR_TEXT);
      };
      if (!CFG.endpoint) { fail('no_endpoint'); return; }
      busy = true; ui.btn.disabled = true; ui.btn.textContent = 'Sending…';
      tracker.attempt(kind);
      var ctl = typeof AbortController === 'function' ? new AbortController() : null, timer = ctl && setTimeout(function () { ctl.abort(); }, 15000);
      fetch(CFG.endpoint, { method: 'POST', body: JSON.stringify(d), redirect: 'follow', signal: ctl ? ctl.signal : undefined })
        .then(function (r) { if (!r.ok) throw { type: 'http_' + r.status }; return r.text().then(function (t) { var j = null; try { j = JSON.parse(t); } catch (e) {} if (!j || j.ok !== true) throw { type: 'bad_response' }; return j; }); })
        .then(function () { clearTimeout(timer); tracker.success(kind); busy = false; finish(f.done || 'Thank you.'); })
        .catch(function (err) { clearTimeout(timer); fail(err && err.type ? err.type : (err && err.name === 'AbortError' ? 'timeout' : 'network')); });
    });
    return onStart;
  }
  // Inline forms on the page (the home newsletter field): <form data-inline="newsletter" data-source="band-home">. The
  // open event fires on the first focus, since there is nothing to open; the rest is the same as a pop-up.
  function bindInline() {
    [].slice.call(document.querySelectorAll('form[data-inline]')).forEach(function (form) {
      var kind = form.getAttribute('data-inline'), source = form.getAttribute('data-source') || 'inline', opened = false;
      var wrap = form.parentNode;
      // the open event: on focus, on the first keystroke, or on submit, whichever comes first (autofill and a background
      // tab can skip focus). Registered before bind() so it runs ahead of the start and submit handlers.
      var ensureOpen = function () { if (!opened) { opened = true; tracker.open(kind, source); } };
      ['focusin', 'input', 'change', 'submit'].forEach(function (ev) { form.addEventListener(ev, ensureOpen); });
      bind(form, kind, source, { btn: form.querySelector('button[type=submit]'), err: wrap.querySelector('.fm-err'), done: wrap.querySelector('.fm-done') });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindInline); else bindInline();
  var root;
  function open(kind, source) {
    var f = FORMS[kind]; if (!f) return;
    close();
    root = document.createElement('div'); root.className = 'fm-root';
    root.innerHTML = '<div class="fm-back" data-close></div><div class="fm" role="dialog" aria-modal="true" aria-labelledby="fm-title">' +
      '<button class="fm-x" type="button" data-close aria-label="Close">×</button>' +
      '<p class="fm-kicker">Applied Theory</p><h2 id="fm-title">' + esc(f.title) + '</h2><p class="fm-lede">' + esc(f.lede) + '</p>' +
      '<form class="fm-form" novalidate>' + f.body() + '<div class="fm-actions"><button class="fm-submit" type="submit">' + esc(f.submit) + '</button><span class="fm-note">' + (kind === 'contribute' ? 'No account needed.' : 'Free. Unsubscribe anytime.') + '</span></div><p class="fm-err" role="alert" hidden></p></form><p class="fm-done" hidden></p></div>';
    document.body.appendChild(root); document.body.classList.add('fm-open');
    if (window.matchMedia && matchMedia('(pointer: coarse)').matches) { scrollY0 = window.scrollY || 0; document.body.style.top = -scrollY0 + 'px'; document.body.classList.add('fm-lock'); }
    root.querySelectorAll('[data-close]').forEach(function (el) { el.addEventListener('click', close); });
    root.querySelectorAll('[data-multi]').forEach(function (g) {
      g.addEventListener('click', function (e) { var a = e.target.closest('a'); if (!a) return; e.preventDefault(); a.classList.toggle('active'); g.querySelector('input[type=hidden]').value = [].slice.call(g.querySelectorAll('a.active')).map(function (x) { return x.getAttribute('data-v'); }).join(','); onStart(); });
    });
    root.querySelectorAll('[data-pick]').forEach(function (g) {
      g.addEventListener('click', function (e) { var a = e.target.closest('a'); if (!a) return; e.preventDefault(); g.querySelectorAll('a').forEach(function (x) { x.classList.toggle('active', x === a); }); g.parentNode.querySelector('input[type=hidden]').value = a.getAttribute('data-v'); });
    });
    var form = root.querySelector('form');
    tracker.open(kind, source);
    var onStart = bind(form, kind, source, { btn: form.querySelector('.fm-submit'), err: root.querySelector('.fm-err'), done: root.querySelector('.fm-done') });
    // Autofocus only with a mouse or keyboard: on a phone it raises the keyboard and shifts the sheet before anything is read.
    var first = form.querySelector('input:not([type=hidden]), select, textarea'); if (first && !(window.matchMedia && matchMedia('(pointer: coarse)').matches)) first.focus();
  }
  var scrollY0 = 0;
  function close() {
    if (!root) return; root.remove(); root = null;
    var locked = document.body.classList.contains('fm-lock');
    document.body.classList.remove('fm-open'); document.body.classList.remove('fm-lock'); document.body.style.top = '';
    if (locked) window.scrollTo(0, scrollY0);
  }
  document.addEventListener('click', function (e) { var el = e.target.closest('[data-modal]'); if (!el) return; e.preventDefault(); open(el.getAttribute('data-modal'), sourceOf(el)); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  window.FCForms = { open: open, close: close, tracker: tracker, attribution: attribution, sourceOf: sourceOf, EVENT_FORM: EVENT_FORM };
})();
