/* The gesture model in the product (lesson 124): a sliding window over the IMU samples, the
 * network of lesson 122 on each window, and a detector that turns probabilities into events. */
#ifndef STREAM_H
#define STREAM_H

#include <stdint.h>
#include "features.h"

#define STREAM_WINDOW   100   /* samples per window: 1 s at 100 Hz */
#define STREAM_HOP      25    /* a new window every 25 samples: 0.25 s */
#define STREAM_CLASSES  4     /* none, flick, shake, circle */
#define STREAM_HIDDEN   16
#define STREAM_VOTE_MAX 8     /* the longest vote the detector can keep */
#define STREAM_MODEL_FORMAT 1 /* the model layout this firmware understands */

#define STREAM_NO_WINDOW (-1) /* stream_push(): no new window with this sample */

/* Everything that comes from training, kept together so it can be replaced as one unit. */
typedef struct {
    int format;                 /* must equal STREAM_MODEL_FORMAT */
    const float *mean, *scale;  /* standardisation, GESTURE_FEATURES each */
    const float *w1, *b1;       /* STREAM_HIDDEN x GESTURE_FEATURES, STREAM_HIDDEN */
    const float *w2, *b2;       /* STREAM_CLASSES x STREAM_HIDDEN, STREAM_CLASSES */
    float threshold;            /* averaged probability a gesture class must reach */
    int vote;                   /* probability vectors averaged, 1 .. STREAM_VOTE_MAX */
    int refractory;             /* windows after an event in which no new event may fire */
} gesture_model_t;

typedef struct {
    float threshold;
    int vote, refractory;
    float history[STREAM_VOTE_MAX][STREAM_CLASSES];  /* the last `vote` vectors, oldest overwritten */
    int next, stored;
    int since;                  /* windows since the last event */
} detector_t;

typedef struct {
    const gesture_model_t *model;
    int16_t window[STREAM_WINDOW][IMU_AXES];  /* the newest samples, oldest first */
    int fill;                                 /* samples in window[] */
    detector_t det;
} stream_t;

/* Returns 0, or -1 if the vote or refractory values are out of range. */
int detector_init(detector_t *d, float threshold, int vote, int refractory);

/* One probability vector in; the gesture class (1 .. 3) of a new event out, or 0. */
int detector_step(detector_t *d, const float p[STREAM_CLASSES]);

/* Returns 0, or -1 if the model has another format or invalid detector settings. */
int stream_init(stream_t *s, const gesture_model_t *m);

/* One IMU sample in. Returns STREAM_NO_WINDOW, or 0 when a window was classified with no event,
 * or the class of a new event. If p is not NULL it receives the window's probabilities. */
int stream_push(stream_t *s, const int16_t sample[IMU_AXES], float p[STREAM_CLASSES]);

#endif /* STREAM_H */
