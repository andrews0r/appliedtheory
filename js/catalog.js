/* Programs, People and Research pages: one dense, sortable table per page, section chosen by
   <body data-section>. Data: data/programs.js (window.FC_PROGRAMS) for Programs (courses and
   programs in one list, filtered by format group), data/library.js (window.FC_LIBRARY) for the
   other two. The tab rows hold a way home, the fields, and the section's own sub-tabs.
   State lives in the hash: #f=ai&fmt=MOOC&cost=free&q=rl&sort=provider&dir=asc&view=ranked */
(function () {
  'use strict';
  const SECTION = ['programs', 'people', 'research', 'explainers'].includes(document.body.dataset.section) ? document.body.dataset.section : 'programs';
  const LIB = SECTION !== 'programs';
  const D = (LIB ? window.FC_LIBRARY : window.FC_PROGRAMS) || { fields: [], formats: { courses: [], programs: [], short: {} }, kinds: {}, courses: [], programs: [], people: [], research: [], ranked: [], rankedCategories: [] };
  const ITEMS = LIB ? (D[SECTION] || []) : [...(D.courses || []), ...(D.programs || [])];
  const KINDS = LIB ? (D.kinds[SECTION] || []) : D.formats.programs;
  const FILTER_LABEL = { programs: 'Format', people: 'Role', research: 'Format', explainers: 'Format' }[SECTION];
  const FIELDS = [...(D.fields || []), ...((D.sectionFields || {})[SECTION] || [])];
  const MERGE = D.merge || {};
  const $ = (s, el = document) => el.querySelector(s);
  const main = $('#main');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const TITLE = { programs: 'Programs', people: 'People', research: 'Research', explainers: 'Interactive explainers' };
  const BLURB = {
    programs: 'Everything you take or join to learn a field: courses and self-study texts, live courses and bootcamps, degrees, fellowships and residencies, internships, research training and labs, accelerators, competitions and communities.',
    people: 'Who to follow and learn from: the researchers, builders and writers whose work is the primary source. In editorial order within each field, with where to find them.',
    explainers: 'Where a frontier idea can be touched rather than read about: simulations, visual essays, interactive textbooks and visualizers, in editorial order within each field, plus the foundations they rest on and the tools they are built with.',
    research: 'What each field is built on: the papers, textbooks, lecture notes and essays to read before the summaries of them: editorial picks first, then the papers Hacker News readers upvoted most, with the discussion a click away.',
  };
  const field = (slug) => FIELDS.find((f) => f.slug === slug);
  const fieldLabel = (slug) => (field(slug) || {}).label || slug;

  // ------------------------------------------------------------------ state
  const KEYS = ['f', 'fmt', 'cost', 'mode', 'q', 'sort', 'dir', 'view', 'cat', 'src', 'lv'];
  function state() {
    const p = new URLSearchParams(location.hash.replace(/^#/, ''));
    const s = {}; for (const k of KEYS) s[k] = p.get(k) || '';
    s.f = MERGE[s.f] || s.f || 'all'; s.n = +(p.get('n') || 30); s.q = s.q.trim();
    return s;
  }
  function link(patch) {
    const s = { ...state(), ...patch };
    const p = new URLSearchParams();
    for (const k of KEYS) if (s[k] && !(k === 'f' && s[k] === 'all')) p.set(k, s[k]);
    if (patch.n) p.set('n', patch.n);
    return '#' + p.toString();
  }
  const go = (patch) => { location.hash = link(patch); };

  // ------------------------------------------------------------------- bits
  function logo(item, name) {
    const initials = name.replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
    // Real provider logo when one is in /logos/; the monogram shows until it loads and stays if there is none.
    const img = item.logo ? `<img loading="lazy" src="${esc(item.logo)}" alt="" onload="this.classList.add('ok')">` : '';
    return `<span class="logo sm ${item.logo ? 'has' : ''}" aria-hidden="true"><span class="mono">${esc(initials)}</span>${img}</span>`;
  }
  const kslug = (label) => String(label || '').toLowerCase().replace(/[^a-z]+/g, '-');
  const tag = (label, href) => href ? `<a class="tag" data-k="${kslug(label)}" href="${href}">${esc(label)}</a>` : `<span class="tag" data-k="${kslug(label)}">${esc(label)}</span>`;
  // Phone rows only (hidden on desktop): one small circle per field, like the avatars in a team column.
  const FD = { ai: 'AI', robotics: 'RO', quantum: 'QU', space: 'SP', biotech: 'BI', semiconductors: 'HW', nanotech: 'NA' };
  const fdots = (i) => `<td class="fd">${(i.fields || [i.field]).filter((f) => FD[f]).slice(0, 3).map((f) => `<i class="fd-${f}" title="${esc((FIELDS.find((x) => x.slug === f) || {}).label || f)}">${FD[f]}</i>`).join('')}</td>`;
  const chip = (label, href, active, n) => `<a class="chip small ${active ? 'active' : ''}" href="${href}">${esc(label)}${n != null ? ` <span>${n}</span>` : ''}</a>`;
  function th(label, key, s, cls = '') {
    const active = s.sort === key;
    const dir = active ? s.dir || 'asc' : '';
    const next = active && dir === 'asc' ? 'desc' : 'asc';
    return `<th class="${cls} ${active ? 'sorted' : ''}"><a href="${link({ sort: key, dir: next })}">${esc(label)}<span class="arrow">${active ? (dir === 'asc' ? '↑' : '↓') : '↕'}</span></a></th>`;
  }
  const ext = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`;

  // ------------------------------------------------------------------- tabs
  function renderTabs(s) {
    const tab = (href, label, active, n) => `<a class="chip ${active ? 'active' : ''}" href="${href}">${esc(label)}${n != null ? ` <span>${n}</span>` : ''}</a>`;
    let html = `<div class="tabs-row"><a class="chip back" href="/" title="Applied Theory home">‹ Home</a>` + tab(link({ f: 'all', n: 0 }), 'All', s.f === 'all');
    for (const f of FIELDS) html += tab(link({ f: f.slug }), f.label, s.f === f.slug);
    html += '</div><div class="tabs-row secondary">';
    const ranked = SECTION === 'programs' && s.view === 'ranked';
    const base = ITEMS.filter((i) => s.f === 'all' || (i.fields || [i.field]).includes(s.f));
    const count = {}; for (const i of base) for (const x of (LIB ? i.kinds : (i.fmts || [i.fmt]))) count[x] = (count[x] || 0) + 1;
    html += `<span class="tabs-label">${FILTER_LABEL}</span>`;
    for (const x of KINDS) if (count[x]) html += tab(link({ fmt: s.fmt === x && !ranked ? '' : x, view: '', cat: '', n: 0 }), x, s.fmt === x && !ranked, count[x]);
    if (SECTION === 'programs') html += `<span class="tabs-gap"></span>` + tab(link({ view: ranked ? '' : 'ranked', fmt: '', cost: '', n: 0 }), 'Ranked by founder outcomes', ranked, D.ranked.length);
    html += '</div>';
    $('#tabs').innerHTML = html;
  }

  // -------------------------------------------------------------- main table
  function mainTable(s) {
    let items = ITEMS.slice();
    if (s.f !== 'all') items = items.filter((i) => (i.fields || [i.field]).includes(s.f));
    if (s.fmt) items = items.filter((i) => (i.fmts || [i.fmt]).includes(s.fmt));
    if (s.cost) items = items.filter((i) => i.cost === s.cost);
    if (s.mode) items = items.filter((i) => i.mode === s.mode);
    if (s.lv) items = items.filter((i) => (i.level || '').toLowerCase().includes(s.lv));
    if (s.q) { const terms = s.q.toLowerCase().split(/\s+/); items = items.filter((i) => { const hay = (i.name + ' ' + i.provider + ' ' + i.note + ' ' + i.fmt + ' ' + (i.topic || '') + ' ' + (i.level || '') + ' ' + fieldLabel(i.field)).toLowerCase(); return terms.every((t) => hay.includes(t)); }); }
    const cmp = {
      rank: (a, b) => a.rank - b.rank || b.sources - a.sources,
      name: (a, b) => a.name.localeCompare(b.name),
      provider: (a, b) => a.provider.localeCompare(b.provider) || a.rank - b.rank,
      format: (a, b) => a.fmt.localeCompare(b.fmt) || a.rank - b.rank,
      field: (a, b) => fieldLabel(a.field).localeCompare(fieldLabel(b.field)) || a.rank - b.rank,
      cost: (a, b) => (a.cost || 'zz').localeCompare(b.cost || 'zz') || a.rank - b.rank,
      level: (a, b) => (a.level || 'zz').localeCompare(b.level || 'zz') || a.rank - b.rank,
      mode: (a, b) => (a.mode || 'zz').localeCompare(b.mode || 'zz') || a.rank - b.rank,
    }[s.sort] || ((a, b) => (b.score || 0) - (a.score || 0) || a.rank - b.rank || b.sources - a.sources);
    items.sort(cmp);
    if (!s.sort && !s.q && s.f === 'all') items = interleave(items, (i) => i.field);
    if (s.dir === 'desc') items.reverse();

    const base = ITEMS.filter((i) => s.f === 'all' || (i.fields || [i.field]).includes(s.f));
    const modeCount = {}; for (const i of base) if (i.mode) modeCount[i.mode] = (modeCount[i.mode] || 0) + 1;
    const lvCount = {}; for (const i of base) for (const x of ['beginner', 'intermediate', 'advanced']) if ((i.level || '').toLowerCase().includes(x)) lvCount[x] = (lvCount[x] || 0) + 1;
    const filtered = !!(s.fmt || s.cost || s.mode || s.lv || s.q || s.f !== 'all');
    const MODE_TITLE = { text: 'Stated in the source notes', page: "Read from the program's own page", domain: 'Hosted on an online platform', format: 'Derived from the format; not verified', guess: 'Assumed from what most entries of this format turned out to be; not verified' };

    const rows = items.slice(0, s.n).map((i) => `<tr>
        <td class="name" title="${esc(i.provider)}">${logo(i, i.provider || i.name)}${i.url ? ext(i.url, i.name) : esc(i.name)}</td>
        <td class="mono-cell" title="${esc(i.provider)}">${esc(i.provider)}</td>
        <td>${(i.fmts || [i.fmt]).map((x) => tag(x, link({ fmt: x, n: 0 }))).join('')}${(i.kinds || []).filter((k) => !(i.fmts || [i.fmt]).includes(k)).length ? `<span class="kind">${esc((i.kinds || []).filter((k) => !(i.fmts || [i.fmt]).includes(k)).join(', '))}</span>` : ''}</td>
        <td class="mono-cell mode ${i.mode_src === 'format' || i.mode_src === 'guess' ? 'derived' : ''}" title="${MODE_TITLE[i.mode_src] || ''}">${esc(i.mode || '')}</td>
        <td class="note wide" title="${esc(i.note)}">${i.topic ? `<span class="tag topic">${esc(i.topic)}</span> ` : ''}${esc(i.note)}</td>${fdots(i)}
      </tr>`).join('');

    return `
      <div class="filters">
        <div class="filter-row"><span class="filter-label">Where</span>${['online', 'in person', 'hybrid'].filter((x) => modeCount[x]).map((x) => chip(x, link({ mode: s.mode === x ? '' : x, n: 0 }), s.mode === x, modeCount[x])).join('')}</div>
        ${['beginner', 'intermediate', 'advanced'].some((x) => lvCount[x]) ? `<div class="filter-row"><span class="filter-label">Level</span>${['beginner', 'intermediate', 'advanced'].filter((x) => lvCount[x]).map((x) => chip(x, link({ lv: s.lv === x ? '' : x, n: 0 }), s.lv === x, lvCount[x])).join('')}</div>` : ''}
        <div class="filter-row">
          <span class="filter-meta">${filtered ? `<a href="${link({ f: 'all', fmt: '', cost: '', mode: '', lv: '', q: '', n: 0 })}">Clear all</a> · ` : ''}${s.sort ? `<a href="${link({ sort: '', dir: '', n: 0 })}">Reset sort</a> · ` : ''}${Math.min(items.length, s.n)} of ${items.length} shown</span>
        </div>
      </div>
      <div class="table-wrap"><table class="table">
        <thead><tr>${th('Name', 'name', s, 'name')}${th('Provider', 'provider', s)}${th('Format', 'format', s)}${th('Where', 'mode', s)}<th>About</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5" class="empty-row">Nothing matches. Clear a filter or try another word.</td></tr>'}</tbody>
      </table></div>
      ${items.length > s.n ? `<div class="more"><a class="pill-btn" href="${link({ n: s.n + 30 })}">Show more</a></div>` : ''}`;
  }

  // ----------------------------------------------------- people + research
  function libraryTable(s) {
    let items = ITEMS.slice();
    if (s.f !== 'all') items = items.filter((i) => i.fields.includes(s.f));
    if (s.fmt) items = items.filter((i) => i.kinds.includes(s.fmt));
    if (s.src) items = items.filter((i) => i.source === s.src);
    if (s.q) { const terms = s.q.toLowerCase().split(/\s+/); items = items.filter((i) => { const hay = [i.name, i.role, i.org, i.by, i.authors, i.year, i.kind, i.note, i.domain, i.topic, i.level, fieldLabel(i.field)].join(' ').toLowerCase(); return terms.every((t) => hay.includes(t)); }); }
    const byRank = (a, b) => fieldOrder(a.field) - fieldOrder(b.field) || a.rank - b.rank;
    const hnCell = (i) => i.hn_points ? `<a href="https://news.ycombinator.com/item?id=${esc(i.hn_id)}" target="_blank" rel="noopener" title="${i.hn_comments} comments on Hacker News">${i.hn_points.toLocaleString()}</a>` : '';
    const cmp = {
      name: (a, b) => a.name.localeCompare(b.name),
      kind: (a, b) => a.kind.localeCompare(b.kind) || byRank(a, b),
      field: byRank,
      org: (a, b) => (a.org || a.by || 'zz').localeCompare(b.org || b.by || 'zz') || byRank(a, b),
      year: (a, b) => (a.year || 0) - (b.year || 0) || byRank(a, b),
      authors: (a, b) => (a.authors || '').localeCompare(b.authors || '') || byRank(a, b),
      hn: (a, b) => (b.hn_points || 0) - (a.hn_points || 0) || byRank(a, b),
    }[s.sort] || byRank;
    items.sort(cmp);
    if (!s.sort && !s.q && s.f === 'all') items = interleave(items, (i) => i.field);
    if (s.dir === 'desc') items.reverse();
    const base = ITEMS.filter((i) => s.f === 'all' || i.fields.includes(s.f));
    const filtered = !!(s.fmt || s.src || s.q || s.f !== 'all');
    const srcCount = {}; for (const i of base) if (i.source) srcCount[i.source] = (srcCount[i.source] || 0) + 1;
    const fieldTags = (i) => i.fields.map((x) => tag(fieldLabel(x), link({ f: x, n: 0 }))).join('');
    const kindTags = (i) => i.kinds.map((x) => tag(x, link({ fmt: s.fmt === x ? '' : x, n: 0 }))).join('');
    let head, rows;
    if (SECTION === 'people') {
      const follow = (i) => [i.site ? ext(i.site, i.domain) : '', i.x ? ext('https://x.com/' + i.x, '@' + i.x) : '', i.youtube ? ext(i.youtube, 'YouTube') : ''].filter(Boolean).join(' · ');
      head = `${th('Person', 'name', s, 'name')}${th('Role', 'org', s)}<th>About</th><th>Follow</th>`;
      rows = items.slice(0, s.n).map((i) => `<tr>
        <td class="name">${logo(i, i.name).replace('class="logo sm', 'class="logo sm round')}${ext(i.url, i.name)}</td>
        <td class="note" title="${esc(i.role)}${i.org ? ' · ' + esc(i.org) : ''}">${esc(i.role)}${i.org ? ` <span class="muted">· ${esc(i.org)}</span>` : ''}</td>
        <td class="note wide" title="${esc(i.note)}">${i.topic ? `<span class="tag topic">${esc(i.topic)}</span> ` : ''}${esc(i.note)}</td>
        <td class="mono-cell">${follow(i)}</td>${fdots(i)}
      </tr>`).join('');
    } else if (SECTION === 'explainers') {
      head = `${th('Name', 'name', s, 'name')}${th('By', 'org', s)}<th>About</th>`;
      rows = items.slice(0, s.n).map((i) => `<tr>
        <td class="name">${logo(i, i.name)}${ext(i.url, i.name)}</td>
        <td class="mono-cell" title="${esc(i.by)}">${esc(i.by)}</td>
        <td class="note wide" title="${esc(i.note)}">${i.topic ? `<span class="tag topic">${esc(i.topic)}</span> ` : ''}${esc(i.note)}</td>${fdots(i)}
      </tr>`).join('');
    } else {
      head = `${th('Title', 'name', s, 'name')}${th('Authors', 'authors', s)}${th('Year', 'year', s, 'num')}<th>About</th>${th('HN', 'hn', s, 'num')}`;
      rows = items.slice(0, s.n).map((i) => `<tr>
        <td class="name">${ext(i.url, i.name)}</td>
        <td class="mono-cell">${esc(i.authors)}</td>
        <td class="mono-cell num">${i.year}</td>
        <td class="note wide" title="${esc(i.note)}">${i.topic ? `<span class="tag topic">${esc(i.topic)}</span> ` : ''}${esc(i.note)}</td>
        <td class="mono-cell num" data-l="HN">${hnCell(i)}</td>${fdots(i)}
      </tr>`).join('');
    }
    const cols = SECTION === 'research' ? 5 : SECTION === 'people' ? 4 : 3;
    return `
      <div class="filters">
        ${D.sources && Object.keys(srcCount).length > 1 ? `<div class="filter-row"><span class="filter-label">Source</span>${Object.keys(D.sources).filter((x) => srcCount[x]).map((x) => chip(D.sources[x], link({ src: s.src === x ? '' : x, n: 0 }), s.src === x, srcCount[x])).join('')}</div>` : ''}
        <div class="filter-row">
          <span class="filter-meta">${filtered ? `<a href="${link({ f: 'all', fmt: '', src: '', q: '', n: 0 })}">Clear all</a> · ` : ''}${s.sort ? `<a href="${link({ sort: '', dir: '', n: 0 })}">Reset sort</a> · ` : ''}${Math.min(items.length, s.n)} of ${items.length} shown</span>
        </div>
      </div>
      <div class="table-wrap"><table class="table">
        <thead><tr>${head}</tr></thead>
        <tbody>${rows || `<tr><td colspan="${cols}" class="empty-row">Nothing matches. Clear a filter or try another word.</td></tr>`}</tbody>
      </table></div>
      ${items.length > s.n ? `<div class="more"><a class="pill-btn" href="${link({ n: s.n + 30 })}">Show more</a></div>` : ''}`;
  }
  const fieldOrder = (slug) => { const i = FIELDS.findIndex((f) => f.slug === slug); return i < 0 ? 99 : i; };
  // The All view: take the fields in turn, each in its own order, so the first page is each field's strongest
  // entries rather than one field's long tail. Items keep their relative order within a field.
  function interleave(items, fieldOf) {
    const buckets = new Map();
    for (const i of items) { const f = fieldOf(i); if (!buckets.has(f)) buckets.set(f, []); buckets.get(f).push(i); }
    const order = [...buckets.keys()].sort((a, b) => fieldOrder(a) - fieldOrder(b));
    const out = []; let left = items.length;
    for (let k = 0; left > 0; k++) for (const f of order) { const b = buckets.get(f); if (k < b.length) { out.push(b[k]); left--; } }
    return out;
  }

  // ------------------------------------------------------------ ranked table
  function rankedTable(s) {
    let rs = D.ranked.slice();
    if (s.cat) rs = rs.filter((r) => r.category === s.cat);
    if (s.q) { const terms = s.q.toLowerCase().split(/\s+/); rs = rs.filter((r) => { const hay = (r.name + ' ' + r.operator + ' ' + r.kind + ' ' + r.examples.join(' ')).toLowerCase(); return terms.every((t) => hay.includes(t)); }); }
    const cmp = {
      name: (a, b) => a.name.localeCompare(b.name),
      operator: (a, b) => a.operator.localeCompare(b.operator),
      hit: (a, b) => (b.hit_rate || -1) - (a.hit_rate || -1),
      alumni: (a, b) => (b.alumni || -1) - (a.alumni || -1),
    }[s.sort] || ((a, b) => a.category.localeCompare(b.category) || a.rank - b.rank);
    rs.sort(cmp);
    if (s.dir === 'desc') rs.reverse();
    const catCount = {}; for (const r of D.ranked) catCount[r.category] = (catCount[r.category] || 0) + 1;
    const rows = rs.map((r) => `<tr>
        <td class="mono-cell num rank">${String(r.rank).padStart(2, '0')}</td>
        <td class="name">${logo(r, r.operator || r.name)}${r.url ? ext(r.url, r.name) : esc(r.name)}${r.candidate ? ' <span class="tag" title="Candidate, under editorial review">candidate</span>' : ''}</td>
        <td class="mono-cell">${esc(r.operator)}</td>
        <td>${tag(r.type || r.category, link({ cat: s.cat === r.category ? '' : r.category }))}</td>
        <td class="note">${esc(r.examples.join(', '))}</td>
        <td class="mono-cell num" data-l="Hit rate">${r.hit_rate != null ? r.hit_rate + '%' : ''}</td>
        <td class="mono-cell num" data-l="Alumni">${r.alumni != null ? r.alumni.toLocaleString() : ''}</td>
      </tr>`).join('');
    return `
      <div class="filters">
        <div class="filter-row"><span class="filter-label">Category</span>${D.rankedCategories.map((c) => chip(c, link({ cat: s.cat === c ? '' : c }), s.cat === c, catCount[c])).join('')}
          <span class="filter-meta">${s.cat || s.q ? `<a href="${link({ cat: '', q: '' })}">Clear all</a> · ` : ''}${s.sort ? `<a href="${link({ sort: '', dir: '' })}">Reset sort</a> · ` : ''}${rs.length} of ${D.ranked.length} shown</span></div>
        <p class="filter-note">Programs ranked within each category by how often their alumni go on to found frontier companies, from the Frontier Programs index. Hit rate is the share of tracked alumni who founded one; alumni is the tracked population.</p>
      </div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th class="num">#</th>${th('Program', 'name', s, 'name')}${th('Operator', 'operator', s)}<th>Format</th><th>Alumni companies</th>${th('Hit rate', 'hit', s, 'num')}${th('Alumni', 'alumni', s, 'num')}</tr></thead>
        <tbody>${rows || '<tr><td colspan="7" class="empty-row">Nothing matches.</td></tr>'}</tbody>
      </table></div>`;
  }

  // ----------------------------------------------------------------- render
  function render() {
    const y0 = window.scrollY || 0;
    const s = state();
    renderTabs(s);
    const f = s.f !== 'all' ? field(s.f) : null;
    const ranked = SECTION === 'programs' && s.view === 'ranked';
    let html = `<header class="page-head">
      <h1>${TITLE[SECTION]}${f ? ' <span class="muted">·</span> ' + esc(f.name) : ''}</h1>
      <p class="blurb">${BLURB[SECTION]}${f ? ` · <a href="/learn/${f.slug}/">How to learn ${esc(f.label.toLowerCase())} →</a>` : ' · <a href="/learn/">How to learn each field →</a>'}</p>
    </header>`;
    html += ranked ? rankedTable(s) : LIB ? libraryTable(s) : mainTable(s);
    main.innerHTML = html;
    document.title = `${TITLE[SECTION]}${f ? ' · ' + f.name : ''}${ranked ? ' · Ranked' : ''} · Applied Theory`;
    $('#search-input').value = s.q;
    if (/[#&]n=/.test(location.hash)) window.scrollTo(0, y0); else window.scrollTo(0, 0); // Show more keeps the reader where they were
  }

  // ----------------------------------------------------------------- events
  $('#theme-btn').addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    store.set('fa-theme', next);
  });
  $('#search-form').addEventListener('submit', (e) => { e.preventDefault(); go({ q: $('#search-input').value.trim(), n: 0 }); });
  window.addEventListener('hashchange', render);
  render();
})();
