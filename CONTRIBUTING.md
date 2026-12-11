# Contributing

Everything here is curated by hand, and the best entries came from readers. If something is missing, wrong or stale, say so: the Contribute button on any page opens a prefilled GitHub issue, or open one directly. Any mistake, omission or dead link is a bug.

## What belongs

Three tests, and all three have to pass.

1. **It comes from somewhere that matters**: a university, lab or company doing the work, a canonical textbook or paper, or a link readers keep recommending.
2. **It teaches something.** Lectures, talks, courses, explainers, papers and programs. No news, launches, promos or reaction videos.
3. **It is about the field**, not something that mentions it.

Primary sources first. The lecture the lab published beats a summary of it.

## Where things live

Every list is a CSV under `data/`, and a build script turns it into pages. Edit the CSV, run the script, open the page.

| You want to | Edit | Then run |
|---|---|---|
| Add or fix a course or program | `data/programs_manual.csv` (same columns as the research export) | `python3 scripts/build_programs.py` |
| Give an entry a better link | `data/url_manual.csv` (kind, name, provider, url) | `python3 scripts/build_programs.py` |
| Remove a row with nothing to open | `data/programs_exclude.csv` (name, provider, reason) | `python3 scripts/build_programs.py` |
| Add a paper, book or essay | `data/research.csv` | `python3 scripts/build_library.py` |
| Add a person | `data/people.csv` | `python3 scripts/build_library.py`, then `scripts/fetch_avatars.py` if you want a picture |
| Add an interactive explainer | `data/explainers.csv` | `python3 scripts/build_library.py` |
| Add a video | `data/manual_adds.txt` (URL, playlist slug, optional label) | `python3 scripts/fetch_videos.py` (needs a YouTube API key) |
| Remove a video that does not teach | `data/videos_exclude.csv` (id, title, channel, quality, kind, reason) | `python3 scripts/build_pages.py` |
| Change a curriculum | `data/units.csv`, `data/curriculum.csv`, `data/tasks.csv` | `python3 scripts/build_pages.py` |
| Change the taxonomy | `data/taxonomy.json` | all three builders |

Then `python3 scripts/build_pages.py`, `python3 scripts/build_search.py` and `python3 scripts/build_home.py`; they rebuild the field pages, the sitemap, `llms.txt`, the search index and the home page. `python3 scripts/serve.py` serves the site at http://localhost:8765.

## Links

Link to the thing itself, not the organisation's homepage: the course page, the fellowship page, the paper. A homepage is right only when the entry is the organisation. Check that the page loads before you add it. `python3 scripts/check_links.py` re-checks every link and writes `data/link_report.csv`; only 404s and server errors count as dead, since many sites refuse automated clients.

## Notes

Each entry carries one line that says why it matters, in plain words, as you would say it to a friend who asked what to read. Say what it is and what it does for the reader. No superlatives that the entry does not earn, no marketing language. First person is fine; the site is written by a person.

## People

List someone for their work, not their title. The site link is their own page, lab or profile. The X handle is the person's own; lab and company accounts are left out. No email addresses.

## Pull requests

Small and specific. One change per pull request where you can, with the CSV diff and the rebuilt pages in the same commit, and a line saying what you checked. Suggestions are read by hand and added with credit.

## Licenses

Code is MIT (`LICENSE`); the data and notes are CC BY 4.0 (`DATA-LICENSE.md`). By contributing you agree that your additions are released under the same terms.
