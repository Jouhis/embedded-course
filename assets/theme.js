/* Light / dark theme switch. Loaded in <head> right after course.css, so the saved choice is
 * applied before the page is drawn (no flash of the wrong theme).
 *
 * Dark is the default. Light, or Auto (follow the system setting), is saved in localStorage and
 * set as <html data-theme="light|auto">; course.css picks its colours through light-dark().
 * The button goes into the top bar (.course-nav) when the page has one, else top right. */
(function () {
  "use strict";
  const KEY = "embedded-course-theme";
  const MODES = ["dark", "light", "auto"];
  const LOOK = { auto: ["◐", "Auto"], light: ["☀", "Light"], dark: ["☾", "Dark"] };
  const root = document.documentElement;

  function saved() {
    try { const v = localStorage.getItem(KEY); return MODES.includes(v) ? v : "dark"; }
    catch (e) { return "dark"; }
  }
  function apply(mode) {
    if (mode === "dark") delete root.dataset.theme; else root.dataset.theme = mode;
  }
  apply(saved());

  let btn = null;
  function label(mode) {
    if (!btn) return;
    const next = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
    btn.textContent = `${LOOK[mode][0]} ${LOOK[mode][1]}`;
    btn.title = `Theme: ${LOOK[mode][1]}${mode === "auto" ? " (follows your system)" : ""}. Click for ${LOOK[next][1]}.`;
    btn.setAttribute("aria-label", btn.title);
  }

  function mount() {
    if (btn) return;
    btn = document.createElement("button");
    btn.type = "button";
    btn.className = "theme-btn";
    btn.addEventListener("click", () => {
      const mode = MODES[(MODES.indexOf(saved()) + 1) % MODES.length];
      try { if (mode === "dark") localStorage.removeItem(KEY); else localStorage.setItem(KEY, mode); } catch (e) {}
      apply(mode);
      label(mode);
    });
    const nav = document.querySelector(".course-nav");
    if (nav) nav.appendChild(btn);
    else { btn.classList.add("floating"); document.body.appendChild(btn); }
    label(saved());
  }
  // After course.js has built the lesson top bar (it does so on DOMContentLoaded too).
  const later = () => setTimeout(mount, 0);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", later);
  else later();

  // Another tab changed the theme.
  window.addEventListener("storage", e => { if (e.key === KEY) { apply(saved()); label(saved()); } });

  /* Opening a page (course.css, Motion). The blocks of <main> that are on screen come into focus one after
     another, wherever the page opens: at the top, at a #link, or where a reload or Back puts it. This runs
     here because theme.js is the one script every page loads in <head>: the class set now hides <main>'s
     blocks before anything is drawn, and is taken off as soon as the visible ones start to animate (or after
     1.5 s whatever happens). After a reload, Back or a #link the browser moves the page itself, so the
     blocks to animate are chosen once that scrolling has settled. */
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: no-preference)").matches) {
    root.classList.add("flow-pending");
    let started = false;
    const CALLOUT = ".goal, .win, .note, .warning, .source, .ask, .analogy, .example";
    const QUIET = ".widget, figure, table, pre, .circuitjs-live, .table-wrap";
    const start = () => {
      if (started) return;
      started = true;
      const main = document.querySelector("main"), vh = window.innerHeight;
      // a little past both edges, in case the browser still nudges the page after this
      const seen = e => { const r = e.getBoundingClientRect(); return r.height > 0 && r.bottom > -120 && r.top < vh + 40; };
      const units = [];
      if (main) [...main.children].filter(seen).forEach(e => {
        if (e.matches(".demo-scroll")) e.querySelectorAll(".demo-grid > li").forEach(li => { if (seen(li)) units.push(li); });
        else units.push(e);
      });
      units.forEach((e, i) => {
        e.style.setProperty("--d", Math.min(i, 13) * 30 + "ms");
        e.classList.add("flow-in", e.matches(CALLOUT) ? "flow-box" : e.matches(QUIET) ? "flow-quiet" : "flow-text");
      });
      root.classList.remove("flow-pending");
    };
    setTimeout(start, 1500);
    const ready = () => {
      const nav = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
      if (window.scrollY > 0 || (!location.hash && (!nav || nav.type === "navigate"))) { requestAnimationFrame(start); return; }
      // the browser may scroll more than once (a #link moves again as the page lays out): start once the
      // page has been still for 60 ms, or after 250 ms when it never moves
      let wait = setTimeout(start, 250);
      const moved = () => { clearTimeout(wait); wait = setTimeout(() => requestAnimationFrame(start), 60); };
      window.addEventListener("scroll", moved, { passive: true });
      setTimeout(() => window.removeEventListener("scroll", moved), 1500);
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready);
    else ready();
  }
})();
