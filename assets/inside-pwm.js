/* Look inside PWM (inside/pwm.html). Load after manifest.js, course.js and inside.js.
 *
 *   <div class="widget pwm"></div>
 *
 * A concept page, not a device. One timer channel (TIM3_CH1) drives one of three loads.
 * Timer (lesson 73): the counter CNT ticks at the timer clock ÷ prescaler, counts 0 .. ARR and wraps to 0,
 *   which is the update event. In PWM mode 1 the pin is high while CNT < CCR1, so
 *   duty = CCR1 / (ARR + 1) and frequency = clock / (prescaler x (ARR + 1)).
 *   PSC, ARR and CCR1 are preloaded (ARPE, OC1PE, lesson 73): a write goes to the preload register and the
 *   timer copies it into the active one at the next update event. The scene shows both when they differ.
 * The counter is simulated exactly: each step finds the compare match and the wrap inside the step and
 *   pushes the pin's edges to the analyzer at their exact times.
 * Loads: an LED (brightness follows the average, lesson 59), a DC motor (speed follows the average voltage
 *   through a lag) and a hobby servo, which reads the pulse width once per frame and ignores frames that are
 *   not about 20 ms long. The 1 ms to 2 ms range is the usual hobby-servo convention that lessons 59 and
 *   71 give, not a figure for every servo.
 * Speed: 1/1000× to 1× real time. The analyzer's window is about four wall seconds of sim time, so the
 *   picture scrolls at the same pace at every speed; when that window holds too many periods to draw, the
 *   pin lane shows the average instead and the note says so.
 * Illustrative numbers, not a product: the 1 MHz timer clock, the motor lag (0.3 s), the servo's slew
 *   (300 degrees/s) and the 50 Hz flicker threshold for the LED note.
 */
(function () {
  "use strict";
  const I = window.Inside, S = I.S, cls = I.cls;
  const CSS = `
  .pwm .blk{fill:var(--bg);stroke:var(--muted);stroke-width:1.2}
  .pwm .blk.on{stroke:var(--accent);fill:var(--accent-soft)}
  .pwm .gbox{fill:var(--bg);stroke:var(--muted);stroke-width:1.2}
  .pwm .gcnt{fill:var(--accent-soft);stroke:var(--accent);stroke-width:1}
  .pwm .gcnt.blur{fill:var(--rule);stroke:none}
  .pwm .ghi{fill:var(--warn-soft)}
  .pwm .gcmp{stroke:var(--warn);stroke-width:2.4}
  .pwm .gpre{stroke:var(--warn);stroke-width:1.4;stroke-dasharray:3 3}
  .pwm .tk{stroke:var(--muted);stroke-width:1}
  .pwm .lamp{fill:var(--bg);stroke:var(--muted);stroke-width:1.5}
  .pwm .glow{fill:var(--warn);stroke:none}
  .pwm .core{fill:var(--warn);stroke:none}
  .pwm .mot{fill:var(--code-bg);stroke:var(--muted);stroke-width:1.5}
  .pwm .spoke{stroke:var(--warn);stroke-width:3;stroke-linecap:round}
  .pwm .srv{fill:var(--code-bg);stroke:var(--muted);stroke-width:1.2}
  .pwm .horn{stroke:var(--fg);stroke-width:4;stroke-linecap:round}
  .pwm .arc{fill:none;stroke:var(--rule);stroke-width:1.2;stroke-dasharray:2 3}
  .pwm .rng{width:8.5rem;vertical-align:middle;accent-color:var(--accent)}`;

  const W = 1200, H = 600, CLK = 1e6;
  const PSCS = [1, 10, 100, 1000], TOPS = [49, 999, 19999];
  const P = { tick: 1e-5, lag: 0.3, servoRate: 300, eye: 50, wall: 4, maxPeriods: 100, follow: 5, ledFollow: 25 };
  const CHIP = { x: 180, y: 96, w: 430, h: 354 };
  const CLKB = { x: 200, y: 150, w: 104, h: 40 }, PSCB = { x: 330, y: 150, w: 104, h: 40 };
  const G = { x: 210, y: 252, w: 370, h: 36 };                       // the counter gauge
  const CMP = { x: 300, y: 370, w: 190, h: 40 };
  const PIN = { x: CHIP.x + CHIP.w, y: 390 };
  const LD = { x: 735, y: 300 };                                     // the load's centre
  const CARD = { x: 850, y: 16, w: 340, h: 568 };
  const SX = CARD.x + 22, RX = CARD.x + CARD.w - 20;
  const fmtHz = f => f >= 1000 ? +(f / 1000).toFixed(2) + " kHz" : f >= 10 ? +f.toFixed(1) + " Hz" : +f.toFixed(3) + " Hz";
  const fmtT = s => s >= 1 ? +s.toFixed(2) + " s" : s >= 1e-3 ? +(s * 1e3).toFixed(2) + " ms" : +(s * 1e6).toFixed(1) + " µs";

  function mount(box) {
    const s = S("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "A hardware timer: a prescaler, a counter that wraps at ARR, a compare with CCR1, and the output pin driving an LED, a DC motor or a servo" });
    const d = {};
    const T = (x, y, c, txt) => S("text", { class: "t" + (c ? " " + c : ""), x, y }, txt);

    // ---- the chip and the timer inside it
    I.chip(s, { ...CHIP, name: "MCU · TIM3", labelAt: [CHIP.x + CHIP.w - 70, CHIP.y + 26] });
    s.append(S("line", { class: "pin", x1: PIN.x, x2: PIN.x + 10, y1: PIN.y, y2: PIN.y }), T(PIN.x + 14, PIN.y - 8, "s", "TIM3_CH1"));
    d.clk = S("rect", { class: "blk", x: CLKB.x, y: CLKB.y, width: CLKB.w, height: CLKB.h, rx: 5 });
    d.psc = S("rect", { class: "blk", x: PSCB.x, y: PSCB.y, width: PSCB.w, height: PSCB.h, rx: 5 });
    d.pscT = T(PSCB.x + PSCB.w / 2, PSCB.y + 25, "b mid acc", "÷1");
    d.tickT = T(PSCB.x + PSCB.w + 14, PSCB.y + 18, "s", "");
    d.tickT2 = T(PSCB.x + PSCB.w + 14, PSCB.y + 31, "s", "");
    s.append(d.clk, d.psc,
      T(CLKB.x + CLKB.w / 2, CLKB.y - 8, "s mid", "timer clock"), T(CLKB.x + CLKB.w / 2, CLKB.y + 25, "b mid", "1 MHz"),
      T(PSCB.x + PSCB.w / 2, PSCB.y - 8, "s mid", "prescaler"), d.pscT, d.tickT, d.tickT2,
      S("path", { class: "w", d: `M${CLKB.x + CLKB.w} ${CLKB.y + 20} H${PSCB.x}` }));
    d.wTick = S("path", { class: "w", d: `M${PSCB.x + PSCB.w / 2} ${PSCB.y + PSCB.h} V${G.y - 22}` });
    s.append(d.wTick);
    // gauge: 0 .. ARR, the fill is CNT, the warm band is where the pin is high (CNT < CCR1)
    d.cntT = T(G.x, G.y - 10, "b acc", "CNT 0");
    d.arrT = T(G.x + G.w, G.y - 10, "s end", "ARR 999");
    s.append(d.cntT, d.arrT, S("rect", { class: "gbox", x: G.x, y: G.y, width: G.w, height: G.h, rx: 3 }));
    d.hi = S("rect", { class: "ghi", x: G.x + 1, y: G.y + 1, height: G.h - 2, width: 0 });
    d.fill = S("rect", { class: "gcnt", x: G.x + 1, y: G.y + 8, height: G.h - 16, width: 0 });
    d.blurT = T(G.x + G.w / 2, G.y + G.h / 2 + 4, "s mid", "");
    d.cmp = S("line", { class: "gcmp", y1: G.y - 4, y2: G.y + G.h + 4 });
    d.pre = S("line", { class: "gpre", y1: G.y - 4, y2: G.y + G.h + 4 });
    d.ccrT = T(0, G.y + G.h + 18, "s mid warn", "CCR1");
    d.preT = T(0, G.y + G.h + 32, "s mid", "");
    s.append(d.hi, d.fill, d.blurT, d.cmp, d.pre, d.ccrT, d.preT,
      S("line", { class: "tk", x1: G.x, x2: G.x, y1: G.y + G.h, y2: G.y + G.h + 5 }), T(G.x, G.y + G.h + 18, "s mid", "0"));
    // the update event marker at the wrap
    d.upd = T(G.x + G.w + 6, G.y + G.h / 2 + 4, "s", "");
    s.append(d.upd);
    // comparator and the pin
    d.cmpB = S("rect", { class: "blk", x: CMP.x, y: CMP.y, width: CMP.w, height: CMP.h, rx: 5 });
    d.cmpBT = T(CMP.x + CMP.w / 2, CMP.y + 25, "b mid", "CNT < CCR1 ?");
    s.append(S("path", { class: "w", d: `M${G.x + G.w / 2 - 60} ${G.y + G.h + 38} V${CMP.y}` }), d.cmpB, d.cmpBT,
      T(CMP.x + CMP.w / 2, CMP.y + CMP.h + 15, "s mid", "PWM mode 1: yes → pin high"));
    d.wOut = S("path", { class: "w", d: `M${CMP.x + CMP.w} ${PIN.y} H${PIN.x}` });
    d.wLoad = S("path", { class: "w", d: `M${PIN.x + 10} ${PIN.y} H${LD.x} V${LD.y + 50}` });
    s.append(d.wOut, d.wLoad);
    d.chipTxt = T(CHIP.x + CHIP.w / 2, CHIP.y + CHIP.h + 24, "s mid", "");
    s.append(d.chipTxt);

    // ---- the loads, drawn at one place; only the chosen one is shown
    d.led = S("g"), d.mot = S("g"), d.srv = S("g");
    d.glow = S("circle", { class: "glow", cx: LD.x, cy: LD.y, r: 46, opacity: 0 });
    d.core = S("circle", { class: "core", cx: LD.x, cy: LD.y, r: 22, opacity: 0 });
    d.led.append(d.glow, S("circle", { class: "lamp", cx: LD.x, cy: LD.y, r: 28 }), d.core,
      S("line", { class: "pin", x1: LD.x, x2: LD.x, y1: LD.y + 28, y2: LD.y + 50 }), T(LD.x, LD.y - 56, "b mid", "LED"));
    d.rotor = S("g");
    for (let i = 0; i < 3; i++) d.rotor.append(S("line", { class: "spoke", x1: 0, y1: 0, x2: 40 * Math.cos(i * 2.094), y2: 40 * Math.sin(i * 2.094) }));
    d.mot.append(S("circle", { class: "mot", cx: LD.x, cy: LD.y, r: 50 }), d.rotor,
      T(LD.x, LD.y - 64, "b mid", "DC motor"));
    d.horn = S("line", { class: "horn", x1: LD.x, y1: LD.y, x2: LD.x, y2: LD.y - 48 });
    d.srv.append(S("path", { class: "arc", d: `M${LD.x - 56} ${LD.y} A56 56 0 0 1 ${LD.x + 56} ${LD.y}` }),
      S("rect", { class: "srv", x: LD.x - 50, y: LD.y, width: 100, height: 50, rx: 5 }), d.horn,
      S("circle", { class: "lamp", cx: LD.x, cy: LD.y, r: 6 }),
      T(LD.x - 62, LD.y + 4, "s end", "0°"), T(LD.x + 62, LD.y + 4, "s", "180°"), T(LD.x, LD.y - 64, "b mid", "hobby servo"));
    s.append(d.led, d.mot, d.srv);
    d.l1 = T(LD.x, 150, "mid", ""); d.l2 = T(LD.x, 168, "s mid", ""); d.l3 = T(LD.x, 182, "s mid", "");
    s.append(d.l1, d.l2, d.l3);

    // ---- firmware card
    I.card(s, { ...CARD, from: CHIP });
    I.section(s, { x: SX, x2: RX, y: 44, title: "SETUP AND WRITES", lessons: [59, 73] });
    const code = I.code(s, { x: SX, y: 70, w: 304, lh: 17, lines: [
      "TIM3->CR1  |= TIM_CR1_ARPE;  /* preload */",
      "TIM3->PSC   = psc - 1;",
      "TIM3->ARR   = arr;",
      "TIM3->CCR1  = ccr;  /* OC1PE: preload */",
      "/* takes effect at the next update */" ] });
    I.section(s, { x: SX, x2: RX, y: 182, title: "RAM", lessons: [20], sep: true });
    const ram = I.ram(s, SX, 206);
    I.section(s, { x: SX, x2: RX, y: 340, title: "UART LOG", lessons: [53], sep: true });
    const uart = I.uart(s, { x: SX, y: 364, n: 12, lh: 16, fmt: t => "[" + fmtT(t).padStart(9, " ") + "]" });

    // ---- callouts
    const xOf = c => G.x + G.w * Math.min(1, c / (m.arr + 1));
    const co = I.callouts(s, [
      ["psc", 300, 12, 160, "Prescaler", ["Divides the timer clock.", "÷1000 makes each count", "1 ms instead of 1 µs."], [73], [PSCB.x + PSCB.w - 9, PSCB.y]],
      ["cnt", 8, 196, 160, "Counter (CNT)", ["Counts 0 … ARR, then", "wraps to 0: one period.", "The wrap is the update", "event."], [73], [G.x, G.y + G.h / 2]],
      ["cmp", 8, 330, 160, "Compare (CCR1)", ["Pin high while", "CNT < CCR1, so", "duty = CCR1 / (ARR + 1)."], [59, 73], () => [xOf(m.ccr), G.y + G.h + 4]],
      ["pre", 8, 440, 160, "Preload", ["A write goes to a preload", "register. The timer copies", "it at the next update event,", "so no period is cut short."], [73], [CMP.x, CMP.y + CMP.h / 2]],
      ["load", 640, 470, 200, "The load", ["LED and motor follow the", "average of the pin. A servo", "reads the pulse width."], [9, 14, 59], [LD.x, LD.y + 50]]]);
    s.append(
      co.hot(I.hotspot({ x: PSCB.x, y: PSCB.y, width: PSCB.w, height: PSCB.h }), "psc"),
      co.hot(I.hotspot({ x: G.x, y: G.y - 24, width: G.w, height: G.h + 26 }), "cnt"),
      co.hot(I.hotspot({ x: CMP.x, y: CMP.y, width: CMP.w, height: CMP.h }), "cmp"),
      co.hot(I.hotspot({ x: LD.x - 70, y: LD.y - 80, width: 140, height: 150 }), "load"));
    co.raise();

    // ---- analyzer
    const lanes = [
      { name: "CNT", kind: "0 … ARR", key: "cnt", type: "ana", max: 1000 },
      { name: "CCR1", kind: "active compare", key: "ccr", type: "ana", max: 1000, cls: "pwm" },
      { name: "TIM3_CH1", kind: "PWM out", key: "pin", type: "dig", cls: "pwm" },
      { name: "AVERAGE", kind: "what the load feels", key: "avg", type: "ana", max: 1, cls: "good" }];
    const la = I.analyzer({ secs: P.wall * 0.001, note: "", lanes, label: ago => fmtT(ago) });

    // ---- toolbar
    const ui = { psc: 0, top: 1, level: 50, load: "led" };
    const capLvl = I.cap("Duty");
    const slider = I.E("input", { class: "rng", type: "range", min: 0, max: 100, value: 50, "aria-label": "duty, or servo pulse",
      oninput: e => { ui.level = +e.target.value; firmware(); } });
    let speed = 0.001, labels = "auto";
    I.frame(box, { scene: s, analyzer: la, bar: [
      ["Output", I.cap("Load"), I.seg([["led", "LED"], ["motor", "Motor"], ["servo", "Servo"]], "led", v => setLoad(v)), capLvl, slider],
      ["Timer", I.cap("Prescaler"), I.seg([[0, "÷1"], [1, "÷10"], [2, "÷100"], [3, "÷1000"]], 0, v => { ui.psc = v; firmware(); co.show("psc", 4000); }),
       I.cap("TOP"), I.seg([[0, "49"], [1, "999"], [2, "19999"]], 1, v => { ui.top = v; firmware(); co.show("pre", 4000); })],
      [I.cap("Speed"), I.seg([[0.001, "1/1000×"], [0.01, "1/100×"], [0.1, "1/10×"], [1, "1× real"]], 0.001, v => { speed = v; }),
       I.cap("Labels"), I.seg([["auto", "Auto"], ["all", "All"], ["off", "Off"]], "auto", v => { labels = v; })]] });

    // ---------------------------------------------------------------- model
    // act: the registers the counter uses now; pre: the preload registers the firmware writes.
    const m = { t: 0, cnt: 0, psc: 1, arr: 999, ccr: 500, pre: { psc: 1, arr: 999, ccr: 500 },
                w: 0, rot: 0, horn: 90, lastPulse: 0, frameOk: false, edges: true, hl: [], hlUntil: 0, lastSample: 0,
                var: { psc: 1, arr: 999, ccr: 500 } };
    const log = (txt, quiet) => uart.log(m.t, txt, quiet);   // quiet: no step point
    const per = () => (m.arr + 1) * m.psc / CLK;
    const freq = () => 1 / per();
    /* The firmware: runs when a control changes (the slider stands in for a pot). It computes the three
       values and writes those that changed; the writes land in the preload registers. */
    function firmware() {
      const psc = PSCS[ui.psc], arr = TOPS[ui.top];
      const ccr = ui.load === "servo"
        ? Math.round((1 + ui.level / 100) / 1000 * CLK / psc)          // 1 ms .. 2 ms, in counts
        : Math.round(ui.level / 100 * (arr + 1));
      const v = m.var, hl = [];
      if (psc !== v.psc) { v.psc = m.pre.psc = psc; hl.push(1); log(`write PSC = ${psc - 1} (÷${psc})`); }
      if (arr !== v.arr) { v.arr = m.pre.arr = arr; hl.push(2); log(`write ARR = ${arr}`); }
      if (ccr !== v.ccr) { v.ccr = m.pre.ccr = ccr; hl.push(3); }
      if (hl.length) { m.hl = hl.concat([4]); m.hlUntil = performance.now() + 1200; }
    }
    /* The update event: the preload registers are copied in, and a servo reads the frame that just ended. */
    function update(t) {
      const ch = [];
      if (m.pre.psc !== m.psc) { m.psc = m.pre.psc; ch.push("PSC"); }
      if (m.pre.arr !== m.arr) { m.arr = m.pre.arr; ch.push("ARR"); }
      if (m.pre.ccr !== m.ccr) { m.ccr = m.pre.ccr; ch.push("CCR1"); }
      if (ch.length) { uart.log(t, `update: ${ch.join(", ")} now active`, true); m.updFlash = performance.now(); }
      m.updAt = performance.now();
      return ch;
    }
    function servoFrame(frame, high) {
      m.frameOk = frame >= 0.015 && frame <= 0.025;
      m.lastPulse = high;
      if (m.frameOk) m.servoTarget = Math.max(0, Math.min(180, (high * 1000 - 1) * 180));
    }
    const sig = (cnt, pin) => ({ cnt, ccr: m.ccr, pin, avg: m.ccr / (m.arr + 1) });
    /* One step of dt seconds: advance CNT, and handle each compare match and wrap inside the step at its
       exact time, so the analyzer gets exact edges. */
    function step(dt) {
      let t = m.t, rem = dt, guard = 0;
      while (rem > 0 && guard++ < 50) {
        const rate = CLK / m.psc, n = m.arr + 1;
        const target = m.cnt < m.ccr && m.ccr < n ? m.ccr : n;
        const need = (target - m.cnt) / rate;
        if (need > rem) { m.cnt += rem * rate; t += rem; rem = 0; break; }
        t += need; rem -= need; m.cnt = target;
        if (target === n) {                                            // wrap: the update event
          if (m.edges) la.push(t, sig(n, m.ccr >= n ? 1 : 0));
          const high = Math.min(m.ccr, n) * m.psc / CLK;
          servoFrame(n * m.psc / CLK, high);
          m.cnt = 0; const ch = update(t);
          I.mark(`CNT reached ARR = ${n - 1}: update event, CNT = 0, the pin goes high` + (ch.length ? `; new ${ch.join(", ")} now active` : ""));
          if (m.edges) la.push(t, sig(0, m.ccr > 0 ? 1 : 0));
        } else {                                                         // compare match: pin falls
          if (m.edges) la.push(t, sig(m.ccr, 0));
          I.mark(`CNT = CCR1 = ${m.ccr}: compare match, the pin goes low`);
        }
      }
      m.t += dt;
      const duty = Math.min(1, m.ccr / (m.arr + 1));
      m.w += (duty - m.w) * Math.min(1, dt / P.lag);
      m.rot = (m.rot + m.w * 1080 * dt) % 360;
      if (ui.load === "servo" && m.frameOk && m.servoTarget !== undefined) {
        const e = m.servoTarget - m.horn;
        m.horn += Math.sign(e) * Math.min(Math.abs(e), P.servoRate * dt);
      }
    }
    function sample() {
      // the window is about P.wall seconds of wall time; with too many periods in it, show the average
      la.setSecs(P.wall * speed);
      const periods = la.secs / per(), edges = periods <= P.maxPeriods;
      if (edges !== m.edges) {
        m.edges = edges;
        lanes[0].type = "ana"; lanes[2].type = edges ? "dig" : "ana"; lanes[2].key = edges ? "pin" : "avg"; lanes[2].max = 1;
        la.clear();
      }
      if (m.t - m.lastSample > la.secs / 300) {
        m.lastSample = m.t;
        la.push(m.t, edges ? sig(m.cnt, m.cnt < m.ccr ? 1 : 0) : { cnt: (m.arr + 1) / 2, ccr: m.ccr, pin: 0, avg: m.ccr / (m.arr + 1) });
      }
      la.els[0].children[1].textContent = edges
        ? `${fmtT(la.secs)} window · the pin's real edges`
        : `${fmtT(la.secs)} window holds ${Math.round(periods)} periods: CNT and the pin are drawn as averages. Slow down to see edges`;
    }
    function setLoad(v) {
      if (ui.load === v) return;
      ui.load = v;
      capLvl.textContent = v === "servo" ? "Pulse" : "Duty";
      log(v === "servo" ? "load: servo, it needs a 20 ms frame" : "load: " + (v === "led" ? "LED" : "DC motor"));
      firmware(); co.show("load", 4000);
    }

    function render(now) {
      const n = m.arr + 1, f = freq(), duty = Math.min(1, m.ccr / n), pct = Math.round(duty * 100);
      const wrapsPerWall = f * speed, follow = wrapsPerWall <= P.follow, pin = m.cnt < m.ccr;
      lanes[0].max = lanes[1].max = n;
      // prescaler and tick
      d.pscT.textContent = "÷" + m.psc;
      d.tickT.textContent = `one count = ${fmtT(m.psc / CLK)}`;
      d.tickT2.textContent = `period = ${n} counts = ${fmtT(per())}`;
      // gauge
      const x = c => G.x + G.w * Math.min(1, c / n);
      d.hi.setAttribute("width", Math.max(0, x(m.ccr) - G.x - 1).toFixed(1));
      cls(d.fill, "gcnt" + (follow ? "" : " blur"));
      d.fill.setAttribute("width", follow ? Math.max(0, x(m.cnt) - G.x - 1).toFixed(1) : G.w - 2);
      d.blurT.textContent = follow ? "" : `${fmtHz(wrapsPerWall)} wraps a second on screen: too fast to follow, slow down`;
      d.cntT.textContent = follow ? `CNT ${Math.floor(m.cnt)}` : "CNT —";
      d.arrT.textContent = `ARR ${m.arr}` + (m.pre.arr !== m.arr ? `  (next: ${m.pre.arr})` : "");
      const xc = x(m.ccr).toFixed(1), xp = x(m.pre.ccr).toFixed(1), pend = m.pre.ccr !== m.ccr || m.pre.arr !== m.arr || m.pre.psc !== m.psc;
      [d.cmp].forEach(l => { l.setAttribute("x1", xc); l.setAttribute("x2", xc); });
      d.ccrT.setAttribute("x", xc); d.ccrT.textContent = `CCR1 ${m.ccr}`;
      d.pre.style.display = m.pre.ccr !== m.ccr ? "" : "none";
      d.pre.setAttribute("x1", xp); d.pre.setAttribute("x2", xp);
      d.preT.setAttribute("x", xp);
      d.preT.textContent = pend ? "preload waiting for the update event" : "";
      d.upd.textContent = follow && now - (m.updAt || -1e9) < 400 ? "← update" : "";
      // comparator, wires
      const lit = I.hold(d.cmpB, follow ? pin : duty > 0, 120);
      cls(d.cmpB, "blk" + (lit && follow ? " on" : ""));
      cls(d.clk, "blk on");
      cls(d.wTick, "w" + (follow ? " on" : ""));
      cls(d.wOut, "w" + ((follow ? pin : duty > 0) ? " on" : ""));
      cls(d.wLoad, "w" + ((follow ? pin : duty > 0) ? " on" : ""));
      d.chipTxt.textContent = `${fmtHz(f)} · duty ${pct} % · high ${fmtT(Math.min(m.ccr, n) * m.psc / CLK)} of ${fmtT(per())}`;
      // load
      d.led.style.display = ui.load === "led" ? "" : "none";
      d.mot.style.display = ui.load === "motor" ? "" : "none";
      d.srv.style.display = ui.load === "servo" ? "" : "none";
      if (ui.load === "led") {
        const lf = wrapsPerWall <= P.ledFollow, on = pin && m.ccr > 0;
        const lum = lf ? (on ? 1 : 0) : duty;
        d.core.setAttribute("opacity", lum.toFixed(2)); d.glow.setAttribute("opacity", (lum * 0.35).toFixed(2));
        d.l1.textContent = !lf ? `average ${pct} %` : follow ? (on ? "on" : "off") + ": each pulse, slowed" : `blinks ${fmtHz(wrapsPerWall)} on screen`;
        d.l2.textContent = `at real speed (${fmtHz(f)}):`;
        d.l3.textContent = f < P.eye ? "you would see it flicker" : "looks steady, and dimmer";
      } else if (ui.load === "motor") {
        d.rotor.setAttribute("transform", `translate(${LD.x} ${LD.y}) rotate(${m.rot.toFixed(1)})`);
        d.l1.textContent = `speed ${Math.round(m.w * 100)} % of full`;
        d.l2.textContent = "its inertia smooths the pulses";
        d.l3.textContent = speed < 0.1 ? "(slowed down, it spins up slowly too)" : "";
      } else {
        const a = m.horn * Math.PI / 180;
        d.horn.setAttribute("x2", (LD.x - 48 * Math.cos(a)).toFixed(1));
        d.horn.setAttribute("y2", (LD.y - 48 * Math.sin(a)).toFixed(1));
        d.l1.textContent = m.frameOk ? `pulse ${fmtT(m.lastPulse)} → ${Math.round(m.servoTarget)}°` : "frame not 20 ms: ignored";
        d.l2.textContent = `frame ${fmtT(per())}, needs about 20 ms`;
        d.l3.textContent = "it reads the pulse width, not the duty";
      }
      // firmware view
      code.set(now < m.hlUntil ? m.hl : []);
      const k = I.k, v = I.v;
      ram.set([
        `${k("uint16_t ")}psc      = ${v(m.var.psc)}`,
        `${k("uint16_t ")}arr      = ${v(m.var.arr)}`,
        `${k("uint16_t ")}ccr      = ${v(m.var.ccr)}`,
        `${k("uint8_t  ")}level    = ${v(ui.level)}  ${k("/* pot */")}`,
        `${k("float    ")}freq_hz  = ${v(+(CLK / (m.var.psc * (m.var.arr + 1))).toPrecision(4))}`,
        `${k("load_t   ")}load     = ${v(ui.load.toUpperCase())}`]);
      uart.render();
      co.update(now, labels);
      la.draw(m.t);
    }
    I.loop({ keep: () => [m], tick: P.tick, speed: () => speed, every: 20, maxSteps: 4000, step, sample, render });
    box._demo = { m, ui, setLoad, freq, lanes, la, setLevel: x => { ui.level = x; slider.value = x; firmware(); },
                  setPsc: i => { ui.psc = i; firmware(); }, setTop: i => { ui.top = i; firmware(); },
                  setSpeed: x => { speed = x; }, setLabels: v => { labels = v; } };   // for tests
  }

  I.register("pwm", mount, CSS);
})();
