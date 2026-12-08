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


def merge_videos(data: dict) -> dict:
    """A copy of videos.json with tracks folded into their fields: directions and per-video lists."""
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
