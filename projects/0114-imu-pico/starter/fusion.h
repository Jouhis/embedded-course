/* Tilt from an IMU: raw MPU-6050 words to units, the accelerometer's angle, and a complementary
 * filter that fuses it with the gyro rate (lesson 114).
 *
 * The board tilts about its X axis. Flat, the accelerometer reads +1 g on Z; tilted by theta it
 * reads sin(theta) g on Y and cos(theta) g on Z, and the gyro's X rate is d(theta)/dt. Plain C with
 * no hardware access, so the same file runs on the PC and the Pico.
 */
#ifndef FUSION_H
#define FUSION_H

#include <stdbool.h>
#include <stdint.h>

#define ACCEL_LSB_PER_G    16384.0f   /* AFS_SEL = 0, +/-2 g (PS-MPU-6000A, section 6.2) */
#define GYRO_LSB_PER_DPS   131.0f     /* FS_SEL = 0, +/-250 deg/s (PS-MPU-6000A, section 6.1) */

int16_t be16(const uint8_t *p);              /* two register bytes, high byte first, to a signed word */
float   raw_to_g(int16_t raw);               /* accelerometer word to g */
float   raw_to_dps(int16_t raw);             /* gyro word to degrees per second */
float   accel_tilt_deg(float ay, float az);  /* the tilt about X that gravity alone gives */

/* Gyro bias: the average rate read while the board is still. */
typedef struct {
    float sum;
    int   n;
} bias_t;

void  bias_init(bias_t *b);
void  bias_add(bias_t *b, float rate_dps);
float bias_value(const bias_t *b);           /* 0 until a sample has been added */

/* Complementary filter: angle = alpha * (angle + rate * dt) + (1 - alpha) * accel_angle. */
typedef struct {
    float alpha;   /* weight of the gyro path, 0..1 */
    float dt;      /* sample period in seconds */
    float angle;   /* the estimate, in degrees */
    bool  first;   /* true until the first update, which starts from the accelerometer's angle */
} fusion_t;

void  fusion_init(fusion_t *f, float alpha, float dt);
float fusion_update(fusion_t *f, float rate_dps, float accel_deg);
float fusion_time_constant(const fusion_t *f);   /* alpha * dt / (1 - alpha), in seconds */

#endif
