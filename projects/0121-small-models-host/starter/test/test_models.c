/* Tests for models.c (lesson 121): the C predictions against what numpy predicted for the same
 * standardised feature vectors (models_data.h, from host/models.py export). */
#include <math.h>
#include <stdio.h>
#include "unity.h"
#include "models.h"
#include "models_data.h"

void setUp(void) {}
void tearDown(void) {}

static void test_centroid_agrees_with_numpy(void) {
    for (int v = 0; v < N_VEC; v++) {
        int got = centroid_classify(VEC_X[v], &CENTROIDS[0][0], N_CLASSES, N_FEATURES);
        TEST_ASSERT_EQUAL_INT_MESSAGE(VEC_CENTROID[v], got, "nearest centroid");
    }
}

static void test_linear_scores_match_numpy(void) {
    float s[N_CLASSES];
    for (int v = 0; v < N_VEC; v++) {
        linear_scores(VEC_X[v], &W[0][0], B, N_CLASSES, N_FEATURES, s);
        for (int c = 0; c < N_CLASSES; c++) {
            char msg[32];
            snprintf(msg, sizeof msg, "vector %d, class %d", v, c);
            float want = VEC_LOGREG_SCORES[v][c];
            TEST_ASSERT_FLOAT_WITHIN_MESSAGE(fmaxf(1e-4f, 1e-4f * fabsf(want)), want, s[c], msg);
        }
        TEST_ASSERT_EQUAL_INT_MESSAGE(VEC_LOGREG[v], argmax(s, N_CLASSES), "logistic regression class");
    }
}

static void test_tree_agrees_with_numpy(void) {
    for (int v = 0; v < N_VEC; v++) {
        TEST_ASSERT_EQUAL_INT_MESSAGE(VEC_TREE[v], tree_classify(VEC_X[v]), "decision tree");
    }
}

static void test_softmax_gives_probabilities(void) {
    float v[3] = {2.0f, 1.0f, 0.0f};
    softmax(v, 3);
    TEST_ASSERT_FLOAT_WITHIN(1e-6f, 1.0f, v[0] + v[1] + v[2]);
    TEST_ASSERT_FLOAT_WITHIN(1e-5f, 0.665241f, v[0]);   /* e^2 / (e^2 + e + 1) */
    TEST_ASSERT_TRUE(v[0] > v[1] && v[1] > v[2]);
}

static void test_softmax_survives_large_scores(void) {
    float v[2] = {1000.0f, 999.0f};                      /* expf(1000) alone is infinite */
    softmax(v, 2);
    TEST_ASSERT_FLOAT_WITHIN(1e-5f, 0.731059f, v[0]);   /* 1 / (1 + e^-1) */
    TEST_ASSERT_FLOAT_WITHIN(1e-5f, 0.268941f, v[1]);
}

static void test_anomaly_score_matches_numpy(void) {
    for (int v = 0; v < N_FVEC; v++) {
        float got = anomaly_score(FVEC_X[v], FAN_MEAN, FAN_SCALE, N_BANDS);
        float want = FVEC_SCORE[v];
        TEST_ASSERT_FLOAT_WITHIN_MESSAGE(fmaxf(1e-4f, 1e-4f * want), want, got, "anomaly score");
    }
}

static void test_anomaly_score_of_the_mean_is_zero(void) {
    TEST_ASSERT_FLOAT_WITHIN(1e-9f, 0.0f, anomaly_score(FAN_MEAN, FAN_MEAN, FAN_SCALE, N_BANDS));
    const float x[2] = {3.0f, -1.0f}, m[2] = {1.0f, 0.0f}, sc[2] = {1.0f, 0.5f};
    TEST_ASSERT_FLOAT_WITHIN(1e-6f, 4.0f, anomaly_score(x, m, sc, 2));   /* (2^2 + 2^2) / 2 */
}

int main(void) {
    UNITY_BEGIN();
    RUN_TEST(test_centroid_agrees_with_numpy);
    RUN_TEST(test_linear_scores_match_numpy);
    RUN_TEST(test_tree_agrees_with_numpy);
    RUN_TEST(test_softmax_gives_probabilities);
    RUN_TEST(test_softmax_survives_large_scores);
    RUN_TEST(test_anomaly_score_matches_numpy);
    RUN_TEST(test_anomaly_score_of_the_mean_is_zero);
    return UNITY_END();
}
