/* Relevancy Academy: navigation and forms. Forms are saved to the CMS (Leads). If saving fails,
   the visitor can still send the same details by email or WhatsApp. */
var SITE = window.SITE || {};
var FORM_ENDPOINT = SITE.endpoint || "";
var ACADEMY_EMAIL = SITE.email || "";
var ACADEMY_WHATSAPP = SITE.whatsapp || "";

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
        if (err) { err.hidden = false; err.textContent = "Some required fields are empty or incomplete. Check the highlighted fields and try again."; }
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
        ? "Course registration: " + (data.course || "")
        : "Enquiry from " + (data.name || "website visitor");
      var body = subject + "\n\n" + lines.join("\n");
      var done = document.getElementById("done");
      var title = done.querySelector("h2");
      var note = done.querySelector(".note");
      var actions = done.querySelector(".btn-row");
      done.querySelector("pre").textContent = body;

      function show(sent) {
        if (sent) {
          title.textContent = kind === "register" ? "Registration sent" : "Message sent";
          note.textContent = "Our team will contact you with the next intake details. Here is a copy of what you sent.";
          actions.hidden = true;
        } else {
          title.textContent = "One step left: send your details";
          note.textContent = "Your details are ready. Choose how to send them to the Academy team, by email or WhatsApp. We reply with the next intake details.";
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
          body: JSON.stringify(Object.assign({ _type: kind, _page: location.pathname + location.hash }, data))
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
        navigator.clipboard.writeText(text).then(function () { copy.textContent = "Copied"; }).catch(function () {});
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
