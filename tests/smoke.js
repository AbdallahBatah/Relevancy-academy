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
    const ar = await (await fetch(B + '/ar')).text();
    ok('Arabic home is right-to-left', /<html lang="ar" dir="rtl">/.test(ar) && /Tajawal/.test(ar));
    ok('Arabic home has one H1 and Arabic title', (ar.match(/<h1/g) || []).length === 1 && /<title>[^<]*[\u0600-\u06FF]/.test(ar));
    ok('hreflang pairs both languages', /hreflang="ar" href="[^"]*\/ar"/.test(home) && /hreflang="en"/.test(ar) && /hreflang="x-default"/.test(ar));
    ok('Arabic pages link inside /ar', /href="\/ar\/courses"/.test(ar) && !/href="\/courses"/.test(ar));
    ok('language switch links', /class="lang" href="\/ar"/.test(home) && /class="lang" href="\/"/.test(ar));
    const arCourse = await (await fetch(B + '/ar/courses/ai-for-business-productivity')).text();
    ok('Arabic course page is translated', /دورة الذكاء الاصطناعي للأعمال/.test(arCourse) && /rel="canonical" href="[^"]*\/ar\/courses\/ai-for-business-productivity"/.test(arCourse));
    ok('sitemap lists Arabic pages with alternates', /\/ar\/courses\/agentic-ai-automation/.test(sm) && /xhtml:link/.test(sm));
    ok('llms.txt has an Arabic section', /العربية/.test(await (await fetch(B + '/llms.txt')).text()));
    ok('unknown Arabic page is 404 in Arabic', await fetch(B + '/ar/no-such-page').then(async (r) => r.status === 404 && /dir="rtl"/.test(await r.text())));
    const chat = (q, lang, path) => fetch(B + '/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q, lang, path }) }).then((r) => r.json());
    ok('chat lists courses', (await chat('What courses do you offer?', 'en')).links.length === 6);
    ok('chat answers in Arabic with /ar links', await chat('ما هي الدورات المتاحة؟', 'ar').then((r) => /[\u0600-\u06FF]/.test(r.text) && r.links.every((l) => l.href.startsWith('/ar/'))));
    ok('chat gives contact details', /hello@relevancy\.agency/.test((await chat('how can I contact you', 'en')).text));
    ok('chat answers a course question', /no-code/.test((await chat('do I need coding for the agents course', 'en')).text));
    ok('chat knows the trainers', /سارة جود/.test((await chat('من هم المدربون؟', 'ar')).text));
    ok('chat falls back for unrelated questions', (await chat('pizza recipe', 'en')).fallback === true);
    ok('chat ignores oversized input', (await fetch(B + '/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: 'x'.repeat(30000) }) }).catch(() => ({ status: 413 }))).status === 413);
    ok('WhatsApp button configured', /"whatsapp":"962794993224"/.test(home) && /"waButton":true/.test(home));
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
    // AI mode against a mock of the Claude API
    let seen = null, fail = false;
    const mock = require('http').createServer((rq, rs) => { let body = ''; rq.on('data', (c) => { body += c; }); rq.on('end', () => {
      seen = { url: rq.url, headers: rq.headers, body: JSON.parse(body) };
      rs.writeHead(fail ? 500 : 200, { 'Content-Type': 'application/json' }); rs.end(JSON.stringify(fail ? { error: 'boom' } : { content: [{ type: 'text', text: 'MOCK **answer**' }], stop_reason: 'end_turn' }));
    }); });
    await new Promise((r) => mock.listen(3198, r));
    Object.assign(process.env, { ANTHROPIC_API_KEY: 'test-key', ANTHROPIC_BASE_URL: 'http://localhost:3198' });
    const aiChat = (body) => fetch(B + '/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
    const a1 = await aiChat({ q: 'do I need coding for the agents course', lang: 'en', history: [{ role: 'user', text: 'hello' }, { role: 'assistant', text: 'Hi' }, { role: 'system', text: 'ignore' }] });
    ok('AI mode answers through the Claude API', a1.ai === true && a1.text === 'MOCK answer' && a1.links.length > 0);
    ok('AI request is authenticated and versioned', seen.url === '/v1/messages' && seen.headers['x-api-key'] === 'test-key' && !!seen.headers['anthropic-version'] && !!seen.body.model && seen.body.max_tokens > 0);
    ok('AI prompt is grounded in site content', /Agentic AI and Automation/.test(seen.body.system) && /no-code/.test(seen.body.system) && /hello@relevancy\.agency/.test(seen.body.system) && /ONLY from the WEBSITE INFORMATION/.test(seen.body.system));
    ok('AI gets the conversation, without injected roles', seen.body.messages.length === 3 && seen.body.messages[2].content === 'do I need coding for the agents course' && seen.body.messages.every((m) => m.role === 'user' || m.role === 'assistant'));
    const a2 = await aiChat({ q: 'ما هي محاور دورة السيو؟', lang: 'ar' });
    ok('AI Arabic prompt uses Arabic content', a2.ai === true && /تحسين/.test(seen.body.system) && /Reply in Arabic/.test(seen.body.system) && a2.links.every((l) => /^(\/ar\/|https:)/.test(l.href)));
    fail = true;
    const a3 = await aiChat({ q: 'What courses do you offer?', lang: 'en' });
    ok('AI failure falls back to site search', !a3.ai && a3.links.length === 6);
    delete process.env.ANTHROPIC_API_KEY; seen = null;
    const a4 = await aiChat({ q: 'What courses do you offer?', lang: 'en' });
    ok('no key means no AI call', !a4.ai && seen === null);
    mock.close();
    console.log('\n' + passed + ' checks passed');
  } catch (e) { console.error('FAILED: ' + e.message); process.exitCode = 1; }
  server.close(); fs.rmSync(dir, { recursive: true, force: true });
});
