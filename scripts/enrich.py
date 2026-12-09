"""Read data/enrich.csv (written by scripts/enrich_jev.py) for every builder.

Rows are keyed by type, name and who made it, so a video, a course or a paper finds its own row
without a shared id across the CSVs. Thresholds live here, so every page applies the same ones.
"""
from __future__ import annotations

import csv
import pathlib
import re

DATA = pathlib.Path(__file__).resolve().parents[1] / "data"
_ROWS: dict | None = None
LEVEL_CONF, TOPIC_CONF, KIND_CONF = 0.5, 0.35, 0.5


def slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", (s or "").lower()).strip("-")[:80]


def key(t: str, name: str, by: str) -> str:
    """The id enrich_jev.py wrote: first letter of the type, the name, who made it."""
    return t[0] + ":" + slug(name) + ":" + slug(by)[:24]


def rows() -> dict:
    global _ROWS
    if _ROWS is None:
        path = DATA / "enrich.csv"
        _ROWS = {}
        if path.exists():
            with path.open() as fh:
                for r in csv.DictReader(fh):
                    _ROWS.setdefault(re.sub(r"-\d+$", "", r["id"]) if r["id"].count(":") == 2 else r["id"], r)
    return _ROWS


def get(t: str, name: str, by: str) -> dict | None:
    return rows().get(key(t, name, by))


def fields_of(r: dict | None, t: str) -> dict:
    """The fields a page may use: level, topic, kind, q. Only what passed the confidence floor."""
    out = {}
    if not r:
        return out
    if r.get("level") and t != "person" and float(r.get("level_conf") or 0) >= LEVEL_CONF:
        out["level"] = r["level"].capitalize()
    if r.get("topic") and r["topic"] != "other" and float(r.get("topic_conf") or 0) >= TOPIC_CONF:
        out["topic"] = r["topic"]
    if t == "video" and r.get("kind") and r["kind"] != "other" and float(r.get("kind_conf") or 0) >= KIND_CONF:
        out["kind"] = r["kind"].capitalize()
    if r.get("quality"):
        out["q"] = round(float(r["quality"]), 2)
    return out


def apply(it: dict, t: str, name: str, by: str, keep_level: bool = True) -> None:
    """Set level (where the source had none), topic, kind and q on a builder's item, in place."""
    f = fields_of(get(t, name, by), t)
    if "level" in f and (not keep_level or not it.get("level")):
        it["level"] = f["level"]
        it["level_src"] = "jev"
    for k in ("topic", "kind", "q"):
        if k in f:
            it[k] = f[k]
