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


JOIN_BAND = '''<section class="join-band" aria-label="Community"><div class="jb"><div><h2>Explore the frontier together.</h2><p>Meet the people building at the frontier. Get invites to IRL events, fellowships, and other opportunities. Free to join.</p></div><a class="btn" href="#" data-modal="join">Join the network</a></div></section>'''


WAITLIST_CTA = ('<p class="wl-cta{cls}"><span class="k">Opportunities <span class="soon">soon</span></span>'
                '<span>{text}</span> <a href="#" data-modal="waitlist" data-source="{source}">Join the waitlist →</a></p>')


def waitlist_cta(source: str, text: str = "Jobs, paid challenges and model evals from the labs and companies at the frontier, matched to your field.", band: bool = True) -> str:
    """The opportunities waitlist offer: one line with the kicker, a sentence for the page it sits on, and a link that opens the
    waitlist pop-up (js/forms.js). data-source names the page for the analytics events. Separate from the network band."""
    return WAITLIST_CTA.format(cls=" band" if band else "", text=text, source=source)


JOIN_CTA = ('<p class="jn-cta{cls}"><span class="k">Network</span><span>{text}</span> '
            '<a href="#" data-modal="join" data-source="{source}">Join the network →</a></p>')


def join_cta(source: str, text: str = "Meet the people building at the frontier. Invites to IRL events, fellowships and other opportunities, by email. Free.", after_table: bool = True) -> str:
    """The network offer at the point of value: one line under a list or a result, with a link that opens the join pop-up.
    data-source names the placement for the analytics events (docs/analytics.md)."""
    return JOIN_CTA.format(cls=" after-table" if after_table else "", text=text, source=source)


def join_band() -> str:
    """The community call to action above the footer, the same on every page but the home."""
    return JOIN_BAND
