#include "control.h"

static float clampf(float x, float lo, float hi) {
    return x < lo ? lo : (x > hi ? hi : x);
}

void motion_init(motion_ctrl_t *c, float kpos, float kp, float ki, float kv, float tau, float dt) {
    c->kpos = kpos;
    c->kp = kp;
    c->ki = ki;
    c->kv = kv;
    c->tau = tau;
    c->dt = dt;
    c->integral = 0.0f;
}

float motion_update(motion_ctrl_t *c, float pos_ref, float vel_ref, float acc_ref, float pos, float vel) {
    /* Outer loop: the profile's speed plus a correction for the position error. */
    float v_cmd = vel_ref + c->kpos * (pos_ref - pos);

    /* Inner loop: PI on the speed error, with the integral clamped (lesson 115's anti-windup). */
    float e = v_cmd - vel;
    c->integral = clampf(c->integral + c->ki * e * c->dt, -1.0f, 1.0f);

    /* Feedforward: the motor model d(speed)/dt = (kv * duty - speed) / tau solved for the duty
       that gives speed v_cmd while accelerating at acc_ref. */
    float ff = c->kv > 0.0f ? (v_cmd + c->tau * acc_ref) / c->kv : 0.0f;
    return clampf(ff + c->kp * e + c->integral, -1.0f, 1.0f);
}
