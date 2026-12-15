/* Tests for nn.c (lesson 122): the layers on small hand-checked cases, then whole networks
 * against the scores numpy computed for the same inputs (nets_data.h, from host/nets.py export). */
#include <math.h>
#include <stdio.h>
#include "unity.h"
#include "nn.h"
#include "nets_data.h"

void setUp(void) {}
void tearDown(void) {}

static void assert_scores(const float *want, const float *got, int n, const char *what) {
    for (int i = 0; i < n; i++) {
        TEST_ASSERT_FLOAT_WITHIN_MESSAGE(fmaxf(1e-4f, 1e-4f * fabsf(want[i])), want[i], got[i], what);
    }
}

/* Layers by hand ---------------------------------------------------------------------- */

static void test_dense_by_hand(void) {
    const float in[3] = {1.0f, 2.0f, -1.0f};
    const float w[2 * 3] = {0.5f, 0.25f, 1.0f,     /* output 0 */
                            -1.0f, 0.0f, 2.0f};    /* output 1 */
    const float b[2] = {0.1f, 3.0f};
    float out[2];
    dense(in, 3, w, b, 2, out);
    TEST_ASSERT_FLOAT_WITHIN(1e-6f, 0.1f + 0.5f + 0.5f - 1.0f, out[0]);
    TEST_ASSERT_FLOAT_WITHIN(1e-6f, 3.0f - 1.0f + 0.0f - 2.0f, out[1]);
}

static void test_relu_clips_negatives_only(void) {
    float v[4] = {-2.0f, 0.0f, 0.5f, -0.001f};
    relu(v, 4);
    TEST_ASSERT_EQUAL_FLOAT(0.0f, v[0]);
    TEST_ASSERT_EQUAL_FLOAT(0.0f, v[1]);
    TEST_ASSERT_EQUAL_FLOAT(0.5f, v[2]);
    TEST_ASSERT_EQUAL_FLOAT(0.0f, v[3]);
}

static void test_conv1d_by_hand(void) {
    /* Two channels of 5 samples; one filter of 3 taps that takes the difference on channel 0
     * and the sum on channel 1. */
    const float in[2 * 5] = {1, 2, 4, 7, 11,     0, 1, 0, 1, 0};
    const float w[1 * 2 * 3] = {-1, 0, 1,        1, 1, 1};
    const float b[1] = {0.5f};
    float out[3];
    conv1d(in, 2, 5, w, b, 1, 3, out);
    TEST_ASSERT_FLOAT_WITHIN(1e-6f, 0.5f + (4 - 1) + 1, out[0]);
    TEST_ASSERT_FLOAT_WITHIN(1e-6f, 0.5f + (7 - 2) + 2, out[1]);
    TEST_ASSERT_FLOAT_WITHIN(1e-6f, 0.5f + (11 - 4) + 1, out[2]);
}

static void test_pooling(void) {
    const float in[2 * 6] = {1, 5, 2, 2, 9, 0,    -1, -3, -2, -8, 4, 4};
    float m[2 * 3], a[2];
    maxpool1d(in, 2, 6, 2, m);
    const float want[6] = {5, 2, 9, -1, -2, 4};
    TEST_ASSERT_EQUAL_FLOAT_ARRAY(want, m, 6);
    global_average(in, 2, 6, a);
    TEST_ASSERT_FLOAT_WITHIN(1e-6f, 19.0f / 6.0f, a[0]);
    TEST_ASSERT_FLOAT_WITHIN(1e-6f, -6.0f / 6.0f, a[1]);
}

static void test_conv2d_matches_numpy(void) {
    float out[3 * 10 * 6];
    conv2d(C2D_IN, 1, 12, 8, C2D_W, C2D_B, 3, 3, 3, out);
    assert_scores(C2D_OUT, out, 3 * 10 * 6, "conv2d");
}

/* Whole networks ------------------------------------------------------------------------- */

static void mlp_forward(const float x[24], float scores[4]) {
    float h[16];
    dense(x, 24, MLP_W1, MLP_B1, 16, h);
    relu(h, 16);
    dense(h, 16, MLP_W2, MLP_B2, 4, scores);
}

static void cnn_forward(const float x[6 * 100], float scores[4]) {
    static float a[8 * 96], p[8 * 24], c[8 * 20];   /* static: 4.5 kB that stays off the stack */
    float g[8];
    conv1d(x, 6, 100, CNN_C1_W, CNN_C1_B, 8, 5, a);   /* 6 x 100 -> 8 x 96 */
    relu(a, 8 * 96);
    maxpool1d(a, 8, 96, 4, p);                       /* 8 x 96 -> 8 x 24 */
    conv1d(p, 8, 24, CNN_C2_W, CNN_C2_B, 8, 5, c);    /* 8 x 24 -> 8 x 20 */
    relu(c, 8 * 20);
    global_average(c, 8, 20, g);                     /* 8 x 20 -> 8 */
    dense(g, 8, CNN_D_W, CNN_D_B, 4, scores);         /* 8 -> 4 */
}

static void test_dense_network_matches_numpy(void) {
    float s[4];
    for (int v = 0; v < N_MLP_VEC; v++) {
        mlp_forward(MLP_X[v], s);
        assert_scores(MLP_SCORES[v], s, 4, "dense network");
    }
}

static void test_conv_network_matches_numpy(void) {
    float s[4];
    for (int v = 0; v < N_CNN_VEC; v++) {
        cnn_forward(CNN_X[v], s);
        assert_scores(CNN_SCORES[v], s, 4, "convolutional network");
    }
}

int main(void) {
    UNITY_BEGIN();
    RUN_TEST(test_dense_by_hand);
    RUN_TEST(test_relu_clips_negatives_only);
    RUN_TEST(test_conv1d_by_hand);
    RUN_TEST(test_pooling);
    RUN_TEST(test_conv2d_matches_numpy);
    RUN_TEST(test_dense_network_matches_numpy);
    RUN_TEST(test_conv_network_matches_numpy);
    return UNITY_END();
}
