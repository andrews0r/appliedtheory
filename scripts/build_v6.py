#!/usr/bin/env python3
"""Build /v6/: the catalogue as curated lists, with the full database one click away.

A home page of lists grouped by purpose (start here, watch, read, take, programs, people,
explainers), each row showing the first few entries inline, each opening its own page.
LISTS below is the editorial spec: title, one line on why, and the rule that picks the entries.
Everything is static HTML, built from the same index as /v5.

Usage: python3 scripts/build_v6.py
"""
from __future__ import annotations

import datetime as dt
import html
import json
import math
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
DATA, OUT = ROOT / "data", ROOT / "v6"
sys.path.insert(0, str(ROOT / "scripts"))
from build_v5 import apply_enrichment, collect  # noqa: E402
from fields import FIELD_BY_SLUG, merge_videos  # noqa: E402

INLINE = 6  # entries shown on the home row
esc = html.escape


def slugify(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def human(n: int) -> str:
    if n >= 1_000_000:
        return f"{n / 1_000_000:.1f}".rstrip("0").rstrip(".") + "M"
    if n >= 1_000:
        return f"{n / 1_000:.0f}K"
    return str(n)


# ----------------------------------------------------------------------------- entries
def icon_of(it: dict) -> dict:
    if it["t"] == "video":
        return {"kind": "thumb", "src": f"https://i.ytimg.com/vi/{it['v']}/default.jpg"}
    if it.get("g"):
        return {"kind": "face" if it["t"] == "person" else "logo", "src": it["g"]}
    w = [x for x in re.sub(r"[^A-Za-z0-9 ]", "", it["t"] == "person" and it["n"] or (it["by"] or it["n"])).split() if x]
    return {"kind": "mono", "text": ((w[0][0] if w else "?") + (w[1][0] if len(w) > 1 else "")).upper()}


LEVELS = ("beginner", "intermediate", "advanced")


def levels_of(lv: str) -> list:
    """'Beginner to advanced' -> all three; 'Intermediate' -> one; '' -> none (shown under every filter)."""
    low = (lv or "").lower()
    got = [l for l in LEVELS if l in low]
    if " to " in low and len(got) >= 2:
        a, b = LEVELS.index(got[0]), LEVELS.index(got[-1])
        got = list(LEVELS[a:b + 1])
    return got


def entry(it: dict, meta: str = "") -> dict:
    u = it.get("u") or (f"/videos/#/w/{it['v']}" if it["t"] == "video" else "")
    return {"name": it["n"], "url": u, "ext": bool(it.get("e")), "by": it.get("by", ""), "note": it.get("d", ""), "icon": icon_of(it), "meta": meta,
            "type": it["t"], "fields": it["f"], "lv": levels_of(it.get("lv", ""))}


BY_NAME: dict = {}  # normalised catalogue name -> item, so a curriculum step can borrow its logo


def step_entry(st: dict) -> dict:
    """A curriculum step, from the compiler payload."""
    icon = {"kind": "mono", "text": {"watch": "▶", "read": "¶", "take": "◆", "play": "◐", "follow": "@", "build": "⌘", "challenge": "!", "join": "+", "attend": "◇", "apply": "→"}.get(st["kind"], "·")}
    m = re.search(r"/videos/#/w/([A-Za-z0-9_-]{11})", st.get("href") or "")
    if m:
        icon = {"kind": "thumb", "src": f"https://i.ytimg.com/vi/{m.group(1)}/default.jpg"}
    else:
        it = BY_NAME.get(slugify(st["title"]))
        if it and it.get("g"):
            icon = icon_of(it)
    return {"name": st["title"], "url": st.get("href", ""), "ext": bool(st.get("ext")), "by": st.get("by", ""), "note": st.get("note", ""), "icon": icon,
            "meta": ("must read · " if st.get("must") else st["kind"] + " · ") + f"{st['h']:g} h", "type": "step", "fields": [], "lv": [st["level"]] if st.get("level") else []}


# -------------------------------------------------------------------------------- lists
def build_lists(items: list, tracks: list, ranked: list, hn_by_id: dict) -> list:
    F = FIELD_BY_SLUG
    by_type = {}
    for it in items:
        by_type.setdefault(it["t"], []).append(it)
    q = lambda it: it.get("qs") or 0  # noqa: E731
    best = lambda v: -(math.log10(v["s"] + 1) + 1.2 * q(v))  # noqa: E731
    lists = []

    def add(group, slug, title, why, entries, more=None, field=""):
        if entries:
            lists.append({"group": group, "field": field, "slug": slug, "title": title, "why": why, "entries": entries, "more": more, "sections": [], "total": len(entries), "topics": []})

    vids, res, courses, progs, people, exp = (by_type.get(k, []) for k in ("video", "research", "course", "program", "person", "explainer"))
    APPLY = ("Fellowship", "Research", "Internship", "Accelerator", "Competition")

    # ---- one group per field; one row per subfield, with its topics and suggested content
    tax = json.loads((DATA / "taxonomy.json").read_text())
    rank_of = {"video": lambda v: -(math.log10(v["s"] + 1) + 1.2 * q(v)), "course": lambda c: -(c["s"] + 3 * q(c)), "program": lambda p_: -(p_["s"] + 3 * q(p_)),
               "research": lambda r: (r["r"] or 99), "explainer": lambda x: (x["r"] or 99), "person": lambda x: (x["r"] or 99)}
    TYPE_WORD = {"video": "watch", "research": "read", "course": "take", "explainer": "play", "program": "apply", "person": "follow"}
    for fdef in tax["fields"]:
        f = fdef["slug"]
        if f not in F:
            continue
        cfg = F[f]
        g = cfg["label"]
        ftracks = [t for t in tracks if t["field"] == f]
        for tr in fdef["tracks"]:
            for sf in tr["subfields"]:
                slug, topics = sf["slug"], sf["topics"]
                # the hand-written steps for this subfield, across levels, must-reads first
                steps, seen = [], set()
                for t in ftracks:
                    for lv in ("beginner", "intermediate", "advanced"):
                        for u in t["units"].get(lv, []):
                            for it in u["items"]:
                                if it.get("sub") == slug and it["title"] not in seen and it["kind"] in ("read", "watch", "take", "play"):
                                    seen.add(it["title"])
                                    steps.append(it)
                steps.sort(key=lambda it: (not it.get("must"), ("beginner", "intermediate", "advanced").index(it["level"])))
                cat = [it for it in items if it.get("sf") == slug and f in it["f"] and it.get("u")]
                by_t = {}
                for it in cat:
                    by_t.setdefault(it["t"], []).append(it)
                for t_, xs in by_t.items():
                    xs.sort(key=rank_of[t_])
                step_titles = {slugify(x["title"]) for x in steps}
                # inline picks: up to two must-reads, then the best of each type, then more lectures and papers
                picks = [step_entry(x) for x in steps if x.get("must")][:2]
                used = {slugify(x["title"]) for x in steps if x.get("must")}
                for t_ in ("video", "research", "course", "explainer", "program", "person"):
                    for it in by_t.get(t_, []):
                        if slugify(it["n"]) in used:
                            continue
                        used.add(slugify(it["n"]))
                        picks.append(entry(it, TYPE_WORD[t_]))
                        break
                for t_ in ("video", "research", "course"):
                    for it in by_t.get(t_, [])[1:3]:
                        if len(picks) >= 8:
                            break
                        if slugify(it["n"]) in used:
                            continue
                        used.add(slugify(it["n"]))
                        picks.append(entry(it, TYPE_WORD[t_]))
                # the page: start with the steps, then one section per topic with everything suggested under it
                sections = []
                if steps:
                    sections.append({"title": "Start with", "entries": [step_entry(x) for x in steps[:8]]})
                for tp in topics:
                    xs = [it for it in cat if it.get("tp") == tp and slugify(it["n"]) not in step_titles]
                    xs.sort(key=lambda it: (("research", "video", "course", "explainer", "program", "person").index(it["t"]), rank_of[it["t"]](it)))
                    # interleave: best two of each type first, then the rest
                    head, tail, cnt = [], [], {}
                    for it in xs:
                        cnt[it["t"]] = cnt.get(it["t"], 0) + 1
                        (head if cnt[it["t"]] <= 2 else tail).append(it)
                    es = [entry(it, TYPE_WORD[it["t"]] + (" · " + it["sl"] if it["t"] in ("course", "program") and it.get("sl") else "")) for it in head + tail][:12]
                    if es:
                        sections.append({"title": tp, "entries": es})
                total = sum(len(x["entries"]) for x in sections)
                why = f"{len(topics)} topics: {', '.join(topics)}."
                if picks or sections:
                    lists.append({"group": g, "field": f, "slug": f"{f}-{slug}", "title": sf["name"], "why": why, "topics": topics, "entries": picks, "sections": sections, "total": total,
                                  "more": f"/v5/search/#f={f}&sf={slug}"})

    # ---- across fields
    G = "Across fields"
    hn = sorted([v for v in vids if hn_by_id.get(v["v"], 0) >= 2], key=lambda v: (-hn_by_id[v["v"]], -v["s"]))
    add(G, "hacker-news-favourites", "Hacker News favourites", "Lectures and talks that Hacker News readers linked more than once, across every field.", [entry(v, f"HN ×{hn_by_id[v['v']]} · {human(v['s'])} views") for v in hn[:8]], "/videos/#/hn")
    docs = sorted([v for v in vids if v.get("k") == "Documentary"], key=lambda v: -v["s"])
    add(G, "documentaries", "Documentaries", "Long films on the people and machines behind each field, for an evening rather than a study session.", [entry(v, f"{human(v['s'])} views") for v in docs[:8]], "/v5/search/#t=video&k=Documentary")
    founding = []
    for f in F:
        xs = sorted([r for r in res if f in r["f"] and r["k"] == "Paper" and r["r"]], key=lambda r: r["r"])
        if xs:
            founding.append(entry(xs[0], f"{F[f]['label']} · {xs[0]['y']}"))
    add(G, "the-paper-that-started-each-field", "The paper that started each field", "One paper per field: the result everything after it builds on. Read the original before any summary of it.", founding, "/v5/search/#t=research&k=Paper")
    books = sorted([r for r in res if r["k"] == "Textbook"], key=lambda r: (r["r"] or 99, r["n"]))
    add(G, "textbooks-people-finish", "Textbooks people finish", "The books each field keeps recommending, with the chapters that matter named in the plans.", [entry(r, f"{F[r['f'][0]]['label'] if r['f'] else ''} · {r['y']}") for r in books[:8]], "/v5/search/#t=research&k=Textbook")
    cats = [("Elite Fellowships & Networks", "fellowships-ranked", "Fellowships ranked by founder outcomes", "Fellowships whose alumni most often go on to found frontier companies, from the Frontier Programs index."),
            ("Founder & Venture", "accelerators-ranked", "Accelerators ranked by founder outcomes", "Founder programs by the share of alumni who built a frontier company after them."),
            ("Research & Science", "research-programs-ranked", "Research programs ranked by founder outcomes", "Labs, PhD programs and research fellowships whose alumni founded the most frontier companies."),
            ("Industry & Professional Talent", "industry-programs-ranked", "Industry programs ranked by founder outcomes", "Rotation programs, residencies and early-career tracks that produce founders.")]
    prog_by_name = {p["n"].strip().lower(): p for p in progs}
    for cat, slug, title, why in cats:
        rs = sorted([r for r in ranked if r["category"] == cat], key=lambda r: r["rank"])
        es = []
        for r in rs[:8]:
            p = prog_by_name.get(r["name"].strip().lower())
            icon = {"kind": "logo", "src": r["logo"]} if r.get("logo") else icon_of(p) if p else {"kind": "mono", "text": r["name"][:2].upper()}
            es.append({"name": r["name"], "url": r.get("url", ""), "ext": True, "by": r.get("operator", ""), "note": ", ".join(r.get("examples", [])[:3]), "icon": icon,
                       "meta": f"#{r['rank']}" + (f" · {r['hit_rate']}% founders" if r.get("hit_rate") is not None else ""), "type": "program", "fields": [], "lv": []})
        add(G, slug, title, why, es, "/programs/#view=ranked")
    sims = sorted([x for x in exp if x["k"] == "Simulation"], key=lambda x: x["r"] or 99)
    add(G, "simulations", "Simulations", "Browser simulators of the real systems: circuits, orbits, folding proteins, qubits.", [entry(x, F[x["f"][0]]["label"] if x["f"] and x["f"][0] in F else "") for x in sims[:8]], "/explainers/#fmt=Simulation")
    return lists


# --------------------------------------------------------------------------------- html
def shell(title: str, body: str, crumb: bool) -> str:
    return f"""<!doctype html>
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="robots" content="noindex,nofollow">
<meta name="theme-color" content="#e9e9e7">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/css/styles.css">
<link rel="stylesheet" href="/v6/v6.css">
<script>try {{ var t = localStorage.getItem('fa-theme'); t = t && t.replace(/"/g, ''); if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t); }} catch (e) {{}}</script>
</head>
<body class="v6">
<header class="v6-top">
  <a class="brand" href="/v6/">frontier <em>concepts.</em></a>
  <nav class="v6-nav" aria-label="Sections">
    <a class="{'' if crumb else 'active'}" href="/v6/">Lists</a>
    <a href="/videos/">Videos</a>
    <a href="/v5/search/">Full database</a>
    <a href="/v5/">Plan</a>
    <a href="/about/">About</a>
  </nav>
  <div class="right"><a class="hdr-contribute" href="#" data-modal="contribute">Contribute</a></div>
</header>
<main class="v6-main">
{body}
</main>
<footer class="v6-foot">
  <span>/v6 prototype · curated lists first, the database behind them</span>
  <span><a href="/v5/search/">Search 4,338 entries</a> · <a href="/">Current site</a> · <a href="https://x.com/andrewsor_" target="_blank" rel="noopener">Created by @andrewsor_</a></span>
</footer>
<script src="/js/forms.js"></script>
<script>
(function () {{ // level filter: entries with no stated level stay under every filter; the choice is remembered
  var KEY = 'fc-v6-level', cur = '';
  try {{ cur = localStorage.getItem(KEY) || ''; }} catch (e) {{}}
  var m = (location.hash || '').match(/lv=(beginner|intermediate|advanced)/); if (m) cur = m[1];
  function apply() {{
    document.documentElement.setAttribute('data-lv', cur);
    document.querySelectorAll('[data-lv]').forEach(function (el) {{
      if (el.classList.contains('chip')) {{ el.classList.toggle('active', el.getAttribute('data-lv') === cur); return; }}
      var lv = el.getAttribute('data-lv'); el.hidden = !!(cur && lv && lv.split(' ').indexOf(cur) < 0);
    }});
    try {{ localStorage.setItem(KEY, cur); }} catch (e) {{}}
  }}
  document.addEventListener('click', function (e) {{ var a = e.target.closest('.chip[data-lv]'); if (!a) return; e.preventDefault(); cur = a.getAttribute('data-lv'); apply(); }});
  apply();
}})();
</script>
</body>
</html>
"""


def icon_html(ic: dict) -> str:
    if ic["kind"] == "mono":
        return f'<span class="ic mono">{esc(ic["text"])}</span>'
    return f'<img class="ic {ic["kind"]}" loading="lazy" src="{esc(ic["src"])}" alt="" onerror="this.replaceWith(Object.assign(document.createElement(\'span\'),{{className:\'ic mono\',textContent:\'·\'}}))">'


def link(e: dict, cls: str = "") -> str:
    attrs = ' target="_blank" rel="noopener"' if e["ext"] and e["url"] else ""
    return f'<a class="{cls}" href="{esc(e["url"])}"{attrs}>{esc(e["name"])}</a>' if e["url"] else f'<span class="{cls}">{esc(e["name"])}</span>'


def table(lists: list, groups: list, anchors: bool) -> str:
    rows = []
    for g in groups:
        gid = next((l["field"] for l in lists if l["group"] == g and l["field"]), slugify(g))
        rows.append(f'<tr class="grp" id="{gid}"><td colspan="3"><span>{esc(g)}</span>' + (f'<a class="all" href="/v6/f/{gid}/">Open →</a>' if anchors and gid in FIELD_BY_SLUG else '') + '</td></tr>')
        for l in [x for x in lists if x["group"] == g]:
            inc = "".join(f'<span class="e" data-lv="{" ".join(e.get("lv") or [])}">{icon_html(e["icon"])}{link(e)}</span>' for e in l["entries"][:INLINE])
            rest = l.get("total", len(l["entries"])) - INLINE
            if rest > 0:
                inc += f'<a class="e more" href="/v6/l/{l["slug"]}/">+{rest} more</a>'
            tops = f'<div class="topics">{esc(" · ".join(l["topics"]))}</div>' if l.get("topics") else ""
            rows.append(f'<tr><td class="l"><a href="/v6/l/{l["slug"]}/">{esc(l["title"])}</a>{tops}</td><td class="inc">{inc}</td><td class="n">{l.get("total", len(l["entries"]))}</td></tr>')
    return f"""<table class="lists">
  <thead><tr><th>List</th><th>Included</th><th class="n">Entries</th></tr></thead>
  <tbody>{''.join(rows)}</tbody>
</table>"""


def groups_of(lists: list) -> list:
    out = []
    for l in lists:
        if l["group"] not in out:
            out.append(l["group"])
    return out


def chips(active: str) -> str:
    cs = [('/v6/', 'All', active == '')] + [(f'/v6/f/{f}/', cfg["label"], active == f) for f, cfg in FIELD_BY_SLUG.items()] + [('/v6/#across-fields', 'Across fields', False)]
    lv = '<nav class="v6-chips lv" aria-label="Level"><span class="lab">Level</span>' + ''.join(f'<a class="chip small" href="#" data-lv="{l}">{t}</a>' for l, t in [("", "All"), ("beginner", "Beginner"), ("intermediate", "Intermediate"), ("advanced", "Advanced")]) + '</nav>'
    return '<nav class="v6-chips" aria-label="Fields">' + ''.join(f'<a class="chip small{" active" if on else ""}" href="{h}">{esc(t)}</a>' for h, t, on in cs) + '</nav>' + lv


def home(lists: list, generated: str, total: int) -> str:
    body = f"""
<div class="v6-head">
  <h1>Frontier Concepts</h1>
  <p class="sub">A free and open knowledge base of the fundamental concepts behind the frontier technologies. By <a class="who" href="https://x.com/andrewsor_" target="_blank" rel="noopener"><img class="av" src="/logos/people/andrew-sorohan.jpg" alt="" width="20" height="20">@andrewsor_</a>.</p>
</div>
{chips('')}
{table(lists, groups_of(lists), True)}"""
    return shell("Frontier Concepts · Lists", body, False)


def field_page(f: str, lists: list, generated: str) -> str:
    cfg = FIELD_BY_SLUG[f]
    mine = [l for l in lists if l["field"] == f]
    body = f"""
<div class="v6-head">
  <p class="crumb"><a href="/v6/">‹ All lists</a></p>
  <h1>{esc(cfg["name"])}</h1>
  <p class="sub">{len(mine)} subfields of {esc(cfg["name"].lower())}, each with its topics and the suggested papers, lectures, courses, programs, people and explainers. <a href="/v5/#f={f}">Compile a plan →</a></p>
  <p class="meta">updated {generated} · <a href="/v5/search/#f={f}">everything in {esc(cfg["label"])} →</a></p>
</div>
{chips(f)}
{table(mine, [cfg["label"]], False)}"""
    return shell(f"{cfg['name']} · Lists · Frontier Concepts", body, True)


def entry_rows(entries: list, start: int) -> str:
    rows = []
    for i, e in enumerate(entries, start):
        rows.append(f"""<tr data-lv="{" ".join(e.get("lv") or [])}">
  <td class="i">{i:02d}</td>
  <td class="who"><span class="e">{icon_html(e["icon"])}{link(e)}</span>{('<span class="by">' + esc(e["by"]) + '</span>') if e["by"] else ''}</td>
  <td class="note">{esc(e["note"])}</td>
  <td class="m">{esc(e["meta"])}</td>
</tr>""")
    return "".join(rows)


def list_page(l: dict) -> str:
    if l.get("sections"):
        n, body_rows = 0, []
        for sec in l["sections"]:
            body_rows.append(f'<tr class="sec"><td colspan="4">{esc(sec["title"])}<span>{len(sec["entries"])}</span></td></tr>')
            body_rows.append(entry_rows(sec["entries"], n + 1))
            n += len(sec["entries"])
        more = f'<p class="more-link"><a href="{esc(l["more"])}">Everything tagged with this subfield →</a></p>' if l.get("more") else ""
        body = f"""
<div class="v6-head">
  <p class="crumb"><a href="/v6/">‹ All lists</a> · <a href="/v6/f/{l['field']}/">{esc(l["group"])}</a></p>
  <h1>{esc(l["title"])} <span class="muted">· {esc(FIELD_BY_SLUG[l["field"]]["name"])}</span></h1>
  <p class="sub">{esc(l["why"])}</p>
  <p class="meta">{n} entries · by topic · <a href="/v5/#f={l['field']}">compile a plan →</a></p>
</div>
<nav class="v6-chips lv" aria-label="Level"><span class="lab">Level</span><a class="chip small" href="#" data-lv="">All</a><a class="chip small" href="#" data-lv="beginner">Beginner</a><a class="chip small" href="#" data-lv="intermediate">Intermediate</a><a class="chip small" href="#" data-lv="advanced">Advanced</a></nav>
<table class="entries">
  <thead><tr><th></th><th>Entry</th><th>About</th><th class="m">Detail</th></tr></thead>
  <tbody>{''.join(body_rows)}</tbody>
</table>
{more}"""
        return shell(f"{l['title']} · {FIELD_BY_SLUG[l['field']]['name']} · Frontier Concepts", body, True)
    rows = []
    for i, e in enumerate(l["entries"], 1):
        rows.append(f"""<tr data-lv="{" ".join(e.get("lv") or [])}">
  <td class="i">{i:02d}</td>
  <td class="who"><span class="e">{icon_html(e["icon"])}{link(e)}</span>{('<span class="by">' + esc(e["by"]) + '</span>') if e["by"] else ''}</td>
  <td class="note">{esc(e["note"])}</td>
  <td class="m">{esc(e["meta"])}</td>
</tr>""")
    more = f'<p class="more-link"><a href="{esc(l["more"])}">Everything behind this list →</a></p>' if l.get("more") else ""
    body = f"""
<div class="v6-head">
  <p class="crumb"><a href="/v6/">‹ All lists</a> · <a href="{('/v6/f/' + l['field'] + '/') if l['field'] else '/v6/#across-fields'}">{esc(l["group"])}</a></p>
  <h1>{esc(l["title"])}{(' <span class="muted">· ' + esc(FIELD_BY_SLUG[l["field"]]["name"]) + '</span>') if l["field"] else ''}</h1>
  <p class="sub">{esc(l["why"])}</p>
  <p class="meta">{len(l["entries"])} entries · in order</p>
</div>
<table class="entries">
  <thead><tr><th></th><th>Entry</th><th>About</th><th class="m">Detail</th></tr></thead>
  <tbody>{''.join(rows)}</tbody>
</table>
{more}"""
    return shell(f"{l['title']}{(' · ' + FIELD_BY_SLUG[l['field']]['name']) if l['field'] else ''} · Frontier Concepts", body, True)


def main() -> None:
    c = collect()
    items, tracks = c["items"], c["tracks"]
    apply_enrichment(items)
    for it in items:  # topic -> subfield, as build_v5 does for the search page
        if it.get("tp"):
            for f in it["f"]:
                if (f, it["tp"]) in c["sf_of"]:
                    it["sf"] = c["sf_of"][(f, it["tp"])]
                    break
    progs = json.loads((DATA / "programs.json").read_text())
    videos = merge_videos(json.loads((DATA / "videos.json").read_text()))
    hn_by_id = {v["id"]: (v.get("hn") or {}).get("mentions", 0) for v in videos["videos"]}
    for it in items:
        BY_NAME.setdefault(slugify(it["n"]), it)
    lists = build_lists(items, tracks, progs.get("ranked", []), hn_by_id)
    generated = dt.date.today().isoformat()
    (OUT / "l").mkdir(parents=True, exist_ok=True)
    (OUT / "index.html").write_text(home(lists, generated, len(items)))
    for l in lists:
        d = OUT / "l" / l["slug"]
        d.mkdir(exist_ok=True)
        (d / "index.html").write_text(list_page(l))
    for f in FIELD_BY_SLUG:
        d = OUT / "f" / f
        d.mkdir(parents=True, exist_ok=True)
        (d / "index.html").write_text(field_page(f, lists, generated))
    (DATA / "lists.json").write_text(json.dumps([{k: v for k, v in l.items() if k not in ("entries", "sections")} | {"n": l.get("total", len(l["entries"])), "inline": [e["name"] for e in l["entries"]],
                                                   "sections": [{"title": x["title"], "entries": [{"name": e["name"], "url": e["url"]} for e in x["entries"]]} for x in l.get("sections", [])]} for l in lists], ensure_ascii=False, indent=1))
    print(f"v6: {len(lists)} lists, {sum(len(l['entries']) for l in lists)} entries -> v6/index.html, v6/l/<slug>/, data/lists.json")


if __name__ == "__main__":
    main()
