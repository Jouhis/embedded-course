#include <math.h>
#include "motor.h"

void motor_init(motor_t *m, float kv, float tau, float cpr, uint16_t start) {
    m->speed = 0.0f;
    m->pos = 0.0f;
    m->kv = kv;
    m->tau = tau;
    m->load = 0.0f;
    m->cpr = cpr;
    m->start = start;
}

void motor_step(motor_t *m, float duty, float dt) {
    m->speed += dt * (m->kv * (duty - m->load) - m->speed) / m->tau;   /* Euler step */
    m->pos += m->speed * dt;
}

uint16_t motor_counter(const motor_t *m) {
    int32_t counts = (int32_t)floorf(m->pos * m->cpr);   /* whole counts passed so far */
    return (uint16_t)(m->start + (uint32_t)counts);      /* the hardware counter wraps at 65 536 */
}
