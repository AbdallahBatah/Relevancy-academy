/* Relevancy Academy: navigation and forms. Forms are saved to the CMS (Leads). If saving fails,
   the visitor can still send the same details by email or WhatsApp. */
var SITE = window.SITE || {};
var FORM_ENDPOINT = SITE.endpoint || "";
var ACADEMY_EMAIL = SITE.email || "";
var ACADEMY_WHATSAPP = SITE.whatsapp || "";
var T = SITE.t || {};

(function () {
  var btn = document.querySelector(".menu-btn");
  var nav = document.getElementById("nav");
  if (btn && nav) {
    btn.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  // Preselect a course from the link that brought the visitor here (register.html#course-slug)
  var courseSelect = document.getElementById("course");
  if (courseSelect && location.hash) {
    var wanted = decodeURIComponent(location.hash.slice(1));
    Array.prototype.forEach.call(courseSelect.options, function (o) {
      if (o.getAttribute("data-slug") === wanted) courseSelect.value = o.value;
    });
  }

  // Show company fields only for team registrations
  var teamOnly = document.querySelectorAll("[data-team-only]");
  function syncTeam() {
    var who = document.querySelector('input[name="registering_as"]:checked');
    var isTeam = who && who.value === "A company team";
    Array.prototype.forEach.call(teamOnly, function (el) { el.hidden = !isTeam; });
  }
  Array.prototype.forEach.call(document.querySelectorAll('input[name="registering_as"]'), function (r) {
    r.addEventListener("change", syncTeam);
  });
  syncTeam();

  Array.prototype.forEach.call(document.querySelectorAll("form[data-form]"), function (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var err = form.querySelector(".err");
      if (!form.checkValidity()) {
        if (err) { err.hidden = false; err.textContent = T.d_err; }
        form.reportValidity && form.reportValidity();
        return;
      }
      if (err) err.hidden = true;

      var data = {};
      var lines = [];
      Array.prototype.forEach.call(form.elements, function (el) {
        if (!el.name || el.type === "submit") return;
        if (el.name === "website") { if (el.value) data.website = el.value; return; }
        if ((el.type === "radio" || el.type === "checkbox") && !el.checked) return;
        if (el.type === "checkbox" && el.name === "consent") return;
        if (el.closest("[hidden]")) return;
        var v = (el.value || "").trim();
        if (!v) return;
        data[el.name] = v;
        lines.push(el.getAttribute("data-label") + ": " + v);
      });
      var kind = form.getAttribute("data-form");
      var subject = kind === "register"
        ? T.s_register + (data.course || "")
        : T.s_contact + (data.name || "");
      var body = subject + "\n\n" + lines.join("\n");
      var done = document.getElementById("done");
      var title = done.querySelector("h2");
      var note = done.querySelector(".note");
      var actions = done.querySelector(".btn-row");
      done.querySelector("pre").textContent = body;

      function show(sent) {
        if (sent) {
          title.textContent = kind === "register" ? T.d_sent_register : T.d_sent_contact;
          note.textContent = T.d_note_sent;
          actions.hidden = true;
        } else {
          title.textContent = T.d_title_todo;
          note.textContent = T.d_note_todo;
          actions.hidden = false;
          done.querySelector("[data-mail]").href = "mailto:" + ACADEMY_EMAIL + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
          done.querySelector("[data-wa]").hidden = !ACADEMY_WHATSAPP;
          done.querySelector("[data-wa]").href = "https://wa.me/" + ACADEMY_WHATSAPP + "?text=" + encodeURIComponent(body);
        }
        form.hidden = true;
        done.hidden = false;
        done.scrollIntoView({ block: "start" });
        title.focus && title.focus();
      }

      if (FORM_ENDPOINT) {
        var submitBtn = form.querySelector('button[type="submit"]');
        submitBtn.disabled = true;
        fetch(FORM_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Accept": "application/json" },
          body: JSON.stringify(Object.assign({ _type: kind, _lang: SITE.lang || "en", _page: location.pathname + location.hash }, data))
        }).then(function (r) { show(r.ok); })
          .catch(function () { show(false); })
          .then(function () { submitBtn.disabled = false; });
      } else {
        show(false);
      }
    });
  });

  var copy = document.querySelector("[data-copy]");
  if (copy) {
    copy.addEventListener("click", function () {
      var text = document.querySelector("#done pre").textContent;
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(function () { copy.textContent = T.d_copied; }).catch(function () {});
      }
    });
  }
  var edit = document.querySelector("[data-edit]");
  if (edit) {
    edit.addEventListener("click", function () {
      document.getElementById("done").hidden = true;
      document.querySelector("form[data-form]").hidden = false;
    });
  }
})();

/* Staggered entrance for cards */
(function () {
  var items = document.querySelectorAll(".reveal");
  if (!items.length || !("IntersectionObserver" in window)) return;
  document.documentElement.classList.add("js");
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
  }, { rootMargin: "0px 0px -8% 0px" });
  Array.prototype.forEach.call(items, function (el) { io.observe(el); });
  // safety net: never leave content hidden
  setTimeout(function () { Array.prototype.forEach.call(items, function (el) { el.classList.add("in"); }); }, 2500);
})();

/* Mega menu: opens on hover and keyboard focus (CSS) and on click or tap (here) */
(function () {
  var groups = document.querySelectorAll(".has-mega");
  function closeAll(except) {
    Array.prototype.forEach.call(groups, function (g) {
      if (g === except) return;
      g.classList.remove("open");
      g.querySelector(".nav-btn").setAttribute("aria-expanded", "false");
    });
  }
  Array.prototype.forEach.call(groups, function (g) {
    var btn = g.querySelector(".nav-btn");
    btn.addEventListener("click", function () {
      var open = g.classList.toggle("open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      closeAll(g);
      if (!open) btn.blur();
    });
  });
  document.addEventListener("click", function (e) { if (!e.target.closest || !e.target.closest(".has-mega")) closeAll(); });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    var active = document.activeElement;
    closeAll();
    if (active && active.closest && active.closest(".has-mega")) active.closest(".has-mega").querySelector(".nav-btn").blur();
  });
})();

/* Animated background: drifting nodes, links between near neighbours, and signals travelling along links.
   One fixed layer sits behind the light sections; each dark section gets its own light-coloured layer. */
(function () {
  var base = document.getElementById("net");
  if (!base || !base.getContext) return;
  var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var dpr = Math.min(window.devicePixelRatio || 1, 1.5), mouse = null, nets = [], LINK = 150;
  var LIGHT = { line: "112,118,152", lineA: .3, dot: "rgba(112,118,152,.6)", hot: "rgba(190,52,74,.75)", pulse: "rgba(214,66,90,.9)", touch: "166,38,57" };
  var DARK = { line: "214,218,236", lineA: .26, dot: "rgba(214,218,236,.55)", hot: "rgba(236,114,132,.9)", pulse: "rgba(255,150,166,.95)", touch: "236,114,132" };

  function Net(canvas, pal, fixed) {
    var ctx = canvas.getContext("2d"), W = 0, H = 0, nodes = [], pulses = [], self = this;
    this.visible = fixed;
    this.setup = function () {
      var r = fixed ? { width: window.innerWidth, height: window.innerHeight } : canvas.parentNode.getBoundingClientRect();
      W = Math.round(r.width); H = Math.round(r.height);
      canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.max(fixed ? 28 : 14, Math.min(105, Math.round(W * H / 15000)));
      nodes = []; pulses = [];
      for (var i = 0; i < n; i++) nodes.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .5, vy: (Math.random() - .5) * .5, r: 1.4 + Math.random() * 1.6, hot: i % 7 === 0 });
    };
    this.draw = function (move) {
      var i, j, a, b, d, dx, dy, m = null;
      if (mouse) { if (fixed) m = mouse; else { var box = canvas.getBoundingClientRect(); m = { x: mouse.x - box.left, y: mouse.y - box.top }; } }
      ctx.clearRect(0, 0, W, H); ctx.lineWidth = 1;
      for (i = 0; i < nodes.length; i++) {
        a = nodes[i];
        if (move) {
          a.x += a.vx; a.y += a.vy;
          if (a.x < -20) a.x = W + 20; else if (a.x > W + 20) a.x = -20;
          if (a.y < -20) a.y = H + 20; else if (a.y > H + 20) a.y = -20;
        }
        for (j = i + 1; j < nodes.length; j++) {
          b = nodes[j]; dx = a.x - b.x; dy = a.y - b.y; d = dx * dx + dy * dy;
          if (d < LINK * LINK) {
            d = Math.sqrt(d);
            ctx.strokeStyle = "rgba(" + pal.line + "," + (pal.lineA * (1 - d / LINK)).toFixed(3) + ")";
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
            if (move && pulses.length < 14 && Math.random() < .0009) pulses.push({ a: a, b: b, t: 0 });
          }
        }
        if (m) {
          dx = a.x - m.x; dy = a.y - m.y; d = Math.sqrt(dx * dx + dy * dy);
          if (d < 190) { ctx.strokeStyle = "rgba(" + pal.touch + "," + (.36 * (1 - d / 190)).toFixed(3) + ")"; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(m.x, m.y); ctx.stroke(); }
        }
      }
      for (i = 0; i < nodes.length; i++) {
        a = nodes[i]; ctx.fillStyle = a.hot ? pal.hot : pal.dot;
        ctx.beginPath(); ctx.arc(a.x, a.y, a.hot ? a.r + .6 : a.r, 0, 6.2832); ctx.fill();
      }
      for (i = pulses.length - 1; i >= 0; i--) {
        var p = pulses[i]; p.t += .018;
        if (p.t >= 1) { pulses.splice(i, 1); continue; }
        ctx.fillStyle = pal.pulse;
        ctx.beginPath(); ctx.arc(p.a.x + (p.b.x - p.a.x) * p.t, p.a.y + (p.b.y - p.a.y) * p.t, 2.4, 0, 6.2832); ctx.fill();
      }
    };
    this.setup();
  }

  nets.push(new Net(base, LIGHT, true));
  var seen = "IntersectionObserver" in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) { en.target._net.visible = en.isIntersecting; });
  }) : null;
  Array.prototype.forEach.call(document.querySelectorAll(".sec-ink, .course-hero, .split-hero, .trainer-hero"), function (sec) {
    var c = document.createElement("canvas"); c.className = "net-dark"; c.setAttribute("aria-hidden", "true");
    sec.insertBefore(c, sec.firstChild);
    var n = new Net(c, DARK, false); n.visible = !seen; sec._net = n; nets.push(n);
    if (seen) seen.observe(sec);
  });

  var last = 0, running = !still;
  function frame(t) {
    if (!running) return;
    requestAnimationFrame(frame);
    if (t - last < 33) return;            // about 30 frames per second is enough for a slow drift
    last = t;
    nets.forEach(function (n) { if (n.visible) n.draw(true); });
  }
  var resizeTimer;
  window.addEventListener("resize", function () { clearTimeout(resizeTimer); resizeTimer = setTimeout(function () { nets.forEach(function (n) { n.setup(); if (still) n.draw(false); }); }, 200); });
  window.addEventListener("pointermove", function (e) { if (e.pointerType === "mouse") mouse = { x: e.clientX, y: e.clientY }; }, { passive: true });
  document.documentElement.addEventListener("pointerleave", function () { mouse = null; });
  document.addEventListener("visibilitychange", function () { running = !document.hidden && !still; if (running) requestAnimationFrame(frame); });
  if (still) nets.forEach(function (n) { n.draw(false); }); else requestAnimationFrame(frame);
})();

/* Gentle entrance for headings and blocks as they scroll into view */
(function () {
  if (!document.body.classList.contains("has-net") || !("IntersectionObserver" in window)) return;
  var items = document.querySelectorAll(".sec-head, .trio > div, .person, .faq-intro, .faq details, .th-stats > div, .cal-row, .steps > li, .shot, .side-box, .partner > *, .figures .wrap > div, .cta .wrap > *");
  if (!items.length) return;
  document.documentElement.classList.add("js");
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
  }, { rootMargin: "0px 0px -6% 0px" });
  Array.prototype.forEach.call(items, function (el, i) { el.classList.add("reveal-soft"); el.style.transitionDelay = (i % 4) * 70 + "ms"; io.observe(el); });
  setTimeout(function () { Array.prototype.forEach.call(items, function (el) { el.classList.add("in"); }); }, 3000);
})();

/* Floating WhatsApp button and the site assistant (answers from the site's own content). */
(function () {
  var wa = ACADEMY_WHATSAPP, chatUrl = SITE.chat, lang = SITE.lang || "en";
  if (!(wa && SITE.waButton) && !chatUrl) return;
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  var dock = el("div", "dock");
  var WA_SVG = '<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M16 3C8.8 3 3 8.7 3 15.8c0 2.5.7 4.8 2 6.800L3 29l6.700-1.900c1.900 1 4 1.600 6.300 1.600 7.200 0 13-5.700 13-12.800S23.200 3 16 3zm0 23.300c-2 0-3.900-.600-5.500-1.600l-.400-.200-4 1.100 1.100-3.800-.300-.400a10.300 10.300 0 0 1-1.700-5.600C5.200 10 10 5.300 16 5.300S26.800 10 26.800 15.800 22 26.300 16 26.300zm5.900-7.800c-.300-.200-1.900-.900-2.200-1-.300-.100-.500-.200-.700.200-.200.300-.800 1-1 1.200-.200.200-.400.200-.700.100-.300-.200-1.400-.500-2.600-1.600-1-.900-1.600-1.900-1.800-2.200-.200-.300 0-.500.100-.700l.500-.600c.200-.200.200-.300.300-.500.100-.200.100-.400 0-.600l-1-2.400c-.300-.600-.500-.500-.700-.500h-.600c-.200 0-.600.100-.900.400-.300.300-1.200 1.100-1.200 2.800 0 1.600 1.200 3.200 1.400 3.400.200.200 2.400 3.700 5.900 5.100.800.400 1.500.600 2 .700.800.300 1.600.200 2.200.100.700-.100 1.900-.800 2.200-1.500.300-.700.300-1.400.200-1.500-.100-.200-.300-.300-.600-.400z"/></svg>';
  if (wa && SITE.waButton) {
    var a = el("a", "dock-btn dock-wa");
    a.href = "https://wa.me/" + wa + "?text=" + encodeURIComponent(T.wa_text || "");
    a.target = "_blank"; a.rel = "noopener"; a.setAttribute("aria-label", T.wa_label || "WhatsApp"); a.title = T.wa_label || "WhatsApp";
    a.innerHTML = WA_SVG; dock.appendChild(a);
  }
  if (chatUrl) {
    var open = el("button", "dock-btn dock-chat"); open.type = "button"; open.setAttribute("aria-expanded", "false"); open.setAttribute("aria-controls", "chat-panel");
    open.setAttribute("aria-label", T.chat_open || "Chat"); open.title = T.chat_open || "Chat";
    open.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M5 7h22v15H14l-6 5v-5H5z"/><path d="M11 13h10M11 17h6"/></svg>';
    var panel = el("section", "chat"); panel.id = "chat-panel"; panel.hidden = true; panel.setAttribute("aria-label", T.chat_title || "Chat");
    var head = el("header", "chat-head"), titles = el("div"), close = el("button", "chat-x", "×");
    titles.appendChild(el("strong", "", T.chat_title)); titles.appendChild(el("small", "", T.chat_sub));
    close.type = "button"; close.setAttribute("aria-label", T.chat_close || "Close");
    head.appendChild(titles); head.appendChild(close);
    var log = el("div", "chat-log"); log.setAttribute("role", "log"); log.setAttribute("aria-live", "polite");
    var form = el("form", "chat-form"), input = el("input"), send = el("button", "btn", T.chat_send);
    input.type = "text"; input.maxLength = 300; input.placeholder = T.chat_placeholder || ""; input.setAttribute("aria-label", T.chat_placeholder || ""); input.autocomplete = "off";
    send.type = "submit"; form.appendChild(input); form.appendChild(send);
    panel.appendChild(head); panel.appendChild(log); panel.appendChild(form); panel.appendChild(el("p", "chat-note", SITE.chatAI && T.chat_note_ai ? T.chat_note_ai : T.chat_note));
    var started = false, busy = false, history = [];
    function scroll() { log.scrollTop = log.scrollHeight; }
    function say(who, text, links, chips) {
      var m = el("div", "msg " + who);
      String(text || "").split("\n").forEach(function (line, i) { if (i) m.appendChild(document.createElement("br")); m.appendChild(document.createTextNode(line)); });
      if (links && links.length) {
        var box = el("div", "msg-links");
        links.forEach(function (l) { var x = el("a", "", l.label); x.href = l.href; if (/^https?:/.test(l.href)) { x.target = "_blank"; x.rel = "noopener"; } box.appendChild(x); });
        m.appendChild(box);
      }
      log.appendChild(m);
      var old = log.querySelector(".chips-row"); if (old) old.remove();
      if (chips && chips.length) {
        var row = el("div", "chips-row");
        chips.forEach(function (c) { var b = el("button", "", c); b.type = "button"; b.addEventListener("click", function () { ask(c); }); row.appendChild(b); });
        log.appendChild(row);
      }
      scroll();
    }
    function ask(q) {
      q = String(q || "").trim(); if (!q || busy) return;
      busy = true; say("me", q); input.value = "";
      var wait = el("div", "msg bot wait", "…"); log.appendChild(wait); scroll();
      fetch(chatUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q: q, lang: lang, path: location.pathname, history: history.slice(-6) }) })
        .then(function (r) { if (!r.ok) throw new Error("x"); return r.json(); })
        .then(function (r) { wait.remove(); var answer = String(r.text || ""); if (SITE.chatAI && r.ai !== true && T.chat_fallback) answer = T.chat_fallback + "\n\n" + answer; say("bot", answer, r.links, r.chips); history.push({ role: "user", text: q }, { role: "assistant", text: String(r.text || "") }); })
        .catch(function () { wait.remove(); say("bot", T.chat_error, wa ? [{ label: "WhatsApp", href: "https://wa.me/" + wa }] : []); })
        .then(function () { busy = false; });
    }
    function toggle(show) {
      panel.hidden = !show; open.setAttribute("aria-expanded", show ? "true" : "false"); dock.classList.toggle("chat-open", show);
      if (show) {
        if (!started) { started = true; say("bot", T.chat_greeting, null, [T.chip_courses, T.chip_fees, T.chip_dates, T.chip_trainers, T.chip_register, T.chip_contact]); }
        input.focus();
      } else open.focus();
    }
    open.addEventListener("click", function () { toggle(panel.hidden); });
    close.addEventListener("click", function () { toggle(false); });
    panel.addEventListener("keydown", function (e) { if (e.key === "Escape") toggle(false); });
    form.addEventListener("submit", function (e) { e.preventDefault(); ask(input.value); });
    dock.appendChild(open); document.body.appendChild(panel);
  }
  document.body.appendChild(dock);
  if (document.querySelector(".sticky-cta")) document.body.classList.add("has-sticky");
})();
