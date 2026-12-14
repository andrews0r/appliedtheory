// Applied Theory form backend. Lives in the Apps Script project attached to the "Applied Theory signups" Google Sheet.
// Deployed as a web app (execute as me, anyone can access). The site's js/forms.js posts each submission here as JSON.
// Each form kind (join, waitlist, contribute) gets its own tab; a notification email goes to the sheet owner.

var COLS = ['at', 'form', 'name', 'email', 'field', 'org', 'note', 'handle', 'url', 'why', 'page'];
var NOTIFY = Session.getEffectiveUser().getEmail();

function doPost(e) {
  var d = {};
  try { d = JSON.parse(e.postData.contents || '{}'); } catch (err) { d = e.parameter || {}; }
  var kind = String(d.form || 'other').replace(/[^a-z]/g, '') || 'other';
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(kind) || ss.insertSheet(kind);
  if (sh.getLastRow() === 0) { sh.appendRow(COLS); sh.setFrozenRows(1); }
  var row = COLS.map(function (k) { return k === 'at' ? new Date() : String(d[k] || ''); });
  sh.appendRow(row);
  try {
    var lines = COLS.slice(1).filter(function (k) { return d[k]; }).map(function (k) { return k + ': ' + d[k]; });
    MailApp.sendEmail(NOTIFY, 'Applied Theory - ' + kind + (d.email ? ' - ' + d.email : ''), lines.join('\n') + '\n\nSheet: ' + ss.getUrl());
  } catch (err) {}
  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput('Applied Theory forms endpoint. POST JSON here.');
}
