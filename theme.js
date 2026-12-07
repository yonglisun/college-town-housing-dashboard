"use strict";

(() => {
  const system = matchMedia("(prefers-color-scheme: dark)");
  const key = "housing-theme";
  let preference;
  try { preference = localStorage.getItem(key); } catch { /* Storage may be disabled. */ }

  function apply() {
    const dark = preference === "dark" || (preference !== "light" && system.matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    const button = document.getElementById("theme-toggle");
    if (button) button.setAttribute("aria-pressed", String(dark));
  }

  apply();
  system.addEventListener("change", apply);
  document.addEventListener("DOMContentLoaded", () => {
    apply();
    document.getElementById("theme-toggle").addEventListener("click", () => {
      preference = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      try { localStorage.setItem(key, preference); } catch { /* The current theme still applies. */ }
      apply();
    });
  });
})();
