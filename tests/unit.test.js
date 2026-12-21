'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const LC = require('../public/lib/normalize.js');

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('  ✓ ' + name); };

console.log('normalize.js');
t('plain profile URL', () => {
  const r = LC.extractLinkedIn('https://www.linkedin.com/in/Ahmed-Ali-123/');
  assert.deepStrictEqual(r, { ok: true, slug: 'ahmed-ali-123', url: 'https://www.linkedin.com/in/ahmed-ali-123/' });
});
t('mobile-app share message with tracking', () => {
  const r = LC.extractLinkedIn('Check out my profile! https://www.linkedin.com/in/sara-omar?utm_source=share&utm_campaign=share_via&utm_medium=ios_app');
  assert.strictEqual(r.url, 'https://www.linkedin.com/in/sara-omar/');
});
t('country subdomain, no scheme, sub-page', () => {
  assert.strictEqual(LC.extractLinkedIn('sa.linkedin.com/in/john-doe/details/experience/').url, 'https://www.linkedin.com/in/john-doe/');
});
t('Arabic (percent-encoded) slug', () => {
  const r = LC.extractLinkedIn('https://www.linkedin.com/in/%D9%85%D8%AD%D9%85%D8%AF-%D8%B9%D9%84%D9%8A-1a2b3c/');
  assert.strictEqual(r.slug, 'محمد-علي-1a2b3c');
  assert.ok(r.url.startsWith('https://www.linkedin.com/in/%D9%85'));
});
t('rejects company page, short link, /in/me and other sites', () => {
  assert.strictEqual(LC.extractLinkedIn('https://www.linkedin.com/company/olive').code, 'notProfile');
  assert.strictEqual(LC.extractLinkedIn('https://lnkd.in/abc').code, 'short');
  assert.strictEqual(LC.extractLinkedIn('https://www.linkedin.com/in/me/').code, 'me');
  assert.strictEqual(LC.extractLinkedIn('https://example.com/in/x').code, 'notLinkedIn');
  assert.strictEqual(LC.extractLinkedIn('').code, 'empty');
});
t('phones: local, international, 00, Arabic digits, Sudan', () => {
  assert.strictEqual(LC.normalisePhone('055 123 4567', '966').e164, '+966551234567');
  assert.strictEqual(LC.normalisePhone('+966 55 123 4567', '249').e164, '+966551234567');
  assert.strictEqual(LC.normalisePhone('00966551234567', '966').e164, '+966551234567');
  assert.strictEqual(LC.normalisePhone('٠٥٥١٢٣٤٥٦٧', '966').e164, '+966551234567');
  assert.strictEqual(LC.normalisePhone('966551234567', '966').e164, '+966551234567');
  assert.strictEqual(LC.normalisePhone('0912345678', '249').e164, '+249912345678');
  assert.strictEqual(LC.normalisePhone('123', '966').ok, false);
});
t('submission validation and honeypot', () => {
  const ok = LC.validateSubmission({ name: '  محمد   أحمد ', phone: '0551234567', linkedin: 'linkedin.com/in/mohd', consent: true }, '966');
  assert.ok(ok.ok); assert.strictEqual(ok.record.name, 'محمد أحمد');
  assert.strictEqual(LC.validateSubmission({ name: 'A B', phone: '0551234567', linkedin: 'linkedin.com/in/mohd', consent: false }).field, 'consent');
  assert.strictEqual(LC.validateSubmission({ website: 'x' }).code, 'spam');
});
t('CSV: BOM, quoting, formula neutralised, phone kept', () => {
  const csv = LC.toCSV([{ name: '=HYPERLINK("x")', phone: '+966551234567', linkedin_url: 'a,b' }], ['name', 'phone', 'linkedin_url']);
  assert.ok(csv.startsWith('\uFEFFname,phone,linkedin_url\r\n'));
  assert.ok(csv.includes(`"'=HYPERLINK(""x"")",+966551234567,"a,b"`));
});
t('Apps Script copy is identical to public/lib/normalize.js', () => {
  assert.strictEqual(fs.readFileSync(path.join(__dirname, '../apps-script/Normalize.gs'), 'utf8'), fs.readFileSync(path.join(__dirname, '../public/lib/normalize.js'), 'utf8'));
});

// ---------- Apps Script backend against an in-memory Google Sheet ----------
console.log('apps-script/Code.gs (mocked Google services)');
function makeSheetEnv() {
  const grid = [];
  const props = {};
  const range = (r, c, nr, nc) => ({
    setValues(v) { for (let i = 0; i < nr; i++) { grid[r - 1 + i] = grid[r - 1 + i] || []; for (let j = 0; j < nc; j++) grid[r - 1 + i][c - 1 + j] = String(v[i][j]); } return this; },
    setNumberFormat() { return this; }, setFontWeight() { return this; },
    getValue() { return (grid[r - 1] || [])[c - 1] || ''; },
    createTextFinder(txt) {
      return { matchEntireCell() { return this; }, findNext() {
        for (let i = 0; i < nr; i++) if ((grid[r - 1 + i] || [])[c - 1] === txt) return { getRow: () => r + i };
        return null;
      } };
    }
  });
  const sheet = {
    getLastRow: () => grid.length, getMaxRows: () => 1000, setFrozenRows() {},
    getRange: range, getParent: () => ({ getUrl: () => 'mock' }),
    getDataRange: () => ({ getDisplayValues: () => grid.map(r => r.slice()) })
  };
  const ctx = {
    console, Logger: { log() {} },
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheet, insertSheet: () => sheet }), getUi: () => ({ alert: m => ctx.alerts.push(m) }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; } }) },
    alerts: [],
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { getUuid: () => '0123456789abcdef0123456789abcdef' },
    ContentService: {
      MimeType: { JSON: 'json', CSV: 'csv' },
      createTextOutput: text => ({ text, setMimeType(m) { this.mime = m; return this; } })
    }
  };
  vm.createContext(ctx);
  // ONE-FILE.gs is what people paste: Code.gs + Normalize.gs in one file
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps-script/ONE-FILE.gs'), 'utf8'), ctx);
  return { ctx, grid, props };
}
const post = (ctx, body) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).text);

t('setup, insert, upsert by phone, export with key', () => {
  const { ctx, grid, props } = makeSheetEnv();
  ctx.setup();
  assert.ok(props.ADMIN_KEY && props.ADMIN_KEY.length >= 32);
  let r = post(ctx, { name: 'Ahmed Ali', phone: '0551234567', linkedin: 'https://www.linkedin.com/in/ahmed', consent: true, source: 'grp' });
  assert.deepStrictEqual(r, { ok: true, updated: false });
  r = post(ctx, { name: 'Ahmed A. Ali', phone: '+966551234567', linkedin: 'https://www.linkedin.com/in/ahmed-ali', consent: true });
  assert.deepStrictEqual(r, { ok: true, updated: true });
  post(ctx, { name: 'Sara', phone: '0912345678', cc: '249', linkedin: 'linkedin.com/in/sara', consent: true });
  assert.strictEqual(grid.length, 3);
  assert.strictEqual(grid[1][2], 'Ahmed A. Ali');
  assert.strictEqual(grid[1][4], 'https://www.linkedin.com/in/ahmed-ali/');
  assert.strictEqual(post(ctx, { name: 'X Y', phone: '0551234567', linkedin: 'https://lnkd.in/x', consent: true }).code, 'short');

  assert.strictEqual(JSON.parse(ctx.doGet({ parameter: { action: 'export', key: 'wrong' } }).text).code, 'auth');
  const j = JSON.parse(ctx.doGet({ parameter: { action: 'export', format: 'json', key: props.ADMIN_KEY } }).text);
  assert.strictEqual(j.count, 2);
  assert.strictEqual(j.rows[1].phone, '+249912345678');
  const csv = ctx.doGet({ parameter: { action: 'export', format: 'csv', key: props.ADMIN_KEY } });
  assert.strictEqual(csv.mime, 'csv');
  assert.ok(csv.text.includes('Sara,+249912345678,https://www.linkedin.com/in/sara/'));
});

t('no setup run needed: first post works, key menu creates the key', () => {
  const { ctx, grid, props } = makeSheetEnv();
  assert.strictEqual(post(ctx, { name: 'Ahmed Ali', phone: '0551234567', linkedin: 'linkedin.com/in/ahmed', consent: true }).ok, true);
  assert.strictEqual(grid[0][0], 'submitted_at');
  assert.strictEqual(JSON.parse(ctx.doGet({ parameter: { action: 'export', key: '' } }).text).code, 'auth');
  ctx.showAdminKey();
  assert.ok(props.ADMIN_KEY && ctx.alerts[0].includes(props.ADMIN_KEY));
  assert.strictEqual(JSON.parse(ctx.doGet({ parameter: { action: 'export', format: 'json', key: props.ADMIN_KEY } }).text).count, 1);
});
t('ONE-FILE.gs is up to date (npm run build:gs)', () => {
  const r = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.ok(r('apps-script/ONE-FILE.gs').endsWith(r('apps-script/Code.gs') + '\n' + r('apps-script/Normalize.gs')));
});

console.log(`\n${n} unit tests passed`);
