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
    /* TODO(learner): turn the features into a class, exactly as host/lab7.py does it:
     *   1. standardise feat[] with FEAT_MEAN and FEAT_SCALE (normalize() in features.c),
     *   2. quantize every feature into q[] with quantize_input() and IN_INV_SCALE,
     *   3. dense_s8() with W1Q and B1Q into acc[], then requantize_relu() with M1 and SHIFT1
     *      into hidden[],
     *   4. dense_s8() with W2Q and B2Q into scores[], and return the index of the largest score. */
    (void)q;
    (void)acc;
    (void)hidden;
    (void)scores;
    return 0;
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
