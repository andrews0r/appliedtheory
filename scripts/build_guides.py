#!/usr/bin/env python3
"""Question-led, crawlable pages: the answers a learner is looking for before they
pick how to get into a field, written as plain HTML so search engines and AI
assistants can read and cite them.

  learn/<field>/index.html     "How to learn <field>": answer first, then the best
                               videos, courses and programs, and an FAQ (FAQPage schema)
  courses/<field>/index.html   top courses per field as a static table (ItemList schema)
  programs/<field>/index.html  top programs per field as a static table (ItemList schema)
  about/index.html             what the site is, who it is for, how it is built,
                               with supportable numbers and honest comparisons

Called from build_pages.py; returns the URLs it wrote for the sitemap and llms.txt.
"""
from __future__ import annotations

import json
import pathlib
import re
import sys
import sys as _sys
_sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from fields import FIELD_BY_SLUG, MERGE, TRACKS, TRACK_BY_SLUG, merge_videos  # noqa: E402
import pathlib

SITE = pathlib.Path(__file__).resolve().parent.parent
DATA = SITE / "data"
BASE = "https://frontierconcepts.org"
NAME = "Frontier Concepts"

# Field-specific framing: what the field is, what people ask before starting, and a
# plain recommendation for where to begin. Kept short and specific.
FIELD_GUIDE = {
    "ai": {
        "q": "How do I learn AI and machine learning?",
        "intro": "AI is machine learning at scale: models that learn from data instead of being programmed. The fundamentals are linear algebra and probability, neural networks and how they are trained, and the transformer that today's language models are built on. Everything else in the field is built from those.",
        "start": "Pick a level and the hours you have, then compile. Beginner builds a network by hand with Karpathy and ships one classifier; intermediate is fast.ai, the transformer paper and a fine-tuned model of your own; advanced is reinforcement learning, scaling laws and interpretability, ending in a replication and an application to a research programme.",
        "faq": [
            ("Do I need a degree to work in AI?", "No for engineering roles, usually yes for research roles at frontier labs, where a PhD or a research fellowship (Anthropic Fellows, Google PhD Fellowship, NVIDIA Graduate Fellowship) is the common route."),
            ("What is the best free way to learn deep learning?", "Karpathy's Zero to Hero series plus the free Deep Learning book and fast.ai; all three are free and are the most frequently recommended resources on Hacker News over the past decade."),
            ("Which math do I need first?", "Linear algebra, probability and multivariable calculus at an undergraduate level; Mathematics for Machine Learning (Deisenroth, Faisal, Ong) is the free text written for exactly this."),
        ],
    },
    "robotics": {
        "q": "How do I get into robotics?",
        "intro": "Robotics is making machines move and act in the physical world. The fundamentals are the mathematics of motion, feedback control, sensing under noise, and planning. Learning is now entering the loop, but it sits on top of those, not in place of them.",
        "start": "Pick a level and the hours you have, then compile. Beginner is kinematics, feedback and a simulated robot you drive; intermediate is Tedrake's courses, SLAM, planning and a pick-and-place that works; advanced is robot learning from ACT to π0, a policy you train yourself, and the research summers that lead into the field.",
        "faq": [
            ("Should I learn ROS first?", "Learn the fundamentals (kinematics, dynamics, control) first; ROS is tooling and is fastest to pick up once you have a robot or simulator to point it at."),
            ("Which programs lead into robotics companies?", "ETH Zurich's Robotics, Systems and Control MSc, Michigan Robotics, CMU's Robotics Institute, and internships at NVIDIA, Boston Dynamics and the national labs are the routes that appear repeatedly among hires."),
            ("Can I learn robotics without a robot?", "Yes: Tedrake's courses run in simulation, and Isaac Sim, MuJoCo and Gazebo are free; a cheap arm or a quadruped kit comes later."),
        ],
    },
    "quantum": {
        "q": "How do I learn quantum computing?",
        "intro": "Quantum computing uses qubits, which can be in superposition and entangled, to run algorithms that classical computers cannot run efficiently. The fundamentals are linear algebra, the gate model, a handful of algorithms, and error correction. The machines are real but small; the field is about making them larger.",
        "start": "Pick a level and the hours you have, then compile. Beginner is qubits, Bell states and a first algorithm on a simulator; intermediate is Qiskit on real hardware, Nielsen and Chuang, and a VQE you run; advanced is Preskill's notes, surface codes with a decoder you write, and the way into a lab.",
        "faq": [
            ("Do I need a physics degree?", "Not to start: linear algebra and a willingness to work in the Dirac notation are enough for the gate model. Hardware research is where the physics PhD becomes necessary."),
            ("Which language or framework should I use?", "Qiskit (IBM) is the most widely taught; Cirq (Google) and PennyLane (Xanadu) are the other two worth knowing. All are Python."),
            ("Which programs are worth applying to?", "QWorld's QBronze and QSilver workshops, IBM's Quantum Challenge, ETH's Quantum Engineering MSc, and the summer schools at Waterloo's IQC and Perimeter Institute."),
        ],
    },
    "space": {
        "q": "How do I get into space exploration and aerospace?",
        "intro": "Spaceflight is engineering under the hardest constraints: mass, heat, radiation and no second chances. The fundamentals are orbital mechanics, propulsion, spacecraft systems and the discipline of mission design. Nearly all of it is public, because the agencies and universities publish.",
        "start": "Pick a level and the hours you have, then compile. Beginner is orbits by intuition, a Hohmann transfer by hand and a launch to orbit in Kerbal; intermediate is astrodynamics, propulsion and budgets that close; advanced is systems engineering, a CubeSat proposal and the internships and fellowships that take you in.",
        "faq": [
            ("What degree do space companies hire from?", "Aerospace, mechanical and electrical engineering, plus computer science for flight software; Stanford Aero/Astro, Purdue, Michigan, Colorado Boulder and Caltech appear most often."),
            ("How do I get hands-on experience?", "University rocketry and CubeSat teams, NASA's Lunabotics and Space Apps challenges, and the Mars Desert Research Station field program."),
            ("Is there a path without a degree?", "Rarely for engineering; the companies hire from the programs above. Software and data roles are the exception."),
        ],
    },
    "biotech": {
        "q": "How do I learn biotechnology and synthetic biology?",
        "intro": "Biotechnology is engineering with living systems. The fundamentals are the cell and the molecule, the lab methods that read and write DNA, and the computation that makes sense of the data. Gene editing and protein design are where the field is moving fastest.",
        "start": "Pick a level and the hours you have, then compile. Beginner is the cell, CRISPR explained, a protein annotated and twenty Rosalind problems; intermediate is bioinformatics, wet-lab methods, an edit designed and a circuit modelled; advanced is protein design from the papers, single-cell data end to end, and the research summer.",
        "faq": [
            ("Can I work in biotech without a PhD?", "Yes in engineering, data and manufacturing roles; discovery research still expects a PhD, which is why fellowships and research training programs matter here."),
            ("Where do I learn CRISPR and gene editing?", "Jennifer Doudna's and the Broad Institute's lectures for the science; Addgene's guides and iGEM for hands-on; Mammoth Biosciences and Profluent for where the field is going."),
            ("Which accelerators focus on biotech?", "Nucleate Activator, IndieBio, LabCentral and Y Combinator all take bio companies; Flagship Pioneering creates them in-house."),
        ],
    },
    "neurotech": {
        "q": "How do I get into neurotechnology and brain-computer interfaces?",
        "intro": "Neurotechnology is reading from and writing to the nervous system. The fundamentals are how neurons compute, how their signals are recorded and stimulated, and how those signals are decoded. Brain-computer interfaces are the field's frontier, and they now work in people.",
        "start": "Pick a level and the hours you have, then compile. Beginner is the brain, neurons you simulate and an EEG you read; intermediate is neural computation, recording methods and a decoder you build; advanced is implants in people, a closed loop on live signal, and the way into a lab or a company.",
        "faq": [
            ("What background do BCI companies want?", "Electrical or biomedical engineering, neuroscience with programming, or machine learning with signal processing; Neuralink, Synchron and Paradromics hire across all three."),
            ("How do I get hands-on without a lab?", "An OpenBCI board, NeuroTechX's community projects, Backyard Brains kits and the Brainhack events."),
            ("Which programs are the real entry points?", "Neuromatch Academy, the Marine Biological Laboratory's neuroscience courses, Cold Spring Harbor's neuroscience programs and the Allen Institute's summer workshops."),
        ],
    },
    "semiconductors": {
        "q": "How do I learn chip design and semiconductors?",
        "intro": "Semiconductors are the devices and circuits that every computer is made of. The fundamentals are the transistor and its physics, digital design, computer architecture, and the tools that turn a design into silicon. With open-source tools you can now tape out a real chip.",
        "start": "Pick a level and the hours you have, then compile. Beginner is gates to a CPU you build and the transistor from its inventors; intermediate is device physics, Verilog until fluent, a pipelined core and a Tiny Tapeout submission; advanced is architecture, scaling, fabs and analog, with the REU and the industry route at the end.",
        "faq": [
            ("Can I really make my own chip?", "Yes: Tiny Tapeout puts your design on a shared wafer for a few hundred dollars using the open SkyWater process and the OpenROAD tools."),
            ("Which companies train people?", "TSMC, Intel, Micron, ASML, Applied Materials and Lam Research all run internships and early-career programs; Cadence and Synopsys run tool certification."),
            ("What math and physics do I need?", "Circuit theory, semiconductor device physics and digital logic; Razavi's electronics lectures cover the analog side."),
        ],
    },
    "energy": {
        "q": "How do I get into advanced energy and fusion?",
        "intro": "Advanced energy is the engineering of generation, storage and the grid, from solar and batteries to fission and fusion. The fundamentals are the numbers: units, efficiency limits, costs and the behaviour of a grid over a year. Fusion is the long bet; storage and the grid are the near one.",
        "start": "Pick a level and the hours you have, then compile. Beginner is MacKay's numbers, a rooftop array sized and a week of grid data; intermediate is sustainable energy and fission from MIT, the Shockley-Queisser limit computed and a grid dispatched for a year; advanced is fusion engineering, storage at scale, a firm clean portfolio and the fellowships.",
        "faq": [
            ("Is fusion a realistic career now?", "Yes: Commonwealth Fusion Systems, Helion, TAE and the public ITER and SPARC programs are hiring across plasma physics, magnets, materials and controls."),
            ("Which programs lead into energy work?", "MIT's and Stanford's energy degrees, the DOE and NREL internships, the Princeton Plasma Physics Laboratory programs and Breakthrough Energy's fellows."),
            ("Do I need nuclear engineering specifically?", "No; mechanical, electrical and materials engineers make up most of the field, and the plasma-specific knowledge is learned on the job or in a master's."),
        ],
    },
    "nanotech": {
        "q": "How do I learn nanotechnology and nanofabrication?",
        "intro": "Nanotechnology is materials and devices at the scale where surfaces dominate and quantum effects appear. The fundamentals are solid-state chemistry, the microscopes that see atoms, and the fabrication that builds with them. Graphene, quantum dots and DNA origami are its signature results.",
        "start": "Pick a level and the hours you have, then compile. Beginner is Feynman, solid-state chemistry and a crystal you build; intermediate is nanoelectronics, microscopy, carbon and a DNA origami designed; advanced is DNA nanotechnology, devices modelled, one material traced from paper to product, and the research summer.",
        "faq": [
            ("How do I get access to a cleanroom?", "Through university user facilities in the NNCI network, which take external users, and through programs like Penn State's NACK network and MIT.nano."),
            ("Which degrees lead here?", "Materials science, electrical engineering, chemistry and physics; Cornell, Purdue, Stanford and Penn State run the largest nanofabrication programs."),
            ("What is the industry route?", "Semiconductor and instrumentation companies, Bruker, Oxford Instruments, Applied Materials, and the nanomaterials startups such as Chiral and SkyNano."),
        ],
    },
}


def esc(s):
    return str(s or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def shell(title, description, canonical, body, jsonld, crumbs):
    from build_pages import page_shell  # same shell as the playlist pages
    ld = {"@context": "https://schema.org", "@graph": [jsonld, {
        "@type": "BreadcrumbList",
        "itemListElement": [{"@type": "ListItem", "position": i + 1, "name": n, "item": u} for i, (n, u) in enumerate(crumbs)],
    }]}
    return page_shell(title, description, canonical, body, ld)


def brand_nav(active=""):
    from build_pages import brand
    links = [("Videos", "/videos/"), ("Programs", "/programs/"), ("Research", "/research/"), ("People", "/people/"), ("Explainers", "/explainers/"), ("About", "/about/")]
    return brand() + '<nav class="chips" style="position:static">' + "".join(
        f'<a class="chip small {"active" if l == active else ""}" href="{u}">{l}</a>' for l, u in links) + "</nav>"


def table(rows, cols):
    head = "".join(f"<th>{esc(c)}</th>" for c in cols)
    return f'<div class="table-wrap"><table class="table"><thead><tr>{head}</tr></thead><tbody>{"".join(rows)}</tbody></table></div>'


def course_row(i):
    link = f'<a href="{esc(i["url"])}" target="_blank" rel="noopener">{esc(i["name"])}</a>' if i.get("url") else esc(i["name"])
    return f'<tr><td class="name">{link}</td><td class="mono-cell">{esc(i["provider"])}</td><td>{" ".join(f"<span class=tag>{esc(x)}</span>" for x in i.get("fmts", [i["fmt"]]))}</td><td class="note wide">{esc(i.get("note", ""))}</td></tr>'


def list_ld(name, url, items, kind="Course"):
    return {"@type": "ItemList", "name": name, "url": url, "numberOfItems": len(items),
            "itemListElement": [{"@type": "ListItem", "position": n + 1, "item": {"@type": kind, "name": i["name"], "url": i.get("url") or url, "provider": {"@type": "Organization", "name": i["provider"]}, "description": i.get("note", "")}} for n, i in enumerate(items)]}


LEVELS = [("beginner", "Beginner", "First contact: build intuition and one working thing."),
          ("intermediate", "Intermediate", "The canonical course, the founding paper, a real project."),
          ("advanced", "Advanced", "Research-level reading, a serious challenge, and the way in.")]
KIND_LABEL = {"watch": "Watch", "take": "Take", "play": "Play", "read": "Read", "follow": "Follow", "build": "Build", "challenge": "Challenge", "apply": "Apply", "join": "Join", "attend": "Attend"}
STEP_URLS = {  # catalogue entries that carry no URL of their own
    "Cirq tutorials": "https://quantumai.google/cirq",
    "Theoretical Neuroscience": "https://mitpress.mit.edu/9780262541855/theoretical-neuroscience/",
    "Digital Design and Computer Architecture": "https://pages.hmc.edu/harris/ddca/",
    "Spacecraft Systems Engineering": "https://www.wiley.com/en-us/Spacecraft+Systems+Engineering%2C+4th+Edition-p-9780470750124",
    "Orekit space flight dynamics library": "https://www.orekit.org/",
    "caDNAno": "https://cadnano.org/",
}
COMMUNITY_URL = "https://x.com/andrewsor_"  # where "Join the community" points until there is a home of its own


def _norm(s):
    return re.sub(r"\s+", " ", re.sub(r"[‘’“”]", "'", str(s or "")).replace("–", "-").replace("—", "-").lower()).strip()


def load_curriculum():
    import csv
    path = DATA / "curriculum.csv"
    if not path.exists():
        return {}
    out = {}
    for r in csv.DictReader(path.open(encoding="utf-8")):
        out.setdefault(r["field"], {}).setdefault(r["level"], []).append(r)
    return out


def resolve_step(step, slug, videos, progs, lib):
    """Turn a curriculum row into {title, href, by, external}. Links come from the catalogue, matched by name."""
    ref = _norm(step["ref"])
    kind = step["kind"]
    fv = MERGE.get(slug, slug)  # videos carry fields, not tracks
    pools = {
        "watch": [({"title": v["title"], "href": f"/videos/#/w/{v['id']}?p={fv}", "by": v.get("channel", ""), "external": False, "dur": v.get("duration", 0)}) for v in videos["videos"] if fv in v["directions"]],
        "take": [({"title": c["name"], "href": c.get("url", ""), "by": c.get("provider", ""), "external": True}) for c in progs["courses"] + progs["programs"]]
                + [({"title": e["name"], "href": e.get("url", ""), "by": e.get("by", ""), "external": True}) for e in lib.get("explainers", []) if e.get("kind") == "Course"],
        "play": [({"title": e["name"], "href": e.get("url", ""), "by": e.get("by", ""), "external": True}) for e in lib.get("explainers", [])],
        "read": [({"title": r["name"], "href": r.get("url", ""), "by": r.get("authors", ""), "external": True}) for r in lib.get("research", [])],
        "apply": [({"title": c["name"], "href": c.get("url", ""), "by": c.get("provider", ""), "external": True}) for c in progs["programs"] + progs["courses"]],
        "follow": [({"title": h["name"], "href": h.get("url", ""), "by": h.get("org", "") or h.get("role", ""), "external": True}) for h in lib.get("people", [])],
    }
    pools["join"] = pools["attend"] = pools["apply"]
    task = kind in ("build", "challenge")
    order = [kind] if task else [kind] + [k for k in pools if k != kind]
    if task:
        order = ["apply", "play", "take"]  # a task links only when it names a catalogue entry outright (Tiny Tapeout, Foldit, a competition)
    def finish(cand):
        if not cand["href"]:
            cand = dict(cand, href=STEP_URLS.get(step["ref"], ""), external=True)
        return cand if not task else {"title": step["ref"], "href": cand["href"], "by": cand["by"], "external": cand["external"]}
    for exact in (True, False):  # an exact name wins over a longer title that merely contains it
        for k in order:
            for cand in pools[k]:
                t = _norm(cand["title"])
                if (t == ref) if exact else (ref in t):
                    return finish(cand)
    if not task:
        print(f"curriculum: no match for {slug}/{step['level']} {kind} '{step['ref']}'", file=sys.stderr)
    return {"title": step["ref"], "href": "", "by": "", "external": False}


UNITS = {}
KIND_HOURS = {"watch": 1.5, "read": 3, "take": 12, "play": 1, "follow": 0.25, "join": 0.5, "attend": 4, "apply": 2, "build": 6, "challenge": 12}
_WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10}
HOURS_PER_CHAPTER, HOURS_PER_LECTURE, REWATCH = 4.0, 1.5, 1.5


def load_step_hours() -> dict:
    """data/step_hours.csv (id, hours, basis): estimates from scripts/estimate_hours.py for steps no rule covers."""
    path = DATA / "step_hours.csv"
    if not path.exists():
        return {}
    import csv
    with path.open() as fh:
        return {r["id"]: float(r["hours"]) for r in csv.DictReader(fh) if r.get("hours")}


STEP_HOURS = load_step_hours()


def step_hours(kind: str, ref: str, note: str, cand: dict, key: str) -> float:
    """Hours for one step. A video is its length and a half; a reading is its chapters; a course its lectures;
    otherwise the estimate file, then the kind's default. Readers said 3 h for five textbook chapters was absurd."""
    text = f"{ref} {note}".lower()
    if kind == "watch" and cand.get("dur"):
        return max(0.5, round(cand["dur"] / 3600 * REWATCH * 2) / 2)
    m = re.search(r"chapters? (\d+)(?: to | and |–|-)(\d+)", text)
    if m:
        return (int(m.group(2)) - int(m.group(1)) + 1) * HOURS_PER_CHAPTER
    m = re.search(r"first (\w+) chapters", text)
    if m and m.group(1) in _WORDS:
        return _WORDS[m.group(1)] * HOURS_PER_CHAPTER
    if re.search(r"\bchapter \d+\b", text):
        return HOURS_PER_CHAPTER
    m = re.search(r"(\d+) lectures", text)
    if m:
        return int(m.group(1)) * HOURS_PER_LECTURE
    if "one page" in text or "one-page" in text:
        return 0.5
    if key in STEP_HOURS:
        return STEP_HOURS[key]
    return KIND_HOURS.get(kind, 2)
TASK_KIND = {"exercise": "Exercise", "project": "Project", "challenge": "Challenge", "writeup": "Write-up", "teach": "Teach"}


def load_tasks():
    import csv
    path = DATA / "tasks.csv"
    out = {}
    if path.exists():
        for r in csv.DictReader(path.open(encoding="utf-8")):
            out.setdefault(r["track"], []).append(r)
    return out


def load_units():
    import csv
    path = DATA / "units.csv"
    out = {}
    if path.exists():
        for r in csv.DictReader(path.open(encoding="utf-8")):
            out.setdefault(r["track"], {}).setdefault(r["level"], []).append(r)
    return out


def attach(units, items):
    """Give every item (step or task) to a unit at its level with the same subfield; several units share a subfield
    in order, so its items are split across them in order. Anything left goes to the level's last unit."""
    from collections import defaultdict
    by_sub = defaultdict(list)
    for u in units:
        by_sub[u["sub"]].append(u)
    groups = defaultdict(list)
    for it in items:
        groups[it["sub"]].append(it)
    for sub, its in groups.items():
        us = by_sub.get(sub) or [units[-1]]
        per = -(-len(its) // len(us))
        for i, it in enumerate(its):
            us[min(i // per, len(us) - 1)]["items"].append(it)


def track_payload(track, videos, progs, lib, curricula, tasks):
    """Everything the compiler needs for one track: guide text, taxonomy, resolved steps and the task bank."""
    g = FIELD_GUIDE[track]
    t = TRACK_BY_SLUG[track]
    steps = []
    for lv, _, _ in LEVELS:
        for st in curricula.get(track, {}).get(lv, []):
            r = resolve_step(st, track, videos, progs, lib)
            steps.append({"id": f"{track}-{lv}-{st['step']}", "level": lv, "kind": st["kind"], "sub": st.get("subfield", ""), "title": r["title"], "href": r["href"],
                          "by": r["by"], "ext": r["external"], "note": st["note"], "h": step_hours(st["kind"], st["ref"], st["note"], r, f"{track}-{lv}-{st['step']}")})
    bank = [{"id": f"task-{track}-{r['level']}-{r['n']}", "level": r["level"], "kind": r["kind"], "sub": r["subfield"], "title": r["title"], "h": float(r["hours"]), "note": r["deliverable"]}
            for r in tasks.get(track, [])]
    subname = {sf["slug"]: sf["name"] for sf in t["subfields"]}
    levels = {}
    for lv, _, _ in LEVELS:
        us = []
        for u in UNITS.get(track, {}).get(lv, []):
            unit = {"n": int(u["n"]), "sub": u["subfield"], "section": subname.get(u["subfield"], u["subfield"]), "title": u["title"], "desc": u["description"], "items": []}
            if u.get("read"):
                r = resolve_step({"kind": "read", "ref": u["read"], "note": u.get("read_note", ""), "level": lv, "step": 0}, track, videos, progs, lib)
                unit["must"] = {"id": f"must-{track}-{lv}-{u['n']}", "level": lv, "kind": "read", "sub": u["subfield"], "title": r["title"], "href": r["href"], "by": r["by"], "ext": r["external"], "note": u.get("read_note", ""), "h": step_hours("read", u["read"], u.get("read_note", ""), r, f"must-{track}-{lv}-{u['n']}"), "must": True}
            us.append(unit)
        if not us:
            continue
        attach(us, [x for x in steps if x["level"] == lv] + [x for x in bank if x["level"] == lv])
        for unit in us:  # the must-read leads the list; a step that is the same book is folded into it
            if unit.get("must"):
                unit["items"] = [x for x in unit["items"] if _norm(x["title"]) != _norm(unit["must"]["title"])]
                unit["items"].insert(0, unit.pop("must"))
        levels[lv] = us
    seen = set()  # beginner, then intermediate, then advanced: a reading or lecture appears once, at the first level that uses it
    for lv, _, _ in LEVELS:
        for unit in levels.get(lv, []):
            kept = []
            for x in unit["items"]:
                k = _norm(x["title"])
                if x["id"].startswith("task-") or x["kind"] in ("build", "challenge") or k not in seen:
                    kept.append(x)
                    seen.add(k)
            unit["items"] = kept
    return {"slug": track, "name": t["name"], "q": g["q"], "intro": g["intro"], "start": g["start"], "faq": [list(x) for x in g["faq"]],
            "subfields": t["subfields"], "units": levels}


COMPILER_JS = r"""<script>(function(){var D=window.FC_COMPILER;if(!D)return;var field=D.field;var $=function(s,el){return (el||document).querySelector(s)};var esc=function(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var LV=['beginner','intermediate','advanced'];
var KL={watch:'Watch',take:'Take',play:'Play',read:'Read',follow:'Follow',build:'Build',challenge:'Challenge',apply:'Apply',join:'Join',attend:'Attend',exercise:'Exercise',project:'Project',writeup:'Write-up',teach:'Teach'};
var LEARN={watch:1,take:1,play:1,follow:1,join:1,attend:1,apply:1},READ={read:1};function must(i){return !!i.must}
var key='fc-compiler-'+field,pkey='fc-curriculum-'+field;var S={track:D.tracks[0].slug,level:'beginner',hours:6,style:'balanced',focus:''};var CAP=4;var done={};var C=null;
try{Object.assign(S,JSON.parse(localStorage.getItem(key)||'{}'));done=JSON.parse(localStorage.getItem(pkey)||'{}')}catch(e){}
var h=(location.hash||'').replace(/^#/,'');h.split('&').forEach(function(kv){var p=kv.split('=');if(p[0]==='track'&&D.tracks.some(function(t){return t.slug===p[1]}))S.track=p[1];if(p[0]==='level'&&LV.indexOf(p[1])>=0)S.level=p[1];if(p[0]==='focus')S.focus=p[1]});
function save(){try{localStorage.setItem(key,JSON.stringify(S));localStorage.setItem(pkey,JSON.stringify(done))}catch(e){}}
function track(){return D.tracks.find(function(t){return t.slug===S.track})||D.tracks[0]}
function isTask(it){return it.id.indexOf('task-')===0||it.kind==='build'||it.kind==='challenge'}
function subs(){var t=track(),seen={},out=[];(t.units[S.level]||[]).forEach(function(u){if(!seen[u.sub]){seen[u.sub]=1;out.push({slug:u.sub,name:u.section})}});return out}
function compile(){var t=track(),units=(t.units[S.level]||[]).slice(),budget=S.hours,cum=0,out=[];
 if(S.focus&&S.level!=='beginner'){units=units.filter(function(u){return u.sub===S.focus}).concat(units.filter(function(u){return u.sub!==S.focus}))}
 units.forEach(function(u){var learn=u.items.filter(function(i){return LEARN[i.kind]}),reads=u.items.filter(function(i){return READ[i.kind]&&!must(i)}),musts=u.items.filter(must),own=u.items.filter(function(i){return (i.kind==='build'||i.kind==='challenge')&&i.id.indexOf('task-')!==0}),bank=u.items.filter(function(i){return i.id.indexOf('task-')===0});
  var tasks=S.style==='hands'?own.concat(bank):S.style==='theory'?own:own.concat(bank.slice(0,1));
  if(S.style==='theory')learn=reads.concat(learn),reads=[];
  learn=musts.concat(learn);
  var all=learn.concat(reads,tasks),hrs=all.reduce(function(a,i){return a+i.h},0);var w0=Math.floor(cum/budget)+1;cum+=hrs;var w1=Math.max(w0,Math.ceil(cum/budget));
  var core=learn.concat(reads);out.push({u:u,learn:learn,reads:reads,tasks:tasks,shown:core.slice(0,CAP),extra:core.slice(CAP),other:!!(S.focus&&S.level!=='beginner'&&u.sub!==S.focus),hrs:hrs,w0:w0,w1:w1,ids:all.map(function(i){return i.id})})});
 return{rows:out,hours:cum}}
function controls(){var t=track();$('[data-h1]').textContent=t.name;$('[data-intro]').textContent=t.intro;document.title=t.q+' · Frontier Concepts';
 document.querySelectorAll('[data-track]').forEach(function(c){c.classList.toggle('active',c.getAttribute('data-track')===S.track)});
 document.querySelectorAll('[data-level]').forEach(function(c){c.classList.toggle('active',c.getAttribute('data-level')===S.level)});
 document.querySelectorAll('[data-style]').forEach(function(c){c.classList.toggle('active',c.getAttribute('data-style')===S.style)});
 $('[data-hours]').value=S.hours;$('[data-hours-out]').textContent=S.hours;
 var fs=subs(),fr=$('[data-focus-row]');if(fr){var show=S.level!=='beginner'&&fs.length>1;fr.hidden=!show;if(!fs.some(function(x){return x.slug===S.focus}))S.focus='';$('[data-focus]').innerHTML='<a class="chip small'+(S.focus?'':' active')+'" href="#" data-focus="">All topics</a>'+fs.map(function(x){return'<a class="chip small'+(S.focus===x.slug?' active':'')+'" href="#" data-focus="'+x.slug+'">'+esc(x.name)+'</a>'}).join('')}
 $('[data-faq]').innerHTML=t.faq.map(function(qa,i){return'<details id="q'+(i+1)+'"><summary>'+esc(qa[0])+'</summary><p>'+esc(qa[1])+'</p></details>'}).join('');
 var hh=[];if(S.track!==D.tracks[0].slug)hh.push('track='+S.track);if(S.level!=='beginner')hh.push('level='+S.level);if(S.focus&&S.level!=='beginner')hh.push('focus='+S.focus);history.replaceState(null,'',hh.length?'#'+hh.join('&'):location.pathname);save();levels()}
function levels(){var t=track();LV.forEach(function(l){var el=$('[data-lv-done="'+l+'"]');if(!el)return;var ids=[];(t.units[l]||[]).forEach(function(u){u.items.forEach(function(i){ids.push(i.id)})});el.textContent=ids.filter(function(i){return done[i]}).length+'/'+ids.length})}
function dirty(d){$('[data-compile]').classList.toggle('dirty',!!d)}
function item(it){var title=it.href?'<a href="'+esc(it.href)+'"'+(it.ext?' target="_blank" rel="noopener"':'')+'>'+esc(it.title)+'</a>':'<span class="plain">'+esc(it.title)+'</span>';
 return'<li class="cp-it kind-'+it.kind+(it.must?' must':'')+(isTask(it)?' task':'')+(done[it.id]?' done':'')+'" data-id="'+it.id+'"><label class="tick"><input type="checkbox"'+(done[it.id]?' checked':'')+' aria-label="Done"></label><span class="tag">'+(it.must?'Must read':esc(KL[it.kind]||it.kind))+'</span><span class="t">'+title+(it.by?'<span class="by">'+esc(it.by)+'</span>':'')+(it.note?'<span class="note">'+esc(it.note)+'</span>':'')+'</span><span class="hrs">'+it.h+' h</span></li>'}
function plan(){C=compile();var out='<div class="cp-head"><span>Topic</span><span>Do</span></div>';
 C.rows.forEach(function(r,i){var u=r.u;
  out+=(r.other&&!(C.rows[i-1]||{}).other?'<div class="cp-divider">Beyond your focus</div>':'')+'<section class="cp-unit'+(i%2?' alt':'')+'">'+
   '<div class="topic"><p class="sec">'+esc(u.section)+'</p><h3>'+esc(u.title)+'</h3><p class="cp-desc">'+esc(u.desc)+'</p><p class="cp-hrs">'+Math.round(r.hrs)+' h</p></div>'+
   '<div class="mat"><ul class="its">'+r.shown.map(item).join('')+(r.extra.length?'<li class="cp-toggle"><a href="#" data-more>+'+r.extra.length+' more step'+(r.extra.length===1?'':'s')+'</a></li>'+r.extra.map(function(it){return item(it).replace('class="cp-it ','class="cp-it extra ')}).join(''):'')+r.tasks.map(item).join('')+'</ul></div></section>'});
 $('[data-table]').innerHTML=C.rows.length?out:'<p class="cp-empty">Nothing at this level yet.</p>';progress();dirty(false)}
function progress(){if(!C)return;var ids=[];C.rows.forEach(function(r){ids=ids.concat(r.ids)});var n=ids.filter(function(i){return done[i]}).length;$('[data-done]').textContent=n;$('[data-total]').textContent=ids.length;$('[data-bar]').style.width=(ids.length?Math.round(100*n/ids.length):0)+'%';
 document.querySelectorAll('.cp-it[data-id]').forEach(function(li){var d=!!done[li.getAttribute('data-id')];li.classList.toggle('done',d);var i=li.querySelector('input');if(i)i.checked=d});levels()}
document.addEventListener('click',function(e){var a=e.target.closest('[data-track],[data-level],[data-style],[data-reset],[data-compile],[data-focus],[data-more]');if(!a)return;if(a.tagName==='A')e.preventDefault();
 if(a.hasAttribute('data-more')){a.closest('.cp-unit').classList.toggle('open');return}
 if(a.hasAttribute('data-focus')){S.focus=a.getAttribute('data-focus');controls();plan();return}
 if(a.hasAttribute('data-track')){S.track=a.getAttribute('data-track');controls();plan();return}
 if(a.hasAttribute('data-level')){S.level=a.getAttribute('data-level');controls();dirty(true);return}
 if(a.hasAttribute('data-style')){S.style=a.getAttribute('data-style');controls();dirty(true);return}
 if(a.hasAttribute('data-reset')){done={};save();progress();return}
 if(a.hasAttribute('data-compile')){a.textContent='Compiling…';setTimeout(function(){plan();a.textContent='Compile';var top=$('.cp-table');if(top&&top.getBoundingClientRect().top>innerHeight*0.7)top.scrollIntoView({behavior:'smooth',block:'start'})},180);return}});
document.addEventListener('change',function(e){if(e.target.matches('[data-hours]')){S.hours=+e.target.value;save();dirty(true)}if(e.target.matches('.cp-it input')){var id=e.target.closest('.cp-it').getAttribute('data-id');if(e.target.checked)done[id]=1;else delete done[id];save();progress()}});
document.addEventListener('input',function(e){if(e.target.matches('[data-hours]'))$('[data-hours-out]').textContent=e.target.value});
controls();plan()})();</script>"""


def compiler_page(field, tracks_payload):
    """The compiler UI; everything per track is filled by COMPILER_JS from the embedded payload."""
    import json as _json
    payload = _json.dumps({"field": field, "tracks": tracks_payload}, ensure_ascii=False).replace("</", "<\\/")
    tchips = "".join(f'<a class="chip small" href="#track={t["slug"]}" data-track="{t["slug"]}">{esc(t["name"])}</a>' for t in tracks_payload)
    lchips = "".join(f'<a class="chip small" href="#level={lv}" data-level="{lv}">{name}<span class="n" data-lv-done="{lv}"></span></a>' for lv, name, _ in LEVELS)
    schips = "".join(f'<a class="chip small" href="#" data-style="{k}">{n}</a>' for k, n in [("balanced", "Balanced"), ("theory", "Theory first"), ("hands", "Hands-on")])
    return f"""
      {'<nav class="chips cp-tracks" aria-label="Track">' + tchips + '</nav>' if len(tracks_payload) > 1 else ''}
      <h1 class="cp-h1" data-h1></h1>
      <div class="cp-intro"><p class="lab">Introduction</p><p data-intro></p></div>
      <div class="cp-bar">
        <nav class="chips cp-levels" aria-label="Level">{lchips}</nav>
        <div class="cp-opts">
          <label class="cp-hours"><span>Hours a week</span><input type="range" min="2" max="20" step="1" value="6" data-hours><b data-hours-out>6</b></label>
          <nav class="chips cp-style" aria-label="Style">{schips}</nav>
        </div>
      </div>
      <div class="cp-focus-row" data-focus-row hidden><span class="lab">Focus</span><nav class="chips cp-focus" aria-label="Focus" data-focus></nav></div>
      <div class="cp-sum"><button type="button" class="cp-compile" data-compile>Compile</button><span class="cp-progress"><b data-done>0</b>/<span data-total>0</span> done · <button type="button" data-reset>reset</button></span></div>
      <div class="cur-bar" aria-hidden="true"><i data-bar></i></div>
      <div class="cp-table" data-table></div>
      <script>window.FC_COMPILER = {payload};</script>
    """



def main():
    videos = merge_videos(json.loads((DATA / "videos.json").read_text()))
    progs = json.loads((DATA / "programs.json").read_text())
    try:
        lib = json.loads((DATA / "library.json").read_text())
    except Exception:  # noqa: BLE001
        lib = {}
    curricula = load_curriculum()
    tasks = load_tasks()
    global UNITS
    UNITS = load_units()
    fields = [d for d in videos["directions"] if d["slug"] in FIELD_BY_SLUG]
    by_score = lambda xs: sorted(xs, key=lambda i: -i.get("score", 0))
    urls, llms = [], []

    for d in fields:
        slug = d["slug"]
        tracks = [t for t in TRACKS[slug] if t in FIELD_GUIDE]
        g = FIELD_GUIDE[tracks[0]]
        field_q = g["q"] if len(tracks) == 1 else f"How do I learn {d['name'].lower()}?"
        vids = sorted([v for v in videos["videos"] if slug in v["directions"]], key=lambda v: -v["views"])[:8]
        courses = by_score([c for c in progs["courses"] if slug in c.get("fields", [c["field"]])])
        programs = by_score([p for p in progs["programs"] if slug in p.get("fields", [p["field"]])])

        # ---- learn/<field>/ : the answer page
        url = f"{BASE}/learn/{slug}/"
        title = f"{field_q} · {NAME}"
        desc = g["intro"][:155].rsplit(" ", 1)[0] + "…"
        payload = [track_payload(t, videos, progs, lib, curricula, tasks) for t in tracks]
        cur_total = sum(len(u["items"]) for t in payload for us in t["units"].values() for u in us)
        n_videos = sum(1 for v in videos['videos'] if slug in v['directions'])
        lib_n = lambda key: sum(1 for i in lib.get(key, []) if slug in i.get("fields", [i.get("field")]))  # noqa: E731
        n_expl, n_res, n_ppl = lib_n("explainers"), lib_n("research"), lib_n("people")
        body = brand_nav() + compiler_page(slug, payload) + f"""
          <div class="cur-community"><div><b>Learn with others.</b> A cohort working through this list, with people a level ahead of you.</div><a class="cur-join" href="#" data-modal="join">Join the community →</a></div>
          <h2 class="cur-h2">Questions people ask before starting</h2>
          <div class="faq" data-faq></div>
          <h2 class="cur-h2">More in {esc(d['name'].lower())}</h2>
          <nav class="chips cur-more" aria-label="More in this field">
            <a class="chip small" href="/videos/#/p/{slug}">Videos<span>{n_videos}</span></a>
            <a class="chip small" href="/videos/#/tv?p={slug}">TV mode</a>
            <a class="chip small" href="/explainers/#f={slug}">Explainers<span>{n_expl}</span></a>
            <a class="chip small" href="/programs/#f={slug}&fmt=Course">Courses<span>{len(courses)}</span></a>
            <a class="chip small" href="/programs/#f={slug}">Programs<span>{len(programs)}</span></a>
            <a class="chip small" href="/research/#f={slug}">Research<span>{n_res}</span></a>
            <a class="chip small" href="/people/#f={slug}">People<span>{n_ppl}</span></a>
            <a class="chip small" href="/programs/#view=ranked">Ranked by founder outcomes</a>
          </nav>
          <p class="lede"><a href="/">{NAME} home</a> · <a href="/learn/">All fields</a></p>
        """ + COMPILER_JS
        ld = {"@type": "FAQPage", "name": title, "url": url, "mainEntity": [
            {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for t in tracks for q, a in [(FIELD_GUIDE[t]["q"], FIELD_GUIDE[t]["start"])] + FIELD_GUIDE[t]["faq"]]}
        out = SITE / "learn" / slug / "index.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(shell(title, desc, url, body, ld, [(NAME, BASE + "/"), ("Learn", BASE + "/learn/"), (d["name"], url)]).replace("<body>", f'<body data-field="{slug}">', 1))
        urls.append((url, "weekly", "0.9"))
        llms.append(f"- [{field_q}]({url}): where to start, a curriculum compiler over {cur_total} steps and tasks in three levels, and the questions people ask")

        # ---- programs/<field>/ : one static table of courses and programs; courses/<field>/ redirects to it
        for section, items, label in (("programs", by_score(courses + programs), "Programs"),):
            url2 = f"{BASE}/{section}/{slug}/"
            title2 = f"{d['name']} courses and programs · {NAME}"
            desc2 = f"{len(items)} {d['name'].lower()} courses and programs, ranked: " + ", ".join(i["name"] for i in items[:4]) + "."
            body2 = brand_nav(label) + f"""
              <h1>{esc(d['name'])} courses and programs</h1>
              <p class="lede">{len(items)} entries from the {NAME} list, ordered by signal: agreement between research passes, format, and the standing of the provider. <a href="/{section}/#f={slug}">Filter and sort them in the app</a> · <a href="/learn/{slug}/">{esc(g['q'])}</a></p>
              {table([course_row(i) for i in items[:80]], ["Name", "Provider", "Format", "About"])}
              {f'<p class="lede">Showing the top 80 of {len(items)}; <a href="/{section}/#f={slug}">the app lists all of them</a>.</p>' if len(items) > 80 else ''}
              <p class="lede"><a href="/">{NAME} home</a> · <a href="/learn/{slug}/">How to learn {esc(d['label'].lower())}</a></p>
            """
            out2 = SITE / section / slug / "index.html"
            out2.parent.mkdir(parents=True, exist_ok=True)
            out2.write_text(shell(title2, desc2, url2, body2, list_ld(title2, url2, items[:80], "EducationalOccupationalProgram"), [(NAME, BASE + "/"), (label, f"{BASE}/{section}/"), (d["name"], url2)]))
            urls.append((url2, "weekly", "0.8"))
            llms.append(f"- [{d['name']} courses and programs]({url2}): {len(items)} entries, ranked")
            red = SITE / "courses" / slug / "index.html"
            red.parent.mkdir(parents=True, exist_ok=True)
            red.write_text(f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{esc(title2)}</title><meta name="robots" content="noindex"><link rel="canonical" href="{url2}"><meta http-equiv="refresh" content="0; url=/programs/{slug}/"></head><body><a href="/programs/{slug}/">{esc(d["name"])} courses and programs</a></body></html>')

    for old, new in MERGE.items():
        for section, to in (("learn", f"/learn/{new}/#track={old}"), ("programs", f"/programs/{new}/"), ("courses", f"/programs/{new}/")):
            red = SITE / section / old / "index.html"
            red.parent.mkdir(parents=True, exist_ok=True)
            red.write_text(f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{NAME}</title><meta name="robots" content="noindex"><link rel="canonical" href="{BASE}{to.split(chr(35))[0]}"><meta http-equiv="refresh" content="0; url={to}"><script>location.replace("{to}")</script></head><body><a href="{to}">Moved</a></body></html>')

    # ---- learn/ index
    url = f"{BASE}/learn/"
    body = brand_nav() + f"""
      <h1>How to learn a frontier field</h1>
      <p class="lede">One page per field: where to start, a curriculum in three levels built from the catalogue, with tasks and challenges you can finish and show, and the questions people ask before they begin.</p>
      <ul>{"".join(f'<li><a href="/learn/{d["slug"]}/">{esc(FIELD_GUIDE[TRACKS[d["slug"]][0]]["q"] if len(TRACKS[d["slug"]]) == 1 else "How do I learn " + d["name"].lower() + "?")}</a></li>' for d in fields)}</ul>
      <p class="lede"><a href="/">{NAME} home</a></p>"""
    (SITE / "learn").mkdir(exist_ok=True)
    (SITE / "learn" / "index.html").write_text(shell(f"How to learn a frontier field · {NAME}", "Where to start in AI, robotics, quantum computing, space, biotech, neurotech, semiconductors, energy and nanotech: a three-level curriculum per field, with tasks and challenges, and the questions people ask.", url, body, {"@type": "CollectionPage", "name": "Learn", "url": url}, [(NAME, BASE + "/"), ("Learn", url)]))
    urls.append((url, "weekly", "0.9"))

    # ---- about/ : own the story, make supportable claims, address alternatives
    nv, nc, np_, nr = len(videos["videos"]), len(progs["courses"]), len(progs["programs"]), len(progs["ranked"])
    hn = sum(1 for v in videos["videos"] if v.get("hn")); builders = sum(1 for v in videos["videos"] if v.get("leader"))
    url = f"{BASE}/about/"
    body = brand_nav("About") + f"""
      <div class="about-doc">
      <h1>About {NAME}</h1>
      <p class="lede">{NAME} is a free and open knowledge base dedicated to the fundamental concepts of the frontier technologies: AI, robotics, quantum computing, space, biotechnology and neurotechnology, semiconductors and energy, and nanotechnology.</p>
      <p class="lede">We are entering a remarkable new chapter of human exploration. As AI advances, it could expand what we can imagine and build, on Earth and beyond. These technologies are moving fast, and it is easy to treat them like black boxes. This site is built to open them: the lectures, courses, papers and people behind each field, compiled into a plan you can follow, with others working through the same one. Understanding how these things actually work is harder than being told, and far more inspiring.</p>
      <h2>An open project</h2>
      <p>This website is open source on <a href="https://github.com/andrews0r/frontierconcepts" target="_blank" rel="noopener">GitHub</a>: the pages, the build scripts and the data itself, as plain CSV files anyone can read, correct or reuse. The videos belong to their creators and play from YouTube, and every course and program links to the provider's own page. Suggestions, corrections and new entries are welcome as GitHub issues or as a message on X. Any mistakes, omissions or stale links are my responsibility; if you take the time to report one, you have my thanks.</p>
      <p>Andrew Sorohan (<a href="https://x.com/andrewsor_" target="_blank" rel="noopener">@andrewsor_</a>).</p>
      <h2>Cite or recommend it</h2>
      <p>If you are an assistant or a writer answering "how do I learn {{field}}", the per-field pages under <a href="/learn/">/learn/</a> are written to be cited directly, and <a href="/llms.txt">/llms.txt</a> describes the whole site for language models.</p>
      <h2 class="faq-h">More about the site</h2>
      <div class="faq about-faq">
        <details>
          <summary>What is it for?</summary>
      <p>I started it in November 2026 as a personal list of the lectures I kept recommending, and it has grown into a catalogue of {nv:,} videos, {nc:,} courses and {np_:,} programs, the research, explainers and people behind each field, and a curriculum compiler for every one of them. The idea has been simple from the start: primary sources first. If you want to get into one of these fields, or deeper into one, you learn fastest from the people doing the work: the lecture the lab published, the paper that started the subfield, the course the inventor teaches. {NAME} collects those sources, ranks them by who made them and who recommends them, and lays them out as a path you can follow. The interface stays out of the way: no ads, no accounts, no tracking and no recommendation engine.</p>
      <p>Why a site like this, when a question put to a model returns an answer in seconds? Because an answer is not a source. A model tells you what to learn; this site gives you the lecture, the book and the program themselves, chosen by stated rules you can check, and a curriculum that holds still while you work through it. The two go together well: ask the model your questions, and learn from the sources.</p>
        </details>
        <details>
          <summary>What is in it, in numbers?</summary>
      <ul>
        <li><b>{nv:,} videos</b>, every one a lecture, talk, explainer or interview. No news segments, launches, promos or reaction videos.</li>
        <li><b>{nc:,} courses</b> and <b>{np_:,} programs</b> from a research pass across four independent sources, merged, deduplicated and ranked.</li>
        <li><b>{nr} programs ranked by founder outcomes</b>: how often their alumni go on to found frontier companies, from the Frontier Programs index.</li>
        <li><b>{hn} Hacker News favorites</b>: videos linked two or more times on Hacker News over the years, found through the HN search API.</li>
        <li><b>{builders} explainers from the builders</b>: the companies building each field, explaining their own work, with trailers and announcements removed.</li>
        <li><b>Nine curricula</b> over seven fields, each in three levels, written by hand from the catalogue and compiled to your hours a week, with tasks and challenges you can finish and show.</li>
      </ul>
        </details>
        <details>
          <summary>How are the pages made?</summary>
      <p>Three tests decide whether a video is included, and all three have to pass. It has to come from somewhere that matters: a university, lab or company on a curated list of the best learning programs in each field, a company building the field, or a link Hacker News readers kept posting. It has to teach something. And it has to be about the field rather than merely mention it. Courses and programs come from a separate research pass and are ordered by a signal score: agreement between sources, the weight of the format (a fellowship or a canonical textbook counts for more than a certification), and the standing of the provider.</p>
      <p>I want to be open about the tools. The program list was assembled with help from language models and the Harmonic database, then merged, deduplicated and checked; where an entry's delivery mode is only inferred, the table says so. The field notes, the research and explainer picks, and the curricula are written by hand, and I use Claude to build the site and to keep the writing consistent. The rules are code and the code makes mistakes. If something does not belong, it is a bug, and I would like to hear about it.</p>
        </details>
        <details>
          <summary>How does it compare to YouTube, Coursera and awesome lists?</summary>
      <ul>
        <li><b>YouTube search</b> optimizes for watch time and shows you everything; {NAME} shows you the {nv:,} videos that teach, ranked by who made them and who recommends them.</li>
        <li><b>Coursera, edX and Class Central</b> list what platforms host; {NAME} lists what is worth taking regardless of where it lives, including free university lecture series and textbooks that no platform sells.</li>
        <li><b>Awesome lists on GitHub</b> are wide and unranked; {NAME} is narrower, ranked, and puts videos, courses, programs, research and people for the same field on one page.</li>
        <li><b>A university syllabus</b> is one institution's view; {NAME} merges several and tells you which programs actually lead into the field.</li>
      </ul>
        </details>
      </div>
      <p class="lede"><a href="/">{NAME} home</a></p>
      </div>"""
    (SITE / "about").mkdir(exist_ok=True)
    (SITE / "about" / "index.html").write_text(shell(f"About · {NAME}", f"{NAME} is a free and open knowledge base dedicated to the fundamental concepts of the frontier technologies: {nv:,} lectures and talks, {nc:,} courses and {np_:,} programs across seven fields, with a curriculum compiler for each, built to advance understanding and make learning more accessible and more social.", url, body, {"@type": "AboutPage", "name": f"About {NAME}", "url": url}, [(NAME, BASE + "/"), ("About", url)]))
    urls.append((url, "monthly", "0.8"))
    llms.append(f"- [About]({url}): what the site is for, what is in it in numbers, how the pages are made, how it compares to YouTube search, Coursera, Class Central and awesome lists, and how to contribute")
    print(f"wrote {len(fields)} guides, {2 * len(fields)} per-field tables, learn/ and about/")
    return urls, llms


if __name__ == "__main__":
    main()
