// Find the hum in a sensor signal with an FFT on the Pico 2 (lesson 117).
// To have a known signal, the samples are made here instead of read from the ADC: 2000 codes of
// sensor reading, 300 codes of 50 Hz mains hum, 100 codes at 120 Hz and a little noise, sampled
// at 1 kHz. The spectrum is computed in float, which the RP2350's FPU executes in hardware.
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include "fft.h"
#include "pico/stdlib.h"

#define N        256         // samples per FFT: a power of two
#define FS_HZ    1000.0f     // sample rate
#define PI_F     3.14159265f
#define MIN_FRAC 0.2f        // report peaks at least 20 % of the strongest one

static float re[N], im[N];
static uint32_t lcg_state = 12345u;

static float noise_codes(void) {   // about +/-16 codes, seeded so every run is the same
    lcg_state = lcg_state * 1103515245u + 12345u;
    return (float)((int32_t)((lcg_state >> 16) & 0x1Fu) - 16);
}

int main(void) {
    stdio_init_all();

    for (int i = 0; i < N; i++) {
        float t = (float)i / FS_HZ;
        re[i] = 2000.0f + 300.0f * sinf(2.0f * PI_F * 50.0f * t)
                        + 100.0f * sinf(2.0f * PI_F * 120.0f * t) + noise_codes();
        im[i] = 0.0f;
    }

    // TODO(learner): turn the samples into a spectrum, in this order:
    //   1. remove_mean(re, N): the 2000-code reading would otherwise be the biggest "peak", in bin 0.
    //   2. hann(re, N): taper the ends so a tone between bins does not leak across the spectrum.
    //   3. fft_init(N), then fft(re, im, N): the transform, in place, between two reads of
    //      time_us_32():  uint32_t t0 = time_us_32();  fft(re, im, N);  fft_us = time_us_32() - t0;
    uint32_t fft_us = 0;

    // The strongest bin must be the hum: within two bins of 50 Hz.
    int top = peak_bin(re, im, N, 1);
    float top_hz = bin_hz(top, FS_HZ, N);
    if (fabsf(top_hz - 50.0f) > 2.0f * bin_hz(1, FS_HZ, N)) {
        printf("FAILED: strongest peak at %.1f Hz, expected the 50 Hz hum\n", (double)top_hz);
        return 1;
    }
    printf("FFT OK: %d points at %.0f Hz, %.2f Hz per bin, fft() took %lu us\n",   // EXPECT: FFT OK
           N, (double)FS_HZ, (double)bin_hz(1, FS_HZ, N), (unsigned long)fft_us);

    // Peaks: bins higher than both neighbours and at least MIN_FRAC of the strongest bin.
    float top_mag = magnitude(re[top], im[top]);
    for (int k = 2; k < N / 2; k++) {
        float m = magnitude(re[k], im[k]);
        if (m >= MIN_FRAC * top_mag && m > magnitude(re[k - 1], im[k - 1]) && m > magnitude(re[k + 1], im[k + 1])) {
            printf("peak at bin %3d: %6.1f Hz, magnitude %8.1f\n", k, (double)bin_hz(k, FS_HZ, N), (double)m);
        }
    }

    while (true) {
        sleep_ms(1000);
    }
}
