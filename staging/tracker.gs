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
  feedback: { name: 'Feedback', head: ['Time', 'Tester', 'Screen', 'Rating', 'Message', 'Device', 'Window'] },
  score:    { name: 'Scores',   head: ['Time', 'Tester', 'Name', 'City', 'Book', 'Set', 'Score', 'Total'] },
  pick:     { name: 'Picks',    head: ['Time', 'Tester', 'Name', 'Title', 'Won with', 'Next book', 'Next author'] }
};
// Config tab: "Leaderboard closes" (a date) lets you close the leaderboard early to test the King/Queen pick.

function setup() {
  var ss = book_();
  var first = ss.getSheets()[0];
  if (ss.getSheetByName(TABS.visit.name) === null && first.getLastRow() === 0) first.setName(TABS.visit.name);
  Object.keys(TABS).forEach(function (k) { tab_(ss, TABS[k]); });
  var cfg = ss.getSheetByName('Config') || ss.insertSheet('Config');
  if (cfg.getLastRow() === 0) cfg.getRange(1, 1, 2, 2).setValues([['Setting', 'Value'], ['Leaderboard closes', '']]).setFontWeight('normal');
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
    if (d.type === 'score') {
      var seen = rows_(sh, 8).some(function (r) { return r[1] === d.tester && r[4] === d.book && r[5] === d.set; });
      if (seen) return json_({ ok: true, counted: false });   // first attempt only
      row = [when, clean_(d.tester, 40), clean_(d.name, 40), clean_(d.city, 60), clean_(d.book, 120), clean_(d.set, 60), Number(d.score) || 0, Number(d.total) || 0];
      sh.appendRow(row);
      return json_({ ok: true, counted: true });
    }
    if (d.type === 'pick') {
      var lb = leaderboard_(d.book, d.closes);
      if (!lb.final) return json_({ ok: false, reason: 'leaderboard still open' });
      if (lb.crown) return json_({ ok: false, reason: 'already chosen' });
      if (!lb.top.length || lb.top[0].keyHash !== hash_(d.tester)) return json_({ ok: false, reason: 'not the winner' });
      sh.appendRow([when, clean_(d.tester, 40), clean_(d.name, 40), d.title === 'King' ? 'King' : 'Queen', clean_(d.book, 120), clean_(d.nextTitle, 120), clean_(d.nextAuthor, 80)]);
      return json_({ ok: true });
    }
    sh.appendRow(row);
    return out_('ok');
  } catch (err) {
    return out_('error');
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action === 'leaderboard') return json_(leaderboard_(String(p.book || ''), String(p.closes || '')));
  return out_('Nouveau app staging tracker is running.');
}

function rows_(sh, n) { return sh.getLastRow() < 2 ? [] : sh.getRange(2, 1, sh.getLastRow() - 1, n).getValues(); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function hash_(k) { return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'nv:' + k)).slice(0, 12); }

/** Same rules as the live leaderboard: first-attempt totals per book, top 3, ties to whoever got there first. */
function leaderboard_(book, closesParam) {
  var ss = book_();
  var cfg = ss.getSheetByName('Config'), override = '';
  if (cfg && cfg.getLastRow() > 1) cfg.getRange(2, 1, cfg.getLastRow() - 1, 2).getValues().forEach(function (r) { if (r[0] === 'Leaderboard closes' && r[1]) override = r[1]; });
  var closes = override ? new Date(override) : (closesParam ? new Date(closesParam) : null);
  if (override && closes) closes.setHours(23, 59, 59, 0);
  var sc = ss.getSheetByName('Scores'), by = {};
  if (sc) rows_(sc, 8).filter(function (r) { return r[4] === book; }).forEach(function (r) {
    var x = by[r[1]] || (by[r[1]] = { key: r[1], name: r[2], city: r[3], score: 0, total: 0, sets: 0, at: 0 });
    x.name = r[2] || x.name; x.score += Number(r[6]) || 0; x.total += Number(r[7]) || 0; x.sets++;
    x.at = Math.max(x.at, new Date(r[0]).getTime());
  });
  var top = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.score - a.score || a.at - b.at; }).slice(0, 3);
  var pk = ss.getSheetByName('Picks');
  var picks = pk ? rows_(pk, 7).filter(function (r) { return r[4] === book; }) : [];
  var pick = picks.length ? picks[picks.length - 1] : null;
  return {
    ok: true, book: book, final: !!closes && !isNaN(closes) && new Date() > closes, closes: closes && !isNaN(closes) ? closes.toISOString() : '',
    top: top.map(function (x, i) { return { rank: i + 1, name: x.name, city: x.city, score: x.score, total: x.total, sets: x.sets, keyHash: hash_(x.key) }; }),
    crown: pick ? { name: pick[2], title: pick[3], nextTitle: pick[5], nextAuthor: pick[6] } : null
  };
}

function out_(msg) { return ContentService.createTextOutput(msg).setMimeType(ContentService.MimeType.TEXT); }

/* ---------- test helpers (run from the editor) ---------- */

/** Closes the leaderboard as of yesterday, to test the King/Queen pick. Run reopenLeaderboard() after. */
function closeLeaderboardNow() { config_('Leaderboard closes', new Date(Date.now() - 864e5)); }
function reopenLeaderboard() { config_('Leaderboard closes', ''); }
function config_(key, value) {
  var cfg = book_().getSheetByName('Config');
  var rows = cfg.getRange(1, 1, Math.max(1, cfg.getLastRow()), 2).getValues();
  for (var i = 0; i < rows.length; i++) if (rows[i][0] === key) { cfg.getRange(i + 1, 2).setValue(value); return; }
  cfg.appendRow([key, value]);
}

/** Removes the claude-check test rows from Scores and Picks so testers start from a clean board. */
function clearTestRows() {
  ['Scores', 'Picks'].forEach(function (name) {
    var sh = book_().getSheetByName(name); if (!sh) return;
    for (var r = sh.getLastRow(); r >= 2; r--) if (sh.getRange(r, 2).getValue() === 'claude-check') sh.deleteRow(r);
  });
}
