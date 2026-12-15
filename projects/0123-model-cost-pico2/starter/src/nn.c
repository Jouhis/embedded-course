/* Neural network layers in plain C (lesson 122, used again in lesson 123). Every multiply-accumulate of a network happens
 * in dense(), conv1d() or conv2d(); the other layers only compare or add. */
#include "nn.h"

#include <math.h>

void dense(const float *in, int n_in, const float *w, const float *b, int n_out, float *out) {
    for (int o = 0; o < n_out; o++) {
        const float *row = &w[o * n_in];          /* this output's weights, one per input */
        float s = b[o];
        for (int i = 0; i < n_in; i++) {
            s += row[i] * in[i];
        }
        out[o] = s;
    }
}

void relu(float *v, int n) {
    for (int i = 0; i < n; i++) {
        /* fmaxf() is one VMAXNM instruction on the M33, with no branch. It also avoids a compare
         * with an immediate 0.0, which the Wokwi version used for this course evaluates wrongly. */
        v[i] = fmaxf(v[i], 0.0f);
    }
}

void conv1d(const float *in, int c_in, int len, const float *w, const float *b, int c_out, int k,
            float *out) {
    const int n_out = len - k + 1;
    for (int o = 0; o < c_out; o++) {
        for (int t = 0; t < n_out; t++) {
            float s = b[o];
            for (int c = 0; c < c_in; c++) {
                const float *x = &in[c * len + t];        /* k samples of channel c from time t */
                const float *f = &w[(o * c_in + c) * k];  /* the filter's k taps for channel c */
                for (int j = 0; j < k; j++) {
                    s += f[j] * x[j];
                }
            }
            out[o * n_out + t] = s;
        }
    }
}

void maxpool1d(const float *in, int channels, int len, int p, float *out) {
    const int n_out = len / p;
    for (int c = 0; c < channels; c++) {
        for (int t = 0; t < n_out; t++) {
            const float *x = &in[c * len + t * p];
            float m = x[0];
            for (int j = 1; j < p; j++) {
                if (x[j] > m) {
                    m = x[j];
                }
            }
            out[c * n_out + t] = m;
        }
    }
}

void global_average(const float *in, int channels, int len, float *out) {
    for (int c = 0; c < channels; c++) {
        float s = 0.0f;
        for (int t = 0; t < len; t++) {
            s += in[c * len + t];
        }
        out[c] = s / (float)len;
    }
}

void conv2d(const float *in, int c_in, int h, int wd, const float *w, const float *b, int c_out,
            int kh, int kw, float *out) {
    const int oh = h - kh + 1, ow = wd - kw + 1;
    for (int o = 0; o < c_out; o++) {
        for (int i = 0; i < oh; i++) {
            for (int j = 0; j < ow; j++) {
                float s = b[o];
                for (int c = 0; c < c_in; c++) {
                    for (int u = 0; u < kh; u++) {
                        const float *x = &in[(c * h + i + u) * wd + j];      /* row i + u from column j */
                        const float *f = &w[((o * c_in + c) * kh + u) * kw];  /* filter row u */
                        for (int v = 0; v < kw; v++) {
                            s += f[v] * x[v];
                        }
                    }
                }
                out[(o * oh + i) * ow + j] = s;
            }
        }
    }
}
