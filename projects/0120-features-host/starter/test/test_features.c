/* Tests for features.c (lesson 120): the C features against the numbers numpy computed for the
 * same windows (vectors.h, from host/make_vectors.py), plus the properties that explain them. */
#include <math.h>
#include <stdio.h>
#include <string.h>
#include "unity.h"
#include "features.h"
#include "vectors.h"

/* float on the device against float64 in numpy: agree to 0.01 % or 1e-5, whichever is larger. */
static void assert_close(float want, float got, const char *what) {
    float tol = fmaxf(1e-5f, 1e-4f * fabsf(want));
    TEST_ASSERT_FLOAT_WITHIN_MESSAGE(tol, want, got, what);
}

void setUp(void) {}
void tearDown(void) {}

/* Part A: the gesture features ---------------------------------------------- */

static void test_gesture_features_match_numpy(void) {
    float f[GESTURE_FEATURES];
    for (int g = 0; g < VEC_GESTURES; g++) {
        gesture_features(vec_gesture[g], VEC_WINDOW, f);
        for (int i = 0; i < GESTURE_FEATURES; i++) {
            char msg[48];
            snprintf(msg, sizeof msg, "window %d, feature %d (axis %d, kind %d)", g, i, i / 4, i % 4);
            assert_close(vec_gesture_features[g][i], f[i], msg);
        }
    }
}

static void test_still_sensor_has_gravity_mean_and_no_spread(void) {
    static int16_t w[50][IMU_AXES];
    for (int i = 0; i < 50; i++) {
        w[i][2] = 16384;                       /* 1 g on Z, nothing else: lying flat */
    }
    float f[GESTURE_FEATURES];
    gesture_features((const int16_t (*)[IMU_AXES])w, 50, f);
    TEST_ASSERT_EQUAL_FLOAT(1.0f, f[2 * FEATS_PER_AXIS + 0]);   /* az mean */
    for (int a = 0; a < IMU_AXES; a++) {
        TEST_ASSERT_EQUAL_FLOAT(0.0f, f[a * FEATS_PER_AXIS + 1]);  /* std */
        TEST_ASSERT_EQUAL_FLOAT(0.0f, f[a * FEATS_PER_AXIS + 2]);  /* range */
        TEST_ASSERT_EQUAL_FLOAT(0.0f, f[a * FEATS_PER_AXIS + 3]);  /* step */
    }
}

static void test_gyro_words_become_degrees_per_second(void) {
    static int16_t w[4][IMU_AXES];
    const int16_t gx[4] = {0, 1310, 0, -1310};  /* 0, +10, 0, -10 deg/s */
    for (int i = 0; i < 4; i++) {
        w[i][3] = gx[i];
    }
    float f[GESTURE_FEATURES];
    gesture_features((const int16_t (*)[IMU_AXES])w, 4, f);
    float *o = &f[3 * FEATS_PER_AXIS];
    TEST_ASSERT_FLOAT_WITHIN(1e-5f, 0.0f, o[0]);
    TEST_ASSERT_FLOAT_WITHIN(1e-4f, 7.0710678f, o[1]);  /* sqrt((0 + 100 + 0 + 100) / 4) */
    TEST_ASSERT_FLOAT_WITHIN(1e-4f, 20.0f, o[2]);
    TEST_ASSERT_FLOAT_WITHIN(1e-4f, 10.0f, o[3]);       /* three steps of 10 */
}

static void test_normalize_uses_the_training_constants(void) {
    float f[3] = {1.0f, 30.0f, -2.0f};
    const float mean[3] = {0.5f, 10.0f, -2.0f};
    const float scale[3] = {0.25f, 40.0f, 1.0f};
    normalize(f, mean, scale, 3);
    TEST_ASSERT_EQUAL_FLOAT(2.0f, f[0]);
    TEST_ASSERT_EQUAL_FLOAT(0.5f, f[1]);
    TEST_ASSERT_EQUAL_FLOAT(0.0f, f[2]);
}

/* Part B: the band energies ------------------------------------------------- */

static void test_band_energies_match_numpy(void) {
    float db[VEC_BANDS];
    for (int v = 0; v < VEC_VIB; v++) {
        band_energies_db(vec_vib[v], VEC_VIB_N, VEC_VIB_FS, vec_band_edges, VEC_BANDS, db);
        for (int b = 0; b < VEC_BANDS; b++) {
            char msg[32];
            snprintf(msg, sizeof msg, "window %d, band %d", v, b);
            TEST_ASSERT_FLOAT_WITHIN_MESSAGE(0.01f, vec_vib_bands_db[v][b], db[b], msg);   /* dB */
        }
    }
}

static void test_a_tone_lands_in_its_band(void) {
    static float x[256];
    for (int i = 0; i < 256; i++) {
        x[i] = sinf(2.0f * 3.14159265f * 125.0f * (float)i / 1000.0f);   /* bin 32 exactly */
    }
    const float edges[4] = {0.0f, 100.0f, 150.0f, 500.0f};
    float db[3];
    band_energies_db(x, 256, 1000.0f, edges, 3, db);
    TEST_ASSERT_TRUE(db[1] > db[0] + 60.0f);   /* the window's leakage stays in 120..130 Hz */
    TEST_ASSERT_TRUE(db[1] > db[2] + 60.0f);
}

static void test_input_is_not_changed(void) {
    static float x[64], copy[64];
    for (int i = 0; i < 64; i++) {
        x[i] = copy[i] = (float)(i % 7) - 3.0f;
    }
    const float edges[2] = {0.0f, 500.0f};
    float db[1];
    band_energies_db(x, 64, 1000.0f, edges, 1, db);
    TEST_ASSERT_EQUAL_MEMORY(copy, x, sizeof x);
}

int main(void) {
    UNITY_BEGIN();
    RUN_TEST(test_gesture_features_match_numpy);
    RUN_TEST(test_still_sensor_has_gravity_mean_and_no_spread);
    RUN_TEST(test_gyro_words_become_degrees_per_second);
    RUN_TEST(test_normalize_uses_the_training_constants);
    RUN_TEST(test_band_energies_match_numpy);
    RUN_TEST(test_a_tone_lands_in_its_band);
    RUN_TEST(test_input_is_not_changed);
    return UNITY_END();
}
