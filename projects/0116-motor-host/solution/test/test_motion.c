#include <math.h>
#include "unity.h"
#include "control.h"
#include "encoder.h"
#include "loop.h"
#include "motor.h"
#include "profile.h"

/* Part A: position and speed from the 16-bit counter, across the wrap.     */
/* Part B: the trapezoidal profile and its triangle case.                   */
/* Part C: the controller's arithmetic, one term at a time.                 */
/* Part D: whole moves on the simulated motor, judged on following error.   */

#define ONE_COUNT (1.0f / SIM_CPR)

void setUp(void) {}
void tearDown(void) {}

/* Part A ------------------------------------------------------------------ */

static void test_first_update_is_the_zero(void) {
    enc_t e;
    enc_init(&e);
    TEST_ASSERT_EQUAL_INT32(0, enc_update(&e, 40000u));
    TEST_ASSERT_EQUAL_INT32(0, e.pos);
}

static void test_counts_forward_across_the_wrap(void) {
    enc_t e;
    enc_init(&e);
    enc_update(&e, 65530u);
    TEST_ASSERT_EQUAL_INT32(10, enc_update(&e, 4u));      /* 65530 -> 65535 -> 0 -> 4 */
    TEST_ASSERT_EQUAL_INT32(10, e.pos);
}

static void test_counts_backward_across_the_wrap(void) {
    enc_t e;
    enc_init(&e);
    enc_update(&e, 4u);
    TEST_ASSERT_EQUAL_INT32(-10, enc_update(&e, 65530u));
    TEST_ASSERT_EQUAL_INT32(-10, e.pos);
}

static void test_position_keeps_growing_past_65536(void) {
    enc_t e;
    enc_init(&e);
    uint16_t cnt = 0;
    enc_update(&e, cnt);
    for (int i = 0; i < 100; i++) {          /* 100 periods of 1000 counts: 100 000 counts */
        cnt = (uint16_t)(cnt + 1000u);
        enc_update(&e, cnt);
    }
    TEST_ASSERT_EQUAL_INT32(100000, e.pos);
}

static void test_speed_from_counts_per_period(void) {
    /* 20 counts in 1 ms at 2048 counts per revolution: 20 / 2.048 = 9.765625 rev/s. */
    TEST_ASSERT_FLOAT_WITHIN(1e-4f, 9.765625f, enc_speed_rps(20, 2048.0f, 0.001f));
}

/* Part B ------------------------------------------------------------------ */

static void test_trapezoid_timing(void) {
    profile_t p;
    profile_init(&p, 10.0f, 20.0f, 100.0f);
    /* 0.2 s up to 20 rev/s covers 2 rev, the same down, 6 rev of cruise take 0.3 s. */
    TEST_ASSERT_FLOAT_WITHIN(1e-4f, 0.7f, profile_duration(&p));
}

static void test_trapezoid_points(void) {
    profile_t p;
    profile_init(&p, 10.0f, 20.0f, 100.0f);
    float pos, vel, acc;
    profile_at(&p, 0.1f, &pos, &vel, &acc);          /* accelerating */
    TEST_ASSERT_FLOAT_WITHIN(1e-4f, 0.5f, pos);
    TEST_ASSERT_FLOAT_WITHIN(1e-4f, 10.0f, vel);
    TEST_ASSERT_FLOAT_WITHIN(1e-4f, 100.0f, acc);
    profile_at(&p, 0.35f, &pos, &vel, &acc);         /* cruising: 2 + 20 * 0.15 */
    TEST_ASSERT_FLOAT_WITHIN(1e-4f, 5.0f, pos);
    TEST_ASSERT_FLOAT_WITHIN(1e-4f, 20.0f, vel);
    profile_at(&p, 0.6f, &pos, &vel, &acc);          /* decelerating, 0.1 s left: 10 - 0.5 */
    TEST_ASSERT_FLOAT_WITHIN(1e-4f, 9.5f, pos);
    TEST_ASSERT_FLOAT_WITHIN(1e-4f, 10.0f, vel);
    profile_at(&p, 2.0f, &pos, &vel, &acc);          /* after the end: hold the target */
    TEST_ASSERT_FLOAT_WITHIN(1e-6f, 10.0f, pos);
    TEST_ASSERT_FLOAT_WITHIN(1e-6f, 0.0f, vel);
}

static void test_short_move_is_a_triangle(void) {
    profile_t p;
    profile_init(&p, 2.0f, 20.0f, 100.0f);
    /* Half of 2 rev at 100 rev/s^2 takes sqrt(1 / 50) = 0.1414 s and peaks at 14.14 rev/s. */
    TEST_ASSERT_FLOAT_WITHIN(1e-3f, 14.142f, p.vpeak);
    TEST_ASSERT_FLOAT_WITHIN(1e-4f, 0.2828f, profile_duration(&p));
    float pos, vel, acc;
    profile_at(&p, 0.1414f, &pos, &vel, &acc);
    TEST_ASSERT_FLOAT_WITHIN(1e-3f, 1.0f, pos);
}

/* Part C ------------------------------------------------------------------ */

static void test_feedforward_alone_gives_speed_over_kv(void) {
    motion_ctrl_t c;
    motion_init(&c, 0.0f, 0.0f, 0.0f, 50.0f, 0.0f, 0.001f);
    TEST_ASSERT_FLOAT_WITHIN(1e-5f, 0.2f, motion_update(&c, 0.0f, 10.0f, 0.0f, 0.0f, 10.0f));
}

static void test_acceleration_feedforward_is_tau_times_acc_over_kv(void) {
    motion_ctrl_t c;
    motion_init(&c, 0.0f, 0.0f, 0.0f, 50.0f, 0.05f, 0.001f);
    /* Standing still but asked to accelerate at 100 rev/s^2: 0.05 * 100 / 50 = 0.1 of duty. */
    TEST_ASSERT_FLOAT_WITHIN(1e-5f, 0.1f, motion_update(&c, 0.0f, 0.0f, 100.0f, 0.0f, 0.0f));
}

static void test_position_error_adds_to_the_speed_command(void) {
    motion_ctrl_t c;
    motion_init(&c, 20.0f, 0.0f, 0.0f, 50.0f, 0.0f, 0.001f);
    /* 0.1 rev behind: 20 * 0.1 = 2 rev/s more, which is 2 / 50 = 0.04 of duty. */
    TEST_ASSERT_FLOAT_WITHIN(1e-5f, 0.04f, motion_update(&c, 0.1f, 0.0f, 0.0f, 0.0f, 0.0f));
}

static void test_speed_error_goes_through_the_pi(void) {
    motion_ctrl_t c;
    motion_init(&c, 0.0f, 0.1f, 2.0f, 0.0f, 0.0f, 0.001f);
    /* 5 rev/s short: P = 0.1 * 5 = 0.5, I = 2 * 5 * 0.001 = 0.01. */
    TEST_ASSERT_FLOAT_WITHIN(1e-5f, 0.51f, motion_update(&c, 0.0f, 5.0f, 0.0f, 0.0f, 0.0f));
}

static void test_duty_is_clamped(void) {
    motion_ctrl_t c;
    motion_init(&c, 20.0f, 0.1f, 2.0f, 50.0f, 0.05f, 0.001f);
    TEST_ASSERT_FLOAT_WITHIN(1e-6f, 1.0f, motion_update(&c, 100.0f, 0.0f, 0.0f, 0.0f, 0.0f));
    TEST_ASSERT_FLOAT_WITHIN(1e-6f, -1.0f, motion_update(&c, -100.0f, 0.0f, 0.0f, 0.0f, 0.0f));
}

/* Part D ------------------------------------------------------------------ */

static void test_motor_reaches_63_percent_in_one_tau(void) {
    motor_t m;
    motor_init(&m, SIM_KV, SIM_TAU, SIM_CPR, 0u);
    for (int i = 0; i < 50; i++) {
        motor_step(&m, 1.0f, 0.001f);
    }
    TEST_ASSERT_FLOAT_WITHIN(0.5f, 31.6f, m.speed);    /* 50 * (1 - e^-1) */
}

static void test_move_ends_on_target(void) {
    move_cfg_t cfg = move_default();
    move_metrics_t m = run_move(&cfg, NULL);
    TEST_ASSERT_TRUE(m.final_err <= 3.0f * ONE_COUNT);
}

static void test_each_feedforward_term_cuts_the_following_error(void) {
    move_cfg_t cfg = move_default();
    cfg.feedforward = 0;
    move_metrics_t none = run_move(&cfg, NULL);
    cfg.feedforward = 1;
    move_metrics_t speed = run_move(&cfg, NULL);
    cfg.feedforward = 2;
    move_metrics_t both = run_move(&cfg, NULL);
    TEST_ASSERT_TRUE(speed.max_follow < 0.5f * none.max_follow);
    TEST_ASSERT_TRUE(both.max_follow < 0.5f * speed.max_follow);
}

static void test_integral_removes_the_load_offset(void) {
    move_cfg_t cfg = move_default();
    cfg.load = 0.2f;
    cfg.ki = 0.0f;
    move_metrics_t p_only = run_move(&cfg, NULL);
    /* At rest: duty = kpos * e * (1 / kv + kp) = 2.4 e must hold the 0.2 load: e = 0.083 rev. */
    TEST_ASSERT_FLOAT_WITHIN(0.005f, 0.0833f, p_only.final_err);
    cfg.ki = 2.0f;
    move_metrics_t pi = run_move(&cfg, NULL);
    TEST_ASSERT_TRUE(pi.final_err <= 3.0f * ONE_COUNT);
}

int main(void) {
    UNITY_BEGIN();
    RUN_TEST(test_first_update_is_the_zero);
    RUN_TEST(test_counts_forward_across_the_wrap);
    RUN_TEST(test_counts_backward_across_the_wrap);
    RUN_TEST(test_position_keeps_growing_past_65536);
    RUN_TEST(test_speed_from_counts_per_period);
    RUN_TEST(test_trapezoid_timing);
    RUN_TEST(test_trapezoid_points);
    RUN_TEST(test_short_move_is_a_triangle);
    RUN_TEST(test_feedforward_alone_gives_speed_over_kv);
    RUN_TEST(test_acceleration_feedforward_is_tau_times_acc_over_kv);
    RUN_TEST(test_position_error_adds_to_the_speed_command);
    RUN_TEST(test_speed_error_goes_through_the_pi);
    RUN_TEST(test_duty_is_clamped);
    RUN_TEST(test_motor_reaches_63_percent_in_one_tau);
    RUN_TEST(test_move_ends_on_target);
    RUN_TEST(test_each_feedforward_term_cuts_the_following_error);
    RUN_TEST(test_integral_removes_the_load_offset);
    return UNITY_END();
}
