# Course review for 0.2.0: missing topics and restructuring

A comparison of COURSE-PLAN.md with other embedded courses and books, and the changes it suggests. Nothing here
is decided yet: each change has a recommendation and a choice for you.

## 1. Summary

The course already covers everything the other curricula agree on: GPIO, interrupts, timers and PWM, the ADC,
serial buses, the memory map and startup, an RTOS with priority inversion, testing and CI, bootloaders and
security. It goes deeper than most of them in electronics (Part 1) and in the Cortex-M core (Part 2).

The gaps are in four places:

1. **Wireless and networking.** Part 8 is called "Communication and Connected Systems" but has no radio, no
   TCP/IP and no MQTT. The new earbuds and item-tracker demos had no lesson to link to.
2. **Motors.** PWM and MOSFETs are covered, but not H-bridges, stepper drivers or step timing, which most
   university courses include and which the course's own example product (a 3D printer) depends on.
3. **DMA as a core topic.** DMA is optional on the Pico (65 ⭐, shared with PIO) and concept-only on the STM32
   (74 💡). Other courses treat it as core, and three later lessons (the trace buffer, audio, ADC streaming)
   lean on it.
4. **Floating point, DSP and sensor fusion.** Lesson 21 compares fixed and floating point, but no lesson uses
   an FPU, CMSIS-DSP or an FFT, and the drone demo's complementary filter has only lesson 109 behind it.

Structurally, Part 9 mixes core material (filtering, PID) with unrelated electives (KiCad, Embedded Linux,
Rust, functional safety), and the two platforms are old (the STM32F103 dates from 2007).

## 2. What the other courses cover

| Topic | Seen in | This course |
|---|---|---|
| GPIO, interrupts, timers, PWM, ADC | every course surveyed | 51 to 59, 70 to 73 |
| Input capture, output compare | Texas State, Villanova | 71 |
| DMA | Cornell SYSEN 5412, Arm kits | 65 ⭐, 74 💡: **thin** |
| Stepper and DC motor control | Villanova ECE 5450, UT Austin | **missing** |
| RTOS, rate-monotonic analysis, priority inversion | CU Boulder, CMU 17-638 | 87 to 95 |
| Startup code on Cortex-M | CMU 17-638 | 41, 42, 68 |
| Flash wear, ECC, redundancy | CU Boulder (mission-critical) | 107, 84; ECC and redundancy **missing** |
| Wi-Fi, IoT, networked sensors | Arm Essentials, *Making Embedded Systems* 2nd ed. | **missing** |
| Motors and movement | *Making Embedded Systems* 2nd ed. | **missing** |
| Watchdogs, asserts, fault handling | Interrupt blog, *Making Embedded Systems* | 84 |
| Firmware update, code signing | Interrupt blog | 106, 108 |
| Fleet metrics, heartbeat, logging | Interrupt blog | 86 |
| Reproducible builds, compiler flags | Interrupt blog | 41, 82, 83: build flags **thin** |
| Digital audio, data acquisition | UT Austin (Shape the World) | **missing** (audio); 58 |
| Embedded Linux | Arm Embedded Linux kit | 112 ⭐ |

## 3. New lessons

### 3.1 Recommended for 0.2.0

1. **Motors: H-bridges, steppers and step timing** (Part 4, after 59). DC motor direction with an H-bridge,
   a stepper with an A4988 driver (step and direction pins, microstepping), step pulses from a timer, and an
   acceleration ramp. Wokwi has an A4988 part and a stepper motor part (digital only: no coil current), so it
   can be a full simulated lesson. A bench lab can measure the coil current later.
2. **DMA on the RP2040** (Part 4, core). Split lesson 65: DMA becomes a core lesson (a channel, a transfer
   count, chaining, ADC to RAM with a ring buffer), and PIO stays optional as its own lesson. Lesson 74 on the
   STM32 then builds on it instead of starting from nothing. *Check first* that the Wokwi RP2040 simulation
   runs the lesson's DMA cases, as Lesson 65's project already does.
3. **Networking on the Pico 2 W: Wi-Fi, TCP/IP and MQTT** (Part 8). Join a network, open a TCP socket and
   publish sensor readings over MQTT. Wokwi simulates the Pico 2 W's CYW43439 Wi-Fi with a virtual network,
   but not its Bluetooth.
4. **💡 Wireless basics: radios, BLE and power** (Part 8, concept). Advertising, connections, GATT
   services, and why a radio dominates a coin cell's budget. Concept-only, because Wokwi does not simulate
   Bluetooth. This is the lesson the earbuds and item-tracker demos link to.

### 3.2 Recommended as optional (⭐) lessons

5. **⭐ The FPU, CMSIS-DSP and an FFT** (Part 9). On the Cortex-M33 of the RP2350: hardware floating point,
   the cost of float vs fixed point measured in cycles, and an FFT of an ADC signal to find a hum.
6. **⭐ Sensors in motion: IMU and sensor fusion** (Part 9, after 109). Reading an accelerometer and gyro,
   gyro drift, and a complementary filter. It gives the drone demo a lesson and leads into PID (110).

### 3.3 Additions inside existing lessons (no renumbering)

- **57 or 70:** a lock-free single-producer, single-consumer ring buffer and why it needs no lock, with the
  memory barrier it relies on.
- **75 Low-power modes:** a worked battery-budget calculation (duty cycle, average current, days on a coin
  cell), as in the item-tracker demo.
- **84 Robustness:** a short section on ECC and redundancy, with the mission-critical view (high availability
  vs high reliability).
- **83 Static analysis:** the GCC warning and hardening flags worth turning on, and reproducible builds.
- **74 DMA:** I2S audio as the example of a double-buffered stream (the earbuds demo).

### 3.4 Considered and left out

- **Embedded C++:** the course is plain C by design (NOTES.md), and Rust already covers a second language.
- **TinyML on an MCU:** popular, but a field of its own; better as a link in lesson 123.
- **Kalman filters:** too deep for this course; the complementary filter teaches the idea.
- **Ethernet and lwIP on the STM32:** Wi-Fi on the Pico 2 W reaches the same TCP/IP ideas with less setup.

## 4. Restructuring

1. **Split Part 9 into a core part and the electives.** Part 9 becomes "Signals, Motion and Control" (109
   filtering, the new sensor-fusion lesson, 110 PID, the optional FFT lesson). The rest moves to a new last
   part, "Electives", before the capstone or after it: KiCad, Embedded Linux, Rust, functional safety. The
   course map then reads cleanly: everything in Parts 1 to 9 is core except what is marked ⭐.
   *Recommended.*
2. **Make Part 8 earn its name.** Order it from the wire to the air: designing a serial protocol, RS-485 and
   Modbus, CAN, USB, the two wireless lessons, then the update and security lessons that a connected device
   needs. *Recommended.*
3. **Keep the electrons-up order.** Moving peripherals before the architecture parts was considered and
   rejected: background first is the learner's stated preference, and Parts 1 and 2 are the course's strength.
4. **Platforms: add the Pico 2 W for the new lessons only.** Moving Part 4 to the RP2350 would bring an FPU,
   TrustZone for lesson 108 and Wi-Fi, but it rewrites about fifteen projects, and Wokwi lists some RP2350
   peripherals as partial. For 0.2.0, use the Pico 2 W only where it is needed (networking, the FPU lesson)
   and keep RP2040 and STM32F103 for the rest. Revisit a full move in 0.3.0. *Recommended.*

## 5. Cost

- About **4 core and 2 optional lessons**, each with a project. The lessons after the inserts are renumbered
  once more; saved progress migrates on the first visit, as it did for lessons 85 and 95.
- One new board in the toolchain (Pico 2 W in Wokwi), with its own verified template under `templates/`.
- Checkpoints 4, 8 and the Part 9 checkpoint need questions on the new lessons; the glossary needs terms such
  as H-bridge, microstepping, MQTT, BLE advertising, GATT and FFT.
- The Look inside demos gain lesson links: earbuds and the item tracker to the wireless lesson, the drone to
  the sensor-fusion lesson, PWM and DMA to the new motor and DMA lessons.

## 6. Suggested order of work

1. Decide on the structure (section 4) and freeze the new numbering in COURSE-PLAN.md.
2. Write the core lessons in course order: motors, DMA, networking, wireless basics.
3. Add the in-lesson sections (3.3), which do not change numbering.
4. Write the optional lessons (FFT, sensor fusion).
5. Update checkpoints, the glossary, the manifest and the demo links, then release.

## 7. Sources

- Syllabi, 2025 and 2026: [Texas State EENG 4124 and others via MSU Texas](https://directory.msutexas.edu//storage/files/syllabus_20250822091537.pdf),
  [Cornell SYSEN 5412](https://classes.cornell.edu/browse/roster/FA25/class/SYSEN/5412),
  [Villanova ECE 5450](https://www.ece.villanova.edu/outlines/ECE-5450/outline.pdf),
  [CMU 17-638](https://mse.s3d.cmu.edu/0_documents/syllabi/fa2025/17638.pdf),
  [NC State ECE 460/560](https://wordpress-courses2527.wolfware.ncsu.edu/ece-460560-fall-2025-emb-sys-arch/wp-content/uploads/sites/27/2025/09/ECE_460_560_syllabus_v3.pdf),
  [UNT EENG 3910](https://s3.amazonaws.com/mirror.facultyinfo.unt.edu/xl0021%2Fschteach%2FEENG3910_syllabus_2025_Fall-1.pdf)
- [CU Boulder Real-Time Embedded Systems specialization](https://www.coursera.org/specializations/real-time-embedded-systems)
- [UT Austin, Embedded Systems – Shape the World, syllabus](https://users.ece.utexas.edu/~valvano/edX/syllabus.html)
- [Arm Education: Embedded Systems Essentials](https://arm.com/resources/education/online-courses/efficient-embedded-systems) and
  [Embedded Linux kit](https://www.arm.com/resources/education/education-kits/embedded-linux)
- [Interrupt blog (Memfault), tags](https://interrupt.memfault.com/tags)
- *Making Embedded Systems*, 2nd edition, Elecia White, O'Reilly 2024 ([book page](https://www.oreilly.com/library/view/-/9781098151539))
- Wokwi: [Pico 2 W (Wi-Fi simulated, Bluetooth not)](https://docs.wokwi.com/parts/board-pi-pico-2w),
  [Pico 2](https://docs.wokwi.com/parts/board-pi-pico-2), [A4988](https://docs.wokwi.com/parts/wokwi-a4988),
  [stepper motor](https://docs.wokwi.com/parts/wokwi-stepper-motor)
