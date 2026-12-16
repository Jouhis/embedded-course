/* Look inside: interrupts (inside/interrupts.html). A concept demo. Load after manifest.js, course.js and inside.js.
 *
 *   <div class="widget interrupts"></div>
 *
 * Hardware: a push button on PA0 (active low, pulled up) through EXTI line 0, and the TIM2 timer, both wired to
 *   the NVIC of an STM32F103's Cortex-M3. Each source has an enable bit, a pending bit and a priority; a lower
 *   number is more urgent and an equal priority waits (lesson 74). EXTI0 is IRQ 6 and TIM2 is IRQ 28
 *   (stm32f103xb.h), so their exception numbers are 22 and 44 (16 + IRQ number, lesson 34).
 * Entry, as lesson 34 describes it: the core pushes an eight-word frame (R0-R3, R12, LR, PC, xPSR), reads the
 *   handler's address from the vector table, loads LR with EXC_RETURN (0xFFFFFFF9 back to thread mode on the main
 *   stack, 0xFFFFFFF1 back to an interrupted handler) and sets IPSR to the exception number. Return pops the frame.
 *   Tail-chaining (lesson 74): when a handler ends while another one is pending and would run next, the core skips
 *   the pop and the push and goes straight to the next vector.
 * Firmware: the main loop does work() each pass. In Interrupt mode the EXTI0 handler sets a volatile flag and the
 *   loop counts the press at its next pass. In Polling mode the loop reads the pin at the top of each pass and
 *   EXTI0 is disabled. The timer handler counts ticks.
 * Illustrative numbers: a press lasts 80 ms, the work per pass is 20 or 400 ms, the timer period is 200 ms, a
 *   handler body is 1 or 30 ms, and each step of entry and return takes 1 ms here. A real Cortex-M3 enters a
 *   handler in about 12 cycles (lesson 74), well under a microsecond. The SP values are illustrative.
 * Time is milliseconds of simulated time, one step per millisecond.
 */
(function () {
  "use strict";
  const I = window.Inside, S = I.S, cls = I.cls;
  const CSS = `
  .interrupts .ir-blk{fill:var(--code-bg);stroke:var(--rule);stroke-width:1}
  .interrupts .ir-bar{fill:var(--accent)}
  .interrupts .ir-cpu{fill:var(--bg);stroke:var(--fg);stroke-width:1.4}
  .interrupts .ir-btn{fill:var(--bg);stroke:var(--muted);stroke-width:1.5;cursor:pointer;transition:all .08s}
  .interrupts .ir-btn:hover{stroke:var(--accent)}
  .interrupts .ir-btn.down{fill:var(--accent-soft);stroke:var(--accent)}
  .interrupts .ir-pd{fill:var(--bg);stroke:var(--muted);stroke-width:1.2}
  .interrupts .ir-pd.on{fill:var(--accent);stroke:var(--accent)}
  .interrupts .ir-row{fill:none}
  .interrupts .ir-row.on{fill:var(--accent-soft)}
  .interrupts .ir-fr{fill:var(--accent-soft);stroke:var(--accent);stroke-width:1}
  .interrupts .ir-fr.new{fill:var(--accent);fill-opacity:.35}
  .interrupts .ir-cell{fill:var(--bg);stroke:var(--accent);stroke-width:.8}`;

  const W = 1200, H = 620;
  const CHIP = { x: 250, y: 50, w: 560, h: 420 };
  const CARD = { x: 840, y: 16, w: 350, h: 588 };
  const SX = CARD.x + 20, RX = CARD.x + CARD.w - 18;
  const TIMER_MS = 200, PRESS_MS = 80, SP0 = 0x20004fe0;
  const FRAME = ["R0", "R1", "R2", "R3", "R12", "LR", "PC", "xPSR"];
  const hex = v => "0x" + (v >>> 0).toString(16).toUpperCase().padStart(8, "0");
  const T = (el, t) => { if (el.textContent !== t) el.textContent = t; };

  function mount(box) {
    const s = S("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "A push button and a timer wired through the NVIC to a Cortex-M3 core, with its stack and the firmware" });
    const d = {};
    const tx = (x, y, c, t) => { const e = S("text", { class: c, x, y }, t); s.append(e); return e; };

    // ---- the button on PA0
    d.pinW = S("path", { class: "w", d: "M128 322 H200 V226 H240" }); s.append(d.pinW);
    s.append(S("path", { class: "w", d: "M84 300 V268" }), S("path", { class: "w", d: "M84 344 V372" }));
    tx(84, 262, "t s mid", "3.3 V (pull-up)"); tx(84, 386, "t s mid", "GND");

    // ---- the chip
    I.chip(s, { ...CHIP, name: "STM32F103", labelAt: [700, 66] });
    s.append(S("line", { class: "pin", x1: 240, x2: 250, y1: 226, y2: 226 })); tx(214, 218, "t s", "PA0");
    // TIM2
    s.append(S("rect", { class: "ir-blk", x: 270, y: 76, width: 200, height: 60, rx: 5 }));
    tx(284, 94, "t b", "TIM2");
    s.append(S("rect", { class: "ir-blk", x: 284, y: 102, width: 170, height: 8, rx: 2 }));
    d.bar = S("rect", { class: "ir-bar", x: 284, y: 102, width: 0, height: 8, rx: 2 }); s.append(d.bar);
    d.tmrTxt = tx(284, 128, "t s", "");
    d.timW = S("path", { class: "w", d: "M370 136 V160" }); s.append(d.timW);
    // NVIC
    s.append(S("rect", { class: "ir-blk", x: 270, y: 160, width: 290, height: 170, rx: 6 }));
    tx(284, 182, "t b", "NVIC");
    tx(400, 182, "t s", "en"); tx(434, 182, "t s", "pend"); tx(478, 182, "t s", "prio");
    d.exRow = S("rect", { class: "ir-row", x: 274, y: 206, width: 282, height: 30, rx: 4 }); s.append(d.exRow);
    d.tmRow = S("rect", { class: "ir-row", x: 274, y: 256, width: 282, height: 30, rx: 4 }); s.append(d.tmRow);
    tx(284, 220, "t", "EXTI0"); tx(284, 232, "t s", "IRQ 6 · PA0 edge");
    tx(284, 270, "t", "TIM2"); tx(284, 282, "t s", "IRQ 28 · update");
    s.append(S("path", { class: "w", d: "M250 226 H274" }));
    d.exEn = tx(400, 226, "t s", ""); d.tmEn = tx(400, 276, "t s", "");
    d.exPd = S("circle", { class: "ir-pd", cx: 446, cy: 222, r: 6 }); d.tmPd = S("circle", { class: "ir-pd", cx: 446, cy: 272, r: 6 });
    s.append(d.exPd, d.tmPd);
    d.exPr = tx(478, 226, "t s", ""); d.tmPr = tx(478, 276, "t s", "");
    d.nvicT = tx(284, 316, "t s", "");
    d.irq = S("path", { class: "w bus", d: "M560 245 H580" }); s.append(d.irq);
    // the core: registers and the stack
    s.append(S("rect", { class: "ir-cpu", x: 580, y: 76, width: 214, height: 254, rx: 6 }));
    tx(594, 96, "t b", "Cortex-M3 core");
    d.run = tx(594, 116, "t", ""); d.ipsr = tx(594, 134, "t s", ""); d.lr = tx(594, 150, "t s", ""); d.sp = tx(594, 166, "t s", "");
    tx(594, 186, "t h", "MAIN STACK · frames pushed");
    d.frames = S("g"); s.append(d.frames);
    // vector table
    s.append(S("rect", { class: "ir-blk", x: 270, y: 350, width: 524, height: 104, rx: 6 }));
    tx(284, 370, "t b", "vector table"); tx(380, 370, "t s", "in flash · exception = 16 + IRQ number");
    d.vtE = S("rect", { class: "ir-row", x: 274, y: 380, width: 516, height: 22, rx: 3 }); d.vtT = S("rect", { class: "ir-row", x: 274, y: 406, width: 516, height: 22, rx: 3 });
    s.append(d.vtE, d.vtT);
    tx(284, 395, "t s", "word 22  ·  IRQ 6   EXTI0   →  EXTI0_IRQHandler");
    tx(284, 421, "t s", "word 44  ·  IRQ 28  TIM2    →  TIM2_IRQHandler");
    tx(284, 444, "t s", "word 0: initial SP · word 1: reset handler (lesson 42)");

    // ---- firmware card
    I.card(s, { ...CARD, from: CHIP });
    I.section(s, { x: SX, x2: RX, y: 44, title: "MAIN LOOP", lessons: [55, 57] });
    const codeInt = I.code(s, { x: SX, y: 68, w: 312, lh: 16, lines: [
      "while (1) {", "  if (flag) {          /* set by the ISR */", "    flag = 0;", "    presses++;", "  }",
      "  work();               /* 20 or 400 ms */", "}"] });
    const codePoll = I.code(s, { x: SX, y: 68, w: 312, lh: 16, lines: [
      "while (1) {", "  int down = !(GPIOA->IDR & 1u);", "  if (down && !was_down) presses++;",
      "  was_down = down;", "  work();               /* 20 or 400 ms */", "}"] });
    I.section(s, { x: SX, x2: RX, y: 200, title: "HANDLERS", lessons: [34, 72], sep: true });
    const codeISR = I.code(s, { x: SX, y: 222, w: 312, lh: 15, lines: [
      "void EXTI0_IRQHandler(void) {", "  EXTI->PR = EXTI_PR_PR0;  /* clear pending */", "  flag = 1;", "}",
      "void TIM2_IRQHandler(void) {", "  TIM2->SR &= ~TIM_SR_UIF;", "  ticks++;", "}"] });
    I.section(s, { x: SX, x2: RX, y: 364, title: "RAM", lessons: [46], sep: true });
    const ram = I.ram(s, SX, 386, 18);
    I.section(s, { x: SX, x2: RX, y: 472, title: "UART LOG", lessons: [53], sep: true });
    const uart = I.uart(s, { x: SX, y: 494, n: 6, lh: 17, empty: "press the button",
      fmt: t => "[" + (t / 1000).toFixed(3).padStart(7, " ") + "]" });

    // ---- callouts, then the button last so the hover areas do not swallow its clicks
    const co = I.callouts(s, [
      ["timer", 8, 36, 225, "Timer interrupt", ["TIM2 counts to its period, then", "sets its pending bit. No pin:", "the source is inside the chip."], [73], [270, 106]],
      ["nvic", 8, 120, 225, "NVIC", ["Enable, pending and priority per", "source. The lower number wins,", "and only a lower one preempts."], [74], [270, 200]],
      ["edge", 8, 404, 225, "Edge on PA0", ["Pressed, the pin falls 1 to 0.", "EXTI latches the edge in its", "pending bit, even while busy."], [52, 72], [240, 226]],
      ["entry", 650, 480, 180, "Entry", ["Push 8 words, read the vector,", "LR = EXC_RETURN, IPSR = the", "exception number. 12 cycles."], [34, 74], [770, 300]],
      ["vt", 250, 480, 190, "Vector table", ["One address per exception.", "The core reads the handler's", "address here and jumps."], [42], [345, 454]],
      ["tail", 450, 480, 195, "Tail-chaining", ["Another IRQ is waiting: skip", "the pop and the push, go", "straight to its vector."], [74], [640, 265]]]);   // bottom leaders stay clear of the vector table's text
    s.append(co.hot(I.hotspot({ x: 270, y: 160, width: 290, height: 170 }), "nvic"),
      co.hot(I.hotspot({ x: 270, y: 76, width: 200, height: 60 }), "timer"),
      co.hot(I.hotspot({ x: 270, y: 350, width: 524, height: 104 }), "vt"),
      co.hot(I.hotspot({ x: 580, y: 176, width: 214, height: 154 }), "entry"),
      co.hot(I.hotspot({ x: 40, y: 300, width: 88, height: 44 }), "edge"));
    d.btn = S("rect", { class: "ir-btn", x: 40, y: 300, width: 88, height: 44, rx: 6, tabindex: 0, role: "button", "aria-label": "push button on PA0" });
    s.append(d.btn, S("text", { class: "t s mid", x: 84, y: 327, "pointer-events": "none" }, "push"));
    d.btn.addEventListener("click", () => press());
    d.btn.addEventListener("keydown", e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); press(); } });
    co.raise();

    // ---- analyzer and toolbar
    const la = I.analyzer({ secs: 300, note: "", label: a => Math.round(a) + " ms", lanes: [
      { name: "PA0", kind: "in · active low", key: "pin" }, { name: "EXTI0", kind: "pending", key: "pe" },
      { name: "TIM2", kind: "pending", key: "pt" }, { name: "HANDLER", kind: "core in a handler", key: "inIsr", cls: "pwm" },
      { name: "flag", kind: "volatile", key: "flag", cls: "good" }] });
    let mode = "int", work = 20, isrLen = 1, speed = 50, labels = "auto";
    I.frame(box, { scene: s, analyzer: la, bar: [
      ["Input", I.btn("Press the button", () => press())],
      ["Main loop", I.cap("Mode"), I.seg([["int", "Interrupt"], ["poll", "Polling"]], "int", v => setMode(v)),
       I.cap("Work per pass"), I.seg([[20, "20 ms"], [400, "400 ms"]], 20, v => { work = v; })],
      ["Interrupts", I.cap("ISR length"), I.seg([[1, "1 ms"], [30, "30 ms"]], 1, v => { isrLen = v; }),
       I.cap("TIM2 priority"), I.seg([[0, "0 (above EXTI0)"], [3, "3 (below)"]], 0, v => { tim.prio = v; })],
      [I.cap("Speed"), I.seg([[10, "1/100×"], [50, "1/20×"], [250, "1/4×"], [1000, "1×"]], 50, v => { speed = v; }),
       I.cap("Labels"), I.seg([["auto", "Auto"], ["all", "All"], ["off", "Off"]], "auto", v => { labels = v; })]] });

    // ---------------------------------------------------------------- model
    const exti = { name: "EXTI0", exc: 22, prio: 2, en: true, pend: 0, active: false };
    const tim = { name: "TIM2", exc: 44, prio: 0, en: true, pend: 0, active: false };
    const sources = [exti, tim];
    // stack: handlers in progress; each has a phase: "stack" -> "vector" -> "run" -> "unstack", and its frame
    const m = { t: 0, pressed: false, pressLeft: 0, seen: true, edgeT: 0, lat: null, wasDown: false,
                presses: 0, flag: 0, ticks: 0, tmr: 0, mainLeft: 0, checkT: -1e9, stack: [], frames: [] };
    const log = (txt, quiet) => uart.log(m.t, txt, quiet);   // quiet: no step point

    function press() {
      if (m.pressLeft > 0) return;
      m.pressed = true; m.pressLeft = PRESS_MS; m.seen = false;
      co.show("edge", 2500);
      if (mode === "int" && exti.en) { exti.pend = 1; m.edgeT = m.t; log("EXTI0 pending: falling edge"); }
    }
    function setMode(v) {
      mode = v; exti.en = v === "int"; exti.pend = 0; m.wasDown = m.pressed;
      log(v === "int" ? "mode: interrupt on EXTI0" : "mode: polling, EXTI0 off");
    }
    const top = () => m.stack[m.stack.length - 1];
    /* The most urgent enabled pending source that may run above `over` (a handler, or null for thread mode). */
    function candidate(over) {
      const c = sources.filter(x => x.pend && x.en && !x.active).sort((a, b) => a.prio - b.prio)[0];
      return c && (!over || c.prio < over.s.prio) ? c : null;
    }
    function accept() {
      const h = top();
      if (h && h.phase !== "run") return;                       // entry and return run to the end
      const c = candidate(h);
      if (!c) return;
      c.active = true;
      m.stack.push({ s: c, phase: "stack", left: 1, nested: !!h });
      if (h) log(`${c.name} preempts ${h.s.name} (prio ${c.prio} < ${h.s.prio})`);
    }
    function startIsr(h) {
      if (h.s === exti) { m.flag = 1; exti.pend = 0; m.seen = true; m.lat = m.t - m.edgeT; log(`EXTI0 ISR: flag = 1 (+${m.lat} ms)`); }
      else { m.ticks++; tim.pend = 0; I.mark(`TIM2 ISR: ticks++ (${m.ticks}), pending bit cleared`); }
    }
    /* One millisecond of the core. */
    function cpuStep() {
      const h = top();
      if (h) {
        if (--h.left > 0) return;
        if (h.phase === "stack") {
          const who = h.nested ? m.stack[m.stack.length - 2].s.name : "main";
          m.frames.push({ who, t: performance.now() }); h.phase = "vector"; h.left = 1; co.show("entry", 3000);
          I.mark(`${h.s.name} taken: 8 registers of ${who} pushed, LR = EXC_RETURN`);
        }
        else if (h.phase === "vector") { h.phase = "run"; h.left = h.s === exti ? isrLen : 1; startIsr(h); co.show("vt", 2500); }
        else if (h.phase === "run") {
          h.s.active = false;
          const below = m.stack[m.stack.length - 2] || null, next = candidate(below);
          if (next) {                                            // tail-chain: keep the frame, go to the next vector
            m.stack.pop(); next.active = true;
            m.stack.push({ s: next, phase: "vector", left: 1, nested: h.nested });
            log(`tail-chain: ${h.s.name} → ${next.name}, no pop and push`); co.show("tail", 4000);
          } else { h.phase = "unstack"; h.left = 1; }
        } else if (h.phase === "unstack") {
          m.stack.pop(); m.frames.pop();
          const back = top();
          I.mark(`${h.s.name} returns: 8 registers popped, ${back ? back.s.name + " goes on" : "main goes on"}`);
        }
        return;
      }
      if (m.mainLeft <= 0) { loopTop(); m.mainLeft = work; }
      m.mainLeft--;
    }
    function loopTop() {
      m.checkT = m.t;
      if (mode === "int") { if (m.flag) { m.flag = 0; m.presses++; log(`main: press ${m.presses} counted`); } }
      else {
        const down = m.pressed;
        if (down && !m.wasDown) { m.presses++; m.seen = true; log(`poll: press ${m.presses} counted`); }
        m.wasDown = down;
      }
    }
    function step() {
      m.t += 1;
      if (m.pressLeft > 0 && --m.pressLeft === 0) { m.pressed = false; if (!m.seen) log("press missed: the loop never looked"); }
      if (++m.tmr >= TIMER_MS) { m.tmr = 0; tim.pend = 1; co.show("timer", 2000); I.mark("TIM2 update: its pending bit is set"); }
      accept();
      cpuStep();
    }
    function sample() {
      la.setSecs(speed * 6);
      la.push(m.t, { pin: m.pressed ? 0 : 1, pe: exti.pend, pt: tim.pend, inIsr: m.stack.length ? 1 : 0, flag: m.flag });
    }
    let lastFrames = "";
    function drawFrames(now) {
      const key = m.frames.map(f => f.who).join(",") + "|" + m.frames.map(f => now - f.t < 500).join(",");
      if (key === lastFrames) return; lastFrames = key;
      d.frames.textContent = "";
      if (!m.frames.length) d.frames.append(S("text", { class: "t s", x: 594, y: 210 }, "none: no handler is active"));
      m.frames.forEach((f, i) => {
        const y = 194 + i * 66;
        d.frames.append(S("rect", { class: "ir-fr" + (now - f.t < 500 ? " new" : ""), x: 590, y, width: 194, height: 60, rx: 4 }),
          S("text", { class: "t s", x: 596, y: y + 13 }, `frame ${i + 1}: ${f.who} was running`));
        FRAME.forEach((r, j) => {
          const cx = 596 + (j % 4) * 46, cy = y + 20 + Math.floor(j / 4) * 19;
          d.frames.append(S("rect", { class: "ir-cell", x: cx, y: cy, width: 42, height: 16, rx: 2 }), S("text", { class: "t s mid", x: cx + 21, y: cy + 12 }, r));
        });
      });
    }
    function render(now) {
      const h = top();
      cls(d.btn, "ir-btn" + (m.pressed ? " down" : ""));
      cls(d.pinW, "w" + (m.pressed ? " on" : ""));
      cls(d.timW, "w" + (I.hold(d.timW, !!tim.pend, 200) ? " on" : ""));
      cls(d.irq, "w bus" + (I.hold(d.irq, !!(h && h.phase !== "run"), 200) ? " on" : ""));
      cls(d.exRow, "ir-row" + (I.hold(d.exRow, exti.active, 200) ? " on" : ""));
      cls(d.tmRow, "ir-row" + (I.hold(d.tmRow, tim.active, 200) ? " on" : ""));
      T(d.exEn, exti.en ? "1" : "0"); T(d.tmEn, tim.en ? "1" : "0");
      cls(d.exPd, "ir-pd" + (exti.pend ? " on" : "")); cls(d.tmPd, "ir-pd" + (tim.pend ? " on" : ""));
      T(d.exPr, `${exti.prio}` + (exti.active ? "  active" : ""));
      T(d.tmPr, `${tim.prio}` + (tim.active ? "  active" : ""));
      T(d.nvicT, h ? `running exception ${h.s.exc} (${h.s.name})` : "no handler active: thread mode");
      // the core
      const phaseTxt = !h ? "running main()" : h.phase === "stack" ? "entry: pushing 8 words" : h.phase === "vector" ? "entry: reading the vector" :
        h.phase === "unstack" ? "return: popping 8 words" : `running ${h.s.name}_IRQHandler`;
      T(d.run, phaseTxt);
      cls(d.run, "t" + (h ? " acc" : ""));
      const inH = h && (h.phase === "run" || h.phase === "unstack");
      T(d.ipsr, `IPSR = ${inH ? h.s.exc : 0}` + (inH ? "  (exception number)" : "  (thread mode)"));
      T(d.lr, inH ? `LR = ${hex(h.nested ? 0xfffffff1 : 0xfffffff9)}  EXC_RETURN` : "LR = return address in main");
      T(d.sp, `SP = ${hex(SP0 - 32 * m.frames.length)}` + (m.frames.length ? `  (−${32 * m.frames.length} bytes)` : ""));
      drawFrames(now);
      cls(d.vtE, "ir-row" + (I.hold(d.vtE, !!(h && h.s === exti && h.phase === "vector"), 300) ? " on" : ""));
      cls(d.vtT, "ir-row" + (I.hold(d.vtT, !!(h && h.s === tim && h.phase === "vector"), 300) ? " on" : ""));
      d.bar.setAttribute("width", (170 * m.tmr / TIMER_MS).toFixed(1));
      T(d.tmrTxt, `ticks ${m.ticks} · ${m.tmr} / ${TIMER_MS} ms`);
      // code
      const checking = I.hold(d.run, m.t - m.checkT < 4, 250);
      const lit = m.stack.length ? [] : checking ? (mode === "int" ? [1, 2, 3] : [1, 2]) : (mode === "int" ? [5] : [4]);
      codeInt.g.style.display = mode === "int" ? "" : "none";
      codePoll.g.style.display = mode === "int" ? "none" : "";
      codeInt.set(lit); codePoll.set(lit);
      const run = h && h.phase === "run";
      codeISR.set(I.hold(codeISR, run && h.s === exti, 250) ? [1, 2] : I.hold(d.tmrTxt, run && h.s === tim, 250) ? [5, 6] : []);
      const k = I.k, v = I.v;
      ram.set([
        `${k("volatile uint8_t ")}flag    = ${v(m.flag)}`,
        `${k("uint32_t ")}presses = ${v(m.presses)}`,
        `${k("uint32_t ")}ticks   = ${v(m.ticks)}`,
        `${k("/* latency, edge to handler: */ ")}${v(m.lat === null ? "–" : m.lat + " ms")}`]);
      uart.render();
      T(la.els[0].children[1], "slowed down: a real entry takes about 12 cycles, not 2 ms");
      co.update(now, labels);
      la.draw(m.t);
    }
    I.loop({ keep: () => [m, exti, tim], tick: 1, speed: () => speed, every: 2, step, sample, render });
    box._demo = { m, press, setMode, set priority(v) { tim.prio = v; }, setWork(v) { work = v; }, setIsr(v) { isrLen = v; },
                  setSpeed: v => { speed = v; }, setLabels: v => { labels = v; } };
  }

  I.register("interrupts", mount, CSS);
})();
