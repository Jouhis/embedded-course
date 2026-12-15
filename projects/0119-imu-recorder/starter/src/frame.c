/* frame.c: an IMU block as bytes on the wire. The layout is in frame.h. */
#include "frame.h"
#include "cobs.h"
#include "crc16.h"

/* Little-endian, byte by byte: the same result on any CPU, and no packed structs to rely on. */
static void put_u16(uint8_t *p, uint16_t v) {
    p[0] = (uint8_t)(v & 0xFFu);
    p[1] = (uint8_t)(v >> 8);
}

static void put_u32(uint8_t *p, uint32_t v) {
    put_u16(p, (uint16_t)(v & 0xFFFFu));
    put_u16(p + 2, (uint16_t)(v >> 16));
}

size_t frame_body(const imu_block_t *b, uint8_t *body) {
    body[0] = FRAME_TYPE_IMU_BLOCK;
    body[1] = IMU_AXES;
    body[2] = b->n;
    body[3] = 0u;
    /* TODO(learner): write seq, rate_hz, first and held at the offsets frame.h gives, with
     * put_u16() and put_u32(). Until then they stay zero, and the self-test and the host reject
     * every frame. */
    body[4] = body[5] = body[6] = body[7] = 0u;
    for (unsigned k = 8u; k < FRAME_HEADER_LEN; k++) {
        body[k] = 0u;
    }

    size_t w = FRAME_HEADER_LEN;
    for (unsigned i = 0; i < b->n; i++) {
        for (unsigned a = 0; a < IMU_AXES; a++) {
            put_u16(&body[w], (uint16_t)b->samples[i][a]);   /* same bits; avoids a signed shift */
            w += 2u;
        }
    }

    /* TODO(learner): append the CRC-16/CCITT-FALSE of body[0..w-1], high byte first, so the
     * CRC over the whole body comes out as zero. Two zero bytes hold its place for now. */
    body[w++] = 0u;
    body[w++] = 0u;
    return w;
}

size_t frame_encode(const imu_block_t *b, uint8_t *wire, size_t cap) {
    uint8_t body[FRAME_BODY_MAX];
    size_t len = frame_body(b, body);
    size_t n = 0;
    if (cap < 1u || !cobs_encode(body, len, wire, cap - 1u, &n)) {
        return 0;
    }
    wire[n] = 0x00u;              /* the delimiter: COBS left no other zero in the frame */
    return n + 1u;
}
