/* Contribute, Join and Waitlist pop-ups. Any element with data-modal="contribute", "join" or "waitlist" opens one.
   Submission: POST JSON (sent as text/plain, so no preflight) to CFG.endpoint, a Google Apps Script web app
   that appends to the 'Applied Theory signups' sheet and emails the owner (scripts/forms-apps-script.gs). If the post
   fails, the fallback runs: a prefilled GitHub issue for Contribute, a local save for the others, so nothing is lost. */
(function () {
  'use strict';
  var CFG = Object.assign({ endpoint: 'https://script.google.com/macros/s/AKfycbz7n0wwOmn6x_7VSypVpqbl87ZfHb5VH-gHQ3CnEliuTtQgLICI_xprkAkYtyMhwjXD/exec', github: 'https://github.com/andrews0r/appliedtheory/issues/new', mail: '' }, window.FC_FORMS || {});
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var FIELDS = [['', 'Field'], ['ai', 'AI'], ['robotics', 'Robotics'], ['quantum', 'Quantum'], ['space', 'Space'], ['biotech', 'Bio'], ['semiconductors', 'Hardware'], ['nanotech', 'Nanotech'], ['foundations', 'Foundations'], ['other', 'Other']];
  var pageField = (document.body.getAttribute('data-field') || (location.hash.match(/[#&?]f=([a-z]+)/) || [])[1] || (location.hash.match(/#\/p\/([a-z]+)/) || [])[1] || '');
  var sel = function (name, opts, val) { return '<select name="' + name + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === val ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>'; };
  var FORMS = {
    contribute: {
      title: 'Contribute',
      lede: 'Send a link worth adding, an idea worth trying, or anything that needs fixing.',
      body: function () {
        return '<div class="fm-row"><label>Link<input type="url" name="url" placeholder="https://" autocomplete="off"></label></div>' +
          '<div class="fm-row"><label>Note<textarea name="why" rows="3" placeholder="What it is and where it belongs, or what is wrong and what is right." required></textarea></label></div>' +
          '<div class="fm-row"><label>Email<input type="email" name="email" placeholder="Optional, for a reply" autocomplete="email"></label></div>' +
          '<input type="hidden" name="field" value="' + esc(pageField) + '">';
      },
      submit: 'Send',
      done: 'Thank you. Suggestions are read by hand and added with credit.',
      fallback: function (d) {
        var title = 'Suggest: ' + (d.url || d.why || '').slice(0, 70);
        var body = ['**Link:** ' + (d.url || '-'), '**Field:** ' + (d.field || '-'), '', d.why || '', '', 'Page: ' + location.href].join('\n');
        window.open(CFG.github + '?title=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(body), '_blank', 'noopener');
        return 'Thank you. A prefilled GitHub issue opened in a new tab; submit it there and it will be added with credit.';
      }
    },
    join: {
      title: 'Explore the frontier together.',
      lede: 'Connect with people pushing it forward. Learn and build with them. Free to join. Leave an email and the invite comes to you.',
      body: function () {
        return '<div class="fm-row fm-2"><label>Name<input type="text" name="name" autocomplete="name" required></label><label>Email<input type="email" name="email" autocomplete="email" required></label></div>' +
          '<div class="fm-row fm-2"><label>Field' + sel('field', FIELDS, pageField) + '</label><label>Organization<input type="text" name="org" placeholder="Optional" autocomplete="organization"></label></div>' +
          '<div class="fm-row"><label>Note<textarea name="note" rows="2" placeholder="Optional. What you are working on or looking for."></textarea></label></div>';
      },
      submit: 'Get an invite',
      who: ['Robotics founder', 'Quantum PhD student', 'ML researcher', 'Chip designer', 'Space systems engineer'],
      done: 'Thank you. The invite will come by email.',
      fallback: function (d) {
        if (!CFG.mail) { try { var all = JSON.parse(localStorage.getItem('fc-join') || '[]'); all.push(Object.assign({ at: new Date().toISOString() }, d)); localStorage.setItem('fc-join', JSON.stringify(all)); } catch (e) {} return 'Thank you. The invite will come by email.'; }
        location.href = 'mailto:' + CFG.mail + '?subject=' + encodeURIComponent('Join: ' + (d.field || '')) + '&body=' + encodeURIComponent(Object.keys(d).map(function (k) { return k + ': ' + d[k]; }).join('\n'));
        return 'Thank you. Your mail app opened with the details.';
      }
    },
    waitlist: {
      title: 'Opportunities',
      lede: 'Jobs, paid challenges and model evals from the labs and companies at the frontier. It is in the works. Leave an email and you will be first to try it.',
      body: function () {
        return '<div class="fm-row"><label>Email<input type="email" name="email" autocomplete="email" required></label></div>' +
          '<div class="fm-row"><label>X or LinkedIn<input type="text" name="handle" placeholder="Optional" autocomplete="off"></label></div>' +
          '<input type="hidden" name="field" value="' + esc(pageField) + '">';
      },
      submit: 'Join the waitlist',
      done: 'Thank you. You are on the list; you will hear from me when the first opportunities go out.',
      fallback: function (d) {
        if (!CFG.mail) { try { var all = JSON.parse(localStorage.getItem('fc-waitlist') || '[]'); all.push(Object.assign({ at: new Date().toISOString() }, d)); localStorage.setItem('fc-waitlist', JSON.stringify(all)); } catch (e) {} return 'Thank you. Your details are saved in this browser until the list opens; the community link on X has the news.'; }
        location.href = 'mailto:' + CFG.mail + '?subject=' + encodeURIComponent('Waitlist') + '&body=' + encodeURIComponent(Object.keys(d).map(function (k) { return k + ': ' + d[k]; }).join('\n'));
        return 'Thank you. Your mail app opened with the details.';
      }
    }
  };
  // Illustrative avatars for the join pop-up: abstract head-and-shoulders marks in five tones, with example roles.
  // No names and no photos, so they read as the kind of people here rather than as specific members.
  var TONES = [['#d9d2c5', '#6b5e4e'], ['#cfd8d3', '#3f5a4e'], ['#e3cfcf', '#7a3b3b'], ['#d3d6e0', '#44506b'], ['#e2dcc8', '#6b6240']];
  function avatar(i) {
    var t = TONES[i % TONES.length], hr = [7, 6.5, 7.5, 6.8, 7.2][i % 5], hy = [13, 13.5, 12.5, 13, 13.2][i % 5];
    return '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="16" fill="' + t[0] + '"/><circle cx="16" cy="' + hy + '" r="' + hr + '" fill="' + t[1] + '"/><path d="M4 32c1-7 6-10 12-10s11 3 12 10z" fill="' + t[1] + '"/></svg>';
  }
  function who(roles) {
    if (!roles || !roles.length) return '';
    return '<div class="fm-who"><span class="fm-avs">' + roles.map(function (_, i) { return avatar(i); }).join('') + '</span><span class="fm-roles"><span class="lab">Who you’ll meet</span>' + roles.map(esc).join(' · ') + '</span></div>';
  }
  var root;
  function open(kind) {
    var f = FORMS[kind]; if (!f) return;
    close();
    root = document.createElement('div'); root.className = 'fm-root';
    root.innerHTML = '<div class="fm-back" data-close></div><div class="fm" role="dialog" aria-modal="true" aria-labelledby="fm-title">' +
      '<button class="fm-x" type="button" data-close aria-label="Close">×</button>' +
      '<p class="fm-kicker">Applied Theory</p><h2 id="fm-title">' + esc(f.title) + '</h2><p class="fm-lede">' + esc(f.lede) + '</p>' + who(f.who) +
      '<form class="fm-form" novalidate>' + f.body() + '<div class="fm-actions"><button class="fm-submit" type="submit">' + esc(f.submit) + '</button><span class="fm-note">No account needed.</span></div></form><p class="fm-done" hidden></p></div>';
    document.body.appendChild(root); document.body.classList.add('fm-open');
    if (window.matchMedia && matchMedia('(pointer: coarse)').matches) { scrollY0 = window.scrollY || 0; document.body.style.top = -scrollY0 + 'px'; document.body.classList.add('fm-lock'); }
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
        fetch(CFG.endpoint, { method: 'POST', body: JSON.stringify(d), redirect: 'follow' })
          .then(function (r) { if (!r.ok) throw new Error(r.status); finish(f.done); })
          .catch(function () { finish(f.fallback(d)); });
      } else finish(f.fallback(d));
    });
    // Autofocus only with a mouse or keyboard: on a phone it raises the keyboard and shifts the sheet before anything is read.
    var first = form.querySelector('input:not([type=hidden]), select, textarea'); if (first && !(window.matchMedia && matchMedia('(pointer: coarse)').matches)) first.focus();
  }
  var scrollY0 = 0;
  function close() {
    if (!root) return; root.remove(); root = null;
    var locked = document.body.classList.contains('fm-lock');
    document.body.classList.remove('fm-open'); document.body.classList.remove('fm-lock'); document.body.style.top = '';
    if (locked) window.scrollTo(0, scrollY0);
  }
  document.addEventListener('click', function (e) { var el = e.target.closest('[data-modal]'); if (!el) return; e.preventDefault(); open(el.getAttribute('data-modal')); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  window.FCForms = { open: open, close: close };
})();
