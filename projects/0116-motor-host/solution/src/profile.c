#include <math.h>
#include "profile.h"

void profile_init(profile_t *p, float dist, float vmax, float amax) {
    p->dist = dist;
    p->amax = amax;
    float t_acc = vmax / amax;
    float d_acc = 0.5f * amax * t_acc * t_acc;     /* distance covered while accelerating */
    if (2.0f * d_acc > dist) {
        /* Triangle: accelerate over half the distance, d / 2 = a t^2 / 2, so t = sqrt(d / a). */
        p->t_acc = sqrtf(dist / amax);
        p->vpeak = amax * p->t_acc;
        p->t_cruise = 0.0f;
    } else {
        p->t_acc = t_acc;
        p->vpeak = vmax;
        p->t_cruise = (dist - 2.0f * d_acc) / vmax;
    }
}

float profile_duration(const profile_t *p) {
    return 2.0f * p->t_acc + p->t_cruise;
}

void profile_at(const profile_t *p, float t, float *pos, float *vel, float *acc) {
    float ta = p->t_acc, tc = p->t_cruise, a = p->amax, v = p->vpeak;
    float d_acc = 0.5f * a * ta * ta;
    if (t <= 0.0f) {
        *pos = 0.0f;
        *vel = 0.0f;
        *acc = 0.0f;
    } else if (t < ta) {                       /* accelerating */
        *pos = 0.5f * a * t * t;
        *vel = a * t;
        *acc = a;
    } else if (t < ta + tc) {                  /* cruising */
        *pos = d_acc + v * (t - ta);
        *vel = v;
        *acc = 0.0f;
    } else if (t < 2.0f * ta + tc) {           /* decelerating: mirror of the start */
        float r = 2.0f * ta + tc - t;          /* time left */
        *pos = p->dist - 0.5f * a * r * r;
        *vel = a * r;
        *acc = -a;
    } else {                                   /* done: hold the target */
        *pos = p->dist;
        *vel = 0.0f;
        *acc = 0.0f;
    }
}
