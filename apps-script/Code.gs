/**
 * LinkedIn link collector — Google Sheets backend (free, no server).
 *
 * Setup (once):
 *  1. Create a Google Sheet → Extensions → Apps Script.
 *  2. Replace everything in Code.gs with apps-script/ONE-FILE.gs (this file + Normalize.gs together).
 *  3. Deploy → New deployment → type "Web app" → Execute as: Me → Who has access: Anyone → Deploy
 *     → Authorize access (choose your account → Advanced → Go to … (unsafe) → Allow).
 *  4. Copy the Web app URL (…/exec) into public/config.js → endpoint.
 *  5. Reload the Sheet: menu "LinkedIn links → Show admin key" gives the key for admin.html.
 *
 * After changing this code: Deploy → Manage deployments → edit → Version: New version → Deploy.
 */

var SHEET_NAME = 'Responses';
var DEFAULT_COUNTRY = '966';
var HEADERS = ['submitted_at', 'updated_at', 'name', 'phone', 'linkedin_url', 'linkedin_slug', 'consent', 'source', 'lang'];

function setup() {
  var sh = getSheet_();
  Logger.log('Sheet ready: ' + sh.getParent().getUrl());
  Logger.log('ADMIN KEY (keep it private, paste it in admin.html): ' + adminKey_());
}

/** Returns the admin key, creating it the first time. */
function adminKey_() {
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('ADMIN_KEY');
  if (!key) {
    key = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
    props.setProperty('ADMIN_KEY', key);
  }
  return key;
}

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  // Store everything as plain text: keeps "+966…" intact and stops formulas typed into the name field.
  sh.getRange(1, 1, sh.getMaxRows(), HEADERS.length).setNumberFormat('@');
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Receives a submission from index.html */
function doPost(e) {
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, code: 'server' }); }

  var v = LinkCollector.validateSubmission(body, DEFAULT_COUNTRY);
  if (!v.ok) return json_({ ok: false, code: v.code, field: v.field });
  var r = v.record;

  var lock = LockService.getScriptLock();
  try { lock.waitLock(15000); } catch (err) { return json_({ ok: false, code: 'server' }); }
  try {
    var sh = getSheet_();
    var now = new Date().toISOString();
    var last = sh.getLastRow();
    var phoneCol = HEADERS.indexOf('phone') + 1;
    var rowIndex = -1, firstSeen = now;
    if (last > 1) {
      var found = sh.getRange(2, phoneCol, last - 1, 1).createTextFinder(r.phone).matchEntireCell(true).findNext();
      if (found) {
        rowIndex = found.getRow();
        firstSeen = sh.getRange(rowIndex, 1).getValue() || now;
      }
    }
    var row = [firstSeen, now, r.name, r.phone, r.linkedin_url, r.linkedin_slug, 'yes', r.source, r.lang];
    if (rowIndex < 0) rowIndex = last + 1;
    sh.getRange(rowIndex, 1, 1, row.length).setNumberFormat('@').setValues([row]);
    return json_({ ok: true, updated: rowIndex <= last });
  } finally {
    lock.releaseLock();
  }
}

/**
 * GET ?action=ping                          → {ok:true}
 * GET ?action=export&format=json&key=KEY    → all rows as JSON
 * GET ?action=export&format=csv&key=KEY     → all rows as CSV
 */
function doGet(e) {
  var p = (e && e.parameter) || {};
  if (p.action !== 'export') return json_({ ok: true, service: 'linkedin-collector' });
  var key = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
  if (!key || p.key !== key) return json_({ ok: false, code: 'auth' });

  var rows = readRows_();
  if (p.format === 'csv') {
    return ContentService.createTextOutput(LinkCollector.toCSV(rows, HEADERS)).setMimeType(ContentService.MimeType.CSV);
  }
  return json_({ ok: true, count: rows.length, rows: rows });
}

function readRows_() {
  var sh = getSheet_();
  var values = sh.getDataRange().getDisplayValues();
  var head = values.shift() || HEADERS;
  return values.filter(function (r) { return r.join('') !== ''; }).map(function (r) {
    var o = {};
    head.forEach(function (h, i) { o[h] = r[i]; });
    return o;
  });
}

/** Sheet menu: export CSV + JSON files to the same Drive folder as the sheet. */
function onOpen() {
  // Open the sheet on the Responses tab (put first), so new rows are what you see
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName(SHEET_NAME);
    if (sh) { ss.setActiveSheet(sh); ss.moveActiveSheet(1); }
  } catch (err) {}
  SpreadsheetApp.getUi().createMenu('LinkedIn links')
    .addItem('Export CSV + JSON to Drive', 'exportToDrive')
    .addItem('Show admin key', 'showAdminKey')
    .addToUi();
}

function exportToDrive() {
  var rows = readRows_();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var parents = DriveApp.getFileById(ss.getId()).getParents();
  var folder = parents.hasNext() ? parents.next() : DriveApp.getRootFolder();
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd_HHmm');
  var csv = folder.createFile('linkedin-links_' + stamp + '.csv', LinkCollector.toCSV(rows, HEADERS), MimeType.CSV);
  var js = folder.createFile('linkedin-links_' + stamp + '.json', JSON.stringify(rows, null, 2), 'application/json');
  SpreadsheetApp.getUi().alert('Saved ' + rows.length + ' rows:\n' + csv.getUrl() + '\n' + js.getUrl());
}

function showAdminKey() {
  getSheet_();
  SpreadsheetApp.getUi().alert('Admin key (keep it private):\n\n' + adminKey_());
}
