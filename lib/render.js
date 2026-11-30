'use strict';
/* Public site templates. Every page is rendered from the content stored by the CMS. */
const ICONS = require('./icons.json');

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

function blockHtml(b) {
  const L = lines(b.text);
  switch (b.type) {
    case 'ul': return '<ul>' + L.map((x) => `<li>${e(x)}</li>`).join('') + '</ul>';
    case 'h3': return L.map((x) => `<h3>${e(x)}</h3>`).join('');
    case 'tags': return '<ul class="tags">' + L.map((x) => `<li>${e(x)}</li>`).join('') + '</ul>';
    case 'cards': return '<div class="pairs">' + L.map((l) => { const c = cells(l); return `<div><h3>${e(c[0])}</h3><p>${e(c.slice(1).join(' | '))}</p></div>`; }).join('') + '</div>';
    case 'modules': return '<ol class="modules">' + L.map((l) => { const c = cells(l); return `<li><div><h3>${e(c[0])}</h3><p>${e(c[1] || '')}</p>${c[2] ? `<p class="activity"><b>Hands-on activity:</b> ${e(c.slice(2).join(' | '))}</p>` : ''}</div></li>`; }).join('') + '</ol>';
    case 'table': {
      if (!L.length) return '';
      const head = cells(L[0]).map((h) => `<th scope="col">${e(h)}</th>`).join('');
      const rows = L.slice(1).map((l) => { const c = cells(l); return `<tr><th scope="row">${e(c[0])}</th>${c.slice(1).map((x) => `<td>${e(x)}</td>`).join('')}</tr>`; }).join('');
      return `<div class="table-scroll"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
    }
    default: return String(b.text || '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).map((x) => `<p>${e(x)}</p>`).join('\n');
  }
}
const SEC_ICON = { modules: 'mods', cards: 'person', table: 'table', tags: 'tools', ul: 'check' };
function sectionsHtml(secs) {
  return (secs || []).map((s) => {
    const first = (s.blocks || []).find((b) => SEC_ICON[b.type]);
    return `<h2><span class="h-ico">${icon(first ? SEC_ICON[first.type] : 'mark', 'ico-sm')}</span><span>${e(s.heading)}</span></h2>\n` + (s.blocks || []).map(blockHtml).join('\n');
  }).join('\n');
}
function wordCount(secs) {
  return (secs || []).reduce((n, s) => n + (s.blocks || []).reduce((m, b) => m + (String(b.text || '').match(/[A-Za-z0-9$+%']+/g) || []).length, 0), 0);
}

module.exports = function createRenderer(store) {
  const S = () => store.get('settings');
  const PG = (k) => Object.assign({}, store.get('pages')[k] || {});
  const courses = () => store.get('courses').filter((c) => c.published !== false);
  const trainers = () => store.get('trainers').filter((t) => t.published !== false);
  const url = (p) => String(S().baseUrl || '').replace(/\/$/, '') + p;
  const tel = () => '+' + String(S().phone || '').replace(/\D/g, '');

  /* {{email}}, {{phone}} and {{address}} written in any text are replaced with the values from Settings. */
  const tokens = (t) => String(t).replace(/\{\{\s*(email|phone|address)\s*\}\}/g, (m, k) => e(S()[k]));
  const NAV = [['Home', '/'], ['Courses', '/courses'], ['About Relevancy', '/about'], ['Clients', '/clients'], ['Training Calendar', '/training-calendar'], ['Contact', '/contact']];

  const org = () => ({ '@type': 'EducationalOrganization', '@id': url('/#academy'), name: S().siteName, url: url('/'), logo: url(S().logo), email: S().email, telephone: tel(),
    description: S().orgDescription, address: { '@type': 'PostalAddress', streetAddress: S().street, addressLocality: S().city, addressCountry: S().countryCode },
    parentOrganization: { '@type': 'Organization', name: S().agencyName, url: S().agencyUrl }, areaServed: lines(S().countries).map((n) => ({ '@type': 'Country', name: n })) });
  const faqSchema = (items) => ({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: (items || []).map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) });
  const crumbsSchema = (trail) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: trail.map(([n, p], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: url(p) })) });
  const crumbs = (trail) => '<nav aria-label="Breadcrumb"><ol class="crumbs">' + trail.map(([n, p], i) => i < trail.length - 1 ? `<li><a href="${p}">${e(n)}</a></li>` : `<li aria-current="page">${e(n)}</li>`).join('') + '</ol></nav>';

  function faq(items, heading, intro) {
    if (!items || !items.length) return '';
    const sh = PG('shared');
    const inner = items.map((f, i) => `<details${i === 0 ? ' open' : ''}><summary><span>${e(f.q)}</span><i aria-hidden="true"></i></summary><div class="faq-a"><p>${e(f.a)}</p></div></details>`).join('');
    return `<div class="faq-grid"><div class="faq-intro">${icon('faq')}<h2>${e(heading || 'Frequently asked questions')}</h2><p class="lead">${e(intro || sh.faqIntro)}</p>`
      + `<div class="faq-ask"><p><strong>${e(sh.faqAskTitle)}</strong> ${e(sh.faqAskText)}</p><a class="btn btn-ghost" href="/contact">Ask the Academy team</a></div></div><div class="faq">${inner}</div></div>`;
  }
  const faqSec = (items, heading, intro, mist = true) => items && items.length ? `<section class="sec${mist ? ' sec-mist' : ''}"><div class="wrap">${faq(items, heading, intro)}</div></section>` : '';
  const head = (h, lead) => `<div class="sec-head"><h2>${e(h)}</h2>${lead ? `<p class="lead">${e(lead)}</p>` : ''}</div>`;
  const cardsRow = (list, cls = 'places') => `<div class="${cls}">` + (list || []).map((x, i) => `<div class="place reveal" style="--i:${i}">${icon(x.icon || 'pin')}<h3>${e(x.title)}</h3><p>${e(x.text)}</p></div>`).join('') + '</div>';
  const trio = () => '<div class="trio">' + (PG('shared').diff || []).map((d) => `<div>${icon(d.icon)}<h3>${e(d.title)}</h3><p>${e(d.text)}</p></div>`).join('') + '</div>';
  const figures = (list) => list && list.length ? `<section class="figures" aria-label="${e(S().siteName)} in numbers"><div class="wrap">` + list.map((f) => `<div><b>${e(f.n)}</b><span>${e(f.label)}</span></div>`).join('') + '</div></section>' : '';
  const partner = () => { const sh = PG('shared'); return `<section class="sec sec-ink on-dark"><div class="wrap partner"><img src="${e(S().partnerBadge)}" alt="Google Partner Premier badge" loading="lazy"><div><h2>${e(sh.partnerHeading)}</h2><p class="lead">${e(sh.partnerText)}</p></div></div></section>`; };
  const where = (mist) => { const sh = PG('shared'); return `<section class="sec${mist ? ' sec-mist' : ''}"><div class="wrap">${head(sh.placesHeading, sh.placesLead)}${cardsRow((sh.places || []).map((p) => Object.assign({ icon: 'pin' }, p)))}</div></section>`; };
  const cta = (h, p, slug) => { const sh = PG('shared'); return `<section class="sec sec-ink on-dark cta"><div class="wrap"><h2>${e(h || sh.ctaHeading)}</h2><p class="lead">${e(p || sh.ctaText)}</p><div class="btn-row"><a class="btn" href="/register${slug ? '#' + slug : ''}">Register for a course</a><a class="btn btn-ghost" href="/contact">Talk to our team</a></div></div></section>`; };
  const SPANS = ['g-big', '', '', 'g-wide', 'g-wide', 'g-wide', '', '', 'g-wide'];
  const gallery = (list, h, lead, mist) => list && list.length ? `<section class="sec${mist ? ' sec-mist' : ''}"><div class="wrap">${head(h, lead)}<div class="gallery">`
    + list.map((p, i) => `<figure class="g-item reveal ${SPANS[i % SPANS.length]}" style="--i:${i % 4}">${img(p)}<figcaption>${e(p.alt)}</figcaption></figure>`).join('') + '</div></div></section>' : '';
  const courseCards = (cs) => '<ul class="course-grid">' + cs.map((c, i) => `<li class="reveal" style="--i:${i}"><a class="course-card" href="/courses/${c.slug}"><span class="cc-top"><span class="cc-ico">${icon(c.icon)}</span><span class="cc-go">${GO}</span></span><h3>${e(c.name)}</h3><p>${e(c.tagline)}</p><span class="cc-more">View course</span></a></li>`).join('') + '</ul>';
  const people = (only) => { const ts = trainers().filter((t) => !only || only.includes(t.slug)); return `<div class="people people-${Math.min(ts.length, 3)}">` + ts.map((t) =>
    `<article class="person"><a class="person-photo" href="/trainers/${t.slug}"><img src="${e(t.photo)}" alt="${e(t.name)}, ${e(short(t))}" loading="lazy"><span class="person-name">${e(t.name)}</span></a><div class="person-body"><p class="role">${e(t.role)}</p><p>${e(t.card)}</p><p><a class="more" href="/trainers/${t.slug}">Read ${e(t.first || t.name)}'s profile</a></p></div></article>`).join('') + '</div>'; };
  const logoTile = (c, cls = 'logo-tile', st = '') => `<li class="${cls}"${st}><img src="${e(c.logo)}" alt="${e(c.name)} logo" loading="lazy"></li>`;
  const logoStrip = () => { const cl = store.get('clients'); if (!cl.length) return ''; const sh = PG('shared'); const row = cl.map((c) => logoTile(c)).join('');
    return `<section class="sec trusted" aria-label="Clients"><div class="wrap"><div class="sec-head"><h2>${e(sh.clientsHeading)}</h2><p class="lead">${e(sh.clientsLead)} <a class="more" href="/clients">See our clients</a></p></div></div><div class="marquee"><ul class="marquee-track">${row}</ul><ul class="marquee-track" aria-hidden="true">${row}</ul></div></section>`; };
  const contactSide = () => `<aside class="side" aria-label="Contact details"><div class="side-box"><h2>Reach the Academy</h2><ul class="contact-list">
  <li>${icon('pin', 'ico-sm')}<span><small>Address</small>${e(S().address)}${S().mapsUrl ? `<br><a href="${e(link(S().mapsUrl))}" target="_blank" rel="noopener">Open in Google Maps</a>` : ''}</span></li>
  <li>${icon('mail', 'ico-sm')}<span><small>Email</small><a href="mailto:${e(S().email)}">${e(S().email)}</a></span></li>
  <li>${icon('phone', 'ico-sm')}<span><small>Phone</small><a href="tel:${tel()}">${e(S().phone)}</a></span></li></ul></div></aside>`;
  const DONE = `<div class="done" id="done" hidden><h2 tabindex="-1">One step left: send your details</h2><p class="note"></p><pre></pre><div class="btn-row">
    <a class="btn" data-mail href="#">Send by email</a><a class="btn btn-ghost" data-wa href="#" target="_blank" rel="noopener">Send on WhatsApp</a>
    <button class="btn btn-ghost" type="button" data-copy>Copy details</button><button class="btn btn-ghost" type="button" data-edit>Edit details</button></div></div>`;
  const HP = '<div class="hp" aria-hidden="true"><label>Leave this field empty<input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>';

  function page(o) {
    const s = S();
    const sh = PG('shared'), caret = '<svg class="caret" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 4l4 4 4-4"/></svg>';
    const megaCourses = `<div class="mega" id="mega-courses"><div class="wrap mega-grid"><ul class="mega-list"><li class="mega-all"><a href="/courses"><strong>All courses</strong></a></li>${courses().map((c) => `<li><a href="/courses/${c.slug}"><span class="mega-ico">${icon(c.icon)}</span><span><strong>${e(c.name)}</strong><small>${e(c.tagline)}</small></span></a></li>`).join('')}</ul>
      <div class="mega-side"><h3>${e(sh.megaCoursesTitle || 'Find the right course')}</h3><p>${e(sh.megaCoursesText || 'Compare all programs, see how each one is structured, and ask for the next intake.')}</p><a class="btn" href="/courses">Compare all courses</a><a class="more" href="/training-calendar">Training calendar</a></div></div></div>`;
    const megaAbout = `<div class="mega" id="mega-about"><div class="wrap mega-grid mega-about"><div class="mega-col"><h3>The Academy</h3><ul class="mega-links">
        <li><a href="/about"><strong>About Relevancy</strong><small>Who we are and how we teach</small></a></li><li><a href="/clients"><strong>Our clients</strong><small>Organizations that trust Relevancy</small></a></li>
        <li><a href="/training-calendar"><strong>Training calendar</strong><small>Courses open for registration</small></a></li><li><a href="/contact"><strong>Contact</strong><small>Talk to the Academy team</small></a></li></ul></div>
      <div class="mega-col"><h3>Trainers</h3><ul class="mega-people">${trainers().map((t) => `<li><a href="/trainers/${t.slug}"><img src="${e(t.photo)}" alt="" loading="lazy"><span><strong>${e(t.name)}</strong><small>${e(short(t))}</small></span></a></li>`).join('')}</ul><a class="more" href="/trainers">Meet all trainers</a></div>
      <div class="mega-side"><img src="${e(s.partnerBadge)}" alt="Google Partner Premier badge" loading="lazy"><p>${e(sh.megaAboutText || 'Backed by Relevancy Agency, a certified Google Premier Partner.')}</p><a class="btn" href="/register">Register for a course</a></div></div></div>`;
    const MEGA = { '/courses': ['mega-courses', megaCourses], '/about': ['mega-about', megaAbout] };
    const nav = NAV.map(([n, p]) => MEGA[p]
      ? `<div class="has-mega"><button class="nav-btn${p === o.current ? ' cur' : ''}" type="button" aria-expanded="false" aria-controls="${MEGA[p][0]}">${n}${caret}</button>${MEGA[p][1]}</div>`
      : `<a href="${p}"${p === o.current ? ' aria-current="page"' : ''}>${n}</a>`).join('');
    const ld = (o.schema || []).map((x) => `<script type="application/ld+json">${JSON.stringify(x).replace(/</g, '\\u003c')}</script>`).join('\n');
    const noindex = s.noindex || o.noindex;
    const cfg = JSON.stringify({ email: s.email, whatsapp: String(s.whatsapp || '').replace(/\D/g, ''), endpoint: '/api/leads' }).replace(/</g, '\\u003c');
    return tokens(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(o.title)}</title>
<meta name="description" content="${e(o.desc)}">
<link rel="canonical" href="${url(o.path)}">
<link rel="alternate" hreflang="en" href="${url(o.path)}">
<link rel="alternate" hreflang="x-default" href="${url(o.path)}">
<meta name="robots" content="${noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large'}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${e(s.siteName)}">
<meta property="og:title" content="${e(o.title)}">
<meta property="og:description" content="${e(o.desc)}">
<meta property="og:url" content="${url(o.path)}">
<meta property="og:image" content="${url(o.image || s.shareImage)}">
<meta property="og:locale" content="en_US">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#2b2e41">
<link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Raleway:wght@600;700;800&family=Source+Sans+3:wght@400;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/site.css">
${ld}
${s.headHtml || ''}
</head>
<body class="${o.sticky ? 'has-sticky ' : ''}${s.animatedBackground === false ? '' : 'has-net'}">
${s.animatedBackground === false ? '' : '<canvas id="net" aria-hidden="true"></canvas>'}
<a class="skip" href="#main">Skip to content</a>
<header class="site-head"><div class="wrap">
  <a class="brand" href="/" aria-label="${e(s.siteName)} home"><img src="${e(s.logo)}" alt="Relevancy"><span>Academy</span></a>
  <button class="menu-btn" type="button" aria-controls="nav" aria-expanded="false" aria-label="Menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg></button>
  <nav class="nav" id="nav" aria-label="Main">${nav}<a class="btn" href="/register">Register</a></nav>
</div></header>
<main id="main">
${o.body}
</main>
<footer class="site-foot"><div class="wrap">
  <div class="foot-grid">
    <div class="foot-about"><img src="${e(s.logoWhite)}" alt="${e(s.siteName)}" loading="lazy"><p>${e(s.footerAbout)}</p></div>
    <div><h2>Courses</h2><ul>${courses().map((c) => `<li><a href="/courses/${c.slug}">${e(c.name)}</a></li>`).join('')}</ul></div>
    <div><h2>Academy</h2><ul><li><a href="/about">About Relevancy</a></li><li><a href="/trainers">Our trainers</a></li><li><a href="/clients">Our clients</a></li><li><a href="/training-calendar">Training Calendar</a></li><li><a href="/register">Register for a course</a></li>${trainers().map((t) => `<li><a href="/trainers/${t.slug}">${e(t.name)}</a></li>`).join('')}</ul></div>
    <div><h2>Contact</h2><ul><li>${e(s.address)}</li><li><a href="mailto:${e(s.email)}">${e(s.email)}</a></li><li><a href="tel:${tel()}">${e(s.phone)}</a></li>${s.agencyUrl ? `<li><a href="${e(link(s.agencyUrl))}">${e(String(s.agencyUrl).replace(/^https?:\/\//, ''))}</a></li>` : ''}</ul></div>
  </div>
  <div class="foot-base"><span>&copy; ${e(s.copyright)} <a href="/privacy">Privacy policy</a></span><span>${e(s.footerBase)}</span></div>
</div></footer>
${o.sticky ? `<div class="sticky-cta"><a class="btn" href="${o.sticky[1]}">${e(o.sticky[0])}</a></div>` : ''}
<script>window.SITE=${cfg};</script>
<script src="/assets/site.js" defer></script>
</body>
</html>
`);
  }

  const R = {};

  R.home = () => {
    const p = PG('home'), sh = PG('shared');
    const rise = trainers().slice(0, 3).map((t) => `<a href="/trainers/${t.slug}"><img src="${e(t.photo)}" alt="${e(t.name)}, ${e(short(t))}"><span><strong>${e(t.name)}</strong><small>${e(short(t))}</small></span></a>`).join('');
    const body = `<section class="hero"><div class="wrap">
  <div class="hero-copy"><h1>${e(p.h1)}</h1><p class="lead">${e(p.lead)}</p>
    <div class="btn-row"><a class="btn" href="/courses">Explore courses</a><a class="btn btn-ghost" href="/register">Register for a course</a></div>
    <p class="partner-line"><img src="${e(S().partnerBadge)}" alt="Google Partner Premier badge"><span>${e(p.partnerLine)}</span></p></div>
  <div class="rise" aria-label="${e(S().siteName)} trainers"><svg class="rise-arrow" viewBox="0 0 600 520" preserveAspectRatio="none" fill="none" aria-hidden="true"><defs><linearGradient id="rg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#2b2e41" stop-opacity="0"/><stop offset=".45" stop-color="#2b2e41"/><stop offset="1" stop-color="#a62639"/></linearGradient></defs><path d="M10 500 578 22" stroke="url(#rg)" stroke-width="7" vector-effect="non-scaling-stroke"/><path d="M506 20h74v70" stroke="#a62639" stroke-width="7" vector-effect="non-scaling-stroke"/></svg>${rise}</div>
</div></section>
${figures(p.figures)}
<section class="sec sec-mist"><div class="wrap">${head(sh.diffHeading, sh.diffLead)}${trio()}</div></section>
<section class="sec"><div class="wrap">${head(p.coursesHeading, p.coursesLead)}${courseCards(courses())}<p style="margin-top:28px"><a class="more" href="/courses">Compare all courses</a></p></div></section>
${logoStrip()}
${where(true)}
${partner()}
${gallery(p.gallery, p.galleryHeading, p.galleryLead, true)}
<section class="sec"><div class="wrap">${head(p.trainersHeading, p.trainersLead)}${people()}<p style="margin-top:28px"><a class="more" href="/trainers">Meet the trainers</a></p></div></section>
${faqSec(p.faq, p.faqHeading)}
${cta()}`;
    return page({ path: '/', title: p.seoTitle, desc: p.seoDesc, body, current: '/', schema: [Object.assign({ '@context': 'https://schema.org' }, org()), { '@context': 'https://schema.org', '@type': 'WebSite', name: S().siteName, url: url('/') }, faqSchema(p.faq)] });
  };

  R.courses = () => {
    const p = PG('courses'), sh = PG('shared'), trail = [['Home', '/'], ['Courses', '/courses']];
    const body = `<section class="page-hero"><div class="wrap">${crumbs(trail)}<h1>${e(p.h1)}</h1><p class="lead">${e(p.lead)}</p></div></section>
<section class="sec"><div class="wrap">${courseCards(courses())}</div></section>
<section class="sec sec-mist"><div class="wrap story"><div>${head(p.whoHeading, p.whoLead)}<div class="pairs">${(p.who || []).map((w) => `<div><h3>${e(w.title)}</h3><p>${e(w.text)}</p></div>`).join('')}</div></div>
  <div class="story-media">${(p.photos || []).map(shot).join('')}</div></div></section>
<section class="sec"><div class="wrap">${head(p.howHeading)}${trio()}</div></section>
${faqSec(p.faq, p.faqHeading)}
${cta()}`;
    const list = { '@context': 'https://schema.org', '@type': 'ItemList', name: S().siteName + ' courses', itemListElement: courses().map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, url: url('/courses/' + c.slug) })) };
    return page({ path: '/courses', title: p.seoTitle, desc: p.seoDesc, body, current: '/courses', schema: [list, crumbsSchema(trail), faqSchema(p.faq)] });
  };

  R.course = (slug) => {
    const c = courses().find((x) => x.slug === slug); if (!c) return null;
    const sh = PG('shared'), path = '/courses/' + c.slug, trail = [['Home', '/'], ['Courses', '/courses'], [c.name, path]];
    const T = Object.fromEntries(trainers().map((t) => [t.slug, t]));
    const ct = (c.trainers || []).filter((s) => T[s]);
    const fi = { Level: 'person', Format: 'pin', 'You leave with': 'check', Includes: 'check', Certificate: 'cert' };
    const facts = c.facts || [];
    const hf = (facts.some((f) => fi[f.label]) ? facts.filter((f) => fi[f.label]) : facts.slice(0, 4)).slice(0, 4).map((f) => `<div>${icon(fi[f.label] || 'check', 'ico-sm')}<dt>${e(f.label)}</dt><dd>${e(f.value)}</dd></div>`).join('');
    const others = courses().filter((x) => x.slug !== c.slug).slice(0, 3);
    const secs = c.sections || [];
    const body = `<section class="page-hero course-hero"><div class="wrap">${crumbs(trail)}
<div class="hero-title">${icon(c.icon)}<h1>${e(c.h1 || c.name)}</h1></div><p class="lead">${e(c.lead)}</p>
<div class="btn-row on-dark"><a class="btn" href="/register#${c.slug}">Register for this course</a><a class="btn btn-ghost" href="/training-calendar">Ask about the next intake</a></div>
<dl class="hero-facts">${hf}</dl></div></section>
<div class="wrap detail"><article class="prose">
${sectionsHtml(secs.slice(0, 1))}
${shot(c.photo)}
${sectionsHtml(secs.slice(1))}
</article>
<aside class="side" aria-label="Course summary"><div class="side-box"><h2>Course at a glance</h2><dl class="facts">${facts.map((f) => `<div><dt>${e(f.label)}</dt><dd>${e(f.value)}</dd></div>`).join('')}</dl><a class="btn" href="/register#${c.slug}">Register for this course</a></div>
${ct.length ? `<div class="side-box"><h2>${ct.length === 1 ? 'Your trainer' : 'Your trainers'}</h2><div class="mini-people">${ct.map((s) => `<a href="/trainers/${s}"><img src="${e(T[s].photo)}" alt="${e(T[s].name)}" width="56" height="56" loading="lazy"><span><strong>${e(T[s].name)}</strong><small>${e(short(T[s]))}</small></span></a>`).join('')}</div></div>` : ''}
</aside></div>
${ct.length ? `<section class="sec sec-mist"><div class="wrap">${head(ct.length === 1 ? 'Your trainer' : 'Your trainers', sh.trainersSectionLead)}${people(ct)}</div></section>` : ''}
${faqSec(c.faq, c.name + ': frequently asked questions', 'What people ask before joining this course.', false)}
${others.length ? `<section class="sec sec-mist"><div class="wrap">${head('Related courses')}${courseCards(others)}</div></section>` : ''}
${cta('Join the next ' + c.name + ' intake', 'Send your registration request and we will reply with the details of the next intake.', c.slug)}`;
    const schema = [{ '@context': 'https://schema.org', '@type': 'Course', name: c.h1 || c.name, description: c.seoDesc, url: url(path), inLanguage: 'ar', provider: { '@type': 'EducationalOrganization', name: S().siteName, sameAs: url('/') },
      educationalCredentialAwarded: S().certificate, instructor: ct.map((s) => ({ '@type': 'Person', name: T[s].name, url: url('/trainers/' + s) })) }, crumbsSchema(trail), faqSchema(c.faq)];
    return page({ path, title: c.seoTitle || c.name + ' | ' + S().siteName, desc: c.seoDesc || c.tagline, body, current: '/courses', schema, sticky: ['Register for this course', '/register#' + c.slug], image: c.photo && c.photo.src });
  };

  R.about = () => {
    const p = PG('about'), sh = PG('shared'), trail = [['Home', '/'], ['About Relevancy', '/about']];
    const paras = (t) => String(t || '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean).map((x) => `<p>${e(x)}</p>`).join('');
    const body = `<section class="split-hero"><div class="wrap"><div class="sh-copy">${crumbs(trail)}<h1>${e(p.h1)}</h1><p class="lead">${e(p.lead)}</p>
    <div class="btn-row on-dark"><a class="btn" href="/courses">Explore courses</a><a class="btn btn-ghost" href="/trainers">Meet the trainers</a></div></div>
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
    return page({ path: '/about', title: p.seoTitle, desc: p.seoDesc, body, current: '/about', schema: [{ '@context': 'https://schema.org', '@type': 'AboutPage', name: 'About ' + S().siteName, url: url('/about'), mainEntity: org() }, crumbsSchema(trail), faqSchema(p.faq)] });
  };

  R.trainers = () => {
    const p = PG('trainers'), sh = PG('shared'), trail = [['Home', '/'], ['Trainers', '/trainers']];
    const body = `<section class="split-hero"><div class="wrap"><div class="sh-copy">${crumbs(trail)}<h1>${e(p.h1)}</h1><p class="lead">${e(p.lead)}</p>
    <div class="btn-row on-dark"><a class="btn" href="/courses">Explore courses</a><a class="btn btn-ghost" href="/contact">Book a consultation</a></div></div>
  <div class="sh-media one">${img(p.photo, 'm1', false)}</div></div></section>
<section class="sec"><div class="wrap">${people()}</div></section>
<section class="sec sec-mist"><div class="wrap">${head(p.trioHeading)}${trio()}</div></section>
${faqSec(p.faq, p.faqHeading, null, false)}
${cta()}`;
    return page({ path: '/trainers', title: p.seoTitle, desc: p.seoDesc, body, current: '/about', schema: [crumbsSchema(trail), faqSchema(p.faq)] });
  };

  R.trainer = (slug) => {
    const t = trainers().find((x) => x.slug === slug); if (!t) return null;
    const path = '/trainers/' + t.slug, trail = [['Home', '/'], ['Trainers', '/trainers'], [t.name, path]], first = t.first || t.name;
    const teaches = courses().filter((c) => (c.trainers || []).includes(t.slug));
    const body = `<section class="trainer-hero"><div class="wrap"><div class="th-copy">${crumbs(trail)}<h1>${e(t.name)}</h1>
    <ul class="chips">${String(t.role || '').split('|').map((x) => x.trim()).filter(Boolean).map((x) => `<li>${e(x)}</li>`).join('')}</ul>
    ${t.kicker ? `<p class="th-loc">${icon(/^Based/.test(t.kicker) ? 'pin' : 'cert', 'ico-sm')}<span>${e(t.kicker)}</span></p>` : ''}
    <p class="lead">${e(t.lead)}</p>
    <div class="btn-row on-dark"><a class="btn" href="/courses">Explore training programs</a><a class="btn btn-ghost" href="/contact">Book a consultation</a></div></div>
  <div class="th-photo"><img src="${e(t.photo)}" alt="Portrait of ${e(t.name)}"></div></div></section>
${(t.stats || []).length ? `<div class="wrap"><div class="th-stats">${t.stats.map((s) => `<div><b>${e(s.n)}</b><span>${e(s.label)}</span></div>`).join('')}</div></div>` : ''}
<div class="wrap detail"><article class="prose">
${t.quote ? `<blockquote class="pull"><p>${e(t.quote)}</p><footer>${e(t.name)}</footer></blockquote>` : ''}
${sectionsHtml(t.sections)}
</article>
<aside class="side" aria-label="${e(t.name)} details"><div class="side-box"><h2>Direct contact</h2><dl class="facts">${(t.contact || []).map((c) => `<div><dt>${e(c.label)}</dt><dd><a href="${e(link(c.href))}">${e(c.text)}</a></dd></div>`).join('')}</dl><a class="btn" href="/contact">Book a consultation</a></div></aside></div>
${teaches.length ? `<section class="sec sec-mist"><div class="wrap">${head('Courses with ' + first, `Programs at ${S().siteName} where ${first} is part of the training team.`)}${courseCards(teaches)}</div></section>` : ''}
${faqSec(t.faq, 'Questions about ' + t.name, null, false)}
${cta('Train with ' + first + ' and the Relevancy team')}`;
    const person = { '@context': 'https://schema.org', '@type': 'Person', name: t.name, jobTitle: short(t), url: url(path), image: url(t.photo), description: t.seoDesc, sameAs: lines(t.sameAs), worksFor: { '@type': 'Organization', name: S().agencyName, url: S().agencyUrl } };
    return page({ path, title: t.seoTitle || t.name + ' | ' + S().siteName, desc: t.seoDesc || t.card, body, current: '/about', schema: [person, crumbsSchema(trail), faqSchema(t.faq)], image: t.photo });
  };

  R.clients = () => {
    const p = PG('clients'), trail = [['Home', '/'], ['Clients', '/clients']];
    const body = `<section class="page-hero"><div class="wrap">${crumbs(trail)}<h1>${e(p.h1)}</h1><p class="lead">${e(p.lead)}</p></div></section>
<section class="sec"><div class="wrap"><ul class="logo-grid">${store.get('clients').map((c, i) => logoTile(c, 'logo-tile reveal', ` style="--i:${i % 5}"`)).join('')}</ul></div></section>
<section class="sec sec-mist"><div class="wrap">${head(p.sectorsHeading, p.sectorsLead)}${cardsRow(p.sectors)}</div></section>
${gallery(p.gallery, p.galleryHeading, p.galleryLead, false)}
${faqSec(p.faq, p.faqHeading)}
${cta(p.ctaHeading, p.ctaText)}`;
    return page({ path: '/clients', title: p.seoTitle, desc: p.seoDesc, body, current: '/clients', schema: [crumbsSchema(trail), faqSchema(p.faq)] });
  };

  R.calendar = () => {
    const p = PG('calendar'), trail = [['Home', '/'], ['Training Calendar', '/training-calendar']];
    const rows = courses().map((c) => `<div class="cal-row"><div><h3><a href="/courses/${c.slug}">${e(c.name)}</a></h3></div><dl><dt>Structure</dt><dd>${e(c.structure || '')}</dd></dl><dl><dt>Next intake</dt><dd><span class="pill">${e(c.intake || 'Dates on request')}</span></dd></dl><a class="btn btn-ghost" href="/register#${c.slug}">Ask about the next intake</a></div>`).join('');
    const body = `<section class="page-hero"><div class="wrap">${crumbs(trail)}<h1>${e(p.h1)}</h1><p class="lead">${e(p.lead)}</p></div></section>
<section class="sec"><div class="wrap">${head(p.listHeading, p.listLead)}<div class="cal">${rows}</div></div></section>
<section class="sec sec-mist"><div class="wrap">${head(p.stepsHeading)}<ol class="steps">${(p.steps || []).map((s) => `<li><h3>${e(s.title)}</h3><p>${e(s.text)}</p></li>`).join('')}</ol></div></section>
${where(false)}
<section class="sec sec-mist"><div class="wrap">${head(p.teamHeading, p.teamLead)}<div class="story" style="margin-top:8px"><div><a class="btn" href="/contact">Plan training for your team</a></div><div class="story-media">${shot(p.teamPhoto)}</div></div></div></section>
${faqSec(p.faq, p.faqHeading, null, false)}
${cta()}`;
    return page({ path: '/training-calendar', title: p.seoTitle, desc: p.seoDesc, body, current: '/training-calendar', schema: [crumbsSchema(trail), faqSchema(p.faq)] });
  };

  R.register = () => {
    const p = PG('register'), trail = [['Home', '/'], ['Register', '/register']];
    const opts = courses().map((c) => `<option value="${e(c.name)}" data-slug="${c.slug}">${e(c.name)}</option>`).join('');
    const countries = lines(S().countries).map((n) => `<option>${e(n)}</option>`).join('') + '<option>Another country</option>';
    const body = `<section class="page-hero"><div class="wrap">${crumbs(trail)}<h1>${e(p.h1)}</h1><p class="lead">${e(p.lead)}</p></div></section>
<div class="wrap form-layout"><div>
  <form data-form="register" novalidate>${HP}
    <div class="field"><label for="course">Course</label><select id="course" name="course" data-label="Course" required><option value="">Choose a course</option>${opts}</select></div>
    <fieldset><legend>You are registering as</legend><div class="choices">
      <label for="as-individual"><input type="radio" id="as-individual" name="registering_as" data-label="Registering as" value="An individual" checked> An individual</label>
      <label for="as-team"><input type="radio" id="as-team" name="registering_as" data-label="Registering as" value="A company team"> A company team</label></div></fieldset>
    <div class="row2"><div class="field"><label for="name">Full name</label><input type="text" id="name" name="name" data-label="Name" autocomplete="name" required></div>
      <div class="field"><label for="job">Job title <span class="opt">(optional)</span></label><input type="text" id="job" name="job_title" data-label="Job title" autocomplete="organization-title"></div></div>
    <div class="row2"><div class="field"><label for="email">Email</label><input type="email" id="email" name="email" data-label="Email" autocomplete="email" required></div>
      <div class="field"><label for="phone">Mobile or WhatsApp number</label><input type="tel" id="phone" name="phone" data-label="Phone" autocomplete="tel" placeholder="With country code" required></div></div>
    <div class="row2" data-team-only hidden><div class="field"><label for="company">Company or organization</label><input type="text" id="company" name="company" data-label="Company" autocomplete="organization"></div>
      <div class="field"><label for="people">Number of participants</label><input type="number" id="people" name="participants" data-label="Participants" min="1" inputmode="numeric"></div></div>
    <div class="row2"><div class="field"><label for="format">Preferred format</label><select id="format" name="format" data-label="Preferred format" required><option value="">Choose a format</option><option>In person in Amman</option><option>Online</option><option>Hybrid</option><option>On-site at our company</option><option>Not sure yet</option></select></div>
      <div class="field"><label for="level">Your experience with this topic</label><select id="level" name="experience" data-label="Experience"><option value="">Choose a level</option><option>New to it</option><option>Some experience</option><option>I work with it regularly</option></select></div></div>
    <div class="row2"><div class="field"><label for="country">Country</label><select id="country" name="country" data-label="Country" autocomplete="country-name" required><option value="">Choose a country</option>${countries}</select></div>
      <div class="field"><label for="city">City <span class="opt">(optional)</span></label><input type="text" id="city" name="city" data-label="City" autocomplete="address-level2"></div></div>
    <div class="field"><label for="notes">Additional notes <span class="opt">(optional)</span></label><textarea id="notes" name="notes" data-label="Notes" placeholder="Your goal, the days that suit you, or questions for the trainers"></textarea></div>
    <label class="check" for="consent"><input type="checkbox" id="consent" name="consent" required><span>I agree to be contacted by ${e(S().siteName)} about this registration, as described in the <a href="/privacy">privacy policy</a>.</span></label>
    <p class="err" role="alert" hidden></p><div><button class="btn" type="submit">Register for this course</button></div>
  </form>${DONE}</div>${contactSide()}</div>
${faqSec(p.faq, p.faqHeading)}`;
    return page({ path: '/register', title: p.seoTitle, desc: p.seoDesc, body, schema: [crumbsSchema(trail), faqSchema(p.faq)] });
  };

  R.contact = () => {
    const p = PG('contact'), trail = [['Home', '/'], ['Contact', '/contact']];
    const body = `<section class="page-hero"><div class="wrap">${crumbs(trail)}<h1>${e(p.h1)}</h1><p class="lead">${e(p.lead)}</p></div></section>
<div class="wrap form-layout"><div>
  <form data-form="contact" novalidate>${HP}
    <div class="row2"><div class="field"><label for="name">Full name</label><input type="text" id="name" name="name" data-label="Name" autocomplete="name" required></div>
      <div class="field"><label for="company">Company <span class="opt">(optional)</span></label><input type="text" id="company" name="company" data-label="Company" autocomplete="organization"></div></div>
    <div class="row2"><div class="field"><label for="email">Email</label><input type="email" id="email" name="email" data-label="Email" autocomplete="email" required></div>
      <div class="field"><label for="phone">Mobile or WhatsApp number</label><input type="tel" id="phone" name="phone" data-label="Phone" autocomplete="tel" placeholder="With country code" required></div></div>
    <div class="field"><label for="topic">What is this about?</label><select id="topic" name="topic" data-label="Topic" required><option value="">Choose a topic</option><option>A course for myself</option><option>Training for my team</option><option>Consultation or speaking</option><option>Something else</option></select></div>
    <div class="field"><label for="message">Your message</label><textarea id="message" name="message" data-label="Message" required></textarea></div>
    <p class="err" role="alert" hidden></p><div class="btn-row"><button class="btn" type="submit">Send message</button><a class="btn btn-ghost" href="/register">Register for a course</a></div>
  </form>${DONE}</div>${contactSide()}</div>
${faqSec(p.faq, p.faqHeading)}`;
    return page({ path: '/contact', title: p.seoTitle, desc: p.seoDesc, body, current: '/contact', schema: [{ '@context': 'https://schema.org', '@type': 'ContactPage', name: 'Contact ' + S().siteName, url: url('/contact'), mainEntity: org() }, crumbsSchema(trail), faqSchema(p.faq)] });
  };

  R.privacy = () => {
    const p = PG('privacy'), trail = [['Home', '/'], ['Privacy policy', '/privacy']];
    const body = `<section class="page-hero"><div class="wrap">${crumbs(trail)}<h1>${e(p.h1)}</h1><p class="lead">${e(p.lead)}</p></div></section>
<div class="wrap" style="padding-block:clamp(40px,6vw,72px)"><article class="prose">${sectionsHtml(p.sections)}</article></div>`;
    return page({ path: '/privacy', title: p.seoTitle, desc: p.seoDesc, body, schema: [crumbsSchema(trail)] });
  };

  R.notFound = () => page({ path: '/404', title: 'Page Not Found | ' + S().siteName, desc: 'This page does not exist.', noindex: true,
    body: `<section class="sec"><div class="wrap" style="display:grid;gap:20px"><h1>This page does not exist</h1><p class="lead">The link may be old or mistyped. Start again from the courses list or the home page.</p><div class="btn-row"><a class="btn" href="/courses">Explore courses</a><a class="btn btn-ghost" href="/">Go to the home page</a></div></div></section>` });

  /* All indexable pages with their SEO fields: used by the sitemap, llms.txt and the admin SEO overview. */
  R.index = () => {
    const pg = store.get('pages');
    const out = [['home', '/', '1.0'], ['courses', '/courses', '0.9'], ['about', '/about', '0.8'], ['trainers', '/trainers', '0.7'], ['clients', '/clients', '0.7'], ['calendar', '/training-calendar', '0.8'], ['register', '/register', '0.8'], ['contact', '/contact', '0.7'], ['privacy', '/privacy', '0.3']]
      .map(([k, p, pr]) => ({ kind: 'page', key: k, path: p, priority: pr, title: (pg[k] || {}).seoTitle, desc: (pg[k] || {}).seoDesc }));
    courses().forEach((c) => out.push({ kind: 'course', key: c.slug, path: '/courses/' + c.slug, priority: '0.9', title: c.seoTitle, desc: c.seoDesc }));
    trainers().forEach((t) => out.push({ kind: 'trainer', key: t.slug, path: '/trainers/' + t.slug, priority: '0.6', title: t.seoTitle, desc: t.seoDesc }));
    return out;
  };
  R.sitemap = () => {
    const day = String((store.get('meta') || {}).updatedAt || new Date().toISOString()).slice(0, 10);
    return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
      + R.index().map((p) => `  <url><loc>${e(url(p.path))}</loc><lastmod>${day}</lastmod><changefreq>monthly</changefreq><priority>${p.priority}</priority></url>`).join('\n') + '\n</urlset>\n';
  };
  R.robots = () => S().noindex ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${url('/sitemap.xml')}\n`;
  R.llms = () => {
    const s = S(), L = ['# ' + s.siteName, '', '> ' + s.llmsIntro, '', 'Key facts:', '', '- Location: ' + s.address, '- Contact: ' + s.email + ', ' + s.phone, '- Countries served: ' + lines(s.countries).join(', ')];
    lines(s.llmsFacts).forEach((f) => L.push('- ' + f));
    if (trainers().length) L.push('- Trainers: ' + trainers().map((t) => t.name).join(', '));
    L.push('', '## Courses', '');
    courses().forEach((c) => L.push(`- [${c.name}](${url('/courses/' + c.slug)}): ${c.tagline}`));
    L.push('', '## Trainers', '');
    trainers().forEach((t) => L.push(`- [${t.name}](${url('/trainers/' + t.slug)}): ${short(t)}. ${t.card}`));
    L.push('', '## Academy', '', `- [About](${url('/about')}): Who we are, how we teach and who we train`, `- [Our trainers](${url('/trainers')}): The practitioners who teach at the Academy`,
      `- [Our clients](${url('/clients')}): Organizations that have worked with and been trained by Relevancy`, `- [Training Calendar](${url('/training-calendar')}): Courses open for registration and how intakes are scheduled`,
      `- [Register for a course](${url('/register')}): Registration request form for individuals and company teams`, `- [Contact](${url('/contact')}): Address, email, phone and inquiry form`, '');
    if (s.agencyUrl) L.push('## Optional', '', `- [${s.agencyName}](${s.agencyUrl}): The digital marketing and AI consultancy behind the Academy`, '');
    return L.join('\n');
  };
  R.wordCount = wordCount;
  return R;
};
