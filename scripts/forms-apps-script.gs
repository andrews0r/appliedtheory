// Applied Theory form backend. Lives in the Apps Script project attached to the "Applied Theory signups" Google Sheet.
// Deployed as a web app (execute as me, anyone can access). The site's js/forms.js posts each submission here as JSON.
// Each form kind (opportunities, waitlist, join, deadlines, contribute) gets its own tab; a notification email goes to the owner.
// 'field' may hold several slugs, comma-joined; 'types' is the program types a deadline alert asked for.
//
// Columns: the fields of the three forms, then the attribution the client sends with every submission (docs/analytics.md):
//   sid         a random id made when the pop-up opened; the same id is on the analytics events, so a row and a
//               <form>_success event can be matched without any personal data
//   source      where the click came from: nav, menu, footer, band, challenges, home-challenges, programs, plan, ...
//   utm_*, ref  the utm parameters of the first page of the session and the referring site
// A tab created by an earlier version keeps its columns; missing ones are added to the right on the next submission.
// A submission whose sid is already on the tab is answered ok without a second row (the client retried after a
// response was lost), so retries never inflate the sheet.
//
// After editing: Deploy > Manage deployments > edit > New version. The URL stays the same.

var COLS = ['at', 'form', 'name', 'email', 'field', 'org', 'note', 'handle', 'url', 'why', 'page',
            'sid', 'source', 'utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'ref', 'types'];
var NOTIFY = Session.getEffectiveUser().getEmail();
var MAX = 2000; // characters kept per cell

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function headerOf(sh) {
  if (sh.getLastRow() === 0) { sh.appendRow(COLS); sh.setFrozenRows(1); return COLS.slice(); }
  var header = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(String);
  var missing = COLS.filter(function (c) { return header.indexOf(c) < 0; });
  if (missing.length) { sh.getRange(1, header.length + 1, 1, missing.length).setValues([missing]); header = header.concat(missing); }
  return header;
}

function seen(sh, header, sid) {
  var col = header.indexOf('sid'), n = sh.getLastRow() - 1;
  if (!sid || col < 0 || n < 1) return false;
  var sids = sh.getRange(2, col + 1, n, 1).getValues();
  for (var i = 0; i < sids.length; i++) if (String(sids[i][0]) === sid) return true;
  return false;
}

function doPost(e) {
  var d = {};
  try { d = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { d = (e && e.parameter) || {}; }
  var kind = String(d.form || 'other').toLowerCase().replace(/[^a-z]/g, '') || 'other';
  var sid = String(d.sid || '').replace(/[^a-z0-9]/g, '').slice(0, 40);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(kind) || ss.insertSheet(kind);
  var header = headerOf(sh);
  if (seen(sh, header, sid)) return out({ ok: true, sid: sid, dup: true });
  var row = header.map(function (k) { return k === 'at' ? new Date() : k === 'sid' ? sid : String(d[k] || '').slice(0, MAX); });
  sh.appendRow(row);
  try {
    var lines = COLS.slice(1).filter(function (k) { return d[k]; }).map(function (k) { return k + ': ' + String(d[k]).slice(0, 300); });
    MailApp.sendEmail(NOTIFY, 'Applied Theory - ' + kind + (d.email ? ' - ' + d.email : ''), lines.join('\n') + '\n\nSheet: ' + ss.getUrl());
  } catch (err) {}
  return out({ ok: true, sid: sid });
}

function doGet() {
  return ContentService.createTextOutput('Applied Theory forms endpoint. POST JSON here.');
}
