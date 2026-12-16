/* Look inside ADC sampling (inside/adc.html), a concept page. Load after manifest.js, course.js and inside.js.
 *
 *   <div class="widget adc"></div>
 *
 * No product is drawn: one analog pin, one ADC block, and the samples it takes. Lesson links: 58 (ADC),
 * 109 (Nyquist and aliasing), 53 (UART logging), 20 (variables).
 * Illustrative values, not a real part: Vref 3.3 V; a sine of 1.2 V amplitude around 1.65 V; a slow sensor
 *   that drifts over 10 s; noise of ±0.3 V per sample; sample rates 4, 8 and 16 a second; 4, 8 and 12 bits;
 *   averages of 1, 4 and 16 samples.
 * Conversion: successive approximation, as lesson 58 describes the RP2040's ADC: one bit at a time from the
 *   most significant down, comparing the held input with a trial level. The code is Vin / Vref × (2^N − 1),
 *   rounded down. "Watch one conversion" stops the signal (the sample is held anyway) and steps the bits.
 * Firmware: a timer interrupt samples the pin every 1/fs, stores the code,
 *   converts it back to millivolts, and averages the last N results (a moving mean at the sample rate).
 * Aliasing: a sine above half the sample rate (fs/2, the Nyquist frequency) gives samples that lie on a
 *   slower wave, at |f − fs × round(f / fs)|. The plot and the log show that wave.
 * The plot holds the held code between samples (a staircase), so the staircase is what the converter
 *   reports, and the dashed line is the true input the pin carried.
 * Time is in seconds.
 */
(function () {
  "use strict";
  const I = window.Inside, S = I.S, cls = I.cls;
  const CSS = `
  .adc .frame{fill:none;stroke:var(--rule);stroke-width:1.2;stroke-dasharray:5 4}
  .adc .ref{stroke:var(--muted);stroke-width:1;stroke-dasharray:3 4;opacity:.6}
  .adc .ana{fill:none;stroke:var(--muted);stroke-width:1.4;stroke-dasharray:5 4}
  .adc .stair{fill:none;stroke:var(--accent);stroke-width:2.2;stroke-linejoin:miter}
  .adc .dots{fill:var(--fg)}
  .adc .avgl{fill:none;stroke:var(--good);stroke-width:2.4}
  .adc .sg{fill:var(--bg);stroke:var(--muted);stroke-width:1}
  .adc .sin{stroke:var(--fg);stroke-width:2;stroke-dasharray:4 3}
  .adc .str{stroke:var(--accent);stroke-width:2.4}
  .adc .sband{fill:var(--accent-soft)}
  .adc .dim{opacity:.35;pointer-events:none}`;

  const W = 1200, H = 640, VREF = 3.3, WIN = 3;
  const X0 = 240, X1 = 780, Y0 = 580, PH = 160;            // plot: x from now − WIN to now, y from 0 V to Vref
  const CHIP = { x: 450, y: 56, w: 236, h: 250 };
  const CARD = { x: 840, y: 16, w: 350, h: 608 };
  const SX = CARD.x + 22, SX2 = CARD.x + 208, RX = CARD.x + CARD.w - 20;
  const P = { tick: 0.01 };

  const X = (now, t) => X1 - (now - t) / WIN * (X1 - X0);
  const Y = v => Y0 - Math.max(0, Math.min(VREF, v)) / VREF * PH;
  const srcAt = (src, f, t) => src === "sine" ? 1.65 + 1.2 * Math.sin(2 * Math.PI * f * t) : 1.65 + 0.9 * Math.sin(2 * Math.PI * 0.1 * t);
  const noiseAt = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return ((x - Math.floor(x)) - 0.5) * 0.6; };   // ±0.3 V, fixed per sample
  const aliasOf = (f, fs) => f > fs / 2 ? Math.abs(f - fs * Math.round(f / fs)) : f;
  const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };

  function mount(box) {
    const st = { src: "sine", f: 3, fs: 8, bits: 8, navg: 1, speed: 1, labels: "auto" };
    const s = S("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "An analog input sampled by an ADC, its codes, and the firmware that averages them" });
    const dyn = {};
    const clipId = "adc-clip-" + Math.random().toString(36).slice(2, 8);
    const defs = S("defs"), cp = S("clipPath", { id: clipId });
    cp.append(S("rect", { x: X0, y: 412, width: X1 - X0, height: 176 })); defs.append(cp); s.append(defs);

    // ---- source and its wire into the pin
    dyn.srcBox = S("rect", { class: "box", x: 190, y: 60, width: 190, height: 100, rx: 8 });
    dyn.srcName = S("text", { class: "t b", x: 206, y: 104 });
    dyn.srcSub = S("text", { class: "t s", x: 206, y: 122 });
    s.append(dyn.srcBox, S("text", { class: "t h", x: 206, y: 82 }, "SOURCE"), dyn.srcName, dyn.srcSub,
             S("text", { class: "t s", x: 206, y: 140 }, "range 0 to Vref"));
    dyn.wireIn = S("path", { class: "w", d: "M380 120 H440" }); s.append(dyn.wireIn);
    // ---- Vref and the chip
    s.append(S("rect", { class: "box", x: 524, y: 10, width: 88, height: 24, rx: 4 }), S("text", { class: "t s mid", x: 568, y: 26 }, "Vref 3.3 V"));
    s.append(S("path", { class: "w", d: "M568 34 V46" }));
    I.chip(s, { ...CHIP, name: "ADC", sub: "successive approximation", labelAt: [604, 80], right: [[140, "CODE"]] });
    s.append(S("line", { class: "pin", x1: 440, x2: 450, y1: 120, y2: 120 }), S("line", { class: "pin", x1: 568, x2: 568, y1: 46, y2: 56 }),
      S("text", { class: "t s", x: 398, y: 112 }, "ADC0"));
    dyn.codeW = S("path", { class: "w bus", d: "M696 140 H838" }); s.append(dyn.codeW);
    // the successive-approximation register: a gauge (held input, trial level, the band still possible) and text
    const SG = { x: 466, y: 104, w: 22, h: 180 };
    const gy = v => SG.y + SG.h - Math.max(0, Math.min(VREF, v)) / VREF * SG.h;
    s.append(S("rect", { class: "sg", x: SG.x, y: SG.y, width: SG.w, height: SG.h, rx: 2 }));
    dyn.band = S("rect", { class: "sband", x: SG.x + 1, width: SG.w - 2 });
    dyn.sin = S("line", { class: "sin", x1: SG.x - 5, x2: SG.x + SG.w + 5 });
    dyn.str = S("line", { class: "str", x1: SG.x - 5, x2: SG.x + SG.w + 5 });
    s.append(dyn.band, dyn.sin, dyn.str);
    const sarT = [0, 1, 2, 3, 4, 5, 6].map(i => { const t = S("text", { class: "t s", x: 500, y: 110 + i * 17, "xml:space": "preserve" }); s.append(t); return t; });

    // ---- the waveform: the input, the samples, the held code and the average
    s.append(S("rect", { class: "frame", x: 190, y: 360, width: 610, height: 240, rx: 8 }));
    s.append(S("text", { class: "t h", x: 206, y: 380 }, "WAVEFORM · LAST 3 s"));
    s.append(S("text", { class: "t s", x: 206, y: 395 }, "dashed: input   dots: samples   steps: held code   green: average"));
    s.append(S("line", { class: "ref", x1: X0, x2: X1, y1: Y(VREF), y2: Y(VREF) }), S("text", { class: "t s", x: 204, y: Y(VREF) + 3 }, "Vref"));
    s.append(S("text", { class: "t s", x: 204, y: Y0 + 3 }, "0 V"), S("text", { class: "t s", x: X0, y: 596 }, "−3 s"), S("text", { class: "t s end", x: X1, y: 596 }, "now"));
    const plot = S("g", { "clip-path": `url(#${clipId})` });
    dyn.ana = S("path", { class: "ana" }); dyn.stair = S("path", { class: "stair" });
    dyn.avgl = S("path", { class: "avgl" }); dyn.dots = S("path", { class: "dots" });
    plot.append(dyn.ana, dyn.stair, dyn.avgl, dyn.dots); s.append(plot);

    // ---- firmware card
    I.card(s, { ...CARD, from: CHIP });
    I.section(s, { x: SX, x2: RX, y: 46, title: "SAMPLE ISR · every 1/fs", lessons: [58] });
    const code = I.code(s, { x: SX, y: 74, w: 316, lh: 16, lines: [
      "void sample_isr(void) {",
      "  code = adc_read();       // 0 .. 2^N-1",
      "  mv   = code * VREF_MV / FULL;",
      "  win[head] = mv;  head = (head + 1) & 15;",
      "  avg  = sum(last navg) / navg;",
      "}"] });
    I.section(s, { x: SX, x2: RX, y: 196, title: "RAM", lessons: [20], sep: true });
    const ram = I.ram(s, SX, 220, 19);
    I.section(s, { x: SX, x2: RX, y: 352, title: "SAMPLING", lessons: [113, 58], sep: true });
    const sg = [0, 1, 2, 3].map(i => { const t = S("text", { class: "t", x: SX, y: 376 + i * 18, "xml:space": "preserve" }); s.append(t); return t; });
    I.section(s, { x: SX, x2: RX, y: 458, title: "UART LOG", lessons: [53], sep: true });
    const uart = I.uart(s, { x: SX, y: 480, n: 6, lh: 17, empty: "waiting for the first sample…" });

    // ---- callouts and hover areas
    const firstAvg = () => { const h = m.hist.find(h => h.t >= m.t - WIN); return h ? [X(m.t, h.t), Y(h.avg)] : [X0, Y(1.65)]; };   // the oldest point of the green line
    const lastPoint = () => { const h = m.hist[m.hist.length - 1]; return h ? [X(m.t, h.t), Y(h.vin)] : [X1, Y(1.65)]; };
    const co = I.callouts(s, [
      ["src", 8, 60, 170, "Analog input", ["A voltage from 0 to Vref.", "A sensor, a pot or a sine", "from a generator."], [58], [200, 70]],
      ["conv", 8, 200, 170, "Hold, then convert", ["The input is held still while", "the ADC finds the code one", "bit at a time, top bit first."], [58], [SG.x, 200]],
      ["avg", 8, 360, 170, "Averaging", ["Mean of the last N codes.", "It helps while noise is above", "one step. A wrong Vref is not", "noise, so it stays."], [58], firstAvg],
      ["alias", 660, 280, 170, "Aliasing", ["Above half the sample rate", "the dots form a slower wave.", "No filter can undo it."], [113], lastPoint]]);
    s.append(co.hot(I.hotspot({ x: 190, y: 60, width: 190, height: 100 }), "src"),
             co.hot(I.hotspot({ x: CHIP.x, y: CHIP.y, width: CHIP.w, height: CHIP.h }), "conv"));
    co.raise();

    // ---- analyzer and toolbar
    const la = I.analyzer({ secs: WIN, note: "the same samples, in time order", label: a => a.toFixed(1) + " s", lanes: [
      { name: "ADC_IN", kind: "analog · 0 to Vref", key: "vin", type: "ana", max: VREF },
      { name: "SAMPLE", kind: "in · timer", key: "smp" },
      { name: "CODE", kind: "N bits, as a fraction", key: "frac", type: "ana", max: 1 }] });
    function changed(what) {
      m.nextS = Math.min(m.nextS, m.t + 1 / st.fs);
      if (what === "settings") {
        log(`${st.fs}/s, ${st.bits}-bit, averaging ${st.navg}`);
        if (st.src === "sine" && st.f > st.fs / 2) log(`${st.f} Hz is above Nyquist ${st.fs / 2} Hz: seen as ${aliasOf(st.f, st.fs)} Hz`);
      }
      co.show("conv", 4000);
      if (st.src === "sine" && st.f > st.fs / 2) co.show("alias", 6000);
      if (st.navg > 1) co.show("avg", 4000);
      if (what === "source") co.show("src", 4000);
    }
    const sineSeg = I.seg([[1, "1 Hz"], [3, "3 Hz"], [5, "5 Hz"], [7, "7 Hz"], [11, "11 Hz"]], st.f, v => { st.f = v; changed("settings"); });
    const watchB = I.btn("Watch one conversion", () => { m.watch = true; co.show("conv", 6000); });
    I.frame(box, { scene: s, analyzer: la, bar: [
      ["Input", I.cap("Source"), I.seg([["slow", "Slow sensor"], ["sine", "Sine"], ["noisy", "Sensor + noise"]], st.src, v => { st.src = v; changed("source"); }),
       I.cap("Sine"), sineSeg],
      ["ADC", I.cap("Rate"), I.seg([[4, "4/s"], [8, "8/s"], [16, "16/s"]], st.fs, v => { st.fs = v; changed("settings"); }),
       I.cap("Bits"), I.seg([[4, "4"], [8, "8"], [12, "12"]], st.bits, v => { st.bits = v; changed("settings"); }),
       I.cap("Average"), I.seg([[1, "1"], [4, "4"], [16, "16"]], st.navg, v => { st.navg = v; changed("settings"); })],
      ["Look closer", watchB],
      [I.cap("Speed"), I.seg([[0.25, "¼×"], [0.5, "½×"], [1, "1×"], [2, "2×"]], 1, v => { st.speed = v; }),
       I.cap("Labels"), I.seg([["auto", "Auto"], ["all", "All"], ["off", "Off"]], "auto", v => { st.labels = v; })]] });

    // ---------------------------------------------------------------- model
    const m = { watch: false, frozen: false, sar: null, sarStep: 0, sarT: 0, t: 0, nextS: 0, idx: 0, win: new Array(16).fill(0), head: 0, hist: [], code: 0, mv: 0, avgMv: 0, avgV: 0,
                smpT: -9, prevSec: 0 };
    const log = (txt, quiet) => uart.log(m.t, txt, quiet);   // quiet: no step point
    /* The sample interrupt: read the pin, store the code, average the last N. */
    function sampleIsr(ts) {
      const i = m.idx++, full = (1 << st.bits) - 1;
      const vin = Math.max(0, Math.min(VREF, srcAt(st.src, st.f, ts) + (st.src === "noisy" ? noiseAt(i) : 0)));
      // successive approximation: one bit at a time, top bit first
      const steps = []; let code = 0;
      for (let b = st.bits - 1; b >= 0; b--) {
        const trial = code | (1 << b), level = trial / full * VREF, keep = vin >= level;
        if (keep) code = trial;
        steps.push({ b, trial, level, keep, code, lo: code / full * VREF, hi: Math.min(VREF, (code + (1 << b)) / full * VREF) });
      }
      m.sar = { vin, steps, code, bits: st.bits };
      if (m.watch) { m.watch = false; m.sarStep = 0; m.sarT = performance.now(); m.frozen = true; log(`watching: Vin held at ${vin.toFixed(3)} V`); }
      else m.sarStep = steps.length;
      const v = code / full * VREF;
      m.win[m.head] = v; m.head = (m.head + 1) & 15;
      const n = Math.min(st.navg, m.idx);
      let sum = 0; for (let k = 1; k <= n; k++) sum += m.win[(m.head - k + 16) & 15];
      m.avgV = sum / n;
      m.code = code; m.mv = Math.round(v * 1000); m.avgMv = Math.round(m.avgV * 1000);
      m.smpT = m.t;
      m.hist.push({ t: ts, vin, v, avg: m.avgV });
      I.mark(`sample ${m.idx}: Vin ${vin.toFixed(2)} V → code ${code} = ${m.mv} mV` + (st.navg > 1 ? `, average ${m.avgMv} mV` : ""));
      while (m.hist.length && m.hist[0].t < m.t - WIN - 0.3) m.hist.shift();
    }
    function step(dt) {
      if (m.frozen) return;                       // the input is held while the bits are decided
      m.t += dt;
      while (m.t >= m.nextS) { sampleIsr(m.nextS); m.nextS += 1 / st.fs; }
      if (Math.floor(m.t / 1.3) !== m.prevSec && m.idx) { m.prevSec = Math.floor(m.t / 1.3); log(`avg ${m.avgMv} mV, last ${m.mv} mV`, true); }   // quiet: the samples are the steps
    }
    function sample() {
      la.push(m.t, { vin: Math.max(0, Math.min(VREF, srcAt(st.src, st.f, m.t))), smp: m.t - m.smpT < 0.04 ? 1 : 0,
                     frac: m.code / ((1 << st.bits) - 1) });
    }

    // ---------------------------------------------------------------- drawing
    function render(now) {
      const sine = st.src === "sine", nyq = st.fs / 2, fa = aliasOf(st.f, st.fs), aliased = sine && st.f > nyq;
      setText(dyn.srcName, st.src === "slow" ? "Slow sensor" : sine ? `Sine, ${st.f} Hz` : "Sensor + noise");
      setText(dyn.srcSub, st.src === "slow" ? "drifts over 10 s" : sine ? "±1.2 V around 1.65 V" : "noise ±0.3 V per sample");
      const sampling = I.hold(dyn.codeW, m.t - m.smpT < 0.02, 150);
      cls(dyn.wireIn, "w" + (sampling ? " on" : ""));
      cls(dyn.codeW, "w bus" + (sampling ? " on" : ""));
      code.set(sampling ? [1, 2, 3] : []);

      // the conversion: in watch mode a bit every 0.8 s of wall time, else the finished result
      if (m.frozen && now - m.sarT > 800) {
        m.sarT = now; m.sarStep++;
        if (m.sarStep > m.sar.steps.length) { m.frozen = false; log(`conversion done: code ${m.sar.code}`); }
      }
      const sar = m.sar;
      if (sar) {
        const n = Math.min(m.sarStep, sar.steps.length), cur = sar.steps[n - 1], next = m.frozen ? sar.steps[n] : null;
        const lo = cur ? cur.lo : 0, hi = cur ? cur.hi : VREF;
        dyn.band.setAttribute("y", gy(hi).toFixed(1)); dyn.band.setAttribute("height", Math.max(1, gy(lo) - gy(hi)).toFixed(1));
        const yi = gy(sar.vin).toFixed(1); dyn.sin.setAttribute("y1", yi); dyn.sin.setAttribute("y2", yi);
        const shown = next || cur, ty = gy(shown ? shown.level : 0).toFixed(1);
        dyn.str.setAttribute("y1", ty); dyn.str.setAttribute("y2", ty);
        const bitsStr = (code, upto) => { let t = ""; for (let b = sar.bits - 1; b >= 0; b--) t += b >= upto ? (code >> b & 1) : "·"; return t; };
        setText(sarT[0], `held Vin ${sar.vin.toFixed(3)} V`);
        if (next) {
          setText(sarT[1], `try bit ${next.b}`);
          setText(sarT[2], `trial  ${bitsStr(next.trial, next.b)}`);
          setText(sarT[3], `level  ${next.level.toFixed(3)} V`);
          setText(sarT[4], `Vin ${next.keep ? "≥" : "<"} level: bit = ${next.keep ? 1 : 0}`);
          setText(sarT[5], `step ${n + 1} of ${sar.bits}`);
          setText(sarT[6], "time is stopped: held");
        } else {
          setText(sarT[1], `code   ${bitsStr(sar.code, 0)}`);
          setText(sarT[2], `     = ${sar.code} of ${(1 << sar.bits) - 1}`);
          setText(sarT[3], `${sar.bits} comparisons,`);
          setText(sarT[4], "one per bit, top first");
          setText(sarT[5], m.frozen ? "done" : ""); setText(sarT[6], "");
        }
        cls(sarT[4], "t s" + (next ? " acc" : ""));
      }
      sineSeg.classList.toggle("dim", st.src !== "sine");

      // waveform
      let d = "";
      for (let j = 0; j <= 160; j++) { const t = m.t - WIN + WIN * j / 160; d += (j ? "L" : "M") + X(m.t, t).toFixed(1) + " " + Y(srcAt(st.src, st.f, t)).toFixed(1); }
      dyn.ana.setAttribute("d", d);
      const hs = m.hist.filter(h => h.t >= m.t - WIN - 1 / st.fs);
      let stair = "";
      hs.forEach((h, i) => { const x = X(m.t, h.t).toFixed(1), y = Y(h.v).toFixed(1); stair += i ? ` H${x} V${y}` : `M${x} ${y}`; });
      if (hs.length) stair += ` H${X1}`;
      dyn.stair.setAttribute("d", stair);
      let dots = "", avg = "", k = 0;
      hs.forEach(h => {
        if (h.t < m.t - WIN) return;
        const x = X(m.t, h.t), y = Y(h.vin);
        dots += `M${(x - 2.6).toFixed(1)} ${y.toFixed(1)} a2.6 2.6 0 1 0 5.2 0 a2.6 2.6 0 1 0 -5.2 0`;
        avg += (k++ ? " L" : "M") + x.toFixed(1) + " " + Y(h.avg).toFixed(1);
      });
      dyn.dots.setAttribute("d", dots); dyn.avgl.setAttribute("d", avg);

      // firmware card
      const k2 = I.k, v = I.v;
      ram.set([
        `${k2("uint16_t ")}code    = ${I.bits(m.code, st.bits)}`,
        `${k2("uint16_t ")}mv      = ${v(m.mv)}`,
        `${k2("uint16_t ")}avg_mv  = ${v(m.avgMv)}`,
        `${k2("uint8_t  ")}bits    = ${v(st.bits)}   ${k2("navg")} ${v(st.navg)}`,
        `${k2("uint32_t ")}samples = ${v(m.idx)}`]);
      setText(sg[0], `sine in     ${sine ? st.f + " Hz" : "not a sine"}`);
      setText(sg[1], `sample rate ${st.fs} /s`);
      setText(sg[2], `Nyquist     ${nyq} Hz  (fs/2)`);
      setText(sg[3], `seen as     ${sine ? fa + " Hz" : "–"}${aliased ? "  ALIASED" : ""}`);
      cls(sg[3], aliased ? "t bad" : "t");
      uart.render();

      // controls and callouts
      cls(dyn.srcBox, "box" + (sampling ? " on" : ""));
      co.update(now, st.labels);
      la.draw(m.t);
    }
    I.loop({ keep: () => [m], tick: P.tick, speed: () => st.speed, every: 2, step, sample, render });
    box._demo = { m, st, changed, setLabels: v => { st.labels = v; } };   // for tests
  }

  I.register("adc", mount, CSS);
})();
