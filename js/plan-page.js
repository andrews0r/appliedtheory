/* /plan/: five questions, then the plan. Step 1 picks the field, steps 2-5 are the level quiz
   (js/plan-quiz.js); the result step shows the level, the style and the hours, and a button that
   compiles the plan. Track and focus stay as adjustments inside the plan. State persists in
   localStorage (fc-plan-main); a hash with f= opens a plan directly (shared links). */
(function () {
  'use strict';
  var P = window.FC_PLAN_DATA, Qz = window.FC_QUIZ; if (!P || !window.FC_PLAN || !Qz) return;
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var LV = FC_PLAN.LV, KEY = 'fc-plan-main', STEPS = 5;
  var FIELD = {}; P.fields.forEach(function (f) { FIELD[f.slug] = f; });
  var S = { f: '', track: '', level: 'beginner', hours: 6, style: 'balanced', focus: '' };
  try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  var fromHash = false;
  (location.hash || '').replace(/^#/, '').split('&').forEach(function (kv) { var p = kv.split('='); if (!p[0]) return; var k = decodeURIComponent(p[0]), v = decodeURIComponent(p[1] || ''); if (k === 'hours') S.hours = +v || S.hours; else if (k in S) { S[k] = v; if (k === 'f') fromHash = true; } });
  if (S.f && !FIELD[S.f]) { S.f = ''; fromHash = false; }
  S.hours = Math.max(2, Math.min(20, +S.hours || 6));
  var step = 0, QA = [], shown = false; // step 0: field; 1-4: the quiz; 5: the result
  var tracksFor = function (f) { return P.tracks.filter(function (t) { return t.field === f; }); };
  function track() { var ts = tracksFor(S.f); if (!ts.length) return null; var t = ts.filter(function (x) { return x.slug === S.track; })[0]; if (!t) { t = ts[0]; S.track = t.slug; } return t; }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
    var h = []; if (shown && S.f) { h.push('f=' + S.f); var ts = tracksFor(S.f); if (ts.length > 1 && S.track !== ts[0].slug) h.push('track=' + S.track);
      if (S.level !== 'beginner') h.push('level=' + S.level); if (S.hours !== 6) h.push('hours=' + S.hours); if (S.style !== 'balanced') h.push('style=' + S.style); if (S.focus && S.level !== 'beginner') h.push('focus=' + S.focus); }
    history.replaceState(null, '', h.length ? '#' + h.join('&') : location.pathname);
  }
  var LVX = { beginner: 'The plan starts from the fundamentals and builds up.', intermediate: 'The plan skips the introductions and goes to the methods and the papers.', advanced: 'The plan is the recent papers and the open problems, with projects to match.' };
  var STX = { balanced: 'Balanced', theory: 'Theory first', hands: 'Hands-on' };
  function stepper() { return '<span class="stepper"><button type="button" id="h-dn" aria-label="Fewer hours">−</button><b id="hours-out">' + S.hours + '</b><button type="button" id="h-up" aria-label="More hours">+</button></span>'; }
  function head(n, right) {
    var dots = ''; for (var i = 0; i < STEPS; i++) dots += '<i class="' + (i < n ? 'on' : '') + '"></i>';
    return '<p class="eyebrow"><span>' + (n < STEPS ? 'Question ' + (n + 1) + ' of ' + STEPS : 'Your level') + (S.f && n > 0 ? ' · <b>' + esc(FIELD[S.f].label) + '</b>' : '') + '</span>' + (right || '') + '</p><div class="dots">' + dots + '</div>';
  }
  function steps() {
    var box = $('#steps'), h = '';
    document.body.classList.toggle('has-plan', shown);
    if (shown) { box.hidden = true; return; }
    box.hidden = false;
    if (step === 0) {
      h = head(0) + '<h2>Which field?</h2><div class="opts">' + P.fields.map(function (f) {
        var t = tracksFor(f.slug)[0], pr = t ? FC_PLAN.progress(t) : null;
        return '<a href="#" class="chip' + (S.f === f.slug ? ' active' : '') + '" data-f="' + f.slug + '">' + esc(f.label) + (pr && pr.done ? ' <small>' + pr.done + '/' + pr.total + '</small>' : '') + '</a>';
      }).join('') + '</div>';
    } else if (step < STEPS) {
      var q = Qz.Q[S.f][step - 1], i = step - 1;
      h = head(step, '<a href="#" data-back>‹ Back</a>') + '<h2>' + esc(q.q) + '</h2><div class="opts">' + q.a.map(function (a, j) {
        return '<a href="#" class="chip' + (QA[i] === j ? ' active' : '') + '" data-qa="' + i + ':' + j + '">' + esc(a[0]) + '</a>';
      }).join('') + '</div>' + (step === 1 ? '<p class="foot"><a class="alt" href="#" data-skip>I know my level, skip the questions →</a></p>' : '');
    } else {
      h = head(STEPS, '<a href="#" data-back>‹ Back</a>') + '<div class="res"><h2>' + esc(FIELD[S.f].name) + ' at <b>' + S.level + '</b></h2><p class="why">' + LVX[S.level] + ' Change anything here, then open the plan.</p>' +
        '<div class="rrow"><span class="lab">Level</span><span class="chips">' + LV.map(function (l) { return '<a href="#" class="chip' + (S.level === l ? ' active' : '') + '" data-level="' + l + '">' + l + '</a>'; }).join('') + '</span></div>' +
        '<div class="rrow"><span class="lab">Style</span><span class="chips">' + Object.keys(STX).map(function (k) { return '<a href="#" class="chip' + (S.style === k ? ' active' : '') + '" data-style="' + k + '">' + STX[k] + '</a>'; }).join('') + '</span></div>' +
        '<div class="rrow"><span class="lab">Hours a week</span><span>' + stepper() + '</span></div>' +
        '<p class="foot"><a class="go" href="#" data-go>Open my plan →</a><a href="#" data-restart>Start over</a></p></div>';
    }
    box.innerHTML = h;
  }
  // track, focus and style live inside the plan, as one row of adjustments
  function adjust(t) {
    var ts = tracksFor(S.f), fs = S.level !== 'beginner' ? FC_PLAN.subs(t, S.level) : [], h = '';
    if (ts.length > 1) h += '<span class="grp"><span class="lab">Track</span>' + ts.map(function (x) { return '<a href="#" class="chip small ' + (S.track === x.slug ? 'active' : '') + '" data-track="' + x.slug + '">' + esc(x.name) + '</a>'; }).join('') + '</span>';
    if (fs.length > 1) h += '<span class="grp"><span class="lab">Focus</span><a href="#" class="chip small ' + (S.focus ? '' : 'active') + '" data-focus="">All</a>' + fs.map(function (x) { return '<a href="#" class="chip small ' + (S.focus === x.slug ? 'active' : '') + '" data-focus="' + x.slug + '">' + esc(x.name) + '</a>'; }).join('') + '</span>';
    h += '<span class="grp"><span class="lab">Style</span>' + Object.keys(STX).map(function (k) { return '<a href="#" class="chip small ' + (S.style === k ? 'active' : '') + '" data-style="' + k + '">' + STX[k] + '</a>'; }).join('') + '</span>';
    return '<div class="plan-top"><span>' + esc(FIELD[S.f].label) + ' · ' + S.level + ' · ' + stepper() + ' hours a week</span><a href="#" data-restart>Change answers</a></div>' +
      '<div class="plan-adjust">' + h + '<a class="open-search" href="/search/#f=' + t.field + '&view=compile">Open in search →</a></div>';
  }
  function plan(scroll) {
    var t = shown ? track() : null;
    $('#plan').innerHTML = t ? adjust(t) + FC_PLAN.view(t, S, { search: '/search/' }) : '';
    steps(); save();
    if (scroll && t) $('#plan').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  document.addEventListener('click', function (e) {
    if (FC_PLAN.more(e)) return;
    var a = e.target.closest('[data-f],[data-qa],[data-back],[data-skip],[data-go],[data-restart],[data-track],[data-level],[data-style],[data-focus],[data-cp="level"]');
    if (a) {
      e.preventDefault();
      if (a.hasAttribute('data-f')) { var f = a.getAttribute('data-f'); if (S.f !== f) { S.f = f; S.track = ''; S.focus = ''; QA = []; } step = 1; }
      else if (a.hasAttribute('data-qa')) {
        var ij = a.getAttribute('data-qa').split(':'); QA[+ij[0]] = +ij[1];
        var r = Qz.result(S.f, QA); step = Math.min(STEPS, step + 1);
        if (step === STEPS && r.done) { S.level = r.level; S.style = r.style; S.focus = ''; }
      }
      else if (a.hasAttribute('data-back')) step = Math.max(0, step - 1);
      else if (a.hasAttribute('data-skip')) { QA = []; step = STEPS; }
      else if (a.hasAttribute('data-go')) { shown = true; }
      else if (a.hasAttribute('data-restart')) { shown = false; step = 0; QA = []; window.scrollTo({ top: 0, behavior: 'smooth' }); }
      else if (a.hasAttribute('data-track')) S.track = a.getAttribute('data-track');
      else if (a.hasAttribute('data-level')) { S.level = a.getAttribute('data-level'); S.focus = ''; }
      else if (a.getAttribute('data-cp') === 'level') { S.level = a.getAttribute('data-v'); S.focus = ''; }
      else if (a.hasAttribute('data-style')) S.style = a.getAttribute('data-style');
      else if (a.hasAttribute('data-focus')) S.focus = a.getAttribute('data-focus');
      plan(a.hasAttribute('data-go'));
      return;
    }
    if (e.target.closest('#h-dn') || e.target.closest('#h-up')) { S.hours = Math.max(2, Math.min(20, S.hours + (e.target.closest('#h-up') ? 1 : -1))); plan(false); return; }
    FC_PLAN.tick(e, track());
  });
  if (fromHash) shown = true; // a shared link lands on the plan; everyone else starts at question 1
  plan(false);
})();
