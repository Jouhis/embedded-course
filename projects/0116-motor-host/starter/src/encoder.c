#include "encoder.h"

void enc_init(enc_t *e) {
    e->last = 0;
    e->pos = 0;
    e->first = true;
}

int32_t enc_update(enc_t *e, uint16_t counter) {
    if (e->first) {
        /* The counter's start value is arbitrary: take it as the zero of the position. */
        e->last = counter;
        e->first = false;
        return 0;
    }
    /* TODO(learner): the counts moved since e->last. Subtract in 16 bits and read the result
       as int16_t, so 65530 -> 4 gives +10 and 4 -> 65530 gives -10. Then store counter in
       e->last, add the delta to e->pos and return it. */
    (void)counter;
    return 0;
}

float enc_speed_rps(int32_t delta, float cpr, float dt) {
    return (float)delta / (cpr * dt);
}
