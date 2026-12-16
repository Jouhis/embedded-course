/* Look inside: the shared kit for the device demos in inside/. Load after manifest.js and course.js,
 * before the device's own script (assets/inside-<device>.js).
 *
 * How to build a demo with it is written up in .claude/skills/look-inside-demo/SKILL.md. In short:
 *
 *   const I = window.Inside;
 *   I.frame(box, { bar: [[...], [...]], scene: svg, analyzer: la });   toolbar, scene and analyzer in one card
 *   I.chip(svg, {...}); I.card(svg, {...}); I.section(svg, {...});     the MCU and the firmware card
 *   const sm = I.stateMachine(svg, {...});  sm.set(state, "A>B");      a state diagram
 *   const code = I.code(svg, {...});        code.set([2, 3]);          a few lines of C with the running ones lit
 *   const ram = I.ram(svg, x, y);           ram.set([lines]);          variables (use I.k, I.v, I.bits)
 *   const uart = I.uart(svg, {...});        uart.log(t, "text");       the newest UART lines
 *   const co = I.callouts(svg, [...]);      co.show(id); co.hot(el, id); co.update(now, mode)
 *   const la = I.analyzer({...});           la.push(t, sig); la.draw(t)
 *   I.loop({ tick, speed, step, sample, render });                     a fixed-step simulation loop
 *
 * The Speed and Labels controls go into a second toolbar with Pause and Step (runCtl), and the loop of the same
 * widget obeys them: Step runs the model to the next thing the firmware does (mark).
 *
 * Lesson links come from window.COURSE_MANIFEST, so a renumbered lesson keeps its link.
 */
(function () {
  "use strict";
  const NS = "http://www.w3.org/2000/svg";
  const CSS = `
  .ins{padding:0;overflow:hidden}
  .ins:focus{outline:none}
  .ins svg{display:block;width:100%;height:auto;user-select:none;-webkit-user-select:none;font-variant-ligatures:none;font-feature-settings:"liga" 0,"calt" 0}
  .ins .bar{display:flex;flex-wrap:wrap;gap:.6rem 1.2rem;align-items:center;padding:.65rem .9rem;border-bottom:1px solid var(--rule);background:var(--code-bg)}
  .ins .bar:not(.tr){align-items:flex-start;gap:.7rem 2rem}
  .ins .sec{display:flex;flex-direction:column;gap:.35rem;min-width:0}
  .ins .sec-t{font-family:var(--mono);font-size:.64rem;font-weight:700;text-transform:uppercase;letter-spacing:.08em;color:var(--fg);opacity:.7}
  .ins .bar.tr{padding:.45rem .9rem;background:var(--bg);gap:.5rem 1.1rem}
  .ins .said{flex:1 1 14rem;min-width:0;display:flex;align-items:center;gap:.4rem;font-family:var(--mono);font-size:.72rem;line-height:1.35;color:var(--muted)}
  .ins .said{min-height:calc(2 * 1.35em)}
  .ins .said .tx{flex:1;min-width:0;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;transition:opacity .15s}
  .ins .said.on{color:var(--accent)}
  .ins .said .dot{flex:none;width:.45rem;height:.45rem;border-radius:50%;background:currentColor;opacity:0;transition:opacity .15s}
  .ins .said.go .dot{opacity:1;animation:ins-go .7s ease-in-out infinite alternate}
  .ins .said.go .tx{opacity:.55}
  @keyframes ins-go{from{transform:scale(.6);opacity:.35}to{transform:scale(1);opacity:1}}
  @media (prefers-reduced-motion:reduce){.ins .said.go .dot{animation:none}}
  .ins .lbl{margin-left:auto}
  .ins .grp{display:inline-flex;flex-wrap:wrap;gap:.4rem;align-items:center;font-family:var(--sans);font-size:.78rem;color:var(--muted)}
  .ins .cap{font-family:var(--mono);font-size:.7rem;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);margin:0 .15rem 0 .3rem}
  .ins .fb{font-family:var(--mono);font-weight:700;font-size:.85rem;min-width:2.1rem;height:2.1rem;padding:0 .4rem;border-radius:1.05rem;border:1px solid var(--rule);background:var(--bg);color:var(--fg);cursor:pointer;transition:all .15s}
  .ins .fb:hover{border-color:var(--accent)}
  .ins .fb.lit{border-color:var(--accent);background:var(--accent);color:var(--bg);box-shadow:0 0 0 3px var(--accent-soft)}
  .ins .act{font-family:var(--sans);font-size:.8rem;font-weight:600;padding:.4rem .75rem;border-radius:6px;border:1px solid var(--rule);background:var(--bg);color:var(--fg);cursor:pointer}
  .ins .act:hover{border-color:var(--accent);color:var(--accent)}
  .ins .act.stop{border-color:var(--bad);color:var(--bad)}
  .ins .act.stop:hover{background:var(--bad);color:var(--bg)}
  .ins .act:disabled{opacity:.4;cursor:default;border-color:var(--rule);color:var(--muted);background:var(--bg)}
  .ins .seg{display:inline-flex;border:1px solid var(--rule);border-radius:6px;overflow:hidden;background:var(--bg)}
  .ins .seg button{white-space:nowrap;font-family:var(--mono);font-size:.72rem;padding:.3rem .55rem;border:0;border-right:1px solid var(--rule);background:none;color:var(--muted);cursor:pointer}
  .ins .seg button:last-child{border-right:0}
  .ins .seg button.on{background:var(--accent-soft);color:var(--accent);font-weight:700}
  .ins .run{display:inline-flex;gap:.3rem}
  .ins .run button{display:inline-flex;align-items:center;gap:.3rem;font-family:var(--sans);font-size:.75rem;font-weight:600;height:1.75rem;padding:0 .55rem;border-radius:6px;border:1px solid var(--rule);background:var(--bg);color:var(--fg);cursor:pointer;touch-action:manipulation}
  .ins .run button:hover{border-color:var(--accent);color:var(--accent)}
  .ins .run button.on{border-color:var(--accent);background:var(--accent-soft);color:var(--accent)}
  .ins .run .pp{min-width:4.4rem;justify-content:center}
  .ins .run button:disabled{opacity:.4;cursor:default;border-color:var(--rule);color:var(--fg)}
  .ins .run svg{width:.7rem;height:.7rem;fill:currentColor;stroke:none;flex:none}
  .ins .pane{padding:.4rem .6rem}
  .ins .capg{display:inline-flex;flex-wrap:wrap;align-items:center;gap:.4rem}
  .ins .pane.fw,.ins .swipe{display:none}
  .ins.narrow .pane.scene{overflow-x:auto;-webkit-overflow-scrolling:touch}
  .ins.narrow .pane.scene svg{min-width:40rem}
  .ins.narrow .pane.fw{display:block;border-top:1px solid var(--rule)}
  .ins.narrow .pane.fw svg{max-width:26rem;margin:0 auto}
  .ins.narrow .swipe.need{display:block;margin:0;padding:.1rem .9rem .5rem;font-family:var(--sans);font-size:.75rem;color:var(--muted)}
  .ins.narrow .zoom{display:none}
  @media (max-width:40rem){.ins .bar{padding:.55rem .6rem;gap:.5rem .8rem}.ins .bar:not(.tr){gap:.6rem 1.2rem}.ins .said{flex-basis:100%;order:5}.ins .lbl{margin-left:0}}
  .ins .la-head{display:flex;flex-wrap:wrap;gap:.2rem 1rem;justify-content:space-between;align-items:baseline;padding:.55rem .9rem 0;border-top:1px solid var(--rule);font-family:var(--mono);font-size:.7rem;color:var(--muted)}
  .ins .la-head span:first-child{text-transform:uppercase;letter-spacing:.05em}
  .ins .t{fill:var(--fg);font-family:var(--mono);font-size:11px}
  .ins .t.s{font-size:9.5px;fill:var(--muted)}
  .ins .t.b{font-weight:700;font-size:12px}
  .ins .t.h{font-size:10px;fill:var(--muted);letter-spacing:.06em}
  .ins .t.big{font-weight:700;font-size:18px;fill:var(--muted)}
  .ins .t.mid{text-anchor:middle} .ins .t.end{text-anchor:end}
  .ins .pins .pin-l{stroke:var(--muted);stroke-width:1;stroke-dasharray:2 3;opacity:.45}
  .ins .pins .pin-t{fill:var(--muted);opacity:.7}
  .ins .pins .now{stroke:var(--accent);fill:var(--accent);opacity:.9}
  .ins .halo{paint-order:stroke;stroke:var(--bg);stroke-width:4px;stroke-linejoin:round}
  .ins .t.acc{fill:var(--accent)} .ins .t.bad{fill:var(--bad)} .ins .t.good{fill:var(--good)} .ins .t.warn{fill:var(--warn)}
  .ins .w{fill:none;stroke:var(--muted);stroke-opacity:.55;stroke-width:1.4;stroke-linejoin:round;transition:stroke .2s}
  .ins .w.bus{stroke-width:2.6}
  .ins .w.on{stroke:var(--accent);stroke-opacity:1;stroke-width:2.2;stroke-dasharray:7 5;animation:ins-flow .7s linear infinite}
  .ins .w.bus.on{stroke-width:3.2}
  .ins .w.hot{stroke:var(--bad);stroke-opacity:1;stroke-width:2.2}
  @keyframes ins-flow{to{stroke-dashoffset:-12}}
  @media (prefers-reduced-motion:reduce){.ins .w.on{animation:none;stroke-dasharray:none}}
  .ins .wall{fill:none;stroke:var(--rule);stroke-width:2}
  .ins .box{fill:var(--code-bg);stroke:var(--muted);stroke-width:1.2}
  .ins .box.on{stroke:var(--accent);fill:var(--accent-soft)}
  .ins .chip{fill:var(--code-bg);stroke:var(--fg);stroke-width:1.5}
  .ins .pin{stroke:var(--fg);stroke-width:2}
  .ins .click{cursor:pointer}
  .ins .hot{fill:transparent;cursor:help}
  .ins .co{opacity:0;transition:opacity .25s;pointer-events:none}
  .ins .co.show{opacity:1;pointer-events:auto}
  .ins .co rect{fill:var(--bg);stroke:var(--accent);stroke-width:1.2}
  .ins .co .lead{stroke:var(--accent);stroke-width:1;fill:none}
  .ins .co .ld{fill:var(--accent)}
  .ins .co .ct{fill:var(--fg);font-family:var(--sans);font-size:10.5px}
  .ins .co .ch{fill:var(--accent);font-family:var(--mono);font-size:10.5px;font-weight:700}
  .ins .co .cl{fill:var(--muted);font-family:var(--sans);font-size:9.5px}
  .ins .card{fill:var(--bg);stroke:var(--rule);stroke-width:1.2}
  .ins .sep{stroke:var(--rule);stroke-width:1}
  .ins .zoom{stroke:var(--muted);stroke-width:1;stroke-dasharray:3 4;opacity:.5}
  .ins .st rect{fill:var(--code-bg);stroke:var(--rule);stroke-width:1.2;transition:all .2s}
  .ins .st text{fill:var(--muted);font-family:var(--mono);font-size:10px;font-weight:700;text-anchor:middle}
  .ins .st.on rect{fill:var(--accent-soft);stroke:var(--accent);stroke-width:2}
  .ins .st.on text{fill:var(--accent)}
  .ins .st.stop.on rect{fill:var(--bad-soft);stroke:var(--bad)} .ins .st.stop.on text{fill:var(--bad)}
  .ins .arr{fill:none;stroke:var(--muted);stroke-opacity:.6;stroke-width:1.1}
  .ins .arr.on{stroke:var(--accent);stroke-opacity:1;stroke-width:2}
  .ins .code text{font-family:var(--mono);font-size:10.5px;fill:var(--muted)}
  .ins .code text,.ins .var text,.ins .log text{white-space:pre}
  .ins .code rect{fill:transparent}
  .ins .code text{transition:fill .12s}
  .ins .code .on text{fill:var(--fg)}
  .ins .code .hl g{transition:transform .28s cubic-bezier(.3,.7,.3,1),opacity .2s}
  .ins .code .hl rect{transition:height .28s cubic-bezier(.3,.7,.3,1)}
  .ins .code .hl .hb{fill:var(--accent-soft)}
  .ins .code .hl .hm{fill:var(--accent)}
  @media (prefers-reduced-motion:reduce){.ins .code .hl g,.ins .code .hl rect{transition:none}}
  .ins .code text.ln,.ins .code .on text.ln{font-size:8.5px;fill:var(--muted);opacity:.55;text-anchor:end;user-select:none}
  .ins .var{font-family:var(--mono);font-size:11px;fill:var(--fg)}
  .ins .var .k{fill:var(--muted)} .ins .var .v{fill:var(--accent);font-weight:700}
  .ins .var .b1{fill:var(--accent);font-weight:700} .ins .var .b0{fill:var(--muted)} .ins .var .bad{fill:var(--bad);font-weight:700}
  .ins .log{font-family:var(--mono);font-size:10px;fill:var(--muted)}
  .ins .log .new{fill:var(--fg);animation:ins-new .35s ease-out}
  @keyframes ins-new{from{opacity:0;transform:translateX(-6px)}}
  .ins .var .chg-bg{fill:var(--accent);fill-opacity:0}
  .ins .var .chg{animation:ins-chg 1.1s ease-out}
  @keyframes ins-chg{from{fill-opacity:.28}to{fill-opacity:0}}
  .ins .st.in rect{animation:ins-in .7s ease-out}
  @keyframes ins-in{from{stroke-width:5}}
  .ins .arr.on.fresh{stroke-dasharray:5 4;animation:ins-flow .7s linear infinite}
  .ins .p1{fill:var(--muted);opacity:.6}
  @media (prefers-reduced-motion:reduce){.ins .log .new,.ins .var .chg,.ins .st.in rect,.ins .arr.on.fresh{animation:none}}
  .ins .lan{stroke:var(--accent);stroke-width:1.5;fill:var(--accent-soft)}
  .ins .lan.pwm{stroke:var(--warn);fill:var(--warn-soft)} .ins .lan.bad{stroke:var(--bad);fill:var(--bad-soft)} .ins .lan.good{stroke:var(--good);fill:var(--good-soft)}
  .ins .lan.ana{fill:none}
  .ins .grid{stroke:var(--rule);stroke-width:1}
  .ins a tspan{fill:var(--accent);text-decoration:underline}`;

  function S(tag, attrs, text) {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs || {}) el.setAttribute(k, attrs[k]);
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function E(tag, attrs, kids) {
    const el = document.createElement(tag);
    for (const k in attrs || {}) {
      if (k === "text") el.textContent = attrs[k];
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), attrs[k]);
      else el.setAttribute(k, attrs[k]);
    }
    (kids || []).forEach(c => el.append(c));
    return el;
  }
  /* Step points: a UART line (unless logged quiet) or a demo's I.mark("text"). Step plays the model until this
     count moves and shows `why`, the text, beside the speed. */
  let marks = 0, why = "";
  const mark = w => { marks++; why = w; };
  const esc = t => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  /* Set a class only when it changes, so CSS animations are not restarted every frame. */
  const cls = (el, c) => { if (el.getAttribute("class") !== c) el.setAttribute("class", c); };
  /* True while `on` is, and for `ms` of real time after: an event of a few sim milliseconds would otherwise
     light a wire for a frame or less and read as a flicker. `key` is any object (the element itself). */
  const holdT = new WeakMap();
  const hold = (key, on, ms = 150) => { const now = performance.now(); if (on) holdT.set(key, now); return on || now - (holdT.has(key) ? holdT.get(key) : -1e9) < ms; };
  /* The value to draw for `key`: it follows `v`, but only once the drawn value has been on screen for `ms`,
     so neither edge can flash for a single frame (a light beam between closely spaced bottles). */
  const steadyS = new WeakMap();
  const steady = (key, v, ms = 120) => { const now = performance.now(), r = steadyS.get(key);
    if (!r) { steadyS.set(key, { v, t: now }); return v; }
    if (r.v !== v && now - r.t >= ms) { r.v = v; r.t = now; }
    return r.v; };

  function lessonHref(n) {
    const parts = (window.COURSE_MANIFEST && window.COURSE_MANIFEST.parts) || [];
    for (const p of parts) for (const it of p.items) if (it.kind === "lesson" && it.number === n) return "../lessons/" + it.file;
    return "../index.html";
  }
  /* "lesson 52" or "lessons 52 · 57", each number a link. */
  function lessons(parent, x, y, nums, c, anchor) {
    const t = S("text", { class: c, x, y, "text-anchor": anchor || "start" });
    t.append(document.createTextNode(nums.length > 1 ? "lessons " : "lesson "));
    nums.forEach((n, i) => {
      const a = S("a", { href: lessonHref(n) });
      a.append(S("tspan", {}, String(n)));
      t.append(a);
      if (i < nums.length - 1) t.append(document.createTextNode(" · "));
    });
    parent.append(t);
    return t;
  }

  // ---------------------------------------------------------------- toolbar
  const cap = text => E("span", { class: "cap", text });
  const btn = (text, onclick, c) => E("button", { class: "act" + (c ? " " + c : ""), type: "button", text, onclick });
  const pill = (text, onclick, label) => E("button", { class: "fb", type: "button", text, onclick, "aria-label": label || text });
  /* A segmented control. A click on one that is a setting of the demo (not Speed or Labels, which frame() marks
     __view) bumps settingsVer, and the loop forgets its Back history: an older state under the new setting
     would show a model the controls no longer describe. */
  let settingsVer = 0;
  const setting = () => { settingsVer++; };          // the same, for a setting a demo keeps outside its model
  function seg(opts, init, on) {
    const el = E("div", { class: "seg", role: "group" });
    el.__vals = opts.map(o => o[0]);
    opts.forEach(([v, t]) => {
      const b = E("button", { type: "button", text: t, "aria-pressed": String(v === init), onclick: () => {
        [...el.children].forEach(c => { c.classList.toggle("on", c === b); c.setAttribute("aria-pressed", String(c === b)); });
        if (!el.__view) settingsVer++;
        on(v); } });
      if (v === init) b.classList.add("on");
      el.append(b);
    });
    return el;
  }
  /* The widget's frame: two toolbars, the scene, and an optional analyzer.
     o.bar is a list of sections, each a list of controls; a section that starts with a string gets that title
     ("Driver", "Break it"). The Speed and Labels pairs (I.cap + I.seg) are taken out of whatever section holds
     them and go into the second toolbar, the same on every page: Pause or Play, Step, Speed, what the last Step
     stopped at, Labels. */
  function frame(box, o) {
    box.classList.add("ins");
    if (o.bar) {
      const take = name => {
        for (const g of o.bar) {
          const i = g.findIndex(el => el && el.classList && el.classList.contains("cap") && el.textContent === name);
          if (i >= 0) return g.splice(i, 2);
        }
        return null;
      };
      const speed = take("Speed"), labels = take("Labels");
      if (speed) speed[1].__view = true;
      if (labels) labels[1].__view = true;
      const secs = o.bar.filter(g => g.some(el => typeof el !== "string")).map(g => {
        const title = typeof g[0] === "string" ? g[0] : "", items = title ? g.slice(1) : g;
        return E("div", { class: "sec" }, [...(title ? [E("span", { class: "sec-t", text: title })] : []),
                                          E("div", { class: "grp" }, pairCaps(items))]);
      });
      if (secs.length) box.append(E("div", { class: "bar" }, secs));
      const tr = [];
      if (speed && speed[1].__vals) tr.push(runCtl(box, speed[1], o.step !== false));
      if (speed) tr.push(E("span", { class: "capg" }, speed));
      if (box.__run && box.__run.stepping) tr.push(box.__run.saidEl);
      if (labels) tr.push(E("span", { class: "capg lbl" }, labels));
      if (tr.length) box.append(E("div", { class: "bar tr" }, tr));
    }
    const pane = E("div", { class: "pane scene" }, [o.scene]);
    box.append(pane);
    if (o.analyzer) box.append(...o.analyzer.els);
    if (o.scene.__card) narrowLayout(box, pane, o.scene, o.scene.__card, o.analyzer);
  }
  /* Pause, Back and Step. The state is kept on the box for its loop (and for tests).
     Step plays the model at the chosen speed, so the traces, the code highlight and the moving parts move as in
     Play, and pauses it at the next step point (a mark: see loop()). A second press while it runs jumps there. */
  let lastRun = null;                               // the run state of the widget framed last, for its loop()
  const ICON = { pause: "M2 1h3v10H2zM7 1h3v10H7z", play: "M2 1l9 5-9 5z", step: "M1 1l7 5-7 5zM9 1h2.5v10H9z",
                 back: "M11 1L4 6l7 5zM0.5 1H3v10H0.5z" };
  const icon = d => { const s = S("svg", { viewBox: "0 0 12 12", "aria-hidden": "true" }); s.append(S("path", { d })); return s; };
  /* stepping false (frame's `step: false`): Pause only, for a demo whose model is a continuous process (a
     control loop at 100 Hz, heat flowing) where the next firmware event is no step a learner can follow. */
  function runCtl(box, seg, stepping) {
    const r = { paused: false, going: false, rush: 0, back: 0, goT: 0, slowest: Math.min(...seg.__vals), said: "",
                canBack: () => false, stepping };
    // While a Step plays, this button keeps saying Play (pressing it plays on freely), so nothing in the row
    // changes width or text for the length of a Step: only the dot beside the readout pulses.
    const pause = E("button", { type: "button", class: "pp", "aria-pressed": "false", onclick: () => r.set(r.going ? false : !r.paused) });
    const step = E("button", { type: "button", title: "Play to the next step point, then pause (→)",
                               onclick: () => { if (r.going) r.rush++; else { r.going = true; r.paused = false; r.goT = 0; } show(); } },
                   [icon(ICON.step), "Step"]);
    const back = E("button", { type: "button", title: "Back to the step point before this one (←)",
                               onclick: () => { r.going = false; r.paused = true; r.back++; show(); } }, [icon(ICON.back), "Back"]);
    const tx = E("span", { class: "tx" });
    r.saidEl = E("span", { class: "said", "aria-live": "polite" }, [E("i", { class: "dot", "aria-hidden": "true" }), tx]);
    let shownP = null, shownT = null;
    function show() {
      const p = r.paused || r.going;
      if (p !== shownP) {
        shownP = p;
        pause.replaceChildren(icon(p ? ICON.play : ICON.pause), p ? "Play" : "Pause");
        pause.setAttribute("aria-pressed", String(p));
        cls(pause, p && !r.going ? "on" : "");
      }
      cls(pause, r.paused && !r.going ? "on" : "");
      cls(step, r.going ? "on" : "");
      step.title = r.going ? "Jump to the next step point now (→)" : "Play to the next step point, then pause (→)";
      pause.title = (p ? "Play" : "Pause") + " (Space)";
      // while a Step plays, the readout keeps the last point's text (dimmed) instead of swapping in a status line
      const t = r.going ? null : r.paused ? r.said || "Paused. Step plays to the next step point; Back goes to the one before."
                                          : "Playing. Pause, then Step or go Back one step point at a time.";
      if (t !== null && t !== shownT) { shownT = t; tx.textContent = t; tx.title = t; }
      r.saidEl.classList.toggle("on", r.paused || r.going);
      r.saidEl.classList.toggle("go", r.going);
      r.showBack();
    }
    let canB = null;
    r.showBack = () => { const c = !!r.canBack(); if (c !== canB) { canB = c; back.disabled = !c; } };
    show();
    r.show = show;
    r.set = p => { r.paused = p; r.going = false; if (!p) r.said = ""; show(); };
    r.stop = said => { r.paused = true; r.going = false; r.said = said; show(); };
    box.__run = lastRun = r;
    /* Keys, as in the course's step-through figures, while focus is in the demo (click anywhere in it):
       → Step, ← Back, Space or P Play/Pause. Space on a focused button presses that button instead. */
    if (!box.hasAttribute("tabindex")) box.tabIndex = -1;
    box.addEventListener("keydown", e => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.target.closest && e.target.closest("input, textarea, select"))) return;
      const onBtn = e.target.closest && e.target.closest("button");
      const press = b => { e.preventDefault(); if (!b.disabled) b.click(); };
      if (e.key === "ArrowRight" && stepping) press(step);
      else if (e.key === "ArrowLeft" && stepping) press(back);
      else if ((e.key === " " && !onBtn) || e.key === "p" || e.key === "P") press(pause);
    });
    return E("span", { class: "run" }, stepping ? [pause, back, step] : [pause]);
  }
  /* Keep a caption on the same line as the control after it when the toolbar wraps. */
  function pairCaps(items) {
    const out = [];
    for (let i = 0; i < items.length; i++) {
      const el = items[i];
      if (el.classList && el.classList.contains("cap") && items[i + 1]) { out.push(E("span", { class: "capg" }, [el, items[i + 1]])); i++; }
      else out.push(el);
    }
    return out;
  }
  /* Narrow screens (up to 50rem): the scene keeps only the device side, at a readable minimum width
     that scrolls sideways, and the firmware card moves into its own pane under it. The card's elements
     are found once, at mount, by where they are drawn, and moved back when the screen widens. */
  const NARROW = "(max-width: 50rem)";
  function narrowLayout(box, pane, svg, card, la) {
    const vb = svg.getAttribute("viewBox"), [, , W, H] = vb.split(/\s+/).map(Number);
    const fw = S("svg", { viewBox: `${card.x - 4} ${card.y - 4} ${card.w + 8} ${card.h + 8}`, role: "img", "aria-label": "The firmware inside the chip" });
    const fwPane = E("div", { class: "pane fw" }, [fw]);
    const swipe = E("p", { class: "swipe", text: "Swipe the drawing sideways to see all of it. The firmware is below." });
    pane.after(swipe, fwPane);
    const sr = svg.getBoundingClientRect(), k = sr.width ? W / sr.width : 1;
    const firstX = el => {
      for (const n of [el, ...el.querySelectorAll("*")]) for (const a of ["x", "x1", "cx", "data-x"]) { const v = parseFloat(n.getAttribute && n.getAttribute(a)); if (!isNaN(v)) return v; }
      return -1;
    };
    const inCard = el => {
      if (el.tagName === "defs" || el.classList.contains("zoom")) return false;
      const r = el.getBoundingClientRect();
      if (r.width || r.height) { const x0 = (r.left - sr.left) * k, x1 = (r.right - sr.left) * k; return x0 >= card.x - 2 && x1 <= card.x + card.w + 2; }
      return firstX(el) >= card.x - 2;
    };
    const moved = [...svg.children].filter(inCard).map(el => { const mark = document.createComment(""); return [el, mark]; });
    let narrow = null;
    function apply(on) {
      if (on !== narrow) {
        narrow = on;
        box.classList.toggle("narrow", on);
        svg.setAttribute("viewBox", on ? `0 0 ${card.x - 8} ${H}` : vb);
        if (on) { moved.forEach(([el, mark]) => { el.replaceWith(mark); fw.append(el); }); requestAnimationFrame(scrollToDevice); }
        else moved.forEach(([el, mark]) => mark.replaceWith(el));
      }
      if (on) requestAnimationFrame(() => swipe.classList.toggle("need", pane.scrollWidth > pane.clientWidth + 40));
      if (la && la.resize) la.resize(on ? Math.round(Math.max(360, Math.min(1200, box.clientWidth * 1.05))) : W);
    }
    /* Start the scroll where the drawing begins, past the empty callout lane on the left. */
    function scrollToDevice() {
      let min = Infinity;
      for (const el of svg.children) {
        if (el.tagName === "defs" || el.classList.contains("co")) continue;
        const b = el.getBBox ? el.getBBox() : null;
        if (b && (b.width || b.height)) min = Math.min(min, b.x);
      }
      if (min < Infinity) pane.scrollLeft = Math.max(0, min - 12) * svg.clientWidth / (card.x - 8);
    }
    const mq = matchMedia(NARROW);
    apply(mq.matches);
    mq.addEventListener("change", e => apply(e.matches));
    addEventListener("resize", () => { if (narrow) apply(true); });
  }

  // ---------------------------------------------------------------- scene parts
  /* The MCU: a box with pin stubs. left/right: [[y, "NAME"]]; top/bottom: [[x, "NAME"]]. */
  function chip(svg, o) {
    const { x, y, w, h } = o, g = S("g");
    g.append(S("rect", { class: "chip", x, y, width: w, height: h, rx: 8 }));
    if (o.dot !== false) g.append(S("circle", { class: "p1", cx: x + 9, cy: y + 9, r: 2.2 }));   // pin 1, as on a real package
    (o.left || []).forEach(([py, n]) => g.append(S("line", { class: "pin", x1: x - 10, x2: x, y1: py, y2: py }), S("text", { class: "t s", x: x + 8, y: py + 3 }, n)));
    (o.right || []).forEach(([py, n]) => g.append(S("line", { class: "pin", x1: x + w, x2: x + w + 10, y1: py, y2: py }), S("text", { class: "t s end", x: x + w - 8, y: py + 3 }, n)));
    (o.top || []).forEach(([px, n]) => g.append(S("line", { class: "pin", x1: px, x2: px, y1: y - 10, y2: y }), S("text", { class: "t s mid", x: px, y: y + 16 }, n)));
    (o.bottom || []).forEach(([px, n]) => g.append(S("line", { class: "pin", x1: px, x2: px, y1: y + h, y2: y + h + 10 }), S("text", { class: "t s mid", x: px, y: y + h - 8 }, n)));
    const cx = o.labelAt ? o.labelAt[0] : x + w / 2, cy = o.labelAt ? o.labelAt[1] : y + h / 2;
    g.append(S("text", { class: "t b mid", x: cx, y: cy }, o.name || "MCU"));
    if (o.sub) g.append(S("text", { class: "t s mid", x: cx, y: cy + 16 }, o.sub));
    svg.append(g);
    return g;
  }
  /* The firmware card, with dashed zoom lines from the chip's right edge. */
  function card(svg, o) {
    svg.__card = { x: o.x, y: o.y, w: o.w, h: o.h };
    if (o.from) {
      const c = o.from;
      svg.append(S("line", { class: "zoom", x1: c.x + c.w, y1: c.y, x2: o.x, y2: o.y + 30 }), S("line", { class: "zoom", x1: c.x + c.w, y1: c.y + c.h, x2: o.x, y2: o.y + o.h - 30 }));
    }
    svg.append(S("rect", { class: "card", x: o.x, y: o.y, width: o.w, height: o.h, rx: 10 }));
  }
  /* A titled section of the card. sep: draw a rule 24 px above the title. */
  function section(svg, o) {
    if (o.sep) svg.append(S("line", { class: "sep", x1: o.x - 8, x2: o.x2 + 6, y1: o.y - 24, y2: o.y - 24 }));
    svg.append(S("text", { class: "t h", x: o.x, y: o.y }, o.title));
    if (o.lessons) lessons(svg, o.x2, o.y, o.lessons, "t s", "end");
  }
  /* A state diagram. states: {NAME: [x, y]}; paths: {"A>B": "M.. L.."}; labels: [[text, x, y, "mid"|"end"|""]]. */
  function stateMachine(svg, o) {
    const w = o.w || 120, h = o.h || 28, id = "ins-arr-" + Math.random().toString(36).slice(2, 8);
    const defs = S("defs"), mk = S("marker", { id, viewBox: "0 0 8 8", refX: 7, refY: 4, markerWidth: 5, markerHeight: 5, orient: "auto" });
    mk.append(S("path", { d: "M0 0 L8 4 L0 8 z", fill: "var(--muted)" })); defs.append(mk); svg.append(defs);
    const arrows = {}, boxes = {}, stop = o.stop || [];
    for (const k in o.paths) { const p = S("path", { class: "arr", d: o.paths[k], "marker-end": `url(#${id})` }); arrows[k] = p; svg.append(p); }
    (o.labels || []).forEach(([t, x, y, a]) => svg.append(S("text", { class: "t s" + (a ? " " + a : ""), x, y }, t)));
    for (const n in o.states) {
      const [x, y] = o.states[n], g = S("g", { class: "st" + (stop.includes(n) ? " stop" : "") });
      g.append(S("rect", { x, y, width: w, height: h, rx: 6 }), S("text", { x: x + w / 2, y: y + h / 2 + 4 }, (o.names && o.names[n]) || n));
      boxes[n] = g; svg.append(g);
    }
    let cur = null, curEdge = null, inT = -1e9, edgeT = -1e9;
    return {
      set(state, edge) {
        const now = performance.now();
        if (state !== cur) { if (cur !== null) inT = now; cur = state; }
        if (edge !== curEdge) { if (edge) edgeT = now; curEdge = edge; }
        const fresh = now - inT < 700, flowing = now - edgeT < 1600;
        for (const n in boxes) cls(boxes[n], "st" + (stop.includes(n) ? " stop" : "") + (n === state ? " on" + (fresh ? " in" : "") : ""));
        for (const k in arrows) cls(arrows[k], "arr" + (k === edge ? " on" + (flowing ? " fresh" : "") : ""));
      } };
  }
  /* A few lines of code; set([i, j]) lights the lines that run now. Line numbers sit in a narrow gutter at x,
     quiet, and the code starts 15 px further right; nums: false for a listing that has addresses or whose
     <text> elements a demo rewrites by index. */
  function code(svg, o) {
    const g = S("g", { class: "code" }), lh = o.lh || 16, rows = [], nums = o.nums !== false;
    const hl = S("g", { class: "hl" }), bars = [];
    g.append(hl);
    const bar = () => {
      const b = S("g", { opacity: 0 }), h = { b, hb: S("rect", { class: "hb", x: o.x - 6, y: 0, width: o.w, height: lh, rx: 3 }),
                                             hm: S("rect", { class: "hm", x: o.x - 6, y: 0, width: 2, height: lh, rx: 1 }), shown: false };
      b.append(h.hb, h.hm); hl.append(b); bars.push(h); return h;
    };
    const place = (h, top, n, snap) => {
      const ty = `translate(0px, ${top}px)`, ht = n * lh;
      if (!h.shown || snap) {  // a bar that comes back appears where it is needed, then fades in; it does not fly in
        h.b.style.transition = "none"; h.hb.style.transition = h.hm.style.transition = "none";
        h.b.style.transform = ty; h.hb.style.height = h.hm.style.height = ht + "px";
        h.b.getBoundingClientRect();
        h.b.style.transition = h.hb.style.transition = h.hm.style.transition = "";
      } else { h.b.style.transform = ty; h.hb.style.height = h.hm.style.height = ht + "px"; }
      h.hb.setAttribute("height", ht); h.hm.setAttribute("height", ht);
      h.b.setAttribute("opacity", 1); h.shown = true;
    };
    let lit = "", litT = -1e9;
    o.lines.forEach((l, i) => {
      const r = S("g"), y = o.y + i * lh;
      r.append(S("rect", { x: o.x - 6, y: y - lh + 4, width: o.w, height: lh, rx: 3 }));
      if (nums) r.append(S("text", { class: "ln", x: o.x + 9, y, "aria-hidden": "true" }, String(i + 1)));
      r.append(S("text", { x: o.x + (nums ? 15 : 0), y, "xml:space": "preserve" }, l));
      rows.push(r); g.append(r);
    });
    svg.append(g);
    return { g, set(on) {
      const key = on.join();
      if (key === lit) return;
      lit = key;
      // lines that change faster than the slide (a fast speed) jump, so the bar never trails the lit text
      const now = performance.now(), snap = now - litT < 300;
      litT = now;
      rows.forEach((r, i) => cls(r, on.includes(i) ? "on" : ""));
      const runs = [];
      [...on].filter(i => i >= 0 && i < rows.length).sort((a, b) => a - b).forEach(i => {
        const r = runs[runs.length - 1];
        if (r && i === r[0] + r[1]) r[1]++; else if (!r || i >= r[0] + r[1]) runs.push([i, 1]);
      });
      runs.forEach(([i, n], k) => place(bars[k] || bar(), o.y + i * lh - lh + 4, n, snap));
      bars.slice(runs.length).forEach(h => { h.b.setAttribute("opacity", 0); h.shown = false; });
    } };
  }
  /* Variables in RAM, one <text> per line, written as markup (use k, v, bits). */
  const k = x => `<tspan class="k">${esc(x)}</tspan>`;
  const v = (x, c) => `<tspan class="${c || "v"}">${esc(x)}</tspan>`;
  const bits = (val, n, lit) => { let s = ""; for (let b = n - 1; b >= 0; b--) { const on = val >> b & 1; s += `<tspan class="b${lit === 0 ? 1 - on : on}">${on}</tspan>`; } return "0b" + s; };
  /* A line whose value changes after it held still for STILL ms gets a short glow behind it, so a flag that
     flips or a counter that steps is seen; a value that changes all the time (a running count) does not. */
  const STILL = 500;
  function ram(svg, x, y, lh) {
    const g = S("g", { class: "var", "data-x": x }); svg.append(g);
    const step = lh || 19, rows = [];
    return { set(lines) {
      const now = performance.now();
      lines.forEach((l, i) => {
        let r = rows[i];
        if (!r) {
          r = rows[i] = { glow: S("rect", { class: "chg-bg", x: x - 4, y: y + i * step - 13, height: 17, rx: 3, width: 0 }),
                          t: S("text", { x, y: y + i * step, "xml:space": "preserve" }), html: null, at: -1e9 };
          g.append(r.glow, r.t);
        }
        if (l === r.html) return;
        const first = r.html === null;
        r.t.innerHTML = l; r.html = l;
        if (!first && now - r.at > STILL) {
          r.glow.setAttribute("width", Math.ceil(r.t.getComputedTextLength ? r.t.getComputedTextLength() + 8 : 200));
          r.glow.classList.remove("chg"); r.glow.getBoundingClientRect(); r.glow.classList.add("chg");
        }
        r.at = now;
      });
      rows.slice(lines.length).forEach(r => { if (r.html !== "") { r.t.innerHTML = ""; r.html = ""; } });
    } };
  }
  /* The UART log: the newest n lines, each with a timestamp. fmt(t) formats the time. */
  function uart(svg, o) {
    const g = S("g", { class: "log", "data-x": o.x }), lines = [], n = o.n || 6, lh = o.lh || 17;
    const fmt = o.fmt || (t => "[" + t.toFixed(2).padStart(7, " ") + "]");
    svg.append(g);
    let dirty = true;
    made.push({ save: () => lines.slice(), load: l => { lines.length = 0; lines.push(...l); dirty = true; } });
    function render() {
      if (!dirty) return; dirty = false;
      g.innerHTML = lines.map(([t, txt], i) => `<text x="${o.x}" y="${o.y + i * lh}" class="${i === lines.length - 1 ? "new" : ""}" xml:space="preserve">${esc(fmt(t))} ${esc(txt)}</text>`).join("")
        || `<text x="${o.x}" y="${o.y}">${esc(o.empty || "waiting…")}</text>`;
    }
    return { log(t, txt, quiet) { if (!quiet) mark(txt); lines.push([t, txt]); if (lines.length > n) lines.shift(); dirty = true; }, render, clear() { lines.length = 0; dirty = true; } };
  }
  /* Callout cards. defs: [id, x, y, w, title, [lines], [lessons], target]; target is [x, y] or a function
     returning one (for parts that move). show(id, ms) puts it up for ms; hot(el, id) shows it on hover;
     use(id, false) hides it in every mode (a part the scene does not show just now).
     Auto mode keeps the scene readable: a show() while the card is up does not keep it up, a card that has just
     been shown rests for REST ms before an event can show it again (so a repeating event, a heater on every
     tick, does not pin it), and at most AUTO_MAX cards that events put up are on at once, the newest. A card
     under the pointer always shows. */
  const REST = 15000, AUTO_MAX = 2;
  function callouts(svg, defs) {
    const co = {};
    defs.forEach(([id, x, y, w, title, lines, les, target]) => {
      const g = S("g", { class: "co" }), h = 34 + lines.length * 13;
      const lead = S("line", { class: "lead" }), dot = S("circle", { class: "ld", r: 3 });
      g.append(lead, dot, S("rect", { x, y, width: w, height: h, rx: 6 }), S("text", { class: "ch", x: x + 8, y: y + 15 }, title));
      lines.forEach((l, i) => g.append(S("text", { class: "ct", x: x + 8, y: y + 29 + i * 13 }, l)));
      if (les && les.length) lessons(g, x + 8, y + h - 8, les, "cl", "start");
      svg.append(g);
      co[id] = { g, lead, dot, box: [x, y, w, h], target, until: 0, rest: 0, at: 0, hover: false, use: true };
    });
    function place(c) {
      const [tx, ty] = typeof c.target === "function" ? c.target() : c.target;
      const [x, y, w, h] = c.box;
      const cx = Math.max(x, Math.min(x + w, tx)), cy = Math.max(y, Math.min(y + h, ty));
      c.lead.setAttribute("x1", cx); c.lead.setAttribute("y1", cy); c.lead.setAttribute("x2", tx); c.lead.setAttribute("y2", ty);
      c.dot.setAttribute("cx", tx); c.dot.setAttribute("cy", ty);
    }
    return {
      show(id, ms) {
        const c = co[id], now = performance.now();
        if (!c || now < c.until || now < c.rest) return;
        c.at = now; c.until = now + (ms || 3500); c.rest = c.until + REST;
      },
      use(id, on) { if (co[id]) co[id].use = on; },
      hot(el, id) {
        el.addEventListener("pointerenter", () => { if (co[id]) co[id].hover = true; });
        el.addEventListener("pointerleave", () => { if (co[id]) co[id].hover = false; });
        return el;
      },
      update(now, mode) {
        const t = performance.now();      // show() times are wall times; `now` may be a loop's
        const up = Object.values(co).filter(c => c.use && !c.hover && t < c.until).sort((a, b) => b.at - a.at).slice(0, AUTO_MAX);
        for (const id in co) {
          const c = co[id], on = c.use && (mode === "all" || (mode === "auto" && (c.hover || up.includes(c))));
          c.g.classList.toggle("show", on);
          if (on) place(c);
        }
      },
      raise() { for (const id in co) svg.append(co[id].g); } };       // keep the cards above parts drawn later
  }
  /* An invisible hover area. */
  const hotspot = attrs => S("rect", Object.assign({ class: "hot" }, attrs));

  // ---------------------------------------------------------------- logic analyzer
  /* lanes: [{ name, kind, key, type: "dig" | "pwm" | "ana", cls, period, max }]. Time is in the sim's unit;
     tick(t) formats an axis label for "t units ago". */
  function analyzer(o) {
    let W = o.width || 1200, x1 = W - 12;
    const x0 = 150, lh = 28, n = o.lanes.length;
    let secs = o.secs, steps0 = o.steps || 8;
    const svg = S("svg", { viewBox: `0 0 ${W} ${n * lh + 26}`, role: "img", "aria-label": "Logic analyzer" });
    const gridG = S("g");
    svg.append(gridG);
    function grid(steps, every) {
      gridG.textContent = "";
      for (let i = 0; i <= steps; i++) {
        const x = x0 + (x1 - x0) * i / steps, ago = secs * (steps - i) / steps;
        gridG.append(S("line", { class: "grid", x1: x, x2: x, y1: 6, y2: n * lh + 6, opacity: .45 }));
        if (i % (every || 1) === 0) gridG.append(S("text", { class: "t s " + (i === 0 ? "" : i === steps ? "end" : "mid"), x, y: n * lh + 20 }, i === steps ? "now" : "−" + (o.label ? o.label(ago) : ago + " s")));
      }
    }
    grid(o.steps || 8);
    const paths = o.lanes.map((l, i) => {
      const y = 6 + i * lh;
      svg.append(S("text", { class: "t", x: 14, y: y + 14 }, l.name), S("text", { class: "t s", x: 14, y: y + 24 }, l.kind || ""));
      const p = S("path", { class: "lan" + (l.type === "ana" ? " ana" : "") + (l.cls ? " " + l.cls : "") }); svg.append(p); return p;
    });
    const hist = [];
    let tNow = null, tSteps = -1, rate = 0, rawNow = -Infinity, shown = -Infinity;   // this trace's clock
    /* Step points on the timeline: a sample taken after a step point carries a flag, and while the demo is
       paused each flagged time in the window gets a faint tick (the newest in accent), so the trace shows
       where each Step stopped. Hidden while it plays. */
    const pinG = S("g", { class: "pins" }); svg.append(pinG);
    let pinMarks = marks, pinKey = "";
    made.push({ save: () => hist.slice(), load: h => {                       // for Back: the trace as it was
      hist.length = 0; hist.push(...h); tNow = null; rawNow = shown = -Infinity; } });
    const head = E("div", { class: "la-head" }, [E("span", { text: o.title || "Logic analyzer" }), E("span", { text: o.note || "" })]);
    return {
      els: [head, E("div", { class: "pane" }, [svg])],
      /* Keeps one sample older than the window, so the trace starts at the left edge with the right level. */
      push(t, sig) {
        const pt = marks !== pinMarks; pinMarks = marks;
        hist.push(pt ? [t, sig, 1] : [t, sig]); while (hist.length > 1 && hist[1][0] < t - secs) hist.shift(); },
      clear() { hist.length = 0; },
      /* A new window length (a demo whose speed spans decades keeps the window a few wall seconds long). */
      setSecs(sx) { if (sx === secs) return; secs = sx; if (W < 900) grid(4, 2); else grid(steps0); },
      get secs() { return secs; },
      /* Narrow screens: a smaller coordinate width, so the lane names stay readable. */
      resize(w) {
        if (w === W) return;
        W = w; x1 = W - 12;
        svg.setAttribute("viewBox", `0 0 ${W} ${n * lh + 26}`);
        if (W < 900) grid(4, 2); else grid(steps0);
      },
      /* Inside a loop frame, `now` is moved on by the time the loop has accumulated but not yet stepped
         (scaled by how fast this demo's clock ran over the last steps, so a paused clock stays put). In slow
         motion a step can take several frames, and without this the trace would stand still, then jump. */
      draw(now) {
        const f = frameCtx;
        if (f && f.probe) return;                           // a Step is looking for the next change
        if (f && f.steps !== tSteps) {
          rate = tNow === null || now < tNow || f.steps < tSteps ? 0 : Math.min(4, (now - tNow) / ((f.steps - tSteps) * f.tick));
          tNow = now; tSteps = f.steps;
        }
        if (now < rawNow) shown = -Infinity;               // the demo reset its clock
        rawNow = now;
        if (f) now = Math.max(now + f.lead * rate, shown);  // never step back when a clock pauses
        shown = now;
        const t0 = now - secs, X = t => Math.max(x0, x1 - (now - t) / secs * (x1 - x0));
        const xs = f && f.pins ? hist.filter(h => h[2] && h[0] >= t0).slice(-40).map(h => X(h[0]).toFixed(1)) : [];
        const key = xs.join();
        if (key !== pinKey) {
          pinKey = key;
          pinG.textContent = "";
          xs.forEach((x, i) => {
            const last = i === xs.length - 1;
            pinG.append(S("line", { class: "pin-l" + (last ? " now" : ""), x1: x, x2: x, y1: 6, y2: n * lh + 6 }),
                        S("path", { class: "pin-t" + (last ? " now" : ""), d: `M${x - 3.5} 0 H${+x + 3.5} L${x} 5 Z` }));
          });
        }
        let k = 0;
        while (k < hist.length && hist[k][0] < t0) k++;
        const vis = hist.slice(Math.max(0, k - 1));
        o.lanes.forEach((l, i) => {
          const y0 = 6 + i * lh, hi = y0 + 4, lo = y0 + 22;
          if (!vis.length) { paths[i].setAttribute("d", ""); return; }
          let d;
          if (l.type === "ana") {
            const Y = v => (lo - (lo - hi) * Math.max(0, Math.min(1, v / (l.max || 1)))).toFixed(1);
            const pts = vis.map(([t, s]) => [t, s[l.key]]);
            if (pts.length > 1 && pts[0][0] < t0) {        // the line enters at the left edge, interpolated
              const [ta, va] = pts[0], [tb, vb] = pts[1];
              pts[0] = [t0, va + (vb - va) * (t0 - ta) / (tb - ta || 1)];
            }
            d = pts.map(([t, v], j) => (j ? "L" : "M") + X(t).toFixed(1) + " " + Y(v)).join(" ");
          } else {
            d = `M${X(vis[0][0]).toFixed(1)} ${lo}`;
            let prev = lo;
            for (const [t, s] of vis) {
              const val = s[l.key];
              const lvl = l.type === "pwm" ? (val > 0 && (t % l.period) / l.period < val ? hi : lo) : (val ? hi : lo);
              const x = X(t).toFixed(1);
              if (lvl !== prev) d += ` L${x} ${prev} L${x} ${lvl}`;
              prev = lvl;
            }
            d += ` L${X(now).toFixed(1)} ${prev} L${X(now).toFixed(1)} ${lo} Z`;
          }
          paths[i].setAttribute("d", d);
        });
      } };
  }

  // ---------------------------------------------------------------- simulation loop
  /* Runs step(tick) in fixed steps of `tick` sim units, `speed()` sim units per wall second, sample() every
     `every` steps and at the end of any frame that stepped, and render(now) once per frame. Frames longer than
     0.1 s are clipped.
     Paused (runCtl), the model stands still and render() still runs, for hover and callouts.
     Step points are marks: a UART log line (unless logged quiet) or I.mark("what happened and why it matters"),
     made by the model in step() or by a button's handler. Choose them so that each Step tells something: an
     interrupt taken, a sample converted, a frame field sent, not every line of code or every pin edge. Step
     plays until the tick that makes one, then pauses there; after GO_WALL seconds without one it pauses and
     says so, or at once when the demo's `idle()` says nothing will happen until the learner presses something.
     Pressed again while it plays, Step runs the ticks at once (up to `stepMax` sim units, else what the
     slowest speed shows in STEP_WALL seconds) to the point.
     Back: the loop keeps the last HISTORY step points (a few per frame at most) and the state before each Step,
     and Back puts the newest older one back. A state is the analyzer traces and UART logs of this widget (they
     register themselves in `made`), the objects `keep()` returns (restored in place, so closures that hold them
     still see them) and, for loose variables, `vars`: { get: () => ({ a, b }), set: v => ({ a, b } = v) }.
     Everything the model reads must be in one of these; settings the learner chose (speed, mode) stay as they
     are, and changing one forgets the history (a seg does it by itself, a button that toggles a setting calls
     I.setting()). DOM nodes and functions are kept by reference. Buttons must show the model in render(), not
     only in their click, or Back leaves them stale. */
  const STEP_WALL = 30, GO_WALL = 20, HISTORY = 200, SAVES_PER_FRAME = 4;
  let frameCtx = null;                              // the loop frame being rendered, read by analyzer.draw()
  let made = [];                                    // analyzers and UART logs made since the last loop()
  function clone(v, seen) {
    if (v === null || typeof v !== "object" || (typeof Node !== "undefined" && v instanceof Node)) return v;
    if (seen.has(v)) return seen.get(v);
    if (ArrayBuffer.isView(v)) { const c = v.slice(); seen.set(v, c); return c; }
    if (v instanceof Map) { const c = new Map(); seen.set(v, c); v.forEach((x, k) => c.set(k, clone(x, seen))); return c; }
    if (v instanceof Set) { const c = new Set(); seen.set(v, c); v.forEach(x => c.add(clone(x, seen))); return c; }
    const c = Array.isArray(v) ? [] : Object.create(Object.getPrototypeOf(v));
    seen.set(v, c);
    for (const k of Object.keys(v)) c[k] = clone(v[k], seen);
    return c;
  }
  /* Put saved roots back into the live objects. A saved root met inside another maps to its live object. */
  function restoreRoots(live, saved) {
    const seen = new Map(saved.map((x, i) => [x, live[i]]));
    saved.forEach((x, i) => {
      const r = live[i];
      if (ArrayBuffer.isView(r)) { r.set(x); return; }
      if (r instanceof Map || r instanceof Set) { r.clear(); x.forEach((v, k) => r instanceof Map ? r.set(k, clone(v, seen)) : r.add(clone(v, seen))); return; }
      const fresh = {};
      for (const k of Object.keys(x)) fresh[k] = clone(x[k], seen);
      if (Array.isArray(r)) { r.length = 0; r.push(...Object.values(fresh)); return; }
      for (const k of Object.keys(r)) if (!(k in fresh)) delete r[k];
      Object.assign(r, fresh);
    });
  }
  function loop(o) {
    let last = null, acc = 0, n = 0, sampled = 0;
    const every = o.every || 1, maxSteps = o.maxSteps || 5000;
    const run = (o.box && o.box.__run) || lastRun;
    const parts = made;
    lastRun = null; made = [];
    const stepping = !!(run && run.stepping);
    // ---- Back: saved states, oldest first, each with the step count n it was taken at and what led to it.
    // One state per n: a newer save at the same n (the learner pressed something while paused) replaces it.
    const hist = [];
    let seenMarks = marks, ver = settingsVer, saves = 0, owed = false;
    function save(said) {
      const roots = o.keep ? o.keep() : [], seen = new Map();
      const top = hist[hist.length - 1];
      if (top && top.n === n) { hist.pop(); if (!said) said = top.said; }
      if (!said) said = why;                        // the last thing that happened before this state
      hist.push({ n, said, roots: roots.map(x => clone(x, seen)), vars: o.vars ? clone(o.vars.get(), seen) : null,
                  parts: parts.map(p => p.save()) });
      if (hist.length > HISTORY) hist.shift();
    }
    function restore(e) {
      if (o.keep) restoreRoots(o.keep(), e.roots);
      if (o.vars) o.vars.set(clone(e.vars, new Map()));
      parts.forEach((p, i) => p.load(e.parts[i]));
      n = e.n;
    }
    // The newest saved state from before now (one saved at this n is what the screen shows).
    const older = () => { for (let i = hist.length - 1; i >= 0; i--) if (hist[i].n !== n) return i; return -1; };
    if (run) run.canBack = () => older() >= 0;
    function goBack(now) {
      const i = older();
      if (i < 0) { run.stop("Back: nothing older is kept"); return; }
      const e = hist[i];
      hist.length = i;                              // what came after it is gone; Step builds it again
      restore(e);
      probe(now);
      seenMarks = marks;
      hist.push(e);                                 // the state on screen, so Step and Back know where they are
      run.stop("Back to: " + (e.said || "the oldest state kept"));
    }
    function probe(now) {
      if (o.sample) { o.sample(); sampled = n; }
      frameCtx = { lead: 0, steps: n, tick: o.tick, probe: true };
      try { o.render(now); } finally { frameCtx = null; }
    }
    /* A step point was just made: keep it for Back (a few per frame), and end a Step there. */
    function point() {
      seenMarks = marks;
      if (o.sample && sampled !== n) { o.sample(); sampled = n; }
      if (saves < SAVES_PER_FRAME) { save(why); saves++; owed = false; } else owed = true;
      if (run.going) { if (owed) { save(why); owed = false; } acc = 0; run.stop("Step: " + why); return true; }
      return false;
    }
    /* Step pressed again while it plays: run the ticks at once to the next point. */
    function rush(now) {
      const most = Math.min(30000, Math.max(1, Math.round((o.stepMax || run.slowest * STEP_WALL) / o.tick)));
      const t0 = performance.now();
      for (let c = 0; c < most && performance.now() - t0 < 400; c++) {
        o.step(o.tick); n++;
        if (n % every === 0 && o.sample) { o.sample(); sampled = n; }
        if (marks !== seenMarks) { probe(now); point(); return; }
      }
      probe(now);
      save("a while later, nothing happened");
      run.stop("Step: nothing happens until you press something");
    }
    function frameFn(now) {
      if (ver !== settingsVer) { ver = settingsVer; hist.length = 0; }
      saves = 0;
      // A button's handler made a point between frames: keep the state it left.
      if (stepping && marks !== seenMarks) { seenMarks = marks; save(why); saves++; }
      if (run && run.going && !run.goT) { run.goT = now; save(""); }   // the state this Step starts from
      if (run && run.paused) {
        acc = 0;
        if (run.back) { run.back = 0; run.rush = 0; goBack(now); }
      } else if (last !== null) {
        if (run && run.going && run.rush) { run.rush = 0; rush(now); }
        else {
          acc += Math.min(0.1, (now - last) / 1000) * o.speed();
          let c = 0;
          while (acc >= o.tick && c++ < maxSteps) {
            acc -= o.tick;
            o.step(o.tick);
            if (++n % every === 0 && o.sample) { o.sample(); sampled = n; }
            if (stepping && marks !== seenMarks && point()) break;
          }
          if (c >= maxSteps) acc = 0;
          // In slow motion a frame runs fewer than `every` steps: sample anyway, or the trace lags the scene.
          if (o.sample && sampled !== n) { o.sample(); sampled = n; }
          if (owed) { save(why); owed = false; }
          if (run && run.going && o.idle && o.idle()) {
            save("");
            run.stop("Step: nothing happens until you press something");
          } else if (run && run.going && now - run.goT > GO_WALL * 1000) {
            save("a while later, nothing happened");
            run.stop(`Step: no step point in ${GO_WALL} s. Press something, or play at a faster speed.`);
          }
        }
      }
      frameCtx = { lead: acc, steps: n, tick: o.tick, pins: stepping && run.paused && !run.going };
      try { o.render(now); } finally { frameCtx = null; }
      if (stepping) run.showBack();
      last = now;
      requestAnimationFrame(frameFn);
    }
    o.render(0);
    requestAnimationFrame(frameFn);
  }

  /* Mount: inject the CSS once (plus the device's own), then call mount(box) on every .widget.<name>. */
  function register(name, mount, extraCss) {
    function init() {
      if (!document.getElementById("ins-css")) { const st = document.createElement("style"); st.id = "ins-css"; st.textContent = CSS; document.head.appendChild(st); }
      if (extraCss && !document.getElementById("ins-css-" + name)) { const st = document.createElement("style"); st.id = "ins-css-" + name; st.textContent = extraCss; document.head.appendChild(st); }
      document.querySelectorAll(".widget." + name).forEach(mount);
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  }

  window.Inside = { S, E, esc, cls, hold, steady, lessonHref, lessons, cap, btn, pill, seg, frame, chip, card, section, stateMachine, code,
                    k, v, bits, ram, uart, callouts, hotspot, analyzer, loop, register, mark, setting, get why() { return why; } };
})();
