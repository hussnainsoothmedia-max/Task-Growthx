// Homepage services: each switch closes one gap in the smile and shows what happened.
(function () {
  const root = document.getElementById("services");
  if (!root) return;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Same query as the phone layout in services.css
  const COMPACT = window.matchMedia("(max-width: 640px), (max-width: 960px) and (max-height: 520px)");

  const smile = root.querySelector(".svx-smile");
  const slots = [...root.querySelectorAll(".svx-slot")];
  const gaps = slots.filter((s) => s.classList.contains("svx-gap"));
  const rows = [...root.querySelectorAll(".svx-list > li")];
  const stories = [...root.querySelectorAll(".svx-stories .svx-story")];
  const links = [...root.querySelectorAll(".svx-go a")];
  const count = root.querySelector(".svx-count");
  const live = document.getElementById("svx-live");

  // Services that are on, oldest first. The page arrives with one already on.
  const on = rows.filter((r) => r.classList.contains("on")).map((r) => r.dataset.service);
  let touched = false;

  function render() {
    const left = gaps.length - on.length;
    const latest = on[on.length - 1] || "none";
    gaps.forEach((g) => g.classList.toggle("on", on.includes(g.dataset.service)));
    rows.forEach((r) => {
      const isOn = on.includes(r.dataset.service);
      r.classList.toggle("on", isOn);
      r.querySelector(".svx-sw").setAttribute("aria-checked", isOn);
      r.querySelector(".svx-state").textContent = isOn ? "On" : "Off";
    });
    stories.forEach((s) => s.classList.toggle("show", s.dataset.service === latest));
    links.forEach((a) => a.classList.toggle("show", a.dataset.service === (left ? latest : "all")));
    root.classList.toggle("full", !left);
    count.textContent = "Example Tuesday, " + (left ? left + (left > 1 ? " gaps" : " gap") + " left" : "no gaps left");
  }

  function move(el, transform, timing) {
    if (!reduce && el.animate) el.animate([{ transform: "none" }, { transform }, { transform: "none" }], timing);
  }
  // The new tooth pushes its neighbours aside; a full row ends with one small wave
  function settle(id) {
    const i = slots.findIndex((s) => s.dataset.service === id);
    const t = { duration: 320, delay: 230, easing: "ease-out" };
    move(slots[i - 1], "translateX(-3px) rotate(0.5deg)", t);
    move(slots[i + 1], "translateX(3px) rotate(-0.5deg)", t);
    if (on.length === gaps.length)
      slots.forEach((s, n) => move(s, "translateY(9px)", { duration: 460, delay: 760 + n * 60, easing: "ease-in-out" }));
  }

  function toggle(id) {
    const i = on.indexOf(id);
    if (i < 0) on.push(id);
    else on.splice(i, 1);
    render();
    if (i < 0) settle(id);
  }

  function byUser(id) {
    touched = true;
    toggle(id);
    const story = on.includes(id) ? stories.find((s) => s.dataset.service === id) : null;
    live.textContent = count.textContent + "." + (story ? " " + [...story.children].map((p) => p.textContent).join(" ") : "");
    // On phones the row changes height, so the scroll animations further down need new positions
    if (COMPACT.matches && window.ScrollTrigger) setTimeout(() => window.ScrollTrigger.refresh(), 450);
  }

  rows.forEach((row) => {
    const id = row.dataset.service;
    const gap = gaps.find((g) => g.dataset.service === id);
    row.addEventListener("click", (e) => {
      if (!e.target.closest("a")) byUser(id);
    });
    row.addEventListener("pointerenter", () => gap.classList.add("hint"));
    row.addEventListener("pointerleave", () => gap.classList.remove("hint"));
    gap.addEventListener("click", () => byUser(id));
  });

  // The pinned smile on phones sits right under the header
  const header = document.querySelector(".nav-shell");
  const setPin = () => header && root.style.setProperty("--svx-pin", header.offsetHeight + "px");
  setPin();
  window.addEventListener("resize", setPin);

  // First look on larger screens: open the gap again, then close it once the section is in view.
  // Phones keep it closed from the start, because a row opening by itself would move the ones below it.
  const below = smile.getBoundingClientRect().top > window.innerHeight;
  if (!reduce && !COMPACT.matches && below && "IntersectionObserver" in window) {
    const first = on[0];
    toggle(first);
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries[0].isIntersecting) return;
        io.disconnect();
        setTimeout(() => {
          if (!touched && !on.length) toggle(first);
        }, 900);
      },
      { threshold: 0.6 },
    );
    io.observe(smile);
  }
})();
