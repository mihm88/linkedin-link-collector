'use strict';
// End-to-end: starts server.js, fills the form in Chromium (Playwright), checks the CSV/JSON files and the admin page.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const PORT = 3900 + Math.floor(Math.random() * 90);
const DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'lc-data-'));
const KEY = 'test-admin-key-123456';
const BASE = `http://localhost:${PORT}`;
const SHOTS = process.env.SHOTS_DIR || '';

// The tests use the local server, never the real Google Sheet in config.js
const CONFIG_JS = fs.readFileSync(path.join(__dirname, '../public/config.js'), 'utf8').replace(/endpoint:\s*"[^"]*"/, 'endpoint: ""');
async function localConfig(c) {
  await c.route('**/config.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: CONFIG_JS }));
  await c.route(/script\.google\.com/, r => r.abort());
  return c;
}

(async () => {
  const srv = spawn(process.execPath, [path.join(__dirname, '../server/server.js')], {
    env: Object.assign({}, process.env, { PORT: String(PORT), DATA_DIR: DATA, ADMIN_KEY: KEY, BASE_URL: BASE }), stdio: ['ignore', 'pipe', 'inherit']
  });
  await new Promise(r => srv.stdout.once('data', r));
  const browser = await chromium.launch();
  try {
    const ctx = await localConfig(await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1 }));
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
    await ctx.route(/linkedin\.com/, r => r.fulfill({ status: 200, body: 'linkedin stub' }));
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));

    // Personalised link pre-fills name and phone
    await page.goto(`${BASE}/?n=${encodeURIComponent('محمد أحمد')}&p=0551234567&src=whatsapp`);
    assert.strictEqual(await page.inputValue('#name'), 'محمد أحمد');
    assert.ok((await page.textContent('#consentText')).includes('نادي المحترفين السودانيين'));
    assert.strictEqual(await page.textContent('#eventDate'), 'الخميس 24الجمعة 25 ديسمبر 2026');
    assert.ok(await page.evaluate(() => [...document.images].every(i => i.complete && i.naturalWidth > 0)), 'logos load');
    assert.strictEqual(await page.inputValue('#phone'), '0551234567');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'page wider than screen');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'form-ar.png'), fullPage: true });

    // Sending without the link shows an error
    await page.click('#submit');
    assert.ok((await page.textContent('#m2')).length > 0, 'expected LinkedIn error');

    // "Open my profile" → visitor copies the link there → comes back → page reads clipboard on its own
    const [tab] = await Promise.all([ctx.waitForEvent('page'), page.click('#open')]);
    await page.evaluate(() => navigator.clipboard.writeText('Check out my profile https://sa.linkedin.com/in/Mohammed-Ahmed-99?utm_source=share&utm_medium=android_app'));
    await tab.close();
    await page.bringToFront();
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.waitForSelector('#chip.show', { timeout: 5000 });
    assert.strictEqual(await page.inputValue('#li'), 'https://www.linkedin.com/in/mohammed-ahmed-99/');

    await page.check('#consent');
    await page.click('#submit');
    await page.waitForSelector('#done.show', { timeout: 5000 });
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'done-ar.png') });

    // Files on disk
    const json = JSON.parse(fs.readFileSync(path.join(DATA, 'submissions.json'), 'utf8'));
    assert.strictEqual(json.length, 1);
    assert.strictEqual(json[0].phone, '+966551234567');
    assert.strictEqual(json[0].source, 'whatsapp');
    const csv = fs.readFileSync(path.join(DATA, 'submissions.csv'), 'utf8');
    assert.ok(csv.includes('محمد أحمد,+966551234567,https://www.linkedin.com/in/mohammed-ahmed-99/'));

    // Same phone again with a new link → updates, no duplicate; manual paste into the field also works
    const p2 = await ctx.newPage();
    await p2.goto(`${BASE}/?lang=en`);
    assert.strictEqual(await p2.textContent('h1'), 'Share your LinkedIn profile link');
    await p2.fill('#name', 'Mohammed Ahmed');
    await p2.fill('#phone', '+966 55 123 4567');
    await p2.fill('#li', 'https://www.linkedin.com/company/olive-arabia');
    await p2.check('#consent');
    await p2.click('#submit');
    assert.ok((await p2.textContent('#m2')).includes('company'));
    await p2.fill('#li', 'linkedin.com/in/mohammed-ahmed-2026');
    if (SHOTS) await p2.screenshot({ path: path.join(SHOTS, 'form-en.png'), fullPage: true });
    await p2.click('#submit');
    await p2.waitForSelector('#done.show');
    const json2 = JSON.parse(fs.readFileSync(path.join(DATA, 'submissions.json'), 'utf8'));
    assert.strictEqual(json2.length, 1);
    assert.strictEqual(json2[0].linkedin_url, 'https://www.linkedin.com/in/mohammed-ahmed-2026/');

    // API guards
    assert.strictEqual((await fetch(`${BASE}/api/export`)).status, 401);
    const bad = await fetch(`${BASE}/api/submit`, { method: 'POST', body: JSON.stringify({ name: 'x' }) });
    assert.strictEqual(bad.status, 400);
    assert.strictEqual((await fetch(`${BASE}/..%2fserver/server.js`)).status, 403);

    // Admin page
    const admCtx = await localConfig(await browser.newContext({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: SHOTS ? 2 : 1 }));
    const adm = await admCtx.newPage();
    adm.on('pageerror', e => errors.push('admin: ' + e.message));
    await adm.goto(`${BASE}/admin`);
    await adm.fill('#key', KEY);
    await adm.click('#load');
    await adm.waitForSelector('#rows a');
    assert.strictEqual(await adm.textContent('#sTotal'), '1');
    const [dl] = await Promise.all([adm.waitForEvent('download'), adm.click('#csv')]);
    const dlText = fs.readFileSync(await dl.path(), 'utf8');
    assert.ok(dlText.includes('mohammed-ahmed-2026'));
    assert.ok(await adm.$('#qr svg'), 'QR code drawn');
    await adm.fill('#list', 'Ahmed Ali, 0551112222\nسارة عمر، +249912345678');
    await adm.click('#build');
    const waLinks = await adm.$$eval('#inv a.btn', as => as.map(a => a.href));
    assert.strictEqual(waLinks.length, 2);
    assert.ok(waLinks[1].startsWith('https://wa.me/249912345678?text='));
    if (SHOTS) await adm.screenshot({ path: path.join(SHOTS, 'admin.png'), fullPage: true });

    // Phones: app-copy steps shown, browser fallback (intent: link on Android, long-press tip on iPhone)
    const { devices } = require('playwright');
    for (const dev of ['Pixel 7', 'iPhone 14']) {
      const mctx = await localConfig(await browser.newContext(Object.assign({}, devices[dev], SHOTS ? {} : { deviceScaleFactor: 1 })));
      const mp = await mctx.newPage();
      mp.on('pageerror', e => errors.push(dev + ': ' + e.message));
      await mp.goto(`${BASE}/`);
      assert.ok(await mp.isVisible('#howMobile'), dev + ' mobile steps');
      assert.ok(!(await mp.isVisible('#howDesktop')), dev + ' desktop steps hidden');
      assert.strictEqual(await mp.textContent('#open'), 'افتح LinkedIn وانسخ رابطي');
      assert.ok(await mp.evaluate(() => document.documentElement.scrollWidth <= innerWidth), dev + ' width');
      if (dev === 'Pixel 7') {
        assert.ok((await mp.getAttribute('#alt', 'href')).startsWith('intent://www.linkedin.com/in/me/#Intent;scheme=https;package=com.android.chrome;'));
        if (SHOTS) await (await mp.$('#n2')).evaluate(e => e.closest('section').scrollIntoView());
        if (SHOTS) await mp.screenshot({ path: path.join(SHOTS, 'android.png') });
      } else {
        assert.ok(!(await mp.isVisible('#alt')), 'no browser link on iPhone');
        assert.ok((await mp.textContent('#altTip')).includes('مطوّلًا'));
        if (SHOTS) await (await mp.$('#n2')).evaluate(e => e.closest('section').scrollIntoView());
        if (SHOTS) await mp.screenshot({ path: path.join(SHOTS, 'iphone.png') });
      }
      await mctx.close();
    }

    assert.deepStrictEqual(errors, []);
    console.log('e2e passed: form (AR/EN), auto clipboard read, upsert, CSV+JSON files, admin export, QR, WhatsApp invites, Android + iPhone layouts');
  } finally {
    await browser.close();
    srv.kill();
    fs.rmSync(DATA, { recursive: true, force: true });
  }
})().catch(e => { console.error(e); process.exit(1); });
