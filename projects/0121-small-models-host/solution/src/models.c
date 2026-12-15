/* Small models in C (lesson 121). Each function is a few loops over the trained numbers; none of
 * them allocates memory, so the cost of a prediction is fixed and easy to count. */
#include "models.h"

#include <math.h>

int centroid_classify(const float *x, const float *centroids, int classes, int features) {
    int best = 0;
    float best_d = INFINITY;
    for (int c = 0; c < classes; c++) {
        const float *m = &centroids[c * features];
        float d = 0.0f;
        for (int i = 0; i < features; i++) {
            float e = x[i] - m[i];
            d += e * e;                    /* squared distance: same order, no sqrtf() needed */
        }
        if (d < best_d) {
            best_d = d;
            best = c;
        }
    }
    return best;
}

void linear_scores(const float *x, const float *w, const float *b, int classes, int features,
                   float *scores) {
    for (int c = 0; c < classes; c++) {
        const float *row = &w[c * features];
        float s = b[c];
        for (int i = 0; i < features; i++) {
            s += row[i] * x[i];            /* one multiply-accumulate per weight */
        }
        scores[c] = s;
    }
}

int argmax(const float *v, int n) {
    int best = 0;
    for (int i = 1; i < n; i++) {
        if (v[i] > v[best]) {
            best = i;
        }
    }
    return best;
}

void softmax(float *v, int n) {
    float top = v[argmax(v, n)];
    float sum = 0.0f;
    for (int i = 0; i < n; i++) {
        v[i] = expf(v[i] - top);           /* largest becomes exp(0) = 1: nothing can overflow */
        sum += v[i];
    }
    for (int i = 0; i < n; i++) {
        v[i] /= sum;
    }
}

float anomaly_score(const float *x, const float *mean, const float *scale, int features) {
    float sum = 0.0f;
    for (int i = 0; i < features; i++) {
        float z = (x[i] - mean[i]) / scale[i];
        sum += z * z;
    }
    return sum / (float)features;
}
