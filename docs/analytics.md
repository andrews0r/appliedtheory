# Analytics: forms, attribution, reconciliation

The site has five forms, all pop-ups driven by `js/forms.js`, all writing to the same "Applied Theory signups" sheet, one
tab per form: `opportunities` (Get opportunities), `waitlist` (Get early access to paid challenges and evals), `network`
(Find your peers; kind `join` in the code and the sheet), `deadlines` (Get deadline alerts), `newsletter` (kept in the code for an inline field, which no page carries since the newsletter moved to Substack) and `contribute`. Each page
kind carries one band at its foot that opens the pop-up for that page (home, library, research, explainers and field
pages: opportunities; videos, plan, people: network; programs: deadlines; about: contribute), with the source
`band-<page>`. The pop-ups post to the Apps Script backend (`scripts/forms-apps-script.gs`).
The newsletter lives on Substack. Links on the site use `/subscribe` (the home Subscribe button) and `/newsletter` (every
footer); GitHub Pages answers those with a 301 to `/subscribe/` and `/newsletter/`, keeping the query, and those are pages that forward in the browser to https://appliedtheorysi.substack.com/subscribe and https://appliedtheorysi.substack.com/,
with the query string kept, so `utm_*` on a shared `appliedtheory.si/subscribe` link reach Substack.
Google Analytics 4 is loaded by `js/analytics.js` on every page except localhost (property "Applied Theory",
stream appliedtheory.si, measurement ID G-V4WVDTKZ6V, loaded through the Google tag GTM-M7XFMLFF).

## Events

Four events per form. `<form>` is `opportunities`, `waitlist`, `network`, `deadlines`, `newsletter` or `contribute`.

| Event | Fires | Deduplication |
|---|---|---|
| `<form>_open` | the pop-up opens | once per opening |
| `<form>_start` | the first keystroke or selection in the form | once per opening |
| `<form>_success` | the backend answered `{ok:true}` to the submission | once per opening, and once per form per browser session |
| `<form>_error` | a submission did not get that answer | once per attempt |

Success means the row is in the sheet. A click, a passed validation, a 2xx with any other body, or a timeout never
produce a success event. While a request is in flight the button is disabled and a second click is ignored, so a
double click is one attempt. A retry after an error is a new attempt; if it succeeds it is the one success of that
opening. If someone submits the same form twice in one browser session (two openings), the second confirmed
submission is not counted again: `fc-done-<kind>` in sessionStorage holds the first one's `sid`.

Parameters on every event:

| Parameter | Values |
|---|---|
| `form` | `opportunities`, `waitlist`, `network`, `deadlines`, `newsletter`, `contribute` |
| `sid` | random id made when the pop-up opened, e.g. `mj4k2x1a7q3b`; the same id goes to the sheet |
| `source` | where the click came from: `data-source` of the trigger if set (`band-<page>` for the page bands, `home-challenges` for the early-access line under the home challenges, `plan-result` under a compiled plan, `search-results` under the Library results, `list-end` under an across-fields list, `field-list-end` under a field topic list), otherwise inferred: `nav`, `menu`, `footer`, `band`, `challenges`, `form`, `page`, `script` |
| `page_path` | `location.pathname`, e.g. `/programs/` |
| `field` | the page's field slug (`ai`, `robotics`, ...) or `(none)` |
| `attempt` | on success and error: the attempt number within the opening, from 1 |
| `error_type` | on error: `http_<status>`, `bad_response`, `timeout`, `network`, `no_endpoint` |

No event carries an email, a name, an organisation, a handle, a URL the visitor typed, or a note. Those go to the
sheet only. The full page URL (`page`) also goes to the sheet only, since a hash can hold a search query.

In the browser, `window.FC_EVENTS` holds every event of the page in order, with the same parameters, whether or not
the tag loaded. That is what the tests and a local check read.

## Attribution

GA4 records `utm_*` parameters itself on the page view and attributes the events of the session to them. The sheet
gets the same attribution with every row, so a signup can be traced without GA: the client stores the `utm_source`,
`utm_medium`, `utm_campaign` and `utm_content` of the first page of the session plus the referring site's hostname
(`ref`) in sessionStorage (`fc-utm`, first touch wins) and posts them with each submission.

Conventions for links the project shares:

| Parameter | Use |
|---|---|
| `utm_source` | the place: `x`, `linkedin`, `hn`, `reddit`, `github`, `newsletter`, `email`, the newsletter's or community's name for a one-off |
| `utm_medium` | the kind of placement: `social`, `post`, `email`, `referral`, `community` |
| `utm_campaign` | the thing being promoted, kebab-case: `launch`, `frontier-50`, `top-ai-research-programs`, a date for a recurring post: `weekly-2026-12-21` |
| `utm_content` | optional variant: `reply-link`, `bio`, `thread-2` |

Example: `https://appliedtheory.si/l/the-frontier-50/?utm_source=linkedin&utm_medium=post&utm_campaign=frontier-50`.
Lowercase, no spaces, no personal data. Links inside the site carry no utm parameters.

## Reconciling the sheet with GA

The sheet is the source of truth for signups. GA is a sample of them, smaller by the share of visitors who block
tags or whose session dropped the event. Compare them in aggregate, by day and by form:

1. Sheet: on each tab, count rows per day from the `at` column (the sheet's time zone; GA reports in the property's,
   which is set to the same zone, otherwise shift one). `=COUNTIFS(A:A,">="&D2,A:A,"<"&D2+1)` with a date in D2, or
   a pivot table on `at` by day.
2. GA: Reports > Engagement > Events, or Explore > free form with Event name as a row and Date as a column, filtered
   to the `*_success` events (`opportunities_success`, `waitlist_success`, `network_success`, `deadlines_success`, `contribute_success`). Add `source` and `error_type` as custom
   dimensions in Admin > Custom definitions to break them down; until registered they are not in reports but are
   stored from the day of registration onwards.
3. The ratio GA successes / sheet rows per day is the tracking coverage. Expect it to sit between about 0.6 and 0.9
   and to be stable; a drop means the tag or the event broke, a ratio above 1 means duplicates on the GA side.
4. For an exact match of individual rows, the `sid` column equals the `sid` event parameter. Register `sid` as a
   custom dimension to see it in Explore, or read the event in DebugView while testing. A row without a matching
   event is a visitor without GA; an event without a row should not exist (it would mean the backend answered ok
   and lost the row, or the sheet was edited).
5. Errors: `<form>_error` per day against the `attempt` parameter shows how many attempts a success took.
   Rows with the same `sid` cannot repeat: the backend answers ok without writing when it has already seen one.

Limitations:

- Visitors with content blockers appear in the sheet but not in GA. Localhost traffic appears in neither
  (the tag is skipped there and the form posts to the live backend only if someone submits).
- GA processes events with a delay of up to 24 to 48 hours; compare days that are at least two days old.
- GA4 can apply thresholds to reports with few users when Google signals are on; aggregate counts over longer
  periods if a day shows as "(thresholded)".
- A second signup of the same form in one browser session is one GA success and two sheet rows (different
  `sid`s), by design.
- Submissions that failed are kept in the visitor's localStorage (`fc-join`, `fc-waitlist`, `fc-contribute`,
  last 20) and never reach the sheet unless the visitor retries. They are visible only as `<form>_error`.
- The email notification per row is a convenience, not a count: its send can fail silently.

## Remaining steps in GA (not done by code)

- Admin > Events: mark `opportunities_success`, `network_success`, `waitlist_success` and `deadlines_success` as key
  events (and `contribute_success` if wanted). Key events can only be marked once the event name has been seen at least once; submit one real
  entry from the live site, or use DebugView with the `debug_mode` parameter, then mark them.
- Admin > Custom definitions: register event-scoped dimensions `form`, `source`, `field`, `error_type`,
  `sid` and a metric or dimension for `attempt`, so the breakdowns above exist in reports.
- Admin > Data settings > Data retention: set to 14 months so Explore can compare quarters.
- The Apps Script needs a new deployment version whenever its columns change (last: `types` for deadline alerts) (Deploy > Manage
  deployments > edit > New version); the URL does not change. Until then the live backend still answers
  `{ok:true}` and stores the old columns, so the site keeps working; `sid` and attribution are simply dropped.
