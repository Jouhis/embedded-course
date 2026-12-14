#include <math.h>
#include "unity.h"
#include "fusion.h"

/* Part A: raw register bytes to units.                                    */
/* Part B: the accelerometer's angle and the gyro bias.                    */
/* Part C: the complementary filter, judged against what the gyro or the   */
/*         accelerometer would give alone.                                  */

#define DT     0.01f    /* 100 Hz, the rate the Pico project runs at */
#define ALPHA  0.98f    /* time constant 0.98 * 0.01 / 0.02 = 0.49 s */

static fusion_t f;

void setUp(void) {
    fusion_init(&f, ALPHA, DT);
}

void tearDown(void) {}

/* Part A ------------------------------------------------------------------ */

static void test_be16_joins_high_byte_first(void) {
    const uint8_t bytes[2] = {0x12, 0x34};
    TEST_ASSERT_EQUAL_INT16(0x1234, be16(bytes));
}

static void test_be16_keeps_the_sign(void) {
    const uint8_t bytes[2] = {0xFF, 0x38};
    TEST_ASSERT_EQUAL_INT16(-200, be16(bytes));
}

static void test_raw_to_g_and_dps(void) {
    TEST_ASSERT_FLOAT_WITHIN(1e-6f, 1.0f, raw_to_g(16384));
    TEST_ASSERT_FLOAT_WITHIN(1e-6f, -0.5f, raw_to_g(-8192));
    TEST_ASSERT_FLOAT_WITHIN(1e-6f, 1.0f, raw_to_dps(131));
    TEST_ASSERT_FLOAT_WITHIN(1e-4f, 250.0f, raw_to_dps(32750));
}

/* Part B ------------------------------------------------------------------ */

static void test_accel_tilt_of_level_and_30_degrees(void) {
    TEST_ASSERT_FLOAT_WITHIN(1e-4f, 0.0f, accel_tilt_deg(0.0f, 1.0f));
    TEST_ASSERT_FLOAT_WITHIN(1e-3f, 30.0f, accel_tilt_deg(0.5f, 0.8660254f));
    TEST_ASSERT_FLOAT_WITHIN(1e-3f, -30.0f, accel_tilt_deg(-0.5f, 0.8660254f));
}

static void test_accel_tilt_ignores_the_vector_length(void) {
    /* 1.2 g along the same direction, as during a push: the angle does not change. */
    TEST_ASSERT_FLOAT_WITHIN(1e-3f, 30.0f, accel_tilt_deg(0.6f, 1.0392305f));
}

static void test_accel_tilt_works_at_90_degrees(void) {
    TEST_ASSERT_FLOAT_WITHIN(1e-3f, 90.0f, accel_tilt_deg(1.0f, 0.0f));
}

static void test_bias_is_the_average_rate_at_rest(void) {
    bias_t b;
    bias_init(&b);
    TEST_ASSERT_FLOAT_WITHIN(1e-6f, 0.0f, bias_value(&b));
    bias_add(&b, 0.4f);
    bias_add(&b, 0.6f);
    bias_add(&b, 0.5f);
    TEST_ASSERT_FLOAT_WITHIN(1e-5f, 0.5f, bias_value(&b));
}

/* Part C ------------------------------------------------------------------ */

static void test_time_constant_is_0_49_s(void) {
    TEST_ASSERT_FLOAT_WITHIN(1e-4f, 0.49f, fusion_time_constant(&f));
}

static void test_first_update_starts_from_the_accelerometer(void) {
    TEST_ASSERT_FLOAT_WITHIN(1e-5f, 30.0f, fusion_update(&f, 0.0f, 30.0f));
}

static void test_second_update_follows_the_formula(void) {
    fusion_update(&f, 0.0f, 10.0f);
    /* 0.98 * (10 + 20 * 0.01) + 0.02 * 10 = 9.996 + 0.2 = 10.196 */
    TEST_ASSERT_FLOAT_WITHIN(1e-4f, 10.196f, fusion_update(&f, 20.0f, 10.0f));
}

static void test_gyro_alone_drifts_with_its_bias(void) {
    /* Integrating a still gyro with a 0.5 deg/s bias for 60 s: 30 degrees of drift. */
    float angle = 0.0f;
    for (int i = 0; i < 6000; i++) {
        angle += 0.5f * DT;
    }
    TEST_ASSERT_FLOAT_WITHIN(0.01f, 30.0f, angle);
}

static void test_fusion_holds_the_bias_error_to_bias_times_tau(void) {
    /* The same still board through the filter: the error settles at bias * tau = 0.5 * 0.49. */
    fusion_update(&f, 0.5f, 0.0f);
    for (int i = 0; i < 6000; i++) {
        fusion_update(&f, 0.5f, 0.0f);
    }
    TEST_ASSERT_FLOAT_WITHIN(0.002f, 0.245f, f.angle);
}

static void test_fusion_follows_a_rotation_without_lag(void) {
    /* A real rotation at 30 deg/s for 1 s, with a perfect accelerometer: the gyro path carries
       it, so the estimate stays close to the true angle the whole way. */
    float truth = 0.0f;
    fusion_update(&f, 0.0f, truth);
    for (int i = 0; i < 100; i++) {
        truth += 30.0f * DT;
        fusion_update(&f, 30.0f, truth);
    }
    TEST_ASSERT_FLOAT_WITHIN(0.5f, 30.0f, f.angle);
}

static void test_fusion_moves_to_a_new_accel_angle_with_tau(void) {
    /* The accelerometer says 10 degrees, the gyro says still: after one time constant (49
       samples) the estimate has covered about 63 percent of the way. */
    fusion_update(&f, 0.0f, 0.0f);
    for (int i = 0; i < 49; i++) {
        fusion_update(&f, 0.0f, 10.0f);
    }
    TEST_ASSERT_FLOAT_WITHIN(0.2f, 6.3f, f.angle);
}

int main(void) {
    UNITY_BEGIN();
    RUN_TEST(test_be16_joins_high_byte_first);
    RUN_TEST(test_be16_keeps_the_sign);
    RUN_TEST(test_raw_to_g_and_dps);
    RUN_TEST(test_accel_tilt_of_level_and_30_degrees);
    RUN_TEST(test_accel_tilt_ignores_the_vector_length);
    RUN_TEST(test_accel_tilt_works_at_90_degrees);
    RUN_TEST(test_bias_is_the_average_rate_at_rest);
    RUN_TEST(test_time_constant_is_0_49_s);
    RUN_TEST(test_first_update_starts_from_the_accelerometer);
    RUN_TEST(test_second_update_follows_the_formula);
    RUN_TEST(test_gyro_alone_drifts_with_its_bias);
    RUN_TEST(test_fusion_holds_the_bias_error_to_bias_times_tau);
    RUN_TEST(test_fusion_follows_a_rotation_without_lag);
    RUN_TEST(test_fusion_moves_to_a_new_accel_angle_with_tau);
    return UNITY_END();
}
