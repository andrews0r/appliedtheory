// The built pages: the waitlist offer where it belongs, the forms script before analytics, no stray required fields.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './_dom.mjs';

const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const WL = /<a href="#" data-modal="waitlist" data-source="([a-z-]+)">Join the waitlist →<\/a>/g;

test('Home, Programs and Plan carry an explicit waitlist offer with its own source', () => {
  const want = { 'index.html': 'home-challenges', 'programs/index.html': 'programs', 'plan/index.html': 'plan' };
  for (const [file, source] of Object.entries(want)) {
    const html = read(file);
    const sources = [...html.matchAll(WL)].map(m => m[1]);
    assert.deepEqual(sources, [source], `${file}: one waitlist offer, source ${source}`);
    assert.ok(/class="wl-cta[^"]*"/.test(html), `${file}: the offer uses the shared .wl-cta style`);
    assert.ok(html.includes('data-modal="join"'), `${file}: the network offer is still there, separate`);
    assert.ok(html.indexOf('data-modal="join"') !== html.indexOf('data-modal="waitlist"'));
  }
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

test('the forms ask for the minimum: email on network and waitlist, a note on contribute', () => {
  const src = read('js/forms.js');
  const body = kind => src.slice(src.indexOf(`    ${kind}: {`), src.indexOf('      submit:', src.indexOf(`    ${kind}: {`)));
  const required = s => [...s.matchAll(/name="([a-z]+)"[^>]*\brequired\b/g)].map(m => m[1]);
  assert.deepEqual(required(body('join')), ['email']);
  assert.deepEqual(required(body('waitlist')), ['email']);
  assert.deepEqual(required(body('contribute')), ['why']);
});

test('the analytics tag is not loaded on localhost and forms.js never posts to analytics itself', () => {
  const a = read('js/analytics.js');
  assert.ok(/localhost\|127\\\.0\\\.0\\\.1/.test(a));
  const f = read('js/forms.js');
  assert.ok(!/google-analytics|googletagmanager|collect\?/.test(f));
});

test('docs/analytics.md names every event the code can emit', () => {
  const doc = read('docs/analytics.md');
  for (const f of ['network', 'waitlist', 'contribute']) for (const s of ['open', 'start', 'success', 'error']) assert.ok(doc.includes(`\`<form>_${s}\``) || doc.includes(`${f}_${s}`), `${f}_${s}`);
  for (const t of ['http_<status>', 'bad_response', 'timeout', 'network', 'no_endpoint']) assert.ok(doc.includes(t), t);
});

test('the network offer sits at the points of value, each with its own source', () => {
  assert.ok(read('js/plan.js').includes('data-modal="join" data-source="plan-result"'), 'plan: under the compiled plan');
  assert.ok(read('js/search.js').includes('data-modal="join" data-source="search-results"'), 'search: under the results');
  const JN = /<a href="#" data-modal="join" data-source="([a-z-]+)">Join the network →<\/a>/g;
  for (const [file, source] of Object.entries({ 'l/the-frontier-50/index.html': 'list-end', 'l/top-accelerators/index.html': 'list-end', 'f/ai/deep-learning/index.html': 'field-list-end' })) {
    const html = read(file);
    assert.deepEqual([...html.matchAll(JN)].map(m => m[1]), [source], `${file}: one offer, source ${source}`);
    assert.ok(html.indexOf('class="jn-cta') > html.indexOf('<table'), `${file}: the offer comes after the table`);
  }
  // the offer's text never includes a count or a name that the data does not hold
  for (const f of ['js/plan.js', 'js/search.js', 'scripts/fields.py', 'scripts/build_home.py']) assert.ok(!/\d+ (people|members) (from|in)/.test(read(f)), `${f}: no invented numbers`);
});
