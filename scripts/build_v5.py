#!/usr/bin/env python3
"""Build data/v5.js: one index over every catalogue for the /v5/ prototype.

Every video, course, program, paper, explainer and person becomes one row with the
same small set of keys, so a single page can search, facet and sort across all of
them. The nine curriculum tracks ride along in the shape the learn pages use, so
the search page can compile a plan without a page of its own.

Usage: python3 scripts/build_v5.py
"""
from __future__ import annotations

import datetime as dt
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
sys.path.insert(0, str(ROOT / "scripts"))
import build_guides as bg  # noqa: E402
import enrich  # noqa: E402
from fields import FIELD_BY_SLUG, TRACKS, merge_videos  # noqa: E402

TYPE_LABEL = {"video": "Video", "course": "Course", "program": "Program", "research": "Research", "explainer": "Explainer", "person": "Person"}


def short(s: str, n: int = 170) -> str:
    s = re.sub(r"\s+", " ", (s or "")).strip()
    return s if len(s) <= n else s[: n - 1].rsplit(" ", 1)[0] + "…"


def human(n: int) -> str:
    if n >= 1_000_000:
        return f"{n / 1_000_000:.1f}".rstrip("0").rstrip(".") + "M"
    if n >= 1_000:
        return f"{n / 1_000:.0f}K" if n >= 10_000 else f"{n / 1_000:.1f}".rstrip("0").rstrip(".") + "K"
    return str(n)


def flist(x, default):
    if isinstance(x, list):
        return [f for f in x if f in FIELD_BY_SLUG] or ([default] if default in FIELD_BY_SLUG else [])
    if isinstance(x, str) and x.startswith("["):
        try:
            return flist(json.loads(x.replace("'", '"')), default)
        except Exception:  # noqa: BLE001
            pass
    return [default] if default in FIELD_BY_SLUG else []


def out_date() -> str:
    return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")


def slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", (s or "").lower()).strip("-")[:80]


def collect() -> dict:
    """Every entry in one shape, plus the curriculum tracks. Shared with scripts/enrich_jev.py."""
    videos = merge_videos(json.loads((DATA / "videos.json").read_text()))
    progs = json.loads((DATA / "programs.json").read_text())
    lib = json.loads((DATA / "library.json").read_text())
    items = []

    for v in videos["videos"]:
        fs = [d for d in v.get("directions", []) if d in FIELD_BY_SLUG]
        if not fs:
            continue
        src = v.get("sources", [])
        kind = "From the builders" if "leaders" in src else "Hacker News pick" if "hn" in src else "Curated" if "curated" in src else "Lecture"
        items.append({
            "t": "video", "n": v["title"], "by": v.get("channel", ""), "d": short(v.get("description", ""), 120),
            "v": v["id"], "e": 0, "f": fs, "k": kind, "lv": "", "m": "", "y": (v.get("published") or "")[:4],
            "l": v.get("duration", 0), "s": v.get("views", 0), "sl": human(v.get("views", 0)) + " views", "gk": "thumb", "r": 0,
        })

    for sect in ("courses", "programs"):
        for p in progs[sect]:
            fs = flist(p.get("fields"), p.get("field"))
            if not fs:
                continue
            try:
                score = float(p.get("score") or 0)
            except ValueError:
                score = 0.0
            items.append({
                "t": "course" if sect == "courses" else "program", "n": p["name"], "by": p.get("provider", ""), "d": short(p.get("note", "")),
                "u": p.get("url", ""), "e": 1, "f": fs, "k": p.get("fmt") or p.get("kind") or "", "kk": p.get("kind", ""), "lv": p.get("level", ""),
                "m": p.get("mode", ""), "y": "", "l": 0, "s": score, "sl": (p.get("cost") or "").replace("_", " "),
                "g": p.get("logo", ""), "gk": "logo", "r": int(p.get("rank") or 0),
            })

    ranked_by_name = {(r["name"].strip().lower()): r for r in progs.get("ranked", [])}
    for it in items:
        r = ranked_by_name.get(it["n"].strip().lower()) if it["t"] == "program" else None
        if r and r.get("hit_rate") is not None:
            it["sl"] = f"{r['hit_rate']}% founders"
            it["rk"] = r.get("category", "")

    for r in lib.get("research", []):
        fs = flist(r.get("fields"), r.get("field"))
        if not fs:
            continue
        pts = r.get("hn_points") or 0
        items.append({
            "t": "research", "n": r["name"], "by": r.get("authors", ""), "d": short(r.get("note", "")), "u": r.get("url", ""), "e": 1,
            "f": fs, "k": r.get("kind", ""), "lv": "", "m": "", "y": str(r.get("year") or ""), "l": 0,
            "s": pts, "sl": (f"{pts:,} HN points" if pts else ""), "g": "", "gk": "", "r": int(r.get("rank") or 0),
            "hn": r.get("hn_id", ""),
        })
    for x in lib.get("explainers", []):
        fs = flist(x.get("fields"), x.get("field"))
        items.append({
            "t": "explainer", "n": x["name"], "by": x.get("by", ""), "d": short(x.get("note", "")), "u": x.get("url", ""), "e": 1,
            "f": fs or [x.get("field", "")], "k": x.get("kind", ""), "lv": "", "m": "", "y": "", "l": 0, "s": 0, "sl": "",
            "g": x.get("logo", ""), "gk": "logo", "r": int(x.get("rank") or 0),
        })
    for p in lib.get("people", []):
        fs = flist(p.get("fields"), p.get("field"))
        if not fs:
            continue
        follow = " · ".join([s for s in [p.get("domain", ""), ("@" + p["x"]) if p.get("x") else ""] if s])
        items.append({
            "t": "person", "n": p["name"], "by": " · ".join([s for s in [p.get("role", ""), p.get("org", "")] if s]), "d": short(p.get("note", "")),
            "u": p.get("url") or p.get("site") or (f"https://x.com/{p['x']}" if p.get("x") else ""), "e": 1, "f": fs, "k": p.get("kind", ""),
            "lv": "", "m": "", "y": "", "l": 0, "s": 0, "sl": follow, "g": p.get("logo", ""), "gk": "face", "r": int(p.get("rank") or 0),
        })

    # Curricula, in the learn pages' shape, keyed by track with the parent field alongside.
    bg.UNITS = bg.load_units()
    curricula, tasks = bg.load_curriculum(), bg.load_tasks()
    tracks = []
    for field, ts in TRACKS.items():
        for tr in ts:
            if tr not in bg.FIELD_GUIDE:
                continue
            pay = bg.track_payload(tr, videos, progs, lib, curricula, tasks)
            pay["field"] = field
            pay.pop("faq", None)
            tracks.append(pay)

    fields = [{"slug": s, "label": f["label"], "name": f["name"]} for s, f in FIELD_BY_SLUG.items()]
    # topic -> subfield slug, per field (a topic name can recur across fields, so key by both)
    tax = json.loads((DATA / "taxonomy.json").read_text())
    sf_of = {}
    for f in tax["fields"]:
        for tr in f["tracks"]:
            for sf in tr["subfields"]:
                for tp in sf["topics"]:
                    sf_of[(f["slug"], tp)] = sf["slug"]
    seen = set()
    for it in items:  # stable id: type, name, by; a suffix only where two rows collide
        base = enrich.key(it["t"], it["n"], it["by"])
        k, n = base, 2
        while k in seen:
            k, n = f"{base}-{n}", n + 1
        seen.add(k)
        it["id"] = k
    return {"items": items, "tracks": tracks, "fields": fields, "sf_of": sf_of}


def apply_enrichment(items: list) -> int:
    """Fold data/enrich.csv (from scripts/enrich_jev.py) into the rows: level where missing, topic, quality, kind."""
    path = DATA / "enrich.csv"
    if not path.exists():
        return 0
    import csv
    rows = {r["id"]: r for r in csv.DictReader(path.open())}
    n = 0
    for it in items:
        r = rows.get(it["id"])
        if not r:
            continue
        n += 1
        if r.get("level") and float(r.get("level_conf") or 0) >= 0.5 and not it.get("lv") and it["t"] != "person":
            it["lv"] = r["level"].capitalize()
            it["lvs"] = "jev"
        if r.get("topic") and r["topic"] != "other" and float(r.get("topic_conf") or 0) >= 0.35:
            it["tp"] = r["topic"]
        if r.get("quality"):
            it["qs"] = round(float(r["quality"]), 2)
        if r.get("primary"):
            it["pr"] = round(float(r["primary"]), 2)
        if r.get("kind") and r["kind"] != "other" and float(r.get("kind_conf") or 0) >= 0.5 and it["t"] == "video":
            it["src"] = it["k"]  # where the video came from (builders, Hacker News, curated)
            it["k"] = r["kind"].capitalize()  # what it is (lecture, talk, interview...), which is what a Kind facet should say
    return n


def main() -> None:
    c = collect()
    items, tracks, fields = c["items"], c["tracks"], c["fields"]
    enriched = apply_enrichment(items)
    for it in items:
        it.pop("id", None)  # only the enrichment pass needs it; 300 KB saved in the page payload
        if it.get("tp"):
            for f in it["f"]:
                if (f, it["tp"]) in c["sf_of"]:
                    it["sf"] = c["sf_of"][(f, it["tp"])]
                    break
    # per unit: how much of the catalogue sits under its subfield, for the "more on this" links in a plan
    for t in tracks:
        for lv, us in t["units"].items():
            for u in us:
                n = {}
                for it in items:
                    if it.get("sf") == u["sub"] and t["field"] in it["f"]:
                        n[it["t"]] = n.get(it["t"], 0) + 1
                u["more"] = n
    plan = {"generated": out_date(), "fields": fields, "tracks": tracks, "total": len(items), "stats": {"tracks": len(tracks), "units": sum(len(us) for t in tracks for us in t["units"].values())}}
    (DATA / "v5plan.js").write_text("window.FC_V5P = " + json.dumps(plan, ensure_ascii=False, separators=(",", ":")) + ";\n")
    counts = {}
    for it in items:
        counts[it["t"]] = counts.get(it["t"], 0) + 1
    units = sum(len(us) for t in tracks for us in t["units"].values())
    out = {"generated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d"), "fields": fields, "types": TYPE_LABEL, "counts": counts,
           "items": items, "tracks": tracks, "stats": {"tracks": len(tracks), "units": units}}
    (DATA / "v5.js").write_text("window.FC_V5 = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
    # a few kilobytes for the home page: totals and per-field totals, each entry counted once
    per_field = {f["slug"]: sum(1 for it in items if f["slug"] in it["f"]) for f in fields}
    home = {"generated": out["generated"], "total": len(items), "counts": counts, "fields": [dict(f, n=per_field[f["slug"]]) for f in fields], "stats": out["stats"]}
    (DATA / "v5home.js").write_text("window.FC_V5H = " + json.dumps(home, ensure_ascii=False, separators=(",", ":")) + ";\n")
    print(f"v5: {len(items)} items {counts}, {enriched} enriched, {len(tracks)} tracks, {units} units -> data/v5.js ({(DATA / 'v5.js').stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
