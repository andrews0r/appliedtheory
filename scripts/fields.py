"""The field taxonomy, shared by every builder.

data/taxonomy.json is the source of truth: fields -> tracks -> subfields -> topics. A track is a
former top-level field that now lives inside a merged one (energy inside semiconductors, neurotech
inside biotech); guides and curricula are keyed by track, catalogue tabs and playlists by field.
"""
from __future__ import annotations

import json
import pathlib

DATA = pathlib.Path(__file__).resolve().parent.parent / "data"
TAXONOMY = json.loads((DATA / "taxonomy.json").read_text())
FIELDS = [(f["slug"], f["name"], f["label"]) for f in TAXONOMY["fields"]]  # (slug, name, label)
FIELD_BY_SLUG = {f["slug"]: f for f in TAXONOMY["fields"]}
TRACKS = {f["slug"]: [t["slug"] for t in f["tracks"]] for f in TAXONOMY["fields"]}
TRACK_BY_SLUG = {t["slug"]: dict(t, field=f["slug"]) for f in TAXONOMY["fields"] for t in f["tracks"]}
MERGE = {t["slug"]: f["slug"] for f in TAXONOMY["fields"] for t in f["tracks"] if t["slug"] != f["slug"]}
SPECIAL = ("startup", "theory")  # playlists that are not fields


def field_of(slug: str) -> str:
    """Canonical field for a field or track slug."""
    return MERGE.get(slug, slug)


def merge_fields(slugs) -> list[str]:
    """Map a list of field/track slugs to canonical fields, order kept, no duplicates."""
    return list(dict.fromkeys(field_of(s) for s in slugs))


def excluded_video_ids() -> set:
    """Video ids listed in data/videos_exclude.csv (id, title, channel, quality, kind, reason): dropped everywhere."""
    path = pathlib.Path(__file__).resolve().parents[1] / "data" / "videos_exclude.csv"
    if not path.exists():
        return set()
    import csv
    with path.open() as fh:
        return {r["id"].strip() for r in csv.DictReader(fh) if r.get("id", "").strip()}


def drop_excluded_videos(data: dict) -> dict:
    """videos.json without the excluded ids, with the direction counts recomputed."""
    bad = excluded_video_ids()
    if not bad:
        return data
    out = dict(data)
    out["videos"] = [v for v in data["videos"] if v["id"] not in bad]
    out["directions"] = [dict(d, count=sum(1 for v in out["videos"] if d["slug"] in v.get("directions", []))) for d in data["directions"]]
    return out


def enrich_videos(data: dict) -> dict:
    """Videos with the Jev fields from data/enrich.csv: kind, level, topic, q (teaching quality 0-4)."""
    try:
        import enrich
    except ImportError:
        return data
    for v in data["videos"]:
        f = enrich.fields_of(enrich.get("video", v.get("title", ""), v.get("channel", "")), "video")
        for k in ("kind", "level", "topic", "q"):
            if k in f:
                v[k] = f[k]
    return data


def merge_videos(data: dict) -> dict:
    """A copy of videos.json with tracks folded into their fields: directions and per-video lists."""
    data = enrich_videos(drop_excluded_videos(data))
    out = dict(data)
    dirs = []
    for d in data["directions"]:
        if d["slug"] in MERGE:
            continue
        if d["slug"] in FIELD_BY_SLUG:
            f = FIELD_BY_SLUG[d["slug"]]
            d = dict(d, name=f["name"], label=f["label"])
        dirs.append(d)
    vids = []
    for v in data["videos"]:
        v = dict(v, directions=merge_fields(v["directions"]), track=v.get("track") or next((s for s in v["directions"] if s in MERGE), None))
        vids.append(v)
    counts = {d["slug"]: sum(1 for v in vids if d["slug"] in v["directions"]) for d in dirs}
    out["directions"] = [dict(d, count=counts[d["slug"]]) if "count" in d else d for d in dirs]
    out["videos"] = vids
    return out


NAV_LINKS = [("Home", "/"), ("Videos", "/videos/"), ("Library", "/search/"), ("Programs", "/programs/"), ("Plan", "/plan/"), ("Opportunities", "#"), ("About", "/about/")]


def nav_html(active: str = "") -> str:
    """The site nav, the same on every page: Home, Videos, Programs, Search, Opportunities, About."""
    out = []
    for label, href in NAV_LINKS:
        attrs = ' data-modal="waitlist"' if label == "Opportunities" else ""
        cls = ' class="active"' if label == active else ""
        text = 'Opportunities <span class="soon">soon</span>' if label == "Opportunities" else label  # not open yet; the link opens the waitlist
        out.append(f'<a{cls} href="{href}"{attrs}>{text}</a>')
    return '<nav class="home-nav" aria-label="Sections">' + "".join(out) + "</nav>"


# The page CTAs: one band per page kind, each opening one of the pop-ups in js/forms.js (opportunities, waitlist = early
# access, join = peers, deadlines, contribute). Every pop-up writes to the same signups sheet; data-source names the page.
BANDS = {
    "home": ("Discover your next opportunity.", "Get fellowships, research opportunities, paid challenges and events across frontier technologies.", "Get opportunities →", "opportunities"),
    "videos": ("Go beyond the lectures.", "Find people learning the same concepts and putting them into practice.", "Find your peers →", "join"),
    "library": ("Put your knowledge to work.", "Discover programs, research projects and opportunities in the fields you’re exploring.", "Get opportunities →", "opportunities"),
    "programs": ("Never miss an application deadline.", "Get upcoming deadlines and new openings for selective fellowships, residencies and accelerators.", "Get deadline alerts →", "deadlines"),
    "plan": ("Don’t learn alone.", "Find people pursuing similar learning goals, exchange ideas and build together.", "Find your peers →", "join"),
    "research": ("Get involved in research.", "Discover research residencies, open problems and opportunities to contribute to scientific work.", "Get research opportunities →", "opportunities"),
    "explainers": ("Take your curiosity further.", "Discover courses, programs and hands-on opportunities related to what you’re learning.", "Get opportunities →", "opportunities"),
    "people": ("Find your future collaborators.", "Meet researchers, engineers and founders exploring the same questions.", "Find your peers →", "join"),
    "about": ("Help build Applied Theory.", "Share the resources, ideas and people that shaped your understanding of a field.", "Contribute →", "contribute"),
}


def band_copy(variant: str = "home") -> tuple:
    """(title, text, button, pop-up) for a page kind, or for a field slug: 'Opportunities in <field>.'"""
    if variant in BANDS:
        return BANDS[variant]
    if variant in FIELD_BY_SLUG:
        return (f"Opportunities in {FIELD_BY_SLUG[variant]['name']}.", "Get relevant fellowships, research openings, competitions and events in your field.", "Get opportunities →", "opportunities")
    return BANDS["home"]


def join_band(variant: str = "home") -> str:
    """The band at the foot of a page: title, one sentence and a button that opens the pop-up for that page kind."""
    title, text, button, modal = band_copy(variant)
    return (f'<section class="join-band" aria-label="{"Contribute" if modal == "contribute" else "Opportunities"}"><div class="jb"><div><h2>{title}</h2><p>{text}</p></div>'
            f'<a class="btn" href="#" data-modal="{modal}" data-source="band-{variant}">{button}</a></div></section>')


CTA_LINE = ('<p class="jn-cta{cls}"><span class="k">{kicker}</span><span>{text}</span> '
            '<a href="#" data-modal="{modal}" data-source="{source}">{button}</a></p>')


def cta_line(source: str, text: str, button: str = "Get opportunities →", modal: str = "opportunities", kicker: str = "Opportunities", after_table: bool = True) -> str:
    """A one-line offer at a point of value (under a list, under results): kicker, a sentence for the place, and the button
    of the page's pop-up. data-source names the placement for the analytics events (docs/analytics.md)."""
    return CTA_LINE.format(cls=" after-table" if after_table else "", kicker=kicker, text=text, button=button, modal=modal, source=source)


