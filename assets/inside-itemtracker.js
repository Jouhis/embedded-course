/* Look inside an item tracker (inside/itemtracker.html). Load after manifest.js, course.js and inside.js.
 *
 *   <div class="widget itemtracker"></div>
 *
 * A generic coin-cell tag for keys or a bag. A generic device: no real product is modelled.
 * Illustrative numbers, chosen so the picture reads and NOT the values of any real part: advertising event
 *   8 mA for 30 ms; a ranging exchange 12 mA for 30 ms every 0.25 s while finding; sleep 3 uA; a 200 mAh cell.
 *   The battery estimate is capacity / average current, and nothing more.
 * Inputs: the tag's button (GPIO, interrupt); the coin cell is read by the ADC (drawn, not modelled as a value).
 * Outputs: a buzzer driven by PWM; a BLE radio (a short advertising packet on a timer); a UWB radio (two-way
 *   ranging). This demo draws the radios as blocks only and does not model their protocols.
 * Firmware: a timer wakes the MCU every advertising interval. The state is RINGING, RANGING, ADVERTISE or SLEEP,
 *   in that order of priority. Distance comes from time of flight, d = c * t / 2, with c = 0.3 m/ns.
 * The phone is a point that moves toward the distance you ask for at 2 m/s; the tag only sees it through ranging.
 * The analyzer draws the buzzer PWM with a 0.2 s period so the tone is visible; a real buzzer runs at kHz.
 */
(function () {
  "use strict";
  const I = window.Inside, S = I.S, cls = I.cls;
  const CSS = `
  .itemtracker .tg{fill:var(--bg);stroke:var(--fg);stroke-width:1.6}
  .itemtracker .cell{fill:var(--code-bg);stroke:var(--muted);stroke-width:1.5}
  .itemtracker .bz{fill:var(--bg);stroke:var(--muted);stroke-width:1.2;transition:all .15s}
  .itemtracker .bz.on{fill:var(--warn-soft);stroke:var(--warn);stroke-width:1.8}
  .itemtracker .pb{fill:var(--bg);stroke:var(--muted);stroke-width:1.5;cursor:pointer;transition:all .15s}
  .itemtracker .pb:hover{stroke:var(--accent)}
  .itemtracker .pb.hit{fill:var(--accent);stroke:var(--accent)}
  .itemtracker .rad{fill:var(--bg);stroke:var(--muted);stroke-width:1.2;transition:all .15s}
  .itemtracker .rad.on{fill:var(--accent-soft);stroke:var(--accent);stroke-width:1.8}
  .itemtracker .ph{fill:var(--bg);stroke:var(--fg);stroke-width:1.6}
  .itemtracker .scr{fill:var(--code-bg)}
  .itemtracker .scr.on{fill:var(--accent-soft)}
  .itemtracker .trk{stroke:var(--rule);stroke-width:2;stroke-dasharray:2 6;stroke-linecap:round}
  .itemtracker .rng{stroke:var(--muted);stroke-width:1.2;stroke-dasharray:3 4;opacity:.5}
  .itemtracker .rng.on{stroke:var(--accent);stroke-width:1.8;opacity:1;stroke-dasharray:6 4;animation:it-flow .6s linear infinite}
  @keyframes it-flow{to{stroke-dashoffset:-10}}`;

  const W = 1200, H = 640;
  const CHIP = { x: 430, y: 250, w: 170, h: 180 };
  const TAG = { x: 30, y: 232, w: 800, h: 240 };
  const CARD = { x: 840, y: 16, w: 350, h: 608 };
  const SX = CARD.x + 22, SX2 = CARD.x + 208, SW = 120, RX = CARD.x + CARD.w - 20;
  const P = { tick: 0.005, tAdv: 0.03, iAdv: 8, tRng: 0.03, iRng: 12, rngEvery: 0.25, iSleep: 0.003, iRing: 10,
              ring: 2, btnPulse: 0.3, capMah: 200, c: 0.3, vPhone: 2, dMin: 0.5, dMax: 12, dStep: 1 };
  const PX = d => 240 + d * 40;                  // phone centre x for a distance in m
  const TAG_TOP_X = 150, PHONE_BOTTOM = 126;

  function mount(box) {
    const s = S("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "An item tracker tag: a coin cell, a buzzer and a button wired to a microcontroller, with BLE and UWB radios, and a phone at a distance" });
    const m = { t: 0, phone: 3, want: 3, advEvery: 1, advLeft: 0, sinceAdv: 0, rngLeft: 0, sinceRng: 0, ringLeft: 0,
                btnLeft: 0, finding: false, tof: 0, dEst: 0, loggedD: null };
    const hk = { adv: {}, rng: {} };             // hold keys: a few ms of activity still show as on
    const px = () => PX(m.phone);

    // ---- the phone, on a track, and the range line from the tag
    s.append(S("line", { class: "trk", x1: 218, x2: PX(P.dMax) + 22, y1: PHONE_BOTTOM, y2: PHONE_BOTTOM }));
    const phoneG = S("g");
    phoneG.append(S("rect", { class: "ph", x: 218, y: 50, width: 44, height: 76, rx: 7 }));
    const scr = S("rect", { class: "scr", x: 223, y: 58, width: 34, height: 56, rx: 3 });
    phoneG.append(scr, S("text", { class: "t s mid", x: 240, y: 42 }, "phone"));
    s.append(phoneG);
    const rangeLine = S("line", { class: "rng", x1: TAG_TOP_X, y1: TAG.y, x2: px(), y2: PHONE_BOTTOM });
    const dl = S("text", { class: "t b halo", x: 0, y: 0 });
    s.append(rangeLine, dl);

    // ---- the tag
    s.append(S("rect", { class: "tg", x: TAG.x, y: TAG.y, width: TAG.w, height: TAG.h, rx: 14 }));
    s.append(S("text", { class: "t h", x: TAG.x + 14, y: TAG.y + 20 }, "INSIDE THE TAG · everything runs from the coin cell"));
    s.append(S("circle", { class: "cell", cx: 120, cy: 335, r: 34 }), S("text", { class: "t s mid", x: 120, y: 354 }, "coin cell"));
    const bz = S("circle", { class: "bz", cx: 205, cy: 290, r: 14 });
    const pb = S("circle", { class: "pb", cx: 205, cy: 385, r: 9, tabindex: 0, role: "button", "aria-label": "button on the tag" });
    const ringFromTag = () => pressBtn();
    pb.addEventListener("click", ringFromTag);
    pb.addEventListener("keydown", e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); ringFromTag(); } });
    s.append(bz, S("text", { class: "t s mid", x: 205, y: 318 }, "buzzer"), S("text", { class: "t s mid", x: 205, y: 410 }, "button"));

    // ---- wires: the cell to the ADC and to VDD, the buzzer, the button, and the two radios
    const adcW = S("path", { class: "w", d: "M154 335 H420" });
    const vddW = S("path", { class: "w", d: "M120 369 V462 H470 V440" });
    const buzW = S("path", { class: "w", d: "M420 290 H219" });
    const btnW = S("path", { class: "w", d: "M214 385 H420" });
    const bleW = S("path", { class: "w", d: "M610 290 H660" });
    const uwbW = S("path", { class: "w", d: "M610 385 H660" });
    s.append(adcW, vddW, buzW, btnW, bleW, uwbW);

    // ---- the MCU and the radios
    I.chip(s, { ...CHIP, name: "MCU", sub: "asleep most of the time", labelAt: [515, 305],
      left: [[290, "BUZ"], [335, "ADC"], [385, "BTN"]], right: [[290, "BLE"], [385, "UWB"]], bottom: [[470, "VDD"]] });
    const radBle = S("rect", { class: "rad", x: 660, y: 262, width: 130, height: 56, rx: 6 });
    const radUwb = S("rect", { class: "rad", x: 660, y: 357, width: 130, height: 56, rx: 6 });
    s.append(radBle, S("text", { class: "t mid", x: 725, y: 285 }, "BLE radio"), S("text", { class: "t s mid", x: 725, y: 301 }, "advertises"));
    s.append(radUwb, S("text", { class: "t mid", x: 725, y: 380 }, "UWB radio"), S("text", { class: "t s mid", x: 725, y: 396 }, "ranges"));

    // ---- hover areas first, the clickable button last
    const hotTag = I.hotspot({ x: 84, y: 299, width: 72, height: 72 });
    const hotChip = I.hotspot({ x: CHIP.x, y: CHIP.y, width: CHIP.w, height: CHIP.h });
    const hotBle = I.hotspot({ x: 660, y: 262, width: 130, height: 56 });
    const hotUwb = I.hotspot({ x: 660, y: 357, width: 130, height: 56 });
    const hotBz = I.hotspot({ x: 186, y: 271, width: 38, height: 38 });

    // ---- firmware card: state machine, RAM, UART log, power budget
    I.card(s, { ...CARD, from: CHIP });
    I.section(s, { x: SX, x2: RX, y: 46, title: "STATE MACHINE · switch (state)", lessons: [56] });
    const sm = I.stateMachine(s, {
      w: SW, states: { SLEEP: [SX, 82], ADVERTISE: [SX2, 82], RANGING: [SX, 146], RINGING: [SX2, 146] },
      paths: {
        "SLEEP>ADVERTISE": `M${SX + SW} 96 H${SX2 - 2}`,
        "ADVERTISE>SLEEP": `M${SX2 + 30} 82 V70 H${SX + 30} V80`,
        "SLEEP>RANGING": `M${SX + 24} 110 V144`,
        "RANGING>SLEEP": `M${SX + 72} 144 V112`,
        "SLEEP>RINGING": `M${SX + 100} 110 L${SX2 + 20} 144` },
      labels: [["timer", (SX + SW + SX2) / 2, 90, "mid"], ["done", (SX + SX2) / 2, 65, "mid"], ["find on", SX + 80, 131, ""]] });
    s.append(S("text", { class: "t s", x: SX, y: 192 }, "ring: the tag's button. Ends after 2 s."));
    I.section(s, { x: SX, x2: RX, y: 226, title: "RAM", lessons: [20], sep: true });
    const ram = I.ram(s, SX, 248);
    I.section(s, { x: SX, x2: RX, y: 392, title: "UART LOG", lessons: [53], sep: true });
    const uart = I.uart(s, { x: SX, y: 414, empty: "waiting for a press or a find…" });
    I.section(s, { x: SX, x2: RX, y: 532, title: "POWER BUDGET · average", lessons: [6, 77], sep: true });
    const budget = I.ram(s, SX, 554);

    // ---- callouts and hover areas
    const co = I.callouts(s, [
      ["find", 8, 40, 220, "Precise finding", ["The phone asks the UWB radio", "for a round trip. Time of flight", "gives the distance."], [], () => [px(), 100]],
      ["bat", 8, 486, 215, "Coin cell and ADC", ["Powers everything. The ADC", "reads its voltage, for a", "charge estimate."], [6, 58], [100, 340]],
      ["buz", 262, 486, 170, "Buzzer", ["A PWM tone drives it.", "Press the tag's button, or", "use the toolbar button."], [59, 52], [205, 290]],
      ["sleep", 446, 486, 190, "Sleep between events", ["The CPU and radios are off.", "A timer wakes the tag for", "each advert and each range."], [77, 75], [510, 430]],
      ["radio", 656, 486, 180, "Radios", ["BLE: a short advertising", "packet on a timer. UWB:", "two-way ranging for distance."], [108], [725, 413]]]);
    s.append(co.hot(hotTag, "bat"), co.hot(hotChip, "sleep"), co.hot(hotBle, "radio"), co.hot(hotUwb, "radio"), co.hot(hotBz, "buz"));
    s.append(pb);                                   // clickable: after the hover areas
    co.raise();
    co.show("sleep", 4000);

    // ---- analyzer and toolbar
    const note0 = "";
    const la = I.analyzer({ secs: 8, note: note0, lanes: [
      { name: "BTN", kind: "in · IRQ", key: "btn" },
      { name: "ADV", kind: "BLE radio on", key: "adv" },
      { name: "UWB", kind: "UWB radio on", key: "rng" },
      { name: "BUZ", kind: "PWM out", key: "buz", type: "pwm", period: 0.2, cls: "pwm" },
      { name: "I_TOTAL", kind: "mA · scale 12", key: "ia", type: "ana", max: 12 }] });
    const noteEl = la.els[0].lastChild;
    const findBtn = I.btn("Phone: find precisely", () => setFind(!m.finding));
    const toolBtn = I.btn("Press the tag's button", pressBtn);
    let speed = 1, labels = "auto", lastNote = "";
    I.frame(box, { scene: s, analyzer: la, bar: [
      ["Tag", toolBtn],
      ["Phone", findBtn, I.btn("Closer", () => moveWant(-P.dStep)), I.btn("Farther", () => moveWant(P.dStep))],
      ["Firmware", I.cap("Advertise every"), I.seg([[0.2, "0.2 s"], [1, "1 s"], [5, "5 s"], [10, "10 s"]], 1, v => { m.advEvery = v; })],
      [I.cap("Speed"), I.seg([[0.1, "1/10×"], [0.25, "¼×"], [1, "1×"], [2.5, "2.5×"]], 1, v => { speed = v; }),
       I.cap("Labels"), I.seg([["auto", "Auto"], ["all", "All"], ["off", "Off"]], "auto", v => { labels = v; })]] });

    // ---------------------------------------------------------------- model
    const avgMa = () => P.iSleep + P.iAdv * P.tAdv / m.advEvery + (m.finding ? P.iRng * P.tRng / P.rngEvery : 0);
    const life = () => P.capMah / avgMa() / 24;    // days
    const current = () => m.ringLeft > 0 ? P.iRing : m.rngLeft > 0 ? P.iRng : m.advLeft > 0 ? P.iAdv : P.iSleep;
    const log = (txt, quiet) => uart.log(m.t, txt, quiet);   // quiet: no step point
    function pressBtn() {
      m.ringLeft = P.ring; m.btnLeft = P.btnPulse;
      log("irq: button, ring for 2 s"); co.show("buz", 2500);
    }
    function setFind(on) {
      m.finding = on;
      if (on) { m.sinceRng = P.rngEvery; m.loggedD = null; log("phone: precise finding on"); co.show("find", 4000); co.show("radio", 4000); }
      else { m.rngLeft = 0; log("phone: precise finding off"); }
    }
    function moveWant(d) {
      m.want = Math.max(P.dMin, Math.min(P.dMax, m.want + d));
    }
    /* The firmware: one pass every 5 ms. The phone is only seen through the ranging exchange. */
    function firmware(dt) {
      m.sinceAdv += dt;
      if (m.sinceAdv >= m.advEvery) { m.sinceAdv = 0; m.advLeft = P.tAdv; I.mark("timer wakes the MCU: one BLE advert, then back to sleep"); }
      if (m.finding) {
        m.sinceRng += dt;
        if (m.sinceRng >= P.rngEvery) {
          m.sinceRng = 0; m.rngLeft = P.tRng;
          m.tof = 2 * m.phone / P.c; m.dEst = m.tof * P.c / 2;
          if (m.loggedD === null || Math.abs(m.dEst - m.loggedD) >= 0.5) { m.loggedD = m.dEst; log(`range: tof ${m.tof.toFixed(1)} ns, ${m.dEst.toFixed(1)} m`, true); }
          I.mark(`UWB ranging: round trip ${m.tof.toFixed(1)} ns, so the phone is ${m.dEst.toFixed(1)} m away`);
        }
      }
      if (m.ringLeft > 0 && m.ringLeft <= dt) I.mark("2 s are up: the buzzer stops");
      m.ringLeft = Math.max(0, m.ringLeft - dt);
      m.advLeft = Math.max(0, m.advLeft - dt);
      m.rngLeft = Math.max(0, m.rngLeft - dt);
      m.btnLeft = Math.max(0, m.btnLeft - dt);
    }
    function physics(dt) {
      const d = m.want - m.phone, step = Math.min(Math.abs(d), P.vPhone * dt);
      m.phone += Math.sign(d) * step;
    }
    function sample() {
      la.setSecs(Math.max(1.5, 8 * speed));
      la.push(m.t, { btn: m.btnLeft > 0 ? 1 : 0, adv: m.advLeft > 0 ? 1 : 0, rng: m.rngLeft > 0 ? 1 : 0,
                     buz: m.ringLeft > 0 ? 0.5 : 0, ia: current() });
    }
    function render(now) {
      // phone and range line
      phoneG.setAttribute("transform", `translate(${px() - 240} 0)`);
      rangeLine.setAttribute("x2", px());
      cls(rangeLine, "rng" + (m.finding ? " on" : ""));
      cls(scr, "scr" + (m.finding ? " on" : ""));
      const dText = m.finding ? m.dEst.toFixed(1) + " m" : "";
      if (dl.textContent !== dText) dl.textContent = dText;
      dl.setAttribute("x", (TAG_TOP_X + px()) / 2 + 8); dl.setAttribute("y", (TAG.y + PHONE_BOTTOM) / 2 - 6);
      // the radios, the buzzer and the button
      const advOn = I.hold(hk.adv, m.advLeft > 0, 120), rngOn = I.hold(hk.rng, m.rngLeft > 0, 120);
      const disp = m.ringLeft > 0 ? "RINGING" : rngOn ? "RANGING" : advOn ? "ADVERTISE" : "SLEEP";
      sm.set(disp, null);
      cls(bleW, "w" + (advOn ? " on" : "")); cls(uwbW, "w" + (rngOn ? " on" : ""));
      cls(radBle, "rad" + (advOn ? " on" : "")); cls(radUwb, "rad" + (rngOn ? " on" : ""));
      cls(bz, "bz" + (m.ringLeft > 0 ? " on" : ""));
      cls(buzW, "w" + (m.ringLeft > 0 ? " on" : ""));
      cls(pb, "pb" + (m.btnLeft > 0 ? " hit" : ""));
      if (findBtn.textContent !== (m.finding ? "Stop precise finding" : "Phone: find precisely"))
        findBtn.textContent = m.finding ? "Stop precise finding" : "Phone: find precisely";
      // firmware view
      const k = I.k, v = I.v;
      ram.set([
        `${k("uint16_t ")}adv_ms     = ${v(Math.round(m.advEvery * 1000))}`,
        `${k("bool     ")}finding    = ${v(m.finding ? 1 : 0)}`,
        `${k("float    ")}tof_ns     = ${v(m.finding ? m.tof.toFixed(1) : "–")}`,
        `${k("float    ")}dist_m     = ${v(m.finding ? m.dEst.toFixed(1) : "–")}`,
        `${k("float    ")}i_avg_uA   = ${v(Math.round(avgMa() * 1000))}`,
        `${k("uint16_t ")}life_days  = ${v(Math.round(life()))}`,
        `${k("uint8_t ")}state      = ${v(disp)}`]);
      budget.set([
        `${k("sleep    ")} ${v((P.iSleep * 1000).toFixed(0) + " µA")}`,
        `${k("advert   ")} ${v((P.iAdv * P.tAdv / m.advEvery * 1000).toFixed(0) + " µA")}  ${k("every")} ${v(m.advEvery + " s")}`,
        `${k("finding  ")} ${v((m.finding ? P.iRng * P.tRng / P.rngEvery * 1000 : 0).toFixed(0) + " µA")}`,
        `${k("total    ")} ${v(Math.round(avgMa() * 1000) + " µA")} → ${v(Math.round(life()) + " days")}`]);
      uart.render();
      const note = `average ${Math.round(avgMa() * 1000)} µA, about ${Math.round(life())} days on ${P.capMah} mAh (illustrative)`;
      if (note !== lastNote) { lastNote = note; noteEl.textContent = note; }
      co.update(now, labels);
      la.draw(m.t);
    }
    I.loop({ keep: () => [m], tick: P.tick, speed: () => speed, every: 2, step(dt) { m.t += dt; firmware(dt); physics(dt); }, sample, render });
    box._demo = { m, pressBtn, setFind, moveWant, setLabels: v => { labels = v; } };   // for tests
  }

  I.register("itemtracker", mount, CSS);
})();
