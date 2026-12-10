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


def entry(it: dict, meta: str = "") -> dict:
    u = it.get("u") or (f"/videos/#/w/{it['v']}" if it["t"] == "video" else "")
    return {"name": it["n"], "url": u, "ext": bool(it.get("e")), "by": it.get("by", ""), "note": it.get("d", ""), "icon": icon_of(it), "meta": meta,
            "type": it["t"], "fields": it["f"]}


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
            "meta": ("must read · " if st.get("must") else st["kind"] + " · ") + f"{st['h']:g} h", "type": "step", "fields": []}


# -------------------------------------------------------------------------------- lists
def build_lists(items: list, tracks: list, ranked: list, hn_by_id: dict) -> list:
    F = FIELD_BY_SLUG
    by_type = {}
    for it in items:
        by_type.setdefault(it["t"], []).append(it)
    q = lambda it: it.get("qs") or 0  # noqa: E731
    lists = []

    def add(group, slug, title, why, entries, more=None):
        if entries:
            lists.append({"group": group, "slug": slug, "title": title, "why": why, "entries": entries, "more": more})

    # Start here: the beginner plan of each field, must-reads first
    for f, cfg in F.items():
        t = next((x for x in tracks if x["field"] == f), None)
        if not t:
            continue
        units = t["units"].get("beginner", [])
        steps = [i for u in units for i in u["items"] if i.get("must")] + [i for u in units for i in u["items"] if not i.get("must") and i["kind"] in ("watch", "take", "read", "play")]
        seen, es = set(), []
        for s in steps:
            if s["title"] in seen:
                continue
            seen.add(s["title"])
            es.append(step_entry(s))
        why = (t.get("intro") or "").split(". ")[0].rstrip(".") + ". The first things to read and watch, must-reads first."
        add("Start here", f"start-{f}", f"Start here in {cfg['label'].lower() if cfg['label'] != 'AI' else 'AI'}", why, es[:8], f"/v5/#f={f}")

    # Watch
    vids = by_type.get("video", [])
    hn = sorted([v for v in vids if hn_by_id.get(v["v"], 0) >= 2], key=lambda v: (-hn_by_id[v["v"]], -v["s"]))
    add("Watch", "hacker-news-favourites", "Hacker News favourites", "Lectures and talks that Hacker News readers linked more than once, across every field.",
        [entry(v, f"HN ×{hn_by_id[v['v']]} · {human(v['s'])} views") for v in hn[:8]], "/videos/#/hn")
    lect, seen = [], set()
    for v in sorted([v for v in vids if v.get("k") == "Lecture"], key=lambda v: (-q(v), -v["s"])):
        key = v["by"]
        if key in seen:
            continue
        seen.add(key)
        lect.append(v)
    add("Watch", "lectures-worth-your-evenings", "Lectures worth your evenings", "The highest-rated teaching on the site, one per series, picked by how much each lecture explains rather than by views.",
        [entry(v, f"{human(v['s'])} views") for v in lect[:8]], "/v5/search/#t=video&k=Lecture&sort=rank")
    docs = sorted([v for v in vids if v.get("k") == "Documentary"], key=lambda v: -v["s"])
    add("Watch", "documentaries", "Documentaries", "Long films on the people and machines behind each field, for an evening rather than a study session.",
        [entry(v, f"{human(v['s'])} views") for v in docs[:8]], "/v5/search/#t=video&k=Documentary")

    # Read
    res = by_type.get("research", [])
    founding = []
    for f in F:
        xs = sorted([r for r in res if f in r["f"] and r["k"] == "Paper" and r["r"]], key=lambda r: r["r"])
        if xs:
            founding.append(entry(xs[0], f"{F[f]['label']} · {xs[0]['y']}"))
    add("Read", "the-paper-that-started-each-field", "The paper that started each field", "One paper per field: the result everything after it builds on. Read the original before any summary of it.", founding, "/v5/search/#t=research&k=Paper")
    books = sorted([r for r in res if r["k"] == "Textbook"], key=lambda r: (r["r"] or 99, r["n"]))
    add("Read", "textbooks-people-finish", "Textbooks people finish", "The books each field keeps recommending, with the chapters that matter named in the plans.",
        [entry(r, f"{F[r['f'][0]]['label'] if r['f'] else ''} · {r['y']}") for r in books[:8]], "/v5/search/#t=research&k=Textbook")
    essays = sorted([r for r in res if r["k"] in ("Essay", "Lecture notes", "Reference")], key=lambda r: (r["k"] != "Essay", r["r"] or 99))
    add("Read", "essays-and-lecture-notes", "Essays and lecture notes", "Short reads and free notes that explain a field's bets better than its papers do.",
        [entry(r, f"{r['k']} · {r['y']}") for r in essays[:8]], "/v5/search/#t=research&k=Essay")

    # Take
    courses = by_type.get("course", [])
    free = []
    for f in F:
        xs = sorted([c for c in courses if f in c["f"] and c["sl"] == "free" and c.get("u")], key=lambda c: (-(c["s"] + 3 * q(c))))
        if xs:
            free.append(entry(xs[0], f"{F[f]['label']} · free"))
    add("Take", "free-courses-to-intermediate", "Free courses that get you to intermediate", "One free course per field, the one the plans build on. No account, no fee, real problem sets.", free, "/v5/search/#t=course&q=free")

    # Programs, ranked by founder outcomes
    cats = [("Elite Fellowships & Networks", "fellowships-ranked", "Fellowships ranked by founder outcomes", "Fellowships whose alumni most often go on to found frontier companies, from the Frontier Programs index."),
            ("Founder & Venture", "accelerators-ranked", "Accelerators ranked by founder outcomes", "Founder programs by the share of alumni who built a frontier company after them."),
            ("Research & Science", "research-programs-ranked", "Research programs ranked by founder outcomes", "Labs, PhD programs and research fellowships whose alumni founded the most frontier companies."),
            ("Industry & Professional Talent", "industry-programs-ranked", "Industry programs ranked by founder outcomes", "Rotation programs, residencies and early-career tracks that produce founders.")]
    prog_by_name = {p["n"].strip().lower(): p for p in by_type.get("program", [])}
    for cat, slug, title, why in cats:
        rs = sorted([r for r in ranked if r["category"] == cat], key=lambda r: r["rank"])
        es = []
        for r in rs[:8]:
            p = prog_by_name.get(r["name"].strip().lower())
            icon = {"kind": "logo", "src": r["logo"]} if r.get("logo") else icon_of(p) if p else {"kind": "mono", "text": r["name"][:2].upper()}
            es.append({"name": r["name"], "url": r.get("url", ""), "ext": True, "by": r.get("operator", ""), "note": ", ".join(r.get("examples", [])[:3]), "icon": icon,
                       "meta": f"#{r['rank']}" + (f" · {r['hit_rate']}% founders" if r.get("hit_rate") is not None else ""), "type": "program", "fields": []})
        add("Programs", slug, title, why, es, "/programs/#view=ranked")

    # People, per field
    people = by_type.get("person", [])
    for f, cfg in F.items():
        xs = sorted([p for p in people if f in p["f"]], key=lambda p: p["r"] or 99)
        add("People", f"people-{f}", f"People to follow in {cfg['label'] if cfg['label'] == 'AI' else cfg['label'].lower()}", f"The researchers, builders and writers whose work is the primary source in {cfg['name'].lower()}, in editorial order.",
            [entry(p, p["k"].lower()) for p in xs[:8]], f"/people/#f={f}")

    # Explainers
    exp = by_type.get("explainer", [])
    touch = []
    for f in F:
        xs = sorted([x for x in exp if f in x["f"]], key=lambda x: x["r"] or 99)
        if xs:
            touch.append(entry(xs[0], f"{F[f]['label']} · {xs[0]['k'].lower()}"))
    add("Explainers", "explainers-you-can-touch", "Explainers you can touch", "One interactive piece per field where the idea can be played with rather than read about.", touch, "/explainers/")
    sims = sorted([x for x in exp if x["k"] == "Simulation"], key=lambda x: x["r"] or 99)
    add("Explainers", "simulations", "Simulations", "Browser simulators of the real systems: circuits, orbits, folding proteins, qubits.", [entry(x, F[x["f"][0]]["label"] if x["f"] and x["f"][0] in F else "") for x in sims[:8]], "/explainers/#fmt=Simulation")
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


def home(lists: list, generated: str, total: int) -> str:
    groups = []
    for l in lists:
        if l["group"] not in groups:
            groups.append(l["group"])
    rows = []
    for g in groups:
        rows.append(f'<tr class="grp"><td colspan="3">{esc(g)}</td></tr>')
        for l in [x for x in lists if x["group"] == g]:
            inc = "".join(f'<span class="e">{icon_html(e["icon"])}{link(e)}</span>' for e in l["entries"][:INLINE])
            rest = len(l["entries"]) - INLINE
            if rest > 0:
                inc += f'<a class="e more" href="/v6/l/{l["slug"]}/">+{rest} more</a>'
            rows.append(f'<tr><td class="l"><a href="/v6/l/{l["slug"]}/">{esc(l["title"])}</a></td><td class="inc">{inc}</td><td class="n">{len(l["entries"])}</td></tr>')
    body = f"""
<div class="v6-head">
  <h1>Frontier Concepts</h1>
  <p class="sub">Curated lists: the lectures, papers, courses, programs and people behind the frontier technologies. Picked by hand, in order. By <a href="https://x.com/andrewsor_" target="_blank" rel="noopener">@andrewsor_</a>.</p>
  <p class="meta">{len(lists)} lists · updated {generated} · <a href="/v5/search/">or search all {total:,} entries →</a></p>
</div>
<table class="lists">
  <thead><tr><th>List</th><th>Included</th><th class="n">Entries</th></tr></thead>
  <tbody>{''.join(rows)}</tbody>
</table>"""
    return shell("Frontier Concepts · Lists", body, False)


def list_page(l: dict) -> str:
    rows = []
    for i, e in enumerate(l["entries"], 1):
        rows.append(f"""<tr>
  <td class="i">{i:02d}</td>
  <td class="who">{icon_html(e["icon"])}<div><div class="t">{link(e)}</div>{('<div class="by">' + esc(e["by"]) + '</div>') if e["by"] else ''}</div></td>
  <td class="note">{esc(e["note"])}</td>
  <td class="m">{esc(e["meta"])}</td>
</tr>""")
    more = f'<p class="more-link"><a href="{esc(l["more"])}">Everything behind this list →</a></p>' if l.get("more") else ""
    body = f"""
<div class="v6-head">
  <p class="crumb"><a href="/v6/">‹ All lists</a> · <span>{esc(l["group"])}</span></p>
  <h1>{esc(l["title"])}</h1>
  <p class="sub">{esc(l["why"])}</p>
  <p class="meta">{len(l["entries"])} entries · in order</p>
</div>
<table class="entries">
  <tbody>{''.join(rows)}</tbody>
</table>
{more}"""
    return shell(f"{l['title']} · Frontier Concepts", body, True)


def main() -> None:
    c = collect()
    items, tracks = c["items"], c["tracks"]
    apply_enrichment(items)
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
    (DATA / "lists.json").write_text(json.dumps([{k: v for k, v in l.items() if k != "entries"} | {"n": len(l["entries"]), "entries": [{"name": e["name"], "url": e["url"]} for e in l["entries"]]} for l in lists], ensure_ascii=False, indent=1))
    print(f"v6: {len(lists)} lists, {sum(len(l['entries']) for l in lists)} entries -> v6/index.html, v6/l/<slug>/, data/lists.json")


if __name__ == "__main__":
    main()
