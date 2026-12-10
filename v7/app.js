/* /v7/: one field at a time. Field tabs, then rows of tags (type, topic, level, kind) that narrow a single table.
   State in the hash: #f=ai&t=research&sf=deep-learning&lv=beginner&k=Paper&sort=rank&n=100 */
(function () {
  'use strict';
  var D = window.FC_V5; if (!D) return;
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var fmt = function (n) { return Number(n).toLocaleString('en-US'); };
  var FIELD = {}; D.fields.forEach(function (f) { FIELD[f.slug] = f; });
  var TYPES = ['research', 'course', 'program', 'person', 'explainer', 'video'];
  var TYPE_P = { video: 'Videos', course: 'Courses', program: 'Programs', research: 'Papers', explainer: 'Explainers', person: 'People' };
  var LV = ['beginner', 'intermediate', 'advanced'];
  var SORTS = [['rank', 'Rank'], ['az', 'A to Z'], ['newest', 'Newest']];
  var ITEMS = D.items;
  var SF = {}; D.tracks.forEach(function (t) { (t.subfields || []).forEach(function (s) { SF[s.slug] = s.name; }); });

  ITEMS.forEach(function (it, i) {
    it.i = i;
    if (it.t === 'video') { it.u = '/videos/#/w/' + it.v; it.g = 'https://i.ytimg.com/vi/' + it.v + '/default.jpg'; }
    var lv = (it.lv || '').toLowerCase(); it.lg = LV.filter(function (l) { return lv.indexOf(l) >= 0; });
    if (lv.indexOf(' to ') > 0) { var a = LV.indexOf(it.lg[0]), b = LV.indexOf(it.lg[it.lg.length - 1]); it.lg = LV.slice(a, b + 1); }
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

  function parse() {
    var s = { f: 'ai', t: '', sf: '', lv: '', k: '', sort: 'rank', n: 100 };
    (location.hash || '').replace(/^#/, '').split('&').forEach(function (kv) { if (!kv) return; var p = kv.split('='), k = decodeURIComponent(p[0]), v = decodeURIComponent((p[1] || '').replace(/\+/g, ' ')); if (k in s) s[k] = k === 'n' ? +v || 100 : v; });
    if (!FIELD[s.f]) s.f = 'ai';
    return s;
  }
  function link(ch) {
    var s = Object.assign({}, S, ch), parts = [];
    ['f', 't', 'sf', 'lv', 'k'].forEach(function (k) { if (s[k]) parts.push(k + '=' + encodeURIComponent(s[k])); });
    if (s.sort !== 'rank') parts.push('sort=' + s.sort);
    if (s.n !== 100) parts.push('n=' + s.n);
    return '#' + parts.join('&');
  }
  var S = parse();
  function pass(it, skip) {
    if (it.f.indexOf(S.f) < 0) return false;
    if (skip !== 't' && S.t && it.t !== S.t) return false;
    if (skip !== 'sf' && S.sf && it.sf !== S.sf) return false;
    if (skip !== 'lv' && S.lv && it.lg.indexOf(S.lv) < 0) return false;
    if (skip !== 'k' && S.k && it.k !== S.k) return false;
    return true;
  }
  function count(skip, test) { var n = 0; for (var i = 0; i < ITEMS.length; i++) if (pass(ITEMS[i], skip) && test(ITEMS[i])) n++; return n; }
  function results() {
    var out = ITEMS.filter(function (it) { return pass(it); });
    out.sort(function (a, b) {
      if (S.sort === 'az') return a.n.localeCompare(b.n);
      if (S.sort === 'newest') return ((b.y || '0') > (a.y || '0') ? 1 : (b.y || '0') < (a.y || '0') ? -1 : 0) || a.p - b.p;
      return a.p - b.p;
    });
    return out;
  }

  // ------------------------------------------------------------------ render
  function tabs() {
    $('#tabs').innerHTML = D.fields.map(function (f) { return '<a class="' + (S.f === f.slug ? 'active' : '') + '" href="' + link({ f: f.slug, t: '', sf: '', lv: '', k: '', n: 100 }) + '">' + esc(f.label === 'AI' ? 'AI' : f.name) + '</a>'; }).join('');
  }
  function row(label, key, opts) {
    var h = '<div class="frow"><span class="lab">' + label + '</span><div class="tags">';
    opts.forEach(function (o) { var p = { n: 100 }; p[key] = S[key] === o.v ? '' : o.v; h += '<a class="tg' + (S[key] === o.v ? ' on' : '') + (o.n ? '' : ' off') + '" href="' + link(p) + '">' + esc(o.l) + (o.n != null ? ' <span>' + fmt(o.n) + '</span>' : '') + '</a>'; });
    return h + '</div></div>';
  }
  function filters() {
    var h = row('Type', 't', TYPES.map(function (t) { return { v: t, l: TYPE_P[t], n: count('t', function (i) { return i.t === t; }) }; }).filter(function (o) { return o.n; }));
    var subs = {}; ITEMS.forEach(function (i) { if (i.sf && pass(i, 'sf')) subs[i.sf] = (subs[i.sf] || 0) + 1; });
    var topics = Object.keys(subs).map(function (s) { return { v: s, l: SF[s] || s, n: subs[s] }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 14);
    if (topics.length) h += row('Topic', 'sf', topics);
    var lv = LV.map(function (l) { return { v: l, l: l[0].toUpperCase() + l.slice(1), n: count('lv', function (i) { return i.lg.indexOf(l) >= 0; }) }; }).filter(function (o) { return o.n; });
    if (lv.length) h += row('Level', 'lv', lv);
    var kinds = {}; ITEMS.forEach(function (i) { if (i.k && pass(i, 'k')) kinds[i.k] = (kinds[i.k] || 0) + 1; });
    var ks = Object.keys(kinds).map(function (k) { return { v: k, l: k, n: kinds[k] }; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 12);
    if (ks.length > 1) h += row('Kind', 'k', ks);
    $('#filters').innerHTML = h;
  }
  function pic(it) {
    var m = function () { var w = (it.t === 'person' ? it.n : (it.by || it.n)).replace(/[^A-Za-z0-9 ]/g, '').split(/\s+/).filter(Boolean); return ((w[0] || '?')[0] + (w[1] ? w[1][0] : '')).toUpperCase(); };
    if (it.t === 'video') return '<img class="ic thumb" loading="lazy" src="' + esc(it.g) + '" alt="">';
    if (it.g) return '<img class="ic' + (it.gk === 'face' ? ' face' : ' logo') + '" loading="lazy" src="' + esc(it.g) + '" alt="" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{className:\'ic mono\',textContent:\'' + m() + '\'}))">';
    return '<span class="ic mono' + (it.gk === 'face' ? ' face' : '') + '">' + esc(m()) + '</span>';
  }
  function dur(sec) { if (!sec) return ''; var mm = Math.round(sec / 60); return mm >= 60 ? Math.floor(mm / 60) + 'h ' + (mm % 60 ? (mm % 60) + 'm' : '') : mm + ' min'; }
  function tr(it) {
    var a = it.u ? '<a href="' + esc(it.u) + '"' + (it.e ? ' target="_blank" rel="noopener"' : '') + '>' + esc(it.n) + '</a>' : esc(it.n);
    var when = it.t === 'video' ? dur(it.l) + (it.y ? ' · ' + it.y : '') : it.y || '';
    var sig = it.sl || (it.r ? '#' + it.r : '');
    return '<tr>' +
      '<td class="who"><span class="e">' + pic(it) + a + '</span></td>' +
      '<td class="tp"><a class="tg sm' + (S.t === it.t ? ' on' : '') + '" href="' + link({ t: it.t, n: 100 }) + '">' + esc(TYPE_P[it.t].replace(/s$/, '').replace('Peopl', 'Person')) + '</a>' + (it.sf ? ' <a class="tg sm' + (S.sf === it.sf ? ' on' : '') + '" href="' + link({ sf: it.sf, n: 100 }) + '">' + esc(SF[it.sf] || it.sf) + '</a>' : '') + '</td>' +
      '<td class="by" title="' + esc(it.by) + '">' + esc(it.by) + '</td>' +
      '<td class="about" title="' + esc(it.d) + '">' + esc(it.d) + '</td>' +
      '<td class="lv">' + esc(it.lv || '') + (it.lv && when ? ' · ' : '') + esc(when) + '</td>' +
      '<td class="sig">' + sig + '</td></tr>';
  }
  function main() {
    var rs = results();
    var active = ['t', 'sf', 'lv', 'k'].some(function (k) { return S[k]; });
    $('#count').innerHTML = (active ? '<a href="' + link({ t: '', sf: '', lv: '', k: '', n: 100 }) + '">Clear all</a> · ' : '') + (S.sort !== 'rank' ? '<a href="' + link({ sort: 'rank' }) + '">Reset sort</a> · ' : '') + fmt(Math.min(rs.length, S.n)) + ' of ' + fmt(rs.length) + ' shown';
    $('#sort').innerHTML = 'Sort ' + SORTS.map(function (s) { return '<a class="' + (S.sort === s[0] ? 'active' : '') + '" href="' + link({ sort: s[0], n: 100 }) + '">' + s[1] + '</a>'; }).join('');
    if (!rs.length) { $('#results').innerHTML = '<p class="v5-empty">Nothing matches. Clear a tag.</p>'; return; }
    var h = '<div class="table-wrap"><table class="v7-table"><thead><tr><th>Entry</th><th>Type · Topic</th><th>By</th><th>About</th><th>Level · When</th><th class="sig">Signal</th></tr></thead><tbody>';
    for (var i = 0; i < Math.min(rs.length, S.n); i++) h += tr(rs[i]);
    h += '</tbody></table></div>' + (rs.length > S.n ? '<div class="more"><a class="pill-btn" href="' + link({ n: S.n + 100 }) + '">Show more</a></div>' : '');
    $('#results').innerHTML = h;
  }
  function render() { S = parse(); tabs(); filters(); main(); document.title = FIELD[S.f].name + ' · Frontier Concepts'; if (!/[#&]n=/.test(location.hash)) window.scrollTo(0, 0); }
  window.addEventListener('hashchange', render);
  render();
})();
