/* /plan/: one question. Pick a field and the plan appears; level and hours sit in one line under it,
   everything else (track, focus, style) is an adjustment inside the plan. State persists in
   localStorage (fc-plan-main) and in the hash (#f=ai&track=ai&level=beginner&hours=6&style=balanced&focus=...). */
(function () {
  'use strict';
  var P = window.FC_PLAN_DATA; if (!P || !window.FC_PLAN) return;
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var LV = FC_PLAN.LV, KEY = 'fc-plan-main';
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
      return '<a href="#" class="chip' + (S.f === f.slug ? ' active' : '') + '" data-f="' + f.slug + '">' + esc(f.label) + (pr && pr.done ? '<small>' + pr.done + '/' + pr.total + '</small>' : '') + '</a>';
    }).join('');
    $('#levels').innerHTML = LV.map(function (l) { return '<a href="#" class="chip' + (S.level === l ? ' active' : '') + '" data-level="' + l + '">' + l + '</a>'; }).join('');
    $('#hours-out').textContent = S.hours;
    document.body.classList.toggle('has-plan', !!S.f);
  }
  // the level quiz: four questions for the picked field; the answer sets level and style
  var QA = [];
  function quiz() {
    var box = $('#quiz'), Qz = window.FC_QUIZ, qs = Qz && Qz.Q[S.f];
    if (!qs) { box.hidden = true; return; }
    var r = Qz.result(S.f, QA), f = FIELD[S.f];
    box.innerHTML = '<div class="qh"><h2>Where are you in ' + esc(f.label) + '?</h2><a href="#" data-quiz-close>Close</a></div>' +
      '<p class="note">Four questions. The answers pick a level and a style for the plan; change either afterwards.</p>' +
      qs.map(function (q, i) {
        return '<div class="q"><p><small>' + (i + 1) + ' / 4</small>' + esc(q.q) + '</p><div class="opts">' + q.a.map(function (a, j) {
          return '<a href="#" class="chip small' + (QA[i] === j ? ' active' : '') + '" data-qa="' + i + ':' + j + '">' + esc(a[0]) + '</a>';
        }).join('') + '</div></div>';
      }).join('') +
      '<div class="res">' + (r.done ? '<p>Your answers put you at <b>' + r.level + '</b>' + (r.style !== 'balanced' ? ', ' + (r.style === 'theory' ? 'theory first' : 'hands-on') : '') + '.</p>' : '<p class="hint">Answer all four to see a level.</p>') +
      '<a href="#" class="go" data-quiz-go' + (r.done ? '' : ' aria-disabled="true"') + '>Use this plan</a></div>';
    box.hidden = false;
  }
  // track, focus and style live inside the plan, as one row of adjustments
  function adjust(t) {
    var ts = tracksFor(S.f), fs = S.level !== 'beginner' ? FC_PLAN.subs(t, S.level) : [], h = '';
    if (ts.length > 1) h += '<span class="grp"><span class="lab">Track</span>' + ts.map(function (x) { return '<a href="#" class="chip small ' + (S.track === x.slug ? 'active' : '') + '" data-track="' + x.slug + '">' + esc(x.name) + '</a>'; }).join('') + '</span>';
    if (fs.length > 1) h += '<span class="grp"><span class="lab">Focus</span><a href="#" class="chip small ' + (S.focus ? '' : 'active') + '" data-focus="">All</a>' + fs.map(function (x) { return '<a href="#" class="chip small ' + (S.focus === x.slug ? 'active' : '') + '" data-focus="' + x.slug + '">' + esc(x.name) + '</a>'; }).join('') + '</span>';
    h += '<span class="grp"><span class="lab">Style</span>' + [['balanced', 'Balanced'], ['theory', 'Theory first'], ['hands', 'Hands-on']].map(function (x) { return '<a href="#" class="chip small ' + (S.style === x[0] ? 'active' : '') + '" data-style="' + x[0] + '">' + x[1] + '</a>'; }).join('') + '</span>';
    return '<div class="plan-adjust">' + h + '<a class="open-search" href="/search/#f=' + t.field + '&view=compile">Open in search →</a></div>';
  }
  function plan(scroll) {
    var t = track();
    if (!t) { $('#plan').innerHTML = ''; ask(); save(); return; }
    $('#plan').innerHTML = adjust(t) + FC_PLAN.view(t, S, { search: '/search/' });
    ask(); save();
    if (scroll) $('#plan').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  document.addEventListener('click', function (e) {
    if (FC_PLAN.more(e)) return;
    if (e.target.closest('[data-quiz]')) { e.preventDefault(); if (!S.f) { S.f = P.fields[0].slug; S.track = ''; S.focus = ''; plan(false); } QA = []; quiz(); $('#quiz').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (e.target.closest('[data-quiz-close]')) { e.preventDefault(); $('#quiz').hidden = true; return; }
    var qa = e.target.closest('[data-qa]');
    if (qa) { e.preventDefault(); var ij = qa.getAttribute('data-qa').split(':'); QA[+ij[0]] = +ij[1]; quiz(); return; }
    if (e.target.closest('[data-quiz-go]')) {
      e.preventDefault(); var r = window.FC_QUIZ.result(S.f, QA); if (!r || !r.done) return;
      S.level = r.level; S.style = r.style; S.focus = ''; $('#quiz').hidden = true; plan(true); return;
    }
    var a = e.target.closest('[data-f],[data-track],[data-level],[data-style],[data-focus],[data-cp="level"]');
    if (a) {
      e.preventDefault();
      var first = !S.f;
      if (a.hasAttribute('data-f')) { var f = a.getAttribute('data-f'); if (S.f !== f) { S.f = f; S.track = ''; S.focus = ''; if (!$('#quiz').hidden) { QA = []; quiz(); } } }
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
  var tq = $('#topq'); if (tq) tq.addEventListener('submit', function (e) { e.preventDefault(); var q = $('#topq-in').value.trim(); location.href = '/search/' + (q ? '#q=' + encodeURIComponent(q) : ''); });
  ask();
  if (S.f) plan(false); // a returning visitor lands on their plan
})();
