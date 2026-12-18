#!/usr/bin/env python3
"""Build the curated pages: fields, subfields by topic, the across-field lists, the overview at /v1/, and
data/home_picks.js, which the front page (index.html, hand-written) reads for its suggestions.

A home page of lists grouped by purpose (start here, watch, read, take, programs, people,
explainers), each row showing the first few entries inline, each opening its own page.
LISTS below is the editorial spec: title, one line on why, and the rule that picks the entries.
Everything is static HTML, built from the same index as the search page.

Usage: python3 scripts/build_home.py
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
DATA, OUT = ROOT / "data", ROOT
sys.path.insert(0, str(ROOT / "scripts"))
from build_search import apply_enrichment, collect  # noqa: E402
from fields import FIELD_BY_SLUG, merge_videos, join_band, join_cta  # noqa: E402
import enrich  # noqa: E402

INLINE = 6  # entries shown on the home row
esc = html.escape


def dkey(name: str) -> str:
    """One line per work: drop course codes, parentheticals and subtitles before comparing."""
    n = re.sub(r"\(.*?\)", " ", name.lower())
    n = re.sub(r"^\s*((cs|ee|me|ap|rob|aa|ece)\s?\d+[a-z]?|\d+\.\d+[a-z]?|\d+[a-z]?)\s*[:.-]?\s+", "", n)
    n = n.split(":")[0].split(" | ")[0]
    return re.sub(r"[^a-z0-9]+", " ", n).strip()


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
            "type": it["t"], "fields": it["f"], "lv": levels_of(it.get("lv", "")),
            "kind": it.get("k", ""), "kk": it.get("kk", ""), "mode": it.get("m", ""), "year": str(it.get("y", "") or ""), "cost": it.get("sl", "") if it["t"] in ("course", "program") else "", "len": it.get("l", 0)}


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

    overrides = json.loads((DATA / "list_overrides.json").read_text()) if (DATA / "list_overrides.json").exists() else {}

    def with_overrides(slug, entries):
        """data/list_overrides.json: hand edits to a list, remove by name and add entries ("first": true puts one at the top)."""
        o = overrides.get(slug)
        if o:
            drop = {dkey(n) for n in o.get("remove", [])}
            entries = [e for e in entries if dkey(e["name"]) not in drop]
            for x in o.get("add", []):
                e = {"name": x["name"], "url": x["url"], "ext": True, "by": x.get("by", ""), "note": x.get("note", ""), "meta": x.get("meta", ""),
                     "icon": {"kind": "logo", "src": x["logo"]} if x.get("logo") else {"kind": "mono", "text": x["name"][:2].upper()}, "type": "program", "fields": [], "lv": [],
                     "kind": x.get("kind", "Accelerator"), "mode": x.get("mode", ""), "cost": x.get("cost", ""), "year": "", "len": 0, "ov": True}
                entries.insert(0, e) if x.get("first") else entries.append(e)
        return entries

    def add(group, slug, title, why, entries, more=None, field="", sections=None):
        entries = with_overrides(slug, entries)
        if entries:
            lists.append({"group": group, "field": field, "slug": slug, "title": title, "why": why, "entries": entries, "more": more, "sections": sections or [],
                          "total": sum(len(x["entries"]) for x in sections) if sections else len(entries), "topics": []})

    vids, res, courses, progs, people, exp = (by_type.get(k, []) for k in ("video", "research", "course", "program", "person", "explainer"))
    APPLY = ("Fellowship", "Research", "Internship", "Accelerator", "Competition")

    # ---- one group per field; one row per subfield, with its topics and suggested content
    #
    # Selection rules, from the audit of 2026-12-10:
    #  - an entry has to be about the topic (topic confidence >= 0.5) and has to teach (quality >= 2 for videos and
    #    courses, >= 1.5 for papers mined from Hacker News; editorial picks always qualify);
    #  - programs are field-level, not topic-level, so they stay out of topic suggestions; one person per subfield at most;
    #  - one line per work: a book that is also a course and an explainer appears once, the strongest form wins;
    #  - order is one score across types, so the strongest item leads whatever its type, with no type taking more
    #    than two of the first four places.
    tax = json.loads((DATA / "taxonomy.json").read_text())
    TYPE_WORD = {"video": "watch", "research": "read", "course": "take", "explainer": "play", "program": "apply", "person": "follow"}
    LEARN_TYPES = ("video", "research", "course", "explainer")
    conf_rows = enrich.rows()

    def tconf(it):
        r = conf_rows.get(enrich.key(it["t"], it["n"], it["by"])) or {}
        return float(r.get("topic_conf") or 0)

    def eligible(it):
        if it["t"] == "program" or not it.get("u"):
            return False
        if it["t"] == "person":
            return tconf(it) >= 0.5
        if tconf(it) < (0.35 if q(it) >= 3 else 0.4 if q(it) >= 2.5 else 0.5):  # the better it teaches, the softer the topic match it needs
            return False
        if it["t"] in ("video", "course"):
            return q(it) >= 2.0
        if it["t"] == "research":
            return it.get("src") == "editorial" or q(it) >= 1.5  # an editorial pick, or a mined paper that teaches
        return True

    def score(it, hand=False):
        """One number across types: how much it teaches, how surely it is about the topic, and the type's own signal.
        hand: the entry is also a step in the hand-written plans, which outranks any model score."""
        s_ = 2.0 * q(it) + 1.5 * tconf(it) + (3.0 if hand else 0.0)
        if it.get("r") and (it["t"] != "research" or it.get("src") == "editorial"):
            s_ += max(0.0, 1.5 - 0.05 * it["r"])  # editorial rank: first picks get a bonus
        if it["t"] == "video":
            s_ += 0.25 * math.log10(it["s"] + 1)
        if it["t"] == "course":
            s_ += 0.03 * it["s"] + (0.3 if it.get("sl") == "free" else 0)
        if it["t"] == "person":
            s_ = 1.5 * tconf(it) + max(0.0, 2.0 - 0.1 * (it["r"] or 20))
        return -s_

    def dkey(name):
        """One line per work: drop course codes, parentheticals and subtitles before comparing."""
        n = re.sub(r"\(.*?\)", " ", name.lower())
        n = re.sub(r"^\s*((cs|ee|me|ap|rob|aa|ece)\s?\d+[a-z]?|\d+\.\d+[a-z]?|\d+[a-z]?)\s*[:.-]?\s+", "", n)
        n = n.split(":")[0].split(" | ")[0]
        return re.sub(r"[^a-z0-9]+", " ", n).strip()

    def diversify(xs, cap=2, window=4):
        head, tail, cnt = [], [], {}
        for it in xs:
            if len(head) < window and cnt.get(it["t"], 0) < cap:
                head.append(it); cnt[it["t"]] = cnt.get(it["t"], 0) + 1
            else:
                tail.append(it)
        return head + tail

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
                                if it.get("sub") == slug and dkey(it["title"]) not in seen and it["kind"] in ("read", "watch", "take", "play"):
                                    seen.add(dkey(it["title"]))
                                    steps.append(it)
                steps.sort(key=lambda it: (not it.get("must"), ("beginner", "intermediate", "advanced").index(it["level"])))
                step_keys = {dkey(x["title"]) for x in steps}
                # the catalogue under this subfield: eligible, one per work, strongest first; a hand-picked step outranks the rest
                cat = sorted([it for it in items if it.get("sf") == slug and f in it["f"] and eligible(it)], key=lambda it: score(it, dkey(it["n"]) in step_keys))
                uniq, seen_k = [], set()
                for it in cat:
                    k = dkey(it["n"])
                    if k in seen_k:
                        continue
                    seen_k.add(k)
                    uniq.append(it)
                learn = [it for it in uniq if it["t"] in LEARN_TYPES]
                people = [it for it in uniq if it["t"] == "person"][:1]
                # inline picks: up to two must-reads, then the best of each learning type, then the next strongest, then one person
                musts = [x for x in steps if x.get("must")][:2]
                picks = [step_entry(x) for x in musts]
                used = {dkey(x["title"]) for x in musts}
                for t_ in LEARN_TYPES:
                    for it in learn:
                        if it["t"] == t_ and dkey(it["n"]) not in used:
                            used.add(dkey(it["n"])); picks.append(entry(it, TYPE_WORD[t_])); break
                for it in learn:
                    if len(picks) >= 7:
                        break
                    if dkey(it["n"]) not in used:
                        used.add(dkey(it["n"])); picks.append(entry(it, TYPE_WORD[it["t"]]))
                picks += [entry(p_, "follow") for p_ in people][:1]
                # the page: start with the steps, then one section per topic with the suggestions under it
                sections = []
                if steps:
                    sections.append({"title": "Start with", "entries": [step_entry(x) for x in steps[:8]]})
                for tp in topics:
                    xs = diversify([it for it in learn if it.get("tp") == tp and dkey(it["n"]) not in step_keys])[:10]
                    es = [entry(it, TYPE_WORD[it["t"]] + (" · " + it["sl"] if it["t"] == "course" and it.get("sl") else "")) for it in xs]
                    if es:
                        sections.append({"title": tp, "entries": es})
                if people:
                    sections.append({"title": "Who to follow", "entries": [entry(p_, p_["k"].lower()) for p_ in [it for it in uniq if it["t"] == "person"][:4]]})
                total = sum(len(x["entries"]) for x in sections)
                why = f"{len(topics)} topics: {', '.join(topics)}."
                picks = with_overrides(f"{f}-{slug}", picks)
                ov = [e for e in picks if e.get("ov")]  # hand-added entries open the topic page as well
                if ov and sections:
                    sections[0]["entries"] = ov + [x for x in sections[0]["entries"] if dkey(x["name"]) not in {dkey(e["name"]) for e in ov}]
                    total = sum(len(x["entries"]) for x in sections)
                if picks or sections:
                    lists.append({"group": g, "field": f, "slug": f"{f}-{slug}", "title": sf["name"], "why": why, "topics": topics, "entries": picks, "sections": sections, "total": total,
                                  "more": f"/search/#f={f}&sf={slug}"})

    # ---- across fields, in the order they go on the home: the ones most likely to pull someone in first
    G = "Across fields"
    prog_rank = lambda p_: -(p_["s"] + 3 * q(p_))  # noqa: E731
    cs_rank = lambda c: -(c["s"] + 3 * q(c))  # noqa: E731
    withurl = lambda xs: [x for x in xs if x.get("u")]  # noqa: E731

    ai_research = sorted(withurl([p for p in progs if "ai" in p["f"] and p["k"] in ("Research", "Fellowship")]), key=prog_rank)
    add(G, "top-ai-research-programs", "Top AI research programs", "AI research fellowships, residencies and labs, strongest first.",
        [entry(p, p["k"].lower() + (" · " + p["sl"] if p.get("sl") else "")) for p in ai_research[:8]], "/programs/#f=ai&fmt=Research")
    rob = sorted(withurl([p for p in progs if "robotics" in p["f"] and p["k"] in ("Research", "Degree", "Fellowship")]), key=prog_rank)
    add(G, "top-robotics-programs", "Top robotics programs", "Robotics degrees, fellowships and research programs, strongest first.",
        [entry(p, p["k"].lower()) for p in rob[:8]], "/programs/#f=robotics")
    qc = sorted(withurl([c for c in courses if "quantum" in c["f"]]), key=cs_rank)
    add(G, "best-quantum-computing-courses", "Best quantum computing courses", "Quantum computing courses, from qubits to algorithms. Free ones first.",
        [entry(c, c["sl"] or c["k"].lower()) for c in sorted(qc[:10], key=lambda c: c["sl"] != "free")[:8]], "/programs/#f=quantum&fmt=Course")
    interns = sorted(withurl([p for p in progs if p["k"] == "Internship"]), key=prog_rank)
    add(G, "internships-at-frontier-labs", "Internships at frontier labs", "Internships at frontier labs and companies, all fields.",
        [entry(p, (p["f"] and F[p["f"][0]]["label"] or "") + (" · " + p["sl"] if p.get("sl") else "")) for p in interns[:8]], "/programs/#fmt=Internship")
    elite = sorted(withurl([c for c in courses if c.get("sl") == "free" and re.search(r"\b(MIT|Stanford|Berkeley)\b", c["by"])]), key=cs_rank)
    add(G, "free-courses-mit-stanford-berkeley", "Free courses from MIT, Stanford and Berkeley", "Full university courses with lectures and problem sets. Free.",
        [entry(c, (c["f"] and F[c["f"][0]]["label"] or "") + " · free") for c in elite[:8]], "/search/#t=course&q=free")
    million = sorted([v for v in vids if v["s"] >= 1_000_000 and q(v) >= 2], key=lambda v: -q(v))
    add(G, "most-watched-lectures", "Most-watched lectures", "Lectures with over a million views, ordered by how well they teach.",
        [entry(v, f"{human(v['s'])} views") for v in million[:8]], "/search/#t=video&sort=rank")
    hn = sorted([v for v in vids if hn_by_id.get(v["v"], 0) >= 2], key=lambda v: (-hn_by_id[v["v"]], -v["s"]))
    add(G, "hacker-news-favourites", "Hacker News favourites", "Lectures and talks that Hacker News linked more than once.", [entry(v, f"HN ×{hn_by_id[v['v']]} · {human(v['s'])} views") for v in hn[:8]], "/videos/#/hn")
    founding = []
    for f in F:
        xs = sorted([r for r in res if f in r["f"] and r["k"] in ("Paper", "Essay") and r["r"] and r.get("src") == "editorial"], key=lambda r: r["r"])
        if xs:
            founding.append(entry(xs[0], f"{F[f]['label']} · {xs[0]['y']}"))
    add(G, "founding-papers", "Founding papers", "The paper each field started from. One per field.", founding, "/search/#t=research&k=Paper")
    recent = sorted([r for r in res if r.get("src") == "editorial" and r["k"] == "Paper" and str(r.get("y", "")).isdigit() and int(r["y"]) >= 2025], key=lambda r: (-int(r["y"]), r["r"] or 99))
    by_f, picked = {}, []  # one paper per field per round, so no field crowds the others out
    for r in recent:
        by_f.setdefault(r["f"][0] if r["f"] else "", []).append(r)
    while len(picked) < 8 and any(by_f.values()):
        for f in list(F) + [""]:
            if by_f.get(f) and len(picked) < 8:
                picked.append(by_f[f].pop(0))
    add(G, "recent-papers", "Recent papers", "Important papers from the last two years.",
        [entry(r, f"{F[r['f'][0]]['label'] if r['f'] else ''} · {r['y']}") for r in picked], "/search/#t=research&sort=newest")
    books = sorted([r for r in res if r["k"] == "Textbook"], key=lambda r: (r["r"] or 99, r["n"]))
    add(G, "essential-textbooks", "Essential textbooks", "The standard textbook for each field.",
        [entry(r, f"{F[r['f'][0]]['label'] if r['f'] else ''} · {r['y']}") for r in books[:8]], "/search/#t=research&k=Textbook")
    # The Frontier 50: a hand-picked list kept in data/frontier50.json, in sections by what the program is for
    f50 = json.loads((DATA / "frontier50.json").read_text())
    f50_sections = []
    for sec in f50["sections"]:
        es = [{"name": x["name"], "url": x["url"], "ext": True, "by": x.get("by", ""), "note": x.get("note", ""), "meta": sec["title"], "icon": {"kind": "logo", "src": x["logo"]} if x.get("logo") else {"kind": "mono", "text": x["name"][:2].upper()},
               "type": "program", "fields": [], "lv": [], "kind": x.get("kind", ""), "mode": x.get("mode", ""), "cost": "", "year": "", "len": 0} for x in sec["entries"]]
        f50_sections.append({"title": sec["title"], "lede": sec.get("lede", ""), "entries": es})
    f50_inline = []  # the home row: one or two from each section, so the row shows the range
    for i in range(3):
        for sec in f50_sections:
            if len(f50_inline) < 8 and i < len(sec["entries"]):
                f50_inline.append(sec["entries"][i])
    add(G, "the-frontier-50", f50["title"], f50["why"], f50_inline, None, sections=f50_sections)
    sims = sorted([x for x in exp if x["k"] == "Simulation"], key=lambda x: x["r"] or 99)
    add(G, "interactive-simulations", "Interactive simulations", "Simulators that run in the browser: circuits, orbits, proteins, qubits.", [entry(x, F[x["f"][0]]["label"] if x["f"] and x["f"][0] in F else "") for x in sims[:8]], "/explainers/#fmt=Simulation")
    cats = [("Elite Fellowships & Networks", "top-graduate-scholarships", "Top graduate scholarships", "Graduate scholarships, ranked by how many alumni went on to start frontier companies."),
            ("Founder & Venture", "top-accelerators", "Top accelerators", "Accelerators and founder programs, ranked by how many alumni went on to start frontier companies."),
            ("Research & Science", "top-research-fellowships", "Top research fellowships and residencies", "Research fellowships and lab residencies, ranked by how many alumni went on to start frontier companies."),
            ("Industry & Professional Talent", "top-early-career-programs", "Top early-career programs", "Early-career programs at top companies, ranked by how many alumni went on to start frontier companies.")]
    prog_by_name = {p["n"].strip().lower(): p for p in progs}
    for cat, slug, title, why in cats:
        rs = sorted([r for r in ranked if r["category"] == cat], key=lambda r: r["rank"])
        es = []
        for r in rs[:8]:
            p_ = prog_by_name.get(r["name"].strip().lower())
            icon = {"kind": "logo", "src": r["logo"]} if r.get("logo") else icon_of(p_) if p_ else {"kind": "mono", "text": r["name"][:2].upper()}
            es.append({"name": r["name"], "url": r.get("url", ""), "ext": True, "by": r.get("operator", ""), "note": ", ".join(r.get("examples", [])[:3]), "icon": icon,
                       "meta": "", "type": "program", "fields": [], "lv": [], "kind": (p_ or {}).get("k", "") or r.get("type", ""), "mode": (p_ or {}).get("m", ""), "cost": (p_ or {}).get("sl", ""), "year": "", "len": 0})
        add(G, slug, title, why, es, "/programs/#view=ranked")
    # the order of the across-field lists on the home
    ORDER = ["the-frontier-50", "interactive-simulations", "top-ai-research-programs", "top-robotics-programs", "best-quantum-computing-courses", "top-accelerators", "internships-at-frontier-labs",
             "free-courses-mit-stanford-berkeley", "most-watched-lectures", "hacker-news-favourites", "founding-papers", "recent-papers", "essential-textbooks",
             "top-graduate-scholarships", "top-research-fellowships", "top-early-career-programs"]
    pos = {slug: i for i, slug in enumerate(ORDER)}
    fielded = [l for l in lists if l["field"]]
    across = sorted([l for l in lists if not l["field"]], key=lambda l: pos.get(l["slug"], 99))
    return fielded + across


# --------------------------------------------------------------------------------- html
def page_path(l: dict) -> str:
    return f"/f/{l['field']}/{l['slug'][len(l['field']) + 1:]}/" if l.get("field") else f"/l/{l['slug']}/"


SITE_META = """<meta name="robots" content="index,follow,max-image-preview:large">
<meta name="author" content="Andrew Sorohan">
<link rel="sitemap" type="application/xml" href="/sitemap.xml">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Applied Theory">
<meta property="og:image" content="https://appliedtheory.si/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@andrewsor_">
<meta name="twitter:creator" content="@andrewsor_">"""
HOME_LD = """<script type="application/ld+json">
{"@context":"https://schema.org","@graph":[
 {"@type":"WebSite","@id":"https://appliedtheory.si/#website","url":"https://appliedtheory.si/","name":"Applied Theory","description":"A free and open knowledge base of the fundamental concepts behind the frontier technologies: AI, robotics, quantum computing, space, biotech, neurotech, semiconductors, energy and nanotech.","inLanguage":"en","publisher":{"@id":"https://appliedtheory.si/#person"}},
 {"@type":"Person","@id":"https://appliedtheory.si/#person","name":"Andrew Sorohan","url":"https://x.com/andrewsor_","sameAs":["https://x.com/andrewsor_","https://github.com/andrews0r"]}
]}
</script>"""

BASE = "https://appliedtheory.si"
LD_TYPE = {"video": "VideoObject", "course": "Course", "program": "EducationalOccupationalProgram", "research": "ScholarlyArticle",
           "paper": "ScholarlyArticle", "person": "Person", "explainer": "CreativeWork", "step": "CreativeWork", "collection": "CollectionPage"}


def ld_json(crumbs: list, page: dict | None = None, items: list | None = None, kind: str = "ItemList") -> str:
    """Structured data for a field, subfield or list page: BreadcrumbList, the page itself and, when given, an ItemList of
    its entries (name and link only; capped so the head stays small). Google reads breadcrumbs and lists from this."""
    graph = [{"@type": "BreadcrumbList", "itemListElement": [{"@type": "ListItem", "position": i, "name": n, "item": BASE + u} for i, (n, u) in enumerate(crumbs, 1)]}]
    if page:
        graph.append({"@type": kind, "isPartOf": {"@id": BASE + "/#website"}, **page})
    if items:
        els = []
        for e in items[:80]:
            u = e.get("url") or ""
            if not u:
                continue
            if u.startswith("/"):
                u = BASE + u
            it = {"@type": LD_TYPE.get(e.get("type", ""), "CreativeWork"), "name": e["name"], "url": u}
            if e.get("by"):
                it["author" if it["@type"] != "Person" else "affiliation"] = e["by"]
            els.append({"@type": "ListItem", "position": len(els) + 1, "item": it})
        if els:
            graph.append({"@type": "ItemList", "numberOfItems": len(els), "itemListElement": els})
    return '<script type="application/ld+json">' + json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False) + "</script>"


def shell(title: str, body: str, crumb: bool, path: str = "/", description: str = "", extra_head: str = "", noindex: bool = False) -> str:
    desc = description or "A free and open knowledge base of the fundamental concepts behind the frontier technologies: AI, robotics, quantum computing, space, biotech, neurotech, semiconductors, energy and nanotech."
    return f"""<!doctype html>
<html lang="en" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="https://appliedtheory.si{path}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="https://appliedtheory.si{path}">
{SITE_META if not noindex else '<meta name="robots" content="noindex,nofollow">'}
<meta name="theme-color" content="#e9e9e7">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/og.png">
{extra_head}
<link rel="stylesheet" href="/css/styles.css">
<link rel="stylesheet" href="/css/home.css">
<script>try {{ var t = localStorage.getItem('fa-theme'); t = t && t.replace(/"/g, ''); if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t); }} catch (e) {{}}</script>
</head>
<body class="home">
<header class="home-top">
  <a class="brand" href="/">applied<em>theory.</em></a>
  <nav class="home-nav" aria-label="Sections">
    <a class="{'' if crumb else 'active'}" href="/">Home</a>
    <a href="/videos/">Videos</a>
    <a href="/search/">Library</a>
    <a href="/programs/">Programs</a>
    <a href="/plan/">Plan</a>
    <a href="#" data-modal="waitlist">Opportunities <span class="soon">soon</span></a>
    <a href="/about/">About</a>
  </nav>
  <div class="right"><a class="hdr-contribute" href="#" data-modal="contribute">Contribute</a></div>
</header>
<main class="home-main">
{body}
</main>
{join_band()}
<footer class="home-foot">
  <span><a href="/about/">About</a> · <a href="#" data-modal="contribute">Contribute</a> · <a href="#" data-modal="waitlist">Opportunities <span class="soon">soon</span></a> · <a href="/search/">Library</a> · <a href="https://github.com/andrews0r/appliedtheory" target="_blank" rel="noopener">Open source</a></span>
  <span><a href="https://x.com/andrewsor_" target="_blank" rel="noopener">Created by @andrewsor_</a></span>
</footer>
<script src="/js/forms.js"></script>
<script src="/js/analytics.js" defer></script>
<script>
(function () {{ // level filter: entries with no stated level stay under every filter; the choice is remembered
  var KEY = 'fc-level', cur = '';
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
        rows.append(f'<tr class="grp" id="{gid}"><td colspan="3"><span>{esc(g)}</span>' + (f'<a class="all" href="/f/{gid}/">Open →</a>' if anchors and gid in FIELD_BY_SLUG else '') + '</td></tr>')
        for l in [x for x in lists if x["group"] == g]:
            inc = "".join(f'<span class="e" data-lv="{" ".join(e.get("lv") or [])}">{icon_html(e["icon"])}{link(e)}</span>' for e in l["entries"][:INLINE])
            rest = l.get("total", len(l["entries"])) - INLINE
            if rest > 0:
                inc += f'<a class="e more" href="{page_path(l)}">+{rest} more</a>'
            tops = f'<div class="topics">{esc(" · ".join(l["topics"]))}</div>' if l.get("topics") else ""
            rows.append(f'<tr><td class="l"><a href="{page_path(l)}">{esc(l["title"])}</a>{tops}</td><td class="inc">{inc}</td><td class="n">{l.get("total", len(l["entries"]))}</td></tr>')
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
    cs = [('/v1/', 'All', active == '')] + [(f'/f/{f}/', cfg["label"], active == f) for f, cfg in FIELD_BY_SLUG.items()] + [('/#across-fields', 'Across fields', False)]
    lv = '<nav class="home-chips lv" aria-label="Level"><span class="lab">Level</span>' + ''.join(f'<a class="chip small" href="#" data-lv="{l}">{t}</a>' for l, t in [("", "All"), ("beginner", "Beginner"), ("intermediate", "Intermediate"), ("advanced", "Advanced")]) + '</nav>'
    return '<nav class="home-chips" aria-label="Fields">' + ''.join(f'<a class="chip small{" active" if on else ""}" href="{h}">{esc(t)}</a>' for h, t, on in cs) + '</nav>' + lv


def home(lists: list, generated: str, total: int) -> str:
    body = f"""
<div class="home-head">
  <h1>Applied Theory</h1>
  <p class="sub">A free and open knowledge base of the fundamental concepts behind the frontier technologies. By <a class="who" href="https://x.com/andrewsor_" target="_blank" rel="noopener"><img class="av" src="/logos/people/andrew-sorohan.jpg" alt="" width="20" height="20">@andrewsor_</a>.</p>
</div>
{chips('')}
{table(lists, groups_of(lists), True)}"""
    return shell("All fields and topics · Applied Theory", body, True, "/v1/", "", "", noindex=True)


def field_page(f: str, lists: list, generated: str) -> str:
    cfg = FIELD_BY_SLUG[f]
    mine = [l for l in lists if l["field"] == f]
    body = f"""
<div class="home-head">
  <p class="crumb"><a href="/">‹ Home</a></p>
  <h1>{esc(cfg["name"])}</h1>
  <p class="sub">{len(mine)} subfields of {esc(cfg["name"].lower())}, each with its topics and the suggested papers, lectures, courses, programs, people and explainers. <a href="/learn/{f}/">Make a plan →</a></p>
  <p class="meta">updated {generated} · <a href="/search/#f={f}">everything in {esc(cfg["label"])} →</a></p>
</div>
{chips(f)}
{table(mine, [cfg["label"]], False)}"""
    desc = f"{cfg['name']}: its subfields and topics, with the papers, lectures, courses, programs and people to learn each from."
    ld = ld_json([("Home", "/"), (cfg["name"], f"/f/{f}/")], {"name": cfg["name"], "url": f"{BASE}/f/{f}/", "description": desc},
                 [{"name": l["title"], "url": page_path(l), "type": "collection"} for l in mine], "CollectionPage")
    return shell(f"{cfg['name']} · Applied Theory", body, True, f"/f/{f}/", desc, ld)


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
    if l.get("sections") and not l.get("field"):
        secs = "".join(f'<section class="lsec" id="{slugify(sec["title"])}"><h2>{esc(sec["title"])} <span class="muted">{len(sec["entries"])}</span></h2>' + (f'<p class="lede">{esc(sec["lede"])}</p>' if sec.get("lede") else "")
                       + catalogue_table(sec["entries"]) + "</section>" for sec in l["sections"])
        n = sum(len(sec["entries"]) for sec in l["sections"])
        body = f"""
<div class="home-head">
  <p class="crumb"><a href="/">‹ Home</a> · <a href="/#across-fields">{esc(l["group"])}</a></p>
  <h1>{esc(l["title"])}</h1>
  <p class="sub">{esc(l["why"])}</p>
</div>
<nav class="home-chips" aria-label="Groups">{''.join(f'<a class="chip small" href="#{slugify(sec["title"])}">{esc(sec["title"])}</a>' for sec in l["sections"])}</nav>
{secs}
{join_cta("list-end", "Meet the people behind programs like these. Invites to IRL events, fellowships and other opportunities, by email. Free.")}"""
        ld = ld_json([("Home", "/"), (l["title"], page_path(l))], {"name": l["title"], "url": BASE + page_path(l), "description": l["why"]}, [e for sec in l["sections"] for e in sec["entries"]], "CollectionPage")
        return shell(f"{l['title']} · Applied Theory", body, True, page_path(l), l["why"], ld)
    if l.get("sections"):
        n, body_rows = 0, []
        for sec in l["sections"]:
            body_rows.append(f'<tr class="sec"><td colspan="4">{esc(sec["title"])}<span>{len(sec["entries"])}</span></td></tr>')
            body_rows.append(entry_rows(sec["entries"], n + 1))
            n += len(sec["entries"])
        more = f'<p class="more-link"><a href="{esc(l["more"])}">Full list →</a></p>' if l.get("more") else ""
        body = f"""
<div class="home-head">
  <p class="crumb"><a href="/">‹ Home</a> · <a href="/f/{l['field']}/">{esc(l["group"])}</a></p>
  <h1>{esc(l["title"])} <span class="muted">· {esc(FIELD_BY_SLUG[l["field"]]["name"])}</span></h1>
  <p class="sub">{esc(l["why"])}</p>
  <p class="meta">{n} entries · by topic · <a href="/learn/{l['field']}/">compile a plan →</a></p>
</div>
<nav class="home-chips lv" aria-label="Level"><span class="lab">Level</span><a class="chip small" href="#" data-lv="">All</a><a class="chip small" href="#" data-lv="beginner">Beginner</a><a class="chip small" href="#" data-lv="intermediate">Intermediate</a><a class="chip small" href="#" data-lv="advanced">Advanced</a></nav>
<table class="entries">
  <thead><tr><th></th><th>Entry</th><th>About</th><th class="m">Detail</th></tr></thead>
  <tbody>{''.join(body_rows)}</tbody>
</table>
{join_cta("field-list-end", f"Meet the people learning and building in {FIELD_BY_SLUG[l['field']]['name'].lower()}. Invites to IRL events, fellowships and other opportunities, by email. Free.")}
{more}"""
        cfg = FIELD_BY_SLUG[l["field"]]
        desc = f"{l['title']} in {cfg['name'].lower()}: {l['why']}"
        ld = ld_json([("Home", "/"), (cfg["name"], f"/f/{l['field']}/"), (l["title"], page_path(l))], {"name": f"{l['title']} · {cfg['name']}", "url": BASE + page_path(l), "description": desc},
                     [e for sec in l["sections"] for e in sec["entries"]], "CollectionPage")
        return shell(f"{l['title']} · {cfg['label']} · Applied Theory", body, True, page_path(l), desc, ld)
    body = f"""
<div class="home-head">
  <p class="crumb"><a href="/">‹ Home</a> · <a href="{('/f/' + l['field'] + '/') if l['field'] else '/#across-fields'}">{esc(l["group"])}</a></p>
  <h1>{esc(l["title"])}</h1>
  <p class="sub">{esc(l["why"])}</p>
  <p class="meta">{len(l["entries"])} entries · in order</p>
</div>
{catalogue_table(l["entries"])}
{join_cta("list-end", "Meet the people behind lists like this one. Invites to IRL events, fellowships and other opportunities, by email. Free.")}
{('<p class="more-link"><a href="' + esc(l["more"]) + '">Full list →</a></p>') if l.get("more") else ''}"""
    ld = ld_json([("Home", "/"), (l["title"], page_path(l))], {"name": l["title"], "url": BASE + page_path(l), "description": l["why"]}, l["entries"], "CollectionPage")
    return shell(f"{l['title']} · Applied Theory", body, True, page_path(l), l["why"], ld)


def catalogue_table(entries: list) -> str:
    """The catalogue pages' table (styles.css .table), with the columns of whichever catalogue the entries come from."""
    kinds = {}
    for e in entries:
        kinds[e["type"]] = kinds.get(e["type"], 0) + 1
    t = max(kinds, key=kinds.get) if kinds else "program"
    def cell_logo(e):
        ic = e["icon"]
        if ic["kind"] == "mono":
            return f'<span class="logo sm"><span class="mono">{esc(ic["text"])}</span></span>'
        return f'<span class="logo sm{" round" if ic["kind"] == "face" else ""}"><span class="mono">{esc((e["name"][:2]).upper())}</span><img loading="lazy" src="{esc(ic["src"])}" alt="" onload="this.classList.add(\'ok\')"></span>'
    FD = {"ai": "AI", "robotics": "RO", "quantum": "QU", "space": "SP", "biotech": "BI", "semiconductors": "HW", "nanotech": "NA"}
    def kslug(label):
        return re.sub(r"[^a-z]+", "-", str(label or "").lower())
    def fdots(e):  # phone rows only (hidden on desktop): one small circle per field
        return '<td class="fd">' + "".join(f'<i class="fd-{f}" title="{esc(FIELD_BY_SLUG[f]["label"])}">{FD[f]}</i>' for f in (e.get("fields") or [])[:3] if f in FD) + "</td>"
    def name_cell(e):
        a = f'<a href="{esc(e["url"])}"{" target=_blank rel=noopener" if e["ext"] else ""}>{esc(e["name"])}</a>' if e["url"] else esc(e["name"])
        return f'<td class="name">{cell_logo(e)}{a}</td>'
    def dur(sec):
        if not sec:
            return ""
        m = round(sec / 60)
        return f"{m // 60}h {m % 60}m" if m >= 60 else f"{m} min"
    if t in ("program", "course"):
        head = "<th>Name</th><th>Provider</th><th>Format</th><th>Where</th><th>About</th>"
        rows = [name_cell(e) + f'<td class="mono-cell">{esc(e["by"])}</td><td>{(f"<span class=tag data-k=\"{kslug(e.get('kind', ''))}\">" + esc(e.get("kind", "")) + "</span>") if e.get("kind") else ""}{("<span class=kind>" + esc(e["kk"]) + "</span>") if e.get("kk") and e["kk"] != e.get("kind") else ""}</td><td class="mono-cell mode">{esc(e.get("mode", ""))}</td><td class="note wide">{esc(e["note"])}</td>' + fdots(e) for e in entries]
    elif t == "research":
        head = "<th>Title</th><th>Authors</th><th>Year</th><th>About</th>"
        rows = [name_cell(e) + f'<td class="mono-cell">{esc(e["by"])}</td><td class="mono-cell num">{esc(e.get("year", ""))}</td><td class="note wide">{esc(e["note"])}</td>' + fdots(e) for e in entries]
    elif t == "video":
        head = "<th>Title</th><th>Channel</th><th>Length</th><th>About</th>"
        rows = [name_cell(e) + f'<td class="mono-cell">{esc(e["by"])}</td><td class="mono-cell">{esc(dur(e.get("len", 0)))}{(" · " + esc(e["year"])) if e.get("year") else ""}</td><td class="note wide">{esc(e["note"])}</td>' + fdots(e) for e in entries]
    elif t == "person":
        head = "<th>Person</th><th>Role</th><th>About</th>"
        rows = [name_cell(e) + f'<td class="note">{esc(e["by"])}</td><td class="note wide">{esc(e["note"])}</td>' + fdots(e) for e in entries]
    else:
        head = "<th>Name</th><th>By</th><th>Format</th><th>About</th>"
        rows = [name_cell(e) + f'<td class="mono-cell">{esc(e["by"])}</td><td>{(f"<span class=tag data-k=\"{kslug(e.get('kind', ''))}\">" + esc(e.get("kind", "")) + "</span>") if e.get("kind") else ""}</td><td class="note wide">{esc(e["note"])}</td>' + fdots(e) for e in entries]
    body = "".join(f'<tr data-lv="{" ".join(e.get("lv") or [])}">{r}</tr>' for e, r in zip(entries, rows))
    return f'<div class="table-wrap"><table class="table"><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table></div>'


def main() -> None:
    c = collect()
    items, tracks = c["items"], c["tracks"]
    apply_enrichment(items)
    for it in items:  # topic -> subfield, as build_search does for the search page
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
    (OUT / "v1").mkdir(exist_ok=True)
    (OUT / "v1" / "index.html").write_text(home(lists, generated, len(items)))  # the lists overview, kept as an experiment
    for l in lists:
        d = OUT / page_path(l).strip("/")
        d.mkdir(parents=True, exist_ok=True)
        (d / "index.html").write_text(list_page(l))
    for f in FIELD_BY_SLUG:
        d = OUT / "f" / f
        d.mkdir(parents=True, exist_ok=True)
        (d / "index.html").write_text(field_page(f, lists, generated))
    (DATA / "home_pages.json").write_text(json.dumps([page_path(l) for l in lists] + [f"/f/{f}/" for f in FIELD_BY_SLUG]))
    # a small file for pages that want the picks without the whole index: field counts, one must-read per field,
    # the across-field lists with their first entries
    per_field = {f: sum(1 for it in items if f in it["f"]) for f in FIELD_BY_SLUG}
    start = []
    for f, cfg in FIELD_BY_SLUG.items():
        t = next((x for x in tracks if x["field"] == f), None)
        must = next((i for u in (t["units"].get("beginner", []) if t else []) for i in u["items"] if i.get("must")), None)
        if must:
            e = step_entry(must)
            start.append({"field": f, "label": cfg["label"], "name": e["name"], "url": e["url"], "by": e["by"], "icon": e["icon"], "h": must.get("h")})
    slim = lambda e: {"name": e["name"], "url": e["url"], "icon": e["icon"], "meta": e["meta"], "by": e.get("by", "")}  # noqa: E731
    across = [{"slug": l["slug"], "title": l["title"], "why": l["why"], "path": page_path(l), "n": len(l["entries"]), "entries": [slim(e) for e in l["entries"]]} for l in lists if not l["field"]]
    fields_out = []
    for f, c in FIELD_BY_SLUG.items():
        subs = [{"title": l["title"], "path": page_path(l), "topics": l.get("topics", []), "n": l.get("total", len(l["entries"])), "entries": [slim(e) for e in l["entries"][:6]]} for l in lists if l["field"] == f]
        fields_out.append(dict(slug=f, label=c["label"], name=c["name"], n=per_field[f], subfields=subs))
    counts = {}
    for it in items:
        counts[it["t"]] = counts.get(it["t"], 0) + 1
    picks = {"generated": generated, "total": len(items), "counts": counts, "fields": fields_out, "start": start, "across": across}
    (DATA / "home_picks.js").write_text("window.FC_PICKS = " + json.dumps(picks, ensure_ascii=False, separators=(",", ":")) + ";\n")
    (DATA / "lists.json").write_text(json.dumps([{k: v for k, v in l.items() if k not in ("entries", "sections")} | {"n": l.get("total", len(l["entries"])), "inline": [e["name"] for e in l["entries"]],
                                                   "sections": [{"title": x["title"], "entries": [{"name": e["name"], "url": e["url"]} for e in x["entries"]]} for x in l.get("sections", [])]} for l in lists], ensure_ascii=False, indent=1))
    print(f"home: {len(lists)} lists, {sum(len(l['entries']) for l in lists)} entries inline -> v1/ (overview), f/<field>/, f/<field>/<subfield>/, l/<slug>/, data/home_picks.js, data/lists.json")


if __name__ == "__main__":
    main()
