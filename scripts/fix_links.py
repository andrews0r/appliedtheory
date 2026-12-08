#!/usr/bin/env python3
"""Replace bare-domain and missing links in the catalogue with the entry's own page.

For every course, program, ranked program and research item whose URL is missing or only a domain
root, search for "<name> <provider>", prefer a result on the provider's own domain with a real path,
fetch it and keep it only if the page mentions the entry. Results go to data/url_overrides.csv, which
scripts/build_programs.py and scripts/build_library.py apply to entries whose own URL is generic.
Polite: honest user agent, one search every 2.5 s, one fetch per candidate, cached in cache/links.json.
Entries listed in data/url_manual.csv (hand-checked) are never searched or overwritten.
Usage: fix_links.py [--limit N] [--only compiler|ranked|top|all] [--retry-misses] [--sleep SECONDS]
"""
from __future__ import annotations

import csv
import html
import json
import pathlib
import re
import sys
import time
import urllib.parse
import urllib.request
from urllib.parse import urlparse

SITE = pathlib.Path(__file__).resolve().parent.parent
DATA, CACHE = SITE / "data", SITE / "cache"
UA = {"User-Agent": "frontier-concepts-catalogue/1.0 (link audit; github.com/andrews0r/frontierconcepts)", "Accept": "text/html,*/*;q=0.5"}
STOP = {"the", "and", "for", "of", "in", "a", "an", "to", "with", "on", "at", "by", "program", "programme", "course", "courses", "online", "university", "institute", "school", "lab", "laboratory"}
BAD_HOSTS = ("youtube.com", "youtu.be", "facebook.com", "twitter.com", "x.com", "linkedin.com", "reddit.com", "wikipedia.org", "instagram.com", "tiktok.com", "quora.com", "medium.com", "coursera.org/search", "classcentral.com", "glassdoor", "indeed.com",
             # aggregators and guides that outrank the programme's own page when the entry has no provider domain
             "profellow.com", "thefellowships.in", "questd.ai", "startupkit.pro", "scholarshipbob.com", "scholarway.net", "grantedai.com", "prachub.com", "interndock.com", "xraze.ai", "wigsat.org", "deductionlist.com", "mapd.cc", "iiserconnect.com", "titansabroad.org", "scholarshipsinstitute.com", "scribd.com", "substack.com", "preplounge.com", "joinleland.com", "getsmartresume.com", "productleadership.com", "tryvuna.com", "pathwaystoscience.org", "businessinsider.com", "thesaurus.com", "extern.com", "archive.org", "github.com", "opportunitiesforyouth", "opportunitydesk", "scholarships.com", "fastweb", "mladvisor", "yocket", "collegevine", "handshake")


def generic(u: str, name: str = "") -> bool:
    """Missing, or a bare domain that does not itself name the resource."""
    if not u:
        return True
    pu = urlparse(u)
    path = pu.path.strip("/")
    root = (not path and not pu.query) or (len(path.split("/")) == 1 and path in ("en", "home", "index.html", "index.php", "en-us", "en-gb", "us", "uk"))
    if not root:
        return False
    host = pu.netloc.lower().replace("www.", "")
    labels = [l for l in host.split(".") if l]
    if len(labels) > 2 and not (len(labels) == 3 and labels[-2] in ("ac", "co", "edu", "org", "gov", "com")):
        return False  # a dedicated subdomain (underactuated.mit.edu, master-qe.ethz.ch) is the resource's own site
    return not any(t in host for t in tokens(name) if len(t) > 3)


def tokens(s: str) -> set[str]:
    return {t for t in re.findall(r"[a-z0-9]+", (s or "").lower()) if len(t) > 2 and t not in STOP}


def get(url: str, limit: int = 400_000) -> tuple[int, str]:
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=15) as r:
            ctype = r.headers.get("Content-Type", "")
            if "html" not in ctype and "text" not in ctype:
                return r.status, ""
            return r.status, r.read(limit).decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return e.code, ""
    except Exception:  # noqa: BLE001
        return 0, ""


def search(q: str) -> list[tuple[str, str]]:
    status, page = get("https://lite.duckduckgo.com/lite/?q=" + urllib.parse.quote(q))
    out = []
    for href, title in re.findall(r'<a rel="nofollow" href="([^"]+)" class=[\'"]result-link[\'"]>(.*?)</a>', page, re.S):
        m = re.search(r"uddg=([^&]+)", href)
        u = urllib.parse.unquote(m.group(1)) if m else href
        if u.startswith("//"):
            continue
        out.append((u, re.sub(r"<[^>]+>", "", html.unescape(title)).strip()))
    return out


def text_of(page: str) -> str:
    page = re.sub(r"(?is)<(script|style|noscript|svg)[^>]*>.*?</\1>", " ", page)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"(?s)<[^>]+>", " ", page))).lower()


SLEEP = 2.5


def resolve(name: str, provider: str, old: str, cache: dict, retry_misses: bool = False) -> dict:
    key = f"{name}|{provider}"
    if key in cache and (cache[key].get("url") or not retry_misses):
        return cache[key]
    q = re.sub(r"\([^)]*\)", "", f"{name} {provider}").strip()
    results = search(q)
    time.sleep(SLEEP)
    own = urlparse(old).netloc.replace("www.", "") if old else ""
    ptoks = tokens(provider)
    ntoks = tokens(name)
    scored = []
    for u, title in results[:8]:
        host = urlparse(u).netloc.replace("www.", "")
        if any(b in u for b in BAD_HOSTS) or generic(u, name):
            continue
        s = len(ntoks & tokens(title)) / max(1, len(ntoks))
        depth = len([x for x in urlparse(u).path.split("/") if x])
        s += 0.15 if depth <= 2 else 0
        if re.search(r"recipient|faq|/news|/blog|/press|apply|admission|application|contact|/tag/|/category/|/events?/", u.lower()):
            s -= 0.25
        if own and (host == own or host.endswith("." + own) or own.endswith("." + host)):
            s += 0.6
        elif ptoks and any(p in host for p in ptoks if len(p) > 3):
            s += 0.4
        if u.lower().endswith(".pdf"):
            s -= 0.3
        scored.append((s, u, title))
    scored.sort(reverse=True)
    for s, u, title in scored[:3]:
        if s < 0.3:
            break
        status, page = get(u)
        if status != 200 or not page:
            continue
        t = text_of(page)
        hit = sum(1 for k in ntoks if k in t) / max(1, len(ntoks))
        if hit >= 0.5:
            cache[key] = {"url": u, "title": title, "score": round(s, 2), "hit": round(hit, 2)}
            return cache[key]
    cache[key] = {"url": "", "title": "", "score": 0, "hit": 0}
    return cache[key]


def main():
    global SLEEP
    args = sys.argv[1:]
    limit = int(args[args.index("--limit") + 1]) if "--limit" in args else 10**9
    only = args[args.index("--only") + 1] if "--only" in args else "all"
    retry = "--retry-misses" in args
    if "--sleep" in args:
        SLEEP = float(args[args.index("--sleep") + 1])
    manual = set()
    mpath = DATA / "url_manual.csv"
    if mpath.exists():
        for r in csv.DictReader(mpath.open(encoding="utf-8")):
            manual.add((r["kind"], r["name"].strip().lower(), r["provider"].strip().lower()))
    progs = json.loads((DATA / "programs.json").read_text())
    lib = json.loads((DATA / "library.json").read_text())
    # priority: things the compiler links, then the ranked list, then everything by score
    refs = set()
    for f in ("curriculum.csv", "units.csv"):
        for r in csv.DictReader((DATA / f).open(encoding="utf-8")):
            refs.add((r.get("ref") or r.get("read") or "").lower())
    def is_ref(name):
        n = name.lower()
        return any(x and x in n for x in refs)
    dead = set()
    rpath = DATA / "link_report.csv"
    if rpath.exists():  # dead pages from scripts/check_links.py are re-resolved like missing ones
        for r in csv.DictReader(rpath.open(encoding="utf-8")):
            if r["verdict"] in ("http 404", "http 410", "http 503", "http 522"):
                dead.add(r["url"])
    targets = []
    for kind, items in (("course", progs["courses"]), ("program", progs["programs"]), ("ranked", progs["ranked"]), ("research", lib["research"])):
        for i in items:
            if (kind, i["name"].strip().lower(), (i.get("provider") or i.get("authors", "")).strip().lower()) in manual:
                continue
            if generic(i.get("url", ""), i["name"]) or i.get("url", "") in dead:
                pri = 0 if is_ref(i["name"]) else 1 if kind == "ranked" else 2
                targets.append((pri, -(i.get("score") or 0), kind, i["name"], i.get("provider") or i.get("authors", ""), i.get("url", "")))
    targets.sort()
    if only == "compiler":
        targets = [t for t in targets if t[0] == 0]
    elif only == "ranked":
        targets = [t for t in targets if t[0] <= 1]
    elif only == "top":
        targets = targets[:600]
    targets = targets[:limit]
    CACHE.mkdir(exist_ok=True)
    cpath = CACHE / "links.json"
    cache = json.loads(cpath.read_text()) if cpath.exists() else {}
    print(f"{len(targets)} targets ({sum(1 for t in targets if f'{t[3]}|{t[4]}' not in cache)} new)", file=sys.stderr, flush=True)
    done = 0
    for pri, _, kind, name, provider, old in targets:
        r = resolve(name, provider, old, cache, retry)
        done += 1
        if done % 20 == 0:
            cpath.write_text(json.dumps(cache, ensure_ascii=False, indent=0))
            print(f"  {done}/{len(targets)} resolved {sum(1 for t in targets[:done] if cache.get(f'{t[3]}|{t[4]}', {}).get('url'))}", file=sys.stderr, flush=True)
    cpath.write_text(json.dumps(cache, ensure_ascii=False, indent=0))
    # overrides file: every cached hit, for every generic entry
    rows = []
    for pri, _, kind, name, provider, old in targets:
        c = cache.get(f"{name}|{provider}", {})
        if c.get("url"):
            rows.append({"kind": kind, "name": name, "provider": provider, "url": c["url"], "title": c["title"], "hit": c["hit"]})
    opath = DATA / "url_overrides.csv"
    old_rows = list(csv.DictReader(opath.open(encoding="utf-8"))) if opath.exists() else []
    seen = {(r["kind"], r["name"], r["provider"]) for r in rows}
    rows += [r for r in old_rows if (r["kind"], r["name"], r["provider"]) not in seen]
    with opath.open("w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=["kind", "name", "provider", "url", "title", "hit"])
        w.writeheader(); w.writerows(rows)
    print(f"wrote data/url_overrides.csv ({len(rows)} rows); resolved {sum(1 for t in targets if cache.get(f'{t[3]}|{t[4]}', {}).get('url'))} of {len(targets)}", file=sys.stderr)


if __name__ == "__main__":
    main()
