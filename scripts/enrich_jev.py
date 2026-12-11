#!/usr/bin/env python3
"""Enrich the catalogue with TypeSafe's Jev model, offline, into data/enrich.csv.

For every entry (videos, courses, programs, papers, explainers, people) one request asks typed
questions: the level it suits, the taxonomy topic it teaches, how much it teaches, whether it is
a primary source and, for videos, what kind of video it is. Answers are cached per entry in
cache/jev.json, so re-runs only pay for new or changed rows. The site itself never calls the API:
scripts/build_v5.py reads the CSV at build time.

Setup: TYPESAFE_API_KEY=... in .env (git-ignored).

Usage:
  python3 scripts/enrich_jev.py --dry-run --limit 3      # print the states and questions, no calls
  python3 scripts/enrich_jev.py --sample 30              # 30 entries of each type, then a readable report
  python3 scripts/enrich_jev.py                          # everything not yet cached
  python3 scripts/enrich_jev.py --type video --limit 500
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import pathlib
import random
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

ROOT = pathlib.Path(__file__).resolve().parents[1]
DATA, CACHE = ROOT / "data", ROOT / "cache"
sys.path.insert(0, str(ROOT / "scripts"))
from build_search import collect  # noqa: E402

API = "https://api.typesafe.ai/v1/systemone"
MODEL = "jev-1.14.0"
VERSION = "q1"  # bump when the questions change, so cached answers are redone
PRICE_PER_MTOK = 0.042
TYPE_WORD = {"video": "video", "course": "course", "program": "program", "research": "paper, book or essay", "explainer": "interactive explainer", "person": "person to follow"}
VIDEO_KINDS = {
    "lecture": "A lecture or lesson that teaches a subject from a course, class or series",
    "talk": "A conference talk, keynote or seminar presenting work or ideas",
    "interview": "An interview, podcast or conversation",
    "documentary": "A documentary or long-form film",
    "demo": "A demonstration, walkthrough or technical update of a product or system",
    "panel": "A panel discussion with several speakers",
    "other": "None of these",
}
LEVELS = {
    "beginner": "For someone new to the field: no prior maths or code in it assumed; introductions, overviews, first courses",
    "intermediate": "For someone who knows the basics and wants the working knowledge of the field: standard courses, core papers, applied projects",
    "advanced": "For someone working in the field: research papers, graduate material, frontier methods, selective programs",
}
QUALITY = [
    "Not instructional: news, a launch, a promo, a reaction or entertainment",
    "Mentions the subject but teaches little about how it works",
    "Teaches the subject at a basic level",
    "Teaches it clearly and in depth",
    "A canonical reference people in the field recommend",
]


def load_env() -> None:
    p = ROOT / ".env"
    if p.exists():
        for line in p.read_text().splitlines():
            if "=" in line and not line.strip().startswith("#"):
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def topics_by_field() -> dict:
    tax = json.loads((DATA / "taxonomy.json").read_text())
    out = {}
    for f in tax["fields"]:
        out[f["slug"]] = {t: sf["name"] for tr in f["tracks"] for sf in tr["subfields"] for t in sf["topics"]}
    return out


def state_of(it: dict, fields: dict) -> dict:
    s = {"type": TYPE_WORD[it["t"]], "title": it["n"], "fields": ", ".join(fields[f]["name"] for f in it["f"] if f in fields)}
    if it.get("by"):
        s["by"] = it["by"]
    if it.get("d"):
        s["about"] = it["d"]
    if it.get("k"):
        s["kind"] = it["k"] + (" / " + it["kk"] if it.get("kk") and it["kk"] != it["k"] else "")
    if it.get("lv"):
        s["level_stated_by_source"] = it["lv"]
    if it.get("m"):
        s["mode"] = it["m"]
    if it["t"] == "video" and it.get("l"):
        s["length_minutes"] = round(it["l"] / 60)
    return s


def questions_of(it: dict, topics: dict) -> dict:
    tops = {}
    for f in it["f"]:
        tops.update(topics.get(f, {}))
    crit = {t: f"Topic in {sf}" for t, sf in list(tops.items())[:254]}
    crit["other"] = "None of these topics, or the whole field in general"
    # Only the questions that make sense for the type: a person has no level, a programme teaches nothing by itself.
    t = it["t"]
    q = {"topic": {"type": "choice", "instructions": "Which one topic does this entry mainly teach or belong to? Pick 'other' if it covers the whole field or none of the topics fits.", "criteria": crit}}
    if t != "person":
        q["level"] = {"type": "choice", "instructions": "Which level of learner is this entry for? Judge from what it is, who made it and the kind of entry; a research paper or a graduate program is advanced unless it is explicitly introductory.", "criteria": LEVELS}
    if t in ("video", "course", "research", "explainer"):
        q["quality"] = {"type": "score", "instructions": "How much does this entry teach someone about how the subject actually works?", "criteria": QUALITY}
    if t in ("video", "research", "explainer"):
        q["primary"] = {"type": "noul", "instructions": "Is this a primary source: made by the people, lab, company or university doing the work, or the original paper or textbook, rather than a summary, a reaction or third-party coverage?"}
    if t == "video":
        q["kind"] = {"type": "choice", "instructions": "What kind of video is this?", "criteria": VIDEO_KINDS}
    return q


class Client:
    def __init__(self, key: str) -> None:
        self.key, self.lock, self.tokens, self.calls = key, threading.Lock(), 0, 0

    def ask(self, state: dict, questions: dict) -> dict:
        body = json.dumps({"model": MODEL, "state": state, "questions": questions}).encode()
        for attempt in range(6):
            req = urllib.request.Request(API, data=body, method="POST", headers={"Authorization": "Bearer " + self.key, "Content-Type": "application/json", "User-Agent": "frontier-concepts-catalogue/1.0 (offline enrichment)"})
            try:
                with urllib.request.urlopen(req, timeout=60) as r:
                    out = json.loads(r.read().decode())
                with self.lock:
                    self.tokens += int(out.get("usage", {}).get("input_tokens", 0))
                    self.calls += 1
                return out
            except urllib.error.HTTPError as e:
                detail = e.read().decode(errors="replace")[:300]
                if e.code in (429, 529, 500, 502, 503) and attempt < 5:
                    wait = float(e.headers.get("retry-after") or 0) or (2 ** attempt)
                    time.sleep(min(wait, 60))
                    continue
                raise RuntimeError(f"HTTP {e.code}: {detail}") from None
            except (urllib.error.URLError, TimeoutError):
                if attempt < 5:
                    time.sleep(2 ** attempt)
                    continue
                raise
        raise RuntimeError("gave up")


def flatten(it: dict, ans: dict) -> dict:
    a = ans.get("answers", {})
    row = {"id": it["id"], "type": it["t"], "name": it["n"][:80]}
    lv = a.get("level", {}); row["level"] = lv.get("choice", ""); row["level_conf"] = round(float(lv.get("confidence", 0)), 2)
    tp = a.get("topic", {}); row["topic"] = tp.get("choice", ""); row["topic_conf"] = round(float(tp.get("confidence", 0)), 2)
    row["quality"] = round(float(a["quality"]["score"]), 2) if "quality" in a and it["t"] in ("video", "course", "research", "explainer") else ""
    row["primary"] = round(float(a["primary"]["noul"]), 2) if "primary" in a and it["t"] in ("video", "research", "explainer") else ""
    if it["t"] == "person":
        row["level"], row["level_conf"] = "", ""
    k = a.get("kind", {}); row["kind"] = k.get("choice", ""); row["kind_conf"] = round(float(k.get("confidence", 0)), 2) if k else ""
    return row


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dry-run", action="store_true", help="print states and questions, call nothing")
    ap.add_argument("--sample", type=int, default=0, help="N entries of each type, chosen at random with a fixed seed")
    ap.add_argument("--limit", type=int, default=0, help="at most N entries this run")
    ap.add_argument("--type", default="", help="only this type (video, course, program, research, explainer, person)")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--redo", action="store_true", help="ignore the cache for the chosen entries")
    args = ap.parse_args()

    load_env()
    c = collect()
    fields = {f["slug"]: f for f in c["fields"]}
    topics = topics_by_field()
    items = [i for i in c["items"] if not args.type or i["t"] == args.type]
    if args.sample:
        rnd = random.Random(7)
        by_t = {}
        for i in items:
            by_t.setdefault(i["t"], []).append(i)
        items = [x for t in by_t for x in rnd.sample(by_t[t], min(args.sample, len(by_t[t])))]
    CACHE.mkdir(exist_ok=True)
    cpath = CACHE / "jev.json"
    cache = json.loads(cpath.read_text()) if cpath.exists() else {}
    todo = [i for i in items if args.redo or cache.get(i["id"], {}).get("v") != VERSION]
    if args.limit:
        todo = todo[: args.limit]

    if args.dry_run:
        for it in todo[:5]:
            print(json.dumps({"state": state_of(it, fields), "questions": {k: (v["instructions"][:60] + "… [" + str(len(v.get("criteria", []))) + " options]") for k, v in questions_of(it, topics).items()}}, indent=1, ensure_ascii=False))
        est = sum(len(json.dumps(state_of(it, fields))) + len(json.dumps(questions_of(it, topics))) for it in todo) / 4
        print(f"\n{len(todo)} entries to ask, roughly {est / 1e6:.2f}M input tokens, about ${est / 1e6 * PRICE_PER_MTOK:.2f}")
        return

    key = os.environ.get("TYPESAFE_API_KEY")
    if not key:
        sys.exit("TYPESAFE_API_KEY is not set: add it to .env")
    client = Client(key)
    print(f"{len(items)} entries chosen, {len(items) - len(todo)} cached, {len(todo)} to ask ({args.workers} workers)")
    done, failed, lock = 0, [], threading.Lock()

    def work(it):
        return it, client.ask(state_of(it, fields), questions_of(it, topics))

    with ThreadPoolExecutor(max_workers=args.workers) as ex:
        futs = [ex.submit(work, it) for it in todo]
        for f in as_completed(futs):
            try:
                it, ans = f.result()
            except Exception as e:  # noqa: BLE001
                failed.append(str(e)[:160])
                continue
            with lock:
                cache[it["id"]] = {"v": VERSION, "a": ans.get("answers", {}), "u": ans.get("usage", {})}
                done += 1
                if done % 25 == 0 or done == len(todo):
                    cpath.write_text(json.dumps(cache))
                    print(f"  {done}/{len(todo)}  {client.tokens:,} input tokens  ${client.tokens / 1e6 * PRICE_PER_MTOK:.3f}")
    cpath.write_text(json.dumps(cache))

    # the CSV covers everything cached at this version, not only this run
    by_id = {i["id"]: i for i in c["items"]}
    rows = [flatten(by_id[k], {"answers": v["a"]}) for k, v in cache.items() if v.get("v") == VERSION and k in by_id]
    rows.sort(key=lambda r: (r["type"], r["id"]))
    with (DATA / "enrich.csv").open("w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=["id", "type", "name", "level", "level_conf", "topic", "topic_conf", "quality", "primary", "kind", "kind_conf"])
        w.writeheader()
        w.writerows(rows)
    print(f"wrote data/enrich.csv ({len(rows)} rows); this run: {client.calls} calls, {client.tokens:,} input tokens, ${client.tokens / 1e6 * PRICE_PER_MTOK:.3f}; {len(failed)} failed")
    for e in failed[:5]:
        print("  !", e)

    if args.sample or args.limit:
        print("\nSample of answers (level · topic · quality 0-4 · primary · kind):")
        for r in [x for x in rows if x["id"] in {i["id"] for i in todo}][:60]:
            print(f"  {r['type']:9} {r['name'][:52]:52} {r['level']:12} {r['level_conf'] or '':>4}  {r['topic'][:34]:34} {r['topic_conf']:.2f}  q{r['quality'] or '-'}  p{r['primary'] or '-'}  {r['kind']}")


if __name__ == "__main__":
    main()
