#!/usr/bin/env python3
"""Delivery mode for programs the notes do not settle: read each entry's own page.

For every entry in data/programs.json with no mode (or only a format prior, with --all), fetch its
URL once (cached in cache/pages_mode.json), strip the HTML to text, and count delivery words:
online (remote, virtual, self-paced, on-demand...) against in person (on-site, on campus,
residential, venue, housing, travel...). "Apply online" and friends are ignored. A clear majority
decides; both sides present is hybrid; otherwise the page is "unclear".

Writes data/programs_mode.csv (name, provider, mode, source, online_hits, inperson_hits, status)
which scripts/build_programs.py reads as evidence between the notes and the format prior.
Polite: honest user agent, 8 workers, one request per host at a time, 10 s timeout, no retries.
"""
from __future__ import annotations

import csv
import html
import json
import pathlib
import re
import sys
import threading
import time
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse

SITE = pathlib.Path(__file__).resolve().parent.parent
DATA, CACHE = SITE / "data", SITE / "cache"
UA = {"User-Agent": "frontier-concepts-catalogue/1.0 (static site build; github.com/andrews0r/frontierconcepts)", "Accept": "text/html,*/*;q=0.5"}

ONLINE = ["online", "remote", "remotely", "virtual", "virtually", "self-paced", "self paced", "on-demand", "on demand", "from anywhere", "anywhere in the world",
          "from home", "zoom", "livestream", "live-stream", "asynchronous", "distance learning", "video lessons", "video lectures", "e-learning", "fully online", "100% online"]
ONLINE_NOISE = ["apply online", "online application", "online form", "online portal", "online registration", "register online", "online store", "online shop",
                "online account", "online banking", "online privacy", "online services", "online community", "online now", "submit online", "available online", "online version", "online at"]
INPERSON = ["in-person", "in person", "on-site", "onsite", "on campus", "on-campus", "residential", "venue", "housing", "accommodation", "accomodation", "travel grant",
            "travel support", "travel to", "relocat", "visa", "lab space", "cleanroom", "clean room", "campus in", "located in", "located at", "takes place in", "takes place at",
            "held in", "held at", "hosted in", "hosted at", "our office", "our campus", "dormitor", "room and board", "lodging", "in the lab", "at our"]


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", (s or "").lower()).strip()


def fetch(url: str) -> tuple[int, str]:
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=10) as r:
            ctype = r.headers.get("Content-Type", "")
            if "html" not in ctype and "text" not in ctype:
                return r.status, ""
            raw = r.read(600_000)
            enc = re.search(r"charset=([\w-]+)", ctype)
            return r.status, raw.decode(enc.group(1) if enc else "utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, ""
    except Exception as e:  # noqa: BLE001
        return 0, type(e).__name__


def text_of(page: str) -> str:
    page = re.sub(r"(?is)<(script|style|noscript|svg|head)[^>]*>.*?</\1>", " ", page)
    page = re.sub(r"(?s)<[^>]+>", " ", page)
    return re.sub(r"\s+", " ", html.unescape(page)).lower()


def classify(text: str) -> tuple[str, int, int]:
    t = text
    for n in ONLINE_NOISE:
        t = t.replace(n, " ")
    on = sum(t.count(w) for w in ONLINE)
    inp = sum(t.count(w) for w in INPERSON)
    if on >= 2 and on >= 2 * inp:
        return "online", on, inp
    if inp >= 2 and inp >= 2 * on:
        return "in person", on, inp
    if on >= 2 and inp >= 2:
        return "hybrid", on, inp
    return "", on, inp


def main():
    want_all = "--all" in sys.argv
    d = json.loads((DATA / "programs.json").read_text())
    items = [i for i in d["courses"] + d["programs"] if i.get("url") and (not i.get("mode") or (want_all and i.get("mode_src") == "format"))]
    CACHE.mkdir(exist_ok=True)
    cache_path = CACHE / "pages_mode.json"
    cache = json.loads(cache_path.read_text()) if cache_path.exists() else {}
    todo = [i for i in items if i["url"] not in cache]
    print(f"{len(items)} entries to classify, {len(todo)} pages to fetch", file=sys.stderr)
    locks: dict[str, threading.Lock] = defaultdict(threading.Lock)
    done = 0

    def work(it):
        nonlocal done
        host = urlparse(it["url"]).netloc
        with locks[host]:  # one request per host at a time
            status, page = fetch(it["url"])
            time.sleep(0.5)
        mode, on, inp = classify(text_of(page)) if page and status == 200 else ("", 0, 0)
        cache[it["url"]] = {"status": status, "mode": mode, "on": on, "inp": inp, "err": page if status == 0 else ""}
        done += 1
        if done % 50 == 0:
            print(f"  {done}/{len(todo)}", file=sys.stderr)
            cache_path.write_text(json.dumps(cache))

    with ThreadPoolExecutor(max_workers=8) as ex:
        list(ex.map(work, todo))
    cache_path.write_text(json.dumps(cache))

    rows = []
    for i in items:
        c = cache.get(i["url"], {})
        status = "ok" if c.get("status") == 200 else f"http {c.get('status')}" if c.get("status") else f"error {c.get('err', '')}"
        rows.append({"name": i["name"], "provider": i["provider"], "mode": c.get("mode", ""), "source": "page" if c.get("mode") else "",
                     "online_hits": c.get("on", 0), "inperson_hits": c.get("inp", 0), "status": status})
    with (DATA / "programs_mode.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader(); w.writerows(rows)
    from collections import Counter
    print(Counter(r["mode"] or ("unclear" if r["status"] == "ok" else r["status"].split()[0]) for r in rows).most_common(), file=sys.stderr)
    print(f"wrote data/programs_mode.csv ({len(rows)} rows)", file=sys.stderr)


if __name__ == "__main__":
    main()
