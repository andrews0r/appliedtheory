// The built pages: the waitlist offer where it belongs, the forms script before analytics, no stray required fields.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './_dom.mjs';

const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const WL = /<a href="#" data-modal="waitlist" data-source="([a-z-]+)">Join the waitlist →<\/a>/g;

test('every page kind carries its own band, opening its own pop-up', () => {
  const want = {
    'index.html': ['Discover your next opportunity.', 'opportunities', 'band-home'],
    'videos/index.html': ['Go beyond the lectures.', 'join', 'band-videos'],
    'search/index.html': ['Put your knowledge to work.', 'opportunities', 'band-library'],
    'programs/index.html': ['Never miss an application deadline.', 'deadlines', 'band-programs'],
    'plan/index.html': ['Don’t learn alone.', 'join', 'band-plan'],
    'research/index.html': ['Get involved in research.', 'opportunities', 'band-research'],
    'explainers/index.html': ['Take your curiosity further.', 'opportunities', 'band-explainers'],
    'people/index.html': ['Find your future collaborators.', 'join', 'band-people'],
    'about/index.html': ['Help build Applied Theory.', 'contribute', 'band-about'],
    'f/quantum/index.html': ['Opportunities in Quantum computing.', 'opportunities', 'band-quantum'],
    'learn/robotics/index.html': ['Opportunities in Robotics.', 'opportunities', 'band-robotics'],
    'l/the-frontier-50/index.html': ['Discover your next opportunity.', 'opportunities', 'band-home'],
  };
  for (const [file, [title, modal, source]] of Object.entries(want)) {
    const html = read(file);
    assert.ok(html.includes(`<h2>${title}</h2>`), `${file}: band title`);
    assert.ok(html.includes(`data-modal="${modal}" data-source="${source}"`), `${file}: band opens ${modal} from ${source}`);
    assert.equal(html.split('data-source="band-').length, 2, `${file}: one band`);
  }
  // the home band's newsletter half is a Subscribe link to /subscribe (Substack), not a form; tests/newsletter.test.mjs
  const home = read('index.html');
  assert.ok(home.includes('<a class="btn" href="/subscribe">Subscribe →</a>'), 'Subscribe goes to /subscribe');
  assert.ok(!home.includes('data-inline="newsletter"'), 'no inline newsletter form');
  assert.ok(!home.includes('Opens a short form'), 'no helper line under the opportunities button');
  // the home challenges line offers early access to the waitlist
  assert.ok(read('index.html').includes('data-modal="waitlist" data-source="home-challenges">Get early access →'));
});

test('every page loads forms.js before analytics.js, and both once', () => {
  const pages = ['index.html', 'programs/index.html', 'plan/index.html', 'search/index.html', 'videos/index.html', 'about/index.html', 'people/index.html', 'research/index.html', 'explainers/index.html', 'l/the-frontier-50/index.html', 'f/ai/index.html'];
  for (const p of pages) {
    const html = read(p);
    const a = html.indexOf('/js/forms.js'), b = html.indexOf('/js/analytics.js');
    assert.ok(a > 0 && b > a, `${p}: forms.js then analytics.js`);
    assert.equal(html.split('/js/forms.js').length, 2, `${p}: forms.js once`);
  }
});

test('required fields per pop-up: email everywhere, name for peers, a note for contribute', () => {
  const src = read('js/forms.js');
  const body = kind => src.slice(src.indexOf(`    ${kind}: {`), src.indexOf('      submit:', src.indexOf(`    ${kind}: {`)));
  const required = s => [...s.matchAll(/name="([a-z]+)"[^>]*\brequired\b/g)].map(m => m[1]);
  assert.ok(src.includes("var email = function () { return '<div class=\"fm-row\"><label>Email<input type=\"email\" name=\"email\" autocomplete=\"email\" required>"), 'the shared email field is required');
  for (const k of ['opportunities', 'waitlist', 'deadlines']) assert.ok(body(k).includes('email()'), `${k} asks for email`);
  assert.deepEqual(required(body('join')), ['name', 'email']);
  assert.deepEqual(required(body('contribute')), ['why']);
  for (const k of ['opportunities', 'join', 'deadlines']) assert.ok(body(k).includes("multi('field'"), `${k} has fields of interest`);
  assert.ok(body('deadlines').includes("multi('types'"), 'deadlines has program types');
});

test('the analytics tag is not loaded on localhost and forms.js never posts to analytics itself', () => {
  const a = read('js/analytics.js');
  assert.ok(/localhost\|127\\\.0\\\.0\\\.1/.test(a));
  const f = read('js/forms.js');
  assert.ok(!/google-analytics|googletagmanager|collect\?/.test(f));
});

test('docs/analytics.md names every event the code can emit', () => {
  const doc = read('docs/analytics.md');
  for (const f of ['network', 'waitlist', 'contribute', 'opportunities', 'deadlines', 'newsletter']) { assert.ok(doc.includes(`\`${f}\``), `doc names ${f}`); for (const s of ['open', 'start', 'success', 'error']) assert.ok(doc.includes(`\`<form>_${s}\``) || doc.includes(`${f}_${s}`), `${f}_${s}`); }
  for (const t of ['http_<status>', 'bad_response', 'timeout', 'network', 'no_endpoint']) assert.ok(doc.includes(t), t);
});

test('the offer lines sit at the points of value, each with its own source', () => {
  assert.ok(read('js/plan.js').includes('data-modal="join" data-source="plan-result">Find your peers →'), 'plan: peers under the compiled plan');
  assert.ok(read('js/search.js').includes('data-modal="opportunities" data-source="search-results">Get opportunities →'), 'search: opportunities under the results');
  const JN = /<a href="#" data-modal="opportunities" data-source="([a-z-]+)">Get opportunities →<\/a>/g;
  for (const [file, source] of Object.entries({ 'l/the-frontier-50/index.html': 'list-end', 'l/top-accelerators/index.html': 'list-end', 'f/ai/deep-learning/index.html': 'field-list-end' })) {
    const html = read(file);
    assert.deepEqual([...html.matchAll(JN)].map(m => m[1]), [source], `${file}: one offer, source ${source}`);
    assert.ok(html.indexOf('class="jn-cta') > html.indexOf('<table'), `${file}: the offer comes after the table`);
  }
  // the offer's text never includes a count or a name that the data does not hold
  for (const f of ['js/plan.js', 'js/search.js', 'scripts/fields.py', 'scripts/build_home.py']) assert.ok(!/\d+ (people|members) (from|in)/.test(read(f)), `${f}: no invented numbers`);
});
