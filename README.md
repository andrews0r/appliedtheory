# Frontier Concepts

**[frontierconcepts.org](https://frontierconcepts.org)**: a free and open knowledge base of the fundamental concepts behind the frontier technologies. AI, robotics, quantum computing, space, biotechnology and neurotechnology, semiconductors and energy, nanotechnology.

Primary sources first: the lecture the lab published, the paper that started the subfield, the course the inventor teaches. A curated catalogue, not a search engine. No ads, accounts, tracking or recommendation engine.

## What is in it

| Section | Count | What |
|---|---|---|
| Videos | 1,354 | Lectures, talks, explainers and interviews. No news or promos. |
| Programs | 950 courses, 1,276 programs | Merged from four research passes, deduplicated, link-checked; 108 ranked by founder outcomes. |
| Research | 255 | The papers, textbooks and essays each field is built on, with why each matters. |
| Explainers | 193 | Interactive explainers, simulations and visualizers. |
| People | 333 | Researchers, builders and writers to follow, with where to find their work. |
| Curricula | 9 tracks | Hand-written topics in three levels, compiled to your hours a week. |

Opportunities (jobs, paid challenges and model evals) is in the works; the waitlist is on the home page.

## Run locally

```bash
python3 scripts/serve.py
```

Open http://localhost:8765. Vanilla HTML, CSS and JavaScript; no build step and no dependencies beyond Python 3.

## How it is built

Every list is a CSV under `data/`. A script under `scripts/` turns it into a page and a `data/*.js` file the page reads.

| Pages | Source | Builder |
|---|---|---|
| `/programs/` | `programs_*.csv`, `url_manual.csv`, `programs_exclude.csv` | `build_programs.py` |
| `/research/`, `/people/`, `/explainers/` | `research.csv`, `people.csv`, `explainers.csv` | `build_library.py` |
| `/learn/<field>/`, `/about/`, sitemap, `llms.txt` | `taxonomy.json`, `units.csv`, `curriculum.csv`, `tasks.csv` | `build_pages.py` |
| `/search/` index and `/plan/` data | everything above, plus `enrich.csv` | `build_search.py` |
| `/f/<field>/`, `/f/<field>/<subfield>/`, `/l/<list>/`, `/v1/`, `data/home_picks.js` for the home | the search index and the taxonomy | `build_home.py` |
| `/videos/` | YouTube Data API, Hacker News, `curated_library.csv`, `manual_adds.txt` | `fetch_hn.py`, then `fetch_videos.py` (needs `YOUTUBE_API_KEY` in `.env`) |

Order: the section builders, then `build_pages.py`, `build_search.py`, `build_home.py`. `data/enrich.csv` holds a level, topic, teaching-quality score and video kind per entry from an offline pass with TypeSafe's Jev model (`scripts/enrich_jev.py`); it drives the Level and Topic filters, the Best-first video order and the home page's picks. Links are audited with `check_links.py`; hand-checked replacements go in `data/url_manual.csv`. The full pipeline is in [docs/architecture.md](docs/architecture.md).

## Pages

- `/` the home: a search box with results in place, then the fields, the first must-read of each plan and the across-field lists as rows that expand or open; `/f/ai/` one field, `/f/ai/deep-learning/` one subfield by topic, `/l/<list>/` the across-field lists, `/v1/` the fields-and-topics overview.
- `/search/` every entry in one table with checkbox facets: type, field, topic, level, kind, mode, source.
- `/plan/` the compiler: pick a field, level and hours, get the plan week by week; `/learn/<field>/` the same per field, with the introduction and FAQ.
- `/videos/`, `/programs/`, `/research/`, `/people/`, `/explainers/` the catalogues, 30 at a time, each field's strongest entries first.

## Deploy

Push to `main`. GitHub Pages serves the repository root. `cache/` and `.env` are git-ignored.

## Contributing

Corrections and new entries are welcome: the Contribute button on any page, a GitHub issue, or a pull request. [CONTRIBUTING.md](CONTRIBUTING.md) says what belongs, which CSV to edit and how notes are written.

## License

Code: [MIT](LICENSE). Curated data and notes: [CC BY 4.0](DATA-LICENSE.md). Videos belong to their creators and play from YouTube; logos and profile pictures to their owners.

Built by Andrew Sorohan ([@andrewsor_](https://x.com/andrewsor_)).
