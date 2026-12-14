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
    /* The difference modulo 65 536, read as signed: correct across a wrap in either direction
       as long as the shaft moves less than 32 768 counts in one period. */
    int16_t delta = (int16_t)(uint16_t)(counter - e->last);
    e->last = counter;
    e->pos += delta;
    return delta;
}

float enc_speed_rps(int32_t delta, float cpr, float dt) {
    return (float)delta / (cpr * dt);
}
