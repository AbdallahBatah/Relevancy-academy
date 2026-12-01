'use strict';
/* Storage layer. Two backends, chosen automatically:
   - Files in DATA_DIR (default ./data): use on any host with a persistent disk (VPS, Render disk, Railway volume).
   - Replit Key-Value database when REPLIT_DB_URL is available: use on Replit, where the deployment filesystem is not persistent.
   Everything is cached in memory; writes go to the cache first and are then persisted. */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SEED_DIR = path.join(ROOT, 'seed');
const CONTENT = ['settings', 'pages', 'courses', 'trainers', 'clients', 'settings_ar', 'pages_ar', 'courses_ar', 'trainers_ar', 'strings'];
const COLLECTIONS = CONTENT.concat(['leads', 'users', 'media', 'meta']);
const EMPTY = { settings: {}, pages: {}, courses: [], trainers: [], clients: [], settings_ar: {}, pages_ar: {}, courses_ar: {}, trainers_ar: {}, strings: { en: {}, ar: {} }, leads: [], users: [], media: [], meta: {} };

function replitUrl() {
  if (process.env.REPLIT_DB_URL) return process.env.REPLIT_DB_URL;
  try { return fs.readFileSync('/tmp/replitdb', 'utf8').trim() || null; } catch (e) { return null; }
}

class FileBackend {
  constructor(dir) {
    this.dir = dir; this.name = 'files';
    fs.mkdirSync(path.join(dir, 'uploads'), { recursive: true });
  }
  async get(name) {
    try { return JSON.parse(fs.readFileSync(path.join(this.dir, name + '.json'), 'utf8')); } catch (e) { return undefined; }
  }
  async set(name, value) {
    const file = path.join(this.dir, name + '.json');
    const tmp = file + '.' + process.pid + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(value, null, 1));
    fs.renameSync(tmp, file);
  }
  async putBlob(name, buf) { fs.writeFileSync(path.join(this.dir, 'uploads', name), buf); }
  async getBlob(name) {
    try { return fs.readFileSync(path.join(this.dir, 'uploads', name)); } catch (e) { return null; }
  }
  async delBlob(name) { try { fs.unlinkSync(path.join(this.dir, 'uploads', name)); } catch (e) {} }
}

class ReplitBackend {
  constructor(url) { this.url = url.replace(/\/$/, ''); this.name = 'replit-kv'; this.blobCache = new Map(); }
  async raw(key) {
    const r = await fetch(this.url + '/' + encodeURIComponent(key));
    if (r.status === 404) return undefined;
    if (!r.ok) throw new Error('Replit DB read failed: ' + r.status);
    return await r.text();
  }
  async put(key, value) {
    const r = await fetch(this.url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: encodeURIComponent(key) + '=' + encodeURIComponent(value) });
    if (!r.ok) throw new Error('Replit DB write failed: ' + r.status);
  }
  async get(name) {
    const t = await this.raw('cms:' + name);
    if (t === undefined || t === '') return undefined;
    try { return JSON.parse(t); } catch (e) { return undefined; }
  }
  async set(name, value) { await this.put('cms:' + name, JSON.stringify(value)); }
  async putBlob(name, buf) { await this.put('blob:' + name, buf.toString('base64')); this.blobCache.set(name, buf); }
  async getBlob(name) {
    if (this.blobCache.has(name)) return this.blobCache.get(name);
    const t = await this.raw('blob:' + name);
    if (!t) return null;
    const buf = Buffer.from(t, 'base64');
    if (this.blobCache.size > 200) this.blobCache.clear();
    this.blobCache.set(name, buf);
    return buf;
  }
  async delBlob(name) {
    this.blobCache.delete(name);
    await fetch(this.url + '/' + encodeURIComponent('blob:' + name), { method: 'DELETE' });
  }
}

const store = {
  backend: null,
  cache: {},
  async init() {
    const url = process.env.STORAGE === 'files' ? null : replitUrl();
    this.backend = url ? new ReplitBackend(url) : new FileBackend(process.env.DATA_DIR || path.join(ROOT, 'data'));
    for (const name of COLLECTIONS) {
      let v = await this.backend.get(name);
      if (v === undefined) {
        const seed = path.join(SEED_DIR, name + '.json');
        v = fs.existsSync(seed) ? JSON.parse(fs.readFileSync(seed, 'utf8')) : JSON.parse(JSON.stringify(EMPTY[name]));
        await this.backend.set(name, v);
      }
      if (name === 'pages' || name === 'pages_ar' || name === 'strings') {          // pages and interface texts added in a newer version get their starting content
        const seed = path.join(SEED_DIR, name + '.json'), fresh = fs.existsSync(seed) ? JSON.parse(fs.readFileSync(seed, 'utf8')) : {};
        let added = false;
        const fill = (target, source) => Object.keys(source).forEach((k) => { if (target[k] === undefined) { target[k] = source[k]; added = true; } });
        if (name === 'strings') ['en', 'ar'].forEach((lang) => { if (!v[lang]) v[lang] = {}; fill(v[lang], fresh[lang] || {}); });
        else fill(v, fresh);
        if (added) await this.backend.set(name, v);
      }
      if (name === 'settings' && /^https?:\/\/academy\.relevancy\.agency\/?$/.test(String(v.baseUrl || ''))) {   // the address used before launch becomes the live domain
        v.baseUrl = 'https://relevancy.academy';
        await this.backend.set(name, v);
      }
      this.cache[name] = v;
    }
    if (!this.cache.meta.updatedAt) await this.touch();
    return this;
  },
  get(name) { return this.cache[name]; },
  async set(name, value) {
    this.cache[name] = value;
    await this.backend.set(name, value);
    if (CONTENT.includes(name)) await this.touch();
  },
  async touch() {
    this.cache.meta = Object.assign({}, this.cache.meta, { updatedAt: new Date().toISOString() });
    await this.backend.set('meta', this.cache.meta);
  },
  putBlob(name, buf) { return this.backend.putBlob(name, buf); },
  getBlob(name) { return this.backend.getBlob(name); },
  delBlob(name) { return this.backend.delBlob(name); },
};

module.exports = store;
