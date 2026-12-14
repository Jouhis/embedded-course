#include <math.h>
#include "fusion.h"

#define RAD_TO_DEG (180.0f / 3.14159265f)

int16_t be16(const uint8_t *p) {
    /* Build the 16-bit pattern first, then reinterpret it as two's complement. Shifting a byte
       into a signed int and adding would turn 0xFF38 into 65336 instead of -200. */
    uint16_t u = (uint16_t)((uint16_t)p[0] << 8 | p[1]);
    return (int16_t)u;
}

float raw_to_g(int16_t raw) {
    return (float)raw / ACCEL_LSB_PER_G;
}

float raw_to_dps(int16_t raw) {
    return (float)raw / GYRO_LSB_PER_DPS;
}

float accel_tilt_deg(float ay, float az) {
    /* atan2 keeps the quadrant and needs no division by az, which is 0 at 90 degrees. The length
       of the vector cancels, so a reading of 0.9 g or 1.1 g gives the same angle. */
    return atan2f(ay, az) * RAD_TO_DEG;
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
    if (f->first) {
        /* Start from the accelerometer: starting at 0 would take several time constants to
           reach a board that was already tilted at power-up. */
        f->angle = accel_deg;
        f->first = false;
        return f->angle;
    }
    /* Gyro path: the last estimate moved on by the rate over one period (short-term accurate,
       drifts with any bias). Accelerometer path: noisy and upset by motion, but never drifts.
       alpha near 1 trusts the gyro for fast changes and lets the accelerometer pull slowly. */
    f->angle = f->alpha * (f->angle + rate_dps * f->dt) + (1.0f - f->alpha) * accel_deg;
    return f->angle;
}

float fusion_time_constant(const fusion_t *f) {
    return f->alpha * f->dt / (1.0f - f->alpha);
}
