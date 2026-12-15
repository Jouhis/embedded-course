/* frame.h: one block of IMU samples as a frame on the UART (lesson 119).
 *
 * Body (before COBS), every field little-endian:
 *   0      type       FRAME_TYPE_IMU_BLOCK
 *   1      axes       6: accel X, Y, Z, then gyro X, Y, Z
 *   2      n          samples in the block
 *   3      reserved   0
 *   4..5   seq        block counter, wraps at 65 536: a gap means the host lost blocks
 *   6..7   rate_hz    sample rate
 *   8..11  first      index of the block's first sample since start-up
 *   12..15 held       bit i set = the button was held during sample i
 *   16..   samples    n x 6 int16, sample by sample
 *   end    CRC-16/CCITT-FALSE of all bytes before it, high byte first
 * On the wire: COBS(body) and one 0x00 delimiter, as in lesson 107. host/frames.py is the same
 * format written in Python; the two were written separately so each checks the other. */
#ifndef FRAME_H
#define FRAME_H

#include <stddef.h>
#include <stdint.h>

#define FRAME_TYPE_IMU_BLOCK 0x01u
#define IMU_AXES             6u
#define BLOCK_SAMPLES        25u     /* a quarter of a second at 100 Hz */
#define FRAME_HEADER_LEN     16u
#define FRAME_CRC_LEN        2u
#define FRAME_BODY_MAX       (FRAME_HEADER_LEN + BLOCK_SAMPLES * IMU_AXES * 2u + FRAME_CRC_LEN)
/* COBS adds at most one byte per 254 and one more; then the delimiter. */
#define FRAME_WIRE_MAX       (FRAME_BODY_MAX + FRAME_BODY_MAX / 254u + 1u + 1u)

typedef struct {
    uint16_t seq;
    uint16_t rate_hz;
    uint32_t first;                               /* index of samples[0] */
    uint32_t held;                                /* button mask, bit i for samples[i] */
    uint8_t  n;                                   /* samples filled so far */
    int16_t  samples[BLOCK_SAMPLES][IMU_AXES];
} imu_block_t;

/* Writes the body (header, samples, CRC) into body[FRAME_BODY_MAX]. Returns its length. */
size_t frame_body(const imu_block_t *b, uint8_t *body);

/* Writes the whole frame for the wire: COBS of the body and the 0x00 delimiter.
 * Returns its length, or 0 if it did not fit in cap bytes. */
size_t frame_encode(const imu_block_t *b, uint8_t *wire, size_t cap);

#endif /* FRAME_H */
