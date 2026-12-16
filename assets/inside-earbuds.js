/* Look inside wireless earbuds (inside/earbuds.html). Load after manifest.js, course.js and inside.js.
 *
 *   <div class="widget earbuds"></div>
 *
 * A generic device, not a real product. Inputs: packets from a phone over a radio link (one interrupt per
 *   packet), the battery voltage (ADC), the play/pause tap on the bud, and the case (charging).
 * Outputs: I2S (bit clock, word select, data) to a DAC and amplifier, then the speaker.
 * Firmware: the radio interrupt pushes a packet into an RX ring of 8 slots. Once per block the DMA interrupt
 *   flips the ping-pong half (double mode), and the decoder fills the free half from the ring. Single mode has
 *   one buffer, so the block for the next slot must already be in the ring when the DMA starts it.
 * Illustrative numbers, not a real device's: one block (and one packet) every 40 ms of sound; the radio delay
 *   is 8 to 48 ms with most packets fast; 2 % of packets are lost at random; "Walk out of range" drops every
 *   packet for 600 ms; the battery starts at 62 % and drains 0.2 % per second of sim time.
 * Speed: 1/40× to real time. The analyzer window follows the speed.
 * Lessons: 57 interrupts, 58 ADC, 53 UART, 70 ring buffers, 74 DMA, 20 RAM. No lesson title covers I2S or the
 *   radio link yet, so the I2S callout has no lesson link.
 */
(function () {
  "use strict";
  const I = window.Inside, S = I.S, cls = I.cls;
  const CSS = `
  .earbuds .scr{fill:var(--code-bg);stroke:var(--muted);stroke-width:1}
  .earbuds .bud{fill:var(--bg);stroke:var(--fg);stroke-width:1.8;cursor:pointer}
  .earbuds .bud:hover{stroke:var(--accent)}
  .earbuds .bud.chg{stroke:var(--good)}
  .earbuds .pl{fill:var(--accent)}
  .earbuds .batt{fill:var(--bg);stroke:var(--muted);stroke-width:1}
  .earbuds .batt-fill{fill:var(--good)}
  .earbuds .batt-fill.low{fill:var(--bad)}
  .earbuds .rxc{fill:var(--bg);stroke:var(--muted);stroke-width:1}
  .earbuds .rxc.on{fill:var(--accent);stroke:var(--accent)}
  .earbuds .dmab{fill:var(--bg);stroke:var(--muted);stroke-width:1.2}
  .earbuds .dmab.on{fill:var(--accent-soft);stroke:var(--accent);stroke-width:2}
  .earbuds .dmab.wr{fill:var(--bg);stroke:var(--accent);stroke-width:1.6}
  .earbuds .dmab.off{stroke-dasharray:3 3;opacity:.5}
  .earbuds .pk{fill:var(--accent);stroke:none}
  .earbuds .pk.lost{fill:var(--bad)}
  .earbuds .w.lost{stroke:var(--bad);stroke-dasharray:4 4}
  .earbuds .oorTxt{fill:var(--bad)}
  .earbuds .spk{fill:var(--bg);stroke:var(--muted);stroke-width:1.5}
  .earbuds .spk.on{fill:var(--accent);stroke:var(--accent)}
  .earbuds .spk.gap{fill:var(--bad-soft);stroke:var(--bad)}`;

  const W = 1200, H = 640;
  const B = 40;                                   // ms per block = one packet (illustrative)
  const P = { jit0: 8, jitSpan: 40, loss: 0.02, outMs: 600, drain: 0.0002, idleDrain: 0.00005, charge: 0.01,
              rxCap: 8, lagSingle: 1, lagDouble: 2 };   // lag = blocks between send and play
  const CHIP = { x: 560, y: 150, w: 220, h: 210 };
  const CARD = { x: 840, y: 16, w: 350, h: 608 };
  const SX = CARD.x + 22, RX = CARD.x + CARD.w - 20;
  const AIR_Y = 215, AIR_X0 = 130, AIR_X1 = 560;

  function mount(box) {
    const s = S("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Earbuds: radio packets into a receive buffer, DMA and I2S out to a speaker, with the firmware inside the chip" });
    const dyn = {};

    // ---- phone and the radio link
    s.append(S("rect", { class: "box", x: 30, y: 120, width: 100, height: 180, rx: 14 }));
    s.append(S("rect", { class: "scr", x: 40, y: 136, width: 80, height: 130, rx: 6 }));
    dyn.tri = S("path", { class: "pl", d: "M72 200 L72 240 L104 220 Z" });
    dyn.bars = S("g");
    dyn.bars.append(S("rect", { class: "pl", x: 70, y: 200, width: 10, height: 40, rx: 2 }), S("rect", { class: "pl", x: 90, y: 200, width: 10, height: 40, rx: 2 }));
    s.append(dyn.tri, dyn.bars, S("text", { class: "t s mid", x: 80, y: 288 }, "phone"));
    dyn.air = S("path", { class: "w", d: `M${AIR_X0} ${AIR_Y} H${AIR_X1}` });
    dyn.oor = S("text", { class: "t s mid oorTxt", x: 215, y: 196 }, "out of range");
    dyn.oor.style.display = "none";
    s.append(dyn.air, dyn.oor);

    // ---- the earbud: tap to play or pause
    dyn.bud = S("rect", { class: "bud", x: 300, y: 170, width: 70, height: 130, rx: 26, tabindex: 0, role: "button", "aria-label": "earbud: tap to play or pause" });
    dyn.bud.addEventListener("click", () => tap());
    dyn.bud.addEventListener("keydown", e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); tap(); } });
    s.append(dyn.bud);
    s.append(S("rect", { class: "batt", x: 312, y: 252, width: 46, height: 22, rx: 3 }));
    dyn.battFill = S("rect", { class: "batt-fill", x: 315, y: 255, width: 40, height: 16, rx: 2 });
    dyn.battTxt = S("text", { class: "t s mid", x: 335, y: 318 }, "");
    s.append(dyn.battFill, dyn.battTxt);
    dyn.wBat = S("path", { class: "w", d: "M358 263 H560" });
    s.append(dyn.wBat);

    // packets: a small pool, moved along the air link each frame
    dyn.pk = [];
    for (let i = 0; i < 6; i++) { const r = S("rect", { class: "pk", x: -8, y: -5, width: 16, height: 10, rx: 3 }); r.style.display = "none"; dyn.pk.push(r); s.append(r); }

    // ---- the chip: RX ring, ping-pong DMA, I2S pins
    I.chip(s, { ...CHIP, name: "Earbud chip", sub: "radio, decoder, DMA", labelAt: [700, 178],
      left: [[AIR_Y, "RF"], [263, "BAT_ADC"]], bottom: [[600, "BCLK"], [640, "LRCK"], [680, "SD"]] });
    s.append(S("text", { class: "t s", x: 575, y: 230 }, "RX ring"));
    const rxCells = [];
    for (let i = 0; i < 8; i++) { const r = S("rect", { class: "rxc", x: 575 + i * 23, y: 234, width: 19, height: 16, rx: 2 }); rxCells.push(r); s.append(r); }
    s.append(S("text", { class: "t s", x: 620, y: 292 }, "DMA ping-pong"));
    dyn.ping = S("rect", { class: "dmab", x: 620, y: 300, width: 70, height: 34, rx: 4 });
    dyn.pong = S("rect", { class: "dmab", x: 696, y: 300, width: 70, height: 34, rx: 4 });
    dyn.pingT = S("text", { class: "t s mid", x: 655, y: 321 }, "ping"); dyn.pongT = S("text", { class: "t s mid", x: 731, y: 321 }, "pong");
    s.append(dyn.ping, dyn.pong, dyn.pingT, dyn.pongT);

    // ---- I2S out to the DAC and speaker
    dyn.bus = S("path", { class: "w bus", d: "M600 370 V400 H680 V440" });
    s.append(dyn.bus);
    s.append(S("rect", { class: "box", x: 640, y: 440, width: 80, height: 40, rx: 5 }), S("text", { class: "t s mid", x: 680, y: 464 }, "DAC + amp"));
    dyn.dacW = S("path", { class: "w", d: "M720 460 H742" });
    dyn.spk = S("circle", { class: "spk", cx: 760, cy: 460, r: 18 });
    s.append(dyn.dacW, dyn.spk, S("text", { class: "t s mid", x: 760, y: 494 }, "speaker"));

    // ---- the firmware card
    I.card(s, { ...CARD, from: CHIP });
    I.section(s, { x: SX, x2: RX, y: 46, title: "FIRMWARE · radio and DMA", lessons: [72, 76] });
    const code = I.code(s, { x: SX, y: 70, w: 320, lines: [
      "// radio interrupt: packet arrived",
      "void radio_irq(void) {",
      "  rx_push(&ring, pkt);   // drop if full",
      "}",
      "",
      "// DMA interrupt: one half has played",
      "void dma_irq(void) {",
      "  dma_half ^= 1;         // ping <-> pong",
      "  if (!decode_block(dma_half)) underrun();",
      "}"] });
    I.section(s, { x: SX, x2: RX, y: 252, title: "RAM", lessons: [20], sep: true });
    const ram = I.ram(s, SX, 276);
    I.section(s, { x: SX, x2: RX, y: 420, title: "UART LOG", lessons: [53], sep: true });
    const uart = I.uart(s, { x: SX, y: 442, n: 6, empty: "nothing logged yet: no drops or underruns",
      fmt: t => "[" + (t / 1000).toFixed(2).padStart(6, " ") + " s]" });

    // ---- callouts and hover areas
    const co = I.callouts(s, [
      ["air", 8, 330, 157, "Radio packets", ["Packets arrive by radio.", "Each raises an interrupt.", "Lost ones never arrive."], [57, 108], [215, AIR_Y]],
      ["batt", 8, 420, 157, "Battery", ["The ADC reads cell voltage.", "Charging raises it."], [58], [335, 263]],
      ["i2s", 430, 470, 157, "Serial audio (I2S)", ["Clock, word select and data", "go out to the DAC."], [], [680, 400]],
      ["rx", 300, 20, 230, "RX ring buffer", ["Packets wait here until the", "decoder takes them. Full = drop."], [72], [636, 234]],
      ["dma", 560, 20, 230, "DMA ping-pong", ["The DMA plays one half while", "the CPU fills the other."], [76], [766, 317]]]);   // the leader runs down past the end of the ring, to the right of the halves
    s.append(
      co.hot(I.hotspot({ x: 130, y: 196, width: 170, height: 38 }), "air"),
      co.hot(I.hotspot({ x: 560, y: 150, width: 220, height: 210 }), "rx"),
      co.hot(I.hotspot({ x: 620, y: 296, width: 150, height: 42 }), "dma"),
      co.hot(I.hotspot({ x: 306, y: 250, width: 58, height: 28 }), "batt"),
      co.hot(I.hotspot({ x: 630, y: 430, width: 100, height: 60 }), "i2s"));
    co.raise();

    // ---- analyzer and toolbar
    const la = I.analyzer({ secs: 400, label: ago => Math.round(ago) + " ms", note: "one block = 40 ms (illustrative)", lanes: [
      { name: "RADIO_RX", kind: "in · packet", key: "rx" },
      { name: "RX_FILL", kind: "count of 8", key: "fill", type: "ana", max: 8 },
      { name: "DMA_HALF", kind: "0 ping · 1 pong", key: "half" },
      { name: "DAC_PLAY", kind: "out · PCM", key: "play" },
      { name: "UNDERRUN", kind: "out · silence", key: "gap", cls: "bad" }] });
    const tapBtn = I.btn("Tap: pause music", () => tap()), outBtn = I.btn("Walk out of range", () => outOfRange());
    const caseBtn = I.btn("Put in case", () => caseToggle());
    let speed = 100, labels = "auto";
    I.frame(box, { scene: s, analyzer: la, bar: [
      ["Earbud", tapBtn, outBtn, caseBtn],
      ["Firmware", I.cap("Buffer"), I.seg([["single", "Single"], ["double", "Double (ping-pong)"]], "double", v => setMode(v))],
      [I.cap("Speed"), I.seg([[25, "1/40×"], [100, "1/10×"], [250, "¼×"], [1000, "1×"]], 100, v => { speed = v; }),
       I.cap("Labels"), I.seg([["auto", "Auto"], ["all", "All"], ["off", "Off"]], "auto", v => { labels = v; })]] });

    // ---------------------------------------------------------------- model (time in ms)
    const m = { t: 0, playOn: true, charging: false, mode: "double", outUntil: 0, outOn: false,
                rxQ: [], flights: [], half: 0, blk: "quiet", inGap: false, underruns: 0, batt: 62,
                playFrom: 0, rxPulse: -1e9, radioLit: -1e9, dmaLit: -1e9 };
    const lag = () => m.mode === "double" ? P.lagDouble : P.lagSingle;
    m.playFrom = (lag() + 1) * B;
    const log = (txt, quiet) => uart.log(m.t, txt, quiet);   // quiet: no step point
    function restart() {                          // flush the pipeline and wait for the pre-roll
      m.rxQ.length = 0; m.blk = "quiet"; m.inGap = false; m.half = 0;
      m.playFrom = m.t + (lag() + 1) * B;
    }
    function rxPush(sent) {
      if (m.rxQ.length >= P.rxCap) { m.rxQ.shift(); log("rx ring full: oldest dropped"); }
      m.rxQ.push(sent); m.rxPulse = m.t; m.radioLit = m.t + 12;
      I.mark(`radio: a packet arrives, ${m.rxQ.length} in the RX ring`);
    }
    /* Once per block: the DMA hands over one half and the decoder refills the other. */
    function boundary() {
      const t = m.t, due = t - lag() * B;
      m.dmaLit = t + 12;
      if (m.mode === "double") m.half ^= 1;
      let state = "quiet", i = -1;
      if (m.playOn && !m.charging && t >= m.playFrom) { i = m.rxQ.indexOf(due); state = i >= 0 ? "play" : "gap"; }
      if (i >= 0) m.rxQ.splice(i, 1);
      m.rxQ = m.rxQ.filter(x => x > due);         // older packets are too late to play now
      if (state === "gap") {
        m.underruns++;
        if (!m.inGap) { log("underrun: no block, silence"); co.show("i2s", 1500); }
        m.inGap = true;
      } else {
        if (m.inGap && state === "play") log("audio back");
        m.inGap = false;
      }
      m.blk = state;
      if (state === "play") I.mark(m.mode === "double" ? `DMA: I2S plays half ${"AB"[m.half]}, the decoder fills half ${"AB"[m.half ^ 1]}`
                                                       : "DMA: the decoder refills the one buffer while it plays");
      if (m.playOn && !m.charging) {
        const r = Math.random();
        const lost = t < m.outUntil || Math.random() < P.loss;
        m.flights.push({ sent: t, at: t + P.jit0 + P.jitSpan * r * r, lost, done: false });
      }
    }
    function step() {
      m.t += 1;
      const t = m.t;
      for (const f of m.flights) if (!f.done && f.at <= t) {
        f.done = true;
        if (f.lost) { co.show("air", 1500); I.mark("radio: a packet is lost in the air"); } else rxPush(f.sent);
      }
      if (t % B === 0) boundary();
      const on = t < m.outUntil;
      if (on !== m.outOn) { m.outOn = on; log(on ? "radio link lost" : "radio link back"); }
      if (m.charging) m.batt = Math.min(100, m.batt + P.charge);
      else m.batt = Math.max(0, m.batt - (m.playOn ? P.drain : P.idleDrain));
      m.flights = m.flights.filter(f => t <= f.sent + 80);
    }
    function tap() {
      if (m.charging) { log("in case: earbuds stay quiet"); return; }
      m.playOn = !m.playOn;
      restart();
      log(m.playOn ? "play: pre-roll before sound" : "pause: buffers flushed");
    }
    function outOfRange() { m.outUntil = m.t + P.outMs; }
    function setMode(v) {
      if (v === m.mode) return;
      m.mode = v; restart();
      log(v === "double" ? "dma: ping-pong, two halves" : "dma: single buffer");
    }
    function caseToggle() {
      m.charging = !m.charging;
      if (m.charging) m.playOn = false;
      restart();
      log(m.charging ? "in case: charging" : "out of case");
    }
    function sample() {
      la.setSecs(speed * 4);
      la.push(m.t, { rx: m.t < m.rxPulse + 3 ? 1 : 0, fill: m.rxQ.length, half: m.mode === "double" ? m.half : 0,
                     play: m.blk === "play" ? 1 : 0, gap: m.blk === "gap" ? 1 : 0 });
    }
    function setText(el, txt) { if (el.textContent !== txt) el.textContent = txt; }
    function render(now) {
      const t = m.t, dbl = m.mode === "double";
      cls(dyn.air, "w" + (m.flights.some(f => !f.done) ? " on" : "") + (m.outOn ? " lost" : ""));
      cls(dyn.bud, "bud" + (m.charging ? " chg" : ""));
      dyn.tri.style.display = m.playOn ? "none" : "";
      dyn.bars.style.display = m.playOn ? "" : "none";
      dyn.oor.style.display = m.outOn ? "" : "none";
      dyn.battFill.setAttribute("width", (40 * m.batt / 100).toFixed(1));
      cls(dyn.battFill, "batt-fill" + (m.batt < 20 ? " low" : ""));
      setText(dyn.battTxt, m.charging ? "charging" : Math.round(m.batt) + " %");
      // packets: lost ones stop short of the bud and turn red
      const vis = m.flights.filter(f => !f.done || (f.lost && t <= f.sent + 60));
      dyn.pk.forEach((r, i) => {
        const f = vis[i];
        if (!f) { r.style.display = "none"; return; }
        const frac = f.lost ? 0.45 * Math.min(1, (t - f.sent) / (f.at - f.sent)) : Math.min(1, (t - f.sent) / (f.at - f.sent));
        r.style.display = "";
        cls(r, "pk" + (f.lost ? " lost" : ""));
        r.setAttribute("transform", `translate(${(AIR_X0 + (AIR_X1 - AIR_X0 - 14) * frac).toFixed(1)} ${AIR_Y})`);
      });
      rxCells.forEach((c, i) => cls(c, "rxc" + (i < m.rxQ.length ? " on" : "")));
      const running = m.blk !== "quiet";
      if (!running) { cls(dyn.ping, "dmab off"); cls(dyn.pong, "dmab off"); }
      else if (!dbl) { cls(dyn.ping, "dmab on"); cls(dyn.pong, "dmab off"); }
      else { cls(dyn.ping, "dmab " + (m.half === 0 ? "on" : "wr")); cls(dyn.pong, "dmab " + (m.half === 1 ? "on" : "wr")); }
      dyn.pingT.textContent = !running ? "ping" : !dbl ? "playing" : m.half === 0 ? "playing" : "filling";
      dyn.pongT.textContent = !running || !dbl ? "pong" : m.half === 1 ? "playing" : "filling";
      cls(dyn.spk, "spk" + (m.blk === "play" ? " on" : m.blk === "gap" ? " gap" : ""));
      cls(dyn.bus, "w bus" + (m.blk === "play" ? " on" : ""));
      cls(dyn.dacW, "w" + (m.blk === "play" ? " on" : ""));
      cls(dyn.wBat, "w" + (m.charging ? " on" : ""));
      code.set([...(t < m.radioLit ? [1, 2] : []), ...(t < m.dmaLit ? [6, 7, 8] : [])]);
      setText(tapBtn, m.playOn ? "Tap: pause music" : "Tap: play music");
      setText(caseBtn, m.charging ? "Take out of case" : "Put in case");
      co.update(now, labels);
      const k = I.k, v = I.v;
      ram.set([
        `${k("uint8_t ")}rx_fill    = ${v(m.rxQ.length + " / 8")}`,
        `${k("uint8_t ")}dma_mode   = ${v(m.mode)}`,
        `${k("uint8_t ")}dma_half   = ${v(dbl ? m.half : 0)}`,
        `${k("int32_t ")}underruns  = ${v(m.underruns)}`,
        `${k("uint8_t ")}batt_pct   = ${v(Math.round(m.batt) + " %")}`,
        `${k("int32_t ")}batt_mv    = ${v(3300 + Math.round(m.batt * 4))}`]);
      uart.render();
      la.draw(t);
    }
    I.loop({ keep: () => [m], tick: 1, speed: () => speed, every: 2, step, sample, render });
    box._demo = { m, tap, outOfRange, setMode, caseToggle, setLabels: x => { labels = x; } };   // for tests
  }

  I.register("earbuds", mount, CSS);
})();
