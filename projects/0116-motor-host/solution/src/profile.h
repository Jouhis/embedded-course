/* A trapezoidal motion profile (lesson 116, after lesson 60's step ramp).
 *
 * Accelerate at amax to vmax, cruise, decelerate at amax to a stop at the target. A move too
 * short to reach vmax turns round halfway: a triangle. profile_at() gives the reference position
 * and speed at any time, so the controller can sample it at its own rate.
 */
#ifndef PROFILE_H
#define PROFILE_H

typedef struct {
    float dist;    /* length of the move, rev (positive) */
    float vpeak;   /* highest speed reached: vmax, or less for a triangle, rev/s */
    float amax;    /* acceleration and deceleration, rev/s^2 */
    float t_acc;   /* time spent accelerating, and again decelerating, s */
    float t_cruise;/* time at vpeak, s */
} profile_t;

void  profile_init(profile_t *p, float dist, float vmax, float amax);
float profile_duration(const profile_t *p);
void  profile_at(const profile_t *p, float t, float *pos, float *vel, float *acc);

#endif
