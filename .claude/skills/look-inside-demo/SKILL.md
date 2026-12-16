---
name: look-inside-demo
description: Build or restyle a "Look inside" device demo (inside/<device>.html), the interactive, animated pages that open up an everyday device and show its pins, signals and firmware. Use when asked to make a new Look inside page or example, add a device to the inside/ gallery, or clean up or restyle an existing one. Covers the design rules, the shared kit assets/inside.js, the page template and a headless screenshot/test script.
---

# Look inside demos

Read this whole file before starting each device, even if you built one earlier in the session.

A Look inside page is an **interactive demo, not a lesson**. It has the course's look (colours, fonts,
buttons) but none of the lesson structure: no goal box, no long explainer, no quizzes. A learner who
has not started Part 1 should be able to play with it and see what happens inside the device.
The reference implementation is `inside/elevator.html` with `assets/inside-elevator.js`.
Open both before writing a new one.

## 1. What a page contains

Only these, in this order:

1. The nav (`← Course index`, `Look inside`), `p.lesson-meta` "Look inside · N", `h1` "Inside a/an
   <device>", a `.subtitle` of a few words, and **one or two sentences** saying what the scene shows.
2. One `<div class="widget <device>">`: the demo.
3. `h2` "Things to try" and a `ul.try` of 3 or 4 cards: `<li><b>Short title</b>One or two sentences.</li>`.
   Each card is something to click, and what to watch while doing it.

`<body class="demo">` makes `main` wide (72rem) and styles `.try` (course.css, end of file).
No `.source`, no `.ask`, no quiz, no "where the course teaches it" table: the lesson links live in
the callouts and the firmware card.

Two kinds of page share the index: **devices** (`Look inside · N`, a product opened up) and **real hardware**
(`Look inside · real hardware`, shown under that heading; one idea such as PWM or DMA, with no product). Such a
page (called a concept page below and in the scripts) draws only the hardware
the idea needs (a chip's blocks, registers, memory words, a bus) and usually goes one level deeper than a device
page: real register names, addresses and instructions from a lesson or a course build. `inside/reset.html`
(the lesson 42 build stepped instruction by instruction) and `inside/registers.html` are the references.

## 2. What the demo contains

One widget card built with the kit, in this layout. The viewBox is 1200 wide; height as needed (about 600 to 660).

- **Toolbar** (`I.frame` `bar`): two rows. The first holds the demo's own controls in titled sections,
  2 or 3 of them: each section is an array whose first item is its title, e.g.
  `["Keypad", ...pills]`, `["Oven", startBtn, stopBtn]`, `["Break it", I.cap("Watchdog"), I.seg(...)]`.
  Group by what a control acts on (the device's own inputs, the world, the firmware, faults to inject),
  not by kind; name a section after that thing, in one or two words. Inputs are round `I.pill` buttons
  (they light up with `.lit`), actions `I.btn` (destructive or safety ones get `"stop"`; disable a button
  when it can do nothing). Put the `Speed` and `Labels` pairs (`I.cap` + `I.seg`) in any section: the
  kit takes them out and builds the second row from them, always the same: **Pause**, **Back**, **Step**,
  Speed, a line that says what the last Step or Back did, Labels. Labels is always `Auto | All | Off`,
  default Auto. Never build your own Pause, Play, Back or Step, and never name a demo button "Pause".
- **Step** plays the model at the chosen speed, so the traces draw, the code highlight moves and the parts
  move exactly as in Play, and pauses it by itself at the next **step point**; pressed again while it plays,
  it jumps there. A step point is a UART log line or `I.mark("text")`, made by the model in `step()` (or by a
  button's handler); its text is what the line beside Speed shows, so write it as a short sentence that says
  what happened and why it matters ("TIM2 taken: 8 registers of main pushed", "sample 9: Vin 1.65 V → code
  127", "CNT = CCR1 = 500: compare match, the pin goes low"). Choose the points per demo so each Step tells
  something: an interrupt taken or returned, a sample converted, a frame field on the wire, a sector
  written, a task switch. Not every line of code, instruction or pin edge (the reset demo marks SP, PC,
  SystemInit, each .data word, .bss done, each line of main, not each instruction). Log a line `quiet`
  (`log(txt, true)`) when it only repeats a point or would split one event in two. When the model waits for
  the learner, give the loop `idle: () => true-when-nothing-will-happen`, so Step says "nothing happens until
  you press something" at once instead of playing 20 s. Only give a demo Step where its firmware does
  separate things a learner can follow one by one. A continuous process (a 100 Hz control loop, water
  heating, wheel slip under CAN traffic every few ms) gets `I.frame(box, { step: false, ... })`: Pause only,
  no Back, no Step; do not invent marks to force one (drone, kettle, brakes).
- **Motion the kit gives for free**: the lit code lines are one bar that slides between lines; a RAM line
  whose value changes after holding still 0.5 s glows (so pass the same markup when nothing changed); the
  newest UART line slides in; a state machine pulses the new state and flows the edge it took; while
  paused, the analyzer ticks each step point in its window. A label drawn over a line gets class `halo`
  (outlined in the background colour). Do not name scene classes after the kit's HTML classes (`run`,
  `bar`, `said`, `seg`, `pane`, `sec`, `tx`, `dot`): a demo's CSS would reach the toolbar.
- **Keys** come with the run controls: with focus in the demo, → Step, ← Back, Space or P Play/Pause
  (the kit makes the box focusable). A demo needs no key code of its own for these.
- **Line numbers**: `I.code` draws them in a quiet gutter and starts the code 15 px further right, so keep
  every line within the card (about 44 characters at the usual width). `nums: false` for a listing that
  has addresses of its own or whose `<text>` elements the demo rewrites by index.
- **Back** puts back the step point before this one, at once: the loop saves the state at each step point
  (a few per frame at most) and before each Step (200 at most). It saves the analyzer traces and UART logs by
  itself; the demo names the rest in `I.loop`: `keep: () => [m]` (objects, restored in place) and, for
  loose `let`s the model reads, `vars: { get: () => ({ a, b }), set: v => ({ a, b } = v) }`. So keep the
  model in `m`; caches that only spare DOM writes need not be kept. Button labels and lit or disabled
  states must follow the model in `render()`, not only in the click, or Back leaves them stale. A setting
  (a `I.seg` of the demo, not Speed or Labels) clears the history by itself; a button that toggles a
  setting kept outside `m` calls `I.setting()`.
- **Scene, left about two thirds**: the physical device drawn simply (rects, lines, a few
  symbols), every sensor and actuator wired to **one chip** with labelled pin stubs (`I.chip`). Pins
  are named in capitals as in firmware: `FLOOR[3:0]`, `PWM`, `ESTOP`. Inputs come in on the left or
  bottom edge, outputs leave from the top or right, and wires never cross where you can route around.
  A 4-bit group is one `w bus` wire.
- **Firmware card, right third** (`I.card` with `from: CHIP`, dashed zoom lines): sections separated
  by rules (`I.section`), each with its lesson link at the right:
  1. the logic: a state machine (`I.stateMachine`) or the running lines of a short C loop (`I.code`)
  2. `RAM`: 5 to 8 variables with C types, values in accent, bit fields as `I.bits(...)` (lesson 20)
  3. `UART LOG` (lesson 53): the newest 6 events, `[  12.34] IDLE → MOVING  target 3`, `irq: ...`
- **Callouts** (`I.callouts`): cards with a mono title, 2 to 4 short lines, the lesson links on the
  last line, and a leader line with a dot at the exact wire, pin or part they explain. Auto mode shows
  one when its signal changes (`co.show(id)`) or the pointer is over the part (`co.hot(el, id)` on the
  part or on an `I.hotspot`). The kit keeps Auto calm: at most the 2 newest cards at once (the hovered
  one always shows), and a card that was shown rests 15 s before `co.show` can bring it back, so a
  signal that changes all the time does not keep its card up. A card that does not apply in a mode
  (I2C pull-ups on a UART link) is turned off with `co.use(id, false)`; All mode skips it too.
  Place them in free space: a left lane (x 8 to 165) for the device side, gaps between the device and
  the chip, the strip under the scene. Check them in **All** mode: no card may cover another or hide a
  moving part that matters, no leader may cross a card, a label or a line of text (route it through a
  gap, straight if you can), and every dot sits on the part it names, not in the air beside it.
- **Logic analyzer** (`I.analyzer`) under the scene: 4 to 6 lanes named like pins, with a kind
  (`in · active low`, `PWM out`, `ADC`, `in · IRQ`). Types: `dig`, `pwm` (drawn with a slowed period,
  and the note says so), `ana` (a line, `max` sets the scale). The window is a few seconds of sim time.

Wire and part states: idle wires are dim (`w`); a wire whose signal is active gets `on` (accent,
moving dash); a part that is on gets `box on` or its own class. Use `I.cls(el, c)`, which only writes
when the class changes, so the dash animation does not restart every frame.

Colours, only the course tokens: accent for active signals and the current state, `--warn` for
PWM and heat, `--bad` for faults, alarms and safety stops, `--good` for OK states. Never hard-code hex.

## 3. Firmware model and honesty

- Write the device as firmware: a `firmware()` pass every tick (10 ms is typical), reading inputs
  and setting outputs, plus a separate `physics(dt)` for the world. The scene, RAM, log and analyzer
  show only what that model computes, so they always agree.
- Use course terms exactly (GLOSSARY.md): active low, pull-up, debounce, interrupt, duty cycle,
  state machine, ISR, endpoint. Pin and variable names look like real firmware.
- Numbers that are made up for the picture (speeds, times, sizes) are fine, but say in the script's
  header comment that they are illustrative, and never present them as a product's real values.
  Any hardware or protocol fact stated as fact must come from a lesson that already cites it, or
  from a primary source you have read (a datasheet or a specification, with its section). Prefer
  linking the lesson to stating the fact.
- Never name, imitate or brand a real product or company. The device is generic.
- Every callout and section links the lessons that teach that part. Find lesson numbers with
  `grep -n '"number"\|"title"' assets/manifest.js`; the kit turns numbers into links from the manifest.

## 4. The kit (assets/inside.js), in brief

```js
const I = window.Inside, S = I.S, cls = I.cls;
I.chip(svg, { x, y, w, h, name, sub, labelAt: [x, y], left: [[y, "PIN"]], top: [[x, "PIN"]], right, bottom });
I.card(svg, { x, y, w, h, from: CHIP });
I.section(svg, { x, x2, y, title: "RAM", lessons: [20], sep: true });
const sm = I.stateMachine(svg, { w, h, states: { A: [x, y] }, paths: { "A>B": "M.. H.." }, labels: [[t, x, y, "mid"]], stop: ["FAULT"] });
sm.set(state, "A>B");                     // light the state and the last transition
const code = I.code(svg, { x, y, w, lines: [...] }); code.set([1, 2]);
const ram = I.ram(svg, x, y); ram.set([`${I.k("uint8_t ")}calls = ${I.bits(v, 4)}`, `... = ${I.v(42)}`]);
const uart = I.uart(svg, { x, y, n: 6, empty: "waiting…", fmt: t => ... }); uart.log(t, "text"); uart.render();
const co = I.callouts(svg, [[id, x, y, w, "Title", ["line", "line"], [52, 57], [tx, ty] or () => [tx, ty]]]);
co.hot(element, id); co.show(id, ms); co.use(id, on); co.update(now, labels); co.raise();
const la = I.analyzer({ secs, note, label: ago => "..", lanes: [{ name, kind, key, type, period, max, cls }] });
la.push(t, sig); la.draw(t);
I.frame(box, { bar: [["Section", ...], ["Section", ...]], scene: svg, analyzer: la });   // Speed, Labels: any section
I.mark("TIM2 taken: 8 registers pushed")    // a step point: what happened, in words (a UART line is one too; log(txt, true) is not)
I.loop({ keep: () => [m], tick, speed: () => speed, every: 2, step(dt) {...}, sample() {...}, render(now) {...} });
// for Back: keep (objects restored in place), vars: { get, set } for loose lets; I.setting() for a toggled setting
// optional, for Step: idle: () => bool (nothing will happen until the learner acts), stepMax (sim units a
// second press of Step may run at once); I.code(svg, { ..., nums: false }) for a listing without line numbers
I.register("device", mount, CSS);           // CSS: only device parts, scoped as .device .part
I.hold(key, on, ms = 150)                   // true while on, and ms of real time after: short pulses stay visible
I.steady(key, value, ms = 120)              // value to draw; changes only after the drawn one showed for ms
box._demo = { m, ...actions, setLabels: v => { labels = v; } };   // for tests
```

Sim time can be in any unit (seconds, or milliseconds for fast devices); `tick`, `speed` and the
analyzer's `secs` and `label` all use that unit. For very fast things (a key matrix scan, a bus
frame), offer slow-motion speeds like `1/1000×` and say on the toolbar which one is real time.

## 5. Workflow

1. Read this file and the elevator files. Pick the device's 4 to 8 parts and the lessons for each.
2. Lay out the coordinates on paper first (zones above). Route every wire; list the free spaces for callouts.
3. Write `assets/inside-<device>.js` (copy the elevator's skeleton) and `inside/<device>.html` (template
   below). Scripts in order: manifest.js, course.js, inside.js, inside-<device>.js.
4. In `inside/index.html`, make the device's entry a link and give it a tag listing its parts.
5. Screenshot with all labels and a scripted scenario, look at it, fix, repeat:
   ```bash
   python -I .claude/skills/look-inside-demo/scripts/shoot.py inside/<device>.html --out <scratchpad>/shots \
     --ms 12000 --do "D.press(1); await W(3000); log('state', D.m.state);"
   ```
   Add `--mobile 390 --size 600x2300` for a phone (headless Edge will not size a window that narrow, so the
   page goes in an iframe). Read the PNG. Check: no text overlaps text, no callout hides the moving part, wires do not run
   through labels, the analyzer shows the scenario, no JS errors. Then `--labels auto` for the default
   look. Use `--do` with `log()` to assert the firmware behaves (states, values) in 2 or 3 scenarios.
   Check for flicker and jumping text with the scenario running: append `{ $(cat scripts/flicker.js) }` and
   `{ $(cat scripts/jitter.js) }` to `--do` (each in braces, so both fit in one run). Run it at the default and the
   fastest speed. Text past the card's right edge is the other common glitch: measure `getBBox()` of the card's texts.
   The flicker check, in detail: append `scripts/flicker.js` to `--do`
   (`--do "D.press(1); await W(500); $(cat .claude/skills/look-inside-demo/scripts/flicker.js)"`). It lists
   every element whose class changed 20 or more times in 4 s, or held a state under 80 ms 3 or more times;
   wrap the condition in `I.hold` (a pulse) or `I.steady` (a value with short gaps, a code highlight).
6. `python -I tools/maintainer/check_course.py` must pass (it does not scan inside/, but the index is shared).
7. Commit on the feature branch, one device per commit.

## 6. Page template

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Inside a kettle · Embedded Systems Course</title>
  <link rel="stylesheet" href="../assets/course.css">
  <script src="../assets/theme.js"></script>
</head>
<body class="demo">
<nav class="course-nav"><a href="../index.html">← Course index</a><a href="index.html">Look inside</a></nav>
<main>
  <p class="lesson-meta">Look inside · 2</p>
  <h1>Inside a kettle</h1>
  <p class="subtitle">A thermistor, the ADC and a PWM heater</p>
  <p>One or two sentences on what the scene shows.</p>

  <div class="widget kettle"></div>

  <h2>Things to try</h2>
  <ul class="try">
    <li><b>Title</b>What to click, and what to watch.</li>
  </ul>
</main>
<script src="../assets/manifest.js"></script>
<script src="../assets/course.js"></script>
<script src="../assets/inside.js"></script>
<script src="../assets/inside-kettle.js"></script>
</body>
</html>
```

## 7. Pitfalls already hit

- Headless Edge never fires requestAnimationFrame; shoot.py replaces it. Real browsers are fine.
- A hotspot drawn after a clickable part swallows its clicks: append clickable parts after the hotspots,
  and call `co.raise()` last so cards sit above everything.
- Text widths for layout: mono 11 px is about 6.6 px a character, sans 10.5 px about 5.4. A callout
  150 wide fits about 26 characters a line. SVG text does not wrap: break lines yourself.
- Aligned columns in RAM lines need `xml:space="preserve"` (the kit sets it) and padded names.
- Keep labels off wires: put a pin or part label beside the wire, not on its path; check the screenshot.
- Moving parts (a car, a print head) need callout targets as functions, and hotspots inside the moving group.
- A state that changes faster than about 60 ms of screen time (a scan row at real speed) flickers: each frame
  catches a random value and restarts the wire's dash animation. At those speeds draw the aggregate steadily
  (all rows in a dim `scan` style, columns lit from the matrix state) and say which speed shows the detail.
- The mono font has ligatures (`|=` drawn as one glyph); the kit turns them off for the SVG. Keep it that way:
  code must show what you would type.
- Only firmware variables go in RAM. A quantity of the world (food temperature) goes in the scene.
- Text whose position depends on a count that changes each cycle jumps up and down (the brakes' arbitration note
  moved with 5 or 6 rows). Give such text a fixed slot, and show a representative snapshot, not every cycle.
- Speed must go slow enough to follow one event. If the thing happens in microseconds or milliseconds, offer
  slow-motion speeds (`1/1000×`, `1/100×` …) and label one `1× real`. Start at a speed where one cycle takes a
  second or two on screen. Keep the analyzer's window a few wall seconds long at every speed with
  `la.setSecs(k * speed)` in `sample()`, and switch to drawing averages when the window holds too many periods.
- Then check Step: pause, do the page's main action, press the Step button ten times and wait for each to
  pause, logging `box.__run.said` and the model time. Each Step should play visibly and stop at a point
  that tells something; if it stops on near-duplicates (an empty keyboard row while a key settles), mark
  less; if it plays for long with nothing to show, mark the event in between or add `idle()`. Then press
  Back three times: each must give exactly the model the matching Step started from (compare `JSON.stringify(D.m)`), and the buttons
  must show that state.
- When something is too fast to follow on screen (a counter wrapping 1000 times a second), say so in the scene
  ("too fast to follow, slow down") instead of drawing a flickering value.
- Test every claim in "Things to try" with `--do` and numbers before writing it: the first drone gains were all
  sluggish, and "High P oscillates" was false until the model was retuned by simulation.
- Use real values where a lesson or a course build gives them (addresses from the map file, IRQ numbers from the
  device header, register names from the reference manual the lesson cites), and say in the header where they
  came from. Draft agents invented a GPIO block and a startup order; both were wrong.
- Never wire a load's own supply straight onto an MCU pin, even in a "what goes wrong" mode: show the mistake
  the lesson teaches (too much current from the pin's own supply), not a different one.
- Narrow screens (up to 50rem) get a layout of their own from the kit: the scene is cropped to the device
  side and scrolls sideways, and everything drawn inside the `I.card` rect moves to a pane below. The kit
  finds the card's elements at mount by where they are drawn, so a group that is empty at mount and filled
  later in the card (like the brakes' arbitration rows) needs `"data-x": x` to be found. Check every
  demo at phone width with `shoot.py --mobile 390` (and 768 for a tablet); the desktop view must not change.
- Rewrite `innerHTML` only when the string changed.
- Analyzer lanes read a `sig` object pushed in `sample()`; push every 2 to 5 ticks, not every frame. In slow motion
  the loop also samples once per frame that stepped, and `draw()` moves the trace on between steps by watching how
  its clock advanced, so pass `push()` and `draw()` the same clock (a clock that pauses, like the bus frame's, is fine).
- Clicking an input while a safety stop is active should log why nothing happens, not fail silently.
- Device CSS must not reuse the kit's class names (`hot`, `cap`, `co`, `w`, `t`, `box`, `card`, `chip`, `pin`,
  `st`, `arr`, `var`, `log`, `lan`, `grid`, `code`): a part classed `hot` turned every hotspot opaque. course.css classes
  (`win`, `note`, `goal`, `steps`, `example`, `warning`) leak in too: a tspan classed `win` grew larger.
- Test every control mode with `--do` and numbers before the screenshot: the first brake model looked right
  but ABS changed nothing until a scripted stop-distance comparison showed it.
- A demo that compares two firmware strategies (encoder or time, poll or FIFO) teaches best: show both code
  listings with `I.code(...)` and toggle their `.g` display, and make the scene show the cost of the worse one.
