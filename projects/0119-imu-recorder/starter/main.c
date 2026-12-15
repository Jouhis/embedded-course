// EXPECT: FRAME SELFTEST OK
/* IMU recorder (lesson 119): samples an MPU-6050 at 100 Hz and streams the raw words to the PC in
 * frames of 25 samples, for host/recorder.py to save as a labelled recording.
 *
 * Holding the button on GP15 marks a gesture: each frame carries one bit per sample saying whether
 * it was held. The firmware sends raw sensor words and nothing else; windows, labels and features
 * are made on the PC, where they can be changed without recording again.
 *
 * The UART carries the start-up text first, then a 0x00 so the host can find the first frame
 * boundary, then only binary frames. The serial monitor shows those as unreadable characters. */
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include "frame.h"
#include "crc16.h"
#include "hardware/i2c.h"
#include "hardware/uart.h"
#include "pico/stdlib.h"

#define I2C_PORT          i2c0      // GP4 SDA, GP5 SCL, as in lesson 114
#define SDA_PIN           4
#define SCL_PIN           5
#define I2C_HZ            400000    // fast mode: the 14-byte burst takes about 0.4 ms
#define MPU_ADDR          0x68      // AD0 low
#define REG_ACCEL_XOUT_H  0x3B      // first of 14 bytes: accel X, Y, Z, temperature, gyro X, Y, Z
#define REG_PWR_MGMT_1    0x6B      // the device powers up asleep: write 0 to wake it
#define REG_WHO_AM_I      0x75
#define BURST_LEN         14

#define BUTTON_PIN        15        // to GND; the internal pull-up makes "held" read 0
#define LINK_UART         uart0     // GP0/GP1, the same UART stdio prints on
#define RATE_HZ           100u
#define PERIOD_US         (1000000u / RATE_HZ)

// The self-test block and the CRC that host/frames.py computes for it ("python host/recorder.py
// selftest"). If this C encoder and the Python decoder disagree on any field, the CRCs differ.
#define SELFTEST_SEQ      7u
#define SELFTEST_FIRST    175u
#define SELFTEST_HELD     0x000000F0u
#define SELFTEST_CRC      0x3C33u

static uint8_t tx[FRAME_WIRE_MAX];   // the frame being sent
static size_t  tx_len, tx_pos;       // tx_pos == tx_len: nothing left to send

static int16_t be16(const uint8_t *p) {
    return (int16_t)(((uint16_t)p[0] << 8) | p[1]);   // the sensor sends the high byte first
}

static bool imu_init(void) {
    i2c_init(I2C_PORT, I2C_HZ);
    gpio_set_function(SDA_PIN, GPIO_FUNC_I2C);
    gpio_set_function(SCL_PIN, GPIO_FUNC_I2C);
    gpio_pull_up(SDA_PIN);
    gpio_pull_up(SCL_PIN);
    uint8_t reg = REG_WHO_AM_I, id = 0;
    uint8_t wake[2] = {REG_PWR_MGMT_1, 0x00};
    return i2c_write_blocking(I2C_PORT, MPU_ADDR, &reg, 1, true) == 1
        && i2c_read_blocking(I2C_PORT, MPU_ADDR, &id, 1, false) == 1 && id == 0x68
        && i2c_write_blocking(I2C_PORT, MPU_ADDR, wake, 2, false) == 2;
}

// One burst, so all six words come from the same sampling instant (lesson 114).
static bool imu_read(int16_t out[IMU_AXES]) {
    uint8_t b[BURST_LEN], reg = REG_ACCEL_XOUT_H;
    if (i2c_write_blocking(I2C_PORT, MPU_ADDR, &reg, 1, true) != 1
        || i2c_read_blocking(I2C_PORT, MPU_ADDR, b, BURST_LEN, false) != BURST_LEN) {
        return false;
    }
    static const uint8_t offset[IMU_AXES] = {0, 2, 4, 8, 10, 12};   // byte 6 is the temperature
    for (unsigned a = 0; a < IMU_AXES; a++) {
        out[a] = be16(&b[offset[a]]);
    }
    return true;
}

// Encodes a known block and compares its CRC with the one Python computed for the same block.
static bool selftest(void) {
    static imu_block_t b;
    b.seq = SELFTEST_SEQ;
    b.rate_hz = RATE_HZ;
    b.first = SELFTEST_FIRST;
    b.held = SELFTEST_HELD;
    b.n = BLOCK_SAMPLES;
    for (unsigned i = 0; i < BLOCK_SAMPLES; i++) {
        for (unsigned a = 0; a < IMU_AXES; a++) {
            b.samples[i][a] = (int16_t)(i * 100 + a * 7 - 1200);
        }
    }
    uint8_t body[FRAME_BODY_MAX];
    size_t len = frame_body(&b, body);
    uint16_t crc = (uint16_t)((body[len - 2] << 8) | body[len - 1]);
    printf("self-test frame: %u bytes, CRC 0x%04X (expected 0x%04X)\n", (unsigned)len, crc, SELFTEST_CRC);
    return len == FRAME_BODY_MAX && crc == SELFTEST_CRC && crc16_ccitt_false(body, len) == 0u;
}

// Moves bytes into the UART's transmit FIFO while it has room, and returns at once when it has
// none. A blocking write of a whole 320-byte frame would hold the loop for about 28 ms at
// 115 200 baud, and two samples would be read late.
static void pump_tx(void) {
    while (tx_pos < tx_len && uart_is_writable(LINK_UART)) {
        uart_putc_raw(LINK_UART, (char)tx[tx_pos++]);
    }
}

int main(void) {
    stdio_init_all();
    gpio_init(BUTTON_PIN);
    gpio_set_dir(BUTTON_PIN, GPIO_IN);
    gpio_pull_up(BUTTON_PIN);

    if (!imu_init()) {
        printf("FAILED: no MPU-6050 at 0x68\n");
        return 1;
    }
    if (!selftest()) {
        printf("FRAME SELFTEST FAILED: fix frame_body() in src/frame.c\n");
    } else {
        printf("FRAME SELFTEST OK\n");
    }
    printf("streaming %u Hz, %u samples per frame; run host/recorder.py\n", RATE_HZ, BLOCK_SAMPLES);
    sleep_ms(10);                       // let the text leave before the binary starts
    uart_putc_raw(LINK_UART, 0x00);     // ends whatever the host collected so far

    static imu_block_t block = {.rate_hz = RATE_HZ};
    uint32_t index = 0;                 // samples taken since start-up
    absolute_time_t next = make_timeout_time_us(PERIOD_US);

    for (;;) {
        pump_tx();
        if (!time_reached(next)) {
            continue;
        }
        next = delayed_by_us(next, PERIOD_US);   // a running deadline: the rate stays 100 Hz

        int16_t *s = block.samples[block.n];
        if (!imu_read(s)) {
            for (unsigned a = 0; a < IMU_AXES; a++) {
                s[a] = 0;                        // keep the time base; the host sees a flat spot
            }
        }
        if (!gpio_get(BUTTON_PIN)) {
            block.held |= 1u << block.n;
        }
        block.n++;
        index++;

        if (block.n == BLOCK_SAMPLES) {
            if (tx_pos == tx_len) {
                tx_len = frame_encode(&block, tx, sizeof tx);
                tx_pos = 0;
            }
            // Otherwise the last frame is still going out and this block is dropped: seq moves
            // on anyway, so the host sees the gap instead of a silent jump in time.
            block.seq++;
            block.first = index;
            block.held = 0;
            block.n = 0;
        }
    }
}
