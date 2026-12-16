/* Look inside serial buses (inside/buses.html). Load after manifest.js, course.js and inside.js.
 *
 *   <div class="widget buses"></div>
 *
 * The same byte (0x4B by default) sent three ways between a microcontroller and a peripheral:
 *   UART: 2 wires (TX, RX), no clock. 8N1: a low start bit, 8 data bits LSB first, a high stop bit (lesson 53).
 *   I2C: 2 open-drain wires (SCL, SDA) with pull-ups. START, 7-bit address + R/W, ACK, data, ACK, STOP (lesson 61).
 *   SPI: 4 wires (SCK, MOSI, MISO, CS). CS low, 8 clocks, MSB first, the device samples MOSI on the rising edge (lesson 63).
 * Time is sim seconds. Slow motion: one UART bit, or one I2C/SPI clock half-period, is 0.1 s at 1x. Real 9600 baud
 *   is 104 µs a bit, I2C at 100 kbit/s is 5 µs a half-period, and SPI clocks run at MHz.
 * The peripheral answers only to address 0x50 (illustrative). The UART receiver is simulated: it samples the
 *   transmitter's waveform at its own bit centres, so a baud mismatch gives a wrong byte from the model.
 * Lane levels and wire levels come from the same segments, so the analyzer and the scene always agree.
 */
(function () {
  "use strict";
  const I = window.Inside, S = I.S, E = I.E, cls = I.cls;
  const CSS = `
  .buses .pu{stroke:var(--muted);stroke-width:1.2}
  .buses .rail{stroke:var(--warn);stroke-width:1.6}
  .buses .res{fill:var(--code-bg);stroke:var(--muted);stroke-width:1.2}
  .buses .bit{fill:var(--accent)}
  .buses .bit.s{fill:var(--good)}
  .buses .bitv{fill:var(--accent);font-size:11px} .buses .bitv.s{fill:var(--good)}
  .buses .fc{fill:var(--bg);stroke:var(--rule);stroke-width:1}
  .buses .fc.done{fill:var(--accent-soft);stroke:var(--accent)}
  .buses .fc.cur{fill:var(--accent);stroke:var(--accent)}
  .buses .fc.ack{fill:var(--good-soft);stroke:var(--good)}
  .buses .fc.bad{fill:var(--bad-soft);stroke:var(--bad)}
  .buses .fct{font-family:var(--mono);font-size:9px;fill:var(--muted);text-anchor:middle}
  .buses .fcv{font-family:var(--mono);font-size:12px;font-weight:700;fill:var(--fg);text-anchor:middle}
  .buses .fc.cur + .fcv, .buses .cur .fcv{fill:var(--bg)}
  .buses .sr{fill:var(--bg);stroke:var(--muted);stroke-width:1}
  .buses .sr.on{fill:var(--accent-soft);stroke:var(--accent)}
  .buses .decode{font-family:var(--mono);font-size:.8rem;line-height:1.5;padding:.55rem .9rem;border-top:1px solid var(--rule);min-height:3.2em}`;

  const W = 1200, H = 640;
  const CARD = { x: 840, y: 16, w: 350, h: 608 };
  const SX = CARD.x + 22, RX = CARD.x + CARD.w - 20;
  const PEER = { x: 30, y: 180, w: 190, h: 270 }, MCU = { x: 590, y: 180, w: 190, h: 270 };
  const X0 = PEER.x + PEER.w + 10, X1 = MCU.x - 10;          // wire ends: 210 and 590
  const SLOT = [250, 290, 330, 370];                          // wire heights
  const RAIL_T = 130, RAIL_B = 470;
  const B = 0.1, DEV = 0x50;                                  // one bit (seconds at 1x); the device's address

  const META = {
    uart: { n: 2, mcu: ["TX", "RX"], per: ["RX", "TX"], peer: "UART partner",
            lanes: [["TX", "MCU → partner · idle high"], ["RX", "partner → MCU · idle high"]],
            note: "1× = 0.1 s a bit (real 9600 baud: 104 µs) · the clock stops between bytes" },
    i2c: { n: 2, mcu: ["SCL", "SDA"], per: ["SCL", "SDA"], peer: "sensor, address 0x50",
           lanes: [["SCL", "clock from the MCU"], ["SDA", "open-drain · pulled up"]],
           note: "1× = 0.1 s a half-period (real 100 kbit/s: 5 µs) · stops between bytes" },
    spi: { n: 4, mcu: ["CS", "SCK", "MOSI", "MISO"], per: ["CS", "SCK", "MOSI", "MISO"], peer: "SPI device",
           lanes: [["CS", "active low"], ["SCK", "clock from the MCU"], ["MOSI", "MCU → device"], ["MISO", "device → MCU"]],
           note: "1× = 0.1 s a half-period (real SPI runs at MHz) · stops between bytes" } };
  const IDLE = { uart: [1, 1], i2c: [1, 1], spi: [1, 0, 0, 0] };
  const DRIVEN = { uart: [0], i2c: [0, 1], spi: [0, 1, 2, 3] };
  const BUSNAME = { uart: "UART", i2c: "I2C", spi: "SPI" };
  const FRAME = {
    uart: ["start bit · 8 data bits, LSB first · stop bit", "8N1: ten bit periods for each byte"],
    i2c: ["START · address + R/W · ACK · data · ACK · STOP", "a device answers only to its own address"],
    spi: ["CS low · 8 clocks, MSB first · CS high", "one CS wire for each device on the bus"] };
  const CODE = {
    uart: ["uart_init(uart0, 9600);", "uart_putc(uart0, byte);"],
    i2c: ["i2c_init(i2c0, 100 * 1000);", "i2c_write_blocking(i2c0, ADDR, &byte, 1, 0);"],
    spi: ["spi_init(spi0, 1000 * 1000);", "spi_write_blocking(spi0, &byte, 1);"] };

  const hex = v => "0x" + (v & 255).toString(16).toUpperCase().padStart(2, "0");
  const bin = v => { let s = ""; for (let i = 7; i >= 0; i--) s += (v >> i) & 1; return s; };
  /* Lay segments out in time (seconds from the start of the transfer). */
  const timeline = segs => { let t = 0; for (const g of segs) { g.t0 = t; t += g.d; g.t1 = t; } return t; };
  const segAt = (segs, r) => { for (const g of segs) if (r >= g.t0 && r < g.t1) return g; return segs[segs.length - 1]; };

  /* UART: idle, start, 8 data bits LSB first, stop. The receiver samples at its own bit centres. */
  function uartFrame(byte, rxBaud) {
    const segs = [{ d: B, lv: [1, 1], note: "idle: the line is high", f: -1 }, { d: B, lv: [0, 1], note: "start bit: the line goes low", dots: { 0: "m" }, f: 0 }];
    for (let i = 0; i < 8; i++) { const b = byte >> i & 1; segs.push({ d: B, lv: [b, 1], note: `data bit ${i} = ${b}`, dots: { 0: "m" }, f: i + 1 }); }
    segs.push({ d: B, lv: [1, 1], note: "stop bit: the line returns high", dots: { 0: "m" }, f: 9 }, { d: B, lv: [1, 1], note: "idle", f: -1 });
    const fields = [["START", 0]].concat([0, 1, 2, 3, 4, 5, 6, 7].map(i => ["D" + i, byte >> i & 1, "d"]), [["STOP", 1]]);
    const total = timeline(segs);
    const rxBit = B * 9600 / rxBaud, T0 = B;                  // the receiver starts on the start-bit edge
    let got = 0, stopOk = true;
    for (let k = 0; k < 10; k++) {
      const lvl = segAt(segs, T0 + (k + 0.5) * rxBit).lv[0];
      if (k >= 1 && k <= 8) got |= lvl << (k - 1);
      if (k === 9) stopOk = lvl === 1;
    }
    const wire = bin(byte).split("").reverse().join(" ");
    const txt = got === byte && stopOk
      ? `UART 8N1, LSB first: ${wire}. The receiver read ${hex(got)}.`
      : `The receiver read ${hex(got)}, garbage${stopOk ? "" : " with a framing error"}: its baud rate is not the sender's.`;
    const rx = [0, 1, 2, 3, 4, 5, 6, 7].map(i => got >> i & 1);
    return { segs, total, txt, fields, rx, rxName: "receiver's shift register (D0 first)", short: got === byte && stopOk ? hex(got) + " ok" : hex(got) + " garbage" };
  }

  /* I2C: each bit is two segments, SCL low (SDA changes) then SCL high (SDA holds). */
  function i2cFrame(addr, byte) {
    const segs = [];
    let f = -1;
    const add = (lv, note, dots) => segs.push({ d: B, lv, note, dots: dots || {}, f });
    const bit = (b, note) => { add([0, b], note, { 1: "m" }); add([1, b], note, { 1: "m" }); };
    const ack = (ok, yes, no) => {
      add([0, ok ? 0 : 1], ok ? "ACK slot: the device pulls SDA low" : "NACK slot: nobody pulls SDA low");
      add([1, ok ? 0 : 1], ok ? yes : no, ok ? { 1: "s" } : {});
    };
    const a = (addr << 1) & 0xFE;                              // 7-bit address, R/W = 0 (write)
    const match = addr === DEV;
    const fields = [["S", ""]].concat([6, 5, 4, 3, 2, 1, 0].map(i => ["A" + i, addr >> i & 1]), [["W", 0], [match ? "ACK" : "NACK", match ? 0 : 1, match ? "ack" : "bad"]]);
    if (match) fields.push(...[7, 6, 5, 4, 3, 2, 1, 0].map(i => ["D" + i, byte >> i & 1, "d"]), ["ACK", 0, "ack"]);
    fields.push(["P", ""]);
    const stop = () => { f = fields.length - 1; add([0, 0], "SCL low: the master ends the transfer"); add([1, 0], "SCL high"); add([1, 1], "STOP: SDA rises while SCL is high"); };
    add([1, 1], "idle: both lines high, held up by the pull-ups");
    f = 0; add([1, 0], "START: SDA falls while SCL is high");
    add([0, 0], "SCL low: the master may change SDA");
    for (let i = 7; i >= 0; i--) { f = 8 - i; bit(a >> i & 1, i ? `address bit ${i - 1} = ${a >> i & 1}` : "R/W bit = 0, write"); }
    f = 9; ack(match, `ACK: device ${hex(DEV)} heard its address`, `NACK: no device answers ${hex(addr)}`);
    if (!match) {
      stop();
      const total = timeline(segs);
      return { segs, total, fields, txt: `START, address ${hex(addr)} + W, NACK, STOP. No data was sent.`, short: "NACK" };
    }
    for (let i = 7; i >= 0; i--) { f = 17 - i; bit(byte >> i & 1, `data bit ${i} = ${byte >> i & 1}`); }
    f = 18; ack(true, "ACK: the device took the byte", "");
    stop();
    const total = timeline(segs);
    return { segs, total, fields, txt: `START, address ${hex(addr)} + W, ACK, data ${hex(byte)}, ACK, STOP.`, short: hex(byte) + " ACK" };
  }

  /* SPI: CS low, then each bit set up while SCK is low and sampled on the rising edge (CPOL 0, CPHA 0). */
  function spiFrame(byte) {
    const segs = [{ d: B, lv: [1, 0, 0, 0], note: "CS high: the device is not selected", f: -1 },
                  { d: B, lv: [0, 0, 0, 0], note: "CS low: the device is selected", f: 0 }];
    for (let i = 7; i >= 0; i--) {
      const b = byte >> i & 1;
      segs.push({ d: B, lv: [0, 0, b, 0], note: `SCK low: MOSI bit ${i} = ${b} is set up`, dots: { 2: "m" }, f: 8 - i });
      segs.push({ d: B, lv: [0, 1, b, 0], note: `SCK rises: the device samples MOSI = ${b}`, dots: { 2: "m", 3: "s" }, f: 8 - i });
    }
    segs.push({ d: B, lv: [1, 0, 0, 0], note: "CS high: transfer done", f: 9 });
    const total = timeline(segs);
    const fields = [["CS↓", ""]].concat([7, 6, 5, 4, 3, 2, 1, 0].map(i => ["D" + i, byte >> i & 1, "d"]), [["CS↑", ""]]);
    return { segs, total, fields, txt: `CS low, 8 clocks, MSB first: ${bin(byte)} = ${hex(byte)}. The device sent 0x00 back on MISO.`, short: hex(byte) + " sent" };
  }

  function mount(box) {
    const s = S("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "A microcontroller and a peripheral joined by the wires of one serial bus, with bits moving along them" });
    const m = { t: 0, at: 0, byte: 0x4B, addr: DEV, rxBaud: 9600, bus: "uart", f: null };   // f: the field on the wire, for step points
    let tx = null, speed = 1, labels = "auto", applied = null;
    const decodeEl = E("div", { class: "decode" });

    // ---- chips
    s.append(S("rect", { class: "chip", x: PEER.x, y: PEER.y, width: PEER.w, height: PEER.h, rx: 8 }));
    s.append(S("rect", { class: "chip", x: MCU.x, y: MCU.y, width: MCU.w, height: MCU.h, rx: 8 }));
    s.append(S("text", { class: "t b mid", x: PEER.x + PEER.w / 2, y: PEER.y + 28 }, "PERIPHERAL"));
    const perSub = S("text", { class: "t s mid", x: PEER.x + PEER.w / 2, y: PEER.y + 44 }, "");
    s.append(perSub);
    s.append(S("text", { class: "t b mid", x: MCU.x + MCU.w / 2, y: MCU.y + 28 }, "MCU"));
    s.append(S("text", { class: "t s mid", x: MCU.x + MCU.w / 2, y: MCU.y + 44 }, "the firmware"));

    // ---- wires, one slot per line; the pins and labels go with the slot
    const slotG = [], wires = [], perPins = [], mcuPins = [];
    for (let i = 0; i < 4; i++) {
      const y = SLOT[i], g = S("g");
      const w = S("path", { class: "w bus", d: `M${X0} ${y} H${X1}` });
      wires.push(w);
      const pl = S("line", { class: "pin", x1: PEER.x + PEER.w, x2: PEER.x + PEER.w + 10, y1: y, y2: y });
      const pt = S("text", { class: "t s end", x: PEER.x + PEER.w - 8, y: y + 3 });
      const ml = S("line", { class: "pin", x1: MCU.x - 10, x2: MCU.x, y1: y, y2: y });
      const mt = S("text", { class: "t s", x: MCU.x + 8, y: y + 3 });
      perPins.push(pt); mcuPins.push(mt);
      g.append(w, pl, pt, ml, mt);
      slotG.push(g); s.append(g);
    }

    // ---- I2C pull-ups: SCL to the top rail, SDA to the bottom rail (no stub crosses another wire)
    const pu = S("g");
    pu.append(S("line", { class: "rail", x1: 250, x2: 550, y1: RAIL_T, y2: RAIL_T }), S("line", { class: "rail", x1: 250, x2: 550, y1: RAIL_B, y2: RAIL_B }));
    pu.append(S("text", { class: "t s", x: 556, y: RAIL_T + 3 }, "V+"), S("text", { class: "t s", x: 556, y: RAIL_B + 3 }, "V+"));
    pu.append(S("line", { class: "pu", x1: 300, x2: 300, y1: RAIL_T, y2: 172 }), S("rect", { class: "res", x: 294, y: 172, width: 12, height: 36, rx: 2 }),
              S("line", { class: "pu", x1: 300, x2: 300, y1: 208, y2: SLOT[0] }));
    pu.append(S("line", { class: "pu", x1: 340, x2: 340, y1: SLOT[1], y2: 380 }), S("rect", { class: "res", x: 334, y: 380, width: 12, height: 36, rx: 2 }),
              S("line", { class: "pu", x1: 340, x2: 340, y1: 416, y2: RAIL_B }));
    s.append(pu);

    // ---- moving bits: one dot per wire, sent from the MCU (m) or answered by the peripheral (s)
    const dots = [0, 1, 2, 3].map(() => { const c = S("circle", { class: "bit", r: 5, style: "display:none" }); s.append(c); return c; });
    // each dot carries the level it puts on its wire, so the bit can be read as it travels
    const tags = [0, 1, 2, 3].map(() => { const t = S("text", { class: "t b mid halo bitv", style: "display:none" }); s.append(t); return t; });
    const noteTxt = S("text", { class: "t mid", x: 405, y: 498 }, "");
    s.append(noteTxt);
    // the frame, field by field, and a shift register in each chip
    s.append(S("text", { class: "t h", x: 30, y: 526 }, "ON THE WIRE, FIELD BY FIELD"));
    const strip = S("g"); s.append(strip);
    const srG = S("g"); s.append(srG);
    const srCells = side => [0, 1, 2, 3, 4, 5, 6, 7].map(i => {
      const x = (side ? MCU.x : PEER.x) + 14 + i * 20, y = 418;
      const r = S("rect", { class: "sr", x, y, width: 18, height: 22, rx: 2 }), t = S("text", { class: "t mid", x: x + 9, y: y + 16 }, "");
      srG.append(r, t); return { r, t };
    });
    const srPeer = srCells(0), srMcu = srCells(1);
    const srLabP = S("text", { class: "t s", x: PEER.x + 14, y: 410 }, ""), srLabM = S("text", { class: "t s", x: MCU.x + 14, y: 410 }, "TX shift register");
    srG.append(srLabP, srLabM);

    // ---- firmware card
    I.card(s, { ...CARD, from: MCU });
    I.section(s, { x: SX, x2: RX, y: 46, title: "SDK CALLS", lessons: [53, 61, 63] });
    const codes = {};
    for (const b of ["uart", "i2c", "spi"]) codes[b] = I.code(s, { x: SX, y: 88, w: 306, lh: 18, lines: CODE[b] });
    I.section(s, { x: SX, x2: RX, y: 170, title: "RAM", lessons: [20], sep: true });
    const ram = I.ram(s, SX, 196);
    I.section(s, { x: SX, x2: RX, y: 340, title: "WIRES PER BUS", sep: true });
    const rows = [["uart", "UART   2 wires   TX, RX · no clock"], ["i2c", "I2C    2 wires   SDA, SCL · shared"], ["spi", "SPI    4 wires   SCK, MOSI, MISO, CS"]]
      .map(([b, t], i) => { const x = S("text", { class: "t", x: SX, y: 364 + i * 18 }, t); x.dataset.bus = b; s.append(x); return x; });
    I.section(s, { x: SX, x2: RX, y: 440, title: "FRAME", sep: true });
    const frameTxt = [S("text", { class: "t s", x: SX, y: 466 }), S("text", { class: "t s", x: SX, y: 486 })];
    s.append(...frameTxt);

    // ---- callouts and hover areas
    const co = I.callouts(s, [
      ["wires", 250, 20, 300, "Wires", ["UART: 2 wires, TX and RX, no clock.", "I2C: 2 wires, SDA and SCL, shared by", "every device. SPI: 4 wires, and one CS", "wire per device."], [53, 61, 63], () => [400, SLOT[0]]],
      ["pullup", 8, 40, 225, "Pull-up resistors", ["I2C lines are open-drain: a device", "can only pull a wire low. The", "resistor lets it go high again."], [16, 61], () => [294, 190]]]);
    s.append(co.hot(I.hotspot({ x: 200, y: 236, width: 400, height: 150 }), "wires"));
    co.use("pullup", false);                              // UART first: no pull-ups yet
    pu.append(co.hot(I.hotspot({ x: 292, y: 166, width: 16, height: 44 }), "pullup"), co.hot(I.hotspot({ x: 332, y: 372, width: 16, height: 52 }), "pullup"));
    co.raise();

    // ---- toolbar, analyzers
    const las = {};
    const WIN = { uart: 1.5, i2c: 5, spi: 2.4 };
    for (const b of ["uart", "i2c", "spi"]) las[b] = I.analyzer({ secs: WIN[b], note: META[b].note, lanes: META[b].lanes.map(([name, kind], i) => ({ name, kind, key: "w" + i })) });
    const sendBtn = I.btn("Send the byte", () => send());
    const valTxt = E("span", { class: "cap", text: "" });
    const minus = I.pill("−", () => setByte(m.byte - 1), "one less");
    const plus = I.pill("+", () => setByte(m.byte + 1), "one more");
    const rnd = I.btn("Random", () => setByte(Math.floor(Math.random() * 256)));
    const busSeg = I.seg([["uart", "UART"], ["i2c", "I2C"], ["spi", "SPI"]], "uart", v => setBus(v));
    const baudSeg = I.seg([[9600, "9600 · match"], [10400, "10400 · +8%"], [8600, "8600 · −10%"]], 9600, v => { m.rxBaud = v; });
    const addrSeg = I.seg([[0x50, "0x50 · device"], [0x51, "0x51 · wrong"]], 0x50, v => { m.addr = v; });
    const uartCtl = E("span", { class: "capg" }, [I.cap("RX baud"), baudSeg]);
    const i2cCtl = E("span", { class: "capg" }, [I.cap("Address"), addrSeg]);
    i2cCtl.style.display = "none";
    I.frame(box, { scene: s, analyzer: las.uart, bar: [
      ["Byte", minus, valTxt, plus, rnd, sendBtn],
      ["Bus", busSeg, uartCtl, i2cCtl],
      [I.cap("Speed"), I.seg([[0.25, "¼×"], [0.5, "½×"], [1, "1×"], [2.5, "2.5×"]], 1, v => { speed = v; }),
       I.cap("Labels"), I.seg([["auto", "Auto"], ["all", "All"], ["off", "Off"]], "auto", v => { labels = v; })]] });
    box.append(...las.i2c.els, ...las.spi.els, decodeEl);

    // ---------------------------------------------------------------- model
    function setByte(v) { m.byte = ((v % 256) + 256) % 256; }
    function setBus(v) {
      m.bus = v; tx = null;
      uartCtl.style.display = v === "uart" ? "" : "none";
      i2cCtl.style.display = v === "i2c" ? "" : "none";
      co.show("wires", 4000);
      if (v === "i2c") co.show("pullup", 6000);
      co.use("pullup", v === "i2c");                       // only I2C has pull-ups to point at
    }
    function send() {
      const f = m.bus === "uart" ? uartFrame(m.byte, m.rxBaud) : m.bus === "i2c" ? i2cFrame(m.addr, m.byte) : spiFrame(m.byte);
      tx = { t0: m.t, dur: f.total, segs: f.segs, txt: f.txt, short: f.short, fields: f.fields, rx: f.rx, bus: m.bus, byte: m.byte };
      stripKey = ""; m.f = null;
    }
    /* Step points: each field as it starts on the wire (a bit, the address, an ACK), then the frame done. */
    function fieldPoint() {
      if (!tx) return;
      const r = m.t - tx.t0;
      if (r < tx.dur) { const seg = segAt(tx.segs, r); if (seg.f >= 0 && seg.f !== m.f) { m.f = seg.f; I.mark(seg.note); } }
      else if (m.f !== "done") { m.f = "done"; I.mark("frame done: " + tx.txt); }
    }
    /* What the wires carry at sim time m.t: the segment of the running transfer, or the idle levels. */
    function nowState() {
      if (tx && m.t - tx.t0 < tx.dur) { const seg = segAt(tx.segs, m.t - tx.t0); return { active: true, seg, lv: seg.lv }; }
      return { active: false, seg: null, lv: IDLE[m.bus] };
    }
    function applyBus() {
      applied = m.bus;
      const M = META[m.bus];
      for (let i = 0; i < 4; i++) {
        slotG[i].style.display = i < M.n ? "" : "none";
        perPins[i].textContent = M.per[i] || ""; mcuPins[i].textContent = M.mcu[i] || "";
      }
      perSub.textContent = M.peer;
      pu.style.display = m.bus === "i2c" ? "" : "none";
      for (const b of Object.keys(codes)) codes[b].g.style.display = b === m.bus ? "" : "none";
      for (const b of Object.keys(las)) las[b].els.forEach(e => { e.style.display = b === m.bus ? "" : "none"; });
      frameTxt.forEach((t, i) => { t.textContent = FRAME[m.bus][i]; });
      rows.forEach(r => cls(r, r.dataset.bus === m.bus ? "t acc" : "t"));
    }
    function sample() {
      const st = nowState(), sig = {};
      for (let i = 0; i < 4; i++) sig["w" + i] = st.lv[i];
      las[m.bus].push(m.at, sig);
    }
    let stripKey = "";
    /* The frame strip: one cell per field; past fields filled, the current one lit. And the two shift registers. */
    function drawStrip(st) {
      const fields = tx && tx.bus === m.bus ? tx.fields : null;
      const cur = st.active ? st.seg.f : tx && tx.bus === m.bus && !st.active ? 999 : -2;
      const key = m.bus + "|" + (fields ? fields.length : 0) + "|" + cur;
      if (key !== stripKey) {
        stripKey = key; strip.textContent = "";
        if (!fields) { strip.append(S("text", { class: "t s", x: 30, y: 552 }, "press Send the byte")); }
        else {
          const cw = Math.min(56, 790 / fields.length);
          fields.forEach(([lab, val, kind], i) => {
            const x = 30 + i * cw, done = i < cur, now2 = i === cur;
            const c = now2 ? "fc cur" : done ? "fc " + (kind === "ack" ? "ack" : kind === "bad" ? "bad" : "done") : "fc";
            const g = S("g", { class: now2 ? "cur" : "" });
            g.append(S("rect", { class: c, x: x + 1, y: 534, width: cw - 3, height: 40, rx: 3 }),
              S("text", { class: "fct", x: x + cw / 2, y: 547 }, lab), S("text", { class: "fcv", x: x + cw / 2, y: 566 }, done || now2 ? String(val) : ""));
            strip.append(g);
          });
        }
        // shift registers: data bits leave the sender and arrive at the receiver in wire order
        const dIdx = fields ? fields.map((f, i) => f[2] === "d" ? i : -1).filter(i => i >= 0) : [];
        const order = fields ? dIdx.map(i => fields[i]) : [];
        const sent = dIdx.filter(i => i < cur).length;
        srLabP.textContent = m.bus === "uart" ? "RX shift register" : "receive shift register";
        for (let k = 0; k < 8; k++) {
          const f = order[k];
          const has = f && k >= sent;                         // still in the sender
          srMcu[k].t.textContent = f ? (has ? String(f[1]) : "") : "";
          cls(srMcu[k].r, "sr" + (has && k === sent && st.active ? " on" : ""));
          const got = f && k < sent, rv = tx && tx.rx ? tx.rx[k] : f && f[1];
          srPeer[k].t.textContent = got ? String(rv) : "";
          cls(srPeer[k].r, "sr" + (got ? " on" : ""));
        }
      }
    }
    function render(now) {
      if (applied !== m.bus) applyBus();
      drawStrip(nowState());
      const st = nowState(), n = META[m.bus].n, rel = tx ? m.t - tx.t0 : 0;
      for (let i = 0; i < n; i++) cls(wires[i], "w bus" + (st.active && DRIVEN[m.bus].includes(i) ? " on" : ""));
      for (let i = 0; i < 4; i++) {
        const dir = st.active && st.seg.dots ? st.seg.dots[i] : undefined;
        if (!dir) { dots[i].style.display = tags[i].style.display = "none"; continue; }
        const f = Math.max(0, Math.min(1, (rel - st.seg.t0) / (st.seg.t1 - st.seg.t0)));
        const x = dir === "m" ? X1 - f * (X1 - X0) : X0 + f * (X1 - X0);
        dots[i].style.display = "";
        dots[i].setAttribute("cx", x.toFixed(1)); dots[i].setAttribute("cy", SLOT[i]);
        cls(dots[i], "bit" + (dir === "s" ? " s" : ""));
        const v = String(st.seg.lv[i]);
        tags[i].style.display = "";
        if (tags[i].textContent !== v) tags[i].textContent = v;
        tags[i].setAttribute("x", x.toFixed(1)); tags[i].setAttribute("y", SLOT[i] - 10);
        cls(tags[i], "t b mid halo bitv" + (dir === "s" ? " s" : ""));
      }
      const note = st.active ? st.seg.note : "idle · press Send the byte";
      if (noteTxt.textContent !== note) noteTxt.textContent = note;
      const dec = st.active ? "sending…" : tx ? tx.txt : "no transfer yet";
      if (decodeEl.textContent !== dec) decodeEl.textContent = dec;
      codes[m.bus].set(st.active ? [1] : []);
      const k = I.k, v = I.v, vt = hex(m.byte) + "  " + bin(m.byte);
      if (valTxt.textContent !== vt) valTxt.textContent = vt;
      ram.set([
        `${k("uint8_t ")}byte  = ${v(hex(m.byte))}`,
        `${k("uint8_t ")}bits  = ${I.bits(m.byte, 8)}`,
        `${k("uint8_t ")}addr  = ${v(hex(m.addr))}`,
        `${k("int     ")}bus   = ${v(BUSNAME[m.bus])}  ${k("wires")} ${v(n)}`,
        `${k("int     ")}state = ${v(st.active ? "SENDING" : "IDLE")}`,
        `${k("int     ")}last  = ${v(tx && !st.active ? tx.short : "–")}`]);
      sendBtn.disabled = st.active;
      co.update(now, labels);
      las[m.bus].draw(m.at);
    }
    /* The analyzer's clock runs only during a transfer and a moment after it, so a finished frame stays on screen. */
    I.loop({ keep: () => [m], idle: () => !tx || m.f === "done", vars: { get: () => ({ tx, applied }), set: v => { ({ tx, applied } = v); stripKey = ""; } },   // for Back
             tick: 0.005, speed: () => speed, every: 2, step(dt) { m.t += dt; if (tx && m.t - tx.t0 < tx.dur + 0.25) m.at += dt; fieldPoint(); }, sample, render });
    box._demo = { m, send, setBus, setByte, setLabels: v => { labels = v; }, setSpeed: v => { speed = v; } };   // for tests
  }

  I.register("buses", mount, CSS);
})();
