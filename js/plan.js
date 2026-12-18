/* The curriculum compiler, used by /plan/.
   compile() is the same algorithm as the learn pages; ticks share their localStorage keys, so progress carries across. */
window.FC_PLAN = (function () {
  'use strict';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var LV = ['beginner', 'intermediate', 'advanced'];
  var LEARN = { watch: 1, take: 1, play: 1, follow: 1, join: 1, attend: 1, apply: 1 }, READ = { read: 1 };
  var KL = { watch: 'Watch', take: 'Take', play: 'Play', read: 'Read', follow: 'Follow', build: 'Build', challenge: 'Challenge', apply: 'Apply', join: 'Join', attend: 'Attend' };
  var TYPE_P = { video: ['video', 'videos'], course: ['course', 'courses'], program: ['program', 'programs'], research: ['paper', 'papers'], explainer: ['explainer', 'explainers'], person: ['person', 'people'] };
  var isTask = function (it) { return it.id.indexOf('task-') === 0 || it.kind === 'build' || it.kind === 'challenge'; };
  function doneKey(t) { return 'fc-curriculum-' + t.field; }
  function getDone(t) { try { return JSON.parse(localStorage.getItem(doneKey(t)) || '{}') || {}; } catch (e) { return {}; } }
  function setDone(t, d) { try { localStorage.setItem(doneKey(t), JSON.stringify(d)); } catch (e) {} }

  var CAP = 4; // lectures and readings shown per topic; the rest sit behind "more"
  function subs(t, level) { var seen = {}, out = []; (t.units[level] || []).forEach(function (u) { if (!seen[u.sub]) { seen[u.sub] = 1; out.push({ slug: u.sub, name: u.section }); } }); return out; }
  function compile(t, S) {
    var units = (t.units[S.level] || []).slice(), budget = S.hours, cum = 0, out = [];
    var focus = S.level !== 'beginner' && S.focus && units.some(function (u) { return u.sub === S.focus; }) ? S.focus : '';
    if (focus) units = units.filter(function (u) { return u.sub === focus; }).concat(units.filter(function (u) { return u.sub !== focus; }));
    units.forEach(function (u) {
      var must = function (i) { return !!i.must; };
      var learn = u.items.filter(function (i) { return LEARN[i.kind]; }), reads = u.items.filter(function (i) { return READ[i.kind] && !must(i); }), musts = u.items.filter(must);
      var own = u.items.filter(function (i) { return (i.kind === 'build' || i.kind === 'challenge') && i.id.indexOf('task-') !== 0; }), bank = u.items.filter(function (i) { return i.id.indexOf('task-') === 0; });
      var tasks = S.style === 'hands' ? own.concat(bank) : S.style === 'theory' ? own : own.concat(bank.slice(0, 1));
      if (S.style === 'theory') { learn = reads.concat(learn); reads = []; }
      learn = musts.concat(learn);
      var all = learn.concat(reads, tasks), hrs = all.reduce(function (a, i) { return a + i.h; }, 0);
      var w0 = Math.floor(cum / budget) + 1; cum += hrs; var w1 = Math.max(w0, Math.ceil(cum / budget));
      var core = learn.concat(reads);
      out.push({ u: u, items: all, shown: core.slice(0, CAP), extra: core.slice(CAP), tasks: tasks, other: !!(focus && u.sub !== focus), hrs: hrs, w0: w0, w1: w1 });
    });
    return { rows: out, hours: cum };
  }
  function moreLink(t, u, search) {
    var m = u.more || {}, parts = ['video', 'course', 'research', 'explainer', 'person'].filter(function (k) { return m[k]; }).map(function (k) { return m[k] + ' ' + TYPE_P[k][m[k] === 1 ? 0 : 1]; });
    if (!parts.length) return '';
    return '<a class="cp-more" href="' + search + '#f=' + t.field + '&sf=' + encodeURIComponent(u.sub) + '">In the catalogue: ' + parts.join(' · ') + ' →</a>';
  }
  function view(t, S, opts) {
    opts = opts || {};
    var done = getDone(t), C = compile(t, S), ids = [], weeks = C.rows.length ? C.rows[C.rows.length - 1].w1 : 0;
    C.rows.forEach(function (r) { r.items.forEach(function (i) { ids.push(i.id); }); });
    var n = ids.filter(function (i) { return done[i]; }).length;
    var lvDone = LV.map(function (l) { var xs = []; (t.units[l] || []).forEach(function (u) { u.items.forEach(function (i) { xs.push(i.id); }); }); return '<a href="#" data-cp="level" data-v="' + l + '" class="' + (S.level === l ? 'active' : '') + '">' + l + ' ' + xs.filter(function (i) { return done[i]; }).length + '/' + xs.length + '</a>'; }).join('');
    var h = '<div class="cpv-head"><div><h2>' + esc(t.name) + ' <span class="muted">· ' + S.level + '</span></h2><p>' + esc(t.intro) + '</p>' +
      '<p class="set"><b>' + C.rows.length + ' topics</b> · <b>' + Math.round(C.hours) + ' h</b> at ' + S.hours + ' h a week · about <b>' + weeks + ' week' + (weeks === 1 ? '' : 's') + '</b> · ' + S.style.replace('hands', 'hands-on').replace('theory', 'theory first') + (S.level === 'beginner' ? '' : ' · builds on ' + (S.level === 'advanced' ? 'intermediate' : 'beginner')) + '</p></div>' +
      '<div class="cpv-prog"><div class="n">' + n + '<small> / ' + ids.length + ' done</small></div><div class="bar"><i style="width:' + (ids.length ? Math.round(100 * n / ids.length) : 0) + '%"></i></div><div class="lv">' + lvDone + '</div></div></div>';
    if (!C.rows.length) return h + '<p class="plan-empty">Nothing at this level yet.</p>';
    // the network, offered once there is a plan: the reader has just spent minutes here and named a field
    h += '<p class="jn-cta"><span class="k">Network</span><span>Meet the people learning and building in ' + esc(t.name.toLowerCase()) + '. Invites to IRL events, fellowships and other opportunities, by email. Free.</span> <a href="#" data-modal="join" data-source="plan-result">Join the network →</a></p>';
    h += '<div class="cp-head"><span>Topic</span><span>Do</span></div>';
    C.rows.forEach(function (r, i) {
      var u = r.u;
      if (r.other && !(C.rows[i - 1] || {}).other) h += '<div class="cp-divider">Beyond your focus</div>';
      h += '<section class="cp-unit' + (i % 2 ? ' alt' : '') + '"><div class="topic"><p class="sec">' + esc(u.section) + ' · week ' + (r.w0 === r.w1 ? r.w0 : r.w0 + '–' + r.w1) + '</p><h3>' + esc(u.title) + '</h3><p class="cp-desc">' + esc(u.desc) + '</p><p class="cp-hrs">' + Math.round(r.hrs) + ' h</p>' + (opts.search ? moreLink(t, u, opts.search) : '') + '</div><div class="mat"><ul class="its">';
      var item = function (it, extra) {
        var title = it.href ? '<a href="' + esc(it.href) + '"' + (it.ext ? ' target="_blank" rel="noopener"' : '') + '>' + esc(it.title) + '</a>' : '<span class="plain">' + esc(it.title) + '</span>';
        return '<li class="cp-it kind-' + it.kind + (extra ? ' extra' : '') + (it.must ? ' must' : '') + (isTask(it) ? ' task' : '') + (done[it.id] ? ' done' : '') + '" data-id="' + it.id + '"><label class="tick"><input type="checkbox"' + (done[it.id] ? ' checked' : '') + ' aria-label="Done"></label><span class="tag">' + (it.must ? 'Must read' : esc(KL[it.kind] || it.kind)) + '</span><span class="t">' + title + (it.by ? '<span class="by">' + esc(it.by) + '</span>' : '') + (it.note ? '<span class="note">' + esc(it.note) + '</span>' : '') + '</span><span class="hrs">' + it.h + ' h</span></li>';
      };
      h += r.shown.map(function (it) { return item(it, false); }).join('');
      if (r.extra.length) h += '<li class="cp-toggle"><a href="#" data-more>+' + r.extra.length + ' more step' + (r.extra.length === 1 ? '' : 's') + '</a></li>' + r.extra.map(function (it) { return item(it, true); }).join('');
      h += r.tasks.map(function (it) { return item(it, false); }).join('');
      h += '</ul></div></section>';
    });
    return h;
  }
  // a click on a tick box: store it and refresh the counters; true when the event was one
  function tick(e, t) {
    var input = e.target.closest('.cp-it .tick input'); if (!input || !t) return false;
    var li = input.closest('.cp-it'), id = li.getAttribute('data-id'), done = getDone(t);
    if (input.checked) done[id] = 1; else delete done[id];
    setDone(t, done); li.classList.toggle('done', input.checked);
    var root = li.closest('.plan, #results') || document, head = root.querySelector('.cpv-head');
    if (head) { var all = root.querySelectorAll('.cp-it').length, n = root.querySelectorAll('.cp-it.done').length; head.querySelector('.n').innerHTML = n + '<small> / ' + all + ' done</small>'; head.querySelector('.bar i').style.width = (all ? Math.round(100 * n / all) : 0) + '%';
      root.querySelectorAll('.cpv-prog .lv a[data-v]').forEach(function (a) { var l = a.getAttribute('data-v'), xs = []; (t.units[l] || []).forEach(function (u) { u.items.forEach(function (i) { xs.push(i.id); }); }); a.textContent = l + ' ' + xs.filter(function (i) { return done[i]; }).length + '/' + xs.length; }); }
    return true;
  }
  function more(e) { var a = e.target.closest('[data-more]'); if (!a) return false; e.preventDefault(); a.closest('.cp-unit').classList.toggle('open'); return true; }
  function progress(t) { var ids = []; LV.forEach(function (l) { (t.units[l] || []).forEach(function (u) { u.items.forEach(function (i) { ids.push(i.id); }); }); }); var d = getDone(t); return { done: ids.filter(function (i) { return d[i]; }).length, total: ids.length }; }
  return { LV: LV, compile: compile, view: view, tick: tick, more: more, subs: subs, doneKey: doneKey, getDone: getDone, progress: progress };
})();
