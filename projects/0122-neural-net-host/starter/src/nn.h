/* Neural network layers in plain C (lesson 122). Each layer reads one array and writes another;
 * the caller owns every buffer, so a network is a fixed sequence of calls with no allocation.
 * Convolution data is channel-major: x[c * len + t] for channel c at time t. */
#ifndef NN_H
#define NN_H

/* out[o] = b[o] + sum_i w[o * n_in + i] * in[i] */
void dense(const float *in, int n_in, const float *w, const float *b, int n_out, float *out);

/* v[i] = max(v[i], 0), in place */
void relu(float *v, int n);

/* 'Valid' 1D convolution: out[o][t] = b[o] + sum_c sum_j w[o][c][j] * in[c][t + j],
 * for t = 0 .. len - k. The output has c_out channels of len - k + 1 samples. */
void conv1d(const float *in, int c_in, int len, const float *w, const float *b, int c_out, int k,
            float *out);

/* out[c][t] = max of in[c][t * p .. t * p + p - 1]; len / p outputs per channel */
void maxpool1d(const float *in, int channels, int len, int p, float *out);

/* out[c] = mean of in[c][0 .. len - 1] */
void global_average(const float *in, int channels, int len, float *out);

/* 'Valid' 2D convolution over c_in grids of h x wd:
 * out[o][i][j] = b[o] + sum_c sum_u sum_v w[o][c][u][v] * in[c][i + u][j + v],
 * giving c_out grids of (h - kh + 1) x (wd - kw + 1). */
void conv2d(const float *in, int c_in, int h, int wd, const float *w, const float *b, int c_out,
            int kh, int kw, float *out);

#endif
