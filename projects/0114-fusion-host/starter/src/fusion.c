#include <math.h>   /* atan2f */
#include "fusion.h"

/* raw_to_g, raw_to_dps, the bias average and the time constant are done for you. Write be16,
 * accel_tilt_deg and fusion_update so the tests in test/test_fusion.c pass, in that order. */

#define RAD_TO_DEG (180.0f / 3.14159265f)   /* for accel_tilt_deg */

int16_t be16(const uint8_t *p) {
    /* TODO(learner): p[0] is the high byte, p[1] the low byte. Join them into a uint16_t, then
       cast to int16_t so 0xFF38 comes out as -200. */
    (void)p;
    return 0;
}

float raw_to_g(int16_t raw) {
    return (float)raw / ACCEL_LSB_PER_G;
}

float raw_to_dps(int16_t raw) {
    return (float)raw / GYRO_LSB_PER_DPS;
}

float accel_tilt_deg(float ay, float az) {
    /* TODO(learner): the angle whose sine is ay and cosine az, in degrees. Use atan2f(ay, az),
       not atanf(ay / az): it keeps the quadrant and works when az is 0. */
    (void)ay;
    (void)az;
    return 0.0f;
}

void bias_init(bias_t *b) {
    b->sum = 0.0f;
    b->n = 0;
}

void bias_add(bias_t *b, float rate_dps) {
    b->sum += rate_dps;
    b->n++;
}

float bias_value(const bias_t *b) {
    return b->n > 0 ? b->sum / (float)b->n : 0.0f;
}

void fusion_init(fusion_t *f, float alpha, float dt) {
    f->alpha = alpha;
    f->dt = dt;
    f->angle = 0.0f;
    f->first = true;
}

float fusion_update(fusion_t *f, float rate_dps, float accel_deg) {
    /* TODO(learner): on the first call (f->first), set the angle to accel_deg and clear first.
       After that: angle = alpha * (angle + rate_dps * dt) + (1 - alpha) * accel_deg.
       Return the new angle. */
    (void)rate_dps;
    (void)accel_deg;
    return f->angle;
}

float fusion_time_constant(const fusion_t *f) {
    return f->alpha * f->dt / (1.0f - f->alpha);
}
