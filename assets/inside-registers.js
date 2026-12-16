/* Look inside: registers and the memory map (inside/registers.html). Load after manifest.js, course.js and
 * inside.js.
 *
 *   <div class="widget registers"></div>
 *
 * A concept demo on the RP2040. The address map's regions and the SIO block's GPIO registers are the ones
 * lessons 38, 51 and 52 quote from the RP2040 datasheet (sections 2.2.1 and 2.3.1.7): SIO at 0xD0000000,
 * GPIO_IN +0x004, GPIO_OUT +0x010, GPIO_OUT_SET +0x014, GPIO_OUT_CLR +0x018, GPIO_OUT_XOR +0x01C,
 * GPIO_OE +0x020, one bit per GPIO, 30 GPIOs (bits 30 and 31 unused). The SIO is reached through each
 * core's IOPORT, one cycle per access (lesson 51).
 * Wiring (as in lessons 51 and 52): LEDs on GP2 and GP3, a button on GP14 to ground with the pad's pull-up,
 *   so GP14 reads 1 when released and 0 when pressed.
 * Each C line is shown as the Cortex-M0+ instructions it becomes and the bus accesses they make. The
 *   instruction sequences are written for the demo in the style of compiler output, not copied from a build.
 * "Interrupt inside |=" runs a handler that writes GPIO_OUT_SET between the read and the write of the
 *   read-modify-write, so the final write puts the old bit 3 back (lesson 47 explains why a set/clear
 *   register avoids this).
 * Without volatile the polling loop reads GPIO_IN once and tests the copy for ever, which the as-if rule of
 *   lesson 46 allows because nothing in the loop writes it.
 * Illustrative: the time each step takes on screen (an SIO access really takes one cycle).
 */
(function () {
  "use strict";
  const I = window.Inside, S = I.S, cls = I.cls;
  const CSS = `
  .registers .rg{fill:var(--code-bg);stroke:var(--muted);stroke-width:1}
  .registers .rg.sio{fill:var(--accent-soft);stroke:var(--accent);stroke-width:1.6}
  .registers .zl{stroke:var(--accent);stroke-width:1;stroke-dasharray:3 4;opacity:.6}
  .registers .pnl{fill:none;stroke:var(--accent);stroke-width:1.2;stroke-dasharray:5 4;opacity:.7}
  .registers .cell{fill:var(--bg);stroke:var(--rule);stroke-width:1}
  .registers .cell.ck{cursor:pointer}
  .registers .cell.ck:hover{stroke:var(--accent)}
  .registers .cell.one{fill:var(--accent);stroke:var(--accent)}
  .registers .cell.na{fill:var(--rule);stroke:none;opacity:.4}
  .registers .cell.wo{fill:var(--good);stroke:var(--good)}
  .registers .rowb{fill:none;stroke:none}
  .registers .rowb.r{fill:var(--accent-soft)}
  .registers .rowb.w{fill:var(--good-soft)}
  .registers .led{fill:var(--bg);stroke:var(--muted);stroke-width:1.5}
  .registers .led.on{fill:var(--warn);stroke:var(--warn)}
  .registers .ledg{fill:var(--warn);opacity:0}
  .registers .btn{fill:var(--bg);stroke:var(--muted);stroke-width:1.5;cursor:pointer}
  .registers .btn.down{fill:var(--accent-soft);stroke:var(--accent)}
  .registers .res{fill:none;stroke:var(--muted);stroke-width:1.4}
  .registers .act.on{border-color:var(--bad);color:var(--bad);background:var(--bad-soft)}`;

  const W = 1200, H = 660;
  const SIO = 0xd0000000;
  const REGS = [["GPIO_OE", 0x020, "rw"], ["GPIO_OUT", 0x010, "rw"], ["GPIO_OUT_SET", 0x014, "wo"], ["GPIO_OUT_CLR", 0x018, "wo"],
                ["GPIO_OUT_XOR", 0x01c, "wo"], ["GPIO_IN", 0x004, "ro"]];
  const RY0 = 160, RPITCH = 30, CW = 17, BX = 226;           // first row's y, row pitch, cell pitch, x of bit 31
  const colX = b => BX + (31 - b) * CW;
  const rowY = i => RY0 + i * RPITCH;
  const LED2 = 2, LED3 = 3, BTN = 14;
  const CARD = { x: 872, y: 16, w: 318, h: 628 };
  const SX = CARD.x + 18, RX = CARD.x + CARD.w - 16;
  const hex = v => "0x" + (v >>> 0).toString(16).toUpperCase().padStart(8, "0");
  const h3 = v => "0x" + v.toString(16).toUpperCase().padStart(3, "0");
  const DEFS = [
    "#define SIO 0xD0000000u",
    "#define REG(o) \\",
    "    (*(volatile uint32_t *)(SIO + (o)))",
    "#define GPIO_IN      REG(0x004)",
    "#define GPIO_OUT     REG(0x010)",
    "#define GPIO_OUT_SET REG(0x014) // +CLR,XOR"];

  function mount(box) {
    const s = S("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "The RP2040 address map, the SIO GPIO registers bit by bit, two LEDs and a button" });
    const T = (x, y, c, t) => { const e = S("text", { class: c, x, y }, t); s.append(e); return e; };

    // ---- the address map
    const MAP = [["ROM", 0x00000000], ["XIP flash", 0x10000000], ["SRAM", 0x20000000], ["APB periph", 0x40000000], ["AHB periph", 0x50000000], ["SIO", SIO], ["Cortex PPB", 0xe0000000]];
    T(30, 36, "t h", "RP2040 ADDRESS MAP"); T(850, 36, "t s end", "lesson 38: every box is reached with the same load and store");
    const mw = 820 / MAP.length;
    MAP.forEach(([n, a], i) => {
      const x = 30 + i * mw, sio = a === SIO;
      s.append(S("rect", { class: "rg" + (sio ? " sio" : ""), x, y: 46, width: mw - 6, height: 38, rx: 4 }));
      T(x + (mw - 6) / 2, 62, "t s mid" + (sio ? " acc" : ""), n); T(x + (mw - 6) / 2, 77, "t s mid" + (sio ? " acc" : ""), hex(a));
    });
    const sx = 30 + 5 * mw;
    s.append(S("line", { class: "zl", x1: sx, y1: 84, x2: 24, y2: 112 }), S("line", { class: "zl", x1: sx + mw - 6, y1: 84, x2: 856, y2: 112 }));
    s.append(S("rect", { class: "pnl", x: 24, y: 112, width: 832, height: 230, rx: 6 }));
    T(36, 132, "t h", "SIO · GPIO REGISTERS · one bit per GPIO");
    [31, 29, 14, 3, 2, 0].forEach(b => T(colX(b) + 7, 148, "t s mid" + (b === 14 || b < 4 && b > 1 ? " acc" : ""), String(b)));

    // ---- the register rows: name, address, 32 cells, value
    const rows = REGS.map(([n, off, mode], i) => {
      const y = rowY(i);
      const bg = S("rect", { class: "rowb", x: 28, y: y - 3, width: 824, height: RPITCH - 4, rx: 3 }); s.append(bg);
      T(36, y + 10, "t b", n); T(36, y + 22, "t s", hex(SIO + off) + (mode === "ro" ? " · read only" : mode === "wo" ? " · write only" : ""));
      const cells = [];
      for (let b = 31; b >= 0; b--) {
        const na = b > 29, ck = !na && mode !== "ro";
        const c = S("rect", { class: "cell" + (na ? " na" : ck ? " ck" : ""), x: colX(b), y, width: CW - 3, height: 20, rx: 2 });
        if (ck) c.addEventListener("click", () => clickBit(i, b));
        cells[b] = c; s.append(c);
      }
      const vt = T(780, y + 15, "t", "");
      return { n, off, mode, bg, cells, vt };
    });

    // ---- CPU, the IOPORT and the pins
    s.append(S("rect", { class: "chip", x: 30, y: 384, width: 170, height: 96, rx: 8 }));
    T(115, 404, "t b mid", "Cortex-M0+");
    const cpuR0 = T(44, 428, "t s", "r0 = 0xD0000000 (SIO)"), cpuR1 = T(44, 446, "t s", "r1 = ?"), cpuNow = T(44, 466, "t s acc", "");
    const busW = S("path", { class: "w bus", d: "M200 430 H246 V342" }); s.append(busW);
    T(254, 364, "t s", "IOPORT, one cycle per access");
    const busT = T(254, 380, "t acc", "");
    // pins under their columns
    const pinW = b => S("path", { class: "w", d: b === LED3 ? `M${colX(3) + 7} 342 V370 H640 V404` : b === LED2 ? `M${colX(2) + 7} 342 V370 H790 V404` : `M${colX(14) + 7} 342 V418` });
    const w3 = pinW(3), w2 = pinW(2), w14 = pinW(14); s.append(w3, w2, w14);
    const led = (x, name) => {
      const g1 = S("circle", { class: "ledg", cx: x, cy: 420, r: 26 }), c = S("circle", { class: "led", cx: x, cy: 420, r: 16 });
      s.append(g1, c); T(x, 456, "t b mid", name); T(x, 470, "t s mid", "LED");
      return { c, g1 };
    };
    const L3 = led(640, "GP3"), L2 = led(790, "GP2");
    // the button with the pad's pull-up
    const bx = colX(14) + 7;
    s.append(S("path", { class: "res", d: `M${bx} 404 H${bx - 40} V394 l-6 -3 l12 -6 l-12 -6 l12 -6 l-6 -3 V356` }));
    T(bx - 48, 362, "t s end", "3V3"); T(bx - 52, 390, "t s end", "pull-up");   // 3V3 below the register box edge
    const btn = S("rect", { class: "btn", x: bx - 24, y: 430, width: 48, height: 30, rx: 6 });
    s.append(S("path", { class: "w", d: `M${bx} 418 V430 M${bx} 460 V480 h-10 h20` }), btn);
    T(bx, 449, "t s mid", "press"); T(bx - 30, 452, "t s end", "GP14 button"); T(bx - 30, 466, "t s end", "to ground");
    const inT = T(bx + 30, 422, "t s", "");

    // ---- narration
    T(30, 606, "t h", "WHAT THE CPU JUST DID");      // under the callouts: its lines run wide, and no leader may cross them
    const now1 = T(30, 626, "t", ""), now2 = T(30, 644, "t s", "");

    // ---- firmware card
    I.card(s, { ...CARD });
    I.section(s, { x: SX, x2: RX, y: 40, title: "THE NAMES", lessons: [47, 51] });
    I.code(s, { x: SX, y: 62, w: 296, lh: 14, lines: DEFS });
    I.section(s, { x: SX, x2: RX, y: 162, title: "THE C LINE", sep: true });
    const cline = T(SX, 184, "t", ""), cline2 = T(SX, 200, "t", "");
    I.section(s, { x: SX, x2: RX, y: 230, title: "INSTRUCTIONS", lessons: [32], sep: true });
    const asm = I.code(s, { x: SX, y: 252, w: 296, lh: 15, nums: false, lines: ["", "", "", "", "", ""] });   // rewritten by index
    const asmTxt = [...asm.g.querySelectorAll("text")];
    I.section(s, { x: SX, x2: RX, y: 370, title: "BUS ACCESSES", lessons: [37, 38], sep: true });
    const uart = I.uart(s, { x: SX, y: 392, n: 15, lh: 15, fmt: () => "", empty: "run a line" });

    // ---- callouts
    // Every leader runs through free space: the cards sit in the band under the pins and in the gap left of the
    // button, and the ones that reach into the grid go straight up a gap between two bit columns or right of the
    // values. |= and SET/CLR/XOR share one card: two cards there would need leaders that cross.
    const co = I.callouts(s, [
      ["map", 200, 492, 160, "One address space", ["Flash, RAM and registers", "are all addresses. The", "address picks which."], [38], [246, 430]],
      ["oe", 726, 492, 144, "Output enable", ["Bit n = 1: GPn drives", "GPIO_OUT's level.", "0: the pin is an input."], [51], [850, rowY(0) + 10]],
      ["rmw", 556, 492, 164, "|= or SET, CLR, XOR", ["|= reads the word, ORs", "the bit, writes it back:", "a change between is lost.", "SET, CLR, XOR: one write,", "only the 1 bits change."], [47, 20, 51], [colX(3) + 15.5, rowY(2) + 10]],   // up the gap between the GP3 and GP2 wires
      ["in", 256, 392, 164, "GPIO_IN", ["Reads the pad now. The", "pull-up makes GP14 read 1;", "pressing pulls it to 0."], [52, 16], [colX(14) - 33, 404]],
      ["vol", 30, 492, 160, "volatile", ["Every read of a volatile", "object is a real load.", "Without it the compiler", "may read once."], [46], [115, 480]]]);
    s.append(co.hot(I.hotspot({ x: 30, y: 46, width: 820, height: 38 }), "map"),
      co.hot(I.hotspot({ x: 28, y: rowY(0) - 3, width: 190, height: 26 }), "oe"),
      co.hot(I.hotspot({ x: 28, y: rowY(1) - 3, width: 190, height: 26 }), "rmw"),
      co.hot(I.hotspot({ x: 28, y: rowY(2) - 3, width: 190, height: 86 }), "rmw"),
      co.hot(I.hotspot({ x: 28, y: rowY(5) - 3, width: 190, height: 26 }), "in"));
    btn.addEventListener("pointerdown", e => { e.preventDefault(); m.down = true; });
    addEventListener("pointerup", () => { m.down = false; });
    s.append(btn);
    co.raise();

    // ---- analyzer
    const la = I.analyzer({ secs: 20, title: "Pins", note: "slowed down: an SIO access takes one cycle", lanes: [
      { name: "GP2", kind: "out · LED", key: "p2", cls: "pwm" }, { name: "GP3", kind: "out · LED", key: "p3", cls: "pwm" },
      { name: "GP14", kind: "in · active low", key: "p14" }, { name: "BUS", kind: "SIO access", key: "bus" }] });

    // ---- toolbar
    let speed = 1, labels = "auto";
    const ui = { isr: false, vol: true };
    const isrB = I.btn("Interrupt inside |=", () => { ui.isr = !ui.isr; isrB.classList.toggle("on", ui.isr); I.setting(); });
    const pollB = I.btn("Run the polling loop", () => startPoll());
    const stopB = I.btn("Stop", () => { m.q = []; m.poll = false; m.line = ""; setAsm([]); });
    const run = (label, f) => I.btn(label, f);
    I.frame(box, { scene: s, analyzer: la, bar: [
      ["Run one line of C", run("GPIO_OUT |= 1u << 2", () => doRmw()), run("GPIO_OUT_SET = 1u << 2", () => doOne("SET", 0x014, 1 << 2)),
       run("GPIO_OUT_CLR = 1u << 2", () => doOne("CLR", 0x018, 1 << 2)), run("GPIO_OUT_XOR = 1u << 3", () => doOne("XOR", 0x01c, 1 << 3)), isrB],
      ["Read the button", pollB, I.cap("volatile"), I.seg([[true, "On"], [false, "Off"]], true, v => { ui.vol = v; co.show("vol", 4000); if (m.poll) startPoll(); }), stopB],
      [I.cap("Speed"), I.seg([[0.25, "¼×"], [0.5, "½×"], [1, "1×"], [2, "2×"]], 1, v => { speed = v; }),
       I.cap("Labels"), I.seg([["auto", "Auto"], ["all", "All"], ["off", "Off"]], "auto", v => { labels = v; })]] });

    // ---------------------------------------------------------------- model
    const STEP = 0.7;
    const m = { t: 0, oe: (1 << LED2) | (1 << LED3), out: 0, down: false, r1: null, q: [], wait: 0, line: "", poll: false,
                acc: null, accT: -1, wo: {}, said: ["Click a C line above, or a bit in GPIO_OE or GPIO_OUT.", ""], busT: -9 };
    const inWord = () => { let v = 0; for (let b = 0; b < 30; b++) { const pin = b === BTN ? (m.down ? 0 : 1) : (m.oe >> b & 1) ? (m.out >> b & 1) : 0; v |= pin << b; } return v >>> 0; };
    const say = (a, b) => { if (a !== m.said[0]) I.mark(a); m.said = [a, b || ""]; };   // each new sentence is a step point
    function bus(rw, off, v) {
      m.acc = { rw, i: REGS.findIndex(r => r[1] === off) }; m.accT = performance.now(); m.busT = m.t;
      uart.log(m.t, `${rw === "R" ? "read " : "write"} ${hex(SIO + off)} ${rw === "R" ? "→" : "←"} ${hex(v)}`, true);   // say() makes the point
    }
    function write(off, v) {
      bus("W", off, v);
      if (off === 0x020) m.oe = v & 0x3fffffff;
      else if (off === 0x010) m.out = v & 0x3fffffff;
      else { m.wo[off] = { v, t: performance.now() }; if (off === 0x014) m.out |= v; if (off === 0x018) m.out &= ~v; if (off === 0x01c) m.out ^= v; m.out &= 0x3fffffff; }
    }
    function read(off) { const v = off === 0x004 ? inWord() : off === 0x010 ? m.out : off === 0x020 ? m.oe : 0; bus("R", off, v); return v; }
    let asmLines = [];
    function setAsm(lines) { asmLines = lines; asmTxt.forEach((t, i) => { t.textContent = lines[i] || ""; }); }
    /* Queue a sequence of steps: [asm line to light, action]. */
    function queue(line, lines, steps) { m.q = steps.slice(); m.line = line; m.line2 = ""; setAsm(lines); m.wait = 0.05; m.lit = -1; }
    function doRmw() {
      if (m.poll) { m.poll = false; }
      const lines = ["ldr  r1, [r0, #0x10]  @ read GPIO_OUT", "movs r2, #4", "orrs r1, r2           @ OR in bit 2", "str  r1, [r0, #0x10]  @ write it back"];
      const steps = [
        [0, () => { m.r1 = read(0x010); say(`Read GPIO_OUT into r1: ${hex(m.r1)}.`, "Step 1 of 3. The CPU now works on a copy of the register."); co.show("rmw", 5000); }],
        [1, () => { say("movs r2, #4: the mask 1u << 2.", ""); }]];
      if (ui.isr) steps.push([-1, () => {
        setAsm(["@ interrupt handler", "movs r1, #8", "str  r1, [r0, #0x14]  @ GPIO_OUT_SET", "bx   lr"]);
        m.saved = m.r1; write(0x014, 1 << 3);
        say("An interrupt arrives between the read and the write. Its handler sets GP3 with GPIO_OUT_SET.", "GP3 lights. The handler returns, and the interrupted code carries on with its old copy in r1.");
      }], [-1, () => { setAsm(lines); m.r1 = m.saved; say("Back in the interrupted code: r1 still holds the value read before the handler ran.", ""); }]);
      steps.push(
        [2, () => { m.r1 = (m.r1 | 4) >>> 0; say(`orrs r1, r2: r1 = ${hex(m.r1)}.`, ui.isr ? "Bit 3 is 0 in this copy, because it was read before the handler set it." : ""); }],
        [3, () => { const lost = ui.isr && !(m.r1 & 8); write(0x010, m.r1);
          say(`Write r1 back to GPIO_OUT: GP2 is on.`, lost ? "And GP3 went off again: the write put back the old bit 3. The handler's change is lost." : "Three steps for one bit. GPIO_OUT_SET does it in one write."); }]);
      queue("GPIO_OUT |= 1u << 2;", lines, steps);
    }
    function doOne(name, off, mask) {
      if (m.poll) m.poll = false;
      const lines = [`movs r1, #${mask}`, `str  r1, [r0, #${h3(off)}]  @ GPIO_OUT_${name}`];
      queue(`GPIO_OUT_${name} = 1u << ${Math.log2(mask)};`, lines, [
        [0, () => { m.r1 = mask; say(`movs r1, #${mask}: the mask, bit ${Math.log2(mask)}.`, "No read of the register is needed."); }],
        [1, () => { write(off, mask); co.show("rmw", 5000);
          say(`One write of ${hex(mask)} to GPIO_OUT_${name}: bit ${Math.log2(mask)} of GPIO_OUT is ${name === "SET" ? "set" : name === "CLR" ? "cleared" : "flipped"}.`, "The other bits are untouched, even if an interrupt changed them a moment ago."); }]]);
    }
    /* The polling loop: wait for the press, flip GP2, wait for the release. */
    function startPoll() {
      m.poll = true; m.q = []; m.line = "while (GPIO_IN & (1u << 14)) { }"; m.line2 = "GPIO_OUT_XOR = 1u << 2;";
      m.pollPc = 0; m.copy = null; m.wait = 0.05; m.waitRel = false;
      setAsm(ui.vol
        ? ["wait: ldr r1, [r0, #0x004] @ GPIO_IN", "      tst r1, r2         @ bit 14", "      bne wait           @ still 1: released", "      movs r1, #4", "      str r1, [r0, #0x01C] @ XOR"]
        : ["      ldr r1, [r0, #0x004] @ read ONCE", "wait: tst r1, r2", "      bne wait          @ tests the old copy", "      movs r1, #4", "      str r1, [r0, #0x01C] @ XOR"]);
      say(ui.vol ? "The loop reads GPIO_IN on every pass. Press the GP14 button." : "Without volatile the compiler read GPIO_IN once, before the loop. Press the button.",
          ui.vol ? "" : "The loop now tests a copy in r1 that never changes, so no press can end it.");
    }
    function pollStep() {
      const pc = m.pollPc;
      if (ui.vol) {
        if (pc === 0) { m.r1 = read(0x004); m.pollPc = 1; }
        else if (pc === 1) { m.z = !(m.r1 >> BTN & 1); m.pollPc = 2; }
        else if (pc === 2) {
          const released = !m.z;
          if (m.waitRel) { if (released) { m.waitRel = false; say("Released: the loop waits for the next press.", ""); } m.pollPc = 0; }
          else if (released) m.pollPc = 0;
          else { m.pollPc = 3; say("GP14 read 0: pressed. The loop ends.", ""); }
        }
        else if (pc === 3) { m.r1 = 4; m.pollPc = 4; }
        else if (pc === 4) { write(0x01c, 4); say("GPIO_OUT_XOR flips GP2. Now wait for the release, then the next press.", ""); m.waitRel = true; m.pollPc = 0; }
        m.lit = m.waitRel && pc !== 4 ? Math.min(pc, 2) : pc;
      } else {
        if (pc === 0) { m.r1 = read(0x004); m.pollPc = 1; m.lit = 0; }
        else { m.lit = pc; m.pollPc = pc === 1 ? 2 : 1;
          if (m.down) say("The button is pressed and GP14 reads 0 at the pad, but the loop never reads GPIO_IN again.", "Look at the bus log: no more reads. Turn volatile On and the loop sees the press."); }
      }
    }
    function clickBit(i, b) {
      const r = rows[i], mask = 1 << b;
      if (r.mode === "rw") { const v = (r.off === 0x020 ? m.oe : m.out) ^ mask; write(r.off, v >>> 0);
        say(`You wrote ${hex(v)} to ${r.n}: bit ${b} is now ${v >> b & 1}.`, r.off === 0x010 && !(m.oe >> b & 1) && b < 30 ? `GPIO_OE bit ${b} is 0, so GP${b} does not drive the level.` : ""); co.show(r.off === 0x020 ? "oe" : "rmw", 4000); }
      else { write(r.off, mask >>> 0); say(`You wrote ${hex(mask)} to ${r.n}: only bit ${b} of GPIO_OUT changes.`, ""); co.show("rmw", 4000); }
    }
    function tick(dt) {
      m.t += dt;
      m.wait -= dt;
      if (m.wait > 0) return;
      if (m.q.length) { const [ln, f] = m.q.shift(); m.lit = ln; f(); m.wait = STEP; if (!m.q.length) m.doneT = m.t; }
      else if (m.poll) { pollStep(); m.wait = STEP * 0.6; }
      else m.lit = -1;
    }
    function sample() {
      const iw = inWord();
      la.push(m.t, { p2: iw >> 2 & 1, p3: iw >> 3 & 1, p14: iw >> 14 & 1, bus: m.t - m.busT < 0.25 ? 1 : 0 });
    }
    function render(now) {
      const iw = inWord(), vals = { 0x020: m.oe, 0x010: m.out, 0x004: iw };
      rows.forEach((r, i) => {
        const wo = r.mode === "wo", rec = m.wo[r.off], fresh = rec && now - rec.t < 1800;
        const v = wo ? (fresh ? rec.v : 0) : vals[r.off];
        for (let b = 0; b < 30; b++) cls(r.cells[b], "cell" + (r.mode !== "ro" ? " ck" : "") + ((v >> b & 1) ? (wo ? " wo" : " one") : ""));
        r.vt.textContent = wo ? (fresh ? hex(rec.v) : "—") : hex(v);
        const acc = m.acc && m.acc.i === i && now - m.accT < 600;
        cls(r.bg, "rowb" + (acc ? (m.acc.rw === "R" ? " r" : " w") : ""));
      });
      const on2 = iw >> 2 & 1, on3 = iw >> 3 & 1;
      cls(L2.c, "led" + (on2 ? " on" : "")); L2.g1.style.opacity = on2 ? .3 : 0;
      cls(L3.c, "led" + (on3 ? " on" : "")); L3.g1.style.opacity = on3 ? .3 : 0;
      cls(w2, "w" + (on2 ? " on" : "")); cls(w3, "w" + (on3 ? " on" : "")); cls(w14, "w" + ((iw >> 14 & 1) ? " on" : ""));
      cls(btn, "btn" + (m.down ? " down" : ""));
      inT.textContent = `reads ${iw >> 14 & 1}`;
      const busOn = now - m.accT < 600;
      cls(busW, "w bus" + (busOn ? " on" : ""));
      busT.textContent = busOn && m.acc ? (m.acc.rw === "R" ? "read" : "write") + " " + REGS[m.acc.i][0] : "";
      cpuR1.textContent = "r1 = " + (m.r1 === null ? "?" : hex(m.r1));
      cpuNow.textContent = m.q.length || m.poll ? "running" : "idle";
      cline.textContent = m.line; cline2.textContent = m.line2 || "";
      asm.set(m.lit >= 0 ? [m.lit] : []);
      now1.textContent = m.said[0]; now2.textContent = m.said[1];
      uart.render();
      co.update(now, labels);
      la.draw(m.t);
    }
    // A Step runs to the next lit line (or to idle), for up to one line's time.
    I.loop({ keep: () => [m], vars: { get: () => ({ asmLines }), set: v => setAsm(v.asmLines) },   // for Back
             tick: 0.02, speed: () => speed, every: 2, step: tick, idle: () => !m.q.length && !m.poll, sample, render });
    box._demo = { m, ui, rmw: doRmw, one: doOne, poll: startPoll, press: v => { m.down = v; }, inWord,
                  setIsr: v => { ui.isr = v; isrB.classList.toggle("on", v); }, setVol: v => { ui.vol = v; },
                  setSpeed: v => { speed = v; }, setLabels: v => { labels = v; } };
  }

  I.register("registers", mount, CSS);
})();
