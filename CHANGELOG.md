# Changelog

Version numbers use MAJOR.MINOR.PATCH. The current version is in `VERSION`.

- **Patch** (0.1.0 to 0.1.1): fixes, wording, new widgets or quiz questions. Saved progress,
  bookmarks and project folders are unaffected.
- **Minor** (0.1.x to 0.2.0): structural changes. Lessons added, removed or renumbered, project
  folders renamed, or saved progress that needs migrating. From 0.0.11 on, the next structural
  release is 0.1.0.
- **Major** (1.0.0): the course is complete and stable. Every lab has been run end to end, in
  Wokwi or on a board; at least one learner has gone through the course; and the numbering is
  frozen, so links and saved progress stay valid.

## 0.3.2 (2026-12-17)

- **Code on iPhone.** Safari no longer enlarges code that scrolls sideways, so code is its normal size again
  and its lines stay level with their line numbers.

## 0.3.1 (2026-12-17)

- **Pause, Step and Back in the Look inside demos.** Step plays the demo at the chosen speed, with the traces,
  the code highlight and the moving parts going as in Play, and pauses it by itself at the next step point:
  something the firmware does that is worth stopping on, an interrupt taken or returned, a sample converted, a
  frame field on the wire, a task switch, a flash sector written. The line beside the speed says what it was.
  Pressed again while it plays, Step jumps there; where nothing will happen until you press something, it says
  so. **Back** returns at once to the step point before, with the scene, the code, the analyzer trace and the
  UART log together, up to 200 points back, also from where you paused while it played. The drone, the kettle
  and the brakes have Pause only: they are continuous processes with no next event worth a Step. With
  the demo in focus (click anywhere in it), → is Step, ← is Back, and Space or P is Play/Pause.
- **Line numbers on code.** Every code block of three lines or more in the lessons has quiet line numbers in a
  gutter that stays put when the code scrolls sideways, and the copy button and a selection leave them out.
  Logs, tool output and shell commands have none. The code panels of the Look inside demos are numbered too.
- **Demos that show what moves.** The lit lines of code are one bar that slides to the next lines; a RAM
  value that changes after holding still glows for a moment; the newest UART line slides in; a state
  machine pulses the new state and shows the transition it took; a bit on a bus wire carries its 1 or 0.
  Brake lines that crossed, the elevator's travelling cable, and labels that touched in five scenes are
  redrawn. All of it respects the system's reduce-motion setting.
- **Tidier demo toolbars.** The first row groups each demo's own controls in titled sections (the device, the
  world, the firmware, faults to inject); the second row is always the same: Pause, Back, Step, Speed and Labels.
- **Callouts checked on all 19 demos.** Cards moved so no leader crosses another card, a label or the scene's
  text, and every dot sits on the part it names. A card that does not apply (I2C pull-ups on a UART link) no
  longer shows. In Auto at most the two newest cards show at once, and a card rests 15 s before it can come
  back, so a busy signal no longer keeps its card up.
- **No magenta flash when a glossary box opens on an iPhone.** The box's text no longer comes in from a blur on
  iOS, where the blur could show for a frame as a magenta strip before it was drawn.
- The course index links the Look inside gallery as "All demos →".

## 0.3.0 (2026-12-16)

- **Part 10, Machine Learning on a Microcontroller** (lessons 118 to 124, Checkpoint 10 and Lab 7). One
  pipeline for any sensor, from collecting data to a model running in plain C on the Pico 2, with motion,
  vibration and sound as the examples. The Electives are now Part 11 (lessons 125 to 128) and the Capstone
  Part 12 (lessons 129 to 136); Next steps is lesson 137. Saved progress, exported progress files and old
  lesson addresses move to the new numbers.
- **Two bench labs for Part 10:** gestures from a real IMU (bench lab 18) and a wake word from a real
  microphone (bench lab 19). The capstone on the bench is now bench lab 20; its old address still opens it.
- **Figures that show the models at work** in lessons 120 to 124: features of two motions, a spectrogram,
  nearest centroid against nearest neighbours, the trained decision tree, anomaly scores, the network's
  layers, max pooling, int8 codes on the number line and overlapping windows over a gesture.
- **Glossary words open only in their own sense.** An entry can name the parts where it applies and the
  phrases where the word means something else, so "your task" no longer opens the RTOS task.
- **Python code is highlighted,** for the numpy scripts of Part 10.
- **The arrows of the example rows hide when the pointer leaves.** A clicked arrow kept focus, which kept
  the row's other arrow showing after the pointer had left.

## 0.2.2 (2026-12-15)

- **The glossary box opens from the word's underline as one line.** The underline and the box's stripe
  were two lines drawn over each other, so at some zoom levels and on phones they sat a pixel apart, and
  near the right edge the box moved left and lost the underline altogether. Now the underline itself runs
  on: a little past the start of the word (further when the box has to move left), round a corner and down
  the box's left side, at one thickness and with round ends. The box opens sideways only once the line is
  at full height, and the whole opening is about 30 % faster. Near the bottom of the screen the page scrolls
  up just enough for the box to fit under the word instead of opening it above, and on a phone the box
  keeps its full width, no longer closes when the address bar shows or hides, and waits for the underline a
  tap starts.
- **Names with underscores in glossary definitions.** `uint8_t`, `GPIO_BSRR_BR13`, `K_THREAD_DEFINE`,
  V_GS and 19 others showed part of the name in italics and lost the underscores; the 23 definitions now
  show them as written.
- For maintainers: `design.html` shows only the shared design (colours, text, boxes, controls, motion,
  glossary words, the widget frame) and no longer lays out the index, the checkpoints or each widget, and the
  planning notes for 0.2.0 (`COURSE-REVIEW-0.2.0.md`) are removed.

## 0.2.1 (2026-12-15)

- **Old addresses open the right page.** A link, bookmark or search result from an older version that
  named a lesson by its old number ended on GitHub's "Page not found". The course now has a page of its
  own for addresses it does not know, which sends a renumbered lesson to its new address, keeping the
  section after `#`; a lesson that was split goes to its first part, and a removed page to the index it
  was listed in. Checked for all 110 lesson and page addresses that releases since 0.0.1 published and
  that no longer exist.
- **Search uses the current index.** The browser could keep the search index of an older version for a
  while after a release, so results pointed at lessons under their old numbers. The search now asks the
  server each time whether its files changed, which costs one small request when they have not.
- The bench lab 12 starter README no longer links a glossary entry by hand (it was left over from 0.2.0
  and stopped the first 0.2.0 deploy).

## 0.2.0 (2026-12-15)

- **New lessons, and the lessons after them renumbered.** The course grows from 121 to 130
  lessons. Compared with 0.1.6, lessons 60 to 63 move up one, 64 to 84 up two, 85 to 93 up three,
  94 to 103 up four, 104 to 107 up six, 108 up seven and 109 to 121 up nine, with their project
  folders. Saved progress, checkpoint scores and estimates move to the new numbers on the first visit.
  - **60 Motors and motor drivers**: an H-bridge and shoot-through, the DRV8833's forward, reverse,
    coast and brake, PWM in fast and slow decay, stepper motors and the A4988's STEP and DIR, step
    timing and a constant-acceleration ramp. The project `projects/0060-stepper` turns a stepper four
    revolutions each way with a ramp timed by an SDK alarm.
  - **65 DMA on the RP2040**: a channel's four registers, transfer size and increments, the data
    request that paces it, the ADC's FIFO and DMA checklist, and a write ring buffer. The project
    `projects/0065-adc-dma` captures ADC samples at 1 kHz into RAM while the CPU stays free, then keeps
    the newest 64 in a ring. ADC-paced DMA now runs in Wokwi's RP2040, which it did not in October.
  - **87 Multicore faults and clock domains** (no project): which core takes a fault, how the other
    core finds out, spinlocks left held by a core that stopped, restarting one core or the chip,
    timestamps from cores at different clocks, and raising a core's clock safely.
  - **97 Hardware trace**: an event trace in a RAM ring buffer, unwrapping 16-bit timestamps,
    reading a timeline, DWT, ITM and SWO on the Cortex-M3, and the FreeRTOS trace hooks. The
    project `projects/0097-trace-buffer` records a trace on the Blue Pill in Wokwi.
  - **108 Wireless basics** (no project): power levels in dBm, free-space path loss with a worked 10 m
    link, why the radio's on-time sets battery life, BLE's channels and advertising, GAP roles,
    connection interval and peripheral latency, GATT services, characteristics, notifications and
    indications, and a coin-cell tracker's power budget. Wokwi simulates the Pico 2 W's Wi-Fi but not
    Bluetooth, so this lesson has no project.
  - **109 Networking on the Pico 2 W**: the CYW43439 and its driver, joining as a station, DHCP, DNS,
    ARP, IP and TCP, MQTT's packets, topics and quality of service with a byte-by-byte PUBLISH, and
    lwIP's callbacks. The project `projects/0109-wifi-mqtt` connects to Wokwi's Wi-Fi and makes an
    MQTT round trip through a public test broker.
  - **114 IMU and sensor fusion** (optional): the MPU-6050's registers and a burst read, accelerometer
    tilt with atan2, gyro integration and how a bias becomes drift, and a complementary filter with its
    time constant. The host project `projects/0114-fusion-host` tests the filter, and
    `projects/0114-imu-pico` reads the sensor over I2C in Wokwi and prints the fused angle.
  - **116 Closed-loop motor control**: encoder position and speed across the 16-bit wrap, a
    first-order motor model, a trapezoidal profile, a position loop around a speed PI with gains from
    the model, and speed and acceleration feedforward. `projects/0116-motor-host` runs whole moves on a
    simulated motor; feedforward cuts the worst following error from 97 counts to 6.
  - **117 The FPU, CMSIS-DSP and an FFT** (optional): float on the RP2040's ROM routines and on the
    RP2350's FPU, seen in the disassembly, the DFT and its bins, the FFT's butterflies, leakage and the
    Hann window, and CMSIS-DSP's real FFT. `projects/0117-fft-host` tests a radix-2 FFT against the
    DFT, and `projects/0117-fft-pico2` finds 50 Hz hum in Wokwi on a simulated Pico 2.
- **Parts 9 to 11.** Part 9 is now *Signals, Motion, and Control*. Its four optional overview lessons
  (KiCad, Embedded Linux, Rust, functional safety) form a new Part 10, *Electives*, and the capstone
  becomes Part 11.
- **Trace explorer** (`assets/tracelog.js`): paste a trace or pick an example (late samples,
  interrupt storm, priority inversion), zoom, measure with two cursors and read the longest run and
  gap of each lane.
- Checkpoints 6, 7 and 8 have questions on lessons 87, 97, 108 and 109; the glossary has 29 new terms
  for them, and 13 more for lessons 114, 116 and 117.
- **Checkpoint 9** for Part 9 (lessons 113 to 117): 18 questions, and a bank of 50 for your own tests.
- **Setup** fetches the Pico SDK's CYW43 driver and lwIP as well as TinyUSB, for the Pico 2 W
  projects; run `tools/setup.py` again to add them to an existing install.
- **The help box at the end of each page no longer speaks of "the AI agent in this workspace".** The course
  does not come with one: the box now says "Stuck? Ask an AI assistant" and suggests a question for an
  assistant you open in the course folder yourself (README, setup step 5). The index and lesson 4 say the same.
- **Glossary on the page.** In lessons, labs, checkpoints and bench labs, every word or phrase with a
  glossary entry has a tiny dot after it, which drops and stretches into an accent underline on hover. A click
  turns the underline down through a rounded corner into the accent stripe of a box with the definition,
  instead of leaving the page: the box wipes open while the stripe is still growing, and its text comes into
  focus as the wipe passes. The box adds only what the word leaves out, such as the abbreviation (MCU for
  microcontroller), and does not repeat the word. Esc or a click elsewhere plays it backwards, a little quicker.
  The words are found by code from `GLOSSARY.md`, with
  abbreviations and their expansions; entries that only make sense in one context, such as "Commit (git)",
  are not marked. The lessons no longer link glossary terms by hand: their 477 glossary links are gone, and
  `check_course.py` rejects new ones.
  For maintainers: `build_reference.py` writes `assets/glossary.js`.
- **One motion for everything that opens.** The glossary box's motion now runs through the course: on
  opening a page the blocks on screen come into focus one after another, wherever it opens (at the top,
  at a #link, or after a reload or Back), and the index's demo cards follow one by one; a fold's heading
  line runs across in the accent colour, the fold slides open to its height and its content comes into
  focus, and shutting it eases closed while the content fades; quiz cards and checkpoint questions come in
  block by block with their answers staggered, feedback and hints wipe in, the checkpoint's progress bar
  grows from one question to the next, and its result fills its bars and lists its lessons in turn; the
  search list grows down. Once an animation ends nothing of it stays on the page; with reduced motion set
  in the system, none of it runs.
- **Glossary duplicates merged.** Eight terms that two lessons had defined separately (thermal resistance, gate
  charge, HAL, object file, deadline, SIO, UART and overrun error) now have one entry each, and the "STAR
  method" entry is gone: the course has no career material.
- **The bench section on the course index** is two folds, closed until opened and remembered after: *What
  you need*, a spreadsheet-style table with row numbers, costs and a total, and *The labs*, one numbered card
  per lab with its tools and parts. The note after each part lists its bench labs as numbered cards, with the
  title on hover.
- The power-budget calculator (`assets/budget.js`) takes a lesson's own values and preset buttons from
  `data-` attributes.
- **Look inside: devices and real hardware.** The gallery is split in two on the course index and in `inside/`.
  On the course index each group is one row of cards, as wide as the text, that scrolls sideways; the ends
  fade out (with an arrow button on desktop) while more cards are hidden past them.
  The gallery page `inside/index.html` shows every demo as a card with its icon and full description.
  - **Devices** (9): the keyboard, kettle, bottling line, car's brakes, microwave and elevator, plus three new
    ones: **wireless earbuds** (a radio link into an RX ring, a DMA ping-pong feeding I2S, single vs double
    buffering), an **item tracker** (sleep and BLE advertising, UWB ranging, the coin-cell budget) and a
    **drone** (IMU over SPI, a complementary filter with its estimate drawn beside the true attitude, a PID loop
    with four gain presets, a low-battery landing).
  - **Real hardware** (10), each going one level deeper than a device page, into the chip's registers, buses
    and memory: **from reset to main** (the lesson 42
    build stepped one instruction at a time, with its real addresses, registers and memory words, and four bugs
    to switch on), **registers and the memory map** (the RP2040 SIO registers bit by bit, the bus accesses of
    `|=` against SET/CLR, an interrupt that loses an update, volatile), **driving a load**, **interrupts** (the
    NVIC, the eight-word stacked frame, EXC_RETURN, IPSR, nesting and tail-chaining), **PWM** (the counter,
    compare and preload from 1/1000× to real time), **ADC sampling** (successive approximation bit by bit,
    resolution, averaging, aliasing), **serial buses** (one byte over UART, I2C and SPI with shift registers and
    a field-by-field frame), **DMA** (the channel's CNDTR, HT and TC), **RTOS scheduling** (priority inversion
    and inheritance) and the **firmware update**, moved here from the devices.
  - Removed: the 3D printer, the electric toothbrush and the fitness tracker.
  - Every demo can now run slow enough to follow one event; the shared kit's analyzer can change its window
    (`setSecs`) to follow the speed.
  - The logic analyzer scrolls smoothly in slow motion. It used to stand still for several frames and then jump,
    because a slow demo advances its clock only every few frames and sampled even less often; the kit now samples
    once per frame and draws the trace between steps.

## 0.1.6 (2026-12-11)

- **Look inside demos on phones and tablets.** On screens up to 50rem wide the device drawing keeps
  a readable size and scrolls sideways, starting where the device begins; the firmware card (state
  machine or code, RAM, UART log) moves to its own pane below; the logic analyzer redraws narrower so
  its lanes stay readable; and toolbar captions stay on the same line as their controls. The desktop
  view is unchanged.
- For maintainers: the demo screenshot script takes `--mobile W` to render a page at phone width.

## 0.1.5 (2026-11-25)

- **Look inside: ten animated device demos** in `inside/`, before Part 1 or as a reminder later: a
  keyboard, a kettle, a bottling line, a fitness tracker, a 3D printer, a car's brakes over CAN, a
  microwave oven, an elevator, a firmware update and an electric toothbrush.
  - Each one is a demo, not a lesson: press the device's buttons and watch its pins, signals and
    firmware (state, RAM, UART log) change, with a logic analyzer underneath.
  - Callouts name each part in the course's terms and link the lessons that teach it.
  - Illustrative numbers are marked as such in each script; nothing names a real product.
- **The course index opens with the demos**, ten cards with an icon each.
- **Course map** replaces "What's where" and "How to use it": the steps of a lesson (read, open
  the starter, build, run, compare) and a folder tree of the repository, with the clone, quiz,
  bench lab, optional lesson and progress export notes kept.
- For maintainers: the `look-inside-demo` skill in `.claude/skills` holds the demo layout, the
  shared kit `assets/inside.js` and scripts that screenshot a demo and check it for flicker,
  jumping text and overflowing text.

## 0.1.4 (2026-11-13)

- **Every lesson, lab and bench lab rewritten in one voice.** The prose is new; the facts,
  numbers, sources, steps, code, figures, widgets and quizzes are unchanged.
  - Headings name the topic.
  - The page title is the topic, and the subtitle is a short phrase.
  - Common mistakes are listed as symptom, cause and fix, each under its own heading.
- **Numbered formulas.** Key formulas stand on their own line with a number, and the text explains each one.
- **Fact fixes found while rewriting.**
  - Lesson 111 no longer has career content.
  - Lesson 114 states the rate-monotonic bound correctly.
  - Lesson 117 says which of lessons 118 to 120 add Modbus, the bootloader and CI.
  - Bench lab 14 no longer says the Wokwi stage reaches runs 2 and 3: the simulator never resets
    on the watchdog, so the notes are read on the board.
  - Several cross-references now name the section they point to.
- For maintainers: the `lesson-writing` skill in `.claude/skills` holds the lesson format and the writing style.

## 0.1.3 (2026-11-11)

- Lesson 108's balancing cart: the live traces stay inside their boxes; they no longer run over
  the axis numbers or the panel names.

## 0.1.2 (2026-11-10)

- Lesson 108's PID demo is now a **balancing cart**: a pole on a cart that the learner tunes
  (kp, ki, kd), pushes, and moves by dragging its target. Presets show P alone falling, too little
  D, too weak or too strong P, too much I and every gain at maximum, beside wind, noise and a slow
  controller. The motor lags and the sensor is noisy, so maxing every gain fails; **Run the test**
  scores a 20 s run (a push, two moves, a steady wind) out of 100 and keeps your best. The heater
  table and project are unchanged.
- `design.html`: every reusable design element on one page (colours, text, boxes, folds, code,
  quizzes, index and checkpoint pieces, live widgets), with a colour tuner that copies the
  `:root` lines for `course.css`. For maintainers: kept in the repo, not on the website.

## 0.1.1 (2026-11-10)

- **Light and dark themes.** A theme button in the top bar (top right on the course index) switches
  between Dark, Light and Auto, which follows the system setting. Dark is the default; the choice is
  saved in the browser. Printing always uses the light colours.
- The course index shows each checkpoint's last score as a small bar on its line, coloured from red
  through yellow to green. Scores between two colours mix them, but always lean towards one.
- The total bar on a checkpoint's result screen uses the same colours instead of always green.

## 0.1.0 (2026-11-09)

- Every lesson, lab and bench lab follows one order: the ideas, a worked example, the code and the
  hands-on task first; then **Common mistakes**, folded and tagged *When stuck*; then folded
  **Go deeper** sections such as *In real projects*; then the summary, right before the questions.
  Quizzes that sat between sections moved to the end.
- Quizzes show one question at a time as a card, with a dot per question that turns green or red.
- About 120 **Picture it** boxes (everyday analogies, each saying where it stops working) and 17
  **In a real device** examples, placed between paragraphs rather than on top of figures.
- Lessons 76 to 80 and 111 start with why the topic matters and the basics, before the sections
  that use them; duplicated sections in 79 and 80 are merged. Lesson 103 shows its worked example
  before the task. Lesson 104 gets numbered hands-on steps for its bootloader exercise.
- Lesson 4 explains the layout. `check_course.py` keeps the win box, quizzes, steps and summary
  out of folds; LESSON-SPEC section 3.1 describes the flow, folds and boxes.
- **Checkpoints rebuilt** as fast multiple-choice tests: four options, one question at a time, an
  *I don't know* button, and answers only at the end. Each question is tagged with one to three
  lessons, so the result shows a bar per lesson (Solid, Shaky, Go over again), lists the lessons to
  go over before the next part, and reviews every missed question with its explanation. Results
  are saved with the progress, and the course index marks each lesson with its band. 18 to 50
  questions per part (`tools/maintainer/checkpoints/`, built by `build_checkpoint.py`, checked by
  `check_course.py`).
- **Question bank and custom tests.** Each checkpoint now has about ten questions per lesson (1,020
  in all). Besides the premade test, *build your own test* lets you pick lessons (all, none, not yet
  solid, not tested yet) and a size, and its result updates the marks for those lessons only.
- **Checkpoints come before the lab** of their part, so the result points at the gaps before the
  bigger build. The pager follows the new order.
- Lesson 4 says the end-of-lesson questions are optional, since the checkpoint shows what has not
  stuck, and why answering them still helps you remember.

## 0.0.19 (2026-11-09)

- Every exercise folder has a `README.md`: the lesson's steps and hints, the files you change
  (some exercises span several), and the line the serial monitor prints when you're done. It is
  generated from the lesson by `tools/maintainer/build_exercise_readmes.py`, and CI fails if one
  is out of date.
- New check `tools/maintainer/check_diagrams.py`, run in CI: no Wokwi parts on top of each other,
  no wire across a part, every wire routed, and each starter laid out like its solution. All 166
  diagrams pass. If a starter's LEDs sit on top of each other, your copy is older than 0.0.6:
  update it.
- README and lesson 4: keep your exercise work on a branch of your own, update with
  `git pull` and `git merge main`, and check that `VERSION` matches the index page.

## 0.0.18 (2026-11-09)

- Lesson 27: the CPU simulator draws two bus timelines for the store and reload program, one shared
  bus next to an idealised Harvard core with an instruction bus and a data bus, so you can step and
  compare: six transfers take six slots on one bus and five on two. `cpusim.js` has a new `bus` panel.

## 0.0.17 (2026-11-08)

- The course index has a shorter title, "Embedded Systems", and a new introduction: why the course
  was written, how it was made, and how its 11 parts are laid out, with the hands-on exercises at
  the end marked as optional.

## 0.0.16 (2026-11-08)

- iPhone and iPad: tapping the search box no longer zooms the page. Pinch zoom still works. Other
  devices are unchanged.

## 0.0.15 (2026-11-08)

- Phones: tapping the search box or a widget's dropdown no longer zooms the page, and a double tap
  no longer zooms either. Pinch zoom still works.

## 0.0.14 (2026-11-08)

- The course index's "How to use it" and "What's where" sections fold away. They start closed,
  and the page remembers which ones you opened.

## 0.0.13 (2026-11-08)

- Animated diagrams: a new `anim.js` widget steps through a worked example with a caption per
  step. 51 lessons gain one or more, from Ohm's law and the ripple-carry adder to interrupt entry,
  the .data copy, USB enumeration and the bootloader hand-over.
- Lesson 25's counter is 4 bits wide and has a Run button; the latch widget in lesson 24 has one
  too. Timing diagrams keep a fixed width as they fill.
- Simulators keep the same size while they run or step: cpusim, cachesim, rtossim, racestep,
  queuesim, stackmark, mpusim and memlayout no longer make the page jump.
- Lesson 15: the regulator model opens as the 12 V to 5 V circuit its title promises (7 kΩ and
  5 kΩ, 1 mA), and the power figures in the text match it.
- Lesson 16: the open-drain part is a clickable schematic (devices and the pull-up toggle in the
  drawing), and the Schmitt trigger's hysteresis is adjustable, with the VIL-VIH band labelled.

## 0.0.12 (2026-11-07)

- Smart search is on by default. When it is off, a line crosses the brain button. The first search
  with it on downloads the model (about 50 MB) once. A choice to switch it off is remembered.

## 0.0.11 (2026-11-07)

- Smart search is now a brain button inside the search bar. Tap it to switch smart search on or
  off at any time; the choice is remembered. It used to be a checkbox under the results.

## 0.0.10 (2026-11-07)

### New lesson 105: storing data in flash

- A setpoint that survives resets and power cuts: NOR flash rules (erase a 4 KB sector to 0xFF,
  program a 256-byte page by clearing bits), wear (100,000 cycles: 69 days at one save a minute),
  and a two-sector log of records with a sequence number and a CRC that keeps the last good copy
  through a cut at any moment. Sources: the W25Q16JV datasheet (Rev I) and the SDK's
  hardware/flash.h.
- The exercise `projects/0105-flash-settings` is a host-test project with a fake flash that
  follows the rules and can cut the power after an erase or halfway through a write. The starter
  saves in one place and fails 5 of 9 tests; each part of the solution is caught by a test when
  removed. `projects/0105-flash-settings-pico` runs the same `settings.c` on the Pico.
- Glossary: flash sector, endurance, torn write.

### Lessons 105 to 120 are now 106 to 121

- Lesson files, project folders and cross-references were renumbered by script; bare numbers in
  tables and link texts were fixed by hand. Saved progress moves to the new numbers on the first
  visit (numbering "4" in `assets/course.js`).
- Progress exports now record their numbering, and importing an older export moves it to the new
  numbers.

### A shorter core path

- The Zephyr part (lessons 94 to 99, Lab 6 and Checkpoint 7) is now optional. It teaches the same
  RTOS ideas as the FreeRTOS part on a second kernel, and nothing later depends on it.
- Optional items no longer count towards course progress. The index counts them separately
  ("plus 1 / 13 optional"), tags them, and explains the tag.

- Checked in the Wokwi browser editor: the Pico demo saves 21 times on the simulated flash and
  reads the last value back. Wokwi's Pico simulates no reset that keeps the flash (watchdog and
  SYSRESETREQ do nothing), so the power-cut tests run on the host (see NOTES.md).

## 0.0.9 (2026-11-07)

### Interactive widgets in the later lessons

- Where each variable lives: sort declarations into sections, read the lesson 41 build's memory map,
  and step through the startup code that copies .data and clears .bss (lessons 41 and 42).
- An integer promotion stepper (lesson 45) and a struct layout and byte order viewer (lesson 48).
- A debounce lab with the lesson's integrator (52), a state machine stepper for the traffic light
  (56), and the ADC chain from temperature to code and back, with noise and averaging (58).
- Bus waveforms: I²C (60), UART with a receiver clock error you can drag (53), and SPI modes (62).
- A timer and PWM configurator for the STM32 and the RP2040 (59, 71, 115) and an NVIC interrupt
  timeline with preemption, grouping and critical sections (72).
- A scheduler timeline: tasks and priorities (87), priority inversion with a semaphore and a mutex,
  on the project's own numbers (91), and the rate-monotonic bound (93).
- A Modbus RTU frame builder with a CRC trace and bit flips on the wire (101, 117), a filter lab
  with aliasing (106), and a PID tuner on the lesson's heater model, which reproduces its tuning
  table (107).
- Logic levels, hysteresis on a noisy edge and an open-drain line with its pull-up (16).
- A race stepper where you choose who runs next: a read-modify-write of ODR against an interrupt (47),
  the flag and count read in three steps (57), and two cores incrementing one counter (64), each
  with the lesson's fix as an option.
- A timeout across the counter wrap, checked three ways (55, 73).
- A 5 by 7 glyph editor with SSD1306 page addressing (61), a DMA ring with its half-buffer deadline
  (74), a battery-life budget (75), CAN arbitration and bit stuffing (100), and a COBS encoder and
  decoder with a CRC (103).
- The volatile wait loop as the compiler wrote it (46), a macro expander (50), a queue and
  semaphore lab (90), a painted stack and its high-water mark (92), and the bootloader's slot
  checks (104).
- Simpler widgets: the section quiz shows one declaration at a time, each lesson shows only its own
  presets, chip or bus, and long event logs fold away.

### Search

- Each result has a coloured badge: Lesson, Glossary, Lab, Checkpoint or Reference. Glossary
  results also have a purple edge, so they stand out from the lessons.

## 0.0.8 (2026-11-07)

### More interactive lessons

- The CPU simulator can draw the CPU as blocks (PC, code memory, decoder, registers, ALU, flags,
  data memory). After each phase the wires it used light up and show their values. It is on in
  lessons 26, 28, 30, 31 and 33.
- Colour coding in every CPU simulator: each flag has its own colour, chips at the end of a program
  line show which flags it writes (filled) or reads (outlined), and after each instruction a line
  says why each flag has its value. Instructions are coloured by kind: data processing, memory,
  branch, system.
- `LDR Rd, =value` no longer changes the flags in the simulator, as on the real core.
- Logic sandbox (`assets/logicsim.js`): gates you click, with a truth table that fills in as you
  try rows, or a timing diagram for latches and flip-flops. Lessons 22 (XOR), 23 (multiplexer,
  full adder), 24 (latch against flip-flop) and 25 (2-bit counter, 4-stage shift register).
- The CircuitJS circuits run inside the lessons (5 to 18 and lab 1), with a link to the full-size
  simulator.
- New widgets: a float explorer (lesson 21), a cache simulator (36), a memory map explorer with a
  drill (37, 38), a fault status decoder and an MPU checker (39), and a clock tree configurator for
  the STM32F103 and the RP2040 (40).
- Buttons keep their size when they switch between the filled and the outlined style.

## 0.0.7 (2026-11-07)

- Search: a box in the top bar of every lesson and reference sheet, and on the index (`/` focuses
  it). Keyword search over every section and glossary term, with links to the section. Quizzes are
  not indexed. Optional smart search ranks sections by meaning as well, with a small sentence
  model that runs in the browser (about 50 MB, downloaded once from Hugging Face and jsDelivr when
  turned on). Built by `tools/maintainer/build_search.py` on every deploy.
- The published glossary no longer shows the "Avoid" aliases; they are notes for lesson authors
  and stay in `GLOSSARY.md`.
- `tools/` now holds only the scripts learners run (`setup.py`, `build.py`, `sim.py`,
  `new_project.py`, `verify_projects.py`). The scripts that build and check the website,
  `LESSON-SPEC.md`, the CircuitJS examples and the authors' proposals moved to
  `tools/maintainer/`. The merged proposals were deleted; git history keeps them.

## 0.0.6 (2026-11-07)

- The course is read at <https://jouhis.github.io/embedded-course/>. `Open course.cmd`,
  `tools/serve.py` and the instructions for serving the course on localhost are gone, and so is
  the workaround that carried progress along links between pages opened as files.
- External links open in a new tab, so the lesson stays open. `check_course.py` enforces it.

## 0.0.5 (2026-11-04)

### Every Wokwi lab after lesson 25 checked in the browser

The Wokwi CLI's minutes ran out, so the labs were run in the Wokwi browser editor instead
(the `wokwi-browser` skill): Pico SDK labs compiled there, everything else (STM32, Zephyr, Rust,
Pico 2, custom chips) built locally and uploaded as firmware.

Fixes found that way:
- 0037: EXPECT is the RCC base line; Wokwi reads RCC_APB2ENR back as 0.
- 0071: Wokwi doesn't simulate input capture or encoder mode. The lab also measures the servo
  pulse by polling PB0 against TIM3 and prints `POLL pulse_us=1500 SERVO OK`; the lesson says why
  the CAPTURE line reads 0 in the simulator.
- 0072: TIM2's update interrupt is enabled after the UG write, so it no longer fires a tick that
  never happened (in Wokwi it hung the program). A button scenario presses the button.
- 0073: the elapsed time is read before printing, so it shows 2000 ms, not 2001.
- 0101: a boot self-test answers one known Modbus request before the slave goes on the bus.
- 0110 (Rust): the delay uses the RP2040 TIMER instead of SysTick (which hangs in Wokwi), and a
  button edge latched during pin setup is cleared before the interrupt is enabled.
- `templates/rust-pico`: the same TIMER delay as 0110, and `SIM: skip` (it only blinks), so
  `verify_projects.py` passes again.
- 0115 and bench18: `DRYER DRIVERS OK` needs a valid NTC reading as well as the display.
- bench02: the pass line names the pull (`pull=up`), because the simulator reads a floating pin
  as a steady high. bench08 waits for `MIN=` (a real sample), not just `LAB3 OK`.
- bench14: run 3 reports which crash notes came back instead of claiming both.
- `SIM: skip` with the reason in the code and the lesson: 0084 (Wokwi's STM32 core raises no
  fault exceptions), 0098 and lab06 (Zephyr's RP2040 I2C driver gets no answer from the custom
  chip; the Pico SDK version in 0063 works), 0110 (no serial output), bench14 (the RP2350 doesn't
  reset on the watchdog).

Diagrams: parts placed and wires routed explicitly for 0059, 0061, 0063, 0067, 0069, 0070, 0071,
0072, 0090, 0096, 0097, 0098, 0110, the dryer (0113, 0115, 0116, 0117), lab03, lab04 (both
boards), lab05, lab06 and the Pico 2 bench labs 1–8, 17 and 18. No wire crosses a part. Only
same-net pin swaps changed the connections (another GND or 3V3 pin, a button's other contact).
Crossings that pin order forces are one right angle each (an I2C part left of a Pico has SCL and
SDA in the opposite order to GP4/GP5).

Checked on the new diagrams: the solutions of 0059, 0061, 0063, 0067, 0069, 0070, 0071, 0072,
0096, 0097, 0113, 0115, lab03, lab04 (Blue Pill) and bench02–08, 17 and 18 print their EXPECT
line; the starters checked still don't. The lab04 Pico folder is the worked example, so its
starter passes by design.

Known issues:
- The FreeRTOS labs (0087–0093, lab05, 0116, 0117) still can't run in Wokwi (see 0.0.3). Their
  diagrams are laid out but not run.
- The Wokwi CLI checks (`verify_projects.py --sim`) still wait for minutes; the browser runs above
  are by hand.

## 0.0.4 (2026-11-03)

### Bench labs need only the Pico 2 and the Nucleo-U5

- Bench lab 11 (stale DMA data) moved from the NUCLEO-H743ZI2 to the NUCLEO-U545RE-Q, and from
  concept-only to a real lab. GPDMA1 copies a 256-word frame every millisecond while the CPU reads
  it; the starter counts torn and stale frames, and the solution fixes them with double buffering
  and a transfer-complete handshake. The Cortex-M7 data-cache version of the bug stays on the page
  as reading: the U5's DCACHE serves external memory only, so it can't show it.
- The H7 is gone from the "What you need" table and the course plan. The whole bench kit is two
  boards, two tools and a parts kit, about €83.
- `projects/bench11-stale-dma-data` (starter and solution) builds for the U5; like the other U5
  projects it is build-only and hasn't run on a board yet.

## 0.0.3 (2026-11-03)

### No career material; a clearer start page

- Removed the career material: lesson 120 (portfolio and CV), lesson 121 (interview preparation),
  the interview question bank in `reference/`, the "interview drill" box at the end of every lesson,
  the "explain out loud" sections in the checkpoints, and the remarks about interviews, hiring and
  portfolios in the lesson text. Content that sat in those remarks was kept where it taught something.
  Part 10 is now "Capstone", and the course title is "Embedded Systems: From Electrons to Firmware".
- "Next steps" is now lesson 120 (was 122). The course has 120 lessons.
- Saved progress follows: a "done" mark on the old lesson 122 moves to 120, and marks on the removed
  lessons are dropped (`assets/course.js`, numbering 3).
- `check_course.py` no longer requires an interview box, and `LESSON-SPEC.md` no longer asks for one.
- The index page starts with what the course is, how to use it and what is in each folder. The
  bench-lab note moved into the bench section, which now has a "What you need" table: every board,
  tool and part, its approximate cost, and the bench labs that use it.


### Bench track: optional labs on real hardware

- 19 bench labs (🔬) in a section of their own, after the course (COURSE-PLAN.md, Bench Track:
  hardware for about €83 without an H7, the specs and the rollout). A short note at the end of each
  part lists the bench labs its lessons unlock. They are optional: they don't count towards
  progress, the pager skips them, and each page says so.
- Each bench lab's name shows its board (Pico 2, Nucleo-U5, Nucleo-H7), and the bench section on the
  index lists the board, tools and parts for each lab in its own block. COURSE-PLAN.md holds them as
  Board, Tools and Parts lines under each lab.
- Pages for bench labs 0 to 8, 11, 14, 16, 17 and 18 (Pico 2, plus the concept-only H7 cache lab).
  Projects for the Pico 2 labs (`projects/bench*`), on the new template `templates/pico2-sdk`
  (RP2350, UF2 output, stdio on UART and USB). They build and pass lint; none has been simulated or
  run on a board yet.
- Pages and projects for bench labs 9, 10, 12, 13 and 15 (NUCLEO-U545RE-Q): bring-up, interrupt
  latency, sleep current through the IDD jumper, Lab 4 on the U5 (register-level board layer, I2C,
  ADC1 with an NTC), and FreeRTOS deadlines on the analyzer. New submodule
  `third_party/cmsis-device-u5` (ST's CMSIS device headers, startup and linker script) and
  `templates/common/stm32u5.cmake` (Cortex-M33, hard float, `.bin` for ST-LINK drag-and-drop,
  FreeRTOS port `ARM_CM33_NTZ`). Wokwi has no STM32U5, so these projects have no diagram:
  `verify_projects.py` builds them and reports them as build-only. They have not run on a board.
- Bench labs 1 and 16 lost their Wokwi stage: an ideal simulated LED and a USB device that never
  reaches the PC had nothing to show.
- `build_manifest.py`, `check_course.py`, `new_project.py`, `build.py` and `sim.py` know about bench
  labs; the manifest keeps them in their own list (`bench`). The index page links the GitHub
  repository and this changelog in its header.

### Shorter lessons: five long lessons split, 116 lessons became 122

- 88 became 88 (context switching at the register level) and 89 (the FreeRTOS port, PendSV).
- 91 became 92 (stack sizing) and 93 (timing analysis); its project is now `0093-stack-and-timing`.
- The capstone grew from 4 lessons to 8 (112 to 119): requirements and state machine;
  architecture, tasks and pin map; the NTC driver and tests; PWM, buttons, display and safety;
  RTOS threads and PID; Modbus RTU; the bootloader; CI and the finished capstone. Projects were
  renamed to the lesson that uses them (`0113-dryer-skeleton` to `0119-dryer-host-tests`).
- Every lesson from 89 on moved up (old 89 is now 90, ..., old 116 became 122, and is 120 since the career lessons were removed). Lesson files,
  project folders and cross-references were renumbered by script. Labs and checkpoints keep their
  numbers.
- Saved progress moves to the new numbers on the first visit (`assets/course.js`). A split
  lesson's "done" mark carries to each of its parts.
- Errors found while splitting were fixed: the debounce confirms after 40 ms, not 60 ms; 1 kHz PWM
  is audible (the old claim that it was not is gone); there is no cold-sensor safety rule, and
  lesson 115 now says so; the application image ends at 0x08008FC0 (20416 bytes), measured from a
  fresh build.

### Code and reading aids

- Syntax highlighting (highlight.js, vendored by `tools/vendor_highlight.py`) and a Copy button
  on every code block.
- The 25 older diagrams use the course's label font (JetBrains Mono), and labels were resized to fit.
- STM32 lessons cite RM0008 and PM0056 by section. `setup` downloads both manuals into the
  git-ignored `docs-local/` (they are ST's copyright, so they are never committed or published).
- Bootloader fix: VTOR needs 512-byte alignment on this part (PM0056 4.4.4), so the application's
  vector table moved from slot + 0x100 to slot + 0x200 (lessons 104 and 118, both projects).
- `configASSERT` in every FreeRTOSConfig.h uses `taskDISABLE_INTERRUPTS()`, the kernel's own idiom,
  instead of an inline `cpsid i`.

### Automated project checks

- Every solution names its pass line in a comment in `main.c`: `// EXPECT: <text>`,
  plus `// SIM-SCENARIO: <file>.yaml` when the run needs a button press, or `// SIM: skip <reason>`.
- `tools/verify_projects.py` builds and lints every project, reports a solution without a pass line,
  runs the host unit tests, treats the FreeRTOS projects on the STM32 as build-only, and can write a
  Markdown summary. `--skip zephyr,rust` leaves out the large toolchains.
- `tools/sim.py` takes `--scenario` and `--fail-text`.
- New GitHub workflow `.github/workflows/projects.yml` runs those checks on every push and pull
  request. Simulation runs only when the workflow is started by hand, because Wokwi CI minutes are
  limited; it needs the repository secret `WOKWI_CLI_TOKEN`.

Known issues:
- The EXPECT lines added in 0.0.3 and the two button scenarios were worked out from the code; they
  have not been run, because the Wokwi minute quota was used up. The first `--sim` run will tell.
- The new workflow has not run on GitHub yet. Ubuntu's `gcc-arm-none-eabi` is 13.2, not the 14.2
  used locally.
- **FreeRTOS on the STM32 cannot run in Wokwi.** Probing the simulator (Wokwi CLI 0.29.1) found
  that its STM32 core differs from a Cortex-M3 in five ways: `cpsie`/`cpsid` are inverted, byte
  reads of the NVIC and SHPR priority registers return 0, BASEPRI is not implemented, PRIMASK does
  not mask SysTick or peripheral interrupts, and a software-pended exception (PendSV, ISPR, STIR)
  is taken at the pending store and returns to it, so it runs forever. FreeRTOS's port asserts at
  start-up, and once past that the first yield never returns. Without working interrupt masking
  there are no real critical sections, so this can't be patched around. The FreeRTOS projects
  (lessons 87 to 93, Lab 5, the capstone's RTOS, Modbus and bootloader projects) are build-checked
  only until Wokwi fixes its core. A report with a minimal repro is ready to send to Wokwi.
- The same simulator bugs probably explain some bare-metal failures (`__enable_irq()` sets PRIMASK
  in Wokwi). Still to check (all fixed or explained in 0.0.5):
  - 0057 (`presses=1`) and 0098 wait for a button press, so they cannot pass unattended as written.
  - 0071: input capture reads `pulse_us=0` (expected 1500).
  - 0072: prints nothing at all, not even the line before the interrupts start.
  - 0073: prints `elapsed=2001 ms`, expected `2000`; off by one tick.
  - 0084: the HardFault report never printed.
  - lab06 (Zephyr): `LAB6 init failed`.
- The Wokwi CLI's free plan has a monthly limit on simulation minutes, which this round of
  debugging used up. Automated simulation checks (`verify_projects.py --sim`) wait for the next
  month or a paid plan.
- The Zephyr projects that were renamed still have build folders from their old paths; build them
  once with `--clean`. (Done in 0.0.5.)

## 0.0.2 (2026-11-01)

### Quizzes that teach

- Every quiz rewritten (all 130 pages). The questions are now situations: predict what code prints,
  diagnose a symptom, fix a line, calculate and interpret, or choose a design. The old ones were
  mostly vocabulary and "In lesson N, what is…" recall. Spaced reviews apply an earlier lesson to the
  current topic. The question count now follows the lesson's content.
- Quiz engine (`assets/course.js`):
  - New `formula` type accepts any equivalent form (`RI^2`, `I²R`, `P = I*I*R`, `R₂`, implicit
    multiplication), checked by evaluating both sides.
  - Text answers ignore case, articles, hyphens and quotes.
  - Numbers also accept `330R` and `4R7`.
  - Multiple choice explains every option.
  - Typical mistakes listed in `wrong` get their own explanation.
  - New `hint` field, and a new `reflect` type: think it through, then compare with a model answer.
- `check_course.py` verifies every formula question's alternative answers and listed mistakes with a
  Python port of the engine, and warns about recall-style prompts and missing feedback. The rule that
  multiple-choice options have equal word counts is gone, and the minimum is now 3 questions.
  LESSON-SPEC section 5 is rewritten around questions that teach.
- 36 prose errors found by the quiz writers were checked against their sources and fixed. Examples:
  - The negative-index example in lesson 45 could not happen as written.
  - In lesson 89, a FreeRTOS queue copies the item, so the real bug is queuing a pointer to dead data.
  - The xTaskCreate stack-depth argument is the third, not the last (lesson 91).
  - The COBS 254-byte case encodes to 256 bytes (lesson 101).
  - Modbus 3.5 characters at 115200 8N1 is 304 µs (lesson 113).

- README, and a setup script for Windows, macOS and Linux (`setup.cmd`, `setup.sh`, `tools/setup.py`).
  It uses winget, Homebrew, apt, dnf or pacman. Without one, it downloads portable tools into
  `~/.embedded-course-tools` (no admin rights needed).
- `tools/build.py` finds tools there; tool paths no longer assume Windows.
- The `.cmd` launchers work when the system PATH starts with an empty entry.
- Lesson 1: the Wokwi CLI step moved `wokwi-cli.exe` from Downloads, but the release file is
  `wokwi-cli-win-x64.exe`; it now downloads straight to `~/.wokwi/bin`. `setup --wokwi-cli` does it on any OS.

### Depth pass: every lesson explained from the ground up

- New depth standard (`tools/LESSON-SPEC.md` section 17). Each explainer now covers: why it matters,
  the concepts one at a time with every term defined, a worked example with real numbers, the code
  line by line, at least three common mistakes, real-project practice, and a summary. The only
  assumption is basic programming.
- All 116 lessons and 6 labs were rewritten to that standard. Most went from about 1,000 to
  2,500–4,000 words of prose, with 2–3 new quiz questions each and a few new diagrams (each one rendered
  and checked).
- Hundreds of factual corrections made along the way, checked against vendor headers, the Pico SDK,
  Zephyr and FreeRTOS sources, and fetched datasheets. Examples: the 74HC595 latches on STCP;
  `spi_write_blocking` waits for the last bit; Modbus 3.5 characters at 115200 8N1 is about 304 µs;
  Lab 4's display update is 1,112 bytes, about 100 ms; MCUboot swap types; Zephyr 4.5 uses `tests.yaml`.
  Where a source couldn't be reached (ST's RM0008 and PM0056, the Modbus PDFs), the claim was dropped
  or the document is cited by title only.
- Glossary: 256 new terms from the lesson authors, plus three new groups (Low power, Signal processing,
  Embedded Linux). RESOURCES.md: 24 new verified sources.
- Project fixes: 0081's test no longer reads a dangling pointer through FFF's `arg1_val`. The dryer
  projects (0111–0113) now set the ADC sample time that their comments state (71.5 cycles, SMP = 6).
  Wrong or misleading comments fixed in 0023, 0058, 0065, 0070, 0081, 0090, 0099 and 0104.
- Tools: `check_course.py` warns about short explainers and missing "common mistakes" or "summary"
  sections, and fails on broken glossary anchors. `merge_proposals.py` reads all the proposal formats
  the authors used (it was silently skipping a "## Glossary" header).
- Longer lessons kept whole (about 3,800–4,400 words of explainer: 0001, 0060, 0061, 0085, 0088, 0098,
  0104, 0110, 0111, 0113, labs 3–5). Suggested split points if they feel too long:
  0088 simulator model | port mapping; 0110 requirements and state machine | layers and tasks;
  0111 NTC conversion | PWM, buttons and safety; 0113 Modbus | bootloader | CI and recap;
  0091 timing and utilisation | stacks.

## 0.0.1 (2026-10-31)

First complete draft: 116 lessons, 6 labs and 8 checkpoints in 11 parts, with reference sheets,
Wokwi projects (starter and solution) and host tests.

Verified:
- Every page passes `tools/check_course.py` (130/130).
- Every Wokwi project builds and passes `wokwi-cli lint`; all 12 host-test solutions pass.
- Simulated in the Wokwi cloud: 40 solutions printed their expected text, 31 without an expected text
  ran to the time limit without errors.
- Progress is saved per browser, with Export/Import on the index; `Open course.cmd` serves the course
  on localhost so every page shares it.
- Diagrams: all 77 audited; 50 redrawn or fixed.

Known issues (to fix while going through the course):
- FreeRTOS on the STM32 in Wokwi: the scheduler never runs the first task. Code before
  `vTaskStartScheduler()` prints, nothing after it does; VTOR is already 0x08000000. Affects
  `templates/stm32-freertos` and lessons 87, 89, 90 and 91. Next step: catch the configASSERT line
  or the fault (SVC/PendSV priority setup) with GDB.
- Other simulation failures, cause not yet investigated:
  - 0057 (`presses=1`) and 0096 wait for a button press, so they cannot pass unattended as written.
  - 0071: input capture reads `pulse_us=0` (expected 1500).
  - 0072: no output (TIM2 nesting inside EXTI0).
  - 0073: prints `elapsed=2001 ms`, expected `2000`; off by one tick.
  - 0084: the HardFault report never printed.
  - lab06 (Zephyr): `LAB6 init failed`.
- STM32 section numbers from RM0008 are not cited yet: the PDF could not be downloaded here.
- Diagrams not redrawn in the audit still use the old label font.
