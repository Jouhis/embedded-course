/* features.c: see features.h. Every loop here has a numpy counterpart in host/features.py. */
#include <math.h>
#include "features.h"
#include "fft.h"

#define DB_FLOOR 1e-12f   /* keeps log10 finite for an empty band, as the numpy code does */

static const float lsb_per_unit[IMU_AXES] = {
    ACCEL_LSB_PER_G, ACCEL_LSB_PER_G, ACCEL_LSB_PER_G,
    GYRO_LSB_PER_DPS, GYRO_LSB_PER_DPS, GYRO_LSB_PER_DPS,
};

void gesture_features(const int16_t (*w)[IMU_AXES], int n, float out[GESTURE_FEATURES]) {
    for (int a = 0; a < IMU_AXES; a++) {
        const float k = 1.0f / lsb_per_unit[a];   /* the units the training script used */
        float sum = 0.0f, lo = (float)w[0][a] * k, hi = lo, steps = 0.0f;
        for (int i = 0; i < n; i++) {
            float x = (float)w[i][a] * k;
            sum += x;
            lo = fminf(lo, x);
            hi = fmaxf(hi, x);
            if (i > 0) {
                steps += fabsf(x - (float)w[i - 1][a] * k);
            }
        }
        float mean = sum / (float)n;

        /* Second pass for the spread: subtracting the mean first keeps float precision, where
         * the one-pass formula E[x^2] - E[x]^2 loses it for a large mean such as gravity. */
        float sq = 0.0f;
        for (int i = 0; i < n; i++) {
            float d = (float)w[i][a] * k - mean;
            sq += d * d;
        }
        float *o = &out[a * FEATS_PER_AXIS];
        /* TODO(learner): store the four features of this axis in o[0] to o[3]: the mean, the
         * standard deviation sqrt(sq / n) in the population form numpy uses, the range hi - lo,
         * and the mean absolute step, steps divided by the number of steps, n - 1. */
        (void)sq;
        (void)steps;
        (void)lo;
        (void)hi;
        o[0] = o[1] = o[2] = o[3] = 0.0f;
    }
}

void normalize(float *f, const float *mean, const float *scale, int n) {
    for (int i = 0; i < n; i++) {
        f[i] = (f[i] - mean[i]) / scale[i];
    }
}

void band_energies_db(const float *x, int n, float fs, const float *edges, int bands, float *out) {
    static float re[FFT_MAX], im[FFT_MAX];
    for (int i = 0; i < n; i++) {
        re[i] = x[i];
        im[i] = 0.0f;
    }
    remove_mean(re, n);
    hann(re, n);
    fft(re, im, n);

    for (int b = 0; b < bands; b++) {
        out[b] = 0.0f;
    }
    /* TODO(learner): for each bin k from 1 to n / 2, find the band whose range [edges[b],
     * edges[b + 1]) holds the bin's frequency bin_hz(k, fs, n), and add the bin's energy
     * re[k] * re[k] + im[k] * im[k] to out[b]. Bins outside every band are skipped. */
    (void)fs;
    (void)edges;
    for (int b = 0; b < bands; b++) {
        out[b] = 10.0f * log10f(out[b] + DB_FLOOR);
    }
}
