// Cal.com booking without leaving the site, on every page:
// 1. the calendar in the #book section (src/components/Booking.astro)
// 2. a popup for every link to CAL_URL ("Book a discovery call" and similar)
// Nothing is requested from Cal.com until the visitor gets near either one.
// If Cal.com cannot load, the links open the Cal.com page as normal.
import { CAL_URL } from "../config";

const target = new URL(CAL_URL);
const calLink = target.pathname.replace(/^\/|\/$/g, "");
const EMBED_JS = "https://app.cal.com/embed/embed.js";
const NS = "discovery";
const WAIT = 8000; // give up on a silent embed after this long

let ready; // promise for the namespaced Cal API
function loadCal() {
  if (ready) return ready;
  ready = new Promise((resolve, reject) => {
    // Cal.com's official snippet: queues calls until embed.js has loaded
    const cal = (window.Cal = function (...args) {
      if (args[0] === "init" && typeof args[1] === "string") {
        const api = function (...a) {
          api.q.push(a);
        };
        api.q = [];
        cal.ns[args[1]] = cal.ns[args[1]] || api;
        cal.ns[args[1]].q.push(args);
        cal.q.push(["initNamespace", args[1]]);
        return;
      }
      cal.q.push(args);
    });
    cal.ns = {};
    cal.q = [];
    cal.loaded = true;

    const script = document.createElement("script");
    script.src = EMBED_JS;
    script.async = true;
    const timer = setTimeout(() => reject(new Error("Cal.com timed out")), WAIT);
    script.onload = () => {
      clearTimeout(timer);
      resolve(window.Cal.ns[NS]);
    };
    script.onerror = () => {
      clearTimeout(timer);
      reject(new Error("Cal.com blocked"));
    };

    window.Cal("init", NS, { origin: "https://app.cal.com" });
    const brand = { "cal-brand": "#00675f" };
    window.Cal.ns[NS]("ui", {
      theme: "light",
      cssVarsPerTheme: { light: brand, dark: brand },
      layout: "month_view",
    });
    document.head.appendChild(script);
  });
  return ready;
}

// ---------- Calendar in the page ----------
const box = document.getElementById("book-cal");
if (box) {
  const fail = () => {
    if (box.dataset.state === "ready") return;
    box.dataset.state = "failed";
    box.querySelector(".bk-failed").textContent = "The calendar could not load here. Use one of the links below instead.";
  };
  const start = () => {
    box.dataset.state = "loading";
    loadCal().then((cal) => {
      const timer = setTimeout(fail, WAIT * 2);
      // Also clears the message if a slow calendar arrives after the timeout
      cal("on", {
        action: "linkReady",
        callback: () => {
          clearTimeout(timer);
          box.dataset.state = "ready";
        },
      });
      cal("on", { action: "linkFailed", callback: fail });
      cal("inline", {
        elementOrSelector: "#book-frame",
        calLink,
        config: { layout: "month_view", theme: "light", "ui.autoscroll": "false" },
      });
    }, fail);
  };
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      start();
    },
    { rootMargin: "600px 0px" },
  );
  io.observe(box);
}

// ---------- Popup for every booking link ----------
const bookingLink = (e) => {
  const a = e.target.closest?.("a[href]");
  if (!a || a.hasAttribute("data-cal-direct")) return null;
  return a.origin === target.origin && a.pathname.replace(/\/$/, "") === target.pathname.replace(/\/$/, "") ? a : null;
};

// Start loading as soon as the visitor shows interest in a button
["pointerover", "focusin", "touchstart"].forEach((type) =>
  document.addEventListener(type, (e) => bookingLink(e) && loadCal().catch(() => {}), { passive: true }),
);

document.addEventListener("click", (e) => {
  // Ctrl/Cmd/Shift click keeps its normal meaning (new tab or window)
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = bookingLink(e);
  if (!a) return;
  e.preventDefault();
  loadCal().then(
    (cal) => cal("modal", { calLink, config: { layout: "month_view", theme: "light" } }),
    () => (window.location.href = a.href),
  );
});
