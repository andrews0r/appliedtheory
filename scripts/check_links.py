#!/usr/bin/env python3
"""Dead-link check over every external URL in the catalogue.

Fetches each distinct URL once (GET, honest user agent, 8 workers, one request per host at a time,
15 s timeout, cached in cache/linkcheck.json for 30 days) and writes data/link_report.csv with the
status of every entry: ok, redirect-to-root, http <code>, dns, timeout. Entries that are dead are
listed on stderr so they can be fixed by hand or re-resolved by scripts/fix_links.py.
"""
from __future__ import annotations

import csv
import json
import pathlib
import sys
import threading
import time
import urllib.request
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlparse

SITE = pathlib.Path(__file__).resolve().parent.parent
DATA, CACHE = SITE / "data", SITE / "cache"
UA = {"User-Agent": "frontier-concepts-catalogue/1.0 (link check; github.com/andrews0r/frontierconcepts)", "Accept": "text/html,*/*;q=0.5"}
TTL = 30 * 86400


def probe(url: str) -> dict:
    try:
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=15) as r:
            final = r.geturl()
            r.read(2048)
            out = {"status": r.status, "final": final}
            if urlparse(final).path.strip("/") == "" and urlparse(url).path.strip("/") != "":
                out["note"] = "redirect-to-root"
            return out
    except urllib.error.HTTPError as e:
        return {"status": e.code, "final": url}
    except Exception as e:  # noqa: BLE001
        name = type(e).__name__
        return {"status": 0, "final": url, "note": "timeout" if "timed out" in str(e).lower() or name == "timeout" else "dns" if "nodename" in str(e).lower() or "name or service" in str(e).lower() or "getaddrinfo" in str(e).lower() else name}


def main():
    progs = json.loads((DATA / "programs.json").read_text())
    lib = json.loads((DATA / "library.json").read_text())
    entries = []
    for kind, items in (("course", progs["courses"]), ("program", progs["programs"]), ("ranked", progs["ranked"]),
                        ("research", lib["research"]), ("explainer", lib["explainers"]), ("person", lib["people"])):
        for i in items:
            if i.get("url", "").startswith("http"):
                entries.append((kind, i["name"], i.get("provider") or i.get("by") or i.get("authors") or i.get("org", ""), i["url"]))
    urls = sorted({e[3] for e in entries})
    CACHE.mkdir(exist_ok=True)
    cpath = CACHE / "linkcheck.json"
    cache = json.loads(cpath.read_text()) if cpath.exists() else {}
    now = time.time()
    todo = [u for u in urls if u not in cache or now - cache[u].get("at", 0) > TTL]
    print(f"{len(entries)} entries, {len(urls)} distinct urls, {len(todo)} to fetch", file=sys.stderr, flush=True)
    locks: dict[str, threading.Lock] = defaultdict(threading.Lock)
    done = 0
    lock = threading.Lock()

    def work(u):
        nonlocal done
        with locks[urlparse(u).netloc]:
            r = probe(u)
            time.sleep(0.4)
        r["at"] = time.time()
        with lock:
            cache[u] = r
            done += 1
            if done % 100 == 0:
                cpath.write_text(json.dumps(cache))
                print(f"  {done}/{len(todo)}", file=sys.stderr, flush=True)

    with ThreadPoolExecutor(max_workers=8) as ex:
        list(ex.map(work, todo))
    cpath.write_text(json.dumps(cache))
    rows, dead = [], 0
    for kind, name, by, u in entries:
        c = cache.get(u, {})
        st = c.get("status", 0)
        verdict = c.get("note") or ("ok" if 200 <= st < 400 else f"http {st}" if st else "error")
        if verdict.startswith("http 4") or verdict in ("dns",) or verdict.startswith("http 5"):
            dead += 1
        rows.append({"kind": kind, "name": name, "by": by, "url": u, "verdict": verdict, "final": c.get("final", "")})
    with (DATA / "link_report.csv").open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["kind", "name", "by", "url", "verdict", "final"])
        w.writeheader(); w.writerows(rows)
    from collections import Counter
    print(Counter(r["verdict"] for r in rows).most_common(12), file=sys.stderr)
    print(f"wrote data/link_report.csv ({len(rows)} rows), {dead} dead", file=sys.stderr)


if __name__ == "__main__":
    main()
