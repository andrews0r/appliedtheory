/* Search: one table over every catalogue entry, with checkbox facets that combine.
   State lives in the hash and every facet takes several values: #q=rl&t=video,course&f=ai&sf=deep-learning&lv=beginner&k=Lecture&m=online&pr=primary&sort=rank&n=100 */
(function () {
  'use strict';
  var D = window.FC_SEARCH; if (!D) return;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var fmt = function (n) { return Number(n).toLocaleString('en-US'); };
  var FIELD = {}; D.fields.forEach(function (f) { FIELD[f.slug] = f; });
  var SF = {}; D.tracks.forEach(function (t) { (t.subfields || []).forEach(function (s) { SF[s.slug] = s.name; }); });
  var TYPES = ['video', 'course', 'program', 'research', 'explainer', 'person'];
  var TYPE_P = { video: 'Videos', course: 'Courses', program: 'Programs', research: 'Research', explainer: 'Explainers', person: 'People' };
  var LV = ['beginner', 'intermediate', 'advanced'];
  var FACETS = ['t', 'f', 'sf', 'lv', 'k', 'm', 'pr'];
  var SORTS = [['relevant', 'Relevant'], ['rank', 'Rank'], ['newest', 'Newest'], ['az', 'A to Z']];
  var ITEMS = D.items;

  ITEMS.forEach(function (it, i) {
    it.i = i;
    if (it.t === 'video') { it.u = '/videos/#/w/' + it.v; it.g = 'https://i.ytimg.com/vi/' + it.v + '/default.jpg'; }
    it.h = (it.n + ' ' + it.by + ' ' + it.d + ' ' + it.k + ' ' + (it.kk || '') + ' ' + (it.tp || '') + ' ' + it.f.map(function (f) { return FIELD[f] ? FIELD[f].label + ' ' + FIELD[f].name : f; }).join(' ')).toLowerCase();
    it.hn2 = it.n.toLowerCase();
    var lv = (it.lv || '').toLowerCase(); it.lg = LV.filter(function (l) { return lv.indexOf(l) >= 0; });
    if (lv.indexOf(' to ') > 0) { var a = LV.indexOf(it.lg[0]), b = LV.indexOf(it.lg[it.lg.length - 1]); it.lg = LV.slice(a, b + 1); }
    it.prc = it.pr == null ? '' : it.pr >= 0.7 ? 'primary' : 'secondary';
  });
  TYPES.forEach(function (t) {
    var xs = ITEMS.filter(function (i) { return i.t === t; });
    xs.sort(function (a, b) {
      if (t === 'video') return ((Math.log10(b.s + 1) + 1.2 * (b.qs || 0)) - (Math.log10(a.s + 1) + 1.2 * (a.qs || 0)));
      if (t === 'course' || t === 'program') return ((b.s + 3 * (b.qs || 0)) - (a.s + 3 * (a.qs || 0))) || ((a.r || 999) - (b.r || 999));
      if (t === 'research') return ((a.r || 999) - (b.r || 999)) || (b.s - a.s);
      return (a.r || 999) - (b.r || 999);
    });
    xs.forEach(function (x, k) { x.p = k / xs.length; });
  });
  // The default order (no query): entries from names people know first, fellowships, internships and
  // accelerators among them ahead, people last. With a query the text match takes over.
  var BRAND = /anthropic|openai|deepmind|google|meta ai|apple|microsoft|nvidia|palantir|spacex|nasa|\besa\b|jpl|neuralink|anduril|tesla|boston dynamics|figure ai|darpa|arc prize|xprize|y combinator|a16z|andreessen|sequoia|founders fund|thiel|hertz|schmidt|rhodes|marshall|churchill|gates cambridge|knight-hennessy|fulbright|emergent ventures|\bmit\b|stanford|berkeley|caltech|harvard|princeton|oxford|cambridge|eth z|carnegie mellon|\bcmu\b|imperial|epfl|cern|broad institute|arc institute|jane street|ibm quantum|quantinuum|psiquantum|google quantum|tsmc|asml|intel|applied materials|3blue1brown|karpathy/i;
  // Brand entries take turns by type: two programs, then a course, an explainer, a paper and a lecture, and round again.
  var PER = { program: 2, course: 1, explainer: 1, research: 1, video: 1 }, OFF = { program: 0, course: 0.3, explainer: 0.5, research: 0.7, video: 0.9 };
  var bk = {};
  ITEMS.slice().sort(function (a, b) { return a.p - b.p; }).forEach(function (it) {
    var brand = it.t !== 'person' && BRAND.test(it.n + ' ' + (it.by || ''));
    if (brand) { bk[it.t] = (bk[it.t] || 0) + 1; it.dk = Math.floor((bk[it.t] - 1) / PER[it.t]) + OFF[it.t] - 1000; }
    else it.dk = it.p + (it.t === 'person' ? 1 : 0);
  });

  // ------------------------------------------------------------------ state
  function parse() {
    var s = { q: '', sort: 'relevant', n: 100 };
    FACETS.forEach(function (k) { s[k] = []; });
    (location.hash || '').replace(/^#/, '').split('&').forEach(function (kv) {
      if (!kv) return; var p = kv.split('='), k = decodeURIComponent(p[0]), v = decodeURIComponent((p[1] || '').replace(/\+/g, ' '));
      if (FACETS.indexOf(k) >= 0) s[k] = v.split(',').filter(Boolean);
      else if (k === 'n') s.n = +v || 100;
      else if (k in s) s[k] = v;
    });
    return s;
  }
  function serialize(s) {
    var parts = [];
    if (s.q) parts.push('q=' + encodeURIComponent(s.q));
    FACETS.forEach(function (k) { if (s[k].length) parts.push(k + '=' + s[k].map(encodeURIComponent).join(',')); });
    if (s.sort !== 'relevant') parts.push('sort=' + s.sort);
    if (s.n !== 100) parts.push('n=' + s.n);
    return '#' + parts.join('&');
  }
  function link(ch) { return serialize(Object.assign({}, S, ch)); }
  function toggled(k, v) { var xs = S[k].slice(), i = xs.indexOf(v); if (i >= 0) xs.splice(i, 1); else xs.push(v); var o = { n: 100 }; o[k] = xs; return o; }
  var S = parse();

  // ----------------------------------------------------------------- filter
  var MATCH = {
    t: function (it, vs) { return vs.indexOf(it.t) >= 0; },
    f: function (it, vs) { return it.f.some(function (f) { return vs.indexOf(f) >= 0; }); },
    sf: function (it, vs) { return vs.indexOf(it.sf) >= 0; },
    lv: function (it, vs) { return it.lg.some(function (l) { return vs.indexOf(l) >= 0; }); },
    k: function (it, vs) { return vs.indexOf(it.k) >= 0; },
    m: function (it, vs) { return vs.indexOf(it.m) >= 0; },
    pr: function (it, vs) { return vs.indexOf(it.prc) >= 0; }
  };
  function pass(it, skip) {
    for (var i = 0; i < FACETS.length; i++) { var k = FACETS[i]; if (k !== skip && S[k].length && !MATCH[k](it, S[k])) return false; }
    return true;
  }
  function terms() { return S.q.toLowerCase().split(/\s+/).filter(Boolean); }
  function matchScore(it, ts) {
    var sc = 0;
    for (var i = 0; i < ts.length; i++) { var t = ts[i]; if (it.hn2.indexOf(t) >= 0) sc += it.hn2.indexOf(t) === 0 ? 4 : 3; else if (it.h.indexOf(t) >= 0) sc += 1; else return 0; }
    return sc;
  }
  var TS = [];
  function textOk(it) { if (!TS.length) { it.ms = 0; return true; } var m = matchScore(it, TS); it.ms = m; return !!m; }
  function results() {
    var out = [];
    for (var i = 0; i < ITEMS.length; i++) { var it = ITEMS[i]; if (pass(it) && textOk(it)) out.push(it); }
    var sort = S.sort, ts = TS.length;
    out.sort(function (a, b) {
      if (sort === 'az') return a.n.localeCompare(b.n);
      if (sort === 'newest') return ((b.y || '0') > (a.y || '0') ? 1 : (b.y || '0') < (a.y || '0') ? -1 : 0) || a.p - b.p;
      if (sort === 'relevant' && ts && b.ms !== a.ms) return b.ms - a.ms;
      if (sort === 'relevant' && !ts) return a.dk - b.dk;
      return a.p - b.p;
    });
    return out;
  }
  function count(skip, test) { var n = 0; for (var i = 0; i < ITEMS.length; i++) { var it = ITEMS[i]; if (pass(it, skip) && test(it) && textOk(it)) n++; } return n; }

  // ---------------------------------------------------------------- sidebar
  function facet(title, key, rows, limit) {
    var open = !!(S[key].length) || ['Type', 'Field', 'Topic', 'Level'].indexOf(title) >= 0;
    var h = '<details class="fct"' + (open ? ' open' : '') + '><summary><span>' + title + '</span>' + (S[key].length ? '<a href="' + link((function () { var o = { n: 100 }; o[key] = []; return o; })()) + '" data-clear="' + key + '">Clear</a>' : '') + '</summary>';
    var shown = 0;
    rows.forEach(function (r, i) {
      var on = S[key].indexOf(r.v) >= 0;
      if (!on && !r.n) return;
      shown++;
      var extra = limit && shown > limit && !on ? ' extra' : '';
      h += '<label class="row' + (on ? ' on' : '') + extra + '"><input type="checkbox" data-k="' + key + '" data-v="' + esc(r.v) + '"' + (on ? ' checked' : '') + '><span class="l">' + esc(r.l) + '</span><span class="n">' + fmt(r.n) + '</span></label>';
    });
    if (limit && shown > limit) h += '<a class="more-rows" href="#" data-more>+' + (shown - limit) + ' more</a>';
    return h + '</details>';
  }
  function sidebar() {
    var h = facet('Type', 't', TYPES.map(function (t) { return { v: t, l: TYPE_P[t], n: count('t', function (i) { return i.t === t; }) }; }));
    h += facet('Field', 'f', D.fields.map(function (f) { return { v: f.slug, l: f.label === 'AI' ? 'AI' : f.name, n: count('f', function (i) { return i.f.indexOf(f.slug) >= 0; }) }; }));
    var subs = {}; ITEMS.forEach(function (i) { if (i.sf && pass(i, 'sf') && textOk(i)) subs[i.sf] = (subs[i.sf] || 0) + 1; });
    var tl = Object.keys(subs).map(function (s) { return { v: s, l: SF[s] || s, n: subs[s] }; }).sort(function (a, b) { return b.n - a.n; });
    S.sf.forEach(function (s) { if (!subs[s]) tl.push({ v: s, l: SF[s] || s, n: 0 }); });
    if (tl.length) h += facet('Topic', 'sf', tl, 10);
    h += facet('Level', 'lv', LV.map(function (l) { return { v: l, l: l[0].toUpperCase() + l.slice(1), n: count('lv', function (i) { return i.lg.indexOf(l) >= 0; }) }; }));
    var kinds = {}; ITEMS.forEach(function (i) { if (i.k && pass(i, 'k') && textOk(i)) kinds[i.k] = (kinds[i.k] || 0) + 1; });
    var kl = Object.keys(kinds).map(function (k) { return { v: k, l: k, n: kinds[k] }; }).sort(function (a, b) { return b.n - a.n; });
    S.k.forEach(function (k) { if (!kinds[k]) kl.push({ v: k, l: k, n: 0 }); });
    if (kl.length) h += facet('Format', 'k', kl, 10);
    h += facet('Where', 'm', ['online', 'in person', 'hybrid'].map(function (m) { return { v: m, l: m[0].toUpperCase() + m.slice(1), n: count('m', function (i) { return i.m === m; }) }; }));
    h += facet('Source', 'pr', [{ v: 'primary', l: 'Primary sources', n: count('pr', function (i) { return i.prc === 'primary'; }) }, { v: 'secondary', l: 'Secondary', n: count('pr', function (i) { return i.prc === 'secondary'; }) }]);
    $('#side').innerHTML = '<button class="s-close" id="sclose" type="button">Done</button>' + h;
  }

  // ------------------------------------------------------------------- main
  function pic(it) {
    var m = function () { var w = (it.t === 'person' ? it.n : (it.by || it.n)).replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean); return ((w[0] || '?')[0] + (w[1] ? w[1][0] : '')).toUpperCase(); };
    if (it.t === 'video') return '<img class="pic thumb" loading="lazy" src="' + esc(it.g) + '" alt="">';
    if (it.g) return '<img class="pic' + (it.gk === 'face' ? ' face' : '') + '" loading="lazy" src="' + esc(it.g) + '" alt="" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'pic mono' + (it.gk === 'face' ? ' face' : '') + '\',textContent:\'' + m() + '\'}))">';
    return '<span class="pic mono' + (it.gk === 'face' ? ' face' : '') + '">' + esc(m()) + '</span>';
  }
  function dur(sec) { if (!sec) return ''; var mm = Math.round(sec / 60); return mm >= 60 ? Math.floor(mm / 60) + 'h ' + (mm % 60 ? (mm % 60) + 'm' : '') : mm + ' min'; }
  function row(it) {
    var a = it.u ? '<a href="' + esc(it.u) + '"' + (it.e ? ' target="_blank" rel="noopener"' : '') + '>' + esc(it.n) + '</a>' : esc(it.n);
    var when = it.t === 'video' ? dur(it.l) + (it.y ? ' · ' + it.y : '') : it.y || '';
    var sig = it.sl || (it.t === 'research' && it.r ? '<span class="soft">pick ' + it.r + '</span>' : '') || (it.r ? '<span class="soft">#' + it.r + '</span>' : '');
    return '<tr><td class="name"><div class="ent">' + pic(it) + '<div><div class="ttl">' + a + '<span class="tp">' + esc(D.types[it.t]) + (when ? ' · ' + esc(when) : '') + '</span></div>' + (it.d ? '<div class="sub" title="' + esc(it.d) + '">' + esc(it.d) + '</div>' : '') + '</div></div></td>' +
      '<td class="f">' + it.f.map(function (f) { return '<a data-f="' + esc(f) + '" href="' + link(toggled('f', f)) + '">' + esc(FIELD[f] ? FIELD[f].label : f) + '</a>'; }).join(', ') + '</td>' +
      '<td class="by" title="' + esc(it.by) + '">' + esc(it.by) + '</td>' +
      '<td class="kind">' + (it.k ? '<a class="tag" data-k="' + it.k.toLowerCase().replace(/[^a-z]+/g, '-') + '" href="' + link(toggled('k', it.k)) + '">' + esc(it.k) + '</a>' : '') + (it.sf ? ' <a class="tag topic" href="' + link(toggled('sf', it.sf)) + '" title="Topic">' + esc(SF[it.sf] || it.sf) + '</a>' : '') + '</td>' +
      '<td class="sig">' + sig + '</td></tr>';
  }
  function chipsActive() {
    var xs = [];
    var label = { t: function (v) { return TYPE_P[v]; }, f: function (v) { return FIELD[v] ? FIELD[v].label : v; }, sf: function (v) { return SF[v] || v; }, lv: function (v) { return v; }, k: function (v) { return v; }, m: function (v) { return v; }, pr: function (v) { return v; } };
    FACETS.forEach(function (k) { S[k].forEach(function (v) { xs.push('<a class="chip small" href="' + link(toggled(k, v)) + '" title="Remove">' + esc(label[k](v)) + ' ×</a>'); }); });
    return xs.join('');
  }
  function main() {
    var rs = results(), any = FACETS.some(function (k) { return S[k].length; }) || S.q;
    $('#count').innerHTML = (any ? '<a href="' + link((function () { var o = { q: '', n: 100 }; FACETS.forEach(function (k) { o[k] = []; }); return o; })()) + '">Clear all</a> · ' : '') + fmt(Math.min(rs.length, S.n)) + ' of ' + fmt(rs.length) + ' shown';
    $('#active').innerHTML = chipsActive();
    $('#sort').innerHTML = 'Sort ' + SORTS.map(function (s) { return '<a class="' + (S.sort === s[0] ? 'active' : '') + '" href="' + link({ sort: s[0], n: 100 }) + '">' + s[1] + '</a>'; }).join('');
    if (!rs.length) { $('#results').innerHTML = '<p class="s-empty">Nothing matches. Clear a filter or try another word.</p>'; return; }
    var h = '<div class="table-wrap"><table class="table"><thead><tr><th>Entry</th><th>Field</th><th>By</th><th>Format · Topic</th><th class="num">Signal</th></tr></thead><tbody>';
    for (var i = 0; i < Math.min(rs.length, S.n); i++) h += row(rs[i]);
    h += '</tbody></table></div>' + (rs.length > S.n ? '<div class="more"><a class="pill-btn" href="' + link({ n: S.n + 100 }) + '">Show more</a></div>' : '');
    var jf = S.f.length === 1 && FIELD[S.f[0]] ? FIELD[S.f[0]].name.toLowerCase() : '';
    h += '<p class="jn-cta after-table"><span class="k">Network</span><span>' + (jf ? 'Meet the people learning and building in ' + esc(jf) + '.' : 'Meet the people building at the frontier.') + ' Invites to IRL events, fellowships and other opportunities, by email. Free.</span> <a href="#" data-modal="join" data-source="search-results">Join the network →</a></p>';
    $('#results').innerHTML = h;
  }
  function head() {
    var f = S.f.length === 1 ? FIELD[S.f[0]] : null;
    $('#h1').textContent = (S.t.length === 1 ? TYPE_P[S.t[0]] : 'Search') + (f ? ' · ' + f.name : '');
    $('#blurb').textContent = 'Every lecture, course, program, paper, explainer and person: ' + fmt(ITEMS.length) + ' entries. Filters combine.';
    document.title = (S.q ? S.q + ' · ' : '') + (f ? f.name + ' · ' : '') + 'Search · Applied Theory';
    var inp = $('#q'); if (inp.value !== S.q) inp.value = S.q;
  }
  function render() { var y0 = window.scrollY || 0; S = parse(); TS = terms(); head(); sidebar(); main(); if (/[#&]n=/.test(location.hash)) window.scrollTo(0, y0); else window.scrollTo(0, 0); } // Show more keeps the reader where they were

  // ----------------------------------------------------------------- events
  var typing;
  $('#q').addEventListener('input', function (e) { clearTimeout(typing); var v = e.target.value; typing = setTimeout(function () { location.replace(link({ q: v.trim(), n: 100 })); }, 160); });
  $('#qf').addEventListener('submit', function (e) { e.preventDefault(); location.replace(link({ q: $('#q').value.trim(), n: 100 })); });
  document.addEventListener('change', function (e) { var cb = e.target.closest('input[data-k]'); if (!cb) return; location.hash = link(toggled(cb.getAttribute('data-k'), cb.getAttribute('data-v'))); });
  document.addEventListener('click', function (e) {
    var more = e.target.closest('[data-more]'); if (more) { e.preventDefault(); more.closest('.fct').classList.add('open-all'); more.remove(); return; }
    if (e.target.closest('#fbtn') || e.target.closest('#sclose')) { document.body.classList.toggle('side-open'); return; }
    if (e.target.closest('#side summary a')) { e.stopPropagation(); }
  });
  window.addEventListener('hashchange', render);
  render();
})();
