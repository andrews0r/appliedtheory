/* The front page: a page that starts as a search box. Below it, sections that expand in place or open as a page.
   Suggestions come from data/home_picks.js (small); the full index (data/search.js) loads only when the visitor types. */
(function () {
  'use strict';
  var P = window.FC_PICKS; if (!P) return;
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var fmt = function (n) { return Number(n).toLocaleString('en-US'); };
  var TYPE_P = { video: 'Videos', course: 'Courses', program: 'Programs', research: 'Papers', explainer: 'Explainers', person: 'People' };
  var TRY = ['humanoid', 'Anthropic fellowship', 'CRISPR', 'SpaceX internship', 'fusion energy', '3Blue1Brown', 'quantum error correction'];
  var CATS = [['/videos/', 'Videos', P.counts.video], ['/programs/', 'Programs', (P.counts.course || 0) + (P.counts.program || 0)], ['/research/', 'Papers', P.counts.research], ['/explainers/', 'Explainers', P.counts.explainer], ['/people/', 'People', P.counts.person], ['/plan/', 'Make a plan', null]];

  function icon(ic) {
    if (!ic) return '<span class="ic mono">·</span>';
    if (ic.kind === 'mono') return '<span class="ic mono">' + esc(ic.text) + '</span>';
    return '<img class="ic ' + ic.kind + '" loading="lazy" src="' + esc(ic.src) + '" alt="" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'ic mono\',textContent:\'·\'}))">';
  }
  function a(e) { return e.url ? '<a href="' + esc(e.url) + '"' + (/^https?:/.test(e.url) ? ' target="_blank" rel="noopener"' : '') + '>' + esc(e.name) + '</a>' : '<span>' + esc(e.name) + '</span>'; }
  var inline = function (es, more, path) { return es.map(function (e) { return '<span class="e">' + icon(e.icon) + a(e) + '</span>'; }).join('') + (more > 0 ? '<a class="e more" href="' + esc(path) + '">+' + more + ' more</a>' : ''); };
  var rows = function (es) { return '<div class="rows">' + es.map(function (e, i) { return '<div class="r"><span class="i">' + String(i + 1).padStart(2, '0') + '</span><span class="e">' + icon(e.icon) + a(e) + '</span><span class="by">' + esc(e.by || '') + '</span><span class="m">' + esc(e.meta || '') + '</span></div>'; }).join('') + '</div>'; };

  // up to five logos from the entries, for the collapsed row on phones. Up to ten candidates are
  // rendered hidden; each is checked once it loads and only non-blank ones are shown, five at most.
  var strip = function (es) { var out = [], seen = {}; es.forEach(function (e) { var ic = e.icon || {}; if (out.length < 10 && ic.kind === 'logo' && ic.src && !seen[ic.src]) { seen[ic.src] = 1; out.push('<img src="' + esc(ic.src) + '" alt="">'); } }); return out.length ? '<span class="lg">' + out.join('') + '</span>' : ''; };
  var blank = function (img) {
    try {
      var c = document.createElement('canvas'), n = 16; c.width = c.height = n; var x = c.getContext('2d'); x.drawImage(img, 0, 0, n, n);
      var d = x.getImageData(0, 0, n, n).data, ink = 0;
      for (var i = 0; i < d.length; i += 4) { if (d[i + 3] > 40 && (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) < 235) ink++; }
      return ink < n * n * .10; // under 10% of the pixels carry any ink: a white square, a dot, a hairline mark
    } catch (e) { return false; }
  };
  var vet = function (img) {
    var lg = img.parentNode; if (!lg || img.classList.contains('ok') || img.classList.contains('no')) return;
    if (!img.naturalWidth || blank(img)) { img.classList.add('no'); return; }
    if (lg.querySelectorAll('img.ok').length >= 5) { img.classList.add('no'); return; }
    img.classList.add('ok');
  };
  document.addEventListener('load', function (e) { if (e.target.matches && e.target.matches('summary .lg img')) vet(e.target); }, true);
  document.addEventListener('error', function (e) { if (e.target.matches && e.target.matches('summary .lg img')) e.target.classList.add('no'); }, true);
  // ----------------------------------------------------------- tags
  $('#try').innerHTML = TRY.map(function (t) { return '<a class="tq" href="#q=' + encodeURIComponent(t) + '" data-q="' + esc(t) + '">' + esc(t) + '</a>'; }).join('');
  $('#cats').innerHTML = CATS.map(function (c) { return '<a class="tc' + (c[0] === '/plan/' ? ' hi' : '') + '" href="' + c[0] + '">' + esc(c[1]) + (c[2] ? ' <span>' + fmt(c[2]) + '</span>' : '') + '</a>'; }).join('');

  // ---------------------------------------------------- expandable sections
  $('#fields').innerHTML = P.fields.map(function (f) {
    var fes = []; f.subfields.forEach(function (s) { fes = fes.concat(s.entries); });
    return '<details class="x"><summary><span class="t">' + esc(f.label) + strip(fes) + '</span><span class="sub">' + f.subfields.map(function (s) { return esc(s.title); }).join(' · ') + '</span><span class="n">' + fmt(f.n) + '</span><span class="tog" aria-hidden="true"></span></summary>' +
      '<div class="body">' + f.subfields.map(function (s) { return '<div class="srow"><div class="sl"><a href="' + esc(s.path) + '">' + esc(s.title) + '</a><div class="topics">' + esc(s.topics.join(' · ')) + '</div></div><div class="inc">' + inline(s.entries, s.n - s.entries.length, s.path) + '</div></div>'; }).join('') +
      '<p class="open"><a href="/f/' + f.slug + '/">Open ' + esc(f.label) + ' →</a> · <a href="/plan/#f=' + f.slug + '">Make a plan →</a> · <a href="/search/#f=' + f.slug + '">Search within ' + esc(f.label) + ' →</a></p></div></details>';
  }).join('');
  if ($('#start')) $('#start').innerHTML = P.start.map(function (s) { return '<div class="r"><span class="f">' + esc(s.label) + '</span><span class="e">' + icon(s.icon) + a(s) + '</span><span class="by">' + esc(s.by) + (s.h ? ' · ' + s.h + ' h' : '') + '</span></div>'; }).join('');
  $('#across').innerHTML = P.across.map(function (l) {
    return '<details class="x list"><summary><span class="t">' + esc(l.title) + strip(l.entries) + '</span><span class="sub inc">' + inline(l.entries.slice(0, 5), 0) + '</span><span class="tog" aria-hidden="true"></span></summary>' +
      '<div class="body"><p class="why">' + esc(l.why) + '</p>' + rows(l.entries) + '<p class="open"><a href="' + esc(l.path) + '">Open the list →</a></p></div></details>';
  }).join('');

  [].slice.call(document.querySelectorAll('summary .lg img')).forEach(function (im) { if (im.complete) vet(im); });

  // ------------------------------------------------------------ live search
  var D = null, loading = null, ITEMS = [];
  function load() {
    if (D) return Promise.resolve(D);
    if (loading) return loading;
    loading = new Promise(function (res, rej) { var sc = document.createElement('script'); sc.src = '/data/search.js'; sc.onload = function () { D = window.FC_SEARCH; prep(); res(D); }; sc.onerror = rej; document.head.appendChild(sc); });
    return loading;
  }
  function prep() {
    var F = {}; D.fields.forEach(function (f) { F[f.slug] = f; });
    ITEMS = D.items;
    ITEMS.forEach(function (it) {
      if (it.t === 'video') { it.u = '/videos/#/w/' + it.v; it.g = 'https://i.ytimg.com/vi/' + it.v + '/default.jpg'; }
      it.h = (it.n + ' ' + it.by + ' ' + it.d + ' ' + (it.k || '') + ' ' + (it.tp || '') + ' ' + (it.sl || '') + ' ' + it.f.map(function (f) { return F[f] ? F[f].label + ' ' + F[f].name : f; }).join(' ')).toLowerCase();
      it.hn2 = it.n.toLowerCase();
    });
    ['video', 'course', 'program', 'research', 'explainer', 'person'].forEach(function (t) {
      var xs = ITEMS.filter(function (i) { return i.t === t; });
      xs.sort(function (a, b) {
        if (t === 'video') return ((Math.log10(b.s + 1) + 1.2 * (b.qs || 0)) - (Math.log10(a.s + 1) + 1.2 * (a.qs || 0)));
        if (t === 'course' || t === 'program') return ((b.s + 3 * (b.qs || 0)) - (a.s + 3 * (a.qs || 0))) || ((a.r || 999) - (b.r || 999));
        if (t === 'research') return ((a.r || 999) - (b.r || 999)) || (b.s - a.s);
        return (a.r || 999) - (b.r || 999);
      });
      xs.forEach(function (x, k) { x.p = k / xs.length; });
    });
  }
  function score(it, ts) { var sc = 0; for (var i = 0; i < ts.length; i++) { var t = ts[i]; if (it.hn2.indexOf(t) >= 0) sc += it.hn2.indexOf(t) === 0 ? 4 : 3; else if (it.h.indexOf(t) >= 0) sc += 1; else return 0; } return sc; }
  function pic(it) {
    var m = function () { var w = (it.t === 'person' ? it.n : (it.by || it.n)).replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean); return ((w[0] || '?')[0] + (w[1] ? w[1][0] : '')).toUpperCase(); };
    if (it.t === 'video') return '<img class="ic thumb" loading="lazy" src="' + esc(it.g) + '" alt="">';
    if (it.g) return '<img class="ic ' + (it.gk === 'face' ? 'face' : 'logo') + '" loading="lazy" src="' + esc(it.g) + '" alt="" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'ic mono\',textContent:\'' + m() + '\'}))">';
    return '<span class="ic mono' + (it.gk === 'face' ? ' face' : '') + '">' + esc(m()) + '</span>';
  }
  var TYPEF = '';
  function show(q) {
    var ts = q.toLowerCase().split(/\s+/).filter(Boolean), hits = [];
    for (var i = 0; i < ITEMS.length; i++) { var it = ITEMS[i], sc = score(it, ts); if (sc) { it.ms = sc; hits.push(it); } }
    hits.sort(function (a, b) { return b.ms - a.ms || a.p - b.p; });
    var byT = {}; hits.forEach(function (h) { byT[h.t] = (byT[h.t] || 0) + 1; });
    var shown = TYPEF ? hits.filter(function (h) { return h.t === TYPEF; }) : hits;
    var h = '<div class="front-rbar"><span class="count">' + fmt(hits.length) + ' result' + (hits.length === 1 ? '' : 's') + ' for “' + esc(q) + '”</span><span class="types"><a class="' + (TYPEF ? '' : 'on') + '" href="#" data-t="">All</a>' + Object.keys(byT).map(function (t) { return '<a class="' + (TYPEF === t ? 'on' : '') + '" href="#" data-t="' + t + '">' + TYPE_P[t] + ' <span>' + fmt(byT[t]) + '</span></a>'; }).join('') + '</span><a class="all" href="/search/#q=' + encodeURIComponent(q) + (TYPEF ? '&t=' + TYPEF : '') + '">Open in search with filters →</a></div>';
    if (!shown.length) h += '<p class="front-empty">Nothing matches. Try another word.</p>';
    else {
      h += '<div class="front-rows">' + shown.slice(0, 20).map(function (it) {
        var u = it.u || '';
        return '<div class="r"><span class="e">' + pic(it) + (u ? '<a href="' + esc(u) + '"' + (it.e ? ' target="_blank" rel="noopener"' : '') + '>' + esc(it.n) + '</a>' : esc(it.n)) + '</span><span class="tp">' + esc(D.types[it.t]) + (it.by ? ' · ' + esc(it.by) : '') + '</span><span class="d">' + esc(it.d || '') + '</span></div>';
      }).join('') + '</div>';
      if (shown.length > 20) h += '<p class="front-more"><a href="/search/#q=' + encodeURIComponent(q) + (TYPEF ? '&t=' + TYPEF : '') + '">See all ' + fmt(shown.length) + ' in search →</a></p>';
    }
    $('#results').innerHTML = h; $('#results').hidden = false; $('#below').hidden = true;
    document.body.classList.add('searching');
  }
  function clear() { $('#results').hidden = true; $('#results').innerHTML = ''; $('#below').hidden = false; document.body.classList.remove('searching'); TYPEF = ''; }
  var typing;
  function onq(v) {
    v = v.trim();
    history.replaceState(null, '', v ? '#q=' + encodeURIComponent(v) : location.pathname);
    if (v.length < 2) { clear(); return; }
    $('#results').hidden = false; if (!D) $('#results').innerHTML = '<p class="front-empty">Loading the catalogue…</p>';
    load().then(function () { if ($('#q').value.trim() === v) show(v); });
  }
  $('#q').addEventListener('input', function (e) { clearTimeout(typing); var v = e.target.value; typing = setTimeout(function () { onq(v); }, 140); });
  $('#qf').addEventListener('submit', function (e) { e.preventDefault(); onq($('#q').value); });
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-q]'); if (t) { e.preventDefault(); $('#q').value = t.getAttribute('data-q'); onq($('#q').value); $('#q').focus(); return; }
    var tf = e.target.closest('[data-t]'); if (tf) { e.preventDefault(); TYPEF = tf.getAttribute('data-t'); show($('#q').value.trim()); return; }
    if (e.target.closest('summary a')) e.stopPropagation(); // a link inside a summary opens the link, not the fold
  });
  var m = (location.hash || '').match(/q=([^&]+)/);
  if (m) { $('#q').value = decodeURIComponent(m[1]); onq($('#q').value); }
  else if (!(window.matchMedia && matchMedia('(pointer: coarse)').matches)) $('#q').focus();
})();
