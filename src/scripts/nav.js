// Shared by every page: sticky nav hairline, desktop mega menu and mobile menu.
document.documentElement.classList.add("js");
(function () {
  var DESKTOP = 1024; // below this the links move into the burger menu (see header.css)

  // Sticky nav hairline
  var shell = document.querySelector(".nav-shell");
  function onScroll() {
    shell.classList.toggle("scrolled", window.scrollY > 8);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  // ---------- Mega menu (disclosure pattern: button + panel) ----------
  var items = Array.prototype.slice.call(document.querySelectorAll(".nav-links .has-mega"));
  var openItem = null;
  var hoverTimer = null;
  var openedAt = 0; // a click right after a hover-open must not close the panel again
  var canHover = window.matchMedia("(hover: hover) and (pointer: fine)");

  function panelOf(li) {
    return li.querySelector(".mega");
  }
  function triggerOf(li) {
    return li.querySelector(".mega-trigger");
  }
  function closeMega(focusTrigger) {
    if (!openItem) return;
    var li = openItem;
    openItem = null;
    triggerOf(li).setAttribute("aria-expanded", "false");
    li.classList.remove("open");
    panelOf(li).hidden = true;
    shell.classList.remove("mega-open");
    if (focusTrigger) triggerOf(li).focus();
  }
  function openMega(li) {
    if (openItem === li) return;
    closeMega(false);
    openItem = li;
    openedAt = Date.now();
    li.dispatchEvent(new Event("mega:open"));
    panelOf(li).hidden = false;
    triggerOf(li).setAttribute("aria-expanded", "true");
    // next frame so the panel's entry transition runs
    requestAnimationFrame(function () {
      if (openItem === li) li.classList.add("open");
    });
    shell.classList.add("mega-open");
  }

  // Tabs inside a panel: hovering or focusing an item on the left shows its preview
  function showPane(panel, key) {
    panel.querySelectorAll(".mega-tab").forEach(function (t) {
      if (t.dataset.pane === key) t.setAttribute("data-active", "");
      else t.removeAttribute("data-active");
    });
    panel.querySelectorAll(".mega-pane").forEach(function (p) {
      p.hidden = p.dataset.pane !== key;
    });
  }
  items.forEach(function (li) {
    var panel = panelOf(li);
    var first = panel.querySelector(".mega-tab");
    panel.querySelectorAll(".mega-tab").forEach(function (t) {
      t.addEventListener("mouseenter", function () {
        showPane(panel, t.dataset.pane);
      });
      t.addEventListener("focus", function () {
        showPane(panel, t.dataset.pane);
      });
      // Up / Down move between the items
      t.addEventListener("keydown", function (e) {
        if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
        e.preventDefault();
        var tabs = Array.prototype.slice.call(panel.querySelectorAll(".mega-tab"));
        var i = tabs.indexOf(t) + (e.key === "ArrowDown" ? 1 : -1);
        tabs[(i + tabs.length) % tabs.length].focus();
      });
    });
    // each time the panel opens it starts on its first item
    li.addEventListener("mega:open", function () {
      if (first) showPane(panel, first.dataset.pane);
    });
  });

  items.forEach(function (li) {
    var btn = triggerOf(li);
    btn.addEventListener("click", function () {
      if (openItem !== li) openMega(li);
      else if (Date.now() - openedAt > 400) closeMega(false);
    });
    // Hover opens on mouse devices, with short delays so passing over it does nothing
    li.addEventListener("mouseenter", function () {
      if (!canHover.matches) return;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(function () {
        openMega(li);
      }, openItem ? 0 : 90);
    });
    li.addEventListener("mouseleave", function () {
      if (!canHover.matches) return;
      clearTimeout(hoverTimer);
      hoverTimer = setTimeout(function () {
        if (openItem === li) closeMega(false);
      }, 180);
    });
    // Down arrow on the trigger opens the panel and moves to the first link
    btn.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        openMega(li);
        var first = panelOf(li).querySelector(".mega-tab") || panelOf(li).querySelector("a");
        if (first) first.focus();
      }
    });
    // Choosing a link closes the panel
    panelOf(li).addEventListener("click", function (e) {
      if (e.target.closest("a")) closeMega(false);
    });
    // Tabbing out of the item closes it
    li.addEventListener("focusout", function (e) {
      if (openItem === li && !li.contains(e.relatedTarget)) closeMega(false);
    });
  });

  document.addEventListener("click", function (e) {
    if (openItem && !openItem.contains(e.target)) closeMega(false);
  });

  // ---------- Mobile menu ----------
  var btn = document.getElementById("menu-btn"),
    menu = document.getElementById("mobile-menu");
  function setMenu(open) {
    btn.setAttribute("aria-expanded", open);
    btn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    menu.hidden = !open;
  }
  btn.addEventListener("click", function () {
    setMenu(menu.hidden);
  });
  menu.addEventListener("click", function (e) {
    var group = e.target.closest(".m-group");
    if (group) {
      var sub = document.getElementById(group.getAttribute("aria-controls"));
      var open = group.getAttribute("aria-expanded") !== "true";
      group.setAttribute("aria-expanded", open);
      sub.hidden = !open;
      return;
    }
    if (e.target.closest("a")) setMenu(false);
  });

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (openItem) {
      closeMega(true);
    } else if (!menu.hidden) {
      setMenu(false);
      btn.focus();
    }
  });
  window.addEventListener("resize", function () {
    if (window.innerWidth > DESKTOP) setMenu(false);
    else closeMega(false);
  });
})();
