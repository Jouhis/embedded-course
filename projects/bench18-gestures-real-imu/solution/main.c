// EXPECT: BENCH18 OK
/* Bench lab 18: gestures from a real IMU. An MPU-6050 on I2C0 (GP4 SDA, GP5 SCL) is sampled at
 * 100 Hz. Two modes, chosen at power-up:
 *   detect (default)       Lab 7's int8 classifier on a sliding window, one event per gesture
 *   record (GP15 held low  one text line per sample for host/record.py:
 *   while starting)        "S <index> <ax> <ay> <az> <gx> <gy> <gz> <held>"
 * In record mode the same button marks gestures: hold it for the whole of each one. */
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include "hardware/i2c.h"
#include "pico/stdlib.h"
#include "lab.h"

#define I2C_PORT          i2c0
#define SDA_PIN           4
#define SCL_PIN           5
#define I2C_HZ            400000
#define MPU_ADDR          0x68      // AD0 low
#define REG_SMPLRT_DIV    0x19      // sample rate = 1 kHz / (1 + div) with the DLPF on (RM-MPU-6000A 4.2)
#define REG_CONFIG        0x1A      // DLPF_CFG in bits 2:0 (RM-MPU-6000A 4.3)
#define REG_ACCEL_XOUT_H  0x3B      // first of 14 bytes: accel X, Y, Z, temperature, gyro X, Y, Z
#define REG_PWR_MGMT_1    0x6B      // the device powers up asleep: write 0 to wake it
#define REG_WHO_AM_I      0x75
#define BURST_LEN         14
#define BUTTON_PIN        15        // to GND, internal pull-up

#define RATE_HZ           100
#define PERIOD_US         (1000000 / RATE_HZ)
#define HOP               25        // a new window every 0.25 s, as in lesson 124
#define VOTE              3         // the last 3 window classes ...
#define VOTE_NEEDED       2         // ... of which 2 must name the same gesture
#define REFRACTORY        4         // windows after an event in which no new event fires

static int16_t be16(const uint8_t *p) {
    return (int16_t)(((uint16_t)p[0] << 8) | p[1]);
}

static bool reg_write(uint8_t reg, uint8_t value) {
    uint8_t b[2] = {reg, value};
    return i2c_write_blocking(I2C_PORT, MPU_ADDR, b, 2, false) == 2;
}

static bool imu_init(void) {
    i2c_init(I2C_PORT, I2C_HZ);
    gpio_set_function(SDA_PIN, GPIO_FUNC_I2C);
    gpio_set_function(SCL_PIN, GPIO_FUNC_I2C);
    gpio_pull_up(SDA_PIN);
    gpio_pull_up(SCL_PIN);
    uint8_t reg = REG_WHO_AM_I, id = 0;
    if (i2c_write_blocking(I2C_PORT, MPU_ADDR, &reg, 1, true) != 1
        || i2c_read_blocking(I2C_PORT, MPU_ADDR, &id, 1, false) != 1 || id != 0x68) {
        return false;
    }
    /* Low-pass at 44 Hz (accelerometer) and 42 Hz (gyroscope) before sampling at 100 Hz, so that
     * vibration above the 50 Hz Nyquist frequency cannot fold into the window (lesson 113). */
    return reg_write(REG_PWR_MGMT_1, 0x00)
        && reg_write(REG_CONFIG, 3)                  // DLPF_CFG = 3
        && reg_write(REG_SMPLRT_DIV, 1000 / RATE_HZ - 1);
}

static bool imu_read(int16_t out[6]) {
    uint8_t b[BURST_LEN], reg = REG_ACCEL_XOUT_H;
    if (i2c_write_blocking(I2C_PORT, MPU_ADDR, &reg, 1, true) != 1
        || i2c_read_blocking(I2C_PORT, MPU_ADDR, b, BURST_LEN, false) != BURST_LEN) {
        return false;
    }
    static const uint8_t offset[6] = {0, 2, 4, 8, 10, 12};   // byte 6 is the temperature
    for (int a = 0; a < 6; a++) {
        out[a] = be16(&b[offset[a]]);
    }
    return true;
}

/* --- Record mode -------------------------------------------------------------------------- */

static void record(void) {
    printf("BENCH18 RECORD rate=%d\n", RATE_HZ);
    uint32_t index = 0;
    absolute_time_t next = make_timeout_time_us(PERIOD_US);
    while (true) {
        sleep_until(next);
        next = delayed_by_us(next, PERIOD_US);
        int16_t s[6];
        if (imu_read(s)) {
            int held = !gpio_get(BUTTON_PIN);
            printf("S %lu %d %d %d %d %d %d %d\n", (unsigned long)index, s[0], s[1], s[2], s[3], s[4], s[5], held);
        }
        index++;                                     // a failed read leaves a gap the PC can see
    }
}

/* --- Detect mode -------------------------------------------------------------------------- */

static int16_t window[LAB_WINDOW][6];                // the newest 100 samples, oldest first
static int fill = 0;
static int recent[VOTE];                             // the last window classes, newest at [0]
static int since = REFRACTORY;                       // windows since the last event

/* One window class in; the gesture class of a new event out, or 0. Class 0 is "none". */
static int detect(int c) {
    memmove(&recent[1], &recent[0], (VOTE - 1) * sizeof recent[0]);
    recent[0] = c;
    since++;
    int votes = 0;
    for (int k = 0; k < VOTE; k++) {
        votes += c != 0 && recent[k] == c;
    }
    if (votes >= VOTE_NEEDED && since > REFRACTORY) {
        since = 0;
        return c;
    }
    return 0;
}

static bool model_check(void) {
    int agree = 0;
    for (int i = 0; i < NTEST; i++) {
        agree += lab_classify(TEST_WINDOWS[i]) == TEST_HOST_CLASS[i];
    }
    printf("model %s: %d classes, %d of %d replayed windows as numpy\n", LAB_KIND_NAME, LAB_CLASSES, agree, NTEST);
    return agree == NTEST;
}

static void detect_loop(void) {
    uint32_t n = 0, events = 0;
    uint64_t t0 = time_us_64();
    absolute_time_t next = make_timeout_time_us(PERIOD_US);
    while (true) {
        sleep_until(next);
        next = delayed_by_us(next, PERIOD_US);
        if (!imu_read(window[fill])) {
            fill = 0;                                // a gap in the stream: start the window afresh
            continue;
        }
        fill++;
        n++;
        if (n == 2 * RATE_HZ) {
            float rate = 1e6f * (float)n / (float)(time_us_64() - t0);
            printf("rate %.1f Hz\n", (double)rate);
            if (rate > 0.98f * RATE_HZ && rate < 1.02f * RATE_HZ) {
                printf("BENCH18 OK\n");
            }
        }
        if (fill < LAB_WINDOW) {
            continue;
        }
        int c = lab_classify((const int16_t (*)[LAB_AXES])window);
        int e = detect(c);
        if (e) {
            events++;
            printf("EVENT %s (%lu)\n", LAB_CLASS_NAMES[e], (unsigned long)events);
        }
#ifdef DIAG
        /* The standardised means of the six axes: far beyond +-3 means a way of holding the sensor
         * that the training data never showed. */
        const float *z = lab_last_features();
        printf("window %-7s z(mean) %5.1f %5.1f %5.1f %5.1f %5.1f %5.1f\n", LAB_CLASS_NAMES[c],
               (double)z[0], (double)z[4], (double)z[8], (double)z[12], (double)z[16], (double)z[20]);
#endif
        memmove(window[0], window[HOP], (LAB_WINDOW - HOP) * sizeof window[0]);
        fill = LAB_WINDOW - HOP;
    }
}

int main(void) {
    stdio_init_all();
    gpio_init(BUTTON_PIN);
    gpio_set_dir(BUTTON_PIN, GPIO_IN);
    gpio_pull_up(BUTTON_PIN);
    sleep_ms(200);
    printf("\nBench lab 18: gestures from a real IMU\n");
    if (!imu_init()) {
        printf("BENCH18 FAILED: no MPU-6050 at 0x68 (check SDA on GP4, SCL on GP5, 3V3 and GND)\n");
        while (true) {
            sleep_ms(1000);
        }
    }
    if (!gpio_get(BUTTON_PIN)) {
        record();
    }
    if (!model_check()) {
        printf("BENCH18 FAILED: the classifier differs from numpy\n");
    }
    detect_loop();
}
