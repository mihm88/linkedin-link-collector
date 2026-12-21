// Paste this whole file into Code.gs in Apps Script (generated: npm run build:gs)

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

/*
 * Shared validation helpers.
 * The same file runs in three places:
 *   - the browser (public/index.html, admin.html)
 *   - the Node.js server (server/server.js)
 *   - Google Apps Script (copy it into the project as Normalize.gs)
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LinkCollector = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // linkedin.com/in/<slug>, with any subdomain (www., sa., m., ar.) and any trailing junk
  var LI_RE = /(?:https?:\/\/)?(?:[a-z0-9-]+\.)?linkedin\.com\/(in|pub)\/([^\s?#"'<>]+)/i;

  function safeDecode(s) {
    try { return decodeURIComponent(s); } catch (e) { return s; }
  }

  /**
   * Finds a personal LinkedIn profile link inside any text
   * (a bare URL, or a whole "share profile" message copied from the app).
   * Returns {ok:true, url, slug} or {ok:false, code}.
   */
  function extractLinkedIn(text) {
    text = String(text == null ? '' : text).trim();
    if (!text) return { ok: false, code: 'empty' };
    if (/lnkd\.in\//i.test(text) && !LI_RE.test(text)) return { ok: false, code: 'short' };
    if (/linkedin\.com\/(company|school|showcase|groups|posts|feed|jobs)\b/i.test(text) && !LI_RE.test(text)) {
      return { ok: false, code: 'notProfile' };
    }
    var m = text.match(LI_RE);
    if (!m) return { ok: false, code: 'notLinkedIn' };
    var kind = m[1].toLowerCase();
    var path = m[2].replace(/\/+$/, '');
    var slug;
    if (kind === 'in') {
      slug = safeDecode(path.split('/')[0]).trim();
      if (!slug || slug.toLowerCase() === 'me') return { ok: false, code: 'me' };
      if (slug.length < 3 || slug.length > 100) return { ok: false, code: 'notProfile' };
      slug = slug.toLowerCase();
      return { ok: true, slug: slug, url: 'https://www.linkedin.com/in/' + encodeURIComponent(slug) + '/' };
    }
    // legacy /pub/ links: keep the whole path
    slug = safeDecode(path).toLowerCase();
    return { ok: true, slug: slug, url: 'https://www.linkedin.com/pub/' + path + '/' };
  }

  /** Arabic-Indic and Persian digits → ASCII digits. */
  function asciiDigits(s) {
    return String(s == null ? '' : s)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
  }

  /**
   * Normalises a phone number to international form (+9665XXXXXXXX).
   * defaultCc is the country calling code without "+", used when the
   * number is written in local form (05XXXXXXXX).
   */
  function normalisePhone(raw, defaultCc) {
    var s = asciiDigits(raw).trim();
    if (!s) return { ok: false, code: 'empty' };
    var plus = /^\s*\+/.test(s);
    var d = s.replace(/\D/g, '');
    var cc = String(defaultCc || '').replace(/\D/g, '');
    if (!plus) {
      if (d.indexOf('00') === 0) d = d.slice(2);
      else if (cc && d.indexOf(cc) === 0 && d.length > cc.length + 7) { /* already has the code */ }
      else if (cc) d = cc + d.replace(/^0+/, '');
    }
    if (d.length < 8 || d.length > 15) return { ok: false, code: 'badPhone' };
    return { ok: true, e164: '+' + d };
  }

  function cleanName(raw) {
    var s = String(raw == null ? '' : raw).replace(/[\u0000-\u001F\u007F<>]/g, ' ').replace(/\s+/g, ' ').trim();
    if (s.length < 2) return { ok: false, code: 'badName' };
    if (s.length > 120) s = s.slice(0, 120);
    return { ok: true, name: s };
  }

  /** Validates a whole submission. Returns {ok:true, record} or {ok:false, code, field}. */
  function validateSubmission(body, defaultCc) {
    body = body || {};
    if (body.website) return { ok: false, code: 'spam', field: 'website' }; // honeypot
    var n = cleanName(body.name);
    if (!n.ok) return { ok: false, code: n.code, field: 'name' };
    var p = normalisePhone(body.phone, body.cc || defaultCc);
    if (!p.ok) return { ok: false, code: p.code, field: 'phone' };
    var li = extractLinkedIn(body.linkedin);
    if (!li.ok) return { ok: false, code: li.code, field: 'linkedin' };
    if (body.consent !== true && body.consent !== 'true') return { ok: false, code: 'noConsent', field: 'consent' };
    return {
      ok: true,
      record: {
        name: n.name,
        phone: p.e164,
        linkedin_url: li.url,
        linkedin_slug: li.slug,
        consent: true,
        source: String(body.source || '').slice(0, 60),
        lang: String(body.lang || '').slice(0, 5)
      }
    };
  }

  /** CSV cell: quotes when needed and neutralises spreadsheet formulas (=, +, -, @) in text. */
  function csvCell(v, isPhone) {
    var s = v == null ? '' : String(v);
    if (!isPhone && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
    if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }

  var COLUMNS = ['submitted_at', 'updated_at', 'name', 'phone', 'linkedin_url', 'linkedin_slug',
    'consent', 'source', 'lang', 'verified_name', 'verified_email'];

  /** Builds CSV text with a UTF-8 BOM so Excel shows Arabic names correctly. */
  function toCSV(rows, columns) {
    columns = columns || COLUMNS;
    var out = [columns.join(',')];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i], line = [];
      for (var j = 0; j < columns.length; j++) line.push(csvCell(r[columns[j]], columns[j] === 'phone'));
      out.push(line.join(','));
    }
    return '\uFEFF' + out.join('\r\n') + '\r\n';
  }

  return {
    extractLinkedIn: extractLinkedIn,
    normalisePhone: normalisePhone,
    cleanName: cleanName,
    validateSubmission: validateSubmission,
    toCSV: toCSV,
    COLUMNS: COLUMNS
  };
});
