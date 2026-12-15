/* int8 dense layers (lesson 123). Every product of two int8 values fits in 15 bits, so an int32
 * sum is safe for tens of thousands of inputs; only requantize_relu() needs 64 bits. */
#include "nn_s8.h"

#include <arm_acle.h>
#include <math.h>
#include <string.h>

void dense_s8(const int8_t *x, int n_in, const int8_t *w, const int32_t *b, int n_out, int32_t *acc) {
    for (int o = 0; o < n_out; o++) {
        const int8_t *row = &w[o * n_in];
        int32_t s = b[o];
        for (int i = 0; i < n_in; i++) {
            s += (int32_t)row[i] * (int32_t)x[i];   /* int8 x int8, summed in int32 */
        }
        acc[o] = s;
    }
}

void dense_s8_dual(const int8_t *x, int n_in, const int8_t *w, const int32_t *b, int n_out, int32_t *acc) {
    for (int o = 0; o < n_out; o++) {
        const int8_t *row = &w[o * n_in];
        int32_t s = b[o];
        for (int i = 0; i < n_in; i += 4) {
            uint32_t xw, ww;
            memcpy(&xw, &x[i], 4);                       /* four int8 inputs in one load */
            memcpy(&ww, &row[i], 4);                     /* four int8 weights */
            int16x2_t x02 = __sxtb16(xw);                /* bytes 0 and 2 as two int16 */
            int16x2_t x13 = __sxtb16(__ror(xw, 8));      /* bytes 1 and 3 */
            int16x2_t w02 = __sxtb16(ww);
            int16x2_t w13 = __sxtb16(__ror(ww, 8));
            s = __smlad(x02, w02, s);                    /* s += x0 * w0 + x2 * w2 */
            s = __smlad(x13, w13, s);                    /* s += x1 * w1 + x3 * w3 */
        }
        acc[o] = s;
    }
}

int8_t requantize_relu(int32_t acc, int32_t m, int shift) {
    const int total = 31 + shift;
    int64_t p = (int64_t)acc * m;                  /* up to 62 bits: needs int64 */
    p += (int64_t)1 << (total - 1);                /* add a half, so the shift rounds to nearest */
    int64_t q = p >> total;                        /* arithmetic shift: divides by 2^total */
    if (q < 0) {
        q = 0;                                     /* the ReLU */
    }
    if (q > 127) {
        q = 127;                                   /* saturate instead of wrapping */
    }
    return (int8_t)q;
}

int8_t quantize_input(float x, float inv_scale) {
    float q = roundf(x * inv_scale);
    if (q > 127.0f) {
        q = 127.0f;
    }
    if (q < -127.0f) {
        q = -127.0f;
    }
    return (int8_t)q;
}
