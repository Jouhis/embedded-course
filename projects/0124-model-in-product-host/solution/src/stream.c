/* The gesture model in the product (lesson 124). See stream.h. */
#include <math.h>
#include <string.h>
#include "stream.h"
#include "nn.h"

int detector_init(detector_t *d, float threshold, int vote, int refractory) {
    if (vote < 1 || vote > STREAM_VOTE_MAX || refractory < 0) {
        return -1;
    }
    memset(d, 0, sizeof *d);
    d->threshold = threshold;
    d->vote = vote;
    d->refractory = refractory;
    d->since = refractory;                    /* the first window may already fire */
    return 0;
}

int detector_step(detector_t *d, const float p[STREAM_CLASSES]) {
    memcpy(d->history[d->next], p, sizeof d->history[0]);
    d->next = (d->next + 1) % d->vote;
    if (d->stored < d->vote) {
        d->stored++;                          /* at the start, average what there is */
    }
    float avg[STREAM_CLASSES] = {0};
    for (int k = 0; k < d->stored; k++) {
        for (int c = 0; c < STREAM_CLASSES; c++) {
            avg[c] += d->history[k][c];
        }
    }
    for (int c = 0; c < STREAM_CLASSES; c++) {
        avg[c] /= (float)d->stored;
    }
    int best = 1;                             /* the most likely gesture; class 0 is "none" */
    for (int c = 2; c < STREAM_CLASSES; c++) {
        if (avg[c] > avg[best]) {
            best = c;
        }
    }
    d->since++;
    if (avg[best] >= d->threshold && d->since > d->refractory) {
        d->since = 0;                         /* one event per gesture, not one per window */
        return best;
    }
    return 0;
}

int stream_init(stream_t *s, const gesture_model_t *m) {
    if (m->format != STREAM_MODEL_FORMAT) {
        return -1;                            /* a model this firmware cannot read */
    }
    s->model = m;
    s->fill = 0;
    return detector_init(&s->det, m->threshold, m->vote, m->refractory);
}

static void classify(const gesture_model_t *m, const int16_t (*w)[IMU_AXES], float p[STREAM_CLASSES]) {
    float f[GESTURE_FEATURES], h[STREAM_HIDDEN];
    gesture_features(w, STREAM_WINDOW, f);
    normalize(f, m->mean, m->scale, GESTURE_FEATURES);
    dense(f, GESTURE_FEATURES, m->w1, m->b1, STREAM_HIDDEN, h);
    relu(h, STREAM_HIDDEN);
    dense(h, STREAM_HIDDEN, m->w2, m->b2, STREAM_CLASSES, p);
    float top = p[0];                         /* softmax, shifted by the largest score */
    for (int c = 1; c < STREAM_CLASSES; c++) {
        top = fmaxf(top, p[c]);
    }
    float sum = 0.0f;
    for (int c = 0; c < STREAM_CLASSES; c++) {
        p[c] = expf(p[c] - top);
        sum += p[c];
    }
    for (int c = 0; c < STREAM_CLASSES; c++) {
        p[c] /= sum;
    }
}

int stream_push(stream_t *s, const int16_t sample[IMU_AXES], float p[STREAM_CLASSES]) {
    memcpy(s->window[s->fill], sample, sizeof s->window[0]);
    s->fill++;
    if (s->fill < STREAM_WINDOW) {
        return STREAM_NO_WINDOW;
    }
    float probs[STREAM_CLASSES];
    classify(s->model, (const int16_t (*)[IMU_AXES])s->window, probs);
    if (p != NULL) {
        memcpy(p, probs, sizeof probs);
    }
    /* Slide by one hop: keep the newest STREAM_WINDOW - STREAM_HOP samples at the front. */
    memmove(s->window[0], s->window[STREAM_HOP], (STREAM_WINDOW - STREAM_HOP) * sizeof s->window[0]);
    s->fill = STREAM_WINDOW - STREAM_HOP;
    return detector_step(&s->det, probs);
}
