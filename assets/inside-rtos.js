/* Look inside RTOS scheduling (inside/rtos.html). A concept demo, not a device. Load after manifest.js, course.js and
 * inside.js.
 *
 *   <div class="widget rtos"></div>
 *
 * One core runs four tasks and the idle task under a FreeRTOS-style priority scheduler (lessons 89 to 94):
 *   sensor_task   pri 3, "High": waits for a data-ready interrupt, then reads for 1 ms (and takes the shared mutex)
 *   display_task  pri 2, "Med": redraws every 25 ms, 4 ms of work (16 ms with Display load Heavy)
 *   comm_task     pri 2, "Med": sends every 20 ms, 3 ms of work, the same priority as display_task
 *   log_task      pri 1, "Low": logs every 50 ms, 6 ms of work (14 ms holding the mutex in the shared-mutex scenario)
 *   idle          pri 0
 * The highest-priority ready task has the core. A tick every 1 ms (SysTick) wakes the delayed tasks and asks for a
 * switch. The data-ready interrupt gives a semaphore and can switch at once. Equal priorities share the core only
 * when Time slice is On, switching at each tick; otherwise the first ready task runs until it blocks.
 * Mutex: when Shared mutex is on, sensor_task and log_task hold one mutex for the whole of their jobs. With
 * Inheritance On, the owner runs at the priority of a task that blocks on the mutex, and gets its own priority back
 * when it gives the mutex (lesson 94).
 * Simplifications: a given mutex passes straight to its highest-priority waiter; the stack sizes and the amount of
 * saved context are made up; the log shows only switches, interrupts and mutex events, not every tick.
 * Illustrative: every time and size here (the 1 ms tick, which lesson 90 uses, and the work times, periods, stack
 * sizes and saved-context size). They are not measurements from any board.
 */
(function () {
  "use strict";
  const I = window.Inside, S = I.S, cls = I.cls;
  const CSS = `
  .rtos .bx{fill:var(--code-bg);stroke:var(--muted);stroke-width:1.2}
  .rtos .row{fill:var(--code-bg);stroke:var(--rule);stroke-width:1.2}
  .rtos .row.ready{fill:var(--bg);stroke:var(--muted)}
  .rtos .row.run{fill:var(--accent-soft);stroke:var(--accent);stroke-width:2}
  .rtos .row.blk{fill:var(--bg);stroke:var(--muted);stroke-dasharray:4 3}
  .rtos .sx{font-family:var(--mono);font-size:11px;font-weight:700;fill:var(--muted)}
  .rtos .sx.run{fill:var(--accent)} .rtos .sx.blk{fill:var(--warn)}
  .rtos .sb{fill:var(--rule)} .rtos .sf{fill:var(--muted)} .rtos .sf.hi{fill:var(--accent)}
  .rtos .mtx{fill:var(--bg);stroke:var(--muted);stroke-width:1.2}
  .rtos .mtx.held{fill:var(--warn-soft);stroke:var(--warn);stroke-width:1.6}
  .rtos .ready-l{fill:var(--bg);stroke:var(--rule)}
  .rtos .ready-l.has{fill:var(--accent-soft);stroke:var(--accent)}`;

  const W = 1200, H = 640;
  const CHIP_LIKE = { x: 610, y: 36, w: 210, h: 80 };          // the scheduler box; the firmware card zooms from it
  const CARD = { x: 840, y: 16, w: 350, h: 608 };
  const SX = CARD.x + 22, RX = CARD.x + CARD.w - 20;
  const ROW = { x: 262, w: 328, h: 48, y0: 90, dy: 70 };
  const ORDER = ["sensor", "disp", "comm", "log", "idle"];
  const DEFS = {
    sensor: { name: "sensor_task", base: 3, label: "High", size: 256, mutex: true },
    disp: { name: "display_task", base: 2, label: "Med", size: 512, period: 25, next: 5 },
    comm: { name: "comm_task", base: 2, label: "Med", size: 256, period: 20, next: 15 },
    log: { name: "log_task", base: 1, label: "Low", size: 256, period: 50, next: 0, mutex: true },
    idle: { name: "idle", base: 0, label: "Idle", size: 128 }
  };

  function mount(box) {
    const s = S("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Three tasks and an idle task on one core, the scheduler, the ready lists and a mutex" });
    const dyn = {};
    const setT = (el, txt) => { if (el.textContent !== txt) el.textContent = txt; };

    // ---- model state
    const m = { now: 0, cur: null, switches: 0, shared: false, inherit: false, slice: false, heavy: false,
                irqNext: 10, sw: false, irqFlash: false };
    const T = {};
    ORDER.forEach(k => { const d = DEFS[k]; T[k] = { key: k, name: d.name, base: d.base, eff: d.base, label: d.label, size: d.size,
      period: d.period, next: d.next || 0, mutex: !!d.mutex, state: "blk", blk: k === "sensor" ? "irq" : k === "idle" ? null : "delay",
      rem: 0, ctx: false, since: 0, holds: false }; });
    const idle = T.idle, all = ORDER.map(k => T[k]);
    idle.state = "run"; m.cur = idle;
    const mtx = { owner: null, waiters: [] };
    let speed = 10, labels = "auto";

    // ---- scene: sources on the left, tasks in the middle, scheduler and ready lists on the right
    s.append(S("rect", { class: "bx", x: 30, y: 60, width: 170, height: 36, rx: 5 }));
    dyn.tickA = S("text", { class: "t b", x: 40, y: 76 }, "SysTick · 1 kHz");
    dyn.tickB = S("text", { class: "t s", x: 40, y: 90 }, "tick 0");
    s.append(dyn.tickA, dyn.tickB);
    s.append(S("rect", { class: "bx", x: 30, y: 250, width: 170, height: 40, rx: 5 }));
    s.append(S("text", { class: "t b", x: 40, y: 266 }, "DATA_RDY IRQ"), S("text", { class: "t s", x: 40, y: 281 }, "sensor, every 10 ms"));
    dyn.tickW = S("path", { class: "w bus", d: "M200 78 H610" });
    dyn.irqW = S("path", { class: "w", d: "M200 270 H236 V114 H262" });
    s.append(dyn.tickW, dyn.irqW);

    s.append(S("rect", { class: "bx", x: CHIP_LIKE.x, y: CHIP_LIKE.y, width: CHIP_LIKE.w, height: CHIP_LIKE.h, rx: 8 }));
    s.append(S("text", { class: "t b", x: 622, y: 56 }, "SCHEDULER"), S("text", { class: "t s", x: 622, y: 74 }, "xTaskIncrementTick()"),
             S("text", { class: "t s", x: 622, y: 90 }, "highest ready task runs"), S("text", { class: "t s", x: 622, y: 106 }, "switch at tick or IRQ"));

    // task rows
    const R = {};
    ORDER.forEach((k, i) => {
      const y = ROW.y0 + i * ROW.dy, d = T[k], g = S("g");
      const rect = S("rect", { class: "row", x: ROW.x, y, width: ROW.w, height: ROW.h, rx: 6 });
      const name = S("text", { class: "t b", x: ROW.x + 12, y: y + 20 }, d.name);
      const sub = S("text", { class: "t s", x: ROW.x + 12, y: y + 36 }, "");
      const st = S("text", { class: "sx", x: 404, y: y + 22 }, "");
      const sd = S("text", { class: "t s", x: 404, y: y + 37 }, "");
      const sl = S("text", { class: "t s", x: 500, y: y + 16 }, "");
      const sb = S("rect", { class: "sb", x: 500, y: y + 24, width: 80, height: 6, rx: 2 });
      const sf = S("rect", { class: "sf", x: 500, y: y + 24, width: 0, height: 6, rx: 2 });
      g.append(rect, name, sub, st, sd, sl, sb, sf);
      s.append(g);
      R[k] = { rect, sub, st, sd, sl, sf };
    });

    // mutex
    dyn.mtx = S("rect", { class: "mtx", x: ROW.x, y: 450, width: ROW.w, height: 48, rx: 6 });
    dyn.mtxA = S("text", { class: "t b", x: ROW.x + 12, y: 470 }, "");
    dyn.mtxB = S("text", { class: "t s", x: ROW.x + 12, y: 488 }, "");
    dyn.mtxC = S("text", { class: "t s end", x: ROW.x + ROW.w - 12, y: 470 }, "");
    s.append(dyn.mtx, dyn.mtxA, dyn.mtxB, dyn.mtxC);

    // ready lists, one row per priority
    s.append(S("text", { class: "t h", x: 610, y: 150 }, "READY LISTS BY PRIORITY"));
    const RL = [3, 2, 1, 0].map((p, i) => {
      const y = 160 + i * 36;
      const rect = S("rect", { class: "ready-l", x: 610, y, width: 210, height: 28, rx: 4 });
      const lab = S("text", { class: "t s", x: 618, y: y + 18 }, "pri " + p);
      const txt = S("text", { class: "t s", x: 664, y: y + 18 }, "");
      s.append(rect, lab, txt);
      return { p, rect, txt };
    });
    s.append(S("text", { class: "t s", x: 262, y: 530 }, "Higher priority always runs."),
             S("text", { class: "t s", x: 262, y: 546 }, "Equal priorities: first in, first out,"),
             S("text", { class: "t s", x: 262, y: 562 }, "or time slices if Time slice is On. Illustrative numbers."));

    // ---- kernel: work, mutex, scheduling
    const work = t => (t.key === "disp" ? (m.heavy ? 16 : 4) : t.key === "comm" ? 3 : t.key === "log" ? (m.shared ? 14 : 6) : 1);
    const log = (txt, quiet) => uart.log(m.now, txt, quiet);   // quiet: no step point

    function ready(t) { t.state = "ready"; t.blk = null; t.since = m.now; }

    function take(t) {                                     // true when t got the mutex
      if (!mtx.owner) { mtx.owner = t; t.holds = true; return true; }
      t.state = "blk"; t.blk = "mutex"; mtx.waiters.push(t); t.waitT = m.now;
      log(`${t.name} waits for mutex`);
      if (m.inherit && mtx.owner.eff < t.eff) {
        mtx.owner.eff = t.eff;
        log(`inherit: ${mtx.owner.name} at pri ${t.eff}`);
      }
      co.show("mutex", 4000);
      return false;
    }

    function give(t) {
      t.holds = false; mtx.owner = null;
      if (t.eff !== t.base) t.eff = t.base;                // back to its own priority
      if (mtx.waiters.length) {
        const w = mtx.waiters.reduce((a, b) => (b.eff > a.eff ? b : a));
        mtx.waiters.splice(mtx.waiters.indexOf(w), 1);
        mtx.owner = w; w.holds = true;
        w.lastWait = m.now - w.waitT; m.maxWait = Math.max(m.maxWait || 0, w.lastWait);
        log(`mutex to ${w.name} after ${w.lastWait} ms`);
        ready(w);
      } else log(`${t.name} gives mutex`);
    }

    function startJob(t) {
      t.rem = work(t);
      if (t.mutex && m.shared && !take(t)) return;
      ready(t);
    }

    function finishJob(t) {
      t.rem = 0;
      if (t.holds) give(t);
      t.state = "blk";
      if (t.key === "sensor") t.blk = "irq";
      else { t.blk = "delay"; t.next = Math.max(t.next + t.period, m.now + 1); }   // vTaskDelayUntil keeps the grid
    }

    function switchTo(pick) {
      const prev = m.cur;
      let why;
      if (prev === idle) why = `${pick.name} runs`;
      else if (prev.state === "blk") why = `${prev.name} ${prev.blk === "delay" ? "delays" : "blocks"}, ${pick.name} runs`;
      else if (pick.eff > prev.eff) why = `${pick.name} preempts ${prev.name}`;
      else why = `time slice: ${prev.name} → ${pick.name}`;
      if (prev.state === "run") { prev.state = "ready"; prev.ctx = true; prev.since = m.now; }   // its context stays on its stack
      pick.state = "run"; pick.ctx = false;
      m.cur = pick; m.switches++; m.sw = true;
      log(why);
      if (pick.eff > 0 && prev !== idle) co.show("tick", 2500);
    }

    function schedule(fromTick) {
      const cands = all.filter(t => t.key !== "idle" && (t.state === "ready" || t.state === "run"));
      const cur = m.cur;
      if (!cands.length) { if (cur !== idle) switchTo(idle); return; }
      const best = Math.max(...cands.map(t => t.eff));
      const top = cands.filter(t => t.eff === best);
      const curTop = top.includes(cur) && cur.state === "run";
      if (curTop && !(fromTick && m.slice && top.length > 1)) return;
      if (curTop) cur.since = m.now;                       // a sliced task goes to the back of its list
      switchTo(top.reduce((a, b) => (b.since < a.since ? b : a)));
    }

    // an interrupt that gives the sensor's semaphore; quiet for the periodic ones (no log line every 10 ms)
    function fire(src, quiet) {
      if (T.sensor.blk !== "irq") { if (!quiet) log(`${src} IRQ ignored: sensor busy`); return; }
      if (!quiet) log(`${src} IRQ: semaphore given`);
      else I.mark(`${src} IRQ: semaphore given, sensor_task is ready`);
      m.irqFlash = true; co.show("irq", 2500);
      startJob(T.sensor);
      schedule(false);
    }

    function step(dt) {
      m.now += dt;
      const t = m.cur;
      if (t !== idle && t.rem > 0) { t.rem -= 1; if (t.rem === 0) finishJob(t); }
      if (m.now >= m.irqNext) { m.irqNext += 10; fire("data-ready", true); }
      for (const k of ["disp", "comm", "log"]) { const x = T[k]; if (x.blk === "delay" && x.next <= m.now) startJob(x); }
      schedule(true);
    }

    function toggleShared() {
      m.shared = !m.shared;
      sharedBtn.textContent = "Shared mutex: " + (m.shared ? "on" : "off");
      if (m.shared) {                                      // line the scenario up: log takes the mutex, the IRQ comes 8 ms later
        log("scenario: log_task takes mutex");
        if (T.log.blk === "delay") T.log.next = m.now;
        if (T.disp.blk === "delay") T.disp.next = m.now + 4;
        m.irqNext = m.now + 8;
      }
    }

    // ---- callouts and hover areas
    const co = I.callouts(s, [
      ["tick", 20, 120, 200, "SysTick tick", ["Every 1 ms the tick runs", "xTaskIncrementTick(), which", "wakes the delayed tasks and", "asks for a switch if needed."], [89, 90], [200, 78]],
      ["irq", 20, 330, 200, "Data-ready IRQ", ["The interrupt gives the", "semaphore that sensor_task", "waits on. From the ISR, a", "switch can follow at once."], [93], [200, 270]],
      ["mutex", 610, 440, 210, "Mutex", ["The mutex records its owner.", "A waiter lends its priority", "to the owner (if Inheritance", "is On), given back on give."], [94], [590, 474]]]);
    s.append(co.hot(I.hotspot({ x: 30, y: 60, width: 170, height: 36 }), "tick"));
    s.append(co.hot(I.hotspot({ x: 30, y: 250, width: 170, height: 40 }), "irq"));
    s.append(co.hot(I.hotspot({ x: ROW.x, y: 450, width: ROW.w, height: 48 }), "mutex"));

    // ---- firmware card: the kernel code, its variables and the UART log
    I.card(s, { ...CARD, from: CHIP_LIKE });
    I.section(s, { x: SX, x2: RX, y: 46, title: "KERNEL · tick and interrupt", lessons: [90, 93] });
    const code = I.code(s, { x: SX, y: 72, w: 300, lines: [
      "void SysTick_Handler(void) {",
      "  if (xTaskIncrementTick() != pdFALSE)",
      "    portYIELD();   /* pend PendSV */",
      "}",
      "",
      "void DATA_RDY_IRQ(void) {",
      "  xSemaphoreGiveFromISR(xDataReady, &woken);",
      "  portYIELD_FROM_ISR(woken);",
      "}"] });
    I.section(s, { x: SX, x2: RX, y: 236, title: "RAM", lessons: [20], sep: true });
    const ram = I.ram(s, SX, 258);
    I.section(s, { x: SX, x2: RX, y: 390, title: "UART LOG", lessons: [53], sep: true });
    const uart = I.uart(s, { x: SX, y: 412, n: 10, empty: "waiting for a switch…", fmt: t => "[" + String(Math.round(t)).padStart(4, " ") + " ms]" });
    s.append(co.hot(I.hotspot({ x: CHIP_LIKE.x, y: CHIP_LIKE.y, width: CHIP_LIKE.w, height: CHIP_LIKE.h }), "tick"));
    co.raise();

    // ---- analyzer and toolbar
    const la = I.analyzer({ secs: 120, steps: 6, label: ago => Math.round(ago) + " ms",
      note: "each lane is high while that task has the core; the mutex lane while it is held", lanes: [
      { name: "sensor_task", kind: "High · pri 3", key: "sensor" }, { name: "display_task", kind: "Med · pri 2", key: "disp" },
      { name: "comm_task", kind: "Med · pri 2", key: "comm" }, { name: "log_task", kind: "Low · pri 1", key: "log" },
      { name: "idle", kind: "pri 0", key: "idle" }, { name: "mutex", kind: "held", key: "mutex", cls: "bad" }] });
    const sharedBtn = I.btn("Shared mutex: off", toggleShared);
    I.frame(box, { scene: s, analyzer: la, bar: [
      ["Events", I.btn("Press button (IRQ)", () => fire("button", false))],
      ["Tasks", sharedBtn, I.cap("Display load"), I.seg([[false, "Light"], [true, "Heavy"]], false, v => { m.heavy = v; })],
      ["Scheduler", I.cap("Inheritance"), I.seg([[false, "Off"], [true, "On"]], false, v => { m.inherit = v; }),
       I.cap("Time slice"), I.seg([[false, "Off"], [true, "On"]], false, v => { m.slice = v; })],
      [I.cap("Speed"), I.seg([[10, "1/100×"], [30, "1/30×"], [100, "1/10×"], [300, "1/3×"]], 10, v => { speed = v; }),
       I.cap("Labels"), I.seg([["auto", "Auto"], ["all", "All"], ["off", "Off"]], "auto", v => { labels = v; })]] });

    // ---- drawing
    const sig = () => ({ sensor: T.sensor.state === "run" ? 1 : 0, disp: T.disp.state === "run" ? 1 : 0, comm: T.comm.state === "run" ? 1 : 0,
                         log: T.log.state === "run" ? 1 : 0, idle: m.cur === idle ? 1 : 0, mutex: mtx.owner ? 1 : 0 });
    function render(now) {
      setT(dyn.tickB, "tick " + Math.round(m.now));
      // wires and the code
      cls(dyn.tickW, "w bus" + (I.hold(dyn.tickW, m.sw, 250) ? " on" : ""));
      cls(dyn.irqW, "w" + (I.hold(dyn.irqW, m.irqFlash, 200) ? " on" : ""));
      const hi = [];
      if (I.hold(code, m.sw, 300)) hi.push(1, 2);
      if (I.hold(dyn.irqW, m.irqFlash, 300)) hi.push(5, 6, 7);
      code.set(hi);
      m.sw = false; m.irqFlash = false;
      // task rows
      ORDER.forEach(k => {
        const t = T[k], r = R[k], used = Math.min(t.size, 48 + (t.ctx ? 64 : 0) + (t.state === "run" && t.key !== "idle" ? 24 : 0));
        const st = t.state === "run" ? "Running" : t.state === "ready" ? "Ready" : "Blocked";
        cls(r.rect, "row " + t.state);
        setT(r.sub, `pri ${t.base}${t.eff !== t.base ? " → " + t.eff : ""} · ${t.label}`);
        cls(r.st, "sx " + (t.state === "run" ? "run" : t.state === "blk" ? "blk" : ""));
        setT(r.st, st);
        setT(r.sd, t.state === "run" ? (t.key === "idle" ? "nothing to do" : `${t.rem} ms left`)
          : t.state === "ready" ? "waiting"
          : t.blk === "mutex" ? "on mutex" : t.blk === "irq" ? "until IRQ" : `until ${t.next} ms`);
        setT(r.sl, `stack ${used}/${t.size} B`);
        r.sf.setAttribute("width", (80 * used / t.size).toFixed(1));
        cls(r.sf, "sf" + (t.state === "run" ? " hi" : ""));
      });
      // ready lists
      RL.forEach(l => {
        const members = all.filter(t => t.eff === l.p && (t.state === "ready" || t.state === "run")).sort((a, b) => a.since - b.since);
        setT(l.txt, members.map(t => (t === m.cur && t.state === "run" ? "[" + t.name + "]" : t.name)).join("  "));
        cls(l.rect, "ready-l" + (members.length ? " has" : ""));
      });
      // mutex
      cls(dyn.mtx, "mtx" + (mtx.owner ? " held" : ""));
      setT(dyn.mtxA, "MUTEX · " + (mtx.owner ? "held by " + mtx.owner.name : "free"));
      setT(dyn.mtxB, "waiting: " + (mtx.waiters.map(t => t.name).join(", ") || "nobody"));
      setT(dyn.mtxC, mtx.owner && mtx.owner.eff !== mtx.owner.base ? "inherits pri " + mtx.owner.eff : "");
      // firmware card
      ram.set([
        `${I.k("uint32_t ")}xTickCount = ${I.v(Math.round(m.now))}`,
        `${I.k("TCB_t *  ")}pxCurrent  = ${I.v(m.cur.name)}`,
        `${I.k("uint8_t  ")}uxPriority = ${I.v(m.cur.eff)}`,
        `${I.k("TCB_t *  ")}mutexOwner = ${I.v(mtx.owner ? mtx.owner.name : "NULL")}`,
        `${I.k("uint32_t ")}uxSwitches = ${I.v(m.switches)}`]);
      uart.render();
      la.draw(m.now);
      co.update(now, labels);
    }

    I.loop({ keep: () => [m, T, mtx], tick: 1, speed: () => speed, every: 1,
      step(dt) { step(dt); },
      sample() { la.setSecs(Math.max(30, speed * 6)); la.push(m.now, sig()); },
      render });
    box._demo = { m, T, mtx, fire, toggleShared, setSpeed: v => { speed = v; }, setInherit: v => { m.inherit = v; }, setSlice: v => { m.slice = v; }, setHeavy: v => { m.heavy = v; }, setLabels: v => { labels = v; } };   // for tests
  }

  I.register("rtos", mount, CSS);
})();
