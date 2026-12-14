# Checkpoint 9: Signals, motion and control (lessons 113-117). Built by build_checkpoint.py.
# Each question: (lessons, prompt, [right, wrong, wrong, wrong], why). The right option is listed first.

GOAL = """You find out which of lessons 113 to 117 have stuck: how a filter smooths a reading and what it
    cannot repair, how two motion sensors are fused into one angle, how a PID loop holds a heater and a cascade
    holds a motor on its profile, and how an FFT finds a frequency. Then you know what to go over again before
    the electives and the capstone."""

SOURCES = """The facts come from the MPU-6000 <a href="https://cdn.sparkfun.com/datasheets/Components/General%20IC/PS-MPU-6000A.pdf" target="_blank" rel="noopener">product specification</a>
    and <a href="https://cdn.sparkfun.com/datasheets/Sensors/Accelerometers/RM-MPU-6000A.pdf" target="_blank" rel="noopener">register map</a>,
    <a href="https://www.st.com/resource/en/reference_manual/rm0008-stm32f101xx-stm32f102xx-stm32f103xx-stm32f105xx-and-stm32f107xx-advanced-armbased-32bit-mcus-stmicroelectronics.pdf" target="_blank" rel="noopener">RM0008</a>
    section 15 for the encoder counter, and the <a href="https://datasheets.raspberrypi.com/rp2040/rp2040-datasheet.pdf" target="_blank" rel="noopener">RP2040</a>
    and <a href="https://datasheets.raspberrypi.com/rp2350/rp2350-datasheet.pdf" target="_blank" rel="noopener">RP2350</a> datasheets
    for floating point. Each lesson lists its own sources."""


QUESTIONS = [
    # 113 Digital filtering
    ([113],
     "A pressure sensor is sampled 100 times a second, and a 90 Hz vibration reaches the ADC with no "
     "analogue filter. What does the firmware see?",
     ["A 10 Hz wobble that no digital filter can remove", "Nothing, because 90 Hz is too fast for the ADC",
      "A 90 Hz ripple that a moving average removes", "A 190 Hz tone folded above the sample rate"],
     "The Nyquist frequency is 50 Hz, so 90 Hz folds down to 100 − 90 = 10 Hz during sampling. Once sampled it "
     "is indistinguishable from a real 10 Hz change, so it has to be filtered in analogue before the ADC."),
    ([113],
     "A moving average keeps a running sum and a ring buffer of the last 8 samples. In what order does one "
     "update work?",
     ["Subtract the oldest sample, then overwrite its slot", "Overwrite the oldest slot, then subtract its value",
      "Add up all eight slots again, then divide by 8", "Divide the new sample by 8, then add it to the sum"],
     "The slot the index points at holds the sample that is leaving. Overwriting it first loses that value, so "
     "the sum keeps a sample it should have dropped and drifts away from the true average."),
    ([113],
     "A step from 0 to 1000 enters a 4-sample moving average whose slots all hold 0. What are its first four "
     "outputs?",
     ["250, 500, 750, 1000", "125, 234, 330, 414", "1000, 1000, 1000, 1000", "0, 250, 500, 750"],
     "Each new 1000 replaces a 0, so the sum grows by 1000 a sample and the output by a quarter of the step. "
     "125, 234, 330, 414 is the EMA with α = 1/8, which never quite arrives."),

    # 114 IMU and sensor fusion
    ([114],
     "An MPU-6050 at its default ±250 °/s range gives a gyroscope word of −262. What does that mean?",
     ["The board turns at 2 °/s the negative way", "The board is tilted 2° the negative way",
      "The board turns at 262 °/s the negative way", "The board accelerates at −2 g on that axis"],
     "The gyroscope gives 131 LSB per °/s at this range, so −262 is −2 °/s. It measures how fast the angle "
     "changes, never the angle itself; a still board reads zero at any tilt."),
    ([114],
     "A still board's gyroscope reads 0.5 °/s with nothing turning, and the angle is computed from the "
     "gyroscope alone. How far off is it after one minute?",
     ["30°, and the error keeps growing", "0.5°, the size of the bias itself",
      "0.25°, and then the error stops", "None, because the bias averages out"],
     "Integrating adds b × Δt every sample, so the error is b × t: 0.5 °/s for 60 s is 30°, and it grows "
     "without limit. Only a reference that does not drift, the accelerometer, can pull it back."),
    ([114, 113],
     "A complementary filter runs at 100 Hz with α = 0.98. About what is its time constant?",
     ["0.49 s", "0.98 s", "0.02 s", "49 s"],
     "τ = α × Δt ÷ (1 − α) = 0.98 × 0.01 ÷ 0.02 = 0.49 s. The accelerometer path is lesson 113's EMA with "
     "weight 0.02, and −1 ÷ ln(0.98) = 49.5 samples gives the same 0.495 s."),

    # 115 PID control
    ([115],
     "A heater under P control alone settles a few degrees below its setpoint. Which change removes that "
     "offset?",
     ["Adding an integral term that grows while error remains", "Adding a derivative term that reacts to the slope",
      "Raising kp until the remaining gap closes fully", "Lowering the output clamp so it pushes less hard"],
     "With P alone the heater settles where its heat loss balances kp × error, so some error must remain. The "
     "integral keeps adding up that error and pushing until it is gone."),
    ([115],
     "During a long warm-up the heater's output sits at 100 % and the stored integral is not clamped. What "
     "happens when the temperature reaches the setpoint?",
     ["A large overshoot while the integral unwinds", "The output drops to zero on the next sample",
      "The temperature stops exactly on the setpoint", "The derivative term cancels the integral out"],
     "The integral kept growing behind a saturated output, so at the setpoint it is far larger than the actuator "
     "can use, and the output stays high until the error has been negative for a long time. Clamping the stored "
     "integral to the output range prevents it."),
    ([115],
     "The setpoint jumps by 35 °C, kd = 0.5, and the D term is computed from the error. What happens on that "
     "sample?",
     ["The output gets a one-sample kick of 17.5", "Nothing, since the temperature has not moved",
      "The integral jumps by 17.5 and then stays", "The output falls by 17.5 for one sample"],
     "The error jumps by 35 in one sample, so kd × 35 = 17.5 is added for that sample. The measurement does "
     "not jump when the setpoint does, which is why the course differentiates the measurement instead."),
    ([115, 116],
     "A controller written for dt in seconds is called with dt = 1000, the period in milliseconds. What shows "
     "up first?",
     ["The output sits at its limit for many samples", "The loop oscillates with a period of 1 s",
      "The derivative kicks the output every sample", "Nothing, because dt cancels out of the sum"],
     "The integral grows a thousand times too fast and pins the output at its limit; the derivative becomes "
     "a thousand times too small. Keep dt in the unit of the plant's time constant, in this course seconds."),

    # 116 Closed-loop motor control
    ([116],
     "The 16-bit encoder counter reads 65 530, and one period later 4. Taken as int16_t, what is the "
     "difference?",
     ["+10 counts", "−65 526 counts", "−10 counts", "+65 526 counts"],
     "(uint16_t)(4 − 65 530) is 10, and as int16_t it stays +10, so the shaft moved forward across the wrap. "
     "This holds while the shaft moves less than 32 768 counts in one period."),
    ([116],
     "A trapezoidal profile moves 10 revolutions with vmax = 20 rev/s and amax = 100 rev/s². How long does "
     "the move take?",
     ["0.7 s", "0.5 s", "0.2 s", "0.9 s"],
     "Accelerating takes 20 ÷ 100 = 0.2 s and covers 2 revolutions, the same for braking, so 6 revolutions "
     "are left to cruise at 20 rev/s, 0.3 s. In all 0.2 + 0.3 + 0.2 = 0.7 s."),
    ([116, 115],
     "Why do motion controllers nest a speed PI inside a position loop instead of one PID from position to "
     "duty?",
     ["The fast inner loop handles loads and lag", "A single PID cannot hold a position at all",
      "The outer loop then needs no gain of its own", "The encoder can only measure the speed"],
     "The speed PI corrects a load or the motor's lag where it appears, within about 10 ms in the project, and "
     "the slower position loop only has to turn position error into a speed command."),
    ([116],
     "With feedback alone the motor falls almost 100 counts behind while it accelerates. Which addition cuts "
     "that error the most?",
     ["Feedforward of speed and acceleration", "A larger integral gain in the speed PI",
      "A faster control rate of 10 kHz", "A higher position gain in the outer loop"],
     "Feedback acts only after an error exists. Feedforward from the motor model supplies the duty before "
     "that, and with both terms the project's worst following error falls from 97 counts to 6."),

    # 117 The FPU, CMSIS-DSP and an FFT
    ([117],
     "A signal is sampled at 1000 Hz and a 256-point FFT is taken. In which bin does a 50 Hz hum peak?",
     ["Bin 13, centred on 50.78 Hz", "Bin 50, one bin per hertz", "Bin 12, centred on 46.88 Hz",
      "Bin 128, the Nyquist bin"],
     "The bins are 1000 ÷ 256 = 3.906 Hz apart, and 50 ÷ 3.906 = 12.8, so the nearest bin is 13, which stands "
     "for 13 × 3.906 = 50.78 Hz."),
    ([117],
     "On the Pico 2 an FFT runs several times slower than expected, and the disassembly shows calls in the "
     "middle of the butterflies. What is the likely cause?",
     ["A constant written as 0.5 instead of 0.5f", "The FPU registers being stacked lazily",
      "A block length that is a power of two", "The Hann window applied before the FFT"],
     "An unsuffixed constant is a double, so the expression is promoted to double precision, which the "
     "Cortex-M33's single-precision FPU does not do. Write 0.5f, call sinf, and build with -Wdouble-promotion."),
    ([117, 113],
     "A 700 Hz tone reaches an ADC sampling at 1000 Hz, ahead of a 256-point FFT. Where does it appear in the "
     "spectrum?",
     ["At 300 Hz, as an alias", "At 700 Hz, in bin 179", "Nowhere, the FFT drops it", "At 500 Hz, in the top bin"],
     "The spectrum ends at the Nyquist frequency, 500 Hz, bin 128. A 700 Hz tone folds to 1000 − 700 = 300 Hz "
     "during sampling, so the FFT sees a tone that is not there; the analogue filter must remove it first."),
    ([117],
     "How many butterflies does a 256-point FFT take, against the DFT's 65 536 multiplications?",
     ["1024", "256", "65 536", "2048"],
     "There are log2 256 = 8 stages of 256 ÷ 2 = 128 butterflies each, so (N ÷ 2) × log2N = 1024."),
]
