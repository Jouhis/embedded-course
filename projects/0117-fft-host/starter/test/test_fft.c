#include <math.h>
#include <string.h>
#include "unity.h"
#include "fft.h"

/* Part A: the reordering and the transform, against the DFT's definition. */
/* Part B: what a spectrum shows: bins, peaks and leakage.                 */

#define PI_F 3.14159265358979f

static float re[FFT_MAX], im[FFT_MAX], dre[FFT_MAX], dim[FFT_MAX], x[FFT_MAX];

void setUp(void) {
    memset(re, 0, sizeof re);
    memset(im, 0, sizeof im);
}

void tearDown(void) {}

/* Part A ------------------------------------------------------------------ */

static void test_bit_reverse_of_eight(void) {
    for (int i = 0; i < 8; i++) re[i] = (float)i;
    fft_bit_reverse(re, im, 8);
    const float want[8] = {0, 4, 2, 6, 1, 5, 3, 7};     /* 001 <-> 100, 011 <-> 110 */
    TEST_ASSERT_EQUAL_FLOAT_ARRAY(want, re, 8);
}

static void test_impulse_gives_a_flat_spectrum(void) {
    re[0] = 1.0f;
    fft(re, im, 16);
    for (int k = 0; k < 16; k++) {
        TEST_ASSERT_FLOAT_WITHIN(1e-6f, 1.0f, re[k]);
        TEST_ASSERT_FLOAT_WITHIN(1e-6f, 0.0f, im[k]);
    }
}

static void test_constant_goes_to_bin_zero(void) {
    for (int i = 0; i < 32; i++) re[i] = 1.0f;
    fft(re, im, 32);
    TEST_ASSERT_FLOAT_WITHIN(1e-4f, 32.0f, re[0]);
    for (int k = 1; k < 32; k++) {
        TEST_ASSERT_FLOAT_WITHIN(1e-4f, 0.0f, magnitude(re[k], im[k]));
    }
}

static void test_fft_matches_the_dft(void) {
    unsigned s = 1u;
    for (int i = 0; i < 64; i++) {
        s = s * 1103515245u + 12345u;
        x[i] = (float)((s >> 16) & 0x3FF) / 512.0f - 1.0f;   /* repeatable values in -1..1 */
        re[i] = x[i];
    }
    fft(re, im, 64);
    dft(x, dre, dim, 64);
    for (int k = 0; k < 64; k++) {
        TEST_ASSERT_FLOAT_WITHIN(1e-4f, dre[k], re[k]);
        TEST_ASSERT_FLOAT_WITHIN(1e-4f, dim[k], im[k]);
    }
}

/* Part B ------------------------------------------------------------------ */

static void test_tone_on_a_bin_gives_two_clean_peaks(void) {
    /* 8 cycles in 64 samples: all the energy in bins 8 and 64 - 8, each n/2 = 32 high. */
    for (int i = 0; i < 64; i++) re[i] = cosf(2.0f * PI_F * 8.0f * (float)i / 64.0f);
    fft(re, im, 64);
    TEST_ASSERT_FLOAT_WITHIN(1e-3f, 32.0f, magnitude(re[8], im[8]));
    TEST_ASSERT_FLOAT_WITHIN(1e-3f, 32.0f, magnitude(re[56], im[56]));
    TEST_ASSERT_FLOAT_WITHIN(1e-3f, 0.0f, magnitude(re[20], im[20]));
}

static void test_bin_width_at_1_khz_and_256_points(void) {
    TEST_ASSERT_FLOAT_WITHIN(1e-4f, 3.90625f, bin_hz(1, 1000.0f, 256));
    TEST_ASSERT_FLOAT_WITHIN(1e-3f, 500.0f, bin_hz(128, 1000.0f, 256));   /* Nyquist */
}

static void fill_hum(int n) {
    /* An ADC reading of 2000 codes with 300 codes of 50 Hz hum and 100 codes at 120 Hz. */
    for (int i = 0; i < n; i++) {
        float t = (float)i / 1000.0f;
        re[i] = 2000.0f + 300.0f * sinf(2.0f * PI_F * 50.0f * t) + 100.0f * sinf(2.0f * PI_F * 120.0f * t);
        im[i] = 0.0f;
    }
}

static void test_finds_the_hum(void) {
    fill_hum(256);
    remove_mean(re, 256);
    hann(re, 256);
    fft(re, im, 256);
    int k = peak_bin(re, im, 256, 1);
    TEST_ASSERT_EQUAL_INT(13, k);                                      /* 50 / 3.906 = 12.8 */
    TEST_ASSERT_FLOAT_WITHIN(0.01f, 50.78f, bin_hz(k, 1000.0f, 256));
}

static void test_mean_left_in_hides_the_hum(void) {
    fill_hum(256);
    fft(re, im, 256);
    TEST_ASSERT_EQUAL_INT(0, peak_bin(re, im, 256, 0));    /* the 2000-code offset is far bigger */
}

static void test_window_cuts_the_leakage(void) {
    /* 50 Hz is 12.8 bins: between bins, so its energy leaks across the spectrum. Compare bin 40
       (156 Hz, nothing there) with and without the Hann window. */
    for (int i = 0; i < 256; i++) re[i] = sinf(2.0f * PI_F * 50.0f * (float)i / 1000.0f);
    fft(re, im, 256);
    float plain = magnitude(re[40], im[40]);
    memset(im, 0, sizeof im);
    for (int i = 0; i < 256; i++) re[i] = sinf(2.0f * PI_F * 50.0f * (float)i / 1000.0f);
    hann(re, 256);
    fft(re, im, 256);
    float windowed = magnitude(re[40], im[40]);
    TEST_ASSERT_TRUE(plain > 100.0f * windowed);
}

int main(void) {
    UNITY_BEGIN();
    RUN_TEST(test_bit_reverse_of_eight);
    RUN_TEST(test_impulse_gives_a_flat_spectrum);
    RUN_TEST(test_constant_goes_to_bin_zero);
    RUN_TEST(test_fft_matches_the_dft);
    RUN_TEST(test_tone_on_a_bin_gives_two_clean_peaks);
    RUN_TEST(test_bin_width_at_1_khz_and_256_points);
    RUN_TEST(test_finds_the_hum);
    RUN_TEST(test_mean_left_in_hides_the_hum);
    RUN_TEST(test_window_cuts_the_leakage);
    return UNITY_END();
}
