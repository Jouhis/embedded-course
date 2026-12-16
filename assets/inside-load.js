/* Look inside: driving a load (inside/load.html). A concept page, not a product. Load after manifest.js,
 * course.js and inside.js.
 *
 *   <div class="widget load"></div>
 *
 * The smallest circuits for one idea, switchable on the toolbar:
 *   Direct from pin: the pin itself drives the load, high side, from the 3.3 V logic supply, so the pin carries
 *     the whole load current. An LED with its resistor is fine; a motor or a heater asks for far more.
 *   MOSFET: a low-side N-channel MOSFET switches the load to ground. The load runs from its own supply, the pin
 *     only drives the gate through R_G, and a pull-down holds the gate low while the pin floats at reset
 *     (lessons 12 and 16).
 *   A flyback diode across the load gives an inductive load's current a path when the switch opens (lesson 14).
 * Physics: the load is a series R and L (the LED is a resistor and a fixed forward drop). Switched on, the
 *   current rises towards (V - drop) / R. Switched off, it either runs round the diode (the coil sees about one
 *   diode drop) or is forced to stop over a short fall time, and the coil makes V = L di/dt to try to keep it
 *   going: the drain jumps above the supply with the MOSFET, the pin is pulled below ground when driven direct.
 * ILLUSTRATIVE NUMBERS, not part ratings: the supplies (5, 6, 12 V), the resistances and inductances, the 25 mA
 *   pin limit, the 20 ms PWM period (a real driver switches at kHz), the 1 ms fall time, the 0.7 V diode drop,
 *   the 2 V LED drop and the 0.2 ohm switch. The motor's inductance is large so that its kick is easy to see.
 * Simulation time is in milliseconds.
 */
(function () {
  "use strict";
  const I = window.Inside, S = I.S, cls = I.cls;
  const CSS = `
  .load .gauge{fill:var(--bg);stroke:var(--muted);stroke-width:1.2}
  .load .gfill{fill:var(--accent)}
  .load .gfill.bad{fill:var(--bad)}
  .load .lim{stroke:var(--bad);stroke-width:1.2;stroke-dasharray:4 3}
  .load .mos{fill:var(--code-bg);stroke:var(--fg);stroke-width:1.4}
  .load .dio{fill:var(--bg);stroke:var(--fg);stroke-width:1.4}
  .load .res{fill:var(--bg);stroke:var(--muted);stroke-width:1.2}
  .load .coil{fill:var(--bg);stroke:var(--muted);stroke-width:1.6}
  .load .spoke{stroke:var(--warn);stroke-width:2.5;stroke-linecap:round}
  .load .glow{fill:var(--warn);opacity:0}
  .load .ledc{fill:var(--bg);stroke:var(--muted);stroke-width:1.6}
  .load .heat{fill:none;stroke:var(--warn);stroke-width:2}
  .load .node{fill:var(--fg)}
  .load .kick{fill:var(--bad);font-family:var(--mono);font-size:13px;font-weight:700}
  .load .rng{width:7rem;vertical-align:middle;accent-color:var(--accent)}`;

  const W = 1200, H = 560;
  const CHIP = { x: 180, y: 240, w: 160, h: 160 };
  const CARD = { x: 860, y: 16, w: 330, h: 528 };
  const SX = CARD.x + 20, RX = CARD.x + CARD.w - 18;
  const GAUGE = { x: 40, y: 150, w: 36, h: 260 }, GBOT = GAUGE.y + GAUGE.h, SCALE = 0.3;
  const LX = 620;                                           // the load's column
  const LOADS = {
    led:    { name: "LED + resistor", vs: 5,  r: 150, l: 0.0002, drop: 2 },
    motor:  { name: "DC motor",       vs: 6,  r: 24,  l: 0.1,    drop: 0 },
    heater: { name: "heater",         vs: 12, r: 40,  l: 0.0005, drop: 0 } };
  const P = { limit: 0.025, pwm: 20, fall: 1, diode: 0.7, rds: 0.2, logic: 3.3, tau: 4, tick: 0.02 };
  const mA = a => Math.round(a * 1000);

  function mount(box) {
    const s = S("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "A pin driving a load directly or through a low-side MOSFET, with a flyback diode" });
    const d = {};
    const T = (x, y, c, t) => { const e = S("text", { class: c, x, y }, t); s.append(e); return e; };

    // ---- wires of both circuits; render() shows the ones of the chosen drive
    d.rail = S("path", { class: "w bus", d: `M${LX} 96 V134` });                 // supply (or pin) to the load's top
    d.supW = S("path", { class: "w bus", d: `M${LX} 96 H720 V70` });             // from the load's own supply
    d.pinTop = S("path", { class: "w bus", d: `M350 290 H440 V96 H${LX}` });     // direct: pin to the load's top
    d.loadBot = S("path", { class: "w bus", d: `M${LX} 186 V250` });
    d.diodeW = S("path", { class: "w", d: `M${LX} 250 H700 V224 M700 194 V96 H${LX}` });
    d.drain = S("path", { class: "w bus", d: `M${LX} 250 V298` });
    d.src = S("path", { class: "w bus", d: `M${LX} 350 V430` });
    d.retD = S("path", { class: "w bus", d: `M${LX} 250 H560 V430` });          // direct: load bottom to ground
    d.gate = S("path", { class: "w", d: "M350 290 H420 V324 H595" });
    d.pull = S("path", { class: "w", d: "M520 324 V430" });
    d.gnd = S("path", { class: "w bus", d: `M260 430 H700` });
    s.append(d.rail, d.supW, d.pinTop, d.loadBot, d.diodeW, d.drain, d.src, d.retD, d.gate, d.pull, d.gnd);
    d.supT = T(728, 66, "t s", ""); T(700, 448, "t s end", "GND");

    // ---- the loads, one shape each
    const shapes = {};
    shapes.led = S("g"); d.glowLed = S("circle", { class: "glow", cx: LX, cy: 160, r: 30 });
    shapes.led.append(d.glowLed, S("circle", { class: "ledc", cx: LX, cy: 160, r: 24 }), S("path", { class: "heat", d: `M${LX - 10} 148 L${LX + 10} 160 L${LX - 10} 172 Z M${LX + 10} 148 V172` }));
    shapes.motor = S("g"); d.rot = S("g");
    d.rot.append(S("line", { class: "spoke", x1: LX - 16, x2: LX + 16, y1: 160, y2: 160 }), S("line", { class: "spoke", x1: LX, x2: LX, y1: 144, y2: 176 }));
    shapes.motor.append(S("circle", { class: "coil", cx: LX, cy: 160, r: 26 }), d.rot);
    shapes.heater = S("g"); d.glowHeat = S("rect", { class: "glow", x: LX - 20, y: 134, width: 40, height: 52, rx: 3 });
    shapes.heater.append(d.glowHeat, S("rect", { class: "res", x: LX - 20, y: 134, width: 40, height: 52, rx: 3 }), S("path", { class: "heat", d: `M${LX - 14} 160 L${LX - 9} 146 L${LX - 3} 174 L${LX + 3} 146 L${LX + 9} 174 L${LX + 14} 160` }));
    Object.values(shapes).forEach(g => s.append(g));
    d.loadT = T(LX - 36, 156, "t b end", ""); d.iT = T(LX - 36, 172, "t s end", "");

    // ---- MOSFET, gate network, flyback diode
    d.mosG = S("g");
    d.mosG.append(S("rect", { class: "mos", x: LX - 25, y: 298, width: 50, height: 52, rx: 3 }), S("text", { class: "t s", x: LX + 32, y: 322 }, "MOSFET"),
      S("text", { class: "t s", x: LX + 32, y: 336 }, "low side"),
      S("rect", { class: "res", x: 455, y: 317, width: 22, height: 14, rx: 2 }), S("text", { class: "t s mid", x: 466, y: 312 }, "R_G"),
      S("rect", { class: "res", x: 515, y: 370, width: 10, height: 22, rx: 2 }), S("text", { class: "t s", x: 530, y: 386 }, "pull-down"));
    s.append(d.mosG);
    d.drainT = T(LX + 32, 270, "t s", "");
    d.dioG = S("g");
    d.dioG.append(S("path", { class: "dio", d: "M690 224 L710 224 L700 206 Z" }), S("line", { class: "dio", x1: 690, x2: 710, y1: 204, y2: 204, "stroke-width": 2 }),
      S("text", { class: "t s", x: 716, y: 214 }, "flyback"), S("text", { class: "t s", x: 716, y: 228 }, "diode"));
    s.append(d.dioG);
    d.kick = S("text", { class: "kick", x: 740, y: 280 }); s.append(d.kick);
    [[LX, 250], [LX, 96], [520, 324], [LX, 430]].forEach(([x, y]) => s.append(S("circle", { class: "node", cx: x, cy: y, r: 3 })));

    // ---- MCU
    I.chip(s, { ...CHIP, name: "MCU", sub: "3.3 V logic", labelAt: [260, 350], right: [[290, "PIN_LOAD"]], bottom: [[260, "GND"]] });
    s.append(S("path", { class: "w bus", d: "M260 410 V430" }));

    // ---- pin current gauge
    T(58, 130, "t s mid", "current in"); T(58, 142, "t s mid", "PIN_LOAD");
    s.append(S("rect", { class: "gauge", x: GAUGE.x, y: GAUGE.y, width: GAUGE.w, height: GAUGE.h, rx: 3 }));
    d.gfill = S("rect", { class: "gfill", x: GAUGE.x + 2, width: GAUGE.w - 4, y: GBOT, height: 0 }); s.append(d.gfill);
    const yLim = GBOT - P.limit / SCALE * GAUGE.h;
    s.append(S("line", { class: "lim", x1: GAUGE.x - 6, x2: GAUGE.x + GAUGE.w + 6, y1: yLim, y2: yLim }));
    T(86, yLim + 4, "t s bad", "limit 25 mA");
    d.gVal = T(58, 432, "t b mid", "0 mA");

    // ---- firmware card
    I.card(s, { ...CARD });
    I.section(s, { x: SX, x2: RX, y: 44, title: "FIRMWARE", lessons: [51, 59] });
    const code = I.code(s, { x: SX, y: 70, w: 296, lines: [
      "void load_run(uint8_t pct) {",
      "  pwm_set_duty(PIN_LOAD, pct); /* 1 = on */",
      "}",
      "void load_stop(void) {",
      "  pwm_set_duty(PIN_LOAD, 0);",
      "}",
      "/* the same code drives both circuits: */",
      "/* only the hardware decides who carries */",
      "/* the current */"] });
    I.section(s, { x: SX, x2: RX, y: 236, title: "RAM", lessons: [20], sep: true });
    const ram = I.ram(s, SX, 260);
    I.section(s, { x: SX, x2: RX, y: 352, title: "UART LOG", lessons: [53], sep: true });
    const uart = I.uart(s, { x: SX, y: 374, n: 9, lh: 17, fmt: t => "[" + (t / 1000).toFixed(3).padStart(7, " ") + "]" });

    // ---- callouts
    const co = I.callouts(s, [
      ["pin", 96, 26, 200, "A pin is not a supply", ["Its output stage can give a few", "mA. A motor asks for 100s.", "The 25 mA limit is made up."], [51, 5], [GAUGE.x + GAUGE.w, yLim]],
      ["gate", 240, 452, 200, "Gate and R_G", ["The pin only charges the gate:", "almost no current. R_G limits", "the charging pulse."], [12], [466, 324]],
      ["pull", 450, 452, 200, "Pull-down", ["At reset the pin floats. The", "pull-down keeps the gate low,", "so the load stays off."], [16, 12], [520, 381]],
      ["mos", 660, 452, 190, "Low-side switch", ["The MOSFET carries the load", "current to ground. Its gate", "is the pin's whole job."], [12], [LX + 25, 324]],
      ["diode", 730, 112, 124, "Flyback diode", ["At turn-off the coil's", "current circles", "through it: no kick."], [14, 9], [700, 214]]]);
    s.append(co.hot(I.hotspot({ x: GAUGE.x - 6, y: GAUGE.y - 30, width: GAUGE.w + 12, height: GAUGE.h + 60 }), "pin"),
      co.hot(I.hotspot({ x: 450, y: 306, width: 32, height: 30 }), "gate"),
      co.hot(I.hotspot({ x: 508, y: 362, width: 24, height: 36 }), "pull"),
      co.hot(I.hotspot({ x: LX - 28, y: 294, width: 56, height: 60 }), "mos"),
      co.hot(I.hotspot({ x: 684, y: 196, width: 32, height: 34 }), "diode"));
    co.raise();

    // ---- analyzer and toolbar
    const la = I.analyzer({ secs: 120, steps: 6, label: a => Math.round(a) + " ms",
      note: "slowed down; the 20 ms PWM period and the 1 ms fall are made up", lanes: [
        { name: "PIN_LOAD", kind: "out · PWM", key: "pin", cls: "pwm" },
        { name: "I_LOAD", kind: "mA in the load", key: "iMa", type: "ana", max: 300 },
        { name: "I_PIN", kind: "mA in the pin", key: "pMa", type: "ana", max: 300, cls: "bad" },
        { name: "COIL KICK", kind: "|V| across the load", key: "kick", type: "ana", max: 40, cls: "bad" }] });
    const runBtn = I.btn("Start", () => toggleRun());
    const pwmTxt = I.E("span", { class: "cap", text: "100 %" });
    const pwmIn = I.E("input", { class: "rng", type: "range", min: "0", max: "100", step: "5", value: "100", "aria-label": "PWM duty",
      oninput: e => { m.duty = Number(e.target.value) / 100; pwmTxt.textContent = e.target.value + " %"; } });
    let speed = 50, labels = "auto";
    I.frame(box, { scene: s, analyzer: la, bar: [
      ["Circuit", I.cap("Load"), I.seg([["led", "LED"], ["motor", "Motor"], ["heater", "Heater"]], "motor", v => setLoad(v)),
       I.cap("Drive"), I.seg([["direct", "Direct from pin"], ["mosfet", "MOSFET"]], "mosfet", v => setMode(v)),
       I.cap("Flyback diode"), I.seg([[true, "On"], [false, "Off"]], true, v => setDiode(v))],
      ["Firmware", runBtn, I.cap("PWM"), pwmIn, pwmTxt],
      [I.cap("Speed"), I.seg([[5, "1/200×"], [20, "1/50×"], [50, "1/20×"], [200, "1/5×"]], 50, v => { speed = v; }),
       I.cap("Labels"), I.seg([["auto", "Auto"], ["all", "All"], ["off", "Off"]], "auto", v => { labels = v; })]] });

    // ---------------------------------------------------------------- model (ms, A, V)
    const m = { t: 0, running: false, mode: "mosfet", diode: true, load: "motor", duty: 1, pinOn: false, i: 0, iOff: 0,
                kick: 0, peakTw: -1e9, pinI: 0, pinAvg: 0, iAvg: 0, ang: 0, over: false, spike: false, spikeLog: -1e9, peak: 0, peakT: -1e9 };
    const ld = () => LOADS[m.load];
    const supply = () => m.mode === "direct" ? P.logic : ld().vs;
    const log = (txt, quiet) => uart.log(m.t, txt, quiet);   // quiet: no step point
    function setMode(v) { m.mode = v; m.i = 0; log(v === "direct" ? "drive: pin powers the load" : "drive: pin drives the gate"); co.show(v === "direct" ? "pin" : "mos", 4000); }
    function setLoad(v) { m.load = v; m.i = 0; log(`load: ${LOADS[v].name}`); }
    function setDiode(v) { m.diode = v; log(`flyback diode ${v ? "fitted" : "removed"}`); co.show("diode", 4000); }
    function toggleRun() { m.running = !m.running; log(m.running ? `load_run(${Math.round(m.duty * 100)})` : "load_stop()"); }
    /* The firmware sets the duty; the PWM hardware makes the pin high for the on-time of each period. */
    function firmware() { m.pinOn = m.running && m.duty > 0 && (m.duty >= 1 || (m.t % P.pwm) / P.pwm < m.duty); }
    function physics(dt) {
      const L = ld(), dts = dt / 1000, V = supply(), iInf = Math.max(0, V - L.drop) / L.r;
      if (m.pinOn) {
        m.i = iInf + (m.i - iInf) * Math.exp(-dts * L.r / L.l);    // exact step of an R-L circuit
        m.iOff = m.i; m.kick = 0;
      } else if (m.i > 1e-4) {
        if (m.diode) { m.i = Math.max(0, m.i * Math.exp(-dts * L.r / L.l) - P.diode / L.l * dts); m.kick = P.diode; }
        else { const rate = m.iOff / (P.fall / 1000); m.i = Math.max(0, m.i - rate * dts); m.kick = L.l * rate; }
      } else { m.i = 0; m.kick = 0; }
      // step points: the pin's edges, and the current reaching what the resistance allows
      if (m.pinOn !== !!m.pinWas) {
        m.pinWas = m.pinOn;
        I.mark(m.pinOn ? `PWM pin high: the ${m.mode === "mosfet" ? "MOSFET" : "pin"} switches on at ${mA(m.i)} mA`
                       : `PWM pin low at ${mA(m.i)} mA: ` + (m.i < 1e-3 ? "nothing flowing" : m.diode ? "the diode carries the current on" : "nothing carries it, the voltage spikes"));
        m.settled = false;
      }
      if (m.pinOn && !m.settled && Math.abs(m.i - iInf) < 0.02 * iInf) { m.settled = true; I.mark(`current settles at ${mA(m.i)} mA: only the resistance limits it`); }
      m.pinI = m.mode === "direct" && m.pinOn ? m.i : 0;
      m.pinAvg += (m.pinI - m.pinAvg) * Math.min(1, dt / P.tau);
      m.iAvg += (m.i - m.iAvg) * Math.min(1, dt / 3);
      m.ang += dt * m.iAvg * 40;
      const over = m.pinAvg > P.limit;
      if (over && !m.over) { m.over = true; log(`pin asked for ${mA(iInf)} mA, limit ${mA(P.limit)}`); co.show("pin", 5000); }
      else if (!over && m.pinAvg < P.limit * 0.8) m.over = false;
      if (m.kick > 3) {
        if (m.kick > m.peak || m.t - m.peakT > 300) { m.peak = m.kick; m.peakT = m.t; }
        if (!m.spike && m.t - m.spikeLog > 300) {
          m.spikeLog = m.t;
          log(m.mode === "mosfet" ? `turn-off: drain ${(V + m.kick).toFixed(0)} V` : `turn-off: pin at ${(-m.kick).toFixed(0)} V`);
          co.show("diode", 4000);
        }
        m.spike = true;
      } else m.spike = false;
    }
    function sample() { la.push(m.t, { pin: m.pinOn ? 1 : 0, iMa: m.i * 1000, pMa: m.pinI * 1000, kick: m.kick }); }

    function render(now) {
      const L = ld(), mos = m.mode === "mosfet", cur = m.i > 0.002, V = supply();
      const hold = (el, on) => I.hold(el, on, 150);
      // gauge
      const hh = Math.min(1, m.pinAvg / SCALE) * GAUGE.h;
      d.gfill.setAttribute("y", (GBOT - hh).toFixed(1)); d.gfill.setAttribute("height", hh.toFixed(1));
      cls(d.gfill, "gfill" + (m.pinAvg > P.limit ? " bad" : ""));
      d.gVal.textContent = mA(m.pinAvg) + " mA";
      cls(d.gVal, "t b mid" + (m.pinAvg > P.limit ? " bad" : ""));
      // which circuit
      [d.supW, d.drain, d.src, d.gate, d.pull, d.mosG].forEach(e => { e.style.display = mos ? "" : "none"; });
      [d.pinTop, d.retD].forEach(e => { e.style.display = mos ? "none" : ""; });
      d.dioG.style.display = d.diodeW.style.display = m.diode ? "" : "none";
      d.supT.textContent = mos ? `load supply ${L.vs} V` : "";
      // wires
      const flow = hold(d.rail, cur);
      cls(d.rail, "w bus" + (flow && (m.pinOn || !m.diode) ? " on" : ""));
      cls(d.supW, "w bus" + (flow && m.pinOn ? " on" : ""));
      cls(d.pinTop, "w bus" + (hold(d.pinTop, m.pinOn && cur) ? " on" : ""));
      cls(d.loadBot, "w bus" + (flow ? " on" : ""));
      cls(d.diodeW, "w" + (hold(d.diodeW, m.diode && cur && !m.pinOn) ? " on" : ""));
      cls(d.drain, "w bus" + (hold(d.drain, mos && m.pinOn && cur) ? " on" : ""));
      cls(d.src, "w bus" + (hold(d.src, mos && m.pinOn && cur) ? " on" : ""));
      cls(d.retD, "w bus" + (hold(d.retD, !mos && m.pinOn && cur) ? " on" : ""));
      cls(d.gnd, "w bus" + (hold(d.gnd, m.pinOn && cur) ? " on" : ""));
      cls(d.gate, "w" + (hold(d.gate, mos && m.pinOn) ? " on" : ""));
      // loads
      Object.entries(shapes).forEach(([k, g]) => { g.style.display = k === m.load ? "" : "none"; });
      const fr = Math.min(1, m.iAvg / Math.max(1e-6, (L.vs - L.drop) / L.r));
      d.glowLed.setAttribute("opacity", fr.toFixed(2)); d.glowHeat.setAttribute("opacity", (fr * 0.8).toFixed(2));
      d.rot.setAttribute("transform", `rotate(${(m.ang % 360).toFixed(1)} ${LX} 160)`);
      d.loadT.textContent = L.name;
      d.iT.textContent = `${mA(m.iAvg)} mA at ${V} V`;
      d.drainT.textContent = mos ? `drain ${(m.pinOn ? m.i * P.rds : m.i > 0.002 ? V + m.kick : V).toFixed(1)} V` : "";
      const showKick = now - m.peakTw < 900;
      if (m.spike) m.peakTw = now;
      d.kick.textContent = showKick ? (mos ? `drain ${(V + m.peak).toFixed(0)} V!` : `pin ${(-m.peak).toFixed(0)} V!`) : "";
      // firmware
      runBtn.textContent = m.running ? "Stop" : "Start";
      code.set(m.running ? [1] : [4]);
      const k = I.k, v = I.v;
      ram.set([
        `${k("uint8_t ")}duty_pct = ${v(Math.round(m.duty * 100))}`,
        `${k("bool    ")}running  = ${v(m.running ? "true" : "false")}`,
        `${k("bool    ")}pin_high = ${v(m.pinOn ? 1 : 0)}`
      ]);
      uart.render();
      co.update(now, labels);
      la.draw(m.t);
    }
    I.loop({ keep: () => [m], idle: () => !m.running && m.i < 1e-4, tick: P.tick, speed: () => speed, every: 10, maxSteps: 20000,
      step(dt) { m.t += dt; firmware(); physics(dt); }, sample, render });
    setMode("mosfet");
    box._demo = { m, toggleRun, setMode, setLoad, setDiode, setDuty: x => { m.duty = x; }, setSpeed: x => { speed = x; }, setLabels: v => { labels = v; } };
  }

  I.register("load", mount, CSS);
})();
