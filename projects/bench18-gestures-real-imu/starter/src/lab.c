/* Lab 7: the classifier for one window (see lab.h). */
#include "lab.h"
#include "features.h"
#include "fft.h"
#include "nn_s8.h"

/* features.c keeps re[] and im[] of FFT_MAX floats, fft.c two twiddle tables of FFT_MAX / 2. */
#define FFT_RAM (3u * FFT_MAX * sizeof(float))

static float feat[LAB_FEATURES];          /* features, then standardised in place */
static int8_t q[LAB_FEATURES];            /* the network's int8 input */
static int32_t acc[LAB_HIDDEN];           /* hidden sums in int32 */
static int8_t hidden[LAB_HIDDEN];         /* hidden values in int8 */
static int32_t scores[LAB_CLASSES];       /* int32 scores: argmax needs no rescaling */

#if LAB_KIND == LAB_KIND_VIBRATION
static float x[LAB_WINDOW];               /* the window in m/s^2 */
#elif LAB_KIND == LAB_KIND_SOUND
static float x[LAB_FRAME];                /* one spectrogram frame */
#endif

static void compute_features(const int16_t (*w)[LAB_AXES]) {
#if LAB_KIND == LAB_KIND_MOTION
    gesture_features(w, LAB_WINDOW, feat);
#elif LAB_KIND == LAB_KIND_VIBRATION
    for (int i = 0; i < LAB_WINDOW; i++) {
        x[i] = (float)w[i][0] / LAB_LSB_PER_UNIT;
    }
    band_energies_db(x, LAB_WINDOW, (float)LAB_RATE_HZ, LAB_BAND_EDGES, LAB_BANDS, feat);
#else
    for (int f = 0; f < LAB_WINDOW / LAB_FRAME; f++) {     /* a spectrogram, frame by frame */
        for (int i = 0; i < LAB_FRAME; i++) {
            x[i] = (float)w[f * LAB_FRAME + i][0];
        }
        band_energies_db(x, LAB_FRAME, (float)LAB_RATE_HZ, LAB_BAND_EDGES, LAB_BANDS, &feat[f * LAB_BANDS]);
    }
#endif
}

int lab_classify(const int16_t (*window)[LAB_AXES]) {
    compute_features(window);
    normalize(feat, FEAT_MEAN, FEAT_SCALE, LAB_FEATURES);
    for (int i = 0; i < LAB_FEATURES; i++) {
        q[i] = quantize_input(feat[i], IN_INV_SCALE);
    }
    dense_s8(q, LAB_FEATURES, W1Q, B1Q, LAB_HIDDEN, acc);
    for (int i = 0; i < LAB_HIDDEN; i++) {
        hidden[i] = requantize_relu(acc[i], M1, SHIFT1);
    }
    dense_s8(hidden, LAB_HIDDEN, W2Q, B2Q, LAB_CLASSES, scores);
    int best = 0;
    for (int c = 1; c < LAB_CLASSES; c++) {
        if (scores[c] > scores[best]) {
            best = c;
        }
    }
    return best;
}

const float *lab_last_features(void) {
    return feat;
}

unsigned lab_flash_bytes(void) {
    return (unsigned)(sizeof W1Q + sizeof B1Q + sizeof W2Q + sizeof B2Q + sizeof FEAT_MEAN + sizeof FEAT_SCALE);
}

unsigned lab_ram_bytes(void) {
    unsigned bytes = (unsigned)(LAB_WINDOW * LAB_AXES * sizeof(int16_t)     /* the window being judged */
                                + sizeof feat + sizeof q + sizeof acc + sizeof hidden + sizeof scores);
#if LAB_KIND != LAB_KIND_MOTION
    bytes += (unsigned)(sizeof x + FFT_RAM);
#endif
    return bytes;
}
