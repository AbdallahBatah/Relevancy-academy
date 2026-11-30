'use strict';
/* Smoke test with no dependencies:  npm test
   Boots the app on a temporary data folder and checks the public pages, lead capture and admin protection. */
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'academy-'));
Object.assign(process.env, { DATA_DIR: dir, STORAGE: 'files', PORT: '3199', ADMIN_USER: 'tester', ADMIN_PASSWORD: 'smoke-test-password' });
const B = 'http://localhost:3199';
let passed = 0;
const ok = (name, cond) => { assert.ok(cond, name); passed++; console.log('ok  ' + name); };

require('../server.js').then(async (server) => {
  try {
    for (const p of ['/', '/courses', '/about', '/trainers', '/clients', '/training-calendar', '/register', '/contact', '/privacy', '/sitemap.xml', '/robots.txt', '/llms.txt']) {
      const r = await fetch(B + p); ok('GET ' + p + ' is 200', r.status === 200);
    }
    const home = await (await fetch(B + '/')).text();
    ok('home has one H1', (home.match(/<h1/g) || []).length === 1);
    ok('home has canonical and description', /rel="canonical"/.test(home) && /name="description"/.test(home));
    const sm = await (await fetch(B + '/sitemap.xml')).text();
    for (const loc of sm.match(/<loc>(.*?)<\/loc>/g).map((x) => new URL(x.slice(5, -6)).pathname)) ok('sitemap page ' + loc, (await fetch(B + loc)).status === 200);
    ok('unknown page is 404', (await fetch(B + '/no-such-page')).status === 404);
    ok('old .html address redirects', (await fetch(B + '/courses.html', { redirect: 'manual' })).status === 301);
    ok('path traversal blocked', (await fetch(B + '/assets/..%2f..%2fserver.js')).status !== 200 && (await fetch(B + '/assets/%2e%2e/%2e%2e/package.json')).status !== 200);
    ok('data folder not served', (await fetch(B + '/data/leads.json')).status === 404 && (await fetch(B + '/seed/settings.json')).status === 404);
    ok('malformed address handled', (await fetch(B + '/%E0%A4%A')).status === 400);
    const h = (await fetch(B + '/')).headers;
    ok('security headers set', h.get('x-content-type-options') === 'nosniff' && h.get('x-frame-options') === 'SAMEORIGIN');
    ok('text is compressed', (await fetch(B + '/', { headers: { 'Accept-Encoding': 'gzip' } })).headers.get('content-encoding') === 'gzip');
    const post = (body) => fetch(B + '/api/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    ok('lead accepted', (await post({ name: 'Smoke Test', email: 'smoke@example.com', course: 'AI for Business', _type: 'register' })).status === 200);
    ok('lead without contact rejected', (await post({ name: 'No Contact' })).status === 400);
    ok('lead with bad email rejected', (await post({ name: 'X', email: 'not-an-email' })).status === 400);
    ok('oversized lead rejected', (await post({ name: 'X', email: 'a@b.co', notes: 'x'.repeat(60000) }).catch(() => ({ status: 413 }))).status === 413);
    ok('admin API closed without sign-in', (await fetch(B + '/admin/api/leads')).status === 401 && (await fetch(B + '/admin/api/backup')).status === 401);
    ok('admin page shows sign-in', /Sign in/.test(await (await fetch(B + '/admin')).text()));
    const bad = await fetch(B + '/admin/login', { method: 'POST', body: new URLSearchParams({ username: 'tester', password: 'wrong' }), redirect: 'manual' });
    ok('wrong password rejected', bad.status === 401);
    const login = await fetch(B + '/admin/login', { method: 'POST', body: new URLSearchParams({ username: 'tester', password: 'smoke-test-password' }), redirect: 'manual' });
    const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
    ok('sign-in sets an HttpOnly session cookie', login.status === 302 && /HttpOnly/.test(login.headers.get('set-cookie')) && /SameSite=Lax/.test(login.headers.get('set-cookie')));
    const state = await (await fetch(B + '/admin/api/state', { headers: { cookie } })).json();
    ok('lead reached the admin panel', state.leadStats.total === 1);
    ok('write without CSRF token refused', (await fetch(B + '/admin/api/settings', { method: 'PUT', headers: { cookie, 'Content-Type': 'application/json' }, body: '{}' })).status === 403);
    const s2 = Object.assign({}, state.settings, { phone: '+962 6 000 0000' });
    ok('settings saved', (await fetch(B + '/admin/api/settings', { method: 'PUT', headers: { cookie, 'Content-Type': 'application/json', 'X-CSRF-Token': state.csrf }, body: JSON.stringify(s2) })).status === 200);
    ok('change shows on the website', (await (await fetch(B + '/contact')).text()).includes('+962 6 000 0000'));
    ok('script upload refused', (await fetch(B + '/admin/api/upload?name=x.png', { method: 'POST', headers: { cookie, 'X-CSRF-Token': state.csrf }, body: '<script>alert(1)</script>' })).status === 400);
    ok('users file never exposed in backup', !('users' in await (await fetch(B + '/admin/api/backup', { headers: { cookie } })).json()));
    console.log('\n' + passed + ' checks passed');
  } catch (e) { console.error('FAILED: ' + e.message); process.exitCode = 1; }
  server.close(); fs.rmSync(dir, { recursive: true, force: true });
});
