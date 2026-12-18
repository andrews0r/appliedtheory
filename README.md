# Applied Theory

**[appliedtheory.si](https://appliedtheory.si)**: a free and open knowledge base of the fundamental concepts behind frontier technologies. AI, robotics, quantum computing, space, biotechnology and neurotechnology, semiconductors and energy, nanotechnology.

Much of the knowledge needed to work on these fields is already public, scattered across university courses, research papers, technical lectures and the work of individual scientists and engineers. Applied Theory brings it together, primary sources first, and compiles it into a plan you can follow. No ads, no accounts, no tracking beyond page counts.

## What is in it

| Section | Count | What |
|---|---|---|
| Videos | 1,354 | Lectures, talks, explainers and interviews. No news or promos. |
| Programs | 950 courses, 1,278 programs | Courses, degrees, fellowships, internships, accelerators and competitions; 108 ranked by founder outcomes. |
| Research | 267 | The papers, textbooks and essays each field is built on, plus what Hacker News readers upvoted most. |
| Explainers | 193 | Simulations, visual essays and interactive textbooks. |
| People | 333 | Researchers, builders and writers worth following, with where to find them. |
| Plans | 9 tracks | Hand-written topics in three levels, compiled to your hours a week at `/plan/`. |

Opportunities (jobs, paid challenges and model evals) is coming; the nav link opens a waitlist.

## Pages

- `/` search with results in place, the fields with their subfields and picks, the across-field lists.
- `/f/<field>/`, `/f/<field>/<subfield>/`, `/l/<list>/` one field, one subfield by topic, one list.
- `/search/` every entry in one table with facets: type, field, topic, level, format, where, source.
- `/plan/` five questions, then a plan week by week. `/learn/<field>/` the same per field with an introduction.
- `/videos/`, `/programs/`, `/research/`, `/people/`, `/explainers/` the catalogues.
- `/about/` what it is, the principles behind it and the questions people ask.

## Run locally

```bash
python3 scripts/serve.py
```

Open http://localhost:8765. Vanilla HTML, CSS and JavaScript; no build step and no dependencies beyond Python 3.

## How it is built

Every list is a CSV under `data/`. A script under `scripts/` turns it into pages and a `data/*.js` file the pages read.

| Pages | Builder |
|---|---|
| `/programs/` | `build_programs.py` |
| `/research/`, `/people/`, `/explainers/` | `build_library.py` |
| `/learn/<field>/`, `/about/`, sitemap, `llms.txt` | `build_pages.py` |
| `/search/` index and `/plan/` data | `build_search.py` |
| `/`, `/f/…`, `/l/…` | `build_home.py` |
| `/videos/` | `fetch_hn.py`, then `fetch_videos.py` (needs `YOUTUBE_API_KEY` in `.env`) |

Run them in that order after a data change. Levels, topics and teaching-quality scores come from an offline pass (`data/enrich.csv`). Links are audited with `check_links.py`; hand-checked replacements go in `data/url_manual.csv`. The pipeline in full: [docs/architecture.md](docs/architecture.md).

The site forms (opportunities, waitlist for early access, join for peers, deadline alerts and contribute) post to a Google Apps Script web app that writes to a sheet and sends an email; its source is `scripts/forms-apps-script.gs`. Their analytics events, the utm conventions and how to reconcile the sheet with GA are in [docs/analytics.md](docs/analytics.md). Tests: `node --test tests/` (Node 20 or later, nothing to install).

## Newsletter

The newsletter is on Substack. Links use `/newsletter` (footer, and any link for reading issues) and `/subscribe` (subscribe buttons). `newsletter/index.html` forwards to https://appliedtheorysi.substack.com/ and `subscribe/index.html` to https://appliedtheorysi.substack.com/subscribe, keeping the query string and hash. GitHub Pages cannot send server-side redirects, so both are small pages that forward in the browser; the slash-less paths first get GitHub's own 301 to the trailing-slash ones, which keeps the query.

## Deploy

Push to `main`. GitHub Pages serves the repository root. `cache/` and `.env` are git-ignored.

## Contributing

Send a link worth adding, an idea worth trying, or anything that needs fixing: the Contribute button on any page, a GitHub issue, or a pull request. [CONTRIBUTING.md](CONTRIBUTING.md) says what belongs, which CSV to edit and how notes are written.

## License

Code: [MIT](LICENSE). Curated data and notes: [CC BY 4.0](DATA-LICENSE.md). Videos belong to their creators and play from YouTube; logos and profile pictures to their owners.

Created by Andrew Sorohan ([@andrewsor_](https://x.com/andrewsor_)).
