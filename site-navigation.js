"use strict";

(() => {
  const header = document.querySelector(".site-header");
  const navigation = document.getElementById("site-navigation");
  const toggle = document.getElementById("navigation-toggle");
  const links = [...navigation.querySelectorAll("a")];
  const sections = links.map(link => document.querySelector(link.hash));
  const compact = matchMedia("(max-width: 900px)");

  function setOpen(open) {
    toggle.setAttribute("aria-expanded", String(open));
    header.classList.toggle("navigation-open", open);
  }

  let pending = false;
  function updateLocation() {
    pending = false;
    const threshold = header.getBoundingClientRect().bottom + 64;
    let current = -1;
    sections.forEach((section, i) => {
      if (section.getBoundingClientRect().top <= threshold) current = i;
    });
    const direct = links.findIndex(link => link.hash === location.hash);
    if (direct !== -1 && current < direct && sections[direct].getBoundingClientRect().top <= innerHeight) current = direct;
    links.forEach((link, i) => {
      if (i === current) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  }

  const schedule = () => {
    if (!pending) pending = Boolean(requestAnimationFrame(updateLocation));
  };
  toggle.addEventListener("click", () => setOpen(toggle.getAttribute("aria-expanded") !== "true"));
  navigation.addEventListener("click", event => {
    const link = event.target.closest("a");
    if (!link || !compact.matches) return;
    const section = document.querySelector(link.hash);
    setOpen(false);
    const heading = section?.querySelector("h2");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  });
  header.addEventListener("keydown", event => {
    if (event.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") {
      setOpen(false);
      toggle.focus();
    }
  });
  compact.addEventListener("change", () => setOpen(false));
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("hashchange", schedule);
  new ResizeObserver(schedule).observe(document.querySelector("main"));
  updateLocation();
})();
