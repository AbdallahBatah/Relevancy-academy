'use strict';
/* Site assistant. Answers visitor questions from the content managed in the CMS (courses, trainers,
   FAQs, contact details) in English and Arabic. No external service: it searches the site's own text,
   so every answer changes as soon as the content is edited in the admin panel. */

const STOP = new Set(('a an the is are was were be to of in on at for and or do does did i you we they it this that with my your our can could will would should have has me us about from as by if so not no yes there what which who how when where why please tell want need know any some more much many get '
  + 'في من على الى إلى عن مع هل ما ماذا هو هي هذا هذه ذلك التي الذي ان أن إن كان يكون او أو ثم لو لا نعم كيف يا انا أنا انت أنت نحن هم لي لك لكم لدي عندي عندكم بدي اريد أريد ممكن لو سمحت شو ايش وش هاي هاد كل اي أي بعض جدا').split(' ').map(norm));

const SYN = [
  ['price', 'prices', 'cost', 'costs', 'fee', 'fees', 'سعر', 'اسعار', 'رسوم', 'تكلفه', 'كلفه', 'بكم', 'كم', 'ثمن', 'مبلغ'],
  ['date', 'dates', 'start', 'starts', 'begin', 'schedule', 'intake', 'calendar', 'when', 'موعد', 'مواعيد', 'تاريخ', 'متي', 'تبدا', 'يبدا', 'بدايه', 'جدول', 'تقويم', 'قادمه'],
  ['certificate', 'certificates', 'certified', 'accredited', 'cpd', 'شهاده', 'شهادات', 'معتمده', 'معتمد', 'اعتماد'],
  ['online', 'remote', 'zoom', 'hybrid', 'اونلاين', 'مدمج', 'حضوري', 'حضوريا'],
  ['register', 'registration', 'enroll', 'enrol', 'join', 'signup', 'apply', 'book', 'تسجيل', 'اسجل', 'سجل', 'التحق', 'انضم', 'اشترك', 'حجز', 'احجز'],
  ['company', 'team', 'corporate', 'staff', 'employees', 'شركه', 'شركات', 'فريق', 'فرق', 'موظفين', 'مؤسسه'],
  ['beginner', 'beginners', 'experience', 'prerequisite', 'requirements', 'مبتدي', 'مبتدئ', 'مبتدئين', 'خبره', 'متطلبات', 'شروط'],
  ['language', 'arabic', 'english', 'لغه', 'عربي', 'عربيه', 'انجليزي', 'انجليزيه'],
  ['ai', 'artificial', 'intelligence', 'ذكاء', 'اصطناعي'],
  ['seo', 'geo', 'aeo', 'سيو'],
  ['search', 'بحث', 'محركات'],
  ['google', 'جوجل', 'قوقل', 'غوغل'],
  ['ads', 'advertising', 'advertisement', 'campaigns', 'meta', 'facebook', 'tiktok', 'اعلان', 'اعلانات', 'ممول', 'ممولة', 'حملات', 'فيسبوك', 'تيك'],
  ['film', 'filmmaking', 'video', 'animation', 'movie', 'فيلم', 'افلام', 'فيديو', 'انيميشن', 'كرتون', 'مونتاج'],
  ['automation', 'agent', 'agents', 'agentic', 'workflow', 'اتمته', 'وكيل', 'وكلاء', 'ايجنت'],
  ['marketing', 'تسويق', 'ماركتنج'],
  ['business', 'productivity', 'copilot', 'claude', 'اعمال', 'انتاجيه', 'بزنس']
].map((g) => g.map((w) => stem(norm(w))));
const SYN_OF = {};
SYN.forEach((g, i) => g.forEach((w) => { (SYN_OF[w] = SYN_OF[w] || []).push(i); }));

function norm(s) {
  return String(s || '').toLowerCase()
    .replace(/[ً-ْٰـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
}
function stem(w) {
  if (/[\u0600-\u06FF]/.test(w)) {
    let m = w.match(/^(?:وال|بال|كال|فال|لل|ال)(.{3,})$/);
    if (m) w = m[1];
    m = w.match(/^(.{3,}?)(?:نا|كم|هم|ها|هن)$/); if (m) w = m[1];
    m = w.match(/^(.{3,}?)(?:ات|ين|ون|يه|ه|ت)$/); if (m) w = m[1];
    return w;
  }
  return w.length > 3 ? w.replace(/(?:ing|ers|er|es|ed|s)$/, '').replace(/e$/, '') : w;
}
function tokens(s) {
  return (norm(s).match(/[\p{L}\p{N}]+/gu) || []).filter((w) => !STOP.has(w) && (w.length > 1 || /\d/.test(w))).map(stem).filter((w) => !STOP.has(w));
}
const GENERIC = new Set(tokens('course courses program programs training trainings offer offers available list all current detail details info information about tell show دوره دورات كورس كورسات برامج برنامج تدريب تدريبيه تدريبات متاحه موجوده حاليه تقدمون تقدموها قائمه جميع تفاصيل معلومات نبذه احكيلي اخبرني عرفني'));
const lines = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
const has = (q, re) => re.test(q);

module.exports = function createChat(R) {
  let cache = { key: '', kb: {} };

  function build(lang, stamp) {
    const key = lang + ':' + stamp;
    if (cache.key.split('|').includes(key)) return cache.kb[lang];
    const d = R.data(lang), ar = lang === 'ar', pre = ar ? '/ar' : '';
    const entries = [];
    const add = (o) => { o.tt = tokens(o.title); o.kt = new Set(tokens(o.keys || '')); o.bt = tokens(o.text); o.nt = new Set(tokens(o.subject || '')); entries.push(o); };
    const pageLinks = { home: ['/', d.t('nav_home')], courses: ['/courses', d.t('nav_courses')], about: ['/about', d.t('nav_about')], trainers: ['/trainers', d.t('our_trainers')], clients: ['/clients', d.t('our_clients')], calendar: ['/training-calendar', d.t('nav_calendar')], register: ['/register', d.t('register_course')], contact: ['/contact', d.t('nav_contact')] };
    Object.keys(pageLinks).forEach((k) => ((d.pages[k] || {}).faq || []).forEach((f) => add({ kind: 'faq', title: f.q, text: f.a, links: [{ label: pageLinks[k][1], href: pre + (pageLinks[k][0] === '/' ? (ar ? '' : '/') : pageLinks[k][0]) || '/' }] })));
    d.courses.forEach((c) => {
      const href = pre + '/courses/' + c.slug, link = [{ label: c.name, href }, { label: d.t('register_this'), href: pre + '/register?course=' + c.slug }];
      const facts = (c.facts || []).map((f) => '• ' + f.label + ': ' + f.value).join('\n');
      const mods = [];
      (c.sections || []).forEach((s) => (s.blocks || []).forEach((b) => { if (b.type === 'modules') lines(b.text).forEach((l) => mods.push(l.split(' | ')[0])); }));
      add({ kind: 'course', group: c.slug, subject: c.name + ' ' + c.h1 + ' ' + c.slug.replace(/-/g, ' '), title: c.name + ' ' + c.h1, keys: c.slug.replace(/-/g, ' '), text: c.tagline + ' ' + c.lead + ' ' + (c.facts || []).map((f) => f.value).join(' '), answer: c.name + '\n' + c.lead + (facts ? '\n\n' + facts : ''), links: link });
      if (mods.length) add({ kind: 'modules', group: c.slug, title: c.name + ' ' + (ar ? 'محاور محتوى منهاج مواضيع ماذا سأتعلم' : 'modules content curriculum syllabus topics outline what will I learn'), text: mods.join(' '), answer: c.name + (ar ? ' — المحاور:' : ' — modules:') + '\n' + mods.map((m, i) => (i + 1) + '. ' + m).join('\n'), links: link });
      (c.sections || []).forEach((sec) => {
        const parts = [];
        if ((sec.blocks || []).some((b) => b.type === 'modules')) return;
        (sec.blocks || []).forEach((b) => {
          if (b.type === 'modules' || b.type === 'table') return;
          if (b.type === 'p') parts.push(String(b.text).split(/\n\s*\n/)[0]);
          else if (b.type === 'tags') parts.push(lines(b.text).join(ar ? '، ' : ', '));
          else lines(b.text).forEach((l) => parts.push('• ' + (b.type === 'cards' ? l.split(' | ')[0] + ': ' + l.split(' | ').slice(1).join(' ') : l)));
        });
        if (parts.length) add({ kind: 'section', group: c.slug, title: sec.heading, keys: c.name, text: parts.join(' '), answer: c.name + ' — ' + sec.heading + '\n' + parts.join('\n').slice(0, 900), links: link });
      });
      (c.faq || []).forEach((f) => add({ kind: 'faq', group: c.slug, title: f.q, keys: c.name, text: f.a, links: [link[0]] }));
    });
    d.trainers.forEach((x) => {
      const link = [{ label: x.name, href: pre + '/trainers/' + x.slug }];
      add({ kind: 'trainer', group: x.slug, subject: x.name + ' ' + x.slug.replace(/-/g, ' '), title: x.name + ' ' + x.name, keys: x.slug.replace(/-/g, ' ') + ' ' + x.role, text: x.card + ' ' + x.lead, answer: x.name + '\n' + (x.roleShort || x.role) + '\n\n' + x.card, links: link });
      (x.faq || []).forEach((f) => add({ kind: 'faq', group: x.slug, title: f.q, text: f.a, links: link }));
    });
    const df = {};
    entries.forEach((en) => new Set(en.tt.concat(en.bt, [...en.kt])).forEach((w) => { df[w] = (df[w] || 0) + 1; }));
    const kb = { d, entries, df, n: entries.length, pre, ar };
    cache.kb[lang] = kb;
    cache.key = ['en', 'ar'].map((l) => l + ':' + (cache.kb[l] ? stamp : '-')).join('|');
    return kb;
  }

  function reply(input) {
    const lang = input.lang === 'ar' ? 'ar' : 'en';
    const kb = build(lang, input.stamp || '');
    const { d, pre } = kb, s = d.s, t = d.t;
    const raw = String(input.q || '').slice(0, 400), q = norm(raw), qt = tokens(raw);
    const fill = (x) => String(x).replace(/\{\{\s*(email|phone|address)\s*\}\}/g, (m, k) => s[k] || '');
    const wa = String(s.whatsapp || '').replace(/\D/g, '');
    const chips = [t('chip_courses'), t('chip_fees'), t('chip_dates'), t('chip_trainers'), t('chip_register'), t('chip_contact')];
    const contactLinks = [].concat(wa ? [{ label: 'WhatsApp', href: 'https://wa.me/' + wa }] : [], [{ label: t('nav_contact'), href: pre + '/contact' }]);
    const out = (text, links, more) => Object.assign({ text: fill(text), links: links || [], chips }, more || {});
    if (!qt.length && !q.trim()) return input.context ? null : out(t('chat_greeting'));

    if (!input.context && has(q, /^(hi|hello|hey|good (morning|evening|afternoon)|مرحبا|اهلا|هلا|السلام عليكم|سلام|صباح الخير|مساء الخير|هاي)[\s!.،]*$/)) return out(t('chat_greeting'));
    if (!input.context && has(q, /^(thanks|thank you|thx|شكرا|يسلمو|يعطيك العافيه|مشكور)[\s\S]{0,20}$/)) return out(t('chat_thanks'));

    // which course / trainer is the question about (also uses the page the visitor is on)
    const overlap = (en) => { const set = en.nt; return qt.filter((w) => set.has(w) || (SYN_OF[w] || []).some((g) => SYN[g].some((y) => set.has(y)))).length; };
    const subjects = kb.entries.filter((en) => en.kind === 'course' || en.kind === 'trainer').map((en) => ({ en, n: overlap(en) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
    let focus = subjects.length && (subjects.length === 1 || subjects[0].n > subjects[1].n) ? subjects[0].en.group : '';
    const onPage = String(input.path || '').match(/\/(?:courses|trainers)\/([a-z0-9-]+)/);
    let onPageOnly = false;
    if (!focus && onPage) { focus = onPage[1]; onPageOnly = true; }

    const contactQ = has(q, /(contact|phone|call|email|e-mail|whatsapp|address|location|where are|reach|number|تواصل|اتواصل|رقم|هاتف|تلفون|موبايل|جوال|ايميل|بريد|واتس|عنوان|موقعكم|مكانكم|مقركم|وين|اين انتم|اين تقع|اتصل|لوكيشن)/);
    if (!input.context && contactQ && !has(q, /(course|دوره|كورس)/)) {
      return out(t('chat_contact_intro') + '\n• ' + t('phone') + ': ' + s.phone + (wa ? '\n• WhatsApp: +' + wa : '') + '\n• ' + t('email') + ': ' + s.email + '\n• ' + t('address') + ': ' + s.address,
        contactLinks.concat(s.mapsUrl ? [{ label: t('open_maps'), href: s.mapsUrl }] : []));
    }
    const subjectEntry = focus && kb.entries.find((x) => x.group === focus && (x.kind === 'course' || x.kind === 'trainer'));
    const rest = qt.filter((w) => !GENERIC.has(w) && !(subjectEntry && subjectEntry.nt.has(w)));
    const priceQ = has(q, /(price|cost|fee|how much|سعر|اسعار|رسوم|تكلف|بكم|كم ثمن)/), dateQ = has(q, /(when|date|start|موعد|مواعيد|متي|تبدا|تاريخ)/);
    const siteWide = priceQ || dateQ;                      // fees and dates are answered once for all courses
    if (siteWide && !rest.length) rest.push(stem(norm(priceQ ? 'fees' : 'dates')));
    const trainerQ = has(q, /(trainer|instructor|teacher|coach|who teach|مدرب|مدربين|مدربون|المحاضر|يدرب|بيدرب|يدرس|يقدم الدوره)/);
    if (!input.context && trainerQ && !subjects.some((x) => x.en.kind === 'trainer') && qt.length <= 8) {
      const c = subjectEntry && subjectEntry.kind === 'course' && d.courses.find((x) => x.slug === focus);
      const list = c && (c.trainers || []).length ? d.trainers.filter((x) => c.trainers.includes(x.slug)) : d.trainers;
      return out((c && list.length ? c.name + ' — ' + t(list.length > 1 ? 'your_trainers' : 'your_trainer') + ':' : t('chat_trainers_intro')) + '\n' + list.map((x) => '• ' + x.name + ' — ' + (x.roleShort || x.role).split('|')[0].trim()).join('\n'), list.map((x) => ({ label: x.name, href: pre + '/trainers/' + x.slug })));
    }
    if (!input.context && !rest.length && subjectEntry && !onPageOnly && !siteWide) return out(subjectEntry.answer, subjectEntry.links);
    if (!input.context && !rest.length && (!subjectEntry || onPageOnly) && has(q, /(course|program|training|دور|كورس|برامج|برنامج|تدريب)/)) return out(t('chat_courses_intro') + '\n' + d.courses.map((c) => '• ' + c.name).join('\n'), d.courses.map((c) => ({ label: c.name, href: pre + '/courses/' + c.slug })));

    // search the knowledge base: first inside the course or trainer in question, then everywhere
    const idf = (w) => Math.log(1 + kb.n / (1 + (kb.df[w] || 0)));
    const expand = (w) => { const set = new Set([w]); (SYN_OF[w] || []).forEach((g) => SYN[g].forEach((y) => set.add(y))); return [...set]; };
    const known = (w) => expand(w).some((x) => kb.df[x]);
    const asked = rest.length ? rest : qt;
    const qs = asked.filter(known);
    const total = qs.reduce((n, w) => n + idf(w), 0) || 1;
    const search = (pool, all) => {
      let best = null; const ranked = [];
      if (!qs.length || (!all && qs.length < asked.length * 0.6)) return all ? ranked : best;
      pool.forEach((en) => {
        const T = new Set(en.tt), B = new Set(en.bt);
        let score = 0, hit = 0;
        qs.forEach((w) => {
          const alts = expand(w), w0 = idf(w);
          if (alts.some((x) => T.has(x))) { score += 2.2 * w0; hit += w0; } else if (alts.some((x) => B.has(x) || en.kt.has(x))) { score += w0; hit += w0; }
        });
        if (!score) return;
        const cover = hit / total;
        score = score * (0.4 + cover) / Math.pow(4 + en.tt.length, 0.35);
        if (en.kind === 'faq') score *= 1.15;
        if (en.group && en.group !== focus && en.kind === 'faq') score *= 0.6;
        ranked.push({ en, score, cover });
        if (!best || score > best.score) best = { en, score, cover };
      });
      if (all) return ranked.sort((a, b) => b.score - a.score);
      return best;
    };
    const inGroup = focus ? search(kb.entries.filter((en) => en.group === focus && (!siteWide || en.kind === 'faq'))) : null;
    const general = !focus ? search(kb.entries.filter((en) => !en.group)) : null;
    const best = inGroup && inGroup.cover >= (inGroup.en.kind === 'faq' ? 0.45 : 0.7) ? inGroup : general && general.cover >= 0.6 ? general : search(kb.entries);
    if (input.context) {
      // passages for the AI assistant: the course or trainer in question, the best matches, and the standing facts
      const pick = [], seen = new Set();
      const take = (en) => { if (en && !seen.has(en) && pick.length < 14) { seen.add(en); pick.push(en); } };
      if (focus) kb.entries.filter((en) => en.group === focus && (en.kind === 'course' || en.kind === 'trainer' || en.kind === 'modules')).forEach(take);
      if (focus) search(kb.entries.filter((en) => en.group === focus), true).slice(0, 5).forEach((x) => take(x.en));
      search(kb.entries, true).slice(0, 8).forEach((x) => take(x.en));
      const c = focus && d.courses.find((x) => x.slug === focus);
      const fmt = (en) => '[' + (en.group && en.kind !== 'course' && en.kind !== 'trainer' ? ((d.courses.find((x) => x.slug === en.group) || d.trainers.find((x) => x.slug === en.group) || {}).name || '') + ' / ' : '') + (en.kind === 'faq' || en.kind === 'section' ? en.title : en.kind) + ']\n' + (en.answer || en.text);
      const text = [
        'Academy: ' + s.siteName + '. ' + (s.orgDescription || ''),
        'Courses offered (complete list):\n' + d.courses.map((x) => '• ' + x.name + ': ' + x.tagline + (x.trainers && x.trainers.length ? ' Trainers: ' + d.trainers.filter((y) => x.trainers.includes(y.slug)).map((y) => y.name).join(', ') + '.' : '')).join('\n'),
        'Trainers (complete list):\n' + d.trainers.map((x) => '• ' + x.name + ': ' + (x.roleShort || x.role)).join('\n'),
        'Contact: phone ' + s.phone + (wa ? '; WhatsApp +' + wa : '') + '; email ' + s.email + '; address ' + s.address + '.',
        'Certificate: ' + (s.certificate || '') + '. Countries served: ' + lines(s.countries).join(', ') + '.',
        'Fees and dates: not published on the website. ' + t('chat_register_text'),
        c ? 'The visitor is asking about, or is viewing the page of: ' + c.name : '',
        'Relevant passages:\n' + (pick.length ? pick.map(fmt).join('\n\n') : '(none found for this question)')
      ].filter(Boolean).join('\n\n');
      const top = pick[0];
      const links = contactQ ? contactLinks : (top ? (top.links || []).slice(0, 2) : []).concat(/(register|enrol|join|sign up|سجل|تسجيل|التحق|انضم|اشترك)/.test(q) || siteWide ? [{ label: t('register_course'), href: pre + '/register' }] : []).concat(pick.length || qt.length < 2 ? [] : contactLinks);
      const uniq = links.filter((l, i) => links.findIndex((x) => x.href === l.href) === i).slice(0, 3);
      return { site: s.siteName, text: fill(text), links: uniq, chips, extra: s.chatInstructions || '' };
    }
    if (input.debug) return { focus, qt, rest, qs, subjects: subjects.map((x) => [x.en.group, x.n]), best: best && [best.en.title, best.cover, best.score], inGroup: inGroup && [inGroup.en.title, inGroup.cover] };
    if (best && best.cover >= 0.45) {
      const en = best.en, c = en.group && d.courses.find((x) => x.slug === en.group);
      const head = en.kind === 'faq' && c ? c.name + ': ' : '';
      return out(head + (en.answer || en.text), en.links);
    }
    if (focus) { const en = kb.entries.find((x) => x.group === focus && (x.kind === 'course' || x.kind === 'trainer')); if (en) return out(en.answer, en.links); }
    if (has(q, /(register|enrol|join|sign up|سجل|تسجيل|التحق|انضم|اشترك)/)) return out(t('chat_register_text'), [{ label: t('register_course'), href: pre + '/register' }]);
    return out(t('chat_fallback'), contactLinks, { fallback: true });
  }
  return { reply };
};
