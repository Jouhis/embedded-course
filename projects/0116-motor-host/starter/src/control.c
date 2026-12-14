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
    /* TODO(learner):
       1. Outer loop: v_cmd = vel_ref + kpos * (pos_ref - pos).
       2. Inner loop: e = v_cmd - vel; integral += ki * e * dt, clamped to [-1, 1].
       3. Feedforward from the motor model: ff = (v_cmd + tau * acc_ref) / kv, or 0 when kv is 0.
       4. Return ff + kp * e + integral, clamped to [-1, 1]. */
    (void)c; (void)pos_ref; (void)vel_ref; (void)acc_ref; (void)pos; (void)vel;
    return clampf(0.0f, -1.0f, 1.0f);
}
