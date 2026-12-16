/* From reset to main (inside/reset.html). Load after manifest.js, course.js and inside.js.
 *
 *   <div class="widget reset"></div>
 *
 * A concept demo: the STM32F103 build of projects/0042-startup-code, stepped one instruction at a time from
 * reset to main(). Everything that names an address or a value comes from that build (blink.elf: the
 * disassembly of Reset_Handler, the symbol table and the section headers), which lesson 42 quotes:
 *   vector table at 0x08000000: word 0 = 0x20005000 (_estack), word 1 = 0x080002F1 (Reset_Handler, bit 0 set
 *     for Thumb), NMI and HardFault = 0x08000339 (Default_Handler, an infinite loop);
 *   .init_array at 0x080004D8 = 0x08000175, .fini_array at 0x080004DC = 0x0800014D;
 *   _sidata = 0x080004E0 holding 0x0000CAFE (g_copied) and 0x007A1200 (SystemCoreClock = 8000000);
 *   .data 0x20000000 .. 0x20000008, .bss 0x20000008 .. 0x20000028 (completed.1, object.0, g_cleared at 0x20000024);
 *   Reset_Handler calls SystemInit, copies .data, zeroes .bss, calls __libc_init_array and main (lesson 42).
 *   main() calls SystemCoreClockUpdate() and uart_init() and prints the lines of build/sim/last-run.txt.
 * On reset the core loads SP from word 0 (low two bits cleared) and jumps to word 1 with bit 0 cleared; bit 0
 *   marks Thumb (lessons 34 and 42). The STM32F1 runs from the 8 MHz HSI after reset and the ST SystemInit does
 *   not switch the clock (lesson 40).
 * Illustrative: the RAM contents before the copy and the clear (whatever RAM held), the time each step takes
 *   on screen (the real startup at 8 MHz takes microseconds), and the bug variants, which follow lesson 42's
 *   troubleshooting section.
 */
(function () {
  "use strict";
  const I = window.Inside, S = I.S, cls = I.cls;
  const CSS = `
  .reset .row{fill:var(--bg);stroke:var(--rule);stroke-width:1}
  .reset .row.code{fill:var(--code-bg)}
  .reset .row.rd{stroke:var(--accent);stroke-width:2;fill:var(--accent-soft)}
  .reset .row.wr{stroke:var(--good);stroke-width:2;fill:var(--good-soft)}
  .reset .row.junk{fill:var(--bad-soft)}
  .reset .reg{fill:var(--bg);stroke:var(--rule);stroke-width:1}
  .reset .reg.ch{stroke:var(--accent);stroke-width:2;fill:var(--accent-soft)}
  .reset .frm{fill:none;stroke:var(--muted);stroke-width:1.4}
  .reset .pth{fill:none;stroke:var(--accent);stroke-width:2.4;stroke-dasharray:7 5;animation:ins-flow .7s linear infinite}
  .reset .pth.wr{stroke:var(--good)}
  .reset .now{fill:var(--fg);font-family:var(--sans);font-size:12.5px}
  .reset .now.s{fill:var(--muted);font-size:11px}
  .reset .now.bad{fill:var(--bad)}
  .reset .act.on{border-color:var(--bad);color:var(--bad);background:var(--bad-soft)}
  .reset .strike{text-decoration:line-through;fill:var(--muted);opacity:.6}`;

  const W = 1200, H = 700;
  const FL = { x: 176, y: 70, w: 252 }, CPU = { x: 452, y: 70, w: 150, h: 236 }, RM = { x: 626, y: 70, w: 232 };
  const RH = 20;
  const CARD = { x: 872, y: 16, w: 318, h: 668 };
  const SX = CARD.x + 18, RX = CARD.x + CARD.w - 16;
  const hex = v => "0x" + (v >>> 0).toString(16).toUpperCase().padStart(8, "0");
  const hx = v => (v >>> 0).toString(16);

  // ---- memory: flash rows (address, value or text, label) and RAM rows
  const SIDATA = 0x080004e0;
  const FROWS = [
    [0x08000000, 0x20005000, "word 0 · _estack"], [0x08000004, 0x080002f1, "word 1 · reset"],
    [0x08000008, 0x08000339, "word 2 · NMI"], [0x0800000c, 0x08000339, "word 3 · HardFault"], null,
    [0x080002f0, "code", "Reset_Handler"], [0x08000338, "b .", "Default_Handler"], null,
    [0x080004d8, 0x08000175, ".init_array"], [0x080004dc, 0x0800014d, ".fini_array"],
    [0x080004e0, 0x0000cafe, "_sidata · g_copied"], [0x080004e4, 0x007a1200, "SystemCoreClock"]];
  const RROWS = [
    [0x20000000, "g_copied", ".data"], [0x20000004, "SystemCoreClock", ""],
    [0x20000008, "completed.1", ".bss"], [0x2000000c, "object.0", ""], [0x20000010, "", ""], [0x20000014, "", ""],
    [0x20000018, "", ""], [0x2000001c, "", ""], [0x20000020, "", ""], [0x20000024, "g_cleared", ""]];
  const JUNK = [0x3f81d2c4, 0x9e0c4a17, 0x51f7b03a, 0xc2d4e8f1, 0x0b7a3e66, 0x7fe2914c, 0xa5193dd0, 0x16c08b2f, 0xe43a6f95, 0x4f2a7c13];

  // ---- Reset_Handler as built (blink.elf), and main() of the project
  const LIST = [
    "Reset_Handler:",
    "80002f0  bl   SystemInit",
    "80002f4  ldr  r0, =_sdata",
    "80002f6  ldr  r1, =_edata",
    "80002f8  ldr  r2, =_sidata",
    "80002fa  movs r3, #0",
    "80002fc  b    LoopCopyDataInit",
    "CopyDataInit:",
    "80002fe  ldr  r4, [r2, r3]",
    "8000300  str  r4, [r0, r3]",
    "8000302  adds r3, #4",
    "LoopCopyDataInit:",
    "8000304  adds r4, r0, r3",
    "8000306  cmp  r4, r1",
    "8000308  bcc  CopyDataInit",
    "800030a  ldr  r2, =_sbss",
    "800030c  ldr  r4, =_ebss",
    "800030e  movs r3, #0",
    "8000310  b    LoopFillZerobss",
    "FillZerobss:",
    "8000312  str  r3, [r2]",
    "8000314  adds r2, #4",
    "LoopFillZerobss:",
    "8000316  cmp  r2, r4",
    "8000318  bcc  FillZerobss",
    "800031a  bl   __libc_init_array",
    "800031e  bl   main"];
  const MAIN = [
    "SystemCoreClockUpdate();",
    "uart_init();",
    "print_line(\"g_copied…\", g_copied);",
    "print_line(\"g_cleared…\", g_cleared);",
    "/* print the linker symbols */",
    "while (1) { }"];
  const LINE = {};                      // address -> listing line
  LIST.forEach((l, i) => { const m = /^([0-9a-f]{7}) /.exec(l); if (m) LINE[parseInt(m[1], 16)] = i; });
  const BSS_LINES = [15, 16, 17, 18, 19, 20, 21, 22, 23, 24];

  function mount(box) {
    const s = S("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "An STM32F103 stepping from reset to main: flash and RAM words, the CPU registers and the startup code" });
    const T = (x, y, c, t) => { const e = S("text", { class: c, x, y }, t); s.append(e); return e; };
    const bugs = { sidata: false, nobss: false, early: false, novec: false };

    // ---- flash column
    T(FL.x, 46, "t b", "FLASH"); T(FL.x + 52, 46, "t s", "seen at 0x00000000 after reset");
    const fr = {}; let y = FL.y;
    FROWS.forEach(r => {
      if (!r) { T(FL.x + FL.w / 2, y + 12, "t s mid", "…"); y += 16; return; }
      const [a, v, lab] = r, code = typeof v === "string";
      const rect = S("rect", { class: "row" + (code ? " code" : ""), x: FL.x, y, width: FL.w, height: RH, rx: 2 }); s.append(rect);
      T(FL.x + 6, y + 14, "t s", hx(a));
      const vt = T(FL.x + 64, y + 14, code ? "t s" : "t", code ? v : hex(v));
      T(FL.x + 140, y + 14, "t s", lab);
      fr[a] = { rect, vt, y: y + RH / 2, v };
      y += RH;
    });
    const flashEnd = y;
    s.append(S("rect", { class: "frm", x: FL.x - 4, y: FL.y - 4, width: FL.w + 8, height: flashEnd - FL.y + 8, rx: 4 }));

    // ---- RAM column
    T(RM.x, 46, "t b", "RAM"); T(RM.x + 36, 46, "t s", "words as they are now");
    const rr = {}; y = RM.y;
    RROWS.forEach(([a, name, sec]) => {
      const rect = S("rect", { class: "row", x: RM.x, y, width: RM.w, height: RH, rx: 2 }); s.append(rect);
      T(RM.x + 6, y + 14, "t s", hx(a));
      const vt = T(RM.x + 64, y + 14, "t", "");
      T(RM.x + 140, y + 14, "t s", name || "");
      if (sec) T(RM.x + RM.w - 6, y + 14, "t s end acc", sec);
      rr[a] = { rect, vt, y: y + RH / 2 };
      y += RH;
    });
    T(RM.x + 140, y + 14, "t s", "… free RAM …"); y += 22;   // in the name column: leaders pass the other two
    const stackRow = S("rect", { class: "row", x: RM.x, y, width: RM.w, height: RH, rx: 2 }); s.append(stackRow);
    T(RM.x + 6, y + 14, "t s", "20004ffc"); T(RM.x + 140, y + 14, "t s", "top word of RAM");
    const stackY = y + RH; y += RH;
    const spMark = T(RM.x + RM.w, y + 14, "t s end acc", "");
    s.append(S("rect", { class: "frm", x: RM.x - 4, y: RM.y - 4, width: RM.w + 8, height: y - RM.y + 8, rx: 4 }));

    // ---- CPU registers and the clock
    s.append(S("rect", { class: "chip", x: CPU.x, y: CPU.y - 4, width: CPU.w, height: CPU.h, rx: 8 }));
    T(CPU.x + CPU.w / 2, CPU.y + 14, "t b mid", "CPU registers");
    const REGS = ["PC", "SP", "r0", "r1", "r2", "r3", "r4", "C"];
    const rg = {};
    REGS.forEach((n, i) => {
      const yy = CPU.y + 28 + i * 25;
      const rect = S("rect", { class: "reg", x: CPU.x + 34, y: yy, width: CPU.w - 44, height: 20, rx: 3 }); s.append(rect);
      T(CPU.x + 12, yy + 14, "t b", n);
      rg[n] = { rect, vt: T(CPU.x + 40, yy + 14, "t", "?"), y: yy + 10 };
    });
    const clkBox = S("rect", { class: "box", x: CPU.x, y: 326, width: CPU.w, height: 44, rx: 6 }); s.append(clkBox);
    T(CPU.x + 10, 343, "t s", "SYSCLK"); const clkT = T(CPU.x + 10, 361, "t b", "HSI 8 MHz");
    const rstBox = S("rect", { class: "box", x: CPU.x, y: 384, width: CPU.w, height: 30, rx: 6 }); s.append(rstBox);
    const rstT = T(CPU.x + CPU.w / 2, 403, "t s mid", "");
    // the data path of the current load or store
    const path = S("path", { class: "pth", d: "" }); s.append(path);

    // ---- narration under the scene
    // at the bottom, under the callouts: its lines run most of the scene's width, and no leader may cross them
    T(8, 598, "t h", "WHAT JUST HAPPENED");
    const now1 = T(8, 620, "now", ""), now2 = T(8, 638, "now s", ""), now3 = T(8, 654, "now s", "");

    // ---- firmware card: the listing, main() and the serial output
    I.card(s, { ...CARD });
    I.section(s, { x: SX, x2: RX, y: 40, title: "Reset_Handler · blink.elf", lessons: [42, 32] });
    const code = I.code(s, { x: SX, y: 60, w: 296, lh: 13.6, nums: false, lines: LIST });   // has addresses; rewritten by index
    const codeTxt = [...code.g.querySelectorAll("text")];
    I.section(s, { x: SX, x2: RX, y: 448, title: "main() · main.c", sep: true });
    const mcode = I.code(s, { x: SX, y: 468, w: 296, lh: 14, lines: MAIN });
    I.section(s, { x: SX, x2: RX, y: 576, title: "USART1 OUTPUT", lessons: [53], sep: true });
    const uart = I.uart(s, { x: SX, y: 596, n: 6, lh: 14, fmt: () => "", empty: "nothing yet" });

    // ---- callouts
    const co = I.callouts(s, [
      ["vec", 8, 52, 158, "Vector table", ["Word 0 becomes SP,", "word 1 the address of", "the first code to run."], [42, 34], [FL.x, fr[0x08000000].y]],
      ["thumb", 8, 150, 158, "Bit 0 set", ["0x080002F1 is Reset_", "Handler at ...2F0 with", "bit 0 set: Thumb code.", "The PC gets ...2F0."], [42], [FL.x, fr[0x08000004].y]],
      ["sidata", 8, 290, 158, "_sidata", ["Where .data's starting", "values are stored. The", "linker script defines it."], [41, 70], [FL.x, fr[SIDATA].y]],
      ["sysinit", 176, 430, 205, "SystemInit first", ["It runs before the copy, so", ".data is not there yet. In this", "ST file it leaves the clock at", "HSI 8 MHz (lesson 40)."], [42, 40], [CPU.x, 348]],
      ["copy", 460, 430, 150, "Copy .data", ["r3 steps 0, 4, 8: each", "pass reads _sidata + r3", "into r4 and writes it to", "_sdata + r3, until", "_sdata + r3 reaches _edata."], [42, 41], [RM.x - 4, rr[0x20000004].y]],
      ["zero", 620, 430, 148, "Zero .bss", ["r2 walks _sbss to _ebss,", "8 words, writing r3 = 0", "each time, so globals", "with no initial value", "start at 0, as C needs."], [42, 46], [RM.x + 100, rr[0x20000024].y + RH / 2]],
      ["sp", 640, 540, 222, "The stack", ["SP starts at 0x20005000, one", "past the top of the 20 kB RAM.", "The first push stores at", "0x20004FFC."], [33, 42], [RM.x + RM.w + 4, stackY - RH / 2]]]);
    // Leaders run through gaps: copy up between the CPU column and RAM to the .data words, zero straight up
    // between the columns of the stack row to the last .bss word, the stack up the RAM frame's right edge.
    s.append(
      co.hot(I.hotspot({ x: FL.x, y: fr[0x08000000].y - 10, width: FL.w, height: 20 }), "vec"),
      co.hot(I.hotspot({ x: FL.x, y: fr[0x08000004].y - 10, width: FL.w, height: 20 }), "thumb"),
      co.hot(I.hotspot({ x: FL.x, y: fr[SIDATA].y - 10, width: FL.w, height: 40 }), "sidata"),
      co.hot(I.hotspot({ x: CPU.x, y: 326, width: CPU.w, height: 44 }), "sysinit"),
      co.hot(I.hotspot({ x: RM.x, y: RM.y, width: RM.w, height: 40 }), "copy"),
      co.hot(I.hotspot({ x: RM.x, y: RM.y + 40, width: RM.w, height: 160 }), "zero"),
      co.hot(I.hotspot({ x: RM.x, y: stackY - 20, width: RM.w, height: 36 }), "sp"));
    co.raise();

    // ---- analyzer and toolbar
    const la = I.analyzer({ secs: 40, title: "Where the core is", note: "slowed down: at 8 MHz all of this takes microseconds", lanes: [
      { name: "RESET_N", kind: "in · active low", key: "rst" },
      { name: "COPY", kind: ".data loop", key: "copy" },
      { name: "ZERO", kind: ".bss loop", key: "zero" },
      { name: "main()", kind: "your code", key: "main", cls: "good" },
      { name: "USART1_TX", kind: "out · printing", key: "tx", cls: "pwm" }] });
    let speed = 1, labels = "auto";
    const resetB = I.btn("Reset", () => doReset(true), "stop");
    const tog = (key, name) => { const b = I.btn(name, () => { bugs[key] = !bugs[key]; b.classList.toggle("on", bugs[key]); I.setting(); doReset(true); }); return b; };
    I.frame(box, { scene: s, analyzer: la, bar: [
      ["Chip", resetB],
      ["Break it", tog("sidata", "_sidata off by 8"), tog("nobss", "No .bss clear"), tog("early", "SystemInit reads g_copied"), tog("novec", "Empty vector table")],
      [I.cap("Speed"), I.seg([[0.25, "¼×"], [0.5, "½×"], [1, "1×"], [4, "4×"]], 1, v => { speed = v; }),
       I.cap("Labels"), I.seg([["auto", "Auto"], ["all", "All"], ["off", "Off"]], "auto", v => { labels = v; })]] });

    // ---------------------------------------------------------------- model
    const DUR = { held: 1.6, fetch: 1.0, op: 0.55, main: 1.0 };
    const m = { t: 0, wait: 0, phase: "held", pc: null, r: {}, mline: -1, path: null, rd: null, wr: null,
                changed: {}, ram: {}, written: {}, said: ["", "", ""], tx: 0, seen: false };
    const log = txt => { uart.log(m.t, txt, true); m.tx = m.t; };   // quiet: main() lines mark their own step points
    const rd32 = a => fr[a] ? fr[a].v : a in m.ram ? m.ram[a] : 0xffffffff;
    const say = (a, b, c) => { m.said = [a, b || "", c || ""]; };
    function setReg(n, v) { m.r[n] = v; m.changed[n] = true; }

    function doReset(user) {
      m.phase = "held"; m.wait = DUR.held; m.pc = null; m.r = {}; m.mline = -1; m.path = null; m.rd = m.wr = null; m.changed = {};
      RROWS.forEach(([a], i) => { m.ram[a] = JUNK[i]; }); m.written = {};
      uart.clear();
      if (user && box.__run) box.__run.set(false);   // a reset plays again
      say("RESET_N is held low. The core does nothing; RAM holds whatever it held before.", "Nothing of the program has run: .data is still only in flash and .bss is junk.");
      codeTxt.forEach((t, i) => { const strike = bugs.nobss && BSS_LINES.includes(i); t.textContent = strike ? LIST[i].replace(/^(\S+\s+)/, "$1/* removed */ ").slice(0, 34) : LIST[i]; t.classList.toggle("strike", strike); });
      fr[0x08000000].vt.textContent = hex(bugs.novec ? 0xffffffff : 0x20005000);
      fr[0x08000004].vt.textContent = hex(bugs.novec ? 0xffffffff : 0x080002f1);
    }
    const flashWord = a => (bugs.novec && (a === 0x08000000 || a === 0x08000004)) ? 0xffffffff : rd32(a);

    /* One step of the core: a vector fetch, one instruction, or one line of main(). */
    function advance() {
      m.changed = {}; m.path = null; m.rd = m.wr = null;
      const r = m.r;
      if (m.phase === "held") {
        m.phase = "fetch0"; m.wait = DUR.fetch;
        say("Reset released. The core reads word 0 of the vector table and loads it into SP.",
            "Flash is mapped at 0x00000000 after reset, so the table at 0x08000000 is what the core reads.");
        const v = flashWord(0x08000000); setReg("SP", (v & ~3) >>> 0);
        I.mark(`reset released: word 0 of the vector table → SP = ${hex(m.r.SP)}`);
        m.rd = 0x08000000; m.path = ["f2r", 0x08000000, "SP"]; co.show("vec", 4000);
        return;
      }
      if (m.phase === "fetch0") {
        const v = flashWord(0x08000004);
        m.rd = 0x08000004; m.path = ["f2r", 0x08000004, "PC"];
        if (bugs.novec) {
          m.phase = "fault"; setReg("PC", (v & ~1) >>> 0);
          I.mark("word 1 is erased flash: no code at the PC, the core faults");
          say("Word 1 is 0xFFFFFFFF (erased flash), so the PC gets 0xFFFFFFFE. There is no code there.",
              "The core faults before a single instruction of the program runs, and main() never starts.",
              "Lesson 42: check the first two words of the table in the map file and the dump.");
          return;
        }
        m.phase = "run"; m.pc = v & ~1; setReg("PC", m.pc); m.wait = DUR.fetch;
        I.mark("word 1 → PC = Reset_Handler: the first instruction runs next");
        say("Word 1, 0x080002F1, is Reset_Handler with bit 0 set for Thumb. The PC gets 0x080002F0.",
            "From here the core runs instructions: the listing on the right lights the one at the PC.");
        co.show("thumb", 4000);
        return;
      }
      if (m.phase === "main") { mainStep(); return; }
      if (m.phase !== "run") return;
      m.wait = DUR.op;
      const pc = m.pc, next = pc + (pc === 0x080002f0 || pc === 0x0800031a || pc === 0x0800031e ? 4 : 2);
      let to = next;
      switch (pc) {
        case 0x080002f0:
          if (bugs.early) say(`bl SystemInit, and SystemInit reads g_copied: it gets ${hex(m.ram[0x20000000])}, not 0x0000CAFE.`,
            "The copy has not run yet, so the word still holds whatever RAM held. Code that runs before the copy",
            "must not depend on .data (lesson 42).");
          else say("bl SystemInit: SystemInit runs and returns. In this ST file it does not switch the clock,",
            "so the core stays on the 8 MHz HSI. It runs before the copy, so it must not read .data.");
          I.mark(bugs.early ? "SystemInit reads g_copied before the copy: junk" : "SystemInit ran and returned: still on HSI 8 MHz");
          co.show("sysinit", 4000); break;
        case 0x080002f4: setReg("r0", 0x20000000); say("ldr r0, =_sdata: r0 = 0x20000000, where .data lives in RAM (the destination)."); break;
        case 0x080002f6: setReg("r1", 0x20000008); say("ldr r1, =_edata: r1 = 0x20000008, the end of .data in RAM."); break;
        case 0x080002f8: {
          const v = bugs.sidata ? 0x080004d8 : SIDATA; setReg("r2", v);
          say(`ldr r2, =_sidata: r2 = ${hex(v)}, where the starting values are stored in flash.`,
            bugs.sidata ? "Bug: the linker script's _sidata is 8 bytes too low, so the copy will read the wrong words." : "");
          co.show("sidata", 4000); break; }
        case 0x080002fa: setReg("r3", 0); say("movs r3, #0: r3 is the offset, starting at 0.");
          I.mark("copy loop set up: r0 = _sdata, r1 = _edata, r2 = _sidata, r3 = 0"); break;
        case 0x080002fc: to = 0x08000304; say("b LoopCopyDataInit: jump to the loop's test first, in case .data is empty."); break;
        case 0x080002fe: {
          const a = r.r2 + r.r3, v = rd32(a); setReg("r4", v); m.rd = a; m.path = ["f2r", a, "r4"];
          say(`ldr r4, [r2, r3]: read the flash word at ${hex(a)} into r4 = ${hex(v)}.`); co.show("copy", 4000); break; }
        case 0x08000300: {
          const a = r.r0 + r.r3; m.ram[a] = r.r4; m.wr = a; m.written[a] = true; m.path = ["r2m", "r4", a];
          say(`str r4, [r0, r3]: write r4 = ${hex(r.r4)} to RAM at ${hex(a)}.`,
            a === 0x20000000 ? (r.r4 === 0xcafe ? "That is g_copied, which now holds its C starting value 0xCAFE." : "That is g_copied, and it now holds the wrong value.") :
            r.r4 === 0x007a1200 ? "That is SystemCoreClock = 8000000, its starting value." : "That is SystemCoreClock, and it now holds the wrong value.");
          I.mark(`.data word ${r.r3 / 4 + 1} copied: ${hex(r.r4)} from flash to RAM at ${hex(a)}`);
          break; }
        case 0x08000302: setReg("r3", r.r3 + 4); say(`adds r3, #4: next word, r3 = ${r.r3}.`); break;
        case 0x08000304: setReg("r4", r.r0 + r.r3); say(`adds r4, r0, r3: r4 = _sdata + r3 = ${hex(r.r4)}, the next RAM address.`); break;
        case 0x08000306: { const c = (r.r4 >>> 0) >= (r.r1 >>> 0) ? 1 : 0; setReg("C", c);
          say(`cmp r4, r1: is ${hex(r.r4)} below _edata (${hex(r.r1)})? ${c ? "No, so C = 1." : "Yes, so C = 0."}`); break; }
        case 0x08000308:
          if (!r.C) { to = 0x080002fe; say("bcc CopyDataInit: C is 0 (below _edata), so branch back and copy one more word."); }
          else if (bugs.nobss) { to = 0x0800031a; say("bcc falls through: .data is done. The .bss clear has been removed,",
            "so the next instruction calls __libc_init_array and .bss keeps whatever RAM held."); }
          else say("bcc falls through: C is 1, all of .data is copied. Two passes for 8 bytes.");
          if (r.C) I.mark(bugs.nobss ? ".data copied, and the .bss clear is gone" : ".data copied: 2 words, 8 bytes");
          break;
        case 0x0800030a: setReg("r2", 0x20000008); say("ldr r2, =_sbss: r2 = 0x20000008, the start of .bss."); break;
        case 0x0800030c: setReg("r4", 0x20000028); say("ldr r4, =_ebss: r4 = 0x20000028, the end of .bss (32 bytes, 8 words)."); break;
        case 0x0800030e: setReg("r3", 0); say("movs r3, #0: r3 holds the 0 that the loop writes."); break;
        case 0x08000310: to = 0x08000316; say("b LoopFillZerobss: test first, then clear."); break;
        case 0x08000312: { const a = r.r2; m.ram[a] = 0; m.wr = a; m.written[a] = true; m.path = ["r2m", "r3", a];
          say(`str r3, [r2]: write 0 to ${hex(a)}.`, a === 0x20000024 ? "That is g_cleared, the project's own .bss variable." : ""); co.show("zero", 4000);
          if (a === 0x20000008) I.mark("the .bss loop writes 0 to its first word, 0x20000008");
          if (a === 0x20000024) I.mark("the last .bss word is 0: that is g_cleared");
          break; }
        case 0x08000314: setReg("r2", r.r2 + 4); say(`adds r2, #4: next word, r2 = ${hex(r.r2)}.`); break;
        case 0x08000316: { const c = (r.r2 >>> 0) >= (r.r4 >>> 0) ? 1 : 0; setReg("C", c);
          say(`cmp r2, r4: is ${hex(r.r2)} below _ebss? ${c ? "No, so C = 1." : "Yes, so C = 0."}`); break; }
        case 0x08000318: if (!r.C) { to = 0x08000312; say("bcc FillZerobss: C is 0, clear one more word."); }
          else { say("bcc falls through: all 8 words of .bss are 0."); I.mark(".bss cleared: 8 words of 0"); } break;
        case 0x0800031a: I.mark("__libc_init_array: the static constructors run");
          say("bl __libc_init_array: the C library runs the functions listed in .init_array",
          "(one entry here, 0x08000175), the static constructors."); break;
        case 0x0800031e: say("bl main: the program starts. Every global now holds its C starting value",
          bugs.sidata || bugs.nobss ? "… or would have, without the bug. main() prints what it finds." : "and the stack is ready. main() prints what it finds.");
          I.mark("main() starts: every global holds its C starting value");
          m.phase = "main"; m.mline = 0; m.wait = DUR.main; setReg("PC", 0x08000270); return;
      }
      m.pc = to; setReg("PC", to);
    }
    function mainStep() {
      m.wait = DUR.main;
      const l = m.mline;
      if (l === 0) { m.ram[0x20000004] = 8000000; m.wr = 0x20000004; m.written[0x20000004] = true;
        say("SystemCoreClockUpdate() reads the clock registers and writes SystemCoreClock = 8000000 (HSI).",
          "Lesson 40 switches to 72 MHz in your own code; this project stays on 8 MHz.");
        I.mark("SystemCoreClockUpdate(): SystemCoreClock = 8000000"); }
      else if (l === 1) { say("uart_init() sets up USART1 for the prints."); I.mark("uart_init(): USART1 is ready for the prints"); }
      else if (l === 2) { m.rd = 0x20000000; log("g_copied at main(): " + hex(m.ram[0x20000000]));
        I.mark(`print g_copied: ${hex(m.ram[0x20000000])}` + (m.ram[0x20000000] === 0xcafe ? ", the copy worked" : ", not 0x0000CAFE"));
        say(`print g_copied: ${hex(m.ram[0x20000000])}.`, m.ram[0x20000000] === 0xcafe ? "As in the C source: the copy worked." : "Not 0x0000CAFE: the copy read the wrong flash words."); }
      else if (l === 3) { m.rd = 0x20000024; log("g_cleared at main(): " + hex(m.ram[0x20000024]));
        I.mark(`print g_cleared: ${hex(m.ram[0x20000024])}` + (m.ram[0x20000024] === 0 ? ", .bss was cleared" : ", not zero"));
        say(`print g_cleared: ${hex(m.ram[0x20000024])}.`, m.ram[0x20000024] === 0 ? "Zero, as C requires for a global with no initial value." : "Not zero: nothing cleared .bss."); }
      else if (l === 4) { log("_sdata (RAM):  0x20000000"); log("_edata (RAM):  0x20000008"); log("_sidata (flash):" + (bugs.sidata ? "0x080004D8" : "0x080004E0"));
        say("The project prints the linker symbols the startup code used. Compare them with build/blink.map.");
        I.mark("print the linker symbols the startup code used"); }
      else if (l === 5) { say("while (1) { }: the program idles. Press Reset to start again, or break something first."); m.wait = 1e9;
        I.mark("while (1): the program idles"); }
      m.mline = Math.min(5, l + 1);
    }
    function tick(dt) {
      m.t += dt;
      if (m.phase === "fault") return;
      m.wait -= dt;
      if (m.wait <= 0) advance();
    }
    function sample() {
      const pc = m.pc || 0;
      la.push(m.t, { rst: m.phase === "held" ? 0 : 1,
        copy: m.phase === "run" && pc >= 0x080002fe && pc <= 0x08000308 ? 1 : 0,
        zero: m.phase === "run" && pc >= 0x08000312 && pc <= 0x08000318 ? 1 : 0,
        main: m.phase === "main" ? 1 : 0, tx: m.t - m.tx < 0.4 && m.phase === "main" ? 1 : 0 });
    }
    const flashY = a => fr[a] ? fr[a].y : fr[SIDATA].y;
    function render(now) {
      // flash and RAM rows
      for (const a in fr) cls(fr[a].rect, "row" + (typeof fr[a].v === "string" ? " code" : "") + (m.rd === +a ? " rd" : ""));
      RROWS.forEach(([a]) => {
        rr[a].vt.textContent = hex(m.ram[a]);
        cls(rr[a].rect, "row" + (m.wr === a ? " wr" : m.rd === a ? " rd" : m.written[a] ? "" : " junk"));
      });
      // registers
      REGS.forEach(n => {
        const v = m.r[n];
        rg[n].vt.textContent = v === undefined ? "?" : n === "C" || n === "r3" && v < 0x100 ? String(v) : hex(v);
        cls(rg[n].rect, "reg" + (m.changed[n] ? " ch" : ""));
      });
      spMark.textContent = m.r.SP !== undefined ? `SP = ${hex(m.r.SP)} ↑` : "";
      cls(rstBox, "box" + (m.phase === "fault" ? " on" : ""));
      rstT.textContent = m.phase === "held" ? "RESET_N low: held" : m.phase === "fault" ? "FAULT before main()" : m.phase === "main" ? "running main()" : "running startup";
      cls(rstT, "t s mid" + (m.phase === "fault" ? " bad" : m.phase === "main" ? " good" : ""));
      // the data path
      if (m.path) {
        const [k, a, b] = m.path;
        if (k === "f2r") { const y1 = flashY(a), y2 = rg[b].y; path.setAttribute("d", `M${FL.x + FL.w} ${y1} H${FL.x + FL.w + 12} V${y2} H${CPU.x + 34}`); cls(path, "pth"); }
        else { const y1 = rg[a].y, y2 = rr[b].y; path.setAttribute("d", `M${CPU.x + CPU.w - 10} ${y1} H${RM.x - 12} V${y2} H${RM.x}`); cls(path, "pth wr"); }
        path.style.display = "";
      } else path.style.display = "none";
      // narration
      now1.textContent = m.said[0]; now2.textContent = m.said[1]; now3.textContent = m.said[2];
      cls(now1, "now" + (m.phase === "fault" ? " bad" : ""));
      // listing: the line at the PC; main(): the line about to run
      code.set(m.phase === "run" && LINE[m.pc] !== undefined ? [LINE[m.pc]] : []);
      mcode.set(m.phase === "main" ? [m.mline] : []);
      uart.render();
      co.update(now, labels);
      la.draw(m.t);
    }
    doReset(false);
    // Pause and Step come from the kit (next to Speed); a Step here is one instruction, as advance() runs it.
    I.loop({ keep: () => [m], idle: () => m.phase === "fault" || (m.phase === "main" && m.wait > 1e8), tick: 0.02, speed: () => speed, every: 2, step: tick, sample, render });
    box._demo = { m, bugs, advance, reset: () => doReset(true), setBug: (k, v) => { bugs[k] = v; doReset(true); },
                  setSpeed: v => { speed = v; }, setLabels: v => { labels = v; } };
  }

  I.register("reset", mount, CSS);
})();
