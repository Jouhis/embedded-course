/* int8 dense layers (lesson 123): int8 weights and inputs, int32 sums, and a fixed-point
 * multiplier in place of each float scale, the same arithmetic as host/quantize.py. */
#ifndef NN_S8_H
#define NN_S8_H

#include <stdint.h>

/* acc[o] = b[o] + sum_i w[o * n_in + i] * x[i], in int32 */
void dense_s8(const int8_t *x, int n_in, const int8_t *w, const int32_t *b, int n_out, int32_t *acc);

/* The same as dense_s8(), four inputs at a time with the M33's DSP instructions: SXTB16 widens two
 * int8 values to int16 and SMLAD multiplies two int16 pairs and adds both products in one
 * instruction. n_in must be a multiple of 4. */
void dense_s8_dual(const int8_t *x, int n_in, const int8_t *w, const int32_t *b, int n_out, int32_t *acc);

/* round(acc * m * 2^-(31 + shift)), clamped to 0..127: rescaling, ReLU and saturation in one step */
int8_t requantize_relu(int32_t acc, int32_t m, int shift);

/* round(x * inv_scale), clamped to -127..127: a float input into the network's int8 codes.
 * inv_scale is 1 / scale, stored so that each input costs a multiply instead of a division. */
int8_t quantize_input(float x, float inv_scale);

#endif
