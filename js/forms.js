/* Contribute, Join and Waitlist pop-ups. Any element with data-modal="contribute", "join" or "waitlist" opens one.
   Submission: POST JSON to window.FC_FORMS.endpoint when set; until then a prefilled GitHub issue opens
   in a new tab (contribute) or the message goes by mail (join), so nothing is lost before a backend exists. */
(function () {
  'use strict';
  var CFG = Object.assign({ endpoint: '', github: 'https://github.com/andrews0r/frontierconcepts/issues/new', mail: '' }, window.FC_FORMS || {});
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var FIELDS = [['', 'Field'], ['ai', 'AI'], ['robotics', 'Robotics'], ['quantum', 'Quantum'], ['space', 'Space'], ['biotech', 'Bio'], ['semiconductors', 'Hardware'], ['nanotech', 'Nanotech'], ['foundations', 'Foundations'], ['other', 'Other']];
  var pageField = (document.body.getAttribute('data-field') || (location.hash.match(/[#&?]f=([a-z]+)/) || [])[1] || (location.hash.match(/#\/p\/([a-z]+)/) || [])[1] || '');
  var sel = function (name, opts, val) { return '<select name="' + name + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === val ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>'; };
  var FORMS = {
    contribute: {
      title: 'Contribute',
      lede: 'Suggest a link, correct an entry, or tell me what is missing. Everything here is curated by hand, and the best entries came from readers.',
      body: function () {
        return '<div class="fm-row"><label>What is it<span class="fm-chips" data-pick="type">' +
          [['link', 'A link to add'], ['edit', 'A correction'], ['missing', 'Something missing'], ['other', 'Other']].map(function (o, i) { return '<a class="chip small' + (i === 0 ? ' active' : '') + '" href="#" data-v="' + o[0] + '">' + o[1] + '</a>'; }).join('') + '</span><input type="hidden" name="type" value="link"></label></div>' +
          '<div class="fm-row fm-2">' + '<label>Field' + sel('field', FIELDS, pageField) + '</label>' +
          '<label>Kind' + sel('kind', [['', 'Kind'], ['video', 'Video'], ['explainer', 'Explainer'], ['course', 'Course'], ['program', 'Program'], ['paper', 'Paper or book'], ['person', 'Person'], ['task', 'Task or challenge'], ['other', 'Other']], '') + '</label></div>' +
          '<div class="fm-row"><label>Link<input type="url" name="url" placeholder="https://" autocomplete="off"></label></div>' +
          '<div class="fm-row"><label>Why it belongs<textarea name="why" rows="3" placeholder="What it teaches, who made it, and where it should go. For a correction: what is wrong and what is right."></textarea></label></div>' +
          '<div class="fm-row fm-2"><label>Your name or handle<input type="text" name="name" placeholder="Optional" autocomplete="nickname"></label><label>Email<input type="email" name="email" placeholder="Optional, for a reply" autocomplete="email"></label></div>';
      },
      submit: 'Send suggestion',
      done: 'Thank you. Suggestions are read by hand and added with credit.',
      fallback: function (d) {
        var title = (d.type === 'edit' ? 'Correction: ' : d.type === 'missing' ? 'Missing: ' : 'Suggest: ') + (d.url || d.why || '').slice(0, 70);
        var body = ['**Type:** ' + d.type, '**Field:** ' + (d.field || '-'), '**Kind:** ' + (d.kind || '-'), '**Link:** ' + (d.url || '-'), '', d.why || '', '', d.name ? '— ' + d.name : '', 'Page: ' + location.href].join('\n');
        window.open(CFG.github + '?title=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(body), '_blank', 'noopener');
        return 'Thank you. A prefilled GitHub issue opened in a new tab; submit it there and it will be added with credit.';
      }
    },
    join: {
      title: 'Learn with others',
      lede: 'A small group working through the same curriculum, with people a level ahead of you. Tell me where you are and I will write when a group forms.',
      body: function () {
        return '<div class="fm-row fm-2"><label>Field' + sel('field', FIELDS, pageField) + '</label>' +
          '<label>Level' + sel('level', [['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']], (location.hash.match(/level=(\w+)/) || [])[1] || 'beginner') + '</label></div>' +
          '<div class="fm-row fm-2"><label>Your name<input type="text" name="name" autocomplete="name" required></label><label>Email<input type="email" name="email" autocomplete="email" required></label></div>' +
          '<div class="fm-row"><label>What you want to build or get into<textarea name="goal" rows="3" placeholder="One or two sentences. A job, a project, a field you want to move into."></textarea></label></div>' +
          '<div class="fm-row"><label>Hours a week you can give it' + sel('hours', [['2', '2'], ['4', '4'], ['6', '6'], ['10', '10'], ['15', '15+']], '6') + '</label></div>';
      },
      submit: 'Join',
      done: 'Thank you. You will hear from me when a group forms for your field.',
      fallback: function (d) {
        if (!CFG.mail) { try { var all = JSON.parse(localStorage.getItem('fc-join') || '[]'); all.push(Object.assign({ at: new Date().toISOString() }, d)); localStorage.setItem('fc-join', JSON.stringify(all)); } catch (e) {} return 'Thank you. Your details are saved in this browser until sign-ups open; the community link on X has the news.'; }
        location.href = 'mailto:' + CFG.mail + '?subject=' + encodeURIComponent('Join: ' + (d.field || '') + ' ' + (d.level || '')) + '&body=' + encodeURIComponent(Object.keys(d).map(function (k) { return k + ': ' + d[k]; }).join('\n'));
        return 'Thank you. Your mail app opened with the details.';
      }
    },
    waitlist: {
      title: 'Opportunities',
      lede: 'Jobs, paid challenges and model evals from the labs and companies at the frontier, matched to what you have learned here. It is in the works. Leave your details and you will be first to try it.',
      body: function () {
        return '<div class="fm-row"><label>What you are after<span class="fm-chips" data-pick="want">' +
          [['jobs', 'Jobs'], ['challenges', 'Paid challenges'], ['evals', 'Evals'], ['all', 'All of it']].map(function (o, i) { return '<a class="chip small' + (i === 3 ? ' active' : '') + '" href="#" data-v="' + o[0] + '">' + o[1] + '</a>'; }).join('') + '</span><input type="hidden" name="want" value="all"></label></div>' +
          '<div class="fm-row fm-2"><label>Field' + sel('field', FIELDS, pageField) + '</label>' +
          '<label>Level' + sel('level', [['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']], 'intermediate') + '</label></div>' +
          '<div class="fm-row fm-2"><label>Your name<input type="text" name="name" autocomplete="name" required></label><label>Email<input type="email" name="email" autocomplete="email" required></label></div>' +
          '<div class="fm-row fm-2"><label>X or LinkedIn<input type="text" name="handle" placeholder="Optional" autocomplete="off"></label><label>Portfolio or GitHub<input type="url" name="url" placeholder="Optional, https://" autocomplete="off"></label></div>';
      },
      submit: 'Join the waitlist',
      done: 'Thank you. You are on the list; you will hear from me when the first opportunities go out.',
      fallback: function (d) {
        if (!CFG.mail) { try { var all = JSON.parse(localStorage.getItem('fc-waitlist') || '[]'); all.push(Object.assign({ at: new Date().toISOString() }, d)); localStorage.setItem('fc-waitlist', JSON.stringify(all)); } catch (e) {} return 'Thank you. Your details are saved in this browser until the list opens; the community link on X has the news.'; }
        location.href = 'mailto:' + CFG.mail + '?subject=' + encodeURIComponent('Waitlist: ' + (d.want || '') + ' ' + (d.field || '')) + '&body=' + encodeURIComponent(Object.keys(d).map(function (k) { return k + ': ' + d[k]; }).join('\n'));
        return 'Thank you. Your mail app opened with the details.';
      }
    }
  };
  var root;
  function open(kind) {
    var f = FORMS[kind]; if (!f) return;
    close();
    root = document.createElement('div'); root.className = 'fm-root';
    root.innerHTML = '<div class="fm-back" data-close></div><div class="fm" role="dialog" aria-modal="true" aria-labelledby="fm-title">' +
      '<button class="fm-x" type="button" data-close aria-label="Close">×</button>' +
      '<p class="fm-kicker">Frontier Concepts</p><h2 id="fm-title">' + esc(f.title) + '</h2><p class="fm-lede">' + esc(f.lede) + '</p>' +
      '<form class="fm-form" novalidate>' + f.body() + '<div class="fm-actions"><button class="fm-submit" type="submit">' + esc(f.submit) + '</button><span class="fm-note">No account needed.</span></div></form><p class="fm-done" hidden></p></div>';
    document.body.appendChild(root); document.body.classList.add('fm-open');
    root.querySelectorAll('[data-close]').forEach(function (el) { el.addEventListener('click', close); });
    root.querySelectorAll('[data-pick]').forEach(function (g) {
      g.addEventListener('click', function (e) { var a = e.target.closest('a'); if (!a) return; e.preventDefault(); g.querySelectorAll('a').forEach(function (x) { x.classList.toggle('active', x === a); }); g.parentNode.querySelector('input[type=hidden]').value = a.getAttribute('data-v'); });
    });
    var form = root.querySelector('form');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var d = {}; new FormData(form).forEach(function (v, k) { d[k] = String(v).trim(); });
      var req = form.querySelectorAll('[required]'); for (var i = 0; i < req.length; i++) if (!req[i].value.trim()) { req[i].focus(); return; }
      d.page = location.href; d.form = kind;
      var finish = function (msg) { form.hidden = true; var p = root.querySelector('.fm-done'); p.textContent = msg; p.hidden = false; };
      if (CFG.endpoint) {
        fetch(CFG.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) })
          .then(function (r) { if (!r.ok) throw new Error(r.status); finish(f.done); })
          .catch(function () { finish(f.fallback(d)); });
      } else finish(f.fallback(d));
    });
    var first = form.querySelector('input:not([type=hidden]), select, textarea'); if (first) first.focus();
  }
  function close() { if (!root) return; root.remove(); root = null; document.body.classList.remove('fm-open'); }
  document.addEventListener('click', function (e) { var el = e.target.closest('[data-modal]'); if (!el) return; e.preventDefault(); open(el.getAttribute('data-modal')); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  window.FCForms = { open: open, close: close };
})();
