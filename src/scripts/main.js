import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
window.gsap = gsap;
window.ScrollTrigger = ScrollTrigger;

import "./nav.js";

  (function () {
    var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    var shell = document.querySelector(".nav-shell");

    // In-page links: scroll with JS so Home always returns to the top and the sticky nav never covers a heading
    document.addEventListener("click", function (e) {
      var a = e.target.closest('a[href^="#"]');
      if (!a || a.hasAttribute("data-placeholder")) return;
      var id = a.getAttribute("href").slice(1);
      if (id === "main") return;
      var toTop = id === "hero" || id === "top" || id === "";
      var target = toTop ? null : document.getElementById(id);
      if (!toTop && !target) return;
      e.preventDefault();
      var y = target
        ? target.getBoundingClientRect().top +
          window.scrollY -
          shell.offsetHeight +
          1
        : 0;
      window.scrollTo({
        top: Math.max(0, y),
        behavior: reduce ? "auto" : "smooth",
      });
    });

    // Placeholder social links do nothing until real URLs are added
    document.querySelectorAll("[data-placeholder]").forEach(function (a) {
      a.addEventListener("click", function (e) {
        e.preventDefault();
      });
    });

    if ("IntersectionObserver" in window) {
      // Active nav link
      var links = document.querySelectorAll(".nav-links [data-sec]");
      var map = {
        // sections with no menu item of their own clear the highlight
        hero: "none",
        trust: "none",
        problem: "none",
        services: "services",
        work: "work",
        why: "none",
        demo: "none",
        process: "process",
        about: "about",
        faq: "none",
        contact: "none",
      };
      var io3 = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (en) {
            if (!en.isIntersecting) return;
            var key = map[en.target.id];
            if (!key) return;
            links.forEach(function (a) {
              if (a.dataset.sec === key) a.setAttribute("aria-current", "true");
              else a.removeAttribute("aria-current");
            });
          });
        },
        { rootMargin: "-45% 0px -50% 0px" },
      );
      document.querySelectorAll("main section[id]").forEach(function (s) {
        io3.observe(s);
      });
    }

    // ---------- GSAP motion ----------
    // Kept deliberately calm: one short fade-up per block, played once.
    // The Process section keeps its pinned scroll (steps light up in turn).
    if (window.gsap && window.ScrollTrigger && !reduce) {
      gsap.registerPlugin(ScrollTrigger);
      document.documentElement.classList.add("gsap-on");
      var ease = "power2.out";

      // One-time reveals stay active to the bottom of the page, so a page that loads
      // already scrolled past them still shows them instead of leaving them hidden.
      var toBottom = function () {
        return ScrollTrigger.maxScroll(window) + 1;
      };
      var once = function (trigger, start) {
        return { trigger: trigger, start: start || "top 88%", end: toBottom, once: true };
      };
      var rise = { y: 20, autoAlpha: 0, duration: 0.6, ease: ease };
      var reveal = function (sel) {
        gsap.utils.toArray(sel).forEach(function (el) {
          gsap.from(el, Object.assign({}, rise, { scrollTrigger: once(el) }));
        });
      };
      var revealGroup = function (sel) {
        var els = gsap.utils.toArray(sel);
        if (!els.length) return;
        gsap.from(els, Object.assign({}, rise, { stagger: 0.08, scrollTrigger: once(els[0]) }));
      };

      // Hero: text, then the booking card, then the facts row
      var tl = gsap.timeline({ defaults: { ease: ease } });
      // Safety net: if the browser pauses animation frames (background tab), finish the intro.
      setTimeout(function () {
        if (tl.progress() < 1) tl.progress(1);
      }, 2500);
      tl.from(".hero-copy > *", { y: 20, autoAlpha: 0, duration: 0.6, stagger: 0.08 })
        .from(".hero-card", { y: 24, autoAlpha: 0, duration: 0.7 }, 0.2)
        .from(".facts > div", { y: 16, autoAlpha: 0, duration: 0.5, stagger: 0.06 }, 0.5);

      // Section headings and intros
      reveal(".section-head, .problem-head, .why-head, .demo-copy, .demo-visual, .about-copy, .faq-grid > .stack");
      // Cards and rows, staggered within each group
      revealGroup(".logo-marquee, .industries");
      revealGroup(".pcard");
      // Services: fade without hiding, so the switches can be reached with Tab before they scroll in
      [".svx-smile", ".svx-list > li"].forEach(function (sel) {
        var els = gsap.utils.toArray(sel);
        if (els.length)
          gsap.from(els, { y: 20, opacity: 0, duration: 0.6, ease: ease, stagger: 0.08, scrollTrigger: once(els[0]) });
      });
      revealGroup(".work-grid > .project");
      revealGroup(".why-list li");
      revealGroup(".faq");
      reveal(".me-photo, .work-more, .demo-note");

      // Process: pinned and scrubbed. Scrolling drives the track, each card rising in,
      // and an ink highlight that hands off from step to step.
      var mm = gsap.matchMedia();
      var steps = gsap.utils.toArray(".step");
      // Card colors come from the theme tokens in global.css
      var tok = getComputedStyle(document.documentElement);
      var t = function (name, fallback) {
        return tok.getPropertyValue(name).trim() || fallback;
      };
      var WHITE = {
        "--sbg": t("--surface-1", "#ffffff"),
        "--sfg": t("--ink", "#111111"),
        "--smuted": t("--ink-muted", "#626260"),
        "--sline": t("--hairline", "#d3cec6"),
        "--snum": t("--ink-tertiary", "#9c9fa5"),
      };
      // Active step: inverse canvas
      var INK = {
        "--sbg": t("--inverse-canvas", "#111111"),
        "--sfg": t("--inverse-ink", "#ffffff"),
        "--smuted": t("--ink-tertiary", "#9c9fa5"),
        "--sline": "rgba(255, 255, 255, 0.14)",
        "--snum": t("--ink-muted", "#626260"),
      };
      mm.add("(min-width: 1101px)", function () {
        var bars = gsap.utils.toArray(".track b");
        var num = document.getElementById("scrub-n");
        gsap.set(steps, Object.assign({ y: 70, autoAlpha: 0.25 }, WHITE));
        gsap.set(bars, { scaleX: 0 });
        var tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: "#process",
            start: "top top",
            end: "+=1800",
            pin: true,
            scrub: 0.8,
            anticipatePin: 1,
            snap: {
              snapTo: [0, 0.25, 0.5, 0.75, 1],
              duration: { min: 0.2, max: 0.5 },
              ease: "power1.inOut",
              delay: 0.05,
            },
            onUpdate: function (self) {
              num.textContent =
                "0" + Math.min(4, Math.floor(self.progress * 4) + 1);
            },
          },
        });
        steps.forEach(function (st, i) {
          var at = i;
          tl.to(bars[i], { scaleX: 1, duration: 1 }, at)
            .to(
              st,
              { y: 0, autoAlpha: 1, duration: 0.7, ease: "power2.out" },
              at,
            )
            .to(st.querySelector(".step-num"), { scale: 1, duration: 0.5 }, at)
            .to(st, Object.assign({ duration: 0.35 }, INK), at + 0.45);
          if (i > 0)
            tl.to(
              steps[i - 1],
              Object.assign({ duration: 0.35 }, WHITE),
              at + 0.45,
            );
        });
        tl.set({}, {}, 4.2);
        return function () {
          gsap.set(steps.concat(bars), { clearProps: "all" });
        };
      });
      mm.add("(max-width: 1100px)", function () {
        steps.forEach(function (st) {
          gsap.set(st, WHITE);
          ScrollTrigger.create({
            trigger: st,
            start: "top 60%",
            end: "bottom 40%",
            onToggle: function (self) {
              gsap.to(st, Object.assign({ duration: 0.3 }, self.isActive ? INK : WHITE));
            },
          });
        });
        return function () {
          gsap.set(steps, { clearProps: "all" });
        };
      });
      ScrollTrigger.sort();

      if (document.fonts && document.fonts.ready)
        document.fonts.ready.then(function () {
          ScrollTrigger.refresh();
        });
      window.addEventListener("load", function () {
        ScrollTrigger.refresh();
      });
    }

    // Before / after week
    var week = document.getElementById("week");
    if (week) week.querySelectorAll(".toggle button").forEach(function (b) {
      b.addEventListener("click", function () {
        var mode = b.dataset.mode;
        week.dataset.mode = mode;
        week.querySelectorAll(".toggle button").forEach(function (x) {
          x.setAttribute("aria-pressed", x === b);
        });
        week.querySelectorAll("[data-before]").forEach(function (el) {
          el.textContent = el.dataset[mode];
        });
        if (window.gsap && !reduce)
          gsap.fromTo(
            week.querySelectorAll(".tasks li"),
            { y: 10, autoAlpha: 0 },
            {
              y: 0,
              autoAlpha: 1,
              duration: 0.45,
              stagger: 0.06,
              ease: "power2.out",
              overwrite: true,
            },
          );
      });
    });

    // Contact form: validates, then redirects to Cal.com
    var form = document.getElementById("contact-form"),
      done = document.getElementById("form-done");
    var email = document.getElementById("f-email"),
      emailErr = document.getElementById("f-email-err"),
      nameI = document.getElementById("f-name");
    if (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var okEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim());
      email.setAttribute("aria-invalid", !okEmail);
      emailErr.hidden = okEmail;
      nameI.setAttribute("aria-invalid", !nameI.value.trim());
      if (!nameI.value.trim()) {
        nameI.focus();
        return;
      }
      if (!okEmail) {
        email.focus();
        return;
      }
      // Send the visitor to Cal.com with their details prefilled
      var url = new URL(form.dataset.calUrl);
      url.searchParams.set("name", nameI.value.trim());
      url.searchParams.set("email", email.value.trim());
      var task = document.getElementById("f-task").value.trim();
      if (task) url.searchParams.set("notes", task);
      document.getElementById("done-h").textContent =
        "Thanks, " + nameI.value.trim().split(" ")[0] + ".";
      form.hidden = true;
      done.hidden = false;
      window.location.href = url.toString();
    });
    document
      .getElementById("form-reset")
      .addEventListener("click", function () {
        done.hidden = true;
        form.hidden = false;
        nameI.focus();
      });
    }
  })();
