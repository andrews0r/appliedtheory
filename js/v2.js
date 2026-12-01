/* v2 home (experiment): the sections down the left, each a fold with its description and counts;
   on the right one preview per section in that section's own shape (a thumbnail row, icon cards,
   a table, lists), switched by a row of field chips. Data: data/home.js (counts) and
   data/home_preview.js (top entries per section, for all fields and per field), both written by
   scripts/build_pages.py. State in the hash: #f=robotics&s=programs */
(function () {
  'use strict';
  const H = window.FC_HOME || { fields: [], totals: {} };
  const P = window.FC_PREVIEW || { fields: [], by: {} };
  const T = H.totals || {};
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const n = (x) => (x || 0).toLocaleString();
  const fmtN = (x) => x >= 1e6 ? (x / 1e6).toFixed(1) + 'M' : x >= 1e3 ? Math.round(x / 1e3) + 'k' : String(x);
  const dur = (s) => { const m = Math.floor(s / 60), h = Math.floor(m / 60); return h ? `${h}:${String(m % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}` : `${m}:${String(s % 60).padStart(2, '0')}`; };
  const fieldLabel = (slug) => ((P.fields || []).find((f) => f.slug === slug) || { label: slug === 'foundations' ? 'Foundations' : slug === 'tools' ? 'Tools' : slug }).label;
  const initials = (s) => (s || '?').replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

  // The same sections, in the same order, as the current home index.
  const SECTIONS = [
    { num: '00', key: 'home', label: 'Frontier Concepts', sub: 'What this is', href: '/about/', cta: 'How it is built →',
      line: 'A curated guide to learning the frontier technologies, for people who want to get into a field or deeper into one and would rather learn from the people doing the work. Ranked by who made them and who recommends them.' },
    { num: '01', key: 'videos', label: 'Videos', sub: 'Lectures + talks + founders', href: '/videos/', line: 'Lectures, talks and founder interviews, with a TV mode.' },
    { num: '02', key: 'explainers', label: 'Explainers', sub: 'Simulations + visual essays', href: '/explainers/', line: 'Interactive explainers, simulations and visualizers: where an idea can be touched rather than read about.' },
    { num: '03', key: 'programs', label: 'Programs', sub: 'Courses + fellowships + degrees', href: '/programs/', line: 'Courses, bootcamps, degrees, fellowships, labs and accelerators, ranked by signal and by founder outcomes.' },
    { num: '04', key: 'research', label: 'Research', sub: 'Papers + textbooks + essays', href: '/research/', line: 'What each field is built on, with why each one matters.' },
    { num: '05', key: 'people', label: 'People', sub: 'Who to follow + learn from', href: '/people/', line: 'Researchers, builders and writers, with where to find their work.' },
    { num: '06', key: 'opportunities', label: 'Opportunities', sub: 'Jobs + gigs + evals', soon: true, href: 'https://x.com/andrewsor_', cta: 'Join the waitlist →',
      line: 'Jobs, paid gigs and model evals from the labs and companies at the frontier.' },
  ];
  const SYMBOL = {
    home: '<circle cx="16" cy="16" r="11"/><circle cx="16" cy="16" r="2.2" fill="currentColor" stroke="none"/>',
    videos: '<path d="M11 6.5v19l15-9.5z"/>', explainers: '<circle cx="16" cy="16" r="10"/><path d="M16 6v20M6 16h20"/><circle cx="16" cy="16" r="3" fill="currentColor" stroke="none"/>',
    programs: '<rect x="6" y="6" width="20" height="20"/>', research: '<path d="M16 5l11 11-11 11L5 16z"/>',
    people: '<circle cx="16" cy="12" r="4.5"/><path d="M7 27a9 9 0 0 1 18 0"/>', opportunities: '<path d="M6 11h20v15H6z"/><path d="M12 11V7h8v4"/><path d="M6 18h20"/>',
  };
  const sym = (key, size = 16) => `<svg viewBox="0 0 32 32" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${SYMBOL[key]}</svg>`;
  const tag = (t) => `<span class="tag">${esc(t)}</span>`;
  const ext = (url) => /^https?:/.test(url || '') ? 'target="_blank" rel="noopener"' : '';
  const logo = (item, name, round = false) => `<span class="logo sm ${item.logo ? 'has' : ''} ${round ? 'round' : ''}"><span class="mono">${esc(initials(name))}</span>${item.logo ? `<img loading="lazy" src="${esc(item.logo)}" alt="" onload="this.classList.add('ok')">` : ''}</span>`;

  // ------------------------------------------------------------------ state
  const state = () => { const p = new URLSearchParams(location.hash.replace(/^#/, '')); return { f: p.get('f') || 'all', s: p.get('s') || '' }; };
  const link = (patch) => { const s = { ...state(), ...patch }; const p = new URLSearchParams(); if (s.f && s.f !== 'all') p.set('f', s.f); if (s.s) p.set('s', s.s); return '#' + p.toString(); };
  const open = new Set();
  const fieldHref = (key, f) => f === 'all' ? SECTIONS.find((x) => x.key === key).href : key === 'videos' ? `/videos/#/p/${f}` : `/${key}/#f=${f}`;

  // ------------------------------------------------------------------- nav
  function renderNav() {
    const s = state(), by = P.by[s.f] || P.by.all || { counts: {} };
    const count = (key) => key === 'home' ? '' : key === 'opportunities' ? 'coming' : n((by.counts || {})[key]);
    $('#nav').innerHTML = SECTIONS.map((x) => `
      <div class="v2-row ${open.has(x.key) ? 'open' : ''} ${x.soon ? 'soon' : ''} ${s.s === x.key ? 'cur' : ''}" data-key="${x.key}">
        <button class="v2-row-head" aria-expanded="${open.has(x.key)}">
          <span class="sym">${sym(x.key)}</span>
          <span class="lbl"><span class="num">${x.num}</span>${esc(x.label)}<span class="sub">${esc(x.sub)}${x.soon ? ' · coming' : ''}</span></span>
          <span class="cnt">${count(x.key)}</span>
          <span class="plus" aria-hidden="true">${open.has(x.key) ? '−' : '+'}</span>
        </button>
        <div class="v2-row-body"><p>${esc(x.line)}</p>${x.key !== 'home' && !x.soon ? `<p class="fields">${(P.fields || []).map((f) => `<a href="${fieldHref(x.key, f.slug)}">${esc(f.label)} <b>${n((P.by[f.slug] || { counts: {} }).counts[x.key])}</b></a>`).join('')}</p>` : ''}<a class="go" href="${x.href}" ${ext(x.href)}>${esc(x.cta || `Open ${x.label.toLowerCase()} →`)}</a></div>
      </div>`).join('');
  }

  // --------------------------------------------------------------- previews
  function previewVideos(by, f) {
    const vs = by.videos || [];
    return `<div class="v2-vids">${vs.map((v) => `<a class="card" href="/videos/#/w/${esc(v.id)}${f !== 'all' ? '?p=' + f : ''}"><span class="thumb"><img loading="lazy" src="https://i.ytimg.com/vi/${esc(v.id)}/mqdefault.jpg" alt=""><span class="dur">${dur(v.duration)}</span></span><span class="card-body"><span class="card-title">${esc(v.title)}</span><span class="meta">${esc(v.channel)}<span class="dot"></span>${fmtN(v.views)} views</span></span></a>`).join('')}</div>`;
  }
  function previewExplainers(by) {
    return `<div class="v2-cards">${(by.explainers || []).map((x) => `<a class="v2-card" href="${esc(x.url)}" ${ext(x.url)}>${logo(x, x.name)}<span class="t"><b>${esc(x.name)}</b><small>${esc(x.by)}</small></span><span class="m">${tag(x.kind)}${tag(fieldLabel(x.field))}</span></a>`).join('')}</div>`;
  }
  function previewPrograms(by) {
    return `<div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Format</th><th>Field</th><th>Mode</th></tr></thead><tbody>${(by.programs || []).map((x) => `<tr>
      <td class="name" title="${esc(x.provider)}">${logo(x, x.provider || x.name)}<a href="${esc(x.url)}" ${ext(x.url)}>${esc(x.name)}</a><span class="prov">${esc(x.provider)}</span></td>
      <td>${tag(x.fmt)}${x.kind && x.kind !== x.fmt ? `<span class="kind">${esc(x.kind)}</span>` : ''}</td>
      <td>${(x.fields || [x.field]).length >= 7 ? tag('All fields') : (x.fields || [x.field]).map((s) => tag(fieldLabel(s))).join('')}</td>
      <td class="mono-cell">${esc(x.mode || '')}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function previewResearch(by) {
    return `<div class="v2-list">${(by.research || []).map((x) => `<a class="v2-li" href="${esc(x.url)}" ${ext(x.url)}><span class="t"><b>${esc(x.name)}</b><small>${esc(x.authors)} · ${esc(x.year)}</small></span><span class="why">${esc(x.note || '')}</span><span class="m">${tag(x.kind)}${tag(fieldLabel(x.field))}</span></a>`).join('')}</div>`;
  }
  function previewPeople(by) {
    return `<div class="v2-people">${(by.people || []).map((x) => `<a class="v2-person" href="${esc(x.url)}" ${ext(x.url)}>${logo(x, x.name, true)}<b>${esc(x.name)}</b><small>${esc((x.role || '').split(';')[0])}</small><span class="m">${tag(x.kind)}${tag(fieldLabel(x.field))}</span></a>`).join('')}</div>`;
  }
  function previewSoon(x) {
    return `<div class="v2-soon"><p>${esc(x.line)}</p><p class="mono">In the works. The waitlist is open; the first batch goes to the people on it.</p><a class="pill-btn primary" href="${esc(x.href)}" ${ext(x.href)}>${esc(x.cta)}</a></div>`;
  }

  function renderMain() {
    const s = state(), by = P.by[s.f] || P.by.all || { counts: {} };
    const fld = (P.fields || []).find((f) => f.slug === s.f);
    let html = `<div class="v2-chips"><span class="lbl">Field</span><a class="chip small ${s.f === 'all' ? 'active' : ''}" href="${link({ f: 'all' })}">All</a>${(P.fields || []).map((f) => `<a class="chip small ${s.f === f.slug ? 'active' : ''}" href="${link({ f: f.slug })}">${esc(f.label)}</a>`).join('')}${fld ? `<a class="v2-guide" href="/learn/${fld.slug}/">How to learn ${esc(fld.label.toLowerCase())} →</a>` : ''}</div>`;
    for (const x of SECTIONS) {
      if (x.key === 'home') continue;
      const total = x.key === 'opportunities' ? '' : n((by.counts || {})[x.key]);
      const body = x.key === 'videos' ? previewVideos(by, s.f) : x.key === 'explainers' ? previewExplainers(by) : x.key === 'programs' ? previewPrograms(by) : x.key === 'research' ? previewResearch(by) : x.key === 'people' ? previewPeople(by) : previewSoon(x);
      html += `<section class="v2-sec" id="sec-${x.key}" data-key="${x.key}">
        <div class="v2-sec-head"><h2>${sym(x.key, 18)}${esc(x.label)}${fld ? ` <span class="muted">· ${esc(fld.label)}</span>` : ''}</h2>${x.soon ? `<span class="muted mono">coming</span>` : `<a href="${fieldHref(x.key, s.f)}">view all${total ? ` <span>${total}</span>` : ''}</a>`}</div>
        <div class="v2-box">${body}</div>
      </section>`;
    }
    $('#main').innerHTML = html;
  }

  // ---------------------------------------------------------------- wiring
  function render() { renderNav(); renderMain(); }
  $('#nav').addEventListener('click', (e) => {
    const head = e.target.closest('.v2-row-head'); if (!head) return;
    const key = head.closest('.v2-row').dataset.key;
    if (open.has(key)) open.delete(key); else open.add(key);
    renderNav();
    const sec = $(`#sec-${key}`); if (sec && open.has(key)) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  // Scroll spy: the section in view is marked in the nav.
  const io = ('IntersectionObserver' in window) ? new IntersectionObserver((entries) => {
    const vis = entries.filter((x) => x.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (!vis) return;
    document.querySelectorAll('.v2-row').forEach((r) => r.classList.toggle('cur', r.dataset.key === vis.target.dataset.key));
  }, { rootMargin: '-20% 0px -60% 0px', threshold: [0, 0.2, 0.5] }) : null;
  function observe() { if (!io) return; io.disconnect(); document.querySelectorAll('.v2-sec').forEach((s) => io.observe(s)); }
  window.addEventListener('hashchange', () => { render(); observe(); });
  render(); observe();
})();
