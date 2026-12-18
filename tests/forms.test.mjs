import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadForms } from './_dom.mjs';

// values made inside the vm have their own Array and Object, so compare plain copies
const plain = x => JSON.parse(JSON.stringify(x));

const ALLOWED = new Set(['event', 'form', 'sid', 'source', 'page_path', 'field', 'attempt', 'error_type']);
const PII = ['email', 'name', 'org', 'note', 'handle', 'url', 'why', 'page'];

test('open, start, success fire once per opening and success once per session', () => {
  const w = loadForms();
  const T = w.FCForms.tracker;
  assert.equal(T.open('join', 'nav'), true);
  assert.equal(T.start('join'), true);
  assert.equal(T.start('join'), false, 'typing again is not a second start');
  assert.equal(T.attempt('join'), 1);
  assert.equal(T.success('join'), true);
  assert.equal(T.success('join'), false, 'a second resolve of the same submission is not a second success');
  // a second opening in the same session: open and start again, success deduplicated by session
  assert.equal(T.open('join', 'footer'), true);
  assert.equal(T.start('join'), true);
  T.attempt('join');
  assert.equal(T.success('join'), false);
  const names = w.FC_EVENTS.map(e => e.event);
  assert.deepEqual(plain(names), ['network_open', 'network_start', 'network_success', 'network_open', 'network_start']);
  assert.equal(w.gtagCalls.length, 5, 'every emitted event reaches gtag');
  assert.equal(w.gtagCalls[0][0], 'event');
});

test('event names use network for the join form and keep waitlist and contribute apart', () => {
  const w = loadForms();
  const T = w.FCForms.tracker;
  T.open('waitlist', 'plan'); T.open('contribute', 'menu'); T.open('join', 'band'); T.open('opportunities', 'band-home'); T.open('deadlines', 'band-programs'); T.open('newsletter', 'band-home');
  assert.deepEqual(plain(w.FC_EVENTS.map(e => e.event)), ['waitlist_open', 'contribute_open', 'network_open', 'opportunities_open', 'deadlines_open', 'newsletter_open']);
  assert.deepEqual(plain(w.FC_EVENTS.map(e => e.source)), ['plan', 'menu', 'band', 'band-home', 'band-programs', 'band-home']);
  assert.notEqual(w.FC_EVENTS[0].sid, w.FC_EVENTS[2].sid);
});

test('errors count per attempt; a retry that succeeds is one success with the attempt number', () => {
  const w = loadForms();
  const T = w.FCForms.tracker;
  T.open('waitlist', 'programs'); T.start('waitlist');
  T.attempt('waitlist'); assert.equal(T.error('waitlist', 'network'), true);
  T.attempt('waitlist'); assert.equal(T.error('waitlist', 'http_500'), true);
  T.attempt('waitlist'); assert.equal(T.success('waitlist'), true);
  const ev = w.FC_EVENTS;
  assert.deepEqual(plain(ev.slice(2).map(e => [e.event, e.attempt, e.error_type])), [['waitlist_error', 1, 'network'], ['waitlist_error', 2, 'http_500'], ['waitlist_success', 3, null]]);
  assert.equal(ev.filter(e => e.event === 'waitlist_success').length, 1);
});

test('no event parameter can carry personal data', () => {
  const w = loadForms({ hash: '#f=ai&q=someone@example.com' });
  const T = w.FCForms.tracker;
  T.open('join', 'nav'); T.start('join'); T.attempt('join'); T.error('join', 'timeout'); T.attempt('join'); T.success('join');
  for (const e of w.FC_EVENTS) {
    for (const k of Object.keys(e)) assert.ok(ALLOWED.has(k), `unexpected parameter ${k} on ${e.event}`);
    for (const k of PII) assert.ok(!(k in e), `${k} must not be on ${e.event}`);
    assert.ok(!JSON.stringify(e).includes('@'), 'no email-like text in any event');
    assert.equal(e.field, 'ai');
    assert.equal(e.page_path, '/programs/');
  }
});

test('nothing fires for a form that was never opened', () => {
  const w = loadForms();
  const T = w.FCForms.tracker;
  assert.equal(T.start('join'), false);
  assert.equal(T.success('join'), false);
  assert.equal(T.error('join', 'network'), false);
  assert.equal(T.attempt('join'), 0);
  assert.equal(w.FC_EVENTS.length, 0);
});

test('attribution keeps the first utm set of the session and the external referrer, nothing else', () => {
  const w = loadForms({ search: '?utm_source=LinkedIn&utm_medium=post&utm_campaign=frontier-50&fbclid=abc&email=x@y.z', referrer: 'https://www.linkedin.com/feed/' });
  const a = w.FCForms.attribution();
  assert.deepEqual(plain(a), { utm_source: 'LinkedIn', utm_medium: 'post', utm_campaign: 'frontier-50', ref: 'www.linkedin.com' });
  // a later page in the same session without parameters keeps the first touch
  w.location.search = ''; w.document.referrer = 'https://appliedtheory.si/';
  assert.deepEqual(plain(w.FCForms.attribution()), plain(a));
});

test('attribution ignores an internal referrer and survives a bad sessionStorage value', () => {
  const w = loadForms({ referrer: 'https://appliedtheory.si/videos/' });
  assert.deepEqual(plain(w.FCForms.attribution()), {});
  w.sessionStorage.setItem('fc-utm', '{not json');
  assert.deepEqual(plain(w.FCForms.attribution()), {});
});

test('sourceOf prefers data-source, then the region of the page', () => {
  const w = loadForms();
  const mk = (ds, region) => ({ getAttribute: k => (k === 'data-source' ? ds : null), closest: sel => (region && sel.split(',').some(s => s.trim() === region) ? {} : null) });
  assert.equal(w.FCForms.sourceOf(mk('home-challenges', '.chal')), 'home-challenges');
  assert.equal(w.FCForms.sourceOf(mk(null, '.nav-menu')), 'menu');
  assert.equal(w.FCForms.sourceOf(mk(null, '.home-nav')), 'nav');
  assert.equal(w.FCForms.sourceOf(mk(null, 'footer')), 'footer');
  assert.equal(w.FCForms.sourceOf(mk(null, '.join-band')), 'band');
  assert.equal(w.FCForms.sourceOf(mk(null, '.chal')), 'challenges');
  assert.equal(w.FCForms.sourceOf(mk(null, null)), 'page');
  assert.equal(w.FCForms.sourceOf(null), 'script');
});
