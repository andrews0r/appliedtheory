#!/usr/bin/env python3
"""Estimate hours for curriculum steps that no rule covers, with Jev, into data/step_hours.csv.

build_guides.step_hours() already knows a video's length and reads chapter and lecture counts from
the notes. For the rest (a course with no stated length, a textbook with no chapter range) this asks
one banded question per step and stores the midpoint. Re-runs only ask about new steps.

Setup: TYPESAFE_API_KEY in .env. Usage: python3 scripts/estimate_hours.py [--dry-run] [--redo]
"""
from __future__ import annotations

import argparse
import csv
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
DATA, CACHE = ROOT / "data", ROOT / "cache"
sys.path.insert(0, str(ROOT / "scripts"))
import build_guides as bg  # noqa: E402
from enrich_jev import Client, load_env  # noqa: E402

BANDS = ["Under an hour", "1 to 2 hours", "3 to 5 hours", "6 to 10 hours", "11 to 20 hours", "21 to 40 hours", "More than 40 hours"]
MID = [0.5, 1.5, 4, 8, 15, 30, 60]
RULED = re.compile(r"chapters? \d+(?: to | and |–|-)\d+|first \w+ chapters|\bchapter \d+\b|\d+ lectures|one[- ]page", re.I)


def hours_from_score(x: float) -> float:
    i = max(0, min(len(MID) - 1, int(x)))
    j = min(len(MID) - 1, i + 1)
    return round((MID[i] + (MID[j] - MID[i]) * (x - i)) * 2) / 2


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--redo", action="store_true")
    args = ap.parse_args()
    load_env()
    curricula, units = bg.load_curriculum(), bg.load_units()
    todo = []
    for track, lvls in curricula.items():
        for lv, steps in lvls.items():
            for st in steps:
                if st["kind"] in ("take", "read", "attend") and not RULED.search(f"{st['ref']} {st['note']}"):
                    todo.append({"id": f"{track}-{lv}-{st['step']}", "kind": st["kind"], "ref": st["ref"], "note": st["note"], "track": track, "level": lv})
    for track, lvls in units.items():
        for lv, us in lvls.items():
            for u in us:
                if u.get("read") and not RULED.search(f"{u['read']} {u.get('read_note', '')}"):
                    todo.append({"id": f"must-{track}-{lv}-{u['n']}", "kind": "read", "ref": u["read"], "note": u.get("read_note", ""), "track": track, "level": lv})
    path = DATA / "step_hours.csv"
    have = {r["id"]: r for r in csv.DictReader(path.open())} if path.exists() and not args.redo else {}
    ask = [t for t in todo if t["id"] not in have]
    print(f"{len(todo)} steps without a length rule, {len(have)} estimated already, {len(ask)} to ask")
    if args.dry_run:
        for t in ask[:8]:
            print("  ", t["id"], "|", t["kind"], "|", t["ref"][:50], "|", t["note"][:60])
        return
    import os
    key = os.environ.get("TYPESAFE_API_KEY")
    if not key:
        sys.exit("TYPESAFE_API_KEY is not set: add it to .env")
    client = Client(key)
    KW = {"take": "complete this course or programme properly, doing its exercises", "read": "read this and understand it, taking notes", "attend": "attend this"}
    for t in ask:
        state = {"what": t["ref"], "about": t["note"], "kind": t["kind"], "field": t["track"], "level": t["level"]}
        q = {"hours": {"type": "score", "instructions": f"How many hours would a motivated {t['level']} learner need to {KW[t['kind']]}? For a full university course count all lectures and problem sets; for a book count the whole book unless the note names a part.", "criteria": BANDS}}
        try:
            ans = client.ask(state, q)
            sc = float(ans["answers"]["hours"]["score"])
            have[t["id"]] = {"id": t["id"], "hours": hours_from_score(sc), "band": BANDS[max(0, min(len(BANDS) - 1, round(sc)))], "basis": "jev", "ref": t["ref"][:80]}
            print(f"  {t['id']:34} {have[t['id']]['hours']:>5} h  {t['ref'][:50]}")
        except Exception as e:  # noqa: BLE001
            print("  !", t["id"], str(e)[:120])
    with path.open("w", newline="") as fh:
        w = csv.DictWriter(fh, fieldnames=["id", "hours", "band", "basis", "ref"])
        w.writeheader()
        w.writerows(sorted(have.values(), key=lambda r: r["id"]))
    print(f"wrote data/step_hours.csv ({len(have)} rows); {client.calls} calls, {client.tokens:,} input tokens, ${client.tokens / 1e6 * 0.042:.3f}")


if __name__ == "__main__":
    main()
