#include <math.h>
#include "fft.h"

#define PI_F 3.14159265358979f

void fft_bit_reverse(float *re, float *im, int n) {
    /* Sample i moves to the index whose bits are i's bits in reverse order. Swapping only when
       j > i visits each pair once. */
    for (int i = 1, j = 0; i < n; i++) {
        int bit = n >> 1;
        for (; j & bit; bit >>= 1) {
            j ^= bit;
        }
        j |= bit;
        if (i < j) {
            float t = re[i]; re[i] = re[j]; re[j] = t;
            t = im[i]; im[i] = im[j]; im[j] = t;
        }
    }
}

static float cos_t[FFT_MAX / 2], sin_t[FFT_MAX / 2];
static int table_n = 0;

void fft_init(int n) {
    /* Twiddle factors e^(-j 2 pi k / n), computed once per size: the butterflies then need only
       multiplies and adds. */
    for (int k = 0; k < n / 2; k++) {
        cos_t[k] = cosf(2.0f * PI_F * (float)k / (float)n);
        sin_t[k] = -sinf(2.0f * PI_F * (float)k / (float)n);
    }
    table_n = n;
}

void fft(float *re, float *im, int n) {
    if (table_n != n) {
        fft_init(n);
    }

    fft_bit_reverse(re, im, n);

    /* log2(n) stages. In each, pairs of points `half` apart are combined by a butterfly:
       the bottom point times a twiddle w, then top + w*bottom and top - w*bottom. */
    for (int len = 2; len <= n; len <<= 1) {
        int half = len >> 1;
        int step = n / len;                       /* twiddle index stride for this stage */
        for (int start = 0; start < n; start += len) {
            for (int k = 0; k < half; k++) {
                float wr = cos_t[k * step], wi = sin_t[k * step];
                int top = start + k, bot = top + half;
                float tr = re[bot] * wr - im[bot] * wi;   /* w * bottom, a complex multiply */
                float ti = re[bot] * wi + im[bot] * wr;
                re[bot] = re[top] - tr;
                im[bot] = im[top] - ti;
                re[top] += tr;
                im[top] += ti;
            }
        }
    }
}

void dft(const float *x, float *re, float *im, int n) {
    for (int k = 0; k < n; k++) {
        double sr = 0.0, si = 0.0;
        for (int i = 0; i < n; i++) {
            double a = -2.0 * 3.14159265358979323846 * (double)k * (double)i / (double)n;
            sr += x[i] * cos(a);
            si += x[i] * sin(a);
        }
        re[k] = (float)sr;
        im[k] = (float)si;
    }
}

void hann(float *x, int n) {
    for (int i = 0; i < n; i++) {
        x[i] *= 0.5f - 0.5f * cosf(2.0f * PI_F * (float)i / (float)n);
    }
}

void remove_mean(float *x, int n) {
    float sum = 0.0f;
    for (int i = 0; i < n; i++) sum += x[i];
    float mean = sum / (float)n;
    for (int i = 0; i < n; i++) x[i] -= mean;
}

float bin_hz(int k, float fs, int n) {
    return (float)k * fs / (float)n;
}

float magnitude(float re, float im) {
    return sqrtf(re * re + im * im);
}

int peak_bin(const float *re, const float *im, int n, int skip) {
    int best = skip;
    float best_mag = -1.0f;
    for (int k = skip; k <= n / 2; k++) {        /* above n/2 is the mirror image of a real input */
        float m = magnitude(re[k], im[k]);
        if (m > best_mag) {
            best_mag = m;
            best = k;
        }
    }
    return best;
}
