// Homepage selected work: choose a project, then slide the X-ray plate over its teeth.
// The plate position is --f, counted in steps (0 = first tooth). CSS derives the rest from it.
(function () {
  const root = document.getElementById("work");
  if (!root) return;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Same queries as the tablet and phone layouts in work-xray.css
  const STACKED = window.matchMedia("(max-width: 999px)");
  const PHONE = window.matchMedia("(max-width: 640px)");

  const live = document.getElementById("wx-live");
  const tabs = [...root.querySelectorAll(".wx-tab")];
  const panels = [...root.querySelectorAll(".wx-view")].map((view) => ({
    view,
    stage: view.querySelector(".wx-stage"),
    film: view.querySelector(".wx-xray"),
    row: view.querySelector(".wx-xray .wx-teeth"),
    teeth: [...view.querySelectorAll(".wx-xray .wx-tooth")],
    plate: view.querySelector(".wx-plate"),
    tool: view.querySelector(".wx-tool"),
    rail: view.querySelector(".wx-rail"),
    steps: [...view.querySelectorAll(".wx-rail button")],
    says: [...view.querySelectorAll(".wx-says p")],
    back: view.querySelector(".wx-back"),
    fwd: view.querySelector(".wx-fwd"),
  }));
  if (!panels.length) return;

  let p = panels[0];
  let step = 0;
  let pos = 0;
  const last = () => p.steps.length - 1;

  // On wide screens the first and last steps rest a little further out, so the plate also
  // covers part of the card next to them
  const rest = (i) => (STACKED.matches ? i : i === 0 ? -0.6 : i === last() ? i + 0.6 : i);
  const nearest = (v) => p.steps.reduce((best, _, i) => (Math.abs(rest(i) - v) < Math.abs(rest(best) - v) ? i : best), 0);

  function setStep(i) {
    step = i;
    p.steps.forEach((b, n) => (n === i ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current")));
    p.says.forEach((s, n) => s.classList.toggle("show", n === i));
    p.teeth.forEach((t, n) => {
      t.classList.toggle("now", n === i);
      t.classList.toggle("lit", n <= i);
      const [into, out] = t.querySelectorAll(".wx-wire");
      into.classList.toggle("lit", n <= i);
      out.classList.toggle("lit", n < i || i === last());
    });
    p.row.classList.toggle("done", i === last());
    p.view.dataset.at = i === 0 ? "first" : i === last() ? "last" : "middle";
    p.tool.textContent = p.steps[i].dataset.tool;
    p.back.disabled = i === 0;
    p.fwd.disabled = i === last();
  }
  function moveTo(v, i = nearest(v)) {
    pos = v;
    p.stage.style.setProperty("--f", v.toFixed(3));
    if (i !== step) setStep(i);
  }
  const goTo = (i) => moveTo(rest(i), i);
  const say = () =>
    (live.textContent = `Step ${step + 1} of ${p.steps.length}, ${p.steps[step].textContent}: ${p.says[step].lastChild.textContent.trim()}`);

  function show(i) {
    const before = p.view.offsetHeight;
    p.view.classList.remove("on");
    p = panels[i];
    p.view.classList.add("on");
    tabs.forEach((t, n) => {
      t.setAttribute("aria-selected", n === i);
      t.tabIndex = n === i ? 0 : -1;
    });
    setStep(0);
    goTo(0);
    // The scroll animations further down need new positions when the height changes
    if (window.ScrollTrigger && p.view.offsetHeight !== before) window.ScrollTrigger.refresh();
  }

  // First look: one slow pass from the last step back to the first, once the section is in view
  let intro = null;
  function stopIntro() {
    if (intro) intro.disconnect();
    intro = null;
    panels[0].stage.style.transitionDuration = "";
  }
  const byUser = (action) => {
    stopIntro();
    action();
  };

  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => byUser(() => show(i)));
    tab.addEventListener("keydown", (e) => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      const next = (to + tabs.length) % tabs.length;
      byUser(() => show(next));
      tabs[next].focus();
    });
  });

  // Drag the plate (wide screens) or swipe the film (tablets and phones).
  // A tap anywhere else brings the plate there.
  let grab = null;
  const geometry = () => {
    const r = p.row.getBoundingClientRect();
    return { left: r.left, cell: r.width / p.steps.length };
  };
  function clamp(v) {
    if (STACKED.matches) return Math.min(last(), Math.max(0, v));
    const { left, cell } = geometry();
    const s = p.stage.getBoundingClientRect();
    const half = p.plate.offsetWidth / 2 + 14;
    return Math.min((s.right - half - left) / cell - 0.5, Math.max((s.left + half - left) / cell - 0.5, v));
  }
  function release(e) {
    if (!grab || e.pointerId !== grab.id) return;
    const { moved } = grab;
    grab = null;
    p.stage.classList.remove("drag");
    if (e.type === "pointercancel") return goTo(step);
    if (!moved) {
      stopIntro();
      const { left, cell } = geometry();
      const at = (e.clientX - left) / cell;
      if (STACKED.matches) goTo(Math.min(last(), Math.max(0, Math.floor(at))));
      else moveTo(clamp(at - 0.5));
    } else if (STACKED.matches) goTo(step);
    say();
  }

  panels.forEach(({ stage, steps, back, fwd }) => {
    steps.forEach((b, i) => b.addEventListener("click", () => byUser(() => (goTo(i), say()))));
    back.addEventListener("click", () => byUser(() => (goTo(Math.max(0, step - 1)), say())));
    fwd.addEventListener("click", () => byUser(() => (goTo(Math.min(last(), step + 1)), say())));
    stage.addEventListener("pointerdown", (e) => {
      if (e.button || (STACKED.matches && !e.target.closest(".wx-xray"))) return;
      grab = { id: e.pointerId, x: e.clientX, from: pos, cell: geometry().cell, moved: false };
    });
  });
  window.addEventListener("pointermove", (e) => {
    if (!grab || e.pointerId !== grab.id) return;
    const dx = e.clientX - grab.x;
    if (!grab.moved) {
      if (Math.abs(dx) < 5) return;
      grab.moved = true;
      stopIntro();
      p.stage.classList.add("drag");
    }
    // On phones the film moves under the finger, elsewhere the plate or the highlight does
    moveTo(clamp(grab.from + (PHONE.matches ? -dx : dx) / grab.cell));
  });
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
  STACKED.addEventListener("change", () => goTo(step));

  goTo(0);
  // On wide screens the film is clipped to the plate, so watch the row of buttons under it
  const watched = STACKED.matches ? p.film : p.rail;
  const below = watched.getBoundingClientRect().top > window.innerHeight;
  if (!reduce && below && "IntersectionObserver" in window) {
    goTo(last());
    intro = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting) return;
        stopIntro();
        panels[0].stage.style.transitionDuration = "2.2s";
        goTo(0);
        setTimeout(() => (panels[0].stage.style.transitionDuration = ""), 2300);
      },
      { threshold: 0.7 },
    );
    intro.observe(watched);
  }
})();
