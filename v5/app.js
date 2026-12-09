/* /v5/ prototype: universal search over data/v5.js, with the curriculum compiler as a mode of the same page.
   State lives in the hash: #q=&t=video&f=ai&k=Course&lv=beginner&m=online&sort=rank&n=100
   and, for the compiler, #view=compile&track=ai&level=beginner&hours=6&style=balanced */
(function () {
  'use strict';
  var D = window.FC_V5; if (!D) return;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var fmt = function (n) { return Number(n).toLocaleString('en-US'); };
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); if (v == null) return d; try { return JSON.parse(v); } catch (e) { return v; } } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  var FIELD = {}; D.fields.forEach(function (f) { FIELD[f.slug] = f; });
  var TYPES = ['video', 'course', 'program', 'research', 'explainer', 'person'];
  var TYPE_S = { video: 'lectures and talks', course: 'courses and self-study', program: 'degrees, fellowships, labs', research: 'papers and books', explainer: 'interactive', person: 'to follow' };
  var TYPE_P = { video: 'Videos', course: 'Courses', program: 'Programs', research: 'Research', explainer: 'Explainers', person: 'People' };
  var LV = ['beginner', 'intermediate', 'advanced'];
  var SORTS = [['relevant', 'Relevant'], ['rank', 'Rank'], ['newest', 'Newest'], ['az', 'A to Z']];
  var ITEMS = D.items;

  // derived per item, once: haystack, level group, per-type rank percentile, url, picture
  ITEMS.forEach(function (it, i) {
    it.i = i;
    if (it.t === 'video') { it.u = '/videos/#/w/' + it.v; it.g = 'https://i.ytimg.com/vi/' + it.v + '/default.jpg'; }
    it.h = (it.n + ' ' + it.by + ' ' + it.d + ' ' + it.k + ' ' + (it.kk || '') + ' ' + it.f.map(function (f) { return FIELD[f] ? FIELD[f].label + ' ' + FIELD[f].name : f; }).join(' ')).toLowerCase();
    it.hn2 = it.n.toLowerCase();
    var lv = (it.lv || '').toLowerCase(); it.lg = LV.filter(function (l) { return lv.indexOf(l) >= 0; });
    if (lv.indexOf(' to ') > 0) { var a = LV.indexOf(it.lg[0]), b = LV.indexOf(it.lg[it.lg.length - 1]); it.lg = LV.slice(a, b + 1); }
  });
  TYPES.forEach(function (t) {
    var xs = ITEMS.filter(function (i) { return i.t === t; });
    xs.sort(function (a, b) {
      // rank blends the type's own signal with the teaching-quality score from the enrichment pass, where there is one
      if (t === 'video') return ((Math.log10(b.s + 1) + 1.2 * (b.qs || 0)) - (Math.log10(a.s + 1) + 1.2 * (a.qs || 0)));
      if (t === 'course' || t === 'program') return ((b.s + 3 * (b.qs || 0)) - (a.s + 3 * (a.qs || 0))) || ((a.r || 999) - (b.r || 999));
      if (t === 'research') return ((a.r || 999) - (b.r || 999)) || (b.s - a.s);
      return (a.r || 999) - (b.r || 999);
    });
    xs.forEach(function (x, k) { x.p = k / xs.length; });
  });

  // ------------------------------------------------------------------ state
  function parse() {
    var s = { q: '', t: '', f: '', k: '', lv: '', m: '', tp: '', pr: '', sort: 'relevant', n: 100, view: '', track: '', level: 'beginner', hours: 6, style: 'balanced' };
    (location.hash || '').replace(/^#/, '').split('&').forEach(function (kv) {
      if (!kv) return; var p = kv.split('='), key = decodeURIComponent(p[0]), val = decodeURIComponent((p[1] || '').replace(/\+/g, ' '));
      if (key in s) s[key] = (key === 'n' || key === 'hours') ? +val || s[key] : val;
    });
    return s;
  }
  function link(ch) {
    var s = Object.assign({}, S, ch), parts = [];
    ['q', 't', 'f', 'k', 'lv', 'm', 'tp', 'pr'].forEach(function (k) { if (s[k]) parts.push(k + '=' + encodeURIComponent(s[k])); });
    if (s.sort !== 'relevant') parts.push('sort=' + s.sort);
    if (s.n !== 100) parts.push('n=' + s.n);
    if (s.view) parts.push('view=' + s.view);
    if (s.view === 'compile') { if (s.track) parts.push('track=' + s.track); if (s.level !== 'beginner') parts.push('level=' + s.level); if (s.hours !== 6) parts.push('hours=' + s.hours); if (s.style !== 'balanced') parts.push('style=' + s.style); }
    return '#' + parts.join('&');
  }
  var S = parse();

  // ----------------------------------------------------------------- filter
  function terms() { return S.q.toLowerCase().split(/\s+/).filter(Boolean); }
  function pass(it, skip) {
    if (skip !== 't' && S.t && it.t !== S.t) return false;
    if (skip !== 'f' && S.f && it.f.indexOf(S.f) < 0) return false;
    if (skip !== 'k' && S.k && it.k !== S.k) return false;
    if (skip !== 'lv' && S.lv && it.lg.indexOf(S.lv) < 0) return false;
    if (skip !== 'm' && S.m && it.m !== S.m) return false;
    if (skip !== 'tp' && S.tp && it.tp !== S.tp) return false;
    if (skip !== 'pr' && S.pr && (S.pr === 'primary' ? !((it.pr || 0) >= 0.7) : (it.pr || 0) >= 0.7)) return false;
    return true;
  }
  function matchScore(it, ts) {
    var sc = 0;
    for (var i = 0; i < ts.length; i++) {
      var t = ts[i];
      if (it.hn2.indexOf(t) >= 0) sc += it.hn2.indexOf(t) === 0 ? 4 : 3;
      else if (it.h.indexOf(t) >= 0) sc += 1;
      else return 0;
    }
    return sc;
  }
  function results() {
    var ts = terms(), out = [];
    for (var i = 0; i < ITEMS.length; i++) {
      var it = ITEMS[i]; if (!pass(it)) continue;
      if (ts.length) { var m = matchScore(it, ts); if (!m) continue; it.ms = m; } else it.ms = 0;
      out.push(it);
    }
    var sort = S.sort;
    out.sort(function (a, b) {
      if (sort === 'az') return a.n.localeCompare(b.n);
      if (sort === 'newest') return ((b.y || '0') > (a.y || '0') ? 1 : (b.y || '0') < (a.y || '0') ? -1 : 0) || a.p - b.p;
      if (sort === 'relevant' && ts.length && b.ms !== a.ms) return b.ms - a.ms;
      return a.p - b.p;
    });
    return out;
  }
  function count(skip, test) { var ts = terms(), n = 0; for (var i = 0; i < ITEMS.length; i++) { var it = ITEMS[i]; if (!pass(it, skip) || !test(it)) continue; if (ts.length && !matchScore(it, ts)) continue; n++; } return n; }

  // ---------------------------------------------------------------- sidebar
  function facet(title, skip, rows, resetKey) {
    var h = '<div class="fct"><div class="fct-h"><span>' + title + '</span>' + (S[skip] ? '<a href="' + link((function () { var o = { n: 100 }; o[skip] = ''; return o; })()) + '">Clear</a>' : '<span>Entries</span>') + '</div>';
    rows.forEach(function (r) {
      var o = { n: 100, view: '' }; o[skip] = S[skip] === r.v ? '' : r.v;
      h += '<a class="row' + (S[skip] === r.v ? ' active' : '') + (r.n ? '' : ' off') + '" href="' + link(o) + '"><span>' + esc(r.l) + '</span><span class="n">' + fmt(r.n) + '</span></a>';
    });
    return h + '</div>';
  }
  function sidebar() {
    var all = count('', function () { return true; });
    var h = '<a class="row all' + (!S.t && !S.f && !S.k && !S.lv && !S.m && !S.tp && !S.pr ? ' active' : '') + '" href="' + link({ t: '', f: '', k: '', lv: '', m: '', tp: '', pr: '', n: 100, view: '' }) + '"><span>Everything</span><span class="n">' + fmt(all) + '</span></a>';
    h += compileCard();
    h += facet('Type', 't', TYPES.map(function (t) { return { v: t, l: TYPE_P[t], n: count('t', function (i) { return i.t === t; }) }; }));
    h += facet('Field', 'f', D.fields.map(function (f) { return { v: f.slug, l: f.label === f.name ? f.name : f.label + ' · ' + f.name, n: count('f', function (i) { return i.f.indexOf(f.slug) >= 0; }) }; }));
    var kinds = {}; ITEMS.forEach(function (i) { if (pass(i, 'k') && i.k) kinds[i.k] = 1; });
    var ks = Object.keys(kinds).map(function (k) { return { v: k, l: k, n: count('k', function (i) { return i.k === k; }) }; }).filter(function (r) { return r.n; }).sort(function (a, b) { return b.n - a.n; });
    if (ks.length) h += facet('Kind', 'k', ks.slice(0, 14));
    var tps = {}; ITEMS.forEach(function (i) { if (pass(i, 'tp') && i.tp) tps[i.tp] = 1; });
    var tl = Object.keys(tps).map(function (k) { return { v: k, l: k, n: count('tp', function (i) { return i.tp === k; }) }; }).filter(function (r) { return r.n; }).sort(function (a, b) { return b.n - a.n; });
    if (tl.length) h += facet('Topic', 'tp', tl.slice(0, 16));
    h += facet('Level', 'lv', LV.map(function (l) { return { v: l, l: l[0].toUpperCase() + l.slice(1), n: count('lv', function (i) { return i.lg.indexOf(l) >= 0; }) }; }));
    h += facet('Mode', 'm', ['online', 'in person', 'hybrid'].map(function (m) { return { v: m, l: m[0].toUpperCase() + m.slice(1), n: count('m', function (i) { return i.m === m; }) }; }));
    if (ITEMS.some(function (i) { return i.pr != null; })) h += facet('Source', 'pr', [{ v: 'primary', l: 'Primary sources', n: count('pr', function (i) { return (i.pr || 0) >= 0.7; }) }, { v: 'secondary', l: 'Secondary', n: count('pr', function (i) { return i.pr != null && i.pr < 0.7; }) }]);
    $('#side').innerHTML = h;
  }

  // --------------------------------------------------------------- compiler
  function tracksFor(field) { return D.tracks.filter(function (t) { return t.field === field; }); }
  function track() { return D.tracks.filter(function (t) { return t.slug === S.track; })[0] || null; }
  function compileCard() {
    var ts = S.f ? tracksFor(S.f) : [], t = track();
    if (!t && ts.length) { S.track = ts[0].slug; t = ts[0]; }
    var on = S.view === 'compile';
    var h = '<div class="cp-card"><p class="kicker">Curriculum compiler</p><h3>Compile a plan.</h3>';
    h += '<p>' + (S.f ? 'Pick a level and the hours you have. The list below becomes the topics for ' + esc(FIELD[S.f].name.toLowerCase()) + ', week by week, with the things to read, watch and make.' : 'Pick a field in the list below, then a level and the hours you have, and the results become a week-by-week plan.') + '</p>';
    if (ts.length > 1) { h += '<div class="lab"><span>Track</span></div><div class="picks">' + ts.map(function (x) { return '<a class="chip small' + (S.track === x.slug ? ' active' : '') + '" href="' + link({ track: x.slug }) + '" data-cp="track" data-v="' + x.slug + '">' + esc(x.name) + '</a>'; }).join('') + '</div>'; }
    h += '<div class="lab"><span>Level</span></div><div class="picks">' + LV.map(function (l) { return '<a class="chip small' + (S.level === l ? ' active' : '') + '" href="#" data-cp="level" data-v="' + l + '">' + l + '</a>'; }).join('') + '</div>';
    h += '<div class="lab"><span>Hours a week</span><b data-hours-out>' + S.hours + '</b></div><input type="range" min="2" max="20" step="1" value="' + S.hours + '" data-cp="hours">';
    h += '<div class="lab"><span>Style</span></div><div class="picks">' + [['balanced', 'Balanced'], ['theory', 'Theory first'], ['hands', 'Hands-on']].map(function (x) { return '<a class="chip small' + (S.style === x[0] ? ' active' : '') + '" href="#" data-cp="style" data-v="' + x[0] + '">' + x[1] + '</a>'; }).join('') + '</div>';
    h += '<button class="v5-btn' + (on ? ' ghost' : '') + '" type="button" data-cp="go">' + (on ? 'Recompile' : 'Compile') + '</button>';
    if (!S.f) h += '<p class="hint">Needs a field</p>';
    return h + '</div>';
  }
  var LEARN = { watch: 1, take: 1, play: 1, follow: 1, join: 1, attend: 1, apply: 1 }, READ = { read: 1 };
  var KL = { watch: 'Watch', take: 'Take', play: 'Play', read: 'Read', follow: 'Follow', build: 'Build', challenge: 'Challenge', apply: 'Apply', join: 'Join', attend: 'Attend' };
  var isTask = function (it) { return it.id.indexOf('task-') === 0 || it.kind === 'build' || it.kind === 'challenge'; };
  function doneKey() { var t = track(); return 'fc-curriculum-' + (t ? t.field : S.f); }
  function compile(t) {
    var units = t.units[S.level] || [], budget = S.hours, cum = 0, out = [];
    units.forEach(function (u) {
      var must = function (i) { return !!i.must; };
      var learn = u.items.filter(function (i) { return LEARN[i.kind]; }), reads = u.items.filter(function (i) { return READ[i.kind] && !must(i); }), musts = u.items.filter(must);
      var own = u.items.filter(function (i) { return (i.kind === 'build' || i.kind === 'challenge') && i.id.indexOf('task-') !== 0; }), bank = u.items.filter(function (i) { return i.id.indexOf('task-') === 0; });
      var tasks = S.style === 'hands' ? own.concat(bank) : S.style === 'theory' ? own : own.concat(bank.slice(0, 1));
      if (S.style === 'theory') { learn = reads.concat(learn); reads = []; }
      learn = musts.concat(learn);
      var all = learn.concat(reads, tasks), hrs = all.reduce(function (a, i) { return a + i.h; }, 0);
      var w0 = Math.floor(cum / budget) + 1; cum += hrs; var w1 = Math.max(w0, Math.ceil(cum / budget));
      out.push({ u: u, items: all, hrs: hrs, w0: w0, w1: w1 });
    });
    return { rows: out, hours: cum };
  }
  function compileView() {
    var t = track(); if (!t) return '<p class="v5-empty">Pick a field in the sidebar to compile a plan.</p>';
    var done = store.get(doneKey(), {}) || {};
    var C = compile(t), ids = [], weeks = C.rows.length ? C.rows[C.rows.length - 1].w1 : 0;
    C.rows.forEach(function (r) { r.items.forEach(function (i) { ids.push(i.id); }); });
    var n = ids.filter(function (i) { return done[i]; }).length;
    var lvDone = LV.map(function (l) { var xs = []; (t.units[l] || []).forEach(function (u) { u.items.forEach(function (i) { xs.push(i.id); }); }); return '<a href="#" data-cp="level" data-v="' + l + '" class="' + (S.level === l ? 'active' : '') + '">' + l + ' ' + xs.filter(function (i) { return done[i]; }).length + '/' + xs.length + '</a>'; }).join('');
    var h = '<div class="cpv-head"><div><h2>' + esc(t.name) + ' <span class="muted">· ' + S.level + '</span></h2><p>' + esc(t.intro) + '</p>' +
      '<p class="set"><b>' + C.rows.length + ' topics</b> · <b>' + Math.round(C.hours) + ' h</b> at ' + S.hours + ' h a week · about <b>' + weeks + ' week' + (weeks === 1 ? '' : 's') + '</b> · ' + S.style.replace('hands', 'hands-on').replace('theory', 'theory first') + '</p></div>' +
      '<div class="cpv-prog"><div class="n">' + n + '<small> / ' + ids.length + ' done</small></div><div class="bar"><i style="width:' + (ids.length ? Math.round(100 * n / ids.length) : 0) + '%"></i></div><div class="lv">' + lvDone + '</div></div></div>';
    if (!C.rows.length) return h + '<p class="v5-empty">Nothing at this level yet.</p>';
    h += '<div class="cp-head"><span>Topic</span><span>Do</span></div>';
    C.rows.forEach(function (r, i) {
      var u = r.u;
      h += '<section class="cp-unit' + (i % 2 ? ' alt' : '') + '"><div class="topic"><p class="sec">' + esc(u.section) + ' · week ' + (r.w0 === r.w1 ? r.w0 : r.w0 + '–' + r.w1) + '</p><h3>' + esc(u.title) + '</h3><p class="cp-desc">' + esc(u.desc) + '</p><p class="cp-hrs">' + Math.round(r.hrs) + ' h</p></div><div class="mat"><ul class="its">';
      r.items.forEach(function (it) {
        var title = it.href ? '<a href="' + esc(it.href) + '"' + (it.ext ? ' target="_blank" rel="noopener"' : '') + '>' + esc(it.title) + '</a>' : '<span class="plain">' + esc(it.title) + '</span>';
        h += '<li class="cp-it kind-' + it.kind + (it.must ? ' must' : '') + (isTask(it) ? ' task' : '') + (done[it.id] ? ' done' : '') + '" data-id="' + it.id + '"><label class="tick"><input type="checkbox"' + (done[it.id] ? ' checked' : '') + ' aria-label="Done"></label><span class="tag">' + (it.must ? 'Must read' : esc(KL[it.kind] || it.kind)) + '</span><span class="t">' + title + (it.by ? '<span class="by">' + esc(it.by) + '</span>' : '') + (it.note ? '<span class="note">' + esc(it.note) + '</span>' : '') + '</span><span class="hrs">' + it.h + ' h</span></li>';
      });
      h += '</ul></div></section>';
    });
    return h;
  }

  // ------------------------------------------------------------------- main
  function pic(it) {
    if (it.t === 'video') return '<img class="pic thumb" loading="lazy" src="' + esc(it.g) + '" alt="">';
    if (it.g) return '<img class="pic' + (it.gk === 'face' ? ' face' : '') + '" loading="lazy" src="' + esc(it.g) + '" alt="" onerror="this.outerHTML=\'<span class=&quot;pic mono' + (it.gk === 'face' ? ' face' : '') + '&quot;>' + esc(mono(it)) + '</span>\'">';
    return '<span class="pic mono' + (it.gk === 'face' ? ' face' : '') + '">' + esc(mono(it)) + '</span>';
  }
  function mono(it) { var w = (it.t === 'person' ? it.n : (it.by || it.n)).replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean); return ((w[0] || '?')[0] + (w[1] ? w[1][0] : '')).toUpperCase(); }
  function dur(sec) { if (!sec) return ''; var m = Math.round(sec / 60); return m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60 ? (m % 60) + 'm' : '') : m + ' min'; }
  function row(it) {
    var a = it.u ? '<a href="' + esc(it.u) + '"' + (it.e ? ' target="_blank" rel="noopener"' : '') + '>' + esc(it.n) + '</a>' : esc(it.n);
    var when = it.t === 'video' ? dur(it.l) + (it.y ? ' · ' + it.y : '') : it.y || (it.lv ? it.lv : '') || (it.m ? it.m : '');
    var sig = it.sl || (it.t === 'research' && it.r ? '<span class="soft">pick ' + it.r + '</span>' : '') || (it.r ? '<span class="soft">#' + it.r + '</span>' : '');
    return '<tr><td class="name"><div class="ent">' + pic(it) + '<div><div class="ttl">' + a + '<span class="tp">' + esc(D.types[it.t]) + '</span></div>' + (it.d ? '<div class="sub" title="' + esc(it.d) + '">' + esc(it.d) + '</div>' : '') + '</div></div></td>' +
      '<td class="f">' + it.f.map(function (f) { return '<a href="' + link({ f: f, n: 100 }) + '">' + esc(FIELD[f] ? FIELD[f].label : f) + '</a>'; }).join(', ') + '</td>' +
      '<td class="by" title="' + esc(it.by) + '">' + esc(it.by) + '</td>' +
      '<td class="kind">' + (it.k ? '<a class="tag" href="' + link({ k: it.k, n: 100 }) + '">' + esc(it.k) + '</a>' : '') + (it.tp ? ' <a class="tag topic" href="' + link({ tp: it.tp, n: 100 }) + '" title="Topic">' + esc(it.tp) + '</a>' : (it.kk && it.kk !== it.k ? ' <span class="muted">' + esc(it.kk) + '</span>' : '')) + '</td>' +
      '<td class="mono-cell">' + esc(when) + '</td>' +
      '<td class="sig">' + sig + '</td></tr>';
  }
  function tiles() {
    var h = '';
    TYPES.forEach(function (t) {
      var n = count('t', function (i) { return i.t === t; });
      h += '<a class="tile' + (S.t === t ? ' active' : '') + '" href="' + link({ t: S.t === t ? '' : t, n: 100, view: '' }) + '"><span class="k">' + TYPE_P[t] + '</span><b>' + fmt(n) + '</b><span class="s">' + TYPE_S[t] + '</span></a>';
    });
    $('#tiles').innerHTML = h;
  }
  function activeChips() {
    var xs = [];
    if (S.t) xs.push(['t', TYPE_P[S.t]]); if (S.f) xs.push(['f', FIELD[S.f].label]); if (S.k) xs.push(['k', S.k]); if (S.tp) xs.push(['tp', S.tp]); if (S.lv) xs.push(['lv', S.lv]); if (S.m) xs.push(['m', S.m]); if (S.pr) xs.push(['pr', S.pr]);
    return xs.map(function (x) { var o = { n: 100 }; o[x[0]] = ''; return '<a class="chip small" href="' + link(o) + '" title="Remove">' + esc(x[1]) + ' ×</a>'; }).join('');
  }
  function main() {
    var compiling = S.view === 'compile';
    document.body.classList.toggle('compiling', compiling);
    var rs = compiling ? [] : results();
    $('#count').textContent = compiling ? 'Compiled plan' : fmt(Math.min(rs.length, S.n)) + ' of ' + fmt(rs.length) + ' entries';
    $('#active').innerHTML = activeChips();
    $('#sort').innerHTML = compiling ? '<a href="' + link({ view: '' }) + '">← Back to results</a>' : 'Sort ' + SORTS.map(function (s) { return '<a class="' + (S.sort === s[0] ? 'active' : '') + '" href="' + link({ sort: s[0], n: 100 }) + '">' + s[1] + '</a>'; }).join('');
    if (compiling) { $('#results').innerHTML = compileView(); return; }
    if (!rs.length) { $('#results').innerHTML = '<p class="v5-empty">Nothing matches. Clear a filter or try another word.</p>'; return; }
    var h = '<div class="table-wrap"><table class="table"><thead><tr><th>Entry</th><th>Field</th><th>By</th><th>Kind</th><th>When</th><th class="num">Signal</th></tr></thead><tbody>';
    for (var i = 0; i < Math.min(rs.length, S.n); i++) h += row(rs[i]);
    h += '</tbody></table></div>' + (rs.length > S.n ? '<div class="more"><a class="pill-btn" href="' + link({ n: S.n + 100 }) + '">Show more</a></div>' : '');
    $('#results').innerHTML = h;
  }
  function head() {
    var f = S.f ? FIELD[S.f] : null;
    $('#h1').innerHTML = (S.view === 'compile' ? 'Compile' : S.t ? TYPE_P[S.t] : 'Search') + (f ? ' <span class="muted">·</span> ' + esc(f.name) : '');
    document.title = (S.q ? S.q + ' · ' : '') + (f ? f.name + ' · ' : '') + 'Search · Frontier Concepts';
    var inp = $('#q'); if (inp.value !== S.q) inp.value = S.q;
    $('#clear').hidden = !S.q; $('#clear').setAttribute('href', link({ q: '', n: 100 }));
  }
  function render() { S = parse(); head(); sidebar(); tiles(); main(); if (!/[#&]n=/.test(location.hash)) window.scrollTo(0, 0); }

  // ----------------------------------------------------------------- events
  var typing;
  $('#q').addEventListener('input', function (e) { clearTimeout(typing); var v = e.target.value; typing = setTimeout(function () { location.replace(link({ q: v.trim(), n: 100, view: '' })); }, 160); });
  $('#qf').addEventListener('submit', function (e) { e.preventDefault(); location.replace(link({ q: $('#q').value.trim(), n: 100, view: '' })); });
  document.addEventListener('click', function (e) {
    var cp = e.target.closest('[data-cp]');
    if (cp) {
      var what = cp.getAttribute('data-cp'), v = cp.getAttribute('data-v');
      if (what === 'go') { if (!S.f) { $('#side').scrollTop = 0; return; } location.hash = link({ view: 'compile' }); return; }
      if (what === 'hours') return;
      e.preventDefault();
      if (what === 'track') S.track = v; if (what === 'level') S.level = v; if (what === 'style') S.style = v;
      if (S.view === 'compile') { location.hash = link({}); } else { history.replaceState(null, '', link({})); sidebar(); }
      return;
    }
    if (e.target.closest('#fbtn')) { document.body.classList.toggle('side-open'); return; }
    var tick = e.target.closest('.cp-it .tick input');
    if (tick) {
      var li = tick.closest('.cp-it'), id = li.getAttribute('data-id'), done = store.get(doneKey(), {}) || {};
      if (tick.checked) done[id] = 1; else delete done[id];
      store.set(doneKey(), done); li.classList.toggle('done', tick.checked);
      var head2 = $('.cpv-head'); if (head2) { var all = document.querySelectorAll('.cp-it').length, n = document.querySelectorAll('.cp-it.done').length; head2.querySelector('.n').innerHTML = n + '<small> / ' + all + ' done</small>'; head2.querySelector('.bar i').style.width = (all ? Math.round(100 * n / all) : 0) + '%'; }
      return;
    }
    if (e.target.closest('.v5-side a.row') && window.innerWidth <= 900) document.body.classList.remove('side-open');
  });
  document.addEventListener('input', function (e) { if (e.target.getAttribute('data-cp') === 'hours') { S.hours = +e.target.value; var o = $('[data-hours-out]'); if (o) o.textContent = S.hours; } });
  document.addEventListener('change', function (e) { if (e.target.getAttribute('data-cp') === 'hours') { if (S.view === 'compile') location.hash = link({}); else history.replaceState(null, '', link({})); } });
  $('#theme-btn').addEventListener('click', function () { var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'; document.documentElement.setAttribute('data-theme', next); try { localStorage.setItem('fa-theme', next); } catch (e) {} });
  window.addEventListener('hashchange', render);
  $('#meta').innerHTML = D.fields.length + ' fields · ' + fmt(ITEMS.length) + ' entries · ' + D.stats.tracks + ' curricula, ' + D.stats.units + ' topics<br>updated ' + D.generated;
  render();
})();
