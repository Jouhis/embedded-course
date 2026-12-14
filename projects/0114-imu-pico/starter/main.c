// Tilt from an MPU6050 with a complementary filter (lesson 114).
// Reads the accelerometer and gyro in one burst at 100 Hz, removes the gyro bias measured at
// start-up, and prints three estimates of the tilt about X: the accelerometer alone, the gyro
// integrated alone, and the two fused. fusion.c is the file the host tests in 0114-fusion-host check.
#include <stdint.h>
#include <stdio.h>
#include "fusion.h"
#include "hardware/i2c.h"
#include "pico/stdlib.h"

#define I2C_PORT        i2c0     // GP4 SDA, GP5 SCL, as in lesson 61
#define SDA_PIN         4
#define SCL_PIN         5
#define I2C_HZ          400000   // fast mode: a 15-byte burst takes about 0.4 ms
#define MPU_ADDR        0x68     // AD0 low
#define REG_ACCEL_XOUT_H 0x3B    // first of 14 bytes: accel X, Y, Z, temperature, gyro X, Y, Z (RM-MPU-6000A, 4.18 to 4.20)
#define REG_PWR_MGMT_1  0x6B     // the device powers up asleep: write 0 to wake it
#define REG_WHO_AM_I    0x75     // reads 0x68
#define BURST_LEN       14

#define DT_S            0.01f    // 100 Hz loop
#define PERIOD_US       10000
#define ALPHA           0.98f    // time constant 0.98 * 0.01 / 0.02 = 0.49 s
#define BIAS_SAMPLES    200      // 2 s of samples with the board still
#define PRINT_EVERY     50       // print twice a second

typedef struct {
    float ay, az;   // g
    float gx;       // deg/s
} imu_sample_t;

static int write_reg(uint8_t reg, uint8_t value) {
    uint8_t buf[2] = {reg, value};
    return i2c_write_blocking(I2C_PORT, MPU_ADDR, buf, 2, false) == 2 ? PICO_OK : PICO_ERROR_GENERIC;
}

// One transaction for all 14 bytes: the register pointer, a repeated START, then a 14-byte read.
// The sensor copies its registers to the read set only while the bus is idle, so a burst gives
// values from one sampling instant; 14 single-byte reads could mix two samples.
static int read_burst(uint8_t out[BURST_LEN]) {
    // TODO(learner): write the register pointer REG_ACCEL_XOUT_H without a STOP (nostop = true),
    // then read BURST_LEN bytes into out with a STOP at the end. Return PICO_OK only if the write
    // sent 1 byte and the read returned BURST_LEN; lesson 61's read_reg() is the one-byte version.
    (void)out;
    return PICO_ERROR_GENERIC;
}

static int read_sample(imu_sample_t *s) {
    uint8_t b[BURST_LEN];
    if (read_burst(b) != PICO_OK) {
        return PICO_ERROR_GENERIC;
    }
    // Offsets in the burst: accel X 0, Y 2, Z 4, temperature 6, gyro X 8, Y 10, Z 12.
    s->ay = raw_to_g(be16(&b[2]));
    s->az = raw_to_g(be16(&b[4]));
    s->gx = raw_to_dps(be16(&b[8]));
    return PICO_OK;
}

int main(void) {
    stdio_init_all();
    i2c_init(I2C_PORT, I2C_HZ);
    gpio_set_function(SDA_PIN, GPIO_FUNC_I2C);
    gpio_set_function(SCL_PIN, GPIO_FUNC_I2C);
    gpio_pull_up(SDA_PIN);
    gpio_pull_up(SCL_PIN);

    uint8_t id = 0, reg = REG_WHO_AM_I;
    i2c_write_blocking(I2C_PORT, MPU_ADDR, &reg, 1, true);
    i2c_read_blocking(I2C_PORT, MPU_ADDR, &id, 1, false);
    if (id != 0x68 || write_reg(REG_PWR_MGMT_1, 0x00) != PICO_OK) {
        printf("FAILED: no MPU6050 at 0x68 (WHO_AM_I 0x%02X)\n", id);
        return 1;
    }

    // Gyro bias: the average rate while the board is still. Every MPU6050 reads a few deg/s
    // when it is not turning; integrated, that would tilt the estimate further every second.
    imu_sample_t s;
    bias_t bias;
    bias_init(&bias);
    absolute_time_t next = get_absolute_time();
    for (int i = 0; i < BIAS_SAMPLES; i++) {
        next = delayed_by_us(next, PERIOD_US);
        sleep_until(next);
        if (read_sample(&s) != PICO_OK) {
            printf("FAILED: burst read\n");
            return 1;
        }
        bias_add(&bias, s.gx);
    }
    float gx_bias = bias_value(&bias);
    printf("gyro bias %.2f deg/s from %d samples\n", gx_bias, BIAS_SAMPLES);
    printf("IMU OK\n");   // EXPECT: IMU OK

    fusion_t fusion;
    fusion_init(&fusion, ALPHA, DT_S);
    float gyro_only = 0.0f;
    bool first = true;

    for (uint32_t n = 0;; n++) {
        // sleep_until on a running deadline keeps the period at 10 ms even when a print takes
        // longer; sleep_ms(10) after the work would make the period 10 ms plus the work.
        next = delayed_by_us(next, PERIOD_US);
        sleep_until(next);
        if (read_sample(&s) != PICO_OK) {
            printf("FAILED: burst read\n");
            continue;
        }
        float rate = s.gx - gx_bias;
        float acc = accel_tilt_deg(s.ay, s.az);
        if (first) {
            gyro_only = acc;   // same start as the filter, so only the drift differs
            first = false;
        } else {
            gyro_only += rate * DT_S;
        }
        float fused = fusion_update(&fusion, rate, acc);

        if (n % PRINT_EVERY == 0) {
            printf("t %6.1f s  accel %6.1f  gyro %6.1f  fused %6.1f\n",
                   (double)(n * DT_S), (double)acc, (double)gyro_only, (double)fused);
        }
    }
}
