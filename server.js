'use strict';
/* Relevancy Academy: website + CMS. Zero dependencies, Node 18+.
   Start with:  node server.js   (PORT, DATA_DIR, ADMIN_USER, ADMIN_PASSWORD are optional environment variables) */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const store = require('./lib/store');
const createRenderer = require('./lib/render');
const createChat = require('./lib/chat');
const ai = require('./lib/ai');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const ADMIN_DIR = path.join(__dirname, 'admin');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8' };
const EDITABLE = ['settings', 'pages', 'courses', 'trainers', 'clients', 'settings_ar', 'pages_ar', 'courses_ar', 'trainers_ar', 'strings'];
const OBJECTS = ['settings', 'pages', 'settings_ar', 'pages_ar', 'courses_ar', 'trainers_ar', 'strings'];
const LEGACY = { '/index.html': '/', '/courses.html': '/courses', '/about.html': '/about', '/trainers.html': '/trainers', '/clients.html': '/clients', '/training-calendar.html': '/training-calendar', '/register.html': '/register', '/contact.html': '/contact' };

let R, chat;
const sessions = new Map();          // sid -> { user, csrf, expires }
const hits = new Map();              // rate limiting: key -> [timestamps]
let setupCode = null;

/* ---------- helpers ---------- */
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const rand = (n = 24) => crypto.randomBytes(n).toString('hex');
const ip = (req) => String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
const slugify = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
function limited(key, max, windowMs) {
  const now = Date.now(), list = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (list.length >= max) { hits.set(key, list); return true; }
  list.push(now); hits.set(key, list); return false;
}
const SECURITY = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()' };
function send(res, status, body, headers = {}) {
  let buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body));
  const req = res._req, type = headers['Content-Type'] || '';
  const extra = {};
  if (req && req.headers['x-forwarded-proto'] === 'https') extra['Strict-Transport-Security'] = 'max-age=31536000';
  if (req && buf.length > 1024 && /\bgzip\b/.test(req.headers['accept-encoding'] || '') && /^(text\/|application\/(json|xml)|image\/svg)/.test(type)) {
    buf = zlib.gzipSync(buf); extra['Content-Encoding'] = 'gzip'; extra.Vary = 'Accept-Encoding';
  }
  res.writeHead(status, Object.assign({ 'Content-Length': buf.length }, SECURITY, extra, headers));
  if (req && req.method === 'HEAD') res.end(); else res.end(buf);
}
const html = (res, status, body, extra) => send(res, status, body, Object.assign({ 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' }, extra));
const json = (res, status, obj) => send(res, status, JSON.stringify(obj), { 'Content-Type': MIME['.json'], 'Cache-Control': 'no-store' });
const redirect = (res, to, status = 302) => send(res, status, '', { Location: to });
function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(Object.assign(new Error('Body too large'), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJson(req, limit = 4 * 1024 * 1024) {
  const buf = await readBody(req, limit);
  try { return JSON.parse(buf.toString('utf8') || '{}'); } catch (e) { throw Object.assign(new Error('Invalid JSON'), { status: 400 }); }
}
function cookies(req) {
  const out = {};
  String(req.headers.cookie || '').split(';').forEach((p) => { const i = p.indexOf('='); if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); });
  return out;
}
function session(req) {
  const sid = cookies(req).sid, s = sid && sessions.get(sid);
  if (!s) return null;
  if (s.expires < Date.now()) { sessions.delete(sid); return null; }
  return s;
}
function hashPassword(password, salt = rand(16)) {
  return { salt, hash: crypto.scryptSync(String(password), salt, 64).toString('hex') };
}
function checkPassword(user, password) {
  const h = crypto.scryptSync(String(password), user.salt, 64);
  const stored = Buffer.from(user.hash, 'hex');
  return stored.length === h.length && crypto.timingSafeEqual(stored, h);
}
function startSession(req, res, username) {
  const sid = rand(32), secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  sessions.set(sid, { user: username, csrf: rand(24), expires: Date.now() + 12 * 3600 * 1000 });
  res.setHeader('Set-Cookie', `sid=${sid}; HttpOnly; Path=/; SameSite=Lax; Max-Age=43200${secure}`);
}
function serveFile(res, root, rel, cache) {
  const file = path.normalize(path.join(root, rel));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return false;
  send(res, 200, fs.readFileSync(file), { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': cache });
  return true;
}
function imageType(buf) {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return '.png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return '.jpg';
  if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return '.webp';
  if (buf.slice(0, 3).toString() === 'GIF') return '.gif';
  if (buf.slice(4, 8).toString() === 'ftyp' && /avif|avis/.test(buf.slice(8, 12).toString())) return '.avif';
  return null;
}

/* ---------- login and setup pages ---------- */
function authPage(title, inner, error) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>${esc(title)}</title><link rel="stylesheet" href="/admin/assets/admin.css"></head>
<body class="auth"><main class="auth-card"><img src="/assets/img/relevancy-logo.png" alt="Relevancy" width="180"><h1>${esc(title)}</h1>${error ? `<p class="alert">${esc(error)}</p>` : ''}${inner}</main></body></html>`;
}
const loginPage = (error) => authPage('Sign in to the CMS', `<form method="post" action="/admin/login"><label>Username<input name="username" autocomplete="username" required autofocus></label><label>Password<input type="password" name="password" autocomplete="current-password" required></label><button type="submit">Sign in</button></form>`, error);
const setupPage = (error) => authPage('Create the admin account', `<p class="hint">First run. Enter the setup code printed in the server console, then choose your sign-in details.</p><form method="post" action="/admin/setup"><label>Setup code<input name="code" autocomplete="off" required autofocus></label><label>Username<input name="username" autocomplete="username" required minlength="3"></label><label>Password (10 characters or more)<input type="password" name="password" autocomplete="new-password" required minlength="10"></label><button type="submit">Create account</button></form>`, error);
async function readForm(req) {
  const buf = await readBody(req, 20000);
  return Object.fromEntries(new URLSearchParams(buf.toString('utf8')));
}

/* ---------- validation of editable content ---------- */
function clean(name, value) {
  if (OBJECTS.includes(name)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Object.assign(new Error('Expected an object'), { status: 400 });
    if (name === 'settings') {
      value.baseUrl = String(value.baseUrl || '').trim().replace(/\/+$/, '');
      if (!/^https?:\/\/[^\s/]+/.test(value.baseUrl)) throw Object.assign(new Error('Site address must start with http:// or https://'), { status: 400 });
      if (value.webhookUrl && !/^https?:\/\//.test(value.webhookUrl)) throw Object.assign(new Error('Webhook address must start with http:// or https://'), { status: 400 });
    }
    return value;
  }
  if (!Array.isArray(value)) throw Object.assign(new Error('Expected a list'), { status: 400 });
  if (name === 'courses' || name === 'trainers') {
    const seen = new Set();
    value.forEach((item) => {
      if (!item || typeof item !== 'object') throw Object.assign(new Error('Invalid item'), { status: 400 });
      item.name = String(item.name || '').trim();
      if (!item.name) throw Object.assign(new Error('Every ' + name.slice(0, -1) + ' needs a name'), { status: 400 });
      item.slug = slugify(item.slug || item.name);
      if (!item.slug) throw Object.assign(new Error('"' + item.name + '" needs a URL slug in Latin letters'), { status: 400 });
      if (seen.has(item.slug)) throw Object.assign(new Error('Two items share the URL slug "' + item.slug + '"'), { status: 400 });
      seen.add(item.slug);
    });
  }
  return value;
}

/* ---------- admin API ---------- */
async function adminApi(req, res, url, s) {
  const p = url.pathname.replace('/admin/api', ''), m = req.method;
  if (m !== 'GET' && req.headers['x-csrf-token'] !== s.csrf) return json(res, 403, { error: 'Your session expired. Reload the page and sign in again.' });

  if (p === '/state' && m === 'GET') {
    const leads = store.get('leads');
    return json(res, 200, { user: s.user, csrf: s.csrf, host: req.headers.host, storage: store.backend.name, chatAI: ai.enabled() ? ai.model() : '', updatedAt: store.get('meta').updatedAt, settings: store.get('settings'), pages: store.get('pages'), courses: store.get('courses'),
      trainers: store.get('trainers'), clients: store.get('clients'), settings_ar: store.get('settings_ar'), pages_ar: store.get('pages_ar'), courses_ar: store.get('courses_ar'), trainers_ar: store.get('trainers_ar'), strings: store.get('strings'),
      media: store.get('media'), seo: R.index('en').concat(R.index('ar')), words_ar: Object.fromEntries(Object.entries(store.get('courses_ar')).map(([k, c]) => [k, R.wordCount(c.sections)])), words: Object.fromEntries(store.get('courses').map((c) => [c.slug, R.wordCount(c.sections)])),
      leadStats: { total: leads.length, fresh: leads.filter((l) => l.status === 'new').length } });
  }
  const col = p.slice(1);
  if (EDITABLE.includes(col) && m === 'PUT') {
    await store.set(col, clean(col, await readJson(req)));
    return json(res, 200, { ok: true, seo: R.index('en').concat(R.index('ar')), updatedAt: store.get('meta').updatedAt, words: Object.fromEntries(store.get('courses').map((c) => [c.slug, R.wordCount(c.sections)])), value: store.get(col) });
  }
  if (p === '/leads' && m === 'GET') return json(res, 200, { leads: store.get('leads') });
  if (p === '/leads.csv' && m === 'GET') {
    const leads = store.get('leads'), keys = [];
    leads.forEach((l) => Object.keys(l.fields || {}).forEach((k) => { if (!keys.includes(k)) keys.push(k); }));
    const q = (v) => { let t = String(v == null ? '' : v); if (/^[=+\-@]/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    const rows = [['received', 'type', 'status', 'language', 'page'].concat(keys, ['admin_notes']).map(q).join(',')]
      .concat(leads.map((l) => [l.createdAt, l.type, l.status, l.lang || 'en', l.page].concat(keys.map((k) => (l.fields || {})[k]), [l.notes]).map(q).join(',')));
    return send(res, 200, '﻿' + rows.join('\r\n'), { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="relevancy-academy-leads.csv"', 'Cache-Control': 'no-store' });
  }
  const lead = p.match(/^\/leads\/([a-f0-9]+)$/);
  if (lead && (m === 'PATCH' || m === 'DELETE')) {
    let leads = store.get('leads');
    const item = leads.find((l) => l.id === lead[1]);
    if (!item) return json(res, 404, { error: 'This lead no longer exists.' });
    if (m === 'DELETE') leads = leads.filter((l) => l.id !== lead[1]);
    else { const b = await readJson(req); if (['new', 'contacted', 'enrolled', 'closed'].includes(b.status)) item.status = b.status; if (typeof b.notes === 'string') item.notes = b.notes.slice(0, 5000); }
    await store.set('leads', leads);
    return json(res, 200, { ok: true, leads });
  }
  if (p === '/upload' && m === 'POST') {
    const buf = await readBody(req, 8 * 1024 * 1024), ext = imageType(buf);
    if (!ext) return json(res, 400, { error: 'This file is not a PNG, JPG, WebP, GIF or AVIF image.' });
    const base = slugify(path.basename(String(url.searchParams.get('name') || 'image')).replace(/\.[a-z0-9]+$/i, '')) || 'image';
    const name = base + '-' + rand(4) + ext;
    await store.putBlob(name, buf);
    const media = store.get('media').concat([{ name, url: '/uploads/' + name, size: buf.length, at: new Date().toISOString() }]);
    await store.set('media', media);
    return json(res, 200, { ok: true, url: '/uploads/' + name, media });
  }
  const med = p.match(/^\/media\/([a-z0-9.-]+)$/);
  if (med && m === 'DELETE') {
    await store.delBlob(med[1]);
    const media = store.get('media').filter((x) => x.name !== med[1]);
    await store.set('media', media);
    return json(res, 200, { ok: true, media });
  }
  if (p === '/backup' && m === 'GET') {
    const out = { exportedAt: new Date().toISOString() };
    EDITABLE.concat(['leads', 'media']).forEach((k) => { out[k] = store.get(k); });
    return send(res, 200, JSON.stringify(out, null, 1), { 'Content-Type': MIME['.json'], 'Content-Disposition': 'attachment; filename="relevancy-academy-backup.json"', 'Cache-Control': 'no-store' });
  }
  if (p === '/restore' && m === 'POST') {
    const b = await readJson(req, 30 * 1024 * 1024);
    for (const k of EDITABLE) if (b[k] !== undefined) await store.set(k, clean(k, b[k]));
    if (Array.isArray(b.leads)) await store.set('leads', b.leads);
    return json(res, 200, { ok: true });
  }
  if (p === '/password' && m === 'POST') {
    const b = await readJson(req), users = store.get('users'), u = users.find((x) => x.username === s.user);
    if (!u || !checkPassword(u, b.current)) return json(res, 400, { error: 'The current password is not correct.' });
    if (String(b.next || '').length < 10) return json(res, 400, { error: 'The new password needs 10 characters or more.' });
    Object.assign(u, hashPassword(b.next));
    await store.set('users', users);
    return json(res, 200, { ok: true });
  }
  return json(res, 404, { error: 'Unknown request.' });
}

/* ---------- public lead capture ---------- */
async function createLead(req, res) {
  if (limited('lead:' + ip(req), 8, 3600 * 1000) || limited('lead:all', 400, 3600 * 1000)) return json(res, 429, { error: 'Too many requests. Try again later.' });
  const b = await readJson(req, 40000);
  if (b.website) return json(res, 200, { ok: true });           // honeypot: bots fill this hidden field
  const fields = {};
  Object.keys(b).slice(0, 30).forEach((k) => { if (!k.startsWith('_') && k !== 'website' && k !== 'constructor' && k !== 'prototype' && typeof b[k] === 'string' && b[k].trim()) fields[String(k).slice(0, 40)] = b[k].trim().slice(0, 3000); });
  if (!fields.name || !(fields.email || fields.phone)) return json(res, 400, { error: 'Name and a contact detail are required.' });
  if (fields.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email)) return json(res, 400, { error: 'The email address is not valid.' });
  const lead = { id: rand(8), type: b._type === 'contact' ? 'contact' : 'register', status: 'new', createdAt: new Date().toISOString(), lang: b._lang === 'ar' ? 'ar' : 'en', page: String(b._page || '').slice(0, 200), fields, notes: '' };
  await store.set('leads', [lead].concat(store.get('leads')));
  const hook = store.get('settings').webhookUrl;
  if (hook) fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(lead) }).catch((e) => console.error('Lead webhook failed:', e.message));
  return json(res, 200, { ok: true });
}

/* ---------- router ---------- */
async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  let p;
  try { p = decodeURIComponent(url.pathname); } catch (e) { return send(res, 400, 'Bad request'); }
  const m = req.method;

  if (p.startsWith('/assets/')) return serveFile(res, PUBLIC_DIR, p, 'public, max-age=3600') || html(res, 404, R.notFound());
  if (p.startsWith('/uploads/')) {
    const name = p.slice(9);
    if (!/^[a-z0-9.-]+$/.test(name)) return html(res, 404, R.notFound());
    const buf = await store.getBlob(name);
    return buf ? send(res, 200, buf, { 'Content-Type': MIME[path.extname(name)] || 'application/octet-stream', 'Cache-Control': 'public, max-age=31536000, immutable' }) : html(res, 404, R.notFound());
  }
  if (p === '/api/leads' && m === 'POST') return createLead(req, res);
  if (p === '/api/chat' && m === 'POST') {
    if (store.get('settings').chatEnabled === false) return json(res, 404, { error: 'Not found' });
    if (limited('chat:' + ip(req), 40, 600000) || limited('chat:all', 3000, 600000)) return json(res, 429, { error: 'Too many requests. Try again later.' });
    const b = await readJson(req, 12000);
    const input = { q: typeof b.q === 'string' ? b.q.slice(0, 400) : '', lang: b.lang === 'ar' ? 'ar' : 'en', path: typeof b.path === 'string' ? b.path.slice(0, 200) : '', stamp: store.get('meta').updatedAt };
    const basic = chat.reply(input);
    // AI mode: Claude answers from the matching passages of the site; any failure falls back to the site search
    if (ai.enabled() && store.get('settings').chatAI !== false && input.q.trim() && !limited('chat-ai:' + ip(req), 20, 600000)) {
      const history = (Array.isArray(b.history) ? b.history : []).slice(-6).filter((x) => x && (x.role === 'user' || x.role === 'assistant') && typeof x.text === 'string' && x.text.trim()).map((x) => ({ role: x.role, text: x.text.slice(0, 700) }));
      const ctx = chat.reply(Object.assign({ context: true }, input));
      const text = ctx && await ai.answer({ ctx, lang: input.lang, question: input.q, history, extra: String(ctx.extra || '').slice(0, 1500) });
      if (text) return json(res, 200, { text, links: ctx.links, chips: ctx.chips, ai: true });
    }
    return json(res, 200, basic);
  }

  if (p === '/admin' || p.startsWith('/admin/')) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; form-action 'self'; frame-ancestors 'self'; base-uri 'none'; object-src 'none'");
    if (p.startsWith('/admin/assets/')) return serveFile(res, ADMIN_DIR, p.replace('/admin/assets', ''), 'no-cache') || send(res, 404, 'Not found');
    const noUsers = store.get('users').length === 0, s = session(req);
    if (p === '/admin/setup' && m === 'POST') {
      if (!noUsers) return redirect(res, '/admin');
      if (limited('setup:' + ip(req), 10, 900000) || limited('setup:all', 30, 900000)) return html(res, 429, setupPage('Too many attempts. Wait 15 minutes.'));
      const f = await readForm(req);
      if (!setupCode || f.code !== setupCode) return html(res, 400, setupPage('The setup code is not correct. Check the server console.'));
      if (!/^[A-Za-z0-9._-]{3,40}$/.test(f.username || '') || String(f.password || '').length < 10) return html(res, 400, setupPage('Use a username of 3 or more letters or numbers and a password of 10 or more characters.'));
      await store.set('users', [Object.assign({ username: f.username, createdAt: new Date().toISOString() }, hashPassword(f.password))]);
      setupCode = null; startSession(req, res, f.username);
      return redirect(res, '/admin');
    }
    if (p === '/admin/login' && m === 'POST') {
      if (limited('login:' + ip(req), 6, 900000)) return html(res, 429, loginPage('Too many attempts. Wait 15 minutes and try again.'));
      const f = await readForm(req), u = store.get('users').find((x) => x.username === f.username);
      // the per-account limit holds even when an attacker rotates addresses
      if (limited('login-user:' + String(f.username || '').toLowerCase().slice(0, 60), 12, 900000)) return html(res, 429, loginPage('Too many attempts for this account. Wait 15 minutes and try again.'));
      const ok = u ? checkPassword(u, f.password) : (crypto.scryptSync(String(f.password || ''), 'no-such-user-salt', 64), false);
      if (!ok) return html(res, 401, loginPage('The username or password is not correct.'));
      hits.delete('login:' + ip(req)); hits.delete('login-user:' + u.username.toLowerCase()); startSession(req, res, u.username);
      return redirect(res, '/admin');
    }
    if (p === '/admin/logout' && m === 'POST') {
      const sid = cookies(req).sid; if (sid) sessions.delete(sid);
      res.setHeader('Set-Cookie', 'sid=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
      return redirect(res, '/admin');
    }
    if (p.startsWith('/admin/api/')) return s ? adminApi(req, res, url, s) : json(res, 401, { error: 'Sign in again to continue.' });
    if (noUsers) return html(res, 200, setupPage());
    if (!s) return html(res, 200, loginPage());
    return html(res, 200, fs.readFileSync(path.join(ADMIN_DIR, 'index.html')));
  }

  if (m !== 'GET' && m !== 'HEAD') return send(res, 405, 'Method not allowed');
  let lang = 'en';
  if (p.length > 1 && p.endsWith('/')) return redirect(res, p.replace(/\/+$/, ''), 301);
  if (p === '/ar' || p.startsWith('/ar/')) { lang = 'ar'; p = p.slice(3) || '/'; }
  const pre = lang === 'ar' ? '/ar' : '';
  if (LEGACY[p]) return redirect(res, (pre + LEGACY[p]).replace(/\/$/, '') || '/', 301);
  const legacy = p.match(/^\/(courses|trainers)\/([a-z0-9-]+)\.html$/);
  if (legacy) return redirect(res, pre + '/' + legacy[1] + '/' + legacy[2], 301);
  if (p.length > 1 && p.endsWith('/')) return redirect(res, p.replace(/\/+$/, ''), 301);

  if (p === '/sitemap.xml') return send(res, 200, R.sitemap(), { 'Content-Type': MIME['.xml'], 'Cache-Control': 'no-cache' });
  if (p === '/robots.txt') return send(res, 200, R.robots(), { 'Content-Type': MIME['.txt'], 'Cache-Control': 'no-cache' });
  if (p === '/llms.txt') return send(res, 200, R.llms(), { 'Content-Type': MIME['.txt'], 'Cache-Control': 'no-cache' });
  if (p === '/favicon.ico') return redirect(res, '/assets/img/favicon.svg', 301);

  const simple = { '/': R.home, '/courses': R.courses, '/about': R.about, '/trainers': R.trainers, '/clients': R.clients, '/training-calendar': R.calendar, '/register': R.register, '/contact': R.contact, '/privacy': R.privacy };
  if (simple[p]) return html(res, 200, simple[p](lang));
  const one = p.match(/^\/(courses|trainers)\/([a-z0-9-]+)$/);
  const page = one ? (one[1] === 'courses' ? R.course(one[2], lang) : R.trainer(one[2], lang)) : null;
  return page ? html(res, 200, page) : html(res, 404, R.notFound(lang));
}

async function main() {
  await store.init();
  R = createRenderer(store);
  chat = createChat(R);
  if (store.get('users').length === 0) {
    if (process.env.ADMIN_USER && String(process.env.ADMIN_PASSWORD || '').length >= 10) {
      await store.set('users', [Object.assign({ username: process.env.ADMIN_USER, createdAt: new Date().toISOString() }, hashPassword(process.env.ADMIN_PASSWORD))]);
      console.log('Admin account created from ADMIN_USER / ADMIN_PASSWORD.');
    } else {
      setupCode = rand(8);
      console.log('\n  First run: open /admin and enter this setup code to create the admin account:  ' + setupCode + '\n');
    }
  }
  const server = http.createServer((req, res) => {
    res._req = req;
    handle(req, res).catch((err) => {
      if (!err.status) console.error(err);
      if (!res.headersSent) json(res, err.status || 500, { error: err.status ? err.message : 'Something went wrong on the server.' });
    });
  });
  // forget expired sessions and old rate-limit entries
  setInterval(() => {
    const now = Date.now();
    sessions.forEach((v, k) => { if (v.expires < now) sessions.delete(k); });
    hits.forEach((v, k) => { if (!v.length || now - v[v.length - 1] > 3600 * 1000) hits.delete(k); });
  }, 10 * 60 * 1000).unref();
  process.on('unhandledRejection', (err) => console.error('Unhandled error:', err));
  server.listen(PORT, '0.0.0.0', () => console.log(`Relevancy Academy is running on port ${PORT} (storage: ${store.backend.name})`));
  return server;
}
module.exports = main();
