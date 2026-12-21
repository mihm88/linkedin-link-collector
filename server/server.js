#!/usr/bin/env node
/*
 * LinkedIn link collector — zero-dependency Node.js server (Node 18+).
 *
 *   node server/server.js
 *
 * Saves every submission to data/submissions.json AND data/submissions.csv.
 * Environment variables (or a .env file next to this script):
 *   PORT                    default 3000
 *   ADMIN_KEY               required for /admin exports (a long random string)
 *   BASE_URL                public address, e.g. https://links.example.com (needed for LinkedIn sign-in)
 *   LINKEDIN_CLIENT_ID      optional: turns on "Sign in with LinkedIn" (OpenID Connect)
 *   LINKEDIN_CLIENT_SECRET  optional
 *   DEFAULT_COUNTRY         default 966
 *   DATA_DIR                default ../data
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..');
loadDotEnv(path.join(__dirname, '.env'));

const LC = require(path.join(ROOT, 'public', 'lib', 'normalize.js'));
const PORT = Number(process.env.PORT || 3000);
const PUBLIC = path.join(ROOT, 'public');
const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const JSON_FILE = path.join(DATA_DIR, 'submissions.json');
const CSV_FILE = path.join(DATA_DIR, 'submissions.csv');
const ADMIN_KEY = process.env.ADMIN_KEY || '';
const DEFAULT_CC = process.env.DEFAULT_COUNTRY || '966';
const BASE_URL = (process.env.BASE_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
const LI_ID = process.env.LINKEDIN_CLIENT_ID || '';
const LI_SECRET = process.env.LINKEDIN_CLIENT_SECRET || '';
const OIDC = Boolean(LI_ID && LI_SECRET);
const REDIRECT_URI = BASE_URL + '/auth/linkedin/callback';

fs.mkdirSync(DATA_DIR, { recursive: true });

function loadDotEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

// ---------- storage ----------
let rows = [];
try { rows = JSON.parse(fs.readFileSync(JSON_FILE, 'utf8')); if (!Array.isArray(rows)) rows = []; } catch { rows = []; }
let writing = Promise.resolve();

function persist() {
  // Writes are chained so two submissions never interleave; each file is replaced atomically.
  writing = writing.then(async () => {
    const snapshot = rows.slice();
    for (const [file, text] of [[JSON_FILE, JSON.stringify(snapshot, null, 2)], [CSV_FILE, LC.toCSV(snapshot)]]) {
      const tmp = file + '.tmp';
      await fs.promises.writeFile(tmp, text, 'utf8');
      await fs.promises.rename(tmp, file);
    }
  }).catch(err => console.error('save failed:', err));
  return writing;
}

function upsert(rec) {
  const now = new Date().toISOString();
  const i = rows.findIndex(r => r.phone === rec.phone);
  if (i >= 0) {
    rows[i] = Object.assign({}, rows[i], rec, { submitted_at: rows[i].submitted_at, updated_at: now });
    return { updated: true };
  }
  rows.push(Object.assign({ submitted_at: now, updated_at: now }, rec));
  return { updated: false };
}

// ---------- sessions (LinkedIn sign-in) ----------
const sessions = new Map(); // sid -> {state, profile, exp}
const SESSION_MS = 60 * 60 * 1000;
function cookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function session(req, res, create) {
  const sid = cookies(req).lc_sid;
  let s = sid && sessions.get(sid);
  if (s && s.exp < Date.now()) { sessions.delete(sid); s = null; }
  if (!s && create) {
    const id = crypto.randomBytes(24).toString('base64url');
    s = { id, exp: Date.now() + SESSION_MS };
    sessions.set(id, s);
    const secure = BASE_URL.startsWith('https:') ? '; Secure' : '';
    res.setHeader('Set-Cookie', `lc_sid=${id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MS / 1000}${secure}`);
  }
  return s || null;
}
setInterval(() => { const now = Date.now(); for (const [k, s] of sessions) if (s.exp < now) sessions.delete(k); }, 10 * 60 * 1000).unref();

// ---------- simple rate limit: 20 submissions / 10 min per IP ----------
const hits = new Map();
function limited(ip) {
  const now = Date.now(), win = 10 * 60 * 1000;
  const list = (hits.get(ip) || []).filter(t => now - t < win);
  list.push(now); hits.set(ip, list);
  return list.length > 20;
}

// ---------- helpers ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; form-action 'self'"
};

function send(res, status, body, type, extra) {
  res.writeHead(status, Object.assign({ 'Content-Type': type || 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, SEC_HEADERS, extra || {}));
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function readBody(req, limit = 16 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function isAdmin(req, url) {
  if (!ADMIN_KEY) return false;
  const given = String(req.headers['x-admin-key'] || url.searchParams.get('key') || '');
  const a = Buffer.from(given), b = Buffer.from(ADMIN_KEY);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function serveStatic(res, pathname) {
  if (pathname === '/') pathname = '/index.html';
  if (pathname === '/admin') pathname = '/admin.html';
  const file = path.normalize(path.join(PUBLIC, decodeURIComponent(pathname)));
  if (!file.startsWith(PUBLIC + path.sep)) return send(res, 403, { ok: false });
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'Not found', 'text/plain; charset=utf-8');
    send(res, 200, buf, MIME[path.extname(file)] || 'application/octet-stream', { 'Cache-Control': 'no-cache' });
  });
}

// ---------- routes ----------
async function handle(req, res) {
  const url = new URL(req.url, BASE_URL);
  const p = url.pathname;
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();

  if (p === '/api/config' && req.method === 'GET') return send(res, 200, { oidc: OIDC });

  if (p === '/api/me' && req.method === 'GET') {
    const s = session(req, res, false);
    return send(res, 200, s && s.profile ? Object.assign({ verified: true }, { name: s.profile.name, email: s.profile.email }) : { verified: false });
  }

  if (p === '/api/submit' && req.method === 'POST') {
    if (limited(ip)) return send(res, 429, { ok: false, code: 'server' });
    let body;
    try { body = JSON.parse(await readBody(req)); } catch { return send(res, 400, { ok: false, code: 'server' }); }
    const v = LC.validateSubmission(body, DEFAULT_CC);
    if (!v.ok) return send(res, 400, { ok: false, code: v.code, field: v.field });
    const s = session(req, res, false);
    const rec = Object.assign({}, v.record, {
      verified_name: s && s.profile ? s.profile.name : '',
      verified_email: s && s.profile ? s.profile.email : '',
      linkedin_sub: s && s.profile ? s.profile.sub : ''
    });
    const r = upsert(rec);
    await persist();
    console.log(`${new Date().toISOString()} ${r.updated ? 'updated' : 'new'}: ${rec.name} ${rec.linkedin_url}`);
    return send(res, 200, { ok: true, updated: r.updated });
  }

  if (p === '/api/export' && req.method === 'GET') {
    if (!isAdmin(req, url)) return send(res, 401, { ok: false, code: 'auth' });
    const fmt = url.searchParams.get('format') || 'json';
    if (fmt === 'csv') return send(res, 200, LC.toCSV(rows), 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="linkedin-links.csv"' });
    return send(res, 200, { ok: true, count: rows.length, rows });
  }

  if (p === '/api/delete' && req.method === 'POST') {
    if (!isAdmin(req, url)) return send(res, 401, { ok: false, code: 'auth' });
    let body; try { body = JSON.parse(await readBody(req)); } catch { return send(res, 400, { ok: false }); }
    const before = rows.length;
    rows = rows.filter(r => r.phone !== body.phone);
    await persist();
    return send(res, 200, { ok: true, deleted: before - rows.length });
  }

  // ----- LinkedIn sign-in (OpenID Connect). LinkedIn returns name, email and photo — never the profile URL. -----
  if (p === '/auth/linkedin' && OIDC) {
    const s = session(req, res, true);
    s.state = crypto.randomBytes(16).toString('hex');
    const q = new URLSearchParams({ response_type: 'code', client_id: LI_ID, redirect_uri: REDIRECT_URI, state: s.state, scope: 'openid profile email' });
    res.writeHead(302, { Location: 'https://www.linkedin.com/oauth/v2/authorization?' + q });
    return res.end();
  }

  if (p === '/auth/linkedin/callback' && OIDC) {
    const s = session(req, res, false);
    const back = (qs) => { res.writeHead(302, { Location: '/' + qs }); res.end(); };
    if (!s || !s.state || url.searchParams.get('state') !== s.state) return back('?auth_error=state');
    s.state = null;
    if (url.searchParams.get('error')) return back('?auth_error=denied');
    try {
      const tok = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'authorization_code', code: url.searchParams.get('code') || '', redirect_uri: REDIRECT_URI, client_id: LI_ID, client_secret: LI_SECRET })
      }).then(r => r.json());
      if (!tok.access_token) throw new Error('no token');
      const info = await fetch('https://api.linkedin.com/v2/userinfo', { headers: { Authorization: 'Bearer ' + tok.access_token } }).then(r => r.json());
      s.profile = { sub: info.sub || '', name: info.name || [info.given_name, info.family_name].filter(Boolean).join(' '), email: info.email || '', picture: info.picture || '' };
      return back('?verified=1');
    } catch (e) {
      console.error('LinkedIn sign-in failed:', e.message);
      return back('?auth_error=token');
    }
  }

  if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(res, p);
  return send(res, 405, { ok: false });
}

const server = http.createServer((req, res) => {
  handle(req, res).catch(err => { console.error(err); if (!res.headersSent) send(res, 500, { ok: false, code: 'server' }); });
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Form:   ${BASE_URL}/`);
    console.log(`Admin:  ${BASE_URL}/admin   (${ADMIN_KEY ? 'ADMIN_KEY set' : 'set ADMIN_KEY to enable exports'})`);
    console.log(`Data:   ${JSON_FILE}\n        ${CSV_FILE}`);
    console.log(`LinkedIn sign-in: ${OIDC ? 'ON  (redirect URI: ' + REDIRECT_URI + ')' : 'off'}`);
  });
}
module.exports = { server, upsert, persist };
