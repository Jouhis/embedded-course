/* A radix-2 FFT in single-precision float, with the helpers a spectrum needs (lesson 117).
 *
 * fft() transforms n complex samples in place, n a power of two up to FFT_MAX. Plain C with no
 * hardware access: on the RP2350 every float operation is an FPU instruction, on the RP2040 a
 * call into the bootrom's software float library.
 */
#ifndef FFT_H
#define FFT_H

#define FFT_MAX 1024

void  fft_init(int n);                                    /* twiddle tables for size n (fft() calls it too) */
void  fft_bit_reverse(float *re, float *im, int n);        /* reorder for the in-place FFT */
void  fft(float *re, float *im, int n);                    /* forward transform, in place */
void  dft(const float *x, float *re, float *im, int n);    /* the O(n^2) definition, for tests */
void  hann(float *x, int n);                               /* multiply by a Hann window */
void  remove_mean(float *x, int n);                        /* subtract the average (bin 0) */
float bin_hz(int k, float fs, int n);                      /* frequency of bin k */
int   peak_bin(const float *re, const float *im, int n, int skip);   /* strongest bin in skip..n/2 */
float magnitude(float re, float im);

#endif
