/* Relevancy Academy CMS: admin panel. Plain JavaScript, no build step. */
(function () {
  'use strict';
  var S = null, dirty = false;
  var $ = function (s) { return document.querySelector(s); };
  function h(tag, attrs) {
    var el = document.createElement(tag), i, k;
    for (k in (attrs || {})) {
      if (k === 'class') el.className = attrs[k];
      else if (k === 'text') el.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] === true) el.setAttribute(k, '');
      else if (attrs[k] !== false && attrs[k] != null) el.setAttribute(k, attrs[k]);
    }
    for (i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      (Array.isArray(c) ? c : [c]).forEach(function (x) { if (x != null && x !== false) el.appendChild(typeof x === 'string' ? document.createTextNode(x) : x); });
    }
    return el;
  }
  function toast(msg, err) { var t = $('#toast'); t.textContent = msg; t.className = 'show' + (err ? ' err' : ''); clearTimeout(toast.t); toast.t = setTimeout(function () { t.className = ''; }, err ? 6000 : 2600); }
  function api(path, method, body, raw) {
    var opt = { method: method || 'GET', headers: { 'X-CSRF-Token': S ? S.csrf : '' } };
    if (body !== undefined) { opt.body = raw ? body : JSON.stringify(body); if (!raw) opt.headers['Content-Type'] = 'application/json'; }
    return fetch('/admin/api' + path, opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401) { location.reload(); throw new Error('Signed out'); }
        if (!r.ok) throw new Error(j.error || 'The request failed (' + r.status + ').');
        return j;
      });
    }).catch(function (e) { toast(e.message, true); throw e; });
  }
  function setDirty(v) { dirty = v; var b = $('#save'); if (b) b.disabled = !v; }
  window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  function save(col, value, msg) {
    return api('/' + col, 'PUT', value).then(function (r) { S[col] = r.value; S.seo = r.seo; S.words = r.words; setDirty(false); toast(msg || 'Saved. The website is updated.'); return r; });
  }
  function saveButton(col, getValue, after) {
    return h('button', { class: 'btn', id: 'save', disabled: true, type: 'button', onclick: function () { save(col, getValue()).then(function () { if (after) after(); }); } }, 'Save changes');
  }

  /* ---------- image upload ---------- */
  function shrink(file) {
    return new Promise(function (resolve) {
      if (file.size < 350000 || file.type === 'image/gif') return resolve(file);
      var img = new Image(), u = URL.createObjectURL(file);
      img.onload = function () {
        var k = Math.min(1, 1800 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
        c.toBlob(function (b) { resolve(b && b.size < file.size ? b : file); }, 'image/webp', 0.84);
      };
      img.onerror = function () { resolve(file); };
      img.src = u;
    });
  }
  function upload(file) {
    return shrink(file).then(function (blob) { return api('/upload?name=' + encodeURIComponent(file.name), 'POST', blob, true); }).then(function (r) { S.media = r.media; return r.url; });
  }
  function pickFile(multiple, cb) {
    var inp = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif,image/avif', multiple: multiple });
    inp.addEventListener('change', function () {
      var files = Array.prototype.slice.call(inp.files), chain = Promise.resolve(), urls = [];
      if (!files.length) return;
      toast('Uploading ' + files.length + (files.length > 1 ? ' images…' : ' image…'));
      files.forEach(function (f) { chain = chain.then(function () { return upload(f).then(function (u) { urls.push(u); }); }); });
      chain.then(function () { toast('Uploaded.'); cb(urls); });
    });
    inp.click();
  }
  function library(cb) {
    var m = $('#modal'); m.hidden = false; m.innerHTML = '';
    var grid = h('div', { class: 'media' }, S.media.slice().reverse().map(function (x) {
      return h('figure', {}, h('div', { class: 'ph', style: 'background-image:url(' + x.url + ')', onclick: function () { m.hidden = true; cb(x.url); } }), h('figcaption', {}, x.name));
    }));
    m.appendChild(h('div', { class: 'box' }, h('div', { class: 'bar' }, h('h2', { text: 'Choose an image' }), h('button', { class: 'btn ghost small', type: 'button', onclick: function () { m.hidden = true; } }, 'Close')),
      S.media.length ? grid : h('p', { class: 'hint', text: 'No uploaded images yet. Use Upload to add one.' })));
  }

  /* ---------- form builder ---------- */
  var ICONS = ['dm', 'ads', 'seo', 'biz', 'film', 'agent', 'person', 'hands', 'pin', 'mail', 'phone', 'mods', 'table', 'tools', 'check', 'mark', 'faq', 'cert'];
  var ICON_NAMES = { dm: 'Growth line', ads: 'Ad frame', seo: 'Search lens', biz: 'Rising bars', film: 'Clapperboard', agent: 'Connected nodes', person: 'Person', hands: 'Screen check', pin: 'Map pin', mail: 'Envelope', phone: 'Phone', mods: 'List', table: 'Table', tools: 'Tools', check: 'Check circle', mark: 'Relevancy arrow', faq: 'Speech bubble', cert: 'Certificate' };
  function changed() { setDirty(true); }
  function imageInput(get, set) {
    var thumb = h('div', { class: 'thumb' }), inp = h('input', { type: 'text', value: get() || '', placeholder: '/uploads/… or /assets/img/…' });
    function show() { thumb.style.backgroundImage = inp.value ? 'url(' + inp.value + ')' : 'none'; }
    function put(u) { inp.value = u; set(u); show(); changed(); }
    inp.addEventListener('input', function () { set(inp.value.trim()); show(); changed(); });
    show();
    return h('div', { class: 'imgf' }, thumb, h('div', {}, inp, h('div', { class: 'row' },
      h('button', { class: 'btn ghost small', type: 'button', onclick: function () { pickFile(false, function (u) { put(u[0]); }); } }, 'Upload'),
      h('button', { class: 'btn ghost small', type: 'button', onclick: function () { library(put); } }, 'Choose from library'))));
  }
  function field(spec, obj) {
    var k = spec.k, t = spec.type || 'text', wrap = h('div', { class: 'f' }), lab, inp, cnt;
    if (t === 'bool') {
      inp = h('input', { type: 'checkbox' }); inp.checked = obj[k] === undefined ? !!spec.def : !!obj[k];
      inp.addEventListener('change', function () { obj[k] = inp.checked; changed(); });
      wrap.appendChild(h('label', { class: 'check' }, inp, spec.label));
    } else if (t === 'list') {
      if (!Array.isArray(obj[k])) obj[k] = [];
      var box = h('div', { class: 'list' });
      var draw = function (openIndex) {
        box.innerHTML = '';
        obj[k].forEach(function (item, i) {
          var title = h('span', { class: 't' });
          var name = function () { var v = spec.title ? spec.title(item) : item[spec.fields[0].k]; title.textContent = (v && String(v).slice(0, 90)) || (spec.one || 'Item') + ' ' + (i + 1); };
          var move = function (d) { return function (ev) { ev.preventDefault(); var j = i + d; if (j < 0 || j >= obj[k].length) return; obj[k].splice(j, 0, obj[k].splice(i, 1)[0]); changed(); draw(j); }; };
          var body = h('div', { class: 'body' }, spec.fields.map(function (f) { return field(f, item); }));
          body.addEventListener('input', name);
          name();
          box.appendChild(h('details', { class: 'item', open: i === openIndex }, h('summary', {}, title, h('span', { class: 'tools' },
            h('button', { type: 'button', title: 'Move up', onclick: move(-1) }, '↑'), h('button', { type: 'button', title: 'Move down', onclick: move(1) }, '↓'),
            h('button', { type: 'button', title: 'Remove', onclick: function (ev) { ev.preventDefault(); if (confirm('Remove this ' + (spec.one || 'item').toLowerCase() + '?')) { obj[k].splice(i, 1); changed(); draw(); } } }, '✕'))), body));
        });
        box.appendChild(h('div', {}, h('button', { class: 'btn ghost small', type: 'button', onclick: function () { obj[k].push(JSON.parse(JSON.stringify(spec.blank || {}))); changed(); draw(obj[k].length - 1); } }, '+ Add ' + (spec.one || 'item').toLowerCase())));
      };
      draw();
      wrap.appendChild(h('div', { class: 'lab' }, spec.label)); if (spec.help) wrap.appendChild(h('p', { class: 'help', text: spec.help })); wrap.appendChild(box);
      return wrap;
    } else if (t === 'photo') {
      if (!obj[k] || typeof obj[k] !== 'object') obj[k] = { src: '', alt: '' };
      wrap.appendChild(h('div', { class: 'lab' }, spec.label));
      wrap.appendChild(imageInput(function () { return obj[k].src; }, function (v) { obj[k].src = v; }));
      wrap.appendChild(field({ k: 'alt', label: 'Image description (alt text and caption)' }, obj[k]));
    } else if (t === 'image') {
      wrap.appendChild(h('div', { class: 'lab' }, spec.label));
      wrap.appendChild(imageInput(function () { return obj[k]; }, function (v) { obj[k] = v; }));
    } else if (t === 'checks') {
      if (!Array.isArray(obj[k])) obj[k] = [];
      wrap.appendChild(h('div', { class: 'lab' }, spec.label));
      wrap.appendChild(h('div', { class: 'checks' }, spec.options().map(function (o) {
        var c = h('input', { type: 'checkbox' }); c.checked = obj[k].indexOf(o[0]) > -1;
        c.addEventListener('change', function () { obj[k] = obj[k].filter(function (x) { return x !== o[0]; }); if (c.checked) obj[k].push(o[0]); changed(); });
        return h('label', { class: 'check' }, c, o[1]);
      })));
    } else {
      if (t === 'select' || t === 'icon') {
        var opts = t === 'icon' ? ICONS.map(function (i) { return [i, ICON_NAMES[i]]; }) : spec.options;
        inp = h('select', {}, opts.map(function (o) { return h('option', { value: o[0] }, o[1]); })); inp.value = obj[k] || opts[0][0]; if (obj[k] === undefined) obj[k] = inp.value;
      } else if (t === 'textarea') inp = h('textarea', { rows: spec.rows || 3, dir: 'auto' });
      else inp = h('input', { type: 'text', dir: 'auto' });
      if (t !== 'select' && t !== 'icon') inp.value = obj[k] == null ? (spec.def || '') : obj[k];
      if (spec.placeholder) inp.placeholder = spec.placeholder;
      lab = h('label', {}, h('span', { text: spec.label }));
      if (spec.max) { cnt = h('span', { class: 'cnt' }); lab.appendChild(cnt); }
      var count = function () { if (cnt) { var n = inp.value.length; cnt.textContent = n + ' / ' + spec.max; cnt.className = 'cnt' + (n > spec.max ? ' over' : ''); } };
      inp.addEventListener(t === 'select' || t === 'icon' ? 'change' : 'input', function () { obj[k] = inp.value; count(); changed(); });
      count();
      wrap.appendChild(lab); wrap.appendChild(inp);
    }
    if (spec.help && t !== 'list') wrap.appendChild(h('p', { class: 'help', text: spec.help }));
    return wrap;
  }
  function form(groups, obj) {
    return groups.map(function (g) {
      var kids = g.fields.map(function (f) { return field(f, obj); });
      return h('section', { class: 'card' }, h('h2', { text: g.title }), g.note ? h('p', { class: 'hint', text: g.note }) : null, g.cols ? h('div', { class: 'grid2' }, kids) : kids);
    });
  }

  /* ---------- schemas ---------- */
  var SEO = { title: 'SEO', note: 'Shown in Google results and when the page is shared. Keep the title under 60 characters and the description under 160.', fields: [
    { k: 'seoTitle', label: 'Meta title', max: 60 }, { k: 'seoDesc', label: 'Meta description', type: 'textarea', rows: 2, max: 160 }] };
  var FAQ = { k: 'faq', label: 'Questions and answers', type: 'list', one: 'Question', blank: { q: '', a: '' }, fields: [{ k: 'q', label: 'Question' }, { k: 'a', label: 'Answer', type: 'textarea', rows: 3 }] };
  var HERO = { title: 'Page header', fields: [{ k: 'h1', label: 'Main heading (H1)' }, { k: 'lead', label: 'Intro text', type: 'textarea', rows: 3 }] };
  var BLOCK_HELP = 'Paragraph: blank line between paragraphs. Bullet list and Tags: one per line. Cards: "Title | text" per line. Modules: "Title | description | hands-on activity" per line. Table: first line is the header row, cells separated by " | ".';
  var SECTIONS = { k: 'sections', label: 'Content sections', type: 'list', one: 'Section', help: BLOCK_HELP, blank: { heading: '', blocks: [{ type: 'p', text: '' }] }, fields: [
    { k: 'heading', label: 'Section heading (H2)' },
    { k: 'blocks', label: 'Blocks', type: 'list', one: 'Block', blank: { type: 'p', text: '' }, title: function (b) { return ({ p: 'Paragraph', ul: 'Bullet list', h3: 'Subheading', tags: 'Tags', cards: 'Cards', modules: 'Modules', table: 'Table' }[b.type] || 'Block') + ': ' + String(b.text || '').slice(0, 60); }, fields: [
      { k: 'type', label: 'Block type', type: 'select', options: [['p', 'Paragraph'], ['ul', 'Bullet list'], ['h3', 'Subheading'], ['cards', 'Cards'], ['modules', 'Modules with activities'], ['table', 'Table'], ['tags', 'Tags']] },
      { k: 'text', label: 'Content', type: 'textarea', rows: 6 }] }] };
  var cardsList = function (k, label, icon) { return { k: k, label: label, type: 'list', one: 'Card', blank: icon ? { icon: 'mark', title: '', text: '' } : { title: '', text: '' }, title: function (x) { return x.title; },
    fields: (icon ? [{ k: 'icon', label: 'Icon', type: 'icon' }] : []).concat([{ k: 'title', label: 'Title' }, { k: 'text', label: 'Text', type: 'textarea', rows: 2 }]) }; };
  var photoList = function (k, label) { return { k: k, label: label, type: 'list', one: 'Photo', blank: { src: '', alt: '' }, title: function (x) { return x.alt || x.src; }, fields: [{ k: 'self', label: 'Photo', type: 'photoSelf' }] }; };
  var figures = { k: 'figures', label: 'Numbers band', type: 'list', one: 'Number', blank: { n: '', label: '' }, title: function (x) { return x.n + ' ' + x.label; }, fields: [{ k: 'n', label: 'Number' }, { k: 'label', label: 'Label' }] };
  var faqGroup = { title: 'FAQ', fields: [{ k: 'faqHeading', label: 'FAQ heading' }, FAQ] };
  var trainerOptions = function () { return S.trainers.map(function (t) { return [t.slug, t.name]; }); };

  var COURSE = [
    { title: 'Basics', cols: true, fields: [{ k: 'name', label: 'Course name' }, { k: 'slug', label: 'URL slug', help: 'Used in the address: /courses/your-slug. Lowercase letters, numbers and dashes.' },
      { k: 'icon', label: 'Icon', type: 'icon' }, { k: 'published', label: 'Published on the website', type: 'bool' },
      { k: 'structure', label: 'Structure (shown in the Training Calendar)' }, { k: 'intake', label: 'Next intake label', help: 'For example "Dates on request".' }] },
    { title: 'Card and header', fields: [{ k: 'tagline', label: 'Short description (course cards and llms.txt)', type: 'textarea', rows: 2 }, { k: 'h1', label: 'Main heading (H1)' }, { k: 'lead', label: 'Intro text', type: 'textarea', rows: 3 }, { k: 'photo', label: 'Course photo', type: 'photo' }] },
    { title: 'Trainers', fields: [{ k: 'trainers', label: 'Who teaches this course', type: 'checks', options: trainerOptions }] },
    { title: 'Course at a glance', fields: [{ k: 'facts', label: 'Facts', type: 'list', one: 'Fact', blank: { label: '', value: '' }, title: function (x) { return x.label + ': ' + x.value; }, help: 'Facts labelled Level, Format, You leave with, Includes and Certificate also appear in the course header.', fields: [{ k: 'label', label: 'Label' }, { k: 'value', label: 'Value' }] }] },
    { title: 'Course content', fields: [SECTIONS] }, { title: 'FAQ', fields: [FAQ] }, SEO];
  var TRAINER = [
    { title: 'Basics', cols: true, fields: [{ k: 'name', label: 'Full name' }, { k: 'first', label: 'First name' }, { k: 'slug', label: 'URL slug', help: 'Used in the address: /trainers/your-slug.' }, { k: 'published', label: 'Published on the website', type: 'bool' }] },
    { title: 'Title and intro', fields: [{ k: 'role', label: 'Full title', help: 'Separate parts with " | ". Each part becomes a badge on the profile page.' }, { k: 'roleShort', label: 'Short title (small spaces)' }, { k: 'kicker', label: 'Line under the title (for example where they are based)' },
      { k: 'lead', label: 'Profile intro', type: 'textarea', rows: 3 }, { k: 'card', label: 'Short bio (trainer cards)', type: 'textarea', rows: 3 }, { k: 'photo', label: 'Portrait (shown in black and white)', type: 'image' }, { k: 'quote', label: 'Quote', type: 'textarea', rows: 2 }] },
    { title: 'Numbers', fields: [{ k: 'stats', label: 'Statistics', type: 'list', one: 'Number', blank: { n: '', label: '' }, title: function (x) { return x.n + ' ' + x.label; }, fields: [{ k: 'n', label: 'Number' }, { k: 'label', label: 'Label' }] }] },
    { title: 'Direct contact', fields: [{ k: 'contact', label: 'Contact lines', type: 'list', one: 'Line', blank: { label: '', text: '', href: '' }, title: function (x) { return x.label + ': ' + x.text; }, fields: [{ k: 'label', label: 'Label' }, { k: 'text', label: 'Text shown' }, { k: 'href', label: 'Link (https://, mailto: or tel:)' }] },
      { k: 'sameAs', label: 'Profile links for search engines (one per line)', type: 'textarea', rows: 2 }] },
    { title: 'Profile content', fields: [SECTIONS] }, { title: 'FAQ', fields: [FAQ] }, SEO];
  var PAGES = {
    home: { name: 'Home', path: '/', groups: [HERO, { title: 'Hero and numbers', fields: [{ k: 'partnerLine', label: 'Line beside the Google Partner badge' }, figures] },
      { title: 'Sections', cols: true, fields: [{ k: 'coursesHeading', label: 'Courses heading' }, { k: 'coursesLead', label: 'Courses intro' }, { k: 'trainersHeading', label: 'Trainers heading' }, { k: 'trainersLead', label: 'Trainers intro' }, { k: 'galleryHeading', label: 'Gallery heading' }, { k: 'galleryLead', label: 'Gallery intro' }] },
      { title: 'Photo gallery', fields: [photoList('gallery', 'Training photos')] }, faqGroup, SEO] },
    courses: { name: 'Courses', path: '/courses', groups: [HERO, { title: 'Who our courses are for', fields: [{ k: 'whoHeading', label: 'Heading' }, { k: 'whoLead', label: 'Intro' }, cardsList('who', 'Audience cards'), photoList('photos', 'Photos beside the cards'), { k: 'howHeading', label: '"How every course works" heading' }] }, faqGroup, SEO] },
    about: { name: 'About Relevancy', path: '/about', groups: [HERO, { title: 'Header photos and numbers', fields: [{ k: 'heroPhoto1', label: 'Main photo', type: 'photo' }, { k: 'heroPhoto2', label: 'Small overlapping photo', type: 'photo' }, figures] },
      { title: 'Story', fields: [{ k: 'storyHeading', label: 'Heading' }, { k: 'story', label: 'Story text (blank line between paragraphs)', type: 'textarea', rows: 8 }, { k: 'quote', label: 'Highlighted quote' }, { k: 'quoteBy', label: 'Quote caption' }, { k: 'storyAfter', label: 'Text after the quote', type: 'textarea', rows: 4 }, photoList('storyPhotos', 'Photos beside the story')] },
      { title: 'Who we train', fields: [{ k: 'whoHeading', label: 'Heading' }, { k: 'whoLead', label: 'Intro', type: 'textarea', rows: 3 }, cardsList('who', 'Cards', true)] },
      { title: 'After a course', fields: [{ k: 'keepHeading', label: 'Heading' }, { k: 'keepLead', label: 'Intro' }, cardsList('keep', 'Cards', true)] },
      { title: 'Photo gallery', fields: [{ k: 'galleryHeading', label: 'Heading' }, { k: 'galleryLead', label: 'Intro', type: 'textarea', rows: 2 }, photoList('gallery', 'Training photos')] }, { title: 'Trainers', fields: [{ k: 'trainersHeading', label: 'Heading' }] }, faqGroup, SEO] },
    trainers: { name: 'Trainers', path: '/trainers', groups: [HERO, { title: 'Header', fields: [{ k: 'photo', label: 'Header photo', type: 'photo' }, { k: 'trioHeading', label: 'Heading above the three strengths' }] }, faqGroup, SEO] },
    clients: { name: 'Clients', path: '/clients', groups: [HERO, { title: 'Sectors', fields: [{ k: 'sectorsHeading', label: 'Heading' }, { k: 'sectorsLead', label: 'Intro', type: 'textarea', rows: 2 }, cardsList('sectors', 'Sector cards', true)] },
      { title: 'Photo gallery', fields: [{ k: 'galleryHeading', label: 'Heading' }, { k: 'galleryLead', label: 'Intro' }, photoList('gallery', 'Photos')] }, { title: 'Closing call to action', fields: [{ k: 'ctaHeading', label: 'Heading' }, { k: 'ctaText', label: 'Text', type: 'textarea', rows: 2 }] }, faqGroup, SEO] },
    calendar: { name: 'Training Calendar', path: '/training-calendar', groups: [HERO, { title: 'Course list', note: 'Each course row comes from the course itself: edit its Structure and Next intake label under Courses.', fields: [{ k: 'listHeading', label: 'Heading' }, { k: 'listLead', label: 'Intro' }] },
      { title: 'How scheduling works', fields: [{ k: 'stepsHeading', label: 'Heading' }, cardsList('steps', 'Steps')] }, { title: 'Company teams', fields: [{ k: 'teamHeading', label: 'Heading' }, { k: 'teamLead', label: 'Text', type: 'textarea', rows: 4 }, { k: 'teamPhoto', label: 'Photo', type: 'photo' }] }, faqGroup, SEO] },
    register: { name: 'Register', path: '/register', groups: [HERO, faqGroup, SEO] },
    contact: { name: 'Contact', path: '/contact', groups: [HERO, faqGroup, SEO] },
    privacy: { name: 'Privacy policy', path: '/privacy', groups: [HERO, { title: 'Policy text', note: 'Have this text reviewed against the privacy laws of the countries you serve before launch.', fields: [SECTIONS] }, SEO] },
    shared: { name: 'Shared sections', path: null, groups: [
      { title: 'What makes us different', note: 'Used on Home, Courses, About and Trainers.', fields: [{ k: 'diffHeading', label: 'Heading' }, { k: 'diffLead', label: 'Intro' }, cardsList('diff', 'Strengths', true)] },
      { title: 'Countries', note: 'Used on Home, About and the Training Calendar.', fields: [{ k: 'placesHeading', label: 'Heading' }, { k: 'placesLead', label: 'Intro' }, cardsList('places', 'Country cards')] },
      { title: 'Google Premier Partner band', fields: [{ k: 'partnerHeading', label: 'Heading' }, { k: 'partnerText', label: 'Text', type: 'textarea', rows: 3 }] },
      { title: 'Client logo strip', fields: [{ k: 'clientsHeading', label: 'Heading' }, { k: 'clientsLead', label: 'Intro' }] },
      { title: 'Closing call to action', fields: [{ k: 'ctaHeading', label: 'Heading' }, { k: 'ctaText', label: 'Text', type: 'textarea', rows: 2 }] },
      { title: 'Mega menu', note: 'The menu lists published courses and trainers automatically. These texts fill its side panels.', fields: [{ k: 'megaCoursesTitle', label: 'Courses menu: side title' }, { k: 'megaCoursesText', label: 'Courses menu: side text', type: 'textarea', rows: 2 }, { k: 'megaAboutText', label: 'About menu: side text', type: 'textarea', rows: 2 }] },
      { title: 'FAQ side panel', fields: [{ k: 'faqIntro', label: 'Default intro under FAQ headings' }, { k: 'faqAskTitle', label: 'Box title' }, { k: 'faqAskText', label: 'Box text' }, { k: 'trainersSectionLead', label: 'Intro above trainers on course pages', type: 'textarea', rows: 2 }] }] }
  };
  var SETTINGS = [
    { title: 'Company', cols: true, fields: [{ k: 'siteName', label: 'Academy name' }, { k: 'baseUrl', label: 'Website address', help: 'Your live domain, for example https://academy.relevancy.agency. Used in canonical links, the sitemap and llms.txt.' }, { k: 'agencyName', label: 'Parent company name' }, { k: 'agencyUrl', label: 'Parent company website' }] },
    { title: 'Contact details', cols: true, note: 'These details appear in the header, footer, contact page, structured data and llms.txt. In any text on the site you can write {{email}}, {{phone}} or {{address}} and the current value is filled in.', fields: [{ k: 'email', label: 'Email' }, { k: 'phone', label: 'Phone (as shown)' }, { k: 'whatsapp', label: 'WhatsApp number', help: 'Digits only with country code, for example 962790993224.' }, { k: 'mapsUrl', label: 'Google Maps link' },
      { k: 'address', label: 'Full address (as shown)' }, { k: 'street', label: 'Street address (for search engines)' }, { k: 'city', label: 'City' }, { k: 'countryCode', label: 'Country code (JO, SA, QA, AE…)' }] },
    { title: 'Social media', cols: true, note: 'Shown as icons in the footer and sent to search engines as the academy\'s official profiles. Clear a field to hide that icon.', fields: [{ k: 'socialInstagram', label: 'Instagram', def: 'https://www.instagram.com/relevancyagency/' }, { k: 'socialFacebook', label: 'Facebook', def: 'https://www.facebook.com/p/Relevancy-Agency-61566306347416/' }, { k: 'socialLinkedin', label: 'LinkedIn', def: 'https://www.linkedin.com/company/relevancy-agency' }] },
    { title: 'Countries served', fields: [{ k: 'countries', label: 'Countries (one per line)', type: 'textarea', rows: 4, help: 'Used in the registration form, structured data for search engines and llms.txt.' }] },
    { title: 'Brand images', fields: [{ k: 'logo', label: 'Logo', type: 'image' }, { k: 'logoWhite', label: 'Logo for dark backgrounds', type: 'image' }, { k: 'partnerBadge', label: 'Google Partner badge', type: 'image' }, { k: 'shareImage', label: 'Default social share image', type: 'image' }] },
    { title: 'Chat assistant and WhatsApp', note: 'The assistant answers visitors from the content of this website (courses, trainers, FAQs and contact details) in English and Arabic. Its wording is under Arabic > Interface texts (keys starting with chat_ and chip_).', fields: [{ k: 'chatEnabled', label: 'Show the chat assistant on every page', type: 'bool', def: true }, { k: 'whatsappButton', label: 'Show the floating WhatsApp button (uses the WhatsApp number above)', type: 'bool', def: true },
      { k: 'chatAI', label: 'Answer with Gemini AI when connected', type: 'bool', def: true, help: 'Needs the secret GEMINI_API_KEY on the server (Replit: Tools > Secrets). Gemini answers only from this website. Without a key, or if the AI service is unavailable, the assistant uses the built-in site search. The Dashboard shows which mode is active.' },
      { k: 'chatInstructions', label: 'Extra instructions for the AI assistant (optional)', type: 'textarea', rows: 3, help: 'For example the tone to use, or what to suggest when visitors ask about fees. Do not put prices here unless you want the assistant to quote them.' }] },
    { title: 'Design', fields: [{ k: 'animatedBackground', label: 'Animated network background and page motion', type: 'bool', def: true, help: 'Moving dots and connecting lines behind every page. Visitors who turn on "reduce motion" on their device see a still version.' }] },
    { title: 'Footer', fields: [{ k: 'footerAbout', label: 'Footer description', type: 'textarea', rows: 2 }, { k: 'copyright', label: 'Copyright line' }, { k: 'footerBase', label: 'Right-hand footer line' }] },
    { title: 'Leads', fields: [{ k: 'webhookUrl', label: 'Send every new lead to this webhook (optional)', help: 'Paste a Zapier, Make.com or CRM webhook address to forward leads to email, WhatsApp or a spreadsheet.' }] },
    { title: 'Search engines and AI', fields: [{ k: 'noindex', label: 'Hide the whole website from search engines (use while testing)', type: 'bool' }, { k: 'googleVerification', label: 'Google Search Console verification code', def: 'RMGhaKnXyOGRGkQaymlrxJlgJM8Mi-FJpM0VXNrGn5k', help: 'Only the code inside content="…" of the google-site-verification tag.' }, { k: 'orgDescription', label: 'Organization description (structured data)', type: 'textarea', rows: 2 }, { k: 'certificate', label: 'Certificate awarded (structured data)' },
      { k: 'llmsIntro', label: 'llms.txt summary', type: 'textarea', rows: 3 }, { k: 'llmsFacts', label: 'llms.txt key facts (one per line)', type: 'textarea', rows: 6 }, { k: 'headHtml', label: 'Tracking code for the <head> (Google Analytics, Tag Manager, Meta Pixel)', type: 'textarea', rows: 5 }] }];

  /* photoSelf: a list item that is itself a {src, alt} photo */
  var baseField = field;
  field = function (spec, obj) {
    if (spec.type !== 'photoSelf') return baseField(spec, obj);
    return h('div', { class: 'f' }, imageInput(function () { return obj.src; }, function (v) { obj.src = v; }), baseField({ k: 'alt', label: 'Image description (alt text and caption)' }, obj));
  };

  /* ---------- views ---------- */
  var V = {};
  function setTop(title, actions) { $('#title').textContent = title; var a = $('#actions'); a.innerHTML = ''; (actions || []).forEach(function (x) { if (x) a.appendChild(x); }); }
  function show(nodes) { var v = $('#view'); v.innerHTML = ''; (Array.isArray(nodes) ? nodes : [nodes]).forEach(function (n) { if (n) v.appendChild(n); }); window.scrollTo(0, 0); }
  var fmt = function (iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
  var link = function (text, href, cls) { return h('a', { href: href, class: cls || '' }, text); };

  V.dashboard = function () {
    setTop('Dashboard', [link('View website', '/', 'btn ghost')]);
    show([h('div', { class: 'stats' },
      h('a', { class: 'stat', href: '#leads' }, h('b', { text: String(S.leadStats.fresh) }), 'New leads'), h('a', { class: 'stat', href: '#leads' }, h('b', { text: String(S.leadStats.total) }), 'Leads in total'),
      h('a', { class: 'stat', href: '#courses' }, h('b', { text: String(S.courses.length) }), 'Courses'), h('a', { class: 'stat', href: '#trainers' }, h('b', { text: String(S.trainers.length) }), 'Trainers'),
      h('a', { class: 'stat', href: '#clients' }, h('b', { text: String(S.clients.length) }), 'Client logos')),
      S.settings.noindex ? h('p', { class: 'notice', text: 'The website is hidden from search engines. Turn this off under Settings when you are ready to launch.' }) : null,
      !/^(localhost|127\.)/.test(location.hostname) && String(S.settings.baseUrl).replace(/^https?:\/\//, '').replace(/\/$/, '') !== location.host ? h('p', { class: 'notice', text: 'The website address in Settings (' + S.settings.baseUrl + ') does not match the address you are using now (' + location.host + '). Canonical links, the sitemap and llms.txt use the address in Settings, so set it to your live domain before launch.' }) : null,
      location.protocol !== 'https:' && !/^(localhost|127\.)/.test(location.hostname) ? h('p', { class: 'notice', text: 'This admin panel is open over an unencrypted connection. Use https so your password and leads are protected in transit.' }) : null,
      h('section', { class: 'card' }, h('h2', { text: 'Site status' }), h('dl', { class: 'kv' },
        h('dt', { text: 'Website address' }), h('dd', { text: S.settings.baseUrl }), h('dt', { text: 'Last content change' }), h('dd', { text: fmt(S.updatedAt) }),
        h('dt', { text: 'Storage' }), h('dd', { text: S.storage === 'replit-kv' ? 'Replit database' : 'Files on this server (data folder)' }), h('dt', { text: 'Chat assistant' }), h('dd', { text: S.settings.chatEnabled === false ? 'Switched off' : S.chatAI && S.settings.chatAI !== false ? 'AI configured (' + S.chatAI + '); falls back if unavailable' : S.chatAI ? 'Site search (AI switched off in Settings)' : 'Site search (no Gemini API key set, AI mode inactive)' }), h('dt', { text: 'Signed in as' }), h('dd', { text: S.user }))),
      h('section', { class: 'card' }, h('h2', { text: 'Quick links' }), h('div', { class: 'bar' }, link('Add a course', '#courses', 'btn ghost'), link('Edit company details', '#settings', 'btn ghost'), link('Check SEO', '#seo', 'btn ghost'), link('sitemap.xml', '/sitemap.xml', 'btn ghost'), link('llms.txt', '/llms.txt', 'btn ghost')))]);
  };

  V.leads = function () {
    setTop('Leads', [link('Export CSV', '/admin/api/leads.csv', 'btn ghost')]);
    api('/leads').then(function (r) {
      var leads = r.leads, q = '', st = '', ty = '', body = h('tbody');
      function draw() {
        body.innerHTML = '';
        var rows = leads.filter(function (l) { return (!st || l.status === st) && (!ty || l.type === ty) && (!q || JSON.stringify(l.fields).toLowerCase().indexOf(q) > -1); });
        rows.forEach(function (l) {
          var f = l.fields || {};
          body.appendChild(h('tr', { class: 'click', onclick: function () { open(l); } }, h('td', { text: fmt(l.createdAt) }), h('td', {}, h('strong', { text: f.name || '' }), h('br'), (f.email || '') + (f.phone ? ' · ' + f.phone : '')),
            h('td', { text: l.type === 'contact' ? 'Contact: ' + (f.topic || '') : (f.course || '') }), h('td', { text: f.country || '' }), h('td', {}, h('span', { class: 'pill ' + l.status, text: l.status }))));
        });
        if (!rows.length) body.appendChild(h('tr', {}, h('td', { colspan: 5, text: leads.length ? 'No leads match these filters.' : 'No leads yet. Registrations and contact messages from the website appear here.' })));
      }
      function open(l) {
        var m = $('#modal'), f = l.fields || {}, notes = h('textarea', { rows: 3 }), status = h('select', {}, ['new', 'contacted', 'enrolled', 'closed'].map(function (s) { return h('option', { value: s }, s); }));
        notes.value = l.notes || ''; status.value = l.status; m.hidden = false; m.innerHTML = '';
        var kv = h('dl', { class: 'kv' }, h('dt', { text: 'Received' }), h('dd', { text: fmt(l.createdAt) }), h('dt', { text: 'Form' }), h('dd', { text: l.type + (l.page ? ' (' + l.page + ')' : '') }), h('dt', { text: 'Website language' }), h('dd', { text: l.lang === 'ar' ? 'Arabic' : 'English' }));
        Object.keys(f).forEach(function (k) { kv.appendChild(h('dt', { text: k.replace(/_/g, ' ') })); kv.appendChild(h('dd', { text: f[k], dir: 'auto' })); });
        m.appendChild(h('div', { class: 'box' }, h('h2', { text: f.name || 'Lead' }), kv, h('div', { class: 'f' }, h('label', { text: 'Status' }), status), h('div', { class: 'f' }, h('label', { text: 'Internal notes' }), notes),
          h('div', { class: 'bar' }, h('button', { class: 'btn', type: 'button', onclick: function () { api('/leads/' + l.id, 'PATCH', { status: status.value, notes: notes.value }).then(function (r) { leads = r.leads; S.leadStats.fresh = leads.filter(function (x) { return x.status === 'new'; }).length; menu(); m.hidden = true; draw(); toast('Lead updated.'); }); } }, 'Save'),
            f.phone ? link('WhatsApp', 'https://wa.me/' + String(f.phone).replace(/\D/g, ''), 'btn ghost') : null, f.email ? link('Email', 'mailto:' + f.email, 'btn ghost') : null,
            h('button', { class: 'btn ghost', type: 'button', onclick: function () { m.hidden = true; } }, 'Close'),
            h('button', { class: 'btn danger', type: 'button', onclick: function () { if (confirm('Delete this lead permanently?')) api('/leads/' + l.id, 'DELETE').then(function (r) { leads = r.leads; S.leadStats.total = leads.length; m.hidden = true; draw(); toast('Lead deleted.'); }); } }, 'Delete'))));
      }
      var search = h('input', { type: 'search', placeholder: 'Search name, email, course…', oninput: function () { q = search.value.toLowerCase(); draw(); } });
      var sel = function (opts, set) { var s = h('select', { onchange: function () { set(s.value); draw(); } }, opts.map(function (o) { return h('option', { value: o[0] }, o[1]); })); return s; };
      draw();
      show([h('div', { class: 'bar' }, search, sel([['', 'All statuses'], ['new', 'New'], ['contacted', 'Contacted'], ['enrolled', 'Enrolled'], ['closed', 'Closed']], function (v) { st = v; }), sel([['', 'All forms'], ['register', 'Registrations'], ['contact', 'Contact messages']], function (v) { ty = v; })),
        h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['Received', 'Person', 'Course or topic', 'Country', 'Status'].map(function (t) { return h('th', { text: t }); }))), body))]);
    });
  };

  function listView(col, one, blank, extra) {
    var items = S[col];
    function persist(msg) { return save(col, items, msg).then(function () { items = S[col]; draw(); }); }
    function draw() {
      setTop(one + 's', [h('button', { class: 'btn', type: 'button', onclick: function () {
        var n = JSON.parse(JSON.stringify(blank)); n.name = 'New ' + one.toLowerCase(); n.slug = 'new-' + one.toLowerCase() + '-' + (items.length + 1); items.push(n);
        persist('Created as a draft. Fill it in and publish it.').then(function () { location.hash = '#' + col + '/' + (S[col].length - 1); });
      } }, '+ Add ' + one.toLowerCase())]);
      var path = col === 'courses' ? '/courses/' : '/trainers/';
      show(h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['Name', 'Address', 'Status', extra.head, ''].map(function (t) { return h('th', { text: t }); }))),
        h('tbody', {}, items.map(function (it, i) {
          var mv = function (d) { return function () { var j = i + d; if (j < 0 || j >= items.length) return; items.splice(j, 0, items.splice(i, 1)[0]); persist('Order saved.'); }; };
          return h('tr', {}, h('td', {}, h('a', { href: '#' + col + '/' + i }, h('strong', { text: it.name }))), h('td', {}, h('a', { href: path + it.slug, target: '_blank', rel: 'noopener', text: path + it.slug })),
            h('td', {}, h('span', { class: 'pill ' + (it.published !== false ? 'good' : ''), text: it.published !== false ? 'Published' : 'Draft' })), h('td', { text: extra.cell(it) }),
            h('td', {}, h('div', { class: 'bar' }, link('Edit', '#' + col + '/' + i, 'btn ghost small'), h('button', { class: 'btn ghost small', type: 'button', title: 'Move up', onclick: mv(-1) }, '↑'), h('button', { class: 'btn ghost small', type: 'button', title: 'Move down', onclick: mv(1) }, '↓'),
              h('button', { class: 'btn ghost small', type: 'button', onclick: function () { var c = JSON.parse(JSON.stringify(it)); c.name += ' (copy)'; c.slug += '-copy'; c.published = false; items.splice(i + 1, 0, c); persist('Duplicated as a draft.'); } }, 'Duplicate'),
              h('button', { class: 'btn danger small', type: 'button', onclick: function () { if (confirm('Delete "' + it.name + '" permanently?')) { items.splice(i, 1); persist('Deleted.'); } } }, 'Delete'))));
        })))));
    }
    draw();
  }
  function editView(col, one, schema, i) {
    var item = S[col][i];
    if (!item) { location.hash = '#' + col; return; }
    var origSlug = item.slug, arCol = col + '_ar';
    var path = (col === 'courses' ? '/courses/' : '/trainers/');
    var words = h('span', { class: 'pill' });
    var count = function () { if (col !== 'courses') return; var n = (item.sections || []).reduce(function (a, s) { return a + (s.blocks || []).reduce(function (b, x) { return b + (String(x.text || '').match(/[\p{L}\p{N}$+%']+/gu) || []).length; }, 0); }, 0); words.textContent = n + ' words'; words.className = 'pill ' + (n >= 1000 ? 'good' : 'bad'); };
    setTop('Edit ' + one.toLowerCase() + ': ' + item.name, [col === 'courses' ? words : null, link('All ' + one.toLowerCase() + 's', '#' + col, 'btn ghost'), link('Arabic version', '#arabic/' + (col === 'courses' ? 'course' : 'trainer') + ':' + item.slug, 'btn ghost'), h('a', { class: 'btn ghost', href: path + item.slug, target: '_blank', rel: 'noopener', text: 'View page' }), saveButton(col, function () { return S[col]; }, function () {
      var now = S[col][i] && S[col][i].slug, tr = S[arCol] || {};
      if (now && now !== origSlug && tr[origSlug]) { tr[now] = tr[origSlug]; delete tr[origSlug]; return save(arCol, tr, 'Saved. The Arabic version moved to the new address.').then(function () { editView(col, one, schema, i); }); }
      editView(col, one, schema, i);
    })]);
    show(form(schema, item)); count(); $('#view').addEventListener('input', count);
  }
  V.courses = function (i) {
    if (i !== undefined) return editView('courses', 'Course', COURSE, Number(i));
    listView('courses', 'Course', { published: false, icon: 'mark', tagline: '', h1: '', lead: '', structure: '', intake: 'Dates on request', facts: [{ label: 'Level', value: '' }, { label: 'Format', value: '' }, { label: 'You leave with', value: '' }, { label: 'Certificate', value: S.settings.certificate || '' }], trainers: [], photo: { src: '', alt: '' }, sections: [{ heading: 'About this course', blocks: [{ type: 'p', text: '' }] }], faq: [], seoTitle: '', seoDesc: '' },
      { head: 'Content', cell: function (c) { return (S.words[c.slug] || 0) + ' words'; } });
  };
  V.trainers = function (i) {
    if (i !== undefined) return editView('trainers', 'Trainer', TRAINER, Number(i));
    listView('trainers', 'Trainer', { published: false, first: '', role: '', roleShort: '', kicker: '', card: '', lead: '', photo: '', stats: [], quote: '', contact: [], sameAs: '', sections: [], faq: [], seoTitle: '', seoDesc: '' },
      { head: 'Courses', cell: function (t) { return String(S.courses.filter(function (c) { return (c.trainers || []).indexOf(t.slug) > -1; }).length); } });
  };
  V.clients = function () {
    var box = { clients: S.clients };
    setTop('Clients', [link('View page', '/clients', 'btn ghost'), h('button', { class: 'btn ghost', type: 'button', onclick: function () { pickFile(true, function (urls) { urls.forEach(function (u) { box.clients.push({ name: '', logo: u }); }); setDirty(true); V.clients.redraw(); toast('Logos added. Type each client name, then save.'); }); } }, 'Upload several logos'), saveButton('clients', function () { return box.clients; }, V.clients)]);
    V.clients.redraw = function () { show(form([{ title: 'Client logos', note: 'Every logo is shown in a box of the same size. For the clearest result, upload logos cropped close to the artwork on a white or transparent background. The order here is the order on the website.', fields: [
      { k: 'clients', label: 'Clients', type: 'list', one: 'Client', blank: { name: '', logo: '' }, title: function (c) { return c.name; }, fields: [{ k: 'name', label: 'Client name' }, { k: 'logo', label: 'Logo', type: 'image' }] }] }], box)); };
    V.clients.redraw();
  };
  V.pages = function (key) {
    if (!key) {
      setTop('Pages');
      return show(h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['Page', 'Address', ''].map(function (t) { return h('th', { text: t }); }))), h('tbody', {}, Object.keys(PAGES).map(function (k) {
        return h('tr', {}, h('td', {}, h('a', { href: '#pages/' + k }, h('strong', { text: PAGES[k].name }))), h('td', { text: PAGES[k].path || 'Used on several pages' }), h('td', {}, link('Edit', '#pages/' + k, 'btn ghost small')));
      })))));
    }
    var def = PAGES[key]; if (!def) { location.hash = '#pages'; return; }
    if (!S.pages[key]) S.pages[key] = {};
    setTop('Edit page: ' + def.name, [link('All pages', '#pages', 'btn ghost'), def.path ? h('a', { class: 'btn ghost', href: def.path, target: '_blank', rel: 'noopener', text: 'View page' }) : null, saveButton('pages', function () { return S.pages; })]);
    show(form(def.groups, S.pages[key]));
  };
  /* ---------- Arabic content ---------- */
  var AR_SKIP = { slug: 1, published: 1, trainers: 1, sameAs: 1 };
  function arGroups(groups, top) {
    return groups.map(function (g) {
      return { title: g.title, note: g.note, cols: g.cols, fields: g.fields.filter(function (f) { return !AR_SKIP[f.k] && !(top && (f.type === 'icon' || f.type === 'image')); }) };
    }).filter(function (g) { return g.fields.length; });
  }
  function clone(x) { return JSON.parse(JSON.stringify(x == null ? null : x)); }
  // start from the English copy so every field is visible, then lay the saved Arabic over it
  function arDraft(en, ar) {
    var out = clone(en) || {};
    Object.keys(ar || {}).forEach(function (k) {
      var v = ar[k];
      if (v == null || v === '' || (Array.isArray(v) && !v.length)) return;
      out[k] = v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k]) ? arDraft(out[k], v) : clone(v);
    });
    return out;
  }
  var AR_NOTE = 'You are editing the Arabic version (shown under /ar). Fields that still show English text have not been translated yet: replace them with Arabic. Addresses, icons, images and publishing follow the English version.';
  var AR_SETTINGS = [{ title: 'Company texts in Arabic', fields: [{ k: 'siteName', label: 'Academy name' }, { k: 'agencyName', label: 'Parent company name' }, { k: 'address', label: 'Full address (as shown)' }, { k: 'street', label: 'Street address' }, { k: 'city', label: 'City' },
    { k: 'countries', label: 'Countries (one per line, same order as the English list)', type: 'textarea', rows: 4 }, { k: 'footerAbout', label: 'Footer description', type: 'textarea', rows: 2 }, { k: 'copyright', label: 'Copyright line' }, { k: 'footerBase', label: 'Footer line' },
    { k: 'orgDescription', label: 'Organization description (structured data)', type: 'textarea', rows: 2 }, { k: 'certificate', label: 'Certificate awarded' }, { k: 'llmsIntro', label: 'llms.txt summary', type: 'textarea', rows: 3 }] }];
  V.arabic = function (arg) {
    var kind = String(arg || '').split(':')[0], key = String(arg || '').split(':').slice(1).join(':');
    var back = link('All Arabic content', '#arabic', 'btn ghost');
    var view = function (path) { return h('a', { class: 'btn ghost', href: '/ar' + (path === '/' ? '' : path), target: '_blank', rel: 'noopener', text: 'View Arabic page' }); };
    var note = h('p', { class: 'notice', text: AR_NOTE });
    if (kind === 'page' && PAGES[key]) {
      var draft = arDraft(S.pages[key] || {}, (S.pages_ar || {})[key]);
      setTop('Arabic: ' + PAGES[key].name, [back, PAGES[key].path ? view(PAGES[key].path) : null, saveButton('pages_ar', function () { var all = S.pages_ar || {}; all[key] = draft; return all; })]);
      return show([note].concat(form(arGroups(PAGES[key].groups), draft)));
    }
    if ((kind === 'course' || kind === 'trainer')) {
      var col = kind === 'course' ? 'courses' : 'trainers', en = S[col].filter(function (x) { return x.slug === key; })[0];
      if (!en) { location.hash = '#arabic'; return; }
      var d = arDraft(en, (S[col + '_ar'] || {})[key]);
      ['slug', 'published', 'trainers', 'sameAs', 'icon'].forEach(function (k) { delete d[k]; }); if (kind === 'trainer') delete d.photo;
      setTop('Arabic: ' + en.name, [back, link('English version', '#' + col + '/' + S[col].indexOf(en), 'btn ghost'), view('/' + col + '/' + key), saveButton(col + '_ar', function () { var all = S[col + '_ar'] || {}; all[key] = d; return all; })]);
      return show([note].concat(form(arGroups(kind === 'course' ? COURSE : TRAINER, true), d)));
    }
    if (kind === 'settings') {
      var sd = arDraft({}, S.settings_ar); AR_SETTINGS[0].fields.forEach(function (f) { if (sd[f.k] == null) sd[f.k] = S.settings[f.k] || ''; });
      setTop('Arabic: company texts', [back, saveButton('settings_ar', function () { return sd; })]);
      return show([note].concat(form(AR_SETTINGS, sd)));
    }
    if (kind === 'strings') {
      var st = clone(S.strings) || { en: {}, ar: {} }, body = h('tbody'), q = '';
      var keys = Object.keys(st.en).sort();
      var drawS = function () {
        body.innerHTML = '';
        keys.filter(function (k) { return !q || (k + ' ' + st.en[k] + ' ' + (st.ar[k] || '')).toLowerCase().indexOf(q) > -1; }).forEach(function (k) {
          var cell = function (lang) { var i = h('textarea', { rows: String(st[lang][k] || '').length > 60 ? 3 : 1, dir: 'auto' }); i.value = st[lang][k] || ''; i.addEventListener('input', function () { st[lang][k] = i.value; changed(); }); return h('td', {}, i); };
          body.appendChild(h('tr', {}, h('td', {}, h('code', { text: k })), cell('en'), cell('ar')));
        });
      };
      var search = h('input', { type: 'search', placeholder: 'Search a key or text…', oninput: function () { q = search.value.toLowerCase(); drawS(); } });
      setTop('Interface texts', [back, saveButton('strings', function () { return st; })]);
      drawS();
      return show([h('p', { class: 'hint', text: 'Short texts used across the website in both languages: menu labels, buttons, form labels, messages and the chat assistant. Words in {braces} are filled in automatically, keep them as they are.' }), h('div', { class: 'bar' }, search),
        h('div', { class: 'table-wrap' }, h('table', { class: 'strings' }, h('thead', {}, h('tr', {}, ['Key', 'English', 'Arabic'].map(function (t) { return h('th', { text: t }); }))), body))]);
    }
    setTop('Arabic content', [h('a', { class: 'btn ghost', href: '/ar', target: '_blank', rel: 'noopener', text: 'View Arabic website' })]);
    var done = function (v) { return h('span', { class: 'pill ' + (v ? 'good' : 'bad'), text: v ? 'Translated' : 'Shows English' }); };
    var table = function (title, rows) { return h('section', { class: 'card' }, h('h2', { text: title }), h('div', { class: 'table-wrap' }, h('table', {}, h('tbody', {}, rows.map(function (r) { return h('tr', {}, h('td', {}, h('a', { href: r[1] }, h('strong', { text: r[0] }))), h('td', {}, r[2]), h('td', {}, link('Edit Arabic', r[1], 'btn ghost small'))); }))))); };
    show([h('p', { class: 'hint', text: 'The Arabic website lives under /ar with the same page addresses. Anything not translated here falls back to the English text. The admin panel itself stays in English.' }),
      table('Pages', Object.keys(PAGES).map(function (k) { return [PAGES[k].name, '#arabic/page:' + k, done((S.pages_ar || {})[k] && Object.keys(S.pages_ar[k]).length)]; })),
      table('Courses', S.courses.map(function (c) { return [c.name, '#arabic/course:' + c.slug, done((S.courses_ar || {})[c.slug])]; })),
      table('Trainers', S.trainers.map(function (c) { return [c.name, '#arabic/trainer:' + c.slug, done((S.trainers_ar || {})[c.slug])]; })),
      table('Site-wide', [['Company texts (name, address, footer)', '#arabic/settings', done(S.settings_ar && S.settings_ar.siteName)], ['Interface texts (menus, buttons, forms, chat assistant)', '#arabic/strings', done(S.strings && S.strings.ar && Object.keys(S.strings.ar).length)]])]);
  };
  V.settings = function () { setTop('Settings', [saveButton('settings', function () { return S.settings; })]); show(form(SETTINGS, S.settings)); };
  V.media = function () {
    setTop('Media library', [h('button', { class: 'btn', type: 'button', onclick: function () { pickFile(true, function () { V.media(); }); } }, 'Upload images')]);
    show([h('p', { class: 'hint', text: 'Upload PNG, JPG, WebP, GIF or AVIF images up to 8 MB. Large photos are resized in your browser before upload. Copy an address to use an image anywhere, or pick it with "Choose from library" in any image field.' }),
      S.media.length ? h('div', { class: 'media' }, S.media.slice().reverse().map(function (x) {
        return h('figure', {}, h('div', { class: 'ph', style: 'background-image:url(' + x.url + ')', onclick: function () { window.open(x.url, '_blank'); } }), h('figcaption', {}, x.url, h('div', { class: 'bar' },
          h('button', { class: 'btn ghost small', type: 'button', onclick: function () { navigator.clipboard.writeText(x.url).then(function () { toast('Address copied.'); }); } }, 'Copy'),
          h('button', { class: 'btn danger small', type: 'button', onclick: function () { if (confirm('Delete this image? Pages that use it will show a broken image.')) api('/media/' + x.name, 'DELETE').then(function (r) { S.media = r.media; V.media(); }); } }, 'Delete'))));
      })) : h('section', { class: 'card' }, h('p', { text: 'No uploaded images yet.' }))]);
  };
  V.seo = function () {
    setTop('SEO overview', [link('sitemap.xml', '/sitemap.xml', 'btn ghost'), link('llms.txt', '/llms.txt', 'btn ghost'), link('robots.txt', '/robots.txt', 'btn ghost')]);
    var badge = function (n, max, min) { return h('span', { class: 'pill ' + (!n || n > max ? 'bad' : n < min ? '' : 'good'), text: String(n || 0) }); };
    show([h('p', { class: 'hint', text: 'Titles and descriptions for every page. The sitemap, robots.txt and llms.txt are rebuilt automatically whenever you save content. Green means the length is in the recommended range (title 30 to 60, description 110 to 160).' }),
      h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, ['Page', 'Meta title', 'Len', 'Meta description', 'Len', ''].map(function (t) { return h('th', { text: t }); }))), h('tbody', {}, S.seo.map(function (p) {
        var href = p.lang === 'ar' ? '#arabic/' + p.kind + ':' + p.key : p.kind === 'page' ? '#pages/' + p.key : '#' + p.kind + 's/' + S[p.kind + 's'].findIndex(function (x) { return x.slug === p.key; });
        return h('tr', {}, h('td', {}, h('a', { href: p.path, target: '_blank', rel: 'noopener', text: p.path })), h('td', { text: p.title || 'Missing', dir: 'auto' }), h('td', {}, badge((p.title || '').length, 60, 30)), h('td', { text: p.desc || 'Missing', dir: 'auto' }), h('td', {}, badge((p.desc || '').length, 160, 110)), h('td', {}, link('Edit', href, 'btn ghost small')));
      })))),
      h('section', { class: 'card' }, h('h2', { text: 'Site-wide SEO settings' }), h('p', { class: 'hint', text: 'The website address, countries served, llms.txt summary, tracking code and the search-engine visibility switch are under Settings.' }), h('div', {}, link('Open Settings', '#settings', 'btn ghost')))]);
  };
  V.account = function () {
    setTop('Account and backup');
    var cur = h('input', { type: 'password', autocomplete: 'current-password' }), nxt = h('input', { type: 'password', autocomplete: 'new-password' });
    var file = h('input', { type: 'file', accept: 'application/json' });
    show([h('section', { class: 'card' }, h('h2', { text: 'Change password' }), h('div', { class: 'grid2' }, h('div', { class: 'f' }, h('label', { text: 'Current password' }), cur), h('div', { class: 'f' }, h('label', { text: 'New password (10 characters or more)' }), nxt)),
      h('div', {}, h('button', { class: 'btn', type: 'button', onclick: function () { api('/password', 'POST', { current: cur.value, next: nxt.value }).then(function () { cur.value = nxt.value = ''; toast('Password changed.'); }); } }, 'Change password'))),
      h('section', { class: 'card' }, h('h2', { text: 'Backup' }), h('p', { class: 'hint', text: 'Download all content and leads as one file. Keep a copy before large edits and before moving hosts. Uploaded image files are not included in the backup.' }),
        h('div', { class: 'bar' }, link('Download backup', '/admin/api/backup', 'btn ghost'))),
      h('section', { class: 'card' }, h('h2', { text: 'Restore from a backup' }), h('p', { class: 'hint', text: 'Replaces the current content with the content in the backup file.' }), file,
        h('div', {}, h('button', { class: 'btn danger', type: 'button', onclick: function () { if (!file.files[0]) return toast('Choose a backup file first.', true); if (!confirm('Replace the current website content with this backup?')) return; file.files[0].text().then(function (t) { return api('/restore', 'POST', t, true); }).then(function () { toast('Restored.'); load(); }); } }, 'Restore backup')))]);
  };

  /* ---------- navigation ---------- */
  var MENU = [['dashboard', 'Dashboard'], ['leads', 'Leads'], ['courses', 'Courses'], ['trainers', 'Trainers'], ['clients', 'Clients'], ['pages', 'Pages'], ['arabic', 'Arabic (العربية)'], ['media', 'Media library'], ['seo', 'SEO'], ['settings', 'Settings'], ['account', 'Account and backup']];
  function menu() {
    var cur = (location.hash.slice(1) || 'dashboard').split('/')[0], m = $('#menu'); m.innerHTML = '';
    MENU.forEach(function (x) { m.appendChild(h('a', { href: '#' + x[0], class: x[0] === cur ? 'on' : '' }, x[1], x[0] === 'leads' && S.leadStats.fresh ? h('span', { class: 'count', text: String(S.leadStats.fresh) }) : null)); });
  }
  var lastHash = '';
  function route() {
    if (dirty && location.hash !== lastHash) { if (!confirm('You have unsaved changes. Leave without saving?')) { history.replaceState(null, '', lastHash || '#dashboard'); return; } setDirty(false); return load(true); }
    lastHash = location.hash;
    var parts = (location.hash.slice(1) || 'dashboard').split('/');
    document.querySelector('.side').classList.remove('open'); $('#modal').hidden = true; menu();
    (V[parts[0]] || V.dashboard)(parts[1]);
  }
  function load(keepHash) { return api('/state').then(function (s) { S = s; lastHash = keepHash ? location.hash : lastHash; route(); }); }
  window.addEventListener('hashchange', route);
  $('#burger').addEventListener('click', function () { document.querySelector('.side').classList.toggle('open'); });
  load();
})();
