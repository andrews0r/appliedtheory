/* /v5/ home: one question. Pick a field and the plan appears; level and hours sit in one line under it,
   everything else (track, focus, style) is an adjustment inside the plan. State persists in
   localStorage (fc-v5-home) and in the hash (#f=ai&track=ai&level=beginner&hours=6&style=balanced&focus=...). */
(function () {
  'use strict';
  var P = window.FC_V5P, V = window.FC_V5H; if (!P || !window.FC_PLAN) return;
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var LV = FC_PLAN.LV, KEY = 'fc-v5-home';
  var FIELD = {}; P.fields.forEach(function (f) { FIELD[f.slug] = f; });
  var S = { f: '', track: '', level: 'beginner', hours: 6, style: 'balanced', focus: '' };
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  (location.hash || '').replace(/^#/, '').split('&').forEach(function (kv) { var p = kv.split('='); if (!p[0]) return; var k = decodeURIComponent(p[0]), v = decodeURIComponent(p[1] || ''); if (k === 'hours') S.hours = +v || S.hours; else if (k in S) S[k] = v; });
  if (S.f && !FIELD[S.f]) S.f = '';
  S.hours = Math.max(2, Math.min(20, +S.hours || 6));
  var tracksFor = function (f) { return P.tracks.filter(function (t) { return t.field === f; }); };
  function track() { var ts = tracksFor(S.f); if (!ts.length) return null; var t = ts.filter(function (x) { return x.slug === S.track; })[0]; if (!t) { t = ts[0]; S.track = t.slug; } return t; }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
    var h = []; if (S.f) h.push('f=' + S.f); var ts = tracksFor(S.f); if (ts.length > 1 && S.track !== ts[0].slug) h.push('track=' + S.track);
    if (S.level !== 'beginner') h.push('level=' + S.level); if (S.hours !== 6) h.push('hours=' + S.hours); if (S.style !== 'balanced') h.push('style=' + S.style); if (S.focus && S.level !== 'beginner') h.push('focus=' + S.focus);
    history.replaceState(null, '', h.length ? '#' + h.join('&') : location.pathname);
  }
  function ask() {
    $('#fields').innerHTML = P.fields.map(function (f) {
      var t = tracksFor(f.slug)[0], pr = t ? FC_PLAN.progress(t) : null;
      return '<a href="#" role="listitem" class="' + (S.f === f.slug ? 'sel' : '') + '" data-f="' + f.slug + '">' + esc(f.label) + (pr && pr.done ? '<small>' + pr.done + '/' + pr.total + '</small>' : '') + '</a>';
    }).join('');
    $('#levels').innerHTML = LV.map(function (l) { return '<a href="#" class="' + (S.level === l ? 'on' : '') + '" data-level="' + l + '">' + l + '</a>'; }).join('');
    $('#hours-out').textContent = S.hours;
    document.body.classList.toggle('has-plan', !!S.f);
  }
  // track, focus and style live inside the plan, as one row of adjustments
  function adjust(t) {
    var ts = tracksFor(S.f), fs = S.level !== 'beginner' ? FC_PLAN.subs(t, S.level) : [], h = '';
    if (ts.length > 1) h += '<span class="grp"><span class="lab">Track</span>' + ts.map(function (x) { return '<a href="#" class="chip small ' + (S.track === x.slug ? 'active' : '') + '" data-track="' + x.slug + '">' + esc(x.name) + '</a>'; }).join('') + '</span>';
    if (fs.length > 1) h += '<span class="grp"><span class="lab">Focus</span><a href="#" class="chip small ' + (S.focus ? '' : 'active') + '" data-focus="">All</a>' + fs.map(function (x) { return '<a href="#" class="chip small ' + (S.focus === x.slug ? 'active' : '') + '" data-focus="' + x.slug + '">' + esc(x.name) + '</a>'; }).join('') + '</span>';
    h += '<span class="grp"><span class="lab">Style</span>' + [['balanced', 'Balanced'], ['theory', 'Theory first'], ['hands', 'Hands-on']].map(function (x) { return '<a href="#" class="chip small ' + (S.style === x[0] ? 'active' : '') + '" data-style="' + x[0] + '">' + x[1] + '</a>'; }).join('') + '</span>';
    return '<div class="plan-adjust">' + h + '<a class="open-search" href="/v5/search/#f=' + t.field + '&view=compile">Open in search →</a></div>';
  }
  function plan(scroll) {
    var t = track();
    if (!t) { $('#plan').innerHTML = ''; ask(); save(); return; }
    $('#plan').innerHTML = adjust(t) + FC_PLAN.view(t, S, { search: '/v5/search/' });
    ask(); save();
    if (scroll) $('#plan').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  document.addEventListener('click', function (e) {
    if (FC_PLAN.more(e)) return;
    var a = e.target.closest('[data-f],[data-track],[data-level],[data-style],[data-focus],[data-cp="level"]');
    if (a) {
      e.preventDefault();
      var first = !S.f;
      if (a.hasAttribute('data-f')) { var f = a.getAttribute('data-f'); if (S.f !== f) { S.f = f; S.track = ''; S.focus = ''; } }
      if (a.hasAttribute('data-track')) S.track = a.getAttribute('data-track');
      if (a.hasAttribute('data-level')) { S.level = a.getAttribute('data-level'); S.focus = ''; }
      if (a.getAttribute('data-cp') === 'level') { S.level = a.getAttribute('data-v'); S.focus = ''; }
      if (a.hasAttribute('data-style')) S.style = a.getAttribute('data-style');
      if (a.hasAttribute('data-focus')) S.focus = a.getAttribute('data-focus');
      plan(first && a.hasAttribute('data-f'));
      return;
    }
    if (e.target.closest('#h-dn') || e.target.closest('#h-up')) { S.hours = Math.max(2, Math.min(20, S.hours + (e.target.closest('#h-up') ? 1 : -1))); plan(false); return; }
    FC_PLAN.tick(e, track());
  });
  $('#topq').addEventListener('submit', function (e) { e.preventDefault(); var q = $('#topq-in').value.trim(); location.href = '/v5/search/' + (q ? '#q=' + encodeURIComponent(q) : ''); });
  if (V) $('#nav-n').textContent = Number(V.total).toLocaleString('en-US');
  ask();
  if (S.f) plan(false); // a returning visitor lands on their plan
})();
