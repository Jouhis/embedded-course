/* Look inside a drone (inside/drone.html). Load after manifest.js, course.js and inside.js.
 *
 *   <div class="widget drone"></div>
 *
 * Illustrative numbers throughout: the gains, the gust size, the 10 V low-battery threshold, the 4 s landing
 *   ramp and the motor response are picked so the picture reads well. They are not from any real airframe.
 * Scene: a side view with one tilt axis (roll). The frame, motors and IMU tilt together about the IMU.
 * Inputs: the IMU (gyro and accelerometer) over SPI, read on a data-ready interrupt; the RC receiver's
 *   stick (a roll setpoint); a battery voltage on an ADC pin.
 * Outputs: two PWM lines shown (left and right motor; the two others sit behind the frame and mirror them).
 * Firmware, every 10 ms: the IMU sample is read and fused by a complementary filter (98 % gyro, 2 % accel),
 *   a PID turns the error into a motor difference u, and pwm1 = base + u, pwm2 = base - u.
 *   Battery under 10 V switches FLY to LAND, which ramps the base throttle to 0 over 4 s, then OFF.
 * Sensor model: the gyro reads the true roll rate plus a constant 0.8 deg/s bias and a little noise.
 * Physics: roll acceleration = G * u - drag * rate + gust, with G = 400 deg/s² per unit of u, and the motors
 *   follow their command with a 40 ms lag. The gains were picked by simulation: Good settles in about half a
 *   second, Low P is slow, High P keeps oscillating, and No D swings widely.
 * Scene: the solid frame is the true attitude; the dashed one is where the firmware thinks it is (the estimate).
 * The analyzer draws PWM with a 0.2 s period so the duty cycle is visible; a real ESC runs far faster.
 */
(function () {
  "use strict";
  const I = window.Inside, S = I.S, cls = I.cls;
  const CSS = `
  .drone .arm{stroke:var(--muted);stroke-width:3;stroke-linecap:round}
  .drone .body{fill:var(--bg);stroke:var(--fg);stroke-width:1.6}
  .drone .rot{fill:var(--muted)}
  .drone .stk{fill:var(--bg);stroke:var(--muted);stroke-width:1.2}
  .drone .stkd{fill:var(--accent)}
  .drone .ghost{fill:none;stroke:var(--accent);stroke-width:2;stroke-dasharray:6 5}
  .drone .lvl{stroke:var(--rule);stroke-width:1;stroke-dasharray:4 6}
  .drone .dial{fill:none;stroke:var(--rule);stroke-width:1.4}
  .drone .nd{stroke:var(--fg);stroke-width:3;stroke-linecap:round}
  .drone .ne{stroke:var(--accent);stroke-width:2.4;stroke-dasharray:5 4;stroke-linecap:round}
  .drone .ns{stroke:var(--warn);stroke-width:2}
  .drone .gustT{fill:var(--bad);font-family:var(--sans);font-size:11px;font-weight:700;text-anchor:middle}`;

  const W = 1200, H = 640;
  const C = { x: 330, y: 150 }, ARM = 170;                 // the pivot (IMU) and the arm half-length
  const CHIP = { x: 600, y: 120, w: 180, h: 280 };
  const CARD = { x: 840, y: 16, w: 350, h: 608 };
  const SX = CARD.x + 22, SX2 = CARD.x + 208, SW = 120, RX = CARD.x + CARD.w - 20;
  const DT = 0.01, G = 400, DRAG = 0.5, GUST = 150, GUST_S = 0.3, LOW_V = 10, LAND_S = 4, KI = 0.02, UMAX = 0.5, TAU = 0.04;
  const GAINS = { low: [0.03, 0.027], good: [0.16, 0.027], high: [1.2, 0.027], nod: [0.16, 0] };   // [Kp, Kd]
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  /* A point (x, y) turned about the pivot by a degrees (SVG rotate: positive is clockwise on screen). */
  const rot = (x, y, a) => { const r = a * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), dx = x - C.x, dy = y - C.y;
    return [C.x + dx * c - dy * s, C.y + dx * s + dy * c]; };

  function mount(box) {
    const s = S("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "A quadcopter in side view, wired to a microcontroller, and the firmware inside it" });
    const m = { t: 0, ang: 0, rate: 0, gust: 0, gustSign: -1, setpt: 0, est: 0, gyro: 0, acc: 0, integ: 0, u: 0,
                base: 0.5, pwm1: 0.5, pwm2: 0.5, ua: 0, kp: GAINS.good[0], kd: GAINS.good[1], useAcc: true,
                vbat: 12.2, state: "FLY", lastEdge: null, stickAt: -1e9 };
    const dyn = {};
    let speed = 0.5, labels = "auto";
    const motorPos = i => rot(C.x + (i ? ARM : -ARM), C.y + 10, m.ang);

    // ---- layout: the drone at the top, the MCU under it, the RC receiver and battery to the left, a dial on the right
    const CH = { x: 250, y: 300, w: 160, h: 120 };
    const PW1 = 272, SPIX = C.x, PW2 = 388;
    s.append(S("line", { class: "lvl", x1: C.x - ARM - 60, x2: C.x + ARM + 60, y1: C.y, y2: C.y }), S("text", { class: "t s", x: C.x + ARM + 64, y: C.y + 3 }, "level"));
    dyn.spi = S("path", { class: "w bus on" });
    dyn.m1 = S("path", { class: "w" }); dyn.m2 = S("path", { class: "w" });
    dyn.rc = S("path", { class: "w", d: `M170 340 H${CH.x}` });
    dyn.batW = S("path", { class: "w", d: `M170 395 H${CH.x}` });
    s.append(dyn.spi, dyn.m1, dyn.m2, dyn.rc, dyn.batW);

    // ---- the estimate (dashed) and the drone (solid), both turned about the IMU
    const ghost = S("line", { class: "ghost", x1: C.x - ARM, x2: C.x + ARM, y1: C.y, y2: C.y });
    s.append(ghost);
    const drone = S("g");
    drone.append(S("line", { class: "arm", x1: C.x - ARM, x2: C.x + ARM, y1: C.y, y2: C.y }));
    const motors = [0, 1].map(i => {
      const mx = C.x + (i ? ARM : -ARM);
      const rotor = S("ellipse", { class: "rot", cx: mx, cy: C.y - 16, rx: 66, ry: 5 });
      const mb = S("rect", { class: "box", x: mx - 11, y: C.y - 10, width: 22, height: 20, rx: 3 });
      drone.append(rotor, mb, S("text", { class: "t s mid", x: mx, y: C.y + 26 }, i ? "M2 + M4" : "M1 + M3"));
      return { rotor, box: mb };
    });
    drone.append(S("rect", { class: "body", x: C.x - 60, y: C.y - 10, width: 120, height: 20, rx: 5 }));
    drone.append(S("rect", { class: "box", x: C.x - 17, y: C.y - 7, width: 34, height: 14, rx: 2 }), S("text", { class: "t s mid", x: C.x, y: C.y + 3 }, "IMU"));
    s.append(drone);
    dyn.gustT = S("text", { class: "gustT", x: C.x, y: 60 }, "gust!");
    dyn.gustT.style.display = "none";
    s.append(dyn.gustT);

    // ---- the RC receiver and the battery
    s.append(S("rect", { class: "box", x: 40, y: 318, width: 130, height: 44, rx: 5 }), S("text", { class: "t s", x: 50, y: 334 }, "RC receiver"));
    dyn.stk = S("rect", { class: "stk", x: 50, y: 342, width: 90, height: 10, rx: 5 });
    dyn.dot = S("circle", { class: "stkd", cx: 95, cy: 347, r: 5 });
    s.append(dyn.stk, dyn.dot);
    dyn.bat = S("rect", { class: "box", x: 40, y: 376, width: 130, height: 38, rx: 5 });
    dyn.batT = S("text", { class: "t s", x: 50, y: 405 }, "");
    s.append(dyn.bat, dyn.batT, S("text", { class: "t s", x: 50, y: 391 }, "battery (3 cells)"));

    // ---- the MCU
    I.chip(s, { ...CH, name: "MCU", sub: "control loop · 10 ms", labelAt: [CH.x + CH.w / 2 + 14, 358],
      top: [[PW1, "PWM1"], [SPIX, "SPI"], [PW2, "PWM2"]], left: [[340, "RC"], [395, "VBAT"]] });

    // ---- the roll dial: true angle (solid), estimate (dashed), setpoint (tick)
    const DC = { x: 690, y: 330, r: 110 };
    s.append(S("text", { class: "t h", x: DC.x - DC.r, y: 196 }, "ROLL"));
    s.append(S("path", { class: "dial", d: `M${DC.x - DC.r} ${DC.y} A${DC.r} ${DC.r} 0 0 1 ${DC.x + DC.r} ${DC.y}` }));
    [-60, -30, 0, 30, 60].forEach(a => {
      const r = (a - 90) * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r);
      s.append(S("line", { class: "dial", x1: DC.x + c * (DC.r - 8), y1: DC.y + sn * (DC.r - 8), x2: DC.x + c * DC.r, y2: DC.y + sn * DC.r }),
        S("text", { class: "t s mid", x: DC.x + c * (DC.r + 14), y: DC.y + sn * (DC.r + 14) + 3 }, (a > 0 ? "+" : "") + a + "°"));
    });
    dyn.nTrue = S("line", { class: "nd", x1: DC.x, y1: DC.y }); dyn.nEst = S("line", { class: "ne", x1: DC.x, y1: DC.y });
    dyn.nSet = S("line", { class: "ns" });
    s.append(dyn.nSet, dyn.nTrue, dyn.nEst, S("circle", { class: "stkd", cx: DC.x, cy: DC.y, r: 4 }));
    dyn.dl1 = S("text", { class: "t", x: DC.x - DC.r, y: DC.y + 30 }, "");
    dyn.dl2 = S("text", { class: "t acc", x: DC.x - DC.r, y: DC.y + 48 }, "");
    dyn.dl3 = S("text", { class: "t warn", x: DC.x - DC.r, y: DC.y + 66 }, "");
    s.append(dyn.dl1, dyn.dl2, dyn.dl3);
    const needle = (el, a, r0, r1) => { const r = (Math.max(-75, Math.min(75, a)) - 90) * Math.PI / 180;
      el.setAttribute("x1", (DC.x + Math.cos(r) * r0).toFixed(1)); el.setAttribute("y1", (DC.y + Math.sin(r) * r0).toFixed(1));
      el.setAttribute("x2", (DC.x + Math.cos(r) * r1).toFixed(1)); el.setAttribute("y2", (DC.y + Math.sin(r) * r1).toFixed(1)); };

    // ---- firmware card
    I.card(s, { ...CARD });
    I.section(s, { x: SX, x2: RX, y: 46, title: "STATE MACHINE · switch (state)", lessons: [56] });
    const sm = I.stateMachine(s, {
      w: SW, stop: ["LAND"],
      states: { FLY: [SX, 74], LAND: [SX2, 74], OFF: [SX2, 140] },
      paths: { "FLY>LAND": `M${SX + SW} 88 H${SX2 - 2}`, "LAND>OFF": `M${SX2 + 60} 102 V138` },
      labels: [["vbat < 10 V", (SX + SW + SX2) / 2, 79, "mid"], ["throttle 0", SX2 + 66, 124, ""]] });
    s.append(S("text", { class: "t s", x: SX, y: 196 }, "LAND ramps the throttle to 0 over 4 s"));
    I.section(s, { x: SX, x2: RX, y: 226, title: "CONTROL LOOP · PID and fusion", lessons: [115, 114], sep: true });
    const code = I.code(s, { x: SX, y: 248, w: RX - SX + 8, lines: [
      "void imu_irq(void) {          // DRDY",
      "  gyro = spi_read(GYRO_X);",
      "  acc  = spi_read(ACC_X);",
      "  roll = fuse(roll, gyro, acc);",
      "}",
      "void control_tick(void) {     // 10 ms",
      "  u = kp*(setpt - roll) - kd*gyro;",
      "  pwm1 = base + u;  pwm2 = base - u;",
      "}"] });
    I.section(s, { x: SX, x2: RX, y: 404, title: "RAM", lessons: [20], sep: true });
    const ram = I.ram(s, SX, 422, 16);
    I.section(s, { x: SX, x2: RX, y: 562, title: "UART LOG", lessons: [53], sep: true });
    const uart = I.uart(s, { x: SX, y: 584, n: 3, lh: 17, empty: "waiting…" });

    // ---- callouts, in the strip under the scene
    const co = I.callouts(s, [
      ["imu", 250, 8, 156, "IMU over SPI", ["Gyro and accelerometer.", "Its data-ready pin says", "a new sample is ready."], [63, 57], () => rot(C.x, C.y, m.ang)],
      ["fuse", 560, 470, 156, "Sensor fusion", ["Gyro: fast, but drifts.", "Accel: noisy, no drift.", "98 % one, 2 % the other."], [114, 113], [DC.x - DC.r - 8, DC.y + 44]],
      ["pid", 252, 470, 156, "PID loop", ["P pushes back, D damps", "the swing, I removes a", "steady offset."], [115], [CH.x + CH.w / 2, CH.y + CH.h]],
      ["motor", 8, 8, 156, "Motors and PWM", ["Left faster than right", "rolls it right. M3, M4", "mirror M1 and M2."], [59], () => motorPos(0)],
      ["batt", 8, 470, 156, "Battery on the ADC", ["Under 10 V the state", "machine lands: throttle", "down over 4 s."], [58, 56], [105, 414]]]);

    // ---- hover areas (after the parts they sit on)
    drone.append(co.hot(I.hotspot({ x: C.x - ARM - 24, y: C.y - 24, width: 48, height: 48 }), "motor"));
    drone.append(co.hot(I.hotspot({ x: C.x + ARM - 24, y: C.y - 24, width: 48, height: 48 }), "motor"));
    s.append(co.hot(I.hotspot({ x: C.x - 24, y: C.y - 14, width: 48, height: 28 }), "imu"));
    s.append(co.hot(I.hotspot({ x: CH.x, y: CH.y, width: CH.w, height: CH.h }), "pid"));
    s.append(co.hot(I.hotspot({ x: DC.x - DC.r, y: DC.y - DC.r, width: 2 * DC.r, height: DC.r + 70 }), "fuse"));
    s.append(co.hot(I.hotspot({ x: 40, y: 376, width: 130, height: 38 }), "batt"));
    co.raise();

    // ---- analyzer and toolbar
    const la = I.analyzer({ secs: 8, note: "PWM drawn with a 0.2 s period so the duty cycle shows; a real ESC is much faster", lanes: [
      { name: "GYRO_X", kind: "deg/s · ±60", key: "gyro", type: "ana", max: 120 },
      { name: "PWM1", kind: "PWM out · left", key: "pwm1", type: "pwm", period: 0.2, cls: "pwm" },
      { name: "PWM2", kind: "PWM out · right", key: "pwm2", type: "pwm", period: 0.2, cls: "pwm" },
      { name: "ROLL", kind: "estimate · ±30°", key: "roll", type: "ana", max: 60 },
      { name: "VBAT_LOW", kind: "ADC < 10 V", key: "low", cls: "bad" }] });

    function log(txt) { uart.log(m.t, txt); }
    function go(next, why) { if (m.state !== next) { log(`${m.state} → ${next}${why ? "  " + why : ""}`); m.lastEdge = m.state + ">" + next; m.state = next; } }
    function stick(a) {
      if (m.state !== "FLY") { log(`stick ignored: ${m.state} is in control`); return; }
      m.setpt = a; m.stickAt = m.t; co.show("motor", 1500);
      log(`stick: roll setpoint ${a > 0 ? "+" : ""}${a}°`);
    }
    function gust() {
      m.gust = GUST_S; m.gustSign = -m.gustSign; co.show("imu", 2500);
      log(`gust: ${m.gustSign > 0 ? "+" : "−"}${GUST} °/s² for ${GUST_S} s`);
    }
    function toggleAcc() {
      m.useAcc = !m.useAcc;
      log(m.useAcc ? "fusion: accelerometer on" : "fusion: gyro only, no correction");
      co.show("fuse", 4000);
    }
    function sag() { m.vbat = 9.8; log("battery sag: 9.8 V on the ADC"); co.show("batt", 3500); }
    function reset() {
      Object.assign(m, { ang: 0, rate: 0, ua: 0, gust: 0, setpt: 0, est: 0, integ: 0, base: 0.5, vbat: 12.2, stickAt: -1e9, useAcc: true });
      go("FLY", "reset");
    }
    const gainSeg = I.seg([["low", "Low P"], ["good", "Good"], ["high", "High P"], ["nod", "No D"]], "good", g => {
      [m.kp, m.kd] = GAINS[g]; co.show("pid", 3000); log(`gains: Kp ${m.kp}, Kd ${m.kd}`);
    });
    const accelBtn = I.btn("Accelerometer on", toggleAcc);
    const sagBtn = I.btn("Battery sag", sag);
    const resetBtn = I.btn("Reset", reset);
    I.frame(box, { scene: s, analyzer: la, step: false, bar: [   // a 100 Hz control loop: no event worth a Step
      ["Pilot", I.cap("Stick"), I.pill("◀", () => stick(-20), "stick left"), I.pill("●", () => stick(0), "stick centre"), I.pill("▶", () => stick(20), "stick right")],
      ["World", I.btn("Gust", gust), sagBtn],
      ["Firmware", I.cap("PID"), gainSeg, accelBtn, resetBtn],
      [I.cap("Speed"), I.seg([[0.1, "1/10×"], [0.25, "¼×"], [0.5, "½×"], [1, "1×"]], 0.5, v => { speed = v; }),
       I.cap("Labels"), I.seg([["auto", "Auto"], ["all", "All"], ["off", "Off"]], "auto", v => { labels = v; })]] });

    // ---------------------------------------------------------------- firmware and model
    /* The IMU data-ready interrupt: read the gyro and accelerometer over SPI and fuse them. */
    function imuIrq() {
      m.gyro = m.rate + 0.8 + 0.3 * Math.sin(m.t * 37);            // constant bias 0.8 deg/s, a little noise
      m.acc = m.ang + 0.4 * Math.sin(m.t * 23);
      m.est = m.useAcc ? 0.98 * (m.est + m.gyro * DT) + 0.02 * m.acc : m.est + m.gyro * DT;
    }
    /* The firmware: one pass every 10 ms. */
    function firmware() {
      imuIrq();
      if (m.state === "FLY" && m.vbat < LOW_V) { go("LAND", "vbat under 10 V"); co.show("batt", 3500); }
      if (m.state === "LAND") { m.setpt = 0; m.base = Math.max(0, m.base - 0.5 * DT / LAND_S); if (m.base === 0) go("OFF", "motors off"); }
      if (m.state === "OFF") { m.base = 0; m.u = 0; m.pwm1 = 0; m.pwm2 = 0; return; }
      const e = m.setpt - m.est;
      m.integ = clamp(m.integ + e * DT, -10, 10);
      m.u = clamp(m.kp * e + KI * m.integ - m.kd * m.gyro, -UMAX, UMAX);
      m.pwm1 = clamp(m.base + m.u, 0, 1); m.pwm2 = clamp(m.base - m.u, 0, 1);
    }
    /* The drone in the world: torque from the motor difference, drag, and a gust. */
    function physics() {
      if (m.gust > 0) m.gust -= DT;
      const dist = m.gust > 0 ? GUST * m.gustSign : 0;
      m.ua += ((m.pwm1 - m.pwm2) / 2 - m.ua) * DT / TAU;          // the motors lag their command
      const u = m.ua;
      const acc = G * u - DRAG * m.rate + dist;
      m.rate += acc * DT; m.ang += m.rate * DT;
    }
    function sample() {
      la.push(m.t, { gyro: m.gyro + 60, pwm1: m.pwm1, pwm2: m.pwm2, roll: m.est + 30, low: m.vbat < LOW_V ? 1 : 0 });
    }
    function render(now) {
      drone.setAttribute("transform", `rotate(${m.ang.toFixed(2)} ${C.x} ${C.y})`);
      ghost.setAttribute("transform", `rotate(${m.est.toFixed(2)} ${C.x} ${C.y})`);
      const bot = rot(C.x, C.y + 10, m.ang), m1 = motorPos(0), m2 = motorPos(1);
      dyn.spi.setAttribute("d", `M${SPIX} ${CH.y - 10} V${(bot[1] + 2).toFixed(1)}`);
      dyn.m1.setAttribute("d", `M${PW1} ${CH.y - 10} V256 H${C.x - ARM} L${m1[0].toFixed(1)} ${(m1[1] + 12).toFixed(1)}`);
      dyn.m2.setAttribute("d", `M${PW2} ${CH.y - 10} V256 H${C.x + ARM} L${m2[0].toFixed(1)} ${(m2[1] + 12).toFixed(1)}`);
      cls(dyn.m1, "w" + (m.pwm1 > 0.01 ? " on" : "")); cls(dyn.m2, "w" + (m.pwm2 > 0.01 ? " on" : ""));
      needle(dyn.nTrue, m.ang, 0, 96); needle(dyn.nEst, m.est, 0, 104); needle(dyn.nSet, m.setpt, 100, 118);
      dyn.dl1.textContent = `true roll  ${m.ang.toFixed(1)}°`;
      dyn.dl2.textContent = `estimate   ${m.est.toFixed(1)}°  (dashed)`;
      dyn.dl3.textContent = `setpoint   ${m.setpt}°  (stick)`;
      dyn.batT.textContent = "";
      motors.forEach(({ rotor, box: mb }, i) => {
        const pw = i ? m.pwm2 : m.pwm1;
        rotor.style.opacity = (0.12 + 0.5 * pw).toFixed(2);
        cls(mb, "box" + (pw > 0.01 ? " on" : ""));
      });
      dyn.dot.setAttribute("cx", (95 + m.setpt * 1.8).toFixed(1));
      dyn.batT.textContent = `${m.vbat.toFixed(1)} V`;
      const low = m.vbat < LOW_V;
      cls(dyn.bat, "box" + (low ? " on" : ""));
      cls(dyn.batW, "w" + (low ? " on" : ""));
      cls(dyn.rc, "w" + (I.hold(dyn.rc, m.t - m.stickAt < 0.6, 200) ? " on" : ""));
      dyn.gustT.style.display = m.gust > 0 ? "" : "none";
      sagBtn.disabled = m.state !== "FLY";
      const acc = m.useAcc ? "Accelerometer on" : "Accelerometer off";   // here, not in the click: Back can change it
      if (accelBtn.textContent !== acc) accelBtn.textContent = acc;
      sm.set(m.state, m.lastEdge);
      code.set(m.state === "OFF" ? [] : [1, 2, 3, 6, 7]);
      co.update(now, labels);
      const k = I.k, v = I.v;
      ram.set([
        `${k("uint8_t ")}state  = ${v(m.state)}`,
        `${k("int16_t ")}gyro   = ${v(m.gyro.toFixed(1))}  ${k("°/s")}`,
        `${k("float   ")}roll   = ${v(m.est.toFixed(1))}  ${k("°")}`,
        `${k("float   ")}setpt  = ${v(String(m.setpt))}`,
        `${k("float   ")}pid_i  = ${v(m.integ.toFixed(2))}`,
        `${k("uint8_t ")}pwm1   = ${v(Math.round(m.pwm1 * 255))}`,
        `${k("uint8_t ")}pwm2   = ${v(Math.round(m.pwm2 * 255))}`,
        `${k("uint16_t ")}vbat_mV = ${v(Math.round(m.vbat * 1000))}`]);
      uart.render();
      la.draw(m.t);
    }
    function step(dt) { m.t += dt; firmware(); physics(); }
    I.loop({ tick: DT, speed: () => speed, every: 1, step, sample, render });
    box._demo = { m, stick, gust, toggleAcc, sag, reset, setSpeed: v => { speed = v; }, setLabels: v => { labels = v; } };   // for tests
  }

  I.register("drone", mount, CSS);
})();
