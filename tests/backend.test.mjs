// scripts/forms-apps-script.gs, run in Node with a fake sheet: header migration, row alignment, sid dedupe, the answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './_dom.mjs';

function fakeSheet(rows = []) {
  const sh = {
    rows: rows.map(r => r.slice()),
    getLastRow() { return this.rows.length; },
    getLastColumn() { return Math.max(0, ...this.rows.map(r => r.length)); },
    appendRow(r) { this.rows.push(r.slice()); },
    setFrozenRows() {},
    getRange(r, c, nr = 1, nc = 1) {
      const self = this;
      return {
        getValues() { const out = []; for (let i = 0; i < nr; i++) { const row = self.rows[r - 1 + i] || []; out.push(Array.from({ length: nc }, (_, j) => row[c - 1 + j] ?? '')); } return out; },
        setValues(vals) { vals.forEach((v, i) => { const row = (self.rows[r - 1 + i] = self.rows[r - 1 + i] || []); v.forEach((x, j) => { row[c - 1 + j] = x; }); }); },
      };
    },
  };
  return sh;
}

function load(tabs = {}) {
  const sheets = { ...tabs };
  const mails = [];
  const ctx = {
    Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@example.com' }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = fakeSheet()), getUrl: () => 'https://sheet' }) },
    MailApp: { sendEmail: (...a) => mails.push(a) },
    ContentService: { createTextOutput: t => ({ text: t, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
    Date, JSON, String, Math, Object, Array,
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'scripts', 'forms-apps-script.gs'), 'utf8'), ctx);
  const post = d => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(d) } }).text);
  return { post, sheets, mails, COLS: ctx.COLS };
}

const OLD = ['at', 'form', 'name', 'email', 'field', 'org', 'note', 'handle', 'url', 'why', 'page'];

test('a new tab gets the full header and a row aligned to it', () => {
  const b = load();
  const r = b.post({ form: 'waitlist', email: 'a@b.c', sid: 'abc123', source: 'plan', utm_source: 'x', page: 'https://appliedtheory.si/plan/#f=ai' });
  assert.deepEqual(r, { ok: true, sid: 'abc123' });
  const sh = b.sheets.waitlist;
  assert.deepEqual(sh.rows[0], b.COLS);
  const row = Object.fromEntries(b.COLS.map((k, i) => [k, sh.rows[1][i]]));
  assert.equal(row.email, 'a@b.c'); assert.equal(row.sid, 'abc123'); assert.equal(row.source, 'plan'); assert.equal(row.utm_source, 'x'); assert.equal(row.form, 'waitlist');
  assert.ok(row.at instanceof Date);
  assert.equal(b.mails.length, 1);
});

test('a tab from the previous version keeps its columns and gains the new ones on the right', () => {
  const old = fakeSheet([OLD, [new Date(), 'join', 'Old Row', 'old@x.y', 'ai', '', '', '', '', '', '/']]);
  const b = load({ join: old });
  b.post({ form: 'join', email: 'new@x.y', name: 'N', sid: 'sid2', source: 'nav', ref: 'news.ycombinator.com' });
  assert.deepEqual(old.rows[0].slice(0, OLD.length), OLD);
  assert.deepEqual(old.rows[0].slice(OLD.length), ['sid', 'source', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'ref', 'types']);
  const h = old.rows[0], last = old.rows[2];
  assert.equal(last[h.indexOf('email')], 'new@x.y');
  assert.equal(last[h.indexOf('sid')], 'sid2');
  assert.equal(last[h.indexOf('ref')], 'news.ycombinator.com');
  assert.equal(old.rows[1].length, OLD.length, 'the old row is untouched');
});

test('the same sid twice writes one row and answers ok both times', () => {
  const b = load();
  const a = b.post({ form: 'waitlist', email: 'a@b.c', sid: 'dup1' });
  const c = b.post({ form: 'waitlist', email: 'a@b.c', sid: 'dup1' });
  assert.deepEqual(a, { ok: true, sid: 'dup1' });
  assert.deepEqual(c, { ok: true, sid: 'dup1', dup: true });
  assert.equal(b.sheets.waitlist.rows.length, 2, 'header plus one row');
  assert.equal(b.mails.length, 1);
});

test('two submissions without a sid are two rows (older clients)', () => {
  const b = load();
  b.post({ form: 'join', email: 'a@b.c' }); b.post({ form: 'join', email: 'a@b.c' });
  assert.equal(b.sheets.join.rows.length, 3);
});

test('form kind and sid are sanitised and long values are cut', () => {
  const b = load();
  const r = b.post({ form: 'Wait-List!', sid: 'A B/..c', note: 'x'.repeat(5000) });
  assert.equal(r.sid, 'c');
  assert.ok(b.sheets.waitlist, 'tab name is letters only');
  const h = b.sheets.waitlist.rows[0];
  assert.equal(b.sheets.waitlist.rows[1][h.indexOf('note')].length, 2000);
});

test('a mail failure does not fail the submission', () => {
  const b = load();
  b.mails.push = () => { throw new Error('quota'); };
  assert.deepEqual(b.post({ form: 'contribute', why: 'hi', sid: 'q1' }), { ok: true, sid: 'q1' });
});
