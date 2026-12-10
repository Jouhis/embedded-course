/* Trace explorer (lesson 95): draws an event trace as a timeline and measures it. Load after course.js.
 *
 *   <div class="widget tracelog" data-presets="blocked storm inversion" data-title="..."></div>
 *
 * A trace is plain text, one event per line, times in microseconds:
 *   1023 +sample        a start: a bar on the lane "sample" begins
 *   1182 -sample        an end: the bar ends
 *   20100 !high:wait    an instant: a marker on the lane "high", labelled "wait"
 * Other lines (headers, "TRACE OK") are ignored, so the serial output of projects/0095-trace-buffer
 * can be pasted as it is. Lanes appear in the order of their first event; names that start with
 * "tick" or "isr" are drawn as interrupts.
 *
 * Presets (data-presets picks them, in order):
 *   blocked    the lesson 95 project: a 6 ms display job delays the 2 ms sample job. The timings are
 *              those measured in Wokwi (tick 7 us, sample 159 us, control 409 us, display 1 or 6 ms).
 *   storm      a bouncing button interrupt fires 18 times in 1.4 ms and stretches a 1 ms motor step.
 *   inversion  three RTOS tasks: low holds a lock, medium runs for 6 ms, high waits (lesson 92).
 * The presets are generated from these models, not recorded, and the widget says so.
 *
 * The table lists, per lane, the runs, the longest run and the shortest and longest gap between
 * starts. "Show" zooms to that run or gap. Clicking the timeline sets cursor A, then B, and reads
 * B − A. The widget keeps one size whatever the trace holds.
 */
(function () {
  "use strict";

  const CSS = `
  .tracelog .tl-row{display:flex;flex-wrap:wrap;gap:.35rem .6rem;align-items:center;margin:.4rem 0;font-family:var(--sans);font-size:.85rem}
  .tracelog .btn{font-size:.75rem;padding:.15rem .5rem}
  .tracelog .btn.on{background:var(--accent);color:var(--bg)}
  .tracelog textarea{width:100%;box-sizing:border-box;height:7rem;font-family:var(--mono);font-size:.78rem;background:var(--bg);color:var(--fg);border:1px solid var(--rule);border-radius:4px;padding:.3rem}
  .tracelog details{margin:.3rem 0;font-family:var(--sans);font-size:.85rem}
  .tracelog .tl-src{font-family:var(--sans);font-size:.8rem;color:var(--muted);min-height:1.2rem}
  .tracelog svg{width:100%;height:auto;display:block;font-family:var(--mono);font-size:10.5px;cursor:crosshair;user-select:none}
  .tracelog svg text{fill:var(--fg)} .tracelog svg .mut{fill:var(--muted)}
  .tracelog svg .lane{fill:var(--code-bg)} .tracelog svg .grid{stroke:var(--rule);stroke-width:1}
  .tracelog svg .job{fill:var(--accent);opacity:.85} .tracelog svg .irq{fill:var(--warn);opacity:.9}
  .tracelog svg .mark{fill:var(--bad)} .tracelog svg .gap{fill:var(--bad-soft);stroke:var(--bad);stroke-dasharray:3 3}
  .tracelog svg .runhl{fill:none;stroke:var(--bad);stroke-width:2}
  .tracelog svg .cur{stroke:var(--fg);stroke-width:1.5} .tracelog svg .curb{stroke:var(--fg);stroke-width:1.5;stroke-dasharray:4 3}
  .tracelog .tl-read{font-family:var(--mono);font-size:.8rem;min-height:1.3rem;margin:.2rem 0}
  .tracelog .tl-tbl{overflow-x:auto;min-height:12.5rem}
  .tracelog table{border-collapse:collapse;font-size:.78rem;margin:.3rem 0}
  .tracelog td,.tracelog th{border:1px solid var(--rule);padding:.18rem .4rem;text-align:left;white-space:nowrap}
  .tracelog td.n{font-family:var(--mono);text-align:right}
  .tracelog td .btn{font-size:.7rem;padding:.05rem .35rem;margin-left:.3rem}
  .tracelog .tl-res{font-family:var(--sans);font-size:.86rem;padding:.4rem .7rem;border-radius:4px;border-left:4px solid var(--rule);background:var(--code-bg);min-height:2.6rem}`;

  /* ---------- Parsing ---------- */

  function parse(text) {
    const ev = [];
    for (const raw of String(text).split(/\r?\n/)) {
      const m = raw.match(/^\s*(\d+)\s+([+\-!])([A-Za-z_][\w.]*)(?::(\S+))?/);
      if (m) ev.push({ t: +m[1], k: m[2], lane: m[3], label: m[4] || "" });
    }
    ev.sort((a, b) => a.t - b.t);
    const lanes = [], by = {};
    const lane = n => by[n] || (lanes.push(by[n] = { name: n, irq: /^(tick|isr)/i.test(n), bars: [], marks: [], open: null }), by[n]);
    for (const e of ev) {
      const L = lane(e.lane);
      if (e.k === "+") { if (L.open === null) L.open = e.t; }
      else if (e.k === "-") { if (L.open !== null) { L.bars.push([L.open, e.t]); L.open = null; } }
      else L.marks.push([e.t, e.label]);
    }
    const end = ev.length ? ev[ev.length - 1].t : 0;
    lanes.forEach(L => { if (L.open !== null) L.bars.push([L.open, end]); });
    return { lanes, t0: ev.length ? ev[0].t : 0, t1: end, n: ev.length };
  }

  /* ---------- Presets (generated from simple models) ---------- */

  // The lesson 95 project, modelled with the times measured in Wokwi.
  function genBlocked() {
    const out = [], TICK = 7, PASS = 11, RUN = 120;
    let t = 0, ms = 0, nextTick = 1000;
    const jobs = [{ n: "sample", p: 2, next: 0, w: 159 }, { n: "control", p: 10, next: 0, w: 409 }, { n: "display", p: 50, next: 0, w: 1000 }];
    let displayRuns = 0;
    const tick = () => { out.push(`${nextTick} +tick`, `${nextTick + TICK} -tick`); ms++; nextTick += 1000; };
    const busy = us => { let left = us; while (t + left >= nextTick) { left -= nextTick - t; t = nextTick + TICK; tick(); } t += left; };
    while (ms < RUN) {
      let ran = false;
      for (const j of jobs) {
        if (ms >= j.next) {
          j.next += j.p; ran = true;
          busy(PASS); out.push(`${t} +${j.n}`);
          let w = j.w;
          if (j.n === "display" && (++displayRuns % 2) === 0) w += 5000;
          busy(w); out.push(`${t} -${j.n}`);
        }
      }
      if (!ran) { t = nextTick + TICK; tick(); } else busy(PASS);
    }
    return out.join("\n");
  }

  // A motor step every millisecond; a bouncing button interrupt preempts it.
  function genStorm() {
    const out = [];
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const bursts = [20400, 41250];
    const irqs = [];
    for (const b of bursts) { let x = b; for (let i = 0; i < 18; i++) { irqs.push(x); x += 40 + Math.round(rnd() * 60); } }
    for (let k = 0; k < 60; k++) {
      const tk = k * 1000;
      out.push(`${tk} +tick`, `${tk + 6} -tick`);
      let s = tk + 15, need = 380, t = s;
      out.push(`${s} +step`);
      for (const q of irqs) {
        if (q >= t && q < t + need) { need -= q - t; out.push(`${q} +isr.button`, `${q + 45} -isr.button`); t = q + 45; }
      }
      t += need;
      out.push(`${t} -step`);
      if (t > tk + 500) out.push(`${t} !step:late`);
    }
    for (const q of irqs) if (!out.some(l => l.startsWith(`${q} +isr`))) out.push(`${q} +isr.button`, `${q + 45} -isr.button`);
    return out.join("\n");
  }

  // Unbounded priority inversion on a fixed-priority RTOS.
  function genInversion() {
    const L = [];
    const cyc = b => L.push(`${b} +high`, `${b + 10} !high:take`, `${b + 450} !high:give`, `${b + 500} -high`);
    cyc(0); cyc(10000);
    L.push("1000 +low", "1300 !low:take", "2100 !low:give", "2300 -low");
    L.push("19500 +low", "19800 !low:take", "20000 -low",
      "20000 +high", "20100 !high:wait", "20100 -high",
      "20100 +low", "20300 -low",
      "20300 +med", "26300 -med",
      "26300 +low", "26800 !low:give", "26800 -low",
      "26800 +high", "26810 !high:take", "27260 !high:give", "27300 -high",
      "27300 +low", "27500 -low");
    cyc(30000);
    return L.join("\n");
  }

  const PRESETS = {
    blocked: { label: "Late samples (lesson 95 project)", gen: genBlocked,
      note: "Modelled on the Wokwi run of projects/0095-trace-buffer, the first 120 ms.",
      hint: "sample should start every 2 ms. Press Show on its longest gap and read which job runs inside it." },
    storm: { label: "Interrupt storm", gen: genStorm,
      note: "A generated example: a motor step every 1 ms should end within 500 µs.",
      hint: "The red markers are late steps. Press Show on the longest run of step and count what runs inside it." },
    inversion: { label: "Priority inversion", gen: genInversion,
      note: "A generated example on a fixed-priority RTOS: high > med > low, and high and low share one lock.",
      hint: "high normally finishes 500 µs after it is released at 0, 10 and 30 ms. Zoom to 20 ms and follow the lock from take to give." }
  };

  /* ---------- Formatting ---------- */

  const fmt = us => {
    const a = Math.abs(us);
    if (a >= 10000) return (us / 1000).toFixed(a >= 100000 ? 1 : 2) + " ms";
    if (a >= 1000) return (us / 1000).toFixed(3) + " ms";
    return Math.round(us) + " µs";
  };
  const niceStep = span => { const raw = span / 7, p = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 5, 10].map(m => m * p).find(s => s >= raw); };

  /* ---------- The widget ---------- */

  function mount(box) {
    const E = window.Course.el;
    const keys = (box.dataset.presets || "blocked storm inversion").split(/\s+/).filter(k => PRESETS[k]);
    box.innerHTML = "";
    box.appendChild(E("h3", { text: box.dataset.title || "Trace explorer" }));
    box.appendChild(E("p", { class: "widget-hint", text: "Pick an example or paste your own trace. Read the table for the longest run and the longest gap, press Show to zoom to it, and click the timeline twice to measure between two points." }));
    const pre = E("div", { class: "tl-row" });
    const btns = {};
    keys.forEach(k => { btns[k] = E("button", { class: "btn secondary", type: "button", text: PRESETS[k].label, onclick: () => load(PRESETS[k].gen(), PRESETS[k].note, k, PRESETS[k].hint) }); pre.appendChild(btns[k]); });
    const ta = E("textarea", { "aria-label": "trace text", spellcheck: "false", placeholder: "1023 +sample\n1182 -sample\n..." });
    const paste = E("details", {}, [E("summary", { text: "Paste your own trace" }), ta,
      E("div", { class: "tl-row" }, [E("button", { class: "btn", type: "button", text: "Draw this trace", onclick: () => load(ta.value, "Your trace.", null, null) })])]);
    const src = E("div", { class: "tl-src" });
    const nav = E("div", { class: "tl-row" });
    const nb = (text, fn) => nav.appendChild(E("button", { class: "btn secondary", type: "button", text, onclick: fn }));
    const svgBox = E("div"), read = E("div", { class: "tl-read" }), tbl = E("div", { class: "tl-tbl" }), res = E("div", { class: "tl-res" });
    box.append(pre, paste, src, nav, svgBox, read, tbl, res);

    let tr = parse(""), from = 0, to = 1, curA = null, curB = null, hl = null, hint = null;
    nb("Whole trace", () => { whole(); render(); });
    nb("Zoom in", () => zoom(0.5)); nb("Zoom out", () => zoom(2));
    nb("◀", () => pan(-0.4)); nb("▶", () => pan(0.4));

    function whole() { from = tr.t0; to = Math.max(tr.t1, tr.t0 + 10); }
    function zoom(f) { const c = (from + to) / 2, h = Math.max(20, (to - from) * f / 2); from = Math.max(tr.t0 - h, c - h); to = from + 2 * h; render(); }
    function pan(f) { const w = to - from; from += w * f; to += w * f; render(); }
    function show(a, b, kind, lane) { const w = Math.max(b - a, 20); from = a - w * 0.6; to = b + w * 0.6; hl = { a, b, kind, lane }; render(); }

    function load(text, note, key, h) {
      tr = parse(text);
      hint = h || null;
      Object.entries(btns).forEach(([k, b]) => b.classList.toggle("on", k === key));
      curA = curB = hl = null;
      whole();
      src.textContent = tr.n ? `${note} ${tr.n} events on ${tr.lanes.length} lanes, ${fmt(tr.t1 - tr.t0)}.` : "No events found. Each line needs a time in µs and +name, -name or !name:label.";
      render();
    }

    const W = 720, LW = 92, R = 10, TOP = 8, LANES = 6;
    function geom() { const lh = tr.lanes.length > LANES ? Math.floor(LANES * 30 / tr.lanes.length) : 30; return { lh, H: TOP + LANES * 30 + 30 }; }
    const X = t => LW + (t - from) / (to - from) * (W - LW - R);

    function render() {
      const { lh, H } = geom();
      let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="trace timeline">`;
      const step = niceStep(to - from);
      for (let g = Math.ceil(from / step) * step; g <= to; g += step) {
        const x = X(g);
        s += `<line class="grid" x1="${x}" x2="${x}" y1="${TOP}" y2="${TOP + LANES * 30}"/><text class="mut" x="${x}" y="${H - 8}" text-anchor="middle">${fmt(g)}</text>`;
      }
      tr.lanes.forEach((L, i) => {
        const y = TOP + i * lh;
        s += `<rect class="lane" x="${LW}" y="${y + 2}" width="${W - LW - R}" height="${lh - 4}"/><text x="4" y="${y + lh / 2 + 4}">${L.name}</text>`;
        if (hl && hl.kind === "gap" && hl.lane === L.name) s += `<rect class="gap" x="${X(hl.a)}" y="${y + 2}" width="${Math.max(1, X(hl.b) - X(hl.a))}" height="${lh - 4}"/>`;
        for (const [a, b] of L.bars) {
          if (b < from || a > to) continue;
          const x0 = X(Math.max(a, from)), x1 = X(Math.min(b, to));
          s += `<rect class="${L.irq ? "irq" : "job"}" x="${x0}" y="${y + 5}" width="${Math.max(0.8, x1 - x0)}" height="${lh - 10}"/>`;
        }
        if (hl && hl.kind === "run" && hl.lane === L.name) s += `<rect class="runhl" x="${X(hl.a) - 2}" y="${y + 3}" width="${Math.max(4, X(hl.b) - X(hl.a) + 4)}" height="${lh - 6}"/>`;
        let lastX = -99;
        for (const [t, lab] of L.marks) {
          if (t < from || t > to) continue;
          const x = X(t);
          s += `<path class="mark" d="M${x - 4} ${y + 3} L${x + 4} ${y + 3} L${x} ${y + 10} Z"/>`;
          if (lab && x - lastX > 40) { s += `<text x="${x + 5}" y="${y + lh - 6}" font-size="9.5">${lab}</text>`; lastX = x; }
        }
      });
      if (curA !== null) s += `<line class="cur" x1="${X(curA)}" x2="${X(curA)}" y1="${TOP}" y2="${TOP + LANES * 30}"/><text x="${X(curA) + 3}" y="${TOP + LANES * 30 + 10}">A</text>`;
      if (curB !== null) s += `<line class="curb" x1="${X(curB)}" x2="${X(curB)}" y1="${TOP}" y2="${TOP + LANES * 30}"/><text x="${X(curB) + 3}" y="${TOP + LANES * 30 + 10}">B</text>`;
      s += "</svg>";
      svgBox.innerHTML = s;
      const svg = svgBox.firstChild;
      svg.addEventListener("click", ev => {
        const r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * W;
        if (x < LW || !tr.n) return;
        const t = Math.round(from + (x - LW) / (W - LW - R) * (to - from));
        if (curA === null || curB !== null) { curA = t; curB = null; } else curB = t;
        render();
      });
      read.textContent = curA === null ? `View ${fmt(from)} to ${fmt(to)}. Click the timeline to set cursor A.`
        : curB === null ? `A = ${fmt(curA)}. Click again to set B.`
        : `A = ${fmt(curA)}, B = ${fmt(curB)}, B − A = ${fmt(curB - curA)}`;
      table();
    }

    function table() {
      const rows = tr.lanes.filter(L => L.bars.length);
      if (!rows.length) { tbl.innerHTML = ""; res.textContent = tr.n ? "This trace has only markers." : "Load an example to begin."; return; }
      const t = E("table");
      t.appendChild(E("tr", {}, ["lane", "runs", "longest run", "shortest gap", "longest gap"].map(h => E("th", { text: h }))));
      let worst = null;
      rows.forEach(L => {
        const longest = L.bars.reduce((m, b) => (b[1] - b[0] > m[1] - m[0] ? b : m), L.bars[0]);
        const gaps = L.bars.slice(1).map((b, i) => [L.bars[i][0], b[0]]);
        const gmin = gaps.length ? gaps.reduce((m, g) => (g[1] - g[0] < m[1] - m[0] ? g : m)) : null;
        const gmax = gaps.length ? gaps.reduce((m, g) => (g[1] - g[0] > m[1] - m[0] ? g : m)) : null;
        if (gmax && gmin && !L.irq) { const r = (gmax[1] - gmax[0]) / Math.max(1, gmin[1] - gmin[0]); if (!worst || r > worst.r) worst = { r, L, gmax, gmin }; }
        const cell = (v, at, kind) => { const td = E("td", { class: "n", text: v }); if (at) td.appendChild(E("button", { class: "btn secondary", type: "button", text: "Show", onclick: () => show(at[0], at[1], kind, L.name) })); return td; };
        t.appendChild(E("tr", {}, [E("td", { text: L.name + (L.irq ? " (interrupt)" : "") }), E("td", { class: "n", text: String(L.bars.length) }),
          cell(fmt(longest[1] - longest[0]), longest, "run"),
          gmin ? cell(fmt(gmin[1] - gmin[0]), gmin, "gap") : E("td", { text: "–" }),
          gmax ? cell(fmt(gmax[1] - gmax[0]), gmax, "gap") : E("td", { text: "–" })]));
      });
      tbl.innerHTML = ""; tbl.appendChild(t);
      if (hl) {
        const what = hl.kind === "gap" ? `The gap between two starts of ${hl.lane}` : `The run of ${hl.lane}`;
        res.textContent = `${what} from ${fmt(hl.a)} to ${fmt(hl.b)} lasts ${fmt(hl.b - hl.a)}. Read what the other lanes do inside it: whatever runs there is what ${hl.lane} waited for or was interrupted by.`;
      } else if (hint) {
        res.textContent = hint;
      } else if (worst && worst.r > 1.5) {
        res.textContent = `${worst.L.name}: its starts are between ${fmt(worst.gmin[1] - worst.gmin[0])} and ${fmt(worst.gmax[1] - worst.gmax[0])} apart. A spread that wide is worth a look: press Show on its longest gap.`;
      } else res.textContent = "No lane's start-to-start time varies much. Look at the longest runs instead.";
    }

    const first = keys[0];
    if (first) load(PRESETS[first].gen(), PRESETS[first].note, first, PRESETS[first].hint); else load("", "", null, null);
  }

  function init() {
    if (!document.getElementById("tracelog-css")) { const s = document.createElement("style"); s.id = "tracelog-css"; s.textContent = CSS; document.head.appendChild(s); }
    document.querySelectorAll(".widget.tracelog").forEach(mount);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
