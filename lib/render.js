'use strict';
/* Public site templates. Every page is rendered from the content stored by the CMS, in English (default)
   or Arabic (under /ar, right to left). Arabic content overlays the English content field by field,
   so anything not yet translated falls back to English. */
const ICONS = require('./icons.json');
const ai = require('./ai');

const e = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const lines = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
const cells = (l) => l.split('|').map((x) => x.trim());
const icon = (name, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 48 48" aria-hidden="true">${ICONS[name] || ICONS.mark}</svg>`;
const GO = '<svg class="go" viewBox="0 0 34 34" aria-hidden="true"><path d="M7 27 27 7M12 7h15v15"/></svg>';
const img = (p, cls = '', lazy = true) => p && p.src ? `<img${cls ? ` class="${cls}"` : ''} src="${e(p.src)}" alt="${e(p.alt || '')}"${lazy ? ' loading="lazy"' : ''}>` : '';
const shot = (p) => p && p.src ? `<figure class="shot">${img(p)}${p.alt ? `<figcaption>${e(p.alt)}</figcaption>` : ''}</figure>` : '';
const short = (t) => t.roleShort || t.role;
/* links typed in the CMS may only be web, mail, phone or on-site addresses */
const link = (u) => { const t = String(u || '').trim(); return /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(t) ? t : '#'; };
/* overlay: take translated values, but keep the base value where the translation is empty */
function overlay(base, tr) {
  const out = Object.assign({}, base);
  Object.keys(tr || {}).forEach((k) => {
    const v = tr[k];
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) return;
    if (v && typeof v === 'object' && !Array.isArray(v) && base && typeof base[k] === 'object' && !Array.isArray(base[k])) out[k] = overlay(base[k], v);
    else out[k] = v;
  });
  return out;
}
function wordCount(secs) {
  return (secs || []).reduce((n, s) => n + (s.blocks || []).reduce((m, b) => m + (String(b.text || '').match(/[\p{L}\p{N}$+%']+/gu) || []).length, 0), 0);
}

const fs = require('fs'), path = require('path');
const versions = new Map();
function assetVersion(p) {
  const hit = versions.get(p), now = Date.now();
  if (hit && now - hit.at < 60000) return hit.v;
  let v = '0';
  try { const st = fs.statSync(path.join(__dirname, '..', 'public', decodeURIComponent(p))); v = Math.round(st.mtimeMs / 1000).toString(36) + st.size.toString(36); } catch (e) { /* missing file keeps v=0 */ }
  versions.set(p, { v, at: now });
  return v;
}

module.exports = function createRenderer(store) {
  let L = 'en';                                     // language of the page being rendered
  const AR = () => L === 'ar';
  const S = () => AR() ? overlay(store.get('settings'), store.get('settings_ar')) : store.get('settings');
  const PG = (k) => AR() ? overlay(store.get('pages')[k] || {}, (store.get('pages_ar') || {})[k]) : Object.assign({}, store.get('pages')[k] || {});
  const localized = (list, tr) => list.filter((x) => x.published !== false).map((x) => AR() ? overlay(x, (tr || {})[x.slug]) : x);
  const courses = () => localized(store.get('courses'), store.get('courses_ar'));
  const trainers = () => localized(store.get('trainers'), store.get('trainers_ar'));
  const t = (key, vars) => {
    const st = store.get('strings') || {};
    let s = (st[L] || {})[key] || (st.en || {})[key] || key;
    Object.keys(vars || {}).forEach((k) => { s = s.split('{' + k + '}').join(vars[k]); });
    return s;
  };
  // social profiles and Google verification: values saved in Settings win; these defaults apply until they are edited there
  const DEFAULTS = { socialInstagram: 'https://www.instagram.com/relevancyagency/', socialFacebook: 'https://www.facebook.com/p/Relevancy-Agency-61566306347416/', socialLinkedin: 'https://www.linkedin.com/company/relevancy-agency', googleVerification: 'RMGhaKnXyOGRGkQaymlrxJlgJM8Mi-FJpM0VXNrGn5k' };
  const setting = (k) => { const v = store.get('settings')[k]; return String(v === undefined || v === null ? DEFAULTS[k] : v).trim(); };
  const SOCIAL = [['socialInstagram', 'Instagram', '<path d="M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.4" cy="6.6" r="1.3" fill="currentColor"/>'],
    ['socialFacebook', 'Facebook', '<path fill="currentColor" d="M13.6 22v-8.2h2.8l.4-3.3h-3.2V8.4c0-.9.3-1.6 1.6-1.6h1.7V3.9C16.6 3.800 15.600 3.700 14.500 3.700c-2.500 0-4.200 1.500-4.200 4.300v2.500H7.500v3.300h2.800V22z"/>'],
    ['socialLinkedin', 'LinkedIn', '<path fill="currentColor" d="M4.500 3.500a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM2.800 9h3.400v11.500H2.800zM8.500 9h3.300v1.600c.500-.900 1.700-1.900 3.500-1.900 3.700 0 4.400 2.400 4.400 5.600v6.200h-3.400V15c0-1.300 0-3-1.800-3s-2.100 1.400-2.100 2.900v5.600H8.500z"/>']];
  const socialLinks = () => SOCIAL.map(([k, name, d]) => [setting(k), name, d]).filter((x) => /^https?:\/\//.test(x[0]));
  const base = () => String(store.get('settings').baseUrl || '').replace(/\/$/, '');
  const lp = (p, lang = L) => lang === 'ar' ? '/ar' + (p === '/' ? '' : p) : p;     // localized path
  const url = (p, lang = L) => base() + lp(p, lang);
  const tel = () => '+' + String(S().phone || '').replace(/\D/g, '');
  const firstName = (x) => x.first || x.name;

  function blockHtml(b) {
    const Ls = lines(b.text);
    switch (b.type) {
      case 'ul': return '<ul>' + Ls.map((x) => `<li>${e(x)}</li>`).join('') + '</ul>';
      case 'h3': return Ls.map((x) => `<h3>${e(x)}</h3>`).join('');
      case 'tags': return '<ul class="tags">' + Ls.map((x) => `<li>${e(x)}</li>`).join('') + '</ul>';
      case 'cards': return '<div class="pairs">' + Ls.map((l) => { const c = cells(l); return `<div><h3>${e(c[0])}</h3><p>${e(c.slice(1).join(' | '))}</p></div>`; }).join('') + '</div>';
      case 'modules': return '<ol class="modules">' + Ls.map((l) => { const c = cells(l); return `<li><div><h3>${e(c[0])}</h3><p>${e(c[1] || '')}</p>${c[2] ? `<p class="activity"><b>${e(t('activity'))}</b> ${e(c.slice(2).join(' | '))}</p>` : ''}</div></li>`; }).join('') + '</ol>';
      case 'table': {
        if (!Ls.length) return '';
        const head = cells(Ls[0]).map((h) => `<th scope="col">${e(h)}</th>`).join('');
        const rows = Ls.slice(1).map((l) => { const c = cells(l); return `<tr><th scope="row">${e(c[0])}</th>${c.slice(1).map((x) => `<td>${e(x)}</td>`).join('')}</tr>`; }).join('');
        return `<div class="table-scroll"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
      }
      default: return String(b.text || '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).map((x) => `<p>${e(x)}</p>`).join('\n');
    }
  }
  const SEC_ICON = { modules: 'mods', cards: 'person', table: 'table', tags: 'tools', ul: 'check' };
  const sectionsHtml = (secs) => (secs || []).map((s) => {
    const first = (s.blocks || []).find((b) => SEC_ICON[b.type]);
    return `<h2><span class="h-ico">${icon(first ? SEC_ICON[first.type] : 'mark', 'ico-sm')}</span><span>${e(s.heading)}</span></h2>\n` + (s.blocks || []).map(blockHtml).join('\n');
  }).join('\n');

  const NAV = () => [[t('nav_home'), '/'], [t('nav_courses'), '/courses'], [t('menu_about'), '/about'], [t('nav_clients'), '/clients'], [t('menu_calendar'), '/training-calendar'], [t('nav_contact'), '/contact']];
  const org = () => ({ '@type': 'EducationalOrganization', '@id': base() + '/#academy', name: S().siteName, url: url('/'), logo: base() + S().logo, email: S().email, telephone: tel(), sameAs: socialLinks().map((x) => x[0]),
    description: S().orgDescription, address: { '@type': 'PostalAddress', streetAddress: S().street, addressLocality: S().city, addressCountry: S().countryCode },
    parentOrganization: { '@type': 'Organization', name: S().agencyName, url: S().agencyUrl }, areaServed: lines(S().countries).map((n) => ({ '@type': 'Country', name: n })) });
  const faqSchema = (items) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', inLanguage: L, mainEntity: (items || []).map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
  const crumbsSchema = (trail) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: trail.map(([n, p], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: url(p) })) });
  const crumbs = (trail) => '<nav aria-label="Breadcrumb"><ol class="crumbs">' + trail.map(([n, p], i) => i < trail.length - 1 ? `<li><a href="${p}">${e(n)}</a></li>` : `<li aria-current="page">${e(n)}</li>`).join('') + '</ol></nav>';
  const HOME = () => [t('nav_home'), '/'];

  function faq(items, heading, intro) {
    if (!items || !items.length) return '';
    const sh = PG('shared');
    const inner = items.map((f, i) => `<details${i === 0 ? ' open' : ''}><summary><span>${e(f.q)}</span><i aria-hidden="true"></i></summary><div class="faq-a"><p>${e(f.a)}</p></div></details>`).join('');
    return `<div class="faq-grid"><div class="faq-intro">${icon('faq')}<h2>${e(heading || t('faq_default'))}</h2><p class="lead">${e(intro || sh.faqIntro)}</p>`
      + `<div class="faq-ask"><p><strong>${e(sh.faqAskTitle)}</strong> ${e(sh.faqAskText)}</p><a class="btn btn-ghost" href="/contact">${e(t('ask_team'))}</a></div></div><div class="faq">${inner}</div></div>`;
  }
  const faqSec = (items, heading, intro, mist = true) => items && items.length ? `<section class="sec${mist ? ' sec-mist' : ''}"><div class="wrap">${faq(items, heading, intro)}</div></section>` : '';
  const head = (h, lead) => `<div class="sec-head"><h2>${e(h)}</h2>${lead ? `<p class="lead">${e(lead)}</p>` : ''}</div>`;
  const cardsRow = (list, cls = 'places') => `<div class="${cls}">` + (list || []).map((x, i) => `<div class="place reveal" style="--i:${i}">${icon(x.icon || 'pin')}<h3>${e(x.title)}</h3><p>${e(x.text)}</p></div>`).join('') + '</div>';
  const trio = () => '<div class="trio">' + (PG('shared').diff || []).map((d) => `<div>${icon(d.icon)}<h3>${e(d.title)}</h3><p>${e(d.text)}</p></div>`).join('') + '</div>';
  const figures = (list) => list && list.length ? `<section class="figures" aria-label="${e(t('in_numbers', { site: S().siteName }))}"><div class="wrap">` + list.map((f) => `<div><b dir="ltr">${e(f.n)}</b><span>${e(f.label)}</span></div>`).join('') + '</div></section>' : '';
  const partner = () => { const sh = PG('shared'); return `<section class="sec sec-ink on-dark"><div class="wrap partner"><img src="${e(S().partnerBadge)}" alt="${e(t('partner_badge_alt'))}" loading="lazy"><div><h2>${e(sh.partnerHeading)}</h2><p class="lead">${e(sh.partnerText)}</p></div></div></section>`; };
  const where = (mist) => { const sh = PG('shared'); return `<section class="sec${mist ? ' sec-mist' : ''}"><div class="wrap">${head(sh.placesHeading, sh.placesLead)}${cardsRow((sh.places || []).map((p) => Object.assign({ icon: 'pin' }, p)))}</div></section>`; };
  const cta = (h, p, slug) => { const sh = PG('shared'); return `<section class="sec sec-ink on-dark cta"><div class="wrap"><h2>${e(h || sh.ctaHeading)}</h2><p class="lead">${e(p || sh.ctaText)}</p><div class="btn-row"><a class="btn" href="/register${slug ? '#' + slug : ''}">${e(t('register_course'))}</a><a class="btn btn-ghost" href="/contact">${e(t('talk_team'))}</a></div></div></section>`; };
  const SPANS = ['g-big', '', '', 'g-wide', 'g-wide', 'g-wide', '', '', 'g-wide'];
  const gallery = (list, h, lead, mist) => list && list.length ? `<section class="sec${mist ? ' sec-mist' : ''}"><div class="wrap">${head(h, lead)}<div class="gallery">`
    + list.map((p, i) => `<figure class="g-item reveal ${SPANS[i % SPANS.length]}" style="--i:${i % 4}">${img(p)}<figcaption>${e(p.alt)}</figcaption></figure>`).join('') + '</div></div></section>' : '';
  const courseCards = (cs) => '<ul class="course-grid">' + cs.map((c, i) => `<li class="reveal" style="--i:${i}"><a class="course-card" href="/courses/${c.slug}"><span class="cc-top"><span class="cc-ico">${icon(c.icon)}</span><span class="cc-go">${GO}</span></span><h3>${e(c.name)}</h3><p>${e(c.tagline)}</p><span class="cc-more">${e(t('view_course'))}</span></a></li>`).join('') + '</ul>';
  const people = (only) => { const ts = trainers().filter((x) => !only || only.includes(x.slug)); return `<div class="people people-${Math.min(ts.length, 3)}">` + ts.map((x) =>
    `<article class="person"><a class="person-photo" href="/trainers/${x.slug}"><img src="${e(x.photo)}" alt="${e(x.name)}, ${e(short(x))}" loading="lazy"><span class="person-name">${e(x.name)}</span></a><div class="person-body"><p class="role">${e(x.role)}</p><p>${e(x.card)}</p><p><a class="more" href="/trainers/${x.slug}">${e(t('read_profile', { name: firstName(x) }))}</a></p></div></article>`).join('') + '</div>'; };
  const logoTile = (c, cls = 'logo-tile', st = '') => `<li class="${cls}"${st}><img src="${e(c.logo)}" alt="${e(c.name)}" loading="lazy"></li>`;
  const logoStrip = () => { const cl = store.get('clients'); if (!cl.length) return ''; const sh = PG('shared'); const row = cl.map((c) => logoTile(c)).join('');
    return `<section class="sec trusted" aria-label="${e(t('nav_clients'))}"><div class="wrap"><div class="sec-head"><h2>${e(sh.clientsHeading)}</h2><p class="lead">${e(sh.clientsLead)} <a class="more" href="/clients">${e(t('see_clients'))}</a></p></div></div><div class="marquee" dir="ltr"><ul class="marquee-track">${row}</ul><ul class="marquee-track" aria-hidden="true">${row}</ul></div></section>`; };
  const contactSide = () => `<aside class="side" aria-label="${e(t('reach_academy'))}"><div class="side-box"><h2>${e(t('reach_academy'))}</h2><ul class="contact-list">
  <li>${icon('pin', 'ico-sm')}<span><small>${e(t('address'))}</small>${e(S().address)}${S().mapsUrl ? `<br><a href="${e(link(S().mapsUrl))}" target="_blank" rel="noopener">${e(t('open_maps'))}</a>` : ''}</span></li>
  <li>${icon('mail', 'ico-sm')}<span><small>${e(t('email'))}</small><a href="mailto:${e(S().email)}">${e(S().email)}</a></span></li>
  <li>${icon('phone', 'ico-sm')}<span><small>${e(t('phone'))}</small><a href="tel:${tel()}" dir="ltr">${e(S().phone)}</a></span></li></ul></div></aside>`;
  const DONE = () => `<div class="done" id="done" hidden><h2 tabindex="-1">${e(t('d_title_todo'))}</h2><p class="note"></p><pre></pre><div class="btn-row">
    <a class="btn" data-mail href="#">${e(t('d_mail'))}</a><a class="btn btn-ghost" data-wa href="#" target="_blank" rel="noopener">${e(t('d_wa'))}</a>
    <button class="btn btn-ghost" type="button" data-copy>${e(t('d_copy'))}</button><button class="btn btn-ghost" type="button" data-edit>${e(t('d_edit'))}</button></div></div>`;
  const HP = () => `<div class="hp" aria-hidden="true"><label>${e(t('f_hp'))}<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>`;
  const opt = (value, key) => `<option value="${e(value)}">${e(t(key))}</option>`;
  const optional = () => ` <span class="opt">${e(t('f_optional'))}</span>`;

  function page(o) {
    const s = S(), sh = PG('shared'), caret = '<svg class="caret" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4l4 4 4-4"/></svg>';
    const megaCourses = `<div class="mega" id="mega-courses"><div class="wrap mega-grid"><ul class="mega-list"><li class="mega-all"><a href="/courses"><strong>${e(t('mega_all_courses'))}</strong></a></li>${courses().map((c) => `<li><a href="/courses/${c.slug}"><span class="mega-ico">${icon(c.icon)}</span><span><strong>${e(c.name)}</strong><small>${e(c.tagline)}</small></span></a></li>`).join('')}</ul>
      <div class="mega-side"><h3>${e(sh.megaCoursesTitle || t('mega_courses_title'))}</h3><p>${e(sh.megaCoursesText || t('mega_courses_text'))}</p><a class="btn" href="/courses">${e(t('compare_courses'))}</a><a class="more" href="/training-calendar">${e(t('mega_calendar'))}</a></div></div></div>`;
    const megaAbout = `<div class="mega" id="mega-about"><div class="wrap mega-grid mega-about"><div class="mega-col"><h3>${e(t('mega_academy'))}</h3><ul class="mega-links">
        <li><a href="/about"><strong>${e(t('nav_about'))}</strong><small>${e(t('mega_about_sub'))}</small></a></li><li><a href="/clients"><strong>${e(t('our_clients'))}</strong><small>${e(t('mega_clients_sub'))}</small></a></li>
        <li><a href="/training-calendar"><strong>${e(t('mega_calendar'))}</strong><small>${e(t('mega_calendar_sub'))}</small></a></li><li><a href="/contact"><strong>${e(t('nav_contact'))}</strong><small>${e(t('mega_contact_sub'))}</small></a></li></ul></div>
      <div class="mega-col"><h3>${e(t('mega_trainers'))}</h3><ul class="mega-people">${trainers().map((x) => `<li><a href="/trainers/${x.slug}"><img src="${e(x.photo)}" alt="" loading="lazy"><span><strong>${e(x.name)}</strong><small>${e(short(x))}</small></span></a></li>`).join('')}</ul><a class="more" href="/trainers">${e(t('meet_all_trainers'))}</a></div>
      <div class="mega-side"><img src="${e(s.partnerBadge)}" alt="${e(t('partner_badge_alt'))}" loading="lazy"><p>${e(sh.megaAboutText || t('mega_about_text'))}</p><a class="btn" href="/register">${e(t('register_course'))}</a></div></div></div>`;
    const MEGA = { '/courses': ['mega-courses', megaCourses], '/about': ['mega-about', megaAbout] };
    const nav = NAV().map(([n, p]) => MEGA[p]
      ? `<div class="has-mega"><button class="nav-btn${p === o.current ? ' cur' : ''}" type="button" aria-expanded="false" aria-controls="${MEGA[p][0]}">${e(n)}${caret}</button>${MEGA[p][1]}</div>`
      : `<a href="${p}"${p === o.current ? ' aria-current="page"' : ''}>${e(n)}</a>`).join('');
    const ld = (o.schema || []).map((x) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`).join('\n');
    const noindex = store.get('settings').noindex || o.noindex;
    const other = AR() ? 'en' : 'ar';
    const keys = ['chat_title', 'chat_sub', 'chat_open', 'chat_close', 'chat_greeting', 'chat_placeholder', 'chat_send', 'chat_error', 'chat_fallback', 'chat_note', 'chat_note_ai', 'chip_courses', 'chip_fees', 'chip_dates', 'chip_trainers', 'chip_register', 'chip_contact', 'wa_label', 'wa_text', 'd_sent_register', 'd_sent_contact', 'd_note_sent', 'd_title_todo', 'd_note_todo', 'd_err', 'd_copied', 's_register', 's_contact'];
    const cfg = JSON.stringify({ lang: L, email: s.email, whatsapp: String(s.whatsapp || '').replace(/\D/g, ''), endpoint: '/api/leads', chat: s.chatEnabled !== false ? '/api/chat' : '', chatAI: ai.enabled() && s.chatAI !== false, waButton: s.whatsappButton !== false, t: Object.fromEntries(keys.map((k) => [k, t(k)])) }).replace(/</g, '\\u003c');
    const alt = o.path === '/404' ? '' : `<link rel="alternate" hreflang="en" href="${url(o.path, 'en')}">\n<link rel="alternate" hreflang="ar" href="${url(o.path, 'ar')}">\n<link rel="alternate" hreflang="x-default" href="${url(o.path, 'en')}">`;
    const fonts = AR() ? 'family=Tajawal:wght@400;500;700;800' : 'family=Raleway:wght@600;700;800&family=Source+Sans+3:wght@400;600';
    const net = store.get('settings').animatedBackground !== false;
    let doc = `<!DOCTYPE html>
<html lang="${L}" dir="${AR() ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(o.title)}</title>
<meta name="description" content="${e(o.desc)}">
<link rel="canonical" href="${url(o.path)}">
${alt}
<meta name="robots" content="${noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large'}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${e(s.siteName)}">
<meta property="og:title" content="${e(o.title)}">
<meta property="og:description" content="${e(o.desc)}">
<meta property="og:url" content="${url(o.path)}">
<meta property="og:image" content="${base()}${e(o.image || s.shareImage)}">
<meta property="og:locale" content="${AR() ? 'ar_AR' : 'en_US'}">
<meta property="og:locale:alternate" content="${AR() ? 'en_US' : 'ar_AR'}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#2b2e41">
<link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?${fonts}&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/site.css">
${ld}
${/^[A-Za-z0-9_-]{10,120}$/.test(setting('googleVerification')) ? `<meta name="google-site-verification" content="${setting('googleVerification')}">\n` : ''}${store.get('settings').headHtml || ''}
</head>
<body class="${o.sticky ? 'has-sticky ' : ''}${net ? 'has-net' : ''}">
${net ? '<canvas id="net" aria-hidden="true"></canvas>' : ''}
<a class="skip" href="#main">${e(t('skip'))}</a>
<header class="site-head"><div class="wrap">
  <a class="brand" href="/" aria-label="${e(s.siteName)}"><img src="${e(s.logo)}" alt="Relevancy"><span>${e(t('brand_suffix'))}</span></a>
  <button class="menu-btn" type="button" aria-controls="nav" aria-expanded="false" aria-label="${e(t('menu'))}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg></button>
  <nav class="nav" id="nav" aria-label="${e(t('menu'))}">${nav}<a class="lang" href="%%ALT%%" lang="${other}" hreflang="${other}" aria-label="${e(t('lang_switch_label'))}">${e(t('lang_switch'))}</a><a class="btn" href="/register">${e(t('nav_register'))}</a></nav>
</div></header>
<main id="main">
${o.body}
</main>
<footer class="site-foot"><div class="wrap">
  <div class="foot-grid">
    <div class="foot-about"><img src="${e(s.logoWhite)}" alt="${e(s.siteName)}" loading="lazy"><p>${e(s.footerAbout)}</p>${socialLinks().length ? `<ul class="social" style="list-style:none;display:flex;gap:10px;padding:0;margin:18px 0 0">${socialLinks().map(([href, name, d]) => `<li><a href="${e(href)}" target="_blank" rel="noopener" aria-label="${name}" title="${name}"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">${d}</svg></a></li>`).join('')}</ul>` : ''}</div>
    <div><h2>${e(t('foot_courses'))}</h2><ul>${courses().map((c) => `<li><a href="/courses/${c.slug}">${e(c.name)}</a></li>`).join('')}</ul></div>
    <div><h2>${e(t('foot_academy'))}</h2><ul><li><a href="/about">${e(t('nav_about'))}</a></li><li><a href="/trainers">${e(t('our_trainers'))}</a></li><li><a href="/clients">${e(t('our_clients'))}</a></li><li><a href="/training-calendar">${e(t('nav_calendar'))}</a></li><li><a href="/register">${e(t('register_course'))}</a></li>${trainers().map((x) => `<li><a href="/trainers/${x.slug}">${e(x.name)}</a></li>`).join('')}</ul></div>
    <div><h2>${e(t('foot_contact'))}</h2><ul><li>${e(s.address)}</li><li><a href="mailto:${e(s.email)}">${e(s.email)}</a></li><li><a href="tel:${tel()}" dir="ltr">${e(s.phone)}</a></li>${String(s.whatsapp || '').replace(/\D/g, '') ? `<li><a href="https://wa.me/${String(s.whatsapp).replace(/\D/g, '')}" rel="noopener">${e(t('whatsapp'))}</a></li>` : ''}${s.agencyUrl ? `<li><a href="${e(link(s.agencyUrl))}">${e(String(s.agencyUrl).replace(/^https?:\/\//, ''))}</a></li>` : ''}</ul></div>
  </div>
  <div class="foot-base"><span>&copy; ${e(s.copyright)} <a href="/privacy">${e(t('privacy'))}</a></span><span>${e(s.footerBase)}</span></div>
</div></footer>
${o.sticky ? `<div class="sticky-cta"><a class="btn" href="${o.sticky[1]}">${e(o.sticky[0])}</a></div>` : ''}
<script>window.SITE=${cfg};</script>
<script src="/assets/site.js" defer></script>
</body>
</html>
`;
    // {{email}}, {{phone}} and {{address}} written in any text are replaced with the values from Settings
    doc = doc.replace(/\{\{\s*(email|phone|address)\s*\}\}/g, (m, k) => e(s[k]));
    // version every local asset address by its file's last change, so a replaced image or stylesheet shows at once instead of the cached copy
    doc = doc.replace(/(src|href)="(\/assets\/[^"?#]+)"/g, (m, attr, p) => `${attr}="${p}?v=${assetVersion(p)}"`);
    // on Arabic pages every internal page link stays inside /ar
    if (AR()) doc = doc.replace(/href="\/(?!assets\/|uploads\/|ar(?:\/|"|#))([^"]*)"/g, (m, rest) => `href="/ar${rest ? '/' + rest : ''}"`);
    return doc.replace('%%ALT%%', lp(o.path === '/404' ? '/' : o.path, other));
  }

  const P = {};   // page builders, called with the language already set

  P.home = () => {
    const p = PG('home'), sh = PG('shared');
    const rise = trainers().slice(0, 3).map((x) => `<a href="/trainers/${x.slug}"><img src="${e(x.photo)}" alt="${e(x.name)}, ${e(short(x))}"><span><strong>${e(x.name)}</strong><small>${e(short(x))}</small></span></a>`).join('');
    const body = `<section class="hero"><div class="wrap">
  <div class="hero-copy"><h1>${e(p.h1)}</h1><p class="lead">${e(p.lead)}</p>
    <div class="btn-row"><a class="btn" href="/courses">${e(t('explore_courses'))}</a><a class="btn btn-ghost" href="/register">${e(t('register_course'))}</a></div>
    <p class="partner-line"><img src="${e(S().partnerBadge)}" alt="${e(t('partner_badge_alt'))}"><span>${e(p.partnerLine)}</span></p></div>
  <div class="rise" aria-label="${e(t('trainers_label', { site: S().siteName }))}"><svg class="rise-arrow" viewBox="0 0 600 520" preserveAspectRatio="none" fill="none" aria-hidden="true"><defs><linearGradient id="rg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#2b2e41" stop-opacity="0"/><stop offset=".45" stop-color="#2b2e41"/><stop offset="1" stop-color="#a62639"/></linearGradient></defs><path d="M10 500 578 22" stroke="url(#rg)" stroke-width="7" vector-effect="non-scaling-stroke"/><path d="M506 20h74v70" stroke="#a62639" stroke-width="7" vector-effect="non-scaling-stroke"/></svg>${rise}</div>
</div></section>
${figures(p.figures)}
<section class="sec sec-mist"><div class="wrap">${head(sh.diffHeading, sh.diffLead)}${trio()}</div></section>
<section class="sec"><div class="wrap">${head(p.coursesHeading, p.coursesLead)}${courseCards(courses())}<p style="margin-top:28px"><a class="more" href="/courses">${e(t('compare_courses'))}</a></p></div></section>
${logoStrip()}
${where(true)}
${partner()}
${gallery(p.gallery, p.galleryHeading, p.galleryLead, true)}
<section class="sec"><div class="wrap">${head(p.trainersHeading, p.trainersLead)}${people()}<p style="margin-top:28px"><a class="more" href="/trainers">${e(t('meet_trainers'))}</a></p></div></section>
${faqSec(p.faq, p.faqHeading)}
${cta()}`;
    return page({ path: '/', title: p.seoTitle, desc: p.seoDesc, body, current: '/', schema: [Object.assign({ '@context': 'https://schema.org' }, org()), { '@context': 'https://schema.org', '@type': 'WebSite', name: S().siteName, url: url('/'), inLanguage: L }, faqSchema(p.faq)] });
  };

  P.courses = () => {
    const p = PG('courses'), trail = [HOME(), [t('nav_courses'), '/courses']];
    const body = `<section class="page-hero"><div class="wrap">${crumbs(trail)}<h1>${e(p.h1)}</h1><p class="lead">${e(p.lead)}</p></div></section>
<section class="sec"><div class="wrap">${courseCards(courses())}</div></section>
<section class="sec sec-mist"><div class="wrap story"><div>${head(p.whoHeading, p.whoLead)}<div class="pairs">${(p.who || []).map((w) => `<div><h3>${e(w.title)}</h3><p>${e(w.text)}</p></div>`).join('')}</div></div>
  <div class="story-media">${(p.photos || []).map(shot).join('')}</div></div></section>
<section class="sec"><div class="wrap">${head(p.howHeading)}${trio()}</div></section>
${faqSec(p.faq, p.faqHeading)}
${cta()}`;
    const list = { '@context': 'https://schema.org', '@type': 'ItemList', name: t('courses_list', { site: S().siteName }), itemListElement: courses().map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, url: url('/courses/' + c.slug) })) };
    return page({ path: '/courses', title: p.seoTitle, desc: p.seoDesc, body, current: '/courses', schema: [list, crumbsSchema(trail), faqSchema(p.faq)] });
  };

  P.course = (slug) => {
    const c = courses().find((x) => x.slug === slug); if (!c) return null;
    const sh = PG('shared'), path = '/courses/' + c.slug, trail = [HOME(), [t('nav_courses'), '/courses'], [c.name, path]];
    const T = Object.fromEntries(trainers().map((x) => [x.slug, x]));
    const ct = (c.trainers || []).filter((s) => T[s]);
    const fi = {}, st = store.get('strings') || {};
    [['fact_level', 'person'], ['fact_format', 'pin'], ['fact_leave', 'check'], ['fact_includes', 'check'], ['fact_cert', 'cert']].forEach(([k, ic]) => { fi[t(k)] = ic; if (st.en && st.en[k]) fi[st.en[k]] = ic; });
    const facts = c.facts || [];
    const hf = (facts.some((f) => fi[f.label]) ? facts.filter((f) => fi[f.label]) : facts.slice(0, 4)).slice(0, 4).map((f) => `<div>${icon(fi[f.label] || 'check', 'ico-sm')}<dt>${e(f.label)}</dt><dd>${e(f.value)}</dd></div>`).join('');
    const others = courses().filter((x) => x.slug !== c.slug).slice(0, 3);
    const secs = c.sections || [];
    const body = `<section class="page-hero course-hero"><div class="wrap">${crumbs(trail)}
<div class="hero-title">${icon(c.icon)}<h1>${e(c.h1 || c.name)}</h1></div><p class="lead">${e(c.lead)}</p>
<div class="btn-row on-dark"><a class="btn" href="/register#${c.slug}">${e(t('register_this'))}</a><a class="btn btn-ghost" href="/training-calendar">${e(t('ask_intake'))}</a></div>
<dl class="hero-facts">${hf}</dl></div></section>
<div class="wrap detail"><article class="prose">
${sectionsHtml(secs.slice(0, 1))}
${shot(c.photo)}
${sectionsHtml(secs.slice(1))}
</article>
<aside class="side" aria-label="${e(t('at_a_glance'))}"><div class="side-box"><h2>${e(t('at_a_glance'))}</h2><dl class="facts">${facts.map((f) => `<div><dt>${e(f.label)}</dt><dd>${e(f.value)}</dd></div>`).join('')}</dl><a class="btn" href="/register#${c.slug}">${e(t('register_this'))}</a></div>
${ct.length ? `<div class="side-box"><h2>${e(t(ct.length === 1 ? 'your_trainer' : 'your_trainers'))}</h2><div class="mini-people">${ct.map((s) => `<a href="/trainers/${s}"><img src="${e(T[s].photo)}" alt="${e(T[s].name)}" width="56" height="56" loading="lazy"><span><strong>${e(T[s].name)}</strong><small>${e(short(T[s]))}</small></span></a>`).join('')}</div></div>` : ''}
</aside></div>
${ct.length ? `<section class="sec sec-mist"><div class="wrap">${head(t(ct.length === 1 ? 'your_trainer' : 'your_trainers'), sh.trainersSectionLead)}${people(ct)}</div></section>` : ''}
${faqSec(c.faq, t('course_faq', { name: c.name }), t('course_faq_intro'), false)}
${others.length ? `<section class="sec sec-mist"><div class="wrap">${head(t('related'))}${courseCards(others)}</div></section>` : ''}
${cta(t('join_next', { name: c.name }), t('join_next_text'), c.slug)}`;
    const schema = [{ '@context': 'https://schema.org', '@type': 'Course', name: c.h1 || c.name, description: c.seoDesc, url: url(path), inLanguage: 'ar', provider: { '@type': 'EducationalOrganization', name: S().siteName, sameAs: url('/') },
      educationalCredentialAwarded: S().certificate, instructor: ct.map((s) => ({ '@type': 'Person', name: T[s].name, url: url('/trainers/' + s) })) }, crumbsSchema(trail), faqSchema(c.faq)];
    return page({ path, title: c.seoTitle || c.name + ' | ' + S().siteName, desc: c.seoDesc || c.tagline, body, current: '/courses', schema, sticky: [t('register_this'), '/register#' + c.slug], image: c.photo && c.photo.src });
  };

  P.about = () => {
    const p = PG('about'), sh = PG('shared'), trail = [HOME(), [t('nav_about'), '/about']];
    const paras = (x) => String(x || '').split(/\n\s*\n/).map((y) => y.trim()).filter(Boolean).map((y) => `<p>${e(y)}</p>`).join('');
    const body = `<section class="split-hero"><div class="wrap"><div class="sh-copy">${crumbs(trail)}<h1>${e(p.h1)}</h1><p class="lead">${e(p.lead)}</p>
    <div class="btn-row on-dark"><a class="btn" href="/courses">${e(t('explore_courses'))}</a><a class="btn btn-ghost" href="/trainers">${e(t('meet_trainers'))}</a></div></div>
  <div class="sh-media${p.heroPhoto2 && p.heroPhoto2.src ? '' : ' one'}">${img(p.heroPhoto1, 'm1', false)}${img(p.heroPhoto2, 'm2', false)}</div></div></section>
${figures(p.figures)}
<section class="sec"><div class="wrap story"><div class="prose"><h2><span class="h-ico">${icon('mark', 'ico-sm')}</span><span>${e(p.storyHeading)}</span></h2>${paras(p.story)}
  ${p.quote ? `<blockquote class="pull"><p>${e(p.quote)}</p><footer>${e(p.quoteBy)}</footer></blockquote>` : ''}${paras(p.storyAfter)}</div>
  <div class="story-media">${(p.storyPhotos || []).map(shot).join('')}</div></div></section>
<section class="sec sec-mist"><div class="wrap">${head(sh.diffHeading, sh.diffLead)}${trio()}</div></section>
<section class="sec"><div class="wrap">${head(p.whoHeading, p.whoLead)}${cardsRow(p.who)}</div></section>
${logoStrip()}
${gallery(p.gallery, p.galleryHeading, p.galleryLead, true)}
<section class="sec"><div class="wrap">${head(p.keepHeading, p.keepLead)}${cardsRow(p.keep, 'places places-3')}</div></section>
${where(true)}
${partner()}
<section class="sec"><div class="wrap">${head(p.trainersHeading)}${people()}</div></section>
${faqSec(p.faq, p.faqHeading)}
${cta()}`;
    return page({ path: '/about', title: p.seoTitle, desc: p.seoDesc, body, current: '/about', schema: [{ '@context': 'https://schema.org', '@type': 'AboutPage', name: t('about_site', { site: S().siteName }), url: url('/about'), mainEntity: org() }, crumbsSchema(trail), faqSchema(p.faq)] });
  };

  P.trainers = () => {
    const p = PG('trainers'), trail = [HOME(), [t('crumb_trainers'), '/trainers']];
    const body = `<section class="split-hero"><div class="wrap"><div class="sh-copy">${crumbs(trail)}<h1>${e(p.h1)}</h1><p class="lead">${e(p.lead)}</p>
    <div class="btn-row on-dark"><a class="btn" href="/courses">${e(t('explore_courses'))}</a><a class="btn btn-ghost" href="/contact">${e(t('book_consultation'))}</a></div></div>
  <div class="sh-media one">${img(p.photo, 'm1', false)}</div></div></section>
<section class="sec"><div class="wrap">${people()}</div></section>
<section class="sec sec-mist"><div class="wrap">${head(p.trioHeading)}${trio()}</div></section>
${faqSec(p.faq, p.faqHeading, null, false)}
${cta()}`;
    return page({ path: '/trainers', title: p.seoTitle, desc: p.seoDesc, body, current: '/about', schema: [crumbsSchema(trail), faqSchema(p.faq)] });
  };

  P.trainer = (slug) => {
    const x = trainers().find((y) => y.slug === slug); if (!x) return null;
    const path = '/trainers/' + x.slug, trail = [HOME(), [t('crumb_trainers'), '/trainers'], [x.name, path]], first = firstName(x);
    const teaches = courses().filter((c) => (c.trainers || []).includes(x.slug));
    const body = `<section class="trainer-hero"><div class="wrap"><div class="th-copy">${crumbs(trail)}<h1>${e(x.name)}</h1>
    <ul class="chips">${String(x.role || '').split('|').map((y) => y.trim()).filter(Boolean).map((y) => `<li>${e(y)}</li>`).join('')}</ul>
    ${x.kicker ? `<p class="th-loc">${icon(/^(Based|مقرّ|يعمل من|يقيم)/.test(x.kicker) ? 'pin' : 'cert', 'ico-sm')}<span>${e(x.kicker)}</span></p>` : ''}
    <p class="lead">${e(x.lead)}</p>
    <div class="btn-row on-dark"><a class="btn" href="/courses">${e(t('explore_programs'))}</a><a class="btn btn-ghost" href="/contact">${e(t('book_consultation'))}</a></div></div>
  <div class="th-photo"><img src="${e(x.photo)}" alt="${e(t('portrait_of', { name: x.name }))}"></div></div></section>
${(x.stats || []).length ? `<div class="wrap"><div class="th-stats">${x.stats.map((s) => `<div><b dir="ltr">${e(s.n)}</b><span>${e(s.label)}</span></div>`).join('')}</div></div>` : ''}
<div class="wrap detail"><article class="prose">
${x.quote ? `<blockquote class="pull"><p>${e(x.quote)}</p><footer>${e(x.name)}</footer></blockquote>` : ''}
${sectionsHtml(x.sections)}
</article>
<aside class="side" aria-label="${e(t('direct_contact'))}"><div class="side-box"><h2>${e(t('direct_contact'))}</h2><dl class="facts">${(x.contact || []).map((c) => `<div><dt>${e(c.label)}</dt><dd><a href="${e(link(c.href))}" dir="ltr">${e(c.text)}</a></dd></div>`).join('')}</dl><a class="btn" href="/contact">${e(t('book_consultation'))}</a></div></aside></div>
${teaches.length ? `<section class="sec sec-mist"><div class="wrap">${head(t('courses_with', { name: first }), t('courses_with_lead', { site: S().siteName, name: first }))}${courseCards(teaches)}</div></section>` : ''}
${faqSec(x.faq, t('questions_about', { name: x.name }), null, false)}
${cta(t('train_with', { name: first }))}`;
    const person = { '@context': 'https://schema.org', '@type': 'Person', name: x.name, jobTitle: short(x), url: url(path), image: base() + x.photo, description: x.seoDesc, sameAs: lines(x.sameAs), worksFor: { '@type': 'Organization', name: S().agencyName, url: S().agencyUrl } };
    return page({ path, title: x.seoTitle || x.name + ' | ' + S().siteName, desc: x.seoDesc || x.card, body, current: '/about', schema: [person, crumbsSchema(trail), faqSchema(x.faq)], image: x.photo });
  };

  P.clients = () => {
    const p = PG('clients'), trail = [HOME(), [t('nav_clients'), '/clients']];
    const body = `<section class="page-hero"><div class="wrap">${crumbs(trail)}<h1>${e(p.h1)}</h1><p class="lead">${e(p.lead)}</p></div></section>
<section class="sec"><div class="wrap"><ul class="logo-grid">${store.get('clients').map((c, i) => logoTile(c, 'logo-tile reveal', ` style="--i:${i % 5}"`)).join('')}</ul></div></section>
<section class="sec sec-mist"><div class="wrap">${head(p.sectorsHeading, p.sectorsLead)}${cardsRow(p.sectors)}</div></section>
${gallery(p.gallery, p.galleryHeading, p.galleryLead, false)}
${faqSec(p.faq, p.faqHeading)}
${cta(p.ctaHeading, p.ctaText)}`;
    return page({ path: '/clients', title: p.seoTitle, desc: p.seoDesc, body, current: '/clients', schema: [crumbsSchema(trail), faqSchema(p.faq)] });
  };

  P.calendar = () => {
    const p = PG('calendar'), trail = [HOME(), [t('nav_calendar'), '/training-calendar']];
    const rows = courses().map((c) => `<div class="cal-row"><div><h3><a href="/courses/${c.slug}">${e(c.name)}</a></h3></div><dl><dt>${e(t('structure'))}</dt><dd>${e(c.structure || '')}</dd></dl><dl><dt>${e(t('next_intake'))}</dt><dd><span class="pill">${e(c.intake || t('dates_on_request'))}</span></dd></dl><a class="btn btn-ghost" href="/register#${c.slug}">${e(t('ask_intake'))}</a></div>`).join('');
    const body = `<section class="page-hero"><div class="wrap">${crumbs(trail)}<h1>${e(p.h1)}</h1><p class="lead">${e(p.lead)}</p></div></section>
<section class="sec"><div class="wrap">${head(p.listHeading, p.listLead)}<div class="cal">${rows}</div></div></section>
<section class="sec sec-mist"><div class="wrap">${head(p.stepsHeading)}<ol class="steps">${(p.steps || []).map((s) => `<li><h3>${e(s.title)}</h3><p>${e(s.text)}</p></li>`).join('')}</ol></div></section>
${where(false)}
<section class="sec sec-mist"><div class="wrap">${head(p.teamHeading, p.teamLead)}<div class="story" style="margin-top:8px"><div><a class="btn" href="/contact">${e(t('plan_team'))}</a></div><div class="story-media">${shot(p.teamPhoto)}</div></div></div></section>
${faqSec(p.faq, p.faqHeading, null, false)}
${cta()}`;
    return page({ path: '/training-calendar', title: p.seoTitle, desc: p.seoDesc, body, current: '/training-calendar', schema: [crumbsSchema(trail), faqSchema(p.faq)] });
  };

  P.register = () => {
    const p = PG('register'), trail = [HOME(), [t('crumb_register'), '/register']];
    const enNames = Object.fromEntries(store.get('courses').map((c) => [c.slug, c.name]));          // leads always carry the English course name
    const opts = courses().map((c) => `<option value="${e(enNames[c.slug] || c.name)}" data-slug="${c.slug}">${e(c.name)}</option>`).join('');
    const en = lines(store.get('settings').countries), loc = lines(S().countries);
    const countries = en.map((n, i) => `<option value="${e(n)}">${e(loc[i] || n)}</option>`).join('') + opt('Another country', 'f_other_country');
    const body = `<section class="page-hero"><div class="wrap">${crumbs(trail)}<h1>${e(p.h1)}</h1><p class="lead">${e(p.lead)}</p></div></section>
<div class="wrap form-layout"><div>
  <form data-form="register" novalidate>${HP()}
    <div class="field"><label for="course">${e(t('f_course'))}</label><select id="course" name="course" data-label="${e(t('f_course'))}" required><option value="">${e(t('f_choose_course'))}</option>${opts}</select></div>
    <fieldset><legend>${e(t('f_registering_as'))}</legend><div class="choices">
      <label for="as-individual"><input type="radio" id="as-individual" name="registering_as" data-label="${e(t('l_registering_as'))}" value="An individual" checked> ${e(t('f_individual'))}</label>
      <label for="as-team"><input type="radio" id="as-team" name="registering_as" data-label="${e(t('l_registering_as'))}" value="A company team"> ${e(t('f_team'))}</label></div></fieldset>
    <div class="row2"><div class="field"><label for="name">${e(t('f_name'))}</label><input type="text" id="name" name="name" data-label="${e(t('l_name'))}" autocomplete="name" required></div>
      <div class="field"><label for="job">${e(t('f_job'))}${optional()}</label><input type="text" id="job" name="job_title" data-label="${e(t('f_job'))}" autocomplete="organization-title"></div></div>
    <div class="row2"><div class="field"><label for="email">${e(t('f_email'))}</label><input type="email" id="email" name="email" data-label="${e(t('f_email'))}" autocomplete="email" required></div>
      <div class="field"><label for="phone">${e(t('f_phone'))}</label><input type="tel" id="phone" name="phone" data-label="${e(t('phone'))}" autocomplete="tel" placeholder="${e(t('f_phone_ph'))}" required></div></div>
    <div class="row2" data-team-only hidden><div class="field"><label for="company">${e(t('f_company'))}</label><input type="text" id="company" name="company" data-label="${e(t('f_company_short'))}" autocomplete="organization"></div>
      <div class="field"><label for="people">${e(t('f_participants'))}</label><input type="number" id="people" name="participants" data-label="${e(t('l_participants'))}" min="1" inputmode="numeric"></div></div>
    <div class="row2"><div class="field"><label for="format">${e(t('f_format'))}</label><select id="format" name="format" data-label="${e(t('f_format'))}" required><option value="">${e(t('f_choose_format'))}</option>${opt('In person in Amman', 'f_fmt_amman')}${opt('Online', 'f_fmt_online')}${opt('Hybrid', 'f_fmt_hybrid')}${opt('On-site at our company', 'f_fmt_onsite')}${opt('Not sure yet', 'f_fmt_unsure')}</select></div>
      <div class="field"><label for="level">${e(t('f_level'))}</label><select id="level" name="experience" data-label="${e(t('l_experience'))}"><option value="">${e(t('f_choose_level'))}</option>${opt('New to it', 'f_lvl_new')}${opt('Some experience', 'f_lvl_some')}${opt('I work with it regularly', 'f_lvl_regular')}</select></div></div>
    <div class="row2"><div class="field"><label for="country">${e(t('f_country'))}</label><select id="country" name="country" data-label="${e(t('f_country'))}" autocomplete="country-name" required><option value="">${e(t('f_choose_country'))}</option>${countries}</select></div>
      <div class="field"><label for="city">${e(t('f_city'))}${optional()}</label><input type="text" id="city" name="city" data-label="${e(t('f_city'))}" autocomplete="address-level2"></div></div>
    <div class="field"><label for="notes">${e(t('f_notes'))}${optional()}</label><textarea id="notes" name="notes" data-label="${e(t('l_notes'))}" placeholder="${e(t('f_notes_ph'))}"></textarea></div>
    <label class="check" for="consent"><input type="checkbox" id="consent" name="consent" required><span>${e(t('f_consent', { site: S().siteName }))} <a href="/privacy">${e(t('privacy'))}</a>.</span></label>
    <p class="err" role="alert" hidden></p><div><button class="btn" type="submit">${e(t('register_this'))}</button></div>
  </form>${DONE()}</div>${contactSide()}</div>
${faqSec(p.faq, p.faqHeading)}`;
    return page({ path: '/register', title: p.seoTitle, desc: p.seoDesc, body, schema: [crumbsSchema(trail), faqSchema(p.faq)] });
  };

  P.contact = () => {
    const p = PG('contact'), trail = [HOME(), [t('nav_contact'), '/contact']];
    const body = `<section class="page-hero"><div class="wrap">${crumbs(trail)}<h1>${e(p.h1)}</h1><p class="lead">${e(p.lead)}</p></div></section>
<div class="wrap form-layout"><div>
  <form data-form="contact" novalidate>${HP()}
    <div class="row2"><div class="field"><label for="name">${e(t('f_name'))}</label><input type="text" id="name" name="name" data-label="${e(t('l_name'))}" autocomplete="name" required></div>
      <div class="field"><label for="company">${e(t('f_company_short'))}${optional()}</label><input type="text" id="company" name="company" data-label="${e(t('f_company_short'))}" autocomplete="organization"></div></div>
    <div class="row2"><div class="field"><label for="email">${e(t('f_email'))}</label><input type="email" id="email" name="email" data-label="${e(t('f_email'))}" autocomplete="email" required></div>
      <div class="field"><label for="phone">${e(t('f_phone'))}</label><input type="tel" id="phone" name="phone" data-label="${e(t('phone'))}" autocomplete="tel" placeholder="${e(t('f_phone_ph'))}" required></div></div>
    <div class="field"><label for="topic">${e(t('f_topic'))}</label><select id="topic" name="topic" data-label="${e(t('l_topic'))}" required><option value="">${e(t('f_choose_topic'))}</option>${opt('A course for myself', 'f_topic_self')}${opt('Training for my team', 'f_topic_team')}${opt('Consultation or speaking', 'f_topic_consult')}${opt('Something else', 'f_topic_other')}</select></div>
    <div class="field"><label for="message">${e(t('f_message'))}</label><textarea id="message" name="message" data-label="${e(t('l_message'))}" required></textarea></div>
    <p class="err" role="alert" hidden></p><div class="btn-row"><button class="btn" type="submit">${e(t('f_send'))}</button><a class="btn btn-ghost" href="/register">${e(t('register_course'))}</a></div>
  </form>${DONE()}</div>${contactSide()}</div>
${faqSec(p.faq, p.faqHeading)}`;
    return page({ path: '/contact', title: p.seoTitle, desc: p.seoDesc, body, current: '/contact', schema: [{ '@context': 'https://schema.org', '@type': 'ContactPage', name: t('contact_site', { site: S().siteName }), url: url('/contact'), mainEntity: org() }, crumbsSchema(trail), faqSchema(p.faq)] });
  };

  P.privacy = () => {
    const p = PG('privacy'), trail = [HOME(), [t('crumb_privacy'), '/privacy']];
    const body = `<section class="page-hero"><div class="wrap">${crumbs(trail)}<h1>${e(p.h1)}</h1><p class="lead">${e(p.lead)}</p></div></section>
<div class="wrap" style="padding-block:clamp(40px,6vw,72px)"><article class="prose">${sectionsHtml(p.sections)}</article></div>`;
    return page({ path: '/privacy', title: p.seoTitle, desc: p.seoDesc, body, schema: [crumbsSchema(trail)] });
  };

  P.notFound = () => page({ path: '/404', title: t('nf_title') + ' | ' + S().siteName, desc: t('nf_h1'), noindex: true,
    body: `<section class="sec"><div class="wrap" style="display:grid;gap:20px"><h1>${e(t('nf_h1'))}</h1><p class="lead">${e(t('nf_text'))}</p><div class="btn-row"><a class="btn" href="/courses">${e(t('explore_courses'))}</a><a class="btn btn-ghost" href="/">${e(t('nf_home'))}</a></div></div></section>` });

  /* public API: R.home(lang), R.course(slug, lang) and so on; the language is the last argument */
  const R = {};
  Object.keys(P).forEach((k) => { R[k] = (...args) => { L = args[P[k].length] === 'ar' ? 'ar' : 'en'; try { return P[k](...args.slice(0, P[k].length)); } finally { L = 'en'; } }; });

  /* All indexable pages in one language with their SEO fields: used by the sitemap, llms.txt and the admin SEO overview. */
  R.index = (lang = 'en') => {
    L = lang;
    try {
      const out = [['home', '/', '1.0'], ['courses', '/courses', '0.9'], ['about', '/about', '0.8'], ['trainers', '/trainers', '0.7'], ['clients', '/clients', '0.7'], ['calendar', '/training-calendar', '0.8'], ['register', '/register', '0.8'], ['contact', '/contact', '0.7'], ['privacy', '/privacy', '0.3']]
        .map(([k, p, pr]) => { const pg = PG(k); return { lang, kind: 'page', key: k, base: p, path: lp(p), priority: pr, title: pg.seoTitle, desc: pg.seoDesc }; });
      courses().forEach((c) => out.push({ lang, kind: 'course', key: c.slug, base: '/courses/' + c.slug, path: lp('/courses/' + c.slug), priority: '0.9', title: c.seoTitle, desc: c.seoDesc }));
      trainers().forEach((x) => out.push({ lang, kind: 'trainer', key: x.slug, base: '/trainers/' + x.slug, path: lp('/trainers/' + x.slug), priority: '0.6', title: x.seoTitle, desc: x.seoDesc }));
      return out;
    } finally { L = 'en'; }
  };
  R.sitemap = () => {
    const day = String((store.get('meta') || {}).updatedAt || new Date().toISOString()).slice(0, 10);
    const rows = [];
    R.index('en').forEach((p) => ['en', 'ar'].forEach((lang) => rows.push(`  <url><loc>${e(base() + lp(p.base, lang))}</loc><lastmod>${day}</lastmod><changefreq>monthly</changefreq><priority>${p.priority}</priority>`
      + `<xhtml:link rel="alternate" hreflang="en" href="${e(base() + p.base)}"/><xhtml:link rel="alternate" hreflang="ar" href="${e(base() + lp(p.base, 'ar'))}"/><xhtml:link rel="alternate" hreflang="x-default" href="${e(base() + p.base)}"/></url>`)));
    return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' + rows.join('\n') + '\n</urlset>\n';
  };
  R.robots = () => store.get('settings').noindex ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${base()}/sitemap.xml\n`;
  R.llms = () => {
    const out = [];
    const part = (lang) => {
      L = lang;
      const s = S(), ar = lang === 'ar';
      if (!ar) {
        out.push('# ' + s.siteName, '', '> ' + s.llmsIntro, '', 'Key facts:', '', '- Location: ' + s.address, '- Contact: ' + s.email + ', ' + s.phone, '- Countries served: ' + lines(s.countries).join(', '), '- Languages: English (default) and Arabic (under /ar)');
        lines(s.llmsFacts).forEach((f) => out.push('- ' + f));
        if (trainers().length) out.push('- Trainers: ' + trainers().map((x) => x.name).join(', '));
      } else out.push('', '## Arabic version (العربية)', '', '> ' + s.llmsIntro);
      out.push('', ar ? '### الدورات' : '## Courses', '');
      courses().forEach((c) => out.push(`- [${c.name}](${url('/courses/' + c.slug)}): ${c.tagline}`));
      out.push('', ar ? '### المدربون' : '## Trainers', '');
      trainers().forEach((x) => out.push(`- [${x.name}](${url('/trainers/' + x.slug)}): ${short(x)}. ${x.card}`));
      out.push('', ar ? '### الأكاديمية' : '## Academy', '');
      [['/about', 'nav_about'], ['/trainers', 'our_trainers'], ['/clients', 'our_clients'], ['/training-calendar', 'nav_calendar'], ['/register', 'register_course'], ['/contact', 'nav_contact']].forEach(([p, k]) => out.push(`- [${t(k)}](${url(p)})`));
    };
    try { part('en'); part('ar'); } finally { L = 'en'; }
    const s = store.get('settings');
    if (s.agencyUrl) out.push('', '## Optional', '', `- [${s.agencyName}](${s.agencyUrl}): The digital marketing and AI consultancy behind the Academy`, '');
    return out.join('\n');
  };
  // localized content for the site assistant (lib/chat.js)
  R.data = (lang) => {
    L = lang === 'ar' ? 'ar' : 'en';
    try {
      const pages = {}; Object.keys(store.get('pages')).forEach((k) => { pages[k] = PG(k); });
      const lang0 = L, strings = store.get('strings') || {};
      const tt = (key) => (strings[lang0] || {})[key] || (strings.en || {})[key] || key;
      return { s: S(), pages, courses: courses(), trainers: trainers(), t: tt };
    } finally { L = 'en'; }
  };
  R.wordCount = wordCount;
  return R;
};
