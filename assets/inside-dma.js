/* Look inside DMA (inside/dma.html). A concept demo: no device, only the hardware the idea needs.
 *
 *   <div class="widget dma"></div>
 *
 * An ADC produces one sample at a time into its data register (DR). Two ways to get it into RAM:
 *   CPU copies: the ADC raises an interrupt for every sample and the ISR copies DR into the buffer. If the next
 *     sample arrives before the ISR has read DR, the old value is overwritten (an overrun, lost_isr).
 *   DMA: the DMA controller moves each sample over the bus into a 16-cell ring buffer. It raises a half-transfer
 *     (HT) interrupt when half A is full and a transfer-complete (TC) interrupt when half B is full, then starts
 *     again at A (lesson 76; lesson 67 for the peripheral side). The CPU processes one half in the main loop while
 *     the DMA fills the other. If the CPU is still on a half when the DMA comes back to it, the DMA overwrites
 *     data nobody has read yet (lost_dma).
 * Illustrative: the sample rates (kS/s, which is samples per simulated ms), the ISR cost (0.07 ms), the HT/TC
 *   interrupt cost (0.01 ms), the cost of processing one sample at light, normal and heavy work, and the 3 ms
 *   period of the input sine. Time is in simulated ms. None of these are measured values from a real part.
 * The DMA box shows the channel registers lesson 76 names: CPAR (the peripheral address), CMAR (the buffer),
 *   CNDTR (items left, counting down and reloaded in circular mode), CCR's CIRC, MINC, HTIE and TCIE bits, and
 *   the HTIF and TCIF flags, which the interrupt handler clears.
 * Speed: 1/5000× to 1/170× of real time; the analyzer's window follows it.
 * The analyzer's lanes are event flags sampled every 0.1 ms of sim time.
 */
(function () {
  "use strict";
  const I = window.Inside, S = I.S, cls = I.cls;
  const CSS = `
  .dma .cell{fill:var(--code-bg);stroke:var(--rule);stroke-width:1;transition:fill .15s,stroke .15s}
  .dma .cell.full{fill:var(--accent-soft);stroke:var(--accent)}
  .dma .cell.proc{fill:var(--good-soft);stroke:var(--good)}
  .dma .cell.lost{fill:var(--bad-soft);stroke:var(--bad)}
  .dma .vb{fill:var(--muted);opacity:.35}
  .dma .vb.full{fill:var(--accent);opacity:1}
  .dma .vb.proc{fill:var(--good);opacity:1}
  .dma .vb.lost{fill:var(--bad);opacity:1}
  .dma .ptr{fill:var(--accent)}
  .dma .load{fill:var(--accent)}
  .dma .load.hi{fill:var(--bad)}
  .dma .box.dim{opacity:.45}`;

  const W = 1200, H = 620;
  const CARD = { x: 840, y: 16, w: 350, h: 588 };
  const SX = CARD.x + 22, RX = CARD.x + CARD.w - 20;
  const CELL0 = 280, CELLW = 28, BAR_BASE = 462, BAR_MAX = 34;
  const P = { tick: 0.02, isr: 0.07, half: 0.01, sineT: 3 };
  const sineV = t => Math.round(2047 + 1600 * Math.sin(2 * Math.PI * t / P.sineT));
  const setTxt = (el, s) => { if (el.textContent !== s) el.textContent = s; };
  const fresh = o => ({
    mode: o.mode, t: 0, acc: 0, n: 0, dr: 2047, drPending: false, irqQueued: false, w: 0,
    buf: Array.from({ length: 16 }, () => ({ v: 2047, s: "empty" })),
    halfSt: ["free", "free"], halfGen: [0, 0], halfBad: [-1, -1],
    irqQ: [], procQ: [], cur: null, busy: false, load: 0, overruns: 0, overwrites: 0,
    lastNote: -1e9, lastIrq: -1e9, lastXfer: -1e9, ev: { dr: false, irq: false, ht: false, tc: false } });

  function mount(box) {
    const s = S("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "An ADC, the CPU, RAM and a DMA controller on one bus, with the firmware beside them" });
    const dyn = { cells: [], bars: [] };
    const opt = { mode: "cpu", rate: 6, work: 0.03, speed: 0.5, labels: "auto" };
    let m;

    // ---- the peripheral: an ADC with its data register
    s.append(S("rect", { class: "box", x: 60, y: 120, width: 160, height: 110, rx: 6 }), S("text", { class: "t b mid", x: 140, y: 140 }, "ADC"));
    dyn.dr = S("text", { class: "t mid", x: 140, y: 164 });
    s.append(dyn.dr, S("text", { class: "t s mid", x: 140, y: 186 }, "12-bit samples"),
             S("path", { class: "w", d: "M20 175 H60" }), S("text", { class: "t s", x: 22, y: 168 }, "A0"));
    dyn.dreq = S("path", { class: "w", d: "M220 176 H300" });
    s.append(dyn.dreq, S("text", { class: "t s mid", x: 260, y: 168 }, "DREQ"));

    // ---- the DMA controller
    dyn.dmaBox = S("rect", { class: "box", x: 300, y: 112, width: 200, height: 142, rx: 6 });
    s.append(dyn.dmaBox, S("text", { class: "t b", x: 312, y: 132 }, "DMA channel"));
    dyn.dmaT2 = S("text", { class: "t s acc", x: 312, y: 242 });
    dyn.regs = [0, 1, 2, 3, 4].map(i => { const t = S("text", { class: "t s", x: 312, y: 152 + i * 17, "xml:space": "preserve" }); s.append(t); return t; });
    s.append(dyn.dmaT2);

    // ---- the CPU, with a load bar and what it is doing
    dyn.cpuBox = S("rect", { class: "box", x: 580, y: 120, width: 160, height: 110, rx: 6 });
    dyn.load = S("rect", { class: "load", x: 596, y: 150, width: 0, height: 12, rx: 2 });
    dyn.loadTxt = S("text", { class: "t mid", x: 660, y: 182 });
    dyn.cpuState = S("text", { class: "t s mid", x: 660, y: 198 });
    dyn.backlog = S("text", { class: "t s mid", x: 660, y: 214 });
    s.append(dyn.cpuBox, S("text", { class: "t b mid", x: 660, y: 140 }, "CPU"),
             S("rect", { class: "box", x: 596, y: 150, width: 128, height: 12, rx: 2 }), dyn.load,
             dyn.loadTxt, dyn.cpuState, dyn.backlog);

    // ---- interrupt line (ADC in CPU mode, DMA half/complete in DMA mode)
    dyn.irqW = S("path", { class: "w", d: "M140 120 V100 H660 V120" });
    dyn.irqB = S("path", { class: "w", d: "M400 120 V100" });
    s.append(dyn.irqW, dyn.irqB, S("text", { class: "t s", x: 666, y: 116 }, "IRQ"));   // beside the drop into the CPU, clear of the Interrupt card

    // ---- the bus and the stubs to each block
    dyn.adcStub = S("path", { class: "w", d: "M150 230 V340" });
    dyn.dmaStub = S("path", { class: "w", d: "M400 254 V340" });
    dyn.cpuStub = S("path", { class: "w", d: "M660 230 V340" });
    dyn.bus = S("path", { class: "w bus", d: "M150 340 H660" });
    dyn.ramStub = S("path", { class: "w", d: "M600 340 V392" });
    s.append(dyn.adcStub, dyn.dmaStub, dyn.cpuStub, dyn.bus, dyn.ramStub, S("text", { class: "t s", x: 166, y: 332 }, "bus"));

    // ---- RAM with the ring buffer: each cell shows the sample as a bar
    s.append(S("rect", { class: "box", x: 260, y: 392, width: 480, height: 116, rx: 6 }),
             S("text", { class: "t h", x: 272, y: 410 }, "RAM · adc_buf[16]"));
    for (let i = 0; i < 16; i++) {
      const x = CELL0 + i * CELLW;
      const r = S("rect", { class: "cell", x, y: 424, width: 26, height: 40, rx: 2 });
      const b = S("rect", { class: "vb", x: x + 4, y: BAR_BASE, width: 18, height: 0 });
      dyn.cells.push(r); dyn.bars.push(b); s.append(r, b);
    }
    dyn.ptr = S("path", { class: "ptr", d: "" });
    dyn.halfLab = [S("text", { class: "t s mid", x: 391, y: 484 }, "half A"), S("text", { class: "t s mid", x: 615, y: 484 }, "half B")];
    s.append(dyn.ptr, ...dyn.halfLab);

    // ---- firmware card: the interrupt code (one listing per mode), RAM, and the event log
    I.card(s, { ...CARD });
    I.section(s, { x: SX, x2: RX, y: 46, title: "INTERRUPT AND MAIN LOOP · C", lessons: [57, 55] });
    const cpuCode = I.code(s, { x: SX, y: 70, w: RX - SX + 12, lines: [
      "void ADC_IRQHandler(void) {", "  buf[w] = ADC_DR;", "  w = (w + 1) & 15;", "}",
      "for (;;)                  // main loop", "  process_backlog();"] });
    const dmaCode = I.code(s, { x: SX, y: 70, w: RX - SX + 12, lines: [
      "void DMA_IRQHandler(void) {", "  mark_half_ready(TC);   // HT: A, TC: B", "}",
      "for (;;)                  // main loop", "  process_ready_half();"] });
    dmaCode.g.style.display = "none";
    I.section(s, { x: SX, x2: RX, y: 186, title: "RAM", lessons: [46], sep: true });
    const ram = I.ram(s, SX, 208);
    I.section(s, { x: SX, x2: RX, y: 344, title: "UART LOG", lessons: [53], sep: true });
    const uart = I.uart(s, { x: SX, y: 366, n: 9, empty: "waiting for the first sample…" });

    // ---- callouts (free space above the scene and in the strip under the RAM)
    const co = I.callouts(s, [
      ["adc", 20, 10, 200, "Data register", ["The ADC writes each sample to DR", "and raises DATA_READY."], [58], [140, 121]],
      ["dma", 240, 10, 190, "DMA controller", ["Copies each DR value into RAM,", "then raises HT and TC."], [67, 76], [400, 121]],
      ["irq", 450, 10, 250, "Interrupt", ["CPU mode: one ISR per sample", "copies DR to RAM. If the next", "sample comes first: overrun."], [57, 34], [560, 100]],
      ["bus", 20, 528, 200, "Shared bus", ["DMA and CPU share the bus.", "Each transfer takes a turn."], [37], [150, 340]],
      ["ring", 240, 528, 250, "Ring buffer", ["Sixteen cells: DMA fills half A,", "then half B, then wraps to A."], [76], [400, 508]],
      ["over", 500, 528, 240, "Overwrite", ["Half A is ready and the CPU reads", "it while DMA fills B. If the CPU", "is slower than a half, DMA starts", "A again before it was read."], [76], [600, 508]]]);
    s.append(
      co.hot(I.hotspot({ x: 60, y: 120, width: 160, height: 110 }), "adc"),
      co.hot(I.hotspot({ x: 330, y: 120, width: 140, height: 110 }), "dma"),
      co.hot(I.hotspot({ x: 580, y: 120, width: 160, height: 110 }), "irq"),
      co.hot(I.hotspot({ x: 140, y: 332, width: 520, height: 16 }), "bus"),
      co.hot(I.hotspot({ x: 262, y: 392, width: 476, height: 76 }), "ring"),
      co.hot(I.hotspot({ x: 262, y: 470, width: 476, height: 38 }), "over"));
    co.raise();

    // ---- analyzer and toolbar
    const la = I.analyzer({ secs: 6, label: ago => ago.toFixed(1) + " ms", note: "simulated ms; rates and costs are illustrative", lanes: [
      { name: "DATA_READY", kind: "out", key: "dr" }, { name: "IRQ", kind: "in · interrupt", key: "irq" },
      { name: "DMA_HT", kind: "DMA flag", key: "ht" }, { name: "DMA_TC", kind: "DMA flag", key: "tc" },
      { name: "CPU_BUSY", kind: "CPU", key: "busy" }] });
    const resetBtn = I.btn("Reset", () => reset());
    I.frame(box, { scene: s, analyzer: la, bar: [
      ["Who copies", I.seg([["cpu", "CPU copies"], ["dma", "DMA"]], "cpu", v => { opt.mode = v; reset(); }), resetBtn],
      ["Load", I.cap("Sample rate"), I.seg([[2, "2 kS/s"], [6, "6 kS/s"], [16, "16 kS/s"]], 6, v => { opt.rate = v; }),
       I.cap("Work"), I.seg([[0.01, "light"], [0.03, "normal"], [0.08, "heavy"]], 0.03, v => { opt.work = v; })],
      [I.cap("Speed"), I.seg([[0.2, "1/5000×"], [0.5, "1/2000×"], [2, "1/500×"], [6, "1/170×"]], 0.5, v => { opt.speed = v; }),
       I.cap("Labels"), I.seg([["auto", "Auto"], ["all", "All"], ["off", "Off"]], "auto", v => { opt.labels = v; })]] });

    // ---------------------------------------------------------------- model
    const log = (txt, quiet) => uart.log(m.t, txt, quiet);   // quiet: no step point
    const noteLog = txt => { if (m.t - m.lastNote >= 2) { log(txt); m.lastNote = m.t; } };
    const show = (id, ms) => co.show(id, ms);
    const irqStart = () => { m.ev.irq = true; m.lastIrq = m.t; };
    function reset() {
      m = fresh(opt); uart.clear(); la.clear();
      log(`start: ${opt.mode === "cpu" ? "CPU copies" : "DMA"}, ${opt.rate} kS/s`);
    }
    /* The DMA has filled half h: flag it, and queue the CPU's work on it and the HT/TC interrupt. */
    function completeHalf(h) {
      m.halfSt[h] = "ready"; m[h === 0 ? "htif" : "tcif"] = 1;
      m.ev[h === 0 ? "ht" : "tc"] = true;
      log(`${h === 0 ? "HT" : "TC"}: half ${"AB"[h]} full`);
      show("dma", 2500); show("ring", 2500);
      const gen = m.halfGen[h], work = 8 * opt.work;
      m.irqQ.push({ kind: "isr", left: P.half, cost: P.half, started: false, onStart() { irqStart(); m[h === 0 ? "htif" : "tcif"] = 0; } });
      m.procQ.push({ kind: "proc", half: h, gen, left: work, cost: work, started: false,
        onStart() {
          if (m.halfGen[h] !== gen) return;
          m.halfSt[h] = "proc";
          for (let i = 0; i < 8; i++) { const c = m.buf[h * 8 + i]; if (c.s === "full") c.s = "proc"; }
        },
        onDone() {
          if (m.halfGen[h] !== gen) return;               // the DMA overwrote this half while it was read
          m.halfSt[h] = "free";
          for (let i = 0; i < 8; i++) m.buf[h * 8 + i].s = "empty";
          log(`CPU: half ${"AB"[h]} done`);
        } });
    }
    /* The DMA starts filling half h. If the CPU has not finished it, its unread data is overwritten. */
    function startHalf(h) {
      if (m.halfSt[h] !== "free") {
        m.overwrites++; m.halfBad[h] = m.t + 2;
        for (let i = 0; i < 8; i++) m.buf[h * 8 + i].s = "lost";
        m.procQ = m.procQ.filter(j => !(j.half === h && !j.started));
        noteLog(`overwrite: half ${"AB"[h]} not read yet`);
      }
      m.halfSt[h] = "fill"; m.halfGen[h]++;
    }
    function takeSample() {
      const v = sineV(m.t);
      m.ev.dr = true; show("adc", 1500);
      if (m.mode === "cpu") {
        if (m.drPending) { m.overruns++; noteLog(`overrun: sample ${m.n} overwrote DR`); }
        m.dr = v; m.drPending = true; m.n++;
        I.mark(`sample ${m.n} in DR: DATA_READY asks the CPU for its interrupt`);
        if (!m.irqQueued) {
          m.irqQueued = true;
          const job = { kind: "isr", left: P.isr, cost: P.isr, started: false, val: 0,
            onStart() { job.val = m.dr; m.drPending = false; m.irqQueued = false; irqStart(); show("irq", 1500); },
            onDone() { m.buf[m.w] = { v: job.val, s: "full" }; m.w = (m.w + 1) % 16; m.lastXfer = m.t;
                       I.mark(`ISR: the CPU copied DR into adc_buf[${(m.w + 15) % 16}]`);
                       m.procQ.push({ kind: "proc", left: opt.work, cost: opt.work, started: false,
                                      onDone() { I.mark(`main loop: one sample processed, ${m.procQ.length} waiting`); } }); } };
          m.irqQ.push(job);
        }
      } else {
        const i = m.w, h = i >> 3;
        m.lastXfer = m.t;
        if (i % 8 === 0) startHalf(h);
        const c = m.buf[i];
        if (c.s === "lost") c.v = v; else m.buf[i] = { v, s: "full" };
        m.dr = v; m.w = (i + 1) % 16;
        I.mark(`DMA moved DR into adc_buf[${i}]: the CPU did nothing`);
        if (i % 8 === 7) completeHalf(h);
      }
    }
    /* One pass per tick: samples come in at the rate, then the CPU runs its jobs (interrupts first). */
    function step(dt) {
      m.t += dt;
      m.acc += opt.rate * dt;
      while (m.acc >= 1) { m.acc -= 1; takeSample(); }
      let budget = dt; m.busy = false;
      while (budget > 1e-12) {
        if (m.cur && m.cur.kind === "proc" && m.irqQ.length) { m.procQ.unshift(m.cur); m.cur = null; }
        if (!m.cur) {
          if (m.irqQ.length) m.cur = m.irqQ.shift();
          else if (m.procQ.length) m.cur = m.procQ.shift();
          else break;
          if (!m.cur.started) { m.cur.started = true; if (m.cur.onStart) m.cur.onStart(); }
        }
        const take = Math.min(budget, m.cur.left);
        m.cur.left -= take; budget -= take; m.busy = true;
        if (m.cur.left <= 1e-9) { const done = m.cur; m.cur = null; if (done.onDone) done.onDone(); }
      }
      m.load += ((m.busy ? 1 : 0) - m.load) * Math.min(1, dt);
    }
    function sample() {
      la.setSecs(opt.speed * 5);
      la.push(m.t, { dr: m.ev.dr ? 1 : 0, irq: m.ev.irq ? 1 : 0, ht: m.ev.ht ? 1 : 0, tc: m.ev.tc ? 1 : 0, busy: m.busy ? 1 : 0 });
      m.ev.dr = m.ev.irq = m.ev.ht = m.ev.tc = false;
    }
    function render(now) {
      const k = I.k, v = I.v, cpu = m.mode === "cpu";
      const waiting = m.procQ.length + (m.cur && m.cur.kind === "proc" ? 1 : 0);
      const hw = opt.speed * 0.3, xfer = m.t - m.lastXfer < hw, irqOn = m.t - m.lastIrq < hw;
      setTxt(dyn.dr, `DR ${m.dr}`);
      cls(dyn.dreq, "w" + (xfer && !cpu ? " on" : ""));
      cls(dyn.dmaBox, "box" + (cpu ? " dim" : ""));
      setTxt(dyn.dmaT2, cpu ? "off in CPU mode" : xfer ? "moving a sample" : "waiting for DREQ");
      const R = cpu ? ["CPAR  &ADC1->DR", "CMAR  adc_buf", "CNDTR –", "CCR   EN = 0", ""] :
        ["CPAR  &ADC1->DR", "CMAR  adc_buf", `CNDTR ${16 - m.w}   (counts down)`, "CCR   CIRC MINC HTIE TCIE", `HTIF ${m.htif || 0}   TCIF ${m.tcif || 0}`];
      R.forEach((t, i) => setTxt(dyn.regs[i], t));
      cls(dyn.regs[2], "t s" + (cpu ? "" : " acc"));
      cls(dyn.irqW, "w" + (irqOn ? " on" : "")); cls(dyn.irqB, "w" + (irqOn ? " on" : ""));
      cls(dyn.bus, "w bus" + (xfer ? " on" : ""));
      cls(dyn.cpuBox, "box" + (m.cur && m.cur.kind === "isr" ? " on" : ""));
      dyn.load.setAttribute("width", (128 * Math.min(1, m.load)).toFixed(1));
      cls(dyn.load, "load" + (m.load > 0.95 ? " hi" : ""));
      setTxt(dyn.loadTxt, `load ${Math.round(m.load * 100)} %`);
      setTxt(dyn.cpuState, m.cur ? (m.cur.kind === "isr" ? "in the ISR" : "main loop") : "idle");
      setTxt(dyn.backlog, cpu ? `backlog ${waiting} samples` : `halves waiting ${waiting}`);
      m.buf.forEach((c, i) => {
        cls(dyn.cells[i], "cell " + c.s);
        const h = c.s === "empty" ? 0 : Math.max(1, Math.round(c.v / 4095 * BAR_MAX));
        dyn.bars[i].setAttribute("height", h); dyn.bars[i].setAttribute("y", BAR_BASE - h);
        cls(dyn.bars[i], "vb " + c.s);
      });
      const px = CELL0 + m.w * CELLW + 13;
      dyn.ptr.setAttribute("d", `M${px - 5} 416 H${px + 5} L${px} 422 Z`);
      [0, 1].forEach(h => {
        const bad = m.t < m.halfBad[h];
        cls(dyn.halfLab[h], "t s mid" + (bad ? " bad" : ""));
        setTxt(dyn.halfLab[h], `half ${"AB"[h]}${bad ? " · overwritten" : ""}`);
      });
      cpuCode.g.style.display = cpu ? "" : "none"; dmaCode.g.style.display = cpu ? "none" : "";
      if (cpu) cpuCode.set(m.cur ? (m.cur.kind === "isr" ? [1, 2] : [5]) : []);
      else dmaCode.set(m.cur ? (m.cur.kind === "isr" ? [1] : [4]) : []);
      ram.set([
        `${k("uint16_t ")}dr        = ${v(m.dr)}`,
        `${k("uint8_t  ")}w         = ${v(m.w)}`,
        `${k("uint8_t  ")}backlog   = ${v(waiting)}`,
        `${k("uint32_t ")}lost_isr  = ${v(m.overruns)}`,
        `${k("uint32_t ")}lost_dma  = ${v(m.overwrites)}`,
        `${k("state    ")}half_ab   = ${v(m.halfSt[0] + " " + m.halfSt[1])}`]);
      co.update(now, opt.labels);
      uart.render();
      la.draw(m.t);
    }

    reset();
    I.loop({ keep: () => [m], tick: P.tick, speed: () => opt.speed, every: 5, step, sample, render });
    box._demo = { get m() { return m; }, opt, reset, setMode: v => { opt.mode = v; reset(); }, setLabels: v => { opt.labels = v; } };   // for tests
  }

  I.register("dma", mount, CSS);
})();
