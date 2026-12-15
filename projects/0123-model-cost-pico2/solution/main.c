/* What a model costs (lesson 123): the gesture networks of lesson 122 in float and in int8 on
 * the Pico 2. The firmware checks every answer against numpy's (model/model_data.h), then prints
 * each network's flash, RAM and time per inference. */
// EXPECT: COST OK
#include <stdio.h>
#include <stdint.h>
#include "pico/stdlib.h"
#include "hardware/structs/m33.h"
#include "nn.h"
#include "nn_s8.h"
#include "model_data.h"

#define REPS 50

/* --- The four networks ------------------------------------------------------------------- */

static int argmax_f(const float *s) {
    int k = 0;
    for (int i = 1; i < 4; i++) {
        if (s[i] > s[k]) {
            k = i;
        }
    }
    return k;
}

static void a_float(const float *x, float *s) {
    float h[A_HID];
    dense(x, A_IN, A_W1F, A_B1F, A_HID, h);
    relu(h, A_HID);
    dense(h, A_HID, A_W2F, A_B2F, 4, s);
}

static void b_float(const float *x, float *s) {
    float h[B_HID];
    dense(x, B_IN, B_W1F, B_B1F, B_HID, h);
    relu(h, B_HID);
    dense(h, B_HID, B_W2F, B_B2F, 4, s);
}

/* int8: the input is quantized once, then the layers stay in integers. */
static void a_int8(const float *x, int32_t *s) {
    int8_t q[A_IN], h[A_HID];
    int32_t acc[A_HID];
    for (int i = 0; i < A_IN; i++) {
        q[i] = quantize_input(x[i], A_IN_INV_SCALE);
    }
    dense_s8(q, A_IN, A_W1Q, A_B1Q, A_HID, acc);
    for (int i = 0; i < A_HID; i++) {
        h[i] = requantize_relu(acc[i], A_M1, A_SHIFT1);
    }
    dense_s8(h, A_HID, A_W2Q, A_B2Q, 4, s);   /* int32 scores: argmax needs no rescaling */
}

static void b_int8(const float *x, int32_t *s) {
    static int8_t q[B_IN];
    int8_t h[B_HID];
    int32_t acc[B_HID];
    for (int i = 0; i < B_IN; i++) {
        q[i] = quantize_input(x[i], B_IN_INV_SCALE);
    }
    dense_s8(q, B_IN, B_W1Q, B_B1Q, B_HID, acc);
    for (int i = 0; i < B_HID; i++) {
        h[i] = requantize_relu(acc[i], B_M1, B_SHIFT1);
    }
    dense_s8(h, B_HID, B_W2Q, B_B2Q, 4, s);
}

/* Design B again, with the DSP extension's dual multiply-accumulate in the first layer. */
static void b_int8_dual(const float *x, int32_t *s) {
    static int8_t q[B_IN];
    int8_t h[B_HID];
    int32_t acc[B_HID];
    for (int i = 0; i < B_IN; i++) {
        q[i] = quantize_input(x[i], B_IN_INV_SCALE);
    }
    dense_s8_dual(q, B_IN, B_W1Q, B_B1Q, B_HID, acc);
    for (int i = 0; i < B_HID; i++) {
        h[i] = requantize_relu(acc[i], B_M1, B_SHIFT1);
    }
    dense_s8_dual(h, B_HID, B_W2Q, B_B2Q, 4, s);
}

/* --- Checks against numpy ---------------------------------------------------------------- */

static int check(void) {
    int bad = 0;
    float sf[4];
    int32_t sq[4];
    for (int v = 0; v < A_NVEC; v++) {
        a_float(A_XF[v], sf);
        bad += argmax_f(sf) != A_CLASS_F[v];
        a_int8(A_XF[v], sq);
        for (int c = 0; c < 4; c++) {
            bad += sq[c] != A_SCORES_Q[v][c];          /* integers: must match exactly */
        }
    }
    for (int v = 0; v < B_NVEC; v++) {
        b_float(B_XF[v], sf);
        bad += argmax_f(sf) != B_CLASS_F[v];
        b_int8(B_XF[v], sq);
        for (int c = 0; c < 4; c++) {
            bad += sq[c] != B_SCORES_Q[v][c];
        }
        b_int8_dual(B_XF[v], sq);
        for (int c = 0; c < 4; c++) {
            bad += sq[c] != B_SCORES_Q[v][c];
        }
    }
    return bad;
}

/* --- Timing -------------------------------------------------------------------------------- */

/* The DWT cycle counter (RP2350 datasheet, 3.7.4.11). A real Pico 2 counts every core cycle;
 * Wokwi does not model it and reads 0, so the time from the 1 MHz timer is printed as well. */
static void cycles_start(void) {
    m33_hw->demcr |= M33_DEMCR_TRCENA_BITS;
    m33_hw->dwt_cyccnt = 0;
    m33_hw->dwt_ctrl |= M33_DWT_CTRL_CYCCNTENA_BITS;
}

static uint32_t cycles_now(void) {
    return *(volatile uint32_t *)&m33_hw->dwt_cyccnt;   /* a hardware counter: read it every time */
}

static volatile int32_t sink;   /* keeps the compiler from removing the timed calls */

static void measure(const char *name, int which, unsigned flash_bytes, unsigned ram_bytes) {
    float sf[4];
    int32_t sq[4];
    uint32_t c0 = cycles_now();
    uint64_t t0 = time_us_64();
    for (int r = 0; r < REPS; r++) {
        switch (which) {
        case 0: a_float(A_XF[r % A_NVEC], sf); sink = (int32_t)sf[0]; break;
        case 1: a_int8(A_XF[r % A_NVEC], sq); sink = sq[0]; break;
        case 2: b_float(B_XF[r % B_NVEC], sf); sink = (int32_t)sf[0]; break;
        case 3: b_int8(B_XF[r % B_NVEC], sq); sink = sq[0]; break;
        default: b_int8_dual(B_XF[r % B_NVEC], sq); sink = sq[0]; break;
        }
    }
    uint64_t us100 = (time_us_64() - t0) * 100 / REPS;     /* hundredths of a microsecond */
    uint32_t cyc = (cycles_now() - c0) / REPS;
    printf("%-15s %7u B flash %6u B RAM %5lu.%02lu us ", name, flash_bytes, ram_bytes,
           (unsigned long)(us100 / 100), (unsigned long)(us100 % 100));
    if (cyc) {
        printf("%8lu cycles\n", (unsigned long)cyc);
    } else {
        printf("  (no cycle counter)\n");
    }
}

int main(void) {
    stdio_init_all();
    sleep_ms(100);
    printf("\nGesture networks on the Pico 2 (lesson 123)\n");
    int bad = check();
    printf("answers against numpy: %d mismatch(es)\n", bad);

    cycles_start();
    /* Flash: the weight and bias tables. RAM: the buffers each network fills per inference. */
    measure("A float", 0, sizeof A_W1F + sizeof A_B1F + sizeof A_W2F + sizeof A_B2F,
            (A_HID + 4) * sizeof(float));
    measure("A int8", 1, sizeof A_W1Q + sizeof A_B1Q + sizeof A_W2Q + sizeof A_B2Q,
            A_IN + A_HID + (A_HID + 4) * sizeof(int32_t));
    measure("B float", 2, sizeof B_W1F + sizeof B_B1F + sizeof B_W2F + sizeof B_B2F,
            (B_HID + 4) * sizeof(float));
    measure("B int8", 3, sizeof B_W1Q + sizeof B_B1Q + sizeof B_W2Q + sizeof B_B2Q,
            B_IN + B_HID + (B_HID + 4) * sizeof(int32_t));
    measure("B int8, SMLAD", 4, sizeof B_W1Q + sizeof B_B1Q + sizeof B_W2Q + sizeof B_B2Q,
            B_IN + B_HID + (B_HID + 4) * sizeof(int32_t));

    printf(bad == 0 ? "COST OK\n" : "COST FAILED: the C answers differ from numpy's\n");
    while (true) {
        sleep_ms(1000);
    }
}
