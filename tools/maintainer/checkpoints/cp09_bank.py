# Checkpoint 9 bank: more questions for the tests a learner builds. With cp09.py, ten per lesson.
# Each question: (lessons, prompt, [right, wrong, wrong, wrong], why). The right option is listed first.

BANK = [
    # 113 Digital filtering
    ([113],
     "An integer EMA, y += (x - y) >> 3, starts at y = 0 and gets a steady input of 5. Where does it end up?",
     ["It stays at 0 for ever", "It reaches 5 after 8 samples", "It settles at 4 after rounding",
      "It overshoots to 6, then settles"],
     "The difference is 5, and 5 >> 3 is 0, so the state never moves: a dead band. Keeping the state with "
     "8 fraction bits lets small differences move it."),
    ([113],
     "The EMA's state holds y × 256. Why does the code add 128 before shifting the output down by 8 bits?",
     ["To round to the nearest code, not down", "To keep the state from going negative",
      "To prime the filter with half a code", "To stop the 32-bit state overflowing"],
     "The state settles a few units short of its target, between 1273 and 1280 for an input of 5. Truncation "
     "reads 4 for those states, rounding reads 5."),
    ([113],
     "A loose wire gives the samples 10, 10, 10, 1000, 10. What does a median-of-three filter output?",
     ["10, 10, 10, 10, 10", "10, 10, 10, 340, 340", "10, 10, 10, 1000, 10", "10, 10, 10, 505, 505"],
     "The median of three ignores the most extreme value, so (10, 10, 1000) and (10, 1000, 10) both give 10. "
     "A lone spike disappears completely; a real edge arrives one sample late."),
    ([113],
     "A reading needs both spike removal and smoothing. Where does the median of three go?",
     ["Before the average, so spikes never reach it", "After the average, to clean what it leaves",
      "In parallel, with the two outputs averaged", "Anywhere, since the two filters commute"],
     "An average smears a spike over its whole window, after which the median sees no lone spike to remove. "
     "Run first, the median removes it before the average ever sees it."),
    ([113],
     "An EMA with α = 1/8 runs at 100 samples per second. How long does it take to cover 63 % of a step?",
     ["About 75 ms, 7.5 samples", "About 10 ms, one sample", "About 30 ms, 3 samples", "About 0.8 s, 80 samples"],
     "τ = −1 ÷ ln(1 − α) = −1 ÷ ln(7/8) = 7.49 samples, which at 10 ms a sample is about 75 ms. The rule of "
     "thumb 2k gives 8 samples, close but not exact."),
    ([113],
     "A temperature reads a steady 2000 codes, but the EMA's output climbs slowly from zero after every "
     "reset. What is the fix?",
     ["Prime the state with the first sample", "Lower α so the output moves less",
      "Add a median of three in front of it", "Keep eight fraction bits in the state"],
     "An EMA started at 0 ramps up over several time constants as if the input had just stepped. Setting the "
     "state to the first sample starts it where the signal is."),
    ([113],
     "By how many samples does a 9-sample moving average lag its input?",
     ["About 4 samples", "About 9 samples", "About 1 sample", "About 8 samples"],
     "The lag is (N − 1) ÷ 2 = 4 samples: the output describes the middle of the window, not its newest "
     "sample. A longer window smooths more and lags more."),

    # 114 IMU and sensor fusion
    ([114],
     "A still board tilted 30° has a gyroscope bias of 2 °/s that is not calibrated out. The complementary "
     "filter has τ = 0.49 s. Where does its angle settle?",
     ["At 30.98°, a fixed error of b × τ", "At 30°, because the accelerometer wins",
      "Nowhere, it drifts 2° every second", "At 150°, after a minute of drift"],
     "The estimate stops moving when the gyroscope's push each sample equals the accelerometer's pull, at an "
     "error of b × τ = 2 × 0.49 = 0.98°. The filter turns unbounded drift into a fixed error."),
    ([114],
     "Why does the driver read all 14 measurement bytes from register 0x3B in one I2C burst?",
     ["A burst holds values from one sampling instant", "The bus does not allow single-byte reads",
      "The sensor resets its pointer after each byte", "Only a burst includes the temperature bytes"],
     "The register map states that a burst read returns measurements from the same sampling instant. Separate "
     "reads could join the high byte of one sample to the low byte of the next, a 256 LSB jump."),
    ([114],
     "The bytes 0xFF and 0x38 are joined as (hi << 8) | lo in a plain int. What value does the code get, and "
     "what should it be?",
     ["65 336 instead of −200", "−200, which is correct", "−56 instead of −200", "255 instead of 56"],
     "In an int the high byte's top bit is an ordinary bit 15, so 0xFF38 is 65 336. Build the word in "
     "uint16_t and cast it to int16_t to get −200."),
    ([114],
     "Why does the tilt code call atan2(ay, az) rather than atan(ay / az)?",
     ["It uses both signs and never divides by zero", "It runs faster on a core without an FPU",
      "It removes the motion from the reading", "It returns degrees instead of radians"],
     "atan2 takes the signs of both inputs, so it gives the right angle in all four quadrants, and it needs no "
     "division by az, which is zero at 90°."),
    ([114],
     "A drone's accelerometer angle jumps every time the motors speed up, while the gyroscope angle stays "
     "smooth. Why?",
     ["The accelerometer cannot tell motion from gravity", "Its 16-bit word overflows at full thrust",
      "The gyroscope's bias leaks into its reading", "It samples more slowly than the gyroscope"],
     "An accelerometer senses the force holding its proof mass, so a push adds to the reading exactly as a "
     "tilt would. The gyroscope senses rotation only, which is why the filter takes fast changes from it."),
    ([114],
     "The loop sleeps a fixed 10 ms after its work, and the code integrates with Δt = 0.01 s. What goes "
     "wrong?",
     ["Fast turns come out too small", "Slow turns drift the wrong way", "The accelerometer gets more weight",
      "Nothing, the filter corrects it"],
     "The real period is 10 ms plus the work, so each sample covers more rotation than ω × 0.01 adds. Sleep "
     "until a running deadline, or measure the time between samples and use it."),
    ([114],
     "The gyroscope bias was averaged while someone was still placing the board. What does the estimate do?",
     ["Drifts steadily, by a new amount each power-up", "Jumps by 256 LSB on single samples",
      "Moves backwards whenever the board turns", "Jumps whenever the motors start up"],
     "A real rotation during calibration is stored as offset and subtracted from every later reading. Check "
     "that the readings stay within a small band during calibration, and repeat it if they do not."),

    # 115 PID control
    ([115],
     "In the first second the heater reads 25 °C with the setpoint at 60 °C, kp = 0.04, ki = 0.0005, "
     "dt = 1 s and no previous measurement. What is the sum before clamping?",
     ["1.4175", "1.4000", "0.7143", "0.0175"],
     "P = 0.04 × 35 = 1.40, the integral gains 0.0005 × 35 × 1 = 0.0175, and D is zero on the first sample. "
     "The sum, 1.4175, is clamped to 1.0, so the heater starts at full power."),
    ([115],
     "The code starts the previous measurement at 0 and has no first-sample flag. The first reading is 25 °C "
     "with kd = 0.5 and dt = 1 s. What happens?",
     ["D is −12.5 and the output clamps to 0", "D is 0, since nothing has changed yet",
      "D is +12.5 and the output clamps to 1", "D is −0.5, a small dip in the output"],
     "The derivative sees a rise from 0 to 25 °C in one second: −0.5 × 25 = −12.5. That clamps the output to "
     "zero in the very first second; a flag gives the first sample a D term of zero."),
    ([115],
     "In which order are the three gains tuned?",
     ["P first, then I for the offset, then D", "D first to damp, then P, then I", "I first, then P, then D last",
      "All three at once, then each halved"],
     "P sets how quickly the loop responds, I then removes the offset P leaves, and D finally damps the "
     "approach. Check the settling time as well as the overshoot at each step."),
    ([115],
     "The heater's temperature is rising. Which sign does the D term have?",
     ["Negative, so it lowers the output", "Positive, so it raises the output", "Zero, until the error changes",
      "The sign of the current error"],
     "D = −kd × (yn − yn−1) ÷ dt. A rising measurement must reduce the output so that the loop slows its "
     "approach; the wrong sign slowed the settling from 83 s to 147 s in the lesson's experiment."),
    ([115],
     "Why does pid_update clamp the stored integral, not only the final output?",
     ["So it stores no more than the actuator can use", "So the derivative cannot saturate the output",
      "So the error stays inside the sensor range", "So the P term never grows larger than 1"],
     "A clamped output with an unclamped integral looks correct, but the integral keeps growing behind it and "
     "the loop overshoots when the error changes sign: 7.48 °C against 6.18 °C in the experiment."),
    ([115],
     "The heater is simulated with Euler's step, T ← T + dt × (P × k − (T − Tamb)) ÷ τ. When is that "
     "accurate?",
     ["When dt is small next to τ, 1 s against 60 s", "Only while the output is not clamped",
      "When dt equals the time constant τ", "Only for the first few seconds"],
     "Euler's step assumes the rate of change stays constant over one step, which holds when the step is "
     "short compared with how fast the plant changes."),

    # 116 Closed-loop motor control
    ([116],
     "At the end of the ramp the profile asks for 20 rev/s and 100 rev/s². The motor has kv = 50 rev/s and "
     "τ = 0.05 s. What duty does the feedforward give?",
     ["0.5", "0.4", "0.1", "1.0"],
     "dff = (ωcmd + τ × αref) ÷ kv = (20 + 0.05 × 100) ÷ 50 = 0.5. The cruise needs 0.4, and the acceleration "
     "term alone is 0.1, a quarter of the cruise duty."),
    ([116],
     "The moment the loop closes, the motor runs away at full duty. What is the most likely cause?",
     ["The encoder counts the opposite way to the motor", "The integral gain is far too small to hold it",
      "The profile's speed is not added to the command", "The counter wraps every 32 revolutions"],
     "If the count falls when the motor turns forward, every correction makes the error bigger: positive "
     "feedback. Drive a small duty open-loop first and check that the count goes up."),
    ([116],
     "A 512-line encoder runs in the timer's encoder mode with ARR = 0xFFFF. After how many revolutions does "
     "CNT wrap?",
     ["32", "128", "16", "64"],
     "Encoder mode counts four edges per line, 2048 counts per revolution, and the 16-bit counter holds 65 536 "
     "counts, so it wraps every 32 revolutions."),
    ([116],
     "A move is so short that twice the acceleration distance is longer than the move. What does the profile "
     "become?",
     ["A triangle that never reaches vmax", "A trapezoid with a shorter cruise",
      "A step the output clamp smooths", "A trapezoid at half the acceleration"],
     "The profile accelerates over half the distance and then brakes, with ta = √(D ÷ amax), so the speed "
     "peaks below vmax."),
    ([116],
     "A slow axis hums while it holds still, and its measured speed alternates between 0 and 1 count per "
     "period. What is wrong?",
     ["The speed has too little resolution", "The position loop winds up its integral",
      "The acceleration feedforward is too big", "The counter wraps the wrong way round"],
     "Speed is counts per period, so at low speed it can only be 0 or 1 count, a square wave the speed loop "
     "chases. Measure over a longer window, filter it, or time the encoder edges with input capture."),
    ([116],
     "The speed loop's gains are kp = τ ÷ (kv × τc) and ki = 1 ÷ (kv × τc). What are they for τc = 10 ms on "
     "a motor with kv = 50 rev/s and τ = 50 ms?",
     ["kp = 0.1, ki = 2", "kp = 2, ki = 0.1", "kp = 0.5, ki = 10", "kp = 1, ki = 20"],
     "kv × τc = 50 × 0.01 = 0.5, so kp = 0.05 ÷ 0.5 = 0.1 and ki = 1 ÷ 0.5 = 2. The choice cancels the "
     "motor's own time constant, and the closed loop answers with τc."),

    # 117 The FPU, CMSIS-DSP and an FFT
    ([117],
     "The strongest peak of an ADC spectrum is always in bin 0, and a weak low tone is lost. What is the "
     "fix?",
     ["Subtract the block's average first", "Sample at twice the rate instead",
      "Skip the bit-reversal step entirely", "Use a block of 64 samples instead"],
     "The ADC reading sits on an offset far larger than the signal, and bin 0 is that average times N. Its "
     "leakage covers the low bins, so remove the average before windowing."),
    ([117],
     "With a Hann window and N = 256, a tone gives a magnitude of 18 620 in its bin. About what is its "
     "amplitude?",
     ["About 291 codes", "About 145 codes", "About 73 codes", "About 18 620 codes"],
     "With a Hann window a tone near a bin gives A × N ÷ 4, so A = 4 × 18 620 ÷ 256 = 291. Without a window "
     "the factor would be N ÷ 2."),
    ([117],
     "An 8-point FFT reorders its input by bit reversal. At which index does sample 1 end up?",
     ["Index 4", "Index 7", "Index 1", "Index 2"],
     "Sample 1 is 001 in three bits; reversed, 100 is index 4. The reordering puts the even samples first, "
     "as the splitting into halves needs."),
    ([117],
     "A 256-point FFT at 1000 Hz looks at two tones 4 Hz apart. What does the spectrum show?",
     ["One peak, as the two tones merge", "Two clean peaks, one bin apart", "Both tones at the Nyquist bin",
      "No peak, as the tones cancel"],
     "The bins are 3.9 Hz apart, set by the 256 ms block, and the Hann window widens each peak to a few bins, "
     "so tones closer than about 8 Hz merge. Only a longer block separates them."),
    ([117],
     "A 50 Hz hum shows up at 39 Hz on the device. What is the most likely cause?",
     ["Samples taken slower than the fs used in the maths", "Leakage from the offset of the ADC reading",
      "A Hann window that was left out of the code", "Rounding errors in the float butterflies"],
     "Equation 2 assumes the samples came at exactly fs, so a loop that runs slow scales every frequency. Take "
     "the samples with a timer or DMA, and use the rate actually configured."),
    ([117],
     "The C line re[bot] * wr is compiled for the Pico and for the Pico 2. What does each run?",
     ["A ROM call on the Pico, one FPU instruction on the Pico 2",
      "One FPU instruction on the Pico, a ROM call on the Pico 2",
      "A double-precision coprocessor call on both chips",
      "A ROM call on both, since float is in software"],
     "The RP2040's Cortex-M0+ has no FPU and calls ROM routines of about 58 cycles for a multiply; the "
     "RP2350's Cortex-M33 has a single-precision FPU, so the product is one vmul.f32."),
]
