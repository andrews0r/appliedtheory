/* /v5/ home: the compiler as the front door. Field, level, hours, style; the plan renders below.
   State persists in localStorage (fc-v5-home) and in the hash (#f=ai&track=ai&level=beginner&hours=6&style=balanced). */
(function () {
  'use strict';
  var P = window.FC_V5P, H = window.FC_HOME, V = window.FC_V5H; if (!P || !window.FC_PLAN) return;
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var fmt = function (n) { return Number(n).toLocaleString('en-US'); };
  var LV = FC_PLAN.LV, KEY = 'fc-v5-home';
  var FIELD = {}; P.fields.forEach(function (f) { FIELD[f.slug] = f; });
  var KW = {}; (H ? H.fields : []).forEach(function (f) { KW[f.slug] = f.keywords || ''; });
  var S = { f: '', track: '', level: 'beginner', hours: 6, style: 'balanced', focus: '' }, compiled = false;
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  (location.hash || '').replace(/^#/, '').split('&').forEach(function (kv) { var p = kv.split('='); if (!p[0]) return; var k = decodeURIComponent(p[0]), v = decodeURIComponent(p[1] || ''); if (k === 'hours') S.hours = +v || S.hours; else if (k in S) S[k] = v; });
  if (S.f && !FIELD[S.f]) S.f = '';
  var tracksFor = function (f) { return P.tracks.filter(function (t) { return t.field === f; }); };
  function track() { var ts = tracksFor(S.f); if (!ts.length) return null; var t = ts.filter(function (x) { return x.slug === S.track; })[0]; if (!t) { t = ts[0]; S.track = t.slug; } return t; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} var h = []; if (S.f) h.push('f=' + S.f); var ts = tracksFor(S.f); if (ts.length > 1 && S.track !== ts[0].slug) h.push('track=' + S.track); if (S.level !== 'beginner') h.push('level=' + S.level); if (S.hours !== 6) h.push('hours=' + S.hours); if (S.style !== 'balanced') h.push('style=' + S.style); if (S.focus && S.level !== 'beginner') h.push('focus=' + S.focus); history.replaceState(null, '', h.length ? '#' + h.join('&') : location.pathname); }

  function chooser() {
    $('#fields').innerHTML = P.fields.map(function (f) {
      var t = tracksFor(f.slug)[0], pr = t ? FC_PLAN.progress(t) : null;
      return '<a href="#" class="' + (S.f === f.slug ? 'sel' : '') + '" data-f="' + f.slug + '"><b>' + esc(f.label) + '</b><span>' + esc(KW[f.slug] || f.name) + '</span>' + (pr && pr.done ? '<span class="n">' + pr.done + ' of ' + pr.total + ' done</span>' : '<span class="n">' + esc(f.name) + '</span>') + '</a>';
    }).join('');
    var ts = tracksFor(S.f);
    $('#tracks').hidden = ts.length < 2;
    $('#tracks').innerHTML = ts.length > 1 ? '<span class="lab">Track</span>' + ts.map(function (t) { return '<a href="#" class="chip small ' + (S.track === t.slug ? 'active' : '') + '" data-track="' + t.slug + '">' + esc(t.name) + '</a>'; }).join('') : '';
    $('#ch-field').textContent = S.f ? FIELD[S.f].name : 'Pick one';
    $('#levels').innerHTML = LV.map(function (l) { return '<a href="#" class="chip small ' + (S.level === l ? 'active' : '') + '" data-level="' + l + '">' + l + '</a>'; }).join('');
    var t0 = track(), fs = t0 && S.level !== 'beginner' ? FC_PLAN.subs(t0, S.level) : [];
    $('#focus-row').hidden = fs.length < 2;
    $('#focus').innerHTML = fs.length > 1 ? '<a href="#" class="chip small ' + (S.focus ? '' : 'active') + '" data-focus="">All topics</a>' + fs.map(function (x) { return '<a href="#" class="chip small ' + (S.focus === x.slug ? 'active' : '') + '" data-focus="' + x.slug + '">' + esc(x.name) + '</a>'; }).join('') : '';
    $('#styles').innerHTML = [['balanced', 'Balanced'], ['theory', 'Theory first'], ['hands', 'Hands-on']].map(function (x) { return '<a href="#" class="chip small ' + (S.style === x[0] ? 'active' : '') + '" data-style="' + x[0] + '">' + x[1] + '</a>'; }).join('');
    $('#hours').value = S.hours; $('#hours-out').textContent = S.hours;
    $('#go').textContent = compiled ? 'Recompile' : 'Compile my plan';
    $('#go').classList.toggle('ghost', compiled && !dirty);
    $('#hint').textContent = S.f ? (compiled ? (dirty ? 'Settings changed' : '') : '') : 'Pick a field first';
  }
  var dirty = false;
  function plan() {
    var t = track(); if (!t) { $('#plan').innerHTML = ''; compiled = false; chooser(); return; }
    $('#plan').innerHTML = '<div class="plan-h"><span>Your plan</span><span><a href="/v5/search/#f=' + t.field + '&view=compile">Open in search →</a></span></div>' + FC_PLAN.view(t, S, { search: '/v5/search/' });
    compiled = true; dirty = false; save(); chooser();
  }
  function tiles() {
    if (!V) return;
    var T = [['video', 'Videos', 'lectures and talks'], ['course', 'Courses', 'courses and self-study'], ['program', 'Programs', 'degrees, fellowships, labs'], ['research', 'Research', 'papers and books'], ['explainer', 'Explainers', 'interactive'], ['person', 'People', 'to follow']];
    $('#tiles').innerHTML = T.map(function (t) { return '<a class="tile" href="/v5/search/#t=' + t[0] + (S.f ? '&f=' + S.f : '') + '"><span class="k">' + t[1] + '</span><b>' + fmt(V.counts[t[0]] || 0) + '</b><span class="s">' + t[2] + '</span></a>'; }).join('');
    $('#updated').textContent = fmt(V.total) + ' entries · updated ' + V.generated;
    $('#nav-n').textContent = fmt(V.total);
  }

  document.addEventListener('click', function (e) {
    if (FC_PLAN.more(e)) return;
    var a = e.target.closest('[data-f],[data-track],[data-level],[data-style],[data-focus]');
    if (a) {
      e.preventDefault();
      if (a.hasAttribute('data-f')) { var f = a.getAttribute('data-f'); if (S.f !== f) { S.f = f; S.track = ''; } }
      if (a.hasAttribute('data-track')) S.track = a.getAttribute('data-track');
      if (a.hasAttribute('data-level')) S.level = a.getAttribute('data-level');
      if (a.hasAttribute('data-style')) S.style = a.getAttribute('data-style');
      if (a.hasAttribute('data-focus')) { S.focus = a.getAttribute('data-focus'); save(); chooser(); plan(); return; }
      if (a.hasAttribute('data-cp')) { plan(); return; } // level links inside the plan head recompile at once
      dirty = compiled; save(); chooser(); tiles();
      if (a.hasAttribute('data-f')) plan(); // a field click is the one choice that always compiles at once
      return;
    }
    var cp = e.target.closest('[data-cp="level"]');
    if (cp) { e.preventDefault(); S.level = cp.getAttribute('data-v'); plan(); return; }
    if (e.target.closest('#go')) { if (!S.f) { $('#fields').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; } plan(); $('#plan').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    FC_PLAN.tick(e, track());
  });
  $('#hours').addEventListener('input', function (e) { S.hours = +e.target.value; $('#hours-out').textContent = S.hours; });
  $('#hours').addEventListener('change', function () { dirty = compiled; save(); chooser(); });
  $('#topq').addEventListener('submit', function (e) { e.preventDefault(); var q = $('#topq-in').value.trim(); location.href = '/v5/search/' + (q ? '#q=' + encodeURIComponent(q) : ''); });

  chooser(); tiles();
  if (S.f) plan(); // a returning visitor lands on their plan
})();
