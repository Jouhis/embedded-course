# Polish branch: what changed and what to look at

Branch `polish`, made from `0.3.1` (commit 0e9414e, the Step/Back/line-number work). Nothing is pushed.
Each commit on this branch is one topic; `git log --oneline 0.3.1..polish` lists them, and each entry below
names the page to open to see it. Delete this file before merging.

## How to check

Open the pages from the repo folder in a browser (file:// is fine). Every Look inside page is under `inside/`.
Try light and dark (the theme button) and a phone width (browser dev tools, 390 px).

## A five-minute tour

1. `inside/interrupts.html`: press the button, then Pause and press → a few times. Watch the highlight
   slide in the code card, `flag` glow in RAM, the new UART line slide in, and the ticks on the analyzer.
   Press ← to go back. Click Play and the ticks disappear.
2. `inside/buses.html`: I2C, then Send the byte at ½×: each bit on SDA carries its 1 or 0; the ACK is green.
3. `inside/elevator.html`: call floor 3 and watch the travelling cable's loop follow the car at half speed.
4. `inside/brakes.html`: the car outline and the brake lines.
5. Any page at 390 px wide: the toolbar row no longer jumps while a Step plays.

## Changes

### 1. Bug: the update demo coloured the toolbar icons (inside/update.html)
Its scene used the class names `run` and `bar`, the same as the kit's toolbar, so Pause, Back and Step had
green outlines and blue fills. The scene classes are renamed (`slotrun`, `dlbar`), and the kit's toolbar
icons now set `stroke:none` themselves, so a demo's CSS cannot reach them again.

### 2. Kit: motion that explains (every demo with code, RAM, a UART log or a state machine)
- **Code highlight slides.** The lit lines are one bar with an accent edge on the left, and it slides to the
  next lines (0.28 s) instead of jumping, so you can follow the code as Step or Play moves through it. Two
  separate runs of lit lines get two bars.
- **RAM lines glow when a value changes** after holding still for half a second: a flag that flips, a count
  that steps, a state that changes. A value that changes all the time (an encoder count) does not glow, so
  the card does not flicker.
- **The newest UART line slides in.**
- **State machines:** the new state pulses once, and the transition just taken shows flowing dashes for
  1.6 s, then stays lit.
- **Chips have a pin-1 dot** in the top-left corner, as on a real package.
- All of these respect "reduce motion" in the OS settings.

### 3. Clutter fixed in five scenes
- **Item tracker:** the state diagram moved down 8 px, so its "done" label no longer touches the card
  heading; the distance label ("3.0 m") has a halo, so the dashed range line no longer runs through it.
  The halo is a kit class (`halo`) that any label over a line can use.
- **Registers:** "3V3" over the pull-up moved below the dashed register box; it was drawn on its edge.
- **Update:** the two loop arrows on the left of the state diagram are further apart, and "no confirm" no
  longer touches the RAM section's rule.
- **Brakes:** the front-left and rear-left brake lines crossed at the rear wheel; FL now runs outside RL,
  so they nest. The grey bar in the car is now a windscreen, with a rear window to match.
- **Elevator:** the travelling cable was a diagonal across the shaft. It now hangs in a U from the car to
  a fixed point halfway up the wall, and the bottom of the loop moves half as far as the car, as a real
  one does.

### 4. Buses and earbuds
- **Buses:** each bit travelling along a wire now carries its level (a small 1 or 0 above the dot), so
  you can read the byte as it crosses: UART, I2C (the ACK from the device shows in green) and SPI.
- **Earbuds:** the empty UART log said "waiting for the first packet…" while packets were visibly
  arriving (arrivals are step points, not log lines). It now says "nothing logged yet: no drops or
  underruns".

### 5. Every label checked by script
A script measured every visible label in all 19 scenes after the main action (Labels off), looking for
any two that overlap and any that runs past its card's edge. Two were found and fixed: the drone's
battery label and voltage sat 10 px apart and touched; the brakes controller's subtitle touched its
ACCEL pin label (the chip's name moved up). Nothing runs past a card edge.

### 6. Keyboard: → Step, ← Back, Space Play/Pause
Click anywhere in a demo, then → steps, ← goes back, and Space (or P) plays and pauses, the same keys
as the course's step-through figures. Space on a focused button still presses that button. The button
tooltips name the keys. The paused readout is shorter, so it fits in two lines on a phone.

### 7. Step points marked on the logic analyzer
While a demo is paused, every step point inside the analyzer's window has a small tick at the top and a
faint dashed line down through the lanes; the newest is in the accent colour. You see where each Step
stopped against the signals (in Interrupts: the TIM2 entry, the ISR and the return sit inside the
HANDLER pulse). The ticks are hidden while the demo plays, and they come back with Back.

### 8. Kettle bubbles stop when paused
The bubbles near boiling ran on the wall clock, so they kept rising while the demo was paused. They now
run on a clock that moves only while the model does.

### 9. Checked by script, nothing to fix
- Every label against every line and outline in all 19 scenes (rendered twice, text only and drawing only,
  counting pixels inked in both, as the lesson figure check does): no label sits on a wire or outline. The
  only hits were lit code lines on their own highlight bar.
- Back gives exactly the model the matching Step started from, in all 16 stepping demos, after all of the
  changes above.
- No demo's CSS uses a fixed colour; every colour follows the light and dark themes.

### 10. Drone code bar
The drone's code highlight reached 4 px from its card's edge (the other demos keep 10 to 34 px). It now
ends where the card's text column ends.

### 11. The code bar never trails
When the lit line changes again within 0.3 s (a fast speed, the reset demo at 4×), the bar jumps instead
of sliding, so it is always on the line that is drawn bright. Single changes, as in a Step, still slide.

## Ideas left out, for you to decide

- **Thumbnails in the gallery.** Each card on `inside/index.html` could show a still of its scene instead
  of the icon. That means 19 images in two themes, regenerated whenever a scene changes, so I did not add
  binary files without asking.
- **Busier chips.** Several MCU boxes are mostly empty inside. Filling them (peripheral blocks, a die
  outline) would look richer, but each demo's pin labels sit close to the edge, so it needs per-demo
  layout work.
- **A glow on active wires.** It needs an SVG filter, and a blur filter is what caused the iPhone
  glossary flash, so active wires stay as flowing dashes.

## Branches

- `0.3.1`: one local commit on top of main (0e9414e), the Step/Back/line-number work plus the toolbar
  twitch fix. Not pushed. Undo with `git reset --soft HEAD~1` on that branch if you want it uncommitted.
- `polish`: this branch, on top of `0.3.1`. Not pushed. Delete this file before merging.
