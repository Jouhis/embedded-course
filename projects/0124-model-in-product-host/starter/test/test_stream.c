/* Tests for stream.c (lesson 124): the detector on hand-made probability vectors, then the whole
 * stream against the events numpy found in the same samples (model/stream_data.h, from
 * host/stream.py export). */
#include <stdio.h>
#include "unity.h"
#include "stream.h"
#include "stream_data.h"

void setUp(void) {}
void tearDown(void) {}

static const gesture_model_t MODEL = {
    MODEL_FORMAT, FEAT_MEAN, FEAT_SCALE, W1, B1, W2, B2,
    MODEL_THRESHOLD, MODEL_VOTE, MODEL_REFRACTORY,
};

static const float QUIET[STREAM_CLASSES] = {0.97f, 0.01f, 0.01f, 0.01f};
static const float FLICK[STREAM_CLASSES] = {0.02f, 0.95f, 0.02f, 0.01f};

/* The detector by hand ---------------------------------------------------------------- */

static void test_detector_fires_on_a_confident_window(void) {
    detector_t d;
    TEST_ASSERT_EQUAL_INT(0, detector_init(&d, 0.7f, 1, 4));
    TEST_ASSERT_EQUAL_INT(0, detector_step(&d, QUIET));
    TEST_ASSERT_EQUAL_INT(1, detector_step(&d, FLICK));
}

static void test_vote_ignores_a_single_spike(void) {
    detector_t d;
    detector_init(&d, 0.7f, 3, 4);
    detector_step(&d, QUIET);
    detector_step(&d, QUIET);
    /* Average flick probability (0.01 + 0.01 + 0.95) / 3 = 0.32: below the threshold. */
    TEST_ASSERT_EQUAL_INT(0, detector_step(&d, FLICK));
    TEST_ASSERT_EQUAL_INT(0, detector_step(&d, QUIET));
}

static void test_vote_fires_when_the_gesture_lasts(void) {
    detector_t d;
    detector_init(&d, 0.7f, 3, 4);
    detector_step(&d, QUIET);
    TEST_ASSERT_EQUAL_INT(0, detector_step(&d, FLICK));    /* (0.01 + 0.95) / 2 = 0.48 */
    TEST_ASSERT_EQUAL_INT(0, detector_step(&d, FLICK));    /* (0.01 + 0.95 + 0.95) / 3 = 0.64 */
    TEST_ASSERT_EQUAL_INT(1, detector_step(&d, FLICK));    /* 0.95 */
}

static void test_refractory_gives_one_event_per_gesture(void) {
    detector_t d;
    detector_init(&d, 0.7f, 1, 4);
    int events = 0;
    for (int i = 0; i < 5; i++) {
        events += detector_step(&d, FLICK) != 0;           /* one long gesture: 5 windows */
    }
    TEST_ASSERT_EQUAL_INT_MESSAGE(1, events, "one long gesture must give exactly one event");
    for (int i = 0; i < 4; i++) {
        detector_step(&d, QUIET);
    }
    TEST_ASSERT_EQUAL_INT_MESSAGE(1, detector_step(&d, FLICK), "the next gesture was blocked");
}

/* The stream -------------------------------------------------------------------------- */

static void test_model_of_another_format_is_refused(void) {
    stream_t s;
    gesture_model_t newer = MODEL;
    newer.format = STREAM_MODEL_FORMAT + 1;
    TEST_ASSERT_EQUAL_INT(-1, stream_init(&s, &newer));
    TEST_ASSERT_EQUAL_INT(0, stream_init(&s, &MODEL));
}

static void test_a_window_every_hop(void) {
    static stream_t s;
    stream_init(&s, &MODEL);
    int windows = 0, first = -1;
    for (int i = 0; i < 200; i++) {
        if (stream_push(&s, STREAM[i], NULL) != STREAM_NO_WINDOW) {
            windows++;
            if (first < 0) {
                first = i + 1;
            }
        }
    }
    TEST_ASSERT_EQUAL_INT_MESSAGE(STREAM_WINDOW, first, "the first window must hold 100 samples");
    TEST_ASSERT_EQUAL_INT(5, windows);                     /* after 100, 125, 150, 175, 200 */
}

static void test_stream_matches_numpy(void) {
    static stream_t s;
    stream_init(&s, &MODEL);
    float p[STREAM_CLASSES];
    int hop = 0, found = 0;
    for (int i = 0; i < STREAM_N; i++) {
        int r = stream_push(&s, STREAM[i], p);
        if (r == STREAM_NO_WINDOW) {
            continue;
        }
        if (hop == 0) {
            for (int c = 0; c < STREAM_CLASSES; c++) {
                TEST_ASSERT_FLOAT_WITHIN(1e-4f, FIRST_P[c], p[c]);
            }
        }
        if (r > 0) {
            char what[64];
            snprintf(what, sizeof what, "event %d at window %d", found, hop);
            TEST_ASSERT_TRUE_MESSAGE(found < N_EVENTS, "more events than numpy found");
            TEST_ASSERT_EQUAL_INT_MESSAGE(EVENT_HOP[found], hop, what);
            TEST_ASSERT_EQUAL_INT_MESSAGE(EVENT_CLASS[found], r, what);
            found++;
        }
        hop++;
    }
    TEST_ASSERT_EQUAL_INT_MESSAGE(N_EVENTS, found, "fewer events than numpy found");
}

int main(void) {
    UNITY_BEGIN();
    RUN_TEST(test_detector_fires_on_a_confident_window);
    RUN_TEST(test_vote_ignores_a_single_spike);
    RUN_TEST(test_vote_fires_when_the_gesture_lasts);
    RUN_TEST(test_refractory_gives_one_event_per_gesture);
    RUN_TEST(test_model_of_another_format_is_refused);
    RUN_TEST(test_a_window_every_hop);
    RUN_TEST(test_stream_matches_numpy);
    return UNITY_END();
}
