# Frontier Concepts

**[frontierconcepts.org](https://frontierconcepts.org)** is a free and open knowledge base dedicated to the fundamental concepts of the frontier technologies: AI, robotics, quantum computing, space, biotechnology and neurotechnology, semiconductors and energy, and nanotechnology.

We are entering a remarkable new chapter of human exploration. As AI advances, it could expand what we can imagine and build, on Earth and beyond. These technologies are moving fast, and it is easy to treat them like black boxes. This site is built to open them: the lectures, courses, papers and people behind each field, compiled into a plan you can follow, with others working through the same one. Understanding how these things actually work is harder than being told, and far more inspiring.

Primary sources first: the lecture the lab published, the paper that started the subfield, the course the inventor teaches, ranked by who made them and who recommends them. A curated catalogue, not a search engine. Vanilla HTML, CSS and JavaScript, no build step, hosted on GitHub Pages. No ads, no accounts, no tracking and no recommendation engine.

## What is in it

- **1,981 videos**, every one a lecture, talk, explainer or interview. No news segments, launches, promos or reaction videos.
- **950 courses and 1,276 programs** from a research pass across four independent sources, merged, deduplicated, ranked, and link-checked; **108 programs ranked by founder outcomes**.
- **255 papers, textbooks and essays** each field is built on, with why each matters; **193 interactive explainers**; **333 people** to follow, researchers, builders and writers, with where to find their work.
- **Nine curricula over seven fields**, each in three levels: 138 hand-written topics, 376 steps and 108 tasks, compiled to your hours a week.
- **Opportunities**: jobs, paid challenges and model evals from the labs and companies at the frontier. In the works; the waitlist is open on the home page.

## Status

- [x] Seven fields with nine tracks (energy inside semiconductors, neurotech inside biotech), each with videos, explainers, programs, research and people, and a taxonomy of subfields and topics
- [x] Programs merged from four research passes, with delivery mode, founder-outcome ranking, and a link audit (hand-checked pages for 570 entries; placeholder and ended rows excluded)
- [x] A curriculum compiler per field: pick a track, level, hours a week and a style, get topics on the left and the things to read, watch and make on the right, with progress kept in the browser
- [x] Contribute, Join and Opportunities-waitlist pop-ups, posting to an endpoint when one is configured and falling back to a prefilled GitHub issue or the visitor's browser until then
- [ ] Opportunities: the matching itself, behind the waitlist
- [ ] A community for people working through the curricula together
- [x] A license and a contributing guide: code under MIT, data and notes under CC BY 4.0 (`LICENSE`, `DATA-LICENSE.md`, `CONTRIBUTING.md`)

## Run locally

```bash
python3 scripts/serve.py
```

Then open http://localhost:8765.

## Where the videos come from

Everything is chosen offline by `scripts/fetch_videos.py`, which writes `data/videos.js`. Four sources, all passed through the same filter that keeps lectures, talks, explainers and interviews and drops news, promos, launches and entertainment:

1. **Organizations** behind a curated list of frontier learning programs: YouTube searches per topic, kept only when the video is on a listed organization's channel or names one.
2. **Hacker News**: videos linked two or more times on HN for the topic (`scripts/fetch_hn.py`, no key needed).
3. **Builders**: explainers and technical updates from the channels of the companies building each field. Channel handles live in `LEADERS` in the fetch script.
4. **Curated lists**: `data/curated_library.csv` feeds the Start a Company and Advanced Theory tabs; `data/manual_adds.txt` takes one-off links (URL, playlist slug, optional label).

## Programs

`scripts/build_programs.py` builds the Programs page from `data/programs_top20.csv` (the Frontier Academy list, 2,452 programs across nine fields and 25 formats), `data/programs_ranked_168.csv` (programs ranked by founder outcomes) and `data/programs_logo_manifest.csv` (domains for logos). Courses and programs are one list at `/programs/`, filtered by nine format groups shown as sub-tabs: Course (online courses, self-study texts), Live course (cohort courses, bootcamps, workshops, certifications, project-based, corporate, coaching), Degree, Fellowship (with residencies), Internship (with apprenticeships), Research (research training, labs), Accelerator, Competition and Community (communities, mentorship, retreats, field schools, professional development). Each row keeps its specific kind under the group tag. Each row also carries a delivery mode (online, in person, hybrid) with its evidence recorded in `mode_src`: `text` when the notes or access fields say so, `page` when the entry's own page says so (`scripts/tag_modes.py` fetches each page the notes do not settle, counts delivery words on it, and writes `data/programs_mode.csv`), `domain` when the entry is hosted on an online-only platform, `format` when it is only a prior from the format (self-study and online courses are online; degrees, labs, internships, residencies, retreats and field schools are in person), and `guess` when it is assumed from what most entries of the same format turned out to be. The page greys `format` and `guess` and says so in the tooltip. The source data has no delivery column. The Cost data stays on each entry but has no filter, since only a quarter of entries carry it. A program listed under several fields or formats becomes one row carrying all of them. Hand-added entries go in `data/programs_manual.csv` (same columns); entries to drop from every list go in `data/programs_exclude.csv` (name, provider, reason), used for placeholder rows such as "Internships" at a company with no page, and for programmes that have ended. It writes `data/programs.js`, `programs/index.html` and a redirect at `courses/` that carries any filter hash. The table is ordered by default by a signal score (agreement between research passes, format weight, provider standing, penalties for consumer platforms; `signal_score` in the build script); the last sub-tab is "Ranked by founder outcomes". An entry with no link gets a score of -100 so it sorts below every linked entry. Logos come from a supplied provider logo pack (`data/logos_index.csv`, files under `logos/`, rasters resized to 128px), matched by provider name, then organization (`ORG_DOMAINS` in the build script maps entries hosted on platforms such as Coursera to their organization's site), then domain and parent domain; `scripts/fetch_logos.py` fetches site icons for whatever is still missing into `logos/fav-<domain>.png`. Entries with no match show a monogram.

Section pages share one navigation pattern: a `‹ Home` chip, the field tabs, and a second row with the section's own sub-tabs (formats on Programs, types on Research, kinds on People, playlists on Videos). There are no cross-section tabs; the home page is where you pick a section.

Links are audited in two steps. `scripts/check_links.py` fetches every catalogue URL (eight workers, one request at a time per host, cached in `cache/linkcheck.json`) and writes `data/link_report.csv`; only 404, 410 and 5xx verdicts count as dead, since 403s are sites refusing automated clients and DNS misses depend on the machine. `data/url_manual.csv` (kind, name, provider, url) holds hand-checked pages for entries whose own link was missing, a bare homepage or dead, and the Programs build applies it unconditionally; around five hundred rows cover the ranked list, the most visible programs and courses and every dead link that had a replacement. `scripts/fix_links.py` is the search-based resolver for the rest: it searches "name provider", prefers the provider's own domain, refuses a list of aggregator sites, verifies that the page names the entry, caches in `cache/links.json` and writes `data/url_overrides.csv`, which the build applies only where an entry's own URL is generic or dead; it never touches entries in the manual file. It depends on a search engine that tolerates a plain client and stalls when that engine rate-limits, so run it in small batches with `--sleep`.

## Research, People and Explainers

`scripts/build_library.py` builds `/research/`, `/people/` and `/explainers/` from hand-curated CSVs: `data/research.csv` (field, title, authors, year, kind, url, note) and `data/people.csv` (field, name, kind, role, org, site, x, youtube, note; kinds Researcher, Builder and Writer, with Educator folded into Builder at build time; `scripts/fetch_avatars.py` stores a 96px profile picture per person under `logos/people/`, from X or Wikipedia, so the page never calls a third party) and `data/explainers.csv` (field, name, by, kind, url, note; kinds Explainer, Simulation, Course, Visualizer, Collection and Tool; the field may be one of the nine, `foundations` for maths, physics and computing, or `tools` for what explainers are built with, and those two appear as extra tabs on that page only). The CSV order within a field is the editorial order; entries without a link sort last. It writes `data/library.js` and both pages, with the list pre-rendered in the HTML and an ItemList in JSON-LD so crawlers see it without JavaScript. Both pages use the same table engine as Programs (`js/catalog.js`) with their own columns: People has role, kind, field, why and where to follow; Research has authors, year, type, field and why it matters.

Two feeders: `scripts/mine_papers.py` pulls every Hacker News story that links to a paper host (arXiv, Nature, Science, DOI, bioRxiv, IEEE, ACM, APS and PDFs) above a points floor, assigns each to a field by title pattern, keeps the top 20 per field by points, fills authors and years from the arXiv API and Crossref, and writes `data/research_hn.csv`; the library build appends those after the editorial picks (an HN paper that is also an editorial pick just lends it its points), and the Research page gets a Source filter and an HN column linking to the discussion. `scripts/merge_x_accounts.py <export.csv>` folds an X accounts export (field, account_type, handle, name, why) into `data/people.csv`: it fills handles for people already listed and adds the rest using the hand-written profiles in the script. Both only touch the CSVs; re-run `build_library.py` after.

## Fields, tracks and the taxonomy

`data/taxonomy.json` is the source of truth for fields: seven top-level fields, each with one or two tracks (the original nine fields; energy now lives inside semiconductors and neurotech inside biotech), each track with subfields and topics (58 subfields, 237 topics). `scripts/fields.py` reads it and every builder imports it: catalogue tabs, playlists and the home table are per field; guides, curricula and tasks are per track. Items keep both (`field`, `fields` and `track`, `tracks`). `scripts/build_pages.py` writes `data/videos.js` as the merged view of `data/videos.json`, so run it after `fetch_videos.py`. Old addresses redirect: `/learn/energy/` to `/learn/semiconductors/#track=energy`, `/p/energy/` to `/p/semiconductors/`, and `#f=energy` or `#/p/energy` in the apps fold to the field.

## Field pages (the compiler)

`/learn/<field>/` is headed by the field's name and a short introduction, then compiles a schedule in the shape of a university course page: one row per topic, with the topic (subfield, title, description) on the left and everything to do on the right, the must-read book or paper first, then what to watch, take, play, read and make, each with a tick box and an hours estimate. Inputs: track (where a field has two), level, hours a week and a style (balanced, theory first, hands-on); they persist per field in localStorage and in the hash, and the Compile button applies them. The topics are hand-written per track and level in `data/units.csv` (track, level, n, subfield, title, description): 138 units, five to seven per level, each naming what that level needs. The builder attaches every step from `data/curriculum.csv` (field is the track; `subfield` ties a step to the taxonomy) and every task from `data/tasks.csv` to the unit at its level with the same subfield, splitting a subfield's items across its units in order and sending leftovers to the level's last unit. Style decides what a unit shows: balanced takes the unit's own builds plus one bank task, hands-on takes all of them, theory first takes only the builds and lists readings before lectures. Hours per item come from `KIND_HOURS` in the builder; the progress bar and per-level chips come from the ticks. Ticks are kept per field. `STEP_URLS` covers the few catalogue entries with no URL; the builder prints any `ref` it cannot match. Every page ends with the FAQ and a Join the community button; the pop-ups are `js/forms.js`.

## Contribute, Join and Waitlist pop-ups

`js/forms.js` renders three forms in the site's style from any element with `data-modal="contribute"`, `data-modal="join"` or `data-modal="waitlist"` (the Opportunities row on the home page: email and an optional X or LinkedIn handle). Contribute asks for a link, a note and an optional email; the page's field travels along as a hidden value. Set `window.FC_FORMS = { endpoint: "https://..." }` before the script to POST submissions as JSON (`form`, `page` and the fields); without an endpoint a contribution opens a prefilled GitHub issue in a new tab and a join or waitlist request is kept in the visitor's browser (or mailed, if `mail` is set). The Contribute chip sits in every page's navigation.

## Learn with AI (demo)

`/learnwithai/` is a demo of the learning assistant, built from the same catalogue and kept out of search (`noindex`). A **pursuit** is one subject you build expertise in: a field, a narrower topic, a duration (3, 6, 9 or 12 months) and a weekly load (minimal, part time, full time). `js/learnwithai.js` plans it week by week from `data/videos.js`, `data/programs.js` and `data/library.js` in four phases (Foundations, Core, Practice, Launch) and keeps each pursuit as a conversation the assistant leads: it opens every week with a check-in (questions with inline choices), adapts the week to the answers, answers each Done, Skip and Swap (a rating, three alternatives to pick from, an hours slider), and matches experts from the People section, who can also be reached from the Connect fold in the rail (Experts and sample Learners). Every move opens as its own session whose layout follows the format: a player for a talk, a reading guide for a paper, a brief and checklist for a project, a profile and message draft for a conversation, an application checklist for a program. Home lists what is coming up and what was done; Discover lists fellowships, internships, residencies, accelerators, competitions and live courses from the programs data, with Apply adding the program to the path. Calendar, Library and Tasks are views over the same plan. State lives in `localStorage`; nothing is sent anywhere.

## Refreshing the catalogue

1. Put a YouTube Data API key in `.env` as `YOUTUBE_API_KEY=...` (git-ignored).
2. Run `python3 scripts/fetch_hn.py`, then `python3 scripts/fetch_videos.py`.

Responses are cached in `cache/`, so re-runs are nearly free. The default run stays well under the daily API quota; searches that cost 100 units each are opt-in flags (`--startup-searches`, `--max-channel-searches`). The fetch ends by running `scripts/build_pages.py`, which regenerates the crawlable pages under `p/`, `sitemap.xml`, `robots.txt`, `llms.txt` and `llms-full.txt`.

## Routes

- `/` site home: a table of the seven fields by section drawn from `data/home.js` (counts, written by the page builder) with an expandable index · `/programs/` (`#f=<field>&fmt=<format group>&cost=free|funded|paid&q=&sort=<column>&dir=asc|desc`; `#view=ranked` for the founder-outcomes list; `/courses/` redirects here) · `/research/`, `/people/` and `/explainers/` (`#f=<field>&fmt=<kind>&q=&sort=<column>&dir=`) · `/videos/#/` videos home · `/videos/#/p/<slug>` playlist · `#/w/<id>` watch · `#/search?q=` · `#/builders` · `#/hn` · `#/history` · `#/about` · `/learnwithai/` demo (`#/home` · `#/discover` · `#/new` · `#/p/<id>` · `#/p/<id>/i/<item>` · `#/calendar` · `#/library` · `#/tasks`)
- `/videos/#/tv?p=<slug>` TV mode: arrows next/previous, Space pause, S shuffle, F full screen, M mute, 0–9 switch playlist, Esc exit.

## Contributing and licenses

`CONTRIBUTING.md` says what belongs, which CSV to edit for what, and how links and notes are written. The code is under the MIT license (`LICENSE`); the curated data and the one-line notes are under CC BY 4.0 (`DATA-LICENSE.md`), so they can be reused with credit to Frontier Concepts. Videos belong to their creators; logos and profile pictures to their owners.

## Deploying

Push to `main`. GitHub Pages serves the repo root at frontierconcepts.org; `cache/` and `.env` never leave your machine.

Andrew Sorohan ([@andrewsor_](https://x.com/andrewsor_)). Videos belong to their creators and play from YouTube; every course and program links to the provider's own page. Any mistakes, omissions or stale links are my responsibility; if you take the time to report one, you have my thanks.
