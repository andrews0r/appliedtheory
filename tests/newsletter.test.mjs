// The newsletter on Substack: /newsletter and /subscribe forward there with the query string (utm_* included) kept,
// with and without the trailing slash; footers link to /newsletter, subscribe buttons to /subscribe; the opportunities
// pop-up stays its own thing. GitHub Pages cannot send a server-side 302, so the forward is a page that runs
// location.replace; the HTTP test below checks the status codes the local server gives on the way there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import net from 'node:net';
import { spawn, execFileSync } from 'node:child_process';
import { ROOT } from './_dom.mjs';

const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const ROUTES = {
  newsletter: 'https://appliedtheorysi.substack.com/',
  subscribe: 'https://appliedtheorysi.substack.com/subscribe',
};
const QUERIES = ['', '?utm_source=linkedin&utm_medium=post&utm_campaign=launch&utm_content=bio', '?ref=x&utm_source=x&a=1&a=2&q=a%20b%26c'];

// run the page's inline script with a stand-in location, return where it sends the browser
function forward(html, search, hash = '') {
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  const calls = [];
  const location = { search, hash, replace: u => calls.push(u) };
  vm.runInNewContext(script, { location });
  assert.equal(calls.length, 1, 'one location.replace');
  return calls[0];
}

test('the forward pages send the browser to Substack with the query string and hash', () => {
  for (const [route, target] of Object.entries(ROUTES)) {
    const html = read(`${route}/index.html`);
    for (const q of QUERIES) assert.equal(forward(html, q), target + q, `/${route}${q}`);
    assert.equal(forward(html, '?utm_source=x', '#top'), target + '?utm_source=x#top', `/${route} keeps the hash`);
    assert.ok(html.includes('<meta name="robots" content="noindex">'), `${route}: noindex`);
    assert.ok(html.includes(`<link rel="canonical" href="${target}">`), `${route}: canonical is Substack`);
    // without JavaScript: a meta refresh to the bare target (it cannot carry the query) and a plain link
    assert.ok(html.includes(`<noscript><meta http-equiv="refresh" content="0; url=${target}"></noscript>`), `${route}: no-JS refresh`);
    assert.ok(html.includes(`<a href="${target}">`), `${route}: fallback link`);
    assert.ok(!/<form|analytics\.js|forms\.js/.test(html), `${route}: no form, no scripts beyond the forward`);
  }
});

test('footers link to /newsletter, the home Subscribe button to /subscribe, never with a slash or the old newsletter', () => {
  const html = execFileSync('git', ['ls-files', '*.html'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  const footers = html.filter(f => read(f).includes('<footer'));
  assert.ok(footers.length >= 90, `found ${footers.length} pages with a footer`);
  for (const f of footers) {
    const foot = read(f).split('<footer')[1].split('</footer>')[0];
    assert.equal(foot.split('<a href="/newsletter">Newsletter</a>').length, 2, `${f}: one Newsletter link in the footer`);
  }
  for (const s of ['scripts/build_home.py', 'scripts/build_programs.py']) assert.ok(read(s).includes('<a href="/newsletter">Newsletter</a>'), `${s}: the template carries the link`);
  const home = read('index.html');
  assert.equal(home.split('href="/subscribe"').length, 2, 'home: one /subscribe CTA');
  for (const f of [...html, 'js/forms.js', 'js/front.js', 'scripts/build_home.py', 'scripts/build_programs.py']) {
    const s = read(f);
    assert.ok(!/href="\/(newsletter|subscribe)\/"/.test(s), `${f}: links use the slash-less paths`);
    assert.ok(!/intersection[^"'<]*substack|substack[^"'<]*intersection/i.test(s), `${f}: no old Intersection newsletter link`);
  }
});

test('the opportunities sign-up is untouched: its own pop-up, its own band button', () => {
  const home = read('index.html');
  assert.ok(home.includes('<a class="btn" href="#" data-modal="opportunities" data-source="band-home">Get opportunities →</a>'));
  const forms = read('js/forms.js');
  assert.ok(forms.includes("    opportunities: {\n      title: 'Opportunities at the frontier.',"));
  assert.ok(!/substack/i.test(forms), 'forms.js knows nothing of Substack');
});

// HTTP: both slash variants on the local server. The slash-less path gets a 301 to the slash one with the query kept
// (GitHub Pages does the same), the slash one a 200 with the forward page. Needs python3; skipped without it.
const freePort = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
let python = true; try { execFileSync('python3', ['--version']); } catch { python = false; }

test('HTTP: /newsletter, /newsletter/, /subscribe, /subscribe/ with utm parameters', { skip: !python && 'python3 not found' }, async () => {
  const port = await freePort();
  const srv = spawn('python3', [path.join(ROOT, 'scripts', 'serve.py'), String(port)], { stdio: ['ignore', 'pipe', 'ignore'] });
  try {
    await new Promise((ok, no) => { srv.stdout.on('data', ok); srv.on('exit', no); setTimeout(no, 5000); });
    const q = '?utm_source=linkedin&utm_medium=post&utm_campaign=launch';
    for (const [route, target] of Object.entries(ROUTES)) {
      const bare = await fetch(`http://127.0.0.1:${port}/${route}${q}`, { redirect: 'manual' });
      assert.equal(bare.status, 301, `/${route}: 301`);
      assert.equal(new URL(bare.headers.get('location'), `http://127.0.0.1:${port}`).pathname + new URL(bare.headers.get('location'), `http://127.0.0.1:${port}`).search, `/${route}/${q}`, `/${route}: to the slash, query kept`);
      const slash = await fetch(`http://127.0.0.1:${port}/${route}/${q}`, { redirect: 'manual' });
      assert.equal(slash.status, 200, `/${route}/: 200`);
      assert.equal(forward(await slash.text(), q), target + q, `/${route}/: forwards to ${target} with the query`);
    }
  } finally { srv.kill(); }
});
