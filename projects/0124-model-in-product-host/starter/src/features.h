/* features.h: turning a window of samples into a feature vector (lesson 120).
 *
 * Plain C with no hardware access, so the same file runs in the host tests and on the Pico 2.
 * host/features.py computes the same numbers in numpy; the tests compare the two, because a
 * model trained on one set of numbers and fed another on the device fails without any error. */
#ifndef FEATURES_H
#define FEATURES_H

#include <stdint.h>

#define IMU_AXES          6
#define FEATS_PER_AXIS    4         /* mean, standard deviation, range, mean absolute step */
#define GESTURE_FEATURES  (IMU_AXES * FEATS_PER_AXIS)
#define ACCEL_LSB_PER_G   16384.0f  /* MPU-6050 at +/-2 g (PS-MPU-6000A, section 6.2) */
#define GYRO_LSB_PER_DPS  131.0f    /* MPU-6050 at +/-250 deg/s (PS-MPU-6000A, section 6.1) */

/* 24 features from n samples of raw sensor words, axis by axis: mean, standard deviation,
 * range (max - min) and mean absolute step |x[i] - x[i-1]|, in g for the accelerometer axes
 * and deg/s for the gyroscope axes. n must be at least 2. */
void gesture_features(const int16_t (*w)[IMU_AXES], int n, float out[GESTURE_FEATURES]);

/* Standardise in place: f[i] = (f[i] - mean[i]) / scale[i], with the constants the training
 * script computed from the training set. */
void normalize(float *f, const float *mean, const float *scale, int n);

/* Energy in frequency bands, in dB: mean removed, Hann window, FFT, then |X[k]|^2 summed over the
 * bins k = 1 .. n/2 whose frequency lies in [edges[b], edges[b+1]). n a power of two up to
 * FFT_MAX; edges holds bands + 1 frequencies in Hz. x is not changed. */
void band_energies_db(const float *x, int n, float fs, const float *edges, int bands, float *out);

#endif /* FEATURES_H */
