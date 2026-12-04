/**
 * Nouveau app staging tracker.
 * Paste into the sheet's Extensions > Apps Script, run setup() once,
 * then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 * The web app address goes in staging/config.js in the nouveau-app repo.
 */
var SHEET_ID = '1yutHHHPdy3ojQyJ3MD8DYJ4VrYSWsaWvqKMmxdP_0T0';  // Nouveau app staging tracker
function book_() { return SpreadsheetApp.openById(SHEET_ID); }

var TABS = {
  visit:    { name: 'Visits',   head: ['Time', 'Tester', 'Screen', 'Device', 'Time zone', 'Referrer'] },
  event:    { name: 'Events',   head: ['Time', 'Tester', 'Event', 'Detail', 'Screen', 'Device'] },
  feedback: { name: 'Feedback', head: ['Time', 'Tester', 'Screen', 'Rating', 'Message', 'Device', 'Window'] }
};

function setup() {
  var ss = book_();
  var first = ss.getSheets()[0];
  if (ss.getSheetByName(TABS.visit.name) === null && first.getLastRow() === 0) first.setName(TABS.visit.name);
  Object.keys(TABS).forEach(function (k) { tab_(ss, TABS[k]); });
  summary_(ss);
}

function tab_(ss, t) {
  var sh = ss.getSheetByName(t.name) || ss.insertSheet(t.name);
  sh.getRange(1, 1, 1, t.head.length).setValues([t.head]).setFontWeight('bold');
  sh.setFrozenRows(1);
  return sh;
}

/** A Summary tab that updates itself: per-tester activity and the key funnel. */
function summary_(ss) {
  var sh = ss.getSheetByName('Summary') || ss.insertSheet('Summary', 0);
  sh.clear();
  var rows = [
    ['Nouveau app staging: summary', ''],
    ['', ''],
    ['Testers who opened the app', '=IFERROR(ROWS(UNIQUE(FILTER(Visits!B2:B, Visits!B2:B<>"unknown", Visits!B2:B<>"", Visits!B2:B<>"claude-check"))), 0)'],
    ['Visits', '=COUNTA(Visits!A2:A)'],
    ['Feedback messages', '=COUNTA(Feedback!A2:A)'],
    ['Average rating (1 to 5)', '=IFERROR(ROUND(AVERAGE(FILTER(Feedback!D2:D, Feedback!D2:D<>"")), 1), "")'],
    ['', ''],
    ['Funnel (testers)', ''],
    ['Finished welcome', '=IFERROR(ROWS(UNIQUE(FILTER(Events!B2:B, REGEXMATCH(Events!C2:C, "^onboard_")))), 0)'],
    ['Linked membership (simulated)', '=IFERROR(ROWS(UNIQUE(FILTER(Events!B2:B, Events!C2:C="member_linked"))), 0)'],
    ['Added a book', '=IFERROR(ROWS(UNIQUE(FILTER(Events!B2:B, Events!C2:C="book_added"))), 0)'],
    ['Opened the reader', '=IFERROR(ROWS(UNIQUE(FILTER(Events!B2:B, Events!C2:C="reader_opened"))), 0)'],
    ['Updated a page (reading elsewhere)', '=IFERROR(ROWS(UNIQUE(FILTER(Events!B2:B, Events!C2:C="page_updated"))), 0)'],
    ['Opened the Club tab', '=IFERROR(ROWS(UNIQUE(FILTER(Events!B2:B, Events!C2:C="club_viewed"))), 0)'],
    ['Tapped Add to calendar', '=IFERROR(ROWS(UNIQUE(FILTER(Events!B2:B, Events!C2:C="calendar_click"))), 0)'],
    ['Changed their name in the app', '=IFERROR(ROWS(UNIQUE(FILTER(Events!B2:B, Events!C2:C="name_override"))), 0)'],
    ['', ''],
    ['Per tester', ''],
  ];
  sh.getRange(1, 1, rows.length, 2).setValues(rows);
  var r = rows.length + 1;
  sh.getRange(r, 1, 1, 5).setValues([['Tester', 'Visits', 'Events', 'Feedback', 'Last seen']]).setFontWeight('bold');
  sh.getRange(r + 1, 1).setFormula('=IFERROR(SORT(UNIQUE(FILTER(Visits!B2:B, Visits!B2:B<>""))), "")');
  for (var i = 0; i < 60; i++) {
    var c = 'A' + (r + 1 + i);
    sh.getRange(r + 1 + i, 2, 1, 4).setFormulas([[
      '=IF(' + c + '="", "", COUNTIF(Visits!B:B, ' + c + '))',
      '=IF(' + c + '="", "", COUNTIF(Events!B:B, ' + c + '))',
      '=IF(' + c + '="", "", COUNTIF(Feedback!B:B, ' + c + '))',
      '=IF(' + c + '="", "", IFERROR(TEXT(MAXIFS(Visits!A:A, Visits!B:B, ' + c + '), "d mmm, HH:mm"), ""))'
    ]]);
  }
  sh.getRange('A1').setFontWeight('bold').setFontSize(13);
  sh.getRange('A8').setFontWeight('bold'); sh.getRange('A18').setFontWeight('bold');
  sh.setColumnWidth(1, 280); sh.setColumnWidth(2, 90);
}

// Text that starts with = + - @ is stored as plain text, so nobody can plant a formula.
function clean_(v, max) {
  var s = String(v == null ? '' : v).slice(0, max || 200);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.tryLock(5000);
  try {
    var d = JSON.parse(e.postData.contents || '{}');
    var t = TABS[d.type];
    if (!t) return out_('ignored');
    var sh = tab_(book_(), t);
    var when = new Date(), row;
    if (d.type === 'visit') row = [when, clean_(d.tester, 40), clean_(d.screen, 40), clean_(d.device, 20), clean_(d.tz, 40), clean_(d.referrer, 200)];
    if (d.type === 'event') row = [when, clean_(d.tester, 40), clean_(d.event, 40), clean_(d.detail, 200), clean_(d.screen, 40), clean_(d.device, 20)];
    if (d.type === 'feedback') row = [when, clean_(d.tester, 40), clean_(d.screen, 40), clean_(d.rating, 2), clean_(d.message, 2000), clean_(d.device, 20), clean_(d.window, 20)];
    sh.appendRow(row);
    return out_('ok');
  } catch (err) {
    return out_('error');
  } finally {
    lock.releaseLock();
  }
}

function doGet() { return out_('Nouveau app staging tracker is running.'); }

function out_(msg) { return ContentService.createTextOutput(msg).setMimeType(ContentService.MimeType.TEXT); }
